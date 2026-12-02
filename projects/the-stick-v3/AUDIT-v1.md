# AUDIT — THE STICK v1 (42 s master) vs the V15 benchmark

**Verdict: the user is right. v1 is not a film, it is a camera test with words on it.**
Not opinion — every line below is measured on the delivered file and on the V15 benchmark strip
(`benchmark_v15_strip.jpg`, the approved 86/100 film), same tool, same scale
(`tools/audit_frames.mjs`: 216×384 analysis raster, Sobel/Laplacian detail, hue entropy,
clip percentages, 32-level palette histogram).

## 1. The numbers that decide it

| metric | THE STICK v1 | V15 Amphitheater | delta |
|---|---|---|---|
| luma YAVG | **48.8** | 71.6 | −32 % — the whole film is under-lit |
| dead black (≤6 code values) | **38.5 % of every frame** | 0.23 % | **167× more dead black** |
| clipped highlights (≥250) | **2.74 %** | 0.03 % | **91× more blowout** |
| detail (gradient energy) | **8.77** | 15.38 | −43 % — nothing to look at |
| edge density | **18.6 %** | 35.57 % | −48 % — flat frames |
| hues actually in use | **2.6** | 5.5 | −53 % — monochrome brown |
| hue entropy | **1.62 bits** | 2.38 bits | −32 % |
| saturation | 24.6 | 27.4 | ≈ (not the problem) |

Per-frame spread on our side: 13 of 42 seconds are **more than half pure black**, and 12 of 42
seconds carry **one hue or none at all** (`v_024`, `v_032`, `v_033`, `v_036`–`v_038` are literally
greyscale). Four seconds peak above 15 % clipped white — the close-up face reaches YAVG 97.

## 2. Same engine, half the art department

The benchmark was *also* made with stylised characters. The gap is not the renderer — it is what
was built and staged:

| | THE STICK v1 | V15 |
|---|---|---|
| world source lines | 467 + 260 dressing = **727** | **1,745** |
| `new THREE.Mesh` builds | 26 + 43 = 69 | 41 |
| `MeshPhysicalMaterial` (real PBR) | **2** | **17** |
| custom `ShaderMaterial` | **0** | **1** |
| procedural systems (`create*`/`build*`) | **4** | **5** (1,000 tracking eyes, 36 shattering masks, boulders, clockwork, rain) |
| distinct sets | 3 | 6 |

We have more boxes. We have a sixteenth of the material language: no glass, no velvet, no gold
with a proper coat, no emissive tubes, no shader of our own. Boxes with one standard material
read as boxes.

## 3. "Log kya kahenge" — the comments, each one traced to a measurement

| what a viewer writes | what it actually is (measured) |
|---|---|
| "bhai 40% frame kaala hai" | 38.5 % dead black vs 0.23 % in the benchmark |
| "chehra jal raha hai" | CU face at YAVG 97, 15.6 % of pixels clipped white |
| "same frame 3 second tak" | 16 of 41 seconds under 2.0 frame-diff motion; median 2.31 |
| "plastic lag raha hai / cringe" | detail 8.8 vs 15.4, edge density 18.6 % vs 35.6 % — no micro-surface, no specular breakup |
| "sab brown hai" | 2.6 hues per frame vs 5.5; 12 frames at ≤1 hue |
| "text ajeeb lagta hai" | one weight, one size, one position per beat; V15 runs 2–3 levels (headline + red emphasis + kicker) |
| "scene khaali hai" | 6 seconds at edge density < 0.55 (t = 11.5, 14.5, 15.5, 35.5, 38.5, 39.5) |
| "aadmi hilta nahi" | actor body frozen from 5.4 s to 42 s (world `animateWorld`, `i >= 2`) |

## 4. What is NOT the problem (so we stop fixing the wrong thing)

- **The engine.** Laws, DoF, shutter blur, halation, grain, grade all work and are measured.
- **Camera motion.** V15's own benchmark holds a locked camera on 49.9 % of frames
  (`docs/level-match/BENCHMARK-FORENSICS-V15-vs-V17.md`). Motion is not the missing level.
- **Effects budget.** We render at 1080×1920 30 fps in 2.7 s/frame; the ceiling is not compute.
- **The character asset being stylised.** V15 uses the same family of stylised humans and scores 86.

## 5. The fix, in measured-impact order

1. **L0 exposure + grade law** (kills the two biggest numbers at once)
   - per-shot exposure so YAVG lands 44–61 and clipped white stays **< 0.5 %**
   - shadow lift: crush nothing below code 6 unless the shot is the designed void;
     target dead-black ≤ 8 % of frame on every non-void shot
   - this is a grade + exposure change, no geometry, no re-art.
2. **Fill the black** (the light is the art department)
   - ambient/haze fill at 2–4 % so the negative space has air and falloff, not a hole
   - one practical rim per set so the silhouette separates
3. **Surface language** (detail 8.8 → 15+)
   - 17 physical materials like V15: glass, velvet, brass with coat, wet stone with clearcoat,
     cloth with sheen; plus grain maps at 1:1 texel density
4. **Palette** (2.6 → 5 hues)
   - gold (#E0B072), crimson (#B3261E), cool steel rim (#93A7C0) against the brown; the plan
     already declares them and the render ignores them
5. **Type hierarchy**
   - two levels minimum: display line + kicker; one emphasis word in crimson; never full-white
     on a white plate (contrast guard already exists, it needs a law)
6. **Kill the six empty seconds** — restage S06/S07 and S14/S15 so a subject is in frame
7. **Stage 5 animation** — actor stops being a statue; 16 static seconds is the single loudest tell
8. **Sound** — parked by instruction, but a silent short reads cheap before anything else does

## 6. Honest position

Point 1 and 2 alone will move every measured number in §3's first two rows and the "kaala /
jala" comments. Point 3–4 is what makes it look *designed* instead of *lit*. Point 5–7 is what
makes it a film. None of it needs a new engine, a new GPU, or a new character.

**Do not re-render the 42 s before 1, 2 and 6 are in.** The current file is the correct baseline
for that comparison: `THE-STICK_42s_master_v1.mp4`.
