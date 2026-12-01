#!/usr/bin/env python3
"""
transcript.py — get a competitor's transcript with no key and no cookies.

YouTube refuses yt-dlp from a datacenter IP, and a phone cannot export cookies.
So this tries four independent routes and keeps the first one that returns real
sentences. Every attempt is recorded, including the failures, so we always know
which door opened and which stayed shut.

  1. youtube-transcript-api   timedtext endpoint, no key
  2. Invidious instances      community mirrors that serve captions openly
  3. Piped instances          another mirror network with a subtitle API
  4. youtubetranscript.com    a plain transcript service

    python3 sovereign/transcript.py --video ID
    python3 sovereign/transcript.py --video ID --out sovereign/data/transcripts/ID.json
    python3 sovereign/transcript.py --video ID --probe      # report only

Output is teardown.py's format, so the next step is teardown, not cleanup.
Exit: 0 got a transcript · 1 every route refused (report says why) · 2 bad input.
"""

import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone

TIMEOUT = 25
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")

INVIDIOUS = [
    "https://inv.nadeko.net", "https://yewtu.be", "https://invidious.nerdvpn.de",
    "https://iv.melmac.space", "https://invidious.jing.rocks", "https://inv.tux.pizza",
    "https://invidious.privacyredirect.com", "https://vid.priv.au",
]
PIPED = [
    "https://pipedapi.kavin.rocks", "https://pipedapi.adminforge.de",
    "https://api.piped.yt", "https://pipedapi.reallyaweso.me",
]

VTT_TS = re.compile(r"(\d{2}):(\d{2}):(\d{2})[.,](\d{3})\s*-->")
TAG = re.compile(r"<[^>]+>")
XML_TEXT = re.compile(r'<text start="([\d.]+)"[^>]*>(.*?)</text>', re.S)


def now():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def opener():
    proxy = os.environ.get("SOVEREIGN_PROXY")
    if proxy:
        return urllib.request.build_opener(
            urllib.request.ProxyHandler({"http": proxy, "https": proxy}))
    return urllib.request.build_opener()


def get(url, as_json=False):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with opener().open(req, timeout=TIMEOUT) as r:
        body = r.read().decode("utf-8", "replace")
    return json.loads(body) if as_json else body


def parse_vtt(text):
    lines, seen, cur_t, cur = [], set(), None, []
    for line in text.splitlines():
        m = VTT_TS.search(line)
        if m:
            if cur_t is not None and cur:
                t = TAG.sub("", " ".join(cur)).strip()
                k = re.sub(r"\W+", "", t.lower())
                if t and k not in seen:
                    seen.add(k)
                    lines.append({"t": round(cur_t, 2), "text": t})
            h, mi, s, ms = m.groups()
            cur_t = int(h) * 3600 + int(mi) * 60 + int(s) + int(ms) / 1000
            cur = []
        elif line.strip() and not line.startswith(("WEBVTT", "Kind:", "Language:")):
            cur.append(line.strip())
    if cur_t is not None and cur:
        t = TAG.sub("", " ".join(cur)).strip()
        if t:
            lines.append({"t": round(cur_t, 2), "text": t})
    return lines


# ------------------------------------------------------------------- routes

def via_ytapi(vid):
    from youtube_transcript_api import YouTubeTranscriptApi  # noqa: PLC0415
    api = YouTubeTranscriptApi()
    fetched = api.fetch(vid, languages=["en", "en-US", "en-GB"])
    lines = [{"t": round(s.start, 2), "text": TAG.sub("", s.text).strip()}
             for s in fetched if s.text.strip()]
    return lines, "youtube-transcript-api"


def via_invidious(vid):
    errs = []
    for inst in INVIDIOUS:
        try:
            caps = get(f"{inst}/api/v1/captions/{vid}", as_json=True)
            if not caps:
                errs.append(f"{inst}: no captions")
                continue
            pick = next((c for c in caps if str(c.get("language_code", "")).startswith("en")), caps[0])
            url = pick["url"]
            if url.startswith("/"):
                url = inst + url
            lines = parse_vtt(get(url))
            if lines:
                return lines, f"invidious:{inst}"
            errs.append(f"{inst}: empty vtt")
        except Exception as e:  # noqa: BLE001
            errs.append(f"{inst}: {type(e).__name__}")
    return None, "invidious — " + "; ".join(errs[:6])


def via_piped(vid):
    errs = []
    for inst in PIPED:
        try:
            data = get(f"{inst}/streams/{vid}", as_json=True)
            subs = data.get("subtitles") or []
            en = [s for s in subs if str(s.get("code", "")).startswith("en")] or subs
            if not en:
                errs.append(f"{inst}: no subtitles")
                continue
            lines = parse_vtt(get(en[0]["url"]))
            if lines:
                return lines, f"piped:{inst}"
            errs.append(f"{inst}: empty vtt")
        except Exception as e:  # noqa: BLE001
            errs.append(f"{inst}: {type(e).__name__}")
    return None, "piped — " + "; ".join(errs[:6])


def via_ytt(vid):
    try:
        xml = get(f"https://youtubetranscript.com/?server_vid2={vid}")
        lines = [{"t": round(float(t), 2), "text": TAG.sub("", re.sub(r"\s+", " ", txt)).strip()}
                 for t, txt in XML_TEXT.findall(xml)]
        lines = [l for l in lines if l["text"]]
        if lines:
            return lines, "youtubetranscript.com"
        return None, "youtubetranscript.com — empty"
    except Exception as e:  # noqa: BLE001
        return None, f"youtubetranscript.com — {type(e).__name__}"


ROUTES = [("youtube-transcript-api", via_ytapi), ("invidious", via_invidious),
          ("piped", via_piped), ("youtubetranscript", via_ytt)]

STAMP = re.compile(r"^\s*(\d{1,2}:)?\d{1,2}:\d{2}\s+")


def parse_pasted(text):
    """A transcript copied out of the YouTube app: '0:02 sentence' per line.

    The stamp is the only timing we accept. If a line has none it inherits the
    previous one rather than being given a made-up number."""
    lines, t = [], 0.0
    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        m = re.match(r"^\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\s+(.*)$", line)
        if m:
            h = int(m.group(1)) if m.group(1) else 0
            t = h * 3600 + int(m.group(2)) * 60 + int(m.group(3))
            body = m.group(4)
        else:
            m2 = re.match(r"^\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$", line)
            if m2:
                continue
            body = line
        body = TAG.sub("", body).strip()
        if body:
            lines.append({"t": round(t, 2), "text": body})
    return lines


def main(argv=None):
    ap = argparse.ArgumentParser(description="transcripts with no key and no cookies")
    ap.add_argument("--video", required=True)
    ap.add_argument("--out", default=None)
    ap.add_argument("--probe", action="store_true", help="try every route, report all")
    ap.add_argument("--from-text", default=None,
                    help="a transcript copied out of the YouTube app (timestamps)")
    a = ap.parse_args(argv)
    if not a.video.strip():
        print("error: empty video id", file=sys.stderr)
        return 2

    if a.from_text:
        try:
            raw = open(a.from_text, encoding="utf-8").read()
        except Exception as e:  # noqa: BLE001
            print(f"error: cannot read {a.from_text}: {e}", file=sys.stderr)
            return 2
        lines = parse_pasted(raw)
        if len(lines) < 3:
            print("error: fewer than 3 timed lines — the paste needs '0:05 sentence' lines",
                  file=sys.stderr)
            return 2
        payload = {"id": a.video, "title": "", "duration_s": round(lines[-1]["t"], 1),
                   "lines": lines, "source": "pasted from the YouTube app",
                   "fetched_at": now(), "attempts": []}
        out = json.dumps(payload, indent=1, ensure_ascii=False)
        if a.out:
            os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
            open(a.out, "w", encoding="utf-8").write(out)
            print(f"wrote {a.out} · {len(lines)} lines")
        else:
            print(out)
        return 0

    attempts, winner, lines = [], None, None
    for name, fn in ROUTES:
        try:
            got, detail = fn(a.video)
        except ImportError:
            attempts.append({"route": name, "ok": False, "detail": "not installed"})
            continue
        except Exception as e:  # noqa: BLE001
            got, detail = None, f"{type(e).__name__}: {e}"
        ok = bool(got and len(got) >= 5)
        attempts.append({"route": name, "ok": ok, "detail": detail if not ok else detail,
                         "lines": len(got or [])})
        print(f"  {'OK  ' if ok else 'fail'} {name:<22} {(detail if not ok else detail)[:90]}",
              file=sys.stderr)
        if ok:
            winner, lines = detail, got
            break
        if a.probe:
            continue

    if not lines:
        print(json.dumps({"video": a.video, "ok": False, "attempts": attempts,
                          "checked_at": now()}, indent=1))
        return 1

    payload = {"id": a.video, "title": "", "duration_s": round(lines[-1]["t"], 1),
               "lines": lines, "source": winner, "fetched_at": now(),
               "attempts": attempts}
    text = json.dumps(payload, indent=1, ensure_ascii=False)
    if a.out:
        os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
        open(a.out, "w", encoding="utf-8").write(text)
        print(f"wrote {a.out} · {len(lines)} lines · via {winner}")
    else:
        print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
