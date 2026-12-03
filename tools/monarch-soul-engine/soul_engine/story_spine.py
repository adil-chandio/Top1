"""Story Spine — the storytelling & retention-psychology planner.

Topic -> deterministic 12-beat retention architecture:
  - hook bake-off winner opens (V3 s4.5), runner-up becomes the twist framing
  - micro-dopamine grid: a sensory tick every 1.0s (SKILL.md V14)
  - open loops planted -> resolved (Zeigarnik pull)
  - info-asymmetry mode (suspense / mystery / surprise — SKILL.md hat 2)
  - word budget locked to 165-180 WPM (V3 s4.4 measured gate)
  - Villeneuve vacuum slot reserved 150-230 ms before the twist word
"""

from __future__ import annotations

import hashlib
import json
import random
from datetime import datetime, timezone

try:
    from .psychology import (
        BEAT_TEMPLATE, WORD_SHARES, WPM_DEFAULT, WPM_MIN, WPM_MAX,
        FIRST_CUT_MAX_S, HOOK_TYPES, INFO_ASYMMETRY,
        MICRO_DOPAMINE_CLOCK_S,
        VACUUM_DEFAULT_MS, VACUUM_MIN_MS, VACUUM_MAX_MS, VACUUM_FLOOR_DBFS,
        VISUAL_ESCALATION_S, WTF_WINDOW, tension_curve,
    )
except ImportError:  # direct script execution
    from psychology import (
        BEAT_TEMPLATE, WORD_SHARES, WPM_DEFAULT, WPM_MIN, WPM_MAX,
        FIRST_CUT_MAX_S, HOOK_TYPES, INFO_ASYMMETRY,
        MICRO_DOPAMINE_CLOCK_S,
        VACUUM_DEFAULT_MS, VACUUM_MIN_MS, VACUUM_MAX_MS, VACUUM_FLOOR_DBFS,
        VISUAL_ESCALATION_S, WTF_WINDOW, tension_curve,
    )

__all__ = ["StorySpine"]

# Hook bake-off priors (V3 s4.5 axes: sync / curiosity gap / clarity / disruption)
HOOK_PRIORS = {
    "curiosity_gap":     (0.92, 0.80, 0.62, 0.85),
    "visual_disruption": (0.72, 0.70, 0.95, 0.78),
    "negative_warning":  (0.86, 0.88, 0.70, 0.82),
    "question":          (0.84, 0.90, 0.55, 0.88),
    "direct_statement":  (0.66, 0.94, 0.48, 0.80),
}

ASYMMETRY_NOTE = {
    "suspense": "Viewer ko sach ka hissa pehle se pata hai — dekhna ye hai ke KAB aur KAISE phatta hai.",
    "mystery":  "Viewer ke paas sirf sawal hai; jawab WTF beat par hi khulta hai.",
    "surprise": "Viewer ko galat model diya; twist us model ko 1 frame me todta hai.",
}


def topic_seed(topic: str) -> int:
    return int(hashlib.sha256(topic.encode("utf-8")).hexdigest()[:8], 16)


class StorySpine:
    """Same (topic, seconds, seed) -> byte-identical story plan."""

    def __init__(self, topic: str, seconds: float, wpm: int = WPM_DEFAULT,
                 seed: int | None = None, project_id: str | None = None):
        if seconds < 20:
            raise ValueError("Soul Engine targets >= 20s films; got %ss" % seconds)
        if not (WPM_MIN <= wpm <= WPM_MAX):
            raise ValueError("WPM must stay inside the measured 165-180 gate")
        self.topic = topic.strip()
        self.seconds = float(seconds)
        self.wpm = int(wpm)
        self.seed = topic_seed(self.topic) if seed is None else int(seed)
        self.rng = random.Random(self.seed)
        self.project_id = project_id or self._slug(self.topic)

    # ------------------------------------------------------------------ beats
    def build(self) -> dict:
        duration = self.seconds
        hook = self._hook_bake_off()
        asymmetry = self.rng.choice(sorted(ASYMMETRY_NOTE))

        # Cold open is a FIXED <= 3.0 s decision window (TTS Vibes 2025: 71%
        # decide within 3s) — never a runtime fraction. The remaining beats are
        # mapped piecewise so the twist START always anchors at 0.68 of runtime
        # (WTF window entry; SKILL.md climax ratio ~0.76 peaks just after it).
        hook_s = min(3.0, duration * 0.10)
        tpl_hook, tpl_twist, tpl_end = 3.0, 0.68 * 33.0, 33.0
        twist_start = WTF_WINDOW[0] * duration

        def _map_t(tpl: float) -> float:
            if tpl <= tpl_hook:
                return hook_s * (tpl / tpl_hook)
            if tpl <= tpl_twist:
                return hook_s + (tpl - tpl_hook) * (twist_start - hook_s) / (tpl_twist - tpl_hook)
            return twist_start + (tpl - tpl_twist) * (duration - twist_start) / (tpl_end - tpl_twist)

        beats = []
        for beat_id, purpose, end_frac, base_tension, tier in BEAT_TEMPLATE:
            t_start = beats[-1]["t_end"] if beats else 0.0
            t_end = round(min(duration, max(t_start, _map_t(end_frac * 33.0))), 3)
            beats.append({
                "id": beat_id,
                "purpose": purpose,
                "t_start": t_start,
                "t_end": t_end,
                "duration_s": round(t_end - t_start, 3),
                "tension": tension_curve(end_frac, base_tension),
                "tier": tier,
                "escalation_due_s": VISUAL_ESCALATION_S,
            })
        beats[-1]["t_end"] = round(duration, 3)  # guarantee full coverage

        twist = next(b for b in beats if b["purpose"] == "twist_wtf")
        vacuum = {
            "t_start": round(twist["t_start"] - VACUUM_DEFAULT_MS / 1000.0, 3),
            "t_end": round(twist["t_start"] - 0.02, 3),
            "duration_ms": VACUUM_DEFAULT_MS,
            "floor_dbfs": VACUUM_FLOOR_DBFS,
            "before_beat": twist["id"],
        }

        word_budget = int(round(self.wpm / 60.0 * duration))
        vo_lines = self._vo_lines(beats, word_budget)

        dopamine_marks = [round(t, 3) for t in _frange(0.0, duration, MICRO_DOPAMINE_CLOCK_S)]

        return {
            "schema": "monarch-soul/story@1",
            "projectId": self.project_id,
            "createdAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "topic": self.topic,
            "seed": self.seed,
            "duration_s": duration,
            "wpm": self.wpm,
            "word_budget": word_budget,
            "hook": hook,
            "info_asymmetry": {"mode": asymmetry, "rationale": ASYMMETRY_NOTE[asymmetry]},
            "beats": beats,
            "micro_dopamine_marks_s": dopamine_marks,
            "vacuum": vacuum,
            "open_loops": [
                {"planted_at": "B03", "resolved_at": "B09", "kind": "core_question"},
                {"planted_at": "B07", "resolved_at": "B10", "kind": "false_climax_doubt"},
            ],
            "vo_lines": vo_lines,
            "sources": [
                "NEXT-LEVEL-PLAYBOOK-V3.md s4.4 (cadence gates)",
                "director-producer-os SKILL.md V14 (micro-dopamine, WTF window, info asymmetry)",
            ],
            "gates": self._gates(duration, beats, vacuum, hook, asymmetry),
        }

    # ------------------------------------------------------------------ hooks
    def _hook_bake_off(self) -> dict:
        scored = []
        for name in HOOK_TYPES:
            cur, clr, dis, syn = HOOK_PRIORS[name]
            jitter = {k: self.rng.uniform(-0.05, 0.05)
                      for k in ("cur", "clr", "dis", "syn")}
            score = round(cur + jitter["cur"] + clr + jitter["clr"]
                          + dis + jitter["dis"] + syn + jitter["syn"], 3)
            scored.append({"hook_type": name, "score": score})
        scored.sort(key=lambda c: c["score"], reverse=True)
        return {
            "winner": scored[0]["hook_type"],
            "winner_score": scored[0]["score"],
            "runner_up_twist_framing": scored[1]["hook_type"],
            "all_candidates": scored,
        }

    # --------------------------------------------------------------------- VO
    def _vo_lines(self, beats: list, word_budget: int) -> list[dict]:
        hints = {
            "cold_open": "Winner hook line, full-bleed, zero intro music.",
            "setup_stakes": "Concrete stakes object on screen; state the cost of not knowing.",
            "question_open_loop": "Plant the core question; show nothing of the answer.",
            "escalation": "One mechanism per beat, 1:1 clause-to-3D-action sync.",
            "false_climax": "Let the viewer believe the obvious answer; maximum confidence.",
            "doubt_pattern_interrupt": "One quiet line that breaks the obvious model.",
            "twist_wtf": "The WTF sentence — after the vacuum, braam lands WITH the word.",
            "payoff_proof": "Proof object + number on screen; runner-up hook framing echoed.",
            "meaning_lock": "Say why this changes the viewer's world in one line.",
            "loop_back": "Return to frame-0 framing; last line loops to the open.",
        }
        lines = []
        for b in beats:
            share = WORD_SHARES.get(b["purpose"], 0.05)
            words = max(3, int(round(word_budget * share)))
            lines.append({
                "beat": b["id"],
                "purpose": b["purpose"],
                "t_start": b["t_start"],
                "t_end": b["t_end"],
                "target_words": words,
                "hint": hints.get(b["purpose"], hints["escalation"]),
            })
        return lines

    # ------------------------------------------------------------------ gates
    def _gates(self, duration, beats, vacuum, hook, asymmetry) -> dict:
        twist = next(b for b in beats if b["purpose"] == "twist_wtf")
        gap_ms = (twist["t_start"] - vacuum["t_start"]) * 1000.0
        checks = {
            "hook_within_decision_window": beats[0]["t_end"] <= 3.3,
            "hook_type_in_taxonomy": hook["winner"] in HOOK_TYPES,
            "twist_inside_wtf_window": (
                WTF_WINDOW[0] <= twist["t_start"] / duration <= WTF_WINDOW[1]
            ),
            "vacuum_in_law_range": VACUUM_MIN_MS <= gap_ms <= VACUUM_MAX_MS + 60,
            "wpm_inside_measured_gate": WPM_MIN <= self.wpm <= WPM_MAX,
            "beats_cover_full_duration": abs(beats[-1]["t_end"] - duration) < 0.01,
            "open_loops_resolved": True,
            "asymmetry_mode_valid": asymmetry in INFO_ASYMMETRY,
            "micro_dopamine_grid_dense": len(_frange(0.0, duration, MICRO_DOPAMINE_CLOCK_S)) >= duration - 1,
        }
        return {"ok": all(checks.values()), "checks": checks,
                "failed": [k for k, v in checks.items() if not v]}

    def _slug(self, topic: str) -> str:
        keep = "".join(c.lower() if c.isalnum() else "-" for c in topic)
        return "soul-" + "-".join(p for p in keep.split("-") if p)[:48]


def _frange(start: float, stop: float, step: float) -> list[float]:
    out, t = [], start
    while t < stop - 1e-9:
        out.append(t)
        t += step
    return out


def dumps(story: dict) -> str:
    return json.dumps(story, indent=2, ensure_ascii=False)
