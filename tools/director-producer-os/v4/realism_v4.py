"""realism_v4 — would this survive an 85 mm close-up?

The V3 asset audit checked that an actor was *rigged* and that props had *maps*. That is
the bar for a stylised film. It is nowhere near the bar for a photoreal one, and it is
why a plan can pass 54/54 and still deliver a wax doll holding a toy stick.

Every law below comes from the failure mode it removes. The short version of the
research: CGI heads do not fail because of polygon count, they fail because of light —
uniform subsurface scattering, one specular layer instead of two, no micro-breakup, dry
and perfectly symmetric eyes, even hair — and props fail because they have a texture
instead of *wear*.

Laws
  01 actor body     — sculpt/quads topology, never a primitive sphere or capsule head
  02 skin           — subsurface ON and *varying* (ears/nostrils transmit more than forehead)
  03 specular       — two layers: broad moisture + tight oil, or the skin reads as plastic
  04 micro-breakup  — pores/displacement, albedo variation, asymmetry between halves
  05 eyes           — wet, refractive, catchlight, gaze not perfectly aligned
  06 hair           — strands, or cards dense enough to survive 85 mm, with flyaways
  07 micro-motion   — blendshapes >= 52 plus involuntary ticks (blink, swallow, jaw)
  08 prop wear      — texel density >= 512 px/m, normal + roughness, >= 2 wear kinds
  09 prop scale     — a declared real-world size per hero prop (no "it looks about right")
  10 ground         — roughness variation + pattern break: a tiled floor shows the tile
  11 light          — every fixture motivated by something in the world, fill ratio declared
  12 lens character — grain, halation/CA, shutter and aperture: a camera, not a viewport
"""

from __future__ import annotations

from typing import Any

from v3.psychology_v3 import Check, Report

REALISM_LAWS = (
    "actor.body_topology", "skin.subsurface_varies", "skin.two_specular_layers",
    "skin.micro_breakup", "eyes.wet_refractive", "hair.groomed_not_carded",
    "face.involuntary_motion", "prop.wear", "prop.real_world_scale",
    "ground.pattern_break", "light.motivated", "lens.character",
)

FORBIDDEN_BODY = {"primitive_sphere", "primitive_capsule", "primitive_box", "lowpoly_proxy"}
ALLOWED_BODY = {"quad_loops_sculpt", "multires_sculpt", "scan_retopo", "groomed_sculpt"}
ALLOWED_HAIR = {"strands", "cards"}
WEAR_KINDS = {"edge_wear", "scratches", "dirt", "dust", "oxidation", "finger_polish",
              "chips", "water_stain", "grease"}


def _shots(plan: dict) -> list[dict]:
    return [s for s in (plan.get("shots") or []) if isinstance(s, dict)]


def _closeups(plan: dict) -> list[dict]:
    return [s for s in _shots(plan) if s.get("shot_size") in ("CU", "BCU", "ECU", "MACRO")]


def audit_realism(plan: dict) -> Report:
    rep = Report(name="realism_v4")

    actors = [a for a in (plan.get("actors") or []) if isinstance(a, dict)]
    props = [p for p in (plan.get("props") or []) if isinstance(p, dict)]
    closeups = _closeups(plan)

    rep.add(Check(
        "realism.actors_declared", bool(actors),
        "no actor declared — a photoreal film needs a cast, with materials, not a silhouette",
        evidence={"actors": len(actors)}))

    # 01 — body topology
    bad_body = [a.get("name") for a in actors
                if (a.get("body") or {}).get("topology") not in ALLOWED_BODY]
    prim = [a.get("name") for a in actors
            if (a.get("body") or {}).get("topology") in FORBIDDEN_BODY]
    rep.add(Check(
        "realism.actor.body_topology", not bad_body,
        f"actor(s) {bad_body} declare no sculpt-grade topology "
        f"(allowed: {sorted(ALLOWED_BODY)}). A sphere or capsule head is the single most "
        f"visible 'CG doll' tell at 85 mm.",
        evidence={"offenders": bad_body, "primitive": prim, "actors": len(actors)}))

    # 02 / 03 / 04 — skin
    no_sss = [a.get("name") for a in actors
              if not ((a.get("skin") or {}).get("subsurface") is True
                      and (a.get("skin") or {}).get("sss_varies", False))]
    rep.add(Check(
        "realism.skin.subsurface_varies", not no_sss,
        f"actor(s) {no_sss} declare no varying subsurface scattering. Uniform SSS is the "
        f"fastest way to make a face look like wax; ears and nostrils must transmit more "
        f"light than a forehead.",
        evidence={"offenders": no_sss}))

    spec = [a.get("name") for a in actors
            if int((a.get("skin") or {}).get("specular_layers", 0)) < 2]
    rep.add(Check(
        "realism.skin.two_specular_layers", not spec,
        f"actor(s) {spec} declare fewer than two specular layers. One broad layer (moisture) "
        f"+ one tight layer (oil) is the difference between skin and plastic.",
        evidence={"offenders": spec}))

    no_breakup = []
    for a in actors:
        skin = a.get("skin") or {}
        if not (skin.get("pore_displacement") and skin.get("albedo_variation")
                and skin.get("asymmetry")):
            no_breakup.append(a.get("name"))
    rep.add(Check(
        "realism.skin.micro_breakup", not no_breakup,
        f"actor(s) {no_breakup} lack pore displacement, albedo variation or asymmetry — "
        f"real skin is never one material.",
        evidence={"offenders": no_breakup}))

    # 05 — eyes
    dull = []
    for a in actors:
        e = a.get("eyes") or {}
        if not (e.get("model") == "cornea" and e.get("refraction") and e.get("wetness")
                and e.get("catchlight") and e.get("gaze_axis_asymmetry")):
            dull.append(a.get("name"))
    rep.add(Check(
        "realism.eyes.wet_refractive", not dull,
        f"actor(s) {dull} have dry or perfectly aligned eyes. A portrait with average skin "
        f"and correct eyes passes; excellent skin and dead eyes reads as a mannequin.",
        evidence={"offenders": dull, "closeups_transiting_this": len(closeups)}))

    # 06 — hair
    bad_hair = []
    for a in actors:
        h = a.get("hair") or {}
        t = h.get("type")
        if t == "strands":
            continue
        if t == "cards" and int(h.get("cards_per_head", 0)) >= 80 and h.get("flyaways"):
            continue
        bad_hair.append(a.get("name"))
    rep.add(Check(
        "realism.hair.groomed_not_carded", not bad_hair,
        f"actor(s) {bad_hair} declare card hair without density (>=80/head) and flyaways. "
        f"Even hair is an immediate giveaway; a wig cap is visible in any 85 mm shot.",
        evidence={"offenders": bad_hair}))

    # 07 — involuntary motion
    stiff = []
    for a in actors:
        ticks = a.get("involuntary_motion") or []
        if int(a.get("blendshapes", 0)) < 52 or len(ticks) < 2:
            stiff.append(a.get("name"))
    rep.add(Check(
        "realism.face.involuntary_motion", not stiff,
        f"actor(s) {stiff} declare fewer than 52 blendshapes or fewer than 2 involuntary "
        f"ticks (blink, swallow, jaw, brow). A face that never moves on its own is a rig.",
        evidence={"offenders": stiff}))

    # 08 / 09 — props
    toy_props = []
    for p in props:
        maps = {str(m).lower() for m in (p.get("maps") or [])}
        wear = set(p.get("wear") or []) & WEAR_KINDS
        if int(p.get("texel_density_ppu", 0)) < 512 or not {"normal", "roughness"} <= maps \
                or len(wear) < 2:
            toy_props.append(p.get("name"))
    rep.add(Check(
        "realism.prop.wear", not toy_props,
        f"prop(s) {toy_props} are under-detailed: need texel density >= 512 px/m, normal + "
        f"roughness maps, and >= 2 wear kinds (edge wear, dust, finger polish...). A prop "
        f"with a texture but no wear reads as a toy.",
        evidence={"offenders": toy_props, "props": len(props)}))

    unscaled = [p.get("name") for p in props
                if not isinstance(p.get("real_world_size_m"), (int, float))
                or float(p["real_world_size_m"]) <= 0.0]
    rep.add(Check(
        "realism.prop.real_world_scale", not unscaled,
        f"prop(s) {unscaled} declare no real_world_size_m — scale is a measurement, not a "
        f"feeling, and wrong scale is what makes a human look like a giant.",
        evidence={"offenders": unscaled}))

    # 10 — ground
    ground = plan.get("ground") or {}
    rep.add(Check(
        "realism.ground.pattern_break", bool(ground.get("roughness_variation"))
        and bool(ground.get("normal_map")) and bool(ground.get("pattern_break")),
        "ground declares no roughness variation, normal map or pattern break — a wet stone "
        "floor that tiles is the loudest set tell in a wide shot.",
        evidence={"ground": {k: ground.get(k) for k in
                             ("roughness_variation", "normal_map", "pattern_break", "wet")}}))

    # 11 — light
    light = (plan.get("production_design") or {}).get("lighting") or {}
    sources = light.get("motivated_sources") or []
    scenes = [g.get("scene_id") for g in (plan.get("scene_geography") or []) if isinstance(g, dict)]
    lit_scenes = {s.get("scene_id") for s in (light.get("per_scene") or []) if isinstance(s, dict)}
    missing_light = [s for s in scenes if scenes and s not in lit_scenes]
    rep.add(Check(
        "realism.light.motivated", bool(sources) and not missing_light
        and isinstance(light.get("fill_ratio"), (str, int, float)),
        f"every fixture must be motivated by something in the world and every scene must "
        f"declare its own key. Unlit or unmotivated scene(s): {missing_light}",
        evidence={"motivated_sources": sources, "per_scene_missing": missing_light}))

    # 12 — lens character
    r = plan.get("render") or {}
    lens = r.get("lens_character") or {}
    rep.add(Check(
        "realism.lens.character", bool(lens.get("grain")) and bool(lens.get("halation"))
        and bool(lens.get("chromatic_aberration")),
        "render declares no grain, halation or chromatic aberration. A mathematically clean "
        "image is a viewport; every real lens adds all three.",
        evidence={"lens_character": lens}))

    return rep
