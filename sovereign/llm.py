#!/usr/bin/env python3
"""
llm.py — resilient multi-provider reasoning & transcription layer (no paid card required).

Automatically routes across configured free-tier OpenAI-compatible providers in
priority order, failing over cleanly on 429 rate limits or unavailable models:

  1. Custom override   SOVEREIGN_LLM_BASE + SOVEREIGN_LLM_TOKEN
  2. Google Gemini     GEMINI_API_KEY (or GOOGLE_API_KEY)
                       gemini-3.8-flash · gemini-4-hydrogen · gemini-3.5-flash-lite
  3. Groq              GROQ_API_KEY
                       openai/gpt-oss-120b · qwen/qwen3.8-27b · openai/gpt-oss-20b
                       + whisper-large-v3-turbo / whisper-large-v3 for audio ASR
  4. OpenRouter        OPENROUTER_API_KEY
                       openrouter/free

Never touches GITHUB_TOKEN silently, never uses dead GitHub Models by default,
and never invents an answer when no provider responds.

    python3 sovereign/llm.py probe
    python3 sovereign/llm.py chat --prompt "..." [--json-mode] [--image thumb.jpg]
    python3 sovereign/llm.py transcribe audio.mp3 [--lang en] [--json]

Exit: 0 ok · 1 all providers refused or none configured · 2 bad input.
"""

import argparse
import base64
import json
import mimetypes
import os
import re
import sys
import time
import urllib.error
import urllib.request
import uuid

TIMEOUT = 25
_DEAD_MODELS = set()
_GOOD_MODEL = {}

PROVIDERS = {
    "gemini": {
        "base": "https://generativelanguage.googleapis.com/v1beta/openai",
        "key_envs": ("GEMINI_API_KEY", "GOOGLE_API_KEY"),
        "model_env": "GEMINI_MODEL",
        "models": [
            "gemini-3.5-flash-lite",
            "gemini-3.8-flash",
            "gemini-3.6-flash",
            "gemini-4-hydrogen",
        ],
        "vision_models": {
            "gemini-3.5-flash-lite",
            "gemini-3.8-flash",
            "gemini-3.6-flash",
            "gemini-4-hydrogen",
        },
        "extra_headers": {},
    },
    "groq": {
        "base": "https://api.groq.com/openai/v1",
        "key_envs": ("GROQ_API_KEY",),
        "model_env": "GROQ_MODEL",
        "models": [
            "qwen/qwen3.8-27b",
            "openai/gpt-oss-120b",
            "openai/gpt-oss-20b",
        ],
        "vision_models": {
            "qwen/qwen3.8-27b",
        },
        "extra_headers": {},
    },
    "openrouter": {
        "base": "https://openrouter.ai/api/v1",
        "key_envs": ("OPENROUTER_API_KEY",),
        "model_env": "OPENROUTER_MODEL",
        "models": [
            "openrouter/free",
        ],
        "vision_models": set(),
        "extra_headers": {
            "HTTP-Referer": "https://github.com/adil-chandio/Top1",
            "X-Title": "SOVEREIGN Research Agent",
        },
    },
}

DEFAULT_ORDER = ("custom", "gemini", "groq", "openrouter")


def _first_env(names):
    for n in names:
        val = (os.environ.get(n) or "").strip()
        if val:
            return val
    return ""


def configured_providers(preferred=None):
    """Return ordered list of active provider configs [{name, base, token, models, ...}]."""
    out = []
    order = [preferred] if preferred and preferred != "auto" else list(DEFAULT_ORDER)
    for name in order:
        if name == "custom":
            base = (os.environ.get("SOVEREIGN_LLM_BASE") or "").strip()
            tok = (os.environ.get("SOVEREIGN_LLM_TOKEN") or "").strip()
            if base and tok:
                env_m = (os.environ.get("SOVEREIGN_LLM_MODEL") or "").strip()
                models = [env_m] if env_m else ["default"]
                out.append({
                    "name": "custom",
                    "base": base.rstrip("/"),
                    "token": tok,
                    "models": models,
                    "vision_models": set(models),
                    "extra_headers": {},
                })
            continue
        spec = PROVIDERS.get(name)
        if not spec:
            continue
        tok = _first_env(spec["key_envs"])
        if not tok:
            continue
        env_m = (os.environ.get(spec["model_env"]) or "").strip()
        models = [env_m] + [m for m in spec["models"] if m != env_m] if env_m else list(spec["models"])
        out.append({
            "name": name,
            "base": spec["base"].rstrip("/"),
            "token": tok,
            "models": models,
            "vision_models": set(spec["vision_models"]),
            "extra_headers": dict(spec["extra_headers"]),
        })
    return out


def has_any_provider():
    return bool(configured_providers())


def available():
    return has_any_provider()


def available_providers():
    return [p["name"] for p in configured_providers()]


def _encode_image(src):
    if src.startswith(("http://", "https://", "data:")):
        return src
    mime, _ = mimetypes.guess_type(src)
    mime = mime or "image/jpeg"
    with open(src, "rb") as fh:
        b64 = base64.b64encode(fh.read()).decode("ascii")
    return f"data:{mime};base64,{b64}"


def _build_messages(prompt, system=None, images=None):
    msgs = []
    if system:
        msgs.append({"role": "system", "content": system})
    if images:
        parts = [{"type": "text", "text": prompt}]
        for img in images:
            parts.append({"type": "image_url", "image_url": {"url": _encode_image(img)}})
        msgs.append({"role": "user", "content": parts})
    else:
        msgs.append({"role": "user", "content": prompt})
    return msgs


def _post_chat(provider, model, messages, max_tokens=1200, temperature=0.2, json_mode=False):
    payload = {
        "model": model,
        "messages": messages,
        "max_tokens": max_tokens,
        "temperature": temperature,
    }
    if json_mode:
        payload["response_format"] = {"type": "json_object"}

    headers = {
        "Authorization": "Bearer " + provider["token"],
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": "SOVEREIGN-llm/2.0",
    }
    headers.update(provider.get("extra_headers") or {})

    url = provider["base"] + "/chat/completions"
    body = json.dumps(payload).encode("utf-8")

    for attempt in range(2):
        req = urllib.request.Request(url, data=body, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
                status = getattr(r, "status", 200)
                raw = r.read().decode("utf-8", "replace")
            try:
                data = json.loads(raw)
            except json.JSONDecodeError:
                return None, None, f"not JSON (HTTP {status}): {raw[:140].replace(chr(10), ' ')}"
            choices = data.get("choices") or []
            if not choices:
                return None, None, f"empty choices: {raw[:140]}"
            msg = choices[0].get("message") or {}
            content = msg.get("content")
            if isinstance(content, list):
                content = "".join(p.get("text", "") for p in content if isinstance(p, dict))
            if content is None:
                return None, None, "null content in reply"
            return str(content), data.get("usage"), None
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", "replace")[:260].replace("\n", " ")
            if e.code == 400 and json_mode and "response_format" in detail.lower() and attempt == 0:
                payload.pop("response_format", None)
                body = json.dumps(payload).encode("utf-8")
                continue
            if e.code == 429 and attempt == 0:
                ra = e.headers.get("Retry-After")
                try:
                    wait_s = float(ra) if ra else 0.0
                except ValueError:
                    wait_s = 0.0
                if 0 < wait_s <= 4.0:
                    time.sleep(wait_s)
                    continue
            return None, None, f"HTTP {e.code}: {detail}"
        except Exception as e:  # noqa: BLE001
            return None, None, f"{type(e).__name__}: {e}"
    return None, None, "exhausted retries"


def complete(prompt, system=None, json_mode=False, images=None, max_tokens=1200,
             temperature=0.2, provider=None, model=None):
    """Run completion across configured providers with automatic fallback.

    Returns (text, meta, err). meta = {"provider", "model", "usage"}.
    """
    provs = configured_providers(provider)
    if not provs:
        return None, None, "no LLM provider configured (set GEMINI_API_KEY, GROQ_API_KEY, or OPENROUTER_API_KEY)"
    messages = _build_messages(prompt, system=system, images=images)
    errors = []

    for p in provs:
        if model:
            candidates = [model]
        elif images and p["vision_models"]:
            candidates = [m for m in p["models"] if m in p["vision_models"]] or p["models"]
        elif images and not p["vision_models"]:
            errors.append(f"{p['name']}: skipped (no vision model)")
            continue
        else:
            candidates = list(p["models"])
            good = _GOOD_MODEL.get(p["name"])
            if good and good in candidates:
                candidates = [good] + [m for m in candidates if m != good]

        for m in candidates:
            if not model and (p["name"], m) in _DEAD_MODELS:
                continue
            text, usage, err = _post_chat(
                p, m, messages, max_tokens=max_tokens,
                temperature=temperature, json_mode=json_mode
            )
            if err is None and text is not None:
                _GOOD_MODEL[p["name"]] = m
                return text, {"provider": p["name"], "model": m, "usage": usage}, None
            if err and (err.startswith("HTTP 404") or err.startswith("HTTP 401") or err.startswith("HTTP 403")):
                _DEAD_MODELS.add((p["name"], m))
            errors.append(f"{p['name']}/{m}: {err}")

    return None, None, " | ".join(errors[-4:])


def parse_json_reply(text):
    """Extract JSON object/array from raw model reply, stripping <think> & fences."""
    s = (text or "").strip()
    s = re.sub(r"<think>.*?</think>", "", s, flags=re.S).strip()
    if s.startswith("```"):
        s = re.sub(r"^```[a-zA-Z0-9_-]*\s*", "", s)
        s = re.sub(r"\s*```$", "", s)
    try:
        return json.loads(s), None
    except json.JSONDecodeError:
        m = re.search(r"(\{.*\}|\[.*\])", s, re.S)
        if m:
            try:
                return json.loads(m.group(1)), None
            except json.JSONDecodeError as e:
                return None, f"json parse failed: {e}"
        return None, "no JSON object found in reply"


def complete_json(prompt, system=None, images=None, max_tokens=1500,
                  temperature=0.2, provider=None, model=None):
    """Run completion with JSON expectation and parse safely."""
    text, meta, err = complete(
        prompt, system=system, json_mode=True, images=images,
        max_tokens=max_tokens, temperature=temperature, provider=provider, model=model
    )
    if err:
        return None, meta, err
    obj, jerr = parse_json_reply(text)
    if jerr:
        return None, meta, jerr
    return obj, meta, None


def chat_json(prompt, system=None, images=None, max_tokens=1500,
              temperature=0.2, provider=None, model=None):
    """Convenience wrapper raising RuntimeError on failure and returning parsed JSON."""
    obj, _meta, err = complete_json(
        prompt, system=system, images=images, max_tokens=max_tokens,
        temperature=temperature, provider=provider, model=model,
    )
    if err:
        raise RuntimeError(err)
    return obj


def transcribe_audio(audio_path, language=None, model="whisper-large-v3-turbo"):
    """Transcribe local audio file via Groq Whisper free tier -> [{t, text}]."""
    tok = _first_env(("GROQ_API_KEY",))
    if not tok:
        return None, None, "GROQ_API_KEY not set for Whisper transcription"
    if not os.path.exists(audio_path):
        return None, None, f"audio file not found: {audio_path}"

    boundary = "----SovereignBoundary" + uuid.uuid4().hex
    fname = os.path.basename(audio_path)
    mime, _ = mimetypes.guess_type(audio_path)
    mime = mime or "audio/mpeg"

    with open(audio_path, "rb") as fh:
        raw_bytes = fh.read()

    fields = [("model", model), ("response_format", "verbose_json")]
    if language:
        fields.append(("language", language))

    parts = []
    for k, v in fields:
        parts.append(
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode("utf-8")
        )
    parts.append(
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="{fname}"\r\n'
        f"Content-Type: {mime}\r\n\r\n".encode("utf-8") + raw_bytes + b"\r\n"
    )
    parts.append(f"--{boundary}--\r\n".encode("utf-8"))
    body = b"".join(parts)

    req = urllib.request.Request(
        "https://api.groq.com/openai/v1/audio/transcriptions",
        data=body,
        headers={
            "Authorization": "Bearer " + tok,
            "Content-Type": f"multipart/form-data; boundary={boundary}",
            "User-Agent": "SOVEREIGN-llm/2.0",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            data = json.loads(r.read().decode("utf-8", "replace"))
        segs = data.get("segments") or []
        lines = []
        for s in segs:
            txt = (s.get("text") or "").strip()
            if txt:
                lines.append({"t": round(float(s.get("start", 0.0)), 2), "text": txt})
        if not lines and data.get("text"):
            lines = [{"t": 0.0, "text": str(data["text"]).strip()}]
        return lines, {"provider": "groq", "model": model, "language": data.get("language")}, None
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", "replace")[:260]
        return None, None, f"HTTP {e.code}: {detail}"
    except Exception as e:  # noqa: BLE001
        return None, None, f"{type(e).__name__}: {e}"


# ------------------------------------------------------------------------ CLI

def cmd_probe(a):
    provs = configured_providers(a.provider)
    if not provs:
        msg = ("no LLM keys found. Set GEMINI_API_KEY (recommended), GROQ_API_KEY, "
               "or OPENROUTER_API_KEY.")
        if a.json:
            print(json.dumps({"ok": False, "providers": [], "error": msg}, indent=1))
        else:
            print(msg, file=sys.stderr)
        return 1

    report = []
    alive = []
    for p in provs:
        if not a.json:
            print(f"provider {p['name']}  ({p['base']})")
        for m in p["models"]:
            text, usage, err = _post_chat(
                p, m,
                [{"role": "user", "content": "reply with the single word: ready"}],
                max_tokens=512, temperature=0,
            )
            ok = err is None and bool((text or "").strip())
            clean_reply = re.sub(r"<think>.*?</think>", "", text or "", flags=re.S).strip()
            row = {
                "provider": p["name"],
                "model": m,
                "ok": ok,
                "reply": clean_reply[:40] if ok else None,
                "error": err,
                "usage": usage,
            }
            report.append(row)
            if ok:
                alive.append(f"{p['name']}/{m}")
            if not a.json:
                if ok:
                    print(f"  {m:<34} OK       {row['reply']}")
                else:
                    print(f"  {m:<34} REFUSED  {(err or '')[:100]}")

    if a.json:
        print(json.dumps({"ok": bool(alive), "usable": alive, "results": report}, indent=1))
        return 0 if alive else 1

    if not alive:
        print("\nno model answered — the reasoning layer stays off, and every stage")
        print("that needs it will report so honestly instead of faking it.")
        return 1
    print(f"\nusable ({len(alive)}): {', '.join(alive)}")
    return 0


def cmd_chat(a):
    prompt = a.prompt
    if a.prompt_file:
        with open(a.prompt_file, encoding="utf-8") as fh:
            prompt = fh.read()
    if not prompt:
        print("error: give --prompt or --prompt-file", file=sys.stderr)
        return 2

    images = a.image or None
    text, meta, err = complete(
        prompt, system=a.system, json_mode=a.json_mode, images=images,
        max_tokens=a.max_tokens, temperature=a.temperature,
        provider=a.provider, model=a.model,
    )
    if err:
        print(f"error: {err}", file=sys.stderr)
        return 1

    if a.json:
        out = {"provider": meta["provider"], "model": meta["model"],
               "text": text, "usage": meta.get("usage")}
        if a.json_mode:
            parsed, perr = parse_json_reply(text)
            if parsed is not None:
                out["parsed"] = parsed
            elif perr:
                out["parse_error"] = perr
        print(json.dumps(out, indent=1, ensure_ascii=False))
    else:
        print(text)
    return 0


def cmd_transcribe(a):
    lines, meta, err = transcribe_audio(a.audio, language=a.lang, model=a.model)
    if err:
        print(f"error: {err}", file=sys.stderr)
        return 1
    payload = {
        "id": os.path.splitext(os.path.basename(a.audio))[0],
        "duration_s": round(lines[-1]["t"], 1) if lines else 0.0,
        "lines": lines,
        "source": f"{meta['provider']}:{meta['model']}",
        "language": meta.get("language"),
    }
    text = json.dumps(payload, indent=1, ensure_ascii=False)
    if a.out:
        os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
        with open(a.out, "w", encoding="utf-8") as fh:
            fh.write(text)
        print(f"wrote {a.out} · {len(lines)} lines · via {payload['source']}")
    elif a.json:
        print(text)
    else:
        for l in lines:
            print(f"[{l['t']:>6.1f}s] {l['text']}")
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="multi-provider free reasoning + ASR layer")
    sub = ap.add_subparsers(dest="cmd", required=True)

    p = sub.add_parser("probe")
    p.add_argument("--provider", default="auto",
                   choices=["auto", "custom", "gemini", "groq", "openrouter"])
    p.add_argument("--json", action="store_true")

    c = sub.add_parser("chat")
    c.add_argument("--provider", default="auto")
    c.add_argument("--model", default=None)
    c.add_argument("--system", default=None)
    c.add_argument("--prompt", default=None)
    c.add_argument("--prompt-file", default=None)
    c.add_argument("--image", action="append", default=[], help="image path or URL")
    c.add_argument("--max-tokens", type=int, default=1200)
    c.add_argument("--temperature", type=float, default=0.2)
    c.add_argument("--json-mode", action="store_true", help="request JSON object response")
    c.add_argument("--json", action="store_true", help="wrap output as JSON envelope")

    t = sub.add_parser("transcribe")
    t.add_argument("audio")
    t.add_argument("--lang", default=None)
    t.add_argument("--model", default="whisper-large-v3-turbo")
    t.add_argument("--out", default=None)
    t.add_argument("--json", action="store_true")

    a = ap.parse_args(argv)
    return {"probe": cmd_probe, "chat": cmd_chat, "transcribe": cmd_transcribe}[a.cmd](a)


if __name__ == "__main__":
    sys.exit(main())
