// The score for "Why Were Insects Huge?" — a cue sheet, not a loop.
//
// Rules this sheet follows, learned from how the reference films are built:
//  - harmony never rests: the drone moves with the story (D minor home, the old answer
//    sits on a suspended fourth, the refutation drops to a minor sixth, the rewrite
//    resolves, the hold is a bare open fifth);
//  - every visual event gets a sound on the same frame, and nothing else does;
//  - quiet is part of the design: the refutation's number lands in near-silence, which is
//    what makes it feel like evidence rather than a claim;
//  - everything is generated, so the film stays deterministic and licence-free.

const B = {
  hook: 0,
  eye: 6,
  breath: 12,
  refute: 18.5,
  rewrite: 26.5,
  hold: 34.5,
};
const END = 40;

/** A hit, timed to the frame the thing appears. */
const hit = (at, gain = 0.9, opts = {}) => ({ at, kind: 'boom', dur: 1.5, gain, opts });
const tick = (at, pan = 0, gain = 0.5) => ({ at, kind: 'tick', dur: 0.05, gain, pan });
const wsh = (at, gain = 0.55, up = true, dur = 0.9, pan = 0) => ({ at, kind: 'whoosh', dur, gain, pan, opts: { up } });

export const meganScore = {
  duration: END,
  seed: 26,
  master: { peak: 0.9, drive: 1.18, wet: 0.3 },

  harmony: [
    // the swamp: D minor, dark and wide, pulsing at a resting heartbeat
    { at: B.hook, dur: 6.6, note: 'D1', fifth: 1.5, level: 0.42, cutoff: 380, pulse: 0.9 },
    // the animal: a fifth opens up, brighter
    { at: B.eye, dur: 6.4, note: 'D1', fifth: 1.5, level: 0.36, cutoff: 520, pulse: 0.7 },
    { at: B.eye + 0.1, dur: 6.0, note: 'A3', fifth: 1.5, level: 0.2, cutoff: 1400 },
    // the old answer: a suspended fourth that refuses to resolve, because the answer is wrong
    { at: B.breath, dur: 7.0, note: 'G1', fifth: 1.5, level: 0.4, cutoff: 440, pulse: 0.9 },
    { at: B.breath + 0.2, dur: 6.6, note: 'C4', fifth: 1.25, level: 0.18, cutoff: 1200 },
    // the measurement: almost nothing. The number has to land alone.
    { at: B.refute, dur: 8.2, note: 'Bb1', fifth: 1.5, level: 0.3, cutoff: 300 },
    // the rewrite: D minor with a raised sixth, the sound of a door opening
    { at: B.rewrite, dur: 8.4, note: 'D1', fifth: 1.5, level: 0.38, cutoff: 620, pulse: 0.85 },
    { at: B.rewrite + 0.4, dur: 7.6, note: 'B3', fifth: 1.33, level: 0.16, cutoff: 1600 },
    // the hold: a bare open fifth, no third, so it never closes
    { at: B.hold, dur: 5.6, note: 'D1', fifth: 1.5, level: 0.4, cutoff: 520 },
  ],

  events: [
    // --- HOOK: the world appears, then the question lands
    { at: 0.05, kind: 'air', dur: 6.2, gain: 0.85, opts: { level: 0.16, cutoff: 460 } },
    hit(0.35, 0.55, { f0: 70, f1: 38 }),                    // the swamp settles into frame
    wsh(0.2, 0.35, true, 2.2, -0.4),
    { at: 0.85, kind: 'shimmer', dur: 2.6, gain: 0.5, opts: { root: 660, level: 0.2 } },
    // a wingbeat crosses high above, left to right, exactly as the shape crosses the moon
    { at: 1.15, kind: 'buzz', dur: 4.6, gain: 0.34, pan: 0.1, opts: { hz: 3, base: 165, level: 0.22, glide: 0.06 } },
    tick(1.5, -0.5), tick(1.62, 0.1), tick(1.74, 0.45),     // the title's underline unrolls
    hit(1.55, 1.0, { f0: 96, f1: 40 }),                      // the question lands
    { at: 1.55, kind: 'bell', dur: 2.4, gain: 0.55, pan: 0.2, opts: { note: 'A4', level: 0.4 } },
    { at: 3.4, kind: 'riser', dur: 2.4, gain: 0.4, opts: { f0: 150, f1: 720, level: 0.4 } },

    // --- EYE: the animal, in close-up
    hit(6.0, 0.7, { f0: 120, f1: 46 }),
    wsh(6.0, 0.5, true, 1.0),
    { at: 6.15, kind: 'buzz', dur: 5.6, gain: 0.22, pan: -0.15, opts: { hz: 3, base: 210, level: 0.14 } },
    /* the facets resolve, one soft tick per ring */ ...Array.from({ length: 7 }, (_, i) => (
      tick(6.55 + i * 0.16, -0.6 + i * 0.2, 0.28 + i * 0.02)
    )),
    { at: 7.9, kind: 'shimmer', dur: 3.2, gain: 0.55, opts: { root: 990, level: 0.16 } },
    { at: 9.6, kind: 'bell', dur: 2.6, gain: 0.5, opts: { note: 'D5', level: 0.35 } },
    { at: 10.4, kind: 'swellpad', dur: 1.8, gain: 0.5, opts: { note: 'A3', level: 0.24 } },

    // --- BREATH: the tube, air moving, the old answer
    hit(12.0, 0.6, { f0: 84, f1: 40 }),
    /* air drawn in, five pulses, exactly on the droplets */ ...Array.from({ length: 5 }, (_, i) => ({
      at: 12.6 + i * 0.42, kind: 'whoosh', dur: 0.55, gain: 0.26, pan: -0.3 + i * 0.15, opts: { up: true },
    })),
    { at: 13.1, kind: 'tick', dur: 0.05, gain: 0.4, pan: -0.2 },
    /* the claim card: struck, and it sounds struck */
    hit(13.9, 0.95, { f0: 104, f1: 42, click: 0.4 }),
    { at: 13.9, kind: 'bell', dur: 1.8, gain: 0.35, opts: { note: 'G4', level: 0.3 } },
    tick(14.1, -0.4, 0.45), tick(14.28, 0.4, 0.45),
    { at: 15.6, kind: 'riser', dur: 2.4, gain: 0.36, opts: { f0: 140, f1: 600 } },

    // --- REFUTE: the micrograph sheet, then near-silence, then the number
    wsh(18.5, 0.55, false, 1.2, 0),
    /* the tiles arriving, thinning out as the argument tightens */ ...Array.from({ length: 22 }, (_, i) => (
      tick(18.55 + i * 0.055, -0.7 + (i % 7) * 0.22, 0.16)
    )),
    hit(20.6, 0.85, { f0: 88, f1: 36 }),
    { at: 20.6, kind: 'bell', dur: 3.0, gain: 0.6, opts: { note: 'Bb4', level: 0.34 } },
    // a held, thinning tone under the flat line: the sound of a claim losing its footing
    { at: 22.6, kind: 'swellpad', dur: 3.6, gain: 0.42, opts: { note: 'F3', level: 0.2 } },
    hit(23.6, 0.5, { f0: 62, f1: 34 }),

    // --- REWRITE: the card swaps, the ghosts arrive, the strike
    hit(26.5, 0.9, { f0: 110, f1: 44 }),
    wsh(26.9, 0.5, true, 0.8),
    { at: 27.2, kind: 'bell', dur: 2.2, gain: 0.45, pan: 0.25, opts: { note: 'D5', level: 0.3 } },
    hit(27.2, 0.55, { f0: 132, f1: 50 }),
    /* the two absences arrive */ hit(28.0, 0.45, { f0: 150, f1: 60 }), hit(28.35, 0.45, { f0: 140, f1: 58 }),
    { at: 28.0, kind: 'air', dur: 4.0, gain: 0.5, opts: { level: 0.12, cutoff: 900 } },
    /* the strikes: two, hard, on the frame the cross lands */ hit(29.3, 0.8, { f0: 74, f1: 40, click: 0.5 }),
    hit(29.55, 0.8, { f0: 70, f1: 38, click: 0.5 }),
    { at: 29.3, kind: 'tick', dur: 0.05, gain: 0.5, pan: -0.6 },
    { at: 29.55, kind: 'tick', dur: 0.05, gain: 0.5, pan: 0.6 },
    { at: 31.0, kind: 'riser', dur: 3.4, gain: 0.5, opts: { f0: 130, f1: 780, level: 0.42 } },

    // --- HOLD: the line, the fly, and a landing
    hit(34.5, 1.0, { f0: 98, f1: 38, click: 0.4 }),
    { at: 34.5, kind: 'bell', dur: 3.2, gain: 0.55, opts: { note: 'D4', level: 0.34 } },
    { at: 34.5, kind: 'shimmer', dur: 4.2, gain: 0.5, opts: { root: 880, level: 0.14 } },
    { at: 34.6, kind: 'buzz', dur: 5.2, gain: 0.26, pan: 0.15, opts: { hz: 3, base: 175, level: 0.15, glide: -0.04 } },
    { at: 36.0, kind: 'swellpad', dur: 3.8, gain: 0.4, opts: { note: 'D3', level: 0.2 } },
    /* the last heartbeat, then nothing */ { at: 38.0, kind: 'heartbeat', dur: 0.8, gain: 0.55, opts: { f: 54 } },
    { at: 38.75, kind: 'heartbeat', dur: 0.7, gain: 0.4, opts: { f: 51 } },
  ],
};

export default meganScore;
