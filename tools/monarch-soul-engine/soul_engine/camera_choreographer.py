"""Camera Choreographer — the shot-planning brain.

StorySpine -> deterministic shot plan that satisfies the MEASURED cadence gates
(V3 s4.4) and the optical laws (AGENTS.md laws 2-4):

  - first cut < 1.0 s; ASL <= 1.5 s inside first 10 s, <= 2.2 s overall (shorts)
  - CPM >= 30 (ideal 40-50); 33 s short carries 20-26 shots
  - longest static shot <= 3.0 s
  - 180-degree axis: flips ONLY across whip / bullet-time transitions
  - 30-degree separation: consecutive same-purpose shots jump >= 2 lens steps
    OR change move type
  - motion blur strictly zeroed across every shot cut (180-degree shutter)
  - loop seam: final shot mirrors shot 0 so the Short loops invisibly

Every shot names the real SDK hook it must be executed with
(createCinemaCameraRig / evaluatePhysicalCameraRig / warpBulletTimeFrame,
CinematicCurves speed curves, lensMmToThreeFovY optics).
"""

from __future__ import annotations

import random

try:
    from .psychology import (
        AXIS_SIDES, LENS_KIT_MM, MOTION_BLUR_ZERO_AT_CUT, MOVE_LIBRARY,
        SHUTTER_DEGREES, SHOTS_33S_MAX, SHOTS_33S_MIN,
        ASL_FIRST10_MAX_S, ASL_OVERALL_MAX_S, CPM_IDEAL_MIN, CPM_IDEAL_MAX,
        CPM_MIN, FIRST_CUT_MAX_S, LONGEST_STATIC_MAX_S, BULLET_TIME_HZ,
        RESTITUTION_BOUNCE,
    )
except ImportError:  # direct script execution
    from psychology import (
        AXIS_SIDES, LENS_KIT_MM, MOTION_BLUR_ZERO_AT_CUT, MOVE_LIBRARY,
        SHUTTER_DEGREES, SHOTS_33S_MAX, SHOTS_33S_MIN,
        ASL_FIRST10_MAX_S, ASL_OVERALL_MAX_S, CPM_IDEAL_MIN, CPM_IDEAL_MAX,
        CPM_MIN, FIRST_CUT_MAX_S, LONGEST_STATIC_MAX_S, BULLET_TIME_HZ,
        RESTITUTION_BOUNCE,
    )

__all__ = ["CameraChoreographer"]

# purpose -> (preferred lens list, preferred moves)
_BEAT_LANGUAGE = {
    "cold_open":              ([24, 35], ["WHIP_PAN", "BULLET_TIME_ARC"]),
    "setup_stakes":           ([35, 50], ["STATIC", "PUSH_IN"]),
    "question_open_loop":     ([50, 85], ["PUSH_IN", "ORBIT_30"]),
    "escalation":             ([35, 50, 85], ["PUSH_IN", "ORBIT_30", "HANDHELD_IMPACT"]),
    "false_climax":           ([24, 35], ["DOLLY_ZOOM_VERTIGO", "PUSH_IN"]),
    "doubt_pattern_interrupt": ([50, 85], ["STATIC", "PULL_OUT"]),
    "twist_wtf":              ([24, 35], ["BULLET_TIME_ARC", "WHIP_PAN"]),
    "payoff_proof":           ([50, 85], ["TOP_DOWN_REVEAL", "STATIC"]),
    "meaning_lock":           ([85], ["STATIC"]),
    "loop_back":              ([24, 35], ["PULL_OUT"]),
}


class CameraChoreographer:
    def __init__(self, story: dict, aspect: str = "9:16", seed: int | None = None):
        if aspect not in ("9:16", "16:9"):
            raise ValueError("aspect must be 9:16 or 16:9")
        self.story = story
        self.aspect = aspect
        self.seed = story.get("seed", 7) if seed is None else int(seed)
        self.rng = random.Random(self.seed)

    def build(self) -> dict:
        duration = self.story["duration_s"]
        beats = self.story["beats"]
        short_mode = self.aspect == "9:16" and duration <= 90.0

        # CPM target inside the measured ideal band (V3 s4.4)
        cpm_target = min(CPM_IDEAL_MAX, max(CPM_IDEAL_MIN, 42.0)) if short_mode else 16.0
        total_shots = max(10, int(round(duration * cpm_target / 60.0)))
        if short_mode:
            total_shots = max(SHOTS_33S_MIN * duration // 33,
                              min(int(round(duration * cpm_target / 60.0)),
                                  SHOTS_33S_MAX * duration // 33 + 1))

        weights = [0.85 if i == 0 else (1.0 if self._shot_end(i, total_shots, duration) <= 10.0 else 1.35)
                   for i in range(total_shots)]
        raw = [w / sum(weights) * duration for w in weights]
        durs = self._shape_durations(raw, short_mode)

        shots, axis = [], AXIS_SIDES[0]
        prev_lens_idx = prev_move = None
        prev_purpose = None
        for i, d in enumerate(durs):
            t_start = round(sum(durs[:i]), 3)
            t_end = round(t_start + d, 3)
            beat = self._beat_at(beats, t_start)
            purpose = beat["purpose"]
            lenses, moves = _BEAT_LANGUAGE.get(purpose, _BEAT_LANGUAGE["setup_stakes"])

            lens_mm = self.rng.choice(lenses)
            move = self.rng.choice(moves)

            # 30-degree separation discipline
            if prev_purpose == purpose and prev_lens_idx is not None:
                idx = LENS_KIT_MM.index(lens_mm)
                if abs(idx - prev_lens_idx) < 2 and move == prev_move:
                    alt = [m for m in LENS_KIT_MM
                           if abs(LENS_KIT_MM.index(m) - prev_lens_idx) >= 2]
                    lens_mm = self.rng.choice(alt) if alt else LENS_KIT_MM[-1]
                    if abs(LENS_KIT_MM.index(lens_mm) - prev_lens_idx) < 2:
                        move = next(m for m in moves if m != prev_move)

            # 180-degree axis: flip only across disruption transitions
            if move in ("WHIP_PAN", "BULLET_TIME_ARC"):
                axis = AXIS_SIDES[1] if axis == AXIS_SIDES[0] else AXIS_SIDES[0]

            rig, curve = MOVE_LIBRARY[move]
            shots.append({
                "id": "S%02d" % (i + 1),
                "beat": beat["id"],
                "purpose": purpose,
                "t_start": t_start,
                "t_end": t_end,
                "range": "%s-%s" % (t_start, t_end),
                "dur_s": round(d, 3),
                "lens_mm": lens_mm,
                "fovY_hint": "lensMmToThreeFovY(%dmm)" % lens_mm,
                "move": move,
                "sdk_hook": rig,
                "speed_curve": curve,
                "axis_side": axis,
                "shutter_degrees": SHUTTER_DEGREES,
                "motion_blur_zero_at_cut": MOTION_BLUR_ZERO_AT_CUT,
                "evidenceType": "illustrative-animation",
                "screen": "%s | %dmm %s | %s axis" % (purpose, lens_mm, move, axis),
            })
            prev_lens_idx, prev_move, prev_purpose = LENS_KIT_MM.index(lens_mm), move, purpose

        shots[-1]["loop_seam"] = {
            "mirror_shot": shots[0]["id"],
            "mirror_lens_mm": shots[0]["lens_mm"],
            "mirror_move": shots[0]["move"],
            "rule": "final frame == frame 0 so the Short loops invisibly",
        }

        return {
            "schema": "monarch-soul/shot-plan@1",
            "projectId": self.story["projectId"],
            "aspect": self.aspect,
            "mode": "short_viral" if short_mode else "long_documentary",
            "duration_s": duration,
            "cpm_target": cpm_target,
            "shots_total": len(shots),
            "shots": shots,
            "physics_laws": {
                "newtonian": "y = v0*t - 0.5*g*t^2, restitution e~%.2f on drops" % RESTITUTION_BOUNCE,
                "bullet_time_hz": BULLET_TIME_HZ,
                "vol_shadow_guard": "volumetrics visible=false during the 30 Hz shadow pass",
            },
            "sdk_contract": [
                "createCinemaCameraRig", "evaluatePhysicalCameraRig",
                "warpBulletTimeFrame", "CinematicCurves", "lensMmToThreeFovY",
                "check180AxisSide", "compute30DegreeSeparation",
            ],
            "sources": [
                "NEXT-LEVEL-PLAYBOOK-V3.md s4.4 (CPM/ASL/first-cut gates)",
                "AGENTS.md laws 2-4 (Newtonian, axis, 9:16 fov trig, zero-flicker)",
            ],
            "gates": self._gates(shots, duration, cpm_target, short_mode),
        }

    # ------------------------------------------------------------------ gates
    def _gates(self, shots, duration, cpm_target, short_mode) -> dict:
        durs = [s["dur_s"] for s in shots]
        first10 = [s for s in shots if s["t_end"] <= 10.0]
        statics = [s for s in shots if s["move"] == "STATIC"]
        asl_all = sum(durs) / len(durs)
        asl_first10 = sum(s["dur_s"] for s in first10) / len(first10) if first10 else 0.0
        cpm = len(shots) / duration * 60.0

        violations = 0
        for a, b in zip(shots, shots[1:]):
            if a["purpose"] == b["purpose"]:
                gap = abs(LENS_KIT_MM.index(a["lens_mm"]) - LENS_KIT_MM.index(b["lens_mm"]))
                if gap < 2 and a["move"] == b["move"]:
                    violations += 1

        checks = {
            "first_cut_before_1s": shots[0]["dur_s"] < FIRST_CUT_MAX_S,
            "asl_first10_within_gate": (asl_first10 <= ASL_FIRST10_MAX_S) if short_mode else True,
            "asl_overall_within_gate": asl_all <= (ASL_OVERALL_MAX_S if short_mode else 5.5),
            "cpm_meets_minimum": cpm >= (CPM_MIN if short_mode else 10.0),
            "cpm_in_ideal_band": (CPM_IDEAL_MIN <= cpm <= CPM_IDEAL_MAX) if short_mode else True,
            "shots_33s_band": (SHOTS_33S_MIN * duration // 33 <= len(shots)
                               <= SHOTS_33S_MAX * duration // 33 + 2) if short_mode else True,
            "longest_static_within_gate": max((s["dur_s"] for s in statics), default=0.0)
                                          <= (LONGEST_STATIC_MAX_S if short_mode else 6.5),
            "no_30deg_violations": violations == 0,
            "motion_blur_zeroed_at_every_cut": all(s["motion_blur_zero_at_cut"] for s in shots),
            "loop_seam_locked": "loop_seam" in shots[-1],
            "shots_cover_full_duration": abs(shots[-1]["t_end"] - duration) < 0.02,
        }
        return {
            "ok": all(checks.values()),
            "metrics": {
                "asl_overall_s": round(asl_all, 3),
                "asl_first10_s": round(asl_first10, 3),
                "cpm": round(cpm, 1),
                "first_cut_s": shots[0]["dur_s"],
                "longest_static_s": max((s["dur_s"] for s in statics), default=0.0),
                "separation_violations": violations,
            },
            "checks": checks,
            "failed": [k for k, v in checks.items() if not v],
        }

    # ------------------------------------------------------------------ utils
    def _shot_end(self, i: int, total: int, duration: float) -> float:
        return (i + 1) / total * duration * 1.05

    def _shape_durations(self, raw: list[float], short_mode: bool) -> list[float]:
        asl_cap = ASL_OVERALL_MAX_S if short_mode else 5.5
        durs = []
        for i, d in enumerate(raw):
            cap = asl_cap
            if i == 0:
                d = max(0.70, min(FIRST_CUT_MAX_S - 0.05, d))
            elif sum(raw[:i]) <= 10.0 and short_mode:
                cap = ASL_FIRST10_MAX_S
            durs.append(round(max(0.45, min(cap, d)), 3))
        drift = round(sum(durs) - sum(raw), 3)
        if abs(drift) > 0.001:
            durs[-1] = round(max(0.4, durs[-1] - drift), 3)
        return durs

    def _beat_at(self, beats: list, t: float) -> dict:
        for b in beats:
            if b["t_start"] <= t < b["t_end"] or (t >= b["t_end"] and b is beats[-1]):
                return b
        return beats[-1]
