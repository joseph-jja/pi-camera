const fs = require('fs'),
    { exec, spawn } = require('child_process'),
    messenger = require('messenger'),
    baseDir = __dirname,
    logger = require(`${baseDir}/libs/logger`)(__filename),
    Mailer = require(`${baseDir}/libs/mailer`),
    Leds = require(`${baseDir}/leds`),
    utilities = require(`${baseDir}/libs/utilities`);

// constants
// BCM line offsets on gpiochip0 (use `gpioinfo` to inspect chip/line mapping)
const gpioChip = 'gpiochip0',
    sensorPin = 23,
    ledPin = 24,
    // module variables
    waitTime = 10000;

let isRec = false,
    doSend = true,
    isExiting = false;

// command line arguments
let args = process.argv;

// read the config for the node mailer from the fs
// we want sync here because it is starting up and don't want to mail anyway!
let options = JSON.parse(fs.readFileSync(args[2]).toString());

let led = new Leds((typeof options.useLight !== 'undefined' && options.useLight), ledPin, gpioChip);

const Sendmail = new Mailer();
Sendmail.setupTransport(options.email.host, options.email.port, options.email.auth.user, options.email.auth.pass, options.secure);

Sendmail.on('start', function (data) {
    logger.info('Sending ' + JSON.stringify(data));
});

Sendmail.on('end', function (data) {
    if (data.error) {
        logger.info('An error has occured: ' + data.error);
    } else if (data.info) {
        logger.info('Email status: ' + JSON.stringify(data.info));
    }
    if (data.filename) {
        // remove sent video
        // in a perfect world we would be we cant here :(
        const fname = data.filename;
        utilities.safeUnlink(fname);
    }
});

// lat long '37.772972', '-122.4431297'
const sunData = utilities.getDefaultSunriseSunset();
sunData.sunriseHour = sunData.sunrise.substring(0, sunData.sunrise.indexOf(':'));
sunData.sunsetHour = sunData.sunset.substring(0, sunData.sunset.indexOf(':'));

function watchCB(err, value) {

    if (err) {
        logger.info(err);
        return;
    }

    logger.info('PIR state: ' + value);
    led.changeState(value);

    if (value === 1 && !isRec) {
        logger.info('capturing video.. ');

        isRec = true;

        const timestamp = new Date();
        const videPathBase = '/tmp/video_' + timestamp.getHours() + '_' + timestamp.getMinutes() + '_' + timestamp.getSeconds();
        const videoPath = videPathBase + '.mp4';

        // brightness
        let nightMode = '-br 60';
        if (timestamp.getHours() > 18 || timestamp.getHours() < 6) {
            nightMode = '-br 70';
        }

        // we don't want a preview, we want video 800x600 because we are emailing
        // we want exposure to auto for when it is dark
        // fps we want low also for email
        const cmd = `rpicam-vid --width 800 --height 600 --framerate 20 -t ${waitTime} --output ${videoPath}`;
        logger.debug('Video record command: ' + cmd);
        exec(cmd, function (errorA, stdoutA, stderrA) {
            if (stderrA) {
                logger.error('STDERR: ' + JSON.stringify(stderrA));
            } else if (errorA) {
                logger.error('ERROR: ' + JSON.stringify(errorA));
            }
            // turn recording flag off ASAP
            isRec = false;
            // output is in stdout
            logger.debug('Video saved: ', videoPath);

            // send the video
            if (doSend) {
                Sendmail.sendEmail(options.user, videoPath);
            }
        });
    }
}
function startGpioWatch(chip, pin, cb) {
    const proc = spawn('gpiomon', ['-c', chip, '-C', 'pi-camera-pir', '-e', 'both', '-F', '%e', String(pin)]);
    let buffer = '';

    proc.stdout.on('data', function (chunk) {
        buffer += chunk.toString();
        const lines = buffer.split('\n');
        buffer = lines.pop();

        for (const line of lines) {
            const event = line.trim();
            if (event === '1') {
                cb(null, 1);
            } else if (event === '2') {
                cb(null, 0);
            }
        }
    });

    proc.stderr.on('data', function (chunk) {
        const msg = chunk.toString().trim();
        if (msg) {
            cb(new Error(msg));
        }
    });

    proc.on('error', function (err) {
        cb(err);
    });

    proc.on('close', function (code, signal) {
        if (!isExiting) {
            logger.info(`gpiomon exited (code=${code}, signal=${signal})`);
        }
    });

    return proc;
}

const pir = startGpioWatch(gpioChip, sensorPin, watchCB);

const listener = messenger.createListener(options.listenPort);
listener.on(options.listenMessage, function (m, data) {
    var response = {};
    if (data.changeMode === options.changeModeKey) {
        doSend = !doSend;
    }
    logger.debug(data.changeMode + ' ' + doSend);
    //logger.info('Current mode of notification ' + doSend);
    logger.info('Current mode of notification --- ');
    // always reply with status
    response[options.replyMessage] = doSend;
    m.reply(response);
});

logger.info('Pi Bot deployed successfully!');
logger.info('Guarding...');

process.on('SIGINT', exit);

function exit(code) {

    isExiting = true;
    if (code) {
        logger.info('Exiting on code: ' + code);
    }
    if (pir && !pir.killed) {
        pir.kill();
    }
    led.cleanup();

    process.exit();
}
