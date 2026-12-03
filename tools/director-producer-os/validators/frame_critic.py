#!/usr/bin/env python3
"""
FRAME CRITIC — one score, one top defect, and one *executable* action id per shot.
(`tools/director-producer-os/validators/frame_critic.py`)

This is roadmap Phase 2 (reference 16). Until now our validators proved the **contract**
(frame count, loudness, loop seam, lint) and `look_forensics.py` measured the **picture**, but
nothing merged them into a per-shot verdict an agent could act on. So every look decision ended as
an argument. It ends here: the critic reads the artifacts the pipeline already produces, scores each
plate, and names the single biggest defect plus the catalog action that fixes it.

Three design rules, all learned the hard way in this repository:
1. **No free-text advice.** Every suggestion must resolve to an id in
   `tools/director-producer-os/catalog/fix_actions.json`, which carries cost (stills vs full render)
   and the gate that proves it. An orphan action id is a hard error, not a warning.
2. **Missing data is a finding, never a skip.** If a film has speech but no `face-tracks.json`, that
   is exactly the defect we spent three commits instrumenting; the critic says so and points at
   `A-FACE-TRACK-BUILD` (a zero-render action). Silent skips are how films ship blind.
3. **Absolute scores screen; drift gates.** Photographic band numbers come from
   `tools/look_forensics_refs/natural_anchors.json`, never from taste.

    python3 tools/director-producer-os/validators/frame_critic.py projects/<slug> \
        [--stills exports/<slug>/stills] [--out projects/<slug>/critic.json] [--json]
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DPO = os.path.dirname(HERE)                            # tools/director-producer-os
ROOT = os.path.dirname(os.path.dirname(DPO))          # repository root
TOOLS = os.path.join(ROOT, "tools")
sys.path.insert(0, TOOLS)

import look_forensics as lf  # noqa: E402

ACTIONS_PATH = os.path.join(DPO, "catalog", "fix_actions.json")
LOOP_CEILING = 6.0            # verify_imax_mp4's contract on this studio's masters
GRADE_HEADROOM = 0.15         # A-GRADE-* is refused below this much headroom

# defect -> (penalty at full strength, action ids in order, human sentence)
RULES = {
    "FLAT_MIDGROUND": (26, ["A-MIDGROUND-TEXTURE"],
                       "textureless area dominates the lit frame: mid-ground needs real microtexture"),
    "PLASTIC_SURFACE": (22, ["A-MIDGROUND-TEXTURE", "A-SHADOW-TEXEL"],
                        "MSCN beta below the photographic band: surfaces read as uniform plastic"),
    "SPECTRUM_OFF_BAND": (16, ["A-MIDGROUND-TEXTURE", "A-CLIP-ROLLOFF"],
                          "power-spectrum slope outside the photographic band: dead-flat or grain-blown"),
    "HIGHLIGHT_CLIP": (14, ["A-CLIP-ROLLOFF"],
                       "highlights pinned to the ceiling instead of rolling off"),
    "SEALED_MOUTH": (30, ["A-FACE-TRACK-BUILD", "A-JAW-DEFORM"],
                     "this shot carries speech but has no face performance applied"),
    "THIN_FACE_TRACK": (12, ["A-JAW-DEFORM"],
                        "a face track exists but leaves speech frames unanimated"),
    "NO_LOOK_BASELINE": (8, ["A-LOOK-BASELINE-SNAPSHOT"],
                         "no look baseline: 'the picture got worse' is currently an opinion"),
    "GRADE_HEADROOM_SPENT": (0, [],
                             "loop seam is inside 15 % of its ceiling: the grade is frozen, do not push contrast"),
    "BIOMECHANICS": (40, ["A-SHADOW-TEXEL"],
                     "the renderer reported biomechanics violations"),
    "SEAM_OVER_CEILING": (35, ["A-RE-MASTER"],
                          "the loop seam is past its contract ceiling: this is no longer a loopable film"),
    "NO_SEAM_MEASUREMENT": (6, ["A-SEAM-MEASURE"],
                            "a master exists but no loop measurement does, so the grade freeze is unenforced"),
    "NO_MOTION_TRACK": (10, ["A-MOTION-TRACK-RETARGET"],
                        "a full-body shot has no baked performance: the gait is procedural, so the "
                        "feet are trusted to an IK solver frame by frame instead of a take"),
    "CAMERA_MONOTONY": (12, ["A-REFRAME-90"],
                        "same shot_size and same move for 3+ shots in a row: the grammar is stuck, "
                        "not the pixels - a 90-degree op on the middle shot is the cheapest break"),
}


BODY_RE = re.compile(r"full_body|walk|stand|limp|shuffle", re.I)


def shot_meta(plan):
    """SHOT id -> the two plan fields the motion rule needs. Absent plan = no rule, no guess."""
    return {str(s.get("id", "")).upper(): {"subject_id": s.get("subject_id", ""),
                                           "move": s.get("move", "")}
            for s in ((plan or {}).get("shots", []) or [])}


def monotony_flags(plan):
    """Shot ids that sit in a run of >= 3 shots with identical (shot_size, move).

    The middle of each run is what we flag, never the ends: the first shot of a run earns its
    size (it establishes) and the last one earns it too (it lands). The middle is the one that
    could have been a different angle for free.
    """
    shots = (plan or {}).get("shots", []) or []
    keys = [(s.get("shot_size"), s.get("move")) for s in shots]
    ids = [str(s.get("id", "")).upper() for s in shots]
    flagged = []
    i = 0
    while i < len(keys):
        j = i
        while j + 1 < len(keys) and keys[j + 1] == keys[i] and keys[i][0]:
            j += 1
        if j - i + 1 >= 3:
            flagged += ids[i + 1:j]
        i = j + 1
    return flagged


def load_json(path, default=None):
    if path and os.path.isfile(path):
        try:
            return json.load(open(path, encoding="utf-8"))
        except Exception as exc:  # a corrupt artifact is a finding too
            return {"_error": f"{type(exc).__name__}: {exc}", "_path": path}
    return default


def action_catalog():
    doc = load_json(ACTIONS_PATH)
    if not doc:
        raise SystemExit(f"missing {ACTIONS_PATH}")
    return {a["id"]: a for a in doc["actions"]}


def shot_windows(plan, fps):
    """SHOT id -> (first_frame, last_frame) from the contracted plan.

    The plate name *is* the shot id (`S07.png` <-> shots[].id == "S07"), which is the whole reason
    this critic can join a picture measurement to a directorial intent without any guesswork. If a
    render ever writes plates under a different scheme, it returns fewer windows and the critic
    scores those shots with no speech context - visible in the JSON, not silently wrong.
    """
    out = {}
    for s in (plan or {}).get("shots", []) or []:
        sid = str(s.get("id", "")).upper()
        if not sid:
            continue
        f0 = round(float(s.get("t0", 0.0)) * fps)
        f1 = round(float(s.get("t1", s.get("t0", 0.0))) * fps)
        out[sid] = (f0, max(f1, f0))
    return out


def line_windows(plan, timings, rows, stills_dir=""):
    """(line_id, frame0, frame1) x shot windows, from the *contracted* caption timings.

    Kept separate from main() so a test can build the same context without a render. Returns
    (windows, line_frames): `windows` maps SHOT id -> (first_frame, last_frame).
    """
    fps = (timings or {}).get("fps", 30)
    lines = (timings or {}).get("lines", []) or []
    line_frames = [(l.get("id"), round(float(l.get("t0", 0)) * fps),
                    round(float(l.get("t1", 0)) * fps)) for l in lines]
    return shot_windows(plan, (plan or {}).get("fps", fps)), line_frames


def score_shot(row, anchor, ctx):
    """Deterministic 0-100 per plate, weighted by *how far* out of band the frame sits.

    The severities come from look_forensics.defect_severities - the same ruler the look gate
    scores with - so the critic can never disagree with the scorer about what was measured.
    Binary flags were the first attempt here and they were useless: 15 of 16 shots tied at 74.0
    and the ranking (which plate to fix first) came out as noise. Graded severity reproduces the
    order a human gets from looking: S08 clean, S01/S02/S05 middle, the S11-S16 empty-wall wides
    and the S13 workshop at the bottom.
    """
    defects, notes = [], []
    sev = lf.defect_severities(row, anchor)
    for name in ("FLAT_MIDGROUND", "PLASTIC_SURFACE", "SPECTRUM_OFF_BAND", "HIGHLIGHT_CLIP"):
        s = float(sev.get(name, 0.0) or 0.0)
        if s >= 0.02:
            defects.append((name, s))
    for name, key in (("GRADE_HEADROOM_SPENT", "grade_blocked"), ("SEALED_MOUTH", "sealed_mouth"),
                      ("THIN_FACE_TRACK", "thin_track"), ("NO_LOOK_BASELINE", "no_baseline"),
                      ("BIOMECHANICS", "biomech"), ("SEAM_OVER_CEILING", "seam_broken"),
                      ("NO_SEAM_MEASUREMENT", "seam_unmeasured"), ("NO_MOTION_TRACK", "no_motion_track"),
                      ("CAMERA_MONOTONY", "monotone")):
        if ctx.get(key):
            defects.append((name, 1.0))
            if name == "GRADE_HEADROOM_SPENT" and ctx.get("loop_mae") is not None:
                head = 1.0 - float(ctx["loop_mae"]) / LOOP_CEILING
                notes.append(f"loop_mae {ctx['loop_mae']} leaves {100 * max(head, 0.0):.0f}% "
                             f"of the {LOOP_CEILING} ceiling for A-GRADE-RELAX")
    # "top defect" = the one that actually moved the score (weight x severity), not the one with
    # the prettiest ratio. Sorting on raw severity made a 10-point bookkeeping gap outrank a
    # saturated 26-point look defect on every single plate.
    defects.sort(key=lambda x: (-RULES[x[0]][0] * x[1], x[0]))
    catalog = ctx.get("catalog") or {}
    pen, actions, contract, seen = 0.0, [], [], set()
    for d, s in defects:
        weight, act_ids, sentence = RULES[d]
        pen += weight * s
        notes.append(f"{d} ({s:.2f}): {sentence}")
        for a in act_ids:
            if not a or a in seen:
                continue
            seen.add(a)
            # An action whose reversibility starts with CONTRACT is a bill, not a fix: putting
            # A-RE-MASTER on 16 shots would tell the operator to burn 72 min of GPU per plate.
            # It is reported on its own line so it is never *lost*.
            (contract if str(catalog.get(a, {}).get("reversibility", "")).startswith("CONTRACT")
             else actions).append(a)
    return {"score": round(max(0.0, 100.0 - pen), 2),
            "defects": [d for d, _ in defects], "top_defect": defects[0][0] if defects else "",
            "notes": notes,
            "actions": actions, "contract_actions": contract,
            "severity": {d: round(s, 4) for d, s in defects}}


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("project", help="projects/<slug>")
    ap.add_argument("--stills", default="", help="dir of plates (default: <project>/stills then exports/<slug>/stills)")
    ap.add_argument("--out", default="", help="write critic.json here (default: <project>/critic.json)")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args(argv)

    proj = args.project if os.path.isabs(args.project) else os.path.join(ROOT, args.project)
    slug = os.path.basename(proj.rstrip("/"))
    exports = os.path.join(ROOT, "exports", slug)
    stills = args.stills or next((d for d in (os.path.join(proj, "stills"), os.path.join(exports, "stills"))
                                  if os.path.isdir(d)), "")
    baseline_path = os.path.join(proj, "look-baseline.json")
    baseline = load_json(baseline_path)
    anchor = lf.load_anchor()
    catalog = action_catalog()
    orphans = sorted({a for _, acts, _ in RULES.values() for a in acts if a not in catalog})
    if orphans:
        print(f"FATAL: rule(s) suggest action id(s) not in the catalog: {', '.join(orphans)} — "
              f"an uncatalogued action has no gate and no cost, so it is not a fix, it is a wish",
              file=sys.stderr)
        return 3

    plan = load_json(os.path.join(proj, "director-plan.json"), {})
    timings = load_json(os.path.join(proj, "caption-timings.json"), {})
    tracks = load_json(os.path.join(proj, "face-tracks.json"))
    forensics = load_json(os.path.join(exports, "v15-forensics.json")) or load_json(os.path.join(exports, "forensics.json"))
    loop = load_json(os.path.join(exports, "loop-seek.json")) or load_json(os.path.join(proj, "loop-seek.json"))

    if not stills and not baseline:
        print(json.dumps({"error": f"nothing to score: no plates in {stills or '<none>'} and no {baseline_path}",
                          "first_action": "A-LOOK-BASELINE-SNAPSHOT",
                          "how": "node projects/<slug>/render_stick_paradox_stills.mjs (or your render_*_stills.mjs), then "
                                 "look_forensics.py <stills> --snapshot --json " + baseline_path}, indent=1))
        return 2

    files = sorted(glob.glob(os.path.join(stills, "S*.png"))) if stills else []
    rows_by_name = {r["file"]: r for r in (baseline or {}).get("frames", [])}
    if files:
        for f in files:
            rows_by_name[os.path.basename(f)] = lf.measure(f, anchor)

    fps = (timings or {}).get("fps", plan.get("fps", 30) if plan else 30)
    windows, line_frames = line_windows(plan, timings, rows_by_name)
    track_lines = {l["id"]: l for l in (tracks or {}).get("lines", [])}
    violations = ((forensics or {}).get("cast") or {}).get("biomechanicsViolations")
    if isinstance(violations, list):
        violations = len(violations)
    loop_mae = (loop or {}).get("loop_mae_current")
    # a master on disk with no seam measurement is a hole in the gate; a project that has not
    # rendered a master yet is not. Only the first one is a finding.
    motion = load_json(os.path.join(proj, "motion-tracks.json"))
    monotone = set(monotony_flags(plan))
    windows_meta = shot_meta(plan)
    masters = sorted(glob.glob(os.path.join(exports, "*.mp4")))
    seam_unmeasured = bool(masters) and not loop
    grade_blocked = bool(loop_mae and loop_mae > LOOP_CEILING * (1 - GRADE_HEADROOM))

    shots = []
    for name in sorted(rows_by_name):
        row = rows_by_name[name]
        sid = os.path.splitext(name)[0].upper()
        win = windows.get(sid)
        overlaps = [lid for (lid, f0, f1) in line_frames if win and not (f1 < win[0] or f0 > win[1])]
        covered = [track_lines.get(lid) for lid in overlaps]
        covered = [c for c in covered if c]
        ctx = {
            "speech_overlaps": bool(overlaps),
            "sealed_mouth": bool(overlaps) and not tracks,
            "thin_track": bool(covered) and any((c.get("coverage") or 0) < 0.90 for c in covered),
            "coverage": (sum(c.get("coverage", 0) for c in covered) / len(covered)) if covered else None,
            "no_baseline": baseline is None,
            "biomech": bool(violations),
            "biomech_count": violations or 0,
            "grade_blocked": grade_blocked,
            "loop_mae": loop_mae,
            "seam_broken": bool(loop_mae and loop_mae > LOOP_CEILING),
            "seam_unmeasured": seam_unmeasured,
            "no_motion_track": motion is None and bool(BODY_RE.search(
                f"{(windows_meta.get(sid) or {}).get('subject_id','')} {(windows_meta.get(sid) or {}).get('move','')}")),
            "monotone": sid in monotone,
            "catalog": catalog,
        }
        v = score_shot(row, anchor, ctx)
        actions = v["actions"]
        shots.append({
            "shot": sid, "score": v["score"], "defects": v["defects"], "severity": v["severity"],
            "top_defect": v["top_defect"],
            "actions": actions, "contract_actions": v["contract_actions"],
            "cost_stills_to_clear": sum(catalog[a]["cost_stills"] for a in actions),
            "cost_full_to_clear": max([catalog[a]["cost_full"] for a in actions] or [0]),
            "next_command": catalog[actions[0]]["run"] if actions else "",
            "nss": {k: row.get(k) for k in ("alpha", "beta", "flatness_lit", "flatness",
                                            "clip_ratio", "cgi_risk")},
            "coverage": ctx["coverage"], "speech_lines": overlaps, "notes": v["notes"],
        })
    # tie-break on the measured number, never on dict order: two plates can both saturate
    # FLAT_MIDGROUND and the operator still deserves a deterministic "fix this one first".
    shots.sort(key=lambda s: (s["score"], s["nss"].get("cgi_risk") or 0.0, s["shot"]))
    emitted = {a for _, acts, _ in RULES.values() for a in acts}
    # "cheapest fix first" is not a style preference, it is the point of the catalog: an agent
    # that only has time for one action must end up doing the free measurement, not the render.
    mispriced = []
    for d, (_, acts, _) in RULES.items():
        if len(acts) > 1:
            cheapest = min(range(len(acts)), key=lambda i: catalog[acts[i]]["cost_stills"])
            if cheapest != 0:
                mispriced.append(f"{d} -> {' then '.join(acts)} (stills cost "
                                 + ", ".join(str(catalog[a]["cost_stills"]) for a in acts) + ")")
    if mispriced:
        print("FATAL: a rule lists a cheaper action after a costlier one:\n  "
              + "\n  ".join(mispriced)
              + "\nAn agent with time for one action must end up doing the free one.", file=sys.stderr)
        return 4
    summary = {
        "slug": slug,
        "plates_scored": len(shots),
        "photographic_band": {k: anchor[k] for k in ("alpha_p05", "alpha_p90", "beta_p10", "flatness_lit_p90", "clip_ratio_p99")},
        "face_track": "present" if tracks else "ABSENT",
        "look_baseline": ("present" if baseline else "ABSENT")
                         + (f" (ruler {baseline.get('scorer_sha', 'unversioned')}"
                            + ("" if not baseline.get("scorer_sha") or baseline.get("scorer_sha") == lf.scorer_sha()
                               else f" != {lf.scorer_sha()} STALE: re-snapshot)")
                            + ")" if baseline else ""),
        "loop_mae": loop_mae, "grade_actions_blocked": grade_blocked,
        "worst": shots[0]["shot"], "best": shots[-1]["shot"],
        "worst_defect": shots[0]["top_defect"],
        "actions_needed": sorted({a for s in shots for a in s["actions"]}),
        "contract_actions_needed": sorted({a for s in shots for a in s["contract_actions"]}),
        "catalog_actions_no_rule_emits_them": sorted(set(catalog) - emitted),
        "budget_advice": (f"{len(shots)} plate(s) scored, {sum(1 for s in shots if s['defects'])} "
                          f"carrying at least one defect; clearing the top defect of the worst "
                          f"{sum(1 for s in shots if s['score'] < 90)} needs "
                          f"{sum(catalog[a]['cost_stills'] for a in {a for s in shots for a in s['actions'][:1]})}"
                          f" stills pass(es) per shot and "
                          f"{max([catalog[a]['cost_full'] for s in shots for a in s['actions'][:1]] or [0])}"
                          f" full render — full render only after the stills pass is green"),
    }
    doc = {"schema": "top1.frame_critic/1", "summary": summary, "shots": shots}
    out = args.out or os.path.join(proj, "critic.json")
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    # atomic: a verdict file that is half-written is worse than no verdict file, because the next
    # agent reads it as ground truth.
    with open(out + ".tmp", "w", encoding="utf-8") as fh:
        json.dump(doc, fh, indent=1)
    os.replace(out + ".tmp", out)

    if args.json:
        print(json.dumps(doc, indent=1))
    else:
        w = max(len(s["shot"]) for s in shots) + 2
        print(f"{'shot'.ljust(w)}{'score':>7}  {'top defect':<22} actions")
        for s in shots:
            print(f"{s['shot'].ljust(w)}{s['score']:>7}  {s['top_defect'] or '-':<22} "
                  f"{', '.join(s['actions']) or 'none'}"
                  + (f"  [{', '.join(s['contract_actions'])}]" if s["contract_actions"] else ""
                     + (f"  sev={s['severity'].get(s['top_defect'], 0):.2f}" if s["top_defect"] else "")))
        nxt = next((s["next_command"] for s in shots if s["next_command"]), "")
        if nxt:
            print(f"\nNEXT STEP ({shots[0]['shot']}, {shots[0]['top_defect']}): {nxt}")
        print("\nSUMMARY " + json.dumps(summary))
        print("wrote", out)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
