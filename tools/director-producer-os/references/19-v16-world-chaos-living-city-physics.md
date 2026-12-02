# V16 WORLD CHAOS — Living City Physics (Buildings / Roads / Everything Moves)

> **WORLD ZINDA HAI.** Static set khatam. Har building, road, gaadi, kagaz, saans — physics pe.

## 1. Three.js-Skills 26-Skill City Kit (wolffe/three.js-skills)
- **Hard Road heritage:** 226km Alaskan snow-blizzard road — rain/snow particles, day→night sky, wet road reflection [three.js-skills].
- **Building kit:** `building-kit` — PBR brick/concrete/glass, `DRACO` compressed, `InstancedMesh` for windows — 15-25 clones + hero building contrast.
- **Road + ocean:** `road-shader` wet asphalt + puddle SSR, `ocean-water` Gerstner waves — momentum feel.
- **Character-kit + jolt-driving:** Capsule character + car with suspension spring `stiffness=1800, damping=120` — road pe jhatka real.

## 2. Realistic Controller + Rapier Physics
- **realistic-character-controller:** `Rapier` rigidBody `Capsule(height=1.8, radius=0.35)`, `walk=1.4m/s, run=5.2m/s, crouch=0.9m/s` [RealAbdurRehman].
- **Octree collision:** City octree `WorldOctree.fromGraphNode(scene)` — wall, stair, road mesh sab collide — camera + character kabhi glitch nahi.
- **Ragdoll death:** `ragdoll-physics` — 14 bones `RevoluteJoint`, gravity -9.81, limp on cage shatter — visceral tabahi.

## 3. PBR Environment — Premium Top-Notch Quality
- **Buildings:** `makeGodV2Material` — `rgba16f HDR + gtao + sheen + clearcoat` — facade cavity AO via COLOR_0, window emissive at night.
- **Roads:** Shader `uWetness 0→1` act-wise — Act1 dry, Act2 rain puddle, Act3 flood — story = weather.
- **Props:** `InstancedMesh` papers, chairs, bills — har ek `cannon-es` body `mass 0.05→2kg, linearDamping 0.3` — girne pe bounce, slide.

## 4. Living vs Non-Living Motion — Har Cheez Hilti Hai
- **Living:** Character `breathingWave 0.42Hz (amplitude 0.015), blink every 3.2s, weightShift 0.8Hz` + hair/cloth `secondaryAction` [Disney 12].
- **Non-living:** Paper `windForce (0.5,0.1,0.3) + flutter 12Hz`, car `engineVibration 22Hz`, building `window flicker 0.3Hz` — city saans le.
- **Crowd clones vs hero:** Clones `2.0s robotic loop, no secondary`, hero `fluid spring + anticipation` — divergence 98% visual.

## 5. Momentum & Secondary Chaos
- **240Hz cannon-es:** Sub-frame `world.step(1/240)` — Bullet-Time debris, bills air me hang, slow-mo 0.15x.
- **Spring physics:** Iman Gadzhi 2nd-order — `mass-spring-damper` on every transform — jolt pe overshoot + settle — premium feel.
- **Fog-in-fog + god rays:** WebGPU `Baked Voxel GI + volumetric spotlight` — road pe dust motes, building ke beech light beams.

**Benchmark:** `Octree collisions 0 violations, Rapier bodies >=10, wet road present, living breathing present, ragdoll ready`.

**Sources:** wolffe/three.js-skills 26 skills Hard Road; nazmul-rdo three.js building+playground; RealAbdurRehman realistic-character-controller Rapier; higherpass cannon-es DRACO Soldier.glb.
