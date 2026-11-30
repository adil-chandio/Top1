#!/usr/bin/env python3
"""Kaggle GPU kernel: fine-tune an RVC v2 timbre model from a consented voice.

Runs the Retrieval-based-Voice-Conversion-WebUI training pipeline headless on
Kaggle (P100 / T4 x2): preprocess -> f0 (rmvpe) -> HuBERT features -> train ->
retrieval index -> collect outputs. Voice data arrives ONLY via a private
dataset attached to the kernel (mounted at /kaggle/input/<dataset>).

Nothing voice-derived is printed beyond file NAMES and sizes. Errors fail the
kernel with a non-zero exit so the CI step reports the failure.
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

def run(cmd, check=True, cwd=None, env=None):
    print(">>", cmd if isinstance(cmd, str) else " ".join(cmd), flush=True)
    r = subprocess.run(cmd, shell=isinstance(cmd, str), cwd=cwd, env=env)
    if check and r.returncode != 0:
        raise SystemExit(f"command failed ({r.returncode}): {cmd}")
    return r

def wav_path():
    hits = sorted(glob.glob("/kaggle/input/**/*.wav", recursive=True)) + \
           sorted(glob.glob("/kaggle/input/**/*.flac", recursive=True))
    if not hits:
        raise SystemExit("no .wav/.flac found under /kaggle/input — attach the private voice dataset")
    total = sum(os.path.getsize(h) for h in hits)
    print(f"voice inputs: {len(hits)} file(s), {total/1e6:.1f} MB", flush=True)
    for h in hits:
        print(f"  {h}  {os.path.getsize(h)/1e6:.1f} MB", flush=True)
    return hits[0] if len(hits) == 1 else hits  # preprocess takes a folder

def main():
    run("nvidia-smi")
    src = wav_path()
    train_dir = "/kaggle/input"
    if isinstance(src, list):
        train_dir = os.path.dirname(src[0])

    OUT.mkdir(parents=True, exist_ok=True)
    os.chdir("/kaggle/working")
    run("git clone --depth 1 https://github.com/RVC-Project/Retrieval-based-Voice-Conversion-WebUI")

    reqs = ["requirments_cu118_py312.txt", "requirments_cu128_py312.txt"]
    ok = False
    for req in reqs:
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

    run(f'python train/preprocess.py "{train_dir}" {SAMPLE_RATE} 4 logs/{EXP} True 3.7', cwd=REPO)
    run(f"python train/dataset/extract_f0.py cpu logs/{EXP} 4 rmvpe", cwd=REPO)
    run(f"python train/dataset/extract_hubert_feature.py cuda 1 0 0 logs/{EXP} v2 True", cwd=REPO)
    run(f"python train/train.py -e {EXP} -sr 40k -f0 1 -bs {BATCH_SIZE} -g 0 "
        f"-te {TOTAL_EPOCHS} -se {SAVE_EVERY} "
        f"-pg assets/pretrained_v2/f0G40k.pth -pd assets/pretrained_v2/f0D40k.pth "
        f"-l 1 -c 0 -sw 1 -v v2", cwd=REPO)
    run(f"python train/train_index.py {EXP} v2 assets/indices 4 auto", cwd=REPO)

    for pattern, dest in [(f"{REPO}/assets/weights/*.pth", OUT / "weights"),
                          (f"{REPO}/assets/indices/*.index", OUT / "indices")]:
        dest.mkdir(parents=True, exist_ok=True)
        for p in glob.glob(pattern):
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
