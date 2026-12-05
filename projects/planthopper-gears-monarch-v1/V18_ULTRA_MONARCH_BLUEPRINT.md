# MONARCH CAM V18 — ULTRA MONARCH "INVINCIBLE" FORENSIC BLUEPRINT
**From "Toy CG" → True Biophysical Macro / Micro-CT / SEM Cinema + Autonomous Perceptual OS**

_Status: Research-complete (2026-12-05). Baseline: V17 master (`a27136e`), 1080×1920, 2600 frames, decoded loop MAE 0.434/255, −13.6 LUFS._

---

## 1. Forensic Autopsy — Why V17 Still Reads as "Toy / Plastic CG"

Direct code audit of `build_glb_assets_plant_v1.py`, `pbr_chitin_v1.js`, `nle_compositor_plant_v1.js`, plus 512² radial FFT power-spectrum, HSV saturation and Laplacian micro-contrast measurements comparing decoded V17 MP4 frames against real Cambridge SEM micrographs and real *Issus* nymph macro photography.

### 1.1 Quantitative Image Fingerprint (512×512 LANCZOS)

| Sample | logP Low (2–16 px) | logP Mid (16–64 px) | logP High (64–200 px) | Drop Low→High | Laplacian Std | Pixels Sat > 0.65 | Pixels > 0.97 Luma |
|---|---|---|---|---|---|---|---|
| V17 Gear Macro (f=24) | 5.18 | 3.06 | 1.49 | **3.69** | 0.0536 | **55.1%** | **0.05%** |
| V17 Chitin–Steel (f=2040) | 5.58 | 3.62 | 1.90 | **3.68** | 0.0901 | **62.2%** | **0.07%** |
| V17 Wide Gear (f=120) | 5.18 | 3.10 | 1.51 | **3.66** | **0.0329** | **46.6%** | **0.00%** |
| **Real SEM Gears (Cambridge)** | 5.35 | 3.32 | 1.92 | **3.43** | **0.0946** | 0.0% (B&W) | **7.87%** |
| **Real Nymph Macro (Flickr)** | 5.46 | **3.71** | **2.04** | **3.42** | 0.0419 | **24.5%** | 0.22% |

**Hard proof:**
1. **Mid/high-frequency "dead zone":** Real macro carries **4.1× more mid-band power** (`3.71 vs 3.10` log10) and **3.4× more high-band power** (`2.04 vs 1.51`) than V17 wide gear shots. V17's spectral rolloff (`3.66–3.69`) drops detail faster than real imagery (`3.42–3.43`).
2. **Uniform toy saturation:** **55–62%** of V17 gear pixels sit at `HSV Sat > 0.65` (a flat orange wash), versus **24.5%** in real nymph macro. Real cuticle mixes achromatic ivory/wax blooms, jet-black crevices, specular white lines, and localized melanin patches.
3. **Missing crisp micro-highlights:** Real SEM has **7.87%** bright edge/yield highlights against deep black voids; V17 has **0.00–0.07%** — everything sits in milky mid-tones because there is no black-card studio reflection hierarchy or micro-edge curvature term.

### 1.2 Structural & Physical Root Causes (from our own source)

| # | Root cause in V17 code | Why the eye reads "toy" |
|---|---|---|
| G1 | `issus_nymph.glb` = **26,812 tris, 0 textures**; SDF marching cubes `res=(76,48,50)` over 4.2 mm → **~55 µm voxels** + 3-pass Taubin smoothing | Erases all real anatomy <110 µm: sensory pits (25–70 µm), ommatidia (10–15 µm), spines, claws, cuticle ridges |
| G2 | Fore/mid legs `capsule_mesh(..., cols=8)` (**octagonal sticks**); tarsal claws `ellipsoid_mesh(rows=6, cols=8)`; eyes `rows=12, cols=18` | Faceted Playmobil limbs and smooth bead eyes |
| G3 | `asymmetric_tooth_profile()` = 9-point angular polygon with flat top `(-0.05..0.06, r_tip)` extruded along Z | Produces sharp **castle-battlement crenellations**; real *Issus* teeth are **blunt, rounded, paddle/finger-like fleshy ridges** with concentric growth striations |
| M1 | Nymph `patternMode:1, patternScale:950` → `1/(950·3.1) ≈ 339 µm` hex cells on a 3.2 mm insect (~9 cells across body!) | Looks like **reptile/lizard scales**; real *Issus* nymph has 25–70 µm bowl sensory pits with waxy cupolae, fine granulation, and ivory/umber tergite mottling |
| M2 | Eye `patternScale:2600` → ~124 µm facets on a 256 µm radius eye (~4 facets across!) | Real compound eye has hundreds of ~10–15 µm ommatidia + a view-tracking **black pseudopupil** |
| M3 | Bright orange gears (`#b87128`) on dark condyles | **Inverted biological value contrast:** Burrows & Sutton Fig. 1B shows **dark heavily sclerotized teeth** on **lighter underlying cuticle** |
| M4 | GLB attributes only `POSITION/NORMAL/UV0/COLOR0`; planar split UVs; no tangent-space normal, roughness, thickness, bent-normal or AO maps | Constant roughness + world-space noise = uniform molded plastic |
| L1 | 3 directional lights + 1 softbox + uniform hemisphere env; no PMREM HDRI, no negative-fill black cards, multiple pinprick eye highlights | Uniform wrap kills curvature modeling; eyes look like dead plastic beads; living-world backgrounds fall into black voids |
| O1 | Generic 9-blade CoC blur; no `N_eff = N(1+m)` diffraction, no LoCA (front magenta / rear green), no focus-rack sweep; uniform post-tonemap dither | Real 2.5–5× macro has razor focal planes, 8-blade Laowa aperture, diffraction MTF rolloff, bokeh fringing, and linear-raw Poisson shot noise |
| P1 | 180° shutter (`16.7 ms` blur) applied during 2.01 ms catapult | Real 5,000–30,000 fps high-speed cameras expose at **0.03 ms flash** → takeoff frames are **crisp frozen**, not smeared |
| P2 | Rigid insect body during jump; tooth break assumed at root | Guilbert et al. 2025 (micro-CT + high-speed outline) shows **whole body elastically deforms around a stationary gear-contact point**, and *Issus* teeth fracture **mid-flank**, not at root |

---

## 2. Ground-Truth Scientific & Optical Reference Pack

### 2.1 Biomechanics & Micro-CT Geometry (Primary + 2025 Micro-CT FEA)
1. **Burrows, M. & Sutton, G. (2013).** *Interacting Gears Synchronize Propulsive Leg Movements in a Jumping Insect.* Science 341(6151):1254–1256. doi:10.1126/science.1240284
   - Gear strip 350–400 µm long, radius of curvature ρ ≈ 200 µm, 10–12 teeth, `8.5° ± 1.0°` pitch.
   - Tooth width tapers **80 µm (anterior) → 30 µm (posterior)**; thickness **9 µm**; gap **30 µm**; projection **15–30 µm**.
   - Angular velocity up to **200,000°/s** (~555 rev/s) → **~50,000 teeth/s** pass frequency; torque ≈ **0.7 mN·mm**.
   - Filmed at **5,000 images/s** (and **30,000 fps** ventral restraint), exposure **0.03 ms**; sync ≤30 µs (cocking/propulsion ≤21 µs).
2. **Guilbert, B., Winger, M., Cavoret, J., Sutton, G., Johnston, R. & Ville, F. (2025).** *Bio-inspiration from the Issus Nymph gear − strength analysis.* Mechanics & Industry 26, 14. doi:10.1051/meca/2025005 — **Open Access CC-BY 4.0** (commercial use permitted with attribution!).
   - **0.1 µm/pixel micro-CT** of 5th-instar English specimen (4.5 mg), Fig. 7b (`mi240051-fig7.tif` / `.jpg`).
   - **Contact ratio 2–3 teeth** in mesh (vs 1–2 for ISO involute) → load shared across ~3 teeth.
   - Worst-case one-leg push load `Fc = 46.37 mN`; sclerotized cuticle `E ≈ 8.5 GPa`, tensile strength `≈ 490 MPa` (vs hydrated `E ≈ 0.09 GPa`, `10 MPa`).
   - With 3-tooth load sharing, peak stress drops 3× (`~190 MPa` insect scale < `490 MPa` limit); elastic deflection `~1.21 µm` (3 teeth) vs `3.6 µm` (1 tooth).
   - **Peak Von-Mises stress is on the tooth flank, not root** → *Issus* tooth snaps mid-flank preserving strip body (5th tooth observed broken mid-height & worn).
   - Whole thorax/coxa elastically deforms during tendon pull while **the gear engagement point remains the most stationary point** (Fig. 6).
   - Smaller 2.3 mm nymphs carry 9 teeth — instar tooth count grows across moults.

### 2.2 Cuticle Micro-Anatomy & Materials
3. **Bräunig et al. — Sensory pits of *Issus coleoptratus* nymphs:**
   - Bowl-shaped depressions **25–70 µm** diameter, covered by a **transparent waxy cupola**, with a **long mechanosensory hair** emerging from the inner wall extending horizontally ~2/3 of pit diameter; bilaterally symmetric rows on frons, thoracic & abdominal tergites (visible as paired pale dots on macro photos).
4. **Epicuticular wax & brochosomes** (Schroeder et al. 2018, *Adv. Mater.* 30:1705322; Entomology Today 2024):
   - *Issus* nymphs secrete **white curled wax filament plumes** from abdominal multilocular glands.
   - Leafhopper/planthopper wax nano-architecture (brochosomes, 200–1000 nm hollow protein-lipid spheres) gives **omnidirectional anti-reflection (graded effective index 1.0→1.5)** and **superhydrophobicity (contact angle >150°)** → spherical dew beads + matte velvet retroreflective sheen on waxy zones.
5. **Chitin / melanin optics** (Yoshioka & Kinoshita 2011; Stavenga et al.):
   - Chitin refractive index `n ≈ 1.55–1.56` (dense sclerotized lamellae up to `1.68`).
   - Eumelanin broadband extinction `k(λ)` rises sharply toward blue/UV → **Beer–Lambert transmission through thin sclerotized edges glows warm ruby-amber**, while thick sections go near-black umber. This wavelength-dependent interior absorption is what separates living horn/chitin from painted plastic.

### 2.3 Macro Optics & SEM Detector Physics
6. **Venus Optics Laowa 25mm f/2.8 2.5–5× Ultra Macro** (Northlight Images; PhotographyLife 2024; MacroCosmos; Nicky Bay):
   - Working distance **45 mm @ 2.5×**, **40 mm @ 5×**; focus by moving camera/rail (no internal focus ring).
   - **Effective aperture `N_eff = N · (1 + m)`**: f/2.8 @ 5× = **f/16.8**; f/4 @ 5× = **f/24**; f/16 @ 5× = **f/96**.
   - Visible diffraction softening beyond f/4 at 5× (`r_Airy = 1.22·λ·N_eff` at sensor; resolves ~360–400 lp/mm at 5× wide open).
   - **8 aperture blades**; **LoCA**: OOF in front of focal plane fringes **magenta**, behind fringes **green**.
   - **Rectangular mechanical rear-baffle vignette** superimposed on optical vignette at f/2.8–f/4.
   - Focus stacking (**20–300 slices** on Stackshot rail + Helicon/Zerene) is standard for deep sharp macro.
7. **SEM Everhart–Thornley ETD contrast** (Everhart & Thornley 1960; Seiler 1983; Zeptools / ScienceDirect):
   - Secondary-electron yield `δ(θ) ∝ sec^n(θ)` with `n ≈ 0.8–1.3`.
   - **Edge/tip effect**: convex steps & protruding tips overbrighten (additional escape surface).
   - **Detector directionality + Faraday-cage shadowing**: faces toward ETD (+X side typical) glow; occluded inter-tooth valleys go black (SE1 high-res + SE2 backscatter low-res wash ~70–80%).
   - Poisson electron shot noise + optional X/Y astigmatism & slow scan settle.
8. **Macro studio lighting craft** (Venus Optics macro guide; Chaos of Delight; Frame & Focal):
   - On-axis bare flash/ring → **1.3:1** flat plastic contrast; diffused off-axis 45° key → **~4.7:1** modeling contrast (publication target ≥3.5:1).
   - **Black flags / negative fill** carve dark reflection bands that reveal curved glossy form.
   - **One intentional soft rectangular/oval catchlight** in compound/wet eyes; multiple pin LEDs look cheap.
   - Avoid accidental black flash-falloff voids in living scenes via background bounce / slave fill (inverse-square falloff kills unlit backgrounds).

---

## 3. License-Vetted Tool & Repo Arsenal (Verified 2026-12-05)

### 3.1 ALLOWED — Permissive & Peer-Compatible with `three@0.174.0`

| Package / Repo | Exact Pin | License | Verified Compatibility | V18 Role |
|---|---|---|---|---|
| `gkjohnson/three-gpu-pathtracer` | `0.0.23` | **MIT** | peers `three>=0.151`, `three-mesh-bvh>=0.7.4`, `xatlas-web^0.1.0` | Progressive NEE+MIS path tracing for **Cover / Thumbnails / frozen hero tableaux** + optional WebGPU live mode |
| `gkjohnson/three-mesh-bvh` | `0.8.3` | **MIT** | peers `three>=0.159.0` | In-browser BVH closest-point / raycast contact shadows, thickness probes |
| `xatlas-web` | `0.1.0` | **MIT** | WASM | Optional in-browser UV2 atlas unwrap |
| `Alchemist0823/three.quarks` | `0.15.0` | **MIT** | peers `three>=0.165.0` | GPU instanced micro-debris: shed chitin dust, brochosome wax puffs, pollen/spores |
| `N8python/n8ao` + `pmndrs/postprocessing` | `2.1.1` + `6.37.8` | **ISC / CC0** + **Zlib** | `postprocessing@6.37.8` peers `three>=0.157 <0.181` ✓ | Temporally stable multi-scale horizon GTAO (or port horizon pass into our RGBA16F compositor) |
| `@dimforge/rapier3d-compat` | `0.21.0` | **Apache-2.0** | WASM SIMD | CCD rigid-body shed teeth/chitin shards & dew impacts |
| `xavierchermain/real_time_glint` | `main` (2020) | **MIT** | GLSL 4.5 → adapt math to GLSL ES 3.00 | Chermain 2020 normalized discrete-microfacet **procedural glint BRDF** (<1 MiB dict, converges to GGX) |
| `xatlas` (PyPI) | `0.0.11` | **MIT** | manylinux wheel | Unique non-overlapping UV2 lightmap unwrap per GLB mesh |
| `embreex` (PyPI, Intel Embree backend) | `4.4.0.post1` | **BSD-3 / Apache-2.0** | manylinux wheel, CPU AVX2 | Fast CPU ray-traced **AO, bent normals, interior thickness, cavity & bounce probes** (~5–15M rays/s) |
| `manifold3d` (PyPI) | `3.5.5` | **Apache-2.0** | manylinux wheel | Exact robust CSG booleans (sensory pit bowls, mid-flank fracture cuts, sclerite seams) |
| `trimesh` + `pyfqmr` / `fast-simplification` | `5.2.2` / `0.5.0` / `0.2.0` | **MIT** | manylinux wheels | Mesh inspection, quadric LOD decimation (LOD0 hero 600k tris → LOD2 80k tris) |
| `zeux/meshoptimizer` + `donmccurdy/glTF-Transform` | latest | **MIT** | Node CLI/API | Meshopt/Draco + KTX2 texture compression |
| `taichi` (PyPI) | `1.7.4` | **Apache-2.0** | x64 CPU LLVM backend | High-res spectral/MPM/elastic bake on 2 vCPUs (optional; Embree covers most needs) |
| `photosynthesis-team/piq` (PyPI `piq`) | latest | **Apache-2.0** | CPU PyTorch | MS-SSIM, DISTS, FSIM, VIF, GMSD perceptual loss/metrics |
| `cma` / `optuna` (PyPI) | `4.6.0` / `5.1.0` | **BSD-3 / MIT** | pure Python | Autonomous CMA-ES / TPE shader-lighting parameter optimization |
| `scikit-image` / `scipy` / `numpy` | in `/tmp/py` | **BSD-3** | installed | Radial FFT power spectrum, HSV histogram, Laplacian MTF, DSP |

### 3.2 BLACKLIST — Do NOT Copy Code / Weights (License Traps Caught)
- **`Advanced-EM/SEM-view`** → **Unlicensed (`NONE`)**. Read physics papers only; implement SEM ETD shader clean-room.
- **`chaofengc/IQA-PyTorch` (`pyiqa`)** → **PolyForm Noncommercial 1.0.0**. Not safe for commercial channel deliverables.
- **`NVlabs/flip`** → `NOASSERTION`; pretrained weights carry NVIDIA non-commercial terms. Skip weights.
- **`cdcseacave/openMVS`** → **AGPL-3.0**.
- **Prior V17 blacklists still in force:** `cxzheng/ModalSound` (GPL-3.0), `tetgen` (AGPL), `soxr`/`@grame/faustwasm` (LGPL), unlicensed shader repos (`fire_wgl`, `aurora-fluid`, `fish-swim`).
- **Museum MorphoSource/FloridaMuseum downloads** → mostly non-commercial/request-gated; use **CC-BY 4.0 Guilbert 2025** micro-CT figures + our own procedural anatomy instead.

---

## 4. V18 "Invincible" Rendering Architecture (7 Pillars)

### Pillar 1 — Micro-CT-Locked Anatomical Geometry (Zero Octagonal Sticks)
1. **Hero Trochanter & Gear Pair (LOD0 target: 450k–700k tris, <8 MB meshopt):**
   - Digitize the **CC-BY 4.0 Guilbert 2025 Fig. 7b (0.1 µm/px micro-CT)** midline tooth profile + Burrows Fig. 1F fillet radius `ρ_fillet`.
   - Replace polygon extrusion with a **smooth SDF swept ridge field** at `≤ 1.5 µm` voxel size on local gear bounding box:
     - Blunt **paddle-rounded tips** (tip radius ~4–7 µm), convex drive flank, steeper concave stop flank, true curved root fillet.
     - Anterior→posterior taper `80→30 µm` width, `30→15 µm` projection across the 108° arc; `9 µm` Z thickness with rounded edge bullnose (`r≈2.2 µm`).
     - Sculpt **1–3 µm concentric growth striations** along each tooth flank directly into high-frequency normal map + subtle geometric relief.
     - Wrinkled arthrodial cuticle folds behind strip + `0.5–1.0 µm` pebbled granulation + **25–80 µm curved sensory setae** (instanced tapered 12-sided swept fibers).
     - Include Guilbert's real **worn / mid-flank-broken 5th tooth** as a variant for B6.
2. **Nymph & Adult (LOD0 350k tris → runtime LOD1 140k tris):**
   - SDF body grid upgraded `76×48×50` → **`288×192×192`** (~14 µm voxels) with feature-preserving smoothing + `manifold3d` CSG sclerite seams (pronotum saddle, meso/metathoracic wing pads with raised ivory margin ridges, 7 abdominal tergites with sharp segment steps).
   - **25–70 µm sensory pits** CSG-carved in bilateral pairs + transparent waxy cupola discs + horizontal sensory seta.
   - **Legs:** 24-sided tapered tubes with segment condyles, **hind tibial spine rows** (dark-tipped conical spines), dark/light annular banding, **3 tarsomeres + paired curved tarsal claws + arolium pad** contacting leaf surface (IK foot locking).
   - **Compound eyes:** 48×64 sphere + **12 µm hexagonal ommatidia** in tangent-space normal map + crystalline-cone specular + **view-dependent pseudopupil** `P = exp(-θ_axis² / 2σ²)` so the dark pupil follows the camera!
   - **Abdominal wax plume:** 80–140 curved clumped wax filaments (`0.3–0.8 µm` radius, `400–900 µm` long) with Kajiya–Kay fiber scattering & gentle air-current sway.

### Pillar 2 — Offline Embree Baking ("Path-Traced Truth, Real-Time Cost")
Per GLB asset, once at build time (CPU AVX2 Embree, ~20–60 s/hero asset):
1. `xatlas` unique UV2 unwrap (zero overlap, 4 px gutter, 2048² hero / 1024² props).
2. **Ray-traced AO + Bent Normal** (128 cosine rays/texel → `AO`, `B_N.xyz`).
3. **Interior Thickness Map** `d(x)` (inward ray along `-N` + 8-cone average → exact wall/thin-edge thickness in µm).
4. **Mean Curvature / Cavity Map** `κ(x)` from mesh dihedral geometry + local ray horizon (convex edge polish vs concave wax/dirt pooling).
5. **Anatomical Albedo / Melanin Density / Roughness Maps**: ivory/umber tergite mottling, paired pale sensory-pit rings, dark sclerotized teeth vs pale trochanter cuticle, tibial bands — authored procedurally in Python at texel resolution, **not** screen-stretched world noise.
6. **Per-Set Radiosity Irradiance Probes** (3–6 spherical-harmonic SH9 probes per set: warm green leaf bounce from below, cool sky dome above, dark cavity under coxae) → sample by world position for **colored bounce GI** instead of flat gray/green hemisphere.

### Pillar 3 — Biophysical Cuticle BRDF v18 (OpenPBR 5-Layer Stack)
1. **Interior pigment & transmission:** Beer–Lambert melanin absorption `T(λ) = exp(-σ_m(λ)·d(x))` (`σ_m,Blue > σ_m,Green > σ_m,Red`) → thin tooth edges & arthrodial membranes transmit warm amber-ruby under rim/backlight; thick sclerotized flanks stay deep umber.
2. **Subsurface diffusion:** thickness-modulated Burley/normalized wrap diffusion (`l_d ≈ 15–40 µm` unsclerotized cuticle, `≈ 5 µm` sclerotized; leaf `≈ 150–300 µm` forward HG `g=0.55`).
3. **Exocuticle specular:** multi-scatter GGX (`n=1.56`, `F0=0.044`) + Airy thin-film epicuticle (`180–420 nm`) modulated by wax coverage.
4. **Epicuticular wax / brochosome lobe:** inverted-Fresnel anti-reflective matte patch (`F0_wax ≈ 0.018`) + Charlie/sheen retroreflective velvet + **Chermain 2020 discrete-microfacet glints** on sclerotized ridges (mip-footprint normalized → zero temporal sparkle flicker, converges to GGX at distance).
5. **Curvature edge/cavity response:** convex `κ>0` gets slight wear-polish lower roughness; concave `κ<0` pools darker melanin/wax and multiplies AO with bent-normal specular occlusion (`specOcclusion(bentN, V, AO)` — kills plastic ambient reflections in crevices!).
6. **Fiber BSDF (setae & wax plume):** Kajiya–Kay shifted tangent specular + forward rim transmission.
7. **Clean-Room SEM ETD Mode (`uSemMode ∈ [0,1]`):**
   `I_SE = Poisson( I0 · sec^1.1(θ_beam) · (1 + k_edge·max(0,κ)) · V_ETD(N, P) + 0.22·BSE_blur )`
   Enables jaw-dropping **optical-macro → SEM forensic morphs** with true topographic edge glow, ETD shadowing, electron shot noise & subtle scan settle — grounded in published SEM physics, zero copied code.

### Pillar 4 — Studio Macro Lighting (4.7:1 Modeling, Not Flat Wrap)
- Procedural **PMREM-filtered 1k HDR studio** generated in Python:
  - **Key:** large diffused rectangular card at 45° upper-left (polypropylene diffuser → soft wrap + readable micro-shadows).
  - **Fill:** 1:4 ratio bounce card lower-right; **rim:** thin fiber strip behind-right for setae/wax glow.
  - **Two black negative-fill flags** flanking the subject → carve crisp dark reflection bands across glossy condyles & teeth so curvature reads 3D instead of plastic.
  - **Single clean oval catchlight** positioned for compound eyes & dew beads.
  - **Background bounce/slave card** in canopy & lab sets → natural dark-teal/olive environmental falloff instead of accidental pitch-black flash voids (pitch-black reserved intentionally for schlieren counterfactual & SEM chamber).
- `n8ao` multi-scale temporally stable horizon GTAO (half-res RGBA16F, depth-aware bilateral upsample) + texel-snapped PCF + baked AO/bent-normal.

### Pillar 5 — Real Macro Lens & High-Speed Sensor Pipeline
- **Lens Rig M — Laowa 25mm f/2.8 @ 2.5–5×:**
  - Physical `N_eff = N(1+m)` → CoC from real entrance pupil + working distance (40–45 mm).
  - **Airy diffraction MTF** `MTF(ν) = (2/π)[acos(ν) − ν√(1−ν²)]`, `ν = f/f_c`, `f_c = 1/(λ·N_eff)` → subtle physical softness when stopping down, never razor CG edges everywhere.
  - **8-blade aperture** polygon bokeh with **LoCA**: sample R/G/B with `focusDist_R/G/B = focusDist + [+Δ, 0, −Δ]` so front OOF fringes **magenta** & rear OOF fringes **green**.
  - Subtle **rectangular rear-baffle vignette** blended with `cos⁴` optical vignette wide open.
  - **Stackshot helical rail focus racks** (focus plane sweeps from tooth tip → root fillet → sensory pit) + optional 5-slice focus-stack composite on macro tableau shots.
- **Lens Rig P — Laowa 24mm f/14 Probe:** deep-DOF wide-angle immersive glides between glandular trichomes and under leaf margins, close foreground parallax + slight barrel distortion.
- **Shutter truth:**
  - Real-time canopy/moult cinema: 180° shutter (adaptive 3 subframes).
  - **Catapult launch / gear spin (S03/S04/S12/S13/S21):** emulate **5,000–30,000 fps @ 0.03 ms flash** → **crisp frozen high-speed frames** with stroboscopic multi-flash ghost trail only as an explicit labeled overlay!
- **Sensor & grade:** inject **Poisson photon shot noise + Gaussian read noise in linear HDR pre-tonemap** (shadows get organic luminance-weighted grain, highlights stay clean), multi-scale mip bloom (5 levels) + subtle halation, ACES/AgX-style highlight desaturation roll-off so saturated ambers don't clip into flat orange (`Sat>0.65` target **18–30%**).

### Pillar 6 — Biomechanics, Elastic Body & Mid-Flank Fracture
- **Elastic jump deformation:** skeletal/blendshape bend of thorax + coxa depression around the **stationary gear-contact point** (Guilbert Fig. 6); pleural-arch + resilin preload bow before 2.01 ms release.
- **FEA load-sharing:** 3-tooth elastic deflection (`~1.21 µm` peak at `46.37 mN`, `E=8.5 GPa`) — visible as micro-compression during dead-nymph tendon pull; optional labeled FEA Von-Mises stress overlay insert (flank peak vs human root peak in B7!).
- **Mid-flank fracture:** `manifold3d` CSG mid-height fracture plane + 6–10 Voronoi chitin shards with pale unsclerotized interior faces vs dark exterior → broken 5th tooth snaps mid-flank, leaving stub.
- **Rapier CCD bake:** 240 Hz shed teeth + chitin splinters + wax plume detachment; **capillary dew droplet oscillation** & superhydrophobic roll-off on leaf; tarsal claw micro-slip grip release.
- **`three.quarks` GPU micro-particles:** chitin dust motes, wax micro-flakes, pollen/spores lit by raking fiber light (depth-occluded, soft-particle fade).

### Pillar 7 — Physics-Locked "Tabahi" Macro Acoustics
- **Contact-driven gear audio:** sample **every simulated tooth-contact impulse** from the kinematic/physics bake (`f_pass` up to **50,000 teeth/s**); time-dilate 500–1000× into an audible ratchet cascade where **pitch & density follow actual angular acceleration `ω(t)`** — not arbitrary timed clicks.
- **Modal chitin resonator bank:** damped modes derived from sclerotized plate physics (`E=8.5 GPa`, `ρ≈1300 kg/m³`, `h=9 µm`) for dry, microscopic piezo-contact clicks + warm exocuticle body; soft unsclerotized membrane thud on moult.
- **Pleural-arch composite release:** rising tension creak (resilin/chitin strain) → sharp broadband snap + air-displacement thump + tarsal claw micro-scrape on leaf.
- **Acoustic perspective:** dry intimate close-mic inside joint (zero hall reverb on a 200 µm gear!), canopy stereo air & distant garden bed, −14.0 LUFS, TP ≤ −1.0 dBTP, true digital vacuum before B5 twist.

---

## 5. Autonomous Ultra Monarch OS ("God-Mode" Self-Improving Loop)

1. **Content-Addressed Shot Cache (kills 3.5-hour re-renders):**
   `key = sha256(shot_json | glb_hash | bake_hash | shader_hash | post_hash | audio_cue_hash)`
   Only invalidated shots re-render; unchanged plates are copied bit-exact (`-c copy`). Iterating on S07 takes **~8–12 min**, not 3.5 hours.
2. **Golden Ladder & 100% Zoom Crops (every iteration, ~60 s):**
   - 16 frames across all 8 beats at 540×960 + **4 native-resolution 1080p 1:1 micro-crops** (tooth flank, ommatidia/pseudopupil, tibial spines/claw, wax plume/setae).
3. **Quantitative Perceptual Gate (100% permissive-license metrics):**
   - Radial FFT band error vs real reference board: `|ΔlogP_mid| ≤ 0.12`, `|ΔlogP_high| ≤ 0.12`, spectral drop target `3.42 ± 0.08`.
   - Saturation occupancy: `Sat>0.65` target **18–30%** (down from 55–62%); luminance p1/p50/p99 histogram match; Laplacian micro-contrast ratio `0.8–1.25×` reference.
   - `piq` (Apache-2.0) **MS-SSIM / DISTS / FSIM / VIF** against style-anchor crops + temporal shimmer metric (frame-to-frame high-frequency flicker energy on static camera).
   - Hard gates: `CameraGuard`, finite uniforms, director linter 0 err, physics sync ≤30 µs, loop MAE `<0.5/255`, decode 2600/2600.
4. **CMA-ES / Optuna Shader Auto-Tuner (`cma` BSD-3 / `optuna` MIT):**
   - Optimizes ~20 continuous parameters (key/fill/flag positions & ratios, melanin `σ_m`, SSS distance, wax coverage, glint density, LoCA Δz, `N_eff`, exposure, saturation roll-off) on the Golden Ladder against composite perceptual loss + render-time penalty — explores 30–50 parameter sets autonomously before a full master render.
5. **VLM Art-Director Jury:**
   - Side-by-side board (`V17 | V18 | Real Reference`) scored 1–10 on 8 axes: *Silhouette & Anatomy, Micro-Sculpture, Material & SSS, Lighting & Bounce, Lens & Sensor, Motion Physics, Sound Sync, Typography/Story* — outputs worst-artifact pixel boxes + concrete next hypothesis.
   - Git worktree A/B experiments → preflight → keep only if both **VLM score** and **perceptual gate** improve without breaching frame-time budget; else auto-revert.
6. **Hybrid Path-Traced Hero Mode + WebGPU Showcase:**
   - Motion plates: Baked-GI rasterizer (fits 2-vCPU SwiftShader budget).
   - **Cover + 3 Thumbnails + 3–4 frozen loupe/tableau shots:** `three-gpu-pathtracer@0.0.23` progressive NEE+MIS accumulation (tiled budget + edge-aware à-trous/SVGF denoise).
   - Showcase `index.html` adds **"🔥 GPU Path-Traced Live (WebGPU)"** button: on any real-GPU browser, the *exact same* GLB scene runs true interactive path tracing (`three@0.187` + `WebGPUPathTracer` loaded lazily in a separate isolated bundle so sandbox SwiftShader stays untouched).

---

## 6. Honest Compute Budget & Phased Execution (Arena 2-vCPU / 3.8 GB RAM / SwiftShader)

**Reality check:** V17 full 1080×1920×2600 render took **~2h15m of active CPU** (~0.22 fps average; GPU rasterizer already uses ~186% of 2 cores). Full per-frame 64-spp Monte Carlo path tracing on 2 CPU cores would take **days–weeks** (even 8-thread CPU tracers take ~586 s for a single 64-spp 1080p room frame). The invincible strategy is **offline Embree/path-traced bakes + biophysical real-time BRDF** for motion (~1.25–1.40× V17 frame cost → ~3–3.5 hrs full master, cached per shot), reserving progressive path tracing for hero stills & GPU browsers.

| Phase | Scope | Concrete Deliverable & Gate |
|---|---|---|
| **Phase 0 — Autonomous Foundation** | Shot-cache CLI wrapper, reference board, 16-frame Golden Ladder + 1:1 crop harness, FFT/HSV/Laplacian + `piq` perceptual scorer, install pinned tools into `/tmp/v18_runtime` & `/tmp/py` | Baseline V17 scorecard JSON + auto A/B report generator working |
| **Phase 1 — Hero Gear Cathedral ("Toy Killer" Proof)** | CC-BY micro-CT paddle teeth + growth striations + setae + arthrodial folds; Embree 2048² AO/bentN/thickness/curvature bake; melanin Beer–Lambert + wax/glint BRDF; black-flag PMREM studio; Laowa 5× LoCA/Airy/8-blade/rack-focus; SEM ETD mode | Render S01/S02/S07/S08/S09 + Cover + Thumb A side-by-side vs V17 & real SEM. Must hit `Sat>0.65 ≤ 30%`, spectral drop `3.42±0.08`, VLM realism ≥ 8.5/10 |
| **Phase 2 — Living Nymph & Canopy** | High-res nymph/adult sculpt, mottled ivory/umber tergite maps, sensory pits + cupolae, ommatidia + pseudopupil + single catchlight, spiny banded tibiae + claws/arolium IK, abdominal wax plume; backlit translucent veined leaf + stomata + glandular trichomes + spherical dew w/ caustics; Probe-lens canyon glide; background bounce fill | Render S03/S05/S10–S12/S15/S18/S19/S26/S27 crops → VLM realism ≥ 8.5/10 |
| **Phase 3 — Biomechanics, Fracture, Audio & Full Master** | Elastic thorax/coxa jump around stationary mesh point; 3-tooth FEA deflection + flank-stress insert; mid-flank 5th-tooth CSG fracture + Rapier CCD shard/moult bake; `three.quarks` micro-debris; contact-driven 50k teeth/s time-dilated modal audio; CMA-ES final tuning; full 1080×1920 cached render + forensic QA + Drive upload | Full 2600/2600 decode PASS, loop MAE `<0.5/255`, −14 LUFS, TP ≤−1.0 dBTP, 0 ABA, VLM jury pass across all 28 shots |

**Recommended first move:** Build **Phase 0 + Phase 1** first and show a 3-way 1080p proof sheet (**V17 vs V18 vs Real Cambridge SEM**) on the hero gear shot before spending full-render hours — if Phase 1 makes the gears indistinguishable from real macro/SEM at a glance, roll the exact same pipeline across Phases 2–3.
