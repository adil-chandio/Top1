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

## Dec 1, 14:05–17:00 UTC — pivot: Kaggle sessions dead → GitHub-runner CPU train
- Kaggle GPU AND CPU sessions on account `compali` are reclaimed by the platform
  within minutes (cpu-21 ERROR'd; cpu-22 CANCEL_ACKNOWLEDGED ~1-2 min in).
  Account-side throttling, not a code issue.
- New path: `.github/workflows/cpu-rvc-train-gha.yml` trains RVC v2 on the free
  `ubuntu-latest` runner (no Kaggle sessions involved). Folder layout:
  HF assets (~460 MB) staged in /tmp, voice fetched from Drive transport copy,
  pipeline = preprocess -> f0(rmvpe) -> HuBERT -> train (single-process CPU,
  patched: no spawn/DDP detach, num_workers=0, pin_memory=False) -> faiss index.
- Key upstream gotchas found & fixed:
  1. `train.py` detaches a DDP child on CPU (`mp.Process`) and NEVER checks its
     exit code -> green CI step, zero training. Patched throwaway clone to call
     `run()` directly for n_gpus==1.
  2. `savee()` has a bare `except` -> weights silently lost when `assets/weights/`
     doesn't exist. Workflow now `mkdir -p`s it.
  3. Direct script execution puts the script dir first on sys.path, shadowing the
     `train` namespace package -> circular import. Fixed with `python -m` + regular
     packages in the clone.
  4. Kaggle datasets CLI silently DROPS dataset-root subdirectories (raw `assets/`
     folder lost on both original stage and re-stage) — `.zip` uploads ARE ingested
     and auto-extracted (proved by mute.zip). Assets re-staged via
     `.github/workflows/kaggle-assets-restage.yml` (run 46662640824/46663458586) as
     ONE `assets-bundle.zip`; `compali/monarch-rvc-assets` now contains
     `assets/...` + `mute/...` (verified: 19 listing lines).
  5. Same folder-drop bit the publish step of the runner train: first publish
     shipped only config.json + report.json (trained weights LOST with the
     ephemeral runner). Now payload is bundled as `monarch-voice-clone.zip`
     (entries weights/..., indices/..., config.json, report.json) with a
     payload gate (>=1 .pth + >=1 .index) before upload.
- Run 46673371323 (first full green + real training): all steps success;
  training completed ~72 min. Publish verified via `kaggle-verify-clone.yml`:
  report.json status=**complete** — but dataset contained only root files
  (pre-zip-fix). Retrain dispatched with zip-bundle publish (run 46688920289).
- Temp Drive mp3 `1tN3-hhlkGEgaEt3Zb0HvRkdgfrOLNLse` RETAINED until the private
  dataset is verified GREEN with real weights.

## FINAL — Dec 1, ~19:00 UTC: VERIFIED DELIVERED (private)
- Runner train run **46688920289**: ALL steps green. Train (CPU, single-process)
  ~60 epochs in ~72 min; f0(rmvpe) -> HuBERT(v2, 768-d) -> train -> faiss index.
- Publish: payload zipped (`monarch-voice-clone.zip`, auto-extracted) with payload
  gate pth=6 index=1; publish log annotated; job green.
- Verifier run **46701076264**: `kaggle datasets files compali/monarch-voice-clone`
  confirms private dataset now holds:
  - weights/monarch-voice.pth (55,220,487) — final export
  - weights/monarch-voice_e15_s60.pth, _e30_s120.pth, _e45_s180.pth, _e60_s240.pth
    (55,224,xxx) — per-save exports
  - weights/G_2333333.pth (438,158,755) — full checkpoint (latest)
  - indices/monarch-voice_added_IVF79_Flat_nprobe_1_monarch-voice_v2.index (9,779,139)
  - config.json (1,628), report.json (477, status=complete)
  Total ~700 MB across 9 files. NOTHING committed to this public repo;
  weights live ONLY in the private Kaggle dataset.
- Temp Drive transport mp3 `1tN3-hhlkGEgaEt3Zb0HvRkdgfrOLNLse` PERMANENTLY DELETED
  (verified green run + private dataset verification first).
- PRs merged this phase: #63 restage v1, #64 restage v2 (zip), #65 runner-CPU
  train v1, #66 filelist/config bootstrap, #67 PyAV + annotated stage logs,
  #68 python -m invocation (circular import), #69 verifier, #70 single-process
  CPU patch + artifact gates, #71 unbuffered logs + workers=0 + matplotlib,
  #72 zip-bundle publish + fail-loud verifier.
- Known inert issue: pre16 publish dropped the weights folder (silent) — fixed in #72;
  stale tiny "config.json" at dataset root (1,628 B) from the earlier publish is
  harmless; zip-extracted payload carries its own config.json.
- Kaggle public GPU/CPU sessions: still reclaimed by platform; not used.
