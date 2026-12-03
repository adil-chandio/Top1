# 14 — V16 MONARCH AUTONOMOUS: measured look forensics, in-engine facial life, and the ranked capability buy-list

Binding doctrine. Everything here was either **measured in this repository** or **verified against a
primary source** (named, dated, licensed). Where an instrument cannot see something, that is written
down as a limitation, because a gate that lies is worse than no gate.

---

## 0. The two new instruments (shipped, tested, headless)

### 0.1 `tools/monarch-v6-imax-sdk/core/facial_life_sdk.js` — the face is finally solved
Until this pass the studio's own constitution (AGENTS.md:51), the bible
(`docs/v6-imax-production-bible/04-*.md:28`) and reference **13** all ordered agents to blink with
`evaluateBlinkCurve(...)` — **and that function did not exist anywhere in the repo.** Nothing in
`tools/` or `projects/` contained the words `viseme`, `blendshape` or `morphTarget` at all. That is
why our narrators deliver 79-word voice-overs with a sealed mouth, which is the loudest amateur tell
left in our frames and the one no post-FX pass can rescue.

The module is pure math: no THREE, no DOM, no network, no weights — the same file runs in the page at
frame time and in `node --test`, so the film stays **100 % real-time rendered from our own script
text**. Nothing is generated.

| export | what it gives the frame |
| --- | --- |
| `phonemesFromRomanUrdu(text)` | Roman-Urdu graphemes → phoneme tokens (`kh gh sh ch ph dh th zh q` digraphs, `aa/uu/ai/au`, the short `zevar` e). Punctuation = breath; unknown glyph = schwa, never a crash. |
| `visemesFromPhonemes(phon, {fps, leadFrames, minHold})` | timed mouth shapes with **raised-cosine attack/release kernels** — coarticulation (a shape leaking into its neighbour) and a REST frame before the first consonant, so the mouth never teleports. |
| `arkitWeightsFromViseme(shape, intensity, open)` | shape → **named ARKit blendshape weights** (53-channel contract: `jawOpen`, `mouthPucker`, `mouthFunnel`, `mouthPress*`, `mouthUpperUp*`, `mouthLowerDown*`, `mouthStretch*`, `eyeBlink*` …). |
| `speakLine(text, {fps, intensity, asymmetry, leadFrames})` | line → per-frame `{frame, t, shape, open, arkit}`. `asymmetry` biases the left/right halves apart because **symmetry is a realism penalty** (Fan et al., CVPR 2014: excess polish *lowers* judged realism). |
| `evaluateBlinkCurve(t, opts)` | the promised function: seeded 3–6 s irregular schedule, 90 ms close / 220 ms open (asymmetric, as lids actually are), ~1-in-6 double blink, `phrasePeaks` attraction (blinks land on clause boundaries ±1.2 s), `gazeShiftAt` lid-lag, per-eye divergence ≤ 0.12. |
| `blinkTrack(frames, fps, opts)`, `faceWeightsAt(mouthFrame, blink)`, `unknownArkitChannels(w)` | render-ready keyframe list, the merged mouth+eye weight map, and a validator that keeps every key inside the ARKit contract. |

```bash
node --test tools/monarch-v6-imax-sdk/tests/facial_life.test.mjs     # 9 tests, all green
node projects/<slug>/build_face_tracks.mjs                           # bake + self-verify the face performance
/home/user/Top1/.venv-look/bin/python -m pytest tools/test_face_tracks.py tools/test_look_forensics.py -q
```
Those 9 tests are the contract: a talking elder **must** exceed `jawOpen 0.4` and hold ≥ 8 visible
articulation frames per line; blink gaps must land in 2.6–6.6 s with > 0.5 s of spread (a metronome
fails); closed span must be 2–16 frames at 30 fps; same seed ⇒ byte-identical track; asymmetric
weights must actually differ left/right or the knob is dead code.

**Baked per-film form (Gate 3.6 asset).** `bakeFilmFaceTracks(lines, opts)` takes the `caption-timings.json`
line windows and returns frame-indexed rows — `[frame, jawOpen, mouthPucker, mouthFunnel, mouthStretch,
eyeBlink, browInnerUp]` — which `projects/the-stick-paradox/build_face_tracks.mjs` writes to
`projects/the-stick-paradox/face-tracks.json` (30,843 bytes, 1,065 rows over 1,380 frames). `createFaceTrackSampler(baked)`
is the O(1) frame-time accessor for the render loop, and it applies the two things a real face needs and a
generator forgets: the elder opens to 0.9× (dentures), and the right side of the mouth is 86–94 % of the left.
Measured on the shipped script: 5/5 voiced beats covered, per-line mouth coverage **90.5 %–100 %**, peak
`jawOpen` 0.77–0.816, **36 fully-closed lid frames** (≈ 9 blinks of 1.2 s total), and **20 rows stripped from
the 21-frame pre-throw vacuum** because the face must not chew scenery in a beat of engineered silence.

The builder *self-verifies* (it deletes its own output if coverage < 90 %, peak jaw < 0.4 or the lids never
reach 0.95) and `tools/test_face_tracks.py` (4 tests, all green) re-asserts it, including **determinism: re-running
the bake must produce byte-identical JSON** — the same property that makes a re-render of the master auditable.

**Forensic fact the renderer must respect (measured, `0f976d4`):** the shipped cast `stick_paradox_cast_v15.glb`
has **13 meshes and 0 morph-target sets**, on a **67-joint** skeleton that contains `Neck`, `Head`,
`HeadTop_End`, `LeftEye`, `RightEye`, `EyeLeft`, `EyeRight`, `Actor_Head` and `Wolf3D_Teeth` — **and no jaw bone**.
So the weights cannot be splatted as ARKit morphs; there are exactly two honest application paths:
(a) a deterministic deform pass (`onBeforeCompile` over `Wolf3D_Head`/`Wolf3D_Beard`/`Wolf3D_Teeth`, jaw pivot
derived from the `Head` joint, opening as a rotation about that pivot in view space), or
(b) add a `Jaw` joint to the rig and skin the lower-face vertices to it.
Both must be proven on **stills first** (≈ 85 s per 16-plate pass) at full 1080×1920, and both carry the known
trap from this film's history: **replacing head/beard materials wipes the painted GLB atlas**, so the deformer
must be installed *on the existing material* (`material.onBeforeCompile` + shared uniforms), never by swapping
the material. Until one lands, `face-tracks.json` is the contract the renderer owes, and the deviation
("voiced shots render with a solved but unapplied face track") stays recorded here.

**Integration rule (Gate 3.6).** Any shot whose VO contains speech gets
`speakLine(line, {fps: RENDER_FPS})` written to a JSON track, and the renderer applies
`faceWeightsAt()` to the cast's morph/skeletal face controls every frame. `auditActorBiomechanicsWorld`
stays at 0 violations. A voiced close-up with `jawOpen` peaking below 0.4 is a **fail**, not a style.

### 0.2 `tools/look_forensics.py` — a ruler for "is this frame still CGI?"
No-reference natural-scene-statistics per frame: `alpha` (radially averaged power-spectrum slope),
`beta` (GGD shape of MSCN coefficients) plus the four paired-MSCN directionals, MSCN skew/kurtosis,
textureless-area share, mean chroma, clip ratio, and a composite `cgi_risk` 0–100. CPU-only, ~1.3 s
per plate, thresholds **read from measured data** in `tools/look_forensics_refs/natural_anchors.json`
(11 camera-captured photographs, re-measurable with `tools/look_forensics_refs/fetch_anchors.sh`; we
commit the *statistics*, never third-party media).

Measured, from this run — keep these numbers, they are the reason for the two laws below:

| corpus | median `beta` (band p10 = 1.365) | median `alpha` (band 2.39–3.63) | `flatness_lit` (photo p90 = 0.668) | median `cgi_risk` |
| --- | --- | --- | --- | --- |
| 11 real photographs (the anchor corpus) | 2.12 | 2.80 | 0.261 | **0.00** |
| 2 known-CG renders held out (OpenCV rubber-whale plates) | 2.04 | 3.19 | 0.349 | **0.00** |
| **THE STICK PARADOX, all 16 shipped plates** | **1.765** | 3.146 | **0.798** | 25.0 (mean 22.4) |
| our older hero composites (`thumb-*MASTER-1080x1920.png`) | 1.13 / 1.45 | 2.18 / 1.88 | 0.775 / 0.212 | 38.5 / 9.8 |

Read our own film through that table, because it changes what to fix next:
- **Shading is not the problem any more.** `beta` 1.765 sits inside the photographic band (10 % of real
  photos do worse), `alpha` 3.146 is inside the band, and `clip_ratio` is 0.0000 on 15 of 16 plates
  (photo p99 is 0.00053) — the surface forge and the S16 sun-tone fix are *measurably* doing their job.
  The hen-egg master we shipped earlier carries `clip_ratio` 0.0262, i.e. **~50× the photographic p99**:
  the scorer would have caught that blow-out at the time, which is why it is now a gated term.
- **The remaining tell is empty area, not plastic surfaces:** 79.8 % of the *lit* pixels of an average
  plate have local std < 8/255 versus 26.1 % for photographs, and 12 of 16 plates exceed the
  photographic p90. That is the whole 25-point `cgi_risk` we are carrying, and it is why the next look
  pass must spend itself on **mid-ground texture density** (plaster pores at the 0.5–1.5 % rule, road
  aggregate, cloth weave, door/grain detail at 3–6 m) or on **tighter framing** — not on more grade.
- Per-shot ranking it produces, which is the actionable output: **worst = S13 25.5 (workshop), S16 25.0,
  S12 25.0, S11 25.0; best = S08 2.2, S02 12.1.** Only S06 leaves the band outright
  (`alpha` 3.849 > photo p99 3.841 — the pre-dawn sky-and-wall frame is smoother than any photograph).

```bash
.venv-look/bin/python tools/look_forensics.py exports/<slug>/stills --json projects/<slug>/look-baseline.json --snapshot
.venv-look/bin/python tools/look_forensics.py exports/<slug>/stills --baseline projects/<slug>/look-baseline.json   # exit 1 on drift
/home/user/Top1/.venv-look/bin/python -m pytest tools/test_look_forensics.py -q                                    # 7 tests, all green
```

### 0.3 Law A9 — the picture must be scored, and only *drift* is a gate
1. Every look pass re-runs `look_forensics.py` against the shot's committed `look-baseline.json`.
   Beta down > 12 %, textureless share up > 24 %, or alpha off-band ⇒ the pass is rejected.
2. **`cgi_risk` is a screening number, never a target.** We proved it: the two known-synthetic
   whale renders score *inside* the photographic band (risk 0.00, `beta` 2.04 vs the photos' 2.12).
   Whole-frame NSS separates "dead/greybox" from "textured" and cannot separate photoreal CG from
   photography — consistent with the literature (van Hateren `alpha = 1.87 ± 0.43`; Kundu et al.,
   *SigProc:IC* 61 (2018): `beta < 2` is the *cartoon/flat* signature, and β alone is a weak
   discriminator for photoreal CG; the `1/f` law also breaks down under very high dynamic range,
   which our deliberately crushed + bloomed grade *is*). Quoting a literary α against our own numbers
   is a category error — our estimator reads ≈ 2.8 on photographs at this scale, not 1.87.
3. Score at a pinned analysis size (the tool thumbnails to 720×1280; MSCN and flatness run on
   0–255 luma — feeding it 0–1 data silently collapses every β, which is exactly the bug this pass
   fixed and what the analytic tests now prevent).
4. When we want a *perceptual* second opinion rather than our own NSS, run `pyiqa`
   (`chaofengc/IQA-PyTorch`) headless: NIQE / ILNIQE / BRISQUE / NRQM / DBCNN / MUSIQ / TOPIQ_NR /
   MANIQA / ARNIQA are all `torch.nn.Module`s with offline weights and a CPU path, plus `qalign` for
   a text-prompted score. Gate on **rank order between two candidate looks**, never on absolute score —
   a model-learned score is an opinion, and opinions that are also targets get gamed by the very
   polish the "too-perfect" result punishes.

---

## 1. Where the next 10× comes from (ranked, priced, with the catch)

Each item states what it buys, what it costs in render budget, and the trap that must be planned for.

| P | Capability | Evidence / source (licence) | What it buys us | The catch we must design around |
| --- | --- | --- | --- | --- |
| **P0** | Facial life in-engine (built §0.1) | ARKit 52+ set; Oculus/Rhythm-&-Bars viseme mapping; NVIDIA Audio2Face-3D returns 55 ARKit weights/frame | a narrator whose mouth and lids live — the biggest single realism gain available to us | must stay deterministic per frame (no lookahead that changes when a shot is re-ordered): bake the JSON track, then render |
| **P0** | Look forensics gate (built §0.2) | van Hateren; Kundu et al. 2018; Fan et al. CVPR 2014 | a regression alarm for "the surface lost its microtexture" — the failure we hit on S02/S13/S16 four times | absolute scores are meaningless; only per-shot drift is trustworthy |
| **P1** | **Real-world Gaussian-splat background plates** | `three@r186` (2026-09-08) merged a native `GaussianSplat` class + `SPZLoader`/`SPLATLoader`/`KSPLATLoader`/PLY + `KHR_gaussian_splatting`, GPU counting sort, SH0–SH3 view-dependent colour, ~7 KB payloads (author: Ben Houston; merged by Mugen87). `@sparkjsdev/spark` 2.4.0 adds SPZ v4 + paged LOD; World Labs Spark Radix claims 1.37× on sort. Production precedent: Infinite Realities 192-cam / 88 s capture, ~1.6 M splats/frame trained in Postshot on 20×4090 and delivered as PLY sequences into Houdini/Nuke (Framestore); John Knoll used splats on *The Mandalorian & Grogu*; Nuke 18 `FieldThreshold` isolates splats by opacity/scale to clean floaters | a *photographed* lane, clinic front and banyan behind our CG elder — splat colour **is** real light, so no lighting solve, and exposure stays under our `toneMappingExposure` control | core requires `WebGPURenderer`, our films are `WebGLRenderer`: splats must therefore enter as an **offline-baked plate**, or we run a WebGPU still-capture sidecar. Splats are un-relightable (hero must stay mesh), no LOD/streaming in core, and depth-dependent effects treat them as background — so DoF/AO on splats is wrong until composited |
| **P1** | `pyiqa` perceptual rank pass | `chaofengc/IQA-PyTorch`, BSD-style, offline weights, CPU path | an independent "which look is better" vote per shot, immune to our own metric biases | 1 h render per full film; run it on the 16 stills only |
| **P2** | Real optical post: `pmndrs/postprocessing@6.39.6` (Zlib) + `Ameobea/three-good-godrays@0.12.2` (239★) | both live, MIT/Zlib, npm-resolvable | path-traced-quality `BokehPass` DoF and screen-space raymarched shafts that respect geometry, instead of our additive-cone approximation (which is what made the S16 sky wedge read as a decal) | must be attached to the *same* composer as our `RGBA16F` HDR chain; god-rays need a proper occlusion mask or they bloom through walls |
| **P2** | Deterministic cloth: Vertex-Animation-Texture baking (`flement/VAT-blender-addon`), or `bandinopla/three-simplecloth@65★` (WebGPU) / `holtsetio/breeze@36★` (verlet) | repos verified via GitHub API 2026-12 | chadar/shawl motion that never re-simulates between takes | live simulation breaks frame-reproducibility (a re-render must equal the shipped master); VAT keeps the "same seed ⇒ same frame" property, so **VAT is the only path we adopt for hero cloth** |
| **P3** | Camera as an agent (autonomous shot refinement) | **CinemaTraj** arXiv 2607.26910 — LLM agent over a 3D scene graph emits *atomic* dolly/orbit/crane/pan/tilt/zoom/arc ops, parametric trajectory rep., differentiable **SDF collision + occlusion optimizer**, two-pass so an orbit stays an orbit in clutter (50 ScanNet++ scenes). **GenDoP** arXiv 2504.07083 + **DataDoP** (29 k real shots with trajectories, depth, and captions naming movement/interaction/directorial intent). **FilmFlow** arXiv 2610.30753 — Director / Interpreter / Scout / **Critic** four-agent loop where the Critic scores rendered frames and drives iterative plan refinement, with CinemaBench (150 Blender scenes × 5 instructions). Older drone work (arXiv 1904.02579) already rewarded **90° switches over 180°** to keep the actor in frame | the shape of our next autonomy step: keep Gate 0.5's linter as the deterministic front end, add a Critic that reads `look_forensics` + `pyiqa` rank + silhouette gate, and let it re-pick the *atomic op* rather than rewrite the shot | an agent that edits the plan must still satisfy the frozen contract (46.00 s, 1380 frames, verbatim 79-word script, 5 caption beats, Zero-Box typography). Bound it: ≤ 3 Critic rounds, and every round must re-pass the full pytest suite |
| **P3** | Close the capability delta (zero cost) | grep below | nine SDK exports our film never imported: `makeGodV2Material` (`subsurface`/`subsurfaceColor`/`sheen`/`rimTint`), `buildNormalFromCanvas`, `setImaxLightingPreset`, `makeImaxMaterial`, `createTexelSnappedShadowRig`, `solveHeadGazeWorld`, `applyProceduralHumanLife`, `evaluatePhysicalCameraRig`, `inspectFrameSilhouetteGate`, `createThermalSteamWisps`. `log-kya-kahenge-godv2` uses six of them; we use zero | the fix is not "more code", it is a rule: **use the export or write down why in the deviation log** |
| **P3** | Offline lipsync bake (optional upgrade of P0) | NVIDIA **Audio2Face-3D** — SDK + Maya/UE5 plugins MIT (2025-09-24, fully free 2026-10-30), training framework Apache-2.0, open weights (NVIDIA Open Model License, commercial OK); v3.0 diffusion 725 MB, TensorRT, RTX 3080/T4+, **55 ARKit weights/frame at 30 fps**, gRPC NIM, 60 s per request, C++ SDK has a CPU fallback. In-browser contrast: `talking-avatar.dev` — 1 MB plain-JS model, 15 Oculus visemes + natural blink/brow, MIT code *and* weights, `attachStream()` for live audio, 150 ms lookahead. `met4citizen/TalkingHead` 1727★ MIT (pushed 2026-11-04) does real-time lip-sync on full-body three.js avatars | audio-derived weights (better than text-derived) for hero close-ups, exported into the *same* ARKit dictionary so P0's renderer needs no change | needs a CUDA box — it is an **offline pre-bake step**, never a render-time dependency; if it is not in the budget, P0's text-derived track stays, and the deviation is recorded |

> Run `bash tools/bootstrap_look_env.sh` once per fresh sandbox first: `.venv-look/` and `/tmp/*` are wiped on recycle, so these paths do not exist in a clean checkout.

```bash
# the capability-delta audit (run it before claiming "the SDK had nothing for this")
grep -oE "export (async )?function [A-Za-z0-9_]*" | sed "s/export //;s/function //" >/dev/null; grep -ohE "export (async )?function [A-Za-z0-9_]+" tools/monarch-v6-imax-sdk/core/*.js | sed 's/.*export function //' | sort -u > /tmp/have
grep -ho "\b[A-Za-z0-9_]*\b" projects/<slug>/*.js projects/<slug>/*.mjs | sort -u > /tmp/use
comm -23 /tmp/have /tmp/use
```

## 2. Law A10 — no voiced shot without a solved face
1. Speech shots: `speakLine()` → `faceTracks.json`, applied every frame; eyes via `evaluateBlinkCurve`
   with `phrasePeaks` taken from the caption-beat boundaries we already own.
2. The mouth **leads** the audio by 1–2 frames (`leadFrames`), closes faster than it opens, and is
   asymmetric. Uniform-symmetric-metronomic faces are the "too perfect" failure, not the goal.
3. Bake the track before rendering; the renderer only reads it. Determinism is a gate, not a nicety:
   same seed ⇒ same frame ⇒ the shipped master can be re-derived and re-audited.
4. If a cast has no morph targets (our painted-atlas GLB), drive `jawOpen`-equivalent skeletal
   rotation on `Head→Jaw` plus lip shells and *say so in the deviation log*; never silently downgrade
   to a still face.
5. `getV15BeardMaps` is **module-private** in `biomechanics_ik_garment_sdk.js` (line 1623) — do not
   import it. Reference 13's beard rule must be satisfied through the public actor loader.

## 3. Reality budget (why nothing here is "just render it again")
19 chunks × 76 frames ≈ **72 minutes** per full film at 0.24 fps on 2 SwiftShader workers in 3.9 GB;
a 16-shot still pass is ≈ 85 s. So: design on stills, gate on stills, and reserve the full render for
a change that is already green on the still set. Every item in §1 was chosen to be verifiable that way.
The look pass that shipped this film moved `loop_mae` 1.514 → 4.964 against a ≤ 6.0 ceiling and
`min_luma` 105.99 → 79.42: **a further grade push breaks the loop-seam gate first.** That is the
number to watch before anyone adds more crush, more bloom, or grain.

## 4. Rejected on purpose
- **AI-generated video plates / image-model backgrounds.** The user rejected them; the film is
  real-time rendered, and §0.2 exists precisely so that claim is *measurable*, not asserted.
- **Chasing `cgi_risk` as an objective.** §0.3/1: our own control set proves the score saturates on
  content, not on realism.
- **Live cloth simulation for hero garments.** Breaks frame reproducibility (§1, P2).
- **WebGPU-only render path for the film itself** (splats, simplecloth): our whole pipeline, gates and
  font/HUD compositors are WebGL; a WebGPU sidecar for *plates* is fine, a rewrite is not.
