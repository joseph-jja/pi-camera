#!/usr/bin/env python3
"""Inspect collimation LED ring uniformity without Node OpenCV bindings."""

# needs this to be installed 
# sudo apt install -y python3-opencv python3-numpy
import argparse
import json
import math
import sys
import cv2
import numpy as np


def inspect_frame(
    image_path: str,
    clip_threshold: int = 250,
    hotspot_ratio: float = 1.8,
    angular_bins: int = 72,
) -> dict:
    img = cv2.imread(image_path, cv2.IMREAD_COLOR)
    if img is None:
        raise FileNotFoundError(f"Failed to read image: {image_path}")

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32)
    rows, cols = gray.shape

    # 1. Clipping check
    clipped_mask = gray >= float(clip_threshold)
    clipped_pixels = int(np.count_nonzero(clipped_mask))
    clipped_pct = (clipped_pixels / float(rows * cols)) * 100.0

    # 2. Brightness-weighted centroid (reflection center)
    moments = cv2.moments(gray)
    if moments["m00"] > 1e-6:
        cx = moments["m10"] / moments["m00"]
        cy = moments["m01"] / moments["m00"]
    else:
        cx, cy = cols / 2.0, rows / 2.0

    center_offset_px = math.hypot(cx - cols / 2.0, cy - rows / 2.0)

    # 3. Angular sector profile around centroid (hotspots and 180-deg symmetry)
    y_idx, x_idx = np.indices((rows, cols), dtype=np.float32)
    dx = x_idx - cx
    dy = y_idx - cy
    radius = np.hypot(dx, dy)

    r_min = 8.0
    r_max = min(rows, cols) * 0.48
    ring_mask = (radius >= r_min) & (radius <= r_max)

    angles = (np.arctan2(dy, dx) + (2.0 * math.pi)) % (2.0 * math.pi)
    bins = np.minimum(
        angular_bins - 1,
        np.floor((angles / (2.0 * math.pi)) * angular_bins).astype(np.int32),
    )

    profile = np.zeros(angular_bins, dtype=np.float64)
    for b in range(angular_bins):
        m = ring_mask & (bins == b)
        if np.any(m):
            profile[b] = float(np.mean(gray[m]))

    median_val = float(np.median(profile)) if np.any(profile > 0) else 1.0
    median_val = max(median_val, 1e-6)
    max_sector = float(np.max(profile))
    min_sector = float(np.min(profile))

    half = angular_bins // 2
    opposite_diff = float(np.mean(np.abs(profile[:half] - profile[half:])))
    ratio = max_sector / median_val

    return {
        "clippedPixels": clipped_pixels,
        "clippedPct": round(clipped_pct, 3),
        "isClipped": clipped_pixels > 0,
        "centroid": {"x": round(cx, 1), "y": round(cy, 1)},
        "centerOffsetPx": round(center_offset_px, 1),
        "hotspotRatio": round(ratio, 2),
        "hasHotspot": ratio > hotspot_ratio,
        "minMaxRatio": round(min_sector / max(max_sector, 1e-6), 2),
        "meanOppositeDiff": round(opposite_diff, 1),
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("image")
    parser.add_argument("--clip-threshold", type=int, default=250)
    parser.add_argument("--hotspot-ratio", type=float, default=1.8)
    parser.add_argument("--bins", type=int, default=72)
    args = parser.parse_args()

    try:
        report = inspect_frame(
            args.image,
            clip_threshold=args.clip_threshold,
            hotspot_ratio=args.hotspot_ratio,
            angular_bins=args.bins,
        )
    except Exception as exc:
        print(json.dumps({"error": str(exc)}), file=sys.stderr)
        return 1

    print(json.dumps(report))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
