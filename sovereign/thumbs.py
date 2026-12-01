#!/usr/bin/env python3
"""Thumbnail forensics — measure the winners' thumbnails, do not imagine them.

The rule for this stage is "researched, not invented", so this module only ever
reads images that were actually downloaded from the cohort (by the CI runner,
stored in sovereign/data/thumbs/). If there are no images it says so and exits
non-zero rather than making something up.

Metrics are deliberately crude and explainable:
  contrast     RMS of luminance — how hard the subject sits against its ground
  bright       mean luminance 0-255 — dark sells in this niche
  saturation   mean HSV-ish saturation
  colour       Hasler-Süsstrunk colourfulness (how "vivid", not how bright)
  edges        mean gradient — how much fine detail the eye gets to chew
  near_white   % pixels above 200 — a proxy for burned-in text and white walls

Usage:
  python3 sovereign/thumbs.py --dir sovereign/data/thumbs \
      --ingest sovereign/data/ingest-*.json --json out.json --md out.md
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import sys

try:
    import numpy as np
    from PIL import Image
except ImportError:  # pragma: no cover
    sys.exit("thumbs.py needs pillow + numpy: pip install pillow numpy")


def measure(path: str) -> dict:
    im = Image.open(path).convert("RGB")
    a = np.asarray(im, dtype=np.float32)
    r, g, b = a[:, :, 0], a[:, :, 1], a[:, :, 2]
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    rg = r - g
    yb = 0.5 * (r + g) - b
    colour = float(np.sqrt((rg ** 2).mean()) + 0.3 * np.sqrt((yb ** 2).mean()))
    gy, gx = np.gradient(lum)
    sat = (a.max(2) - a.min(2)) / np.maximum(a.max(2), 1.0)
    return {
        "width": im.width,
        "height": im.height,
        "aspect": round(im.width / max(im.height, 1), 3),
        "contrast": round(float(lum.std()), 1),
        "bright": round(float(lum.mean()), 1),
        "saturation": round(float(sat.mean()), 3),
        "colour": round(colour, 1),
        "edges": round(float(np.hypot(gx, gy).mean()), 2),
        "near_white": round(float((lum > 200).mean()) * 100, 1),
    }


def load_meta(ingest_glob: str) -> dict:
    """video_id -> ingest row, merged across every ingest file given."""
    meta: dict[str, dict] = {}
    files = sorted(glob.glob(ingest_glob)) if "*" in ingest_glob else [ingest_glob]
    for f in files:
        if not os.path.exists(f):
            continue
        try:
            d = json.load(open(f))
        except json.JSONDecodeError:
            continue
        for v in d.get("videos", []):
            meta.setdefault(v.get("video_id"), v)
    return meta


def collect(thumbs_dir: str, ingest_glob: str) -> list[dict]:
    meta = load_meta(ingest_glob)
    rows = []
    for p in sorted(glob.glob(os.path.join(thumbs_dir, "*.jpg"))):
        vid = os.path.basename(p)[:-4]
        m = meta.get(vid, {})
        row = {"video_id": vid, "outlier": m.get("outlier"),
               "channel": m.get("channel_title"), "title": m.get("title")}
        try:
            row.update(measure(p))
        except Exception as exc:  # a half-downloaded file must not kill the stage
            row["error"] = str(exc)[:120]
        rows.append(row)
    rows.sort(key=lambda r: -(r.get("outlier") or 0))
    return rows


def summarise(rows: list[dict]) -> dict:
    good = [r for r in rows if "error" not in r]
    if not good:
        return {}
    num = lambda k: [r[k] for r in good]
    med = lambda xs: round(sorted(xs)[len(xs) // 2], 2)
    return {
        "n": len(good),
        "contrast_median": med(num("contrast")),
        "contrast_range": [min(num("contrast")), max(num("contrast"))],
        "bright_median": med(num("bright")),
        "saturation_median": med(num("saturation")),
        "colour_median": med(num("colour")),
        "edges_median": med(num("edges")),
        "near_white_median": med(num("near_white")),
    }


def to_markdown(rows: list[dict], summary: dict, notes: list[str] | None = None) -> str:
    out = ["# Thumbnail forensics", ""]
    if not rows:
        return "\n".join(out + ["No thumbnails on disk. Nothing measured, nothing assumed.", ""])
    out += ["| outlier | contrast | bright | sat | colour | edges | near-white | channel |",
            "|---:|---:|---:|---:|---:|---:|---:|---|"]
    for r in rows:
        if "error" in r:
            out.append(f"| {r.get('outlier') or 0:.0f}x | — | — | — | — | — | — | {r.get('channel')} (unreadable) |")
            continue
        out.append(f"| {r.get('outlier') or 0:.0f}x | {r['contrast']} | {r['bright']} | {r['saturation']} | "
                   f"{r['colour']} | {r['edges']} | {r['near_white']}% | {(r.get('channel') or '?')[:24]} |")
    if summary:
        out += ["", "**Medians:** contrast "
                f"{summary['contrast_median']} · bright {summary['bright_median']} · "
                f"sat {summary['saturation_median']} · colour {summary['colour_median']} · "
                f"white {summary['near_white_median']}% (n={summary['n']})"]
    for n in notes or []:
        out += ["", n]
    return "\n".join(out) + "\n"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", default="sovereign/data/thumbs")
    ap.add_argument("--ingest", default="sovereign/data/ingest-*.json")
    ap.add_argument("--json", default="")
    ap.add_argument("--md", default="")
    ap.add_argument("--quiet", action="store_true")
    a = ap.parse_args()

    rows = collect(a.dir, a.ingest)
    summary = summarise(rows)
    if a.json:
        json.dump({"rows": rows, "summary": summary}, open(a.json, "w"), indent=1)
    md = to_markdown(rows, summary)
    if a.md:
        open(a.md, "w").write(md)
    if not a.quiet:
        print(md)
    if not rows:
        print("thumbs.py: no images to measure", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
