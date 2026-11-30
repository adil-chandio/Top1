# Voice Cloning Setup — THE QUIET FIX / Desi Series

**Date:** 2026-11-30 · **Branch:** `arena/d10970b6-top1` · **Verified against:** github.com/bilibili/GPT-SoVITS @ `6d51ffc` (MIT, 1,068 commits) · `api_v2.py` inspected directly.

> **Rights gate — read first.** Clone only: (a) your own voice, or (b) a hired voice artist under written voice-modeling consent (fee + usage scope). Never the narrator/artist of the reference video, never any third party's voice without that consent — regardless of the tool or pipeline used. This is not bureaucratic caution: platform policies (YT/IG synthetic-content labels) and personality-rights law turn on exactly this.

## 1. What GPT-SoVITS is (verified)

- **Few-shot TTS**: ~1 minute of clean labelled speech is enough to meaningfully improve similarity; README: "1 min voice data can also be used."
- **Zero-shot TTS**: 5-second reference clip + exact transcript (`prompt_text`) → usable clone, lower similarity/prosody fidelity.
- **Languages it can pronounce (upstream G2P):** Chinese (zh), Cantonese (yue), Korean (ko), Japanese (ja), English (en) — verified in `GPT_SoVITS/text/LangSegmenter/langsegmenter.py`. **Hindi/Urdu are NOT supported upstream** — there is no Devanagari/Nastaliq G2P. Hindi lines must be romanized English (approximate accent) or use another engine (§4).
- **Code license: MIT** (RVC-Boss). Pretrained weights are public (`huggingface.co/XXXXRT/GPT-SoVITS-Pretrained`, `pretrained_models.zip`) — no token required by `install.sh` for CPU/HF.
- **Training**: requires NVIDIA GPU (≥6–8 GB VRAM comfortable; ≥12 GB recommended). GH Actions hosted runners are **CPU-only** → CI can do zero-shot *inference* renders, NOT training. Train in Colab/Kaggle/RunPod/local GPU.

## 2. What this repo now ships

- `.github/workflows/voice-clone-render.yml` — `workflow_dispatch` job that: clones GPT-SoVITS, runs `install.sh --device CPU --source HF`, boots `api_v2.py`, renders every line of a script file via `GET/POST /tts`, uploads WAVs as a 14-day artifact. Inputs: `script_file`, `text_lang`, `speed_factor`.
- `projects/desi-series/vo-render-lines.txt` — EP01 lines, romanized for the English G2P (beta quality; prosody approximate).
- `projects/desi-series/mix_ep01.py`, `build_audio_ep01.py` — post chain: time-stretch, pitch, EQ, compressor, bed mux, −1 dBFS peak limiter.

**Still required before first run:** `voice/reference.wav` (your/consented artist voice, ≥5 s, mono, 44.1/48 kHz, dry) + `voice/prompt.txt` (exact words spoken in the clip). `/voice/` is git-ignored by default — in a **private** repo you can `git add -f voice/reference.wav voice/prompt.txt` to make CI read them; on a **public** repo never commit voices — use a private companion repo or private artifact store instead (CI step `actions/download-artifact` from it). Never run this on the reference video audio.

## 3. How to run (GitHub Actions — zero-shot)

1. Record/obtain consented `voice/reference.wav` + write `voice/prompt.txt`.
2. Edit `vo-render-lines.txt` (one line = one utterance; punctuation steers pacing).
3. GitHub → Actions → **Voice Clone Render (GPT-SoVITS zero-shot)** → *Run workflow* — set `text_lang=en`, `speed_factor=1.0`.
4. First cold run downloads pretrained models (~2–4 GB) → expect **20–45 min**. Warm-cached runs ~8–15 min.
5. Download artifact `voice-clone-out` → mix via `mix_ep01.py` → loudness pass to −14 LUFS / −1 dBTP → burn captions → publish.

Artifacts are deleted after 14 days. CI minutes: private-repo free tier 2,000 min/mo (this job ≈ 1 run per episode).

## 4. Hindi/Urdu reality — pick your actual path

| Path | Hindi/Urdu quality | Effort | Cost | Notes |
|---|---|---|---|---|
| GPT-SoVITS + romanized `en` | Approximate accent, EN prosody | Low (ready now) | ₹0 | What we shipped; fine for drafts/auditions |
| GPT-SoVITS with unofficial Hindi G2P fork | Plausible, unverified | Medium | ₹0 | Test before trusting; keep forks pinned |
| **RVC (MIT) voice conversion** | ✅ Native — no G2P at all | Medium | GPU box hours | **Recommended for Desi series.** Record consented speaker reading lines in Hindi/Urdu → RVC v2 conversion model → timbre transfers, prosody rides on the human read. Runs on modest GPU; CPU inference possible but slow. |
| Coqui XTTS v2 | ✅ Hindi officially | Low–Med | License review | CPML = **non-commercial**; needs Coqui commercial licence for monetized YT/IG. |
| Human VO artist (no AI) | ✅ Perfect | Low | ₹250–15,000/episode PK range | Best authenticity; still needs consent for any model you train from it. |

**Recommended endgame for us:** hire/record one consented baritone (150 Hz register, Hindi-Urdu) → record EP01 lines dry → train **RVC v2** (not GPT-SoVITS) → use CI to batch-convert future episodes. GPT-SoVITS stays in this repo as the English/romanized experiment and as the reference implementation of the CI rig.

## 5. Few-shot fine-tune (GPU, one-time, optional)

Colab/Kaggle T4 (free tier works with short runs): `git clone GPT-SoVITS && bash install.sh --device CU126 --source HF && python webui.py` → WebUI tabs: format dataset → ASR/label **manually for Hindi** (auto-ASR is Chinese-first) → "1B-Fine-tuning" (GPT) and SoVITS train → weights appear under `SoVITS_weights/` & `GPT_weights/` → point `api_v2.py` at them with `/set_gpt_weights` + `/set_sovits_weights` → same `/tts` calls as the CI job. Expect a few hours for a 1-minute dataset; more data ⇒ natural prosody.

## 6. Disclosure & platform compliance

- YouTube: label **altered/synthetic content** where AI voice is used; IG/Meta: declare AI. TikTok: synthetic-media toggle.
- Keep a signed consent scan for any non-self voice (PDF in private storage, not git).
- Keep the reference file out of public CI logs; prefer private repo or artifact-only handling.

## 7. Red lines (hard)
- ❌ Never clone the reference video narrator or any creator without written consent — *this includes "distance runners" via GPT-SoVITS, RVC, XTTS, or any future model.*
- ❌ Do not commit `voice/*.wav` of real people to a public repo.
- ❌ Do not market output as "the voice from [X]".
- ✅ Do label synthetic voices where platforms require it.

*Not legal advice — a qualified lawyer in your jurisdiction for contracts/IP questions.*
