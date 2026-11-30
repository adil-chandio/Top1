#!/usr/bin/env python3
"""Kaggle GPU kernel: fine-tune an RVC v2 voice model from a consented voice.

Voice arrives via a PRIVATE Kaggle dataset attached to this kernel, mounted at
/kaggle/input/<dataset-slug>/. Nothing audio-derived is embedded in this source
file (GitHub SaveKernel rejects large payloads with HTTP 400) and nothing is
committed to the public Top1 repo.
Pipeline: ffmpeg decode -> clean (mono/70 Hz HPF/-1 dBFS peak) -> RVC v2
preprocess / f0 / HuBERT / train / index -> outputs in /kaggle/working.
"""
import glob
import json
import os
import subprocess
import sys
from pathlib import Path

TOTAL_EPOCHS = int(os.environ.get("RVC_TOTAL_EPOCHS", "60"))
SAVE_EVERY   = int(os.environ.get("RVC_SAVE_EVERY", "15"))
BATCH_SIZE   = int(os.environ.get("RVC_BATCH_SIZE", "8"))
SAMPLE_RATE  = "40000"
EXP          = "monarch-voice"
REPO         = Path("/kaggle/working/Retrieval-based-Voice-Conversion-WebUI")
OUT          = Path("/kaggle/working/monarch-voice-clone")
WORK         = Path("/kaggle/working/voice-dataset")

def run(cmd, check=True, cwd=None, env=None):
    print(">>", cmd if isinstance(cmd, str) else " ".join(cmd), flush=True)
    r = subprocess.run(cmd, shell=isinstance(cmd, str), cwd=cwd, env=env)
    if check and r.returncode != 0:
        raise SystemExit(f"command failed ({r.returncode}): {cmd}")
    return r

def prepare_voice():
    hits = []
    for ext in ("*.wav", "*.mp3", "*.m4a", "*.aac", "*.flac", "*.ogg"):
        hits += glob.glob(f"/kaggle/input/**/{ext}", recursive=True)
    if not hits:
        return None, "no audio under /kaggle/input"
    src = sorted(hits, key=lambda p: os.path.getsize(p), reverse=True)[0]
    print(f"voice source: {src} ({os.path.getsize(src)/1e6:.2f} MB) from {len(hits)} file(s)", flush=True)
    run(f'ffmpeg -y -loglevel error -i "{src}" -ar 44100 -ac 2 /tmp/voice-raw.wav')
    run("python -m pip install --no-cache-dir -q numpy scipy soundfile")
    clean = f'''
import os
import numpy as np, soundfile as sf
from scipy import signal
WORK = "{WORK}"
os.makedirs(WORK, exist_ok=True)
x, sr = sf.read("/tmp/voice-raw.wav", always_2d=True)
mono = x.mean(axis=1)
sos = signal.butter(4, 70, "highpass", fs=sr, output="sos")
y = signal.sosfilt(sos, mono)
peak = float(np.max(np.abs(y)))
if peak > 0:
    y = y * (10 ** (-1 / 20) / peak)
sf.write(WORK + "/monarch-voice-clean.wav", (y * 32767).astype(np.int16), sr, subtype="PCM_16")
print("clean wav written, samples =", len(y))
'''
    run([sys.executable, "-c", clean])
    return WORK, None

def main():
    run("nvidia-smi")
    work, err = prepare_voice()
    if err:
        raise SystemExit(f"FATAL: {err}")
    print("voice dataset ready:", os.listdir(work), flush=True)

    os.chdir("/kaggle/working")
    run("git clone --depth 1 https://github.com/RVC-Project/Retrieval-based-Voice-Conversion-WebUI")

    ok = False
    for req in ["requirments_cu118_py312.txt", "requirments_cu128_py312.txt"]:
        try:
            run(f"python -m pip install --no-cache-dir -r {req}", cwd=REPO)
            ok = True
            print(f"installed {req}", flush=True)
            break
        except SystemExit:
            print(f"install {req} failed, trying next", flush=True)
    if not ok:
        raise SystemExit("dependency install failed for both cu118 and cu128 requirement files")
    run("python -m pip install --no-cache-dir --upgrade 'huggingface_hub[hf_xet]'")

    assets = REPO / "assets"
    run(f"hf download lj1995/VoiceConversionWebUI --revision main --include 'hubert_base/*' --local-dir {assets}")
    run(f"hf download lj1995/VoiceConversionWebUI rmvpe.pt --revision main --local-dir {assets}/rmvpe")
    run(f"hf download lj1995/VoiceConversionWebUI --revision main --include 'pretrained/*' 'pretrained_v2/*' --local-dir {assets}")
    run(f"hf download lj1995/VoiceConversionWebUI mute.zip --revision main --local-dir {REPO}/.model-downloads")
    run(f"python -m zipfile -e {REPO}/.model-downloads/mute.zip {REPO}/logs")

    run(f'python train/preprocess.py "{WORK}" {SAMPLE_RATE} 4 logs/{EXP} True 3.7', cwd=REPO)
    run(f"python train/dataset/extract_f0.py cpu logs/{EXP} 4 rmvpe", cwd=REPO)
    run(f"python train/dataset/extract_hubert_feature.py cuda 1 0 0 logs/{EXP} v2 True", cwd=REPO)
    run(f"python train/train.py -e {EXP} -sr 40k -f0 1 -bs {BATCH_SIZE} -g 0 "
        f"-te {TOTAL_EPOCHS} -se {SAVE_EVERY} "
        f"-pg assets/pretrained_v2/f0G40k.pth -pd assets/pretrained_v2/f0D40k.pth "
        f"-l 1 -c 0 -sw 0 -v v2", cwd=REPO)
    run(f"python train/train_index.py {EXP} v2 assets/indices 4 auto", cwd=REPO)

    import glob as g
    for pattern, dest in [(f"{REPO}/assets/weights/*.pth", OUT / "weights"),
                          (f"{REPO}/assets/indices/*.index", OUT / "indices")]:
        dest.mkdir(parents=True, exist_ok=True)
        for p in g.glob(pattern):
            Path(p).rename(dest / Path(p).name)
    cfg = REPO / "logs" / EXP / "config.json"
    if cfg.exists():
        import shutil; shutil.copy(cfg, OUT / "config.json")

    report = {
        "status": "complete",
        "total_epochs": TOTAL_EPOCHS,
        "save_every": SAVE_EVERY,
        "batch_size": BATCH_SIZE,
        "sample_rate": 40000,
        "outputs": sorted(p.name for p in OUT.rglob("*") if p.is_file()),
    }
    (OUT / "report.json").write_text(json.dumps(report, indent=1))
    print(json.dumps(report, indent=1), flush=True)

if __name__ == "__main__":
    main()
