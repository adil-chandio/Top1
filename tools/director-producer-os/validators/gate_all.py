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
    ok = not d_err and tabahi_ok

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
            "reports": rows,
            "passed": sum(r["passed"] for r in rows),
            "total": sum(r["total"] for r in rows),
            "ok": tabahi_ok,
        },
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
            md += [f"- `{r['gate']}` — {f['id']}: {f['detail']}" for f in r["failures"]]
        md.append("")
    (path.parent / "GATE-REPORT.md").write_text("\n".join(md))

    print(f"{report['verdict']}: director_linter {len(d_err)}E/{len(d_warn)}W · "
          f"tabahi {report['gate_1_tabahi']['passed']}/{report['gate_1_tabahi']['total']}")
    print(f"wrote {path.parent / 'GATE-REPORT.md'}")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
