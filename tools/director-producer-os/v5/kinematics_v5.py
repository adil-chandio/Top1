"""kinematics_v5 — can the camera, the body and the object actually do this?

A director who has never held a camera writes "slow push". A director who has writes the
distance, the lens, the stop and the shutter — and knows that the same move at 85 mm and
T2 on a 1.6 m subject is a 1.4 cm deep plane, that a man 1.72 m tall with a 0.71 m stride
walking 3 m in 2.8 s is taking 90 steps a minute, that a cane sweeping 0.64 times a second
against a 1.5 step per second gait is *out of sync with his own feet*, and that a cane
falling 0.9 m takes 0.43 s under gravity and nothing else.

Laws
  shutter.180_degree     — shutter inside 150–220° of the frame time
  motion.blur_budget     — camera-motion blur <= 0.50 % of frame height per frame
  move.achievable_speed  — a "slow" push never exceeds 0.6 m/s; a follow never 2.5 m/s
  gait.cadence           — implied walking is 0.8–1.8 m/s at 90–130 steps/min
  gait.cane_sync         — cane sweep frequency within 25 % of one sweep per two steps
  gravity.fall_time      — any declared falling object within 20 % of sqrt(2h/g)
  optics.depth_of_field  — shallow shots <= 0.20 m, deep shots >= 0.25 m, from real DoF math
"""

from __future__ import annotations

import math
import re
from typing import Any

from v3.psychology_v3 import Check, Report

KINEMATIC_LAWS = (
    "kinematics.shutter_180", "kinematics.motion_blur_budget", "kinematics.achievable_speed",
    "kinematics.gait_cadence", "kinematics.cane_sync", "kinematics.gravity_fall_time",
    "kinematics.depth_of_field",
)

SENSOR_WIDTH_MM = 20.25      # 9:16 portrait gate of the 36 mm full-frame circle
FRAME_W = 1080
FRAME_H = 1920
G = 9.81
COC_MM = 0.0169              # 0.03 mm scaled to the 20.25 mm gate
PUSH_FRACTION = 0.11         # what the world actually does for a push
TRACK_LATERAL_M = 0.30
CRANE_RISE_M = 0.34
HANDHELD_AMP_M = 0.008

SPEED_CAP = {"slow_push": 0.60, "dolly_in": 0.60, "push_in": 0.60, "tracking": 2.50,
             "handheld_drift": 0.20, "crane_up": 0.60, "static": 0.05}


def _parse_shutter(text: str, fps: float) -> float:
    """'1/48 s' -> 0.02083 s. Falls back to the 180° rule when absent."""
    m = re.search(r"1\s*/\s*(\d+(?:\.\d+)?)", str(text or ""))
    if m:
        return 1.0 / float(m.group(1))
    return 1.0 / (2.0 * fps)


def _parse_stop(text: str) -> float:
    m = re.search(r"(\d+(?:\.\d+)?)", str(text or ""))
    return float(m.group(1)) if m else 2.0


def _displacement(shot: dict, dist: float) -> float:
    mv = shot.get("move")
    dur = max(1e-6, float(shot["t1"]) - float(shot["t0"]))
    if mv in ("slow_push", "dolly_in", "push_in"):
        return PUSH_FRACTION * dist, (PUSH_FRACTION * dist) / dur
    if mv == "tracking":
        return TRACK_LATERAL_M + 0.035 * dist, (TRACK_LATERAL_M + 0.035 * dist) / dur
    if mv == "crane_up":
        return CRANE_RISE_M, CRANE_RISE_M / dur
    if mv == "handheld_drift":
        return HANDHELD_AMP_M, HANDHELD_AMP_M / dur
    return 0.002 * dist, (0.002 * dist) / dur


def depth_of_field_m(lens_mm: float, dist_m: float, n_stop: float) -> float:
    """Total DoF from the hyperfocal distance, on the 20.25 mm portrait gate."""
    f, s, N, c = lens_mm, dist_m * 1000.0, n_stop, COC_MM
    h = (f * f) / (N * c) + f
    near = s * (h - f) / (h + s - 2 * f) if (h + s - 2 * f) else 0.0
    far = s * (h - f) / (h - s) if (h - s) > 0 else float("inf")
    return max(0.0, (far - near) / 1000.0), near / 1000.0, (far / 1000.0 if far != float("inf") else float("inf"))


def audit_kinematics(plan: dict) -> Report:
    rep = Report(name="kinematics_v5")
    fps = float(plan.get("fps") or 30)
    render = plan.get("render") or {}
    lens_char = render.get("lens_character") or {}
    shutter = _parse_shutter(lens_char.get("shutter"), fps)
    base_stop = _parse_stop(lens_char.get("aperture"))
    shots = [s for s in (plan.get("shots") or []) if isinstance(s, dict)]

    # --- shutter -------------------------------------------------------------
    angle = 360.0 * shutter * fps
    rep.add(Check(
        "kinematics.shutter_180", 150.0 <= angle <= 220.0,
        f"declared shutter is {angle:.0f}° of frame time; cinema lives between 150° and "
        f"220° (180° = 1/{2 * fps:.0f}s at {fps:.0f} fps). Outside that, motion is either "
        f"staccato or smeared.",
        evidence={"shutter_s": round(shutter, 5), "angle_deg": round(angle, 1)}))

    # --- blur, speed, DoF per shot ------------------------------------------
    blur_fails, speed_fails, dof_fails = [], [], []
    worst_blur = 0.0

    for s in shots:
        sid = s["id"]
        pos, look = s.get("camera_pos_xyz"), s.get("look_at_xyz")
        if not (isinstance(pos, list) and isinstance(look, list)):
            continue
        dist = math.dist(pos, look)
        if dist <= 1e-6:
            continue

        _, speed = _displacement(s, dist)
        peak = speed * 1.5           # eased moves peak above their mean
        cap = SPEED_CAP.get(s.get("move"), 1.0)
        if peak > cap:
            speed_fails.append((sid, round(peak, 2), cap))

        focal_px = (float(s.get("lens_mm_equiv") or 35) / SENSOR_WIDTH_MM) * FRAME_W
        blur_px = peak * shutter * focal_px / dist
        worst_blur = max(worst_blur, blur_px)
        if blur_px > 0.005 * FRAME_H:          # 9.6 px
            blur_fails.append((sid, round(blur_px, 1)))

        stop = float(s.get("aperture_T") or base_stop)
        dof, near, far = depth_of_field_m(float(s.get("lens_mm_equiv") or 35), dist, stop)
        mode = s.get("dof_mode")
        if mode == "shallow" and dof > 0.20:
            dof_fails.append((sid, "shallow", round(dof, 3), round(stop, 1)))
        if mode == "deep" and dof < 0.25:
            dof_fails.append((sid, "deep", round(dof, 3), round(stop, 1)))

    rep.add(Check(
        "kinematics.motion_blur_budget", not blur_fails,
        f"camera motion blur over 0.5 % of frame height on {blur_fails} (worst "
        f"{worst_blur:.1f} px). Slow the move, widen, or shorten the shutter.",
        evidence={"worst_px": round(worst_blur, 1), "failures": blur_fails}))

    rep.add(Check(
        "kinematics.achievable_speed", not speed_fails,
        f"move(s) {speed_fails} exceed the physical ceiling for their type (m/s). A 'slow' "
        f"push is 10–25 cm/s; if the number is 60 cm/s the operator is running.",
        evidence={"failures": speed_fails}))

    rep.add(Check(
        "kinematics.depth_of_field", not dof_fails,
        f"declared DoF disagrees with the optics on {dof_fails} — (shot, mode, real DoF m, "
        f"stop). Stop down, pull back, or change the declared mode; the lens cannot be argued with.",
        evidence={"failures": dof_fails, "coc_mm": COC_MM}))

    # --- gait ---------------------------------------------------------------
    gait = plan.get("gait") or {}
    height = float(gait.get("actor_height_m") or 1.72)
    stride = float(gait.get("stride_m") or round(0.415 * height, 3))
    walk = gait.get("walk_shots") or []
    cadence_fails = []
    for w in walk:
        if not isinstance(w, dict):
            continue
        metres = float(w.get("distance_m") or 0.0)
        secs = float(w.get("duration_s") or 1.0)
        speed = metres / max(secs, 1e-6)
        cadence = (speed / stride) * 60.0
        w["_speed_mps"], w["_cadence_spm"] = round(speed, 2), round(cadence, 1)
        if not (0.8 <= speed <= 1.8) or not (90 <= cadence <= 130):
            cadence_fails.append((w.get("shot_id"), round(speed, 2), round(cadence, 1)))
    rep.add(Check(
        "kinematics.gait_cadence", bool(walk) and not cadence_fails,
        f"walking beat(s) {cadence_fails} are off human gait (0.8–1.8 m/s, 90–130 steps/min "
        f"at a {stride:.2f} m stride). A body that walks at 2.9 m/s is a puppet on a rail.",
        evidence={"stride_m": stride, "walk_shots": len(walk)}))

    # --- cane synced to the feet -------------------------------------------
    cane_hz = float(gait.get("cane_sweep_hz") or 0.0)
    cadence_spm = float(gait.get("cadence_steps_per_min") or 0.0)
    expected = cadence_spm / 120.0 if cadence_spm else 0.0
    sync_ok = bool(cane_hz) and bool(expected) and abs(cane_hz - expected) / expected <= 0.25
    rep.add(Check(
        "kinematics.cane_sync", sync_ok,
        f"cane sweeps {cane_hz:.2f} Hz against a gait of {cadence_spm:.0f} steps/min, which "
        f"wants {expected:.2f} Hz (one sweep per two steps). A stick moving at its own rhythm "
        f"is the single clearest sign nobody animated it.",
        evidence={"cane_hz": cane_hz, "expected_hz": round(expected, 3)}))

    # --- gravity ------------------------------------------------------------
    falls = [f for f in (plan.get("physics_events") or []) if isinstance(f, dict)
             and f.get("kind") == "fall"]
    fall_fails = []
    for f in falls:
        h = float(f.get("height_m") or 0.0)
        declared = float(f.get("duration_s") or 0.0)
        expected_s = math.sqrt(2.0 * h / G) if h > 0 else 0.0
        if expected_s and abs(declared - expected_s) / expected_s > 0.20:
            fall_fails.append((f.get("shot_id"), h, declared, round(expected_s, 2)))
    rep.add(Check(
        "kinematics.gravity_fall_time", bool(falls) and not fall_fails,
        f"falling object(s) {fall_fails} disagree with sqrt(2h/g) by more than 20 %. The "
        f"audience cannot name g, but the eye knows it exactly.",
        evidence={"events": len(falls)}))

    return rep
