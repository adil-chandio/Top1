# V18 — "God mode" upgrade plan, measured

*Research + feasibility ledger, 2026-12-02. Every number below came out of this sandbox in this session.
Nothing here is quoted from a README unless it was also run.*

---

## 0. The one-line verdict

The gap between our films and the reference was never the grade — it was **performance**:
a face that does not speak and a soundtrack with no voice. Both are now solved *in this sandbox*,
offline, CPU-only, no API key, no GPU:

```
Urdu/English script ──espeak-ng──▶ 48 kHz VO ──callable-lipsync──▶ ARKit jawOpen @25 fps
        ──resample+smooth 30 fps──▶ jaw_v18.json ──▶ Actor_Head morph 0 + authored geometric jaw
        ──▶ 1080x1920 render ──▶ mp4
```

Measured on the delivered spike (`exports/reference-match-v18/Copy-Chain-V18-Voice-Spike.mp4`):

| Claim | Measurement | Verdict |
| --- | --- | --- |
| Picture mouth follows the voice | mouth-open area vs jaw curve **r = 0.931 at lag 0**; symmetric falloff to 0.60 at ±4 frames | **locked** |
| The performer is not a mannequin | eyes have usable `cover-uncover` morphs (gaze micro-motion); shipped morph 1 = smile | usable |
| Offline voice exists at all | espeak-ng ships **inside the `piper-tts` wheel** — Urdu (`ur`) + Hindi (`hi`) voices, 22 050 Hz, no network | **works** |
| Word-level timing exists | espeak event stream gives real word onsets in ms (verified: `یہ@0.9 کہانی@1.171 ایک@1.67 …`) | **works** |
| GPU face models | TRELLIS / 3DGS / NVIDIA Audio2Face NIM | **not runnable here** (no GPU, HF blocked) |
| Optical-flow motion blur | `minterpolate=fps=60` = 23.87 s per 2 s of 1080×1920 | **rejected** (≈4 h for 24 s) |

---

## 1. What was actually discovered this session (and it changes the plan)

### 1.1 `piper-tts` wheel is an espeak-ng trojan horse — **the biggest unlock**

`pip install piper-tts` (33 MB manylinux wheel) vendors:

* `piper_tts/espeak-ng-data/` — the full 19 MB espeak-ng data set, **including Hindi and Urdu**;
* `piper_tts/espeakbridge.so` — a compiled espeak-ng with `espeak_Synth`, `espeak_SetSynthCallback`,
  `espeak_SetParameter`, `espeak_SetVoiceByName` exported.

So the box that "has no offline TTS" (piper voice models are on HuggingFace → blocked) actually has a
complete formant synthesiser with the two languages we need. Verified:

```
espeak_Initialize(AUDIO_OUTPUT_RETRIEVAL=1) -> 22050 Hz, returns audio in the callback
espeak_SetVoiceByName("ur")  -> 4.11 s of Urdu audio for 13 words
espeak_SetVoiceByName("hi")  -> Devanagari input, correct phonemes
```

**Honest limit:** espeak is a *formant robot*, not talent. It is perfect for animatics, timing,
lip-sync rehearsal and temp tracks. It is **not** the delivery voice. The delivery voice is still the
owner's recording (or a paid TTS key) — but now the whole downstream chain is already proven against
audio that exists, so swapping in a real take is a single `--voice user` run.

### 1.2 Word timings come free, but the offsets are unusable

`espeak` emits `espeakEVENT_WORD` events with `text_position/length/audio_position`. The timing is
real; the text slice is not:

* Urdu `"یہ کہانی ایک کاپی کی ہے۔"` → events `(char=1,len=2) (char=4,len=5) (char=10,len=3)`
  = *start+1 byte, one character short* — neither byte nor codepoint offsets.
* Devanagari, same story.

Fix implemented in `build_voice_v18.py`: **timings from espeak, text from the script**. The event
count equals the whitespace-token count (verified 6/8/6/6/6 for the five cue lines), so the tokens are
zipped in reading order; a byte→char map is kept as a logged fallback only. This is checked, not
assumed — a mismatch prints a warning instead of silently shredding the line.

### 1.3 `callable-lipsync` runs here, and it is fast

`pip install callable-lipsync` (PyPI, 0.3.1) → `onnxruntime` CPU. Measured:

* `LipSync("tiny")` → 118 FLAME-2023 params @ 25 fps, **0.023 s for 2 s of audio** (~36× realtime)
* `Arkit(model="nano")` → 51 ARKit weights per frame, ~0.2 ms/frame
* 5 Urdu lines → 720-frame jaw curve in **under 2 s total**, including espeak synthesis

**Honest limit:** ARKit reproduces roughly ¾ of facial motion (it approximates lip
closure/protrusion, not true 3-D lip contact). At this scale that is invisible; on a
100 mm close-up it would not be.

### 1.4 The actor's shipped morphs are better than the GLB manifest suggested

The V17 note said "only 2 unnamed morph targets". Measured by driving each one and reading pixels:

| Mesh | morph 0 | morph 1 |
| --- | --- | --- |
| `Actor_Head` | **jaw open** (real, 88 464 changed px) | **smile / cheek raise** (190 856 changed px) |
| `EyeLeft` / `EyeRight` | gaze (cover-uncover) | gaze |
| `Wolf3D_Teeth` | (none visible) | (none visible) |

So V18 needs no new asset to make the face perform. It needs a **gain** stage, because the
actor was authored for wide shots: at max influence the mouth opens ≈1 cm — a sliver in a
close-up. V18 therefore authors a second, geometric `jawOpen` target from the head mesh
(rotate every vertex below the mouth line about a pivot on the ear axis; the probe measured
11.2 mean delta / 223 014 changed pixels at 720×1280) and **caps it at 0.62**, because past
~60 % the rotating jaw passes through the closed pose and the mouth re-closes. That cap is
measured, not aesthetic.

---

## 2. The four pillars, ranked by what they buy per hour

### Pillar A — Performance (this is the whole game)

| Lever | State | Cost | Buy |
| --- | --- | --- | --- |
| Real VO take | **blocked on owner** (20–30 min of recording) | free | the single biggest jump to the reference |
| espeak temp VO | **done** | 2 s | animatic + lipsync that already works |
| ARKit jaw driving | **done** (`build_voice_v18.py`) | 2 s | face performs the line |
| Authored jaw amplitude | **done** (page authors target, cap 0.62) | 0 | mouth reads in close-up |
| Eye gaze / blinks | gaze **done**; blinks need a morph we do not have → use 2-frame lid drop via a tiny authored target | ~1 h | kills the mannequin stare |
| Brow / squint | no morphs; authorable the same way as the jaw (2 targets) | ~2 h | emotional range |
| Head/neck micro-motion | **done** in the plate | 0 | performance, not puppetry |

### Pillar B — Look (cheap, and mostly unused)

| Lever | State | Notes |
| --- | --- | --- |
| `Actor_Hair` in close-up | **rejected** — v15 hair is a 0.29 m ring around the skull, not a cap (measured bounds x ±0.146 m, crown uncovered). Reads as floating debris. Hidden in V18. | needs a real hair cap (procedural shell or card strips) |
| Skin | currently untextured-ish in close-up; `nlmeans`+`unsharp`+`cas` finishing budget is unused | 20 min |
| Motion blur via `f0e/blur` (985★, C++ CLI) | not installed (release tarball on github releases → egress blocked) | needs owner-side install |
| `tmix`/`tblend` subframe blur | available in this ffmpeg | looks like ghosting at 30 fps; low value |
| AV1 delivery (`libsvtav1`) | available | smaller files, same look |
| Grade | already at reference level per V17 forensics | leave it alone |

### Pillar C — World (where "more film" actually comes from)

The in-house procedural GLB compiler (`build_glb_assets_v8.py`: numpy SDF `smin` →
`skimage.measure.marching_cubes` → Taubin smoothing → baked `COLOR_0` cavity AO → hand-rolled
`write_glb`) is the cheapest way to add sets, props and background characters with **no GPU and no
downloads**. It is currently used for props and was used for the elder/crowd silhouettes. It is the
right tool for: a second room, a table, a doorway, background bodies at a dinner table — i.e. the
thing that makes the reference feel like a *place* instead of a plate.

**Not available:** TRELLIS.2 (13.4 k★, image→3D) and 3DGS (24.6 k★) both need GPU + weights from
HF; SadTalker/Audio2Face NIM likewise. They stay research references, not pipeline.

### Pillar D — Sound

* `loudnorm` two-pass + `ebur128` verification already in `master_audio.py`.
* Measured on the spike: −17.5 LUFS integrated, −1.3 dBTP, 5.1 LU.
* Reference target: −17 LUFS / 0 dBTP over 58.9 s → we are inside the same window on a 10 s cut.
* Missing: room tone, cloth/breath layer, and a real VO. `afir` (convolution reverb) is available
  if we ever have an impulse response; synthesising a small-room IR from noise + envelope is 30 lines.

---

## 3. What "ultra god mode" honestly means here

Three things separate "a CG proof" from "the reference":

1. **A human voice** — nothing in this sandbox substitutes for it. Everything else is now ready for it.
2. **A face that can act** — jaw is done; the missing pieces are blinks, brows and lip-corner shaping,
   all authorable as geometric morph targets in the same way the jaw was.
3. **A place, not a plate** — one more procedurally-built set with two background bodies, shot in the
   same three-shot grammar (wide → medium → insert), would do more for "this is a film" than any
   post-processing.

Everything else people call "god mode" (4K, motion blur, AV1, film grain, LUTs) is a **last 5 %**
that we can already do and that no viewer will notice before the first two are fixed.

---

## 4. Reproduce / operate

```bash
# 1. deps (all PyPI wheels, no model downloads)
pip install piper-tts callable-lipsync soundfile numpy scipy

# 2. voice + lip sync  (espeak temp track)
python3 projects/reference-match-v17/build_voice_v18.py --voice espeak --lang ur
#    ... or your own take, once assets/vo_v18_recording.wav exists:
python3 projects/reference-match-v17/build_voice_v18.py --voice user

# 3. render the 10 s plate (2 workers, ~3.5 min)
node tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs --mode full \
  --page '/projects/reference-match-v17/page_v18_test.html?w=1080&h=1920' \
  --w 1080 --h 1920 --frames 300 --workers 2 --chunk 75 --crf 18 \
  --build-dir /tmp/v18_build --export-dir exports/reference-match-v18 \
  --out-name v18_spike.mp4

# 4. audio: the CLI's audio path drops a silent track on this page — mux + master explicitly
ffmpeg -i exports/reference-match-v18/v18_spike.mp4 \
       -i projects/reference-match-v17/assets/vo_v18.wav \
       -map 0:v -map 1:a -c:v copy \
       -af "aresample=48000,highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=11" \
       -c:a aac -b:a 192k -ar 48000 -shortest \
       exports/reference-match-v18/Copy-Chain-V18-Voice-Spike.mp4

# 5. prove the sync
python3 projects/reference-match-v17/qa_lipsync_v18.py \
        exports/reference-match-v18/Copy-Chain-V18-Voice-Spike.mp4
```

**Render cost, measured:** 300 frames @1080×1920 with 2 SwiftShader workers = **3.5 min**
(≈0.7 s/frame/worker). A 24 s cut at 30 fps = 720 frames ≈ **8.4 min**. A 60 s film ≈ 21 min.
That is the budget: length is almost free here, which is exactly why the 10-second-gate rule is
about *look*, not cost.

---

## 5. Traps recorded (so they are not hit twice)

1. **The render CLI's `--audio` silently produced a silent track** for this page (measured
   −70 LUFS). Mux and master explicitly; never trust the audio path without `ebur128`.
2. **espeak word offsets are not slices** (see §1.2). Zip tokens, log mismatches.
3. **The authored jaw re-closes past ~0.62 influence.** Cap it.
4. **`Actor_Hair` is not a hair cap.** Hide it in close-ups or build a real one.
5. **Do not trust a motion metric alone.** Pixel *motion* correlated with the audio at r≈0.34 and
   peaked at lag 2 (an artefact of head drift). Pixel *mouth-open area* correlated at r=0.93 at lag 0.
   The metric has to measure the thing being claimed.
6. **`object3D.name` is not `mesh.name`.** The GLB node names differ from the mesh names
   (`Actor_Head` vs `Wolf3D_Head`); resolve meshes by traversal, not by the JSON manifest.
