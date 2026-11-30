# Kaggle RVC training (fully automated, Top1 public repo)

Zero manual steps. Workflow `.github/workflows/kaggle-rvc-train.yml` (manual trigger only,
triggered on purpose — running it consumes Kaggle GPU quota):

1. Fetches the user's consented voice from the shared Drive link (`VOICE_DRIVE_ID`).
2. Cleans it in the runner (`clean_voice.py`): mono, 70 Hz HPF, −1 dBFS peak PCM16.
3. Authenticates Kaggle via the `COMPALI` repo secret (`resolve_creds.py`) — values never printed, only masked.
4. Creates/updates the **private** Kaggle dataset `monarch-voice-data` with the cleaned wav.
5. Pushes a private GPU kernel (`make_rvc_kernel.py`, RVC v2, 40 kHz) that trains the voice model.
6. Waits, prints the kernel link + log tail on failure. Nothing voice-derived is ever committed or uploaded as an artifact.

Outputs stay in the Kaggle kernel Output tab (private): `monarch-voice-clone/weights/*.pth`,
`indices/*.index`, `report.json`. Top1 is a public repo — the voice never enters git.
