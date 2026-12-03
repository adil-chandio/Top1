# Monarch SOUL — Autonomous Director Conductor

> BODY vs SOUL: the repo's BODY is the V6 IMAX SDK, the director-producer-os
> brain, the Python eargasm DSP organs, and the render harnesses. The SOUL is
> what makes it alive: a zero-dependency conductor that turns **any topic** into a
> complete, deterministic, autonomous pre-production package — beats, camera,
> sound design, and a loudness-normalized stereo master — with no human in the loop.

## One command

```sh
node tools/soul/monarch.mjs "Metal ka chamach zyada thanda kyun lagta hai?" \
     --duration 30 --style mechanical --seed 42
```

Writes to `.cache/monarch-soul/<slug>-<seed>/`:

| File | Contents |
| --- | --- |
| `monarch-soul-mix.wav` | 48 kHz stereo Node draft/reference master, `-14.2 LUFS` target, `<= -1.0 dBTP` guard |
| `monarch-soul-package.json` | beats + camera plan + full SFX cue sheet + cue defaults + master stats + BODY seams |
| `monarch-soul-report.md` | human-readable production report |
| `monarch-body-mix.wav` | **with `--body`**: the same cue sheet re-rendered on the BODY Python eargasm kernels, mastered by `build_and_verify_eargasm_master` |
| `monarch-body-render.json` | **with `--body`**: kernel usage + measured integrated LUFS / true peak / RMS / vacuum / hiss-floor |

Same inputs → byte-identical outputs (determinism is enforced by tests). Different
seeds → fully different packages (anti-clone).

## Modules

| Module | Role |
| --- | --- |
| `sfx-engine.mjs` | 25-type layered SFX library (SUB + BODY + TEXTURE + AIR + TAIL synthesis), pan automation (`l2r`/`r2l`/`orbit`), distance model, Haas width, music beds (5 styles), `55 ms` look-ahead sidechain ducking, Villeneuve vacuum windows, 3:1 bus glue, loudness normalize, WAV writer. |
| `retention-engine.mjs` | Beat planner: `<= 1.8 s` cold-open break, `<= 2.5 s` escalation cadence, open loop, `0.18 s` vacuum before payoff, retention-curve simulation + 0-100 score + diagnostics. |
| `camera-engine.mjs` | Movement vocabulary with anti-repetition rotation, `easeOutBack` (0.24 spring overshoot), `snapGlide`, whip-pan only on interrupts, static-held freeze through the vacuum, single dolly-zoom for the paradox beat, focal map for `lensMmToThreeFovY`. |
| `sound-designer.mjs` | The missing brain: composes the full cue sheet from the beat timeline automatically — hook stinger + sub-drop, whoosh on every cut, micro-dopamine ticks on the 1.0 s grid, riser into the payoff, braam + impact + shatter at the reveal, ambience beds per style. |
| `monarch.mjs` | Conductor + CLI. Runs the whole chain and writes the package. `--body` also renders the cue sheet on the BODY kernels. Throws loudly if any doctrine gate fails. |
| `body-kernel-map.json` | Single source of truth: all 25 cue types -> BODY Python kernel + bus, plus the silence/ducking/mastering seams. |
| `body_renderer.py` | Heavy-DSP renderer: places mapped kernels on the 48 kHz timeline, honors pan/width/distance, carves the vacuum, masters via `build_and_verify_eargasm_master`, then independently measures LUFS/true peak. |
| `body-render.mjs` | Zero-dependency Node bridge + CLI for the Python renderer. Never fabricates success: missing runtime or failed targets throw with real stderr. |
| `bootstrap_body_runtime.sh` | Installs numpy/scipy/soundfile/imageio-ffmpeg into `/tmp/py` (workspace stays lean). |

## Doctrine encoded (from `tools/director-producer-os/references/10` + `11`)

- Scroll-paralysis break inside `1.8 s` (V13 law)
- Visual escalation cadence `2.5 s` (V13 law)
- `1.0 s` micro-dopamine tick grid (V14 Titan clock)
- Villeneuve vacuum `0.18 s` before the payoff (SKILL.md step 4)
- Cut on impact, whip-pan on pattern interrupts (Murch / Zack D.)
- `-14.2 LUFS`, `<= -1.0 dBTP`, `55 ms` look-ahead ducking (V7 eargasm law)

## Integration seams with the BODY

The package JSON is designed to feed the existing pipeline without rework:

- `camera.shots[].focalMm` → `lensMmToThreeFovY` (`tools/monarch-v6-imax-sdk/core/director_optics_sdk.js`)
- `sound.cues[]` → the Python kernels (`audio_eargasm_v7.py`, `audio_singularity_v14.py`) re-render every cue type with heavier DSP via `tools/soul/body-kernel-map.json`. Run it with:

  ```sh
  node tools/soul/monarch.mjs "<topic>" --duration 30 --style mechanical --seed 42 --body
  # or, on an existing package:
  node tools/soul/body-render.mjs .cache/monarch-soul/<slug>-<seed>/monarch-soul-package.json
  ```

  Type names map directly:

  | Node cue | Python kernel family |
  | --- | --- |
  | `whoosh` | `synth_strouhal_whoosh` / `hyper_speed_ramp_whoosh` |
  | `braam` | `cinematic_sub_braam_horn` |
  | `glass-shatter` | `crystalline_shatter_burst` |
  | `impact-hard` | `synth_clean_sub_impact` |
  | `heartbeat` | `neural_heartbeat_thump` |
  | `snap` | `tactile_paper_dossier_snap` |
  | `riser` | `shepard_riser` |
  | `silence` | `apply_vacuum_window` (Villeneuve window) |
  | ducking | `lookahead_sidechain_duck` |
  | mastering | `build_and_verify_eargasm_master` |

  The BODY printmaster runs first (`build_and_verify_eargasm_master`), then a
  dynamic delivery pass (`loudnorm I=-14.2 TP=-1.2`) lands integrated loudness on
  target while keeping true peak under the `-1.0 dBTP` law; the vacuum is
  re-verified as digital silence on the final file.

  `shepard_riser` and `lookahead_sidechain_duck` are real kernels in
  `audio_eargasm_v7.py` (the names were documented before the functions existed;
the SOUL-BODY integration made them real). The full 25-type mapping lives in
  `body-kernel-map.json` and is enforced by `test/soul-body-integration.test.js`.

- Next step after a package: author `projects/<slug>/director-plan.json` and run
  `python3 tools/director-producer-os/validators/director_linter.py` (Gate 0.5).

## Phase 2 — visual pipeline (camera plan -> real frames)

```sh
# Manifest only (fast, no browser):
node tools/soul/visual-pipeline.mjs <project>/monarch-soul-package.json

# Shot stills + QA contact sheet through the BODY renderer:
node tools/soul/render-visual.mjs <project>/monarch-soul-package.json --mode preflight

# Full frame render + BODY master mux -> MP4:
node tools/soul/render-visual.mjs <project>/monarch-soul-package.json --mode full --width 540 --height 960
```

- `visual-pipeline.mjs` maps every `camera.shots[].focalMm` through
  `lensMmToThreeFovY` (`integration.cameraOptics`), makes the shot timeline
  frame-contiguous, and adds the `2.5 s` visual-upgrade grid + narrative beat
  marks. It writes `monarch-render-manifest.json` and consumes
  `integration.renderManifest` / `integration.visualPage`.
- `visual/page.html` + `visual/soul-scene.js` are a deterministic Three.js
  studio (parametric lofted metal + wood spoons, thermal rings, dust, volumetric
  blade, shockwave, IMAX ACES optics, cadence HUD). Every frame is a pure
  function of `(manifest, frame)`.
- `render-visual.mjs` drives `tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs`
  and writes `monarch-render-beats.json`, `monarch-visual-<mode>.json`, shot
  PNGs + contact sheet (preflight) or `monarch-soul-visual.mp4` (full).

Verified artifact (30 s, `mechanical`, seed 42): 13 shots, 900 frames, 25
cadence marks; `monarch-soul-visual.mp4` = H.264 540x960 30 fps + AAC 48 kHz
stereo, 30.0 s, post-AAC true peak `-2.9 dBTP`.

## Phase 3 — full autonomous director (topic -> final cut)

```sh
node tools/soul/director.mjs "Metal ka chamach zyada thanda kyun lagta hai?" \
     --duration 12 --style mechanical --seed 42 --width 540 --height 960
```

`director.mjs` chains the whole studio with no human in the loop:
retention beats -> automatic sound design -> camera plan -> Node draft ->
BODY eargasm kernel master -> frame-accurate manifest -> Three.js render ->
BODY-master mux -> `monarch-final-package.json` + `monarch-final-report.md`.
Use `--no-render` for a fast plan/BODY pass or `--no-body` to keep the Node
draft mix. Any gate failure throws with the real error.

Verified end-to-end artifact (12 s, `mechanical`, seed 42, 540x960): retention
76/100, 29 cues, 9 shots / 360 frames / 14 cadence marks, BODY master
`-14.45 LUFS / -1.2 dBTP / -240 dBFS vacuum`, final MP4 H.264 + AAC 48 kHz,
12.0 s, post-AAC `-14.80 LUFS / -2.96 dBTP`.

## Honest scope

This is a **sound-design, retention and camera conductor** — it produces the
audio master (Node draft + BODY-kernel render) and the production plan. It does
not render video by itself; the Three.js compositors and render harnesses remain
the BODY's job. All statuses in the report are real measurements from the
rendered WAV, never fabricated.

## Tests

```sh
node --test test/soul.test.js test/soul-body-integration.test.js
```

61 tests: 49 SOUL engine/conductor tests (including the gapless-resolution
regression) + 6 BODY integration tests (mapping coverage, kernel existence,
byte-deterministic 48 kHz render, LUFS/true-peak targets, bad-cue rejection) +
6 visual-pipeline tests (optics mapping, contiguous frames, cadence grid,
camera doctrine, page protocol) + 3 autonomous-director tests (full chain,
deterministic final package, loud rejection). Total: 64 tests.
