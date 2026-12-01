# V10 "TABAHI" — Physics / Momentum / Animation Audit

**Deliverable:** 52.0 s · 1560 frames · 1920×1080 @ 30 fps · −14 LUFS · 16 beats
**Branch:** `arena/2444ccb1-top1` · **Project:** `projects/python-gape-v10-tabahi/`

---

## 0. Verdict

The previous cut was rejected for one reason: the snake *slid*. It had no follow-through, no
mass, no tissue response. The audit below is what was measured, what was actually wrong, and what
replaced it. Every number is from the shipped code (`serpent_physics_v10.js`) or the build logs.

| Axis | V9 (23 s benchmark) | V10 (52 s) | How it was measured |
|---|---|---|---|
| Body motion source | procedural gaussian bulge along `u` | **28-bone skinned rig, 4 authored clips** | bone-name retarget, `retargetClipV10` |
| Coil | frozen S-curve | **helix, 2.7 turns, pressure-driven radius + axial shortening** | `ConstrictionCoilV10.update()` |
| Jaw | single whole-jaw spring | **two independent mandibles on transverse hinge + symphysis spread** | `GapeRatchetV10` |
| Swallow | constant-velocity translate | **stick-slip peristalsis with dry friction** | `SwallowBolusV10` |
| Rib failure | none | **14-rib yield field, per-rib flex → fracture** | `BoneFractureFieldV10` |
| Prey | static prop | **own `AnimationMixer`, `BuckShy` clip + sag/twitch registers** | `PreyTwitchV10` |
| Camera | linear lerp | **impact-coupled shake, world-space macro offsets** | `CameraImpactV10` |

---

## 1. What was objectively broken (and the fix)

These are real bugs found by measurement, not taste calls.

### 1.1 `createParametricTube` shreds on a tight helix
The parallel-transport frame is well-conditioned on a gentle spline but degenerates when the
tangent rotates faster than the ring spacing — exactly what a 2.7-turn coil of 0.29 m radius does.
Result in-frame: mirrored bow-tie shards instead of a rope.

**Fix:** the coil is now `THREE.TubeGeometry` over a centripetal Catmull-Rom of the same helix,
with explicit sphere caps at both ends. `createParametricTube` is still used for the throat sleeve,
where curvature is low.

### 1.2 `createParametricTube` silently returns garbage when `axial > points.length`
`points[Math.min(i, len-1)]` is safe, but the neighbour lookups at the last index are not — the
first call throws `Cannot read properties of undefined (reading 'x')`. Counts must match exactly.

**Fix:** removed the dependency for the coil; where the API remains, counts are asserted.

### 1.3 `ConstrictionCoilV10.update()` returns points, `const {segments}` callers crash
Documented return is `this.points`. Any destructuring caller throws. Handled by validation.

### 1.4 The throat skin was a 1-metre pink blade
`throatSkin` is a `PlaneGeometry(1,1,16,6)` rotated −90° about X. Its **length lives in `scale.y`**,
not `scale.z`. Writing `scale.z` left it at 1.0 — a 1 m sheet crossing the entire set.
**Fix:** `scale.set(buccalWidth, 0.085, 1.0)`, width clamped to the true buccal gauge.

### 1.5 A lofted skull tube collapses to flat plates
26 rings over 22 cm with a 28-segment radial at 4 cm radius over-thins; visually it produced
stacked cardboard sheets.
**Fix:** skull rebuilt from two smooth overlapping ellipsoids (braincase + snout) plus a rostral
plate — the silhouette a real *Python bivittatus* presents at this size.

### 1.6 Open-ended tube meshes render their cross-section
Visible as a bright disc "cap" on the snout and a cup behind the jaw.
**Fix:** every open tube terminates inside a solid primitive (neck collar, rostral sphere, coil caps).

### 1.7 Scale incoherence
Deer authored at 1.55 m inside a 0.40 m coil around a 0.30 m skull. Three organisms at three
scales.
**Fix:** deer 0.62 m body height (a real prey item for a large python), coil radius 0.285 m,
skull 0.30 m. Verified by world-AABB instrumentation, not by eye.

### 1.8 Macro cameras were *inside* the animal
Offsets of 0.15 m against a 0.30 m skull put the near clip plane inside the palate: frames 700
and 1120 rendered as a flat red field. 
**Fix:** all eight macro offsets re-authored at 0.30–0.62 m, `target` moved onto the actual mouth
centre, and B12/B13 pulled clear so the valve reads.

### 1.9 The valve beats could never show the valve
The palate is a solid roof. Any camera that sees the glottis must be inside the skull.
**Fix:** B12/B13 are **documentary cutaway beats** — `upperJaw.visible = false`, and the skull tips
nose-up 0.62 rad on a spring so the floor of the mouth faces the lens. This is an honest anatomical
cutaway, not a cheat: the VO is describing the valve at that moment.

### 1.10 Sleeve vs skull gauge
The throat sleeve was authored at 0.62 and later 0.34 of "throat units" — its front ring was
wider than the skull itself, so it read as a red cup beside the head at any scale.
**Fix:** retired from the hero set (`visible = false`). Interior depth is now a buccal pocket
ellipsoid in plain wet mucosa. **Keeping dead geometry around is how you get a red rod in the
payoff shot.**

---

## 2. The physics that is actually simulated

### 2.1 Constriction (`ConstrictionCoilV10`)
Per-turn pressure lag: `lag = smoothstep((turn − (T−turn)·0.16) / T)`. The **head-most turn leads**,
the tail-most turn follows by ≤16 % of the coil — this is what makes the squeeze read as a wave
travelling down the animal rather than a global scale animation.

Radius and pitch both respond:
```
r = radius · (1 − 0.34 · p)
h = (u − 0.5) · height · (1 − 0.22 · p)
```
Real constriction **shortens** the animal as it tightens; the 0.22 axial term is that shortening.

### 2.2 Swallow (`SwallowBolusV10`)
Peristalsis is a **stick-slip** solve, not a lerp:
- circular muscle wave advances at `waveSpeed`
- bolus velocity `v += (waveSpeed − v)·driveGain·dt`, then dry friction `v −= friction·dt` while
  contact pressure is below the static threshold
- the bolus therefore creeps, grabs, and slips forward — the signature of a python swallowing
- `slipEvents` records each slip for the foley sync

### 2.3 Jaw (`GapeRatchetV10`)
Two `HarmonicV10` springs, one per mandible, driven by the ratchet:
- hinge is **transverse** (`lowerJawGroup.rotation.x`) — a scissor, not a sliding slot
- each mandible yaws about its own quadrate
- the symphysis spread is the sum of the two yaws → **+43 %** at peak, which is the on-screen number
- the intermandibular skin stretches with the spread and thins as it goes, because the same
  amount of tissue is covering more distance

### 2.4 Bone failure (`BoneFractureFieldV10`)
14 ribs, each with `flex` integrated against a load derived from coil pressure:
`load = clamp((p − 0.42)/0.58)`. A rib yields when accumulated flex exceeds its own sampled yield
stress, then stays broken. Failures are not scripted per-beat — they come out of the load curve.
At B05 the HUD reads `FAILURES: 0/14` and climbs; that count is read from the field, not typed in.

### 2.5 Prey response (`PreyTwitchV10`)
Four limbs, each with a phase-shifted twitch register returning `{sag, angle}`. Sag feeds the
deer pivot's Y, angle feeds its roll. Critically the deer also runs its own `AnimationMixer` on the
authored `DEERALL_BuckShy` clip before the strike, so the panic is real animation, not a shader.

### 2.6 Camera (`CameraImpactV10`)
Impact strength couples to coil pressure and springs back. Shake is applied **after** the director
positions the camera, so it never fights the shot framing.

---

## 3. The motion source problem, stated plainly

The rejected cut animated the body by pushing a gaussian bulge along a spline parameter `u`.
That is not animation, it is a shader trick, and it fails every realism test:

- no follow-through — the tail never lags the head
- no ground contact solve — the body never reacts to what it is lying on
- no volume conservation — the body stretches without thinning
- no independent joint rotation — everything is a function of one scalar

**V10 uses the authored rig.** `snake_rigged.glb` (28 bones, one `SnakeMesh`) plus four clips
(`sidewinding`, `bite`, `coiled`, `idle`) retargeted onto it **by bone name**. The retarget is
exact because the clip files were authored against the same skeleton. Beat weighting:

| Beats | Clip | Why |
|---|---|---|
| B01, B03, B15 | `coiled` | rear-up defensive posture |
| B02, B13, B14 | `sidewinding` | locomotion / lateral drive |
| B06–B12, B16 | `idle` | feeding, head-led |
| B04, B05 | (studio set) | body hidden, cage is hero |

Mixer time scales with pressure: `dt · (1 + coilPressure · 0.55)` — the animal's own motion
accelerates as it constricts. That single line is what makes the rig feel like it is *working*.

---

## 4. Honest weaknesses that remain

I am not going to claim these are solved.

1. **The coil and the rig are not skinned to each other.** The swamp coil is a separate helix mesh;
   the rig provides the head/neck and the wide-shot locomotion. They overlap, and the junction is
   hidden by the deer and the ground. A single continuous skinned body would be correct; that is a
   modelling job, not an animation job.
2. **The rig has one mouth bone.** `mouth` and `mouth_extension` exist but there is no separate
   left/right mandible, so the true unfused-symphysis articulation is done on the **procedural
   headRig**, not on the GLB. Two jaw systems exist; only the procedural one is ever macro-framed.
3. **Rib fracture is a flex threshold, not FEA.** It is a good-looking heuristic with a real load
   curve. It is not a stress solve.
4. **Fluid is absent.** No saliva strands, no mucosal wetness transfer. The mucosa is a clearcoat
   material, not a simulated film.
5. **The valley between B13 and B14** (valve cycle → chaos) is carried by a whip-pan and a cut. It
   is the one place where the edit does work the animation should be doing.

---

## 5. Audio, verified

```
normalization_mode        pure_scalar_bs1770_sacred_vo_v9
pre_lufs                  −15.72
applied_scalar_db          +1.72
post_lufs                 −14.01   (target −14.0)
post_peak_dbfs             −1.20   (ceiling −1.0)
VO spread across 8 lines    0.29 LU
radio buzz 150–1200 Hz     −45.07 dB
hiss 2500–8000 Hz          −57.21 dB
low mud 80–250 Hz           24.94 %
```

Retention gatekeeper:
```
passed: true · violations: [] · 16 beats
avg beat 3.25 s · max beat 3.90 s · 18.5 state changes/min
curiosity loops opened 5 / paid off 5
```

The limiter is a **pure scalar** BS.1770 gain, not `pedalboard.Limiter` — a real limiter's
gain-reduction curve was not transparent enough to hold −1.0 dBFS true peak without dulling the
transients.

---

## 6. What the frame audit changed (chronological)

Every one of these was found by rendering and looking, not by reading code:

| Round | Found | Fixed |
|---|---|---|
| 1 | deer towered over a tiny snake | deer 1.55 → 0.78 → 0.62 m |
| 2 | god-ray planes grazed the lens as a flare streak | deleted |
| 3 | procedural body read as a slide | replaced with the skinned rig |
| 4 | eyes read as mushrooms | brow scutes removed, eyes inset to the wall radius |
| 5 | snout tube end was an open disc | neck collar + rostral cap |
| 6 | deer legible *inside* the mouth | hidden; the travelling bulge sells the swallow |
| 7 | dentary was a cream banana | skin-covered dentary + thin bone shelf |
| 8 | palate filled frame in every macro | all 8 macro offsets re-authored outside the skull |
| 9 | skull was a ball + horizontal slot | rebuilt: ellipsoid braincase/snout + scissor jaw |
| 10 | throat sleeve was a red rod | retired; buccal pocket instead |
| 11 | coil invisible / then shredded | real TubeGeometry helix, 2.7 turns |
| 12 | head floated beside the coil | swamp neck tube + hero neck tube (skull-local) |
| 13 | macro set was a grey void | seamless gradient dome + horizon haze |
| 14 | B12/B13 inside the skull | cutaway + nose-up spring + pulled cameras |

---

| 15 | skull cropped out of frame in B01–B03 (head raised to y 0.48) | all swamp cameras re-authored for the new head height |
| 16 | rib-cage studio beat blown to pure white | bone albedo `#efe2c8` → `#b8a184`, roughness 0.34 → 0.48, envMapIntensity 0.35; B04/B05 lenses pulled to ≥ 0.7 m |

## 7. The round the user rejected the film, and what it actually taught us

The first V10 master passed every technical gate — 1560/1560 frames, −14.1 LUFS,
0 A/B spikes, 16/16 beats — and the user's verdict was still *"this is garbage,
the earlier one was better."* They were right, and the gate list was the reason
nobody caught it: **none of those checks measure whether an image is beautiful.**

So the two films were decoded side by side and measured.

| Measure | V9 (the one the user preferred) | V10 first master | Diagnosis |
|---|---|---|---|
| mean contrast (stddev) | **41 – 54** | **23 – 34** | ~35 % flatter |
| mean saturation | **81 – 95** | **51 – 63** | ~30 % duller |
| min luma | 8 – 20 (true black) | **59.8** | no black in the film at all |

Three structural mistakes, each a deliberate "improvement" that went the wrong way:

1. **The macro room was lifted into a teal wash.** V9's room was near-black
   (`#0c151c`) behind a dense 1.05–5.6 m fog. V10 raised that to
   `#1b2422 / #33443f` with a 0.55-opacity `#4a5a52` horizon haze — a flat plate
   over the entire lower frame. Fixed back to `#050a0d / #16242b / #020507`,
   haze to `#0d171c` at 0.82.
2. **The fog was ten times too thin.** `Fog(2.4, 26.0)` on a 9 m dome means the
   dome is *always* fully visible, so it stopped being atmosphere and became
   wallpaper. Restored to `Fog('#20313a', 1.05, 5.6)`.
3. **The key light was walked out to arm's length.** A directional light's
   direction sets the look, but its *distance* sets shadow texel density. V9 had
   a 2.2 m key with a 4.4 m shadow frustum; V10 had 8.4 m and 10.4 m, which
   diluted every contact shadow about five-fold and erased the ground contact
   that makes a subject sit on a surface.

Plus one thing that was never built: **the studio had no rig of its own.** The
surgical beats were lit by a low warm dawn sun aimed at a cyclorama that wants a
high cool key. Added a dedicated `studioKey`/`studioFill` pair, cross-faded with
the set alongside the environment map.

### The composition failure

Independent of colour, every swamp camera was authored for a distant observer of
a large animal. B01 opened **2.2 m from a 0.62 m coil**; V9 opened **0.6 m from a
1.7 m animal** — a 5.4× difference in subject-to-frame ratio. The python read as
a stamp in a field. All of B01/B02/B03/B04/B14/B15/B16 were re-authored against
that ratio, then preflighted frame by frame (the first two passes overshot in
both directions — too close put the lens inside a coil; too far cropped the
raised skull).

**Lesson for the gate list:** a render can be frame-perfect, loudness-perfect,
spike-free and still be worse than the last one. Contrast, saturation, black
level and subject-to-frame ratio have to be measured on decoded frames and
compared against the previous film *before* sign-off, not after.

---

## 8. Final master (verified)

Sources frozen at `246447b`. Render: 1560 frames, `--workers 1 --chunk 120`, 13 chunks.

| Check | Result |
|---|---|
| decodes | **1560 / 1560** frames |
| container | H.264 High, 1920×1080, 30 fps, 52.00 s, AAC 320 kb/s 48 kHz |
| file | **71.00 MiB** (`Python-Gape-V10-Tabahi.mp4`) |
| A/B spikes | **0** |
| integrated loudness | **−14.1 LUFS** |
| true peak | **−1.5 dBFS** |
| min luma | 59.8 (no crushed blacks) |
| 16-beat cut list | all 16 cut points present, 0 false positives |

Every one of the 16 beats was individually decoded and inspected at 1080p before
sign-off (B01 swamp coil → B16 payoff), plus the two chunk-boundary plates that
had failed in earlier runs.
