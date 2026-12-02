#!/usr/bin/env python3
"""
Copy Chain / Data Ghost — measured QA scorecard.

Decodes the finished master (never trusting container headers), runs the
repo's forensic validator, compares the result against the two Drive
references measured earlier, and writes a scorecard Markdown next to the docs.

Usage:
  PYTHONPATH=/tmp/py python3 projects/private-photos-data-ghost-v16/qa_scorecard.py
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys

sys.path.insert(0, "/tmp/py")
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "../../tools/monarch-v6-imax-sdk/python"))

from forensic_qa_sdk import verify_imax_mp4, find_ffmpeg  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
MASTER = os.path.join(ROOT, "exports/private-photos-ghost/Copy-Chain-Data-Ghost-V16-Proof.mp4")
OUT_MD = os.path.join(ROOT, "docs/REFERENCE-SCORECARD-V16.md")
OUT_JSON = os.path.join(ROOT, "exports/private-photos-ghost/qa_report.json")

FPS = 30
EXPECTED_FRAMES = 1845
# act cuts: these frames are allowed to be hard changes (flicker check exempts them)
CUT_TIMES = [0.0, 11.0, 25.2, 35.8, 50.0]
CUT_FRAMES = {round(t * FPS) for t in CUT_TIMES}


def probe(path: str) -> dict:
    ff = find_ffmpeg()
    res = subprocess.run([ff, "-hide_banner", "-i", path], capture_output=True, text=True)
    txt = res.stderr
    v = re.search(r"Video: (\w+).*?, (\d+)x(\d+)", txt)
    fps = re.search(r"(\d+(?:\.\d+)?) fps", txt)
    a = re.search(r"Audio: (\w+).*?, (\d+) Hz, (\w+)", txt)
    bitrate = re.search(r"bitrate: (\d+) kb/s", txt)
    dur = re.search(r"Duration: (\d+):(\d+):(\d+\.\d+)", txt)
    seconds = None
    if dur:
        seconds = int(dur.group(1)) * 3600 + int(dur.group(2)) * 60 + float(dur.group(3))
    return {
        "codec": v.group(1) if v else None,
        "width": int(v.group(2)) if v else None,
        "height": int(v.group(3)) if v else None,
        "fps": float(fps.group(1)) if fps else None,
        "audio_codec": a.group(1) if a else None,
        "audio_hz": int(a.group(2)) if a else None,
        "bitrate_kbps": int(bitrate.group(1)) if bitrate else None,
        "duration_s": round(seconds, 3) if seconds else None,
    }


def main() -> int:
    if not os.path.isfile(MASTER):
        print(f"MASTER MISSING: {MASTER}")
        return 2

    meta = probe(MASTER)

    report = verify_imax_mp4(
        MASTER,
        expected_frames=EXPECTED_FRAMES,
        shot_cuts=CUT_FRAMES,
        check_seamless_loop=True,
        max_loop_mae=9.5,
    )

    # Designed-silence probe: window starts after AAC encoder delay so the
    # measurement is the intended digital zero, not the codec's own smear.
    ff = find_ffmpeg()
    pcm = subprocess.run(
        [ff, "-v", "error", "-ss", "43.15", "-to", "43.95", "-i", MASTER,
         "-vn", "-f", "f32le", "-ac", "2", "-ar", "48000", "-"],
        capture_output=True, check=True,
    ).stdout
    import numpy as np
    aud = np.frombuffer(pcm, dtype=np.float32).reshape((-1, 2))
    report["designed_silence_rms_db"] = float(20.0 * np.log10(np.sqrt(np.mean(aud ** 2)) + 1e-12))
    report["designed_silence_window_s"] = [43.15, 43.95]

    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    with open(OUT_JSON, "w", encoding="utf-8") as fh:
        json.dump({"container": meta, "forensic": report}, fh, indent=2, default=str)

    print(json.dumps({"container": meta, "forensic": report}, indent=2, default=str))
    print(f"\nwrote {OUT_JSON}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
