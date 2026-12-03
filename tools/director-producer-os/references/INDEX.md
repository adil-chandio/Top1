# Doctrine index — open the file your task triggers, not all seventeen

Adopted from `ibelick/ui-skills` (MIT): every entry ends in the **trigger phrases** that should make an
agent open it. Read the ones you trigger; a skipped law is how a film ships with a sealed mouth.

| # | file | opens when… |
| --- | --- | --- |
| 01–07 | the founding V1–V12 law set (see AGENTS.md §2) | first contact with the studio, or when a rule's provenance is disputed |
| 08 | `08-god-v2-hdr-gtao-sss-voronoi-binaural-and-arabic-calligraphy.md` | `RGBA16F` HDR, GTAO, physical SSS/sheen, Voronoi fracture, binaural spatial audio, Arabic calligraphy typography |
| 09 | `09-v13-invincible-biomechanics-ik-garments-camera-physics-and-color-science.md` | two-bone IK, `poseCharacter*IK`, skinned garments, `180°`/`30°` continuity, colour science, Kelvin/lens math |
| 10 | `10-v13-neuro-cinematic-retention-psychology-and-metaphor-dna.md` | retention curve, metaphor/motif DNA, why the viewer stays, payoff timing |
| 11 | `11-v14-singularity-5-titan-fusion-and-wtf-moment-engineering.md` | "5 Titans" fusion, ≥2 WTF moments, micro-dopamine clock, anti-clone divergence, cutaway/scan-wave VFX |
| 12 | `12-trendsetter-benchmark-forensics-and-fusion-doctrine-2026-12.md` | benchmarking against real creators, deriving a house look from references |
| 13 | `13-v15-prestige-fidelity-zero-flaw-frame-autopsy.md` | **the realism laws A1–A8**: rig, skin/subsurface, eye catchlights, gaze+blink, pores, hair shells, digits, lighting (Rembrandt 15–45°); full-res 48-point frame autopsy |
| 14 | `14-v16-monarch-autonomous-look-forensics-and-facial-life.md` | **laws A9–A10**: NSS `look_forensics` gating (drift gates, absolute scores screen only), procedural face/lipsync (`facial_life_sdk.js`), `face-tracks.json`, and the ranked P0–P3 capability buy-list (splats, postprocessing, VAT cloth, `pyiqa`, Audio2Face, camera-as-agent) |
| 15 | `15-source-digest-agent-skills-and-motion-capture-2026-12.md` | **law A11 (verification is a deliverable)** + evaluating outside sources: `open-3d-skills` loop-seam search (`tools/loop_seek.py`), what React/GSAP/R3F skill packs do *not* apply to us, the skill-registry/trigger convention, and the verified DeepMotion Animate 3D API contract + `motion-tracks.json` audit rules |
| 16 | `16-god-director-roadmap.md` | **the forward plan**: prompt→master autonomy, the Verdict Engine (`frame_critic.py`), atomic shot ops + `fix_actions.json`, bounded loops (**law A12**), `budget_planner` + `render_costs`, and the `outcome_ledger` that makes the next film better |
| 17 | `17-verdict-engine-measured-defects-and-priced-actions.md` | **laws A13–A17**: a verdict = number + name + command, one shared ruler, `scorer_sha` baseline fingerprints, atomic writers, skip-with-restore gates — read before touching `frame_critic.py`, `fix_actions.json`, `look_forensics.py`, or any baseline json |

**Standing commands** (all CPU-only, all green as of `15`):
> Run `bash tools/bootstrap_look_env.sh` once per fresh sandbox first: `.venv-look/` and `/tmp/*` are wiped on recycle, so these paths do not exist in a clean checkout.

```bash
# the whole gate, in the order a run should check it
node --test tools/monarch-v6-imax-sdk/tests/facial_life.test.mjs
/home/user/Top1/.venv-look/bin/python -m pytest tools/test_look_forensics.py tools/test_face_tracks.py tools/test_loop_seek.py -q
/home/user/Top1/.venv-look/bin/python tools/look_forensics.py exports/<slug>/stills --baseline projects/<slug>/look-baseline.json
/home/user/Top1/.venv-look/bin/python tools/loop_seek.py exports/<slug>/<master>.mp4 --json exports/<slug>/loop-seek.json
/home/user/Top1/.venv-look/bin/python tools/director-producer-os/validators/frame_critic.py projects/<slug>   # per-shot verdict + priced actions
/home/user/Top1/.venv-look/bin/python -m pytest tools -q                                                     # must be 0 failed; skips name their restore command
python3 tools/director-producer-os/validators/director_linter.py projects/<slug>/director-plan.json --require-prestige
```

**Showcase render** (the 10 s verdict-wall film, `projects/verdict-wall/`): the picture is a pure function of
`projects/<slug>/critic.json`, so it can be re-rendered after any verdict pass and it will tell the truth about
the new numbers.

```bash
node projects/verdict-wall/render_verdict_wall_stills.mjs --frame 20,70,150,252,299      # full-res look check
/home/user/Top1/.venv-look/bin/python projects/verdict-wall/build_verdict_wall_audio.py # 480000 samples = 10.000 s
node tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs --mode render \
  --page /projects/verdict-wall/page_verdict_wall.html --w 1080 --h 1920 --frames 300 \
  --workers 1 --chunk 100 --build-dir /tmp/vw_build --export-dir exports/verdict-wall \
  --audio /tmp/vw_audio/master.wav --out-name The-Verdict-Engine-V1.mp4 --crf 20 --ready-flag __ready
```
