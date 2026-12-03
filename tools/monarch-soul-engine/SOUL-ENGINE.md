# MONARCH SOUL ENGINE V1 — the executable brain

**Status:** planning engine (deterministic, gate-checked, stdlib-only). This is the
"soul" layer: it DECIDES. Rendering stays with `tools/monarch-v6-imax-sdk/`,
governance stays with `tools/extinct-studio/` + `tools/director-producer-os/`.

## The gap this closes (khol kar)

Until now the director's intelligence lived as **prose** (AGENTS.md, SKILL.md,
references 07-11, PLAYBOOK V3). Every film required an agent chat to re-read
all of it and hand-orchestrate the gates. That is why the studio was never
*autonomous*. Separately, the repo owned three superb audio *synthesis*
libraries (`audio_eargasm_v7`, `audio_spatial_v12`, `audio_singularity_v14`)
but **no audio *designer*** — nothing decided which sound plays at which
second, in which layer, at which level. Sound design existed as muscle without
a conductor.

Soul Engine converts that prose intelligence into **executable, deterministic
planners** with self-auditing gates:

```
topic + seconds + seed
        |
        v
[1] StorySpine        hook bake-off (5-type taxonomy), 12-beat retention spine,
                      micro-dopamine grid (1.0s), open loops, info-asymmetry,
                      word budget @165-180 WPM, vacuum slot before the twist
        |
        v
[2] SoundDesigner     7-layer cue sheet -> REAL SDK synth names, Villeneuve
                      vacuum (150-230 ms hard mute), 55 ms sidechain ducking,
                      vocal-pocket audit, -14.2 LUFS / <= -1.0 dBTP chain
        |
        v
[3] CameraChoreo.     shot plan inside measured cadence gates (first cut <1s,
                      ASL <=1.5s/2.2s, CPM 40-50), 180-degree axis discipline,
                      30-degree separation, loop-seam lock
        |
        v
production-package.json + story.json + sound-design.json + shot-plan.json
+ differentiation.md (policy engine) + render-checklist.md (existing gates)
```

## Run it

```bash
# one command, topic -> full gated package
python3 tools/monarch-soul-engine/director.py \
  --topic "Kaam ki asli qeemat kya hai" \
  --seconds 33 --aspect 9:16 --seed 2026 \
  --outdir projects/<slug>/soul/

# tests (23 gates, no third-party deps needed beyond pytest)
python3 -m pytest tools/monarch-soul-engine/tests -q
```

Verified self-audit for the 33s demo above: `first_cut=0.95s, asl_first10=1.21s,
asl_overall=1.44s, cpm=41.8, vacuum=190ms @22.25s, separation_violations=0`.

## Honesty law

Same seed -> byte-identical output. Every constant carries its source
(repo docs or fetched external research; see module docstrings). The engine
PLANS; it never claims a render happened — that remains Gate 7
(`verify_imax_mp4`) territory, exactly per `qa-skeleton` honesty rules.

## Sources baked into the constants

- `NEXT-LEVEL-PLAYBOOK-V3.md` s4.4 cadence gates (TassioSales/shortform-viral-analytics;
  riccivr/retention-analyzer: viral first cut 0.7s vs 4.2s, ASL 1.22s vs 4.28s,
  CPM 47.1 vs 10.0) and s5.3 policy/differentiation file.
- `tools/director-producer-os/SKILL.md` V14.0 (1.0s micro-dopamine clock,
  WTF window, voice chain, vocal pocket, Villeneuve vacuum).
- `AGENTS.md` laws 2-5 (Newtonian motion, 180/30-degree discipline, braams
  < 190 Hz, AAC alimiter 0.708, -14.2 LUFS).
- External (2025-2026, web-fetched): TTS Vibes 2025 via Green Frog Labs
  (71% decide within 3s), Virvid.ai 2025 (pattern interrupt up to +85% watch
  time), Meta 2025 (65%/45% survival past 3s), Adley Kinsman (90% retention
  in first 6s target). Direction check: HKUDS/ViMax shows the industry moving
  to agentic Director/Screenwriter/Producer planners — Soul Engine is Top1's
  planning tier in that shape, but deterministic and repo-native.

## Downstream contracts (nothing is duplicated)

| Artifact | Consumed by |
|---|---|
| `story.json` beats/hook/world hints | `director-producer-os` Gate 0.5 (`director_linter.py`) |
| `story.json` vo_lines | 1.000x VO render + `word_aligner_v10.align_words_in_vo_clip` |
| `sound-design.json` cues | `audio_eargasm_v7` / `audio_singularity_v14` / `audio_spatial_v12` synth functions |
| `shot-plan.json` shots | V6 IMAX compositor (`createCinemaCameraRig`, `evaluatePhysicalCameraRig`, `warpBulletTimeFrame`, `CinematicCurves`, `lensMmToThreeFovY`) |
| `differentiation.md` | V3 s5.3 policy engine (inauthentic-content guard) |
| `render-checklist.md` | existing gates 0.5 / 3.5 / preflight / 7 + `register_fingerprint.py` |
