#!/usr/bin/env bash
# One-time Python env for the look/face/loop gates: numpy + Pillow + pytest + a bundled ffmpeg.
#
#   bash tools/bootstrap_look_env.sh
#   .venv-look/bin/python -m pytest tools/test_look_forensics.py tools/test_face_tracks.py tools/test_loop_seek.py -q
#
# WHY THIS EXISTS (measured twice now): `.venv-look/` and `/tmp/*` are both wiped when the sandbox is
# recycled, so every command that names `.venv-look/bin/python` is a lie in a fresh checkout until this
# runs. `.venv*` is gitignored on purpose - the venv is ~60 MB of third-party wheels, not studio code.
set -euo pipefail
cd "$(dirname "$0")/.."
PY=${PY:-python3}
[ -x .venv-look/bin/python ] || "$PY" -m venv .venv-look
.venv-look/bin/pip install -q --disable-pip-version-check numpy pillow pytest imageio-ffmpeg
.venv-look/bin/python - <<'PY'
import imageio_ffmpeg, numpy, PIL, pytest
print("[look-env] numpy", numpy.__version__, "| pillow", PIL.__version__, "| pytest", pytest.__version__)
print("[look-env] ffmpeg", imageio_ffmpeg.get_ffmpeg_exe())
PY
echo "[look-env] ready: .venv-look/bin/python"
