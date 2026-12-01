# Benchmark forensics — Amphitheater V15.0 vs Hour Market V17 (measured, not opinion)

Method: the director's camera path was recomputed for **every frame** of both films from the
shipped code (`computeShotCamera` + `evaluatePhysicalCameraRig` extracted verbatim, three r174,
no renderer, no frames rendered), then the world files were statically censused.
Probe: `projects/hour-market-v17/probe_camera_motion.html` (numbers-only).

## 1. Camera motion — the benchmark is the *more static* film

| | Amphitheater V15 (benchmark) | Hour Market V17 |
|---|---|---|
| frames | 1,140 | 1,080 |
| mean rotation | **0.086 deg/frame** | 0.037 deg/frame |
| mean travel | 0.223 m/s | 0.235 m/s |
| frames with **zero** motion | **562 / 1,126 = 49.9 %** | 368 / 1,066 = 34.5 % |
| crawl frames (< 0.1 deg/frame) | 27.9 % | 21.7 % |
| jerk (mean / max, deg/f²) | 0.0142 / 2.996 | 0.0049 / 1.116 |
| hardest cut | 36.0° @ f557 | 69.5° @ f178 |

**Conclusion:** hour-market already moves its camera *more* than the approved benchmark.
"Camera motion" is not the missing level. Chasing camera gymnastics would push us **away**
from the reference.

## 2. Content census — this is where the level actually is

| metric | V15 Amphitheater | V17 Hour Market | delta |
|---|---|---|---|
| world source lines | 1,745 | 871 | **−874 (−50 %)** |
| distinct sets | 6 | 4 | −2 |
| `THREE.Mesh` builds | 23 | 9 | **−14** |
| `MeshPhysicalMaterial` (PBR) | 16 | 4 | **−12** |
| custom `ShaderMaterial` | 1 | 0 | **−1** |
| bone/skin rig | 1 | 0 | **−1** |
| directional lights | 3 | 2 | −1 |
| `RectAreaLight` (soft key) | 1 | 0 | −1 |
| procedural systems (`create*`) | 5 | 1 | **−4** |

The benchmark film carries **twice the world**: six bespoke sets, sixteen PBR materials, a
custom shader, a skeleton rig, a soft area key light, and five procedural systems (1,000 watching
eyes, 36 shattering masks, 6 crashing boulders, 18-rib clockwork, rain). Hour-market is a
four-set, nine-mesh, four-material world.

**So the gap named in the brief — "frames with no story, boring scene, no characters, no physics" —
is a *content* gap, not a *motion* gap.** Half of V15's frames hold a locked-off camera; they are
not boring because the frame is full of designed things that behave.

## 3. What that means for the fix (ordered by measured impact)
1. **World density**: 4 sets → 6+, 9 meshes → 25+, 4 PBR materials → 16, add one custom shader.
2. **A body in frame**: V15 has a skeleton rig; hour-market has none. Characters are the
   single largest absence.
3. **Procedural systems**: 1 → 5 (crowd/eyes that track, shattering props, falling mass,
   mechanical clockwork, weather).
4. Camera: leave it alone. It is already above the reference.
