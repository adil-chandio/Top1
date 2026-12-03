#!/usr/bin/env python3
"""Generate the eight English narration takes with the local Piper voice.

Requires the sandbox runtime used for this production:
  PYTHONPATH=/tmp/tts:/tmp/py  (piper-tts 1.9.0)
  PIPER_MODEL=/tmp/voices/en_US-joe-medium.onnx
"""
from __future__ import annotations
import argparse, json, os, subprocess, sys, wave
from pathlib import Path

HERE = Path(__file__).resolve().parent
MODEL = os.environ.get("PIPER_MODEL", "/tmp/voices/en_US-joe-medium.onnx")

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true")
    args = ap.parse_args()
    script = json.loads((HERE / "audio/vo_script.json").read_text())
    out_dir = HERE / "audio/vo"
    out_dir.mkdir(parents=True, exist_ok=True)
    env = dict(os.environ)
    env["PYTHONPATH"] = "/tmp/tts:/tmp/py" + (":" + env["PYTHONPATH"] if env.get("PYTHONPATH") else "")
    for line in script:
        out = out_dir / f"{line['id']}.wav"
        if out.exists() and not args.force:
            print(f"keep {out.name}")
            continue
        cmd = [sys.executable, "-m", "piper", "--model", MODEL, "--output_file", str(out),
               "--length-scale", str(line["length_scale"]), "--sentence-silence", "0.28", "--volume", "1.0"]
        p = subprocess.run(cmd, input=line["text"], text=True, capture_output=True, env=env)
        if p.returncode:
            raise SystemExit(f"{line['id']} TTS failed: {p.stderr[-500:]}")
        with wave.open(str(out)) as w:
            dur = w.getnframes() / w.getframerate()
        print(f"{line['id']}: {dur:.3f}s -> {out}")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
