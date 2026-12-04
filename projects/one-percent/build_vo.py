#!/usr/bin/env python3
"""
ONE PERCENT — voice bus + canonical timeline.

Assembles the approved narration into a single dialogue bus on a locked frame grid
and writes voice-lock.json: the one file every other stage (picture timing, captions,
sound design) reads. Word tokens are distributed across each line proportionally to
syllable weight so kinetic type and foley land on the syllables, not the sentence.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys

import numpy as np
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
SR = 48000
FPS = 30
FFMPEG = None
for root, _d, files in os.walk("/tmp/py"):
    for f in files:
        if f.startswith("ffmpeg-linux") and os.access(os.path.join(root, f), os.X_OK):
            FFMPEG = os.path.join(root, f)
            break
    if FFMPEG:
        break
assert FFMPEG, "ffmpeg not found in the bootstrapped runtime"

sys.path.insert(0, "/home/user/Top1/tools/monarch-v6-imax-sdk/python")
from audio_eargasm_v7 import normalize_and_polish_vo_clip  # noqa: E402

lines = json.load(open(os.path.join(HERE, "lines.json")))

# ---- decode every line to 48k mono float
clips = {}
for ln in lines:
    src = os.path.join(HERE, "voice", f"{ln['id'].lower()}.mp3")
    tmp = f"/tmp/op_{ln['id']}.wav"
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", src,
                    "-ar", str(SR), "-ac", "1", "-c:a", "pcm_f32le", tmp], check=True)
    audio, sr = sf.read(tmp, dtype="float32", always_2d=False)
    assert sr == SR, sr
    clips[ln["id"]] = audio
    ln["audio_s"] = round(len(audio) / SR, 3)

# ---- timeline: place each line at its authored start, never overlap
TAIL_PAD = 0.14
cursor = 0.0
for i, ln in enumerate(lines):
    start = max(ln["t0"], cursor)
    ln["t_start"] = round(start, 3)
    ln["t_end"] = round(start + ln["audio_s"], 3)
    cursor = ln["t_end"] + TAIL_PAD

TAIL = 2.95
duration_s = round(lines[-1]["t_end"] + TAIL, 3)
duration_s = round(np.ceil(duration_s * FPS) / FPS, 4)
total_frames = int(round(duration_s * FPS))
N = total_frames * SR // FPS

bus = np.zeros(N, dtype=np.float32)
for ln in lines:
    clip = normalize_and_polish_vo_clip(clips[ln["id"]])
    if clip.ndim > 1:
        clip = clip.mean(axis=1)
    i0 = int(round(ln["t_start"] * SR))
    bus[i0:i0 + len(clip)] += clip[:N - i0]

peak = float(np.max(np.abs(bus))) or 1.0
bus = (bus / peak * 0.92).astype(np.float32)
os.makedirs(os.path.join(HERE, "voice"), exist_ok=True)
sf.write(os.path.join(HERE, "voice", "voice_bus.wav"), np.stack([bus, bus], axis=1), SR, subtype="PCM_24")

# ---- word tokens, weighted by syllables
VOWELS = "aeiouy"


def syllables(word: str) -> int:
    w = re.sub(r"[^a-z]", "", word.lower())
    if not w:
        return 1
    groups = re.findall(r"[aeiouy]+", w)
    n = len(groups)
    if w.endswith("e") and n > 1:
        n -= 1
    return max(1, n)


tokens = []
for ln in lines:
    words = [w for w in re.split(r"\s+", ln["text"].strip()) if w]
    weights = [syllables(w) + 0.35 for w in words]
    total = sum(weights)
    span = ln["t_end"] - ln["t_start"]
    acc = 0.0
    for w, wt in zip(words, weights):
        a = ln["t_start"] + span * (acc / total)
        acc += wt
        b = ln["t_start"] + span * (acc / total)
        tokens.append({"w": w.replace(",", ""), "t0": round(a, 3), "t1": round(b, 3), "line": ln["id"]})

lock = {
    "project": "one-percent",
    "fps": FPS,
    "sr": SR,
    "duration_s": duration_s,
    "total_frames": total_frames,
    "voice_bus": "voice/voice_bus.wav",
    "lines": [
        {"id": ln["id"], "t0": ln["t_start"], "t1": ln["t_end"], "text": ln["text"]}
        for ln in lines
    ],
    "word_tokens": tokens,
}
json.dump(lock, open(os.path.join(HERE, "voice-lock.json"), "w"), indent=1)

print(f"duration {duration_s:.3f}s  frames {total_frames}  tokens {len(tokens)}")
for ln in lines:
    print(f'  {ln["id"]} {ln["t_start"]:6.2f}-{ln["t_end"]:6.2f}  {ln["text"][:58]}')
