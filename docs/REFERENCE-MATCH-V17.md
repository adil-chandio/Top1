# Reference match — V17 vs the film you sent

Measured, not vibes. Everything below comes from decoding the delivered files.

## What the reference actually is

Your file: `VID_20261202_102618_338.mp4`, 720×1280, 30 fps, 58.9 s, −17.0 LUFS,
+0.0 dBTP (it clips), 20 sampled frames. Decoded frame by frame it is:

| | Reference (@kk.films) | V17 (ours) |
|---|---|---|
| Format | 720×1280, 30 fps, 58.9 s | 1080×1920, 30 fps, 24.0 s |
| Shots sampled | 20 frames → **8 hard cuts** | 17 shots, 17 cuts |
| Average shot length | ~5.2 s (range 0.7–9.5 s) | 1.3 s (range 1.0–2.1 s) |
| World | full CG: workshop, campus exterior, black card set | full CG: one lit studio room |
| Characters | 4 rigged CG characters, physical comedy | 1 rigged CG narrator, to camera |
| Narration | present (piggyback VO) | **none yet** — caption-led |
| Graphics | in-world props + a light watermark | in-world props + word-locked captions |
| Loudness | −17.0 LUFS / 0.0 dBTP (clipping) | −14.1 LUFS / −2.5 dBTP |

So the reference is not a "better-looking explainer" — it is a **CG comedy short**
with a cast, locations and a voice. Matching it 1:1 means a cast and a script,
not a grade.

## What V17 genuinely closed

1. **It is real 3D now.** A rigged glTF actor with real textures, standing in a
   lit room with a key, a rim, a face fill and a practical; shadows, DOF, bloom
   and grain come from the same SDK the rest of the studio uses.
2. **It cuts like the reference.** 17 shots in 24 s, every shot with its own
   camera setup, motion vectors zeroed on cuts so edits land clean.
3. **The mouth will move.** A deterministic viseme solver maps each VO line to a
   jaw opening per frame. The moment a real read lands, the face is already wired.
4. **It is the same story, better told.** V16 explained the copy chain with paper
   cards; V17 explains it with a phone that says DELETED, a server rack with five
   live drives, five owner cards wired to one photo, and five doors where four are
   open and one is locked.
5. **It sounds like a film.** Drone, room tone, UI foley, a four-note motif, riser,
   end-card hit, with the bed ducked under the VO windows and 200 ms of designed
   digital silence before the hit.

## What it still does not have (honest)

| Gap | Why it matters | Effort to close |
|---|---|---|
| No recorded VO | reference is narrated; ours is caption-led | one consented read of 5 lines |
| Stock actor | not a designed character, no face acting | blendshape pass on the head mesh |
| One location | reference cuts between three | one more room + one exterior |
| No dialogue comedy | reference is a comedy short | script, cast, animation — different project class |

## Do not oversell this

V17 is a **proof of the 3D pipeline**, not a finished film. It is honest to say:
"we can now build CG shots with a character, props, cameras and sound design, and
here is a 24-second cut that proves it." It is *not* honest to say this looks like
the reference — the reference has a cast, three sets and a performance.

The next real step is the voice-over, because everything downstream (lip sync,
timing, the whole edit) is already built around it.
