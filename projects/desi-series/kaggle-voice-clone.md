# Kaggle RVC Training — Step-by-Step (Monarch Voice Clone)

**Date:** 2026-11-30 · Notebook: `projects/desi-series/kaggle_rvc_train.ipynb` (verified command set)
**Prereq:** your own/a consented voice only. `voice/monarch-voice-clean.wav` (QA: 85.8 s, 44.1 kHz, mono post-cleanup, −19.6 dBFS RMS, est. SNR ≈ 28 dB, no clipping, F0 median 130 Hz).

## Why Kaggle over Colab
- Free GPU quota (P100 16 GB or T4×2), ~30 GPU-hours/week — no credit card.
- Internet is ON for verified kernels; HF model downloads work.
- **Private Datasets** — the voice file stays private (with phone verification). Colab would also work but files are more exposed in shared runtimes.
- 12 h kernel timeout is plenty (full train ≈ 20–45 min).
- Kaggle cannot expose a browser port — so we use **CLI training**, not the Gradio WebUI (Colab can use WebUI).

## One-time account prep (5 min)
1. kaggle.com → sign up → **verify phone** (Settings → Phone verification) — unlocks GPU + Internet.
2. Datasets → **New Dataset** → name `monarch-voice-data` → upload `monarch-voice-clean.wav` → visibility **Private** → Create.
3. Notebooks → **New Notebook** → **Upload** `kaggle_rvc_train.ipynb` (or paste the cells manually).
4. Settings (right panel): **Accelerator: P100 / T4×2** · **Internet: ON** → Save.

## Run
Run cells top-to-bottom. If cell 4 (pip install) fails on torch resolution, switch to the `requirments_cu128_py312.txt` variant noted inline. Cells:
`nvidia-smi` → clone repo → install → HF model downloads → dataset check → preprocess (40 kHz slices) → F0 (rmvpe) → HuBERT features (v2/768-dim) → train (v2, 60 epochs, saves every 15) → index build → copy release package → conversion smoke test → download from **Output** tab.

## Outputs
- `monarch-voice-clone/weights/monarch-voice*.pth` — the voice model
- `monarch-voice-clone/indices/*.index` — retrieval index
- `clone-test.wav` — identity-conversion smoke test

## Using the clone (RVC = conversion, not generation)
RVC transfers **timbre only** — prosody/emotion come from the person reading the script. Workflow per episode: record a dry read → convert to Monarch timbre via `infer/cli.py` (see notebook cell 7 for the exact call) → mix via `mix_ep01.py` → loudness −14 LUFS / −1 dBTP → captions → publish.

## Expectation management
- 54 s clean speech ≈ *usable* clone. For broadcast quality, record **10–15 min** more (same mic, quiet room, varied sentences), retrain, and it noticeably improves.
- Keep the model files private; disclose synthetic voice where platforms require it.
