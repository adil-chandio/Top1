#!/bin/bash
# STIX 10s SHOWCASE: pose-parade (2s) + storytime live (8s) = 10s exact!
set -e
FF=/tmp/ffbin/ffmpeg
D=/home/user/Top1/exports/character/drstone/poses
OUT=/home/user/Top1/exports/character/drstone
VF="scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=white,format=yuv420p"

# Part A: 3-pose flip (eureka / shock / grin!) = 0.667s each = 2.0s
$FF -y -loop 1 -t 0.667 -i $D/eureka.png -vf "$VF" -r 30 -c:v libx264 -crf 14 /tmp/fa1.mp4 2>/dev/null
$FF -y -loop 1 -t 0.667 -i $D/shock.png   -vf "$VF" -r 30 -c:v libx264 -crf 14 /tmp/fa2.mp4 2>/dev/null
$FF -y -loop 1 -t 0.667 -i $D/grin.png    -vf "$VF" -r 30 -c:v libx264 -crf 14 /tmp/fa3.mp4 2>/dev/null

# Part B: storytime demo (8.0s exact!)
$FF -y -i /tmp/stix2_demo.mp4 -t 8 -c:v libx264 -crf 14 -pix_fmt yuv420p /tmp/fb.mp4 2>/dev/null

# concat + final deliverable encode (1280x720 faststart = Drive law!)
$FF -y -i /tmp/fa1.mp4 -i /tmp/fa2.mp4 -i /tmp/fa3.mp4 -i /tmp/fb.mp4 \
  -filter_complex "[0:v][1:v][2:v][3:v]concat=n=4:v=1:a=0,scale=1280:720,setsar=1[v]" \
  -map "[v]" -c:v libx264 -crf 18 -preset medium -profile:v main -level 3.1 -pix_fmt yuv420p -movflags +faststart \
  $OUT/STIX-10S-SHOWCASE.mp4 2>/dev/null
$FF -y -i $OUT/STIX-10S-SHOWCASE.mp4 -vf "select='eq(n\,10)+eq(n\,30)+eq(n\,50)+eq(n\,120)+eq(n\,200)+eq(n\,275)',tile=3x2" -frames:v 1 $OUT/STIX-10S-frames.jpg 2>/dev/null
ls -la $OUT/STIX-10S-SHOWCASE.mp4
$FF -i $OUT/STIX-10S-SHOWCASE.mp4 2>&1 | grep Duration
