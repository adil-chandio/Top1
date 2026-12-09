# Decision record — a 2D flat-vector grammar for the channel (2026-12-09)

**Question:** the studio is 100% 3D IMAX. Should it also be able to make flat vector
explainers, and if so, on what?

**Decision:** yes — as a separate 2D grammar with its own renderer, not as a mode inside
the 3D pipeline. One episode is built to prove it: *How Much Does a Cloud Weigh?*, 63 s,
16:9, in `tools/flat-explainer/`.

## What prompted it

Two references were given on 2026-12-09:

1. **[huashu-art-motion](https://github.com/alchaincyf/huashu-art-motion)** (MIT) — a coding-agent
   skill: 36 art styles, 9 explainer animation *grammars* (Kurzgesagt, Vox, whiteboard,
   3Blue1Brown, kinetic type, keynote, finance charts…), where a JSON spec renders a
   frame-accurate clip, plus QA gates that block slideshow-like films and score motion,
   smoothness and stability. Its most transferable ideas: **one grammar per narration**,
   **a JSON spec as the source of truth**, **measure the film, don't eyeball it**, and
   **an agent that did not make the film reviews it**.
2. **[Videotto — Kurzgesagt style explainer](https://www.videotto.com/blog/how-to-make-a-kurzgesagt-style-animated-explainer)** —
   the craft rules: one big question; 5–8 beats of 20–30 words; rewrite every line that
   cannot be drawn; **describe the world once** and reuse it; 5–6 colours on deep navy;
   one camera that glides and zooms so scenes feel like one world; hold the last scene.

Neither is copied. No frames, footage, audio or code were taken; the film here is original
geometry rendered from a spec. The grammar and the rules above are the contribution.

## Why a separate pipeline rather than a 3D mode

| | 3D IMAX (`tools/monarch-v6-imax-sdk/`) | 2D flat (`tools/flat-explainer/`) |
| --- | --- | --- |
| Renderer | Three.js + SwiftShader GPU, Playwright | Skia canvas, no browser |
| Cost per minute | 9,008 frames, heavy bootstrap, chunked render | 1,512 frames, 77 s end to end |
| Strength | spectacle, materials, camera physics | clarity of a single idea, scale journeys |
| Reuse | actor rigs, ACES/HDR post, volumetrics | one palette, one shape language, one camera |

A flat explainer gains nothing from HDR or IK rigs, and paying the 3D bootstrap for it
would be waste. AGENTS.md's deprecation ban is about copying *legacy 3D* folders; this
shares no code with them, imports nothing from `tools/monarch-v6-imax-sdk/`, and writes
nothing into it.

## What the first episode proved

- The **camera-zoom-is-the-argument** grammar works: the whole film is one world in metres,
  and the beats are camera moves across scale (1 km cloud → 8 m cube → 20 µm droplet →
  16 km storm). No cuts, no new sets.
- **Rendering must be verified by decoding the MP4**, not by looking at stills. Every bug
  that mattered here (silent culling behind large translations, `roundRect` drawing nothing
  under a flipped transform, `NaN` beat clocks) produced frames that looked plausible in a
  still and wrong in motion. The invariants are now tests.
- **A deterministic frame function is worth the constraint**: any frame can be re-rendered
  in isolation, so review and fixes are cheap.

## What is not decided

- **No narration is rendered.** The script is written and timed but not synthesised; the
  film ships with a silent bed. Whether the channel voices these (and in which language)
  is a channel decision, not a renderer one.
- **No publishing.** Nothing is uploaded, and this does not appear in `public/demos/` or on
  the storefront.
- **No second episode yet.** The next one should reuse `lib/style.js` and the `style` block
  verbatim; if a second episode needs a different palette, that is a series decision and
  should be recorded here first.

## Reusable parameters (for the next episode)

- Palette: `#0a1533` / `#101c46` / `#070e24` sky, accents teal `#3ddcd1`, cyan `#7fe9ff`,
  violet `#8a6cf0`, coral `#ff8a5c`, sun `#ffd166`, white `#f4f8ff`.
- Shapes: no outlines, fully rounded corners, one vertical gradient per mass, clipped inner
  light instead of strokes.
- Type: Nunito 800/900 for statements, 600 for captions, sentence case, ≤ 7 words.
- Beat length: 6–10 s. Film length: 60–75 s for a vertical Shorts cut-down, 63 s here.
- Every on-screen number needs a source entry; illustrative beats need the badge.
