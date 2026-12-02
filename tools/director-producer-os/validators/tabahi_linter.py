#!/usr/bin/env python3
"""TABAHI linter — the V3 gate a director plan must survive before production.

  python3 tools/director-producer-os/validators/tabahi_linter.py projects/<slug>/director-plan.json
  ... --json          machine-readable
  ... --floor 0.7     raise the anti-clone floor

Runs five audits in one pass:
  psychology_v3.retention      hook, cut cadence, micro-hooks, loops, payoff, text velocity
  physical_v3.render_contract  AA, soft shadows, contact shadows, tone curve, encode, environment
  physical_v3.assets           the body and the props must meet an asset contract
  physical_v3.layout           no interpenetration, no floating, camera never inside geometry
  creative_dna                 all eight genome axes, anti-clone floor, signature frame

Exit code 0 only when every error-severity check passes.
"""

from __future__ import annotations

import argparse
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "director-producer-os"))

from v3 import (  # noqa: E402
    audit_assets, audit_density, audit_dna, audit_layout, audit_render_contract, audit_retention,
)
from v3.creative_dna import DEFAULT_FLOOR, load_fingerprints  # noqa: E402

GREEN, RED, YELLOW, DIM, RESET = "\033[32m", "\033[31m", "\033[33m", "\033[2m", "\033[0m"


def run(plan: dict, floor: float = DEFAULT_FLOOR, fingerprints=None):
    reports = [
        audit_retention(plan),
        audit_density(plan),
        audit_render_contract(plan),
        audit_assets(plan),
        audit_layout(plan),
        audit_dna(plan, fingerprints if fingerprints is not None else load_fingerprints(), floor),
    ]
    return reports


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="TABAHI (V3) director plan gate")
    ap.add_argument("plan", help="path to director-plan.json")
    ap.add_argument("--floor", type=float, default=DEFAULT_FLOOR)
    ap.add_argument("--fingerprints", default=None)
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args(argv)

    plan = json.loads(pathlib.Path(args.plan).read_text())
    fps = load_fingerprints(args.fingerprints) if args.fingerprints else None
    reports = run(plan, args.floor, fps)

    if args.json:
        print(json.dumps({"project": plan.get("project_id"),
                          "reports": [r.as_dict() for r in reports]}, indent=2))
    else:
        total_p = total_n = 0
        for rep in reports:
            passed = sum(1 for c in rep.checks if c.passed)
            total_p += passed
            total_n += len(rep.checks)
            mark = f"{GREEN}OK{RESET}" if rep.ok else f"{RED}FAIL{RESET}"
            print(f"\n{mark}  {rep.name}   {passed}/{len(rep.checks)}")
            for c in rep.checks:
                if c.passed:
                    continue
                tag = f"{RED}ERROR{RESET}" if c.severity == "error" else f"{YELLOW}WARN {RESET}"
                print(f"   {tag} {c.id}")
                print(f"         {DIM}{c.detail}{RESET}")
        print(f"\n{'=' * 68}\nTOTAL {total_p}/{total_n} checks passed"
              f" — {'PASS' if all(r.ok for r in reports) else 'BLOCKED'}")

    return 0 if all(r.ok for r in reports) else 1


if __name__ == "__main__":
    raise SystemExit(main())
