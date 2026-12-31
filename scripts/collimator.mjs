// collimator.js - ASCII-only Node.js collimation runner
import { execFileSync } from 'child_process';
import fs from 'fs';
import { Kb2040Ring } from '#libs/Kb2040Ring.js';

function inspectRing(imagePath, opts = {}) {
  const args = [
    opts.scriptPath || "./inspect_ring.py",
    imagePath,
    "--clip-threshold",
    String(opts.clipThreshold ?? 250),
    "--hotspot-ratio",
    String(opts.hotspotRatio ?? 1.8),
    "--bins",
    String(opts.bins ?? 72),
  ];
  const raw = execFileSync("python3", args, { encoding: "utf8" });
  return JSON.parse(raw);
}

function captureUnclipped(ring, captureFn, channelSetter, startVal = 35, minVal = 8) {
  let val = startVal;
  let framePath = null;
  let metrics = null;

  while (val >= minVal) {
    channelSetter(val);
    framePath = captureFn(`step_${val}`);
    metrics = inspectRing(framePath);
    if (!metrics.isClipped) {
      return { value: val, framePath, metrics };
    }
    val = Math.floor(val * 0.65);
  }
  return { value: minVal, framePath, metrics };
}

function runCollimationSequence({
  port = "/dev/ttyACM0",
  baud = "115200",
  cap = 77,
  captureFrame, // (label) => string path to captured PNG/JPG
  mode = "newtonian", // "newtonian" or "rc"
  reportPath = "./collimation_report.json",
}) {
  if (typeof captureFrame !== "function") {
    throw new Error("captureFrame(label) callback is required");
  }

  const ring = new Kb2040Ring(port, baud);
  const results = {
    timestamp: new Date().toISOString(),
    mode,
    cap,
    passes: [],
  };

  try {
    ring.open();
    ring.off();
    ring.setBrightness(cap);

    // 1. Dark reference
    const darkPath = captureFrame("dark");
    results.darkFrame = darkPath;

    // 2. Ordered passes (RC leans slightly dimmer on blue/white to curb baffle glare)
    const schedule =
      mode === "rc"
        ? [
            { name: "red", set: (v) => ring.setRed(v), start: 45 },
            { name: "green", set: (v) => ring.setGreen(v), start: 35 },
            { name: "blue", set: (v) => ring.setBlue(v), start: 25 },
            { name: "white", set: (v) => ring.setWhite(v), start: 25 },
          ]
        : [
            { name: "red", set: (v) => ring.setRed(v), start: 50 },
            { name: "green", set: (v) => ring.setGreen(v), start: 40 },
            { name: "blue", set: (v) => ring.setBlue(v), start: 35 },
            { name: "white", set: (v) => ring.setWhite(v), start: 35 },
          ];

    for (const pass of schedule) {
      ring.off();
      const shot = captureUnclipped(
        ring,
        (tag) => captureFrame(`${mode}_${pass.name}_${tag}`),
        pass.set,
        pass.start
      );

      const passSummary = {
        channel: pass.name,
        levelUsed: shot.value,
        framePath: shot.framePath,
        metrics: shot.metrics,
        pass:
          !shot.metrics.isClipped &&
          !shot.metrics.hasHotspot &&
          shot.metrics.meanOppositeDiff < 25,
      };
      results.passes.push(passSummary);
      console.log(JSON.stringify(passSummary));
    }

    fs.writeFileSync(reportPath, JSON.stringify(results, null, 2));
    return results;
  } finally {
    try {
      ring.off();
    } finally {
      ring.close();
    }
  }
}

module.exports = { runCollimationSequence, inspectRing };
