#!/usr/bin/env python3
"""Does the rendered world still obey the director plan?

The plan is the spec; `stick_world.js` is the machine. When they drift, every gate can be
green and the film can still be wrong — that is exactly how the first 10 s cut shipped at
the wrong level. This checker parses the world's shot tables and compares them, field by
field, with `director-plan.json`.

  python3 projects/the-stick-v3/tools/check_world_sync.py

Exit 0 when camera position, look-at, lens and move agree on every shot.
"""
from __future__ import annotations

import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
PLAN = ROOT / "director-plan.json"
WORLD = ROOT / "stick_world.js"

CAM_RE = re.compile(
    r"\{\s*sc:\s*'(?P<sc>\w+)',\s*pos:\s*\[(?P<pos>[^\]]+)\],\s*"
    r"look:\s*\[(?P<look>[^\]]+)\],\s*mm:\s*(?P<mm>\d+)\s*\}"
)


def _nums(raw: str) -> list[float]:
    return [float(v) for v in raw.split(",") if v.strip()]


def main() -> int:
    plan = json.loads(PLAN.read_text())
    js = WORLD.read_text()

    cam_block = js[js.index("export const SHOT_CAM"): js.index("export const SHOT_TIMES")]
    cams = list(CAM_RE.finditer(cam_block))
    moves = re.search(r"export const SHOT_MOVES = \[(?P<v>[^\]]+)\]", js)
    times = re.search(r"export const SHOT_TIMES = \[(?P<v>.+?)\];", js, re.S)
    world_moves = [m.strip().strip("'\"") for m in moves.group("v").split(",")]
    world_times = [[float(x) for x in pair.split(",")] for pair in re.findall(r"\[([-\d.,\s]+)\]", times.group("v"))]

    shots = plan["shots"]
    problems: list[str] = []
    if len(cams) != len(shots):
        problems.append(f"world declares {len(cams)} camera entries, plan declares {len(shots)} shots")

    for i, (shot, cam) in enumerate(zip(shots, cams)):
        sid = shot["id"]
        pos, look = _nums(cam.group("pos")), _nums(cam.group("look"))
        for label, world_v, plan_v in (
            ("camera_pos_xyz", pos, shot["camera_pos_xyz"]),
            ("look_at_xyz", look, shot["look_at_xyz"]),
            ("lens_mm_equiv", [int(cam.group("mm"))], [int(shot["lens_mm_equiv"])]),
            ("move", [world_moves[i]], [shot["move"]]),
            ("t0", [world_times[i][0]], [float(shot["t0"])]),
            ("t1", [world_times[i][1]], [float(shot["t1"])]),
        ):
            if world_v != plan_v:
                problems.append(f"{sid}.{label}: world {world_v} != plan {plan_v}")

    if problems:
        print(f"WORLD SYNC FAILED — {len(problems)} divergence(s):")
        for p in problems:
            print(f"  - {p}")
        return 1

    print(f"WORLD SYNC OK — {len(shots)} shots match on position, look-at, lens, move and timing.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
