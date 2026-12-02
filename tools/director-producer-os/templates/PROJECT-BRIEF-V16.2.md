# PROJECT BRIEF — V16.2 (corrected, machine-checkable)

> Yeh file aapke paste kiye hue **V15.0 brief** ka audit + uska theek kiya hua version hai.
> Neeche `[YAHAN APNI NAYI SCRIPT PASTE KAREIN]` mein script daal kar yehi brief mujhe dein — har demand
> ke saamne woh command likha hai jo usse **saabit** karta hai, isliye koi "ho gaya" jhoot nahi chalega.

---

## PART A — Aapke V15.0 brief ka audit (repo ke saamne)

| Aapke brief ki demand | Repo mein asli haalat | Verdict |
| --- | --- | --- |
| Read `CLAUDE.md`, `AGENTS.md`, `SKILL.md`, ref `10`, ref `11` | Sab mojood | ✅ par **adhoora**: V16 law ref `12` + ref `13` bhi maangta hai (V15 list purani hai) |
| `>= 65%` anti-clone divergence vs `production_fingerprints.json` | `anti_clone_validator.py` + 8 fingerprints — asli tool | ✅ |
| `director_linter.py` 0 errors / 0 warnings | Chalta hai | ⚠️ **kaafi nahi**: V16 plan ko `--require-v16` aur ab `--min-score 78` chahiye; warna plan legal par bekaar nikal jaata hai |
| Plan mein koi script? | V15 brief mein script ki koi shart hi nahi thi — isi liye 4/4 examples bina dialogue ke the | ❌ **ab lazmi**: `plan.script` + `SCRIPT-00..07` |
| `bash tools/monarch-v6-imax-sdk/bootstrap_v6_runtime.sh` | **Aaj pehli baar sandbox mein chala aur pass hua** → `/tmp/chromium` (183 MB), ffmpeg 9.0.2, numpy 2.4.6 | ✅ (pehle "impossible" maana gaya tha — ab galat) |
| `index.js` se 10 named imports (`loadV15PrestigeDesiActor`, `poseCharacterSeatedIK/Standing`, `auditActorBiomechanicsWorld`, `enableSurgicalCrossSectionOnMaterial`, `enableBlueprintScanWaveOnMaterial`, `createInvestigativeTrajectoryRibbon`, `createCylindricalGodRayBeam`, `createDiegeticEvidenceCard3D`, `createGodV2CinemaComposer`) | Daso'n functions SDK mein mojood (core/*.js) | ✅ |
| `draco/` se `.glb` | `draco_decoder.js`, `.wasm`, wrapper — mojood | ✅ |
| `transmission = 0`, `opacity 0.05..0.16`, `depthWrite:false`, selective PMREM | Policy docs mein hai, code-level gate **nahi** | ⚠️ discipline, proof nahi |
| `align_words_in_vo_clip` | `word_aligner_v10.py` mein mojood | ✅ |
| `-14.2 LUFS` / `<= -1.0 dBTP` | Docs/QA ka target; master function `audio_imax_dsp.py::master` mein hai | ⚠️ target per-project set hota hai, global constant nahi |
| `<= -100 dBFS` climax vacuum | `reverse_suction_vacuum_drop` exact `0.0` (`-inf dBFS`) deta hai — brief se **zyada** strict | ✅ (bonus) |
| `uScopeCrop = 0.0` zero-box | `god_v2_postfx_sdk.js` mein mojood | ✅ |
| "syllable-locked" kinetic typography | Aisa naam ka function nahi — asli API `drawGodV2KineticTypography` (+ Bebas/Montserrat/Playfair/Amiri fonts) | ⚠️ naam galat, kaam mojood |
| `--mode render --workers 1 --chunk 76 --max-chunks 5` | Flags mojood hain (`--chunk`, `--max-chunks`, `--workers`); CLI mein sirf 2 modes: `preflight` aur full render | ✅ (naam: `--mode render` = full render) |
| `verify_imax_mp4(...)` + pytest gate | `forensic_qa_sdk.py` — streaming ffmpeg (ffprobe ki zaroorat nahi), frame count / black / ABA / loop MAE / LUFS / true peak / hiss | ✅ **aur ab sandbox mein ffmpeg mojood hai** |
| `1080x1920` full-res microscope via `read_file` | CLI default `--w 1080 --h 1920`; smoke test 540×960 par chala | ✅ |
| Upload to Google Drive | Connector on hai, par rendering ke baad hi relevant | ⏸ baad mein |

**Bottom line:** brief ki 17 demands mein **11 seedha mojood**, **4 adhoore/galat-naam**, **1 galat assumption (runtime impossible)**, **1 khaali jagah (script layer)**.

---

## PART B — Environment jo aaj verify hua (2026-12-02)

```
bash tools/monarch-v6-imax-sdk/bootstrap_v6_runtime.sh
→ [V6-IMAX-SDK] Bootstrap 100% READY (WebGL2 SwiftShader + Fonts + Audio DSP + FFmpeg)

node cli/render_imax_ws.mjs --page /tools/monarch-v6-imax-sdk/tests/smoke_page.html \
  --mode preflight --w 540 --h 960 --frames 90 --export-dir exports/smoke
→ Loop-Seam RGB MAE: 0.000 / 255
→ Cover + 2 beats + 12-Beat QA Sheet rendered
→ pixels: gold PBR torus knot, ACES tone-map, WebGL2 SwiftShader — asli render, asli file
```

Matlab: **"screen level 2/10" ki wajah ab sirf ek cheez hai — DPOS plan ko renderer se jodne wali script (H2) likhi nahi gayi.** Toolchain ab rasta rok nahi raha.

---

## PART C — The brief (paste your script in the slot)

**FORMAT:** `9:16` full-bleed vertical cinema, `1080×1920`, `30 fps`, seamless infinite loop.
**LANGUAGE:** voiceover + kinetic captions 100% faithful to the script below; chat in Roman Urdu.

**CREATIVE MANDATE:** `0%` template reuse (story / set / prop / palette / metaphor), `100%` SDK engine reuse.
Read the script line by line, design a fresh world with `>= 65%` anti-clone divergence, a `1.0 s`
micro-sensory clock, `>= 2` "HOW DID THEY DO THAT?" moments, and a bespoke stateful metaphor.

### MY SCRIPT / TOPIC

```
[YAHAN APNI NAYI SCRIPT PASTE KAREIN]
```

---

### MANDATORY EXECUTION PROTOCOL (V16.2 — every step has a machine gate)

**1. Gate 0.5 — Constitution + plan lock (before any scene code)**
Read `CLAUDE.md`, `AGENTS.md`, `tools/director-producer-os/SKILL.md`, and references `10`, `11`, `12`, `13`.
Dissect the script sentence by sentence; author `projects/<slug>/director-plan.json` with:
`world_archetype`, `scene_geography` (line of action, camera side, motivated key light), `bruce_block_visual_arc`,
`sound_dramaturgy` (incl. `protected_hud_free_climax_windows_s`), `v16_chaos_engine` (one seed, entropy curve,
exactly one irreversible `tabahai_event`, NegX band), **`script`** (language, voice_direction, lines with
`shot_id` / `claim_class` / `claim_note` / real `t0..t1`), and **`packaging`** (title, thumbnail_prompt,
first_frame_promise).

```bash
python3 tools/director-producer-os/validators/director_linter.py projects/<slug>/director-plan.json --require-v16 --min-score 78
python3 tools/director-producer-os/validators/gate_receipts.py  projects/<slug>/director-plan.json --check
```
Both must print PASSED. `SCRIPT-00..07` (shot ownership ±0.25 s, ≥70% coverage, 1.8–4.2 words/s, hook on time,
silent climax vacuum) and a score ≥ 78 (MONARCH ≥ 88) are hard gates. No scene code before this.

**2. Gate 1 — Bootstrap + build on the V15/V16 SDK**
```bash
bash tools/monarch-v6-imax-sdk/bootstrap_v6_runtime.sh   # prints "Bootstrap 100% READY"
```
Import from `/tools/monarch-v6-imax-sdk/index.js`: `createGodV2CinemaComposer(..., { linearHdrScene: true })`,
`loadV15PrestigeDesiActor`, `poseCharacterSeatedIK` / `poseCharacterStandingIK` + `auditActorBiomechanicsWorld`,
`enableSurgicalCrossSectionOnMaterial`, `enableBlueprintScanWaveOnMaterial`, `createInvestigativeTrajectoryRibbon`,
`createCylindricalGodRayBeam`, `createDiegeticEvidenceCard3D`, `chaos_negx_v16_cinema_sdk.js` twins
(`evalChaosField`, `computeNegxComposition`, `tabahaiImpulse`), Draco `.glb` from `draco/`.
Keep `transmission = 0` on all glass (`transparent: true`, `opacity 0.05..0.16`, `depthWrite: false`).

**3. Gate 2/3 — Voice + sound + typography**
Natural `1.000x` speech only (the plan already proved 1.8–4.2 wps), `align_words_in_vo_clip`, dialogue leveling
`<= 1.0 dB` spread, ASMR foley + `< 190 Hz` sub-braams + 3D binaural (`audio_singularity_v14.py`,
`audio_spatial_v12.py`, `audio_eargasm_v7.py`), `reverse_suction_vacuum_drop` on the protected window,
master to `-14.2 LUFS` / `<= -1.0 dBTP`. Zero-box (`uScopeCrop = 0.0`) with `drawGodV2KineticTypography`
and `tDepth`-occluded Bebas Neue background sculptures (zero word duplication).

**4. Gate 4 — Full-resolution microscope**
`--mode preflight` → cover PNG + individual `1080×1920` beat PNGs → inspect every one with `read_file`
(silhouette, hairline, garment, prop sub-mesh, glass, hands, lighting ratio, `9:16` margins). Fix code, re-run,
repeat until zero visible flaws. Contact sheets alone are not evidence.

**5. Gate 5 — Master render, decoded-MP4 forensic gate, delivery**
```bash
node tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs --page /projects/<slug>/page_<slug>.html \
  --mode render --w 1080 --h 1920 --frames <N> --workers 1 --chunk 76 --max-chunks 5 \
  --audio /tmp/<slug>/master_mix.wav --export-dir exports/<slug> --out-name <slug>.mp4 --crf 22
```
Then `verify_imax_mp4(...)` (`forensic_qa_sdk.py`): exact frame count, 0 black, 0 ABA spikes, loop MAE,
EBU R128 loudness window, true peak, hiss floor. Inspect decoded frames from the final `.mp4` at full resolution,
register the fingerprint (`validators/register_fingerprint.py`), present the `.mp4`.

**Honesty clause (V16.2 law):** if a gate cannot run (missing tool, missing audio, missing page), the deliverable
says **`unavailable`** with the reason. Never a fake number, never "looks good" in place of a measurement.

---

## PART D — Kya abhi bhi nahi hai (is brief ke saath bhi)

1. **H2 binding:** DPOS plan ka koi field aaj renderer ko automatic nahi bhejta — page/scene code haath se likhna padta hai.
   Score 96 ka plan bhi apne aap pixels nahi banata.
2. **H3 receipts:** render ke baad bane asli numbers (`ffmpeg` output) abhi plan ke andar wapas nahi likhe jaate.
3. **Audio path:** `add_voice` / `generate_speech` se VO banti hai, par `audio_singularity_v14.py` ko per-project
   call karne wala ek hi runner nahi hai — abhi har project apna build script likhta hai.
4. **Cost/time:** 1080×1920 par SwiftShader ~2 vCPU — 1050 frames ek baith mein nahi; chunked render + resume zaroori hai.
