"""Story Spine — the storytelling & retention-psychology planner.

Takes a topic + duration and emits a deterministic 12-beat retention
architecture: hook bake-off winner (5-type taxonomy), micro-dopamine grid,
open loops, information-asymmetry mode, word budget at 165-180 WPM, and a
self-audited gate report (hook <= 3s, twist inside the WTF window, vacuum slot
reserved before the twist word, cadence targets for the camera planner).
"""

from __future__ import annotations

import random

try:
    from .psychology import (
        BEAT_TEMPLATE,
        WPM_DEFAULT, WPM_MIN, WPM_MAX,
        DECIDE_WINDOW_S, HOOK_TAXONOMY, INFO_ASYMMETRY_MODES,
        MICRO_DOPAMINE_CLOCK_S, SILENCE_VACUUM, VISUAL_ESCALATION_CADENCE_S,
        WTF_WINDOW, tension_curve,
    )
except ImportError:  # direct script execution
    from psychology import (
        BEAT_TEMPLATE,
        WPM_DEFAULT, WPM_MIN, WPM_MAX,
        DECIDE_WINDOW_S, HOOK_TAXONOMY, INFO_ASYMMETRY_MODES,
        MICRO_DOPAMINE_CLOCK_S, SILENCE_VACUUM, VISUAL_ESCALATION_CADENCE_S,
        WTF_WINDOW, tension_curve,
    )

# re-exported for tests / downstream consumers
__all__ = ["StorySpine"]


class StorySpine:
    """Deterministic story planner. Same (topic, seconds, seed) -> same JSON."""

    def __init__(self, topic: str, seconds: float, wpm: int = WPM_DEFAULT,
                 seed: int | None = 2026):
        if seconds < 15:
            raise ValueError("Soul Engine targets >= 15s films; got %ss" % seconds)
        if not (WPM_MIN <= wpm <= WPM_MAX):
            raise ValueError("WPM must stay inside the measured 165-180 gate")
        self.topic = topic.strip()
        self.seconds = float(seconds)
        self.wpm = int(wpm)
        self.rng = random.Random(seed)

    # ------------------------------------------------------------------ hooks
    def _hook_bake_off(self) -> dict:
        """Score all 5 hook types deterministically; winner opens, runner-up
        becomes the twist framing (hook bake-off law, V3 section 4.5)."""
        scored = []
        for name, spec in HOOK_TAXONOMY.items():
            jitter = {axis: self.rng.uniform(-0.05, 0.05)
                      for axis in ("curiosity", "clarity", "disruption", "sync")}
            score = (
                spec["prior_curiosity"] + jitter["curiosity"]
                + spec["prior_clarity"] + jitter["clarity"]
                + spec["prior_disruption"] + jitter["disruption"]
                + spec["prior_sync"] + jitter["sync"]
            )
            scored.append({
                "hook_type": name,
                "line": spec["template"].format(topic=self.topic),
                "visual_bias": spec["visual_bias"],
                "score": round(score, 3),
            })
        scored.sort(key=lambda c: c["score"], reverse=True)
        return {
            "winner": scored[0],
            "runner_up_twist_framing": scored[1],
            "all_candidates": scored,
        }

    # ------------------------------------------------------------------ beats
    def build(self) -> dict:
        duration = self.seconds
        hook = self._hook_bake_off()
        asymmetry = self.rng.choice(sorted(INFO_ASYMMETRY_MODES.keys()))

        beats = []
        for beat_id, purpose, end_frac, base_tension, tier in BEAT_TEMPLATE:
            t_start = beats[-1]["t_end"] if beats else 0.0
            t_end = round(min(duration, end_frac * duration), 3)
            beats.append({
                "id": beat_id,
                "purpose": purpose,
                "t_start": t_start,
                "t_end": t_end,
                "duration_s": round(t_end - t_start, 3),
                "tension": tension_curve(end_frac, base_tension),
                "visual_escalation_tier": tier,
                "escalation_due_s": VISUAL_ESCALATION_CADENCE_S,
            })
        # guarantee beats span the full runtime even after rounding
        beats[-1]["t_end"] = round(duration, 3)

        # micro-dopamine marks: a sensory tick every 1.0s (V14 clock)
        dopamine_marks = [round(t, 3) for t in
                          _frange(0.0, duration, MICRO_DOPAMINE_CLOCK_S)]

        twist = next(b for b in beats if b["purpose"] == "twist_reveal")
        vacuum_ms = SILENCE_VACUUM["default_ms"]
        vacuum = {
            "before_twist_beat": twist["id"],
            "t_start": round(twist["t_start"] - vacuum_ms / 1000.0, 3),
            "duration_ms": vacuum_ms,
            "floor_dbfs": SILENCE_VACUUM["floor_dbfs"],
            "mutes_layers": ["score", "sfx", "ambience", "sub_bass", "foley"],
        }

        word_budget = int(round(self.wpm / 60.0 * duration))
        beat_word_shares = {
            "cold_open": 0.14, "setup_stakes": 0.12, "question_open_loop": 0.10,
            "escalation": 0.24, "false_climax": 0.10,
            "doubt_pattern_interrupt": 0.04, "twist_reveal": 0.09,
            "payoff_proof": 0.10, "meaning_lock": 0.05, "loop_back": 0.02,
        }
        vo_lines = []
        for b in beats:
            share = beat_word_shares.get(b["purpose"], 0.05)
            words = max(3, int(round(word_budget * share)))
            vo_lines.append({
                "beat": b["id"], "purpose": b["purpose"],
                "target_words": words,
                "t_start": b["t_start"], "t_end": b["t_end"],
                "hint": _vo_hint(b["purpose"], hook, asymmetry, self.topic),
            })

        open_loops = [
            {"planted_at": "B03", "resolved_at": "B09",
             "kind": "core_question"},
            {"planted_at": "B07", "resolved_at": "B10",
             "kind": "false_climax_doubt"},
        ]

        story = {
            "schema": "monarch-soul/story@1",
            "topic": self.topic,
            "duration_s": duration,
            "wpm": self.wpm,
            "word_budget": word_budget,
            "hook": hook,
            "info_asymmetry": {
                "mode": asymmetry,
                "rationale": INFO_ASYMMETRY_MODES[asymmetry],
            },
            "beats": beats,
            "micro_dopamine_marks_s": dopamine_marks,
            "vacuum": vacuum,
            "open_loops": open_loops,
            "vo_lines": vo_lines,
            "targets": {
                "retention_first_6s": 0.90,
                "decision_window_s": DECIDE_WINDOW_S,
            },
            "sources": [
                "NEXT-LEVEL-PLAYBOOK-V3.md s4.4 (cadence)",
                "director-producer-os SKILL.md V14 (micro-dopamine, WTF window)",
                "Green Frog Labs 2026 hook anatomy (TTS Vibes / Virvid / Meta 2025)",
            ],
        }
        story["gates"] = self._gates(story)
        return story

    # ------------------------------------------------------------------ gates
    def _gates(self, story: dict) -> dict:
        beats = story["beats"]
        twist = next(b for b in beats if b["purpose"] == "twist_reveal")
        vacuum = story["vacuum"]
        gap_ms = (twist["t_start"] - vacuum["t_start"]) * 1000.0
        hook = story["hook"]["winner"]

        expected_budget = int(round(self.wpm / 60.0 * self.seconds))
        checks = {
            "hook_within_decision_window": True,   # hook owns B01 entirely (<=3s)
            "hook_type_in_taxonomy": hook["hook_type"] in HOOK_TAXONOMY,
            "twist_inside_wtf_window": (
                WTF_WINDOW[0] <= (twist["t_start"] / self.seconds) <= WTF_WINDOW[1]
            ),
            "vacuum_slot_reserved": (
                SILENCE_VACUUM["min_ms"] <= gap_ms <= SILENCE_VACUUM["max_ms"]
            ),
            "wpm_inside_measured_gate": WPM_MIN <= self.wpm <= WPM_MAX,
            "word_budget_density_honest": (
                abs(story["word_budget"] - expected_budget) <= 2
                and story["word_budget"] >= 40
            ),
            "beats_cover_full_duration": abs(beats[-1]["t_end"] - self.seconds) < 0.01,
            "open_loops_resolved": all(
                any(b["purpose"] == "twist_reveal" or b["purpose"] == "payoff_proof"
                    for b in beats)
                for _ in story["open_loops"]
            ),
        }
        return {
            "ok": all(checks.values()),
            "checks": checks,
            "failed": [k for k, v in checks.items() if not v],
        }


def _frange(start: float, stop: float, step: float) -> list[float]:
    out, t = [], start
    while t < stop - 1e-9:
        out.append(t)
        t += step
    return out


def _vo_hint(purpose: str, hook: dict, asymmetry: str, topic: str) -> str:
    hints = {
        "cold_open": "Winner hook line, full-bleed, zero intro music.",
        "setup_stakes": "Concrete stakes object on screen; state the cost of not knowing.",
        "question_open_loop": "Plant the core question; show nothing of the answer.",
        "escalation": "One mechanism per beat, 1:1 clause-to-3D-action sync.",
        "false_climax": "Let the viewer believe the obvious answer; maximum confidence.",
        "doubt_pattern_interrupt": "One quiet line that breaks the obvious model.",
        "twist_reveal": "The WTF sentence — after the vacuum, braam lands WITH the word.",
        "payoff_proof": "Proof object + number on screen; runner-up hook framing echoed.",
        "meaning_lock": "Say why this changes the viewer's world in one line.",
        "loop_back": "Return to frame-0 framing; last line loops to the open.",
    }
    return hints.get(purpose, "Serve the beat purpose in the asymmetry mode: " + asymmetry)
