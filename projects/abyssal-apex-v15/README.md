# ABYSSAL APEX V15 — "Chrono-Deep"

**30.0-second seamless-loop sci-fi prehistoric deep-sea film** built with **zero Blender, zero downloaded 3D models and zero audio samples**: pure-Python NumPy/SDF geometry compiled to binary glTF 2.0 (`.glb`), a custom Three.js / WebGL2 GLSL underwater physics & creature-kinematics engine, and a 100% NumPy/SciPy physical DSP soundtrack mastered to EBU R128.

- **World archetype:** `W03_ABYSSAL_HYDROTHERMAL_DARK` (hadal black-smoker trench + electric-violet temporal rift into Paleozoic seas)
- **Director plan:** `director-plan.json` — `director_linter.py` **PASSED (0 errors, 0 warnings)**, anti-clone divergence **71.94%** vs `kairos-singularity-v15`
- **Master deliverable:** `exports/abyssal-apex-v15/Abyssal_Apex_V15.mp4` — `1280×720`, `30 fps`, `900 frames`, `30.000 s`, H.264 CRF 18 + 48 kHz AAC 320 kbps
- **Loop seam:** frame `899` dissolves onto held frame `0` across `f=876..899` (`loopFrame = max(0, frame - 899)` + lerped post-optics) → WebGL Loop-Seam RGB MAE **`0.000 / 255`**
- **Forensic MP4 QA (`exports/abyssal-apex-v15/forensic_qa_report.json`):** `900/900` frames decoded · `min_luma 15.27` · `aba_spikes 0` · decoded `loop_mae 0.5152` · `-14.7 LUFS` · `-2.8 dBTP` · post-AAC vacuum **`-180.0 dBFS`** · hiss floor `-87.84 dBFS` · size `10.65 MiB`

---

## Narrative & Shot Map (30 fps cuts `[0, 102, 180, 270, 360, 426, 495, 606, 720, 900]`)

| Shot | Frames | Time (s) | Lens | Scene | Action |
|---|---|---|---|---|---|
| **S01** | 0–101 | 0.0–3.4 | 24 mm EWS | `SET_RIFT_TRENCH` | Kronos-7 chrono-submersible descends past coral-throated black smokers toward an 11 m violet hexagonal rift |
| **S02** | 102–179 | 3.4–6.0 | 24 mm WS push-in | `SET_RIFT_TRENCH` | Rift dilates revealing sunlit jade Paleozoic water shafts; Kronos-7's bow pierces the membrane (4.60 s dilation) |
| **S03** | 180–269 | 6.0–9.0 | 35 mm MWS track | `SET_DEVONIAN_ABYSS` | *Anomalocaris canadensis* glides past with GPU metachronal lobe wave, stalked compound eyes & arched spiny great appendages |
| **S04** | 270–359 | 9.0–12.0 | 90 mm MACRO | `SET_DEVONIAN_ABYSS` | *Opabinia regalis* 3/4 macro: five stalked compound eyes + annulated proboscis snapping its 5-spined claws at 10.20 s |
| **S05** | 360–425 | 12.0–14.2 | 50 mm MS truck | `SET_DEVONIAN_ABYSS` | Belly bay drops cyan sonar decoy; acoustic interference shells pulse at **12.40 s** & **13.40 s**, startling trilobites |
| **S06** | 426–494 | 14.2–16.5 | 28 mm EWS | `SET_DEVONIAN_ABYSS` | Sonar fades → **330 ms digital vacuum (16.10–16.43 s)** → twin amber predator eyes ignite in the blackness at 16.35 s |
| **S07** | 495–605 | 16.5–20.2 | 24 mm WS low arc | `SET_DEVONIAN_ABYSS` | 8.8 m *Dunkleosteus terrelli* charges from the gloom (36.71 Hz D1 braaam at 16.60 s), four-bar skull flaring; violet plankton panic |
| **S08** | 606–719 | 20.2–24.0 | 35 mm MCU | `SET_DEVONIAN_ABYSS` | Guillotine bone blades slam shut on the sonar decoy at **20.90 s** → white cavitation pressure torus + cyan spark burst |
| **S09** | 720–899 | 24.0–30.0 | 24 mm EWS | `SET_RIFT_TRENCH` | Kronos-7 reverses stern-first out of the collapsing rift (sealed ~29.15 s); 0.8 s mist-bokeh dissolve lands bit-identically on S01 f=0 |

---

## Engineering Breakdown

### 1. Pure-Python Geometry Compiler (`build_glb_assets_abyssal.py`)
- **67,443 vertices** across 6 GLBs (`dunkleosteus.glb`, `anomalocaris.glb`, `opabinia.glb`, `trilobite.glb`, `kronos7_sub.glb`, `abyss_props.glb`).
- **Dunkleosteus anatomy:** smooth polished dermal skull plates with carved lateral-line sensory canals & interlocking sutures, sclerotic eye rings, outboard-shearing inferognathal vs supragnathal bone blades, dark crimson palatal/gular membranes, flexible nuchal collar, falcate dorsal/pectoral fins & crescent heterocercal caudal fin.
- **Articulated glTF pivot nodes:** `Head_Pivot [1.60, 0.48, 0]` & `Jaw_Pivot [1.85, 0.02, 0]` implement the arthrodire **four-bar cranial linkage** (neurocranium elevates `+0.38×gape` while mandible depresses `-0.62×gape` and slides forward). `Opab_Proboscis` pivots at `[0.22, -0.035, 0]`.
- **Custom `_SWIM` VEC4 vertex attribute:** `(u_along_body, flap_weight, axial_bend_weight, side)` drives axial fish undulation, posterior-travelling metachronal lobe waves, pectoral fin flex & eye-stalk sway entirely on GPU (`Three.js` loads it as `geometry.attributes._swim`).
- **Seafloor:** `193×193` heightfield (`abyss_height.bin`) with boundary roll-off into hadal gloom, `1024²` silt/bacterial-mat albedo & `512²` tileable normal map.

### 2. WebGL2 Underwater Physics (`abyssal_shaders.js`, `film_abyssal_world.js`, `film_abyssal.js`)
- **Beer–Lambert wavelength extinction:** red attenuates ~3× faster than blue (`σ = [0.185, 0.082, 0.058] m⁻¹`).
- **Analytic volumetric ROV shafts:** exact finite-cone quadratic ray intersection + slab clipping + 6-tap midpoint volume quadrature rendered `BackSide` once per pixel (`coneGeo.translate(0,-12,0)` keeps vertex & camera-local spaces identical).
- **ROV key spotlight:** positioned ahead of titanium bow (`local x = 2.15`) to prevent hull self-shadowing.
- **Hexagonal chrono-rift:** `NormalBlending` deep-jade Paleozoic vista with refracted golden shafts, sponge/frond silhouettes, Kerr-like polar swirl & crisp electric-violet hex rim.
- **VFX:** buoyant FBM black-smoker plumes, cyan acoustic sonar shells, turbulent white cavitation torus, periodic-box marine snow + violet panic plankton (`6500` GPU points).

### 3. Physical DSP Soundtrack (`build_audio_abyssal.py`)
- 30.0 s @ 48 kHz stereo, `time_stretch_applied = False`.
- Integer-cycle loop-locked hadal bed (`f = round(f·30)/30`) + equal-power 1.5 s circular wrap → loop sample jump **`0.0004`**.
- Physical 1500 m/s trench sonar slapbacks (68 m, 135 m, 255 m, 390 m walls).
- Digital vacuum `[16.10 .. 16.43 s]` padded with pure zeros across `16.055 .. 16.475 s` so no 1024-sample AAC MDCT frame straddles a non-zero edge → **`-240.0 dBFS`** pre-AAC.
- Master: **`-14.4 LUFS`**, **`-1.5 dBTP`**, stationary hiss floor **`-87.76 dBFS`**.

---

## Rebuild From Scratch

```bash
# 0. If /tmp runtimes are missing, bootstrap once:
bash tools/monarch-v6-imax-sdk/bootstrap_v6_runtime.sh

# 1. Validate director plan (0 errors, 0 warnings)
python3 tools/director-producer-os/validators/director_linter.py projects/abyssal-apex-v15/director-plan.json

# 2. Sculpt creatures, submersible, props & PBR bakes (~5 s)
PYTHONPATH=/tmp/py python3 projects/abyssal-apex-v15/build_glb_assets_abyssal.py

# 3. Synthesize & master 30.0 s physical DSP WAV (~5 s)
PYTHONPATH=/tmp/py python3 projects/abyssal-apex-v15/build_audio_abyssal.py

# 4. Preflight stills + loop-seam check (~45 s)
node tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs \
  --page /projects/abyssal-apex-v15/page_abyssal.html --mode preflight \
  --w 1280 --h 720 --frames 900 --ready-flag __ready \
  --export-dir /tmp/abyssal/preflight --build-dir /tmp/abyssal/preflight/build

# 5. Full 900-frame master render (resumable 15×60-frame chunks)
node tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs \
  --page /projects/abyssal-apex-v15/page_abyssal.html --mode full \
  --w 1280 --h 720 --frames 900 --workers 1 --chunk 60 --max-chunks 15 \
  --audio /home/user/Top1/exports/abyssal-apex-v15/Master_Mix.wav \
  --out-name Abyssal_Apex_V15.mp4 --crf 18 \
  --export-dir /home/user/Top1/exports/abyssal-apex-v15 \
  --build-dir /tmp/abyssal/master

# 6. Local showcase / live WebGL2 engine
node projects/abyssal-apex-v15/serve_preview.mjs 4174
# -> http://localhost:4174/projects/abyssal-apex-v15/index.html
```
