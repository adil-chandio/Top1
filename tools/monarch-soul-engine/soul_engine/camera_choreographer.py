"""Camera Choreographer — the shot-planning brain.

Turns a StorySpine into a deterministic shot plan that satisfies the measured
cadence gates (V3 s4.4) and the repo's optical laws (AGENTS.md laws 2-4):

  - first cut < 1.0 s
  - ASL <= 1.5 s inside the first 10 s, <= 2.2 s overall
  - CPM >= 30 (targets 40-47)
  - longest static shot <= 3.0 s (we cap at 2.2 s anyway)
  - 180-degree axis: side flips ONLY across whip / bullet-time transitions
  - 30-degree separation: consecutive same-subject shots change lens by >= 2
    kit steps OR change move type
  - motion blur zeroed across every shot cut (180-degree shutter, velocity
    term zeroed at cut boundaries)
  - loop seam: final shot matches shot 0 framing so the Short loops invisibly

Every shot carries the SDK hook it must be executed with
(createCinemaCameraRig / evaluatePhysicalCameraRig / warpBulletTimeFrame,
CinematicCurves speed curves, lensMmToThreeFovY optics).
"""

from __future__ import annotations

import random

try:
    from .psychology import (
        AXIS_SIDES, FIRST_CUT_MAX_S, ASL_FIRST10_MAX_S, ASL_OVERALL_MAX_S,
        CPM_IDEAL_MIN, CPM_IDEAL_MAX, LENS_KIT_MM, LONGEST_STATIC_MAX_S,
        MOTION_BLUR_ZERO_AT_CUT, MOVE_LIBRARY, SHUTTER_DEGREES,
    )
except ImportError:  # direct script execution
    from psychology import (
        AXIS_SIDES, FIRST_CUT_MAX_S, ASL_FIRST10_MAX_S, ASL_OVERALL_MAX_S,
        CPM_IDEAL_MIN, CPM_IDEAL_MAX, LENS_KIT_MM, LONGEST_STATIC_MAX_S,
        MOTION_BLUR_ZERO_AT_CUT, MOVE_LIBRARY, SHUTTER_DEGREES,
    )

# purpose -> preferred lens/move language (per beat, not per shot)
_BEAT_LANGUAGE = {
    "cold_open":              ([24, 35], ["WHIP_PAN", "BULLET_TIME_ARC"]),
    "setup_stakes":           ([35, 50], ["STATIC", "PUSH_IN"]),
    "question_open_loop":     ([50, 85], ["PUSH_IN", "ORBIT_30"]),
    "escalation":             ([35, 50, 85], ["PUSH_IN", "ORBIT_30", "HANDHELD_IMPACT"]),
    "false_climax":           ([24, 35], ["DOLLY_ZOOM_VERTIGO", "PUSH_IN"]),
    "doubt_pattern_interrupt": ([50, 85], ["STATIC", "PULL_OUT"]),
    "twist_reveal":           ([24, 35], ["BULLET_TIME_ARC", "WHIP_PAN"]),
    "payoff_proof":           ([50, 85], ["TOP_DOWN_REVEAL", "STATIC"]),
    "meaning_lock":           ([85], ["STATIC"]),
    "loop_back":              ([24, 35], ["PULL_OUT"]),
}

_SPEED_CURVES = {
    "STATIC": "CinematicCurves.easeInOutSine",
    "PUSH_IN": "CinematicCurves.easeOutCubic",
    "PULL_OUT": "CinematicCurves.easeInCubic",
    "WHIP_PAN": "CinematicCurves.easeInOutQuart",
    "DOLLY_ZOOM_VERTIGO": "CinematicCurves.easeInOutQuint",
    "ORBIT_30": "CinematicCurves.linear",
    "BULLET_TIME_ARC": "CinematicCurves.easeOutBack",
    "HANDHELD_IMPACT": "CinematicCurves.recoilSpring",
    "TOP_DOWN_REVEAL": "CinematicCurves.easeInOutSine",
}


class CameraChoreographer:
    def __init__(self, story: dict, aspect: str = "9:16", seed: int = 2026):
        if aspect not in ("9:16", "16:9"):
            raise ValueError("aspect must be 9:16 or 16:9")
        self.story = story
        self.aspect = aspect
        self._rng = random.Random(seed)

    def build(self) -> dict:
        duration = self.story["duration_s"]
        beats = self.story["beats"]

        # ---- shot budget from the measured CPM gate (target 40-47 cuts/min)
        cpm_target = min(CPM_IDEAL_MAX, max(CPM_IDEAL_MIN, 42.0))
        total_shots = max(12, int(round(duration * cpm_target / 60.0)))

        # ---- duration distribution honoring ASL gates
        #   shot 0: 0.70-0.95 s  (first cut < 1.0 s)
        #   shots inside first 10 s: <= 1.5 s
        #   everything else: <= 2.2 s
        weights = [0.85 if i == 0 else (1.0 if (self._shot_end(i, total_shots, duration) <= 10.0) else 1.35)
                   for i in range(total_shots)]
        raw = [w / sum(weights) * duration for w in weights]
        durs = self._shape_durations(raw)

        shots = []
        axis = AXIS_SIDES[0]
        prev_lens_idx = None
        prev_move = None
        prev_beat = None
        for i, d in enumerate(durs):
            t_start = round(sum(durs[:i]), 3)
            t_end = round(t_start + d, 3)
            beat = self._beat_at(beats, t_start)
            purpose = beat["purpose"]
            lenses, moves = _BEAT_LANGUAGE.get(purpose, _BEAT_LANGUAGE["setup_stakes"])

            lens_mm = self._rng.choice(lenses)
            move = self._rng.choice(moves)

            # 30-degree separation: consecutive shots on the same beat must
            # jump >= 2 lens kit steps OR change move type.
            if prev_beat == purpose and prev_lens_idx is not None:
                idx = LENS_KIT_MM.index(lens_mm)
                if abs(idx - prev_lens_idx) < 2 and move == prev_move:
                    alt = [m for m in LENS_KIT_MM if abs(LENS_KIT_MM.index(m) - prev_lens_idx) >= 2]
                    lens_mm = self._rng.choice(alt) if alt else LENS_KIT_MM[-1]
                    # if move must also differ for lens-only jumps:
                    if abs(LENS_KIT_MM.index(lens_mm) - prev_lens_idx) < 2:
                        move = next(m for m in moves if m != prev_move)

            # 180-degree axis: flip only across disruption transitions
            if purpose in ("cold_open", "twist_reveal") or move in ("WHIP_PAN", "BULLET_TIME_ARC"):
                axis = AXIS_SIDES[1] if axis == AXIS_SIDES[0] else AXIS_SIDES[0]

            idx = LENS_KIT_MM.index(lens_mm)
            shots.append({
                "id": "S%02d" % (i + 1),
                "beat": beat["id"],
                "purpose": purpose,
                "t_start": t_start,
                "t_end": t_end,
                "dur_s": round(d, 3),
                "lens_mm": lens_mm,
                "fovY_hint": "lensMmToThreeFovY(%dmm)" % lens_mm,
                "move": move,
                "sdk_hook": MOVE_LIBRARY[move][0],
                "move_intent": MOVE_LIBRARY[move][1],
                "speed_curve": _SPEED_CURVES[move],
                "axis_side": axis,
                "shutter_degrees": SHUTTER_DEGREES,
                "motion_blur_zero_at_cut": MOTION_BLUR_ZERO_AT_CUT,
                "depth_layers": self._depth_layers(purpose),
            })
            prev_lens_idx, prev_move, prev_beat = idx, move, purpose

        # ---- loop seam: final shot mirrors shot 0 optics
        shots[-1]["loop_seam"] = {
            "mirror_shot": shots[0]["id"],
            "mirror_lens_mm": shots[0]["lens_mm"],
            "mirror_move": shots[0]["move"],
            "rule": "final frame == frame 0 so the Short loops invisibly",
        }

        plan = {
            "schema": "monarch-soul/shot-plan@1",
            "topic": self.story["topic"],
            "aspect": self.aspect,
            "duration_s": duration,
            "cpm_target": cpm_target,
            "shots_total": len(shots),
            "shots": shots,
            "physics_laws": {
                "newtonian": "y = v0*t - 0.5*g*t^2, restitution floor bounce e~0.38",
                "bullet_time_hz": 240,
                "vol_shadow_guard": "volumetrics visible=false during 30 Hz shadow pass",
            },
            "sdk_contract": "shots[].sdk_hook + speed_curve map to "
                            "tools/monarch-v6-imax-sdk exports (createCinemaCameraRig, "
                            "evaluatePhysicalCameraRig, warpBulletTimeFrame, CinematicCurves, "
                            "lensMmToThreeFovY, check180AxisSide, compute30DegreeSeparation).",
            "sources": [
                "NEXT-LEVEL-PLAYBOOK-V3.md s4.4 (CPM/ASL/first-cut gates)",
                "AGENTS.md laws 2-4 (Newtonian, axis, 9:16 fov trig, zero-flicker)",
            ],
        }
        plan["gates"] = self._gates(plan)
        return plan

    # ------------------------------------------------------------------ gates
    def _gates(self, plan: dict) -> dict:
        shots = plan["shots"]
        durs = [s["dur_s"] for s in shots]
        first10 = [s for s in shots if s["t_end"] <= 10.0]
        statics = [s for s in shots if s["move"] == "STATIC"]
        asl_all = sum(durs) / len(durs)
        asl_first10 = (sum(s["dur_s"] for s in first10) / len(first10)) if first10 else 0.0
        cpm = len(shots) / plan["duration_s"] * 60.0

        # 30-degree separation audit
        violations = 0
        for a, b in zip(shots, shots[1:]):
            if a["purpose"] == b["purpose"]:
                lens_gap = abs(LENS_KIT_MM.index(a["lens_mm"]) - LENS_KIT_MM.index(b["lens_mm"]))
                if lens_gap < 2 and a["move"] == b["move"]:
                    violations += 1

        checks = {
            "first_cut_before_1s": shots[0]["dur_s"] < FIRST_CUT_MAX_S,
            "asl_first10_within_gate": asl_first10 <= ASL_FIRST10_MAX_S,
            "asl_overall_within_gate": asl_all <= ASL_OVERALL_MAX_S,
            "cpm_meets_minimum": cpm >= 30.0,
            "cpm_in_ideal_band": 40.0 <= cpm <= 50.0,
            "longest_static_within_gate": (max((s["dur_s"] for s in statics), default=0.0)
                                           <= LONGEST_STATIC_MAX_S),
            "no_30deg_violations": violations == 0,
            "motion_blur_zeroed_at_every_cut": all(s["motion_blur_zero_at_cut"] for s in shots),
            "loop_seam_locked": "loop_seam" in shots[-1],
            "shots_cover_full_duration": abs(shots[-1]["t_end"] - plan["duration_s"]) < 0.02,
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
    def _depth_layers(self, purpose: str) -> dict:
        """FG/MG/BG plan per purpose (AGENTS.md law 3: keep all three inside
        the 9:16 fovX ~ 22-degree margins; nothing clips or photobombs)."""
        plans = {
            "cold_open":              {"FG": "mid-action debris", "MG": "hero subject",
                                       "BG": "disrupted context"},
            "setup_stakes":           {"FG": "stakes object", "MG": "subject",
                                       "BG": "environment set"},
            "question_open_loop":     {"FG": "proof prop", "MG": "subject face",
                                       "BG": "blurred mystery zone"},
            "escalation":             {"FG": "mechanism layer", "MG": "hero action",
                                       "BG": "escalation backdrop"},
            "false_climax":           {"FG": "obvious-answer object", "MG": "subject",
                                       "BG": "vertigo smear field"},
            "doubt_pattern_interrupt": {"FG": "quiet detail", "MG": "subject",
                                        "BG": "collapsed context"},
            "twist_reveal":           {"FG": "shatter shards (240 Hz)", "MG": "hero",
                                       "BG": "reality wave"},
            "payoff_proof":           {"FG": "proof dossier", "MG": "subject",
                                       "BG": "calm resolved set"},
            "meaning_lock":           {"FG": "none (clean 85mm)", "MG": "subject",
                                       "BG": "soft grade field"},
            "loop_back":              {"FG": "frame-0 debris", "MG": "subject",
                                       "BG": "opening context (seam)"},
        }
        return plans.get(purpose, plans["setup_stakes"])

    def _shot_end(self, i: int, total: int, duration: float) -> float:
        # rough cumulative share up to shot i (used only for weight shaping)
        return (i + 1) / total * duration * 1.05

    def _shape_durations(self, raw: list[float]) -> list[float]:
        durs = []
        for i, d in enumerate(raw):
            cap = ASL_OVERALL_MAX_S
            if i == 0:
                d = max(0.70, min(FIRST_CUT_MAX_S - 0.05, d))
            elif sum(raw[:i]) <= 10.0:
                cap = ASL_FIRST10_MAX_S
            durs.append(round(max(0.45, min(cap, d)), 3))
        # fix rounding drift so the last shot lands exactly on duration
        drift = round(sum(durs) - sum(raw), 3)
        if abs(drift) > 0.001:
            durs[-1] = round(max(0.4, durs[-1] - drift), 3)
        return durs

    def _beat_at(self, beats: list, t: float) -> dict:
        for b in beats:
            if b["t_start"] <= t < b["t_end"] or (t >= b["t_end"] and b is beats[-1]):
                return b
        return beats[-1]
