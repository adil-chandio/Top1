#!/usr/bin/env python3
"""
MONARCH CAM V18 — Phase 0 Perceptual Realism Scorecard (V17 vs V18 vs Real References)

Metrics (identical protocol to V17 toy-look autopsy):
  - 512x512 center crop (9:16 V17 frames -> central square containing gears; 1:1 V18 -> full resize)
  - Radially averaged 2D FFT log10 power with Hann window:
      mid_band  = mean log10 P for f in [0.06, 0.20] cycles/px
      high_band = mean log10 P for f in [0.20, 0.42] cycles/px
      spectral_drop = mid_band - high_band   (Real nymph & SEM reference: ~3.42; V17 plastic: ~3.69)
  - Subject-masked variant (luma > 0.08, largest non-background mask) to remove black-background bias:
      subj_spectral_drop computed from masked luma filled with subject median outside mask.
  - HSV Saturation > 0.65 fraction (subject % and full-frame %) — V17 toy plastic: ~55%; real: ~18-30%
  - Laplacian std (micro-contrast / crispness) on subject pixels
  - Highlight clipping % (any RGB >= 254/255), luma p5/p95 & key:shadow dynamic range (p95/max(p20, 0.01))
"""
from __future__ import annotations

import json
import os
import sys

sys.path.insert(0, "/tmp/py")
import numpy as np
from PIL import Image
from scipy import ndimage
from skimage import color

ROOT = "/home/user/Top1"
EXP = os.path.join(ROOT, "exports/planthopper-gears-monarch-v18")
os.makedirs(EXP, exist_ok=True)

IMAGES = {
    "V17_s01_hook": "/tmp/v17_thumb_src/p0_01.png",
    "V17_s07_hero": "/tmp/v17_thumb_src/s07_hero.png",
    "V17_s02_wide": "/tmp/v17_thumb_src/fixed_s02.png",
    "V18_optical_s01": os.path.join(EXP, "V18_optical_s01.png"),
    "V18_optical_s02": os.path.join(EXP, "V18_optical_s02.png"),
    "V18_optical_s07": os.path.join(EXP, "V18_optical_s07.png"),
    "V18_optical_hero_34": os.path.join(EXP, "V18_optical_hero_34.png"),
    "V18_backlit_ruby": os.path.join(EXP, "V18_backlit_ruby.png"),
    "V18_sem_cambridge": os.path.join(EXP, "V18_sem_cambridge.png"),
    "REAL_nymph_macro_1": "/tmp/refs_v18/issus-coleoptratus-nymph-macro-photograp-1.jpg",
    "REAL_nymph_macro_2": "/tmp/refs_v18/issus-coleoptratus-nymph-macro-photograp-2.jpg",
    "REAL_cambridge_sem_1": "/tmp/refs_v18/sem_ref1.png",
    "REAL_cambridge_sem_2": "/tmp/refs_v18/issus-coleoptratus-gear-teeth-scanning-e-2.jpg",
}


def center_square_512(img: Image.Image, is_sem_ref=False) -> np.ndarray:
    w, h = img.size
    side = min(w, h)
    if is_sem_ref and h > w and abs(h / w - 1.18) < 0.15:
        # SEM ref 2 has a white scale-bar strip at the bottom (~12% height) — crop above it
        img = img.crop((0, 0, w, int(h * 0.88)))
        w, h = img.size
        side = min(w, h)
    x0 = (w - side) // 2
    y0 = (h - side) // 2
    sq = img.crop((x0, y0, x0 + side, y0 + side)).resize((512, 512), Image.Resampling.LANCZOS)
    return np.asarray(sq, dtype=np.float32) / 255.0


def radial_logpower(luma: np.ndarray):
    """1D radial power spectrum: azimuthal MEAN power per 1-px radial bin, THEN natural log."""
    win = np.outer(np.hanning(512), np.hanning(512))
    F = np.fft.fftshift(np.fft.fft2((luma - luma.mean()) * win))
    P = (np.abs(F) ** 2) + 1e-12
    fy = np.fft.fftshift(np.fft.fftfreq(512))[:, None]
    fx = np.fft.fftshift(np.fft.fftfreq(512))[None, :]
    fr = np.sqrt(fx * fx + fy * fy)
    df = 1.0 / 512.0
    edges = np.arange(0.0, 0.5 + df, df)
    idx = np.clip((fr / df).astype(np.int32), 0, len(edges) - 2)
    sums = np.bincount(idx.ravel(), weights=P.ravel(), minlength=len(edges))
    cnts = np.bincount(idx.ravel(), minlength=len(edges))
    prof = (sums / np.maximum(cnts, 1) + 1e-12)[: len(edges) - 1]
    centers = 0.5 * (edges[:-1] + edges[1:])
    mid_m = (centers >= 0.06) & (centers < 0.20)
    hi_m = (centers >= 0.20) & (centers <= 0.42)
    mid = float(np.mean(np.log(prof[mid_m])))
    hi = float(np.mean(np.log(prof[hi_m])))
    return mid, hi, mid - hi


def analyze(name: str, path: str) -> dict:
    im = Image.open(path).convert("RGB")
    rgb = center_square_512(im, is_sem_ref=("sem_2" in name))
    hsv = color.rgb2hsv(rgb)
    luma = 0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]
    mid, hi, drop = radial_logpower(luma)

    is_sem = ("sem" in name.lower())
    # Subject mask: above dark background floor (for SEM refs almost everything is subject)
    if "REAL_cambridge" in name:
        subj = luma > 0.10
    else:
        subj = luma > 0.085
        subj = ndimage.binary_closing(subj, iterations=3)
    subj_frac = float(subj.mean())
    if subj_frac < 0.05:
        subj = np.ones_like(subj, dtype=bool)
        subj_frac = 1.0

    filled = luma.copy()
    filled[~subj] = np.median(luma[subj])
    smid, shi, sdrop = radial_logpower(filled)

    lap = ndimage.laplace(luma)
    lap_std_subj = float(lap[subj].std())
    sat = hsv[..., 1]
    sat_hi_subj = float((sat[subj] > 0.65).mean() * 100.0)
    sat_hi_full = float((sat > 0.65).mean() * 100.0)
    mean_sat_subj = float(sat[subj].mean())
    clip_pct = float((rgb.max(axis=2)[subj] >= 254.0 / 255.0).mean() * 100.0)
    p5, p20, p50, p95 = [float(np.percentile(luma[subj], q)) for q in (5, 20, 50, 95)]
    dyn_ratio = float(p95 / max(p20, 0.008))

    gates = {}
    if name.startswith("V18_optical") or name.startswith("V18_backlit"):
        gates["sat_gt_065_le_30pct"] = sat_hi_subj <= 30.0 + 1e-6
        gates["mean_sat_biological_026_048"] = 0.26 <= mean_sat_subj <= 0.48
        gates["clip_le_8pct"] = clip_pct <= 8.0
        gates["dyn_range_ge_3_5"] = dyn_ratio >= 3.5
        if name in ("V18_optical_hero_34", "V18_backlit_ruby"):
            gates["spectral_drop_near_real_342"] = abs(drop - 3.42) <= 0.35
    elif name.startswith("V18_sem"):
        gates["lap_std_ge_real_band"] = lap_std_subj >= 0.030
        gates["sem_drop_near_real_342"] = abs(drop - 3.42) <= 0.25

    return {
        "logP_mid": round(mid, 4),
        "logP_high": round(hi, 4),
        "spectral_drop_full": round(drop, 4),
        "spectral_drop_subject": round(sdrop, 4),
        "sat_gt_0.65_subj_pct": round(sat_hi_subj, 2),
        "sat_gt_0.65_full_pct": round(sat_hi_full, 2),
        "mean_sat_subj": round(mean_sat_subj, 4),
        "lap_std_subj": round(lap_std_subj, 5),
        "clip_subj_pct": round(clip_pct, 3),
        "subj_luma_p5_p20_p50_p95": [round(p5, 4), round(p20, 4), round(p50, 4), round(p95, 4)],
        "dyn_range_p95_over_p20": round(dyn_ratio, 3),
        "subj_frac": round(subj_frac, 4),
        "gates": gates,
        "pass": all(gates.values()) if gates else None,
    }


def main():
    out = {}
    print(f"{'IMAGE':24s} | {'dropF':>6s} {'dropS':>6s} | {'meanSat':>7s} {'Sat>.65':>8s} | {'LapStd':>7s} | {'Clip%':>6s} | {'DynR':>6s} | PASS")
    print("-" * 108)
    for name, p in IMAGES.items():
        if not os.path.exists(p):
            print(f"MISSING {name}: {p}")
            continue
        m = analyze(name, p)
        out[name] = m
        print(
            f"{name:24s} | {m['spectral_drop_full']:6.2f} {m['spectral_drop_subject']:6.2f} | "
            f"{m['mean_sat_subj']:7.3f} {m['sat_gt_0.65_subj_pct']:7.2f}% | {m['lap_std_subj']:7.4f} | {m['clip_subj_pct']:5.2f}% | "
            f"{m['dyn_range_p95_over_p20']:6.2f} | {m['pass']}"
        )
    ref_drops = [out[k]["spectral_drop_full"] for k in out if k.startswith("REAL_cambridge")]
    summary = {
        "protocol": "512x512 center-crop LANCZOS, Hann-window 1D radial-bin mean-power natural-log FFT (mid 0.06-0.20 vs high 0.20-0.42 cyc/px), subject-masked HSV/Laplacian",
        "real_sem_mean_drop_full": round(float(np.mean(ref_drops)), 4),
        "target_spectral_drop": "3.42 +/- 0.08 (loose diagnostic band +/-0.25 for framing differences)",
        "target_sat_gt_065_subj_pct": "<= 30.0",
        "metrics": out,
    }
    with open(os.path.join(EXP, "scorecard_v18.json"), "w") as f:
        json.dump(summary, f, indent=2)
    print(f"\n[SCORECARD] Wrote {os.path.join(EXP, 'scorecard_v18.json')} (real SEM mean full drop = {summary['real_sem_mean_drop_full']:.3f})")


if __name__ == "__main__":
    main()
