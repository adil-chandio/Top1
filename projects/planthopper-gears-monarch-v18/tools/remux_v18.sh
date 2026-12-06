#!/bin/bash
set -euo pipefail
cd /home/user/Top1
FF=/tmp/py/imageio_ffmpeg/binaries/ffmpeg-linux-x86_64-v9.0.2
EXP=exports/planthopper-gears-monarch-v18/master

# Lossless video stream copy (-c:v copy): audio tuning NEVER re-encodes the 2,600-frame master!
$FF -v error -y \
  -i "$EXP/Master_VideoOnly_Planthopper_V18.mp4" \
  -i "$EXP/Master_Mix_Planthopper_V18.wav" \
  -map 0:v:0 -map 1:a:0 \
  -c:v copy \
  -c:a aac -b:a 320k -ar 48000 \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -metadata title="This Bug Has REAL GEARS in Its Legs — Monarch Cam V18 Ultra Monarch" \
  -metadata artist="Monarch Cam" \
  -metadata comment="Issus coleoptratus · Burrows & Sutton, Science 2013 (doi:10.1126/science.1240284) · FEA: Guilbert et al., Mechanics & Industry 2025 (CC-BY 4.0, doi:10.1051/meca/2025005) · Rapier 0.21 240Hz CCD · 1080x1920 30fps seamless loop" \
  -movflags +faststart \
  "$EXP/Planthopper_RealGears_UltraMonarch_V18.mp4"

cp "$EXP/Planthopper-Gears-Monarch-V18.srt" "$EXP/Planthopper_RealGears_UltraMonarch_V18.srt"
cp "$EXP/Planthopper-Gears-Monarch-V18.vtt" "$EXP/Planthopper_RealGears_UltraMonarch_V18.vtt"
ls -lh "$EXP/Planthopper_RealGears_UltraMonarch_V18."*
