#!/bin/bash
set -euo pipefail
cd /home/user/Top1
FF=/tmp/py/imageio_ffmpeg/binaries/ffmpeg-linux-x86_64-v9.0.2
EXP=exports/planthopper-gears-monarch-v1
$FF -v error -y -i $EXP/Planthopper_RealGears_Monarch_V17_raw.mp4 -i $EXP/Master_Mix_Planthopper_V1.wav \
  -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 320k -ar 48000 \
  -metadata title="This Bug Has REAL GEARS in Its Legs — Monarch Cam V17" \
  -metadata comment="Issus coleoptratus · Burrows & Sutton, Science 2013 (doi:10.1126/science.1240284) · 1080x1920 30fps seamless loop" \
  -movflags +faststart $EXP/Planthopper_RealGears_Monarch_V17.mp4
cp $EXP/Planthopper-Gears-Monarch-V1.srt $EXP/Planthopper_RealGears_Monarch_V17.srt
cp $EXP/Planthopper-Gears-Monarch-V1.vtt $EXP/Planthopper_RealGears_Monarch_V17.vtt
ls -lh $EXP/Planthopper_RealGears_Monarch_V17.*
