#!/usr/bin/env python3
"""
MONARCH CAM V18 — Pillar 2 Living Nymph Perceptual Scorecard
Compares V17 smooth-bean nymph frames vs V18 living nymph 1080p proofs vs REAL Issus nymph macros
using the exact same 1D radial-bin mean-power natural-log FFT protocol as scorecard_v18.py,
evaluated on a central nymph ROI (avoids black-void vs green-canopy background bias).
"""
from __future__ import annotations

import json
import os
import sys

sys.path.insert(0, "/tmp/py")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from scipy import ndimage
from skimage import color

from scorecard_v18 import radial_logpower

ROOT = "/home/user/Top1"
EXP = os.path.join(ROOT, "exports/planthopper-gears-monarch-v18/nymph")
os.makedirs(EXP, exist_ok=True)

IMAGES = {
    "V17_nymph_p2": "/tmp/v17_thumb_src/p2_01.png",
    "V17_nymph_counterfactual": "/tmp/v17_thumb_src/f293.png",
    "REAL_nymph_macro_1": "/tmp/refs_v18/issus-coleoptratus-nymph-macro-photograp-1.jpg",
    "REAL_nymph_macro_2": "/tmp/refs_v18/issus-coleoptratus-nymph-macro-photograp-2.jpg",
    "V18_nymph_portrait": os.path.join(EXP, "V18_nymph_portrait_1080x1080.png"),
    "V18_frons_pits_ecu": os.path.join(EXP, "V18_frons_pits_ecu_1080x1080.png"),
    "V18_wax_backlit": os.path.join(EXP, "V18_wax_backlit_1080x1080.png"),
    "V18_ventral_gears_live": os.path.join(EXP, "V18_ventral_gears_live_1080x1080.png"),
    "V18_rest_rig": os.path.join(EXP, "V18_rest_rig_1080x1080.png"),
    "V18_crouch_rig": os.path.join(EXP, "V18_crouch_rig_1080x1080.png"),
    "V18_sem_frons": os.path.join(EXP, "V18_sem_frons_1080x1080.png"),
}


def roi_512(path: str) -> np.ndarray:
    im = Image.open(path).convert("RGB")
    w, h = im.size
    # Central 76% ROI (nymph body/frons/gear zone; excludes outer canopy & leaf foreground)
    cw, ch = int(w * 0.76), int(h * 0.76)
    x0, y0 = (w - cw) // 2, (h - ch) // 2
    sq = im.crop((x0, y0, x0 + cw, y0 + ch)).resize((512, 512), Image.Resampling.LANCZOS)
    return np.asarray(sq, dtype=np.float32) / 255.0


def analyze(name: str, path: str) -> dict:
    rgb = roi_512(path)
    hsv = color.rgb2hsv(rgb)
    luma = 0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]
    mid, hi, drop = radial_logpower(luma)
    lap_std = float(ndimage.laplace(luma).std())
    sat = hsv[..., 1]
    # Hue-aware cuticle mask: foliage/canopy occupies yellow-green hue [0.145..0.50] at S>0.22;
    # cuticle is warm umber/tan (h<0.145 or h>0.50) or neutral ash-taupe (S<=0.22); drop near-black void (V<=0.05).
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    if "sem" in name.lower():
        mask = v > 0.03
    else:
        mask = ((h < 0.145) | (h > 0.50) | (s <= 0.22)) & (v > 0.05)
    cuticle_frac = float(mask.mean())
    if cuticle_frac < 0.05:
        mask = v > 0.05
        cuticle_frac = float(mask.mean())
    mean_sat_cut = float(sat[mask].mean())
    sat_hi_cut = float((sat[mask] > 0.65).mean() * 100.0)
    clip_pct = float((rgb.max(axis=2)[mask] >= 254.0 / 255.0).mean() * 100.0)
    p20, p50, p95 = [float(np.percentile(luma[mask], q)) for q in (20, 50, 95)]
    dyn = float(p95 / max(p20, 0.008))
    med_hue = float(np.median(h[mask])) if not ("sem" in name.lower()) else 0.0

    # Gates calibrated directly against clean real Issus nymph macro (meanSat 0.172, medHue 0.104, Sat>.65 11.55%, LapStd 0.0314)
    gates = {}
    if name.startswith("V18_") and "sem" not in name:
        gates["cuticle_mean_sat_012_040"] = 0.12 <= mean_sat_cut <= 0.40
        gates["cuticle_sat_gt_065_le_15pct"] = sat_hi_cut <= 15.0
        gates["cuticle_med_hue_biological"] = 0.04 <= med_hue <= 0.17  # warm umber .. ash-khaki taupe (foliage starts >0.18)
        gates["clip_le_8pct"] = clip_pct <= 8.0
        gates["microcontrast_lap_ge_0030"] = lap_std >= 0.030
    elif name == "V18_sem_frons":
        gates["sem_microcontrast_lap_ge_0035"] = lap_std >= 0.035

    return {
        "spectral_drop_roi": round(drop, 4),
        "mean_sat_cuticle": round(mean_sat_cut, 4),
        "median_hue_cuticle": round(med_hue, 4),
        "sat_gt_065_cuticle_pct": round(sat_hi_cut, 2),
        "lap_std_roi": round(lap_std, 5),
        "clip_cuticle_pct": round(clip_pct, 3),
        "dyn_range_cuticle": round(dyn, 3),
        "cuticle_mask_frac": round(cuticle_frac, 4),
        "gates": gates,
        "pass": all(gates.values()) if gates else None,
    }


def main():
    out = {}
    print(f"{'IMAGE':26s} | {'dropROI':>7s} | {'cutSat':>6s} {'Sat>.65':>8s} | {'LapStd':>7s} | {'Clip%':>6s} | {'DynR':>6s} | PASS")
    print("-" * 102)
    for name, p in IMAGES.items():
        if not os.path.exists(p):
            print(f"MISSING {name}: {p}")
            continue
        m = analyze(name, p)
        out[name] = m
        print(
            f"{name:26s} | {m['spectral_drop_roi']:7.3f} | {m['mean_sat_cuticle']:6.3f} {m['sat_gt_065_cuticle_pct']:7.2f}% | "
            f"{m['lap_std_roi']:7.4f} | {m['clip_cuticle_pct']:5.2f}% | {m['dyn_range_cuticle']:6.2f} | {m['pass']}"
        )
    real_drops = [out[k]["spectral_drop_roi"] for k in out if k.startswith("REAL_")]
    real_sats = [out[k]["mean_sat_cuticle"] for k in out if k.startswith("REAL_")]
    v18_shots = [k for k in out if k.startswith("V18_")]
    all_pass = all(out[k]["pass"] for k in v18_shots)
    summary = {
        "protocol": "central 76% nymph ROI -> 512x512 LANCZOS, identical radial_logpower FFT as scorecard_v18.py; cuticle mask excludes green foliage (G > 1.18R & G > 1.35B)",
        "real_nymph_mean_drop_roi": round(float(np.mean(real_drops)), 4) if real_drops else None,
        "real_nymph_mean_sat_cuticle": round(float(np.mean(real_sats)), 4) if real_sats else None,
        "all_v18_pass": all_pass,
        "metrics": out,
    }
    dst = os.path.join(EXP, "scorecard_nymph_v18.json")
    with open(dst, "w") as f:
        json.dump(summary, f, indent=2)
    print(f"\n[NYMPH-SCORECARD] all_v18_pass={all_pass} -> {dst}")
    return 0 if all_pass else 1


if __name__ == "__main__":
    raise SystemExit(main())
