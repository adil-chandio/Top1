#!/usr/bin/env python3
"""Thumbnail forensics — measure real thumbnails at full res AND mobile 168x94 feed scale.

No mockups or invented metrics: reads actual images from sovereign/data/thumbs/ or
mission candidate PNGs/JPGs.

Metrics:
  contrast         RMS luminance at full res
  contrast_168x94  RMS luminance when downsampled to YouTube mobile feed size (168x94)
  edges / edges_168 gradient energy full-res vs 168x94; legibility_ratio = edges_168/edges
  bright           mean luminance 0-255
  saturation       mean HSV-like saturation 0-1
  colour           Hasler-Susstrunk colourfulness
  near_white       % pixels with luminance > 200 (burned-in white text / bright backgrounds)
  focal_x, focal_y Spectral-residual saliency peak centroid in [0..1]
  focal_isolation  foreground (top 20% saliency) / background (bottom 50%) energy ratio
  hue_contrast     perceptual RGB-opponent separation between salient subject and ground
  ts_badge_conflict fraction of high-saliency/bright mass under YouTube bottom-right MM:SS pill

Optional `--vision` runs Gemini Vision (via llm.py) for thumbnail OCR word count & emotion audit.

Usage:
  python3 sovereign/thumbs.py --dir sovereign/data/thumbs \
      --ingest "sovereign/data/ingest-*.json" --json out.json --md out.md
  python3 sovereign/thumbs.py --check sovereign/missions/.../thumb-B-final.png [--vision]
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))

try:
    import numpy as np
    from PIL import Image
except ImportError:  # pragma: no cover
    sys.exit("thumbs.py needs pillow + numpy: pip install pillow numpy")


def _spectral_saliency(lum: np.ndarray, size: tuple[int, int] = (96, 54)) -> np.ndarray:
    """Hou & Zhang (2007) Spectral Residual visual saliency in pure NumPy."""
    sm = Image.fromarray(np.clip(lum, 0, 255).astype(np.uint8)).resize(size, Image.BILINEAR)
    arr = np.asarray(sm, dtype=np.float32) / 255.0
    fft = np.fft.fft2(arr)
    amp = np.abs(fft)
    phase = np.angle(fft)
    log_amp = np.log(amp + 1e-6)
    # 3x3 box filter via roll-average (zero scipy/cv2 dependency)
    avg = sum(
        np.roll(np.roll(log_amp, dy, axis=0), dx, axis=1)
        for dy in (-1, 0, 1)
        for dx in (-1, 0, 1)
    ) / 9.0
    residual = log_amp - avg
    sal = np.abs(np.fft.ifft2(np.exp(residual + 1j * phase))) ** 2
    # Smooth saliency with one 3x3 pass
    sal = sum(
        np.roll(np.roll(sal, dy, axis=0), dx, axis=1)
        for dy in (-1, 0, 1)
        for dx in (-1, 0, 1)
    ) / 9.0
    s_max = float(sal.max())
    return sal / s_max if s_max > 1e-9 else np.zeros_like(sal)


def measure(path: str) -> dict:
    im = Image.open(path).convert("RGB")
    a = np.asarray(im, dtype=np.float32)
    r, g, b = a[:, :, 0], a[:, :, 1], a[:, :, 2]
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    rg = r - g
    yb = 0.5 * (r + g) - b
    colour = float(np.sqrt((rg ** 2).mean()) + 0.3 * np.sqrt((yb ** 2).mean()))
    gy, gx = np.gradient(lum)
    edges_full = float(np.hypot(gx, gy).mean())
    sat = (a.max(2) - a.min(2)) / np.maximum(a.max(2), 1.0)
    near_white = float((lum > 200).mean()) * 100.0

    # Mobile 168x94 simulation (YouTube Home / Suggested feed footprint)
    im_168 = im.resize((168, 94), Image.LANCZOS)
    a168 = np.asarray(im_168, dtype=np.float32)
    lum168 = 0.299 * a168[:, :, 0] + 0.587 * a168[:, :, 1] + 0.114 * a168[:, :, 2]
    gy168, gx168 = np.gradient(lum168)
    edges_168 = float(np.hypot(gx168, gy168).mean())
    contrast_168 = float(lum168.std())
    legibility_ratio = round(edges_168 / max(edges_full, 0.5), 3)

    # Saliency + focal coordinates + figure/ground colour separation
    sal = _spectral_saliency(lum, size=(96, 54))
    sh, sw = sal.shape
    sal_hi = np.quantile(sal, 0.80)
    sal_lo = np.quantile(sal, 0.50)
    fg_mask = sal >= max(sal_hi, 1e-6)
    bg_mask = sal <= sal_lo

    yy, xx = np.mgrid[0:sh, 0:sw]
    weights = sal * fg_mask
    wsum = float(weights.sum())
    if wsum > 1e-9:
        focal_x = round(float((xx * weights).sum() / wsum) / max(sw - 1, 1), 3)
        focal_y = round(float((yy * weights).sum() / wsum) / max(sh - 1, 1), 3)
    else:
        focal_x, focal_y = 0.5, 0.5

    fg_energy = float(sal[fg_mask].mean()) if fg_mask.any() else 0.0
    bg_energy = float(sal[bg_mask].mean()) if bg_mask.any() else 1e-3
    focal_isolation = round(min(25.0, fg_energy / max(bg_energy, 0.02)), 2)

    thirds = [(1 / 3, 1 / 3), (2 / 3, 1 / 3), (1 / 3, 2 / 3), (2 / 3, 2 / 3)]
    thirds_dist = round(
        min(((focal_x - tx) ** 2 + (focal_y - ty) ** 2) ** 0.5 for tx, ty in thirds),
        3,
    )

    # Color + luminance distance between top-20% salient foreground vs bottom-50% ground
    a_sal = np.asarray(im.resize((sw, sh), Image.BILINEAR), dtype=np.float32)
    if fg_mask.any() and bg_mask.any():
        fg_rgb = a_sal[fg_mask].mean(axis=0)
        bg_rgb = a_sal[bg_mask].mean(axis=0)
        hue_contrast = round(float(np.linalg.norm(fg_rgb - bg_rgb)) / 441.67 * 100.0, 1)
    else:
        hue_contrast = 0.0

    # YouTube bottom-right MM:SS timestamp pill danger zone (y >= 80%, x >= 76%)
    br_y0 = int(sh * 0.80)
    br_x0 = int(sw * 0.76)
    br_sal = float(sal[br_y0:, br_x0:].mean())
    lum_sal = 0.299 * a_sal[:, :, 0] + 0.587 * a_sal[:, :, 1] + 0.114 * a_sal[:, :, 2]
    br_white = float((lum_sal[br_y0:, br_x0:] > 205).mean())
    ts_badge_conflict = round(max(br_sal, br_white), 3)

    issues = []
    if contrast_168 < 32.0:
        issues.append(f"low 168x94 contrast ({contrast_168:.1f} < 32): muddy at mobile feed size")
    if near_white > 24.0:
        issues.append(f"high near-white share ({near_white:.1f}%): risk of excessive text or washed ground")
    if ts_badge_conflict > 0.35:
        issues.append(f"bottom-right timestamp collision ({ts_badge_conflict:.2f}): clear x>76%, y>80% zone")
    if focal_isolation < 2.2:
        issues.append(f"weak figure-ground isolation ({focal_isolation:.1f} < 2.2): subject blends into ground")
    if edges_full > 16.0 and legibility_ratio < 0.72:
        issues.append(f"cluttered high-res texture lost at 168x94 (ratio {legibility_ratio:.2f})")

    return {
        "width": im.width,
        "height": im.height,
        "aspect": round(im.width / max(im.height, 1), 3),
        "contrast": round(float(lum.std()), 1),
        "contrast_168x94": round(contrast_168, 1),
        "bright": round(float(lum.mean()), 1),
        "saturation": round(float(sat.mean()), 3),
        "colour": round(colour, 1),
        "edges": round(edges_full, 2),
        "edges_168x94": round(edges_168, 2),
        "legibility_ratio": legibility_ratio,
        "near_white": round(near_white, 1),
        "focal_x": focal_x,
        "focal_y": focal_y,
        "focal_isolation": focal_isolation,
        "rule_of_thirds_dist": thirds_dist,
        "hue_contrast_bg_fg": hue_contrast,
        "ts_badge_conflict": ts_badge_conflict,
        "mobile_pass": len(issues) == 0,
        "issues": issues,
    }


def vision_audit(path: str) -> dict | None:
    """Optional Gemini Vision packaging/OCR audit when --vision is requested."""
    sys.path.insert(0, HERE)
    import llm  # noqa: PLC0415
    if not llm.has_any_provider():
        return None
    prompt = (
        "Inspect this YouTube thumbnail as if viewed at mobile feed size (168x94 px).\n"
        "Return JSON only:\n"
        '{"on_image_text": [exact words visible], "word_count": int, '
        '"readable_at_168px": bool, "primary_subject": str, '
        '"face_emotion": str, "critique": [1-2 short fixes]}'
    )
    ans, _meta, _err = llm.complete_json(
        prompt,
        system="You are a blunt YouTube packaging director. Count text strictly. JSON only.",
        images=[path],
        max_tokens=320,
        temperature=0.0,
    )
    return ans if isinstance(ans, dict) else None


def load_meta(ingest_glob: str) -> dict:
    """video_id -> ingest row, merged across every ingest file given."""
    meta: dict[str, dict] = {}
    files = sorted(glob.glob(ingest_glob)) if "*" in ingest_glob else [ingest_glob]
    for f in files:
        if not os.path.exists(f):
            continue
        try:
            with open(f, encoding="utf-8") as fh:
                d = json.load(fh)
        except Exception:  # noqa: BLE001
            continue
        for v in d.get("videos", []):
            vid = v.get("video_id")
            if vid:
                meta.setdefault(vid, v)
    return meta


def collect(thumbs_dir: str, ingest_glob: str, use_vision: bool = False) -> list[dict]:
    meta = load_meta(ingest_glob)
    patterns = (os.path.join(thumbs_dir, "*.jpg"), os.path.join(thumbs_dir, "*.png"))
    paths = sorted(p for pat in patterns for p in glob.glob(pat))
    rows = []
    for p in paths:
        vid = os.path.splitext(os.path.basename(p))[0]
        m = meta.get(vid, {})
        row = {
            "video_id": vid,
            "file": os.path.basename(p),
            "outlier": m.get("outlier"),
            "channel": m.get("channel_title"),
            "title": m.get("title"),
        }
        try:
            row.update(measure(p))
            if use_vision:
                vis = vision_audit(p)
                if vis:
                    row["vision"] = vis
        except Exception as exc:  # noqa: BLE001
            row["error"] = str(exc)[:120]
        rows.append(row)
    rows.sort(key=lambda r: -(r.get("outlier") or 0))
    return rows


def summarise(rows: list[dict]) -> dict:
    good = [r for r in rows if "error" not in r]
    if not good:
        return {}
    num = lambda k: [r[k] for r in good if r.get(k) is not None]
    med = lambda xs: round(sorted(xs)[len(xs) // 2], 2) if xs else None
    return {
        "n": len(good),
        "contrast_median": med(num("contrast")),
        "contrast_168_median": med(num("contrast_168x94")),
        "contrast_range": [min(num("contrast")), max(num("contrast"))],
        "bright_median": med(num("bright")),
        "saturation_median": med(num("saturation")),
        "colour_median": med(num("colour")),
        "edges_median": med(num("edges")),
        "near_white_median": med(num("near_white")),
        "focal_isolation_median": med(num("focal_isolation")),
        "hue_contrast_median": med(num("hue_contrast_bg_fg")),
        "mobile_pass_count": sum(1 for r in good if r.get("mobile_pass")),
    }


def to_markdown(rows: list[dict], summary: dict, notes: list[str] | None = None) -> str:
    out = ["# Thumbnail forensics", ""]
    if not rows:
        return "\n".join(out + ["No thumbnails on disk. Nothing measured, nothing assumed.", ""])
    out += [
        "| outlier | c_full | c_168 | bright | colour | iso | fg/bg | ts_risk | channel |",
        "|---:|---:|---:|---:|---:|---:|---:|---:|---|",
    ]
    for r in rows:
        if "error" in r:
            out.append(f"| {r.get('outlier') or 0:.0f}x | — | — | — | — | — | — | — | {r.get('channel')} (err) |")
            continue
        out.append(
            f"| {r.get('outlier') or 0:.0f}x | {r['contrast']} | {r['contrast_168x94']} | "
            f"{r['bright']} | {r['colour']} | {r['focal_isolation']} | {r['hue_contrast_bg_fg']} | "
            f"{r['ts_badge_conflict']:.2f} | {(r.get('channel') or r.get('file') or '?')[:24]} |"
        )
    if summary:
        out += [
            "",
            "**Medians:** contrast "
            f"{summary['contrast_median']} (168px {summary['contrast_168_median']}) · "
            f"bright {summary['bright_median']} · sat {summary['saturation_median']} · "
            f"colour {summary['colour_median']} · iso {summary['focal_isolation_median']} · "
            f"fg/bg {summary['hue_contrast_median']} · mobile pass {summary['mobile_pass_count']}/{summary['n']}",
        ]
    for n in notes or []:
        out += ["", n]
    return "\n".join(out) + "\n"


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="thumbnail forensics + mobile 168x94 legibility")
    ap.add_argument("--dir", default="sovereign/data/thumbs")
    ap.add_argument("--ingest", default="sovereign/data/ingest-*.json")
    ap.add_argument("--check", nargs="+", default=None, help="inspect one or more candidate image files directly")
    ap.add_argument("--vision", action="store_true", help="include optional Gemini Vision OCR/emotion check")
    ap.add_argument("--json", default="")
    ap.add_argument("--md", default="")
    ap.add_argument("--quiet", action="store_true")
    a = ap.parse_args(argv)

    if a.check:
        rows = []
        for p in a.check:
            if not os.path.exists(p):
                print(f"thumbs.py: missing file {p}", file=sys.stderr)
                return 2
            row = {"video_id": os.path.splitext(os.path.basename(p))[0], "file": p}
            row.update(measure(p))
            if a.vision:
                vis = vision_audit(p)
                if vis:
                    row["vision"] = vis
            rows.append(row)
    else:
        rows = collect(a.dir, a.ingest, use_vision=a.vision)

    summary = summarise(rows)
    if a.json:
        os.makedirs(os.path.dirname(a.json) or ".", exist_ok=True)
        with open(a.json, "w", encoding="utf-8") as fh:
            json.dump({"rows": rows, "summary": summary}, fh, indent=1)
    md = to_markdown(rows, summary)
    if a.md:
        os.makedirs(os.path.dirname(a.md) or ".", exist_ok=True)
        with open(a.md, "w", encoding="utf-8") as fh:
            fh.write(md)
    if not a.quiet:
        print(md)
        if a.check:
            for r in rows:
                print(f"  {r['file']}: mobile_pass={r['mobile_pass']} · focal=({r['focal_x']},{r['focal_y']})")
                for iss in r.get("issues") or []:
                    print(f"    ! {iss}")
    if not rows:
        print("thumbs.py: no images to measure", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
