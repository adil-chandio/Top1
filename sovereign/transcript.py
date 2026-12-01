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
import subprocess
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


def _err(e):
    import urllib.error as _u
    if isinstance(e, _u.HTTPError):
        return f"HTTP {e.code}"
    return type(e).__name__


def get(url, as_json=False, headers=None, data=None):
    h = {"User-Agent": UA}
    if headers:
        h.update(headers)
    body = None
    if data is not None:
        body = json.dumps(data).encode()
        h.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(url, headers=h, data=body)
    with opener().open(req, timeout=TIMEOUT) as r:
        raw = r.read().decode("utf-8", "replace")
    return json.loads(raw) if as_json else raw


def discover_invidious():
    """The hardcoded list rots. Ask the project which instances are alive today."""
    try:
        rows = get("https://api.invidious.io/instances.json?sort_by=health", as_json=True)
        out = []
        for _name, meta in rows:
            if meta.get("type") == "https" and meta.get("api") is not None:
                uri = (meta.get("uri") or "").rstrip("/")
                if uri and not meta.get("monitor", {}).get("down"):
                    out.append(uri)
        return out[:10]
    except Exception:  # noqa: BLE001
        return []


def discover_piped():
    try:
        rows = get("https://piped-instances.kavin.rocks/", as_json=True)
        return [r["api_url"].rstrip("/") for r in rows if r.get("api_url")][:8]
    except Exception:  # noqa: BLE001
        return []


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
    for inst in (discover_invidious() or INVIDIOUS):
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
    for inst in (discover_piped() or PIPED):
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


def via_tactiq(vid):
    """Tactiq renders the transcript on their own servers, so their IP is the one
    YouTube sees. Free, no key, no account."""
    try:
        data = get("https://tactiq-apps-prod.tactiq.io/transcript", as_json=True,
                   headers={"Origin": "https://tactiq.io",
                            "Referer": "https://tactiq.io/"},
                   data={"videoUrl": f"https://www.youtube.com/watch?v={vid}",
                         "langCode": "en"})
        caps = data.get("captions") or []
        lines = [{"t": round(float(c.get("start", 0)), 2),
                  "text": TAG.sub("", str(c.get("text", ""))).strip()} for c in caps]
        lines = [l for l in lines if l["text"]]
        return (lines, "tactiq") if lines else (None, "tactiq — no captions in reply")
    except Exception as e:  # noqa: BLE001
        return None, f"tactiq — {_err(e)}"


def via_notegpt(vid):
    try:
        data = get(f"https://notegpt.io/api/v2/video-transcript?platform=youtube&video_id={vid}",
                   as_json=True)
        blob = data.get("data") or {}
        caps = blob.get("transcripts") or blob.get("transcript") or []
        if isinstance(caps, dict):
            caps = caps.get("transcripts") or []
        lines = []
        for c in caps:
            if isinstance(c, dict):
                t = c.get("start") or c.get("start_time") or 0
                txt = c.get("text") or c.get("content") or ""
                lines.append({"t": round(float(t), 2), "text": str(txt).strip()})
        lines = [l for l in lines if l["text"]]
        return (lines, "notegpt") if lines else (None, "notegpt — no captions in reply")
    except Exception as e:  # noqa: BLE001
        return None, f"notegpt — {_err(e)}"


def via_kome(vid):
    try:
        data = get("https://api.kome.ai/api/tools/youtube-transcripts", as_json=True,
                   headers={"Origin": "https://kome.ai", "Referer": "https://kome.ai/"},
                   data={"video_id": vid, "format": True})
        text = data.get("transcript") or ""
        lines = []
        for row in str(text).splitlines():
            m = re.match(r"^\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\s+(.*)$", row)
            if m:
                h = int(m.group(1) or 0)
                t = h * 3600 + int(m.group(2)) * 60 + int(m.group(3))
                body = TAG.sub("", m.group(4)).strip()
                if body:
                    lines.append({"t": round(t, 2), "text": body})
        return (lines, "kome.ai") if lines else (None, "kome.ai — no timed lines")
    except Exception as e:  # noqa: BLE001
        return None, f"kome.ai — {type(e).__name__}"


def via_y2t(vid):
    try:
        html = get(f"https://youtubetotranscript.com/transcript?v={vid}")
        spans = re.findall(r'data-start="([\d.]+)"[^>]*>(.*?)</span>', html, re.S)
        lines = [{"t": round(float(t), 2), "text": TAG.sub("", re.sub(r"\s+", " ", b)).strip()}
                 for t, b in spans]
        lines = [l for l in lines if l["text"]]
        if lines:
            return lines, "youtubetotranscript.com"
        plain = re.findall(r'<span[^>]*class="[^"]*transcript-segment[^"]*"[^>]*>(.*?)</span>', html, re.S)
        return None, "youtubetotranscript.com — page had no segments"
    except Exception as e:  # noqa: BLE001
        return None, f"youtubetotranscript.com — {_err(e)}"


PROXY_SOURCES = [
    "https://api.proxyscrape.com/v4/free-proxy-list/get?request=display_proxies&protocol=http&proxy_format=ipport&format=text",
    "https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/http.txt",
    "https://raw.githubusercontent.com/monosans/proxy-list/main/proxies/http.txt",
]


def fetch_proxies(limit=25):
    """Free proxy lists. Most are dead; the point is that some are not."""
    seen, out = set(), []
    for url in PROXY_SOURCES:
        try:
            text = get(url, headers={"Accept": "text/plain"})
        except Exception:  # noqa: BLE001
            continue
        for line in text.splitlines():
            line = line.strip()
            if not line or ":" not in line or line.startswith("#"):
                continue
            host, _, port = line.partition(":")
            port = port.split(":")[0].strip()
            if not port.isdigit():
                continue
            key = f"{host}:{port}"
            if key not in seen:
                seen.add(key)
                out.append(key)
            if len(out) >= limit:
                return out
    return out


PROXY_MEMO = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                          "data", "proxy-last.json")


def remember_proxy(hostport):
    try:
        os.makedirs(os.path.dirname(PROXY_MEMO), exist_ok=True)
        json.dump({"proxy": hostport, "at": now()}, open(PROXY_MEMO, "w"))
    except Exception:  # noqa: BLE001
        pass


def remembered_proxy():
    try:
        return json.load(open(PROXY_MEMO)).get("proxy")
    except Exception:  # noqa: BLE001
        return None


CAPTRACKS_KEY = '"captionTracks":'


def _proxy_watch(vid, hostport, timeout=8):
    """Fetch the watch page and the json3 captions ourselves, through one proxy.

    Doing it by hand instead of through the library means we own the timeout: a
    dead proxy costs 8 seconds, not a minute."""
    proxy = f"http://{hostport}"
    op = urllib.request.build_opener(
        urllib.request.ProxyHandler({"http": proxy, "https": proxy}))
    watch = urllib.request.Request(
        f"https://www.youtube.com/watch?v={vid}&hl=en&bpctr=9999999999",
        headers={"User-Agent": UA, "Accept-Language": "en-US,en;q=0.9",
                 "Cookie": "CONSENT=YES+cb.20210328-17-p0.en+FX+000; SOCS=CAI"})
    with op.open(watch, timeout=timeout) as r:
        html = r.read().decode("utf-8", "replace")
    idx = html.find(CAPTRACKS_KEY)
    if idx < 0:
        raise ValueError("no captionTracks")
    # a balanced decode, because a non-greedy regex stops at the first ']'
    # inside nested arrays and silently finds nothing
    tracks, _end = json.JSONDecoder().raw_decode(html[idx + len(CAPTRACKS_KEY):])
    if not tracks:
        raise ValueError("empty captionTracks")
    track = next((t for t in tracks if str(t.get("languageCode", "")).startswith("en")), tracks[0])
    url = track["baseUrl"] + "&fmt=json3"
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with op.open(req, timeout=timeout) as r:
        data = json.loads(r.read().decode("utf-8", "replace"))
    lines = []
    for ev in data.get("events", []):
        segs = ev.get("segs") or []
        text = TAG.sub("", "".join(sg.get("utf8", "") for sg in segs)).strip()
        if text and "start" in ev:
            lines.append({"t": round(float(ev["start"]), 2), "text": text.replace("\n", " ")})
    seen, clean = set(), []
    for l in lines:
        k = re.sub(r"\W+", "", l["text"].lower())[:40]
        if k not in seen:
            seen.add(k)
            clean.append(l)
    return clean


def lib_once(vid, proxy, timeout=12):
    """One library call inside a subprocess with the proxy in its environment.

    A subprocess is the only way to hold the proxy per attempt: the library reads
    the proxy from the process environment, so concurrency needs process
    isolation. It also means a hung request can be killed rather than waited on."""
    env = dict(os.environ)
    env["HTTP_PROXY"] = env["HTTPS_PROXY"] = f"http://{proxy}"
    env["PYTHONPATH"] = os.path.dirname(os.path.abspath(__file__))
    try:
        r = subprocess.run([sys.executable, os.path.abspath(__file__),
                            "--video", vid, "--lib-once"],
                           capture_output=True, text=True, timeout=timeout, env=env)
        if r.returncode != 0 or not r.stdout.strip():
            return None
        return json.loads(r.stdout).get("lines") or None
    except Exception:  # noqa: BLE001
        return None


def via_proxy(vid):
    """Try the remembered proxy first, then a pool, eight at a time."""
    from concurrent.futures import ThreadPoolExecutor, as_completed
    known = remembered_proxy()
    pool = ([known] if known else []) + [p for p in fetch_proxies(limit=20) if p != known]
    tried = 0
    with ThreadPoolExecutor(max_workers=8) as ex:
        futs = {ex.submit(lib_once, vid, hp): hp for hp in pool[:20]}
        try:
            for fu in as_completed(futs, timeout=120):
                tried += 1
                lines = fu.result()
                if lines and len(lines) >= 5:
                    remember_proxy(futs[fu])
                    return lines, f"proxy:{futs[fu]}"
        except Exception:  # noqa: BLE001
            pass
    return None, f"proxy — {tried}/{min(len(pool), 20)} tried, none returned captions"


def via_bridge(vid):
    """The owner's own bridge (Supabase edge fn or Google Apps Script).

    Its IP faces YouTube instead of ours — the one route the datacenter
    bot-wall cannot see. Activated by exporting SOVEREIGN_BRIDGE_URL
    (the full /exec or /functions URL including ?key=).
    """
    base = (os.environ.get("SOVEREIGN_BRIDGE_URL") or "").strip()
    if not base:
        cfg = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                           "bridge", "bridge-url.txt")
        try:
            with open(cfg) as fh:
                base = fh.read().strip()
        except OSError:
            base = ""
    if not base:
        return None, "bridge — SOVEREIGN_BRIDGE_URL not set and no bridge/bridge-url.txt"
    sep = "&" if "?" in base else "?"
    try:
        data = get(f"{base}{sep}action=captions&video={vid}", as_json=True)
        lines = [{"t": round(float(l["t"]), 2), "text": str(l["text"]).strip()}
                 for l in (data.get("lines") or []) if l.get("text")]
        if lines:
            return lines, f"bridge:{data.get('source') or 'unknown'}"
        return None, f"bridge — empty ({data.get('error') or data.get('source') or 'no lines'})"
    except Exception as e:  # noqa: BLE001
        return None, f"bridge — {_err(e)}"


ROUTES = [
    ("bridge", via_bridge),
    ("proxy", via_proxy),
    ("tactiq", via_tactiq),
    ("notegpt", via_notegpt),
    ("youtubetotranscript", via_y2t),
    ("kome", via_kome),
    ("youtube-transcript-api", via_ytapi),
    ("invidious", via_invidious),
    ("piped", via_piped),
    ("youtubetranscript", via_ytt),
]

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
    ap.add_argument("--lib-once", action="store_true",
                    help="internal: one library attempt using the proxy in the env")
    ap.add_argument("--from-text", default=None,
                    help="a transcript copied out of the YouTube app (timestamps)")
    a = ap.parse_args(argv)
    if not a.video.strip():
        print("error: empty video id", file=sys.stderr)
        return 2

    if a.lib_once:
        try:
            lines, detail = via_ytapi(a.video)
        except Exception as e:  # noqa: BLE001
            print(json.dumps({"ok": False, "detail": _err(e)}))
            return 1
        print(json.dumps({"ok": True, "detail": detail, "lines": lines}))
        return 0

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
