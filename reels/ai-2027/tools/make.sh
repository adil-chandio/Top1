#!/usr/bin/env bash
# Build the reel end to end: voice timings -> music + sfx -> picture -> <name>.mp4
#   tools/make.sh [voice-tag] [output.mp4]      (default: voice-02, ai-2027.mp4)
#   AUDIO_ONLY=1 tools/make.sh                  remix the sound without re-rendering
#   STILLS=1.5,4.2 tools/make.sh                only write stills at those times
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REELS="$(cd "$DIR/.." && pwd)"
TAG="${1:-voice-02}"
OUT="${2:-$DIR/ai-2027.mp4}"
PY="$REELS/.venv/bin/python"
export PATH="$REELS/bin:$PATH"
cd "$DIR"

if [ -n "${STILLS:-}" ]; then
  node tools/render.js stills "$STILLS"
  exit 0
fi

echo "== voice timings ($TAG)"
"$PY" tools/build_vo.py "$TAG" --end 29.4

echo "== music + sfx"
"$PY" audio.py

if [ "${AUDIO_ONLY:-0}" != "1" ] || [ ! -f silent.mp4 ]; then
  echo "== rendering shots with ${WORKERS:-2} workers"
  rm -rf seg; mkdir -p seg
  N=$(grep -c "SHOTS.push" web/shots.js)
  pids=()
  for ((w = 0; w < ${WORKERS:-2}; w++)); do
    ids=""; for ((i = w; i < N; i += ${WORKERS:-2})); do ids="${ids:+$ids,}$i"; done
    [ -n "$ids" ] && { node tools/render.js segments "$ids" > "seg/log$w.txt" 2>&1 & pids+=($!); }
  done
  for p in "${pids[@]}"; do wait "$p"; done
  [ "$(ls seg/shot_??.mp4 2>/dev/null | wc -l)" -eq "$N" ] || { echo "a shot failed to render, see $DIR/seg/log*.txt"; cat seg/log*.txt; exit 1; }
  for f in seg/shot_??.mp4; do echo "file '$PWD/$f'"; done > seg/list.txt
  ffmpeg -v error -y -f concat -safe 0 -i seg/list.txt -c copy silent.mp4
fi

echo "== final mux"
# audio.py already masters to ~-14 LUFS with a real dynamic arc, so the mux
# only needs a true-peak ceiling — no loudnorm, which would flatten the mix
ffmpeg -v error -y -i silent.mp4 -i audio/mix.wav -map 0:v -map 1:a -c:v copy \
  -af "alimiter=limit=0.84:attack=2:release=80:level=0" \
  -c:a aac -b:a 192k -ar 48000 -t 30 -movflags +faststart "$OUT"
echo "done: $OUT"
