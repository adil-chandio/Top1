# Planthopper Gears

A 9:16, 80 s science reel about *Issus coleoptratus*: the planthopper nymph whose
hind legs carry real interlocking gears.

- **Length** 80.0 s · 1080×1920 · 30 fps · −14.0 LUFS · true peak ≤ −1.0 dBTP
- **Voice** 9 English lines, from `script.json` (`audio/lines_gears/`)
- **Claims** only C1–C8 from Burrows & Sutton, *Science* 2013 (DOI 10.1126/science.1240284)
- **Honesty** every anatomical frame is tagged `illustration · not footage`; the
  "why the gears are lost" beat is tagged `hypothesis`; the gears are only
  claimed as *measured* in *Issus*
- **Close** the last frame is the same drawing as frame 0, so the reel loops

## Build

```bash
cd reels && npm ci                 # Playwright + headless Chromium
python3 -m venv .venv && .venv/bin/pip install numpy scipy soundfile pyloudnorm imageio-ffmpeg
# ffmpeg: copy imageio_ffmpeg's binary to reels/bin/ffmpeg
cd gears && bash tools/make.sh     # -> gears.mp4
```

`tools/make.sh` runs: voice timing → score → 3 parallel shot workers → concat → mux.
`STILLS=1.5,4.2 bash tools/make.sh` renders QA stills only;
`AUDIO_ONLY=1 bash tools/make.sh` remixes without re-rendering the picture.

## Layout

| path | what |
|---|---|
| `script.json` | the 9 lines, 11 shot anchors, 22 cue points |
| `audio.py` | the score, sound design and the master chain |
| `web/plates.js`, `web/img/` | the macro plates (AI illustrations) and their camera moves |
| `web/shots.js` | the 11 shots |
| `web/main.js` | compositor, captions, post stack |
| `tools/build_vo.py` | per-line TTS → word timings → `cues.json`, `web/words.js` |

The plates are illustrations generated for this reel; they are never presented as
laboratory footage. The data overlays are drawn in code so every number is exact.
