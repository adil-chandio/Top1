# Monarch Studio

A separate film and production-notes space within Top1, served at **`/monarch-studio/`**. It has its own HTML entry point, styles, and player; the Top1 Kits storefront stays at `/`.

## Project 001 — Who Crushed the Can?

- [Production notes](./PRODUCTION.md): the actual script-to-render workflow, tooling, and verification.
- [Script, shot plan, and reference study](../public/samples/air-crush-blueprint.md): Roman Urdu narration, 11 cuts, and an editable production brief.
- [Published film](../public/demos/air-crush-cinema-edition.mp4) and [poster](../public/demos/air-crush-cinema-edition.webp): the same files used in the storefront. This folder does not store a second copy.
- [`src/air-crush.js`](../src/air-crush.js): the shared film metadata, chapter cues, and caption timing. `stills/` contains three small crops from the encoded film for the studio's shot guide.

Run `npm ci` and `npm run dev` at the repository root, then open `/monarch-studio/`. `npm run build` builds the studio and storefront together; serve `dist/` at the root of a static site with index.html directory resolution. Playback and downloads do not require an account or backend.

## Project 002 — The Light With No Battery

- **Screening:** `/monarch-studio/reflector/`. The 50-second film is separate from the 29-second Project 001 master. Both projects load their own video only after a tap.
- [Worked script and 18-shot plan](../public/samples/reflector-blueprint.md) · [visual reference audit](../public/samples/reflector-reference-audit.md) · [1,200-frame measurements](../public/samples/reflector-reference-frames.csv). These research files describe the Dailymotion reference; they do not contain the source imagery or audio.
- [Published film](../public/demos/reflector-no-battery.mp4) and [poster](../public/demos/reflector-no-battery.webp). The three crops under `reflector/stills/` come from the original 002 render, not from the research reference.
- [`src/reflector.js`](../src/reflector.js) holds the production timeline. The path geometry is in [`reflector-optics.js`](../tools/demo-render/reflector-optics.js), scene composition in [`reflector-film.js`](../tools/demo-render/reflector-film.js), and the on-device-readable caption layout in [`reflector-titles.js`](../tools/demo-render/reflector-titles.js). These modules are for offline frame generation, not the studio viewer.
- To reconstruct the finished film, run `CHROMIUM=/path/to/chromium FFMPEG=/path/to/ffmpeg npm run render:demos -- reflector`. The edited voice stem and procedural score are local; a Dailymotion connection, voice API, or Actions runner isn't needed. When software rendering, the default scene plate is 720×1280, composited with text at 1080×1920. Use `TOP1_FULL_QUALITY=1` for native-resolution scene rasterization. This doesn't change the 50-second timeline.

### Project 002 master verification

- **MP4:** `19,556,300` bytes; SHA-256 `78aeecaab90a5eed6cc22df6c95ed0c9b4f9a20ac100b98e477168de9fe1087f`.
- **Delivery:** 50.000 s picture and sound, 1,200 frames at 24 fps, 1080×1920. H.264 High Level 4.0 / 4:2:0 / limited-range BT.709 and AAC-LC stereo at 48 kHz. `moov` before `mdat` for fast start. Full picture and sound decode passed. The decoded mix measured −14.5 LUFS integrated, 3.2 LU range and −1.8 dBTP.
- **Picture review:** decoded selects from all 18 setups and adjacent frames around the three bounces, the side move and the lamp-off comparison. In the same overhead setup, a beam-region luma measurement fell from 34.4 to 19.6 on an 8-bit scale when the lamp was turned off. That checks the rendered contrast only, not road illuminance.
- **Site:** 30 tests and production build passed. Preview accepted an `.e2b.app` Host header, preserved query strings on both directory redirects, and served `206` byte ranges for the master. Chromium's Pixel 7 emulation played the film inline with unmuted audio, sought via the proof and full chapter list, reached 50.00 s, and saved the exact master bytes. Also checked no-JS/error fallbacks, 320–1440 px layouts, builder prefill, and Project 001 playback. This is not a physical Android device test or a production hosting check.

## V16 Proof — Copy Chain / Data Ghost

- **Screening:** [`/monarch-studio/proof-copy-chain.html`](./proof-copy-chain.html) (linked from the studio homepage banner). 61.5-second 9:16 Roman Urdu print-world explainer, 1080×1920 at 30 fps.
- **Source project:** [`projects/private-photos-data-ghost-v16/`](../projects/private-photos-data-ghost-v16/). Director plan (Gate 0.5 pass), deterministic `drawFrame()` film, synthesised sound design, reproducible loudness master and decoded-QA scorecard all live there.
- **Served files:** `public/proof/copy-chain-proof.mp4` (23.7 MB master) and `public/proof/copy-chain-poster.png`. The studio page loads them locally; there is no external video host.
- **Measured, not claimed:** 1845/1845 decoded frames, 0 A→B→A flicker spikes, loop-seam RGB MAE 5.98/255, −14.0 LUFS integrated, −2.8 dBTP in the muxed MP4, and a true digital-zero silence at 43.15–43.95 s. See [`../docs/REFERENCE-SCORECARD-V16.md`](../docs/REFERENCE-SCORECARD-V16.md).
- **Status:** internal review. The page says so; the remaining gate is a voiceover lock plus one human review pass.
- **Tests:** `node --test test/copy-chain-proof.test.js` checks the build input, local-only media, real file signatures, the honesty label, and that earlier projects are still linked.

### How to re-verify the V16 proof

```bash
node --test test/copy-chain-proof.test.js          # page + asset contract
node --test projects/private-photos-data-ghost-v16/film_ghost.test.mjs
PYTHONPATH=/tmp/py python3 projects/private-photos-data-ghost-v16/qa_scorecard.py
```

The last command decodes every frame of the shipped master and prints frame count,
flicker spikes, loop-seam MAE, LUFS, true peak and the designed-silence level. A
number that is not measured there should not be quoted anywhere else.

Run `FFMPEG=/path/to/ffmpeg FFPROBE=/path/to/ffprobe node tools/verify-reflector.mjs` to repeat the master verification against the committed file.

## V17 — Copy Chain, cinematic CG (24 s)

The same copy-chain story rebuilt on the 3D path: a rigged glTF actor talking to
camera in a lit studio room, a phone that says DELETED, a server rack with five
live drives, five owner cards wired to one photo, and five doors where four are
open. 17 shots in 24 s, word-locked Roman Urdu captions, and a sound design with
VO ducking windows already wired.

- page: `/monarch-studio/proof-copy-chain-v17.html`
- media: `public/proof/copy-chain-v17.mp4`, `public/proof/copy-chain-v17-poster.png`
- project: `projects/reference-match-v17/` (film, world, audio, mastering, QA)
- reference comparison: `docs/REFERENCE-MATCH-V17.md`

### How to re-verify the V17 proof

```bash
node --test test/reference-match-v17.test.js      # 8 editorial contracts
node --test test/copy-chain-v17-proof.test.js     # 5 delivery contracts
npm test                                           # 124/124
npm run build

# forensic QA of the shipped MP4 (frame count, flicker, loudness, silence)
PYTHONPATH=/tmp/py python3 projects/reference-match-v17/qa_v17.py
```

Measured on the delivered file: 720/720 frames, 0 decode errors, 0 black frames,
0 single-frame flashes, loop seam MAE 16.98/255, **−14.1 LUFS**, true peak
**−2.5 dBTP**, designed silence **−130 dBFS** (22.81–22.90 s). Verdict: PASS.

Honest status: **no recorded voice-over yet** (caption-led), stock actor rig, one
location. See `projects/reference-match-v17/PRODUCTION.md` for the gap list.
