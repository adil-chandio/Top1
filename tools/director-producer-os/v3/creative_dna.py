"""creative_dna — is this film recognisably *ours* and not the last one?

The benchmark channels are not loved for their technique; they are loved because a
single frame is instantly identifiable as them, and because no two videos feel
interchangeable. That is a *genome*: eight independent axes that together decide
what a film feels like. If two films share most of their genome, the audience feels
"seen this already" even when every shot is new.

  palette      — the colour script (base hues + reserved accents)
  lens         — focal-length language (the set of fovs actually used)
  light        — key/fill ratio, Kelvin, and the light *source story*
  texture      — material families present (brass, lino, cotton, glass ...)
  motion       — the camera grammar (push, whip, crane, lock-off ...)
  sound        — the sound-design vocabulary (foley families + silence design)
  type         — typographic voice (families + weight + motion)
  metaphor     — the conceptual engine (the idea, not the object)

Divergence is the weighted mean of per-axis Jaccard distance. The studio floor is
0.65 against every registered fingerprint, and the plan must also name a
`signature_frame` — the one image that could only come from this film.
"""

from __future__ import annotations

import colorsys
import json
import pathlib
from typing import Any, Iterable

from .psychology_v3 import Check, Report

AXES = ("palette", "lens", "light", "texture", "motion", "sound", "type", "metaphor")
WEIGHTS = {
    "palette": 0.16, "lens": 0.10, "light": 0.16, "texture": 0.12,
    "motion": 0.14, "sound": 0.10, "type": 0.08, "metaphor": 0.14,
}
DEFAULT_FLOOR = 0.65


def _hue_bucket(hex_color: str) -> str:
    h = str(hex_color).lstrip("#")
    if len(h) not in (6, 8):
        return "unknown"
    try:
        r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    except ValueError:
        return "unknown"
    hue, lightness, sat = colorsys.rgb_to_hls(r, g, b)
    if sat < 0.12:
        return f"neutral:{int(lightness * 4)}"
    return f"hue:{int(hue * 360 // 30) * 30}"


def _as_set(value: Any) -> set[str]:
    if value is None:
        return set()
    if isinstance(value, str):
        return {value.strip().lower()}
    if isinstance(value, dict):
        return {f"{k}={v}".lower() for k, v in value.items()}
    if isinstance(value, Iterable):
        return {str(v).strip().lower() for v in value if v is not None}
    return {str(value).lower()}


def genome_from_plan(plan: dict) -> dict[str, set[str]]:
    """Extract the eight-axis creative genome from a director plan."""
    pd = plan.get("production_design") or {}
    dna = plan.get("creative_dna") or {}

    palette_src = dna.get("palette") or (pd.get("color_script") or {}).get("base_hex") or []
    accents = (pd.get("color_script") or {}).get("reserved_accent_hex")
    palette = {_hue_bucket(c) for c in palette_src}
    if accents:
        palette |= {_hue_bucket(a) for a in _as_set(accents)}

    lenses = dna.get("lenses")
    if not lenses:
        lenses = [int(round(float(s.get("lens_mm_equiv", 0)) / 5) * 5)
                  for s in (plan.get("shots") or [])
                  if isinstance(s, dict) and s.get("lens_mm_equiv")]
    lens = {f"lens:{v}mm" for v in lenses if v}

    light = _as_set(dna.get("light") or pd.get("lighting") or pd.get("lighting_motivation") or {})
    texture = _as_set(dna.get("texture") or pd.get("material_families") or [])
    motion = _as_set(dna.get("motion") or pd.get("camera_grammar") or [])
    if not motion:
        motion = _as_set([s.get("move") for s in (plan.get("shots") or [])
                          if isinstance(s, dict) and s.get("move")])
    sound = _as_set(dna.get("sound") or (plan.get("sound_dramaturgy") or {}))
    typo = _as_set(dna.get("type") or pd.get("typography") or [])
    metaphor = _as_set(dna.get("metaphor") or (plan.get("producer_brief") or {}).get("metaphor"))
    if not metaphor:
        dram = plan.get("dramaturgy") or {}
        metaphor = _as_set(list(dram.get("motifs") or []) +
                           [p.get("hidden_truth") or p.get("reveal") or p.get("id")
                            for p in (dram.get("see_hide_pairs") or [])
                            if isinstance(p, dict)])

    return {
        "palette": palette, "lens": lens, "light": light, "texture": texture,
        "motion": motion, "sound": sound, "type": typo, "metaphor": metaphor,
    }


def _jaccard_distance(a: set[str], b: set[str]) -> float:
    if not a and not b:
        return 0.0        # both empty = identical (and useless)
    if not a or not b:
        return 1.0
    inter = len(a & b)
    union = len(a | b)
    return 1.0 - (inter / union)


def divergence(g1: dict[str, set[str]], g2: dict[str, set[str]]) -> float:
    """Weighted mean per-axis Jaccard distance, 0.0 = clone, 1.0 = unrelated."""
    total_w = 0.0
    acc = 0.0
    for axis in AXES:
        w = WEIGHTS[axis]
        acc += w * _jaccard_distance(g1.get(axis, set()), g2.get(axis, set()))
        total_w += w
    return acc / total_w if total_w else 0.0


def load_fingerprints(path: str | pathlib.Path | None = None) -> list[dict]:
    if path is None:
        path = pathlib.Path(__file__).resolve().parents[1] / "catalog" / "production_fingerprints.json"
    p = pathlib.Path(path)
    if not p.exists():
        return []
    data = json.loads(p.read_text())
    if isinstance(data, dict):
        for key in ("fingerprints", "history", "entries"):
            if isinstance(data.get(key), list):
                return data[key]
        return []
    return data if isinstance(data, list) else []


def audit_dna(plan: dict, fingerprints: list[dict] | None = None,
              floor: float = DEFAULT_FLOOR) -> Report:
    """Anti-clone + identity audit."""
    rep = Report(name="creative_dna")
    genome = genome_from_plan(plan)

    empty = [a for a in AXES if not genome[a]]
    rep.add(Check(
        "dna.all_axes_declared",
        not empty,
        f"undeclared genome axes: {empty}. An undeclared axis is an unconscious copy.",
        evidence={"empty": empty},
    ))

    fps = fingerprints if fingerprints is not None else load_fingerprints()
    if fps:
        worst = None
        for fp in fps:
            other = fp.get("genome") or genome_from_plan(fp)
            d = divergence(genome, {k: set(v) for k, v in other.items()}) if other else 0.0
            if worst is None or d < worst[1]:
                worst = (fp.get("project_id") or fp.get("id") or "unknown", d)
        rep.add(Check(
            "dna.anti_clone_floor",
            worst[1] >= floor,
            f"closest registered film '{worst[0]}' diverges only {worst[1]:.0%} (floor {floor:.0%})",
            evidence={"closest": worst[0], "divergence": round(worst[1], 4), "floor": floor},
        ))
    else:
        rep.add(Check("dna.anti_clone_floor", True, "no fingerprint history registered yet",
                      severity="warn"))

    sig = (plan.get("signature_frame") or {}).get("description", "")
    rep.add(Check(
        "dna.signature_frame",
        len(sig) >= 40,
        "the plan must name the one frame that could only come from this film "
        "(>= 40 chars describing the image)",
        evidence={"description_len": len(sig)},
    ))

    metaphor = genome.get("metaphor") or set()
    rep.add(Check(
        "dna.metaphor_is_physical",
        bool(metaphor),
        "a film needs one physical metaphor an audience can photograph, not a theme word",
    ))
    return rep
