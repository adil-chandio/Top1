"""spatial_v5 — does anything pass through anything else, along the whole move?

The V3 layout audit tested one camera point and pairs of declared boxes. That is how a
prop ends up inside a shoulder for eleven frames while every gate is green: nobody checked
the path between the keyframes, and nobody checked clearance — only containment.

This layer samples every camera path the plan declares (48 samples per shot), measures the
true point-to-box distance to every prop, and demands a physical clearance envelope: a
camera body is ~15 cm wide plus a matte box, so 0.12 m is the floor and 0.20 m is
comfortable. It also checks that nothing rests above or below the floor and that props only
overlap where a contact was declared.

Laws
  spatial.camera_clearance   — >= 0.12 m from any prop along the entire move
  spatial.camera_not_inside  — zero samples inside geometry
  spatial.prop_interpenetration — overlapping props must declare contact
  spatial.ground_contact     — anything resting on the floor sits on it, within 2 cm
"""

from __future__ import annotations

import math
from typing import Any

from v3.psychology_v3 import Check, Report

SPATIAL_LAWS = ("spatial.camera_clearance", "spatial.camera_not_inside",
                "spatial.prop_interpenetration", "spatial.ground_contact")

MIN_CLEARANCE_M = 0.12
SAMPLES = 48


def _aabb(prop: dict) -> tuple[list[float], list[float]] | None:
    box = prop.get("aabb") or {}
    mn, mx = box.get("min"), box.get("max")
    if not (isinstance(mn, list) and isinstance(mx, list) and len(mn) == 3 == len(mx)):
        return None
    return [float(v) for v in mn], [float(v) for v in mx]


def point_box_distance(p: list[float], mn: list[float], mx: list[float]) -> float:
    d2 = 0.0
    for i in range(3):
        if p[i] < mn[i]:
            d2 += (mn[i] - p[i]) ** 2
        elif p[i] > mx[i]:
            d2 += (p[i] - mx[i]) ** 2
    return math.sqrt(d2)


def _path(shot: dict) -> list[list[float]]:
    """Sample the camera path the world actually performs for this move."""
    pos = [float(v) for v in shot["camera_pos_xyz"]]
    look = [float(v) for v in shot["look_at_xyz"]]
    dist = math.dist(pos, look)
    mv = shot.get("move")
    pts = []
    for i in range(SAMPLES):
        f = i / (SAMPLES - 1)
        p = pos[:]
        if mv in ("slow_push", "dolly_in", "push_in"):
            k = 0.11 * f
            p = [pos[j] + (look[j] - pos[j]) * k for j in range(3)]
        elif mv == "tracking":
            p[0] += 0.30 * (f * 2 - 1)
        elif mv == "crane_up":
            p[1] += 0.34 * f
        elif mv == "handheld_drift":
            p[0] += 0.008 * math.sin(f * math.pi * 2)
            p[1] += 0.006 * math.sin(f * math.pi * 2 + 0.7)
        else:
            p[0] += 0.002 * dist * f
        pts.append(p)
    return pts


def _overlap(a: tuple[list[float], list[float]], b: tuple[list[float], list[float]]) -> bool:
    return all(a[0][i] < b[1][i] and b[0][i] < a[1][i] for i in range(3))


def audit_spatial(plan: dict) -> Report:
    rep = Report(name="spatial_v5")

    props = [p for p in (plan.get("props") or []) if isinstance(p, dict)]
    boxes = [(p.get("name"), _aabb(p), p.get("scene_id")) for p in props]
    boxes = [(n, b, sid) for n, b, sid in boxes if b]

    shots = [s for s in (plan.get("shots") or []) if isinstance(s, dict)]
    tight, inside = [], []

    for s in shots:
        if not (isinstance(s.get("camera_pos_xyz"), list) and isinstance(s.get("look_at_xyz"), list)):
            continue
        scene = s.get("scene_id")
        scene_boxes = [(n, b) for n, b, pid in boxes if scene is None or pid in (None, scene)]
        worst = (float("inf"), None)
        for p in _path(s):
            for name, (mn, mx) in scene_boxes:
                d = point_box_distance(p, mn, mx)
                if d <= 0.0:
                    inside.append((s["id"], name, [round(v, 2) for v in p]))
                if d < worst[0]:
                    worst = (d, name)
        if worst[0] < MIN_CLEARANCE_M:
            tight.append((s["id"], worst[1], round(worst[0], 3)))

    rep.add(Check(
        "spatial.camera_clearance", not tight,
        f"camera passes within {MIN_CLEARANCE_M:.2f} m of a prop on {tight} (shot, prop, "
        f"metres). A camera body plus matte box is 15 cm before the glass; below that the "
        f"frame starts eating the set.",
        evidence={"tight": tight, "samples_per_shot": SAMPLES}))

    rep.add(Check(
        "spatial.camera_not_inside", not inside,
        f"camera is inside geometry on {inside[:4]} — this is the 'cheez andar ghus gayi' "
        f"frame, and it cannot be fixed in the grade.",
        evidence={"violations": len(inside)}))

    contacts = {p.get("name"): set(p.get("contact_with") or []) for p in props}
    bad_pairs = []
    for i in range(len(boxes)):
        for j in range(i + 1, len(boxes)):
            na, ba, _ = boxes[i]
            nb, bb, _ = boxes[j]
            if _overlap(ba, bb) and nb not in contacts.get(na, set()) \
                    and na not in contacts.get(nb, set()):
                bad_pairs.append((na, nb))
    rep.add(Check(
        "spatial.prop_interpenetration", not bad_pairs,
        f"prop pair(s) {bad_pairs} intersect without a declared contact",
        evidence={"pairs": len(bad_pairs)}))

    floaters, sunken = [], []
    for p in props:
        b = _aabb(p)
        if not b or not p.get("rests_on"):
            continue
        low = b[0][1]
        if abs(low) > 0.02 and low > 0:
            floaters.append((p.get("name"), round(low, 3)))
        if low < -0.02:
            sunken.append((p.get("name"), round(low, 3)))
    rep.add(Check(
        "spatial.ground_contact", not floaters and not sunken,
        f"object(s) resting on the floor do not touch it: floating {floaters}, sunken {sunken}",
        evidence={"floating": len(floaters), "sunken": len(sunken)}))

    return rep
