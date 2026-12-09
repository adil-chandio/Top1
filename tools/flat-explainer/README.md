# Flat Explainer — *How Much Does a Cloud Weigh?*

A finished 63-second, 1920×1080, 24 fps flat-vector explainer in the Kurzgesagt grammar:
one big question, eight beats, one continuous camera that travels across scale, a
five-colour palette on deep navy, and no outlines anywhere.

**Status: finished film, picture + silent audio bed. No narration track is included** —
the script is below and was deliberately not synthesised. Every on-screen number carries
a source (see `../cloud/episode.json` → `sources`), and every beat that is a diagram
rather than a measurement is badged `ILLUSTRATIVE DIAGRAM — NOT TO SCALE`.

| File | Role |
| --- | --- |
| `cloud/film/cloud-weigh-16x9.mp4` | The film: 63.0 s, H.264 High, bt709, AAC stereo, ~11 MB |
| `cloud/film/cloud-weigh-poster.png` | Poster frame (t = 2.9 s) |
| `cloud/film/cloud-weigh-contact-sheet.png` | One still per beat, for review |
| `cloud/episode.json` | The spec: beats, durations, captions, camera names, sources, claim rules |
| `cloud/world.js` | One world in metres + camera framings; the camera glides between them |
| `cloud/scenes.js` | The eight scenes, all drawn from the shared style layer |
| `lib/style.js` | Palette, primitives, easing, the cumulus shape, sky, ground |
| `../render.mjs` | Frame loop → x264, poster, contact sheet, silent audio bed |

## Run it

```sh
npm ci
npm run render:explainer              # film + poster + contact sheet

# stills only (no ffmpeg needed)
FLAT_STILLS=1 FLAT_OUT=.cache/stills node tools/flat-explainer/render.mjs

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
- One episode is built. A second episode should reuse `lib/style.js` and the `style` block
  in `episode.json` unchanged, so the series looks like one world.
