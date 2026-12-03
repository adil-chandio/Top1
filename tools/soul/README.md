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
| `monarch-soul-mix.wav` | 48 kHz stereo master, `-14.2 LUFS` target, `<= -1.0 dBTP` guard |
| `monarch-soul-package.json` | beats + camera plan + full SFX cue sheet + master stats |
| `monarch-soul-report.md` | human-readable production report |

Same inputs → byte-identical outputs (determinism is enforced by tests). Different
seeds → fully different packages (anti-clone).

## Modules

| Module | Role |
| --- | --- |
| `sfx-engine.mjs` | 25-type layered SFX library (SUB + BODY + TEXTURE + AIR + TAIL synthesis), pan automation (`l2r`/`r2l`/`orbit`), distance model, Haas width, music beds (5 styles), `55 ms` look-ahead sidechain ducking, Villeneuve vacuum windows, 3:1 bus glue, loudness normalize, WAV writer. |
| `retention-engine.mjs` | Beat planner: `<= 1.8 s` cold-open break, `<= 2.5 s` escalation cadence, open loop, `0.18 s` vacuum before payoff, retention-curve simulation + 0-100 score + diagnostics. |
| `camera-engine.mjs` | Movement vocabulary with anti-repetition rotation, `easeOutBack` (0.24 spring overshoot), `snapGlide`, whip-pan only on interrupts, static-held freeze through the vacuum, single dolly-zoom for the paradox beat, focal map for `lensMmToThreeFovY`. |
| `sound-designer.mjs` | The missing brain: composes the full cue sheet from the beat timeline automatically — hook stinger + sub-drop, whoosh on every cut, micro-dopamine ticks on the 1.0 s grid, riser into the payoff, braam + impact + shatter at the reveal, ambience beds per style. |
| `monarch.mjs` | Conductor + CLI. Runs the whole chain and writes the package. Throws loudly if any doctrine gate fails. |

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
- `sound.cues[]` → the Python kernels (`audio_eargasm_v7.py`, `audio_singularity_v14.py`) can re-render any cue type with heavier DSP; type names map directly:

  | Node cue | Python kernel family |
  | --- | --- |
  | `whoosh` | `synth_strouhal_whoosh` / `hyper_speed_ramp_whoosh` |
  | `braam` | `cinematic_sub_braam_horn` |
  | `glass-shatter` | `crystalline_shatter_burst` |
  | `impact-hard` | `synth_clean_sub_impact` |
  | `heartbeat` | `neural_heartbeat_thump` |
  | `snap` | `tactile_paper_dossier_snap` |
  | `riser` | `shepard_riser` |
  | `silence` | `synth_shepard_suction_into_vacuum` (window) |
  | ducking | `lookahead_sidechain_duck` |
  | mastering | `build_and_verify_eargasm_master` |

- Next step after a package: author `projects/<slug>/director-plan.json` and run
  `python3 tools/director-producer-os/validators/director_linter.py` (Gate 0.5).

## Honest scope

This is a **sound-design, retention and camera conductor** — it produces the
audio master and the production plan. It does not render video by itself; the
Three.js compositors and render harnesses remain the BODY's job. All statuses in
the report are real measurements from the rendered WAV, never fabricated.
