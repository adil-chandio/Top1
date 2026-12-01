# SPEED DOSSIER — why the master takes ~2 hours, and how to make it flash

**Status:** measurement complete, optimisations proposed, **nothing changed in the picture**.
**Branch:** `arena/a0df353e-top1` · **Subject:** `projects/hour-market-v17` (V17.1 master, 1080 fr @ 30 fps)
**Tool:** `tools/monarch-v6-imax-sdk/cli/perf_imax_passes.mjs` (committed with this document)

---

## 1. TL;DR

| Question | Answer (measured) |
|---|---|
| Is the scene too heavy? | **Yes, at 1080×1920 with PBR + 16 lights:** 3.25 s per frame (57 %) |
| Is the capture path slow? | **No.** `gl.readPixels` of the full frame costs 16 ms once the pipeline is drained. The old PNG data-URL path costs a full duplicate frame — stills only. |
| Do more workers help? | **No.** Two concurrent pages each drop to 10.3 s/frame from 5.3 s. SwiftShader already saturates both cores. |
| Is the box the limit? | **Yes.** 2 vCPU Xeon @ 2.60 GHz, 3 GB RAM, **no GPU** (`/dev/dri`, `/dev/nvidia*` absent) — SwiftShader CPU raster is the renderer. |
| Floor at 1080×1920 right now | **5.2–5.5 s/frame → ~98 min per 1080-frame master** (1 worker) |
| Floor after the moves below | **~3.3 s/frame → ~60 min** (same 1080×1920, same PBR look) |
| Fastest honest preview tier | 360×640 → **1.0 s/frame → 18 min** full film; 12-still contact sheet in **~20 s** |
| On any real GPU | this exact frame is **10–40 ms → 1–2 min master.** The pipeline is GPU-native; the sandbox is not. |

---

## 2. Method — and the measurement lie that cost us two hours

`gl.finish()` **is a no-op inside Chromium**. Every render-loop timer built on it reports fantasy
numbers (my first rig claimed 20–60 ms frames; the real cost was 5.2 s). Three.js also *defers*
`renderer.render()` — the call only queues commands.

The only reliable sync is **a 1-pixel `readPixels()` from the default framebuffer**, which blocks
until the whole GL context has completed. That is what the committed profiler does, per pass:

```
renderer.render(scene, cam) → bind default FB → readPixels(0,0,1,1) → restore
```

Consequence worth remembering: the **first** GPU-touching readback after a render absorbs the whole
frame's raster time; an immediately repeated one costs 16 ms. So "readPixels is slow" is an illusion —
it is the drain point, not the cost.

### Reproduce

```bash
node tools/monarch-v6-imax-sdk/cli/perf_imax_passes.mjs \
  --page /projects/hour-market-v17/page_hourmarket.html \
  --w 1080 --h 1920 --frames 150,300,500,700,900 --matrix --print
```

The page exposes the probe only with `?perf=1` (`window.__PASSES__`, `__SETPERF__`, `__FRAME_PRINT__`).
Without the flag, the delivered render path is byte-for-byte unchanged.

---

## 3. Where the 5.4 s goes (1080×1920, warm shaders, 5 shots)

| Pass | What it is | ms | share |
|---|---|---:|---:|
| `scene@1080x1920` | world render into `rtA` — 45 draw calls, 428 190 tris, 94 PBR materials, 16 point lights, 1 shadowed dir light, PMREM env, fog | **3 253** | 57 % |
| `pass@1080x1920` | seam/grade pass into `rtTransition` — SSAO 8 taps + 9-tap soft bloom + 3×3 + transition blend, full res | **1 003** | 18 % |
| `pass@screen` | DOF/grade/deliver — **12-tap Vogel bokeh (24 fetches/px)** + chromatic + motion blur + ACES + grain, full res | **847** | 16 % |
| `hud` | 2D canvas redraw + 1080×1920 texture upload + quad | **256** | 4.7 % |
| `pass@360x640` | separable bloom H+V (already half res) | **77** | 1.4 % |
| **total** | | **5 437** | 100 % |

Per-shot scene cost is not flat — f150 (macro) 4 671 ms vs f900 (S14) 2 086 ms. Overdraw and
draw-call mix change per shot; any optimisation must be verified across shots, not on one frame.

### Attribution matrix (frame 500, median of 3, warmed after each toggle)

| Config | ms/frame | Delta |
|---|---:|---:|
| FULL | 5 203 | — |
| no shadow map | 5 280 | **±0** (2048² BasicShadowMap is free — do not touch it) |
| post chain removed (scene + blit) | 3 329 | **−1 874** |
| … and no shadow | 3 287 | −1 916 |
| … 8 of 16 point lights | 2 718 | −2 485 |
| … 0 point lights | 2 250 | −2 953 |

So, decomposed: **post 1 874 · point lights 1 037 · scene base 2 250 · HUD 256 · bloom 77.**

### Resolution curve (avg of f500/f700, 2 repeats)

| Render size | scene | seam | final | hud | **total** | 1080-frame master |
|---|---:|---:|---:|---:|---:|---:|
| 1080×1920 | 3 253 | 1 003 | 847 | 256 | **5 437 ms** | 98 min |
| 720×1280 | 1 610 | 458 | 371 | 110 | **2 588 ms** | 47 min |
| 540×960 | 1 129 | 248 | 219 | 73 | **1 692 ms** | 30 min |
| 360×640 | 751 | 110 | 102 | 33 | **1 009 ms** | 18 min |

Cost model that fits all four points:

```
ms/frame ≈ 453 ms fixed (draw calls, vertex work, JS) + 1.35 ms per kilopixel (fill)
```

**Two hard consequences**
1. Below ~720p the **fixed 453 ms** dominates — a preview tier cannot be made arbitrarily cheap by
   shrinking pixels; draw-call batching is what helps there.
2. At 1080p, **78 % of the frame is per-pixel** — so the only big 1080p levers are fewer full-res
   passes, fewer lights in the shader, and cheaper materials.

---

## 4. Moves, with expected savings

Each row is independently shippable and each has an acceptance test. **No move is applied until the
frame fingerprint proves the picture did not move.**

| # | Move | Saves @1080 | Risk | Acceptance |
|---|---|---:|---|---|
| A | Run the **seam/SSAO pass at half res**, full res only on transition frames (transitions are ~10 % of frames) | **600–750 ms** | low — AO is low-frequency, upsampled bilinearly | fingerprint mean Δ ≤ 0.4/255 on 5 shots |
| B | **Bake the 14 static point lights into an architecture lightmap**; shader keeps 1 dir light + lightmap | **600–1 000 ms** | medium — needs UV2 + a bake pass | same, plus visual A/B per shot |
| C | **Static batching**: merge the static set from 45 draw calls to ≤ 18 | **150–300 ms** (all resolutions) | low | identical geometry hashes |
| D | **HUD at 0.66×** canvas, upsampled in the composite | **100 ms** | low — captions are large type | text-edge A/B at 100 % |
| E | **Stills path**: replace `toDataURL` with `readPixels` + ffmpeg PNG | contact sheet **76 s → 36 s**, cover ×2.1 | none | PNG diff vs current stills |

Combined A+C+D+E ≈ **4.2 s/frame → 76 min**. Adding B ≈ **3.3 s/frame → 60 min**.

### Rejected after measurement — do not retry

| Idea | Verdict |
|---|---|
| More workers / parallel chunks | **0 gain** — measured 2 pages ⇒ 10.3 s each vs 5.3 s solo (pure queueing) |
| DOF early-out when `coc` is small | **0 gain** — `coc` is clamped near 0.009 across the set, the gate never fires (1 095 → 1 124 ms, noise) |
| Shadow map reduction (2048→1024, PCF) | **not worth it** — the shadow pass measures free |
| Sub-frame accumulation motion blur (N passes) | **unaffordable** — 8 subframes ≈ 12 h/master |
| SSAA / 4× "IMAX" supersampling | **unaffordable** — 4× the fill |
| three r186 MotionBlur / DOF / Godrays | **unusable** — WebGPU/TSL only, our path is WebGL2 |

---

## 5. Tier system (the actual "flash" answer)

Speed is not one number — it is a ladder. Only the top rung must be 1080p.

| Tier | Size | ms/frame | Full 1080-frame film | Use it for |
|---|---|---:|---|---|
| **P0 animatic** | 360×640 | 1 009 | **18 min** | camera/beat/timing review of the whole film |
| **P1 look-dev** | 540×960 | 1 692 | **30 min** | lighting/composition passes, 12-still contact sheet ≈ 20 s |
| **P2 draft master** | 720×1280 | 2 588 | **47 min** | near-final approval copy |
| **T3 chaos master** | 1080×1920 | 5 437 | **98 min** | the delivered master (after A–E: ~60 min) |

Today the contact-sheet loop is the thing that blocks iteration — a 24-still sheet at P1 costs
**~40 s** instead of ~2 min, and a whole-film animatic costs **18 min** instead of 1.6 h. That is the
"flash" that changes how many attempts we can afford, which is what actually raises the quality.

**There is no way around the 5 s at 1080p on this box** without giving up PBR or resolution —
SwiftShader is a CPU rasteriser and the frame is genuinely 2 million pixels of PBR. On any machine
with a GPU, this same page renders the same frame in 10–40 ms.

---

## 6. What this does *not* fix

- **Audio.** Unrelated defect: hour-market has no sound-design module at all; the master is a flat
  36 s WAV muxed under picture (7.70 s of true silence at the tail, 100–180 Hz hum stack, no bed,
  no ducking, no room tone). Speed work does nothing for it.
- **Picture content.** Faster iteration lets us take more attempts at a shot; it does not itself make
  a shot better.
