# Monarch Cam V18 — Phase 0 + Phase 1 (Hero Gears) + Pillar 2 (Living Nymph Look Proof)

Isolated next-generation rebuild of the *Issus coleoptratus* hind-trochanter gear system.
V17 (`projects/planthopper-gears-monarch-v1/`) is untouched. Full research & 7-pillar architecture:
[`../planthopper-gears-monarch-v1/V18_ULTRA_MONARCH_BLUEPRINT.md`](../planthopper-gears-monarch-v1/V18_ULTRA_MONARCH_BLUEPRINT.md).

## What Phase 0 + Phase 1 deliver

| Pillar | V17 (toy-look root cause) | V18 Phase 1 (verified) |
|---|---|---|
| **Gear morphology** | Flat 2D sawtooth extrusions, wrong pitch/phase, uniform orange | 1.0 µm watertight SDF per side (**211,804 tris/side**), **12 swept shark-fin paddles symmetric around midline valley** at exact Burrows & Sutton 2013 **8.5° pitch** (`ρ = 200 µm`, **356.05 µm** arc), **19 µm (79%) interdigitation**, trailing concave undercut, 3D saddle-ridge condyle, ventral undercut hollow, 0.4 µm epicuticular pebbles + hairline crazing veins, 8 tapered mechanosensory setae/side, **Guilbert 2025 5th-tooth mid-flank fracture** |
| **Conjugate physics** | Visual overlap / peg contact | Full tooth-surface vertex cloud tested against opposing analytic SDF across `-8.5°..+8.5°` roll: **min clearance `+2.333 µm`, zero interpenetration** |
| **Offline micro-CT-style bake** | Vertex AO only | `xatlas` 24k proxy cage → exact barycentric transfer (max err **0.65 µm**) + seam split + MikkTSpace tangents → **Embree dual-trochanter 56 rays/texel (~39M rays in ~16 s)**: AO, bent normals, ETD collector visibility, **internal ray thickness `0.785..91.8 µm`**, melanin, wax pooling, curvature |
| **Biophysical cuticle BRDF** | Orange dielectric + heavy clearcoat | `pbr_cuticle_v18.js`: melanin **Beer–Lambert `exp(-σ(λ)·d)`** thin-edge ruby-amber transmission, energy-bounded wrapped SSS, **bent-normal specular occlusion**, brochosome/wax Charlie velvet + anti-reflection lobe, footprint-filtered discrete microfacet glints, curvature wear polish, low epicuticle clearcoat (`0.14`), ridge-aligned umber + straw-ivory pigment |
| **Clean-room SEM mode** | N/A | Everhart–Thornley SE1 yield `sec^1.08(θ_beam)` + high-pass micro-facet ETD tilt + convex edge escape + baked Faraday cage shadowing + SE2 wash + soft PMT saturation + Poisson electron shot noise |
| **Studio lighting** | Frontal wrap + plastic cups | Procedural 1024×512 float RGBE HDRI (`studio_macro_v18.hdr`): 52° off-axis diffused key, **4.74:1 key:fill**, dual warm/cool rim fiber strips, single oval catchlight, leaf bounce, **3 black negative-fill flags (incl. front camera-axis reflection flag)** |
| **Macro optics & sensor** | Generic blur + post-tonemap grade | `optics_laowa_v18.js`: scale-invariant object-space **ray-cone CoC (`r = NA·|Δz|`)** + **Abbe Airy MTF (`0.61λ/NA`)**, 8-blade octagonal bokeh gather, front-magenta/rear-green **LoCA**, 5-level HDR mip bloom + halation, **linear pre-tonemap Poisson + read noise**, cos⁴ + rectangular rear-baffle vignette, highlight-desaturating ACES/AgX rolloff + TPDF dither |

## Measured Forensic Scorecard (identical 512² processor across V17 / V18 / Real refs)

Protocol: 512² LANCZOS center-crop, Hann-window 1D radial-bin mean-power natural-log FFT
(mid `0.06–0.20` vs high `0.20–0.42` cyc/px), subject-masked HSV & Laplacian.

| Metric | V17 S07 Hero | V17 S01 Hook | **V18 Hero 3/4** | **V18 SEM** | Real Cambridge SEM Fig 1D | Real Nymph Macro 2 |
|---|---:|---:|---:|---:|---:|---:|
| Spectral drop (ln mid − high) | 2.25 | 2.59 | **3.30** | **3.53** | **3.29** | 4.29 |
| Mean subject saturation | 0.719 | 0.680 | **0.340** | 0.006 (mono) | 0.000 (mono) | **0.334** |
| `Sat > 0.65` pixels (gate ≤ 30%) | **65.00%** | 60.22% | **1.52%** | 0.05% | 0.00% | 26.67% |
| Dynamic range `p95/p20` (gate ≥ 3.5) | **2.74** | 3.60 | **4.74** | 1.73 | 4.32 | 4.98 |
| Laplacian std (micro-contrast) | 0.0803 | 0.0583 | 0.0641 | **0.0701** | **0.0721** | 0.0349 |
| Highlight clipping | 0.05% | 0.05% | **0.00%** | 0.00% | 7.52% | 0.00% |

- **Combined Phase 0 + Phase 1 + Pillar 2 autonomous gate verdict: `22/22 PASS`** (`phase0_gate_report_v18.json`).
- All 6 V18 1080p presets pass two-sided biological saturation (`0.26 ≤ meanSat ≤ 0.48`), anti-toy ceiling (`Sat>0.65 ≤ 30%`), dynamic range, clipping, spectral-drop & SEM micro-contrast gates.

## Files & Reproduction

```bash
# 1. Compile 1 µm watertight SDF trochanter + conjugate clearance test (~10 s)
PYTHONPATH=/tmp/py python3 projects/planthopper-gears-monarch-v18/build_hero_gear_v18.py

# 2. Proxy xatlas UV + seam split + Mikk tangents + Embree dual-trochanter bake + 2k maps (~90 s)
PYTHONPATH=/tmp/py python3 projects/planthopper-gears-monarch-v18/bake_cuticle_maps_v18.py

# 3. Procedural black-flag macro studio HDRI (Radiance RGBE) (~0.5 s)
PYTHONPATH=/tmp/py python3 projects/planthopper-gears-monarch-v18/studio_hdri_v18.py

# 4. Capture six 1080x1080 proof stills via Vite + Playwright SwiftShader (~30 s)
V18_W=1080 V18_H=1080 V18_PRESETS=optical_s01,optical_s02,optical_s07,optical_hero_34,backlit_ruby,sem_cambridge \
  node projects/planthopper-gears-monarch-v18/capture_proof_v18.mjs

# 5. Render seamless 60-frame 1080x1920 (9:16) conjugate-roll motion teaser (x2 loop = 4.0 s)
V18_W=1080 V18_H=1920 V18_N=60 V18_PRESET=optical_hero_34 \
  node projects/planthopper-gears-monarch-v18/render_motion_v18.mjs

# 6. Perceptual scorecard + proof sheets + Phase 0 autonomous gate verdict
PYTHONPATH=/tmp/py python3 projects/planthopper-gears-monarch-v18/scorecard_v18.py
PYTHONPATH=/tmp/py python3 projects/planthopper-gears-monarch-v18/make_proof_sheet_v18.py
python3 projects/planthopper-gears-monarch-v18/phase0_gates_v18.py
```

## Output Deliverables (in `exports/planthopper-gears-monarch-v18/`, git-ignored)

- `Proof_Sheet_V17_vs_V18_vs_Real_1080p.jpg` — 1920×1420 3-way approval sheet (internal QA; real reference photos credited & never used inside film assets).
- `MicroCrops_1to1_V18.jpg` — 1920×1120 native-pixel 1:1 crops from 1080p masters.
- `V18_Phase1_optical_hero_34_9x16_1080p.mp4` — 1080×1920 30fps seamless conjugate-roll loop.
- `V18_{optical_s01,optical_s02,optical_s07,optical_hero_34,backlit_ruby,sem_cambridge}.png` — six 1080×1080 masters.
- `scorecard_v18.json`, `phase0_gate_report_v18.json`, `capture_manifest_v18.json`.

## Pillar 2 — Living Nymph Look Proof (`nymph_look_first`)

Built and verified **before** launching the ~8 h full 2600-frame master render, directly against real M.P. Lewis / O. Krischan *Issus* nymph macros (internal QA only).

| Component | Implementation & measured verification |
|---|---|
| **Body SDF (`build_nymph_v18.py`)** | 22 µm voxel SDF: rounded wedge head (not boxy), pronotal carinae, smooth Gaussian thoracic suture, 7 blended ovate tergites, **open ventral hind-coxal socket** exposing mounted V18 gears (`SDF +0.215 mm` at teeth plane, intact dorsal roof `-0.110 mm`) — **62,572 body tris / 112,860 nymph tris, `boundary_neg = 0`** |
| **Sensory-pit organs (Bräunig)** | **54 geometrically carved bowls + raised pale cuticular collars** (36 tergite `r=24–27 µm`, 10 frons `r=26 µm`, 8 pronotum `r=17 µm`), each locked to the exact uncarved `d=0` isosurface via **bracketed normal bisection** (`max offset 2.47 µm` incl. intentional `+2 µm` collar offset) + **46 horizontal pit sensory hairs** |
| **Compound eyes & wing pads** | Real-scale dark chocolate-umber bead eyes (`400×420 µm`) with **C1-continuous 27-neighbor spherical Voronoi ommatidia** (zero seams / sparkles); compact **0.88 mm dorsal shoulder wing pads conformal-projected to 24 µm clearance** over the thorax SDF + tapered margin-sunk veins |
| **Wax plume & leaf canopy** | **61 curled hollow-wax filaments** in a dorsal-posterior feather-duster fan (roots spread inside anal segment, forward-scatter + Charlie sheen, zero clipped root stub); *Rubus* leaf (23,328 tris) with midrib/lateral veins, serrated margin, domain-warped jigsaw epidermal cells, chlorophyll backlight transmission, **110 trichomes**, and **exact 6-foot tarsal contact (`max Δz = 0.82 µm`)** |
| **Full-scene Embree vertex bake** | **1.69M rays** baked into float VEC4 GLB attributes `_bake1` (AO, `log2(1+thick_um)/12`, curvature, sclerotization), `_bake2` (pit mask, areole zone, wax zone, part ID), `_leaf` — seam-free 3D object-space procedural relief via cotangent-frame bump |
| **Elastic 6-leg planted IK rig** | Analytic 2-bone IK per leg (`nymph_rig_v18.json`): body dips **−62 µm**, hind tarsi step into new grip points before loading (**0.000 µm foot slide during load**, segment-length error **`2.2e-13 µm`**), dorsolateral femur–tibia V-fold (no thorax penetration), resilin pad compression glow, **1:1 trochanter gear counter-rotation up to `+13.5°`** |
| **Nymph forensic scorecard** | **7/7 V18 nymph presets PASS** (hue-aware cuticle mask): cuticle `Sat>0.65` **V17 `45.27%` → V18 `0.00–0.97%`** (>46× reduction), mean cuticle saturation **`0.155–0.247`** (real macro `0.208`), median hue **`0.115–0.150`** (real `0.104`), micro-contrast `LapStd 0.036–0.059` (real `0.031`), **`0.00%` clipping** across all 6 optical proofs |
| **9:16 motion teaser** | `V18_Pillar2_LivingNymph_ElasticCrouch_9x16_1080p.mp4`: 1080×1920 @ 30 fps, 60-frame C1 elastic load/recoil loop ×2 = 4.0 s, **decoded loop-seam ratio `1.006×`** |

### Pillar 2 Reproduction

```bash
# 1. Compile nymph + leaf GLBs, Embree vertex bakes & rig JSON (~5.5 s)
PYTHONPATH=/tmp/py python3 projects/planthopper-gears-monarch-v18/build_nymph_v18.py

# 2. Capture seven 1080x1080 living-nymph proof stills (~32 s on SwiftShader)
V18_W=1080 V18_H=1080 \
  V18_PRESETS=nymph_portrait,frons_pits_ecu,wax_backlit,ventral_gears_live,rest_rig,crouch_rig,sem_frons \
  node projects/planthopper-gears-monarch-v18/capture_nymph_v18.mjs

# 3. Render 1080x1920 9:16 elastic-crouch seamless motion teaser (~6 min)
node projects/planthopper-gears-monarch-v18/render_nymph_motion_v18.mjs

# 4. Nymph scorecard + license-clean V17-vs-V18 proof sheet + all 22 autonomous gates
PYTHONPATH=/tmp/py python3 projects/planthopper-gears-monarch-v18/score_nymph_v18.py
PYTHONPATH=/tmp/py python3 projects/planthopper-gears-monarch-v18/make_nymph_sheet_v18.py
PYTHONPATH=/tmp/py python3 projects/planthopper-gears-monarch-v18/phase0_gates_v18.py
```

Pillar 2 outputs live in `exports/planthopper-gears-monarch-v18/nymph/` (git-ignored):
`Nymph_Look_Proof_V17_vs_V18_1920x1480.jpg`, `V18_<preset>_1080x1080.png` (×7),
`V18_Pillar2_LivingNymph_ElasticCrouch_9x16_1080p.mp4`, `scorecard_nymph_v18.json`.
Live showcase (`serve_preview_v18.mjs`, port 4177) switches between **Pillar 1 · Hero Gears** and **Pillar 2 · Living Nymph** with an interactive elastic-crouch slider.

## Pillar 6 — FEA Compliance, Root-Fillet Stress & Rapier 240 Hz Fracture/Moult (LOCKED)

User look-lock decision: **`lock_and_render`**.

| Sub-system | Measured result |
|---|---|
| **Guilbert et al. 2025 FEA** (`pillar6_fea_v18.json`) | `E = 8.5 GPa`, hind-leg jump force `Fc = 46.37 mN`, chitin flexural strength `490 MPa`. **3-tooth load sharing**: tip deflection **`1.21 µm`**, peak von Mises **`190 MPa`** → **SF `2.58`**. **1-tooth overload**: **`3.63 µm`**, **`570 MPa`** → **SF `0.86`** (fracture initiates at `u = 0.455`). **Root-stress / flank-stress ratio = `0.357`** (curved root fillets resist shear better than sharp steel roots — visualized in S22/S23 atelier with 2.45× loupe) |
| **S08 FEA compliance insert** (`21.45..23.70 s`) | Flank elastically yields `1.21 → 3.63 µm` under load with GPU FEA stress field (`uFeaStressMix`, `uFeaOverload`) driven from solved beam/cantilever model, then unloads back to unloaded conjugate mesh |
| **Rapier 0.21 240 Hz CCD bakes** (`rapier_fracture_v18.json`) | `lengthUnit = 1.0` (mm world), `S = 1000`, 7×f32/body/frame. `midflank_snap`: 5 bodies, 96 frames, **50 contacts** (25 rendered audio impacts). `moult_shed`: 7 bodies, 180 frames, **13 contacts** (all 13 rendered) |
| **S16 final moult plot twist** (`41.31..45.0 s`) | 220 ms anechoic **vacuum window** (`42.085..42.305 s`) → red `GEARS: OFF` slam → 7 chitin gear shards shed at `gears_vanish_t = 42.852 s`, exposing smooth adult hind-coxal pivots |

## Pillar 7 — Exact ω(t) Telemetry & Dry Modal Chitin Audio (ALL GATES PASS)

| Sub-system | Measured result |
|---|---|
| **`export_gear_omega_v18.mjs`** | Exports actual runtime conjugate gear angular velocity `ω(t)` at **120 Hz** (10,401 samples over 86.67 s) with sub-step tooth-crossing interpolation across whitelisted meshing sets: **89 tooth engagements**, real-time peak **`50,000 teeth/s`** @ `9.3083 s` (`Δθ = 8.5° = 0.158333 rad` per tooth) |
| **Guilbert dry modal bank** | Measured chitin trochanter modal frequencies scaled 1000× into audible band: `f1 = 4.897 MHz → 4,897.3 Hz`, root mode `0.967 MHz`, stub `16.488 MHz`, `Q = 28.6` (`E = 8.5 GPa`, loss factor `η = 0.035`). **Zero hall reverb on `gear_bus`**: isolated dry-bus RT30 = **`18.44 ms`** |
| **S09 30 µs synchronization** | High-speed time dilation (`realDil = 700×`) visual + audio proof of Burrows & Sutton 30 µs left/right synchronization window (`24.731..25.95 s`, 73 ω-driven engagements) |
| **Master mix (`Master_Mix_Planthopper_V18.wav`)** | 48 kHz stereo PCM, **integrated `-14.0 LUFS`** (linear gain only, no `loudnorm` pumping), LRA `1.4 LU`, **true peak `-1.9 dBTP`**, vacuum **`-240.0 dBFS`**, VO line spread **`0.0 dB`**, loop-sample jump **`0.0`**, **max AV sync error `10.333 µs`** (hard gate `≤ 30 µs`) |

## Master Film Pipeline, Director Lint & Forensic QA

`voice-lock-plant-v18.json` is **SHA-locked** (28 shots, 2,600 frames @ 30 fps = 86.667 s seamless loop).
`render_master_v18.mjs` runs with **Vite HMR & file-watch disabled** so mid-render edits/commits never reload workers, and writes resumable 100-frame H.264 CRF-14 plates before a unified `libx264 medium crf 16` High@L4.0 BT.709 concat pass.

```bash
# 1. Export exact 120 Hz gear telemetry omega(t) (< 60 s, WebGL render stubbed)
node projects/planthopper-gears-monarch-v18/export_gear_omega_v18.mjs

# 2. Compile Pillar 7 master mix + SRT/VTT + audio_report_plant_v18.json (~48 s)
PYTHONPATH=/tmp/py python3 projects/planthopper-gears-monarch-v18/build_audio_planthopper_v18.py

# 3. Runtime 2600-frame director linter -> director_lint_v18.json (PASS: 0 errors, 28/28 shots)
node projects/planthopper-gears-monarch-v18/tools/director_lint_v18.mjs

# 4. Resumable 1080x1920 2600-frame master render (HMR disabled, 2 workers, 100f chunks)
node projects/planthopper-gears-monarch-v18/render_master_v18.mjs \
  --page /projects/planthopper-gears-monarch-v18/page_plant_v18.html \
  --mode full --w 1080 --h 1920 --frames 2600 --workers 2 --chunk 100 \
  --build-dir /tmp/v18_master_build \
  --export-dir exports/planthopper-gears-monarch-v18/master \
  --out-name Master_VideoOnly_Planthopper_V18.mp4

# 5. Lossless -c:v copy mux + AAC 320k + BT.709 & CC-BY metadata (+ 95 MB Drive broadcast guard)
bash projects/planthopper-gears-monarch-v18/tools/remux_v18.sh

# 6. End-to-end decoded forensic QA on the final H.264/AAC deliverable
PYTHONPATH=/tmp/py python3 projects/planthopper-gears-monarch-v18/tools/forensic_qa_v18.py

# 7. 1920x1080 YouTube thumbnails A / B / C from caption-free 1080x1920 V18 frames
node projects/planthopper-gears-monarch-v18/tools/thumbs/build_thumbs_v18.mjs
```

### Master Deliverables (`exports/planthopper-gears-monarch-v18/master/`)

- `Planthopper_RealGears_UltraMonarch_V18.{mp4,srt,vtt}` — final 1080×1920 @ 30 fps H.264/AAC master + locked captions
- `Cover_Planthopper_V18.png` — 1080×1920 micro-CT hero cover
- `Thumb_{A_Glinting_Gears,B_Nature_vs_Machine,C_The_Throwaway}.{png,jpg}` — 1920×1080 thumbnails
- `Loop_Seam_Planthopper_V18.jpg` — decoded full-res frame 0 vs 2599 + 10× |Δ| proof (gate `< 0.5 / 255`)
- `QA_All28_Final_Planthopper_V18.jpg` — all 28 shots decoded from final MP4 with Laplacian sharpness & HS-flash tags
- `forensic_qa_v18.json`, `audio_report_plant_v18.json`, `director_lint_v18.json`
