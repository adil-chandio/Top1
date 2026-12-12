#!/usr/bin/env python3
"""
eyes.py — multimodal visual pacing, scene-cut density & static-hold detector.

Measures visual editing rhythm on local videos (via ffmpeg 2fps sampling) OR
pre-extracted frame sequences (--frames):
  - cuts_per_min       detected hard/soft visual transitions per minute
  - avg_shot_s         mean duration between visual cuts
  - first_cut_s        time to the very first visual hook cut (Shorts rule <= 2.5s)
  - longest_static_s   longest streak without significant visual change (> 4s = visual sag)
  - motion_q1..q4      visual motion energy curve across video quarters
  - vision_audit       optional `--vision` keyframe breakdown via llm.py (Gemini Vision)

Usage:
  python3 sovereign/eyes.py --frames frame01.png frame02.png ... [--fps 2.0]
  python3 sovereign/eyes.py --video cut.mp4 [--fps 2.0] [--vision] [--json]

Exit: 0 healthy visual pacing · 1 pacing warnings (slow first cut / static hold) · 2 bad input.
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import shutil
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))


def _load_frame_vec(path: str, size: tuple[int, int] = (96, 54)) -> np.ndarray:
    im = Image.open(path).convert("RGB").resize(size, Image.BILINEAR)
    return np.asarray(im, dtype=np.float32) / 255.0


def extract_frames_ffmpeg(video_path: str, out_dir: str, fps: float = 2.0) -> list[str]:
    exe = shutil.which("ffmpeg")
    if not exe:
        raise RuntimeError("ffmpeg not on PATH — pass pre-extracted --frames or install ffmpeg")
    pat = os.path.join(out_dir, "f_%05d.jpg")
    r = subprocess.run(
        [exe, "-hide_banner", "-loglevel", "error", "-i", video_path,
         "-vf", f"fps={fps},scale=192:108", "-q:v", "4", pat],
        capture_output=True, text=True, timeout=180,
    )
    if r.returncode != 0:
        raise RuntimeError(f"ffmpeg failed: {r.stderr.strip()[:160]}")
    return sorted(glob.glob(os.path.join(out_dir, "f_*.jpg")))


def analyse_frames(frame_paths: list[str], fps: float = 2.0, cut_thresh: float = 0.16) -> dict:
    if len(frame_paths) < 2:
        raise ValueError("need at least 2 frames to measure visual pacing")
    dt = 1.0 / max(fps, 0.1)
    vecs = [_load_frame_vec(p) for p in frame_paths]
    diffs = [float(np.abs(vecs[i + 1] - vecs[i]).mean()) for i in range(len(vecs) - 1)]

    cuts = [round((i + 1) * dt, 2) for i, d in enumerate(diffs) if d >= cut_thresh]
    dur_s = round(len(vecs) * dt, 2)
    cuts_per_min = round(len(cuts) / max(dur_s / 60.0, 1e-6), 2)
    first_cut_s = cuts[0] if cuts else None

    # Avg shot length and longest static hold (< 0.025 pixel diff)
    if cuts:
        bounds = [0.0] + cuts + [dur_s]
        shot_lens = [bounds[i + 1] - bounds[i] for i in range(len(bounds) - 1)]
        avg_shot_s = round(sum(shot_lens) / len(shot_lens), 2)
    else:
        avg_shot_s = dur_s

    static_run = 0
    max_static_run = 0
    for d in diffs:
        if d < 0.025:
            static_run += 1
            max_static_run = max(max_static_run, static_run)
        else:
            static_run = 0
    longest_static_s = round(max_static_run * dt, 2)

    # Quarter visual energy curve
    q_size = max(1, len(diffs) // 4)
    quarters = []
    for q in range(4):
        chunk = diffs[q * q_size:(q + 1) * q_size] if q < 3 else diffs[q * q_size:]
        quarters.append(round(sum(chunk) / max(len(chunk), 1), 4))

    warnings = []
    if first_cut_s is None or first_cut_s > 3.5:
        warnings.append(f"slow visual hook (first cut at {first_cut_s or 'never'}s > 3.5s)")
    if longest_static_s > 4.0:
        warnings.append(f"static visual hold of {longest_static_s}s (> 4.0s retention risk)")
    if dur_s <= 60.0 and cuts_per_min < 12.0:
        warnings.append(f"low short-form cut pace ({cuts_per_min:.1f} cuts/min < 12)")

    return {
        "frames": len(vecs),
        "fps": fps,
        "duration_s": dur_s,
        "cut_count": len(cuts),
        "cuts_per_min": cuts_per_min,
        "avg_shot_s": avg_shot_s,
        "first_cut_s": first_cut_s,
        "longest_static_s": longest_static_s,
        "mean_motion": round(sum(diffs) / len(diffs), 4),
        "motion_quarters": quarters,
        "cuts_s": cuts[:40],
        "warnings": warnings,
    }


def vision_sample_frames(frame_paths: list[str]) -> dict | None:
    sys.path.insert(0, HERE)
    import llm  # noqa: PLC0415
    if not llm.has_any_provider() or not frame_paths:
        return None
    picks = [frame_paths[0], frame_paths[len(frame_paths) // 2], frame_paths[-1]]
    picks = list(dict.fromkeys(picks))
    ans, _meta, _err = llm.complete_json(
        "Inspect these opening, midpoint, and closing video frames.\n"
        'Return JSON: {"visual_clarity": "high|medium|low", "onscreen_text": [str], "notes": str}',
        system="You are a documentary editor judging visual readability. JSON only.",
        images=picks,
        max_tokens=260,
        temperature=0.0,
    )
    return ans if isinstance(ans, dict) else None


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="multimodal visual pacing & cut cadence inspector")
    ap.add_argument("--video", default="", help="video file (requires ffmpeg)")
    ap.add_argument("--frames", nargs="+", default=None, help="explicit ordered frame images")
    ap.add_argument("--fps", type=float, default=2.0)
    ap.add_argument("--cut-thresh", type=float, default=0.16)
    ap.add_argument("--vision", action="store_true", help="include Gemini Vision storyboard audit")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args(argv)

    tmp_dir = None
    try:
        if a.frames:
            frames = a.frames
        elif a.video:
            if not os.path.exists(a.video):
                print(f"error: missing video {a.video}", file=sys.stderr)
                return 2
            tmp_dir = tempfile.mkdtemp(prefix="sovereign-eyes-")
            frames = extract_frames_ffmpeg(a.video, tmp_dir, fps=a.fps)
        else:
            ap.error("pass --video or --frames")

        res = analyse_frames(frames, fps=a.fps, cut_thresh=a.cut_thresh)
        if a.vision:
            vis = vision_sample_frames(frames)
            if vis:
                res["vision_audit"] = vis
    except Exception as exc:  # noqa: BLE001
        print(f"error: {exc}", file=sys.stderr)
        return 2
    finally:
        if tmp_dir:
            shutil.rmtree(tmp_dir, ignore_errors=True)

    if a.json:
        print(json.dumps(res, indent=1))
    else:
        print(f"\nEYES · {res['duration_s']}s · {res['cut_count']} cuts ({res['cuts_per_min']}/min) · "
              f"avg shot {res['avg_shot_s']}s")
        print(f"  first cut: {res['first_cut_s']}s · longest static: {res['longest_static_s']}s · "
              f"quarters motion: {res['motion_quarters']}")
        for w in res["warnings"]:
            print(f"  ! {w}")
        print()
    return 0 if not res["warnings"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
