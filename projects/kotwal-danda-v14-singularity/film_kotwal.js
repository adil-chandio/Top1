import * as THREE from 'three';
import { FPS, TOTAL_FRAMES } from './film_kotwal_world.js';

/**
 * KOTWAL / DANDA — V14.0 Singularity director.
 *
 * 40.000s, 1200 frames @ 30fps, 23 shots / 6 beats.
 *
 * CUT LIST (f0..f1 inclusive-exclusive, seconds in brackets):
 *  B1  ANDHA                    0.52  -  3.06  VO_01
 *   S01  0     -  45   [0.00-1.50]   bullet-time cane fall, frame zero hook
 *   S02  45    -  92   [1.50-3.07]   impact, he does not flinch
 *  B2  SAHARA                   3.06  - 13.62  VO_02, VO_03
 *   S03  92    - 146   [3.07-4.87]   macro: his hand on the grip
 *   S04  146   - 200   [4.87-6.67]   WS: the underpass swallows him
 *   S05  200   - 253   [6.67-8.43]   OTS: cane finds the brick stub
 *   S06  253   - 306   [8.43-10.20]  MS: the three taps
 *   S07  306   - 362   [10.20-12.07] tracking: the bucket, 2.4cm clear
 *   S08  362   - 409   [12.07-13.63] ECU: the worn grip tape
 *  B3  ILAJ                    13.62 - 20.10  VO_04
 *   S09  409   - 458   [13.63-15.27] the last tap, then silence
 *   S10  458   - 510   [15.27-17.00] ward, tungsten, the slit of daylight
 *   S11  510   - 552   [17.00-18.40] the shing: light enters his eye
 *   S12  552   - 600   [18.40-20.00] cross-section: the cane sliced open
 *  B4  KAAMYAB                 20.10 - 24.52  VO_05, VO_06
 *   S13  600   - 645   [20.00-21.50] he stands. unaided. first time.
 *   S14  645   - 700   [21.50-23.33] he looks at the cane. no recognition.
 *   S15  700   - 736   [23.33-24.53] he picks it up. the way you pick up trash.
 *  B5  KACHRA                  24.52 - 32.10  VO_07
 *   S16  736   - 780   [24.53-26.00] lane, he walks without it
 *   S17  780   - 826   [26.00-27.53] the cane is behind him on the kerb
 *   S18  826   - 874   [27.53-29.13] drop: the throw
 *   S19  874   - 916   [29.13-30.53] WTF#2: blueprint rewind, refused
 *   S20  916   - 963   [30.53-32.10] the lid. it does not close.
 *  B6  DANDA                   32.10 - 40.00  VO_08
 *   S21  963   -1012   [32.10-33.73] bin interior: the cane, alone
 *   S22 1012   -1060   [33.73-35.33] the filament goes out
 *   S23 1060   -1200   [35.33-40.00] the lane, empty, and it is still not angry
 *
 * The film's one visual argument: the cane is lit amber for 35 of 40 seconds.
 * At 35.33s the amber leaves the frame and nothing replaces it. That is the
 * ending. No title card, no slow push-in on a face.
 */

const AMBER = 0xffb703;

// Cubic-bezier curves from reference 09. Nothing here is linear.
const CURVES = {
  inShot: [0.65, 0.0, 0.1, 1.0],
  intoCut: [0.80, 0.0, 0.1, 1.0],
  outOfCut: [0.05, 0.85, 0.3, 1.0],
};

function bezier(p1x, p1y, p2x, p2y) {
  const cx = 3.0 * p1x;
  const bx = 3.0 * (p2x - p1x) - cx;
  const ax = 1.0 - cx - bx;
  const cy = 3.0 * p1y;
  const by = 3.0 * (p2y - p1y) - cy;
  const ay = 1.0 - cy - by;
  const sx = (t) => ((ax * t + bx) * t + cx) * t;
  const sy = (t) => ((ay * t + by) * t + cy) * t;
  const dsx = (t) => (3.0 * ax * t + 2.0 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const e = sx(t) - x;
      const d = dsx(t);
      if (Math.abs(e) < 1e-6 || Math.abs(d) < 1e-7) break;
      t -= e / d;
    }
    return sy(Math.min(1, Math.max(0, t)));
  };
}

const ease = {
  inShot: bezier(...CURVES.inShot),
  intoCut: bezier(...CURVES.intoCut),
  outOfCut: bezier(...CURVES.outOfCut),
};

// ---------------------------------------------------------------------------
// Shot table. pos/look are [x,y,z]. Ozu: camera height is either 0.72m
// (seated eye) or 0.34m (floor). Never 1.6m. Deakins: one motivated source.
// ---------------------------------------------------------------------------
const SHOTS = [
  {
    id: 'S01', set: 'SET_A', f0: 0, f1: 45,
    size: 'ECU', lens: 100,
    pos0: [-0.34, 0.62, 0.86], pos1: [-0.16, 0.40, 0.62],
    look0: [0.06, 0.52, -0.20], look1: [0.02, 0.36, -0.34],
    roll0: -0.055, roll1: 0.030,
    focus: 0.78, aperture: 0.0052,
    cane: 'fall',
    note: 'frame zero. no context. the cane is already halfway to the ground.',
  },
  {
    id: 'S02', set: 'SET_A', f0: 45, f1: 92,
    size: 'MCU', lens: 85,
    pos0: [0.44, 0.68, 1.34], pos1: [0.36, 0.66, 1.20],
    look0: [0.0, 0.90, 0.0], look1: [0.0, 0.94, -0.02],
    roll0: 0.012, roll1: -0.008,
    focus: 1.42, aperture: 0.0040,
    cane: 'ground',
    note: 'it lands. he does not flinch. he already knew where it was.',
  },
  {
    id: 'S03', set: 'SET_A', f0: 92, f1: 146,
    size: 'ECU', lens: 120,
    pos0: [0.20, 0.86, 0.66], pos1: [0.16, 0.83, 0.58],
    look0: [-0.10, 0.94, 0.14], look1: [-0.09, 0.95, 0.12],
    roll0: 0.0, roll1: 0.006,
    focus: 0.48, aperture: 0.0060,
    cane: 'grip',
    note: 'macro on his hand on the grip. four fingers, no thumb. this is how he holds it.',
  },
  {
    id: 'S04', set: 'SET_A', f0: 146, f1: 200,
    size: 'WS', lens: 24,
    pos0: [2.55, 0.72, 5.10], pos1: [2.20, 0.66, 4.35],
    look0: [-0.30, 0.86, 0.20], look1: [-0.34, 0.90, 0.10],
    roll0: -0.020, roll1: -0.014,
    focus: 5.40, aperture: 0.0016,
    cane: 'walk',
    note: 'the underpass swallows him. he is 1/9 of the frame height. the lamp is the only warm thing.',
  },
  {
    id: 'S05', set: 'SET_A', f0: 200, f1: 253,
    size: 'MS', lens: 50,
    pos0: [-1.86, 0.52, 0.94], pos1: [-1.52, 0.55, 0.72],
    look0: [-0.42, 0.14, 0.42], look1: [-0.44, 0.10, 0.36],
    roll0: 0.018, roll1: -0.010,
    focus: 1.15, aperture: 0.0038,
    cane: 'stub',
    note: 'over his shoulder at floor level. the cane finds the brick stub before he does.',
  },
  {
    id: 'S06', set: 'SET_A', f0: 253, f1: 306,
    size: 'MS', lens: 40,
    pos0: [0.92, 0.44, 1.02], pos1: [0.72, 0.42, 0.86],
    look0: [0.04, 0.30, 0.18], look1: [0.02, 0.26, 0.12],
    roll0: 0.0, roll1: 0.010,
    focus: 0.95, aperture: 0.0044,
    cane: 'tap',
    note: 'the three taps, one per syllable of har jagah / support / madad.',
  },
  {
    id: 'S07', set: 'SET_A', f0: 306, f1: 362,
    size: 'WS', lens: 28,
    pos0: [-1.05, 0.46, 2.95], pos1: [-0.92, 0.44, 2.62],
    look0: [0.30, 0.66, 0.10], look1: [0.34, 0.68, 0.02],
    roll0: 0.030, roll1: -0.018,
    focus: 2.60, aperture: 0.0022,
    cane: 'clear',
    note: 'the bucket. 2.4cm of clearance. the camera does not know it is close until it is past.',
  },
  {
    id: 'S08', set: 'SET_A', f0: 362, f1: 409,
    size: 'ECU', lens: 135,
    pos0: [-0.06, 0.79, 0.44], pos1: [-0.02, 0.78, 0.38],
    look0: [-0.02, 0.86, 0.06], look1: [-0.02, 0.87, 0.04],
    roll0: -0.010, roll1: 0.008,
    focus: 0.40, aperture: 0.0068,
    cane: 'grip',
    note: 'the tape is flattened where his thumb was. nine years, one thumb.',
  },

  // ---- B3 ILAJ ----
  {
    id: 'S09', set: 'SET_A', f0: 409, f1: 458,
    size: 'MCU', lens: 75,
    pos0: [-0.60, 0.58, 1.60], pos1: [-0.52, 0.56, 1.46],
    look0: [-0.02, 0.72, -0.06], look1: [-0.02, 0.70, -0.10],
    roll0: 0.008, roll1: -0.006,
    focus: 1.30, aperture: 0.0042,
    cane: 'last_tap',
    note: 'the last tap. then the film takes both the tap and the sodium hum away.',
  },
  {
    id: 'S10', set: 'SET_B', f0: 458, f1: 510,
    size: 'WS', lens: 32,
    pos0: [-3.30, 0.74, 2.20], pos1: [-2.90, 0.72, 1.86],
    look0: [-0.20, 1.00, -0.60], look1: [-0.24, 1.02, -0.66],
    roll0: -0.012, roll1: 0.006,
    focus: 3.10, aperture: 0.0020,
    cane: 'kerbside',
    note: 'the ward. tile, tungsten, one bar of daylight. the cane is at the kerb of the frame. he is not holding it.',
  },
  {
    id: 'S11', set: 'SET_B', f0: 510, f1: 552,
    size: 'ECU', lens: 150,
    pos0: [0.72, 1.24, 0.86], pos1: [0.66, 1.21, 0.78],
    look0: [0.10, 1.16, -0.10], look1: [0.09, 1.15, -0.12],
    roll0: 0.004, roll1: -0.004,
    focus: 0.62, aperture: 0.0070,
    cane: 'none',
    note: 'light enters an eye. the pupil closes. that is the whole miracle: a muscle.',
  },
  {
    id: 'S12', set: 'SET_B', f0: 552, f1: 600,
    size: 'MS', lens: 60,
    pos0: [0.30, 0.92, 1.02], pos1: [0.24, 0.90, 0.92],
    look0: [-0.12, 0.62, 0.06], look1: [-0.12, 0.60, 0.04],
    roll0: 0.010, roll1: 0.014,
    focus: 0.92, aperture: 0.0046,
    cane: 'cross_section',
    note: 'V14 cross-section: the cane is sliced along its length. inside: chalk, grit, and palm sweat gone to salt. it did all of that work.',
  },

  // ---- B4 KAAMYAB ----
  {
    id: 'S13', set: 'SET_B', f0: 600, f1: 645,
    size: 'WS', lens: 28,
    pos0: [-2.60, 0.68, 3.20], pos1: [-2.30, 0.70, 2.84],
    look0: [-0.10, 1.00, -0.40], look1: [-0.06, 1.02, -0.46],
    roll0: 0.0, roll1: -0.008,
    focus: 3.40, aperture: 0.0018,
    cane: 'kerbside',
    note: 'he stands up. no hands. first time in nine years. the camera does not celebrate. it just stays wide.',
  },
  {
    id: 'S14', set: 'SET_B', f0: 645, f1: 700,
    size: 'CU', lens: 85,
    pos0: [0.06, 0.96, 0.78], pos1: [0.02, 0.94, 0.70],
    look0: [-0.16, 0.94, 0.02], look1: [-0.18, 0.95, 0.0],
    roll0: 0.006, roll1: -0.010,
    focus: 0.74, aperture: 0.0050,
    cane: 'kerbside',
    note: 'he looks at the cane. there is no recognition in it. this is the betrayal, and it is not cruel — it is administrative.',
  },
  {
    id: 'S15', set: 'SET_B', f0: 700, f1: 736,
    size: 'MS', lens: 45,
    pos0: [0.58, 0.66, 1.28], pos1: [0.50, 0.64, 1.16],
    look0: [-0.06, 0.52, 0.10], look1: [-0.04, 0.48, 0.06],
    roll0: -0.008, roll1: 0.012,
    focus: 1.10, aperture: 0.0042,
    cane: 'picked_up',
    note: 'he picks it up the way you pick up a wrapper. two fingers. by the middle.',
  },

  // ---- B5 KACHRA ----
  {
    id: 'S16', set: 'SET_C', f0: 736, f1: 780,
    size: 'WS', lens: 24,
    pos0: [0.10, 0.70, 4.60], pos1: [0.06, 0.68, 3.90],
    look0: [0.26, 0.92, -1.00], look1: [0.30, 0.94, -1.10],
    roll0: 0.014, roll1: -0.010,
    focus: 4.60, aperture: 0.0016,
    cane: 'carried',
    note: 'the lane. he walks. the walls are 1.4m apart and the camera is inside them.',
  },
  {
    id: 'S17', set: 'SET_C', f0: 780, f1: 826,
    size: 'MS', lens: 50,
    pos0: [-0.52, 0.38, 1.55], pos1: [-0.44, 0.36, 1.32],
    look0: [0.30, 0.42, -1.10], look1: [0.32, 0.48, -1.16],
    roll0: 0.020, roll1: -0.016,
    focus: 1.30, aperture: 0.0036,
    cane: 'dropped_look',
    note: 'low angle. the bin is 1.1m away and it looks 3m tall from here. the cane is a horizontal line.',
  },
  {
    id: 'S18', set: 'SET_C', f0: 826, f1: 874,
    size: 'MCU', lens: 65,
    pos0: [0.86, 0.94, 1.10], pos1: [0.78, 0.90, 0.96],
    look0: [0.14, 0.86, -0.60], look1: [0.16, 0.80, -0.66],
    roll0: -0.016, roll1: 0.022,
    focus: 1.20, aperture: 0.0044,
    cane: 'thrown',
    note: 'the throw. it leaves his hand between two frames. no arc rendered — the arc is in the sound.',
  },
  {
    id: 'S19', set: 'SET_C', f0: 874, f1: 916,
    size: 'CU', lens: 90,
    pos0: [0.28, 0.62, 0.42], pos1: [0.26, 0.60, 0.36],
    look0: [0.30, 0.72, -0.90], look1: [0.30, 0.74, -0.94],
    roll0: 0.010, roll1: -0.014,
    focus: 0.70, aperture: 0.0052,
    cane: 'rewind',
    note: 'WTF#2. the bin rewinds to blueprint and reassembles the cane mid-air for eleven frames. then lets it drop. it offers him the undo and refuses it.',
  },
  {
    id: 'S20', set: 'SET_C', f0: 916, f1: 963,
    size: 'MS', lens: 42,
    pos0: [-0.70, 0.56, 1.42], pos1: [-0.58, 0.52, 1.20],
    look0: [0.26, 0.50, -1.30], look1: [0.28, 0.46, -1.34],
    roll0: -0.012, roll1: 0.016,
    focus: 1.55, aperture: 0.0034,
    cane: 'in_bin',
    note: 'the lid rocks once and stops. it does not close. the film refuses to give him that either.',
  },

  // ---- B6 DANDA ----
  {
    id: 'S21', set: 'SET_C', f0: 963, f1: 1012,
    size: 'CU', lens: 70,
    pos0: [0.34, 0.96, -0.90], pos1: [0.32, 0.94, -0.96],
    look0: [0.30, 0.86, -1.42], look1: [0.30, 0.85, -1.46],
    roll0: 0.008, roll1: -0.006,
    focus: 0.56, aperture: 0.0058,
    cane: 'in_bin_close',
    note: 'inside the bin. the cane is lying across the scrap. the filament is still on. nobody is coming.',
  },
  {
    id: 'S22', set: 'SET_C', f0: 1012, f1: 1060,
    size: 'ECU', lens: 110,
    pos0: [0.24, 0.90, -1.06], pos1: [0.26, 0.88, -1.10],
    look0: [0.30, 0.87, -1.34], look1: [0.30, 0.87, -1.36],
    roll0: -0.004, roll1: 0.004,
    focus: 0.34, aperture: 0.0066,
    cane: 'dying',
    note: 'the filament goes out. not a fade — a filament. it has a last bright moment and then it is a piece of wood.',
  },
  {
    id: 'S23', set: 'SET_C', f0: 1060, f1: 1200,
    size: 'WS', lens: 26,
    pos0: [-0.86, 0.62, 2.10], pos1: [-0.42, 0.58, 1.30],
    look0: [0.22, 0.86, -1.60], look1: [0.24, 0.84, -1.70],
    roll0: 0.0, roll1: 0.0,
    focus: 2.80, aperture: 0.0018,
    cane: 'absent',
    note: 'the lane, empty. 4.67s. the camera does not move on a curve, it just creeps. no title card. amber gone.',
  },
];

// Seam transitions. Dual-FBO Modes from `god_v2_postfx_sdk.js`.
const SEAMS = [
  { cutFrame: 200, halfSpan: 6, mode: 7, outIdx: 3, inIdx: 4, flashTint: AMBER },   // z-portal
  { cutFrame: 458, halfSpan: 7, mode: 8, outIdx: 8, inIdx: 9, flashTint: 0xffd9a0 }, // film burn
  { cutFrame: 600, halfSpan: 6, mode: 5, outIdx: 11, inIdx: 12 },                     // voronoi
  { cutFrame: 736, halfSpan: 6, mode: 8, outIdx: 14, inIdx: 15, flashTint: 0xffc078 },// film burn
  { cutFrame: 826, halfSpan: 5, mode: 7, outIdx: 16, inIdx: 17 },                     // z-portal
  { cutFrame: 963, halfSpan: 6, mode: 6, outIdx: 19, inIdx: 20, flashTint: 0xff9e00 },// bokeh
  { cutFrame: 1060, halfSpan: 9, mode: 8, outIdx: 21, inIdx: 22, flashTint: 0x8a6512 },// burn out
];

// Where the cane lives, per shot. world transforms in metres.
const CANE_PLACEMENT = {
  fall:        { pos: [0.46, 0.92, 0.34], rot: [0.10, 0.20, 1.25] },
  ground:       { pos: [0.50, 0.012, 0.28], rot: [0.24, 0.30, 1.545] },
  grip:         { pos: [0.44, 1.02, 0.24], rot: [0.06, 0.22, 0.14] },
  grip2:        { pos: [0.44, 1.02, 0.24], rot: [0.06, 0.22, 0.14] },
  walk:         { pos: [0.18, 0.52, 0.30], rot: [0.72, 0.0, 0.30] },
  stub:         { pos: [0.10, 0.34, 0.28], rot: [0.60, 0.0, 0.42] },
  tap:          { pos: [0.06, 0.30, 0.26], rot: [0.52, 0.0, 0.50] },
  clear:        { pos: [0.14, 0.36, 0.30], rot: [0.58, 0.0, 0.46] },
  last_tap:     { pos: [0.18, 0.02, 0.42], rot: [0.10, 0.18, 0.30] },
  kerbside:     { pos: [-0.72, 0.012, 0.34], rot: [0.22, 0.62, 1.545] },
  picked_up:    { pos: [0.10, 0.86, 0.10], rot: [0.02, 0.30, 0.30] },
  carried:      { pos: [0.20, 0.62, -0.36], rot: [1.40, 0.10, 0.10] },
  dropped_look: { pos: [0.16, 0.10, -1.52], rot: [0.10, 0.34, 1.545] },
  thrown:       { pos: [0.22, 0.92, -0.50], rot: [0.55, 0.20, 1.10] },
  rewind:       { pos: [0.26, 1.05, -0.88], rot: [0.10, 0.30, 1.40] },
  in_bin:       { pos: [0.30, 0.86, -1.42], rot: [0.32, 0.44, 1.58] },
  in_bin_close: { pos: [0.30, 0.855, -1.44], rot: [0.32, 0.44, 1.58] },
  dying:        { pos: [0.30, 0.855, -1.44], rot: [0.32, 0.44, 1.58] },
  absent:       { pos: [0.30, 0.855, -1.44], rot: [0.32, 0.44, 1.58] },
  none:         { pos: [4.0, -2.0, 4.0], rot: [0, 0, 0] },
};

// Cane state at each shot boundary. The six-state totem.
const CANE_STATE_AT = {
  S01: 'P1_WHOLE', S02: 'P1_WHOLE', S03: 'P1_WHOLE', S04: 'P2_WORN',
  S05: 'P2_WORN', S06: 'P2_WORN', S07: 'P3_GRIP_WORN', S08: 'P3_GRIP_WORN',
  S09: 'P3_GRIP_WORN', S10: 'P3_GRIP_WORN', S11: 'P3_GRIP_WORN', S12: 'P4_CRACKED',
  S13: 'P4_CRACKED', S14: 'P4_CRACKED', S15: 'P5_DOUBT', S16: 'P5_DOUBT',
  S17: 'P5_DOUBT', S18: 'P5_DOUBT', S19: 'P4_CRACKED', S20: 'P5_DOUBT',
  S21: 'P5_DOUBT', S22: 'P6_ABSENT', S23: 'P6_ABSENT',
};

// Actor pose per shot. Position of the body in each set, plus joint euler
// overrides. Feet stay on the floor plane; nothing floats.
const ACTOR_PLACEMENT = {
  S01: { set: 'SET_A', pos: [0.20, 0.0, 0.34], rot: [0, -0.30, 0], visible: true,
         bones: { spine_01: [0.06, 0, 0], spine_02: [0.05, 0, 0], head: [0.10, 0.18, 0] } },
  S02: { set: 'SET_A', pos: [0.18, 0.0, 0.30], rot: [0, -0.26, 0], visible: true,
         bones: { spine_01: [0.04, 0, 0], head: [0.06, 0.22, 0] } },
  S03: { set: 'SET_A', pos: [0.20, 0.0, 0.14], rot: [0, -0.35, 0], visible: true,
         bones: { spine_02: [0.10, 0.06, 0], head: [0.14, 0.30, 0] } },
  S04: { set: 'SET_A', pos: [-0.10, 0.0, -0.60], rot: [0, 0.12, 0], visible: true,
         bones: { spine_01: [0.03, 0, 0], head: [0.05, 0.10, 0] } },
  S05: { set: 'SET_A', pos: [-0.20, 0.0, 0.20], rot: [0, -0.10, 0], visible: true,
         bones: { spine_01: [0.05, 0, 0], head: [0.20, 0.14, 0] } },
  S06: { set: 'SET_A', pos: [0.08, 0.0, -0.16], rot: [0, 0.0, 0], visible: true,
         bones: { spine_01: [0.04, 0, 0], head: [0.10, 0.0, 0] } },
  S07: { set: 'SET_A', pos: [0.10, 0.0, -0.34], rot: [0, 0.06, 0], visible: true,
         bones: { spine_01: [0.03, 0, 0], head: [0.06, 0.08, 0] } },
  S08: { set: 'SET_A', pos: [0.20, 0.0, 0.10], rot: [0, -0.35, 0], visible: true,
         bones: { spine_02: [0.08, 0.04, 0], head: [0.12, 0.24, 0] } },
  S09: { set: 'SET_A', pos: [0.06, 0.0, -0.10], rot: [0, 0.02, 0], visible: true,
         bones: { spine_01: [0.05, 0, 0], head: [0.08, 0.04, 0] } },
  // SET_B: he is sitting on the stool at (-0.34, 0.52, 0.30)
  S10: { set: 'SET_B', pos: [-0.34, -0.26, 0.30], rot: [0, 1.25, 0], visible: true, seated: true, seated: true,
         bones: { thigh_l: [1.42, 0, 0], thigh_r: [1.42, 0, 0], shin_l: [-1.50, 0, 0], shin_r: [-1.50, 0, 0] } },
  S11: { set: 'SET_B', pos: [-0.34, -0.26, 0.30], rot: [0, 1.52, 0], visible: true, seated: true, seated: true,
         bones: { thigh_l: [1.42, 0, 0], thigh_r: [1.42, 0, 0], shin_l: [-1.50, 0, 0], shin_r: [-1.50, 0, 0], head: [-0.14, 0, 0.06] } },
  S12: { set: 'SET_B', pos: [-0.34, -0.26, 0.30], rot: [0, 1.34, 0], visible: true, seated: true, seated: true,
         bones: { thigh_l: [1.42, 0, 0], thigh_r: [1.42, 0, 0], shin_l: [-1.50, 0, 0], shin_r: [-1.50, 0, 0], head: [-0.20, 0, 0] } },
  S13: { set: 'SET_B', pos: [-0.34, 0.0, 0.30], rot: [0, 1.30, 0], visible: true,
         bones: { spine_01: [0.02, 0, 0], head: [-0.02, 0, 0] } },
  S14: { set: 'SET_B', pos: [-0.16, 0.0, 0.44], rot: [0, 1.90, 0], visible: true,
         bones: { head: [-0.30, -0.28, 0.10], spine_02: [0.08, 0, 0] } },
  S15: { set: 'SET_B', pos: [-0.10, 0.0, 0.30], rot: [0, 1.66, 0], visible: true,
         bones: { spine_02: [0.34, 0, 0], head: [0.34, 0, 0.04], lowerarm_r: [0.60, 0, 0] } },
  S16: { set: 'SET_C', pos: [0.04, 0.0, -0.10], rot: [0, -0.10, 0], visible: true,
         bones: { spine_01: [0.02, 0, 0] } },
  S17: { set: 'SET_C', pos: [0.10, 0.0, -0.50], rot: [0, 0.24, 0], visible: true,
         bones: { spine_02: [0.24, 0, 0], head: [0.30, 0, 0], lowerarm_r: [0.30, 0, 0] } },
  S18: { set: 'SET_C', pos: [0.14, 0.0, -0.34], rot: [0, 0.44, 0], visible: true,
         bones: { spine_02: [0.10, -0.30, 0], upperarm_r: [-1.10, 0, 0], lowerarm_r: [-0.30, 0, 0] } },
  S19: { set: 'SET_C', pos: [0.14, 0.0, -0.30], rot: [0, 0.30, 0], visible: true,
         bones: { spine_02: [0.02, 0, 0] } },
  S20: { set: 'SET_C', pos: [0.30, 0.0, -0.10], rot: [0, 0.62, 0], visible: true,
         bones: { spine_02: [0.14, 0, 0], head: [0.16, 0.10, 0] } },
  S21: { set: 'SET_C', pos: [0.60, 0.0, 0.60], rot: [0, 0.9, 0], visible: false },
  S22: { set: 'SET_C', pos: [0.60, 0.0, 0.60], rot: [0, 0.9, 0], visible: false },
  S23: { set: 'SET_C', pos: [0.40, 0.0, 1.6], rot: [0, 1.05, 0], visible: true,
         bones: { spine_01: [0.02, 0, 0] } },
};

const GODRAYS = [
  // slit of daylight in the ward, aimed at the actor's eye line
  { set: 'SET_B', f0: 458, f1: 600, origin: [3.5, 2.6, -3.3], target: [-0.34, 1.05, 0.30],
    topWidth: 0.18, bottomWidth: 1.15, color: '#e8f1ff', intensity: 0.30 },
  // sodium cone in the underpass — motivated by the practical
  { set: 'SET_A', f0: 0, f1: 458, origin: [2.25, 3.42, 0.55], target: [0.0, 0.0, 0.10],
    topWidth: 0.16, bottomWidth: 2.05, color: '#ffb703', intensity: 0.20 },
  // dying tube in the lane
  { set: 'SET_C', f0: 736, f1: 1200, origin: [0.10, 2.86, -2.10], target: [0.26, 0.86, -1.40],
    topWidth: 0.10, bottomWidth: 0.72, color: '#8fc4ff', intensity: 0.16 },
];

const TRAJECTORY_RIBBONS = [
  // the path the cane walked him, drawn once during VO_03 and never again
  { f0: 200, f1: 409, set: 'SET_A',
    points: [[-0.82, 0.02, 3.2], [-0.80, 0.02, 1.9], [-0.84, 0.02, 0.9],
             [-0.50, 0.02, 0.30], [-0.10, 0.02, -0.20], [0.20, 0.02, -0.90],
             [0.24, 0.02, -2.10], [0.18, 0.02, -3.40]],
    radius: 0.014, color: '#2f7fb8', headColor: '#ffb703', dashRepeat: 2.4 },
];

const EVIDENCE_CARDS = [
  { f0: 253, f1: 306, set: 'SET_A', pos: [-0.62, 1.24, 0.10], rot: [0, 0.44, 0],
    kicker: 'KOTWAL // EXHIBIT 01', headline: 'NINE YEARS',
    highlightPhrase: '31,100 TAPS', paperHex: '#dfd7c5', inkHex: '#18181b', highlightHex: '#b4771a' },
  { f0: 962, f1: 1060, set: 'SET_C', pos: [0.86, 1.26, -1.30], rot: [0, -0.52, 0],
    kicker: 'KOTWAL // EXHIBIT 02', headline: 'ZERO FAULTS',
    highlightPhrase: 'IT NEVER ASKED', paperHex: '#cfc6b2', inkHex: '#141416', highlightHex: '#8a6512' },
];

const TYPOGRAPHY = [
  { f0: 30, f1: 92, text: 'EK ANDHA INSAN', at: [0.0, 1.62, 0.10], size: 0.30 },
  { f0: 362, f1: 458, text: 'NINE YEARS', at: [0.0, 1.70, 0.06], size: 0.34 },
  { f0: 962, f1: 1060, text: 'IT NEVER ASKED', at: [0.0, 1.66, -0.90], size: 0.26 },
  { f0: 1100, f1: 1200, text: 'AND IT IS NOT ANGRY', at: [0.0, 1.52, -1.30], size: 0.22 },
];

// ---------------------------------------------------------------------------

export function createKotwalDirectorV14(renderer, world, composer, camera, voiceLock, W = 1080, H = 1920) {
  const totalF = voiceLock?.total_frames ?? TOTAL_FRAMES;

  // Cane transform per frame inside a shot — declared early because the
  // follow-cam needs it.
  // (definition follows below; function declarations hoist)

  // Handle the 6-frame lens on every shot: the optics settle, they don't
  // arrive. `outOfCut` on the first 5 frames, `inShot` through the middle.
  // Deterministic camera rig. Every shot is an offset from the man, rotated
  // into his frame. No guessing, no follow-solving, nothing that can drift.
  //   cam  [right, up, forward]  metres from his feet
  //   look [right, up, forward]  metres from his feet
  const RIG = {
    S01: { cam: [2.83, 1.66, 5.13], look: [0.10, 0.55, 0.14], lens: 42 },
    S02: { cam: [1.91, 1.95, 4.27], look: [0.10, 0.80, 0.14], lens: 48 },
    S03: { cam: [3.02, 1.72, 3.61], look: [0.10, 0.82, 0.14], lens: 46 },
    S04: { cam: [4.23, 2.15, 10.06], look: [0.10, 0.90, 0.14], lens: 24 },
    S05: { cam: [2.87, 0.97, 4.17], look: [0.10, 0.35, 0.14], lens: 40 },
    S06: { cam: [2.54, 0.94, 4.09], look: [0.10, 0.28, 0.14], lens: 34 },
    S07: { cam: [2.07, 1.27, 5.89], look: [0.10, 0.55, 0.14], lens: 28 },
    S08: { cam: [2.05, 1.68, 2.54], look: [0.10, 0.84, 0.14], lens: 50 },
    S09: { cam: [2.05, 1.87, 5.56], look: [0.10, 0.78, 0.14], lens: 40 },
    S10: { cam: [3.94, 2.24, 7.18], look: [0.10, 0.90, 0.14], lens: 30, world: true },
    S11: { cam: [4.09, 2.05, 1.29], look: [0.10, 1.02, 0.14], lens: 78, world: true },
    S12: { cam: [2.59, 1.72, 3.90], look: [0.10, 0.80, 0.14], lens: 48, world: true },
    S13: { cam: [3.49, 1.85, 6.98], look: [0.10, 0.95, 0.14], lens: 26, world: true },
    S14: { cam: [3.33, 2.15, 3.82], look: [0.10, 1.00, 0.14], lens: 66, world: true },
    S15: { cam: [2.81, 1.66, 4.21], look: [0.10, 0.60, 0.14], lens: 42, world: true },
    S16: { cam: [0.68, 2.05, 8.56], look: [0.10, 0.90, 0.14], lens: 24 },
    S17: { cam: [-2.26, 0.94, 4.54], look: [0.10, 0.55, 0.14], lens: 40 },
    S18: { cam: [2.50, 2.15, 3.72], look: [0.10, 0.88, 0.14], lens: 48 },
    S19: { cam: [1.48, 2.34, 4.02], look: [0.10, 0.95, 0.14], lens: 52 },
    S20: { cam: [-2.81, 1.46, 4.68], look: [0.10, 0.70, 0.14], lens: 34 },
    S21: { cam: [0.94, 3.86, -2.22], look: [0.30, 0.82, -1.44], lens: 26, world: true },
    S22: { cam: [0.78, 3.63, -2.38], look: [0.30, 0.855, -1.44], lens: 36, world: true },
    S23: { cam: [-1.44, 1.75, 8.05], look: [0.10, 0.85, 0.14], lens: 24 },
  };

  function rigYaw(shot) {
    const AP = ACTOR_PLACEMENT[shot.id];
    return AP?.rot?.[1] ?? 0;
  }

  function shotCam(shot, frame) {
    const span = shot.f1 - shot.f0;
    const u = THREE.MathUtils.clamp((frame - shot.f0) / Math.max(1, span - 1), 0, 1);
    let e;
    if (u < 0.11) e = ease.outOfCut(u / 0.11) * 0.11;
    else if (u > 0.90) e = 0.90 + ease.intoCut((u - 0.90) / 0.10) * 0.10;
    else e = 0.11 + ease.inShot((u - 0.11) / 0.79) * 0.79;

    const pos = new THREE.Vector3(
      THREE.MathUtils.lerp(shot.pos0[0], shot.pos1[0], e),
      THREE.MathUtils.lerp(shot.pos0[1], shot.pos1[1], e),
      THREE.MathUtils.lerp(shot.pos0[2], shot.pos1[2], e)
    );
    const look = new THREE.Vector3(
      THREE.MathUtils.lerp(shot.look0[0], shot.look1[0], e),
      THREE.MathUtils.lerp(shot.look0[1], shot.look1[1], e),
      THREE.MathUtils.lerp(shot.look0[2], shot.look1[2], e)
    );

    // Handheld: 3 octaves of low-amplitude drift, not a shake. 9:16 has no
    // room for jitter — at 1080 wide a 2px drift is a different film.
    const t = frame / FPS;
    const hx = Math.sin(t * 1.31) * 0.0022 + Math.sin(t * 3.77) * 0.0011 + Math.sin(t * 8.1) * 0.0004;
    const hy = Math.cos(t * 1.07) * 0.0019 + Math.cos(t * 4.31) * 0.0009 + Math.sin(t * 9.3) * 0.0003;
    pos.x += hx;
    pos.y += hy;

    const roll = THREE.MathUtils.lerp(shot.roll0, shot.roll1, e);

    // Deterministic rig, applied as the authoritative framing.
    const rg = RIG[shot.id];
    if (rg) {
      const yaw = rigYaw(shot);
      const cs = Math.cos(yaw), sn = Math.sin(yaw);
      let ox = 0, oz = 0;
      if (!rg.world) {
        const AP = ACTOR_PLACEMENT[shot.id];
        if (AP) { ox = AP.pos[0]; oz = AP.pos[2]; }
      }
      const rot = (r, f) => [ox + r * cs + f * sn, oz - r * sn + f * cs];
      const [cx, cz] = rot(rg.cam[0], rg.cam[2]);
      const [lx, lz] = rot(rg.look[0], rg.look[2]);
      pos.set(cx, rg.cam[1], cz);
      look.set(lx, rg.look[1], lz);
      shot.__followLens = rg.lens;
      const d = pos.distanceTo(look);
      return { pos, look, roll, focus: d, aperture: shot.aperture, shot, e };
    }
    return { pos, look, roll, focus: shot.focus, aperture: shot.aperture, shot, e };
  }

  // Canonical camera from the director plan: [0.28, 0.86, 1.42] looking at
  // [0, 0.94, 0]. The plan's axis contract lives here.
  const CANON_POS = new THREE.Vector3(0.28, 0.86, 1.42);
  const CANON_LOOK = new THREE.Vector3(0.0, 0.94, 0.0);

  function canonCam() {
    const c = camera.clone();
    c.position.copy(CANON_POS);
    c.lookAt(CANON_LOOK);
    c.updateProjectionMatrix();
    c.updateMatrixWorld(true);
    return c;
  }

  const camAux = camera.clone();
  const prevPos = new THREE.Vector3();
  let lastFrame = -999;

  function activeShot(frame) {
    for (let i = 0; i < SHOTS.length; i++) {
      if (frame >= SHOTS[i].f0 && frame < SHOTS[i].f1) return { shot: SHOTS[i], idx: i };
    }
    return { shot: SHOTS[SHOTS.length - 1], idx: SHOTS.length - 1 };
  }

  function orient(shot, frame, cam) {
    const c = shotCam(shot, frame);
    cam.fov = 2 * Math.atan(18.0 / (shot.__followLens || shot.lens)) * (180 / Math.PI);
    cam.near = 0.035;
    cam.far = 60.0;
    cam.up.set(0, 1, 0);
    cam.position.copy(c.pos);
    cam.lookAt(c.look);
    if (Math.abs(c.roll) > 1e-6) cam.rotateZ(c.roll);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    return c;
  }

  // Cane transform per frame inside a shot — motion lives here, not in the
  // world, because it is authored per shot.
  function caneTransform(shot, frame) {
    const base = CANE_PLACEMENT[shot.cane] ?? CANE_PLACEMENT.none;
    const span = Math.max(1, shot.f1 - shot.f0);
    const u = THREE.MathUtils.clamp((frame - shot.f0) / (span - 1), 0, 1);
    const pos = [...base.pos];
    const rot = [...base.rot];

    switch (shot.id) {
      case 'S01': {
        // Bullet-time fall. It starts at 1.58m and lands at 0.14s..0.38s.
        // 31 frames of fall across 45 frames of shot: the fall is slowed to
        // 0.088x real time, then snaps to 1x for the last 6 frames.
        const ff = THREE.MathUtils.clamp((u - 0.10) / 0.62, 0, 1);
        const g = ff < 0.86
          ? ff * 0.42                       // slow phase
          : 0.42 * 0.86 + (ff - 0.86) * 4.1; // snap
        const gg = Math.min(1, g / 0.42 * 0.86 + (g > 0.361 ? (g - 0.361) * 4.1 : 0));
        const h = Math.min(1, THREE.MathUtils.clamp(g, 0, 1));
        pos[1] = THREE.MathUtils.lerp(1.42, 0.012, h);
        pos[0] = THREE.MathUtils.lerp(0.50, 0.50, h);
        pos[2] = THREE.MathUtils.lerp(0.30, 0.28, h);
        rot[2] = THREE.MathUtils.lerp(0.06, 1.545, Math.min(1, h * 1.35));
        rot[0] = THREE.MathUtils.lerp(0.0, 0.24, h);
        return { pos, rot, load: 0.0 };
      }
      case 'S02': {
        // Micro-settle. One spring, zeta 0.66. It was dropped; it settles.
        const s = Math.exp(-7.4 * u) * Math.cos(2 * Math.PI * 3.4 * u);
        pos[1] += s * 0.010;
        rot[2] += s * 0.022;
        return { pos, rot, load: 0.0 };
      }
      case 'S03':
      case 'S08': {
        // He holds it. It carries 22% of his weight. The shaft bows.
        return { pos, rot, load: 0.22 };
      }
      case 'S04':
      case 'S05':
      case 'S06':
      case 'S07': {
        // The tap cycle. 0.655s period, tip plants at t=0 of each cycle.
        const tt = (frame - shot.f0) / FPS;
        const phase = (tt % 0.655) / 0.655;
        const plant = Math.max(0, 1 - phase / 0.18);
        const rise = phase > 0.18 ? Math.min(1, (phase - 0.18) / 0.30) : 0;
        const lift = Math.sin(rise * Math.PI) * 0.085;
        pos[1] += lift;
        pos[2] += Math.sin(rise * Math.PI) * 0.055;
        rot[0] += plant * 0.10 - lift * 0.9;
        return { pos, rot, load: 0.30 + plant * 0.16 };
      }
      case 'S09': {
        // Last tap at 13.30s. Shot starts 13.633. The cane is already still.
        const tt = 13.30 - (frame / FPS);
        const rec = Math.exp(-9.0 * Math.abs(tt)) * Math.cos(2 * Math.PI * 4.1 * tt);
        rot[0] += rec * 0.012;
        return { pos, rot, load: 0.0 };
      }
      case 'S15': {
        // Picked up: from the kerb to hip height over 0.5s.
        const h = THREE.MathUtils.clamp((u - 0.28) / 0.34, 0, 1);
        const hh = h * h * (3 - 2 * h);
        pos[1] = THREE.MathUtils.lerp(0.012, 0.86, hh);
        pos[0] = THREE.MathUtils.lerp(-0.72, 0.10, hh);
        pos[2] = THREE.MathUtils.lerp(0.34, 0.10, hh);
        rot[0] = THREE.MathUtils.lerp(0.22, 0.02, hh);
        rot[1] = THREE.MathUtils.lerp(0.62, 0.30, hh);
        rot[2] = THREE.MathUtils.lerp(1.545, 0.30, hh);
        return { pos, rot, load: 0.0 };
      }
      case 'S18': {
        // The throw. It leaves the hand at u=0.52 and is gone by u=0.60.
        const h = THREE.MathUtils.clamp((u - 0.30) / 0.26, 0, 1);
        const hh = h * h;
        pos[0] = 0.16 + hh * 0.10;
        pos[1] = 0.92 + Math.sin(h * Math.PI) * 0.16 - hh * 0.06;
        pos[2] = -0.50 - hh * 0.42;
        rot[0] = 0.55 + h * 0.9;
        rot[2] = 1.10 - h * 0.42;
        return { pos, rot, load: 0.0, visible: h < 0.97 };
      }
      case 'S19': {
        // V14 blueprint rewind: the cane *un-falls*, peaking at u=0.42,
        // then drops again. Eleven frames of refusal.
        const peak = 0.42;
        let h;
        if (u < peak) {
          const k = u / peak;
          h = k * k * (3 - 2 * k);
          pos[1] = THREE.MathUtils.lerp(0.86, 1.34, h);
          pos[2] = THREE.MathUtils.lerp(-1.42, -0.90, h);
          rot[2] = THREE.MathUtils.lerp(1.58, 1.02, h);
        } else {
          const k = (u - peak) / (1 - peak);
          const kk = k * k * (3 - 2 * k);
          pos[1] = THREE.MathUtils.lerp(1.34, 0.86, kk);
          pos[2] = THREE.MathUtils.lerp(-0.90, -1.42, kk);
          rot[2] = THREE.MathUtils.lerp(1.02, 1.58, kk);
        }
        return { pos, rot, load: 0.0 };
      }
      case 'S20': {
        // Lid rocks once. The cane has stopped moving. That is worse.
        return { pos, rot, load: 0.0 };
      }
      case 'S22': {
        // The filament's last bright moment at u=0.62, then nothing.
        return { pos, rot, load: 0.0 };
      }
      default:
        return { pos, rot, load: 0.0 };
    }
  }

  function applyShot(frame, shot, cam) {
    // Pose the man BEFORE aiming: held-cane shots frame his hand, so the hand
    // has to exist at the right place first.
    const apPre = ACTOR_PLACEMENT[shot.id];
    if (apPre) {
      world.placeActor(apPre.set, {
        pos: apPre.pos, rot: apPre.rot,
        visible: apPre.visible !== false,
        lean: apPre.lean ?? 0.02,
        headYaw: apPre.headYaw ?? 0,
        headPitch: apPre.headPitch ?? 0,
        curl: apPre.curl ?? (['S03','S04','S05','S06','S07','S08','S16'].includes(shot.id) ? 1.0 : 0.12),
        curlL: apPre.curlL ?? 0.16,
        armR: apPre.armR,
        armL: apPre.armL,
        seated: apPre.seated === true,
      });
      if (['S03','S04','S05','S06','S07','S08','S16'].includes(shot.id)) {
        world.parentCaneToHand();
      } else {
        world.releaseCaneToSet(shot.set);
      }
      world.actor.root.updateMatrixWorld(true);
    }
    const cfg = orient(shot, frame, cam);

    // Placement. Two modes: he is holding it (parented to his hand) or it is
    // lying in the world. Never both, never neither.
    const ct = caneTransform(shot, frame);
    const HELD = new Set(['S03', 'S04', 'S05', 'S06', 'S07', 'S08', 'S16']);
    if (HELD.has(shot.id)) {
      world.parentCaneToHand();
    } else {
      world.releaseCaneToSet(shot.set);
      world.caneGroup.position.set(ct.pos[0], ct.pos[1], ct.pos[2]);
      world.caneGroup.rotation.set(ct.rot[0], ct.rot[1], ct.rot[2]);
    }
    world.caneGroup.visible = ct.visible !== false;
    world.caneGroup.userData.load = ct.load;

    const st = CANE_STATE_AT[shot.id] ?? 'P1_WHOLE';
    world.setCaneState(st);


    world.activateSet(shot.set, { frame, tSec: frame / FPS, shotId: shot.id });
    world.updateShadowPass(cfg.look);
    return cfg;
  }

  // -------------------------------------------------------------------------
  // V14 auxiliary systems, created once, driven per frame.
  // -------------------------------------------------------------------------
  const aux = { godrays: [], ribbons: [], cards: [], typo: [], crossSection: false, blueprint: false };
  return { SHOTS, SEAMS, applyShot, shotCam, activeShot, canonCam, orient, caneTransform, aux, totalF: totalF };
}
