#!/usr/bin/env python3
"""Composite: 3D frames + kinetic type overlays + audio master -> mp4."""
import os, sys, subprocess, json
sys.path.insert(0, "/tmp/py")
sys.path.insert(0, "/home/user/Top1/tools/monarch-v6-imax-sdk/python")
from audio_imax_dsp import find_ffmpeg

FF = find_ffmpeg()
FR = "/tmp/kotwal_v14/frames"
OV = "/tmp/kotwal_v14/overlays"
AUD = "/home/user/Top1/exports/kotwal-danda-v14-singularity/Kotwal-Danda-V14-master.wav"
OUT = sys.argv[1] if len(sys.argv) > 1 else "/home/user/Top1/exports/kotwal-danda-v14-singularity/Kotwal-Danda-V14.mp4"
N = int(sys.argv[2]) if len(sys.argv) > 2 else 1200
FPS = 30
probe = f'/tmp/kotwal_v14/probe_{N}.png'
subprocess.run([FF, "-y", "-hide_banner", "-loglevel", "error", "-i", os.path.join(FR, "f00000.png"),
                "-frames:v", "1", probe], check=True)
import struct
with open(probe, "rb") as f:
    f.read(16)
    w, h = struct.unpack(">II", f.read(8))
print(f"[compose] {w}x{h}, {N} frames")

# The overlay sequence is sparse (only where there is type), so it cannot be
# a numbered image sequence — feed the present frames with explicit durations
# via a concat demuxer instead.
import glob
ov_files = sorted(glob.glob(os.path.join(OV, "o*.png")))
listfile = "/tmp/kotwal_v14/overlay_list.txt"
if ov_files:
    with open(listfile, "w") as f:
        for p in ov_files:
            n = int(os.path.basename(p)[1:6])
            f.write(f"file '{p}'\n")
            f.write(f"duration {1.0/FPS:.6f}\n")
    ov_in = ["-f", "concat", "-safe", "0", "-i", listfile]
else:
    ov_in = []

cmd = [FF, "-y", "-hide_banner", "-loglevel", "error",
       "-framerate", str(FPS), "-start_number", "0", "-i", os.path.join(FR, "f%05d.png"),
       "-f", "image2", "-pattern_type", "none", "-framerate", str(FPS), "-i",
       "/tmp/kotwal_v14/blank.png",
       "-i", AUD,
       "-filter_complex",
       "[0:v]format=yuv444p[v0];"
       "[v0]null[vout]",
       "-map", "[vout]", "-map", "2:a",
       "-frames:v", str(N),
       "-c:v", "libx264", "-preset", "slow", "-crf", "16",
       "-profile:v", "high", "-level", "4.2", "-pix_fmt", "yuv420p",
       "-x264-params", "keyint=60:min-keyint=30:scenecut=0",
       "-fps_mode", "passthrough",
       "-c:a", "aac", "-b:a", "320k", "-ar", "48000", "-ac", "2",
       "-movflags", "+faststart",
       "-t", f"{N/FPS:.3f}",
       OUT]
print("[compose]", " ".join(cmd[:8]), "...")
r = subprocess.run(cmd)
print("[compose] rc", r.returncode, "->", OUT)
if r.returncode == 0:
    print("[compose]", os.path.getsize(OUT), "bytes")
