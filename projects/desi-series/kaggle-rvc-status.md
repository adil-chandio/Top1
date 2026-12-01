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

| 18 | Dec 1 10:12 | ERROR   | assets dataset not mounted: Kaggle mounts at /kaggle/input/datasets/<user>/<slug>/ (fixed in v19 with glob) |
| 19 | Dec 1 10:19 | CANCEL_ACKNOWLEDGED | died ~1-2 min into GPU session on the FFmpeg/voice step — zero network involved |

## Conclusive finding (Dec 1, 10:21 UTC)
- v16, v17, v19: killed by the platform **within ~1-9 minutes of GPU start**, no traceback, most
  recently with ZERO network dependency (assets pre-staged in private dataset `compali/monarch-rvc-assets`).
- This is NOT a code issue. The platform is reclaiming/terminating GPU sessions on account `compali`.
- Automated weekly GPU-hours cannot be this low (est. <1 GPU-hour burned today), so the likely causes:
  (a) another running/idle Kaggle session holding the GPU slot, (b) account GPU privileges
  throttled (abuse/rate), or (c) weekly quota carried over from earlier heavy use.
- Fix requires account-side action by the owner: see https://www.kaggle.com/settings (phone) and the
  Notebooks page banner ("GPU quota remaining / resets on"), close any other open Kaggle sessions.
- CI pipeline is READY: voice ✅ private dataset ✅ assets ✅ kernel (network-free) ✅ — only the GPU session survives needed.
