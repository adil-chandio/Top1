"""physical_v3 — will the rendered frame read as a photograph, or as a viewport?

This audit exists because the studio shipped films whose *pipeline* was configured
like a game viewer: no anti-aliasing, BasicShadowMap (one unfiltered tap), no
contact shadows, a tone curve that plateaus, four materials with a single uniform
roughness and no maps, and an environment that never touched the floor. Nothing in
the director plan objected, so the defect shipped.

The fix is to make those decisions *declarations* in the plan and refuse to render
without them. Three audits:

  audit_render_contract — AA, shadow type, tone curve, encode, environment
  audit_assets          — the body and the props must meet an asset contract
  audit_layout          — nothing may interpenetrate, nothing may float
"""

from __future__ import annotations

from typing import Any

from .psychology_v3 import Check, Report

AA_OK = {"fxaa", "smaa", "msaa", "taa", "taau", "traa"}
SHADOW_OK = {"pcfsoft", "pcss", "vsm", "vsm_soft"}
TONE_OK = {"agx", "aces_white_point", "neutral"}
ENCODE_OK = {"srgb_piecewise"}
TONE_FAIL = {"aces_narkowicz", "reinhard", "none", "linear"}
ENCODE_WARN = {"gamma2.2"}

HAIR_FAIL = {"helmet", "blob", "cap", "none"}
EYE_FAIL = {"painted", "flat", "none"}


def _render_block(plan: dict) -> dict:
    for path in (("render",), ("render_contract",), ("production_design", "render")):
        cur: Any = plan
        for key in path:
            cur = cur.get(key) if isinstance(cur, dict) else None
        if isinstance(cur, dict):
            return cur
    return {}


def audit_render_contract(plan: dict) -> Report:
    rep = Report(name="physical_v3.render_contract")
    r = _render_block(plan)

    def low(key: str, default: str = "") -> str:
        v = r.get(key, default)
        return str(v).lower() if v is not None else ""

    aa = low("antialiasing")
    rep.add(Check(
        "render.antialiasing",
        aa in AA_OK,
        f"antialiasing must be declared as one of {sorted(AA_OK)}; got {aa!r}. "
        "Without it every silhouette is a staircase.",
        evidence={"declared": aa},
    ))

    shadows = low("shadow_map")
    rep.add(Check(
        "render.soft_shadows",
        shadows in SHADOW_OK,
        f"shadow_map must be {sorted(SHADOW_OK)}; got {shadows!r}. BasicShadowMap is one "
        "unfiltered tap and crawls frame to frame.",
        evidence={"declared": shadows},
    ))

    rep.add(Check(
        "render.contact_shadows",
        bool(r.get("contact_shadows", False)),
        "every prop meeting a surface needs contact darkening, or it floats",
    ))

    tone = low("tone_curve")
    rep.add(Check(
        "render.tone_curve",
        tone in TONE_OK,
        f"tone_curve must be {sorted(TONE_OK)}; got {tone!r}. The Narkowicz ACES fit has no "
        "white point and plateaus highlights to flat white.",
        evidence={"declared": tone},
    ))

    enc = low("encode")
    rep.add(Check(
        "render.srgb_piecewise",
        enc in ENCODE_OK,
        f"encode must be 'srgb_piecewise'; got {enc!r}. pow(1/2.2) lifts shadows and drifts midtones.",
        severity="warn" if enc in ENCODE_WARN else "error",
    ))

    env = r.get("environment") or {}
    env_int = float(env.get("intensity", 0.0)) if isinstance(env, dict) else 0.0
    rep.add(Check(
        "render.environment_reflects",
        bool(env) and env_int > 0.0,
        "an environment map must be bound: metal with nothing to reflect draws black or flat grey",
        evidence={"intensity": env_int},
    ))

    rep.add(Check(
        "render.resolution_floor",
        str(r.get("resolution", "1080x1920")) in {"1080x1920", "2160x3840"},
        "the delivered frame is 1080x1920 full-resolution; no half-res passes",
        evidence={"resolution": r.get("resolution")},
    ))
    return rep


def audit_assets(plan: dict) -> Report:
    rep = Report(name="physical_v3.assets")
    actors = plan.get("actors") or plan.get("cast") or []
    props = plan.get("props") or plan.get("hero_props") or []

    rep.add(Check(
        "assets.cast_declared",
        bool(actors),
        "no actors declared — a film with no body in frame cannot feel human",
    ))

    for a in actors if isinstance(actors, list) else []:
        name = a.get("name") or a.get("id") or "actor"
        tex = {str(t).lower() for t in (a.get("textures") or [])}
        rep.add(Check(
            f"assets.actor[{name}].textured",
            {"albedo", "normal", "roughness"} <= tex,
            f"{name}: needs albedo + normal + roughness maps; has {sorted(tex)}",
            evidence={"textures": sorted(tex)},
        ))
        rep.add(Check(
            f"assets.actor[{name}].rigged",
            bool(a.get("rigged", False)),
            f"{name}: an unrigged body cannot hold weight, shift or breathe",
        ))
        skin = a.get("skin") or {}
        rep.add(Check(
            f"assets.actor[{name}].subsurface",
            bool(skin.get("subsurface", False)),
            f"{name}: skin without subsurface scattering reads as painted plastic",
        ))
        eyes = a.get("eyes") or {}
        rep.add(Check(
            f"assets.actor[{name}].eyes",
            str(eyes.get("model", "")).lower() not in EYE_FAIL and bool(eyes.get("refraction", False)),
            f"{name}: eyes need corneal refraction and wetness; dead eyes destroy the face",
        ))
        hair = a.get("hair") or {}
        rep.add(Check(
            f"assets.actor[{name}].hair",
            str(hair.get("type", "")).lower() not in HAIR_FAIL,
            f"{name}: hair as a solid helmet is the fastest way to read as a toy",
        ))
        shapes = int(a.get("blendshapes", 0) or 0)
        rep.add(Check(
            f"assets.actor[{name}].facial_range",
            shapes >= 20,
            f"{name}: {shapes} blendshapes; a face needs at least 20 (52 ARKit is the target)",
            severity="error" if shapes < 20 else "warn",
        ))

    for p in props if isinstance(props, list) else []:
        name = p.get("name") or p.get("id") or "prop"
        maps = {str(m).lower() for m in (p.get("maps") or [])}
        rep.add(Check(
            f"assets.prop[{name}].surface",
            {"normal", "roughness"} <= maps,
            f"{name}: a uniform roughness is the strongest CG-plastic tell; needs normal + roughness",
            evidence={"maps": sorted(maps)},
        ))
        rep.add(Check(
            f"assets.prop[{name}].variants",
            int(p.get("variants", 1) or 1) >= 3,
            f"{name}: {int(p.get('variants', 1) or 1)} variant(s); repeated clones read as a texture, not a place",
            severity="warn",
        ))
    return rep


def _aabb_contains(box: dict, point: list[float]) -> bool:
    lo, hi = box.get("min") or [0, 0, 0], box.get("max") or [0, 0, 0]
    return all(lo[i] <= point[i] <= hi[i] for i in range(3))


def _aabb_overlap(a: dict, b: dict) -> bool:
    for i in range(3):
        if (a["max"][i] < b["min"][i]) or (b["max"][i] < a["min"][i]):
            return False
    return True


def audit_layout(plan: dict) -> Report:
    """Camera clearance and prop interpenetration, from declared bounds."""
    rep = Report(name="physical_v3.layout")
    props = [p for p in (plan.get("props") or []) if isinstance(p, dict) and p.get("aabb")]

    # interpenetration
    overlaps = 0
    for i in range(len(props)):
        for j in range(i + 1, len(props)):
            a, b = props[i], props[j]
            contact = ((a.get("name") in (b.get("contact_with") or [])) or
                       (b.get("name") in (a.get("contact_with") or [])))
            if contact:
                continue
            if _aabb_overlap(a["aabb"], b["aabb"]):
                overlaps += 1
    rep.add(Check(
        "layout.no_interpenetration",
        overlaps == 0,
        f"{overlaps} prop pair(s) intersect without a declared contact — this is the "
        "'cheez ek doosre mein ghus rahi hai' defect",
        evidence={"pairs": overlaps, "props": len(props)},
    ))

    # camera clearance
    shots = [s for s in (plan.get("shots") or []) if isinstance(s, dict)]
    inside = 0
    for s in shots:
        pos = s.get("camera_pos_xyz")
        if isinstance(pos, dict):
            pos = [pos.get("x"), pos.get("y"), pos.get("z")]
        if not (isinstance(pos, list) and len(pos) == 3 and all(isinstance(v, (int, float)) for v in pos)):
            cam = s.get("camera") if isinstance(s.get("camera"), dict) else {}
            pos = cam.get("pos") or cam.get("position")
        if not (isinstance(pos, list) and len(pos) == 3):
            continue
        for p in props:
            if _aabb_contains(p["aabb"], [float(v) for v in pos]):
                inside += 1
    rep.add(Check(
        "layout.camera_never_inside_geometry",
        inside == 0,
        f"camera sits inside declared geometry on {inside} shot(s)",
        evidence={"violations": inside},
    ))

    # float check: props that rest on a surface must declare contact
    floaters = [p.get("name") for p in props
                if p.get("rests_on") and not p.get("contact_with")]
    rep.add(Check(
        "layout.nothing_floats",
        not floaters,
        f"{len(floaters)} prop(s) rest on a surface without declaring contact: {floaters[:5]}",
        evidence={"floaters": floaters[:10]},
    ))
    return rep
