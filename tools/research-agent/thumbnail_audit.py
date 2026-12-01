#!/usr/bin/env python3
"""Competitive thumbnail audit.

Downloads the thumbnails of the top-performing videos for a keyword set and
returns two things through the api.github.com notice transport:

1. Exact, measured data per thumbnail (luminance, contrast, saturation,
   palette shares, edge density, focal-point position).
2. A coarse RGB mosaic per thumbnail, so the layout can be reconstructed
   locally without the blob CDN.

Official YouTube Data API v3 only. No scraping of watch pages.
"""
from __future__ import annotations

import argparse
import base64
import gzip
import io
import json
import os
import sys
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://www.googleapis.com/youtube/v3"
UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)


def api_get(path: str, params: dict, key: str) -> dict:
    params = {**params, "key": key}
    url = f"{API}/{path}?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def parse_duration(text: str) -> int:
    # ISO 8601 PT#H#M#S
    import re

    m = re.match(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", text or "")
    if not m:
        return 0
    h, mi, s = (int(g) if g else 0 for g in m.groups())
    return h * 3600 + mi * 60 + s


def fetch_thumb(video_id: str) -> bytes | None:
    for name in ("maxresdefault", "sddefault", "hq720", "hqdefault"):
        url = f"https://i.ytimg.com/vi/{video_id}/{name}.jpg"
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        try:
            with urllib.request.urlopen(req, timeout=25) as r:
                data = r.read()
            if len(data) > 3000:
                return data
        except Exception:
            continue
    return None


def analyse(raw: bytes) -> dict:
    from PIL import Image, ImageFilter, ImageStat

    img = Image.open(io.BytesIO(raw)).convert("RGB")
    w, h = img.size

    # Ignore the 2 s / 4 s duration plate if present in the corner.
    clean = img.crop((0, 0, w, h))

    grey = clean.convert("L")
    stat_l = ImageStat.Stat(grey)
    mean_l, sd_l = stat_l.mean[0], stat_l.stddev[0]

    hsv = clean.convert("HSV")
    sat = ImageStat.Stat(hsv.split()[1]).mean[0]

    # Contrast: 90th minus 10th luminance percentile.
    hist = grey.histogram()
    total = sum(hist)
    def pct(p: float) -> int:
        target, acc = total * p, 0
        for i, c in enumerate(hist):
            acc += c
            if acc >= target:
                return i
        return 255
    p10, p90 = pct(0.10), pct(0.90)

    # Palette: quantise to 8 colours, report shares.
    small = clean.resize((96, max(1, round(96 * h / w))), Image.LANCZOS)
    q = small.quantize(colors=8, method=Image.MEDIANCUT)
    pal = q.getpalette() or []
    counts = sorted(q.getcolors(), reverse=True) or []
    px = small.size[0] * small.size[1]
    palette = [
        {
            "hex": "#%02x%02x%02x" % tuple(pal[i * 3:i * 3 + 3]),
            "share": round((c / px) * 100, 1),
        }
        for c, i in counts[:4]
    ]

    # Edge density: proxy for text weight and clutter.
    edges = grey.filter(ImageFilter.FIND_EDGES)
    edge_density = round(
        100 * sum(i * c for i, c in enumerate(edges.histogram()) if i > 40) / total, 1
    )

    # Focal point: centre of mass of the brightest 5% of pixels.
    thr = pct(0.95)
    mask = grey.point(lambda v: 255 if v >= thr else 0)
    bbox = mask.getbbox()
    focal = None
    if bbox:
        focal = {
            "x": round(((bbox[0] + bbox[2]) / 2) / w, 3),
            "y": round(((bbox[1] + bbox[3]) / 2) / h, 3),
            "area_pct": round(
                100 * sum(1 for p in mask.getdata() if p) / total, 1
            ),
        }

    return {
        "size": [w, h],
        "aspect": round(w / h, 3),
        "luma_mean": round(mean_l, 1),
        "luma_sd": round(sd_l, 1),
        "contrast_p90_p10": p90 - p10,
        "saturation": round(sat, 1),
        "edge_density": edge_density,
        "palette": palette,
        "focal": focal,
    }


def mosaic(raw: bytes, long_side: int = 40, bits: int = 5) -> str:
    """Coarse RGB grid, quantised, as a flat hex string."""
    from PIL import Image

    img = Image.open(io.BytesIO(raw)).convert("RGB")
    w, h = img.size
    if w >= h:  # 16:9
        gw, gh = long_side, max(2, round(long_side * h / w))
    else:  # 9:16
        gh, gw = long_side, max(2, round(long_side * w / h))
    small = img.resize((gw, gh), Image.LANCZOS)
    step = 1 << (8 - bits)  # 5 bits -> step 8
    out = []
    for r, g, b in small.getdata():
        out.append(
            "%01x%01x%01x"
            % (min(15, r // step), min(15, g // step), min(15, b // step))
        )
    return f"{gw}x{gh}:" + "".join(out)


def run_job(job: dict, key: str, quota: dict) -> list[dict]:
    """One keyword set -> audited thumbnails."""
    class A:
        pass
    a = A()
    a.keywords = job["keywords"]
    a.mode = job.get("mode", "short")
    a.per_keyword = int(job.get("per_keyword", 6))
    a.min_views = int(job.get("min_views", 100_000))
    a.max_subs = int(job.get("max_subs", 0))
    a.order = job.get("order", "viewCount")
    tag = job.get("tag", a.mode)

    wanted: list[dict] = []
    seen: set[str] = set()
    for kw in [k.strip() for k in a.keywords.split(",") if k.strip()]:
        params = {
            "part": "id,snippet",
            "q": kw,
            "type": "video",
            "maxResults": 25,
            "order": a.order,
            "videoDuration": "short" if a.mode == "short" else "long",
            "regionCode": "US",
            "relevanceLanguage": "en",
            "safeSearch": "moderate",
        }
        try:
            found = api_get("search", params, key)
            quota["units"] += 100
        except Exception as exc:  # noqa: BLE001
            print(f"::warning::search failed for {kw!r}: {exc}")
            continue
        for item in found.get("items", []):
            vid = item["id"].get("videoId")
            if vid and vid not in seen:
                seen.add(vid)
                wanted.append({"id": vid, "keyword": kw})
    if not wanted:
        return []

    stats: dict[str, dict] = {}
    ids = [w["id"] for w in wanted]
    for i in range(0, len(ids), 50):
        try:
            data = api_get(
                "videos",
                {"part": "snippet,statistics,contentDetails", "id": ",".join(ids[i:i + 50])},
                key,
            )
            quota["units"] += 1
        except Exception as exc:  # noqa: BLE001
            print(f"::warning::videos.list failed: {exc}")
            continue
        for item in data.get("items", []):
            stats[item["id"]] = item

    rows: list[dict] = []
    for w in wanted:
        s = stats.get(w["id"])
        if not s:
            continue
        dur = parse_duration(s["contentDetails"]["duration"])
        views = int(s["statistics"].get("viewCount", 0))
        if a.mode == "short" and not (0 < dur <= 65):
            continue
        if a.mode == "long" and dur < 180:
            continue
        if views < a.min_views:
            continue
        rows.append(
            {
                "id": w["id"],
                "tag": tag,
                "keyword": w["keyword"],
                "title": s["snippet"]["title"],
                "channel": s["snippet"]["channelTitle"],
                "channelId": s["snippet"]["channelId"],
                "published": s["snippet"]["publishedAt"][:10],
                "views": views,
                "duration": dur,
                "vps": round(views / max(dur, 1), 1),
            }
        )

    rows.sort(key=lambda r: -r["views"])
    per: dict[str, int] = {}
    kept: list[dict] = []
    for r in rows:
        if per.get(r["keyword"], 0) >= a.per_keyword:
            continue
        per[r["keyword"]] = per.get(r["keyword"], 0) + 1
        kept.append(r)

    chans = sorted({r["channelId"] for r in kept})
    subs: dict[str, int] = {}
    for i in range(0, len(chans), 50):
        try:
            data = api_get("channels", {"part": "statistics", "id": ",".join(chans[i:i + 50])}, key)
            quota["units"] += 1
        except Exception:  # noqa: BLE001
            continue
        for item in data.get("items", []):
            subs[item["id"]] = int(item["statistics"].get("subscriberCount", 0))

    if a.max_subs:
        kept = [r for r in kept if subs.get(r["channelId"], 0) <= a.max_subs]

    out: list[dict] = []
    for r in kept:
        cid = r.get("channelId", "")
        raw = fetch_thumb(r["id"])
        if not raw:
            print(f"::warning::thumbnail unavailable for {r['id']}")
            continue
        try:
            metrics = analyse(raw)
            grid = mosaic(raw, long_side=48, bits=4)
        except Exception as exc:  # noqa: BLE001
            print(f"::warning::analysis failed for {r['id']}: {exc}")
            continue
        r.pop("channelId", None)
        _ = cid
        r.pop("keyword", None)
        out.append({**r, "subs": subs.get(cid, 0), "metrics": metrics, "mosaic": grid})
    return out


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--queue", help="JSON list of audit jobs (push-trigger mode)")
    p.add_argument("--keywords")
    p.add_argument("--mode", choices=["short", "long"], default="short")
    p.add_argument("--per-keyword", type=int, default=6)
    p.add_argument("--min-views", type=int, default=100_000)
    p.add_argument("--max-subs", type=int, default=0, help="0 disables the filter")
    p.add_argument("--order", default="viewCount")
    p.add_argument("--out", required=True)
    a = p.parse_args()

    key = (
        os.environ.get("YOUTUBE_API_KEY")
        or os.environ.get("YT_API_KEY")
        or os.environ.get("YT_KEY")
        or ""
    ).strip()
    if not key:
        print("::error::No YouTube API key in the environment")
        return 2

    if a.queue:
        loaded = json.loads(Path(a.queue).read_text(encoding="utf-8"))
        jobs = loaded["jobs"] if isinstance(loaded, dict) else loaded
    else:
        if not a.keywords:
            print("::error::--keywords or --queue is required")
            return 2
        jobs = [
            {
                "keywords": a.keywords,
                "mode": a.mode,
                "per_keyword": a.per_keyword,
                "min_views": a.min_views,
                "max_subs": a.max_subs,
                "order": a.order,
                "tag": a.mode,
            }
        ]

    quota = {"units": 0}
    videos: list[dict] = []
    for job in jobs:
        got = run_job(job, key, quota)
        print(f"::notice::job {job.get('tag')} -> {len(got)} thumbnails")
        videos.extend(got)

    artifact = {
        "generatedAt": __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat(),
        "jobs": jobs,
        "quota_units_estimate": quota["units"],
        "count": len(videos),
        "videos": videos,
    }

    # The notice transport has a hard budget. Keep mosaics for the strongest
    # performers only, then drop from the weakest of those if still over.
    MOSAIC_KEEP = 10
    by_views = sorted(range(len(videos)), key=lambda i: -videos[i]["views"])
    for idx in by_views[MOSAIC_KEEP:]:
        videos[idx].pop("mosaic", None)
    order = sorted(
        [i for i, v in enumerate(videos) if "mosaic" in v],
        key=lambda i: videos[i]["views"],
    )
    payload = json.dumps(artifact, separators=(",", ":"))
    dropped = 0
    while len(payload.encode("utf-8")) > 40_000 and order:
        idx = order.pop(0)  # cheapest performer loses its mosaic first
        if "mosaic" in videos[idx]:
            del videos[idx]["mosaic"]
            dropped += 1
            payload = json.dumps(artifact, separators=(",", ":"))
    artifact["mosaics_dropped"] = dropped

    Path(a.out).write_text(json.dumps(artifact, separators=(",", ":")), encoding="utf-8")
    print(f"audited {len(videos)} thumbnails, {dropped} mosaics dropped, {len(payload)} bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
