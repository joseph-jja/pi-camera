const fs = require('fs');
const messenger = require('messenger');
let msg = {
        changeMode: 'status'
    },

// get args and read config 
const args = process.argv;
const config = JSON.parse(fs.readFileSync(args[2]));

const client = messenger.createSpeaker(config.listenPort);

if (args[3]) {
    msg = {
        changeMode: config.changeModeKey
    };
}

setTimeout(function () {
    client.send(config.listenMessage, msg, function (resp) {
        console.log(`Done: ${JSON.stringify(resp)}`);
        // client does not exit :(
        process.exit(0);
    });
}, 1000);
