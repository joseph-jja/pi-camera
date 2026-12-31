import { execFileSync } from 'child_process';
import { Kb2040Ring } from '#libs/Kb2040Ring.js';

function inspectRingFromPython(imagePath) {
  const out = execFileSync("python3", ["./inspect_ring.py", imagePath], {
    encoding: "utf8",
  });
  return JSON.parse(out);
}

const ring = new Kb2040Ring("/dev/ttyACM0", "115200");
ring.open();
ring.setBrightness(77);
ring.setWhite(30); // keep low so the sensor does not clip

// Capture ./capture.png with your camera tool first, then inspect:
console.log(inspectRingFromPython("./capture.png"));

ring.off();
ring.close();

