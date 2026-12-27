// inspectRing.js
// npm install @u4/opencv4nodejs
import cv from "@u4/opencv4nodejs";
import { Kb2040Ring } from "#libs/Kb2040Ring.js";

function inspectCollimationFrame(imagePath, opts = {}) {
    const clipThreshold = opts.clipThreshold ?? 250; // near-255 sensor saturation
    const hotspotRatio = opts.hotspotRatio ?? 1.8;  // peak vs. median ring brightness
    const angularBins = opts.angularBins ?? 72;     // 5° sectors around optical center

    const img = cv.imread(imagePath); // BGR
    const gray = img.cvtColor(cv.COLOR_BGR2GRAY);
    const rows = gray.rows;
    const cols = gray.cols;

    // 1. Clipping check
    const clippedMask = gray.threshold(clipThreshold, 255, cv.THRESH_BINARY);
    const clippedPixels = cv.countNonZero(clippedMask);
    const clippedPct = (clippedPixels / (rows * cols)) * 100;

    // 2. Brightness-weighted centroid (reflection center)
    const moments = gray.moments(false);
    const hasSignal = moments.m00 > 1e-6;
    const cx = hasSignal ? moments.m10 / moments.m00 : cols / 2;
    const cy = hasSignal ? moments.m01 / moments.m00 : rows / 2;

    const imgCx = cols / 2;
    const imgCy = rows / 2;
    const centerOffsetPx = Math.hypot(cx - imgCx, cy - imgCy);

    // 3. Angular sector profile around the detected centroid (hotspots & symmetry)
    const sectorMeans = new Array(angularBins).fill(0);
    const sectorCounts = new Array(angularBins).fill(0);
    const data = gray.getDataAsArray(); // [rows][cols]

    for (let y = 0; y < rows; y++) {
        const dy = y - cy;
        for (let x = 0; x < cols; x++) {
            const dx = x - cx;
            const r = Math.hypot(dx, dy);
            if (r < 8 || r > Math.min(rows, cols) * 0.48) continue;

            const angle = (Math.atan2(dy, dx) + Math.PI * 2) % (Math.PI * 2);
            const bin = Math.min(angularBins - 1, Math.floor((angle / (Math.PI * 2)) * angularBins));
            sectorMeans[bin] += data[y][x];
            sectorCounts[bin]++;
        }
    }

    const profile = sectorMeans.map((sum, i) => (sectorCounts[i] ? sum / sectorCounts[i] : 0));
    const sorted = [...profile].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] || 1;
    const maxSector = Math.max(...profile);
    const minSector = Math.min(...profile);

    // Opposite-side symmetry (180° pairs)
    const half = angularBins / 2;
    let pairDiffSum = 0;
    for (let i = 0; i < half; i++) {
        pairDiffSum += Math.abs(profile[i] - profile[i + half]);
    }
    const meanOppositeDiff = pairDiffSum / half;

    return {
        clippedPixels,
        clippedPct: Number(clippedPct.toFixed(3)),
        isClipped: clippedPixels > 0,
        centroid: { x: Number(cx.toFixed(1)), y: Number(cy.toFixed(1)) },
        centerOffsetPx: Number(centerOffsetPx.toFixed(1)),
        hotspotRatio: Number((maxSector / median).toFixed(2)),
        hasHotspot: maxSector / median > hotspotRatio,
        minMaxRatio: Number((minSector / (maxSector || 1)).toFixed(2)),
        meanOppositeDiff: Number(meanOppositeDiff.toFixed(1)),
    };
}

async function run() {
    const ring = new Kb2040Ring("/dev/ttyACM0", "115200");
    ring.open();
    ring.setBrightness(77);
    ring.setWhite(120);

    // Capture your frame via rpicam-still / libcamera-still / picamera2 helper first, then inspect:
    const report = inspectCollimationFrame("./capture.png");
    console.log(report);

    ring.off();
    ring.close();
}

if (require.main === module) {
    run().catch(console.error);
}
