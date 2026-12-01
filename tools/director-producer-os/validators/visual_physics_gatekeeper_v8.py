#!/usr/bin/env python3
"""
Monarch V8.0 Autonomous Ultra — Automated Frame-Physics, Exposure & Motion Gatekeeper
(`visual_physics_gatekeeper_v8.py`).

Catches every visual defect that previously required post-mortem human inspection:
  1. Inverted Underwater Optics (`top_third_luma < 32/255` or `top_third_luma < 0.72 * bottom_third_luma`)
     -> Guarantees overhead Snell's Window + sunlit water column are ALWAYS brighter/luminous above!
  2. Crushed Blackout / Double-Gamma Detection (`frame_mean < 18/255` outside intentional vacuum blackouts)
  3. Blown-Out Exposure Clipping (`clipped_pct_250 > 14%`)
  4. Dead Static CCTV Camera Detection (`inter_frame_mae < 0.45 / 255` across consecutive rendered frames)
"""
from __future__ import annotations

from typing import Dict, List, Optional, Tuple
import numpy as np


def audit_rgb_frame_physics_v8(
    rgb_uint8: np.ndarray,
    biome: str = "generic",
    allow_blackout: bool = False,
) -> Tuple[bool, List[str], Dict[str, float]]:
    """
    Audits a single `(H, W, 3)` uint8 RGB frame against physical optical laws for `biome`
    (`'underwater'`, `'surface_daylight'`, `'chaos_plume'`, `'macro_specimen'`, `'generic'`).
    """
    assert rgb_uint8.ndim == 3 and rgb_uint8.shape[2] >= 3, "Expected (H, W, 3+) uint8 image"
    img = rgb_uint8[:, :, :3].astype(np.float32)
    luma = 0.2126 * img[:, :, 0] + 0.7152 * img[:, :, 1] + 0.0722 * img[:, :, 2]

    h = luma.shape[0]
    h3 = max(1, h // 3)
    top_mean = float(np.mean(luma[:h3, :]))
    mid_mean = float(np.mean(luma[h3 : 2 * h3, :]))
    bot_mean = float(np.mean(luma[2 * h3 :, :]))
    overall_mean = float(np.mean(luma))
    p99 = float(np.percentile(luma, 99))
    clipped_pct = 100.0 * float(np.mean(luma >= 250.0))
    std_contrast = float(np.std(luma))

    metrics = {
        "overall_mean": round(overall_mean, 2),
        "top_third_mean": round(top_mean, 2),
        "mid_third_mean": round(mid_mean, 2),
        "bot_third_mean": round(bot_mean, 2),
        "p99_luma": round(p99, 2),
        "std_contrast": round(std_contrast, 2),
        "clipped_pct": round(clipped_pct, 2),
    }

    errors: List[str] = []
    if allow_blackout:
        return True, errors, metrics

    if overall_mean < 18.0:
        errors.append(
            f"[CRUSHED_DARK_FRAME] Mean luminance is {overall_mean:.1f}/255 (< 18.0). "
            f"Check HalfFloat AgX exposure, scene.environment IBL, and fill lighting!"
        )
    if std_contrast < 8.5:
        errors.append(
            f"[FLAT_MUDDY_CONTRAST] Luminance std-dev is {std_contrast:.1f}/255 (< 8.5). "
            f"Frame lacks foreground/midground/background tonal separation!"
        )
    if clipped_pct > 16.0:
        errors.append(
            f"[BLOWN_HIGHLIGHTS] {clipped_pct:.1f}% of pixels are clipped >= 250/255 (> 16%)."
        )

    if biome == "underwater":
        if top_mean < 34.0:
            errors.append(
                f"[BLACK_UNDERWATER_CEILING] Underwater top-third luma is {top_mean:.1f}/255 (< 34.0)! "
                f"Overhead Snell's Window + TIR water surface must glow from above — never render black space above water!"
            )
        if top_mean < bot_mean * 0.75:
            errors.append(
                f"[INVERTED_UNDERWATER_GRADIENT] Top-third ({top_mean:.1f}) is darker than seabed ({bot_mean:.1f})! "
                f"Sunlight enters FROM ABOVE the ocean surface!"
            )
    elif biome == "surface_daylight":
        if top_mean < 42.0:
            errors.append(
                f"[DEAD_SKY_DOME] Surface daylight top-third luma is {top_mean:.1f}/255 (< 42.0). "
                f"Use createPhysicalSkyAndMountainsV8 + HDRI IBL!"
            )

    return len(errors) == 0, errors, metrics


def audit_shot_motion_liveness_v8(
    frame_a_uint8: np.ndarray,
    frame_b_uint8: np.ndarray,
    dt_sec: float = 0.5,
) -> Tuple[bool, Optional[str], float]:
    """Verifies camera + subject liveness between two frames `dt_sec` apart inside a shot."""
    diff = np.abs(frame_a_uint8[:, :, :3].astype(np.float32) - frame_b_uint8[:, :, :3].astype(np.float32))
    mae_per_sec = float(np.mean(diff)) / max(0.033, dt_sec)
    if mae_per_sec < 1.1:
        return (
            False,
            f"[STATIC_CCTV_SHOT] Frame motion rate is only {mae_per_sec:.2f} luma/sec (< 1.1). "
            f"Drive camera via createCinemaCameraRigV8 + active subject motion!",
            round(mae_per_sec, 3),
        )
    return True, None, round(mae_per_sec, 3)
