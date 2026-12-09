# Craft notes — what makes these films feel expensive

Every rule below came from research, was measured on a render, and is now either enforced by
`test/flat-explainer.test.js` or implemented in `render.mjs`. Nothing here is a vibe: each
line is something that made a frame or a second measurably better, or fixed something a
viewer actually noticed.

## 1. The cut is the enemy

A hard splice is a frame where nothing moves and nothing is heard. Both read as cheap.

- **The score is longer than the picture.** Every beat's first frame carries a cue within
  120 ms (tested). A cut with no sound is the most conspicuous flaw a mix can have.
- **Reveals instead of cuts.** A beat can declare a `reveal`: the outgoing scene keeps
  playing while the incoming one is wiped in behind a soft, accelerating arc with a rim
  light on the travelling edge. Two draws for under two seconds, and the story changes
  subject inside a camera move.
- **Nothing is ever still.** Even the closing shot has a second animal arriving from the
  far treeline. Constant, slow secondary motion is the single most-cited Kurzgesagt tell,
  and it costs nothing to render.

## 2. Motion has weight, or it has nothing

From the animation principles and from game-feel talks (`Math for Game Programmers:
Juicing Your Cameras With Math`, Squirrel Eiserloh, GDC 2016):

- **Per-key easing, authored per beat.** `settle` (fast in, long landing), `drift` (already
  under way when we cut), `weight` (overshoot and settle), `hold` (tension before a
  commit). The camera never moves linearly; linear reads as a render.
- **Anticipation on the wipe.** The reveal pulls back a few pixels before it commits.
- **Trauma shake, not random shake.** Each impact in the score adds trauma; trauma decays
  non-linearly and shake is `trauma²`, sampled from smooth value noise on three seeds
  (translation x/y, roll). Random per-frame offsets read as a fault; noise reads as a hand
  on a mount. Small hits are invisible, big hits move the frame.
- **The punch.** On an impact the lens kicks in by up to 2.8% of the frame width and
  recovers with the trauma — the difference between a camera that was hit and a camera that
  noticed it was hit.
- **Exposure dip.** Trauma closes the exposure for a few frames. It is the oldest impact
  trick in the book and the one a physically-correct render always forgets.
- **180° shutter.** A frame is the mean of three sub-frames sampled across half a frame of
  camera time, so the blur lands on the move and leaves the flat art crisp.

## 3. Depth on a flat canvas

- **Parallax by projection.** `layer(ctx, cam, W, H, 0.82, …)` scales the projection about
  the frame centre, so a background moves at 82% of the camera's speed. One line of maths;
  the frame stops looking like a diagram.
- **Two lights per sphere.** Every globe gets a hard specular, a soft bloom and a rim light
  from the opposite side. A single radial gradient reads as a sticker.
- **Focus pulls.** When one micrograph is chosen out of the sheet, the sheet dims and the
  plate lifts on a shadow. Depth is contrast, not blur.

## 4. Sound: layer, duck, and then get out of the way

- **Every impact is a stack.** A low end (`sub`), a body (`boom`), and an attack
  (`metal`) within 80 ms of each other — tested. A single sample per hit is the sound of a
  placeholder.
- **Reverse suck before the hit.** The room arrives before the event; tension with no dead
  time (production-expert, *5 tasty ear candy tips*).
- **Sidechain the beds under every impact.** Without the duck a drop fights the music and
  sounds weaker than it is. With it, the same hit reads twice as heavy.
- **One pattern interrupt, used once.** A rhythmic chop at 4.75 s. Used twice it becomes a
  tic; used once it resets attention.
- **Mix for a phone, not for headphones.** The beds are sub-heavy by nature, so the master
  chain is a tilt: highpass 45 Hz, low shelf −5.5 dB, presence +3.5 dB at 2.6 kHz, then
  two limiters around a linear two-pass loudnorm. Target −14 LUFS, true peak under −1 dBTP.
  Octave balance is checked every render (31 Hz…8 kHz inside 12 dB).

## 5. Attention is a loop, not a montage

From the retention literature (Loewenstein's information-gap theory; MrBeast's own
production notes as reported: re-engagement beats at roughly the one-third and two-thirds
marks, cool opens, half a second of silence before a reveal):

- **The hook is a question with a promise**, opened in the first two seconds ("Why were
  insects huge?") and closed only at 34.5 s ("No predators. No ceiling.").
- **Three-beat ladder per statement:** claim, measurement, refutation. Each one ends on a
  sound and hands the eye a new subject.
- **A near-silent second before the number.** The 1% figure lands with almost no bed under
  it, which is what makes it feel like evidence instead of a claim.

## Sources

- Squirrel Eiserloh, *Math for Game Programmers: Juicing Your Cameras With Math*, GDC 2016
  (trauma, `trauma²`, noise over random, translational + rotational).
- Roystan, *Camera Shake* (implementation, perlin sampling, trauma exponent).
- Production Expert, *5 Tasty Ear Candy Tips* (reverse suck, short risers, gated breaks).
- Audient, *Ear Candy Production Tips* (sub drops, high-frequency punctuation, 50–60 Hz
  highpass before a sub that could overwhelm).
- Unison, *How to Create Risers* (layered risers, staggered layer peaks).
- Mark Studios / Channel Farm / Video Intelligen (2026) on retention: open loops, pattern
  interrupts every 2–3 minutes, re-engagement beats, "a half-second of silence before a
  reveal", "keep music beds consistent across a cut".
- The 12 principles (Thomas & Johnston, *The Illusion of Life*) as applied to motion design:
  anticipation, overshoot and settle, follow-through, staggered secondary action.
