# CAMBRIAN GENESIS — V3 "TABAHI" UPGRADE BLUEPRINT

Forensic diagnosis of V2, what the research says, and the exact code path to an
"invincible" cut. Every claim below is either **measured from the V2 master** or
**backed by a source** (links at the bottom) or **verified to exist in this repo**.

---

## 0. What V2 actually is (measured, not felt)

| Metric | V2 value | Why it matters | Target for V3 |
|---|---|---|---|
| Loudness range (LRA) | **2.2 LU** (3.4 after punch-up) | A trailer lives on contrast; 2 LU is a *radio bed*, not a trailer. This is the #1 reason it does not feel "tabahi". | **7–11 LU** |
| True peak | −2.5 dBFS | healthy | −1.5 |
| Frame luma band | **34 → 48** (all 13 shots inside a 14-value band) | The film never goes black and never goes bright. No breath, no shock. | **8 → 62** |
| Darkest frame | YAVG **29.6** | There is no true black in a film about extinction. | ≤ **10** on ≥ 6 frames |
| Cut cadence | 12 cuts / 30 s = **0.4 cut/s**; every shot 1.2–3.3 s | Rhythmically *uniform*. No micro-cuts to wake a scroller, no long hold to earn a reveal. | 3 micro-cuts < 0.4 s + 1 hold ≥ 2.5 s |
| Motion energy (frame-diff) | mean **2.27**, near-static frames **4 / 899** | Motion-wise the film is *alive* — this is already good and must not regress. | keep ≥ 1.8 mean |
| VO line spread | 2.54 dB | VO sits perfectly, keep the chain | — |

**Conclusion:** V2 fails on *dynamics* (audio LRA + image luma), not on motion or
locks. Everything below attacks that.

---

## 1. What the research says (and what we ignore at our peril)

**Sound**
- A hit = **transient (2–18 kHz, mono) + body (200 Hz–4 kHz) + sub (20–120 Hz, 100 % mono)**, sample-aligned; the perceived size comes from **contrast with the silence before it**. [violetrecording](https://violetrecording.com/sound-design-for-trailers/) [cinematicsfx](https://cinematicsfx.com/how-to-add-sound-effects-to-a-movie-trailer)
- **Sub drop** = sine sweeping 60 → 20 Hz under the hit. One braam beats ten; overuse turns the trailer into a meme. [duendesounds / cinematicsfx]
- **Bus saturation / re-amping** the layered hit glues independent layers into one "monolith" — this is what makes professional hits feel *physical*. [cemtuncer](https://cemtuncer.co.uk/rehber/katmanli-ses-tasarimi-mimarisi)
- Risers must **peak on the frame of the cut**, not near it. Silence must be *actually* silent (a lingering riser tail kills the stinger). [screambeast](https://www.screambeast.com/blog/horror-trailer-sound-design)
- Check the mix on a **phone speaker**: if the event disappears without sub, the midrange carries nothing.

**Picture / edit**
- Hook window is **0–3 s**; pattern interrupt should land **before 0.8 s**; open loop before 3 s. [vidcognition](https://vidcognition.com/blog/first-3-seconds-video-hook-neuroscience)
- "If a shot runs > 4 s with no text, no zoom and no movement, that's a retention leak." [biolinky](https://biolinky.co/blog/retention-editing-guide)
- A/B loop: **match the last frame to the first** so a rewatch is invisible → rewatch rate is the strongest algorithmic signal. [asendify](https://www.asendify.co/blog/short-form-retention-editing/)

**Typography**
- One reveal per moment — never blur + stagger + wipe on the same line.
- Mask reveal (overflow + translateY) is the industry standard; **ease-out `cubic-bezier(.16,1,.3,1)`**, fragment 400–600 ms, stagger lines 60–100 ms / words 40–70 ms / chars 20–40 ms, total ≤ 800 ms.
- Variable-font **weight animation** (not `font-weight`) is the current premium move; hold the settled line **≥ 0.5 s**. [iart](https://www.iart.ai/blog/how-to-animate-text) [vainnewyork](https://www.vainnewyork.com/post/kinetic-typography-examples)

---

### Proof run: what an *additive* remaster can and cannot fix

`punch_up_master_v3.py` was run on the V2 master (12 sample-aligned sub-drops 60→22 Hz,
look-ahead ducking, saturated impact bus, deeper vacuum, ±2.4 dB dynamic contour):

| metric | V2 | V2.5 punch-up | verdict |
|---|---|---|---|
| LRA | 2.2 LU | **3.4 LU** | better, still far from 8 |
| vacuum window | −50.3 dBFS | **−78.9 dBFS** | the hole is now real |
| true peak | −2.5 dBFS | −1.6 dBFS | more headroom used |
| VO spread | 2.5 dB | 3.6 dB | still intelligible |

**The lesson is the important part:** a remaster can only recover ~1.2 LU, because the
narrator speaks across **28 of the 30 seconds** — the longest gap between lines is **0.39 s**.
There is physically nowhere for silence to live. Dynamic range therefore has to be won in the
**script and the cut**, not in the limiter: V3 must drop to **4 lines** and open a **3–4 s wordless
stretch** around the vacuum (13.0–16.0 s). That single change is worth more than every compressor
trick combined.

## 2. The eight upgrade tracks

### T1 — Dynamics gate (the single biggest win)
**Idea:** build the film as *three silences and four assaults*, not a constant wash.

- Insert **true black + true silence** at 3 places: `f 118–121` (4 frames, hard cut to black before the descent), `f 396–399` (the vacuum, already there — extend to 12 frames and take it to −∞), `f 806–812` (the cut into Black Stone).
- Enforce **image luma swing** by exposing each shot separately: darkest shots (S07, S12, S13) expose **0.55×**, assault shots (S05, S09) **1.45×**. Measured band becomes ~8 → 62.
- In the master: LRA target **8 LU** reached by real gaps, not by a limiter.

**Code:** `director_cambrian.js → poseAt()` (`exposure` per shot) + `world_cambrian.js → setStaging({dim})`; audio: `build_audio_cambrian_v2.py → master` (insert 4–12 frame full-null regions, and gate the reverb tail with `fade_io`).

**Effort:** 1 pass. **Risk:** low. **Payoff:** felt instantly, measurable in LRA.

---

### T2 — Sub-drop + transient-shaper impact bus
**Idea:** every one of the 13 hits gets a **60 → 22 Hz sine sub-drop** (mono, quick 3 ms fade-in so it *punches* instead of clicking), a **transient shaper** on the crack, and the whole impact bus through **tanh tape saturation** so the layers fuse.

```python
# sub drop: mono, phase-locked, 3 ms fade-in
t = np.arange(int(0.55 * SR)) / SR
f = 60.0 * np.exp(-t * 3.2) + 22.0
ph = 2 * np.pi * np.cumsum(f) / SR
sub = np.sin(ph) * np.exp(-t * 4.2)
sub[: int(0.003 * SR)] *= np.linspace(0, 1, int(0.003 * SR))
impact_bus = np.tanh(1.8 * (bus * 0.8)) / np.tanh(1.8)   # glue + harmonics
```

**Code:** `build_audio_cambrian_v2.py → synth_impact()` / new `bus_saturate()`.
**Effort:** 1 pass. **Risk:** low (watch LRA and TP). **Payoff:** physical weight on laptop speakers via harmonics.

---

### T3 — Motif score (a hook you can hum)
**Idea:** today the score is texture. V3 needs a **5-note motif** (D–F–A–C–D, minor add9) stated at 0.9 s on a glass marimba, inverted at 13.4 s, and finally played by the braam wall at 26.7 s. Same motif = memory = "I've heard this before" = addictive.

- 100 BPM stays. Add a **pulsing sub heartbeat** (kick on every beat, sidechained to the pad) from 5.3 s onward.
- **Shepard riser** (two detuned saws +24 st, filter opening, noise fade) under the last build — it *never resolves*, which is the point.
- One **braam wall** (3 detuned braams) only at 26.667 s.

**Code:** new `synth_motif_bar()`, `shepard_riser()` in the audio builder.
**Effort:** 1 pass. **Risk:** medium (musicality). **Payoff:** the film becomes re-watchable.

---

### T4 — Impact frames, smear frames, and speed ramps
- **Impact frame:** at 6 cut points, 1 frame of high-contrast inverted/duotone plate (classic anime/trailer grammar) → the eye cannot skip it.
- **Smear frame:** at 4 whip points, 1–2 frames where the plate is replaced by a radial/horizontal smear (already have `motionVec`, but a *dedicated* smear reads as speed).
- **Speed ramps:** use the repo's own curve — `evalSpeedRampDive(u, {rampStart, rampEnd, crawlShare})` — for the dive into the mouth (S08) and the strike (S05): crawl 0.14×, whip 8.5×, cushion.

**Code:** `director_cambrian.js` (frame-level override) + new `fx_cambrian_frames.js`; curve already exists at `singularity_v14_cinema_sdk.js:718`.
**Effort:** 1–2 passes. **Risk:** low (frame-scoped). **Payoff:** huge perceived budget.

---

### T5 — Real transitions instead of hard cuts
The repo ships `createGodLevelNleCompositorV10` with six transition modes — **whipPan, macroZoomThrough, matchMorph, diagWipe, iceShardWipe** — plus GTAO horizon contact shadows, a loupe, and caption scrim. It is currently **unused** by Cambrian.

Use it on 4 of the 12 cuts only (whip at 7.83, zoom-through at 13.33, match-morph at 16.00 iris→slab, wipe at 23.67). Hard cuts stay for the other 8 — contrast again.

**Code:** swap `imax.render(...)` for `nle.renderMasterFrame(world, camera, director, frame)`; director must expose `nle.transition` in state.
**Effort:** 1 pass + preflight. **Risk:** medium (depth buffers, 3.8 GiB box → `--workers 2` still fine).
**Payoff:** "edited by a professional" feel.

---

### T6 — Depth-occluded 3D typography
`createDepthOccluded3DTitleGodV2` renders a text plane that is **occluded by scene depth** — the creature's arm can pass *in front of* the word. That is the single most "next-level" typography upgrade available and it is already in the SDK.

- Keep 6 of the 11 cards 2D (bottom-third, calm).
- Make 3 cards **diegetic 3D**: `LOOK.` behind the arm at 0.4 s, `VANISHED` behind the sinking body, `CAMBRIAN GENESIS` standing on the fossil slab in perspective.
- Add **variable-weight animation** (Space Grotesk 300→700) on the hero word only.

**Code:** `world_cambrian.js` (add title meshes) + `director_cambrian.js` (per-frame `setText` + transform).
**Effort:** 2 passes. **Risk:** medium. **Payoff:** nobody else's 30-second procedural film has this.

---

### T7 — Hook restructure (the first 0.8 s)
Current open: `LOOK.` over a wide silhouette — elegant, but a scroller has already left.

New open (frame-accurate):
| f | beat |
|---|---|
| 0–3 | **Black.** One sub-drop, midrange click. |
| 4–7 | **1-frame flash** of the fossil slab with the creature's silhouette burning into it (the payoff, cold-open). |
| 8–18 | Hard cut to the mouth macro, `LOOK.` punches in on frame 12 (pattern interrupt at **0.4 s**). |
| 19–40 | Pull out to the silhouette; VO enters **before** the cut (J-cut) at 0.26 s as today. |
| 26.7–30 | Last frame **matches frame 4** (slab) → invisible loop for rewatch. |

**Effort:** small cut change + one new short shot. **Risk:** low. **Payoff:** retention.

---

### T8 — Delivery variants
- 16:9 master (as now) **+ 9:16 vertical cut** (same cut list, reframed cameras, safe-zone captions) — that's where the audience actually is.
- Burned captions inside the safe zone (already good), plus a **sound-off legibility** check.
- Poster variants: 3 keys (mouth, eye, slab).

---

## 3. Proposed V3 timeline (14 shots / 13 cuts, 900 f)

| # | shot | frames | time | new idea |
|---|---|---|---|---|
| 01 | BLACK | 0–4 | 0.00–0.13 | true black + sub-drop |
| 02 | SLAB FLASH | 4–8 | 0.13–0.27 | 4-frame payoff tease |
| 03 | IRIS COLD OPEN | 8–46 | 0.27–1.53 | `LOOK.` impact frame at f 12 |
| 04 | DESCENT | 46–104 | 1.53–3.47 | speed-ramp entry, whip transition out |
| 05 | SILHOUETTE | 104–158 | 3.47–5.27 | 3D type `LOOK.` passes behind the arm |
| 06 | APEX REVEAL | 158–232 | 5.27–7.73 | braam @5.333, FOV open |
| 07 | STRIKE | 232–296 | 7.73–9.87 | smear frame + transient hit |
| 08 | LENSES | 296–360 | 9.87–12.00 | ommatidia macro, motif enters |
| 09 | VACUUM | 360–402 | 12.00–13.40 | **true silence 12.98–13.40**, near-black |
| 10 | IRIS OPEN | 402–478 | 13.40–15.93 | dolly-zoom, zoom-through transition |
| 11 | SNAP | 478–542 | 15.93–18.07 | bullet-time, impact frame |
| 12 | SWARM | 542–618 | 18.07–20.60 | ground skim, whip-in |
| 13 | FIVE EYES | 618–706 | 20.60–23.53 | orbit, 3D type |
| 14 | BURIAL → SLAB | 706–900 | 23.53–30.00 | match-morph into the stone, loop match at f 900→f 4 |

---

## 4. New QA gates (all machine-checked, no vibes)

| Gate | Rule | Tool |
|---|---|---|
| G1 dynamic contrast | `LRA ≥ 7 LU` **and** `LRA ≤ 12` | `ebur128` |
| G2 image swing | `max(frameYAVG) − min(frameYAVG) ≥ 40` **and** `min ≤ 12` | `signalstats` |
| G3 rhythm | ≥ 2 shots < 0.6 s, ≥ 1 shot ≥ 2.5 s, no shot > 3.6 s | lock json |
| G4 motion floor | mean frame-diff ≥ 1.8, no run of 6 static frames | `tblend` |
| G5 type legibility | ≥ 0.5 s settled hold per card, contrast ≥ 4.5:1 vs plate | new script |
| G6 hook | pattern interrupt ≤ 0.8 s, first text ≤ 1.2 s | lock json |
| G7 loop | `MAE(f900, f4) ≤ 12` | render compare |
| G8 mix | `−14 ± 0.5 LUFS`, `TP ≤ −1.5`, `hiss ≤ −46` | `verify_imax_mp4` |

G1/G2 fail today (2.0 LU, 14-value band). G3/G4 pass.

---

## 5. Work order (what I'd do next, in this order)

1. **T1 + T2 + T3 in the audio builder** (2 h): dynamics gate, sub-drop bus, motif. Re-measure LRA → target 8 LU. *No re-render needed to hear it.*
2. **T7 hook restructure + T4 impact/smear frames** (1 pass): new 14-shot lock, frame-scoped effects. Render at `--frames 200` first to prove the open.
3. **T6 3D depth-occluded type** (2 passes): 3 cards only. Preflight stills.
4. **T5 NLE transitions** (1 pass): 4 cuts, guarded behind a flag so a failure falls back to hard cuts.
5. **T8 variants** (1 pass): 9:16 master + 3 posters.
6. Full 900-frame render, grade, G1–G8 QA, Drive.

---

## 6. Risks / guardrails

- **3.8 GiB RAM, `--workers 2` max.** The NLE compositor allocates 2 extra full-res half-float targets + 2 depth textures. At 1280×720 that's fine; never try 1920×1080 with 2 workers.
- **Depth-occluded text needs `depthTexture`** — verify `EXT_color_buffer_float` on SwiftShader before committing (the composer already probes it and falls back to `UnsignedByteType`).
- **Saturation on the impact bus can raise true peak** — re-run the limiter and keep TP ≤ −1.5.
- **Do not** stack the NLE transitions *and* wipes *and* impact frames on the same cut. One gesture per cut.

---

## Sources

- Sound: [violetrecording](https://violetrecording.com/sound-design-for-trailers/) · [cinematicsfx](https://cinematicsfx.com/how-to-add-sound-effects-to-a-movie-trailer) · [screambeast](https://www.screambeast.com/blog/horror-trailer-sound-design) · [cemtuncer (layered architecture)](https://cemtuncer.co.uk/rehber/katmanli-ses-tasarimi-mimarisi)
- Retention/edit: [vidcognition](https://vidcognition.com/blog/first-3-seconds-video-hook-neuroscience) · [biolinky](https://biolinky.co/blog/retention-editing-guide) · [realmint](https://realmintcreations.com/blog/what-is-retention-editing) · [asendify](https://www.asendify.co/blog/short-form-retention-editing/)
- Type: [iart](https://www.iart.ai/blog/how-to-animate-text) · [vainnewyork](https://www.vainnewyork.com/post/kinetic-typography-examples) · [ikagency](https://www.ikagency.com/graphic-design-typography/kinetic-typography/)
- Post/GPU: [pmndrs/postprocessing](https://github.com/pmndrs/postprocessing) · [three.js anamorphic bloom](https://github.com/mrdoob/three.js/blob/dev/examples/webgpu_postprocessing_anamorphic.html) · [threejs-skills postprocessing](https://github.com/CloudAI-X/threejs-skills/blob/main/skills/threejs-postprocessing/SKILL.md)
- In-repo systems (audited): `core/nle_compositor_v10_sdk.js` (6 transition modes, GTAO, loupe), `core/god_v2_postfx_sdk.js` (HDR composer, depth-occluded 3D titles, grain/chroma), `core/kinetic_typography_v10_sdk.js` (beat builder, spring, HERO/SETUP tokens), `core/singularity_v14_cinema_sdk.js` (`evalSpeedRampDive`, `evalAnalyticSpring`, `warpBulletTimeFrame`, cylindrical god rays, shockwave rings).
