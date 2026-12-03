# 15 — SOURCE DIGEST: agent skill packs + DeepMotion Animate 3D (evaluated, not adopted blindly)

Every claim below was checked against the repository itself on **2026-12-01** via `api.github.com`
(stars/pushed/licence/file sizes) and by reading the actual skill/script files. No source is adopted
because it is popular; each row says what it buys *this* studio, what it costs, and the honest verdict.

| source | facts (verified) | what it teaches us | verdict |
| --- | --- | --- | --- |
| **`Moh4696/open-3d-skills`** | 619★, 80 forks, created 2026-10-31, pushed 2026-11-30, **MIT**, 121 files, 9 skills (`threejs-scene`, `scroll-film`, `alpha-cutout`, `cursor-rig`, `exploded-view`, `motion-assets`, `render-reel`, `frame-capture`, `site-check`), each with `SKILL.md` + runnable `scripts/*.py` + `assets/*.js`; CI badge on `check.yml`; README states every script "was run on real footage before it went in" | an agent that **verifies in a real browser and records frame-by-frame**: `frame-capture/compare.py` (labelled A/B stacked or side-by-side clip, audio dropped on purpose so the picture is judged), `motion-assets/loop_check.py` (score the seam 0–255 MAE, *search* the last N seconds for the frame most like frame 0, `--fix` cut there, `--blend N` cross-fade), `site-check/check.py`, `render-reel/study_reference.py` (read a reference frame quantitatively) | **ADOPTED (partially).** The loop-seam *search* is a real capability gap we had: we measured `loop_mae` and never looked for a better cut. Ported as `tools/loop_seek.py` (no cv2/ffprobe dependency — this sandbox has neither). `scroll-film`, `cursor-rig`, `alpha-cutout` (Safari transparent video) and `exploded-view` are marketing-site techniques: our films are offline frame-driven renders with a frozen contract, so they buy nothing here. |
| **`freshtechbro/claudedesignskills`** → `.claude/skills/web3d-integration-patterns/SKILL.md` | 1,485★, 231 forks, created 2025-10-25, pushed 2025-11-20, **MIT**, 1,627 files, ~21 KB for this one meta-skill; skills for `threejs-webgl`, `gsap-scrolltrigger`, `react-three-fiber`, `motion-framer`, `react-spring-physics`, `aframe-webxr`, `babylonjs-engine`, `blender-web-pipeline`, `animated-component-libraries` | architecture patterns for mixing libs *in a live React app* (layered separation, unified R3F component, hybrid R3F+GSAP, physics), Zustand for global 3D state, and three pitfalls: animation conflicts between engines, state-sync races, **memory leaks from abandoned animations** | **NOT ADOPTED for the render pipeline** — we have no React, no scroll, no user gestures, no runtime state; a single scene graph driven by `frame` is already the "one source of truth" those patterns are reaching for. **One rule taken:** every rAF/ticker must be disposed with its animation — this studio has actually been burned twice by leaked Chromium/WebGL contexts (`Error creating WebGL context` = zombie), so the disposal rule is real for our renderer processes. |
| **`ibelick/ui-skills`** | **11,654★**, 573 forks, created 2026-01-07, pushed 2026-12-02, **MIT**, TypeScript, 360 files, `bin/ui-skills.js` CLI (`add` a skill), `SECURITY.md`, `AGENTS.md`, `DESIGN.md`; content is `src/data/registry.ts` (**638 KB**) + `src/content/design-md/*.md` (Vercel, Atlassian, Ant Design, Clerk, Unicef, DSFR 163 KB, culture-amp 83 KB …) | this is a **design-engineer UI** registry (design systems, component libraries, product UI), not 3D cinematography. What is worth stealing is the *packaging*: a machine-readable registry + a `name`/`description` front-matter convention whose description ends in explicit **trigger phrases** ("Use when … Triggers on tasks involving …") so the agent selects the right skill itself | **ADOPTED as a convention, not as content.** Our 15 doctrine references were only reachable through prose in AGENTS.md; `references/INDEX.md` now gives them trigger lines, so the next agent opens the right file instead of re-reading all 15 (~1,100 lines). |
| **`skilldb.dev/skills/3d-animation-skills`** | directory page (third-party listing); no repo metadata verifiable from this sandbox | a listing of 3D-animation skills for agents | **NOT USED** — I will not gate studio doctrine on a directory I could not fetch and attribute. Anything we adopt must trace to a repository with a licence and a commit date. (Ask and I'll re-try the fetch from a network that allows it.) |
| **`DeepMotion/Animate-3D-REST-API`** | 60★, 16 forks, created 2021-06-02, pushed 2026-04-23, Python, **no LICENSE file**, 3 files: 39.5 KB `README.md` + 21.7 KB `demo.py` (API is "Alpha v2.0.0") | video → 3D motion over REST: `GET /session/auth` (client-credentials → `dmsess` session cookie), `GET /upload` (GCS signed URL, resumable POST+PUT), `POST /process` (`formats=bvh,fbx,mp4`, `model=<id>`), `GET /status/<rid>`, `GET /download/<rid>`, `GET /list/<status>`, `GET /account/creditBalance`, `POST /videoInfo` (`{"width","height","fps","duration","codec","size"}`), webhook APIs (`EXPIRED/FINISHED/RETRY`), `Error 504 loading character assets / 505 physics filter incompatible with custom characters`. Quality controls that matter to us: **`footLockingMode` = auto / never / grounding** (foot-glide removal — "used when Auto mode prevents the desired foot gliding (i.e. during shuffling dances)"), `poseFilteringStrength` 0–1 (AI jitter removal, "may lower accuracy on some frames"), `upperBodyOnly`, `videoSpeedMultiplier`, `rootAtOrigin`, trim/crop, `sim=1` physics, and **`trackFace` — "basic facial expressions, compatible with character models that contain ARKIT blend shapes"** (extra processing time + charge). Custom-character retargeting lives under `/character` (`/character/storeModel`, `createThumb`, `/character/deleteModel`) and needs the `x-useruid` header *omitted* at auth so models are shared across jobs | **ADOPTED AS A CAPABILITY, WITH THREE HARD CONDITIONS.** (1) It is a paid cloud service with credits — never a *render-time* dependency: bake the returned BVH/FBX once into a committed track, so a re-render still reproduces the master frame for frame (the same rule that keeps `face-tracks.json` byte-reproducible). (2) The repo has **no licence**, so `demo.py` is documentation, not code we may vendor; the *API contract* is what we use. (3) `trackFace` needs an ARKit-morph mesh and our cast has **0 morph targets / no jaw bone** (measured in reference 14), so the useful payload today is **body + hands**: the elder's shuffle-into-frame and the cane throw, which no procedural gait can invent, with `footLockingMode=grounding` (our shuffling gait is exactly the "foot gliding" case their docs name) and `poseFilteringStrength` ≈ 0.3 to kill tracker jitter without eating the stoop. |

## The one contract we owe before any of this touches a film

`projects/<slug>/motion-tracks.json` — the bake target for any external capture (DeepMotion, a local
BVH, a mocap take). It must sit beside `face-tracks.json` and obey the same rules: deterministic,
frame-indexed, self-auditing, and produced by a builder that **deletes its own output** if the audit
fails. Minimum audit set (all computable from the BVH, no GPU):

1. **bone-length drift** — every retargeted limb's length must stay within 0.5 % of the target rig
   (`LeftUpLeg/LeftLeg/LeftFoot/LeftToeBase`, `LeftArm/LeftForeArm/LeftHand/LeftHandMiddle1` per
   `LIMB_CHAINS`); a stretched limb is how retargets get caught in one frame.
2. **foot glide** — during contact (foot world-velocity below a threshold) the sole must not travel
   more than a few cm; this is our version of the `footLockingMode` fix and it must be reported, not
   silently swallowed.
3. **root origin / floor** — `rootAtOrigin` semantics: feet rest on y≈0 in the shot's `placeShot()` frame,
   otherwise the cast floats once our shadow rig snaps to the ground plane.
4. **frame grid** — resample the source fps onto `RENDER_FPS` (30) with the *same* interpolation the
   renderer will use, and assert `len(frames) == 1380` (or the shot's window). Never re-time at draw time.
5. `auditActorBiomechanicsWorld` must still return **0 violations** with the track applied — external
   motion never gets to skip Gate 3.5.

Capture recipe (documented, not yet authorised — it spends credits and needs a reference video):
`/session/auth` → `/upload` (PUT the clip) → `POST /process` with
`formats=bvh,fbx`, `footLockingMode=grounding`, `poseFilteringStrength=0.3`, `upperBodyOnly=1` for the
cane-beat upper-body gesture, `model=<our uploaded custom character>` → poll `/status` →
`/download` → parse → bake → **audit** → only then wire `poseCharacter*IK`-compatible joints from the track.

## Law A11 — verification is a deliverable
1. A ported technique ships with **a test that plants the defect and demands detection** — as
   `tools/test_loop_seek.py` plants a 60-frame cycle inside a 90-frame clip and requires the search
   to name frame 60, and requires `--fix` to leave nothing further to win (`gain_vs_current < 0.4`).
2. A classification must be unit-tested as a function (`verdict()`), not inferred from a clip that
   happens to look right. The first version of that test failed for exactly the wrong reason — the
   fixture, not the metric — and the pure-function version is the keeper.
3. Never re-cut a contracted master to please a seam metric: 1,380 frames, 46.00 s and the VO grid
   are the contract; `loop_seek.py` therefore defaults to `--plan` and refuses to touch audio unless
   `--keep-audio` is passed explicitly.

> Run `bash tools/bootstrap_look_env.sh` once per fresh sandbox first: `.venv-look/` and `/tmp/*` are wiped on recycle, so these paths do not exist in a clean checkout.

```bash
/home/user/Top1/.venv-look/bin/python tools/loop_seek.py exports/<slug>/<master>.mp4 --json exports/<slug>/loop-seek.json
/home/user/Top1/.venv-look/bin/python -m pytest tools/test_loop_seek.py -q            # 5 passed
```
