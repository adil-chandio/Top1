// The score for "Why Were Insects Huge?" — warm, slow, hypnotic. Not a sound-design demo.
//
// The v3 sheet was all impact and no music: metal clangs, a stutter, ticks up at 3 kHz, and
// a pump on every hit. Measured, it was 60% below 120 Hz and 16% above 2 kHz with almost
// nothing between 800 Hz and 2 kHz — mud plus hiss, which is exactly what "robotic" sounds
// like. This sheet is the opposite, and it is deliberate:
//
//  - MUSIC FIRST. Every beat is a chord, played on soft mallet, bowl and harp over a pad.
//    The melody is four notes (D4 F4 A4 D5); it opens the film, returns in the rewrite, and
//    resolves on the bowl under the last line. That is the thing an audience hums.
//  - NO INHARMONIC METAL, NO STUTTER. Both read as machinery. The "armour" is a bowl.
//  - IMPACTS ARE FEW. Eight, at the frames that change the argument, each one a low boom
//    plus a sub. Everything else is a soft attack, so the ears never brace.
//  - ASMR LAYER. Filtered breath, wing flutter, water. Present, never loud: the sound of a
//    room rather than a sound effect.
//  - D MINOR, resolving to a bare open fifth, so the ending stays open.

const B = {
  hook: 0,
  eye: 6,
  breath: 12,
  refute: 18.5,
  rewrite: 26.5,
  hold: 34.5,
};
const END = 40;

const hit = (at, gain = 0.5, opts = {}) => ({ at, kind: 'boom', dur: 1.6, gain, opts });
const sub = (at, gain = 0.26, opts = {}) => ({ at, kind: 'sub', dur: 1.5, gain, opts });
const mallet = (at, note, gain = 0.52, soft = 0.6) => ({ at, kind: 'marimba', dur: 1.3, gain, opts: { note, soft } });
const ring = (at, note, gain = 0.46, dur = 4.2) => ({ at, kind: 'bowl', dur, gain, opts: { note } });
const pluck = (at, note, gain = 0.42, dur = 1.7, pan = 0) => ({ at, kind: 'harp', dur, gain, pan, opts: { note } });
const air = (at, dur = 4, gain = 0.3, opts = {}) => ({ at, kind: 'breath', dur, gain, opts });
const wing = (at, dur = 3.2, gain = 0.22, pan = 0) => ({
  at, kind: 'buzz', dur, gain, pan, opts: { hz: 2.4, base: 120, level: 0.13, glide: 0.03 },
});
const suck = (at, gain = 0.3, dur = 1.2) => ({ at: at - dur, kind: 'suck', dur, gain, opts: { from: 300, to: 2600 } });

/** The motif: D4 F4 A4 D5. Soft, even, no accent — it is a memory, not a fanfare. */
const MOTIF = ['D5', 'F5', 'A5', 'D6'];
const motif = (at, step = 0.62, gain = 0.26, octave = 0) => MOTIF.map((n, i) => (
  mallet(at + i * step, n.replace(/\d/, (d) => String(Number(d) + octave)), gain - i * 0.02)
));

export const meganScore = {
  duration: END,
  seed: 26,

  // tape, then a hall, then a gentle stereo lift. No hard pumping anywhere.
  master: { peak: 0.9, drive: 0.34, width: 1.22, wet: 0.34, tail: 3.4, damp: 0.42, targetRmsDb: -14.5 },

  harmony: [
    // --- HOOK: the swamp at night. A low open fifth under a D minor add9, breathing.
    { at: B.hook, dur: 6.4, notes: ['A1', 'E2'], level: 0.12, cutoff: 900, breathe: 0.3 },
    { at: B.hook, dur: 6.2, notes: ['D3', 'A3', 'F4'], level: 0.62, cutoff: 2400, breathe: 0.34 },

    // --- EYE: the chord opens upward as the animal fills the frame. No new notes, more air.
    { at: B.eye, dur: 6.3, notes: ['D3', 'A3', 'E4'], level: 0.64, cutoff: 2800, breathe: 0.3 },
    { at: B.eye + 0.1, dur: 5.9, notes: ['D3', 'A3'], level: 0.16, cutoff: 900, breathe: 0.24 },

    // --- BREATH: the old answer. A suspended fourth that refuses to resolve (G over C).
    { at: B.breath, dur: 6.6, notes: ['G2', 'D3', 'F3'], level: 0.6, cutoff: 2100, breathe: 0.36 },
    { at: B.breath + 0.3, dur: 6.0, notes: ['G2', 'D3'], level: 0.14, cutoff: 700, breathe: 0.2 },

    // --- REFUTE: almost nothing. The measurement has to land on its own.
    { at: B.refute, dur: 8.0, notes: ['Bb2', 'F3'], level: 0.3, cutoff: 1400, breathe: 0.4 },
    // and then warmth returns under the number, very quietly
    { at: 23.0, dur: 3.4, notes: ['D3', 'A3', 'F4'], level: 0.34, cutoff: 2200, breathe: 0.3 },

    // --- REWRITE: D minor with a raised sixth — dorian, the sound of a door opening.
    { at: B.rewrite, dur: 8.2, notes: ['D3', 'A3', 'B3', 'F4'], level: 0.66, cutoff: 3000, breathe: 0.3 },
    { at: B.rewrite + 0.2, dur: 7.6, notes: ['D3', 'A3'], level: 0.16, cutoff: 800, breathe: 0.22 },

    // --- HOLD: a bare open fifth, no third, thinning out to nothing at the last frame.
    { at: B.hold, dur: 5.6, notes: ['D3', 'A3', 'D4'], level: 0.66, cutoff: 2600, breathe: 0.38 },
    { at: B.hold, dur: 5.4, notes: ['D2', 'A2'], level: 0.1, cutoff: 600, breathe: 0.18 },
  ],

  events: [
    // ============================================================ HOOK (0 - 6)
    // the room arrives before the picture does: a breath, then the opening chord
    air(0.0, 6.4, 0.3, { cutoff: 1200, up: 1 }),
    hit(0.35, 0.5, { f0: 74, f1: 40 }),
    sub(0.35, 0.4),
    ...motif(0.9, 0.66, 0.28),
    ring(0.4, 'D3', 0.3, 5.0),
    wing(1.2, 4.6, 0.2, 0.15),
    // the question lands: a soft low bloom, no clang
    suck(1.55, 0.34, 0.9),
    hit(1.55, 0.62, { f0: 92, f1: 42 }),
    sub(1.55, 0.55),
    ring(1.56, 'A3', 0.26, 4.6),
    mallet(1.62, 'D4', 0.2),
    pluck(2.4, 'A3', 0.2, 2.0, -0.25),
    // a water drip, far off and to the right
    mallet(3.15, 'A5', 0.08, 0.9),
    pluck(3.4, 'F4', 0.16, 1.8, 0.3),
    air(3.6, 2.4, 0.16, { cutoff: 1800, up: 0 }),
    // the second animal crosses low and fast: a wingbeat, not an event
    wing(3.3, 2.6, 0.14, -0.3),

    // ============================================================ EYE (6 - 12)
    suck(6.0, 0.4, 1.2),
    hit(6.0, 0.6, { f0: 108, f1: 46 }),
    sub(6.0, 0.5),
    ring(6.02, 'D4', 0.3, 5.2),
    // the facets resolve: three soft notes, not seven ticks
    mallet(6.55, 'A4', 0.2),
    mallet(7.25, 'D5', 0.18),
    mallet(7.95, 'F5', 0.14),
    wing(6.2, 5.4, 0.13, -0.2),
    air(6.6, 4.6, 0.18, { cutoff: 2100, up: 1 }),
    pluck(8.6, 'D4', 0.2, 2.2, -0.2),
    pluck(9.1, 'A4', 0.19, 2.2, 0.2),
    mallet(9.6, 'F5', 0.13),
    // "70 cm across" — one clean bell, then the chord holds
    ring(9.7, 'A4', 0.22, 4.0),
    air(10.2, 2.2, 0.14, { cutoff: 2600, up: 0 }),

    // ============================================================ BREATH (12 - 18.5)
    suck(12.0, 0.34, 1.0),
    hit(12.0, 0.55, { f0: 82, f1: 40 }),
    sub(12.0, 0.5),
    ring(12.02, 'G3', 0.24, 4.4),
    // air drawn in: five breaths, one per pulse, on the beat grid
    ...[0, 1, 2, 3, 4].map((i) => air(12.55 + i * 0.44, 0.8, 0.16, { cutoff: 1500 + i * 120, up: 1 })),
    mallet(13.1, 'D4', 0.16),
    // the claim card lands: warm, not struck
    suck(13.9, 0.36, 1.0),
    hit(13.9, 0.6, { f0: 100, f1: 42 }),
    sub(13.9, 0.56),
    ring(13.92, 'F3', 0.26, 4.2),
    mallet(14.0, 'C4', 0.18),
    mallet(14.2, 'F4', 0.16),
    air(14.4, 2.6, 0.16, { cutoff: 1300, up: 1 }),
    pluck(15.0, 'D4', 0.16, 2.0, -0.3),
    pluck(15.5, 'G4', 0.14, 2.0, 0.25),
    air(15.6, 2.4, 0.14, { cutoff: 1000, up: 0 }),
    wing(16.0, 2.4, 0.11, 0.1),

    // ============================================================ REFUTE (18.5 - 26.5)
    // the reveal: a breath that rises into the sheet of images, no clang
    { at: 18.05, kind: 'suck', dur: 2.4, gain: 0.34, opts: { from: 260, to: 2200 } },
    air(18.5, 3.0, 0.2, { cutoff: 2400, up: 1 }),
    // a page of evidence, one soft strike per row of tiles — the sheet breathing, not ticking
    ...[0.0, 0.16, 0.32, 0.5, 0.7].map((d, i) => mallet(18.5 + d, ['D4', 'F4', 'A4', 'C5', 'D5'][i], 0.1, 0.8)),
    ring(18.55, 'Bb3', 0.2, 5.0),
    // near-silence: only the room, and a heartbeat under it
    air(20.0, 1.4, 0.12, { cutoff: 800, up: 0 }),
    // THE NUMBER: a sub bloom, a bowl, and nothing else for a beat
    suck(20.6, 0.42, 1.2),
    sub(20.6, 0.7),
    hit(20.6, 0.62, { f0: 86, f1: 38 }),
    ring(20.62, 'Bb3', 0.34, 6.0),
    mallet(20.62, 'D5', 0.16, 0.5),
    // the flat line: a single low note held, thinning
    ring(22.6, 'F2', 0.2, 4.2),
    air(23.4, 2.6, 0.14, { cutoff: 900, up: 1 }),
    // the lowest point in the film, then the floor drops out
    hit(23.6, 0.42, { f0: 62, f1: 34 }),
    sub(23.6, 0.5, { f0: 84, f1: 28 }),

    // ============================================================ REWRITE (26.5 - 34.5)
    suck(26.5, 0.44, 1.3),
    hit(26.5, 0.62, { f0: 104, f1: 44 }),
    sub(26.5, 0.6),
    ring(26.52, 'D4', 0.28, 5.0),
    // the motif comes back, a fifth higher: the same tune, a different answer
    ...motif(27.0, 0.5, 0.24, -1),
    pluck(27.4, 'A3', 0.18, 2.2, -0.28),
    // the two absences arrive, softly
    mallet(28.0, 'F4', 0.12, 0.8),
    mallet(28.35, 'C5', 0.11, 0.8),
    air(28.0, 3.6, 0.16, { cutoff: 1600, up: 1 }),
    // the strike: two low blooms and a bowl, not two clangs
    suck(29.3, 0.3, 0.8),
    hit(29.3, 0.5, { f0: 74, f1: 40 }),
    sub(29.3, 0.5),
    ring(29.32, 'A3', 0.22, 4.0),
    hit(29.55, 0.44, { f0: 70, f1: 38 }),
    sub(29.55, 0.42),
    ring(29.57, 'D4', 0.2, 4.0),
    // the build to the last line: air, not a riser sweep
    air(31.0, 3.2, 0.24, { cutoff: 2600, up: 1 }),
    mallet(31.2, 'D5', 0.14),
    mallet(31.9, 'F5', 0.12),
    pluck(32.6, 'A4', 0.2, 2.4, 0.2),
    wing(32.4, 2.0, 0.1, -0.15),

    // ============================================================ HOLD (34.5 - 40)
    suck(34.5, 0.5, 1.6),
    hit(34.5, 0.66, { f0: 96, f1: 38 }),
    sub(34.5, 0.68),
    ring(34.52, 'D3', 0.34, 5.4),
    // the resolution: the motif's last note, once, and the chord it belongs to
    mallet(34.56, 'D5', 0.2, 0.4),
    ring(35.2, 'A3', 0.2, 4.4),
    air(34.6, 5.2, 0.22, { cutoff: 1900, up: 0 }),
    wing(35.0, 4.6, 0.12, 0.15),
    pluck(36.2, 'D4', 0.18, 3.0, -0.15),
    pluck(37.0, 'A4', 0.16, 3.0, 0.15),
    // the last two heartbeats, spaced wide, then nothing at all
    { at: 37.9, kind: 'heartbeat', dur: 0.85, gain: 0.34, opts: { f: 52 } },
    { at: 38.9, kind: 'heartbeat', dur: 0.8, gain: 0.26, opts: { f: 49 } },
    // the room lets go
    air(38.6, 1.6, 0.1, { cutoff: 700, up: 0 }),
  ],
};

export default meganScore;
