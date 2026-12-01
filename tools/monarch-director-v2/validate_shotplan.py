#!/usr/bin/env python3
"""MONARCH Director v2 — shot-plan validator. PASS = render permission. No deps (stdlib)."""
import json, re, sys

HEX = re.compile(r"^#[0-9A-Fa-f]{6}$")
LENS = {"ECU": (60, 135), "CU": (60, 135), "MS": (35, 60), "WS": (18, 35), "EST": (18, 35)}
FRAME_FIELDS = {"renderer", "scale", "camera", "focus", "lights", "materials", "color"}
ACCENTS = {"#FFD93D", "#39FF14"}


def fail(errors, msg):
    errors.append(msg)


def main(path):
    plan = json.load(open(path))
    E = []
    meta = plan.get("meta", {})
    rt = meta.get("runtime_s", 0)
    if meta.get("fps") not in (24, 25, 30, 60):
        fail(E, "meta.fps must be 24/25/30/60")
    if not re.match(r"^[0-9]+x[0-9]+$", str(meta.get("canvas", ""))):
        fail(E, "meta.canvas must be WxH")

    dna = plan.get("dna", {})
    for k in ("promise", "structure", "metaphor"):
        if not str(dna.get(k, "")).strip():
            fail(E, f"dna.{k} empty (Bolanos: compelling lens + stated structure)")
    if "MONARCH" not in str(dna.get("trend_signature", "")):
        fail(E, "dna.trend_signature must reference MONARCH")

    cs = plan.get("color_script", {})
    if set(cs.get("ratio", {}).keys()) != {"dominant_60", "secondary_30", "accent_10"}:
        fail(E, "color_script.ratio must be exactly 60/30/10 (Iman law)")
    acts = cs.get("acts", [])
    t = 0.0
    for a in acts:
        if abs(a.get("t0", -1) - t) > 1e-6:
            fail(E, f"color act gap/overlap at {a.get('act')} (t0={a.get('t0')} vs {t})")
        t = a.get("t1", t)
        for ck in ("key_color", "fill_color", "accent"):
            if not HEX.match(str(a.get(ck, ""))):
                fail(E, f"act {a.get('act')}.{ck} not hex")
        if not str(a.get("mood", "")).strip() or not str(a.get("mood_env", "")).strip():
            fail(E, f"act {a.get('act')} needs mood + mood_env")
    if abs(t - rt) > 1e-6:
        fail(E, f"color acts end {t} != runtime {rt}")

    shots = plan.get("shots", [])
    t = 0.0
    loops = 0
    quiet = 0.0
    max_quiet = 0.0
    for s in shots:
        sid = s.get("id", "?")
        if abs(s.get("t0", -1) - t) > 1e-6:
            fail(E, f"shot {sid}: gap/overlap (t0={s.get('t0')} vs {t})")
        dur = s.get("t1", t) - t
        t = s.get("t1", t)
        lo, hi = LENS.get(s.get("size", ""), (0, 0))
        if not (lo <= (s.get("lens_mm") or 0) <= hi):
            fail(E, f"shot {sid}: lens {s.get('lens_mm')}mm illegal for {s.get('size')} (need {lo}-{hi})")
        if s.get("cam_height") not in ("eye", "low", "high") or not str(s.get("cam_why", "")).strip():
            fail(E, f"shot {sid}: cam_height + cam_why required (height=meaning)")
        if s.get("move") not in ("locked", "push", "pull", "arc", "drift"):
            fail(E, f"shot {sid}: bad move")
        elif s.get("move") != "locked" and not str(s.get("move_why", "")).strip():
            fail(E, f"shot {sid}: move_why required (move only when earned)")
        if not str(s.get("asset_anchor", "")).strip():
            fail(E, f"shot {sid}: asset_anchor missing (ZackD: no unanchored subject)")
        if not str(s.get("material_notes", "")).strip():
            fail(E, f"shot {sid}: material_notes missing (no flat materials)")
        key = (s.get("lighting") or {}).get("key", {})
        if not str(key.get("source", "")).strip():
            fail(E, f"shot {sid}: key light unmotivated (no source)")
        rim = (s.get("lighting") or {}).get("rim", {})
        if not str(rim.get("color", "")).strip() or not str(rim.get("job", "")).strip():
            fail(E, f"shot {sid}: RIM LIGHT missing (readability law)")
        sfx = s.get("sfx", {})
        if not str(sfx.get("bed", "")).strip():
            fail(E, f"shot {sid}: no bed (silence banned)")
        if not any(str(sfx.get(k, "")).strip() for k in ("impact", "riser", "whoosh", "sub", "sting", "foley")):
            fail(E, f"shot {sid}: SFX needs bed + >=1 accent")
        caps = s.get("captions", [])
        if not caps:
            fail(E, f"shot {sid}: captions missing")
        for c in caps:
            if len(str(c).split()) > 6:
                fail(E, f"shot {sid}: caption chunk >6 words (Hormozi: 2-4)")
        if str(s.get("open_loop", "")).strip():
            loops += 1
        if s.get("interrupt"):
            quiet = 0.0
        else:
            quiet += dur
            max_quiet = max(max_quiet, quiet)
    if abs(t - rt) > 1e-6:
        fail(E, f"shots end {t} != runtime {rt}")
    if max_quiet > 12.0:
        fail(E, f"retention: non-interrupt stretch {max_quiet:.1f}s > 12s")
    if loops < 1:
        fail(E, "retention: need >=1 open loop")

    rm = plan.get("retention_map", {})
    hook = rm.get("hook", {})
    if not str(hook.get("visual", "")).strip() or not str(hook.get("line", "")).strip():
        fail(E, "retention hook needs visual + line")
    if (hook.get("t_end") or 99) > 3:
        fail(E, "hook.t_end > 3s (1.5s rule)")
    pcts = {c.get("at_pct") for c in rm.get("checkpoints", [])}
    if not ({50, 70} <= pcts):
        fail(E, "checkpoints must include 50% and 70%")
    if not rm.get("loops_closed"):
        fail(E, "loops must ALL close")

    cspec = plan.get("captions_spec", {})
    if cspec.get("style") != "hormozi-pop":
        fail(E, "captions style must be hormozi-pop")
    if str(cspec.get("active_color", "")).upper() not in ACCENTS:
        fail(E, "captions active_color must be #FFD93D or #39FF14")
    if (cspec.get("chunk_words") or 99) > 4:
        fail(E, "captions chunk_words <= 4")

    qa = plan.get("qa_gates", {})
    if not qa.get("lookdev_5step"):
        fail(E, "qa: lookdev_5step required")
    if not (FRAME_FIELDS <= set(qa.get("frame_record", []))):
        fail(E, "qa: frame_record must cover renderer/scale/camera/focus/lights/materials/color")
    if not qa.get("no_flat_materials") or not qa.get("no_photoreal_humans"):
        fail(E, "qa: no_flat_materials + no_photoreal_humans must be true")

    if E:
        print(f"DIRECTOR-V2: FAIL ({len(E)}) :: {path}")
        for e in E:
            print("  -", e)
        return 1
    print(f"DIRECTOR-V2: PASS :: {path} :: {len(shots)} shots, {loops} loops, max-quiet {max_quiet:.1f}s")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
