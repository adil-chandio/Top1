"""craft_v5 — which craft kernel is this film aiming at, and is it inside it?

"Magnates Media feel" is not a specification. A kernel is: average shot length, cut
variance, on-screen text cadence, the lens set, the moving-shot ratio, the stillness floor,
and the mood of the cut. Measured per channel, they are completely different crafts:

  magnates_doc     long-ish, 3–5 s, dense text, 24–50 mm, few truly still frames
  zack_d_films     very short, 1.2–2.0 s, one idea per cut, macro inserts, 50–100 mm
  fern_science     process-led, 2.5–6 s, blueprint inserts, only what explains
  ali_abdaal       personal, 2.4–4.0 s, lower-third captions, 35–50 mm
  iman_gadzhi      kinetic, 1.8–3.0 s, hard cuts on syllables, 24–35 mm
  amphitheater_v15 ritual, 2.3–2.9 s, 30 text beats/min, 35–85 mm, 35–65 % moving
  hour_market_v17  corridor dread, 2.0–2.8 s, one-point lens set, 24–50 mm

A plan must name the kernel it is chasing and land inside it. If it lands nowhere, the film
feels like nobody's — which is exactly the "vibe nahi aa rahi" complaint, stated as a
distance.

Laws
  craft.kernel_declared     — the plan names a kernel
  craft.asl_band            — average shot length inside the kernel's band
  craft.text_cadence_band   — text changes/min inside the kernel's band
  craft.lens_set            — the lens language matches (no zoom lens creeping in)
  craft.motion_band         — moving-shot ratio inside the kernel's band
"""

from __future__ import annotations

from typing import Any

from v3.psychology_v3 import Check, Report

CRAFT_LAWS = ("craft.kernel_declared", "craft.asl_band", "craft.text_cadence_band",
              "craft.lens_set", "craft.motion_band")

KERNELS: dict[str, dict[str, Any]] = {
    "amphitheater_v15": {"asl": (2.3, 2.9), "text_per_min": (25.0, 36.0),
                         "lenses": (35, 50, 85), "motion": (0.35, 0.65)},
    "hour_market_v17": {"asl": (2.0, 2.8), "text_per_min": (20.0, 34.0),
                        "lenses": (24, 35, 50), "motion": (0.40, 0.70)},
    "magnates_doc": {"asl": (3.0, 5.0), "text_per_min": (16.0, 30.0),
                     "lenses": (24, 35, 50), "motion": (0.45, 0.75)},
    "zack_d_films": {"asl": (1.2, 2.0), "text_per_min": (14.0, 28.0),
                     "lenses": (50, 85, 100), "motion": (0.30, 0.70)},
    "fern_science": {"asl": (2.5, 6.0), "text_per_min": (6.0, 20.0),
                     "lenses": (35, 50, 85), "motion": (0.35, 0.70)},
    "ali_abdaal": {"asl": (2.4, 4.0), "text_per_min": (18.0, 34.0),
                   "lenses": (35, 50, 85), "motion": (0.25, 0.60)},
    "iman_gadzhi": {"asl": (1.8, 3.0), "text_per_min": (22.0, 40.0),
                   "lenses": (24, 35, 50), "motion": (0.30, 0.65)},
}


def _metrics(plan: dict) -> dict[str, float]:
    shots = [s for s in (plan.get("shots") or []) if isinstance(s, dict)
             and isinstance(s.get("t0"), (int, float)) and isinstance(s.get("t1"), (int, float))]
    dur = float(plan.get("duration_s") or 0.0) or sum(float(s["t1"]) - float(s["t0"]) for s in shots)
    asl = (sum(float(s["t1"]) - float(s["t0"]) for s in shots) / len(shots)) if shots else 0.0
    texts = plan.get("text_beats") or []
    per_min = (len(texts) / (dur / 60.0)) if dur else 0.0
    moving = sum(1 for s in shots if s.get("move") not in (None, "static"))
    motion = (moving / len(shots)) if shots else 0.0
    lenses = sorted({int(round(float(s.get("lens_mm_equiv") or 0) / 5) * 5) for s in shots
                     if s.get("lens_mm_equiv")})
    return {"asl": round(asl, 2), "text_per_min": round(per_min, 1),
            "motion": round(motion, 2), "lenses": lenses, "duration_s": dur}


def _in(v: float, band: tuple[float, float]) -> bool:
    return band[0] <= v <= band[1]


def audit_craft(plan: dict) -> Report:
    rep = Report(name="craft_v5")
    name = (plan.get("style_kernel") or {})
    kernel_id = name.get("id") if isinstance(name, dict) else str(name or "")
    m = _metrics(plan)

    rep.add(Check(
        "craft.kernel_declared", kernel_id in KERNELS,
        f"style kernel '{kernel_id}' is not one of {sorted(KERNELS)}. The film must say whose "
        f"craft it is chasing — a film aimed at nothing lands nowhere, however clean each frame is.",
        evidence={"kernel": kernel_id, "metrics": m}))

    if kernel_id not in KERNELS:
        for law in CRAFT_LAWS[1:]:
            rep.add(Check(law, False, "no kernel declared, so no band to hit"))
        return rep

    k = KERNELS[kernel_id]
    rep.add(Check(
        "craft.asl_band", _in(m["asl"], k["asl"]),
        f"average shot length {m['asl']} s is outside the {kernel_id} band {k['asl']} — this "
        f"is the single number that decides whether a film feels patient or nervous.",
        evidence={"asl": m["asl"], "band": k["asl"]}))

    rep.add(Check(
        "craft.text_cadence_band", _in(m["text_per_min"], k["text_per_min"]),
        f"on-screen text cadence {m['text_per_min']}/min is outside {kernel_id} "
        f"{k['text_per_min']}",
        evidence={"text_per_min": m["text_per_min"], "band": k["text_per_min"]}))

    extra = [l for l in m["lenses"] if l not in k["lenses"]]
    rep.add(Check(
        "craft.lens_set", not extra,
        f"lens(es) {extra} are outside the {kernel_id} language {k['lenses']} — a lens set is "
        f"a fingerprint; mixing in one stray focal length reads as stock footage",
        evidence={"lenses": m["lenses"], "band": k["lenses"]}))

    rep.add(Check(
        "craft.motion_band", _in(m["motion"], k["motion"]),
        f"moving-shot ratio {m['motion']} is outside {kernel_id} {k['motion']}",
        evidence={"motion": m["motion"], "band": k["motion"]}))

    return rep
