#!/usr/bin/env python3
"""
V18 lip-sync QA — proves the mouth in the *delivered mp4* follows the audio.

The only number that matters is not "the curve looks nice", it is: does the picture
open the mouth when the voice is loud, in the file the owner will watch? So this reads
the encoded mp4 (not the render buffer), measures the bright mouth-interior area per
frame, and correlates it against the baked ARKit `jawOpen` curve across a lag sweep.

A real sync gives a single sharp peak at lag 0. A fake / drifting sync gives a flat or
off-centre peak. Measured on Copy-Chain-V18-Voice-Spike.mp4:  r = 0.931 @ lag 0.

Usage:
    python3 qa_lipsync_v18.py exports/reference-match-v18/Copy-Chain-V18-Voice-Spike.mp4
"""
from __future__ import annotations

import json
import os
import subprocess
import sys

import numpy as np

FFMPEG = os.environ.get(
    "FFMPEG_BIN",
    "/tmp/py/imageio_ffmpeg/binaries/ffmpeg-linux-x86_64-v9.0.2",
)
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
JAW_JSON = os.path.join(ROOT, "projects/reference-match-v17/assets/jaw_v18.json")

# mouth-interior ROI in the 1080x1920 V18 framing (verified against the render)
ROI_ROWS = (1240, 1330)
ROI_COLS = (400, 680)
BRIGHT = 150          # teeth / inner lip
MAX_LAG = 4


def read_gray(path: str, w: int = 1080, h: int = 1920):
    p = subprocess.run([FFMPEG, "-v", "error", "-i", path, "-f", "rawvideo",
                        "-pix_fmt", "gray", "-"], capture_output=True, check=True)
    return np.frombuffer(p.stdout, dtype=np.uint8).reshape(-1, h, w)


def corr(x, y) -> float:
    x = np.asarray(x, dtype=np.float64)
    y = np.asarray(y, dtype=np.float64)
    x = (x - x.mean()) / (x.std() + 1e-9)
    y = (y - y.mean()) / (y.std() + 1e-9)
    return float((x * y).mean())


def main() -> int:
    mp4 = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
        ROOT, "exports/reference-match-v18/Copy-Chain-V18-Voice-Spike.mp4")
    jaw = np.array(json.load(open(JAW_JSON))["jaw"], dtype=np.float32)

    frames = read_gray(mp4)
    n = frames.shape[0]
    jaw = jaw[:n]
    band = frames[:, ROI_ROWS[0]:ROI_ROWS[1], ROI_COLS[0]:ROI_COLS[1]]
    open_area = (band > BRIGHT).sum(axis=(1, 2)).astype(np.float32)

    print(f"[qa] {os.path.basename(mp4)}  {n} frames")
    print(f"[qa] mouth open area: min {open_area.min():.0f}  max {open_area.max():.0f}  "
          f"mean {open_area.mean():.1f}  (frames >300: {int((open_area > 300).sum())})")

    lags = {}
    for lag in range(-MAX_LAG, MAX_LAG + 1):
        x = jaw[max(0, lag): n + min(0, lag)]
        y = open_area[max(0, -lag): n - max(0, lag)]
        lags[lag] = round(corr(x, y), 3)
        print(f"[qa] lag {lag:+d}  r = {lags[lag]:+.3f}")

    best = max(lags, key=lambda k: lags[k])
    at_zero = lags[0]
    floor = float(np.mean([abs(v) for k, v in lags.items() if abs(k) == MAX_LAG]))
    ok = best == 0 and at_zero > 0.85
    print(f"[qa] peak lag {best:+d}  |  r@0 = {at_zero:.3f}  |  edge-lag floor {floor:.3f}")
    print(f"[qa] {'PASS' if ok else 'FAIL'} — picture mouth tracks the audio-derived jaw curve"
          if ok else f"[qa] FAIL — peak is off-centre ({best:+d}) or weak ({at_zero:.3f})")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
