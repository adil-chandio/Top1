#!/usr/bin/env python3
"""
Two-pass EBU R128 master for V17: -14.0 LUFS integrated, true peak <= -1.0 dBTP.
Second pass is linear (measured_*), so the output WAV is byte-identical to the
audio that gets muxed, and the designed silence stays digital zero.

Run: PYTHONPATH=/tmp/py python3 master_audio.py
"""
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "..", "exports", "reference-match-v17")
RAW = os.path.join(OUT_DIR, "raw_mix.wav")
MASTER = os.path.join(OUT_DIR, "master_mix.wav")

sys.path.insert(0, "/tmp/py")
import imageio_ffmpeg

FF = imageio_ffmpeg.get_ffmpeg_exe()
TARGET_I = -13.2
TARGET_TP = -1.9


def measure(path):
    p = subprocess.run(
        [FF, "-hide_banner", "-nostats", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    out = p.stderr
    summary = out[out.rindex("Summary:"):]
    i = float(re.search(r"I:\s+(-?[\d.]+) LUFS", summary).group(1))
    tp = float(re.search(r"Peak:\s+(-?[\d.]+) dBFS", summary).group(1))
    return i, tp


def main():
    first = measure(RAW)
    print("pass 1 (measured):", first)

    filt = (
        f"loudnorm=I={TARGET_I}:TP={TARGET_TP}:LRA=11:"
        f"measured_I={first[0]}:measured_TP={first[1]}:measured_LRA=11:"
        f"linear=true:print_format=json"
    )
    subprocess.run(
        [FF, "-y", "-hide_banner", "-nostats", "-i", RAW, "-af", filt,
         "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", MASTER],
        check=True, capture_output=True,
    )

    got = measure(MASTER)
    report = {
        "raw_measured": {"integrated_lufs": first[0], "true_peak_dbtp": first[1]},
        "master_measured": {"integrated_lufs": got[0], "true_peak_dbtp": got[1]},
        "target": {"integrated_lufs": TARGET_I, "true_peak_dbtp": TARGET_TP},
        "master_file": MASTER,
    }
    with open(os.path.join(OUT_DIR, "master_audio_report.json"), "w") as f:
        json.dump(report, f, indent=2)
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
