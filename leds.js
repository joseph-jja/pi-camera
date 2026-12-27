const { spawn } = require('child_process'),
    baseDir = __dirname,
    logger = require(`${baseDir}/libs/logger`)(__filename);


function Leds(enabled, ledPin, gpioChip = 'gpiochip0') {

    this.enabled = enabled;
    this.ledPin = ledPin;
    this.gpioChip = gpioChip;
    this.ledProc = null;
    this.currentState = null;
    this.desiredState = null;
    this.stopping = false;

}

Leds.prototype._applyState = function () {

    if (!this.enabled || this.stopping || this.desiredState === null) {
        return;
    }

    if (this.ledProc) {
        if (this.currentState !== this.desiredState && !this.ledProc.killed) {
            this.ledProc.kill();
        }
        return;
    }

    const targetState = this.desiredState;
    const proc = spawn('gpioset', [
        '-c', this.gpioChip,
        '-C', 'pi-camera-led',
        `${this.ledPin}=${targetState}`
    ]);

    this.ledProc = proc;
    this.currentState = targetState;
    logger.info(targetState === 1 ? 'On' : 'Off');

    proc.stderr.on('data', (chunk) => {
        const msg = chunk.toString().trim();
        if (msg) {
            logger.error(`gpioset error: ${msg}`);
        }
    });

    proc.on('error', (err) => {
        logger.error(`gpioset failed: ${err.message}`);
    });

    proc.on('close', (code, signal) => {
        if (this.ledProc === proc) {
            this.ledProc = null;
            this.currentState = null;
        }
        if (!this.stopping && this.desiredState !== null) {
            if (proc.killed || this.desiredState !== targetState) {
                this._applyState();
            } else {
                logger.info(`gpioset exited (code=${code}, signal=${signal})`);
            }
        }
    });
};

Leds.prototype.changeState = function (value) {

    if (this.enabled && !this.stopping) {
        this.desiredState = value === 1 ? 1 : 0;
        this._applyState();
    }
};

Leds.prototype.cleanup = function () {

    if (this.enabled) {
        this.stopping = true;
        this.desiredState = null;
        if (this.ledProc && !this.ledProc.killed) {
            this.ledProc.kill();
        }
    }
};

module.exports = Leds;
