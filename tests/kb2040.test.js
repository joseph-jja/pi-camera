import { Kb2040Ring } from "#libs/Kb2040Ring.js";

const ring = new Kb2040Ring("/dev/ttyACM0", "115200");

const sleep = async timeout => {
    
    return new Promise(resolve => {
        setTimeout(() => {
            resolve();
        }, timeout);
    });
}

try {
  ring.open();
  console.log(ring.setBrightness(64));
  await sleep(1000);
  console.log(ring.setRed(180));
  await sleep(5000);
  console.log(ring.setRgb(255, 255, 255));
} finally {
  ring.off();
  ring.close();
}
