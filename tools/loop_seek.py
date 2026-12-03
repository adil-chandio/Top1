#!/usr/bin/env python3
"""LOOP SEEK — find where a looping film should actually be cut, and say what the seam costs.

Why: our tightest remaining gate is the seamless-loop MAE (`verify_imax_mp4`, ceiling 6.0 on the
stick-paradox master, currently 4.964). We measure the seam, we have never *searched* for a better
one. This closes that gap with the technique in Moh4696/open-3d-skills `motion-assets/loop_check.py`
(MIT): score every candidate tail frame against frame 0, and report the frame that would loop clean.

Deliberate difference from that script: no cv2/ffprobe (this sandbox has neither). Frames come out of
ffmpeg as raw `gray` at a pinned analysis width, so the same code runs anywhere ffmpeg runs.

CONTRACT WARNING (studio-specific, read before using --fix): our masters are frozen — 1,380 frames
/ 46.00 s, the VO mix is cut to the same grid, and Gate 1 asserts the frame count. So the default
here is `--plan`: it never edits the file. If the best cut is not the last frame, the correct fix is
to close the *animation* (match the tail pose to the head pose) or re-render with the pose delta
baked, not to trim a delivered master and desynchronise the audio. `--fix` exists for loops that are
reel/preview material (background plates, HUD beds, product reels) where duration is not a contract.

    python3 tools/loop_seek.py in.mp4 [--plan] [--search 4.0] [--width 320] [--json out.json]
    python3 tools/loop_seek.py in.mp4 --fix loop.mp4 [--blend 8] [--keep-audio]
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys

import numpy as np

try:  # the studio's ffmpeg (imageio-ffmpeg) if the system one is missing
    import imageio_ffmpeg

    FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
except Exception:  # pragma: no cover
    FFMPEG = "ffmpeg"


def _run(cmd, check=True, **kw):
    return subprocess.run(cmd, check=check, capture_output=True, **kw)


def decode_gray(path: str, width: int = 320, max_frames: int = 20000):
    """Return (fps, [HxW uint8 frames]) sampled from the whole clip."""
    probe = subprocess.run([FFMPEG, "-hide_banner", "-i", path], capture_output=True, text=True)
    txt = probe.stderr or ""
    fps = 30.0
    for tok in txt.split():
        if tok.endswith("fps"):
            try:
                fps = float(tok.replace("fps", ""))
                break
            except ValueError:
                pass
    # first pass: geometry
    p = _run([FFMPEG, "-v", "error", "-i", path, "-frames:v", "1", "-vf", f"scale={width}:-2",
              "-pix_fmt", "gray", "-f", "rawvideo", "-"], check=False)
    if len(p.stdout) == 0:
        raise SystemExit(f"could not decode {path} with {FFMPEG}")
    h = len(p.stdout) // width
    proc = subprocess.run([FFMPEG, "-v", "error", "-i", path, "-vf", f"scale={width}:-2",
                           "-pix_fmt", "gray", "-f", "rawvideo", "-"], capture_output=True)
    blob = np.frombuffer(proc.stdout, dtype=np.uint8)
    n = min(max_frames, blob.size // (h * width))
    frames = blob[: n * h * width].reshape(n, h, width).copy()
    return fps, frames, h * width


def mae(a: np.ndarray, b: np.ndarray) -> float:
    return float(np.abs(a.astype(np.int32) - b.astype(np.int32)).mean())


def analyse(path: str, width: int = 320, search_s: float = 4.0):
    fps, fr, _ = decode_gray(path, width)
    n = len(fr)
    head = fr[0]
    tail = fr[-1]
    current = mae(head, tail)
    window = max(2, int(round(search_s * fps)))
    lo = max(1, n - window)
    scores = np.array([mae(head, fr[k]) for k in range(lo, n)])
    best_rel = int(np.argmin(scores))
    best = {"frame": lo + best_rel, "mae": round(float(scores[best_rel]), 4),
            "cut_frames_dropped": n - 1 - (lo + best_rel)}
    # second option: move the head instead of the tail (rarely better, but free to check)
    head_scores = np.array([mae(fr[k], tail) for k in range(1, min(window, n - 1))])
    best_head_rel = int(np.argmin(head_scores))
    best_head = {"frame": 1 + best_head_rel, "mae": round(float(head_scores[best_head_rel]), 4)}
    span = mae(head, fr[max(1, n // 2)])
    return {
        "file": os.path.basename(path),
        "frames": n,
        "fps": round(fps, 6),
        "duration_s": round(n / fps, 4),
        "analysis_width": width,
        "loop_mae_current": round(current, 4),
        "loop_mae_best_tail": best,
        "loop_mae_best_head": best_head,
        "gain_vs_current": round(current - best["mae"], 4),
        "midpoint_mae": round(span, 4),           # tells a drift seam from a content seam
        "verdict": verdict(current, best["mae"], span),
    }


def verdict(current: float, best: float, mid: float) -> str:
    if current <= 2.0:
        return "invisible: under the ~2.0 threshold, ship it"
    if mid > current * 1.8:
        return ("content step, not drift: the frames are simply different shots - "
                "no cut fixes this, the shot itself needs a loop-back pose")
    if best < current * 0.6:
        return (f"searchable: a cut at the best tail frame would take {current:.2f} -> {best:.2f} "
                f"(close the animation instead of trimming a contracted master)")
    return f"drift, already near-optimal (best possible {best:.2f} vs {current:.2f}) - fix by pose, not by cut"


def fix(path: str, out: str, blend: int = 8, keep_audio: bool = False, width=320, search_s=4.0):
    fps, fr, _ = decode_gray(path, width)
    n = len(fr)
    window = max(2, int(round(search_s * fps)))
    lo = max(1, n - window)
    scores = [mae(fr[0], fr[k]) for k in range(lo, n)]
    cut = lo + int(np.argmin(scores))
    if cut <= 1:
        print("already optimal at frame 1; nothing to cut")
        return None
    dur = cut / fps
    cmd = [FFMPEG, "-y", "-v", "error", "-i", path, "-t", f"{dur:.6f}"]
    if not keep_audio:
        cmd += ["-an"]
    if blend > 0:
        # cross-fade the tail blend frames into the head so small drift disappears optically
        cmd += ["-vf", f"fade=t=out:st={max(0.0, dur - blend / fps):.4f}:d={blend / fps:.4f},"
                       f"fade=t=in:st=0:d={blend / fps:.4f}"]
    cmd += ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p"]
    cmd += ["-c:a", "copy"] if keep_audio else []
    cmd += [out]
    _run(cmd, check=False)
    return {"out": out, "kept_frames": cut, "duration_s": round(dur, 4), "blend_frames": blend}


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("--width", type=int, default=320)
    ap.add_argument("--search", type=float, default=4.0, help="tail seconds to scan for a better cut")
    ap.add_argument("--json", default="")
    ap.add_argument("--fix", default="", help="write a re-cut loop to this path (never use on a contracted master)")
    ap.add_argument("--blend", type=int, default=8)
    ap.add_argument("--keep-audio", action="store_true")
    ap.add_argument("--max-mae", type=float, default=0.0, help="exit 1 above this seam score (gate mode)")
    args = ap.parse_args(argv)

    rep = analyse(args.video, args.width, args.search)
    print(json.dumps(rep, indent=1))
    if args.fix:
        f = fix(args.video, args.fix, args.blend, args.keep_audio, args.width, args.search)
        if f:
            print("FIXED", json.dumps(f))
            rep["fixed"] = f
    if args.json:
        os.makedirs(os.path.dirname(os.path.abspath(args.json)), exist_ok=True)
        json.dump(rep, open(args.json, "w"), indent=1)
        print("wrote", args.json)
    if args.max_mae and rep["loop_mae_current"] > args.max_mae:
        print(f"SEAM TOO STRONG: loop_mae {rep['loop_mae_current']} > {args.max_mae}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
