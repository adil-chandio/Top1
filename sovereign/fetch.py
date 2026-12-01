#!/usr/bin/env python3
"""
fetch.py — pull a competitor's transcript and thumbnail with no API key.

yt-dlp reads the auto-captions YouTube already publishes. No key, no quota, no
download of the video itself. The output feeds teardown.py directly, so S2 and
S4 stop being a manual step.

    python3 sovereign/fetch.py meta  --video ID
    python3 sovereign/fetch.py subs  --video ID --out out/ID.transcript.json
    python3 sovereign/fetch.py thumb --video ID --out out/ID.jpg

Requires yt-dlp on PATH (pip install yt-dlp). If it is missing this exits 2 and
says so — it never fabricates a transcript.

Exit: 0 ok · 1 nothing found (no captions on that video) · 2 tooling missing.
"""

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

# YouTube refuses the default player client from datacenter IPs ("sign in to
# confirm you're not a bot"). These clients answer far more often; we try them in
# order and record which one worked, so the fact is in the artifact.
CLIENTS = ["android", "tv_embedded", "tv", "android_vr", "web_embedded",
           "ios", "web_safari", "mweb", "android_testsuite", "web"]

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


def run(args, timeout=180):
    return subprocess.run(args, capture_output=True, text=True, timeout=timeout)


def ts_to_s(h, m, s, ms):
    return int(h) * 3600 + int(m) * 60 + int(s) + int(ms) / 1000.0


def parse_vtt(path):
    """VTT -> [{t, text}] in teardown.py's format. Cue text is de-duplicated
    because auto-captions repeat the previous line to fake a rolling display."""
    lines, seen = [], set()
    raw = open(path, encoding="utf-8", errors="replace").read().splitlines()
    current, collecting = None, False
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
        if text and key not in seen:
            lines.append({"t": round(current_t, 2), "text": text})
    return lines


def cmd_meta(a):
    exe = ytdlp()
    if not exe:
        return 2
    # meta needs the same player-client rotation as subs: the web client gets
    # "Sign in to confirm you're not a bot" from datacenter IPs.
    clients = [a.client] if getattr(a, "client", None) else CLIENTS
    p = run([exe, "--skip-download", "--dump-single-json", "--no-warnings"]
            + cookie_args() + [f"https://www.youtube.com/watch?v={a.video}"])
    if p.returncode != 0:
        for client in clients:
            p = run([exe, "--skip-download", "--dump-single-json", "--no-warnings",
                     "--extractor-args", f"youtube:player_client={client}"]
                    + cookie_args() + [f"https://www.youtube.com/watch?v={a.video}"])
            if p.returncode == 0:
                break
    if p.returncode != 0:
        print(f"error: yt-dlp failed: {p.stderr.strip()[-300:]}", file=sys.stderr)
        return 1
    d = json.loads(p.stdout)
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
        "source": "yt-dlp",
    }
    print(json.dumps(out, indent=1, ensure_ascii=False))
    return 0


def subs_once(exe, video, langs, tmp, client):
    """One attempt with a specific player client. Returns the yt-dlp result."""
    args = [exe, "--skip-download", "--write-auto-subs", "--write-subs",
            "--sub-langs", langs, "--sub-format", "vtt", "--no-warnings",
            "-o", os.path.join(tmp, "%(id)s.%(ext)s")] + cookie_args()
    if client:
        args += ["--extractor-args", f"youtube:player_client={client}"]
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
        tail = (p.stderr or "").strip().splitlines()
        print(f"nothing found: no captions for {a.video} after {len(clients)} clients"
              + (f" — {tail[-1][:160]}" if tail else ""), file=sys.stderr)
        return 1
    vtts.sort(key=len)          # shortest name = least locale suffix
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
        open(a.out, "w", encoding="utf-8").write(text)
        print(f"wrote {a.out} · {len(lines)} lines · last cue {payload['duration_s']}s")
    else:
        print(text)
    return 0


def cmd_audio(a):
    """Download the audio track only — the input the whisper fallback needs.

    Same player-client rotation as subs; the web client bot-walls datacenter IPs.
    """
    exe = ytdlp()
    if not exe:
        return 2
    tmp = tempfile.mkdtemp(prefix="sov-audio-")
    out = a.out or os.path.join(tmp, f"{a.video}.m4a")
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    clients = [a.client] if a.client else CLIENTS
    base = [exe, "--no-warnings", "-f", "bestaudio[ext=m4a]/bestaudio",
            "-o", out] + cookie_args()
    p = run(base + [f"https://www.youtube.com/watch?v={a.video}"], timeout=600)
    if not os.path.exists(out):
        for client in clients:
            p = run(base + ["--extractor-args", f"youtube:player_client={client}",
                            f"https://www.youtube.com/watch?v={a.video}"],
                    timeout=600)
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
    ap = argparse.ArgumentParser(description="transcripts and thumbnails, no API key")
    sub = ap.add_subparsers(dest="cmd", required=True)

    m = sub.add_parser("meta")
    m.add_argument("--video", required=True)

    s = sub.add_parser("subs")
    s.add_argument("--video", required=True)
    s.add_argument("--lang", default=None)
    s.add_argument("--client", default=None, help="force one player client")
    s.add_argument("--title", default=None)
    s.add_argument("--out", default=None)

    t = sub.add_parser("thumb")
    t.add_argument("--video", required=True)
    t.add_argument("--out", default=None)

    au = sub.add_parser("audio")
    au.add_argument("--video", required=True)
    au.add_argument("--client", default=None, help="force one player client")
    au.add_argument("--out", default=None, help="output audio path (.m4a)")

    a = ap.parse_args(argv)
    return {"meta": cmd_meta, "subs": cmd_subs, "thumb": cmd_thumb,
            "audio": cmd_audio}[a.cmd](a)


if __name__ == "__main__":
    sys.exit(main())
