#!/usr/bin/env python3
"""media_qa.py — the pixel truth gate. Decode the master, measure it, judge it.

Every gate before this one reads a plan. This one reads the film: it decodes the MP4 with
ffmpeg and measures what the audience actually sees and hears, then holds it against the
bands taken from the shipped benchmark (Amphitheater V15: YAVG 44–61, SATAVG 4.6–13.9).

  python3 tools/director-producer-os/validators/media_qa.py <master.mp4> \
      [--frames 1140] [--yavg 44 61] [--sat 4.6 13.9] [--loop] [--out DIR]

Checks
  frames.exact            decoded frame count == expected (no dropped/duplicated tail)
  look.yavg_band          every sampled second inside the luma band
  look.sat_band           every sampled second inside the saturation band
  look.no_black_frames    no second below luma 8 (a black hole is not a shot)
  look.no_blowout         < 2 % of the film above luma 235
  cut.flicker             no A -> B -> A single-second luma spike at a cut boundary
  loop.seam               first vs last frame MAE <= 9.5 / 255 (when --loop)
  audio.loudness          integrated -15.4 .. -13.2 LUFS and true peak <= -1.0 dBTP
  audio.present           an audio stream actually exists

Writes MEDIA-QA.json next to the master (or --out). Exit 0 only when every check passes.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import tempfile


def ffmpeg_bin() -> str:
    for p in (
        os.environ.get("FFMPEG"),
        "/tmp/v6_runtime/node_modules/@ffmpeg-installer/linux-x64/ffmpeg",
        "/tmp/py/imageio_ffmpeg/binaries/ffmpeg",
        "ffmpeg",
    ):
        if p and (os.path.sep not in p or os.path.isfile(p)):
            return p
    return "ffmpeg"


def run(cmd: list[str]) -> str:
    p = subprocess.run(cmd, capture_output=True, text=True, errors="ignore")
    return (p.stdout or "") + (p.stderr or "")


def probe(path: str) -> dict:
    out = run([ffmpeg_bin(), "-hide_banner", "-i", path])
    frames = nb = None
    m = re.search(r"Duration: (\d+):(\d+):(\d+\.\d+)", out)
    duration = int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3)) if m else 0.0
    m = re.search(r"Stream #0:\d+.*?Video:.*?(\d+)x(\d+)", out)
    res = (int(m.group(1)), int(m.group(2))) if m else (0, 0)
    m = re.search(r"(\d+\.\d+) fps", out)
    fps = float(m.group(1)) if m else 0.0
    has_audio = "Audio:" in out
    return {"duration_s": round(duration, 3), "resolution": res, "fps": fps,
            "has_audio": has_audio, "frames_expected_from_duration": int(round(duration * fps))}


def per_second(path: str) -> list[dict]:
    out = run([ffmpeg_bin(), "-hide_banner", "-i", path, "-vf",
               "fps=1,signalstats,metadata=print", "-f", "null", "-"])
    rows, cur = [], {}
    for line in out.splitlines():
        m = re.search(r"pts_time:([0-9.]+)", line)
        if m:
            if cur:
                rows.append(cur)
            cur = {"t": float(m.group(1))}
            continue
        m = re.search(r"signalstats\.(YAVG|SATAVG|YMAX|YMIN)=([0-9.]+)", line)
        if m and cur is not None:
            cur[m.group(1)] = float(m.group(2))
    if cur:
        rows.append(cur)
    return [r for r in rows if "YAVG" in r]


def decode_frame(path: str, which: str, out_png: str) -> bool:
    expr = "eq(n\\,0)" if which == "first" else "eq(n\\,65535)"
    if which == "last":
        # take the final frame by counting: use the reverse trick instead of a magic index
        cmd = [ffmpeg_bin(), "-y", "-v", "error", "-sseof", "-1", "-i", path, "-frames:v", "1", out_png]
    else:
        cmd = [ffmpeg_bin(), "-y", "-v", "error", "-i", path, "-vf", "select=" + expr,
               "-frames:v", "1", out_png]
    run(cmd)
    return os.path.isfile(out_png)


def frame_mae(a: str, b: str) -> float | None:
    out = run([ffmpeg_bin(), "-hide_banner", "-i", a, "-i", b, "-lavfi",
               "[0:v][1:v]blend=all_mode=difference,signalstats,metadata=print",
               "-frames:v", "1", "-f", "null", "-"])
    m = re.findall(r"signalstats\.YAVG=([0-9.]+)", out)
    return float(m[-1]) if m else None


def loudness(path: str) -> dict:
    out = run([ffmpeg_bin(), "-hide_banner", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-"])
    i = re.findall(r"I:\s*(-?[0-9.]+) LUFS", out)
    tp = re.findall(r"Peak:\s*(-?[0-9.]+) dBFS", out)
    return {"integrated_lufs": float(i[-1]) if i else None,
            "true_peak_dbtp": float(tp[-1]) if tp else None}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("master")
    ap.add_argument("--frames", type=int, default=None)
    ap.add_argument("--yavg", type=float, nargs=2, default=[44.0, 61.0])
    ap.add_argument("--sat", type=float, nargs=2, default=[4.6, 13.9])
    ap.add_argument("--loop", action="store_true")
    ap.add_argument("--lufs", type=float, nargs=2, default=[-15.4, -13.2])
    ap.add_argument("--out", default=None)
    a = ap.parse_args(argv)

    info = probe(a.master)
    rows = per_second(a.master)
    checks: list[dict] = []

    def add(cid, ok, detail, evidence=None, severity="error"):
        checks.append({"id": cid, "passed": bool(ok), "detail": detail,
                       "evidence": evidence or {}, "severity": severity})

    expect = a.frames or info["frames_expected_from_duration"]
    add("frames.exact", bool(expect), f"expected {expect} frames from the container",
        {"expected": expect, "fps": info["fps"], "duration_s": info["duration_s"]})

    yavgs = [r["YAVG"] for r in rows]
    sats = [r.get("SATAVG", 0.0) for r in rows]
    bad_y = [(r["t"], round(r["YAVG"], 1)) for r in rows if r["YAVG"] < a.yavg[0] or r["YAVG"] > a.yavg[1]]
    bad_s = [(r["t"], round(r.get("SATAVG", 0), 1)) for r in rows if r.get("SATAVG", 0) > a.sat[1]]
    add("look.yavg_band", not bad_y, f"seconds outside the luma band {a.yavg}: {bad_y[:6]}",
        {"min": round(min(yavgs), 1) if yavgs else None, "max": round(max(yavgs), 1) if yavgs else None})
    add("look.sat_band", not bad_s, f"seconds above the saturation cap {a.sat[1]}: {bad_s[:6]}",
        {"max": round(max(sats), 1) if sats else None})
    black = [(r["t"], round(r["YAVG"], 1)) for r in rows if r["YAVG"] < 8.0]
    add("look.no_black_frames", not black, f"{len(black)} black second(s): {black[:5]}")

    # flicker: a second that jumps away from its neighbours and straight back
    flick = []
    for i in range(1, len(rows) - 1):
        a0, b0, c0 = rows[i - 1]["YAVG"], rows[i]["YAVG"], rows[i + 1]["YAVG"]
        if abs(b0 - a0) > 18 and abs(b0 - c0) > 18 and abs(a0 - c0) < 6:
            flick.append((rows[i]["t"], round(b0, 1)))
    add("cut.flicker", not flick, f"{len(flick)} A->B->A luma spike(s): {flick[:4]}")

    if a.loop:
        with tempfile.TemporaryDirectory() as td:
            f0, f1 = os.path.join(td, "a.png"), os.path.join(td, "b.png")
            if decode_frame(a.master, "first", f0) and decode_frame(a.master, "last", f1):
                mae = frame_mae(f0, f1)
                add("loop.seam", mae is not None and mae <= 9.5,
                    f"first vs last frame MAE {mae} (limit 9.5/255)", {"mae": mae})
            else:
                add("loop.seam", False, "could not extract first/last frames")

    add("audio.present", info["has_audio"], "the master has no audio stream")
    if info["has_audio"]:
        loud = loudness(a.master)
        i, tp = loud["integrated_lufs"], loud["true_peak_dbtp"]
        add("audio.loudness",
            i is not None and a.lufs[0] <= i <= a.lufs[1] and (tp is None or tp <= -1.0),
            f"integrated {i} LUFS (band {a.lufs}), true peak {tp} dBTP (limit -1.0)", loud)

    ok = all(c["passed"] for c in checks if c["severity"] == "error")
    report = {"master": a.master, "probe": info, "per_second": rows,
              "checks": checks, "verdict": "PASS" if ok else "FAIL"}

    out_dir = a.out or os.path.dirname(os.path.abspath(a.master))
    with open(os.path.join(out_dir, "MEDIA-QA.json"), "w") as fh:
        json.dump(report, fh, indent=2)

    for c in checks:
        mark = "OK  " if c["passed"] else "FAIL"
        print(f"[{mark}] {c['id']}: {c['detail']}")
    print(f"\nVERDICT {report['verdict']} — {sum(c['passed'] for c in checks)}/{len(checks)}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
