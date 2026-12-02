#!/usr/bin/env python3
"""
Top1 director-producer-os — creative score (`dpos_score.py`), V16.2.

The 32 linter checks answer *"is this plan legal?"*. They do not answer *"is this film worth making?"*
A bland plan and a great plan both reach 0 errors. This module adds the missing judgement layer:
a 100-point, deterministic, explainable score with a named verdict, computed only from the plan.

  100  hook 15 · claims 15 · stakes 15 · visual proof 15 · novelty 10 · pacing 10 · sound 10 ·
       rewatch 5 · packaging 5

Verdicts: >=88 MONARCH · >=78 PRODUCTION_CANDIDATE · >=65 DRAFT_PLUS · else DRAFT.
Nothing here renders, guesses or reads prose sentiment — every point traces to a field.
"""
from __future__ import annotations

from typing import Any

MONARCH = 88.0
PRODUCTION_CANDIDATE = 78.0
DRAFT_PLUS = 65.0

MAXIMA = {
    "hook": 15.0,
    "claims": 15.0,
    "stakes": 15.0,
    "visual_proof": 15.0,
    "novelty": 10.0,
    "pacing": 10.0,
    "sound": 10.0,
    "rewatch": 5.0,
    "packaging": 5.0,
}

CLOSE_SIZES = ("CU", "BCU", "ECU", "MACRO")


def _clamp(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


def score_plan(plan: dict[str, Any], anti_clone: dict[str, Any] | None = None) -> dict[str, Any]:
    """Returns {total, verdict, breakdown:{axis:{score,max,why}}, notes:[...]}."""
    shots = plan.get("shots") or []
    beats = (plan.get("dramaturgy") or {}).get("beats") or []
    script = plan.get("script") or {}
    lines = sorted(script.get("lines") or [], key=lambda l: float(l.get("t0", 0.0)))
    dur = float(plan.get("duration_s", 0.0) or 0.0)
    sound = plan.get("sound_dramaturgy") or {}
    cfg = plan.get("v16_chaos_engine") or {}
    packaging = plan.get("packaging") or {}
    breakdown: dict[str, Any] = {}
    notes: list[str] = []

    # ---------------------------------------------------------------- hook (15)
    hook = 0.0
    if lines:
        first = lines[0]
        start = float(first["t0"])
        hook += 8.0 if start <= 1.0 else 6.0 if start <= 1.6 else 4.0 if start <= 2.5 else 0.0
        hook += 7.0 if len(str(first.get("text", "")).split()) <= 9 else 4.0
        if start > 1.6:
            notes.append("hook: first spoken line lands late — front-load it under 1.6s.")
    else:
        notes.append("hook: no script — the hook cannot be scored, only hoped for.")
    breakdown["hook"] = {"score": hook, "max": MAXIMA["hook"], "why": "first line timing + word economy"}

    # -------------------------------------------------------------- claims (15)
    claims = 0.0
    ledger = ((plan.get("producer_brief") or {}).get("epistemic_ledger") or {})
    filled = sum(1 for k in ("observed_evidence", "scientific_inferences", "illustrative_abstractions") if ledger.get(k))
    claims += {3: 9.0, 2: 6.0, 1: 3.0}.get(filled, 0.0)
    claim_lines = [l for l in lines if l.get("claim_class") in ("observed", "inference", "illustration", "myth_rupture")]
    if claim_lines:
        noted = sum(1 for l in claim_lines if len(str(l.get("claim_note", "")).strip()) >= 12)
        claims += 6.0 * (noted / len(claim_lines))
        if noted < len(claim_lines):
            notes.append(f"claims: {len(claim_lines) - noted} claim line(s) have no note.")
    breakdown["claims"] = {"score": round(claims, 1), "max": MAXIMA["claims"], "why": "ledger completeness + per-line notes"}

    # -------------------------------------------------------------- stakes (15)
    stakes = 0.0
    if beats:
        intensities = [float(b.get("intensity_0_to_100", 0)) for b in beats]
        spread = max(intensities) - min(intensities)
        stakes += 5.0 if spread >= 30 else 3.0 if spread >= 20 else 1.0
        stakes += 5.0 if min(intensities) >= 45 else 3.0 if min(intensities) >= 35 else 0.0
        hidden = sum(1 for b in beats if len(str(b.get("viewer_must_not_know_yet", "")).strip()) >= 12)
        stakes += 5.0 * (hidden / len(beats))
        if hidden < len(beats):
            notes.append("stakes: some beats do not withhold anything — no unanswered question, no pull.")
    breakdown["stakes"] = {"score": round(stakes, 1), "max": MAXIMA["stakes"], "why": "intensity spread + withheld information"}

    # --------------------------------------------------------- visual proof (15)
    visual = 0.0
    if shots:
        close = sum(1 for s in shots if s.get("shot_size") in CLOSE_SIZES)
        visual += 5.0 if close >= 3 else 3.0 if close == 2 else 1.0 if close == 1 else 0.0
        visual += 5.0 if len({s.get("shot_size") for s in shots}) >= 4 else 3.0
        visual += 5.0 if len({round(float(s.get("subject_width_m", 0)), 3) for s in shots}) >= 4 else 2.0
    breakdown["visual_proof"] = {"score": visual, "max": MAXIMA["visual_proof"], "why": "macro evidence + size variety"}

    # ------------------------------------------------------------- novelty (10)
    div = float((anti_clone or {}).get("divergence_vs_latest_pct", 0.0))
    novelty = 10.0 if div >= 90 else 7.0 if div >= 80 else 4.0 if div >= 65 else 0.0
    if div and div < 80:
        notes.append(f"novelty: divergence {div:.1f}% — the algorithm can smell a repeat.")
    breakdown["novelty"] = {"score": novelty, "max": MAXIMA["novelty"], "why": f"anti-clone divergence {div:.1f}%"}

    # -------------------------------------------------------------- pacing (10)
    pacing = 0.0
    if shots:
        moving = sum(1 for s in shots if s.get("move") != "static") / len(shots)
        pacing += 5.0 if 0.20 <= moving <= 0.55 else 3.0 if moving <= 0.70 else 1.0
        longest = max(float(s["t1"]) - float(s["t0"]) for s in shots)
        pacing += 5.0 if longest <= 6.0 else 3.0 if longest <= 7.5 else 0.0
        if longest > 6.0:
            notes.append(f"pacing: a {longest:.1f}s shot exists — cut it or give it a state change.")
    breakdown["pacing"] = {"score": pacing, "max": MAXIMA["pacing"], "why": "motion budget + longest shot"}

    # --------------------------------------------------------------- sound (10)
    snd = 0.0
    windows = sound.get("protected_hud_free_climax_windows_s") or []
    total_window = sum(float(w[1]) - float(w[0]) for w in windows if isinstance(w, list) and len(w) == 2)
    snd += 4.0 if total_window >= 1.8 else 2.0 if total_window >= 1.0 else 0.0
    snd += 3.0 if len(sound.get("foley_anchors") or []) >= 4 else 1.5 if sound.get("foley_anchors") else 0.0
    snd += 3.0 if len(sound.get("j_l_cut_bridges") or []) >= 2 else 1.5 if sound.get("j_l_cut_bridges") else 0.0
    breakdown["sound"] = {"score": snd, "max": MAXIMA["sound"], "why": "silence vacuum + foley + audio ledges"}

    # ------------------------------------------------------------- rewatch (5)
    gains = [g for g in (cfg.get("rewatch_gain") or []) if len(str(g).strip()) >= 15]
    rewatch = 5.0 if len(gains) >= 2 else 2.5 if gains else 0.0
    breakdown["rewatch"] = {"score": rewatch, "max": MAXIMA["rewatch"], "why": f"{len(gains)} planted second-view detail(s)"}

    # ----------------------------------------------------------- packaging (5)
    pack = 0.0
    title = str(packaging.get("title", "")).strip()
    pack += 2.0 if 12 <= len(title) <= 70 else 0.0
    pack += 2.0 if len(str(packaging.get("thumbnail_prompt", "")).strip()) >= 20 else 0.0
    pack += 1.0 if str(packaging.get("caption_language", "")).strip() else 0.0
    if not packaging:
        notes.append("packaging: no title/thumbnail/caption plan — the film will be published naked.")
    breakdown["packaging"] = {"score": pack, "max": MAXIMA["packaging"], "why": "title + thumbnail + caption language"}

    total = round(_clamp(sum(v["score"] for v in breakdown.values()), 0.0, 100.0), 1)
    verdict = (
        "MONARCH" if total >= MONARCH
        else "PRODUCTION_CANDIDATE" if total >= PRODUCTION_CANDIDATE
        else "DRAFT_PLUS" if total >= DRAFT_PLUS
        else "DRAFT"
    )
    # Biggest single loss first — this is the repair order for the evaluator-optimizer loop.
    ranked = sorted(
        ({"axis": k, "lost": round(v["max"] - v["score"], 1)} for k, v in breakdown.items() if v["score"] < v["max"]),
        key=lambda d: -d["lost"],
    )
    return {
        "total": total,
        "verdict": verdict,
        "thresholds": {"monarch": MONARCH, "production_candidate": PRODUCTION_CANDIDATE},
        "breakdown": breakdown,
        "repair_order": ranked[:5],
        "notes": notes,
        "duration_s": dur,
        "shots": len(shots),
        "lines": len(lines),
    }


if __name__ == "__main__":
    import json
    import sys

    path = sys.argv[1]
    plan = json.load(open(path, "r", encoding="utf-8"))
    print(json.dumps(score_plan(plan), indent=2))
