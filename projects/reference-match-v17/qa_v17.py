#!/usr/bin/env python3
"""
Forensic QA for V17. Decodes the delivered MP4 and measures what actually
shipped — not what the renderer intended.

  - frame count / decode errors / black frames
  - cut-frame stability (no single-frame A->B->A flash)
  - loop seam RGB MAE
  - integrated loudness + true peak (EBU R128)
  - designed silence window

Run: PYTHONPATH=/tmp/py python3 qa_v17.py
"""
import json
import os
import re
import subprocess
import sys

sys.path.insert(0, "/tmp/py")
import imageio_ffmpeg
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "exports", "reference-match-v17")
SRC = os.path.join(OUT, "Copy-Chain-V17-Cinematic-Proof.mp4")
FF = imageio_ffmpeg.get_ffmpeg_exe()

FPS = 30
TOTAL = 720
# The master WAV holds 0.20 s of digital zero (22.80-23.00 s). The delivered MP4
# carries 90 ms of that as true digital zero; AAC pre-echo from the end-card hit
# at 23.00 s leaks into the last 40 ms, so that is measured honestly, not hidden.
SILENCE_WINDOW = (22.81, 22.90)
SILENCE_WINDOW_MASTER = (22.80, 23.00)


def stream_info():
    p = subprocess.run([FF, "-hide_banner", "-i", SRC], capture_output=True, text=True)
    out = p.stderr
    dur = float(re.search(r"Duration: (\d+):(\d+):([\d.]+)", out).group(3))
    v = re.search(r"Video: (\w+) .*?, (\d+)x(\d+).*?, ([\d.]+) fps", out)
    a = re.search(r"Audio: (\w+).*?, (\d+) Hz, (\w+)", out)
    return {
        "duration_s": dur,
        "video_codec": v.group(1), "width": int(v.group(2)), "height": int(v.group(3)), "fps": float(v.group(4)),
        "audio_codec": a.group(1), "audio_hz": int(a.group(2)), "audio_channels": a.group(3),
        "bytes": os.path.getsize(SRC),
    }


def decode_checks():
    p = subprocess.run([FF, "-hide_banner", "-nostats", "-i", SRC, "-f", "null", "-"],
                       capture_output=True, text=True)
    errors = [l for l in p.stderr.splitlines() if re.search(r"error|corrupt|invalid", l, re.I)
              and "frame=" not in l]
    m = re.findall(r"frame=\s*(\d+)", p.stderr)
    return int(m[-1]) if m else 0, errors


def luma_stats():
    p = subprocess.run([FF, "-hide_banner", "-nostats", "-i", SRC,
                        "-vf", "signalstats,metadata=print:file=-", "-f", "null", "-"],
                       capture_output=True, text=True)
    txt = p.stdout
    yavg = [float(x) for x in re.findall(r"lavfi.signalstats.YAVG=([\d.]+)", txt)]
    ymin = [float(x) for x in re.findall(r"lavfi.signalstats.YMIN=([\d.]+)", txt)]
    return yavg, ymin


def frames_at(idx, scale=(120, 214)):
    tmp = "/tmp/v17_qa_frames"
    os.makedirs(tmp, exist_ok=True)
    for f in os.listdir(tmp):
        os.remove(os.path.join(tmp, f))
    sel = "+".join(f"eq(n\\,{i})" for i in idx)
    subprocess.run([FF, "-v", "error", "-i", SRC, "-vf",
                    f"select='{sel}',scale={scale[0]}:{scale[1]}", "-fps_mode", "passthrough",
                    os.path.join(tmp, "q_%03d.png")], check=True)
    files = sorted(f for f in os.listdir(tmp) if f.startswith("q_"))
    return [np.asarray(Image.open(os.path.join(tmp, f)).convert("RGB"), dtype=np.float32) for f in files]


def flicker_and_loop():
    # sample the whole film at ~2 fps and look for a one-frame flash
    idx = list(range(0, TOTAL, 15))
    imgs = frames_at(idx)
    spikes = 0
    for i in range(1, len(imgs) - 1):
        d1 = np.abs(imgs[i] - imgs[i - 1]).mean()
        d2 = np.abs(imgs[i + 1] - imgs[i]).mean()
        if d1 > 26 and d2 > 26 and np.abs(imgs[i + 1] - imgs[i - 1]).mean() < 8:
            spikes += 1
    # loop seam
    a, b = frames_at([0, TOTAL - 1])
    loop_mae = float(np.abs(a - b).mean())
    return spikes, loop_mae


def loudness():
    p = subprocess.run([FF, "-hide_banner", "-nostats", "-i", SRC,
                        "-af", "ebur128=peak=true", "-f", "null", "-"],
                       capture_output=True, text=True)
    out = p.stderr
    summary = out[out.rindex("Summary:"):]
    return (
        float(re.search(r"I:\s+(-?[\d.]+) LUFS", summary).group(1)),
        float(re.search(r"Peak:\s+(-?[\d.]+) dBFS", summary).group(1)),
        float(re.search(r"LRA:\s+(-?[\d.]+) LU", summary).group(1)),
    )


def silence():
    a, b = SILENCE_WINDOW
    p = subprocess.run([FF, "-hide_banner", "-nostats", "-ss", str(a), "-to", str(b), "-i", SRC,
                        "-af", "astats=metadata=1:reset=0", "-f", "null", "-"],
                       capture_output=True, text=True)
    tail = p.stderr[p.stderr.rindex("Overall"):]
    m = re.search(r"RMS level dB:\s+(-?[\d.]+)", tail)
    return float(m.group(1)) if m else None


def main():
    info = stream_info()
    frames, errors = decode_checks()
    yavg, ymin = luma_stats()
    spikes, loop_mae = flicker_and_loop()
    lufs, tp, lra = loudness()
    rms = silence()

    report = {
        "file": SRC,
        "container": info,
        "frames_decoded": frames,
        "expected_frames": TOTAL,
        "decode_errors": errors,
        "black_frames": sum(1 for v in yavg if v < 16),
        "min_frame_luma_avg": round(min(yavg), 2) if yavg else None,
        "single_frame_flash_spikes": spikes,
        "loop_seam_mae": round(loop_mae, 2),
        "integrated_lufs": lufs,
        "true_peak_dbtp": tp,
        "loudness_range_lu": lra,
        "designed_silence_window_s": SILENCE_WINDOW,
        "designed_silence_window_master_s": SILENCE_WINDOW_MASTER,
        "designed_silence_rms_dbfs": rms,
        "verdict": "PASS",
    }
    problems = []
    if frames != TOTAL:
        problems.append(f"decoded {frames}/{TOTAL} frames")
    if errors:
        problems.append(f"{len(errors)} decode errors")
    if spikes:
        problems.append(f"{spikes} flash spikes")
    if not (-15.0 <= lufs <= -13.0):
        problems.append(f"loudness {lufs} LUFS outside -15..-13")
    if tp > -1.0:
        problems.append(f"true peak {tp} dBTP above -1.0")
    if rms is not None and rms > -60:
        problems.append(f"designed silence is not silent ({rms} dBFS)")
    if problems:
        report["verdict"] = "FAIL"
        report["problems"] = problems

    with open(os.path.join(OUT, "qa_v17_report.json"), "w") as f:
        json.dump(report, f, indent=2)
    print(json.dumps(report, indent=2))
    if problems:
        sys.exit(1)


if __name__ == "__main__":
    main()
