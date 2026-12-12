#!/usr/bin/env python3
"""
ears.py — multimodal audio loudness, dead-air, hook energy & cadence audit.

Works natively on PCM `.wav` files (stdlib `wave` + `numpy`), or converts
`.mp3`/`.m4a`/`.mp4` via `ffmpeg` when available:
  - duration_s          audio duration
  - rms_dbfs            overall RMS loudness (dBFS proxy for LUFS pacing)
  - peak_dbfs           true sample peak (flags clipping >= -0.3 dBFS)
  - crest_db            peak-to-RMS dynamic range
  - hook_delta_db       first-3s RMS minus body RMS (positive = vocal punch hook)
  - max_silence_s       longest dead-air segment (< -42 dBFS)
  - silence_gaps        count of dead-air gaps > 0.75s
  - onset_rate_per_s    energy-envelope syllable-like attack cadence (4-7/s optimal)

Optional `--transcribe` runs `llm.transcribe_audio()` (Groq Whisper) or `whisper_fallback.py`.

Usage:
  python3 sovereign/ears.py --audio voice.wav [--transcribe] [--json]

Exit: 0 clean broadcast audio · 1 warnings (clipping, quiet, dead air) · 2 bad input.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import wave

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))


def _read_wav(path: str) -> tuple[np.ndarray, int]:
    with wave.open(path, "rb") as wf:
        sr = wf.getframerate()
        sw = wf.getsampwidth()
        ch = wf.getnchannels()
        raw = wf.readframes(wf.getnframes())
    if sw == 2:
        data = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    elif sw == 4:
        data = np.frombuffer(raw, dtype=np.int32).astype(np.float32) / 2147483648.0
    elif sw == 1:
        data = (np.frombuffer(raw, dtype=np.uint8).astype(np.float32) - 128.0) / 128.0
    else:
        raise ValueError(f"unsupported WAV sample width {sw} bytes")
    if ch > 1:
        data = data.reshape(-1, ch).mean(axis=1)
    return data, sr


def _decode_to_wav(src: str, out_wav: str) -> None:
    exe = shutil.which("ffmpeg")
    if not exe:
        raise RuntimeError("ffmpeg required to decode non-WAV audio")
    r = subprocess.run(
        [exe, "-hide_banner", "-loglevel", "error", "-y", "-i", src,
         "-ac", "1", "-ar", "16000", out_wav],
        capture_output=True, text=True, timeout=120,
    )
    if r.returncode != 0:
        raise RuntimeError(f"ffmpeg decode failed: {r.stderr.strip()[:160]}")


def analyse_audio(samples: np.ndarray, sr: int) -> dict:
    if len(samples) < sr * 0.2:
        raise ValueError("audio shorter than 0.2s")
    dur_s = round(len(samples) / sr, 2)
    rms = float(np.sqrt(np.mean(samples ** 2)))
    peak = float(np.max(np.abs(samples)))
    rms_db = round(20.0 * float(np.log10(max(rms, 1e-6))), 2)
    peak_db = round(20.0 * float(np.log10(max(peak, 1e-6))), 2)
    crest_db = round(peak_db - rms_db, 2)

    # 50ms frame energy curve
    win = max(1, int(sr * 0.05))
    n_frames = len(samples) // win
    trimmed = samples[:n_frames * win].reshape(n_frames, win)
    frame_rms = np.sqrt(np.mean(trimmed ** 2, axis=1))
    frame_db = 20.0 * np.log10(np.maximum(frame_rms, 1e-6))

    # Hook vs body loudness delta (first 3s vs rest)
    hook_n = min(n_frames, int(3.0 / 0.05))
    hook_db = float(frame_db[:hook_n].mean()) if hook_n else rms_db
    body_db = float(frame_db[hook_n:].mean()) if n_frames > hook_n else rms_db
    hook_delta_db = round(hook_db - body_db, 2)

    # Dead-air detection (< -42 dBFS)
    sil_mask = frame_db < -42.0
    gap_runs = []
    cur = 0
    for is_sil in sil_mask:
        if is_sil:
            cur += 1
        elif cur:
            gap_runs.append(cur * 0.05)
            cur = 0
    if cur:
        gap_runs.append(cur * 0.05)
    long_gaps = [round(g, 2) for g in gap_runs if g >= 0.75]
    max_silence_s = round(max(gap_runs, default=0.0), 2)

    # Energy attack onset rate (syllable-like cadence proxy)
    diffs = np.diff(frame_rms, prepend=frame_rms[0])
    thresh = max(0.015, float(frame_rms.mean()) * 0.35)
    onsets = 0
    cool = 0
    for d in diffs:
        if cool > 0:
            cool -= 1
            continue
        if d > thresh:
            onsets += 1
            cool = 2  # >=100ms refractory between syllable peaks
    onset_rate = round(onsets / max(dur_s, 0.1), 2)

    warnings = []
    if peak_db > -0.3:
        warnings.append(f"clipping risk: peak {peak_db} dBFS (> -0.3 dBFS)")
    if rms_db < -28.0:
        warnings.append(f"low loudness ({rms_db} dBFS < -28): boost speech gain toward -19 LUFS")
    if long_gaps:
        warnings.append(f"{len(long_gaps)} dead-air pause(s) >=0.75s (max {max_silence_s}s): tighten cuts")
    if hook_delta_db < -2.0:
        warnings.append(f"opening 3s quieter than body ({hook_delta_db:+.1f} dB): strengthen hook delivery")

    return {
        "sample_rate": sr,
        "duration_s": dur_s,
        "rms_dbfs": rms_db,
        "peak_dbfs": peak_db,
        "crest_db": crest_db,
        "hook_delta_db": hook_delta_db,
        "silence_gaps": len(long_gaps),
        "max_silence_s": max_silence_s,
        "onset_rate_per_s": onset_rate,
        "warnings": warnings,
    }


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="multimodal audio cadence, loudness & silence audit")
    ap.add_argument("--audio", required=True, help="audio file (.wav native, or .mp3/.m4a/.mp4 via ffmpeg)")
    ap.add_argument("--transcribe", action="store_true", help="also transcribe via Groq Whisper (llm.py)")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args(argv)

    if not os.path.exists(a.audio):
        print(f"error: missing audio {a.audio}", file=sys.stderr)
        return 2

    tmp_dir = None
    try:
        wav_path = a.audio
        if not a.audio.lower().endswith(".wav"):
            tmp_dir = tempfile.mkdtemp(prefix="sovereign-ears-")
            wav_path = os.path.join(tmp_dir, "decoded.wav")
            _decode_to_wav(a.audio, wav_path)
        samples, sr = _read_wav(wav_path)
        res = analyse_audio(samples, sr)
        if a.transcribe:
            sys.path.insert(0, HERE)
            import llm  # noqa: PLC0415
            lines, err = llm.transcribe_audio(a.audio)
            res["transcript"] = {"lines": lines, "error": err}
    except Exception as exc:  # noqa: BLE001
        print(f"error: {exc}", file=sys.stderr)
        return 2
    finally:
        if tmp_dir:
            shutil.rmtree(tmp_dir, ignore_errors=True)

    if a.json:
        print(json.dumps(res, indent=1))
    else:
        print(f"\nEARS · {res['duration_s']}s · rms {res['rms_dbfs']} dBFS · peak {res['peak_dbfs']} dBFS · "
              f"crest {res['crest_db']} dB")
        print(f"  hook delta: {res['hook_delta_db']:+.1f} dB · silence gaps: {res['silence_gaps']} "
              f"(max {res['max_silence_s']}s) · onset cadence: {res['onset_rate_per_s']}/s")
        for w in res["warnings"]:
            print(f"  ! {w}")
        print()
    return 0 if not res["warnings"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
