# V17 — Copy Chain, cinematic CG proof

**Why this exists.** V16 was an honest, well-measured film, but it was a *print
world*: flat 2.5D cards on a background. The reference you sent is a **CG film**
— a lit room, a rigged character who talks to camera, props with real depth, and
graphics that live inside that room. No amount of grading closes that gap. V17 is
the same story rebuilt on the 3D path.

Measured side-by-side lives in [`/docs/REFERENCE-MATCH-V17.md`](../../docs/REFERENCE-MATCH-V17.md).

---

## What is actually different from V16

| | V16 | V17 |
|---|---|---|
| Rendering | 2D canvas → post | real three.js scene, PBR-ish materials, shadows, DOF |
| Character | none | rigged 67-joint glTF actor (`actor_desi_rig_v15.glb`), posed per frame |
| Camera | editorial pan/scan | 9 camera setups, per-shot push-ins, cut-fresh |
| Props | flat cards | 3D phone, server rack, gallery wall, owner chain, vault doors |
| Mouth | n/a | deterministic viseme → jaw solver synced to the VO frame ranges |
| Edit | 61.5 s, 6 beats | 24.0 s, **17 shots**, cut every 1.0–2.1 s |
| Captions | free-floating | word-locked, 2 rows max, 5 words max, in safe zone |
| Audio | foley bed | foley + drone + motif + **VO ducking windows** |
| Loudness | −14.0 LUFS / −2.8 dBTP | −13.9 LUFS / −1.7 dBTP (reference-matched) |

The actor is `projects/log-kya-kahenge-godv2/assets_glb/actor_desi_rig_v15.glb`
(67 joints, 13 meshes, real textures). The three generic rigs in
`tools/monarch-cockroach/v4/assets/` are only a fallback — they wear a lab coat
that clips under a key light.

---

## Pipeline

```
film_v17.js          edit + VO cue sheet + captions + viseme solver   (pure, testable)
film_v17_world.js    3D room, lights, actor loading, props, cameras   (three.js)
page_v17.html        renderer, post pass, caption/end-card HUD, WS streamer
audio_v17.py         synthesized bed + foley + VO ducking  -> raw_mix.wav
master_audio.py      two-pass EBU R128                    -> master_mix.wav
tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs  --mode master
```

### Render

```bash
node tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs \
  --page "/projects/reference-match-v17/page_v17.html" \
  --mode master --w 1080 --h 1920 --frames 720 \
  --workers 2 --chunk 120 --crf 19 \
  --build-dir /tmp/v17_master --export-dir exports/reference-match-v17 \
  --audio exports/reference-match-v17/master_mix.wav \
  --out-name "Copy-Chain-V17-Cinematic-Proof.mp4"
```

Chunk cache lives in `/tmp/v17_master/plates/`. **If you edit
`film_v17_world.js` or `page_v17.html` you must delete the crate of plates that
covers the changed frames** — a stale plate silently keeps the old art. Also:
never edit project files while a render is running, Vite hot-reloads the page and
playwright dies with `Execution context was destroyed`.

### Audio

```bash
PYTHONPATH=/tmp/py python3 projects/reference-match-v17/audio_v17.py
PYTHONPATH=/tmp/py python3 projects/reference-match-v17/master_audio.py
```

`audio_v17.py` deliberately contains **no** loudness normalisation — mastering is
the only place that touches level, so the muxed audio is byte-identical to
`master_mix.wav`.

### Verify

```bash
node --test test/reference-match-v17.test.js     # 8/8 editorial contracts
npm test                                          # whole repo
```

---

## Honest gaps

1. **No recorded voice-over.** The cue sheet, frame-accurate windows, ducking and
   jaw solver are all wired; what is missing is a consented human read. Right now
   the film is caption-led with a designed bed, exactly like V16 — the difference
   is that V17 has a *mouth that will move* when the VO lands.
2. **The actor is a stock rig**, not a designed character. It is a real 67-joint
   glTF with textures, but the face is animated by a jaw solver, not blendshape
   emotion. Dialogue scenes need a proper lip-sync pass (morph targets exist on
   the head mesh, so this is a wiring job, not a rebuild).
3. **One location.** The reference cuts between a workshop, a campus exterior and
   a black card set. V17 stays in one studio room for the whole 24 s.
4. **No motion blur** on the fast cuts: motion vectors are zeroed at cut frames on
   purpose (clean edits), which also means no shutter smear inside shots.
5. **Hardware ceiling** — SwiftShader software GL on 2 vCPU. A 24 s cut costs
   roughly 20 minutes of render; a 60 s film is ~50 minutes and will need the
   chunk-resume path.

---

## Next gates (in order)

1. **VO lock** — record the five lines, drop the WAVs in, re-run `audio_v17.py`
   with real takes, and the jaw solver picks them up automatically.
2. **Blendshape lip-sync** — drive the head mesh morph targets instead of the jaw
   bone for closes.
3. **Second location** — a workshop or campus exterior, so the film breathes like
   the reference.
4. **Only then** expand from 24 s to 45–60 s.
