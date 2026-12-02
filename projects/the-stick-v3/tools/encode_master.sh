#!/usr/bin/env bash
# encode_master.sh — frames to the master file, then measure it.
#   30 fps · H.264 High · CRF 16 · yuv420p · faststart · 1080x1920
set -euo pipefail
ROOT=/home/user/Top1
FRAMES="$ROOT/projects/the-stick-v3/video_full/frames"
OUT="$ROOT/projects/the-stick-v3/video_full/THE-STICK_42s_master_v1.mp4"
FF=/tmp/v6_runtime/node_modules/@ffmpeg-installer/linux-x64/ffmpeg
N=$(ls "$FRAMES"/f_*.jpg | wc -l)
echo "[encode] $N frames"
"$FF" -hide_banner -y -framerate 30 -i "$FRAMES/f_%05d.jpg" \
  -c:v libx264 -preset slow -crf 16 -pix_fmt yuv420p -profile:v high -level 4.2 \
  -movflags +faststart -an "$OUT"
ls -la "$OUT"
"$FF" -hide_banner -i "$OUT" 2>&1 | grep -E "Duration|Stream #"
