#!/usr/bin/env python3
"""Thumbnail pre-flight scorer.

Turns the thumbnail rubric from `projects/_shared/thumbnail-plan-2026-11-25.md`
into measurements, so a concept is judged on numbers before it is uploaded.

What it measures (and what it cannot):
  legibility   - luma / contrast / saturation inside the niche envelope
  saliency     - where the eye lands and how concentrated the focal mass is
  readability  - how much of the structure survives a 168 px wide downscale
  text load    - share of the frame taken by hard-edged bright text-like pixels
  distinctness - distance from the competitor colour/edge centroid

It does NOT measure curiosity. Curiosity is a question, and a question has to be
written and tested with a human. This tool only refuses the thumbnails that are
measurably dead on arrival.

Usage:
  python3 tools/research-agent/thumb_score.py image.png [image2.jpg ...] \
      --audit /path/to/competitor_audit.json
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageFilter

GRID = 4  # colour grid for the distinctness vector


def _luma(im: Image.Image) -> Image.Image:
    return im.convert("L")


def _hist_pct(grey: Image.Image, p: float) -> int:
    hist = grey.histogram()
    total = sum(hist)
    target, acc = total * p, 0
    for i, c in enumerate(hist):
        acc += c
        if acc >= target:
            return i
    return 255


def _edge_map(grey: Image.Image) -> Image.Image:
    return grey.filter(ImageFilter.FIND_EDGES)


def _edge_energy(grey: Image.Image) -> float:
    e = _edge_map(grey)
    hist = e.histogram()
    total = sum(hist) or 1
    return sum(i * c for i, c in enumerate(hist) if i > 40) / total


def saliency(im: Image.Image) -> dict:
    """Cheap saliency: local contrast x saturation, with a soft centre bias."""
    small = im.resize((160, int(160 * im.height / im.width)), Image.LANCZOS)
    grey = small.convert("L")
    hp = ImageFilter.Kernel((3, 3), [-1, -1, -1, -1, 9, -1, -1, -1, -1], scale=1)
    detail = grey.filter(hp)
    hsv = small.convert("HSV")
    sat = hsv.split()[1]

    w, h = small.size
    vals = []
    for y in range(h):
        for x in range(w):
            dx, dy = (x / w - 0.5) * 2, (y / h - 0.5) * 2
            bias = math.exp(-(dx * dx + dy * dy) / 0.55)
            v = detail.getpixel((x, y)) * 0.7 + sat.getpixel((x, y)) * 0.3
            vals.append(v * bias)

    top = sorted(vals, reverse=True)
    k = max(1, len(vals) // 20)  # brightest 5 percent
    thresh = top[k - 1]
    mass, mx, my = 0.0, 0.0, 0.0
    for i, v in enumerate(vals):
        if v >= thresh and thresh > 0:
            x, y = i % w, i // w
            mass += 1
            mx += x
            my += y
    if mass == 0:
        return {"centroid": [0.5, 0.5], "concentration": 0.0, "share": 0.0}

    cx, cy = mx / mass / w, my / mass / h

    # Compactness: how much of the focal mass sits inside one region around the
    # centroid. One subject -> high. Scattered text and props -> low.
    inner = 0
    for i, v in enumerate(vals):
        if v >= thresh and thresh > 0:
            x, y = i % w, i // w
            if abs(x / w - cx) < 0.22 and abs(y / h - cy) < 0.22:
                inner += 1
    compact = inner / mass if mass else 0.0
    centre = abs(cx - 0.5) < 0.18 and abs(cy - 0.5) < 0.18
    return {
        "centroid": [round(cx, 3), round(cy, 3)],
        "concentration": round(compact, 3),
        "centre_biased": centre,
        "share": round(mass / (w * h) * 100, 1),
    }


def text_load(im: Image.Image) -> float:
    """Share of frame that looks like bright hard-edged text."""
    grey = _luma(im).resize((240, int(240 * im.height / im.width)), Image.LANCZOS)
    edges = _edge_map(grey)
    bright = grey.point(lambda v: 255 if v > 195 else 0)
    e = edges.load()
    b = bright.load()
    w, h = grey.size
    hits = 0
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            if b[x, y] and (e[x, y] > 60 or e[x - 1, y] > 60 or e[x, y - 1] > 60):
                hits += 1
    return round(100 * hits / (w * h), 2)


def small_size_survival(im: Image.Image) -> float:
    """How much structure is left at 168 px wide, against a 336 px reference.

    Comparing against the full-resolution image is meaningless (edge energy is
    scale dependent), so both sides are measured small: 336 px is the "still
    looks like the design" control, 168 px is the feed size.
    """
    def at(width: int) -> float:
        h = max(2, round(width * im.height / im.width))
        return _edge_energy(_luma(im.resize((width, h), Image.LANCZOS)))

    ref = at(336)
    if ref <= 0:
        return 0.0
    return round(min(1.0, at(168) / ref), 3)


def signature(im: Image.Image) -> list[float]:
    """Colour grid + edge density: the vector used for distinctness."""
    g = im.resize((GRID * 8, GRID * 8), Image.LANCZOS).convert("RGB")
    vec: list[float] = []
    cell = 8
    for gy in range(GRID):
        for gx in range(GRID):
            box = g.crop((gx * cell, gy * cell, (gx + 1) * cell, (gy + 1) * cell))
            px = list(box.getdata())
            n = len(px)
            vec += [sum(p[0] for p in px) / n / 255, sum(p[1] for p in px) / n / 255, sum(p[2] for p in px) / n / 255]
    vec.append(_edge_energy(_luma(im)) / 400)
    return vec


def cosine(a: list[float], b: list[float]) -> float:
    num = sum(x * y for x, y in zip(a, b))
    da = math.sqrt(sum(x * x for x in a)) or 1e-9
    db = math.sqrt(sum(y * y for y in b)) or 1e-9
    return num / (da * db)


def load_centroid(audit_paths: list[str]) -> tuple[list[float] | None, int]:
    """Mean signature of the audited competitor thumbnails, if the audit stored one."""
    # The audit transport carries metrics, not pixels, so the centroid is built
    # from the dominant-colour + edge fields it did store.
    vecs = []
    for p in audit_paths:
        try:
            data = json.loads(Path(p).read_text())
        except Exception:
            continue
        for v in data.get("videos", []):
            m = v.get("metrics")
            if not m:
                continue
            pal = m.get("palette") or []
            if not pal:
                continue
            rgb = [int(pal[0]["hex"][i:i + 2], 16) / 255 for i in (1, 3, 5)]
            vecs.append(rgb + [m.get("luma_mean", 0) / 255, m.get("edge_density", 0) / 400])
    if not vecs:
        return None, 0
    return [sum(c) / len(vecs) for c in zip(*vecs)], len(vecs)


def score(path: Path, centroid, centroid_n: int) -> dict:
    im = Image.open(path).convert("RGB")
    grey = _luma(im)
    mean = sum(i * c for i, c in enumerate(grey.histogram())) / (im.width * im.height)
    contrast = _hist_pct(grey, 0.90) - _hist_pct(grey, 0.10)
    sat = sum(i * c for i, c in enumerate(im.convert("HSV").split()[1].histogram())) / (im.width * im.height)
    sal = saliency(im)
    tl = text_load(im)
    surv = small_size_survival(im)

    distinct = None
    if centroid:
        rub = [sum(p) / len(p) / 255 for p in zip(*list(im.resize((8, 8)).getdata()))]
        mine = rub + [mean / 255, _edge_energy(grey) / 400]
        distinct = round(1 - cosine(mine, centroid), 3)

    checks = {
        "luma_in_band": 40 <= mean <= 90,
        "contrast_ok": contrast >= 130,
        "focal_centred": bool(sal.get("centre_biased")),
        "focal_concentrated": sal["concentration"] >= 0.30,
        "small_size_survives": surv >= 0.45,
        "text_load_ok": tl <= 12.0,
    }
    if distinct is not None:
        checks["distinct_enough"] = distinct >= 0.02

    passed = sum(1 for v in checks.values() if v)
    total = len(checks)
    return {
        "file": path.name,
        "size": [im.width, im.height],
        "luma": round(mean, 1),
        "contrast": contrast,
        "saturation": round(sat, 1),
        "saliency": sal,
        "text_load_pct": tl,
        "small_size_survival": surv,
        "distinctness": distinct,
        "competing_thumbs_in_centroid": centroid_n,
        "checks": checks,
        "score": f"{passed}/{total}",
        "verdict": "PASS" if passed == total else "FIX",
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("images", nargs="+")
    ap.add_argument("--audit", nargs="*", default=["/tmp/research_vision/audit.json"])
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()

    centroid, n = load_centroid(a.audit)
    rows = [score(Path(p), centroid, n) for p in a.images]

    if a.json:
        print(json.dumps(rows, indent=2))
    else:
        for r in rows:
            print(f"\n{r['file']}  {r['size'][0]}x{r['size'][1]}  ->  {r['verdict']}  ({r['score']})")
            print(f"  luma {r['luma']}  contrast {r['contrast']}  sat {r['saturation']}  "
                  f"text {r['text_load_pct']}%  survival {r['small_size_survival']}  distinct {r['distinctness']}")
            print(f"  focal {r['saliency']['centroid']}  concentration {r['saliency']['concentration']}")
            for k, v in r["checks"].items():
                print(f"  {'ok ' if v else 'FAIL'} {k}")

    hard = [r for r in rows if not r["checks"]["small_size_survives"] or not r["checks"]["contrast_ok"]]
    return 1 if hard else 0


if __name__ == "__main__":
    sys.exit(main())
