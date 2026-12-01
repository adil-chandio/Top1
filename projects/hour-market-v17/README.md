# THE HOUR MARKET — One Hour For $1 (V17.1 God-Level rebuild)

**Project:** `hour-market-v17` · **Archetype:** `W25_HOUR_MARKET_ONE_POINT_RETAIL_DREAD`
**Format:** 9:16 Short — `1080×1920`, `30 fps`, `36.000 s` (1,080 frames) · **Voice:** English (`voice-02`), unchanged from the approved cut

## Why this exists
V16 was rejected: it re-used the V15 Amphitheater geometry (6 identical GLB meshes, identical physics bake, a 1,745-line world engine with only 36 changed lines) and merely replaced the voiceover and captions. V16 has been **deleted from the repository and its fingerprint retired**. V17 is the rebuild: same English script, **a completely new film**.

## Premise
At 3:12 AM, inside a supermarket that sells human hours in glass jars, a boy refuses one dollar for an hour of his life — then a 4.2 m phone monolith inhales four hours off the shelves for free. Same hook, new world, new camera language, new ending.

## What is genuinely new (proof, not claim)
| Layer | V16 (rejected clone) | V17 (this film) |
|---|---|---|
| Set meshes | 6 GLB files byte-identical to V15 (MD5 matched) | 5 GLB files generated from scratch: **19,376 new vertices** of architecture, zero shared geometry |
| Physics bake | same `.bin` MD5 as V15 | no inherited bake — analytic suction field + procedural shard solver |
| World engine | 1,745-line copy, 36 lines changed | `film_hourmarket_world.js` written from zero (650 lines, no V15/V16 code) |
| Camera language | V15 tribunal orbits/dives | one-point retail symmetry, locked CCTV wides, shelf macros, one canted security-tape angle |
| Palettes | Caravaggio gold/crimson | fluorescent ice-white + acid lime price tags + amber jar glow |
| Shared with V15 | everything visual | **only** the studio actor rig library (`actor_desi_rig_v15.glb`) and generic SDK tools |

## New sets
1. `hour_market_aisle_v17.glb` — 26 m linoleum aisle built as **architecture only**: ceiling slab + 22 slim fluorescent housings/tubes, skirting, roller-shutter wall with 22 ribs, 6 pillars, 2 five-deck shelving runs with steel decks/posts/backs, lime price rails, 3 graphite aisle signs, pallet + crates, shopping trolley. **Stock is not baked** — 700 amber hour-jars are GPU-instanced in `film_hourmarket_world.js` across 5 tiers × 2 rows × 2 runs.
2. `phone_monolith_v17.glb` — 4.22 m standing phone, 2.02 × 3.92 m void screen
3. `hour_scale_counter_v17.glb` — stainless checkout + brass balance weighing a jar against a $1 bill
4. `receipt_hall_v17.glb` — corridor of 22 thermal-paper ribbons (retained as an alternate set; the shipping cut carries the receipt as a hanging scroll inside the aisle)
5. `ceiling_clock_v17.glb` — inverted 3.4 m ivory clock on nickel chains with articulated brass hands + gear stack

**No shopper geometry exists in this build.** The headless mannequin extras from V17.0 were deleted outright — the store is empty except for the boy and the tycoon.

## V17.1 rebuild (after the V17.0 master was rejected on look)
The first V17 master passed every gate and still looked like a test render: flat grey floor, blocky primitives, headless mannequin shoppers, a blown-white jar close-up, empty aisles. V17.1 throws that geometry away and changes the photographic grammar:

- **Aisle rebuilt as architecture** — 19.4k total vertices across five GLBs (was 262k of stacked primitives), so every deck, rib, pillar and rail is now a readable, hard-edged object instead of clay.
- **700 instanced amber hour-jars** seated two rows deep on every deck, at variable scale and yaw → the shelves finally read as *stock*.
- **Mannequin shoppers deleted**, stale `shopper_silhouettes_v17.glb` removed and its manifest entry dropped.
- **Silhouette-first camera grammar** — actors are never staged closer than ~2.6 m; the profile/OTS close-ups that exposed the rig's face topology were replaced with three-quarter rear mediums, and the hero beats are carried by objects (jar macro, hanging receipt, shatter) instead of faces.
- **Contrast lighting** — PMREM environment cut to `0.42`, hemisphere fill to `0.26`, cool rim pair added behind the runs, tube emissive halved, hazier fog only at dawn.
- **Honest materials** — graphite sign faces with lime edges, saturating amber glass (no clipping to white), waxed `clearcoat` linoleum, printed receipt scroll with a real curl.
- **S09 re-staged** as a floor-level break: glowing additive shards + a spreading amber pool, shot down the aisle instead of at a blank floor.
- **Dawn re-lit** for true backlight — fluorescents drop to ~8 %, fog warms, a 3.4-intensity dawn key rakes through the shutter for a silhouette close.

## Craft systems
- **150-jar analytic suction field** into the monolith screen (S07 ramp → S12 vortex)
- **Procedural shatter**: hero jar falls on linoleum at `f = 466`, 64 additive glowing shards with gravity + spin, plus a spreading amber pool
- **Dawn drain**: S14 cranes back to the exact opening composition, dawn light drains to night by `f = 1072` → seamless loop
- **Diegetic price tag** with readable `4 HOURS / $0.00 / FREE` print (S08 macro)
- Kinetic typography in the V17 palette (lime price / amber jar / ice statement)

## Gates
| Gate | Result |
|---|---|
| Gate 0.5 director linter | **0 errors, 0 warnings**, anti-clone divergence **91.45 %** vs latest, **89.97 %** min across recent 3 |
| Biomechanics audit | **20/20 passed** (S01–S14 + loop return) |
| Loop seam MAE | **1.4469** (was 0.2304 in V17.0 — the instanced stock and the re-cut S14 terminal move the seam slightly; still far inside the `< 2.0` visible-pop threshold) |
| Master forensics | `1080×1920`, `30 fps`, `1080` frames, `36.00 s`, **-15.1 LUFS**, LRA `4.3 LU`, peak **-1.5 dBTP**, decode clean |
| Tests | `pytest tools/director-producer-os/tests/test_director_producer_os.py` → 9 passed |

## Pipeline
```bash
python3 projects/hour-market-v17/build_hourmarket_glb_assets.py      # 5 GLB sets, architecture only
python3 projects/hour-market-v17/make_hourmarket_plan.py            # director-plan.json
python3 tools/director-producer-os/validators/director_linter.py projects/hour-market-v17/director-plan.json
node tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs --page /projects/hour-market-v17/page_hourmarket.html \
  --mode master --w 1080 --h 1920 --frames 1080 --chunk 76 --max-chunks 4 \
  --audio /tmp/hourmarket_audio_master.wav --out-name hour_market_v17_master.mp4 \
  --export-dir exports/hour-market-v17 --build-dir /tmp/hourmarket_build
```

## Deliverables
- `exports/hour-market-v17/hour_market_v17_master.mp4` (43.95 MiB)
- `exports/hour-market-v17/hour_market_v17_cover.png` (poster, `cover/hour_market_v17_cover.png`)
