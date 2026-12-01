# THE BILLIONAIRE'S QUESTION — One Hour For $1 (V16.0 God-Level)

**Project:** `billionaire-question-v16` | **Archetype:** `W24_DUAL_STRAND_OPPENHEIMER_CONTRAST` | **Format:** 9:16 Short, 1080x1920, 30fps, 36.000s (1,080 frames)

## Premise
A gilded billionaire offers a young boy $1 for one hour of his life. The boy laughs — his time is priceless. The billionaire smiles: "Then why do you scroll Instagram 4 hours daily for FREE?" The boy falls silent. We are giving away the ONE thing we can never buy back.

## English Script (Voiceover: voice-02)
> A billionaire once asked a young boy. Will you sell me one hour of your life for one dollar? The boy laughed and said, Absolutely not. My time is worth far more than that. The billionaire smiled and said, Then why do you scroll Instagram for four hours every day, for free? The boy fell silent. We are not wasting time. We are giving away the one thing we can never buy back.

## Pipeline
- Gate 0.5: `director-plan.json` — 0 errors, 89.98% divergence vs Amphitheater
- Audio: `build_billionaire_audio.py` → `/tmp/billionaire_audio/master_billionaire_48k.wav` (-15.2 LUFS, -1.8 dBTP, vacuums 0.0)
- 3D: `film_billionaire_world.js` + `film_billionaire.js` + `page_billionaire.html` (W24 split-reality, 6 sets, 14 shots)
- Assets: `assets_glb/` (6 bespoke GLBs + 240Hz physics)
- Render: `render_imax_ws.mjs --mode master --frames 1080`
- Master: `exports/billionaire-question-v16/billionaire_question_v16_master.mp4` (45.25 MiB)
- Cover: `exports/billionaire-question-v16/billionaire_question_v16_cover.png` — designed poster, reproducible via `cover/build_cover.sh` (hero frame 33.0s + type lockup)

## Forensics
- Biomechanics: 26/26 passed, Loop Seam MAE 0.0000
- Video: 1080x1920, 30.000fps, H.264 High, 10335 kb/s
- Audio: 48kHz stereo AAC, -15.2 LUFS, LRA 5.1 LU, -1.8 dBTP
