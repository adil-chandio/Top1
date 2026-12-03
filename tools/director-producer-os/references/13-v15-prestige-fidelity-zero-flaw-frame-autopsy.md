# 13. V15.0 PRESTIGE Fidelity Doctrine — Zero-Flaw Frame Autopsy, Character Realism & Prop/Lighting Laws

> **Status:** V15.0 PRESTIGE CINEMA Director OS — mandatory companion to `09-v13-invincible-biomechanics-ik-garments-camera-physics-and-color-science.md`.
> **Mandate (field report 2026-12-01):** "Character realistic nahi lag raha · cheezein ek doosre mein ghus rahi hain · props floating lagte hain · lighting flat ha." This document is the binding fix: measurable laws + a per-beat **Frame Autopsy** checklist + the mandatory full-resolution microscope loop.
> **Applies to:** every character, prop, light and frame in every Top1 film — before preflight sign-off, before master render, and in the decoded-MP4 proof.

---

## 0. The Prime Directive of Prestige

**Audiences cannot articulate WHY a frame looks amateur — they just swipe.** Every flaw below is invisible to a casual eye and decisive to a cinematic one. V15.0 closes the uncanny valley in increments of *millimetres and milli-ev*, not vibes:

- Realism = **correct light transport** on **correct surfaces** held by **correct physics**, SSS'd and graded linear.
- A "God-level" frame = **motivically motivated light + physically plausible materials + grounded contact + asymmetric organic detail**.
- Cheapness = symmetry, uniformity, float, clipping, flat key, dead eyes, plastic skin, repeated textures, perfect pristine worlds.

---

## A. Character Realism Law (the `.glb` human truth)

**A1 — Start from the right rig, never from primitives.**
Use `loadV15PrestigeDesiActor(...)` with `actor_desi_rig_v15.glb` (`tools/monarch-v6-imax-sdk/` exports it; flagship usage in `projects/log-kya-kahenge-godv2/`). NEVER `SphereGeometry` heads, cylinder torso, tube limbs, primitive "puff" hair. (AGENTS.md Law 10.)

**A2 — Skin that forgives the light.**
- `makeGodV2Material({ ..., subsurface: 0.35–0.55, subsurfaceColor: '#ff8a4c' })` — back-wrapped rim irradiance behind nose/ears/cheekbones. Plastic skin = `subsurface: 0`.
- Micro-normal: `buildNormalFromCanvas(...)` pores/peach-fuzz at `0.5–1.5%` normal intensity; macro form still carries the read.
- Roughness, not metalness: skin `metalness: 0.0`, `roughness 0.42–0.62` with cheek/forehead/nose specular variance (oily T-zone = `0.35`, cheeks = `0.58`).

**A3 — Eyes are 80% of "alive".**
- ≥1 specular catchlight per eye (window/practical/fire key — motivated!), plus wet-eye `roughness ≤ 0.08` on the cornea clearcoat layer.
- Cornea not a black hole: deep brown/amber base + subtle radial iris fiber texture; limbal ring darkening.
- Gaze: `solveHeadGazeWorld(...)` locked to a target — never default forward stare; blinks via `evaluateBlinkCurve(...)` (`tools/monarch-v6-imax-sdk/core/facial_life_sdk.js`) at 3–6s irregular intervals, never metronomic — and every speech frame gets `speakLine(...)` / `faceWeightsAt(...)` from the same module: a voiced shot with a still mouth violates A1 and A5 together (reference **14**).

**A4 — Hair & beards: topology, not blobs.**
- Skinned shells groomed to the scalp (`aBindScalp` / `aBindBeard` GLSL sub-pixel hairline curves on the V15 rig). Sideburns taper; crown vortex; salt-and-pepper via `getV15BeardMaps(true)`.
- Backlit rim on hair = `rimWrap` contribution only (do not crank additive bloom — "halo helmet" artifact).

**A5 — Hands (where amateurs are exposed).**
- 5 digits articulated; finger cascade overlap (`applyProceduralHumanLife`); no fused "mitten" silhouettes; knuckles asymmetric; fingernails `roughness 0.25`.
- Hands never inside other hands/cloth; check each wrist against `poseCharacterStandingIK` palm targets.

**A6 — Pose via World Space only.**
- `poseCharacterSeatedIK` / `poseCharacterStandingIK` + `auditActorBiomechanicsWorld()` — **0 violations** before any preflight still. Manual Euler on `LeftUpLeg/RightUpLeg/LeftLeg/RightLeg/LeftArm/RightArm` = automatic reject.
- Knees forward of hips, soles planted (no toe-sink/float > 4mm), spine S-curve, weight asymmetry (hip crest shifted 2–6cm toward stance leg).

**A7 — Facial life without mocap.**
- Asymmetric breathing (`applyProceduralHumanLife`), Δφ 2–4° spine→neck→head follow-through, micro-saccades (1–3° at 2–5Hz amplitude-decaying), nasolabial tension on effort lines only.

**A8 — Face the light, not the camera.**
Key motivation decides face angle; camera respects the axis. Front-blast flattens bone structure — keep Rembrandt 15–45° cheek triangle or split-light for drama.

---

## B. Wardrobe & Body-Shell Law (zero bare rigs, zero gaps)

1. All humans wear `attachSkinnedCulturalGarments(actor, preset)` (`elder`, `groom`, `bride`, `child`, `mourner`, `executive`, `casual_modern`, or custom V15 preset) — welded `SkinnedMesh` inheriting exact `(skinIndex, skinWeight)`.
2. Zero waist gaps: jacket/shirt hem overlaps trouser waistband ≥30mm in world space at all hip flex angles (sit/stand test BOTH poses in preflight).
3. Cuffs cover wrist creases; collar rolls (no paper-flat collars); drape secondary motion via `evaluateFlutterDisplacement` on shawls/dupattas.
4. Fabric response: silk/satin `sheen 0.3–0.36 + sheenColor warm`, cotton `sheen 0.1–0.18`, wool `sheen 0.2–0.24`, bridal `sheen 0.3 + zari normal` (existing V15 presets — reuse, don't reinvent).
5. Glasses: `transmission: 0`, `opacity 0.05–0.16`, `depthWrite: false`, `renderOrder ≥ 10` — never opaque cataracts, never solid black lenses.

---

## C. Non-Living Prop Law (the world must out-act the humans)

**C1 — Every manufactured object has:** bevel (≥1.5mm radius) + edge wear (roughness 0.15–0.35 higher on edges via painted chip mask or `buildNormalFromCanvas`) + micro-scratch normal + AO baked or GTAO fallback + coherent single material story (wood grain direction follows plank axis; steel brush direction follows tool axis; brass tarnish pools in recesses).
**C2 — Every object has a reason to exist:** hero prop (story-mutated), set dress (world truth), or clue (forensic). "Fills space" is not a reason — delete or give it a state change.
**C3 — Grounding or anchoring, always:**
- Resting: contact shadow (GTAO/`createGroundContactAO`) within 2–4 px of contact ring; zero air gap at 1080p.
- Hanging/clamped/held: visible anchor + cable tension sag (quadratic catenary) or fingers occluding the grip.
- Falling/thrown: ballistic arc `y = v0·t − ½g·t²`, restitution `e ≈ 0.38` floor **bounce**, never teleport.
**C4 — Scale anchors:** human hand, A4 paper, doorway 2.0–2.15m, chair seat 45cm, cup 90mm — the eye triangulates scale from these; wrong door height = "toy world" feel instantly.
**C5 — Imperfection distribution:** organic = asymmetry + scatter; manufactured = wear at contact/edges; paper = fiber + curl + deckle; glass = edge thickness + faint waviness normal; liquids = meniscus + caustic patch on the table.
**C6 — Texture density budget:** ≥512px per hero prop surface, ≥1024px hero actor faces; texel density variance ≤ 2× across the frame or the eye detects "one pasted prop".
**C7 — Physics bake at 240Hz `cannon-es`** with `evaluateFrame(fStart − 1)` warm-up per worker chunk — no interpenetration at 30fps sampling, no single-frame teleports, no `%` modulo loops (Law 5).

---

## D. Light Law (motivated or it doesn't exist)

1. **Motivation first:** every scene lists its light sources (window, practicals, fire, sun, screen, neon, firefly). Unmotivated "studio 3-point" = flat = reject.
2. **Ratios, not guesses:** Key:Fill `3:1` (natural) to `8:1` (chiaroscuro); negative fill (black card / dark flag) for cheek sculpt; rim/kicker `2:1` over key on dark backgrounds only.
3. **Kelvin arc (3-Act):** Act 1 cool 5600–6500K → Act 2 warm 3200–4300K practicals → Act 3 decisive shift (either hot 2200K fire/tungsten intimacy or hard 7000K clinical rupture) — locked into `production_design.color_script` and linter-visible.
4. **Falloff is free drama:** inverse-square on practicals (`power ∝ 1/d²`); don't fake with linear gradients.
5. **Atmosphere is depth:** one dust/ haze shaft per hero set (`createVolumetricSpotlightCone` / `createCylindricalGodRayBeam`, `visible=false` for the 30Hz shadow pass — Law 2/7); volumetric density animated ≤ 10% per second.
6. **Half-float HDR end-to-end:** `RGBA16F` + linear workflow + ACES; never clip saturated neon into 8-bit banding; `GTAO` for contact truth; check 35mm grain reads in shadows (not mush).
7. **No lens-flare spam:** anamorphic streaks ≤ 0.22 intensity; flares motivate (never decorative smear across faces); `createImaxOpticalPass` defaults stand.
8. **Color contrast per beat:** Bruce Block arc — every beat declares a dominant component (value/hue/saturation/edge/focus); two consecutive beats may not share all 7.

---

## E. Camera & Optics Law (frame = composed eye, not drifting ghost)

- `camera.near/far` bracketed to focus distance (Law 4); `tDepth` occlusion consistent.
- 180° shutter velocity motion blur only on whips/dives (`uMotionBlurMax ≤ 0.35`); **zero** across cut boundaries (evaluate warm-up frame before each chunk).
- 30° minimum camera separation between same-subject cuts; 180° axis never crossed without declared motivation (jump-the-line beats are story beats).
- `fovY` trig guard for 9:16 (`fovX ≈ 22° @ fovY 38°`) — verify subject width + headroom at export, not by feel.
- Macro inserts use `probe_macro_glide` motivations; wides breathe ≥ 8s hold; never "Ken Burns everything".

---

## F. Grade & Finish Law

- ACES Filmic + Kodak 2383 split-tone (warm highlights / teal-shadow lift ≤ 4%) — the "film" fingerprint.
- 35mm fine grain `2–4%` at 1080p; anamorphic bloom on practicals only; vignette ≤ 0.18.
- Skin-hue protection: never push mid-tone reds into clown territory; vectorscope skin line is a QA gate.
- 8-bit delivery only after 16F master; banding check on 1.5–3% gray ramp (preflight still).

---

## G. The 10 Canonical Glitch Classes (diagnosis → fix)

| # | Symptom | Root cause | Fix |
| :-: | :--- | :--- | :--- |
| 1 | Floating props/actors | Missing contact AO; Y offset | `createGroundContactAO` + plant feet via IK audit |
| 2 | Interpenetration (prop in wall/hand in torso) | No margins; bad collision | ≥2cm margin; silhouette test per beat; 240Hz bake |
| 3 | Plastic faces | `subsurface: 0`, zero SSS | SSS 0.35–0.55 + peach-fuzz micro-normal |
| 4 | T-pose shoulder wings | Arm tubes rotated at shoulder | `attachSkinnedCulturalGarments` + world IK + `rx=+1.18..+1.26` basis |
| 5 | Z-fighting / shimmer planes | Coplanar surfacing | Δ ≥ 0.2–1.8 units + `polygonOffset` (Law 1) |
| 6 | Waist gap under jacket | Garment shell not conforming | Body-shell SkinnedMesh attach; sit/stand preflight |
| 7 | Stretched textures | UV scale drift | Texel density audit; box-project decals; trim sheets |
| 8 | Flat lighting | Unmotivated 3-point | Motivated sources + 3:1–8:1 ratio + negative fill |
| 9 | Dead eyes | No catchlight; black iris | Catchlight per eye + radial iris fiber + micro-saccades |
| 10 | Teleport/strobe motion | `%` modulo; >15Hz oscillation | Ballistic/integrated motion; ≤Nyquist-safe freq (Law 5) |

---

## H. Frame Autopsy — Per-Beat 48-Point Checklist (run on EVERY preflight still, full-res)

**A. Identity & skin (6):** SSS wrap on cheek/ear · micro-normal pores · catchlight both eyes · limbal ring · lip specular · fingernail/palm roughness variance
**B. Wardrobe (5):** waist continuity · cuff/collar closure · drape secondary motion · fabric sheen matches material · glasses `opacity ≤ 0.16` & `depthWrite:false`
**C. Props & physics (7):** contact AO present · anchoring logical · ballistic/arc correct · bevel+edge wear · scale anchor coherent · texture density ≤ 2× variance · interpenetration = 0
**D. Lighting (6):** motivated key source named · Key:Fill ratio in [3:1, 8:1] · Kelvin on Act arc · falloff inverse-square on practicals · haze shaft motivated · GTAO darkening contact rings
**E. Camera & optical (6):** subject in 9:16 safe width · headroom 5–12% · near/far bracketed · motion blur only on whips · 30° separation from previous setup · focus telegraphed
**F. Story & metaphor (6):** stateful prop mutated this beat? · metaphor reads in ≤1.5s · see/hide pair advanced? · glance/gaze motivated · power-blocked composition (who dominates frame)? · Bruce Block component shift vs previous beat
**G. Grade & texture (6):** 2383 split-tone · grain present · no banding ramp · no crushed 0 IRE detail · skin line on vectorscope · accent color ≤ 5% frame area
**H. Audio sync (6):** foley lands within ±1 frame of motion · VO intelligible (pocket clean) · ≤2 deep braams this minute · silence window respected · binaural pan matches screen direction · loudness on EBU R128 track

**Scoring:** 48/48 = prestige pass · 44–47 = fix list, re-render · <44 = shot rejected at Gate 5/6, pick another setup.

---

## I. The Full-Resolution Microscope Protocol (NON-NEGOTIABLE)

1. `--mode preflight` → Cover PNG + 12/16-beat QA sheet → **view at full 1080×1920 via `read_file`, never thumbnail grid only.**
2. Every flagged flaw → targeted fix → **re-render affected beats** → re-inspect (loop max 3; then cut/replace shot).
3. Master MP4 → **decoded-frame proof sheet** (first/mid/climax/loop-boundary frames) at full res + `verify_imax_mp4` pytest green.
4. Two humans' eyes (agent + user) on ≥3 decoded frames from the FINAL mp4 (not the preflight PNGs) before "done" is claimed.
5. Log defects in `projects/<slug>/frame-autopsy.md` (beat → defect → fix → re-verify hash) so the next film inherits the scar tissue.

**Rule of thumb:** if the decoded MP4 looks softer than the preflight PNG, the encode (`-crf`, High@L4.0, `bt709`) is wrong — fix the encode, not your eyes.

---

## J. Prestige vs Polish (Know the Difference)

- **Polish** = no flaws. **Prestige** = the viewer *feels* intention in every millimetre — motivation, restraint, and one unforgettable accent.
- When in doubt: **remove** an element, don't add. Lemmino deletes 90% of clutter; Gadzhi desaturates to one accent; Abdaal sequences to five memorable states. Monarch's god-mode is earned by subtraction before addition.
