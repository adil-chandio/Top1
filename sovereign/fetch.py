#!/usr/bin/env python3
"""
fetch.py — pull a competitor's transcript, metadata, heatmap, comments, audio,
and thumbnail with no API quota.

yt-dlp reads captions, chapters, 100-point Most Replayed heatmaps, and top
comments without downloading the video itself. Supports:
  - Client rotation across datacenter-friendly YouTube player clients
  - Optional bgutil PO-token server (SOVEREIGN_POT_URL)
  - Optional SovereignBridge metadata fallback (SOVEREIGN_BRIDGE_URL + bridge/bridge-url.txt)

    python3 sovereign/fetch.py meta     --video ID
    python3 sovereign/fetch.py subs     --video ID --out out/ID.transcript.json
    python3 sovereign/fetch.py heatmap  --video ID --out out/ID.heatmap.json
    python3 sovereign/fetch.py comments --video ID --limit 40 --out out/ID.comments.json
    python3 sovereign/fetch.py thumb    --video ID --out out/ID.jpg
    python3 sovereign/fetch.py audio    --video ID --out out/ID.m4a

Exit: 0 ok · 1 nothing found · 2 tooling missing.
"""

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.parse
import urllib.request

# YouTube refuses the default player client from datacenter IPs ("sign in to
# confirm you're not a bot"). These clients answer far more often; we try them in
# order and record which one worked, so the fact is in the artifact.
CLIENTS = [
    "android", "tv_embedded", "tv", "android_vr", "web_embedded",
    "ios", "web_safari", "mweb", "android_testsuite", "web",
]

VTT_TS = re.compile(r"(\d{2}):(\d{2}):(\d{2})[.,](\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})[.,](\d{3})")
TAG = re.compile(r"<[^>]+>")


def ytdlp():
    exe = shutil.which("yt-dlp")
    if not exe:
        print("error: yt-dlp not found. pip install yt-dlp", file=sys.stderr)
    return exe


def cookie_args():
    """yt-dlp only reads captions from a datacenter IP when it carries cookies."""
    path = os.environ.get("YT_COOKIES_FILE")
    if path and os.path.exists(path) and os.path.getsize(path) > 0:
        return ["--cookies", path]
    return []


def pot_args():
    """If a bgutil PO-token HTTP server is running, wire it to yt-dlp."""
    pot_url = (os.environ.get("SOVEREIGN_POT_URL") or "").strip()
    if not pot_url:
        return []
    return ["--extractor-args", f"youtubepot-bgutilhttp:base_url={pot_url}"]


def run(args, timeout=180):
    return subprocess.run(args, capture_output=True, text=True, timeout=timeout)


def ts_to_s(h, m, s, ms):
    return int(h) * 3600 + int(m) * 60 + int(s) + int(ms) / 1000.0


def parse_vtt(path):
    """VTT -> [{t, text}] in teardown.py's format. Cue text is de-duplicated
    because auto-captions repeat the previous line to fake a rolling display."""
    lines, seen = [], set()
    with open(path, encoding="utf-8", errors="replace") as fh:
        raw = fh.read().splitlines()
    current, collecting, current_t = None, False, 0.0
    for line in raw:
        m = VTT_TS.search(line)
        if m:
            if current is not None:
                text = " ".join(current).strip()
                text = TAG.sub("", text).replace("&nbsp;", " ").strip()
                key = re.sub(r"\W+", "", text.lower())
                if text and key and key not in seen:
                    seen.add(key)
                    lines.append({"t": round(current_t, 2), "text": text})
            current_t = ts_to_s(*m.groups()[:4])
            current, collecting = [], True
            continue
        if collecting:
            if not line.strip():
                if current:
                    text = " ".join(current).strip()
                    text = TAG.sub("", text).replace("&nbsp;", " ").strip()
                    key = re.sub(r"\W+", "", text.lower())
                    if text and key and key not in seen:
                        seen.add(key)
                        lines.append({"t": round(current_t, 2), "text": text})
                current, collecting = [], False
            else:
                current.append(line.strip())
    if current:
        text = TAG.sub("", " ".join(current)).strip()
        key = re.sub(r"\W+", "", text.lower())
        if text and key and key not in seen:
            lines.append({"t": round(current_t, 2), "text": text})
    return lines


def _bridge_url_and_key():
    url = (os.environ.get("SOVEREIGN_BRIDGE_URL") or "").strip()
    if not url:
        cfg = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "bridge", "bridge-url.txt")
        if os.path.exists(cfg):
            try:
                with open(cfg, encoding="utf-8") as fh:
                    url = fh.read().strip()
            except OSError:
                url = ""
    key = (os.environ.get("SOVEREIGN_BRIDGE_KEY") or "").strip()
    return url, key


def _bridge_meta(video_id):
    """Fallback metadata fetch via SovereignBridge when yt-dlp is bot-blocked."""
    url, key = _bridge_url_and_key()
    if not url:
        return None
    sep = "&" if "?" in url else "?"
    full = f"{url}{sep}action=meta&video={urllib.parse.quote(video_id)}"
    if key and "key=" not in url:
        full += f"&key={urllib.parse.quote(key)}"
    headers = {"Accept": "application/json"}
    if key:
        headers["x-bridge-key"] = key
    req = urllib.request.Request(full, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            d = json.loads(r.read().decode("utf-8", "replace"))
        if d.get("ok"):
            return {
                "video_id": d.get("video_id") or video_id,
                "title": d.get("title"),
                "channel": d.get("channel"),
                "channel_id": d.get("channel_id"),
                "upload_date": d.get("upload_date"),
                "duration_s": d.get("duration_s"),
                "view_count": d.get("view_count"),
                "like_count": d.get("like_count"),
                "comment_count": d.get("comment_count"),
                "has_auto_captions": d.get("has_auto_captions"),
                "caption_langs": d.get("caption_langs") or [],
                "chapters": d.get("chapters") or [],
                "heatmap": d.get("heatmap") or [],
                "source": d.get("source") or "bridge",
            }
    except Exception:  # noqa: BLE001
        return None
    return None


def _dump_json(video, client=None, extra_args=None, timeout=180):
    exe = ytdlp()
    if not exe:
        return None, "yt-dlp missing"
    clients = [client] if client else CLIENTS
    base = [exe, "--skip-download", "--dump-single-json", "--no-warnings"] + cookie_args() + pot_args()
    if extra_args:
        base += extra_args
    p = run(base + [f"https://www.youtube.com/watch?v={video}"], timeout=timeout)
    if p.returncode == 0 and p.stdout.strip():
        try:
            return json.loads(p.stdout), None
        except json.JSONDecodeError:
            pass
    for cl in clients:
        args = base + ["--extractor-args", f"youtube:player_client={cl}"]
        if pot_url := (os.environ.get("SOVEREIGN_POT_URL") or "").strip():
            # Keep both pot and player_client
            args = [exe, "--skip-download", "--dump-single-json", "--no-warnings"] + cookie_args() + (extra_args or []) + [
                "--extractor-args", f"youtube:player_client={cl};youtubepot-bgutilhttp:base_url={pot_url}",
            ]
        p = run(args + [f"https://www.youtube.com/watch?v={video}"], timeout=timeout)
        if p.returncode == 0 and p.stdout.strip():
            try:
                return json.loads(p.stdout), None
            except json.JSONDecodeError:
                pass
    return None, (p.stderr or "").strip()[-300:]


def extract_heatmap_peaks(heatmap, top_n=5):
    """Turn YouTube's 0..1 Most Replayed curve into ranked retention peaks."""
    if not heatmap:
        return []
    ranked = sorted(
        [
            {
                "start_s": round(float(h.get("start_time", 0)), 1),
                "end_s": round(float(h.get("end_time", 0)), 1),
                "value": round(float(h.get("value", 0)), 4),
            }
            for h in heatmap
            if isinstance(h, dict) and h.get("value") is not None
        ],
        key=lambda x: -x["value"],
    )
    return ranked[:top_n]


def cmd_meta(a):
    exe = ytdlp()
    d, err = (_dump_json(a.video, client=getattr(a, "client", None)) if exe else (None, "no yt-dlp"))
    if d is None:
        br = _bridge_meta(a.video)
        if br:
            out_txt = json.dumps(br, indent=1, ensure_ascii=False)
            if getattr(a, "out", None):
                os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
                with open(a.out, "w", encoding="utf-8") as fh:
                    fh.write(out_txt)
            else:
                print(out_txt)
            return 0
        if not exe:
            return 2
        print(f"error: yt-dlp failed: {err}", file=sys.stderr)
        return 1

    heatmap = d.get("heatmap") or []
    out = {
        "video_id": d.get("id"), "title": d.get("title"),
        "channel": d.get("channel"), "channel_id": d.get("channel_id"),
        "upload_date": d.get("upload_date"), "duration_s": d.get("duration"),
        "view_count": d.get("view_count"), "like_count": d.get("like_count"),
        "comment_count": d.get("comment_count"),
        "has_auto_captions": bool(d.get("automatic_captions")),
        "caption_langs": sorted((d.get("automatic_captions") or {}).keys())[:12],
        "chapters": [{"start": c.get("start_time"), "title": c.get("title")}
                     for c in (d.get("chapters") or [])],
        "heatmap_points": len(heatmap),
        "heatmap_peaks": extract_heatmap_peaks(heatmap, top_n=5),
        "source": "yt-dlp",
    }
    text = json.dumps(out, indent=1, ensure_ascii=False)
    if getattr(a, "out", None):
        os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
        with open(a.out, "w", encoding="utf-8") as fh:
            fh.write(text)
    else:
        print(text)
    return 0


def cmd_heatmap(a):
    exe = ytdlp()
    if not exe:
        return 2
    d, err = _dump_json(a.video, client=getattr(a, "client", None))
    if d is None:
        print(f"error: yt-dlp failed: {err}", file=sys.stderr)
        return 1
    heatmap = d.get("heatmap") or []
    if not heatmap:
        print(f"nothing found: no Most Replayed heatmap for {a.video}", file=sys.stderr)
        return 1
    payload = {
        "video_id": d.get("id") or a.video,
        "title": d.get("title"),
        "duration_s": d.get("duration"),
        "points": len(heatmap),
        "peaks": extract_heatmap_peaks(heatmap, top_n=8),
        "heatmap": heatmap,
        "source": "yt-dlp heatmap",
    }
    text = json.dumps(payload, indent=1, ensure_ascii=False)
    if a.out:
        os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
        with open(a.out, "w", encoding="utf-8") as fh:
            fh.write(text)
        print(f"wrote {a.out} · {len(heatmap)} points · top peak {payload['peaks'][0]['start_s']}s")
    else:
        print(text)
    return 0


def cmd_comments(a):
    exe = ytdlp()
    if not exe:
        return 2
    limit = max(1, min(a.limit, 200))
    d, err = _dump_json(
        a.video,
        client=getattr(a, "client", None),
        extra_args=[
            "--write-comments",
            "--extractor-args", f"youtube:max_comments={limit},all,0,0;comment_sort=top",
        ],
        timeout=240,
    )
    if d is None:
        print(f"error: yt-dlp comments failed: {err}", file=sys.stderr)
        return 1
    raw = d.get("comments") or []
    rows = []
    for c in raw[:limit]:
        txt = (c.get("text") or "").strip()
        if txt:
            rows.append({
                "id": c.get("id"),
                "author": c.get("author"),
                "likes": int(c.get("like_count") or 0),
                "is_pinned": bool(c.get("is_pinned")),
                "text": txt,
            })
    if not rows:
        print(f"nothing found: no comments extracted for {a.video}", file=sys.stderr)
        return 1
    payload = {
        "video_id": d.get("id") or a.video,
        "title": d.get("title"),
        "count": len(rows),
        "comments": rows,
        "source": "yt-dlp comments (top)",
    }
    text = json.dumps(payload, indent=1, ensure_ascii=False)
    if a.out:
        os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
        with open(a.out, "w", encoding="utf-8") as fh:
            fh.write(text)
        print(f"wrote {a.out} · {len(rows)} top comments")
    else:
        print(text)
    return 0


def subs_once(exe, video, langs, tmp, client):
    """One attempt with a specific player client. Returns the yt-dlp result."""
    args = [exe, "--skip-download", "--write-auto-subs", "--write-subs",
            "--sub-langs", langs, "--sub-format", "vtt", "--no-warnings",
            "-o", os.path.join(tmp, "%(id)s.%(ext)s")] + cookie_args()
    ex = []
    if client:
        ex.append(f"youtube:player_client={client}")
    pot_url = (os.environ.get("SOVEREIGN_POT_URL") or "").strip()
    if pot_url:
        ex.append(f"youtubepot-bgutilhttp:base_url={pot_url}")
    if ex:
        args += ["--extractor-args", ";".join(ex)]
    args += [f"https://www.youtube.com/watch?v={video}"]
    return run(args, timeout=240)


def cmd_subs(a):
    exe = ytdlp()
    if not exe:
        return 2
    tmp = tempfile.mkdtemp(prefix="sov-subs-")
    langs = a.lang or "en.*,en"
    clients = [a.client] if a.client else CLIENTS
    used, p = None, None
    for client in clients:
        p = subs_once(exe, a.video, langs, tmp, client)
        if any(f.endswith(".vtt") for f in os.listdir(tmp)):
            used = client
            break
    vtts = [f for f in os.listdir(tmp) if f.endswith(".vtt")]
    if not vtts:
        tail = (p.stderr or "").strip().splitlines() if p else []
        print(f"nothing found: no captions for {a.video} after {len(clients)} clients"
              + (f" — {tail[-1][:160]}" if tail else ""), file=sys.stderr)
        return 1
    vtts.sort(key=len)
    lines = parse_vtt(os.path.join(tmp, vtts[0]))
    if not lines:
        print("nothing found: caption file parsed to zero lines", file=sys.stderr)
        return 1
    payload = {
        "id": a.video,
        "title": a.title or "",
        "duration_s": round(lines[-1]["t"], 1),
        "lines": lines,
        "caption_lang": vtts[0].replace(a.video + ".", "").replace(".vtt", ""),
        "yt_client": used,
        "cookies": bool(cookie_args()),
        "source": "youtube auto-captions via yt-dlp",
    }
    text = json.dumps(payload, indent=1, ensure_ascii=False)
    if a.out:
        os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
        with open(a.out, "w", encoding="utf-8") as fh:
            fh.write(text)
        print(f"wrote {a.out} · {len(lines)} lines · last cue {payload['duration_s']}s")
    else:
        print(text)
    return 0


def cmd_audio(a):
    """Download the audio track only — the input the whisper fallback needs."""
    exe = ytdlp()
    if not exe:
        return 2
    tmp = tempfile.mkdtemp(prefix="sov-audio-")
    out = a.out or os.path.join(tmp, f"{a.video}.m4a")
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    clients = [a.client] if a.client else CLIENTS
    base = [exe, "--no-warnings", "-f", "bestaudio[ext=m4a]/bestaudio",
            "-o", out] + cookie_args() + pot_args()
    p = run(base + [f"https://www.youtube.com/watch?v={a.video}"], timeout=600)
    if not os.path.exists(out):
        for client in clients:
            args = [exe, "--no-warnings", "-f", "bestaudio[ext=m4a]/bestaudio",
                    "-o", out] + cookie_args()
            ex = [f"youtube:player_client={client}"]
            pot_url = (os.environ.get("SOVEREIGN_POT_URL") or "").strip()
            if pot_url:
                ex.append(f"youtubepot-bgutilhttp:base_url={pot_url}")
            args += ["--extractor-args", ";".join(ex),
                     f"https://www.youtube.com/watch?v={a.video}"]
            p = run(args, timeout=600)
            if os.path.exists(out):
                break
    if not os.path.exists(out):
        tail = (p.stderr or "").strip().splitlines()
        print(f"audio: nothing downloaded for {a.video}"
              + (f" — {tail[-1][:160]}" if tail else ""), file=sys.stderr)
        return 1
    print(f"audio: {out} ({os.path.getsize(out)} bytes)")
    return 0


def cmd_thumb(a):
    exe = ytdlp()
    if not exe:
        return 2
    out = a.out or f"{a.video}.jpg"
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    p = run([exe, "--skip-download", "--write-thumbnail", "--convert-thumbnails", "jpg",
             "--no-warnings", "-o", out.rsplit(".", 1)[0] + ".%(ext)s"]
            + cookie_args() + [f"https://www.youtube.com/watch?v={a.video}"])
    js = [f for f in os.listdir(os.path.dirname(out) or ".")
          if f.startswith(os.path.basename(out).rsplit(".", 1)[0]) and f.endswith(".jpg")]
    if not js:
        print(f"error: no thumbnail ({p.stderr.strip()[-200:]})", file=sys.stderr)
        return 1
    print(f"wrote {os.path.join(os.path.dirname(out) or '.', js[0])}")
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="transcripts, metadata, heatmaps, comments, and thumbnails")
    sub = ap.add_subparsers(dest="cmd", required=True)

    m = sub.add_parser("meta")
    m.add_argument("--video", required=True)
    m.add_argument("--client", default=None)
    m.add_argument("--out", default=None)

    s = sub.add_parser("subs")
    s.add_argument("--video", required=True)
    s.add_argument("--lang", default=None)
    s.add_argument("--client", default=None, help="force one player client")
    s.add_argument("--title", default=None)
    s.add_argument("--out", default=None)

    hm = sub.add_parser("heatmap")
    hm.add_argument("--video", required=True)
    hm.add_argument("--client", default=None)
    hm.add_argument("--out", default=None)

    cm = sub.add_parser("comments")
    cm.add_argument("--video", required=True)
    cm.add_argument("--client", default=None)
    cm.add_argument("--limit", type=int, default=40)
    cm.add_argument("--out", default=None)

    t = sub.add_parser("thumb")
    t.add_argument("--video", required=True)
    t.add_argument("--out", default=None)

    au = sub.add_parser("audio")
    au.add_argument("--video", required=True)
    au.add_argument("--client", default=None, help="force one player client")
    au.add_argument("--out", default=None, help="output audio path (.m4a)")

    a = ap.parse_args(argv)
    return {
        "meta": cmd_meta,
        "subs": cmd_subs,
        "heatmap": cmd_heatmap,
        "comments": cmd_comments,
        "thumb": cmd_thumb,
        "audio": cmd_audio,
    }[a.cmd](a)


if __name__ == "__main__":
    sys.exit(main())
