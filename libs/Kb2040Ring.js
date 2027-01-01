// expect chrome-content-scripts to exit and also work
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const serial = require("../../chrome-content-scripts/onstep/serialcom/build/Release/serialcom.node");

function pad3(n) {
  const clamped = Math.max(0, Math.min(255, Math.round(n)));
  return String(clamped).padStart(3, "0");
}

class Kb2040Ring {
  constructor(port = "/dev/ttyACM0", baud = "115200") {
    this.port = port;
    this.baud = baud;
    this.isOpen = false;
  }

  open() {
    if (this.isOpen) return;
    const rc = serial.open(this.port, this.baud);
    if (rc !== 0) {
      throw new Error(`Failed to open ${this.port} at ${this.baud} (rc=${rc})`);
    }
    this.isOpen = true;
  }

  close() {
    if (!this.isOpen) return;
    serial.close();
    this.isOpen = false;
  }

  send(cmd) {
    if (!this.isOpen) this.open();
    serial.write(cmd);
    const reply = serial.read(false, "#");
    if (!reply || !reply.startsWith("OK")) {
      throw new Error(`KB2040 command ${cmd} failed: ${reply ?? "<timeout>"}`);
    }
    return reply;
  }

  off() {
    return this.send(":OFF#");
  }

  setBrightness(val) {
    return this.send(`:BRT${pad3(val)}#`);
  }

  setRed(val) {
    return this.send(`:RED${pad3(val)}#`);
  }

  setGreen(val) {
    return this.send(`:GRN${pad3(val)}#`);
  }

  setBlue(val) {
    return this.send(`:BLU${pad3(val)}#`);
  }

  setWhite(val) {
    return this.send(`:WHT${pad3(val)}#`);
  }

  setRgb(r, g, b) {
    return this.send(`:RGB${pad3(r)}${pad3(g)}${pad3(b)}#`);
  }
}

export { Kb2040Ring };

