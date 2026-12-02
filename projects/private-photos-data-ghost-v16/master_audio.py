#!/usr/bin/env python3
"""
Two-pass EBU R128 mastering for the proof film.

Pass 1 measures the raw mix, pass 2 applies linear loudnorm to
-14.0 LUFS integrated with a -1.0 dBTP ceiling. The result is what the render
CLI muxes, so the exported MP4's loudness is reproducible, not hand-tuned.

Usage: PYTHONPATH=/tmp/py python3 projects/private-photos-data-ghost-v16/master_audio.py
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys

sys.path.insert(0, "/tmp/py")
from imageio_ffmpeg import get_ffmpeg_exe  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
SRC = os.path.join(ROOT, "exports/private-photos-ghost/raw_mix.wav")
DST = os.path.join(ROOT, "exports/private-photos-ghost/master_mix.wav")
TARGET_I, TARGET_TP, TARGET_LRA = -14.0, -1.0, 7.0


def run(args: list[str]) -> subprocess.CompletedProcess:
    return subprocess.run(args, capture_output=True, text=True, check=True)


def main() -> int:
    ff = get_ffmpeg_exe()
    if not os.path.isfile(SRC):
        print(f"missing {SRC} — run audio_mix.py first")
        return 2

    probe = run([ff, "-hide_banner", "-nostats", "-i", SRC,
                 "-af", f"loudnorm=I={TARGET_I}:TP={TARGET_TP}:LRA={TARGET_LRA}:print_format=json",
                 "-f", "null", "-"])
    blob = probe.stderr[probe.stderr.index("{"): probe.stderr.rindex("}") + 1]
    m = json.loads(blob)

    filt = (f"loudnorm=I={TARGET_I}:TP={TARGET_TP}:LRA={TARGET_LRA}"
            f":measured_I={m['input_i']}:measured_TP={m['input_tp']}"
            f":measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}"
            f":offset={m['target_offset']}:linear=true")

    run([ff, "-y", "-hide_banner", "-loglevel", "error", "-i", SRC,
         "-af", filt, "-ar", "48000", "-ac", "2", DST])

    check = run([ff, "-hide_banner", "-nostats", "-i", DST,
                 "-af", "ebur128=peak=true", "-f", "null", "-"])
    i_match = re.findall(r"I:\s*(-?\d+\.\d+)\s*LUFS", check.stderr)
    tp_match = re.findall(r"Peak:\s*(-?\d+\.\d+)\s*dBFS", check.stderr)
    print(f"master: {DST}")
    print(f"  integrated {i_match[-1]} LUFS   true peak {tp_match[-1]} dBFS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
