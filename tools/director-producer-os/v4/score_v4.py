"""score_v4 — one number for "kitna level hai".

Every argument about quality in this studio has been an argument about adjectives. This
turns the whole gate stack into a 0–100 score with fixed weights, measured against a
baseline table taken from films that actually shipped.

  contract   10  director_linter (the 32 V15 laws, zero errors)
  tabahi     15  retention · density · render contract · assets · layout · DNA
  realism    20  realism_v4  — will it survive an 85 mm close-up
  feel       20  feel_v4     — affect curve, senses, metaphor, attention floor
  divergence 10  anti-clone distance from the most recent production
  render_qa  25  the decoded MP4: frames, black frames, flicker, loop seam, loudness

Before a render, render_qa is unknown. The score is then reported as *projected* — every
other axis measured, the QA points assumed — and marked `qa_included: false` so nobody can
quote a projected number as a finished film's score.
"""

from __future__ import annotations

from typing import Any

WEIGHTS = {"contract": 10.0, "tabahi": 15.0, "realism": 20.0, "feel": 20.0,
           "divergence": 10.0, "render_qa": 25.0}

BASELINES = {
    "amphitheater-v15": {
        "score": 86.0,
        "basis": ("shipped master, 1140 frames: 0 lint errors, 54/54 plan checks, loop seam "
                  "MAE 0.0000/255, -14.7 LUFS, -2.8 dBTP, 26/26 IK, 0 black frames"),
    },
    "hour-market-v17": {
        "score": 84.0,
        "basis": "shipped master: 0 lint errors, 54/54 plan checks, full-decode QA green",
    },
}

FLOOR = 78.0       # below this, do not show the film to anyone
TARGET = 92.0      # the V3 "invisible" bar: above every shipped baseline by 6 points


def _ratio(passed: int, total: int) -> float:
    return 0.0 if total <= 0 else max(0.0, min(1.0, passed / total))


def level_score(
    plan: dict,
    *,
    director_errors: list[str] | None = None,
    director_warnings: list[str] | None = None,
    tabahi_passed: int = 0,
    tabahi_total: int = 0,
    realism_passed: int = 0,
    realism_total: int = 0,
    feel_passed: int = 0,
    feel_total: int = 0,
    divergence_pct: float | None = None,
    render_qa: dict | None = None,
    blocked: bool = False,
) -> dict[str, Any]:
    """Weighted 0–100 level score. Never clamps a failure away — it lowers the score."""
    director_errors = director_errors or []
    director_warnings = director_warnings or []

    contract = 1.0 if not director_errors else max(0.0, 1.0 - 0.25 * len(director_errors))
    if director_warnings:
        contract *= 0.95

    parts = {
        "contract": contract,
        "tabahi": _ratio(tabahi_passed, tabahi_total),
        "realism": _ratio(realism_passed, realism_total),
        "feel": _ratio(feel_passed, feel_total),
        "divergence": 0.0 if divergence_pct is None else max(0.0, min(1.0, (divergence_pct - 65.0) / 35.0)),
        "render_qa": 1.0 if render_qa is None else _ratio(
            int(render_qa.get("checks_passed", 0)), int(render_qa.get("checks_total", 0))),
    }

    score = round(sum(WEIGHTS[k] * v for k, v in parts.items()), 1)
    qa_included = render_qa is not None
    if blocked:
        score = min(score, FLOOR - 5.0)

    if blocked:
        band = "BLOCKED"
    elif score >= TARGET:
        band = "INVINCIBLE"
    elif score >= 88.0:
        band = "TABAHI"
    elif score >= FLOOR:
        band = "SHIPPABLE"
    elif score >= 65.0:
        band = "TOY"
    else:
        band = "DO NOT SHOW"

    return {
        "project_id": plan.get("project_id"),
        "score": score,
        "band": band,
        "qa_included": qa_included,
        "floor": FLOOR,
        "target": TARGET,
        "parts": {k: round(v, 3) for k, v in parts.items()},
        "points": {k: round(WEIGHTS[k] * v, 1) for k, v in parts.items()},
        "baseline": max(v["score"] for v in BASELINES.values()),
        "delta_vs_baseline": round(score - max(v["score"] for v in BASELINES.values()), 1),
        "blocked": blocked,
        "note": ("projected — render_qa assumed green" if not qa_included
                 else "final — measured on the decoded master"),
    }
