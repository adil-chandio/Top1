# Desi series — Voice clone (fully automated)

Status 2026-11-30: workflow `.github/workflows/kaggle-rvc-train.yml` is the only path.
Run: Actions → "Kaggle GPU — RVC voice-clone train (auto, zero manual steps)" → Run workflow → GO.
It fetches the user's own consented voice from the shared Drive link, cleans it, makes/updates a
private Kaggle dataset `monarch-voice-data`, trains RVC v2 (40 kHz, 60 epochs) on Kaggle GPU, and
leaves weights + index in the private kernel Output tab.
Nothing is committed to this public repo. Manual steps: NONE (do not upload anything by hand).

Notes:
- RVC = conversion, not generation: per episode a dry read by the user (or a consented artist) is converted into Monarch timbre.
- Disclose AI voice. Keep the model private. ~54 s speech is usable but not broadcast-quality;
  record 10–15 more minutes for pro results (same mic), then just re-run the workflow.
