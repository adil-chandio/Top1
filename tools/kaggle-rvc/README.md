# Kaggle RVC training (headless, Top1 public repo)

Files:
- `rvc_train_kernel.py` — the Kaggle GPU kernel: preprocess → F0 (rmvpe) → HuBERT → RVC v2 train → retrieval index → outputs. Voice audio comes ONLY from a private dataset mounted at `/kaggle/input` — never embedded, never committed.
- `make_rvc_kernel.py` — packages the kernel + `kernel-metadata.json` (`is_private: true`, `enable_gpu: true`, `enable_internet: true`, dataset attached).
- `resolve_creds.py` — turns the `COMPALI` repo secret (KGAT_ access token) into `~/.kaggle/kaggle.json` + `GITHUB_ENV` (`KAGGLE_USERNAME`). Values are masked (`::add-mask::`) and never printed; a names-only `kaggle-rvc-cred-report.json` records status.
- Workflow: `.github/workflows/kaggle-rvc-train.yml` — **manual trigger only**.

One-time prerequisites (owner, in Kaggle UI):
1. Account phone-verified (enables GPU + Internet for private kernels).
2. Private dataset `monarch-voice-data` containing the consented `.wav` (upload `voice/monarch-voice-clean.wav`). Visibility: Private.

Run: Actions → "Kaggle GPU — RVC voice-clone train (manual)" → Run workflow.
Outputs (stay on Kaggle, not uploaded here): `monarch-voice-clone/weights/*.pth`, `indices/*.index`, `clone-test.wav`, `report.json` — download from the kernel's Output tab.

Top1 is a **public** repository: the workflow deliberately sets no artifact upload and writes nothing from training into git. Keep the weights private; disclose synthetic voice on-platform.
