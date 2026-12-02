# Reference vs Studio — V16 Scorecard

**Reference:** Drive folder `19HhwgdqQHNYg_Zn1FOXNLA_YUd7sBbak` (two 9:16 clips, decoded and measured on 2026-12-02)
**Our proof:** `projects/private-photos-data-ghost-v16/` → `exports/private-photos-ghost/Copy-Chain-Data-Ghost-V16-Proof.mp4`
**Status:** internal-review cut. Not owner-accepted, not published, no voiceover yet.

Everything below is measured from the decoded files, not from intent.

## 1. Delivery format

| | Reference 1 | Reference 2 | Our V16 proof |
|---|---|---|---|
| Duration | 93.67 s | 58.90 s | **61.5 s** |
| Resolution | 720×1280 | 720×1280 | **1080×1920** |
| FPS | 30 | 30 | **30** |
| Codec | HEVC | HEVC | H.264 High, CRF 21.5 |
| Audio | AAC 44.1 kHz stereo | AAC 44.1 kHz stereo | **AAC 48 kHz / 320 kbps stereo** |
| Bitrate | ~4.9 Mb/s | ~4.6 Mb/s | ~3.1 Mb/s (deliberate master size) |
| Loop | none | none | **seam MAE 5.98 / 255** |

We are ahead on resolution, audio bit depth and looping. We are behind on nothing
in delivery terms — the remaining gaps are editorial, not technical.

## 2. Sound

| Metric | Reference 1 | Reference 2 | V16 proof | Verdict |
|---|---|---|---|---|
| Integrated loudness | −14.1 LUFS | −14.0 LUFS | **−14.0 LUFS** | matched |
| True peak | **+0.3 dBTP** | **+0.1 dBTP** | **−1.0 dBTP** master / −2.8 dBTP in MP4 | we do not copy their clipping |
| Designed silence | none measured | none measured | **43.15–43.95 s at −240 dBFS** | our addition |
| Music bed | present | present | none (diegetic only) | deliberate choice |
| Loudness range | — | — | 1.1 LU | tight, foley-led |

The references clip above 0 dBTP. That is a defect, not a target. Our master is
broadcast-safe with 2.8 dB of true-peak headroom.

## 3. Picture QA

| Check | Result |
|---|---|
| Decoded frame count | **1845 / 1845 exact** |
| Decode errors | 0 |
| Black / dropped frames | none (min luma 58.3 / 255) |
| A→B→A single-frame flicker | **0 spikes** across the whole film |
| Loop seam RGB MAE | **5.98 / 255** (threshold 9.5) |
| Caption safe area | all captions inside 60–1200 px of 1920, ≥ 40 px from platform chrome |
| Longest caption line | 44 characters |
| Caption/act contract tests | **5 / 5 pass** (`film_ghost.test.mjs`) |
| Measured silence in decoded MP4 | **−240 dBFS RMS** over 43.15–43.95 s |
| Director plan gate | **0 errors / 1 pacing warning** (`director_linter.py`) |
| Repo test suite | **106 / 106 pass** |

## 4. Craft comparison, honestly

**Where we now match the reference level**

- Screen-native composition: every frame is something the viewer recognises from
  their own phone, then reveals the hidden mechanism.
- Two-line Roman Urdu captions with masked-in timing, sized for phone reading.
- A real reserved accent (coral) that only marks the live copy and each closed gate.
- A physical print/drafting world instead of generic neon 3D.
- Filmic finishing: ACES tone curve, halation, grain, vignette, act-cut flashes.
- A designed one-second silence before the final gate — the references do not have one.

**Where the reference is still ahead**

1. **Voice.** Both references are narrated; this proof is caption-only. This is the
   single largest remaining gap and it is a production-time gap, not a capability gap.
2. **Narrative stamina.** 93 s of continuous explanation vs our 61.5 s. Expanding
   requires the VO to carry the middle act.
3. **Human selection.** Their shot choices were made by a person with taste over many
   takes; ours came from one director plan and three internal revision passes.

**Where we are ahead**

- Resolution, encoded frame-exactness, loop seam, loudness/true-peak hygiene,
  designed silence, and a fully reproducible render (frame-numbered, resumable,
  contract-tested) — the reference has none of that verifiable.

## 5. What "level complete" now requires

1. VO record + word-align (`word_aligner_v10.py`), captions re-locked to the voice.
2. One human review pass with timecode notes; fix only flagged shots.
3. Film #2 through the same gates with a new archetype and palette, to prove the
   *system* travels and not just this one film.

Until (1) and (2) are done, this stays labelled **internal review**, which is exactly
what the studio OS state machine allows a tool to claim.
