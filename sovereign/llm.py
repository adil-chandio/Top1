#!/usr/bin/env python3
"""
llm.py — a reasoning layer with no paid key.

GitHub Models speaks the OpenAI chat-completions shape and accepts a GitHub
token. In Actions that token already exists as GITHUB_TOKEN, so the whole
reasoning layer costs nothing and needs no new secret.

    python3 sovereign/llm.py probe
    python3 sovereign/llm.py chat --prompt "..." [--model openai/gpt-4o-mini]
    python3 sovereign/llm.py chat --system "..." --prompt-file t.txt --json

It is deliberately dumb about failure: if the endpoint refuses, it prints the
status and exits 1. It never invents an answer, and it never falls back to
"pretend" text.

Exit: 0 ok · 1 endpoint refused / no token · 2 bad input.

Verified status is recorded, not assumed: the probe result decides whether the
rest of SOVEREIGN may use this layer at all.
"""

import argparse
import json
import os
import sys
import urllib.error
import urllib.request

BASE = os.environ.get("SOVEREIGN_LLM_BASE", "https://models.github.ai/inference")
MODELS = ["openai/gpt-4o-mini", "openai/gpt-4.1-mini", "meta/Llama-3.3-70B-Instruct"]

# any OpenAI-compatible endpoint works: set the base, the model and the token.
ENV_MODEL = os.environ.get("SOVEREIGN_LLM_MODEL")
if ENV_MODEL:
    MODELS = [ENV_MODEL]
TIMEOUT = 60


def token():
    return os.environ.get("GITHUB_TOKEN") or os.environ.get("SOVEREIGN_LLM_TOKEN") or ""


def call(model, messages, max_tokens=800, temperature=0.2):
    body = json.dumps({"model": model, "messages": messages,
                       "max_tokens": max_tokens, "temperature": temperature}).encode()
    req = urllib.request.Request(
        BASE.rstrip("/") + "/chat/completions", data=body,
        headers={"Authorization": "Bearer " + token(),
                 "Content-Type": "application/json",
                 "Accept": "application/vnd.github+json",
                 "X-GitHub-Api-Version": "2022-11-28",
                 "User-Agent": "SOVEREIGN-llm/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            raw = r.read().decode("utf-8", "replace")
        try:
            data = json.loads(raw)
        except json.JSONDecodeError:
            return None, None, f"not JSON (HTTP {getattr(r, 'status', '?')}): {raw[:180].replace(chr(10), ' ')}"
        return data["choices"][0]["message"]["content"], data.get("usage"), None
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", "replace")[:300]
        return None, None, f"HTTP {e.code}: {detail}"
    except Exception as e:  # noqa: BLE001
        return None, None, f"{type(e).__name__}: {e}"


def cmd_probe(a):
    if not token():
        print("no token: set GITHUB_TOKEN (in Actions it exists automatically)", file=sys.stderr)
        return 1
    print(f"endpoint {BASE}")
    print(f"models   {', '.join(MODELS)}")
    alive = []
    for m in MODELS:
        text, usage, err = call(m, [{"role": "user", "content": "reply with the single word: ready"}],
                                max_tokens=12, temperature=0)
        if err:
            print(f"  {m:<34} REFUSED  {err[:110]}")
        else:
            print(f"  {m:<34} OK       {(text or '').strip()[:40]}")
            alive.append(m)
    if not alive:
        print("\nno model answered — the reasoning layer stays off, and every stage")
        print("that needs it will say so instead of faking it.")
        return 1
    print(f"\nusable: {', '.join(alive)}")
    return 0


def cmd_chat(a):
    if not token():
        print("no token: set GITHUB_TOKEN", file=sys.stderr)
        return 1
    prompt = a.prompt
    if a.prompt_file:
        prompt = open(a.prompt_file, encoding="utf-8").read()
    if not prompt:
        print("error: give --prompt or --prompt-file", file=sys.stderr)
        return 2
    messages = []
    if a.system:
        messages.append({"role": "system", "content": a.system})
    messages.append({"role": "user", "content": prompt})

    models = [a.model] if a.model else MODELS
    last = None
    for m in models:
        text, usage, err = call(m, messages, a.max_tokens, a.temperature)
        if err:
            last = err
            continue
        if a.json:
            print(json.dumps({"model": m, "text": text, "usage": usage}, indent=1))
        else:
            print(text)
        return 0
    print(f"error: every model refused — {last}", file=sys.stderr)
    return 1


def main(argv=None):
    ap = argparse.ArgumentParser(description="chat-completions through GitHub Models")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("probe")

    c = sub.add_parser("chat")
    c.add_argument("--model", default=None)
    c.add_argument("--system", default=None)
    c.add_argument("--prompt", default=None)
    c.add_argument("--prompt-file", default=None)
    c.add_argument("--max-tokens", type=int, default=800)
    c.add_argument("--temperature", type=float, default=0.2)
    c.add_argument("--json", action="store_true")

    a = ap.parse_args(argv)
    return {"probe": cmd_probe, "chat": cmd_chat}[a.cmd](a)


if __name__ == "__main__":
    sys.exit(main())
