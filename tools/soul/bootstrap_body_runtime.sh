#!/usr/bin/env bash
# Monarch SOUL — lightweight BODY DSP runtime bootstrap (numpy/scipy/soundfile/ffmpeg).
# Installs into /tmp/py so the persistent workspace stays lean (< 128 MiB).
set -euo pipefail

mkdir -p /tmp/py

if PYTHONPATH=/tmp/py python3 -c "import numpy, scipy, soundfile, imageio_ffmpeg" >/dev/null 2>&1; then
  echo "[SOUL-BODY] DSP runtime already ready"
  exit 0
fi

echo "[SOUL-BODY] Installing numpy/scipy/soundfile/imageio-ffmpeg into /tmp/py ..."
if ! python3 -m pip install --quiet --break-system-packages --target /tmp/py numpy scipy soundfile imageio-ffmpeg; then
  python3 -m pip install --quiet --target /tmp/py numpy scipy soundfile imageio-ffmpeg
fi

PYTHONPATH=/tmp/py python3 -c "import numpy, scipy, soundfile, imageio_ffmpeg; print('[SOUL-BODY] DSP runtime ready')"