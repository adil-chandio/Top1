"""
Monarch V16.2 — Sound Design Engine (`sound_design_v16.py`)
===========================================================
Procedural, deterministic, zero-sample-library sound design for the DPOS pipeline.

Why this exists: the repo could *plan* a sound ("<190 Hz sub-braam", "-100 dBFS vacuum",
"-14.2 LUFS") but had no code that turned a beat sheet into actual audio. Every previous film
wrote a bespoke `build_audio_*.py`; none of them were reusable and none measured themselves.

This module synthesises, from numbers only:

  sub_braam      — the chest-hit: detuned sub sine pair + slow pitch fall + soft saturation
  impact         — the "Tabahi" hit: filtered noise crack + low thud + short room tail
  riser          — tension: exponential noise sweep + rising sine, ends exactly on the cut
  vacuum_drop    — Villeneuve silence: reverse swell that slams to *digital zero* (-inf dBFS)
  whoosh         — movement: band-passed noise with a Doppler-ish pitch/pan arc
  shimmer        — ear candy: inharmonic bell cluster (FM), tiny, bright, transient
  granular_bed   — texture: seeded grain cloud (deterministic via mulberry-style PRNG)
  heartbeat      — anticipation: two-stage low thump
  cloth_rustle   — presence: high-passed noise burst (foley proxy)

...then places them in a stereo field (ITD + ILD Haas), convolves a synthetic room IR,
and masters to a broadcast target (default -14.2 LUFS integrated, <= -1.0 dBTP) using ffmpeg's
two-pass `loudnorm`, printing the *measured* result. No claim is made that has not been measured.

CLI
---
  python3 tools/monarch-v6-imax-sdk/python/sound_design_v16.py \
      --timeline /tmp/reel_cues.json --duration 3.0 --out /tmp/reel_mix.wav \
      --target-lufs -14.2 --true-peak -1.0

Timeline format (list of cues):
  [{"cue": "braam", "t": 0.0, "dur": 1.2, "gain_db": -3, "pan": 0.0},
   {"cue": "riser", "t": 1.0, "dur": 1.4, "gain_db": -8, "pan": -0.2},
   {"cue": "vacuum", "t": 2.35, "dur": 0.55},
   {"cue": "impact", "t": 2.40, "dur": 1.4, "gain_db": -1}]
"""
from __future__ import annotations

import argparse
import json
import math
import os
import re
import subprocess
import sys

sys.path.insert(0, "/tmp/py")
import numpy as np
from scipy import signal
from scipy.io import wavfile

SR = 48000
TARGET_LUFS = -14.2
TARGET_TP = -1.0


# ----------------------------------------------------------------------------- deterministic PRNG
def mulberry32(seed: int):
    state = seed & 0xFFFFFFFF

    def nxt() -> float:
        nonlocal state
        state = (state + 0x6D2B79F5) & 0xFFFFFFFF
        t = state
        t = (t ^ (t >> 15)) * (1 | t) & 0xFFFFFFFF
        t = (t + ((t ^ (t >> 7)) * (61 | t) & 0xFFFFFFFF)) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296.0

    return nxt


def _t(dur: float) -> np.ndarray:
    return np.arange(int(round(dur * SR)), dtype=np.float64) / SR


def _env(n: int, attack: float, decay: float, sr: int = SR) -> np.ndarray:
    a = max(1, int(attack * sr))
    d = max(1, int(decay * sr))
    env = np.ones(n)
    if a > 1:
        k = min(a, n)
        env[:k] = np.linspace(0.0, 1.0, k) ** 0.7
    if d > 1:
        k = min(d, n)
        env[-k:] *= np.linspace(1.0, 0.0, k) ** 1.6
    return env


def _soft_clip(x: np.ndarray, drive: float = 1.6) -> np.ndarray:
    return np.tanh(x * drive) / math.tanh(drive)


# ----------------------------------------------------------------------------- voices
def sub_braam(dur: float = 1.2, f0: float = 47.0, seed: int = 7) -> np.ndarray:
    """Chest-hit: two detuned sines + pitch fall + saturated harmonic + sub rumble."""
    t = _t(dur)
    rng = mulberry32(seed)
    fall = 1.0 - 0.22 * (t / max(dur, 1e-6)) ** 1.5
    phase0 = rng() * math.tau
    sig = 0.62 * np.sin(math.tau * f0 * np.cumsum(fall) / SR + phase0)
    sig += 0.34 * np.sin(math.tau * (f0 * 1.005) * np.cumsum(fall) / SR + phase0 * 1.7)
    sig += 0.22 * np.sin(math.tau * (f0 * 2.0) * np.cumsum(fall) / SR) * np.exp(-t * 2.2)
    sig += 0.10 * np.sin(math.tau * (f0 * 3.02) * np.cumsum(fall) / SR) * np.exp(-t * 4.0)
    sig = _soft_clip(sig, 1.35) * _env(len(t), 0.004, min(0.9, dur * 0.85))
    return 0.9 * sig / max(1e-9, np.max(np.abs(sig)))


def impact(dur: float = 1.4, seed: int = 11) -> np.ndarray:
    """Tabahi hit: transient crack + low thud + decaying noise room."""
    t = _t(dur)
    rng = mulberry32(seed)
    noise = np.array([rng() * 2 - 1 for _ in range(len(t))])
    b, a = signal.butter(2, [900 / (SR / 2), 7000 / (SR / 2)], btype="band")
    crack = signal.lfilter(b, a, noise) * np.exp(-t * 26.0)
    thud = np.sin(math.tau * 41 * t) * np.exp(-t * 5.5)
    body = signal.lfilter(*signal.butter(2, 180 / (SR / 2), btype="low"), noise) * np.exp(-t * 3.2)
    sig = 0.55 * crack + 0.85 * thud + 0.45 * body
    sig = _soft_clip(sig, 1.5) * _env(len(t), 0.001, min(0.5, dur * 0.4))
    return 0.95 * sig / max(1e-9, np.max(np.abs(sig)))


def riser(dur: float = 1.4, seed: int = 3) -> np.ndarray:
    """Tension sweep that lands exactly on the cut: rising noise band + rising sine + tremble."""
    t = _t(dur)
    rng = mulberry32(seed)
    noise = np.array([rng() * 2 - 1 for _ in range(len(t))])
    # time-varying band-pass, implemented in 32 blocks (cheap, deterministic)
    out = np.zeros_like(noise)
    blocks = 32
    edges = np.linspace(0, len(t), blocks + 1).astype(int)
    for i in range(blocks):
        lo = 220 * (1.0 + 7.5 * (i / blocks) ** 1.6)
        hi = min(15000.0, lo * 3.2)
        b, a = signal.butter(2, [lo / (SR / 2), hi / (SR / 2)], btype="band")
        seg = slice(edges[i], edges[i + 1])
        out[seg] = signal.lfilter(b, a, noise)[seg]
    sweep = np.sin(math.tau * np.cumsum(140 * (1 + 6.0 * (t / dur) ** 2)) / SR)
    tremble = 1.0 + 0.18 * np.sin(math.tau * 11.0 * t)
    sig = (0.55 * out * (t / dur) ** 1.4 + 0.42 * sweep * (t / dur) ** 2.0) * tremble
    sig *= _env(len(t), 0.01, 0.02)
    sig[-1] *= 0.0
    return 0.85 * sig / max(1e-9, np.max(np.abs(sig)))


def vacuum_drop(dur: float = 0.55, hold_s: float = 0.22) -> np.ndarray:
    """Reverse swell that ends in *exact digital zero* for `hold_s` seconds."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    rise = np.linspace(0.0, 1.0, n) ** 3.2
    sig = np.sin(math.tau * np.cumsum(700 * np.linspace(1.0, 0.25, n)) / SR) * rise
    noise = np.random.default_rng(5).standard_normal(n)
    b, a = signal.butter(2, [300 / (SR / 2), 5200 / (SR / 2)], btype="band")
    sig = 0.6 * sig + 0.5 * signal.lfilter(b, a, noise) * rise
    hold = int(hold_s * SR)
    if hold > 0:
        sig[-hold:] = 0.0  # exact zero, not "quiet" — the Villeneuve vacuum
    return 0.8 * sig / max(1e-9, np.max(np.abs(sig)))


def whoosh(dur: float = 0.55, seed: int = 21) -> np.ndarray:
    """Movement punctuation: band-swept noise with a fast asymmetric envelope."""
    t = _t(dur)
    rng = mulberry32(seed)
    noise = np.array([rng() * 2 - 1 for _ in range(len(t))])
    blocks = 16
    out = np.zeros_like(noise)
    edges = np.linspace(0, len(t), blocks + 1).astype(int)
    for i in range(blocks):
        p = i / blocks
        lo = 380 * (1 + 5.0 * math.sin(p * math.pi) ** 1.2)
        hi = min(16000.0, lo * 4.0)
        b, a = signal.butter(2, [lo / (SR / 2), hi / (SR / 2)], btype="band")
        seg = slice(edges[i], edges[i + 1])
        out[seg] = signal.lfilter(b, a, noise)[seg]
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.6
    sig = out * env
    return 0.7 * sig / max(1e-9, np.max(np.abs(sig)))


def shimmer(dur: float = 0.9, f0: float = 1320.0, seed: int = 31) -> np.ndarray:
    """Ear candy: inharmonic FM bell cluster, tiny and bright."""
    t = _t(dur)
    rng = mulberry32(seed)
    sig = np.zeros_like(t)
    for ratio in (1.0, 2.76, 5.4, 8.93):
        det = 1.0 + (rng() - 0.5) * 0.004
        mod = np.sin(math.tau * f0 * ratio * 1.5 * t) * 2.2
        sig += (1.0 / ratio) * np.sin(math.tau * f0 * ratio * det * t + mod)
    sig *= np.exp(-t * 6.5) * _env(len(t), 0.001, 0.05)
    return 0.5 * sig / max(1e-9, np.max(np.abs(sig)))


def granular_bed(dur: float = 3.0, seed: int = 9) -> np.ndarray:
    """Texture bed: seeded grain cloud (deterministic), band-limited, low level."""
    n = int(dur * SR)
    rng = mulberry32(seed)
    out = np.zeros(n)
    grains = max(8, int(dur * 26))
    for _ in range(grains):
        gl = int((0.03 + rng() * 0.09) * SR)
        start = int(rng() * (n - gl - 1))
        f = 180 + rng() * 2600
        env = np.sin(np.linspace(0, math.pi, gl)) ** 2
        out[start:start + gl] += env * np.sin(math.tau * f * np.arange(gl) / SR + rng() * math.tau)
    b, a = signal.butter(2, [120 / (SR / 2), 6800 / (SR / 2)], btype="band")
    out = signal.lfilter(b, a, out)
    return 0.22 * out / max(1e-9, np.max(np.abs(out)))


def heartbeat(dur: float = 0.7, bpm_phase: float = 0.0) -> np.ndarray:
    """Two-stage low thump for anticipation."""
    t = _t(dur)
    one = np.sin(math.tau * 52 * t) * np.exp(-t * 12.0)
    two = np.zeros_like(t)
    off = int(0.17 * SR)
    if off < len(t):
        tt = t[: len(t) - off]
        two[off:] = np.sin(math.tau * 44 * tt) * np.exp(-tt * 9.0) * 0.8
    sig = one + two
    return 0.85 * sig / max(1e-9, np.max(np.abs(sig)))


def cloth_rustle(dur: float = 0.25, seed: int = 41) -> np.ndarray:
    t = _t(dur)
    rng = mulberry32(seed)
    noise = np.array([rng() * 2 - 1 for _ in range(len(t))])
    b, a = signal.butter(3, 2400 / (SR / 2), btype="high")
    sig = signal.lfilter(b, a, noise) * np.exp(-t * 14.0)
    return 0.4 * sig / max(1e-9, np.max(np.abs(sig)))


VOICES = {
    "braam": sub_braam,
    "impact": impact,
    "riser": riser,
    "vacuum": vacuum_drop,
    "whoosh": whoosh,
    "shimmer": shimmer,
    "granular": granular_bed,
    "heartbeat": heartbeat,
    "rustle": cloth_rustle,
}


# ----------------------------------------------------------------------------- spatial + room
def place_stereo(sig: np.ndarray, pan: float = 0.0, haas_ms: float = 0.0) -> np.ndarray:
    """ITD (Haas delay) + ILD (equal-power pan) placement -> (n, 2)."""
    pan = max(-1.0, min(1.0, float(pan)))
    theta = (pan + 1.0) * math.pi / 4.0
    left_gain, right_gain = math.cos(theta), math.sin(theta)
    delay = int(abs(pan) * haas_ms * SR / 1000.0)
    left = np.concatenate([np.zeros(delay), sig])[: len(sig)] if pan > 0 else sig
    right = np.concatenate([np.zeros(delay), sig])[: len(sig)] if pan < 0 else sig
    return np.stack([left * left_gain, right * right_gain], axis=1)


def room_ir(dur: float = 0.85, seed: int = 77) -> np.ndarray:
    """Synthetic room impulse response (exponentially decaying, decorrelated stereo)."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    rng = np.random.default_rng(seed)
    decay = np.exp(-t * 6.5)
    early = np.zeros(n)
    for _ in range(9):
        i = int(rng.uniform(0.004, 0.05) * SR)
        if i < n:
            early[i] += rng.uniform(0.4, 1.0)
    ir = (rng.standard_normal((n, 2)) * 0.5 + early[:, None]) * decay[:, None]
    ir -= ir.mean(axis=0)
    return ir / np.max(np.abs(ir))


def apply_room(stereo: np.ndarray, wet: float = 0.16, seed: int = 77) -> np.ndarray:
    ir = room_ir(0.85, seed)
    out = np.zeros_like(stereo)
    for ch in range(2):
        wet_sig = signal.fftconvolve(stereo[:, ch], ir[:, ch], mode="full")[: len(stereo)]
        out[:, ch] = (1 - wet) * stereo[:, ch] + wet * wet_sig
    return out


# ----------------------------------------------------------------------------- mix + master
def build_mix(cues: list[dict], duration: float, seed: int = 4242) -> np.ndarray:
    n = int(round(duration * SR))
    mix = np.zeros((n, 2), dtype=np.float64)
    for i, cue in enumerate(cues):
        name = str(cue.get("cue", "")).lower()
        if name not in VOICES:
            raise ValueError(f"unknown cue '{name}' (have {sorted(VOICES)})")
        fn = VOICES[name]
        dur = float(cue.get("dur", 1.0))
        if name == "vacuum":
            sig = vacuum_drop(dur, hold_s=float(cue.get("hold_s", 0.22)))
        elif name == "heartbeat":
            sig = heartbeat(dur)
        else:
            sig = fn(dur, seed=seed + i * 17)
        gain = 10 ** (float(cue.get("gain_db", -6.0)) / 20.0)
        stereo = place_stereo(sig * gain, float(cue.get("pan", 0.0)), float(cue.get("haas_ms", 12.0)))
        start = int(round(float(cue.get("t", 0.0)) * SR))
        end = min(n, start + len(sig))
        if start >= n:
            continue
        mix[start:end] += stereo[: end - start]
    mix = apply_room(mix, wet=0.14)

    # The protected vacuum must survive the mix chain: reverb tails from the riser/braam would
    # otherwise leak into it (measured: -15 dBFS where the plan promised silence). Zero it *after*
    # the room pass, with 8 ms fades so the cut itself does not click.
    for cue in cues:
        if str(cue.get("cue", "")).lower() != "vacuum":
            continue
        t0 = float(cue.get("t", 0.0)) + float(cue.get("dur", 1.0)) - float(cue.get("hold_s", 0.22))
        t1 = float(cue.get("t", 0.0)) + float(cue.get("dur", 1.0))
        a, b = max(0, int(t0 * SR)), min(n, int(t1 * SR))
        if b > a:
            fade = max(1, int(0.008 * SR))
            mix[a:b] = 0.0
            if a > fade:
                mix[a - fade:a] *= np.linspace(1.0, 0.0, fade)[:, None]
            if b + fade < n:
                mix[b:b + fade] *= np.linspace(0.0, 1.0, fade)[:, None]
    # gentle safety limiter before loudnorm (keeps transients, no square edges)
    peak = np.max(np.abs(mix)) or 1.0
    mix = np.tanh(mix / peak * 1.2)
    return mix


def write_wav(path: str, stereo: np.ndarray) -> None:
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    data = np.clip(stereo, -1.0, 1.0)
    wavfile.write(path, SR, (data * 32767.0).astype(np.int16))


def find_ffmpeg() -> str:
    import glob

    m = sorted(glob.glob("/tmp/py/imageio_ffmpeg/binaries/ffmpeg*"))
    return m[0] if m else "ffmpeg"


def measure_loudness(path: str) -> dict:
    """Read the ACTUAL measured loudness/true-peak back out of ffmpeg (ebur128)."""
    ff = find_ffmpeg()
    proc = subprocess.run(
        [ff, "-hide_banner", "-nostats", "-i", path, "-filter_complex", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True,
        text=True,
    )
    txt = proc.stderr
    summary = txt[txt.rfind("Summary:"):] if "Summary:" in txt else txt
    def grab(label: str) -> float | None:
        m = re.search(rf"{label}:\s+(-?\d+\.\d+|-?inf)", summary)
        return None if not m else (float("-inf") if m.group(1) == "-inf" else float(m.group(1)))
    return {
        "integrated_lufs": grab("I"),
        "true_peak_dbtp": grab("Peak"),
        "lra_lu": grab("LRA"),
    }


def master_to(path_in: str, path_out: str, target_lufs: float = TARGET_LUFS, tp: float = TARGET_TP) -> dict:
    """Two-pass ffmpeg loudnorm; returns measured numbers for both stages."""
    ff = find_ffmpeg()
    pre = measure_loudness(path_in)
    first = subprocess.run(
        [ff, "-hide_banner", "-nostats", "-i", path_in, "-af",
         f"loudnorm=I={target_lufs}:TP={tp}:LRA=11:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    blob = first.stderr[first.stderr.rfind("{"):]
    try:
        meas = json.loads(blob[: blob.rfind("}") + 1])
    except Exception:
        meas = {}
    if meas:
        af = (
            f"loudnorm=I={target_lufs}:TP={tp}:LRA=11:"
            f"measured_I={meas.get('input_i')}:measured_TP={meas.get('input_tp')}:"
            f"measured_LRA={meas.get('input_lra')}:measured_thresh={meas.get('input_thresh')}:"
            f"offset={meas.get('target_offset', 0.0)}:linear=true:print_format=summary"
        )
    else:
        af = f"loudnorm=I={target_lufs}:TP={tp}"
    subprocess.run([ff, "-y", "-hide_banner", "-loglevel", "error", "-i", path_in, "-af", af,
                    "-ar", str(SR), "-c:a", "pcm_s16le", path_out], check=True, capture_output=True)
    post = measure_loudness(path_out)

    # Long-form mixes with a protected vacuum have a big LRA, so a *linear* loudnorm pass gets clamped by
    # the true-peak ceiling and lands short of target (measured: -19.2 LUFS on a 36 s film). Correct with a
    # gain pass followed by a brick-wall limiter, then re-measure — never just claim it passed.
    for _ in range(3):
        if post["integrated_lufs"] is None:
            break
        delta = target_lufs - post["integrated_lufs"]
        if abs(delta) <= 0.4:
            break
        tmp = path_out + ".tmp.wav"
        subprocess.run([ff, "-y", "-hide_banner", "-loglevel", "error", "-i", path_out,
                        "-af", f"volume={delta:.2f}dB,alimiter=limit={10 ** ((tp - 0.35) / 20.0):.4f}:level=false",
                        "-ar", str(SR), "-c:a", "pcm_s16le", tmp], check=True, capture_output=True)
        os.replace(tmp, path_out)
        post = measure_loudness(path_out)
    ok = (
        post["integrated_lufs"] is not None
        and abs(post["integrated_lufs"] - target_lufs) <= 0.6
        and (post["true_peak_dbtp"] is None or post["true_peak_dbtp"] <= tp + 0.3)
    )
    return {"pre": pre, "post": post, "target_lufs": target_lufs, "true_peak_target": tp, "pass": bool(ok)}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="V16.2 procedural sound design + measured mastering")
    ap.add_argument("--timeline", required=True, help="JSON file: [{'cue':..,'t':..,'dur':..}]")
    ap.add_argument("--duration", type=float, required=True, help="total mix length in seconds")
    ap.add_argument("--out", required=True, help="output mastered WAV path")
    ap.add_argument("--raw-out", default=None, help="optional pre-master WAV path")
    ap.add_argument("--target-lufs", type=float, default=TARGET_LUFS)
    ap.add_argument("--true-peak", type=float, default=TARGET_TP)
    ap.add_argument("--seed", type=int, default=4242)
    args = ap.parse_args(argv)

    cues = json.load(open(args.timeline, encoding="utf-8"))
    mix = build_mix(cues, args.duration, seed=args.seed)
    raw = args.raw_out or (os.path.splitext(args.out)[0] + ".raw.wav")
    write_wav(raw, mix)
    result = master_to(raw, args.out, args.target_lufs, args.true_peak)
    result["cues"] = len(cues)
    result["duration_s"] = args.duration
    result["raw_wav"] = raw
    result["out_wav"] = args.out
    print(json.dumps(result, indent=2))
    return 0 if result["pass"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
