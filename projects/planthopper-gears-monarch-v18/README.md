# Monarch Cam V18 — Phase 0 + Phase 1 ("Hero Gear Toy-Killer Proof")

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

- **Phase 0 + Phase 1 autonomous gate verdict: `15/15 PASS`** (`phase0_gate_report_v18.json`).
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

## Phase 2–3 (awaiting user approval)

Living nymph + sensory-pit frons + brochosome wax plume + canopy substrate (Pillar 2);
elastic thorax/coxa deformation around stationary gear contact + Rapier/FEA-tuned flank compliance & mid-flank fracture event (Pillar 6);
50k teeth/s contact audio synthesis + 5,000–30,000fps high-speed shutter language (Pillar 7);
full cached 1080×1920 86.67 s V18 master render + automated Drive package.
