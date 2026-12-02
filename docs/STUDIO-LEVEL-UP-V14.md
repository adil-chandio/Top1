# Monarch Studio — Reference Level-Up Plan (V14)

**Date:** 2026-12-02  
**Question:** Drive references ke visual/production level tak studio ko kaise le jayen?  
**Short answer:** Masla rendering-engine ki kami ka nahi. Masla **repeatable art direction, production-grade assets, shot-level iteration, hybrid rendering aur human review** ka hai. Agla shader add karne se pehle in paanchon ko system banana hoga.

## 1. Reference audit — kya actually measure hua

Dono Drive files download karke container mein decode, frame-sample, OCR, scene-change aur loudness analysis kiya gaya. Yeh visual-quality score nahi; technical aur structural evidence hai.

| Reference | Structure | Delivery | Measured audio | Studio implication |
|---|---|---|---|---|
| `VID_20261202_092327_330.mp4` | 93.67 s; Roman Urdu educational explainer; OCR title: **“Never Click Private Photos / Old Android Phones”**; 10 strong scene-change candidates | 720×1280, 30 fps, HEVC, ~4.91 Mb/s video; AAC 44.1 kHz stereo | −14.1 LUFS; +0.3 dBTP | Information design, readable kinetic captions, branded visual consistency aur 60–90 s narrative stamina target hain |
| `VID_20261202_102618_338.mp4` | 58.90 s; dark, low-key cinematic piece; long continuous passages; 4 strong scene-change candidates; `KK.FILMS` branding | 720×1280, 30 fps, HEVC, ~4.58 Mb/s video; AAC 44.1 kHz stereo | −14.0 LUFS; +0.1 dBTP | Long-take continuity, atmosphere, subject/camera motion aur cinematic finishing target hain |

**Important:** dono references 720×1280 hain. Hamare `air-crush` aur `reflector` masters pehle se 1080×1920 hain. Is liye **resolution asli gap nahi**. Reference loudness ko bhi blindly copy nahi karna: positive true peak undesirable hai; hamara delivery target **−14 LUFS integrated / ≤−1 dBTP** rahega.

### Current studio ka honest diagnosis

**Already strong:**

- `tools/director-producer-os/`: original director plan, 32-rule linter, anti-clone memory.
- `tools/monarch-v6-imax-sdk/`: HDR/GTAO, PBR, camera optics, world-space IK, garments, V14 VFX, transitions, audio DSP.
- `tools/extinct-studio/`: lifecycle state machine, dependency DAG, claim/rights schemas aur honest QA skeleton.
- Resumable rendering, decoded-media verification aur automated tests ki foundation.

**Actual gaps:**

1. **Engine se zyada art direction:** har shot ka approved composition, palette, lighting intent aur end-frame lock nahi hota.
2. **Asset fidelity:** procedural primitives aur project-specific geometry repeatable hero-asset quality nahi dete.
3. **Proof-first discipline:** poori film se pehle 8–12 second ka final-quality vertical slice approve karna mandatory hona chahiye.
4. **Hybrid rendering:** realtime Three.js har cheez ke liye best renderer nahi; photoreal hero shots ke liye path tracing chahiye.
5. **Performance:** body IK ke saath face, eyes, lips, fingers, cloth, hair aur contact acting bhi chahiye.
6. **Review loop:** automated tests quality ka floor hain, ceiling nahi. Full-resolution human approval aur timecode revisions missing hain.
7. **Operational portability:** project-specific scripts/paths aur heavy artifacts ko versioned manifests, external asset storage aur shot-level cache se replace karna hoga.

## 2. Target architecture — renderer nahi, studio system

Naya system zero se banane ke bajaye existing teen foundations ko jorna hai:

```text
Reference Lab
    ↓
Script / Claim Ledger / Voice Lock
    ↓
Director Plan + Anti-Clone Gate
    ↓
Storyboard → Animatic → 8–12 s Final-Quality Proof
    ↓ (human approval required)
Asset Lock + Shot Graph + Render Backend Selection
    ↓
Three.js │ Blender Cycles │ optional generative-video shot backend
    ↓
Per-shot cache → Composite / Edit / Sound / Captions
    ↓
Decoded QA + Full-resolution Human Review
    ↓
Owner Acceptance → Private Upload → Human Publish
```

### A. Reference Lab

Har reference se yeh artifacts save hon:

- container/codec/fps/resolution/bitrate/color metadata;
- shot boundaries aur representative frames;
- OCR transcript aur caption safe-area/typography measurements;
- speech transcript, speaker turns, music/foley/ambience map;
- palette, contrast, lens/depth cues, camera-move aur lighting notes;
- shot-by-shot **quality rubric**, copied assets nahi.

Reference ka purpose replication nahi, measurable quality bar hai.

### B. Asset Foundry

`assets/` library ko code se alag, versioned aur rights-tracked banana hai:

- high-poly sculpt → retopology → UV → bake → PBR export pipeline;
- BaseColor/Normal/Roughness/AO/Displacement maps, texel density aur LOD rules;
- reusable modular environments, hero props, decals, HDRIs aur light rigs;
- GLB interchange, stable material names, pivots, scale, collision proxies;
- rig + facial blendshapes + viseme map + garment/hair/cloth setup;
- provenance/licence/consent record har asset aur voice ke saath;
- binary assets Git mein nahi; Drive/object storage par content-addressed versions.

**Rule:** hero subject kabhi primitive assembly se final deliver na ho. Primitive sirf blockout/previs ke liye hai.

### C. Hybrid renderer per shot

| Shot type | Backend |
|---|---|
| Data visualization, UI, typography, stylized product/science shots | Existing Three.js V14 SDK |
| Photoreal environment, skin/cloth, path-traced lighting, close-up hero shot | Blender Cycles GPU |
| Physics/fracture/large simulation | Blender/Houdini-class DCC; cache to USD/Alembic/GLB as appropriate |
| Optional live-action-like generated insert | Approved generative-video provider, isolated behind a shot adapter; never a single point of failure |
| Final conform, color-managed composite, captions and encode | FFmpeg/NLE compositor with versioned timeline |

Three.js ko previs aur motion-graphics backend ke tor par retain karein. **Pure WebGL ko photoreal human/film ka universal replacement na samjhein.**

### D. Proof-first production contract

Har project mein yeh versioned artifacts hon:

```text
project.json
research.json / claims.json / rights.json
script.json / voice-lock.json / word-timings.json
director-plan.json / color-script.json
storyboard/ / animatic.mp4
proof-receipt.json                 # 8–12 s, final quality
asset-lock.json
shot-plan.json / render-manifest.json
qa/video-qa.json / qa/audio-qa.json
review-notes.json / owner-acceptance.json
```

`tools/extinct-studio/state-machine.js` ke forward-only gates ko V14 orchestrator mein reuse karein. Script change par voice/timing, asset change par affected shots, mix change par audio QA hi dobara chale—poori film nahi.

### E. Review Room

Monarch Studio ko playback page se review system banana hai:

- reference aur current render ka side-by-side/timecode view;
- start/middle/end full-resolution frames aur motion playback;
- shot status: `blocked / in-progress / internal-review / changes-requested / approved`;
- timecode comments, owner assignment, version compare;
- approve kiye baghair master render ya publish nahi;
- final publication hamesha human action.

## 3. Visual-quality bar — har shot ke paas yeh lock ho

1. **Composition:** subject silhouette, FG/MG/BG, safe area aur eye path.
2. **Lens/camera:** distance pehle, focal length baad mein; motivated move; start/end framing.
3. **Lighting:** motivated key/fill/rim, exposure ratio, atmospheric depth; sirf ambient + bloom nahi.
4. **Materials:** scale-correct PBR, roughness variation, edge wear, normal/displacement detail.
5. **Performance:** anticipation, weight, contact, overlap, settle; breathing/gaze/blink/fingers.
6. **Continuity:** prop state, wardrobe, screen direction, eye trace aur light direction.
7. **Finishing:** restrained DoF/motion blur, highlight rolloff, grain/halation, clean blacks.
8. **Sound:** perspective-matched ambience, foley, cloth, footsteps, room tone aur music dynamics.
9. **Typography:** script-faithful, word-aligned, phone-readable, OCR-safe; decorative 3D text se duplication nahi.

## 4. Execution roadmap

### Phase 0 — Benchmark lock (2–3 days)

- Dono references ka Reference Lab report.
- Ek page ka measurable quality rubric.
- Ek **10-second original proof** select karna; poori film nahi.
- Recommended first proof: Reference 1 jaisa tech-explainer, kyunke existing Three.js strengths se fastest quality gain hoga.

### Phase 1 — Vertical slice (weeks 1–2)

- Ek environment, ek hero subject, 2–3 shots, final-quality voice/sound.
- Three.js aur Blender mein same shot ka look-dev comparison.
- Full 1080×1920 frames; phone-size playback; owner approval se pehle duration expand nahi.
- Target: reference ke saath side-by-side review mein “CG demo” feel khatam karna.

### Phase 2 — Studio orchestration (weeks 3–4)

- V14 project manifest + lifecycle gates + dependency-scoped reruns.
- Asset registry, rights/provenance, external binary storage.
- Review Room v1 aur automated media probes.
- Resumable per-shot workers aur deterministic seeds/config receipts.

### Phase 3 — 60-second pilot (weeks 5–7)

- Approved 10 s proof ko 45–60 s film mein expand karna.
- Voice-first edit, animatic lock, asset lock, phir final render.
- Har shot kam az kam teen versions tak review ho sakta hai; failed shots hi rerender hon.
- Decoded-MP4 QA + full-resolution visual inspection + phone playback.

### Phase 4 — Repeatability (weeks 8–12)

- Doosra original film, different world/palette, same pipeline.
- Asset reuse ho sakta hai; story/set/template blindly reuse nahi.
- Cost, time aur approval metrics ke basis par team/hardware scale karna.

## 5. Hardware aur team reality

High-end character/path-traced production ke liye practical starting point:

- **GPU:** 24 GB VRAM preferred; chhote optimized scenes 12–16 GB par proof ho sakte hain.
- **RAM:** 64 GB minimum, 128 GB comfortable for simulation/large scenes.
- **Storage:** fast NVMe scratch + external asset/master storage; Git sirf code/manifests.
- **Burst:** final frames ke liye cloud GPU; pehle per-frame time aur cost measure karein.

Minimum accountable roles (aik shakhs multiple roles kar sakta hai):

1. Showrunner/owner — final taste aur acceptance.
2. Director/editor — script, boards, performance, edit.
3. Technical director — pipeline, render graph, optimization.
4. 3D/look-dev artist — assets, lighting, materials, animation.
5. Sound designer + QA reviewer — final mix aur release evidence.

AI agents in roles ko accelerate karte hain, lekin **taste, rights aur final acceptance automate nahi hote**.

## 6. KPIs — level improve ho raha hai ya nahi

- First-pass shot approval rate.
- Average review iterations per shot.
- Percentage of shots requiring full rerender.
- Render seconds/frame aur cost per finished second.
- Full-resolution visual defects per shot.
- Unintended black/duplicate/freeze frames, flicker/occlusion/caption failures.
- A/V sync, loudness aur true-peak failures.
- Asset reuse without visual-template reuse.
- Published videos par audience retention; sirf internal beauty score nahi.

## 7. Kya nahi karna

- Agla feature sirf aur shaders/transitions add karna.
- 90-second film ko pehla test banana.
- Stills + Ken Burns ko final 3D production kehna.
- 8K/60 fps ko cinematic quality ka substitute samajhna.
- Har project ka naya renderer/audio stack likhna.
- Automated linter/QA pass ko artistic approval samajhna.
- Reference ka positive true peak, watermark ya copyrighted assets copy karna.

## 8. Immediate recommendation

**Reference 1 se 10-second final-quality tech-explainer proof banayein.** Is mein ek cinematic 3D hero reveal, ek information-design shot, Roman Urdu word-locked captions, natural VO, perspective-matched foley aur clean −1 dBTP master ho. Owner approval ke baad usi pipeline ko 60 seconds tak expand karein. Reference 2 jaisi character/atmosphere film ko Phase 2 ke baad rakhein—woh zyada expensive asset, animation aur rendering maturity maangti hai.

**Success criterion:** 10-second proof ko reference ke bagal mein dekh kar viewer ko pipeline ka pata na chale; sirf clarity, polish aur intentional filmmaking mehsoos ho.
