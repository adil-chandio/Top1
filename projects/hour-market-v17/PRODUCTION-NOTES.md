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
   - `python3 projects/hour-market-v17/build_hourmarket_glb_assets.py` prints **261,971 generated vertices** across 6 files whose names and hashes match nothing in V15/V16;
   - `film_hourmarket_world.js` contains no V15/V16 identifiers (`AMPH_`, `Amphitheater`, `Billionaire`, `_v15`, `_v16`) — check with `grep -riE "amph|billionaire|_v1[56]" projects/hour-market-v17/*.js`;
   - the camera grammar is one-point retail symmetry rather than tribunal orbits.

## Deliberate reuse (declared)
- `actor_desi_rig_v15.glb` — the studio's shared actor rig library (humans are not procedurally generated).
- Generic SDK tooling: camera rig evaluator, post-FX composer, HUD compositor, IK/audit, curl-noise and steam fields, kinetic typography and poster cover renderers.
- The approved English voiceover master (`voice-02`), because the script was explicitly kept.

Nothing else is shared with V15/V16.
