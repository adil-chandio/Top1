#!/usr/bin/env bash
# Rebuild the V16 cover poster: source frame (33.0s of the master) + designed type lockup.
# Requires ffmpeg with libfreetype (drawtext) and Open Sans Bold.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FONT="${FONT:-/tmp/fonts/fonts/Open_Sans/OpenSans-Bold.ttf}"
FFMPEG="${FFMPEG:-ffmpeg}"
# 1. extract the hero frame from the master (optional; source_frame_33s.png is committed)
#    $FFMPEG -v error -ss 33.0 -i ../../exports/billionaire-question-v16/billionaire_question_v16_master.mp4 -frames:v 1 -y source_frame_33s.png
# 2. render the designed lockup
"$FFMPEG" -v error -i "$HERE/source_frame_33s.png" \
  -/filter_complex <(sed "s#/tmp/fonts/fonts/Open_Sans/OpenSans-Bold.ttf#$FONT#g; s#/tmp/cover_cand#$HERE#g" "$HERE/cover.filter.txt") \
  -frames:v 1 -y "$HERE/billionaire_question_v16_cover.png"
echo "cover -> $HERE/billionaire_question_v16_cover.png"
