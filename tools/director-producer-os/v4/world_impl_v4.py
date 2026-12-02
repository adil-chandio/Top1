"""world_impl_v4 — does the machine actually do what the plan promised?

A plan can now declare two specular layers, varying subsurface scattering, hair density,
prop wear, lens grain and film halation, and walk through every gate. If the renderer is
still a `MeshStandardMaterial` in a clean viewport, none of it exists, and the film comes
out exactly as it did before: a doll with a toy stick.

So this gate reads the world and page source and looks for the *implementation* of each
declared realism law. It is deliberately dumb and literal — a regex over source — because
the alternative is trusting a claim, and claims are what got us here.

Checks map 1:1 onto realism_v4's laws, so a red line here is a precise build task.
"""

from __future__ import annotations

import re
from typing import Any

from v3.psychology_v3 import Check, Report

# law -> (regex, what to build if missing)
IMPLEMENTATION = {
    "impl.skin.subsurface_scattering": (
        r"subsurface|Subsurface|thicknessMap|thickness\s*:|scattering",
        "skin material with varying subsurface (MeshPhysicalMaterial thickness + attenuation), "
        "stronger on ears and nostrils than the forehead"),
    "impl.skin.two_specular_layers": (
        r"clearcoat|Clearcoat|sheen|Sheen",
        "two specular lobes: clearcoat for oil, sheen/base for moisture"),
    "impl.skin.micro_breakup": (
        r"normalMap|roughnessMap|bumpMap|displacementMap",
        "pore-level normal + roughness maps on the face, with asymmetry between halves"),
    "impl.eyes.wetness": (
        r"cornea|Cornea|eyeWet|tearline|irisNormal",
        "cornea shell with refraction, wet tearline highlight, catchlight"),
    # density must be a real number, not a token: >= 80 cards/head AND flyaways present
    "impl.hair.density": (
        r"(cardsPerHead|hairCard\w*)\s*[:=]\s*([89]\d|\d{3,})[\s\S]{0,90}?[Ff]lyaway",
        "hair groomed at >= 80 cards per head with flyaways, hairline broken up"),
    "impl.face.involuntary_motion": (
        r"blink|Blink|swallow|microExpression",
        "idle motion layer: blink, swallow, micro-brow, jaw settle"),
    "impl.prop.wear": (
        r"edgeWear|wearMask|scratch|dirtMap|fingerPrint",
        "wear pass on hero props: edge wear, dust, finger polish"),
    "impl.ground.pattern_break": (
        r"moss|crack|slab|patternBreak|breakup",
        "ground breakup: irregular slab sizes, one crack, moss in joints"),
    "impl.lens.character": (
        r"halation[Hh]|chromaticAberration|filmGrain|grainAmount",
        "lens character pass: grain, halation, chromatic aberration"),
    "impl.light.motivated": (
        r"SpotLight|PointLight|RectAreaLight",
        "a physically motivated practical per scene, with falloff and a visible source story"),
}


def load_sources(plan: dict, root) -> dict[str, str]:
    """Read the world/page sources the plan points at."""
    out: dict[str, str] = {}
    render = plan.get("render") or {}
    for key in ("world_module", "world_page", "post_module"):
        rel = render.get(key)
        if not rel:
            continue
        path = (root / rel) if not str(rel).startswith("/") else None
        if path and path.is_file():
            out[key] = path.read_text(errors="ignore")
    return out


def audit_world_impl(plan: dict, sources: dict[str, str]) -> Report:
    rep = Report(name="world_impl_v4")
    blob = "\n".join(sources.values())

    rep.add(Check(
        "impl.sources_present", bool(sources),
        "the plan names no readable world_module/world_page under render, so implementation "
        "cannot be verified — a spec nobody can check is a rumour",
        evidence={"sources": sorted(sources)}))

    if not sources:
        for law in IMPLEMENTATION:
            rep.add(Check(law, False, "not verifiable: no source to scan"))
        return rep

    for law, (pattern, task) in IMPLEMENTATION.items():
        found = re.search(pattern, blob) is not None
        rep.add(Check(law, found, f"not implemented in the world: {task}",
                      evidence={"pattern": pattern}))
    return rep
