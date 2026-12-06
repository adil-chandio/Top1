#!/bin/bash
set -euo pipefail
cd /home/user/Top1
FF=/tmp/py/imageio_ffmpeg/binaries/ffmpeg-linux-x86_64-v9.0.2
EXP=exports/planthopper-gears-monarch-v18/master
VIN="$EXP/Master_VideoOnly_Planthopper_V18.mp4"
VOUT="$EXP/Planthopper_RealGears_UltraMonarch_V18.mp4"

META=(
  -colorspace bt709 -color_primaries bt709 -color_trc bt709
  -metadata title="This Bug Has REAL GEARS in Its Legs — Monarch Cam V18 Ultra Monarch"
  -metadata artist="Monarch Cam"
  -metadata comment="Issus coleoptratus · Burrows & Sutton, Science 2013 (doi:10.1126/science.1240284) · FEA: Guilbert et al., Mechanics & Industry 2025 (CC-BY 4.0, doi:10.1051/meca/2025005) · Rapier 0.21 240Hz CCD · 1080x1920 30fps seamless loop"
  -movflags +faststart
)

# 1) Lossless video stream copy (-c:v copy): audio muxing NEVER re-encodes the 2,600-frame master!
$FF -v error -y \
  -i "$VIN" \
  -i "$EXP/Master_Mix_Planthopper_V18.wav" \
  -map 0:v:0 -map 1:a:0 \
  -c:v copy \
  -c:a aac -b:a 320k -ar 48000 \
  "${META[@]}" \
  "$VOUT"

# 2) Arena Drive upload_file hard limit is 100 MB. Keep archival CRF-16 master untouched; if >95 MB,
#    emit YouTube-1080p-SDR compliant High@L4.0 cap (8.5 Mbps maxrate, 17M bufsize) from the CRF-16 master.
BYTES=$(stat -c%s "$VOUT")
if [ "$BYTES" -gt 95000000 ]; then
  echo "[remux] $((BYTES/1000000)) MB > 95 MB — encoding Drive-broadcast cap (CRF 16 + maxrate 8.5M)..."
  mv "$VOUT" "$EXP/Planthopper_RealGears_UltraMonarch_V18_archival_uncapped.mp4"
  $FF -v error -y \
    -i "$EXP/Planthopper_RealGears_UltraMonarch_V18_archival_uncapped.mp4" \
    -map 0:v:0 -map 0:a:0 \
    -c:v libx264 -preset slow -crf 16 -maxrate 8.5M -bufsize 17M -profile:v high -level 4.0 \
    -g 30 -bf 2 -x264-params mbtree=0 -pix_fmt yuv420p \
    -c:a copy \
    "${META[@]}" \
    "$VOUT"
fi

cp "$EXP/Planthopper-Gears-Monarch-V18.srt" "${VOUT%.mp4}.srt"
cp "$EXP/Planthopper-Gears-Monarch-V18.vtt" "${VOUT%.mp4}.vtt"
ls -lh "${VOUT%.mp4}."*
