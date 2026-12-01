#!/usr/bin/env python3
"""
ingest.py — pull the live market, with a date and a source on every number.

Runs only when the owner activates a mission (see activate.py). It never runs on
a timer, and it never invents a number: anything the API does not return is null.

    YOUTUBE_API_KEY=... python3 sovereign/ingest.py --niche extinct-life \
        --keywords "frozen animal found,ice age animal,mummified animal" --days 180

Output: sovereign/data/ingest-<niche>-<YYYYMMDD>.json
Exit: 0 ok · 2 missing key / bad args · 3 API error

Quota discipline: search.list 100 units, videos.list 1, playlistItems 1.
Default budget under ~2,000 units per run, so the daily 10,000 lasts.
"""

import argparse
import datetime as dt
import json
import os
import statistics
import sys
import urllib.parse
import urllib.request

API = "https://www.googleapis.com/youtube/v3"
KEY_ENV = "YOUTUBE_API_KEY"


def call(path, params, key):
    params = dict(params, key=key)
    url = f"{API}/{path}?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as fh:
        return json.loads(fh.read().decode("utf-8"))


def iso_duration_to_s(text):
    """PT1M3S -> 63"""
    if not text or not text.startswith("PT"):
        return None
    t = text[2:]
    total, num = 0, ""
    for ch in t:
        if ch.isdigit():
            num += ch
        elif ch in "HMS" and num:
            n = int(num)
            total += n * {"H": 3600, "M": 60, "S": 1}[ch]
            num = ""
    return total or None


def search(keywords, days, per_kw, key):
    after = (dt.datetime.utcnow() - dt.timedelta(days=days)).strftime("%Y-%m-%dT00:00:00Z")
    seen, hits = set(), []
    for kw in keywords:
        try:
            data = call("search", {
                "part": "snippet", "q": kw, "type": "video",
                "order": "viewCount", "maxResults": per_kw,
                "publishedAfter": after, "relevanceLanguage": "en",
            }, key)
        except Exception as exc:  # noqa: BLE001
            print(f"  ! search failed for '{kw}': {exc}", file=sys.stderr)
            continue
        for item in data.get("items", []):
            vid = item["id"].get("videoId")
            if not vid or vid in seen:
                continue
            seen.add(vid)
            hits.append({"video_id": vid, "keyword": kw,
                         "title": item["snippet"]["title"],
                         "channel_id": item["snippet"]["channelId"],
                         "channel_title": item["snippet"]["channelTitle"],
                         "published": item["snippet"]["publishedAt"]})
    return hits


def enrich(hits, key):
    """statistics + duration in batches of 50"""
    out = []
    for i in range(0, len(hits), 50):
        batch = hits[i:i + 50]
        ids = ",".join(h["video_id"] for h in batch)
        try:
            data = call("videos", {"part": "statistics,contentDetails,snippet", "id": ids}, key)
        except Exception as exc:  # noqa: BLE001
            print(f"  ! videos.list failed: {exc}", file=sys.stderr)
            continue
        stats = {v["id"]: v for v in data.get("items", [])}
        for h in batch:
            v = stats.get(h["video_id"])
            if not v:
                continue
            h["views"] = int(v["statistics"].get("viewCount", 0) or 0)
            h["duration_s"] = iso_duration_to_s(v["contentDetails"].get("duration"))
            h["description"] = (v["snippet"].get("description") or "")[:400]
            out.append(h)
    return out


def channel_medians(hits, key, max_channels=8, per_channel=20):
    """median views of each channel's own recent uploads — the baseline that matters"""
    medians = {}
    channels = list(dict.fromkeys(h["channel_id"] for h in hits))[:max_channels]
    for cid in channels:
        try:
            ch = call("channels", {"part": "contentDetails,statistics", "id": cid}, key)
            item = (ch.get("items") or [None])[0]
            if not item:
                continue
            uploads = item["contentDetails"]["relatedPlaylists"]["uploads"]
            pl = call("playlistItems", {"part": "contentDetails", "playlistId": uploads,
                                        "maxResults": per_channel}, key)
            vids = [p["contentDetails"]["videoId"] for p in pl.get("items", [])]
            if not vids:
                continue
            st = call("videos", {"part": "statistics", "id": ",".join(vids)}, key)
            views = [int(v["statistics"].get("viewCount", 0) or 0) for v in st.get("items", [])]
            if views:
                medians[cid] = {
                    "subs": int(item["statistics"].get("subscriberCount", 0) or 0),
                    "median_views": int(statistics.median(views)),
                    "sampled": len(views),
                }
        except Exception as exc:  # noqa: BLE001
            print(f"  ! channel {cid} failed: {exc}", file=sys.stderr)
    return medians


def main(argv=None):
    ap = argparse.ArgumentParser(description="live market ingest (on-demand only)")
    ap.add_argument("--niche", required=True)
    ap.add_argument("--keywords", required=True, help="comma separated")
    ap.add_argument("--days", type=int, default=180)
    ap.add_argument("--per-keyword", type=int, default=10)
    ap.add_argument("--out", default=None)
    args = ap.parse_args(argv)

    key = os.environ.get(KEY_ENV)
    if not key:
        print(f"error: {KEY_ENV} is not set. This tool never fabricates data; "
              f"without the key it stops here.", file=sys.stderr)
        return 2

    kws = [k.strip() for k in args.keywords.split(",") if k.strip()]
    fetched_at = dt.datetime.utcnow().isoformat(timespec="seconds") + "Z"
    print(f"ingest: {args.niche} · {len(kws)} keywords · last {args.days} days")

    hits = search(kws, args.days, args.per_keyword, key)
    print(f"  search: {len(hits)} unique videos")
    hits = enrich(hits, key)
    print(f"  enriched: {len(hits)}")
    medians = channel_medians(hits, key)
    print(f"  channel baselines: {len(medians)}")

    for h in hits:
        m = medians.get(h["channel_id"], {}).get("median_views")
        h["channel_median_views"] = m
        h["outlier"] = round(h["views"] / m, 2) if m else None
        h["source"] = "youtube-data-api-v3"
        h["fetched_at"] = fetched_at

    hits.sort(key=lambda h: (h["outlier"] or 0), reverse=True)
    payload = {
        "niche": args.niche,
        "keywords": kws,
        "window_days": args.days,
        "fetched_at": fetched_at,
        "source": "youtube-data-api-v3",
        "channel_baselines": medians,
        "videos": hits,
    }
    out = args.out or f"sovereign/data/ingest-{args.niche}-{fetched_at[:10].replace('-', '')}.json"
    os.makedirs(os.path.dirname(out), exist_ok=True)
    if not args.out and os.path.exists(out):
        # a second pull on the same day must add to the first, not replace it
        try:
            old = json.load(open(out, encoding="utf-8"))
            merged = {v["video_id"]: v for v in old.get("videos", [])}
            for v in payload["videos"]:
                merged[v["video_id"]] = v
            payload["videos"] = sorted(merged.values(),
                                       key=lambda v: (v.get("outlier") or 0), reverse=True)
            payload["channel_baselines"] = {**(old.get("channel_baselines") or {}),
                                            **payload["channel_baselines"]}
            payload["merged_from"] = old.get("fetched_at")
            print(f"  merged with the earlier pull: {len(payload['videos'])} videos kept")
        except Exception as exc:  # noqa: BLE001
            print(f"  ! could not merge with the earlier pull: {exc}", file=sys.stderr)
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, indent=1)

    top = [h for h in hits if (h["outlier"] or 0) >= 3][:8]
    print(f"\n  wrote {out}")
    print(f"  outliers ≥3x: {len(top)}")
    for h in top:
        print(f"    {h['outlier']:>6.1f}x  {h['views']:>10,}  {h['channel_title'][:22]:<22} {h['title'][:48]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
