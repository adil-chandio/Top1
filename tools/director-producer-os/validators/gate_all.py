#!/usr/bin/env python3
"""Run every pre-production gate on one director plan and write a forensic report.

  python3 tools/director-producer-os/validators/gate_all.py projects/<slug>/director-plan.json

Runs, in order:
  Gate 0.5  director_linter      — the 32 V15 cinema/optics/blocking laws + anti-clone
  Gate 1    tabahi_linter        — retention, density, render contract, assets, layout, DNA

Exit code 0 only when both gates pass with zero errors.  Writes
`<plan_dir>/GATE-REPORT.json` and `GATE-REPORT.md` next to the plan so the numbers travel
with the project instead of living in a chat message.
"""
from __future__ import annotations

import datetime as _dt
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "tools" / "director-producer-os"))
sys.path.insert(0, str(ROOT / "tools" / "director-producer-os" / "validators"))

from director_linter import lint_director_plan  # noqa: E402
from tabahi_linter import run as run_tabahi  # noqa: E402
from v4 import audit_realism, audit_feel, level_score  # noqa: E402
from v4.world_impl_v4 import audit_world_impl, load_sources  # noqa: E402
from v5 import audit_kinematics, audit_spatial, audit_craft  # noqa: E402
from v4.score_v4 import WEIGHTS  # noqa: E402


def main(argv: list[str] | None = None) -> int:
    argv = argv or sys.argv[1:]
    if len(argv) != 1:
        print(__doc__)
        return 2
    path = pathlib.Path(argv[0]).resolve()
    plan = json.loads(path.read_text())

    d_err, d_warn, d_sum = lint_director_plan(plan, check_history=True)
    reports = run_tabahi(plan)

    rows = []
    for rep in reports:
        passed = sum(1 for c in rep.checks if c.passed)
        rows.append({
            "gate": rep.name,
            "passed": passed,
            "total": len(rep.checks),
            "ok": rep.ok,
            "failures": [
                {"id": c.id, "severity": c.severity, "detail": c.detail}
                for c in rep.checks if not c.passed
            ],
        })

    tabahi_ok = all(r.ok for r in reports)

    # V4 (INVINCIBLE) layer: realism and feel are gated the same way as everything else
    v4_reports = [audit_realism(plan), audit_feel(plan),
                  audit_world_impl(plan, load_sources(plan, ROOT))]
    v5_reports = [audit_kinematics(plan), audit_spatial(plan), audit_craft(plan)]
    v4_reports += v5_reports
    v4_ok = all(r.ok for r in v4_reports)
    v5_ok = all(r.ok for r in v5_reports)
    for rep in v4_reports:
        passed = sum(1 for c in rep.checks if c.passed)
        rows.append({
            "gate": rep.name, "passed": passed, "total": len(rep.checks), "ok": rep.ok,
            "failures": [{"id": c.id, "severity": c.severity, "detail": c.detail}
                         for c in rep.checks if not c.passed],
        })

    by_name = {r.name: r for r in v4_reports}
    tabahi_rows = [r for r in rows if r["gate"].startswith(("psychology", "cinema", "physical", "creative"))]
    realism_row = next(r for r in rows if r["gate"] == "realism_v4")
    impl_row = next(r for r in rows if r["gate"] == "world_impl_v4")
    v5_pass = sum(r["passed"] for r in rows if r["gate"].endswith("_v5"))
    v5_total = sum(r["total"] for r in rows if r["gate"].endswith("_v5"))
    realism_passed = realism_row["passed"] + impl_row["passed"] + v5_pass
    realism_total = realism_row["total"] + impl_row["total"] + v5_total
    feel_row = next(r for r in rows if r["gate"] == "feel_v4")
    score = level_score(
        plan,
        director_errors=d_err, director_warnings=d_warn,
        tabahi_passed=sum(r["passed"] for r in tabahi_rows),
        tabahi_total=sum(r["total"] for r in tabahi_rows),
        realism_passed=realism_passed, realism_total=realism_total,
        feel_passed=feel_row["passed"], feel_total=feel_row["total"],
        divergence_pct=(d_sum.get("anti_clone") or {}).get("divergence_vs_latest_pct"),
        blocked=bool(d_err) or not tabahi_ok or not v4_ok or not v5_ok,
    )

    ok = not d_err and tabahi_ok and v4_ok and v5_ok

    report = {
        "project_id": plan.get("project_id"),
        "generated_at": _dt.datetime.now(_dt.timezone.utc).isoformat(timespec="seconds"),
        "plan": str(path.relative_to(ROOT)),
        "verdict": "PASS" if ok else "BLOCKED",
        "gate_0_5_director_linter": {
            "errors": d_err, "warnings": d_warn, "summary": d_sum,
            "ok": not d_err,
        },
        "gate_1_tabahi": {
            "reports": tabahi_rows,
            "passed": sum(r["passed"] for r in tabahi_rows),
            "total": sum(r["total"] for r in tabahi_rows),
            "ok": tabahi_ok,
        },
        "gate_3_v5": {
            "reports": [r for r in rows if r["gate"].endswith("_v5")],
            "passed": sum(r["passed"] for r in rows if r["gate"].endswith("_v5")),
            "total": sum(r["total"] for r in rows if r["gate"].endswith("_v5")),
            "ok": v5_ok,
        },
        "gate_2_v4": {
            "reports": [r for r in rows if r["gate"] in ("realism_v4", "feel_v4", "world_impl_v4")],
            "passed": sum(r["passed"] for r in rows if r["gate"] in ("realism_v4", "feel_v4", "world_impl_v4")),
            "total": sum(r["total"] for r in rows if r["gate"] in ("realism_v4", "feel_v4", "world_impl_v4")),
            "ok": v4_ok,
        },
        "level_score": score,
    }

    (path.parent / "GATE-REPORT.json").write_text(json.dumps(report, indent=2) + "\n")

    md = [
        f"# Gate report — {report['project_id']}",
        "",
        f"`{report['plan']}` · {report['generated_at']} · **{report['verdict']}**",
        "",
        "| Gate | Contract | Result |",
        "|---|---|---|",
        f"| 0.5 director_linter | 32 V15 cinema/optics/blocking laws + anti-clone | "
        f"{'PASS' if not d_err else 'FAIL'} — {len(d_err)} error(s), {len(d_warn)} warning(s) |",
        f"| 1 tabahi | retention · density · render contract · assets · layout · DNA | "
        f"{'PASS' if tabahi_ok else 'FAIL'} — {report['gate_1_tabahi']['passed']}/"
        f"{report['gate_1_tabahi']['total']} checks |",
        f"| 3 v5 physics + craft | shutter, blur, DoF, gait, gravity, clearance, kernel | "
        f"{'PASS' if v5_ok else 'FAIL'} — {report['gate_3_v5']['passed']}/"
        f"{report['gate_3_v5']['total']} checks |",
        f"| 2 v4 realism + feel | 85 mm survival, affect curve, senses, metaphor, attention | "
        f"{'PASS' if v4_ok else 'FAIL'} — {report['gate_2_v4']['passed']}/"
        f"{report['gate_2_v4']['total']} checks |",
        "",
        f"**LEVEL {score['score']} / 100 — {score['band']}** "
        f"({score['note']}; baseline {score['baseline']}, delta {score['delta_vs_baseline']:+.1f})",
        "",
        "| axis | points | of |",
        "|---|---|---|",
    ]
    for axis, pts in score["points"].items():
        md.append(f"| {axis} | {pts} | {WEIGHTS[axis]:.0f} |")
    md += [
        "",
        "## Measured",
        "",
        f"- shots: {d_sum.get('shots_count')} · beats: {d_sum.get('beats_count')} · "
        f"duration: {d_sum.get('duration_s')} s · format: {d_sum.get('format')}",
        f"- moving-shot ratio: {d_sum.get('moving_shot_ratio')} · "
        f"shallow-DoF ratio: {d_sum.get('shallow_dof_ratio')} · "
        f"stillness beats: {d_sum.get('stillness_beats')}",
        f"- protected HUD-free climax: {d_sum.get('protected_climax_total_s')} s",
        f"- visual routes: {', '.join(d_sum.get('visual_routes_used', []))}",
        "",
        "## Anti-clone",
        "",
    ]
    ac = d_sum.get("anti_clone") or {}
    md += [f"- divergence vs latest (`{ac.get('latest_project_id')}`): "
           f"**{ac.get('divergence_vs_latest_pct')}%** (floor 65%)",
           f"- worst of last three: {ac.get('min_divergence_across_recent3_pct')}% · "
           f"compared against {ac.get('compared_against')} production(s)", ""]
    if d_err or not tabahi_ok:
        md += ["## Failures", ""]
        md += [f"- `director_linter` — {e}" for e in d_err]
        for r in rows:
            md += [f"- `{r['gate']}` — {f['id']}: {f['detail']}"
               for r in rows for f in r["failures"]]
        md.append("")
    (path.parent / "GATE-REPORT.md").write_text("\n".join(md))

    print(f"{report['verdict']}: director_linter {len(d_err)}E/{len(d_warn)}W · "
          f"tabahi {report['gate_1_tabahi']['passed']}/{report['gate_1_tabahi']['total']} · "
          f"v4 {report['gate_2_v4']['passed']}/{report['gate_2_v4']['total']}")
    print(f"LEVEL {score['score']}/100 — {score['band']} "
          f"({score['note']}, delta vs baseline {score['delta_vs_baseline']:+.1f})")
    print(f"wrote {path.parent / 'GATE-REPORT.md'}")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
