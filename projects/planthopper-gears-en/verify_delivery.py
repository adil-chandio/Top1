#!/usr/bin/env python3
"""Verify the rendered English MP4: container, streams, frame count, loudness, non-blank samples."""
from __future__ import annotations
import json, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PROJ = Path(__file__).resolve().parent
FFMPEG = "/tmp/py/imageio_ffmpeg/binaries/ffmpeg-linux-x86_64-v9.0.2"
VIDEO = PROJ / "final/planthopper-gears-en.mp4"

def run(args):
    return subprocess.run(args, capture_output=True, text=True)

def main():
    if not VIDEO.exists():
        print(json.dumps({"ok": False, "error": f"missing {VIDEO}"}))
        return 2
    info = run([FFMPEG, "-hide_banner", "-i", str(VIDEO)])
    err = info.stderr
    dur_m = re.search(r"Duration:\s*(\d+):(\d+):(\d+\.\d+)", err)
    duration = None
    if dur_m:
        h, m, s = dur_m.groups(); duration = int(h) * 3600 + int(m) * 60 + float(s)
    v_m = re.search(r"Video:\s*(\w+)[^\n]*?(\d{3,5})x(\d{3,5})[^\n]*?([\d.]+)\s*fps", err)
    a_m = re.search(r"Audio:\s*(\w+)[^\n]*?(\d+)\s*Hz,\s*(\w+)", err)
    video = {"codec": v_m.group(1), "width": int(v_m.group(2)), "height": int(v_m.group(3)), "fps": float(v_m.group(4))} if v_m else None
    audio = {"codec": a_m.group(1), "rate": int(a_m.group(2)), "channels": a_m.group(3)} if a_m else None

    count = run([FFMPEG, "-hide_banner", "-i", str(VIDEO), "-map", "0:v:0", "-c", "copy", "-f", "null", "-"])
    frames = None
    m = re.search(r"frame=\s*(\d+)", count.stderr)
    if m: frames = int(m.group(1))

    loud_raw = run([FFMPEG, "-hide_banner", "-i", str(VIDEO), "-map", "0:a:0", "-af", "loudnorm=I=-14.2:TP=-1.2:LRA=9:print_format=json", "-f", "null", "-"])
    lm = re.search(r"\{\s*\"input_i\".*?\}", loud_raw.stderr, re.S)
    loud = json.loads(lm.group(0)) if lm else {}

    sample_dir = PROJ / "final/verification-frames"
    sample_dir.mkdir(parents=True, exist_ok=True)
    samples = []
    for t in [1.0, 17.0, 29.0, 42.0, 54.0, 65.0, 72.0, 79.0, 84.0]:
        out = sample_dir / f"frame-{t:05.1f}.png"
        run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", str(t), "-i", str(VIDEO), "-frames:v", "1", str(out)])
        if out.exists():
            from PIL import Image
            import numpy as np
            a = np.asarray(Image.open(out).convert("RGB")).astype(float)
            samples.append({"t": t, "mean": np.round(a.mean(axis=(0, 1)), 2).tolist(), "std": round(float(a.std()), 2),
                            "nonBlack": round(float((a.max(axis=2) > 20).mean()), 3)})
    result = {
        "schema": "planthopper-gears-en-delivery-verification/v1",
        "file": str(VIDEO),
        "bytes": VIDEO.stat().st_size,
        "durationSec": duration,
        "video": video,
        "audio": audio,
        "decodedFrames": frames,
        "audioLoudness": {k: float(loud[k]) for k in ("input_i", "input_tp", "input_lra") if k in loud},
        "samples": samples,
    }
    result["ok"] = bool(
        duration and abs(duration - 85.0) < 0.15 and video and video["width"] == 1080 and video["height"] == 1920
        and abs(video["fps"] - 24) < 0.01 and frames == 2040 and audio and audio["rate"] == 48000
        and loud and -15.5 <= float(loud.get("input_i", -99)) <= -13.0 and float(loud.get("input_tp", 0)) <= -0.5
        and all(s["std"] > 8 and s["nonBlack"] > 0.03 for s in samples)
    )
    (PROJ / "final/verification.json").write_text(json.dumps(result, indent=2))
    print(json.dumps(result, indent=2))
    return 0 if result["ok"] else 1

if __name__ == "__main__":
    raise SystemExit(main())
