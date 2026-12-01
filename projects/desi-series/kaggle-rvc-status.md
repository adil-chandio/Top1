# RVC voice-clone — CI status & failure ledger (2026-11-30/12-01)

Goal: zero-manual pipeline training a private RVC v2 model of the consented
Monarch voice on Kaggle free T4. Public artifacts remain untouched; weights
stay in a PRIVATE Kaggle dataset/kernel.

## Verified working
- Private Kaggle dataset `compali/monarch-voice-data` created by CI (after fix:
  Kaggle CLI 2.2.5 needs `dataset-metadata.json` SINGULAR; `-t` = keep-tabular).
- Kernel packages fine (`tools/kaggle-rvc/make_rvc_kernel.py`, `enable_gpu: true`).
- HF assets download fine (after two fixes):
  1. v14: `hf download --include a b` treats the 2nd glob as filename -> 404.
     Fixed: `snapshot_download(allow_patterns=[...])`.
  2. Kernel died post-pip with NO traceback (`CANCEL_ACKNOWLEDGED`, mid-asset-download).
     Mitigated: dropped v1 `pretrained/*` (~1 GB; only pretrained_v2 needed),
     set `HF_HUB_DISABLE_XET=1` (xet stalls on Kaggle).
- Python scripts must run with `PYTHONPATH=<repo>` (`from infer.audio import ...`).
- Lean dependency install (upstream pins `onnxruntime-gpu<1.20` -> no cp312/cp313 wheels).

## Kernel attempt ledger (all `compali/monarch-rvc-train-*`)
| v  | started (UTC) | outcome | root cause |
|----|---------------|---------|------------|
| 13 | Nov 30 17:47 | ERROR   | pip: onnxruntime-gpu<1.20 no py3.12 wheels |
| 14 | Nov 30 20:02 | ERROR   | HF: `--include` glob misparsed -> 404 pretrained_v2/%2A |
| 15 | Nov 30 20:14 | CANCEL_ACKNOWLEDGED | `ModuleNotFoundError: infer` (fixed via PYTHONPATH) |
| 16 | Nov 30 20:24 | CANCEL_ACKNOWLEDGED | no traceback; died during `snapshot_download` (xet/stall suspected) |
| 17 | Dec 1 08:56  | QUEUED  | waiting for Kaggle free-GPU slot |

## If the kernel shows CANCEL_ACKNOWLEDGED with no traceback again
No user action was taken on the Kaggle UI. This is account/platform-side
(GPU quota reclaim or idle termination). Check `kaggle.com` -> Settings/Notebooks
for remaining weekly GPU hours (free tier = 30 GPU-h/week) and phone
verification; or upgrade the plan; or wait for the weekly reset.

## Next steps when GPU becomes available
1. `gh workflow run kaggle-rvc-train.yml --ref main` (pushes kernel v18+).
2. When status = COMPLETE: `gh workflow run kaggle-fetch-outputs.yml --ref main \
   -f kernel_ref=compali/monarch-rvc-train-<n>` -> weights land in PRIVATE
   dataset `monarch-voice-clone` (Download from Kaggle UI).
3. Delete Drive temp copy `1tN3-hhlkGEgaEt3Zb0HvRkdgfrOLNLse` AFTER verifying weights.

Nothing voice-derived is ever committed here (`/voice/` and raw audio gitignored).
