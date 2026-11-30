# Reference Forensic — "THE QUIET FIX" Motivational Stickman Reel (`VID_20261130_002704_615.mp4`)

**Date:** 2026-11-30 · **Analyst:** Arena Agent (Top1 Autonomous 3D Cinema Studio) · **Branch:** `arena/d10970b6-top1`
**Source (owner's Drive):** `1spRpYIb57wUG2qyWxqXLF1COP3Xf7nFN` · owned by `compalii13@gmail.com` ("me") · acquired 2026-11-30T08:28Z
**Local working copy (scratch, not committed):** `/tmp/forensic/VID_20261130_002704_615.mp4`

> Forensic standard: every frame of the 2 fps contact sheet (39 frames, 100% of the timeline) plus the mixed-audio RMS waveform at 10 ms resolution were inspected. `ffprobe`-grade metadata was extracted from the container. This document is a structural analysis for an *original* re-skin with the owner's own theme/colors/content — it is **not** a license to reuse the underlying track, handle, or model assets.

---

## 1. Container & Technical Identity

| Property | Value |
|---|---|
| Format | MP4 (`isom/iso2/mp41`), brand `hvc1` — iPhone-class / HEVC encode |
| Video codec | **HEVC (Main)**, `yuv420p`, primaries/transfer `bt709`, full range `tv` |
| Resolution | **720 × 1280 (9:16 portrait)**, SAR 1:1, DAR 9:16 |
| Frame rate | **30.000 fps**, ~596 frames total |
| Duration | **19.86 s** |
| Video bitrate | ~4.04 Mbps (overall ~4.29 Mbps) — heavy re-encode, screen-capture class |
| Audio | AAC-LC, 44.1 kHz, stereo, ~127 kb/s |
| File size | 10,655,364 bytes (~10.2 MiB) |
| Encode timestamp | 2026-11-30T08:27:05Z (creation_time) — filename `…_002704_…` ⇒ phone capture 00:27:04 local, UTC+03:00-ish |
| Pixel aspect / banding | Visible **sky-gradient banding** and HEVC chroma smear on white text (see §9 flaws) |
| Origin class | **Screen-recorded Instagram Reel** — burned-in IG watermark bug (top-right, moving), scrolling track-credit line, handle end-card; phone filename prefix `VID_` |

## 2. What The Reel Actually Is

A **third-party motivational animation reel** branded **@THEQUIETFIXX** ("THE QUIET FIX"): a lone black stick-figure hero crosses a chasm by *self-hammered spear rungs* pinned into the far cliff, ascending five letterspaced stations — **WORK → LEARN → BUILD → GROW → SUCCESS (summit + golden trophy)** — while a zombie-like crowd of spear-carrying stick figures watches from the opposite cliff. The audio is **The Weeknd — "Timeless (Instrumental)" [feat. Playboi Carti]** via the Instagram music sticker. **There is no voiceover, no dialogue, no original VO — music only.**

Beat-sync grammar: every physical action lands exactly on the kick/snare (spear slams, leaps, crack impacts, the beam strike). It is a **percussion-to-action locked** reel, not narration-led.

## 3. Second-by-Second Timeline (frame-map, 2 fps + all frames inspected)

| t (s) | Frame | Beat / content |
|---|---|---|
| 0.00–0.45 | f_001 | Cold open: **crowd of black stick-figure "soldiers"** (rim-lit, white half-lidded eyes) on left cliff edge, gripping spears. Upper-right rounded-rect placeholder (IG music-sticker loading bug). Bottom-center `THE QUIET FIX` (letterspaced white mono-caps, ~60% opacity). Sky `#232E40`. |
| 0.47 | — | Scene-delta spike 0.47 — Instagram credit block + watermark **pop-in** |
| 0.50–1.90 | f_002 | **Wide reveal**: right cliff face in frame. Rungs `WORK / LEARN / BUILD / GROW` (dash leaders) + `SUCCESS` at summit; **golden trophy** on plateau. Hero climbs out of the near ledge at chasm bottom. IG watermark fixed top-right (white outline). |
| 2.00–3.00 | f_003 | Hero **vaults the chasm gap**; a spear is already pinned by his hand like a lever-pivot. `BUILD` is struck out/dim as camera shifts; credit reads `The Weeknd • Timeless (In…` **clipped at right edge**. |
| 3.00–3.50 | f_004 | Hero **runs along a pinned spear**, motion arms wide; rung text glows white when he lands on that level (`WORK` lit). |
| 3.50–4.00 | f_005 | **Hand vs cliff close-up**: palm crushes into the rock, white radial crack spider-web, `LEARN`/`WORK` lit. Credit line half-clipped (`…nd • Timeless (Inst`). |
| 4.00 | — | (audio hit) crowd-rock crack impact SFX peak |
| 4.00–4.50 | f_006 | Hand tears **through** the cliff face (debris + red accent dots — blood/paint). A second spear fires out of frame right → hero catches/plants it at `LEARN` level. |
| 4.50–5.00 | f_007 | Hero poised on `WORK`→`LEARN` spear; second spear floats at `LEARN` height; `BUILD` label half occluded by credit overlay. |
| 5.00–5.50 | f_008 | Hero **leaps** from the lower spear toward `LEARN`; camera tilts up; two pinned spears visible. |
| 5.50–6.00 | f_009 | Hero **lands crouched** on the `LEARN` spear; impact dust dots; third spear below. |
| 6.00–6.50 | f_010 | Hero stands on the next rung, **strikes/hammers the spear into the rock above his head** (red band on his forearm = only warm body accent). |
| 6.50–7.00 | f_011 | Hero crouches, spear-pin impact burst at right; **6.77 s scene change** — camera begins pull-back/tilt-up. |
| 7.00–7.10 | — | Double scene-delta (7.07/7.10) — camera pull-back "dolly-out" settles |
| 7.00–8.00 | f_012–f_013 | **Wider composition**: 4 pinned spears visible; hero mid-vault toward `GROW` rung; a loose spear **flies through the air** (he threw it upward to pre-place the next rung). |
| 8.00–8.50 | f_014–f_016 | Hero **lands on `GROW`-level spear** (impact sparks), then immediately leaps/throws toward the top; `SUCCESS` rung + trophy now frame-top. |
| 8.50–9.50 | f_017–f_019 | Hero on the **penultimate spear** directly under the summit; performs a **handstand / full inversion** on the spear shaft (athletic flourish), then **plank-pivots prone** across the shaft. Watermark relocates bottom-left (IG bug behavior). |
| 10.00–10.50 | f_020–f_021 | Pivot continue → **handstand again** on the spear; trophy and summit now dominant in top-right. |
| 10.50–11.00 | f_022 | Hero **drops from the spear** toward the summit plateau (silhouette against sky, knees bent). |
| 11.00–11.50 | f_023 | **Lands seated** at the summit edge beside the golden trophy; gazes down at the climb; `SUCCESS` label glows beneath the ledge. |
| 11.50–12.00 | f_024 | Tighter hold: hero sits, legs dangling over the void; linkage `WORK→…→SUCCESS` fully assembled on the right face. |
| 12.00–12.50 | f_025 | Hero **stands on the summit**, one arm extended across the chasm (challenge/beckon); `SUCCESS` fully lit; trophy beside him. |
| **12.6** | — | **HARD CUT** (only true cut, Δscene 0.31) |
| 12.50–13.00 | f_026 | **Cut to the crowd cliff**, locked wide identical to open (rhyme/return). Figures still, eyes half-lidded. `@THEQUIETFIXX` bottom-left, `THE QUIET FIX` bottom-center. |
| 13.00–13.50 | f_027–f_028 | Crowd **raises both arms in triumph**; a **thin golden beam** descends diagonally from top-right corner toward the crowd. |
| 13.50–14.00 | f_029 | **Beam strikes one figure**: blinding gold splash, radial spark burst, surrounding figures recoil/shield eyes; one wide-eyed figure stunned upright. |
| 14.00–15.50 | f_030–f_031 | Crowd recoils as a wave; beam continues burning into impact point; figures darken to silhouette. |
| 15.50 | — | **Cut to black** (dip-to-black ~0.4 s) |
| 15.50–16.10 | f_032–f_033 | Black card: `@THEQUIETFIXX` + white IG glyph (mono-white, static) — **0.45 s of digital silence** (music hits a wall at 15.6 s; `−180 dBFS` 15.7–16.1) |
| **16.2** | — | **LOUD logo stinger**: `−4.4 dBFS` (peaks `−5.0 dBFS`), 16.2–16.4 s |
| 16.10–16.50 | f_033–f_034 | IG glyph **ignites white → brand gradient** (orange→magenta→purple) in perfect sync with the stinger |
| 16.50–19.85 | f_035–f_039 | End-card hold: gradient pulsates once, settles; glyph dims/whitens at ~18 s; audio decays −26 → −105 dBFS by 17.9 s; digital silence 18.0→19.86; faint `THE QUIET FIX` watermark at bottom throughout |

## 4. Audio Forensics (10 ms RMS, `/tmp/forensic/audio.wav`)

- **0.00–15.60 s — music only.** Kick/snare-driven instrumental; hits at ≈ 1.0, 1.7, 2.5–2.8, 3.2–3.7, 4.0–4.1, 4.3–4.8, 5.0–5.2, 5.7–6.0, 6.5–6.9, 7.2–7.7, 8.0–8.3, 8.5–9.2, 9.7–10.0, 10.5–10.9, 11.2–12.9 (densest), 13.0–13.1, 13.7–14.1 (beam hit), then **abrupt stop at 15.6 s**.
- **15.70–16.10 s — digital vacuum** (~0.40 s, `−180 dBFS`). Straight out of the studio's own "Villeneuve silence before the pivot" playbook.
- **16.20–16.40 s — stinger** (`−4.4 dBFS` peak, very hot for post-AAC `−1 dBTP` targets) — lands on the logo ignition.
- **16.5–18.0 s — exponential decay tail** to −105 dBFS; **18.0–19.86 s — silence**.
- **Voiceover: ZERO.** No narration, no breaths, no crowd walla. Only the (copyrighted) musical master + one hard stinger.
- Implied integrated loudness ≈ −14…−13 LUFS (AAC convenient but unverified); no evidence of true-peak limiting discipline.

## 5. Visual / Art-Direction Spec (measured)

| Element | Measured / sampled |
|---|---|
| Sky gradient | `#232E40` (top) → `#263145` → `#1D283A` (low) — cold slate steel-blue; visible banding |
| Cliff body | `#0D1218`…`#020B0A` — near-black blue-charcoal |
| Mid mountains | `#414D5D`-ish haze silhouettes, atmospheric perspective, 2–3 ridge layers |
| Rim glow on figures | Cool-white Fresnel, `alpha ~0.35`, slightly noisy; black cores `#050607` |
| Accent gold | Trophy `#D9A441`-family (sampled edge `#0D1218` miss — eyeballed from frame; ~`#C99B3F…#E4B45A`); beam uses same hue |
| Recess / crack FX | White radial spider-crack, **same asset instance reused ≥ 4×** (cloned impact) |
| Bottom watermark | `THE QUIET FIX` — letterspaced geometric/mono caps, white ~60% opacity, ~13 px @720w |
| Rung labels | White letterspaced caps, em-dash leader (`— WORK`), vertical stack on cliff face; **lit state** = pure white glow pass, idle state = ~45% gray `#6E7887` |
| Typography class | Geometric sans, wide tracking (Montserrat-class caps); credit line in smaller sans, 55–65% white |
| Instagram chrome | White-outline IG bug (top-right, then bottom-left after f_019); scrolling credit `The Weeknd • Timeless (Instrumental) [feat. Playboi Carti]`; end-card IG glyph igniting to brand gradient |
| Geometry | 9:16 full-bleed (no letterbox), heavy vignette, volumetric haze in the chasm, star field, fake-DOF on far ridges |
| Character | Black capsule-limb humanoid, big round head, spiky hair tuft, two white oval eyes, red forearm band (only chromatic break); **no face, no mouth, no dialogue** |

## 6. Narrative Architecture (5 beats + twist)

1. **Ordinary World** — the crowd waits on the near cliff, spears in hand, eyes dead (zombified followers). *(0–2 s)*
2. **Departure / Call** — hero leaves the ledge, first leap into the void. Camera stays low & wide. *(2–3 s)*
3. **Road of Trials (allies = his own hands)** — he *forges his own rungs* (`WORK → LEARN → BUILD → GROW`), each slam synced to the drums; effort is literal, solitary, unglamorous. *(3–10 s)*
4. **Ordeal + Elixir** — handstand flourish (mastery displayed, not narrated), leap to summit, **beside the trophy**. *(10–12.5 s)*
5. **Return / Judgment** — **HARD CUT** back to the crowd (rhyme). They celebrate — and a **golden beam strikes them down**. Ambiguous moral: enlightenment? selection? punishment of the complacent? The reel ships the question, not the answer. *(12.6–15.5 s)*
6. **Sign-off** — 0.45 s vacuum → logo stinger → handle end-card.

**One-line logline:** *"The ones who build their own ladder reach the prize — and the ones who only watch it burn."*

## 7. Edit / Rhythm Grammar

- **1 cut in 19.86 s** (12.6 s) + **1 dip-to-black** (15.5 s) + **1 audio vacuum→stinger ignition** (15.7→16.2 s). Everything else is camera choreography (slow pushes, tilt-up following the ascent, one pull-back `6.77–7.1 s`, one parallax drift on the summit, one locked crowd wide).
- **Action:cuts ≈ 14:1** — motion carries the story; the cut lands only for the rhyme.
- All climaxes are **holds resolved by a hit**, never by talk.
- Total rungs: **5 stations**, evenly spaced vertically; trophy at ~12% from frame top on the plateau.

## 8. Provenance & Rights (READ BEFORE REUSING)

- The file is owned by the person whose Drive this is — but the *content* is an Instagram-screen-recorded reel by `@THEQUIETFIXX`, and the audio is **The Weeknd — "Timeless (Instrumental)" [feat. Playboi Carti]** (UMG/Republic; instrumental master typically not cleared for IG reuse either — it's the licensed in-app sticker path, which is non-transferable).
- **Do not** re-render and re-upload this reel with only recolored assets and the same track — that preserves infringement of the musical master and the creator's specific expression.
- Safe path (and the path the studio will take): **original rebuild** — same structural beat-map & camera grammar (ideas/tropes: stickman, chasm, self-hammered rungs, summit trophy, crowd, golden judgment beam — these are generic motivational-Reel tropes), **own music** (in-house score or user-licensed track), **own branding** (user's handle, only with their confirmation), **own text stations/wording or confirmed-generic "WORK→…→SUCCESS" ladder**, from-scratch 3D.

## 9. Defects / Flaws Observed (for the rebuild to beat)

1. **Watermark collides with rung text** — `@THEQUIETFIXX` overlays `GROW`/`BUILD` in f_003–f_006; obliterates copy.
2. **Credit line clipped at both edges** (`he Weeknd…`, `…Playboi Car`) — sloppy crop.
3. **Low contrast** — credit ~3:1 on mid-gray; fails accessibility and phone legibility at arm's length.
4. **Cloned impact asset** — identical white crack decal reused for every spear slam (≥ 4 instances) — reads as copy-paste.
5. **HEVC sky banding** (visible in f_019–f_021) — 8-bit + smooth gradient, no dither.
6. **Chroma smear on white type**; letterspaced caps soften at 720p.
7. **No true-peak discipline** on the stinger (−4.4 dBFS) — inter-sample overs after AAC.
8. **Narrative ambiguity unresolved** — beam reads as genocide of the crowd; some viewers will find it punitive/anti-inspirational rather than transcendent. Needs a cleaner "ascension" read if targeting broad audiences.
9. **Trophy is a generic low-poly asset** with plasticky PBR; mismatched with the artisanal black-clay figure style.
10. **No ladder logic integrity** — spears pinned *below* each rung but hero lands *above* them inconsistently (f_007 vs f_009 spear positions swap); continuity slips between shots.
11. **Crowd eyes** — half-lidded whites + corpse palette make the "audience" read as undead; intentional? unclear; hurts the motivational singalong effect.
12. **720×1280 delivery** — fine for Reels, but the rebuild should ship **1080×1920** native.

## 10. Rebuild Blueprint Inputs (for the production phase)

- **Aspect/res:** 1080×1920, 30 fps, 19–21 s (keep ≤ 20 s for Reels momentum).
- **Beat-map must be locked to an *original* score**: 10–12 percussion hits; action frame-locked to hits; 0.4 s pre-stinger vacuum; single ignition stinger into end-card.
- **Shots (6):** A crowd wide (open) → B chasm wide reveal + hero departure → C 5-rung ascent montage (WORK/LEARN/BUILD/GROW/SUCCESS) with in-camera tilt-up → D summit hold + beckon → CUT E crowd (rhyme) → beam/judgment beat → CUT F black → vacuum → stinger → logo end-card.
- **Structure law:** exactly **one hard cut**, one dip-to-black, one vacuum→stinger ignition — mirror the grammar, not the assets.
- **Branding slots:** `{HANDLE}`, `{TAGLINE}`, `{IG_GLYPH}`, `{TRACK_CREDIT or original-score credit}` — all user-controlled.
- **Station words are user-controlled** — generic 5-rung ladder (`WORK→LEARN→BUILD→GROW→SUCCESS`) is a stock gym-motivation trope; user may substitute their own 5 words in any language.
- **Audio:** in-house Karplus-Strong/marimba/cello 4-act score (already in `tools/monarch-v6-imax-sdk/python/audio_eargasm_v7.py`) + `−14.2 LUFS / −1 dBTP` two-pass R128, or user-supplied licensed master. **Never** The Weeknd.
- **3D:** Three.js + SwiftShader headless (`tools/monarch-v6-imax-sdk/`), procedural capsule-limb stickman rig (no .glb needed), parametric spear with unique procedural crack decal per hit, volumetric haze, starfield, emissive trophy/beam, additive rim-light Fresnel — all from scratch.
