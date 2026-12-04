#!/usr/bin/env python3
"""
V18 — Offline voice + lip-sync bake  (`projects/reference-match-v17/build_voice_v18.py`)

Turns a VO script into three artifacts the film page can consume:

    assets/vo_v18.wav     48 kHz mono master of the spoken lines (silence-padded to cue sheet)
    assets/vo_v18.json    per-line word timings (espeak-ng event stream) + line spans
    assets/jaw_v18.json   51 ARKit weights @ 25 fps per line, plus the derived jaw curve

Everything runs offline on CPU. No GPU, no network, no API key.

Two voice paths:
  --voice user      : your own recording placed at assets/vo_v18_recording.wav (BEST; use this for delivery)
  --voice espeak    : bundled espeak-ng formant synth (robotic; ANIMATIC / timing only, never delivery)

Lip-sync is audio-agnostic: `callable-lipsync` reads whatever wav you give it, so the
espeak run is a rehearsal of exactly the same code path your real recording will take.

Deps (both arrive as plain PyPI wheels, no model downloads):
    pip install piper-tts callable-lipsync soundfile numpy scipy
    # piper-tts only matters for --voice espeak; it vendor-ships espeak-ng + its data.
"""
from __future__ import annotations

import argparse
import ctypes
import json
import os
import re
import sys

import numpy as np

ROOT = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(ROOT, "assets")
SR = 48000
LIPSYNC_SR = 16000
LIPSYNC_FPS = 25
OUT_FPS = 30

# Cue sheet — same five lines the V17 film already cuts against (film_v17.js VO_LINES).
LINES = [
    {"id": "L01", "start": 0.9, "ur": "یہ کہانی ایک کاپی کی ہے۔",
     "hi": "यह कहानी एक कॉपी की है।", "en": "This story is a copy."},
    {"id": "L02", "start": 5.2, "ur": "اور ہر کاپی کا ایک مالک ہوتا ہے۔",
     "hi": "और हर कॉपी का एक मालिक होता है।", "en": "And every copy has an owner."},
    {"id": "L03", "start": 9.6, "ur": "میں آپ کو سچ بتاؤں گا۔",
     "hi": "मैं आपको सच बताऊंगा।", "en": "I will tell you the truth."},
    {"id": "L04", "start": 13.4, "ur": "کاغذ جھوٹ بولتا ہے، آدمی نہیں۔",
     "hi": "कागज़ झूठ बोलता है, आदमी नहीं।", "en": "Paper lies. A man does not."},
    {"id": "L05", "start": 17.8, "ur": "تو پھر آپ کیا کہیں گے؟",
     "hi": "तो फिर आप क्या कहेंगे?", "en": "So what will you say?"},
]
DURATION = 24.0


# --------------------------------------------------------------------------- espeak-ng
def espeak_synth(text: str, voice: str, speed: int = 148, pitch: int = 42):
    """Render one clause with the espeak-ng that ships inside the piper-tts wheel.

    Returns (samples float32 mono @22050, word_events). Word events are
    (char_index, char_len, audio_position_ms) — i.e. real word-level timings,
    which our own vowel-envelope aligner can only estimate.
    """
    from piper_tts import espeakbridge  # ships .so + espeak-ng-data inside the wheel

    lib = ctypes.CDLL(espeakbridge.__file__.replace(".pyi", ".so").replace(".py", ".so"))
    data = os.path.join(os.path.dirname(espeakbridge.__file__), "espeak-ng-data")

    class EV(ctypes.Structure):
        _fields_ = [("type", ctypes.c_int), ("uid", ctypes.c_uint),
                    ("text_position", ctypes.c_int), ("length", ctypes.c_int),
                    ("audio_position", ctypes.c_int), ("sample", ctypes.c_void_p),
                    ("user_data", ctypes.c_void_p)]

    CHUNK = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.POINTER(ctypes.c_short), ctypes.c_int,
                             ctypes.POINTER(EV))
    buf, words = [], []

    @CHUNK
    def cb(wav, n, ev):
        if wav:
            buf.extend(wav[:n])
        if ev:
            i = 0
            while ev[i].type:          # 0 terminates the event list
                if ev[i].type == 1:    # word boundary
                    words.append({"char": ev[i].text_position, "len": ev[i].length,
                                  "ms": ev[i].audio_position})
                i += 1
        return 0

    rate = lib.espeak_Initialize(ctypes.c_int(1), 0, data.encode(), 0)  # 1 = retrieval
    if rate <= 0:
        raise RuntimeError("espeak_Initialize failed — espeak-ng-data missing from wheel?")
    lib.espeak_SetSynthCallback(cb)
    lib.espeak_SetVoiceByName(voice.encode())
    lib.espeak_SetParameter(ctypes.c_int(1), ctypes.c_int(speed), 0)   # words/minute
    lib.espeak_SetParameter(ctypes.c_int(3), ctypes.c_int(pitch), 0)   # 0..99

    raw = text.encode("utf-8")
    b = ctypes.create_string_buffer(raw)
    lib.espeak_Synth(b, ctypes.c_size_t(len(raw) + 1), ctypes.c_uint(0),
                     ctypes.c_int(1), ctypes.c_uint(0), ctypes.c_uint(0), None, None)
    audio = np.array(buf, dtype=np.int16).astype(np.float32) / 32768.0

    # espeak's text_position/length are NOT usable slices: for Urdu/Devanagari they are
    # neither bytes nor codepoints (measured: "یہ کہانی ایک…" reports 1/4/10 with lengths
    # 2/5/3 — i.e. start+1 and one char short of the real token). What IS reliable is the
    # event ORDER: one word event per whitespace token, in reading order, with the real
    # audio_position in ms. So timings come from espeak and the text comes from the script.
    for i, w in enumerate(words):
        w["end_ms"] = words[i + 1]["ms"] if i + 1 < len(words) else int(len(audio) / rate * 1000)
    tokens = [t for t in re.split(r"\s+", text.strip()) if t]
    if len(tokens) == len(words):
        for w, tok in zip(words, tokens):
            w["text"] = tok
    else:  # fall back to the byte map when counts disagree (log it, never guess silently)
        byte_to_char = []
        for ci, ch in enumerate(text):
            byte_to_char.extend([ci] * len(ch.encode("utf-8")))
        byte_to_char.append(len(text))
        for w in words:
            b0 = max(0, min(w["char"], len(byte_to_char) - 1))
            b1 = max(b0, min(w["char"] + w["len"] - 1, len(byte_to_char) - 1))
            w["text"] = text[byte_to_char[b0]: byte_to_char[b1] + 1].strip()
        print(f"[voice] WARN word/event count mismatch ({len(tokens)} vs {len(words)}): {text!r}")
    return audio, rate, words


# --------------------------------------------------------------------------- lip sync
def lipsync(wav16: np.ndarray):
    """16 kHz mono float32 -> (ARKit weights @25 fps, jawOpen curve)."""
    from callable_lipsync import LipSync, Arkit

    solver = LipSync("tiny")                     # 17.1 MB, ~36x realtime, 1 CPU thread
    arkit = Arkit(model="nano")                  # 51 ARKit weights, ~0.2 ms/frame
    frames = solver(wav16.astype(np.float32))    # (n, 118) FLAME-2023 params
    weights = np.stack([arkit(f) for f in frames])
    jaw = weights[:, arkit.names.index("jawOpen")]
    return weights, jaw, arkit.names


def resample(x: np.ndarray, src: int, dst: int) -> np.ndarray:
    from scipy.signal import resample_poly
    from math import gcd
    g = gcd(src, dst)
    return resample_poly(x, dst // g, src // g).astype(np.float32)


def smooth_jaw(jaw: np.ndarray, fps_in: float, fps_out: int) -> np.ndarray:
    """25 fps solver -> 30 fps film, with a 60 ms attack / 100 ms release so the jaw
    does not chatter on plosives. Resampled on the timeline, not by index."""
    n_out = int(round(len(jaw) / fps_in * fps_out))
    t_out = np.arange(n_out) / fps_out
    t_in = np.arange(len(jaw)) / fps_in
    y = np.interp(t_out, t_in, jaw)
    a = 1.0 - np.exp(-1.0 / (0.060 * fps_out))
    r = 1.0 - np.exp(-1.0 / (0.100 * fps_out))
    out = np.empty_like(y)
    acc = 0.0
    for i, v in enumerate(y):
        k = a if v > acc else r
        acc += (v - acc) * k
        out[i] = acc
    return out


# --------------------------------------------------------------------------- main
def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--voice", choices=["espeak", "user"], default="espeak")
    ap.add_argument("--lang", choices=["ur", "hi"], default="ur")
    ap.add_argument("--recording", default=os.path.join(ASSETS, "vo_v18_recording.wav"))
    ap.add_argument("--speed", type=int, default=148)
    ap.add_argument("--pitch", type=int, default=42)
    args = ap.parse_args()

    os.makedirs(ASSETS, exist_ok=True)
    import soundfile as sf

    master = np.zeros(int(DURATION * SR) + SR, dtype=np.float32)
    manifest = {"mode": args.voice, "lang": args.lang, "duration": DURATION,
                "sr": SR, "fps": OUT_FPS, "lines": []}

    if args.voice == "user":
        if not os.path.exists(args.recording):
            print(f"[voice] recording not found: {args.recording}\n"
                  f"        drop your VO there and rerun, or pass --recording <path>",
                  file=sys.stderr)
            return 2
        rec, src_sr = sf.read(args.recording, dtype="float32", always_2d=True)
        rec = rec.mean(axis=1)
        rec = resample(rec, src_sr, SR)
        # A single continuous take is expected to already respect the cue sheet.
        master[: min(len(rec), len(master))] = rec[: len(master)]
        spans = None
    else:
        rec = None
        spans = []
        for line in LINES:
            text = line[args.lang]
            audio, rate, words = espeak_synth(text, args.lang, args.speed, args.pitch)
            a48 = resample(audio, rate, SR)
            start = int(line["start"] * SR)
            if start + len(a48) > len(master):
                master = np.pad(master, (0, start + len(a48) - len(master) + SR))
            master[start: start + len(a48)] += a48 * 0.9
            spans.append({"id": line["id"], "start": line["start"],
                          "dur": round(len(a48) / SR, 3),
                          "words": [{"t": round(line["start"] + w["ms"] / 1000, 3),
                                     "end": round(line["start"] + w["end_ms"] / 1000, 3),
                                     "text": w["text"]} for w in words]})
        manifest["lines"] = spans

    master = master[: int(DURATION * SR)]
    sf.write(os.path.join(ASSETS, "vo_v18.wav"), master, SR, subtype="PCM_24")

    # -------- lip sync over the committed cue windows (per line, so silence costs nothing)
    jaw_all = np.zeros(int(DURATION * OUT_FPS), dtype=np.float32)
    curves = []
    if spans is None:
        # user take: sync the whole thing once
        wav16 = resample(master, SR, LIPSYNC_SR)
        weights, jaw, names = lipsync(wav16)
        j30 = smooth_jaw(jaw, LIPSYNC_FPS, OUT_FPS)
        jaw_all[: len(j30)] = j30[: len(jaw_all)]
        curves.append({"id": "take", "start": 0.0, "frames": [round(float(v), 4) for v in j30],
                       "arkit": names})
    else:
        for line in spans:
            s = int(line["start"] * SR)
            e = min(len(master), s + int((line["dur"] + 0.12) * SR))
            clip = master[s:e]
            if float(np.abs(clip).max()) < 1e-4:
                continue
            wav16 = resample(clip, SR, LIPSYNC_SR)
            weights, jaw, names = lipsync(wav16)
            j30 = smooth_jaw(jaw, LIPSYNC_FPS, OUT_FPS)
            f0 = int(round(line["start"] * OUT_FPS))
            jaw_all[f0: f0 + len(j30)] = j30[: max(0, len(jaw_all) - f0)]
            curves.append({"id": line["id"], "start": line["start"],
                           "fps": OUT_FPS, "frames": [round(float(v), 4) for v in j30],
                           "arkit": [round(float(v), 4) for v in weights.mean(axis=0)],
                           "arkit_names": names})

    json.dump(manifest, open(os.path.join(ASSETS, "vo_v18.json"), "w"), ensure_ascii=False, indent=1)
    json.dump({"fps": OUT_FPS, "jaw": [round(float(v), 4) for v in jaw_all], "curves": curves},
              open(os.path.join(ASSETS, "jaw_v18.json"), "w"), ensure_ascii=False)

    print(f"[voice] mode={args.voice} lang={args.lang}")
    print(f"[voice] wrote assets/vo_v18.wav  {DURATION:.1f}s @ {SR}Hz")
    print(f"[lipsync] jaw curve: {len(jaw_all)} frames @ {OUT_FPS}fps, "
          f"min {jaw_all.min():.3f} / mean {jaw_all.mean():.3f} / max {jaw_all.max():.3f}")
    voiced = int((jaw_all > 0.02).sum())
    print(f"[lipsync] {voiced}/{len(jaw_all)} frames with an open mouth "
          f"({100.0 * voiced / len(jaw_all):.1f}%)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
