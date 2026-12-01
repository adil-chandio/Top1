# V17 production notes — the V16 failure and what changed

## What went wrong in V16
`billionaire-question-v16` was shipped as a "new film". It was not:

- its 6 `.glb` meshes had **the same MD5 hashes** as the V15 Amphitheater meshes (only filenames changed: `amphitheater_coliseum_v15.glb` → `penthouse_desk_v16.glb`);
- its physics bake was **byte-identical** to V15 (`7b47bbf38e…`);
- `film_billionaire_world.js` was 1,745 lines with **36 changed lines** (filenames, `TOTAL_FRAMES`, function name);
- `film_billionaire.js` was V15's director with new typography and shot timings.

Net effect: the V15 picture with a new voiceover and English captions. That is a re-skin, not a production.

## What was done about it
1. V16 files and its fingerprint were removed from the repo; its Drive deliverables were trashed.
2. V17 was built from zero: six new mesh generators, a new world engine, a new director/camera package, a new page, a new archetype (`W25`).
3. Newness is verifiable, not claimed:
   - `python3 projects/hour-market-v17/build_hourmarket_glb_assets.py` prints **19,376 generated vertices** across 5 files whose names and hashes match nothing in V15/V16;
   - `film_hourmarket_world.js` contains no V15/V16 identifiers (`AMPH_`, `Amphitheater`, `Billionaire`, `_v15`, `_v16`) — check with `grep -riE "amph|billionaire|_v1[56]" projects/hour-market-v17/*.js`;
   - the camera grammar is one-point retail symmetry rather than tribunal orbits.

## Deliberate reuse (declared)
- `actor_desi_rig_v15.glb` — the studio's shared actor rig library (humans are not procedurally generated).
- Generic SDK tooling: camera rig evaluator, post-FX composer, HUD compositor, IK/audit, curl-noise and steam fields, kinetic typography and poster cover renderers.
- The approved English voiceover master (`voice-02`), because the script was explicitly kept.

Nothing else is shared with V15/V16.

## V17.0 → V17.1: the look rejection
The V17.0 master passed Gate 0.5 (0 errors), the biomechanics audit (20/20) and the loudness gate (−15.2 LUFS), and the user still rejected it — correctly. Passing gates is not the bar; the picture is.

What was actually wrong, frame by frame:

| Symptom | Cause | Fix |
|---|---|---|
| Flat grey floor, no texture read | floor `roughness 0.44 / clearcoat 0.22`, PMREM env at full strength washing every shadow | `environmentIntensity 0.42`, `roughness 0.34 / clearcoat 0.62`, hemisphere fill cut to `0.26` |
| Shelves looked empty and clay-like | 262k vertices of baked stacked primitives, no readable stock | aisle rebuilt as architecture (19.4k verts), 700 GPU-instanced jars two rows deep per deck |
| White blobs where jars were | `MeshPhysicalMaterial` white shell + emissive amber over it | saturating amber glass, emissive `0.42`, no clipping to white |
| Headless mannequin shoppers | `build_shoppers()`/`shopper_silhouettes_v17.glb` | deleted — geometry, group, activation logic, manifest entry and audit rows all removed |
| Blown jar close-up in S03/S05 | camera 0.4–0.6 m from an emissive object 0.3 m tall | S05 re-staged as a shelf beauty macro at 1.5 m with a dark card behind it |
| Faces read as PS2 | profile/OTS close-ups at 1.0–1.5 m on a shared low-poly rig | camera grammar re-cut: no actor closer than ~2.6 m, three-quarter rear mediums, objects carry the hero beats |
| Shatter looked like paper confetti | white `MeshPhysicalMaterial` shards on a pale floor | additive glowing amber shards, floor-level camera, spreading amber pool |
| Dawn looked grey | fluorescents at 92 % and env fill during the dawn beat | dawn drops fluorescents to ~8 %, warms the fog, adds a 3.4-intensity backlight for silhouette |

Rule adopted from here: **no master ships until frames have been pulled and looked at.**

