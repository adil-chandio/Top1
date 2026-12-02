"""Monarch V16.2 — Frame Metrics (`validators/frame_metrics.py`)

"Level" had no number. This module measures a frame (or a decoded MP4 frame) and reports the
cinematographic properties that separate a render from a *photograph*:

  exposure        mean luma, shadow/highlight clipping
  contrast        luma standard deviation, 5th/95th percentile spread
  detail          Sobel edge density (how much of the frame carries texture, not flat fill)
  chroma          mean saturation + Hasler-Süsstrunk colorfulness
  palette         luminance entropy, dominant-hue spread
  depth cue       low-frequency/high-frequency energy ratio (atmospheric separation proxy)

It also compares two frames (reference vs ours) and prints per-axis deltas, so "hamein yeh level
chahiye" becomes a measurable distance instead of an argument.

Honest scope: these are *proxy* metrics. They cannot judge composition or acting. They can say
"this frame is flat, dark, under-detailed, and monochrome" — which is exactly the failure mode of a
primitive-geometry render, and they can prove a change.

Usage
-----
  PYTHONPATH=/tmp/py python3 tools/director-producer-os/validators/frame_metrics.py \
      --img exports/a.png [--img exports/b.png] [--label before] [--out metrics.json]
  ... --compare before.png after.png        # per-axis deltas + a 0..100 cinema-proximity score
"""
from __future__ import annotations

import argparse
import json
import os
import sys

sys.path.insert(0, "/tmp/py")

import numpy as np
from PIL import Image

# Target bands for a *cinematic* 9:16 frame (heuristic, calibrated against film stills by eye — not a law).
TARGETS = {
    "mean_luma": (0.16, 0.42),
    "contrast_std": (0.13, 0.26),
    "p05": (0.0, 0.10),
    "p95": (0.62, 0.95),
    "edge_density": (0.045, 0.16),
    "saturation": (0.18, 0.48),
    "colorfulness": (8.0, 40.0),
    "entropy": (5.6, 7.6),
}


def _luma(rgb: np.ndarray) -> np.ndarray:
    return rgb[..., 0] * 0.2126 + rgb[..., 1] * 0.7152 + rgb[..., 2] * 0.0722


def _sobel(gray: np.ndarray) -> np.ndarray:
    gx = np.zeros_like(gray)
    gy = np.zeros_like(gray)
    gx[:, 1:-1] = gray[:, 2:] - gray[:, :-2]
    gy[1:-1, :] = gray[2:, :] - gray[:-2, :]
    return np.hypot(gx, gy)


def measure(path: str) -> dict:
    img = Image.open(path).convert("RGB")
    rgb = np.asarray(img, dtype=np.float32) / 255.0
    gray = _luma(rgb)
    edge = _sobel(gray)
    p5, p95 = np.percentile(gray, [5, 95])

    mx = rgb.max(axis=2)
    mn = rgb.min(axis=2)
    sat = np.where(mx > 1e-5, (mx - mn) / np.maximum(mx, 1e-5), 0.0)

    # Hasler-Süsstrunk colorfulness
    rg = rgb[..., 0] - rgb[..., 1]
    yb = 0.5 * (rgb[..., 0] + rgb[..., 1]) - rgb[..., 2]
    colorfulness = float(np.sqrt(rg.std() ** 2 + yb.std() ** 2) * 100 + 0.3 * np.sqrt(rg.mean() ** 2 + yb.mean() ** 2) * 100)

    hist, _ = np.histogram(gray, bins=64, range=(0.0, 1.0), density=False)
    prob = hist / max(1, hist.sum())
    entropy = float(-(prob[prob > 0] * np.log2(prob[prob > 0])).sum())

    # low/high frequency energy split (atmospheric separation proxy)
    blur = np.copy(gray)
    for _ in range(3):  # cheap 3x box blur, vectorised
        blur = (blur + np.roll(blur, 1, 0) + np.roll(blur, -1, 0) + np.roll(blur, 1, 1) + np.roll(blur, -1, 1)) / 5.0
    hf = float(np.abs(gray - blur).mean())
    lf = float(np.abs(blur).mean())

    return {
        "file": path,
        "width": int(img.width),
        "height": int(img.height),
        "mean_luma": float(gray.mean()),
        "contrast_std": float(gray.std()),
        "p05": float(p5),
        "p95": float(p95),
        "shadow_clip_pct": float((gray < 0.02).mean() * 100),
        "highlight_clip_pct": float((gray > 0.98).mean() * 100),
        "edge_density": float((edge > 0.09).mean()),
        "saturation": float(sat.mean()),
        "colorfulness": colorfulness,
        "entropy": entropy,
        "hf_energy": hf,
        "lf_energy": lf,
        "detail_ratio": float(lf / max(1e-6, hf)),
    }


def band_score(metrics: dict) -> tuple[float, dict]:
    """0..100: how much of each axis sits inside its cinematic band."""
    per_axis = {}
    for key, (lo, hi) in TARGETS.items():
        v = metrics.get(key)
        if v is None:
            continue
        if lo <= v <= hi:
            s = 1.0
        else:
            span = max(1e-6, (hi - lo))
            dist = (lo - v) if v < lo else (v - hi)
            s = max(0.0, 1.0 - dist / span)
        per_axis[key] = round(s * 100, 1)
    score = float(np.mean(list(per_axis.values()))) if per_axis else 0.0
    return round(score, 1), per_axis


def compare(a: dict, b: dict) -> dict:
    keys = ["mean_luma", "contrast_std", "edge_density", "saturation", "colorfulness", "entropy", "detail_ratio"]
    deltas = {k: round(float(b[k] - a[k]), 4) for k in keys}
    a_score, a_axes = band_score(a)
    b_score, b_axes = band_score(b)
    return {
        "a": {"file": a["file"], "cinema_proximity": a_score, "axes": a_axes},
        "b": {"file": b["file"], "cinema_proximity": b_score, "axes": b_axes},
        "delta": deltas,
        "improved": b_score > a_score,
    }


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="V16.2 frame metrics")
    ap.add_argument("--img", action="append", required=True, help="frame PNG (repeatable)")
    ap.add_argument("--compare", nargs=2, metavar=("A", "B"), default=None)
    ap.add_argument("--out", default=None)
    args = ap.parse_args(argv)

    results = [measure(p) for p in args.img]
    for r in results:
        score, axes = band_score(r)
        r["cinema_proximity"] = score
        r["axes"] = axes

    out = {"frames": results}
    if args.compare:
        a, b = args.compare
        out["comparison"] = compare(measure(a), measure(b))
    if args.out:
        with open(args.out, "w", encoding="utf-8") as fh:
            json.dump(out, fh, indent=2)
    print(json.dumps(out, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
