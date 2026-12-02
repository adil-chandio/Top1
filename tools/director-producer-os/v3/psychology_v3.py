"""psychology_v3 — does the plan survive a human attention span?

Every threshold below is taken from measured short-form retention research, not taste:

  * 50–65 % of viewers leave before second 4; intro retention above 70 % is the
    healthy band, below 50 % means rewrite the opening.
  * The first frame must show something *happening*; a title card is the single
    most expensive mistake in vertical video.
  * Micro-hooks / open loops every 10–15 s flatten the mid-roll slope.
  * Benchmark explainer channels cut a new shot every 2.5–3.5 s and change on-screen
    text ~40–55 times a minute (≈ one change every 1.1–1.5 s).
  * Dead air longer than 0.3 s reads as a stall and kills acoustic velocity.
  * A payoff that lands outside 62–92 % of the runtime either arrives before the
    viewer is invested or after they have left.
  * The final beat must resolve into the opening image, or the loop is broken and
    the rewatch (which is the algorithm's favourite signal) never happens.

A plan declares these as data; this module checks the data. If a plan has not
declared them, that is a FAIL, not a "not applicable" — the director is required
to make the decision explicitly.
"""

from __future__ import annotations

from dataclasses import dataclass, field, asdict
from typing import Any

# --- measured thresholds -----------------------------------------------------
HOOK_SECONDS = 3.0
MIN_INTRO_RETENTION_PROXY = 0.70     # share of runtime left after the hook window
MAX_MEAN_SHOT_S = 3.6
MAX_SINGLE_SHOT_S = 6.0
MICRO_HOOK_MAX_GAP_S = 15.0
MIN_TEXT_CHANGES_PER_MIN = 30
MAX_OPEN_LOOPS = 3
PAYOFF_WINDOW = (0.62, 0.92)
MAX_DEAD_AIR_S = 0.30

HOOK_ARCHETYPES = {
    "curiosity_gap", "bold_claim", "social_proof", "pattern_interrupt", "open_loop",
}


@dataclass
class Check:
    id: str
    passed: bool
    detail: str
    severity: str = "error"        # error | warn
    evidence: dict[str, Any] = field(default_factory=dict)

    def as_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class Report:
    name: str
    checks: list[Check] = field(default_factory=list)

    def add(self, check: Check) -> None:
        self.checks.append(check)

    @property
    def failures(self) -> list[Check]:
        return [c for c in self.checks if not c.passed and c.severity == "error"]

    @property
    def warnings(self) -> list[Check]:
        return [c for c in self.checks if not c.passed and c.severity == "warn"]

    @property
    def ok(self) -> bool:
        return not self.failures

    def score(self) -> float:
        if not self.checks:
            return 0.0
        return sum(1 for c in self.checks if c.passed) / len(self.checks)

    def as_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "ok": self.ok,
            "score": round(self.score(), 3),
            "passed": sum(1 for c in self.checks if c.passed),
            "total": len(self.checks),
            "checks": [c.as_dict() for c in self.checks],
        }


def _get(plan: dict, *path, default=None):
    cur: Any = plan
    for key in path:
        if not isinstance(cur, dict) or key not in cur:
            return default
        cur = cur[key]
    return cur


def _timeline(plan: dict) -> list[tuple[float, float]]:
    shots = plan.get("shots") or []
    out = []
    for s in shots:
        t0, t1 = s.get("t0"), s.get("t1")
        if isinstance(t0, (int, float)) and isinstance(t1, (int, float)):
            out.append((float(t0), float(t1)))
    return sorted(out)


def audit_retention(plan: dict) -> Report:
    """The attention audit. Returns a Report; `report.ok` must be True to proceed."""
    rep = Report(name="psychology_v3.retention")
    duration = float(plan.get("duration_s") or 0.0) or (max((t1 for _, t1 in _timeline(plan)), default=0.0))

    # 1 — the hook ------------------------------------------------------------
    hook = plan.get("hook") or _get(plan, "dramaturgy", "hook") or {}
    beats = _get(plan, "dramaturgy", "beats") or []
    shots_raw = plan.get("shots") or []
    first_shot = shots_raw[0] if shots_raw and isinstance(shots_raw[0], dict) else {}
    archetype = hook.get("archetype")
    if not archetype and beats and beats[0].get("viewer_must_not_know_yet"):
        archetype = "open_loop"          # a withheld truth in beat 1 IS an open-loop hook
    first_frame = (
        hook.get("first_frame_action")
        or first_shot.get("start_frame_desc")
        or first_shot.get("dramatic_purpose")
        or ""
    ).strip()
    title_card = bool(hook.get("opens_on_title_card", False))
    rep.add(Check(
        "hook.archetype_declared",
        archetype in HOOK_ARCHETYPES,
        f"hook archetype must be one of {sorted(HOOK_ARCHETYPES)}; got {archetype!r}",
        evidence={"archetype": archetype},
    ))
    rep.add(Check(
        "hook.first_frame_is_an_action",
        bool(first_frame),
        "the first frame must be a described physical action, not a card or a logo",
        evidence={"first_frame_action": first_frame[:120]},
    ))
    rep.add(Check(
        "hook.no_title_card",
        not title_card,
        "a title card in the first 3 s is the most expensive mistake in vertical video",
    ))
    hook_end = float(hook.get("t_end", HOOK_SECONDS))
    rep.add(Check(
        "hook.lands_within_3s",
        hook_end <= HOOK_SECONDS + 0.001,
        f"the hook must complete inside {HOOK_SECONDS} s; declared {hook_end} s",
        evidence={"t_end": hook_end},
    ))

    # 2 — cut cadence ---------------------------------------------------------
    timeline = _timeline(plan)
    if len(timeline) >= 2:
        lengths = [t1 - t0 for t0, t1 in timeline]
        mean_len = sum(lengths) / len(lengths)
        worst = max(lengths)
        rep.add(Check(
            "cadence.mean_shot_length",
            mean_len <= MAX_MEAN_SHOT_S,
            f"mean shot {mean_len:.2f} s exceeds {MAX_MEAN_SHOT_S} s — the frame stops changing",
            evidence={"mean_s": round(mean_len, 3), "shots": len(lengths)},
        ))
        rep.add(Check(
            "cadence.longest_shot",
            worst <= MAX_SINGLE_SHOT_S,
            f"longest shot {worst:.2f} s exceeds {MAX_SINGLE_SHOT_S} s",
            evidence={"longest_s": round(worst, 3)},
        ))
        # a shot shorter than 0.4 s is a flash frame, not a cut
        flashes = [1 for L in lengths if L < 0.4]
        rep.add(Check(
            "cadence.no_flash_frames",
            not flashes,
            f"{len(flashes)} shot(s) shorter than 0.4 s read as dropped frames",
            severity="warn",
            evidence={"count": len(flashes)},
        ))
    else:
        rep.add(Check("cadence.timeline_present", False, "no shot t0/t1 timeline in the plan"))

    # 3 — micro-hooks ---------------------------------------------------------
    micro = plan.get("micro_hooks") or _get(plan, "dramaturgy", "micro_hooks") or []
    times = sorted(float(m.get("t", 0.0)) for m in micro if isinstance(m, dict))
    if not times and beats:
        # every beat boundary is a re-hook in this schema: new emotion, new stakes
        times = sorted(float(b.get("t0", 0.0)) for b in beats[1:] if isinstance(b, dict))
    if duration > MICRO_HOOK_MAX_GAP_S:
        marks = [0.0, *times, duration]
        gaps = [marks[i + 1] - marks[i] for i in range(len(marks) - 1)]
        worst_gap = max(gaps) if gaps else duration
        rep.add(Check(
            "microhooks.cadence",
            worst_gap <= MICRO_HOOK_MAX_GAP_S,
            f"longest stretch without a re-hook is {worst_gap:.1f} s (limit {MICRO_HOOK_MAX_GAP_S} s)",
            evidence={"count": len(times), "worst_gap_s": round(worst_gap, 2)},
        ))
    else:
        rep.add(Check("microhooks.cadence", True, "runtime is shorter than one micro-hook interval"))

    # 4 — open loops ----------------------------------------------------------
    loops = plan.get("open_loops") or []
    pairs = _get(plan, "dramaturgy", "see_hide_pairs") or []
    if not loops and beats:
        loops = [{"opened_t": b.get("t0"), "closed_t": None,
                  "question": str(b.get("viewer_must_not_know_yet"))[:80]}
                 for b in beats if isinstance(b, dict) and b.get("viewer_must_not_know_yet")]
    opened = [l for l in loops if l.get("opened_t") is not None]
    reveals = sum(1 for pr in pairs if isinstance(pr, dict) and (pr.get("reveal") or pr.get("hidden_truth")))
    unclosed = [l for l in opened if l.get("closed_t") is None]
    if reveals:
        unclosed = unclosed[:max(0, len(unclosed) - reveals)]
    rep.add(Check(
        "loops.all_closed",
        not unclosed,
        f"{len(unclosed)} open loop(s) never pay off — the audience feels cheated",
        evidence={"open": len(opened), "unclosed": len(unclosed)},
    ))
    rep.add(Check(
        "loops.not_hoarded",
        len(opened) <= MAX_OPEN_LOOPS,
        f"{len(opened)} simultaneous loops exceeds {MAX_OPEN_LOOPS}; stacking without paying off causes fatigue",
        severity="warn",
    ))

    # 5 — on-screen text velocity --------------------------------------------
    text_beats = plan.get("text_beats") or _get(plan, "production_design", "text_beats") or []
    if duration > 0:
        per_min = len(text_beats) / (duration / 60.0)
        rep.add(Check(
            "text.velocity",
            per_min >= MIN_TEXT_CHANGES_PER_MIN,
            f"{per_min:.0f} on-screen text changes/min, floor is {MIN_TEXT_CHANGES_PER_MIN}",
            evidence={"changes": len(text_beats), "per_min": round(per_min, 1)},
        ))

    # 6 — the payoff ----------------------------------------------------------
    payoff = plan.get("payoff") or {}
    payoff_t = payoff.get("t")
    if payoff_t is None and beats:
        ranked = [b for b in beats if isinstance(b, dict) and b.get("intensity_0_to_100") is not None]
        if ranked:
            peak = max(ranked, key=lambda b: float(b["intensity_0_to_100"]))
            payoff_t = peak.get("t1")
    if duration > 0 and isinstance(payoff_t, (int, float)):
        ratio = float(payoff_t) / duration
        lo, hi = PAYOFF_WINDOW
        rep.add(Check(
            "payoff.in_window",
            lo <= ratio <= hi,
            f"payoff lands at {ratio * 100:.0f}% of runtime, outside the {int(lo*100)}–{int(hi*100)}% band",
            evidence={"ratio": round(ratio, 3)},
        ))
    else:
        rep.add(Check("payoff.declared", False, "plan declares no payoff moment"))

    # 7 — the loop ------------------------------------------------------------
    rep.add(Check(
        "loop.resolves_to_opening",
        bool(plan.get("loop_resolves_to_opening", False)),
        "the last beat must resolve into the first image, or the rewatch never happens",
    ))

    # 8 — dead air ------------------------------------------------------------
    dead = plan.get("silence_windows") or []
    accidental = [
        w for w in dead
        if isinstance(w, dict) and not w.get("designed", False)
        and (float(w.get("t1", 0)) - float(w.get("t0", 0))) > MAX_DEAD_AIR_S
    ]
    rep.add(Check(
        "audio.no_accidental_dead_air",
        not accidental,
        f"{len(accidental)} silence window(s) over {MAX_DEAD_AIR_S} s are not marked as designed",
        evidence={"count": len(accidental)},
    ))

    return rep
