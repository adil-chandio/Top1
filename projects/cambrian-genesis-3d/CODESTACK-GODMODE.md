# CAMBRIAN GENESIS — CODE-STACK GOD-MODE (HTML / JS / WebGL / GLSL / Python / FFmpeg)

Second research pass. The first one (`ROADMAP-GODMODE.md`) was about **craft numbers** — cut rhythm,
sound economy, typography. This one is about **the machine**: what HTML/JS/WebGL/GLSL/Python/ffmpeg can
still do that we are not doing. Nothing built. Every item has the exact API / command / repo.

---

## 0. The one-line diagnosis

We are running a **2019-era capture pipeline on a 2026-era renderer**. Three specific things are
leaving quality on the floor, in order of how much they cost us:

| # | Hole | What it costs today | Fix |
|---|---|---|---|
| 1 | `page.screenshot()` frame capture | non-deterministic frames, jitter, occasional duplicate/garbage frames, 7 min for 900 f | **CDP `HeadlessExperimental.beginFrame`** |
| 2 | Post-grade in ffmpeg only, 8-bit, no deband | banding in every dark gradient; grade = second encode generation | **libplacebo shader chain + 10-bit** |
| 3 | Rasterisation only, no GI / no real DOF | flat lighting, "CG" read on close-ups | **path-traced hero frames + OIDN** |

---

## 1. CAPTURE — deterministic, atomic, 30–50 % faster

**What it is.** Chrome has an experimental CDP domain, `HeadlessExperimental`, with a method
`beginFrame`. Instead of letting Chrome composite on its own clock and screenshotting whatever is
ready, **you request one frame; Chrome runs exactly one layout→paint→composite cycle and hands you the
pixels.** The compositor is frozen between requests.

```js
const client = await page.context().newCDPSession(page);
const { screenshotData } = await client.send("HeadlessExperimental.beginFrame", {
  frameTimeTicks, interval: 33,
  screenshot: { format: "png" },
});
```

Required binary/flags (Linux only — works with `chrome-headless-shell`, *not* `--headless=new`):

```
--deterministic-mode
--enable-begin-frame-control
--run-all-compositor-stages-before-draw
--disable-threaded-animation --disable-threaded-scrolling
--disable-checker-imaging --disable-image-animation-resync
--enable-surface-synchronization
```

**Why it matters to us specifically.** Our `render_imax_ws.mjs` seeks the page then screenshots. That
is exactly the pattern that produces: dropped frames under load, uneven spacing, and two runs of the
same code producing different files. With `--deterministic-mode`, `performance.now()` follows
`frameTimeTicks` we pass in — so `poseAt(frame)` is the only clock, and **run 2 is byte-identical to
run 1**. That turns "did the render glitch?" into a hash comparison.

**Bonus: `hasDamage`.** When the returned frame reports no visual change, reuse the previous buffer
instead of re-capturing. Measured on explainer/motion-graphics: **25–40 % render-time cut**. Our static
holds (`GONE.` 1.85 s tail, card holds) get that for free.

**Also:** when `--enable-begin-frame-control` is on, the main thread stops ticking on its own — you
must run a warmup loop of `beginFrame({noDisplayUpdates:true})` while the page loads, or nothing runs.

**Cost:** 4–6 h of work in the existing render CLI. **Risk:** experimental API, Linux-only, needs the
`chrome-headless-shell` binary instead of full Chromium. **Acceptance:** two full renders → identical
SHA-256 per frame; zero dropped frames; ≥ 25 % faster.

**Reference:** `heygen-com/hyperframes` engine (`frameCapture.ts`, `screenshotService.ts`),
`@hyperframes/engine`, `puppeteer-capture` (npm), CDP docs for `HeadlessExperimental`.

---

## 2. RENDER — TSL node materials give us free film-grade passes

**What changed in three.js.** Since r183, `PostProcessing` is `RenderPipeline`, and the whole effect
stack is a **TSL node graph** (`three/addons/tsl/display/*.js`). TSL is JS that compiles to **WGSL or
GLSL** — so `WebGPURenderer({ forceWebGL: true })` runs the same node graph on our WebGL2/SwiftShader
box. No WGSL needed, no double shader write.

Passes that already exist as nodes and would each be an upgrade for us:

| Node | What it buys our film |
|---|---|
| `lut3D(sceneColor, lut)` | **the grade moves into the renderer** — one encode generation instead of two, and a `.cube` we can art-direct |
| `traa` | temporal AA — kills the stair-stepping on the vent spire and fauna legs at 720p (needs velocity MRT, no MSAA) |
| `dof` | real depth-of-field in-scene (our bokeh is currently baked) |
| `film` | time-driven grain, correct at 30 fps |
| `bloom` + `scenePass.setMRT({ output, emissive })` | **selective bloom** — the luminescent creatures glow, the fog does not |
| `godrays` | volumetric shafts through the surface haze |
| `chromaticAberration` / `rgbShift` | lens aberration only at frame edges, which is where it belongs |
| `smaa`, `ssao`/`ao`, `ssgi`, `sss` | AA, contact shadow, GI and subsurface — the four things a raster scene is missing |

**The catch, honestly:** our page is `WebGLRenderer` + `EffectComposer` today. Moving to
`WebGPURenderer({forceWebGL:true})` means `ShaderMaterial`/`onBeforeCompile` code must become node
materials. That is a real refactor — 2–3 days, and the risk is a look drift. Mitigation: port one pass
at a time and gate each on SSIM ≥ 0.98 vs the current frame for frames with no new effect.

**Cheapest slice of this:** keep everything, add only `lut3D` + `traa` + `smaa`. That is ~1 day and it
fixes aliasing and double-encoding — the two most "amateur" tells left in our master.

---

## 3. WORLD — GPU compute particles and real volumetrics

**`GPUComputationRenderer`** (`three/addons/misc/GPUComputationRenderer.js`): ping-pong float
textures holding position + velocity, advected by **curl noise** (divergence-free — no piling into
lattice points). Public demos run **up to 1,000,000 particles** this way, drawn as additive points.

For Cambrian that is: the marine snow, the sediment plume, the plankton bloom, the ash. Right now
those are instanced meshes with CPU-side motion. GPU-computed curl-noise advection reads as *fluid* —
particles swirl and fold around geometry instead of drifting in straight lines. Per-particle random
seed in the alpha channel gives free lifetime variation (no two flakes identical).

**Volumetric shafts:** raymarch a 3D noise texture along the light direction in a fullscreen pass (24–32
steps is enough at 720p), multiply by a shadow-map sample for occlusion. Cost: ~2–4 ms/frame on a real
GPU, more on SwiftShader — gate it to the 3 shots where the light breaks the surface.

**Geometry:** replace the low-poly silhouettes with **SDF raymarched creatures** (smooth unions of a
dozen primitives — the `code-path-traced-film` skill does exactly this). This is the single change that
removes our "obviously polygonal" read on the Anomalocaris close-up.

**Acceptance:** particle count ≥ 100 k with 0 draw-call increase; motion field divergence ≈ 0; frame
cost measured before/after; no frame over budget.

---

## 4. PATH-TRACED HERO FRAMES — the poster becomes photoreal

We do not need to path-trace 900 frames to get most of the value. We need 5 stills: poster, thumbnail,
and the three frames people screenshot.

**Stack:** `three-gpu-pathtracer` (progressive accumulation, area lights, DOF, real GI) +
`three-mesh-bvh` + **Intel OIDN 2.5** as the denoiser.

`oidnDenoise` is a CLI, and it changes the economics:

```
oidnDenoise --hdr beauty.pfm --alb albedo.pfm --nrm normal.pfm --clean_aux \
            -q high -o clean.pfm
```

OIDN is trained for **1 spp to converged**, and with albedo+normal aux it preserves detail. Practically:
**8–16 spp + OIDN ≈ a converged render** for a still. That turns "20 minutes per poster" into
"3 minutes of path tracing + 4 seconds of denoise".

**Acceptance:** 2560×1440 poster, ≥ 512 accumulated samples or 16 spp + OIDN, visually indistinguishable
from 256 spp reference at 100 % crop.

---

## 5. TEMPORAL — 60 fps that is real, and slow-motion that is not a time-stretch

**RIFE** (`nihui/rife-ncnn-vulkan`, or the newer Rust CLI `voximir-p/rife`) does optical-flow frame
interpolation. CPU-only is supported (`-g -1`), which matters because we have no GPU.

Two uses, both real upgrades:

1. **30 → 60 fps master.** Our camera moves are slow and smooth by design; interpolation will be near
   invisible and the motion will read "filmic" instead of "30 fps web". Use `-m rife-v4.25 -t` (scene-cut
   detection) so it never invents frames across a hard cut.
2. **True slow motion.** Render a shot at 30 fps, interpolate to 120, play at 30 → a 4× slow-mo with no
   time-stretch artefacts. `-n 120` distributes timesteps exactly. Our reveal shot would gain the
   "expensive" ramp that a time-remap can never fake.

**Traps:** never interpolate across a cut (double-exposure ghosts); never interpolate text cards
(glyph edges crawl); verify with a frame-difference scan for ghosting before accepting.

**Acceptance:** ghost score (mean abs diff between interpolated and held frame on static regions) ≤ 1.5/255;
no artefacts on the QA sheet; 60 fps master plays clean.

---

## 6. FINISH — libplacebo: GPU shaders, deband and dither inside ffmpeg

`vf_libplacebo` is a Vulkan-backed filter inside ffmpeg that exposes:

* **deband** — `deband=true:deband_iterations=3:deband_radius=8:deband_threshold=6` (recommended range
  1–4 iterations; higher radius for slow gradients — exactly our fog).
* **dithering** — blue-noise by default, plus **`dither_temporal`** so the noise moves and the eye
  cannot lock onto a pattern. Turning dithering *off* is how 8-bit banding is born.
* **custom GLSL shaders** in mpv `.hook` syntax — i.e. **our halation, anamorphic streak and AgX curve
  become a shader inside the encoder**, evaluated on GPU in float, not a chain of `gblur`+`curves` on
  8-bit YUV.
* **`lut_filename`** — a `.cube` LUT applied in the renderer.

Command shape:

```
ffmpeg -init_hw_device vulkan -i in.mov \
  -vf "format=gbrpf32le,hwupload,libplacebo=deband=true:deband_iterations=3:\
deband_radius=8:deband_threshold=6:dithering=blue:dither_temporal=true:\
custom_shader_path=film_look.hook,hwdownload,format=yuv420p10le" \
  -c:v libx264 -crf 15 -pix_fmt yuv420p10le out.mp4
```

### 6.1 Verified on our own box (tested, not assumed)

Our `imageio-ffmpeg` build **does** ship `libplacebo`, `libvmaf`, `zscale`, `libx264`, `libx265`.

**But `vf_libplacebo` does not run here.** With `LD_LIBRARY_PATH`/`VK_ICD_FILENAMES` pointed at the
SwiftShader ICD, the Vulkan device initialises, then the filter dies with `EINVAL` — even on a plain
`hwupload,libplacebo=format=yuv420p,hwdownload`. SwiftShader does not expose what libplacebo needs.
**Conclusion: the GPU shader chain is blocked on this sandbox.** Do the film-look shaders in TSL
(section 2) instead, which also removes the extra decode/encode generation. Re-test libplacebo only if
the box ever gets lavapipe or a real GPU.

**CPU fallback works, and measurably kills banding.** Tested on a 640×360 dark gradient
(`0x05070c → 0x1b3040`) at 30 fps:

```
-vf "deband=1thr=0.02:range=16:coupling=true,format=yuv420p10le"
-c:v libx264 -crf 16 -pix_fmt yuv420p10le
```

Measured on one scanline (8-bit decode for comparison):

| | distinct luma levels | max jump | jumps ≥ 2 levels |
|---|---|---|---|
| source 8-bit | 32 | 2 | **5** |
| `deband` + 10-bit | 37 | **1** | **0** |

Output profile confirmed `High 10 / yuv420p10le`. Note the build's `deband` options are
`1thr..4thr`, `range`, `coupling`, `blur` — **not** `1radius/2radius`.

This is a 20-minute change to the grade command and it removes the single most likely complaint
("why does the fog look like a poster") on every platform that re-encodes us.

**10-bit matters here.** Our film is dark fog and slow gradients — the exact content where 8-bit
`yuv420p` bands. `yuv420p10le` + dither costs ~15 % bitrate and removes the flaw entirely.

---

## 7. TYPE — letters with axes and per-glyph physics

Our type is currently drawn on a canvas / DOM and baked. Two libraries change that:

* **`troika-three-text`** — SDF glyphs generated in a worker, patched into any three material, crisp at
  any resolution, correct kerning/ligatures/bidi.
* **`countertype/three-text`** — HarfBuzz (WASM) shaping → triangulated 3D glyph geometry, **variable
  font axes exposed and animatable, per-glyph shader attributes**. Tessellation 10–100 ms, cached
  afterwards; axis change forces a re-tessellation (~50–100 ms — fine for a 9-frame entrance).

What that buys: `GONE.` where the `wght` axis slides 900→100 as it fades; letters with per-glyph
random delay so the word assembles instead of fading; type that receives the scene's light and fog
instead of sitting on top of it. This is the difference between "title card" and "title design".

**Acceptance:** tracking expressed in **em** (0.05–0.12 for caps — see the craft doc; we are at 0.27),
no SDF softness at 4K, glyph count / draw calls unchanged.

---

## 8. SOUND — convolution, not synthesis

Our audio is numpy synthesis + a hand-written reverb. Two Python libraries close the gap to "recorded":

* **`pedalboard`** (Spotify, C++ under the hood, 300× faster than pySoX): `Convolution(ir.wav)` for a
  **real impulse response**, `Compressor(threshold_db, ratio)`, `Limiter`, `Reverb`, `HighpassFilter`.
  Parameters can be automated per-chunk (`board.process(chunk, reset=False)`) — that is how you build a
  real **sidechain duck** from the VO envelope instead of a static gain.
* **`pyloudnorm`** / ffmpeg `loudnorm` two-pass for the delivery master.

Why convolution specifically: a synthetic reverb tail is the #1 tell of machine audio. A 1.5 s IR
recorded in a real room (or a generated but physically-modelled one) puts the voice *inside* a space.
Combine with room tone at −18 dB under the VO and the "AI voice is too clean" problem disappears.

**Acceptance:** voice-over-music ≥ 10 dB in 300 Hz–4 kHz, room tone audible in gaps at −18 dB rel,
convolution tail decays to −60 dBFS, LUFS/TP unchanged.

---

## 9. ORCHESTRATION — the plumbing that makes it "autonomous"

| Piece | The code |
|---|---|
| One source of truth | `film.timeline.json` — shots, beats, word cues, sfx map, captions, grade, variants |
| Parallel render | Node `worker_threads`, one Chrome per worker, frame ranges — **pipe PNG straight into ffmpeg** (`streamingEncoder` pattern) instead of writing 900 files |
| Static dedup | CDP `hasDamage:false` → reuse previous buffer |
| Resume | skip frames whose hash file exists (already have) |
| Gate | metrics script; `clip ≤ 0.05 %`, `LRA ≥ 6`, `TP ≤ −1.5`, banding pass, else exit 1 |
| Variant search | 6 cuts at 384×216/8 spp → score → render winner only |
| Contract tests | golden-frame SHA at 0/450/899, audio RMS per bus, caption count |

**Acceptance:** `npm run film` from clean clone produces the same master hash twice; a broken build
cannot reach `exports/`.

---

## 10. Order of attack (impact ÷ hours)

| Hrs | Work | Why first |
|---|---|---|
| 1 | `--deterministic-mode` + `beginFrame` smoke test | verified: ffmpeg has placebo/vmaf but **placebo is blocked here**; capture path still unchecked |
| 4 | CDP `beginFrame` capture in the render CLI | determinism + 25–40 % faster, unblocks everything else |
| 4 | `lut3D` + `traa` + `smaa` node passes | aliasing + double-encode gone |
| 0.5 | `deband` + `yuv420p10le` on the master (**verified: 5→0 hard jumps**) | banding gone, permanently |
| 6 | GPUComputationRenderer curl-noise particles | the world starts moving like fluid |
| 6 | Path-traced poster + OIDN | photoreal key art |
| 8 | RIFE 60 fps / true slow-mo | perceived production value |
| 6 | pedalboard convolution + real duck | voice stops sounding synthetic |
| 8 | three-text variable-axis type | title design, not title card |
| 16 | libplacebo GLSL film-look hook (or TSL equivalent) | halation/AgX in float |

---

## 11. Traps (learned from the sources, not from guessing)

1. **`EffectComposer` does not run on `WebGPURenderer`.** If we go node materials, the old composer
   must go. Do not run two post stacks side by side.
2. **TSL/`RenderPipeline` needs three ≥ r183**; node post is r183+ (`PostProcessing` → `RenderPipeline`).
3. **Don't interpolate across cuts or on text.** RIFE `-t` exists for a reason; ghosting on glyphs is
   worse than 30 fps.
4. **Never disable dithering** when writing 8-bit — the banding is instant and permanent.
5. **`--deterministic-mode` is Linux + `chrome-headless-shell` only.** macOS/Windows crash or drift;
   we are on Linux, so this is a win, but pin the binary.
6. **Path tracing needs a real GPU in practice.** SwiftShader will run it, slowly. Budget 1.2–5 h for
   anything film-length; use it for stills first.
7. **`libplacebo` is Vulkan-only and SwiftShader is not enough.** Tested: device opens, filter returns
   EINVAL on a plain format convert. Do not design a chain around it on this box.
8. **Two grade generations = one generation of quality.** Moving the LUT into the renderer is not just
   tidier, it is measurably cleaner.

---

## 12. Repos and docs, all in one place

| Thing | Where |
|---|---|
| CDP `HeadlessExperimental.beginFrame` | chromedevtools.github.io/devtools-protocol/tot/HeadlessExperimental |
| Deterministic capture engine | `heygen-com/hyperframes` · npm `@hyperframes/engine` · `puppeteer-capture` |
| Node post / TSL | `mrdoob/three.js` r183+ (`three/tsl`, `three/addons/tsl/display/*`) |
| GPU particles | `three/addons/misc/GPUComputationRenderer.js` |
| Path tracer | `gkjohnson/three-gpu-pathtracer` + `gkjohnson/three-mesh-bvh` |
| Denoiser | `RenderKit/oidn` (`oidnDenoise`, v2.5) |
| Frame interpolation | `nihui/rife-ncnn-vulkan` · `voximir-p/rife` · `k4yt3x/video2x` |
| GPU finish | `haasn/libplacebo` · ffmpeg `vf_libplacebo` |
| Type | `protectwise/troika` (`troika-three-text`) · `countertype/three-text` · `harfbuzz/harfbuzzjs` |
| Audio | `spotify/pedalboard` · `csteinmetz1/pyloudnorm` |
| Whole-method reference | `vargHQ/skills` → `code-path-traced-film`, `media-judge`, `video-sound` |
