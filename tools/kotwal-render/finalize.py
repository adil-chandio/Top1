#!/usr/bin/env python3
"""finalize: bake type -> encode mp4 -> verify -> contact sheet."""
import os, sys, subprocess, glob, json
sys.path.insert(0, "/tmp/py")
sys.path.insert(0, "/home/user/Top1/tools/monarch-v6-imax-sdk/python")
from PIL import Image
from audio_imax_dsp import find_ffmpeg

FF = find_ffmpeg()
TAG = os.environ.get("TAG", "kotwal_v14")
VER = os.environ.get("VER", "V14")
FR = f"/tmp/{TAG}/frames"
OV = f"/tmp/{TAG}/overlays"
BK = f"/tmp/{TAG}/baked"
EXP = os.environ.get("EXP", "/home/user/Top1/exports/kotwal-danda-v14-singularity")
AUD = os.path.join(EXP, f"Kotwal-Danda-{VER}-master.wav")
OUT = os.path.join(EXP, f"Kotwal-Danda-{VER}.mp4")
FPS, N = 30, 1200
os.makedirs(BK, exist_ok=True)

# ---- 1. bake overlays onto frames -----------------------------------------
ovs = {os.path.basename(p)[1:6]: p for p in glob.glob(os.path.join(OV, "o*.png"))}
print(f"[bake] {len(ovs)} overlays")
for n, o in sorted(ovs.items()):
    fr = os.path.join(FR, f"f{n}.png")
    dst = os.path.join(BK, f"b{n}.png")
    if not os.path.exists(fr) or os.path.exists(dst):
        continue
    base = Image.open(fr).convert("RGBA")
    ov = Image.open(o).convert("RGBA")
    if ov.size != base.size:
        ov = ov.resize(base.size, Image.LANCZOS)
    Image.alpha_composite(base, ov).convert("RGB").save(dst)

# ---- 2. assemble the input list: baked where it exists, raw elsewhere -----
have = sorted(int(os.path.basename(p)[1:6]) for p in glob.glob(os.path.join(BK, "b*.png")))
print(f"[bake] baked {len(have)} of {N}")
lst = f"/tmp/{TAG}/frames_seq.txt"
missing = []
with open(lst, "w") as f:
    for i in range(N):
        src = os.path.join(BK, f"b{i:05d}.png")
        if not os.path.exists(src):
            src = os.path.join(FR, f"f{i:05d}.png")
        if not os.path.exists(src):
            missing.append(i)
            continue
        f.write(f"file '{src}'\n")
print(f"[seq] {N - len(missing)} frames, missing {len(missing)}")

# ---- 3. encode ------------------------------------------------------------
cmd = [FF, "-y", "-hide_banner", "-loglevel", "error",
       "-f", "concat", "-safe", "0", "-r", str(FPS), "-i", lst,
       "-i", AUD,
       "-map", "0:v", "-map", "1:a",
       "-c:v", "libx264", "-preset", "slow", "-crf", "16",
       "-profile:v", "high", "-level", "4.2", "-pix_fmt", "yuv420p",
       "-x264-params", "keyint=60:min-keyint=30:scenecut=0",
       "-r", str(FPS), "-fps_mode", "cfr",
       "-c:a", "aac", "-b:a", "320k", "-ar", "48000", "-ac", "2",
       "-movflags", "+faststart",
       "-t", f"{len(have and range(N)) and N/FPS:.3f}",
       OUT]
print("[encode]", OUT)
r = subprocess.run(cmd)
print("[encode] rc", r.returncode)
if r.returncode == 0:
    print("[encode]", os.path.getsize(OUT), "bytes")

# ---- 4. verify -----------------------------------------------------------
pr = subprocess.run([FF, "-hide_banner", "-i", OUT], capture_output=True, text=True)
for line in pr.stderr.splitlines():
    if "Duration" in line or "Stream #" in line:
        print("[verify]", line.strip())
pr2 = subprocess.run([FF, "-hide_banner", "-nostats", "-i", OUT, "-af", "ebur128=peak=true",
                      "-f", "null", "-"], capture_output=True, text=True)
tail = pr2.stderr.splitlines()
for line in tail[-14:]:
    if any(k in line for k in ("I:", "Peak:", "LRA:")):
        print("[loudness]", line.strip())

# ---- 5. contact sheet ----------------------------------------------------
sheet = Image.new("RGB", (1080, 1280))
cols, w, h = 6, 180, 320
for idx, f in enumerate(range(0, N, max(1, N // 24))[:24]):
    src = os.path.join(BK, f"b{f:05d}.png")
    if not os.path.exists(src):
        src = os.path.join(FR, f"f{f:05d}.png")
    if not os.path.exists(src):
        continue
    sheet.paste(Image.open(src).resize((w, h)), ((idx % cols) * w, (idx // cols) * h))
sheet.save(os.path.join(EXP, f"Kotwal-Danda-{VER}-contact-sheet.png"))
print("[sheet] done")
