#!/usr/bin/env python3
"""
transcript.py — get a competitor's transcript reliably from any runner.

Routes tried in order (stopping at first clean >=5-line hit unless --probe):
  1. bridge                  SovereignBridge Web App / Supabase edge proxy
                             (SOVEREIGN_BRIDGE_URL or sovereign/bridge/bridge-url.txt + SOVEREIGN_BRIDGE_KEY)
  2. youtube-transcript-api  timedtext endpoint, multilingual
  3. Invidious instances     community mirrors
  4. Piped instances         mirror subtitle API
  5. youtubetranscript.com   plain XML/HTML transcript service
  6. tactiq / notegpt / kome / y2t  hosted web extractors
  7. proxy                   direct watch page json3 (fixed tStartMs ms->s)

Optional final fallback:
  --asr   download audio via fetch.py + transcribe with llm.transcribe_audio (Groq Whisper)

Also supports manual paste:
  --from-text FILE   parse '0:05 sentence' lines copied out of YouTube app

    python3 sovereign/transcript.py --video ID --langs en,hi,ur,es --asr

Exit: 0 got a transcript · 1 every route refused · 2 bad input.
"""

import argparse
import html as _html
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

TIMEOUT = 25
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/126.0 Safari/537.36")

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
    if isinstance(e, urllib.error.HTTPError):
        return f"HTTP {e.code}"
    return type(e).__name__


def get(url, as_json=False, headers=None, data=None, timeout=TIMEOUT):
    h = {"User-Agent": UA}
    if headers:
        h.update(headers)
    body = None
    if data is not None:
        body = json.dumps(data).encode("utf-8")
        h.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(url, headers=h, data=body)
    with opener().open(req, timeout=timeout) as r:
        raw = r.read().decode("utf-8", "replace")
    return json.loads(raw) if as_json else raw


def parse_langs(raw):
    items = [x.strip() for x in (raw or "en,en-US,en-GB").split(",") if x.strip()]
    return items or ["en", "en-US", "en-GB"]


def _pick_track(tracks, langs, key="language_code"):
    for lang in langs:
        prefix = lang.split("-")[0].lower()
        for t in tracks:
            code = str(t.get(key) or "").lower()
            if code == lang.lower() or code.startswith(prefix):
                return t
    return tracks[0] if tracks else None


def discover_invidious():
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
                t = _html.unescape(TAG.sub("", " ".join(cur))).strip()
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
        t = _html.unescape(TAG.sub("", " ".join(cur))).strip()
        if t:
            lines.append({"t": round(cur_t, 2), "text": t})
    return lines


def parse_json3_events(data):
    """Parse YouTube fmt=json3 caption payloads cleanly (tStartMs in ms -> s)."""
    lines = []
    for ev in (data or {}).get("events", []):
        segs = ev.get("segs") or []
        text = _html.unescape(TAG.sub("", "".join(sg.get("utf8", "") for sg in segs))).strip()
        text = re.sub(r"\s+", " ", text)
        if not text:
            continue
        if "tStartMs" in ev:
            t_s = round(float(ev["tStartMs"]) / 1000.0, 2)
        elif "start" in ev:
            t_s = round(float(ev["start"]), 2)
        else:
            continue
        lines.append({"t": t_s, "text": text})
    seen, clean = set(), []
    for ln in lines:
        k = re.sub(r"\W+", "", ln["text"].lower())[:40]
        if k and k not in seen:
            seen.add(k)
            clean.append(ln)
    return clean


# ------------------------------------------------------------------- routes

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


def build_bridge_request_url(vid, base_url, bridge_key="", lang=""):
    sep = "&" if "?" in base_url else "?"
    url = f"{base_url}{sep}action=captions&video={urllib.parse.quote(vid)}"
    if lang:
        url += f"&lang={urllib.parse.quote(lang)}"
    if bridge_key and "key=" not in base_url:
        url += f"&key={urllib.parse.quote(bridge_key)}"
    return url


def via_bridge(vid, langs=None):
    """Owner's own bridge (Supabase edge proxy or Apps Script Web App)."""
    base, key = _bridge_url_and_key()
    if not base:
        return None, "bridge — SOVEREIGN_BRIDGE_URL not set and no bridge/bridge-url.txt"
    langs = langs or ["en"]
    headers = {"Accept": "application/json"}
    if key:
        headers["x-bridge-key"] = key
    for lang in langs[:2]:
        try:
            req_url = build_bridge_request_url(vid, base, key, lang=lang)
            data = get(req_url, as_json=True, headers=headers, timeout=35)
            lines = [
                {"t": round(float(ln["t"]), 2), "text": str(ln["text"]).strip()}
                for ln in (data.get("lines") or [])
                if isinstance(ln, dict) and ln.get("text")
            ]
            if lines:
                return lines, f"bridge:{data.get('source') or 'unknown'}"
            err_msg = data.get("error") or data.get("source") or "no lines"
        except Exception as e:  # noqa: BLE001
            err_msg = _err(e)
    return None, f"bridge — empty ({err_msg})"


def via_ytapi(vid, langs=None):
    from youtube_transcript_api import YouTubeTranscriptApi  # noqa: PLC0415
    langs = langs or ["en", "en-US", "en-GB"]
    api = YouTubeTranscriptApi()
    fetched = api.fetch(vid, languages=langs)
    lines = [{"t": round(s.start, 2), "text": _html.unescape(TAG.sub("", s.text)).strip()}
             for s in fetched if s.text.strip()]
    return lines, "youtube-transcript-api"


def via_invidious(vid, langs=None):
    langs = langs or ["en"]
    errs = []
    for inst in (discover_invidious() or INVIDIOUS):
        try:
            caps = get(f"{inst}/api/v1/captions/{vid}", as_json=True)
            if not caps:
                errs.append(f"{inst}: no captions")
                continue
            pick = _pick_track(caps, langs, key="language_code")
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


def via_piped(vid, langs=None):
    langs = langs or ["en"]
    errs = []
    for inst in (discover_piped() or PIPED):
        try:
            data = get(f"{inst}/streams/{vid}", as_json=True)
            subs = data.get("subtitles") or []
            pick = _pick_track(subs, langs, key="code")
            if not pick:
                errs.append(f"{inst}: no subtitles")
                continue
            lines = parse_vtt(get(pick["url"]))
            if lines:
                return lines, f"piped:{inst}"
            errs.append(f"{inst}: empty vtt")
        except Exception as e:  # noqa: BLE001
            errs.append(f"{inst}: {type(e).__name__}")
    return None, "piped — " + "; ".join(errs[:6])


def via_ytt(vid, langs=None):
    try:
        xml = get(f"https://youtubetranscript.com/?server_vid2={vid}")
        lines = [
            {"t": round(float(t), 2),
             "text": _html.unescape(TAG.sub("", re.sub(r"\s+", " ", txt))).strip()}
            for t, txt in XML_TEXT.findall(xml)
        ]
        lines = [ln for ln in lines if ln["text"]]
        if lines:
            return lines, "youtubetranscript.com"
        return None, "youtubetranscript.com — empty"
    except Exception as e:  # noqa: BLE001
        return None, f"youtubetranscript.com — {_err(e)}"


def via_tactiq(vid, langs=None):
    lang = (langs or ["en"])[0].split("-")[0]
    try:
        data = get(
            "https://tactiq-apps-prod.tactiq.io/transcript",
            as_json=True,
            headers={"Origin": "https://tactiq.io", "Referer": "https://tactiq.io/"},
            data={"videoUrl": f"https://www.youtube.com/watch?v={vid}", "langCode": lang},
        )
        caps = data.get("captions") or []
        lines = [
            {"t": round(float(c.get("start", 0)), 2),
             "text": _html.unescape(TAG.sub("", str(c.get("text", "")))).strip()}
            for c in caps
        ]
        lines = [ln for ln in lines if ln["text"]]
        return (lines, "tactiq") if lines else (None, "tactiq — no captions in reply")
    except Exception as e:  # noqa: BLE001
        return None, f"tactiq — {_err(e)}"


def via_notegpt(vid, langs=None):
    try:
        data = get(
            f"https://notegpt.io/api/v2/video-transcript?platform=youtube&video_id={vid}",
            as_json=True,
        )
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
        lines = [ln for ln in lines if ln["text"]]
        return (lines, "notegpt") if lines else (None, "notegpt — no captions in reply")
    except Exception as e:  # noqa: BLE001
        return None, f"notegpt — {_err(e)}"


def via_kome(vid, langs=None):
    try:
        data = get(
            "https://api.kome.ai/api/tools/youtube-transcripts",
            as_json=True,
            headers={"Origin": "https://kome.ai", "Referer": "https://kome.ai/"},
            data={"video_id": vid, "format": True},
        )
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


def via_y2t(vid, langs=None):
    try:
        html = get(f"https://youtubetotranscript.com/transcript?v={vid}")
        spans = re.findall(r'data-start="([\d.]+)"[^>]*>(.*?)</span>', html, re.S)
        lines = [
            {"t": round(float(t), 2),
             "text": _html.unescape(TAG.sub("", re.sub(r"\s+", " ", b))).strip()}
            for t, b in spans
        ]
        lines = [ln for ln in lines if ln["text"]]
        if lines:
            return lines, "youtubetotranscript.com"
        return None, "youtubetotranscript.com — page had no segments"
    except Exception as e:  # noqa: BLE001
        return None, f"youtubetotranscript.com — {_err(e)}"


PROXY_SOURCES = [
    "https://api.proxyscrape.com/v4/free-proxy-list/get?request=display_proxies&protocol=http&proxy_format=ipport&format=text",
    "https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/http.txt",
    "https://raw.githubusercontent.com/monosans/proxy-list/main/proxies/http.txt",
]


def fetch_proxies(limit=25):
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
        with open(PROXY_MEMO, "w", encoding="utf-8") as fh:
            json.dump({"proxy": hostport, "at": now()}, fh)
    except Exception:  # noqa: BLE001
        pass


def remembered_proxy():
    try:
        with open(PROXY_MEMO, encoding="utf-8") as fh:
            return json.load(fh).get("proxy")
    except Exception:  # noqa: BLE001
        return None


CAPTRACKS_KEY = '"captionTracks":'


def _proxy_watch(vid, hostport, langs=None, timeout=8):
    """Fetch watch page and json3 captions through one proxy."""
    langs = langs or ["en"]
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
    tracks, _end = json.JSONDecoder().raw_decode(html[idx + len(CAPTRACKS_KEY):])
    if not tracks:
        raise ValueError("empty captionTracks")
    track = _pick_track(tracks, langs, key="languageCode")
    url = track["baseUrl"] + "&fmt=json3"
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with op.open(req, timeout=timeout) as r:
        data = json.loads(r.read().decode("utf-8", "replace"))
    return parse_json3_events(data)


def via_proxy(vid, langs=None):
    tried = 0
    memo = remembered_proxy()
    pool = ([memo] if memo else []) + fetch_proxies(25)
    if not pool:
        return None, "proxy — could not pull proxy lists"
    for hp in pool[:20]:
        tried += 1
        try:
            lines = _proxy_watch(vid, hp, langs=langs, timeout=8)
            if len(lines) >= 5:
                remember_proxy(hp)
                return lines, f"proxy:{hp}"
        except Exception:  # noqa: BLE001
            continue
    return None, f"proxy — {tried}/{min(len(pool), 20)} tried, none returned captions"


def via_asr_groq(vid, langs=None):
    """Download audio via fetch.py and transcribe via Groq Whisper (llm.py)."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import llm  # noqa: PLC0415

    if not os.environ.get("GROQ_API_KEY"):
        return None, "asr — GROQ_API_KEY not set"
    if not shutil.which("yt-dlp"):
        return None, "asr — yt-dlp missing"
    with tempfile.TemporaryDirectory(prefix="sov-asr-") as tmp:
        audio_path = os.path.join(tmp, f"{vid}.m4a")
        fetch_py = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fetch.py")
        p = subprocess.run(
            [sys.executable, fetch_py, "audio", "--video", vid, "--out", audio_path],
            capture_output=True, text=True, timeout=240,
        )
        if p.returncode != 0 or not os.path.exists(audio_path):
            return None, "asr — audio download blocked"
        if os.path.getsize(audio_path) > 24 * 1024 * 1024:
            return None, "asr — audio exceeds Groq 25MB free limit"
        lang_hint = (langs[0].split("-")[0] if langs else "") or ""
        try:
            lines, meta, err = llm.transcribe_audio(audio_path, language=lang_hint or None)
        except Exception as e:  # noqa: BLE001
            return None, f"asr — Groq Whisper failed ({type(e).__name__})"
        if lines:
            return lines, f"asr:{(meta or {}).get('provider', 'groq')}/{(meta or {}).get('model', 'whisper')}"
        return None, f"asr — {err or 'Whisper returned empty transcript'}"


ROUTES = [
    ("bridge", via_bridge),
    ("proxy", via_proxy),
    ("tactiq", via_tactiq),
    ("notegpt", via_notegpt),
    ("kome", via_kome),
    ("y2t", via_y2t),
    ("youtube-transcript-api", via_ytapi),
    ("invidious", via_invidious),
    ("piped", via_piped),
    ("youtubetranscript.com", via_ytt),
]


def parse_pasted(text):
    """Parse transcript copied out of the YouTube app ('0:05 sentence' lines)."""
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
    ap = argparse.ArgumentParser(description="transcripts across bridge, caption mirrors, proxies, and ASR")
    ap.add_argument("--video", required=True)
    ap.add_argument("--langs", default="en,en-US,en-GB", help="Comma-separated caption language preferences")
    ap.add_argument("--asr", action="store_true", help="Enable Groq Whisper ASR fallback if caption routes fail")
    ap.add_argument("--out", default=None)
    ap.add_argument("--probe", action="store_true", help="try every route, report all")
    ap.add_argument("--lib-once", action="store_true", help="internal: single youtube-transcript-api check")
    ap.add_argument("--from-text", default=None, help="transcript copied from the YouTube app (timestamps)")
    a = ap.parse_args(argv)
    if not a.video.strip():
        print("error: empty video id", file=sys.stderr)
        return 2

    langs = parse_langs(a.langs)

    if a.lib_once:
        try:
            lines, detail = via_ytapi(a.video, langs=langs)
        except Exception as e:  # noqa: BLE001
            print(json.dumps({"ok": False, "detail": _err(e)}))
            return 1
        print(json.dumps({"ok": True, "detail": detail, "lines": lines}))
        return 0

    if a.from_text:
        try:
            with open(a.from_text, encoding="utf-8") as fh:
                raw = fh.read()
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
            with open(a.out, "w", encoding="utf-8") as fh:
                fh.write(out)
            print(f"wrote {a.out} · {len(lines)} lines")
        else:
            print(out)
        return 0

    routes = list(ROUTES)
    if a.asr:
        routes.append(("asr-groq-whisper", via_asr_groq))

    attempts, winner, lines = [], None, None
    for name, fn in routes:
        try:
            got, detail = fn(a.video, langs=langs)
        except ImportError:
            attempts.append({"route": name, "ok": False, "detail": "not installed"})
            continue
        except Exception as e:  # noqa: BLE001
            got, detail = None, f"{type(e).__name__}: {e}"
        ok = bool(got and len(got) >= 5)
        attempts.append({"route": name, "ok": ok, "detail": detail, "lines": len(got or [])})
        print(f"  {'OK  ' if ok else 'fail'} {name:<22} {detail[:90]}", file=sys.stderr)
        if ok:
            winner, lines = detail, got
            break
        if a.probe:
            continue

    if not lines:
        print(json.dumps({"video": a.video, "ok": False, "attempts": attempts,
                          "checked_at": now()}, indent=1))
        return 1

    payload = {
        "id": a.video, "title": "", "duration_s": round(lines[-1]["t"], 1),
        "lines": lines, "source": winner, "fetched_at": now(), "attempts": attempts,
    }
    text = json.dumps(payload, indent=1, ensure_ascii=False)
    if a.out:
        os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
        with open(a.out, "w", encoding="utf-8") as fh:
            fh.write(text)
        print(f"wrote {a.out} · {len(lines)} lines · via {winner}")
    else:
        print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
