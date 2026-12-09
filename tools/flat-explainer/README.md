# Flat Explainer — a series

Two finished 1920×1080, 24 fps flat-vector explainers in the Kurzgesagt grammar: one big
question, a handful of beats, one continuous camera, a small palette per episode, and no
outlines anywhere. They share the type, the primitives and the frame loop; they do not
share a palette, because the second one happens at night, 300 million years ago.

**Status: finished films with composed sound design. No narration track is included** —
the scripts are in each spec and were deliberately not synthesised. Every on-screen number
carries a source (see each `episode.json` → `sources`), and every beat that is a diagram
rather than a measurement is badged as illustrative.

Episode 2 carries a composed score: chord beds that move with the story, a four-note motif
that returns three times, and one soft sound on every picture event and every cut — marimba,
singing bowl, harp, warm pad and filtered breath, mixed on a per-family RMS desk rather than
by peak. Signed off at −14.0 LUFS integrated, −3.0 dBTP true peak, 5.3 LU range, with 2–20 kHz
under 1% of the energy. The silent bed is gone, and a test now fails if a scored episode ships
without one. The craft rules behind all of it are in `CRAFT.md`.

| Episode | Film | Length |
| --- | --- | --- |
| 1. *How Much Does a Cloud Weigh?* | `cloud/film/cloud-weigh-16x9.mp4` | 63.0 s |
| 2. *Why Were Insects Huge?* | `megan/film/megan-fly-16x9.mp4` | 40.0 s |

| File | Role |
| --- | --- |
| `<episode>/episode.json` | The spec: beats, durations, captions, camera names, sources, claim rules |
| `<episode>/world.js` | One world in metres + camera framings; the camera glides between them |
| `<episode>/scenes.js` | The scenes, all drawn from the shared style layer |
| `<episode>/film/` | Deliverables: mp4, poster, contact sheet |
| `lib/style.js` | Palette, primitives, easing, sky, vignette, type |
| `lib/world.js` | Camera maths shared by every episode (`lerpKeys`, `applyCamera`, `screen`, `layer`, `shake`) |
| `<episode>/score.js` | The cue sheet: harmony beds + one event per picture event (`lib/score.js` renders it) |
| `lib/audio.js` | Synthesis: oscillators, noise, reverb, master bus, 24-bit WAV writer, analysis |
| `lib/score.js` | Renders a cue sheet to a WAV, with total gain trim and peak protection |
| `../render.mjs` | Frame loop → x264, poster, contact sheet, per-beat camera, motion blur, score → mux |

Adding an episode is a folder: `episode.json` + `world.js` + `scenes.js`. The harness takes
the folder name as its argument, the tests discover it from disk, and it inherits every
invariant below without being named anywhere.

## Run it

```sh
npm ci
node tools/flat-explainer/render.mjs cloud     # episode 1: film + poster + contact sheet
node tools/flat-explainer/render.mjs megan     # episode 2

# stills only (no ffmpeg needed)
FLAT_STILLS=1 FLAT_OUT=.cache/stills node tools/flat-explainer/render.mjs megan

# extra stills at exact seconds, for proofing a buildup at 1:1
FLAT_STILLS=1 FLAT_STILL_AT=9.6,29,39.5 node tools/flat-explainer/render.mjs megan

# a different encoder, or a different output folder
FFMPEG=/path/to/ffmpeg FLAT_OUT=/tmp/flat node tools/flat-explainer/render.mjs
```

Rendering is deterministic: every frame is a pure function of the spec and the clock, so
any frame can be re-rendered in isolation and will match the film. Tools: `@napi-rs/canvas`
(canvas rasteriser) and any ffmpeg with libx264 + AAC. Fonts are Nunito (SIL OFL 1.1,
see `cloud/assets/fonts/OFL-Nunito.txt`).

## The beats

| t | Beat | What is on screen | Claim |
| --- | --- | --- | --- |
| 0.0 | Hook | One harmless puff, a horizon, a town for scale | question only |
| 7.0 | Volume | The same cloud inside a 1 km × 1 km × 1 km box of air, 10 × 10 × 10 cells of 100 m | USGS |
| 15.0 | Count | A droplet pops into every cell inside the cloud, then the sum lands | USGS, NCAR |
| 25.0 | Scale | The water as one cube, 7.9 m a side, next to a 1.8 m person and a bathtub | USGS |
| 32.0 | Float | The micro world: ≈20 µm droplets riding an updraft | USGS |
| 40.5 | Twist | A storm tower to 16 km, 6–8 g/m³, ten to sixteen times the puff | NASA, WMO |
| 50.0 | Return | Back to the puff, and a breath | illustrative |
| 57.0 | Hold | `500 tonnes · and it floats`, held still | USGS |

## Numbers, and where they come from

- **500,000 kg / 500 tonnes** — a 1 km³ cumulus at 0.5 g/m³ (USGS Water Science School;
  the same figure is independently stated by NCAR).
- **0.5 g per m³** — fair-weather cumulus liquid water content, typically 0.2–0.8 g/m³.
- **6–8 g/m³** — large tropical cumulonimbus (NASA Glenn). That is 12–16× the fair-weather
  value, which the film states as "ten to sixteen times".
- **7.9 m cube** — 500,000 L = 500 m³, and ∛500 = 7.94 m. Note: the widely repeated
  "a 3.5 m cube" does **not** match 500 m³, so this film uses the consistent figure.
- **up to 16 km** — tropical cumulonimbus tops; WMO gives 3 km to rarely more than 15 km
  of vertical extent with tops often above 10 km, so "up to 16 km" is the upper, labelled case.

Nothing in the film is a measurement we made. The droplet population, the breath, and the
illustrative diagrams are diagrams; the badge says so.

## Narration script (not rendered)

Timed to the beats above. Delivered flat and calm; the visuals carry the emphasis.

> **0:00** That harmless white puff above your head. How much does it actually weigh?
> **0:07** Start with an everyday cumulus, about a kilometre on each side. That is one cubic kilometre of air.
> **0:15** Meteorologists measure the water in it: around half a gram in every cubic metre. Pour in half a gram per cell, and the total comes to five hundred thousand kilograms.
> **0:25** That is five hundred tonnes of water, as one cube seven point nine metres on every side.
> **0:32** So why is it floating? Because each droplet is about twenty micrometres wide — far too small to fall against the air rising underneath it.
> **0:40** And that is the small one, the fair-weather puff. A storm cloud can carry ten to sixteen times that concentration, stacked sixteen kilometres high.
> **0:50** You could breathe it straight into your lungs. One breath holds a few hundred million of those droplets.
> **0:57** Weightless to hold. Half a million kilos overhead.

To add a voice track, render the film, then mux it in — nothing in the pipeline uploads
or sends audio anywhere:

```sh
ffmpeg -i cloud-weigh-16x9.mp4 -i narration.wav \
  -c:v copy -c:a aac -b:a 160k -movflags +faststart out.mp4
```

## Sound design

The score is data, next to the spec. `megan/score.js` declares a harmonic bed per beat (the
story sits in D minor: a suspended fourth for the old answer, a minor sixth for the
refutation, an open fifth under the hold) and 82 events, each pinned to the second its
picture event happens. `lib/score.js` renders it, and `render.mjs` masters it:

```
score.wav → highpass 45 Hz → low shelf −5.5 dB → presence +3.5 dB @ 2.6 kHz
          → limiter 0.74 → two-pass loudnorm (I=−14, TP=−1.5, linear) → limiter 0.85
          → AAC 192k, 48 kHz stereo, muxed under the picture
```

Two rules keep it honest, and both are tested:

- **The score is exactly as long as the film.** A cue outside the runtime fails the build.
- **Every cut lands on a sound.** Each beat's first frame must have a cue within 120 ms —
  a cut with no sound is the most conspicuous flaw a mix can have.

Measured on the delivered file: −14.94 LUFS integrated, −0.64 dBTP, 7.3 LU range, crest
13.5 dB, and an octave balance that reads on a phone speaker (31 Hz to 8 kHz within 12 dB)
instead of the sub-only mud the first master had.

## What the engine guarantees (and the bugs that forced it)

`test/flat-explainer.test.js` locks these in. Each one is a failure that actually happened
while making this film, and each is invisible until you decode the MP4:

1. **The clock comes from durations.** Beats carry `duration`; the harness derives `start`.
   An earlier spec had neither, `NaN` time silently produced empty frames, and the site of
   the bug was three files away from the symptom.
2. **Camera names are validated.** A beat naming an unknown framing throws instead of
   falling back to an undefined transform.
3. **`rr()` never uses `ctx.roundRect`.** On this Skia build `roundRect` quietly draws
   nothing under a negative-determinant transform, which erased every rounded prop while
   arcs and text kept working. `rr()` builds the path from `arcTo`.
4. **Props stay near the world origin.** Skia silently culls draws behind a very large
   canvas translation (world metres × pixels-per-metre). A cube parked 1.9 km away with a
   close camera rendered as nothing.
5. **Deep-zoom props are drawn in screen space.** At 75 px per metre a world-space rounded
   rect had its top clipped by rasteriser limits, so the water cube, person and tub are
   projected first and drawn in screen pixels.
6. **Numbers need sources.** A test fails if a beat quotes a figure without citing one.
7. **Sound is part of the picture contract.** A scored episode's sheet must cover the film
   exactly, every cue must be inside the runtime, every beat must start on a sound, and the
   rendered mix must land in −24…−8 dBFS RMS without clipping. The first cut of episode 2
   shipped silent and every picture test passed, which is why this is now a test.
8. **Screen-space furniture stays out of world transforms.** The chapter rail and the
   corner badge are drawn after `resetTransform()`; drawing them inside a camera transform
   smeared a ghost block into the corner of the frame. A same-frame parallax layer uses
   `layer()`, which restores the transform itself.

## Honesty boundary

This is an explainer, not evidence. It cites public figures and reproduces them
conservatively; it runs no experiment and claims no finding of its own. If the channel
publishes it, the caption on the video should carry the same sources listed above, and the
illustrative diagrams should stay labelled.

## Scope

- This is a **production**, not a kit or a product. It does not appear in `public/demos/`
  or on the storefront, and nothing here is for sale.
- It is deliberately **not** a 3D Three.js piece, so it does not use `tools/monarch-v6-imax-sdk/`
  or `tools/director-producer-os/` — the repository deprecation ban covers copying legacy
  3D folders, and this shares no code with them. It is a separate 2D grammar.
- Two episodes are built and they reuse `lib/style.js`, the type and the frame loop, so the
  series reads as one channel. Each episode owns its palette, because the stories happen in
  different light — a daylit troposphere and a moonlit coal swamp.

## Episode 2 — *Why Were Insects Huge?* (40 s)

Six beats: the swamp and the question; *Meganeura monyi* in close-up, eyes and all;
insects breathe through tubes, which is why oxygen was the obvious answer for a century;
the 2026 measurement of those tubes across 44 species, which found ~1 % of flight muscle and
no rise with body size; the rewrite — nothing was hunting; and the hold.

The twist is the point. The famous explanation (more oxygen, bigger bugs) is presented
fairly, then knocked down with evidence, and the film ends on the better explanation:
300 million years ago there were no birds and no bats. Sources are in
`megan/episode.json`; the 2026 measurement is Snelling et al., *Nature* 653, 439–443.

Two things this episode taught the engine, both now guarded:

- a rounded chip aligned right without being measured runs off the frame — `chip()` aligns
  left unless it is centred, so the badge is placed from a measured origin;
- world-space mirroring for water reflections is invisible on a night palette, so
  reflections are drawn as soft screen-space smears instead.
