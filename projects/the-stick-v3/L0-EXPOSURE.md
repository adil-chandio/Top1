# L0 — exposure law: measured

Flag: `?exposure=1` (implies `?hdr=1`). **Off by default** — with the flag off the frame is
byte-identical to v1 (`md5` of S02 before/after the change: `1efd3892…` both).

## 1. What was actually wrong (found by measuring, not by guessing)

`CinemaPost` draws the scene into a render target. three r160 does **not** tone-map into a
render target (`currentRenderTarget !== null → NoToneMapping`, three.module.js:20716), and
the target was 8-bit. So in v1:

- `renderer.toneMappingExposure = 1.28 / 0.72` **never reached the picture**;
- highlights hard-clipped at 1.0 (no shoulder) → blown shirts;
- shadows got no toe → dead black.

Same instant, same scene, only the post pass switched:

| shot | post OFF (real tone map) | post ON (v1) |
|---|---|---|
| S02 market — YAVG / dead black | 66.3 / 11.8 % | **26.8 / 46.9 %** |
| S08 clinic CU — clipped white | 0 % | **15.5 %** |
| S01 void — dead black | 27.3 % | **82.9 %** |

v1's dead black and blown highlights were a **pipeline bug**, not a lighting choice.

## 2. What was built

| file | change |
|---|---|
| `render_post.js` | `hdr:true` → half-float scene-linear target; exposure, AgX (copied from r160), sRGB and a black-floor lift now happen **inside** the post pass. Legacy path untouched. |
| `exposure_law.js` | new. Meters every shot at 3 fixed instants (20/50/80 %), centre-weighted, through the same tone curve; solves exposure in JS (one render, not one per guess); raises a hemisphere fill only if shadows stay dead; ties sky/fog colour to the fill. |
| `page_stick_master.html` | wiring + `?hdr ?exposure ?lift ?sat ?grain ?hal ?ca ?coc`; void shots share one metering so the loop seam cannot step. |
| `tools/exposure_probe.mjs`, `tools/cost_probe.mjs` | the rulers used below. `audit_frames.mjs` gained one additive column (`nearBlackPct`, ≤14). |

Correctness check of the HDR path: with every lens effect off it reproduces three's own
canvas output on S08 **exactly** (YAVG 112.3, dead 3 %, sat 37, detail 10.04, edge 25.9 — all equal).

## 3. Result — 16 shots, mid-shot frame, full pipeline, audit ruler (216×384)

| shot | scene | YAVG v1 → L0 | dead ≤6 v1 → L0 | near ≤14 v1 → L0 | clipped v1 → L0 | detail v1 → L0 | exposure / fill / limited by |
|---|---|---|---|---|---|---|---|
| S01 | dark | 13.6 → **28** | 82.9 → **0** | 84.7 → 75 | 0 → **0** | 5.07 → 5.9 | 0.659 / 0 / highlight_p99 |
| S02 | market | 26.8 → **49.4** | 46.9 → **0** | 52.7 → 14.9 | 0.1 → **0** | 8.78 → 9.25 | 0.406 / 0.461 / subject |
| S03 | market | 60.2 → **59.8** | 37 → **0** | 38.2 → 32.6 | 0.1 → **0** | 9.89 → 6.82 | 0.219 / 0.54 / band_hi |
| S04 | market | 33.9 → **55.1** | 31.5 → **0** | 37.8 → 21.2 | 0 → **0** | 9.18 → 8.48 | 0.337 / 0.54 / subject |
| S05 | market | 43.1 → **59.4** | 18.6 → **0** | 21.3 → 16.7 | 0 → **0** | 5.59 → 4.56 | 0.273 / 0.18 / subject |
| S06 | market | 45.2 → **59.3** | 2.1 → **0** | 2.6 → 2.1 | 0 → **0** | 2.32 → 1.74 | 0.213 / 0.18 / band_hi |
| S07 | clinic | 76.3 → **59.5** | 24.2 → **0** | 33.9 → 28.9 | 1.1 → **0** | 9.25 → 5.12 | 0.15 / 0.3 / band_hi |
| S08 | clinic | 96.6 → **59.3** | 12.2 → **0** | 25 → 17.3 | 15.5 → **0** | 10.28 → 5.87 | 0.116 / 0.1 / band_hi |
| S09 | clinic | 56.9 → **59.4** | 45 → **0** | 56.1 → 35.1 | 0 → **0** | 6.52 → 5.14 | 0.308 / 0.3 / band_hi |
| S10 | clinic | 90.3 → **59.4** | 15.6 → **0** | 27.1 → 18.4 | 15.6 → **0** | 9.79 → 5.87 | 0.132 / 0.1 / band_hi |
| S11 | clinic | 83 → **55.6** | 25.5 → **0** | 35.7 → 29.6 | 5.2 → **0** | 10.31 → 5.16 | 0.125 / 0.3 / subject |
| S12 | clinic | 39.3 → **59.4** | 54.8 → **0** | 62.7 → 44.1 | 0.6 → **0** | 6.41 → 7.27 | 0.605 / 0.3 / band_hi |
| S13 | market | 34.5 → **55.6** | 32.2 → **0** | 38.4 → 8 | 0 → **0** | 9.26 → 8.57 | 0.333 / 0.461 / subject |
| S14 | market | 5.8 → **54** | 69.3 → **0** | 93.5 → 0.2 | 0 → **0** | 1.45 → 9.64 | 1.802 / 0.18 / subject |
| S15 | market | 5.5 → **54.5** | 69 → **0** | 94.9 → 4.6 | 0 → **0** | 1.78 → 11.28 | 1.899 / 0.18 / subject |
| S16 | dark | 11.1 → **27.5** | 79.7 → **0** | 83.5 → 62.7 | 0 → **0** | 3.75 → 4.57 | 0.672 / 0 / highlight_p99 |

| mean of the 14 non-void shots | v1 | L0 | V15 benchmark | target |
|---|---|---|---|---|
| YAVG | 49.8 | **57.1** | 71.6 | plan band 44–61 |
| shots inside the band | 3 / 14 | **14 / 14** | — | 14 / 14 |
| dead black (≤6) | 34.6 % | **0.0 %** | 0.23 % | ≤ 8 % |
| near black (≤14) | 44.3 % | **19.6 %** | 15.8 % | ≤ 20 % |
| clipped white | 2.7 % | **0.0 %** | 0.03 % | < 0.5 % |
| saturation | 26.7 | 27.7 | 27.4 | — |
| detail (gradient energy) | 7.2 | **6.8** | 15.4 | — |
| edge density | 17.9 % | 19.6 % | 35.6 % | — |

Read the dead-black row carefully: 0.0 % is mostly the **black-floor lift** (blacks now sit
at code ~9, where V15's sit: p1 = 7, p5 = 10) — a threshold can be stepped over. That is why
the ≤14 row is printed next to it: it is the number that cannot be gamed, and it says
44.3 % → 19.6 % (V15 15.8 %).

(S16 in the table was metered on its own, 0.672; void shots now share S01's 0.659.)

Meter vs decoded frame (does the law's own number match the ruler?): S02 48.0 vs 49.4,
S08 59.0 vs 59.3, S13 54.5 vs 55.6 — within 1.5 code values.

Cost (ceiling 20 %): steady frame 4010 ms → 4110 ms (**+2.5 %**, inside run-to-run noise);
metering is paid once per shot, 55 s for all 16 shots ≈ **1.1 %** of a 1260-frame render.

Picture: `L0_before_after.jpg` — rows are v1 / L0 / v1 / L0, columns S01–S08 then S09–S16.

## 4. What L0 did NOT fix (same honesty as the audit)

1. **Detail and edge density did not move** (6.8 vs V15 15.4; 19.6 % vs 35.6 %). Exposure
   cannot invent surface. In the clinic it *fell* (S08 10.3 → 5.9) because the old number
   was inflated by a clipped shirt edge. This is audit step 2 (materials), untouched.
2. **The clinic face is under-keyed.** Face patch, sRGB: S04 market (111,79,66) vs S08
   clinic (40,24,18) — a 3× jump in the same man's skin between scenes. The lamp lights the
   shirt and wall, not the face; the band stops exposure from compensating (`band_hi`).
   Needs a key-light law, not an exposure number.
3. **Near-black is still high in 6 shots** (S03 32.6, S07 28.9, S09 35.1, S11 29.6,
   S12 44.1 % — fill hit its 3× ceiling). These frames are mostly empty floor/wall: a
   staging problem (audit step 5).
4. **S05 / S06 are still empty frames** — now correctly exposed empty frames (S06 detail 1.7).
5. **The plan contradicts the benchmark.** Plan: base `#05070C`, fill ratio 18:1, YAVG
   44–61. V15 measures YAVG 71.6 with a black floor at code 7–12. L0 obeys the plan band;
   the film will sit ~14 code values darker than V15 until the plan band is revisited.
6. **Not re-rendered, not re-scored.** No 42 s render, no `media_qa`, no level number this
   step. LEVEL 73.0 stands until the film is rendered again.

Found on the way: S14/S15 (the bin — the plan's climax beat `B4_THE_BIN`) were **black
frames in v1** (YAVG 5.8 / 5.5). At metered exposure the bin and wall are visible for the
first time (YAVG 54, edge 46–49 %).
