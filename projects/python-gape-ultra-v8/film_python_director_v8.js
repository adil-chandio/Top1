/**
 * Monarch V8.0 Autonomous Ultra — 21-Shot Master Cinema Director, Biomechanical Choreographer
 * & Widescreen `16:9` Scientific HUD Renderer (`film_python_director_v8.js`).
 */
import * as THREE from 'three';
import { createCinemaCameraRigV8 } from '/tools/monarch-v6-imax-sdk/index.js';

export const FPS = 30;
export const TOTAL_FRAMES = 5952; // 198.40s exact match to timeline_v8.json!

/**
 * Phrase-level synchronized widescreen subtitles & scientific HUD telemetry badges
 * (100% Latin-1 safe for `assertSafeLatinGlyphs`!).
 */
export const SUBTITLE_CUES = [
  // ACT 1 (0.35s .. 8.78s)
  { t0: 0.35,  t1: 3.65,  txt: 'This snake is about to swallow something wider than its own head.' },
  { t0: 3.65,  t1: 6.35,  txt: 'And it will not stop breathing while it does.' },
  { t0: 6.35,  t1: 8.85,  txt: 'Watch the hole it breathes through.' },

  // ACT 2 (9.22s .. 24.35s)
  { t0: 9.22,  t1: 13.30, txt: 'Two things are happening at once here, and only one of them gets filmed.' },
  { t0: 13.30, t1: 17.65, txt: 'The swallow is obvious. The breathing is invisible, and it is the harder problem.' },
  { t0: 17.65, t1: 24.35, txt: 'By the end, you will know why the biggest pythons take relatively smaller meals. Hold that thought.' },

  // ACT 3 (24.79s .. 51.85s)
  { t0: 24.79, t1: 29.30, txt: 'Start with the jaw, because almost everything you have heard about it is wrong.' },
  { t0: 29.30, t1: 33.40, txt: 'A snake does not dislocate anything. Nothing pops out.' },
  { t0: 33.40, t1: 37.80, txt: 'The two halves of the lower jaw are not fused at the chin.' },
  { t0: 37.80, t1: 42.10, txt: 'They are tied by skin and ligament, and each half moves on its own.' },
  { t0: 42.10, t1: 46.80, txt: 'Behind them, a long bone called the quadrate swings the whole frame outward.' },
  { t0: 46.80, t1: 51.85, txt: 'Most animals have one hinge. A snake has a frame that opens at the corners without breaking.' },

  // ACT 4 (52.29s .. 78.98s)
  { t0: 52.29, t1: 60.40, txt: 'In 2022, Bruce Jayne and colleagues measured maximum gape in the Burmese python and brown tree snake.' },
  { t0: 60.40, t1: 68.80, txt: "Corrected for head size at the same body length, the python's gape area was four to six times larger." },
  { t0: 68.80, t1: 75.20, txt: 'And when they looked at where all that area came from, the answer was not bone.' },
  { t0: 75.20, t1: 78.98, txt: 'We will come back to that. First, what the snake does with the space.' },

  // ACT 5 (79.42s .. 110.81s)
  { t0: 79.42, t1: 84.10, txt: 'One side of the jaw grips while the other side reaches forward. Then they swap.' },
  { t0: 84.10, t1: 88.60, txt: 'Left, right, left, right - each grip walking the meal deeper.' },
  { t0: 88.60, t1: 93.40, txt: 'The teeth curve backwards. They are hooks, not cutlery. Nothing is chewed.' },
  { t0: 93.40, t1: 102.20, txt: 'Now the part nobody films: the windpipe entrance sits far forward, pushed out past the meal like a snorkel.' },
  { t0: 102.20, t1: 107.10, txt: 'Cartilage rings keep it from collapsing under the pressure.' },
  { t0: 107.10, t1: 110.85, txt: 'The snake is not holding its breath. It is plumbing.' },

  // ACT 6 (111.71s .. 129.29s — Post -240 dBFS Villeneuve Vacuum!)
  { t0: 111.71, t1: 114.60, txt: 'But the measurement did not land on bone.' },
  { t0: 114.60, t1: 120.40, txt: "Roughly 43% of a python's gape area is stretchy skin between the two lower jaws." },
  { t0: 120.40, t1: 124.20, txt: 'In a brown tree snake, that figure is about 17%.' },
  { t0: 124.20, t1: 129.29, txt: 'The mouth is mostly skin, and the skin does most of the work.' },

  // ACT 7 (129.73s .. 154.97s)
  { t0: 129.73, t1: 135.40, txt: 'Bigger snake, smaller relative meal. Gape is not the ceiling. The throat is.' },
  { t0: 135.40, t1: 144.20, txt: 'The meal still has to pass through the mouth cavity, set by the width of the head - not jaw stretch.' },
  { t0: 144.20, t1: 151.40, txt: 'As pythons grow, maximum-gape prey becomes a smaller fraction of their own body.' },
  { t0: 151.40, t1: 154.97, txt: 'The widest mouth is not the biggest dinner.' },

  // ACT 8 (155.41s .. 179.32s)
  { t0: 155.41, t1: 160.20, txt: 'In Florida this stops being trivia. Burmese pythons are invasive there.' },
  { t0: 160.20, t1: 167.30, txt: 'One measured python took a 35 kg deer - about 93% of the gape area it had available.' },
  { t0: 167.30, t1: 175.60, txt: 'Contractors have removed hundreds from the Everglades. One max deer each, and the arithmetic gets ugly fast.' },
  { t0: 175.60, t1: 179.32, txt: 'That is what a mouth like this costs an ecosystem.' },

  // ACT 9 (179.76s .. 196.88s)
  { t0: 179.76, t1: 185.60, txt: 'So next time you see the footage, watch two things: the jaw opening far wider than the head...' },
  { t0: 185.60, t1: 191.40, txt: '...and the small opening on the floor of the mouth, pushed forward, still taking air.' },
  { t0: 191.40, t1: 197.40, txt: 'The swallow is the show. The breathing is the trick. Watch it again. You will see the tube now.' },
];

export const SHOTS = [
  // S01 (Act 1A): Wide-to-medium Everglades hummock reveal of massive Burmese python swallowing wide prey
  {
    id: 'S01_HOOK_SWALLOW', f0: 0, f1: 155, scene: 'everglades',
    badge: 'PYTHON BIVITTATUS · EVERGLADES SLOUGH', metric: 'PREY WIDTH: 1.85x RESTING HEAD',
    cam: {
      posStart: new THREE.Vector3(0.68, 0.38, 0.98),
      posEnd:   new THREE.Vector3(0.48, 0.32, 0.80),
      targetStart: new THREE.Vector3(0.0, 0.21, 0.15),
      targetEnd:   new THREE.Vector3(0.02, 0.19, 0.18),
      focalMm: 38, operatorMode: 'macro_slider',
    },
    pose: (u, t) => ({
      pythonPose: { timeSec: t, gapeOpen: 0.88, walkCycle: 0.25, showPrey: true, swallowDepth: 0.17 - u * 0.02, snorkelExtend: 0.92, xrayTrachea: false, highlightSkin43: 0.0 },
    }),
  },
  // S02 (Act 1B): "Watch the hole it breathes through" — Geometric log-push right onto the glottis snorkel!
  {
    id: 'S02_HOOK_SNORKEL_MACRO', f0: 155, f1: 270, scene: 'everglades',
    badge: 'ORAL FLOOR · GLOTTIS WINDPIPE', metric: 'ACTIVE RESPIRATION DURING INGESTION',
    cam: {
      type: 'log_push',
      target: new THREE.Vector3(0.036, 0.11, 0.26),
      offsetStart: new THREE.Vector3(0.36, 0.10, 0.58),
      offsetEnd:   new THREE.Vector3(0.18, 0.04, 0.30),
      focalMmStart: 48, focalMmEnd: 82, operatorMode: 'macro_slider',
    },
    pose: (u, t) => ({
      pythonPose: { timeSec: t, gapeOpen: 0.92, walkCycle: 0.15, showPrey: true, swallowDepth: 0.16, snorkelExtend: 1.0, xrayTrachea: false, highlightSkin43: 0.0 },
    }),
  },
  // S03 (Act 2A): Orbiting 3/4 view showing BOTH the obvious swallow above and the hidden breathing tube below!
  {
    id: 'S03_DUAL_PROBLEM_ORBIT', f0: 270, f1: 495, scene: 'everglades',
    badge: 'DUAL BIOMECHANICAL CHALLENGE', metric: 'INGESTION + CONTINUOUS AIRWAY',
    cam: {
      posStart: new THREE.Vector3(-0.68, 0.38, 0.84),
      posEnd:   new THREE.Vector3( 0.64, 0.32, 0.80),
      targetStart: new THREE.Vector3(0.0, 0.20, 0.16),
      targetEnd:   new THREE.Vector3(0.02, 0.18, 0.20),
      focalMm: 42, operatorMode: 'steadicam',
    },
    pose: (u, t) => ({
      pythonPose: { timeSec: t, gapeOpen: 0.88, walkCycle: 0.35, showPrey: true, swallowDepth: 0.16, snorkelExtend: 0.95, xrayTrachea: false, highlightSkin43: 0.0 },
    }),
  },
  // S04 (Act 2B): Allometric promise tease — Small vs Giant Python relative meal preview!
  {
    id: 'S04_ALLOMETRY_PROMISE', f0: 495, f1: 737, scene: 'osteology',
    badge: 'ALLOMETRIC SCALING PARADOX', metric: 'WHY BIGGER PYTHONS TAKE SMALLER RELATIVE MEALS',
    cam: {
      posStart: new THREE.Vector3(3.05, 1.04, 2.88),
      posEnd:   new THREE.Vector3(4.45, 0.96, 2.65),
      targetStart: new THREE.Vector3(3.76, 0.42, 0.0),
      targetEnd:   new THREE.Vector3(3.84, 0.44, 0.0),
      focalMm: 38, operatorMode: 'steadicam',
    },
    pose: (u, t) => ({
      skullPose: { timeSec: t, quadrateSwing: 0.25, independentChinWalk: 0.0, highlightQuadrate: 0.0, showThroatCeiling: false },
      showMammalComparison: false,
    }),
  },
  // S05 (Act 3A): Myth-busting skull — "A snake does not dislocate anything. Nothing pops out."
  {
    id: 'S05_SKULL_NO_DISLOCATION', f0: 737, f1: 985, scene: 'osteology',
    badge: 'CRANIAL OSTEOLOGY · MYTH CORRECTION', metric: 'SYNOVIAL CAPSULES INTACT · ZERO DISLOCATION',
    cam: {
      posStart: new THREE.Vector3(0.72, 0.48, 0.78),
      posEnd:   new THREE.Vector3(0.48, 0.36, 0.64),
      targetStart: new THREE.Vector3(0.0, 0.16, 0.06),
      targetEnd:   new THREE.Vector3(0.0, 0.14, 0.08),
      focalMm: 42, operatorMode: 'steadicam',
    },
    pose: (u, t) => ({
      skullPose: { timeSec: t, quadrateSwing: 0.15 + u * 0.55, independentChinWalk: 0.2, highlightQuadrate: 0.2, showThroatCeiling: false },
      showMammalComparison: false,
    }),
  },
  // S06 (Act 3B): Unfused chin rami + elastic intermandibular ligament moving independently!
  {
    id: 'S06_UNFUSED_CHIN_LIGAMENT', f0: 985, f1: 1275, scene: 'osteology',
    badge: 'MANDIBULAR SYMPHYSIS · UNFUSED CHIN', metric: 'INDEPENDENT LEFT / RIGHT JAW MOTION',
    cam: {
      type: 'log_push',
      target: new THREE.Vector3(0.0, 0.06, 0.24),
      offsetStart: new THREE.Vector3(0.28, 0.26, 0.72),
      offsetEnd:   new THREE.Vector3(-0.08, 0.18, 0.52),
      focalMmStart: 45, focalMmEnd: 58, operatorMode: 'macro_slider',
    },
    pose: (u, t) => ({
      skullPose: { timeSec: t, quadrateSwing: 0.62, independentChinWalk: 0.95, highlightQuadrate: 0.15, showThroatCeiling: false },
      showMammalComparison: false,
    }),
  },
  // S07 (Act 3C): Swinging Quadrate corner bone vs Single-Hinge Mammal Jaw!
  {
    id: 'S07_QUADRATE_VS_SINGLE_HINGE', f0: 1275, f1: 1562, scene: 'osteology',
    badge: 'QUADRATE BONE · CORNER LINKAGE', metric: 'MULTI-JOINT CORNER FRAME vs 1 MAMMAL HINGE',
    cam: {
      posStart: new THREE.Vector3(-0.18, 0.44, 1.18),
      posEnd:   new THREE.Vector3(-0.36, 0.36, 1.02),
      targetStart: new THREE.Vector3(-0.26, 0.16, 0.02),
      targetEnd:   new THREE.Vector3(-0.30, 0.15, 0.02),
      focalMm: 38, operatorMode: 'steadicam',
    },
    pose: (u, t) => ({
      skullPose: { timeSec: t, quadrateSwing: 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.0)), independentChinWalk: 0.35, highlightQuadrate: 1.0, showThroatCeiling: false },
      showMammalComparison: true,
    }),
  },
  // S08 (Act 4A): Bruce Jayne (2022) Lab Researcher with Two-Bone Palm-Socket IK gape probe!
  {
    id: 'S08_JAYNE_2022_LAB', f0: 1562, f1: 1840, scene: 'jayneLab',
    badge: 'JAYNE ET AL. (2022) · BIOMECHANICS LAB', metric: 'PYTHON BIVITTATUS vs BOIGA IRREGULARIS',
    cam: {
      posStart: new THREE.Vector3(-0.85, 0.78, 1.76),
      posEnd:   new THREE.Vector3( 0.48, 0.72, 1.66),
      targetStart: new THREE.Vector3(-0.22, 0.52, -0.08),
      targetEnd:   new THREE.Vector3(-0.12, 0.54, -0.05),
      focalMm: 38, operatorMode: 'handheld_doc',
    },
    pose: (u, t) => ({
      jaynePose: { expandProgress: 0.35 + u * 0.65, emphasizeSkin43: 0.0, timeSec: t },
    }),
  },
  // S09 (Act 4B): Frontal size-corrected gape area comparison — Python 4x to 6x larger!
  {
    id: 'S09_GAPE_4X_TO_6X_AREA', f0: 1840, f1: 2160, scene: 'jayneLab',
    badge: 'SIZE-CORRECTED MAXIMUM GAPE AREA', metric: 'EQUAL LENGTH: PYTHON GAPE = 4x TO 6x LARGER',
    cam: {
      posStart: new THREE.Vector3(-0.08, 0.64, 1.64),
      posEnd:   new THREE.Vector3( 0.04, 0.62, 1.40),
      targetStart: new THREE.Vector3(-0.08, 0.58, 0.0),
      targetEnd:   new THREE.Vector3(-0.02, 0.58, 0.0),
      focalMm: 42, operatorMode: 'steadicam',
    },
    pose: (u, t) => ({
      jaynePose: { expandProgress: 1.0, emphasizeSkin43: 0.15, timeSec: t },
    }),
  },
  // S10 (Act 4C): "The answer was not bone. First, what the snake does with the space."
  {
    id: 'S10_TEASE_NOT_BONE', f0: 2160, f1: 2376, scene: 'osteology',
    badge: 'MYSTERY OF GAPE EXPANSION', metric: 'WHERE DOES THE EXTRA AREA COME FROM?',
    cam: {
      posStart: new THREE.Vector3(-0.55, 0.30, 0.76),
      posEnd:   new THREE.Vector3( 0.55, 0.26, 0.70),
      targetStart: new THREE.Vector3(0.0, 0.12, 0.12),
      targetEnd:   new THREE.Vector3(0.0, 0.10, 0.16),
      focalMm: 46, operatorMode: 'steadicam',
    },
    pose: (u, t) => ({
      skullPose: { timeSec: t, quadrateSwing: 0.85, independentChinWalk: 0.5, highlightQuadrate: 0.3, showThroatCeiling: false },
      showMammalComparison: false,
    }),
  },
  // S11 (Act 5A): "Left, right, left, right, each grip walking the meal deeper."
  {
    id: 'S11_PTERYGOID_LEFT_RIGHT_WALK', f0: 2376, f1: 2685, scene: 'everglades',
    badge: 'PTERYGOID WALKING MECHANISM', metric: 'ALTERNATING LEFT / RIGHT RATCHET ADVANCE',
    cam: {
      posStart: new THREE.Vector3(-0.58, 0.58, 0.82),
      posEnd:   new THREE.Vector3( 0.58, 0.52, 0.76),
      targetStart: new THREE.Vector3(0.0, 0.22, 0.14),
      targetEnd:   new THREE.Vector3(0.0, 0.22, 0.10),
      focalMm: 42, operatorMode: 'handheld_doc',
    },
    pose: (u, t) => ({
      pythonPose: { timeSec: t, gapeOpen: 0.90, walkCycle: 1.0, showPrey: true, swallowDepth: 0.19 - u * 0.06, snorkelExtend: 0.95, xrayTrachea: false, highlightSkin43: 0.0 },
    }),
  },
  // S12 (Act 5B): "The teeth curve backwards. They are hooks, not cutlery." — 90mm Macro Hook Dentition!
  {
    id: 'S12_RECURVED_HOOK_TEETH_MACRO', f0: 2685, f1: 2890, scene: 'everglades',
    badge: 'RECURVED DENTITION · MACRO OPTICS', metric: 'POSTERIOR-CURVED RATCHET HOOKS · ZERO CHEWING',
    cam: {
      posStart: new THREE.Vector3(0.30, 0.26, 0.48),
      posEnd:   new THREE.Vector3(0.24, 0.24, 0.36),
      targetStart: new THREE.Vector3(0.05, 0.21, 0.16),
      targetEnd:   new THREE.Vector3(0.04, 0.21, 0.12),
      focalMm: 85, operatorMode: 'macro_slider',
    },
    pose: (u, t) => ({
      pythonPose: { timeSec: t, gapeOpen: 0.86, walkCycle: 0.45, showPrey: false, swallowDepth: 0.16, snorkelExtend: 0.85, xrayTrachea: false, highlightSkin43: 0.0 },
    }),
  },
  // S13 (Act 5C): THE X-RAY SNORKEL MONEY SHOT — Protruding Glottis + 14 Hyaline Cartilage Rings under Prey!
  {
    id: 'S13_GLOTTIS_SNORKEL_CARTILAGE_XRAY', f0: 2890, f1: 3339, scene: 'everglades',
    badge: 'TRACHEAL PLUMBING · CARTILAGE RINGS', metric: 'PROTRUDED GLOTTIS RESISTS PREY COMPRESSION',
    cam: {
      type: 'log_push',
      target: new THREE.Vector3(0.032, 0.115, 0.22),
      offsetStart: new THREE.Vector3(0.36, 0.07, 0.46),
      offsetEnd:   new THREE.Vector3(0.22, 0.03, 0.26),
      focalMmStart: 52, focalMmEnd: 82, operatorMode: 'macro_slider',
    },
    pose: (u, t) => ({
      pythonPose: { timeSec: t, gapeOpen: 0.94, walkCycle: 0.2, showPrey: true, swallowDepth: 0.16, snorkelExtend: 1.0, xrayTrachea: true, highlightSkin43: 0.0 },
    }),
  },
  // S14 (Vacuum + Act 6A): "But the measurement did not land on bone. Roughly 43%... is stretchy skin!"
  {
    id: 'S14_TWIST_43_PERCENT_SKIN_GLOW', f0: 3339, f1: 3625, scene: 'everglades',
    badge: 'THE HIDDEN FACTOR · INTERMANDIBULAR SKIN', metric: 'BURMESE PYTHON: 43% OF TOTAL GAPE IS SKIN',
    cam: {
      posStart: new THREE.Vector3(0.0, 0.10, 0.74),
      posEnd:   new THREE.Vector3(0.16, 0.12, 0.56),
      targetStart: new THREE.Vector3(0.0, 0.15, 0.20),
      targetEnd:   new THREE.Vector3(0.0, 0.14, 0.22),
      focalMm: 48, operatorMode: 'steadicam',
    },
    pose: (u, t) => ({
      pythonPose: { timeSec: t, gapeOpen: 0.96, walkCycle: 0.35, showPrey: false, swallowDepth: 0.16, snorkelExtend: 0.85, xrayTrachea: false, highlightSkin43: Math.min(1.0, u * 1.8) },
    }),
  },
  // S15 (Act 6B): Jayne 2022 Lab Discs — 43% Crimson Stretchy Skin Wedge vs 17% in Brown Tree Snake!
  {
    id: 'S15_43_VS_17_SKIN_COMPARISON', f0: 3625, f1: 3885, scene: 'jayneLab',
    badge: 'SOFT-TISSUE CONTRIBUTION TO GAPE', metric: 'PYTHON: 43% SKIN  ·  BROWN TREE SNAKE: 17% SKIN',
    cam: {
      posStart: new THREE.Vector3( 0.14, 0.58, 1.52),
      posEnd:   new THREE.Vector3(-0.08, 0.58, 1.34),
      targetStart: new THREE.Vector3(-0.02, 0.58, 0.0),
      targetEnd:   new THREE.Vector3(-0.04, 0.58, 0.0),
      focalMm: 42, operatorMode: 'steadicam',
    },
    pose: (u, t) => ({
      jaynePose: { expandProgress: 1.0, emphasizeSkin43: 1.0, timeSec: t },
    }),
  },
  // S16 (Act 7A): "Gape is not the ceiling. The throat is." — Rigid Cranial Bottleneck Ring!
  {
    id: 'S16_THROAT_CAVITY_CEILING', f0: 3885, f1: 4265, scene: 'osteology',
    badge: 'TRUE ANATOMICAL BOTTLENECK', metric: 'HEAD WIDTH & ORAL CAVITY LIMIT PASSAGE',
    cam: {
      posStart: new THREE.Vector3(0.58, 0.38, 0.74),
      posEnd:   new THREE.Vector3(-0.46, 0.34, 0.66),
      targetStart: new THREE.Vector3(0.0, 0.12, 0.0),
      targetEnd:   new THREE.Vector3(0.0, 0.10, -0.04),
      focalMm: 44, operatorMode: 'steadicam',
    },
    pose: (u, t) => ({
      skullPose: { timeSec: t, quadrateSwing: 0.90, independentChinWalk: 0.25, highlightQuadrate: 0.25, showThroatCeiling: true },
      showMammalComparison: false,
    }),
  },
  // S17 (Act 7B): Resolving the Allometric Promise — Small vs Giant Python relative prey fraction!
  {
    id: 'S17_BIGGER_SNAKE_SMALLER_FRACTION', f0: 4265, f1: 4655, scene: 'osteology',
    badge: 'NEGATIVE ALLOMETRY RESOLVED', metric: 'AS BODY MASS GROWS, RELATIVE MEAL % SHRINKS',
    cam: {
      posStart: new THREE.Vector3(3.15, 1.02, 2.82),
      posEnd:   new THREE.Vector3(4.52, 1.08, 2.58),
      targetStart: new THREE.Vector3(3.76, 0.42, 0.0),
      targetEnd:   new THREE.Vector3(3.88, 0.46, 0.0),
      focalMm: 38, operatorMode: 'steadicam',
    },
    pose: (u, t) => ({
      skullPose: { timeSec: t, quadrateSwing: 0.5, independentChinWalk: 0.0, highlightQuadrate: 0.0, showThroatCeiling: false },
      showMammalComparison: false,
    }),
  },
  // S18 (Act 8A): Florida Everglades — Living 35 kg White-Tailed Deer (`deer_hd.glb`) at 93% Max Gape!
  {
    id: 'S18_EVERGLADES_35KG_DEER_93PCT', f0: 4655, f1: 4980, scene: 'everglades',
    badge: 'FLORIDA EVERGLADES · INVASIVE APEX', metric: 'MEASURED RECORD: 35 KG DEER · 93% MAX GAPE',
    cam: {
      posStart: new THREE.Vector3(5.45, 1.12, 0.05),
      posEnd:   new THREE.Vector3(6.15, 0.96, -0.45),
      targetStart: new THREE.Vector3(7.25, 0.64, -2.72),
      targetEnd:   new THREE.Vector3(7.18, 0.68, -2.78),
      focalMm: 40, operatorMode: 'handheld_doc',
    },
    pose: (u, t) => ({
      pythonPose: { timeSec: t, gapeOpen: 0.85, walkCycle: 0.2, showPrey: true, swallowDepth: 0.17, snorkelExtend: 0.9, xrayTrachea: false, highlightSkin43: 0.0 },
      showEcologyRing: true,
    }),
  },
  // S19 (Act 8B): Everglades Python Removal Contractor (`researcher.glb` Two-Bone Palm-Socket IK!) + Ecosystem Cost
  {
    id: 'S19_EVERGLADES_CONTRACTOR_REMOVAL', f0: 4980, f1: 5386, scene: 'everglades',
    badge: 'EVERGLADES REMOVAL OPERATIONS', metric: 'HUNDREDS REMOVED · SEVERE MAMMAL DECLINE',
    cam: {
      posStart: new THREE.Vector3(10.35, 1.56, 0.55),
      posEnd:   new THREE.Vector3( 8.95, 1.48, 0.42),
      targetStart: new THREE.Vector3(8.92, 0.88, -3.05),
      targetEnd:   new THREE.Vector3(8.72, 0.86, -2.98),
      focalMm: 35, operatorMode: 'handheld_doc',
    },
    pose: (u, t) => ({
      pythonPose: { timeSec: t, gapeOpen: 0.85, walkCycle: 0.2, showPrey: true, swallowDepth: 0.17, snorkelExtend: 0.9, xrayTrachea: false, highlightSkin43: 0.0 },
      showEcologyRing: false,
    }),
  },
  // S20 (Act 9A): "Watch two things. The jaw, opening far wider than the head..."
  {
    id: 'S20_FINALE_WIDE_JAW_SHOW', f0: 5386, f1: 5640, scene: 'everglades',
    badge: 'THE SWALLOW IS THE SHOW', metric: 'QUADRATE + 43% SKIN STRETCH',
    cam: {
      posStart: new THREE.Vector3(-0.72, 0.42, 0.96),
      posEnd:   new THREE.Vector3( 0.56, 0.36, 0.88),
      targetStart: new THREE.Vector3(0.0, 0.20, 0.16),
      targetEnd:   new THREE.Vector3(0.02, 0.19, 0.18),
      focalMm: 38, operatorMode: 'steadicam',
    },
    pose: (u, t) => ({
      pythonPose: { timeSec: t, gapeOpen: 0.90, walkCycle: 0.35, showPrey: true, swallowDepth: 0.17, snorkelExtend: 0.95, xrayTrachea: false, highlightSkin43: 0.25 },
      showEcologyRing: false,
    }),
  },
  // S21 (Act 9B): "...and the small opening on the floor of the mouth... You will see the tube now."
  {
    id: 'S21_FINALE_SEE_THE_TUBE_NOW', f0: 5640, f1: 5916, scene: 'everglades',
    badge: 'THE BREATHING IS THE TRICK', metric: 'GLOTTIS SNORKEL TUBE · CONTINUOUS AIRFLOW',
    cam: {
      type: 'log_push',
      target: new THREE.Vector3(0.034, 0.115, 0.24),
      offsetStart: new THREE.Vector3(0.38, 0.09, 0.58),
      offsetEnd:   new THREE.Vector3(0.20, 0.04, 0.27),
      focalMmStart: 48, focalMmEnd: 84, operatorMode: 'macro_slider',
    },
    pose: (u, t) => ({
      pythonPose: { timeSec: t, gapeOpen: 0.92, walkCycle: 0.15, showPrey: true, swallowDepth: 0.16, snorkelExtend: 1.0, xrayTrachea: u > 0.35, highlightSkin43: 0.0 },
      showEcologyRing: false,
    }),
  },
  // S22 (Seamless Loop Return to f=0 Pose over final 1.2s after narration ends!)
  {
    id: 'S22_SEAMLESS_LOOP_LOCK', f0: 5916, f1: TOTAL_FRAMES, scene: 'everglades',
    badge: 'PYTHON BIVITTATUS · EVERGLADES SLOUGH', metric: 'PREY WIDTH: 1.85x RESTING HEAD',
    cam: {
      posStart: new THREE.Vector3(0.24, 0.16, 0.52),
      posEnd:   new THREE.Vector3(0.68, 0.38, 0.98),
      targetStart: new THREE.Vector3(0.03, 0.12, 0.24),
      targetEnd:   new THREE.Vector3(0.0, 0.21, 0.15),
      focalMm: 38, operatorMode: 'macro_slider',
    },
    pose: (u, t) => {
      const tBlend = THREE.MathUtils.lerp(t, 0.0, u * u * (3 - 2 * u));
      return {
        pythonPose: {
          timeSec: tBlend,
          gapeOpen: THREE.MathUtils.lerp(0.92, 0.88, u),
          walkCycle: THREE.MathUtils.lerp(0.15, 0.25, u),
          showPrey: true,
          swallowDepth: THREE.MathUtils.lerp(0.16, 0.17, u),
          snorkelExtend: THREE.MathUtils.lerp(1.0, 0.92, u),
          xrayTrachea: false,
          highlightSkin43: 0.0,
        },
        showEcologyRing: false,
      };
    },
  },
];

export function createPythonFilmDirectorV8(worlds, camera) {
  const camRig = createCinemaCameraRigV8(camera);
  let lastShotId = null;

  function evaluateFrame(frame) {
    const f = THREE.MathUtils.clamp(frame, 0, TOTAL_FRAMES - 1);
    const timeSec = f / FPS;

    let shot = SHOTS[SHOTS.length - 1];
    for (let i = 0; i < SHOTS.length; i++) {
      if (f >= SHOTS[i].f0 && f < SHOTS[i].f1) {
        shot = SHOTS[i];
        break;
      }
    }

    const isCutFrame = shot.id !== lastShotId;
    if (isCutFrame) {
      camRig.resetHistory();
      lastShotId = shot.id;
    }

    const u = (f - shot.f0) / Math.max(1, shot.f1 - shot.f0);
    const poseData = shot.pose(u, timeSec);

    worlds.updateWorlds({
      timeSec,
      activeScene: shot.scene,
      shotId: shot.id,
      ...poseData,
    });

    const camOut = camRig.evaluateShot(
      { ...shot.cam, isCutFrame, seed: shot.f0 * 0.01 },
      u,
      timeSec
    );

    const activeSceneObj =
      shot.scene === 'osteology' ? worlds.osteologyScene :
      shot.scene === 'jayneLab'  ? worlds.jayneLabScene :
                                   worlds.evergladesScene;

    // Villeneuve Pre-Twist Vacuum dimming pulse (`111.31s .. 111.67s`)
    const inVacuum = timeSec >= 111.31 && timeSec <= 111.67;

    return {
      frame: f,
      timeSec,
      shot,
      u,
      inVacuum,
      activeSceneObj,
      postParams: {
        focusDist: camOut.focusDist,
        dofRange:  camOut.dofRange,
        maxBlur:   camOut.maxBlur,
        bloomAmt:  shot.scene === 'everglades' ? 0.24 : 0.18,
        exposure:  inVacuum ? 0.72 : (shot.scene === 'everglades' ? 1.12 : 1.06),
        vignette:  inVacuum ? 0.45 : 0.24,
        look:      shot.scene === 'everglades' ? 'agx_golden' : 'agx_punchy',
        loopPhase: (f % 150) / 150.0,
        motionVec: camOut.motionVec,
      },
    };
  }

  return { evaluateFrame };
}

/**
 * Draws Clean, Widescreen `16:9` (`1920x1080`) Documentary Scientific Telemetry & Subtitles!
 */
export function drawPythonWidescreenHudV8(ctx, state, opts = { showCaptions: true }) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.clearRect(0, 0, W, H);

  const scale = W / 1920.0;

  if (opts.coverMode) {
    const grad = ctx.createLinearGradient(0, H * 0.55, 0, H);
    grad.addColorStop(0.0, 'rgba(6, 10, 14, 0.0)');
    grad.addColorStop(1.0, 'rgba(6, 10, 14, 0.88)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, H * 0.55, W, H * 0.45);

    ctx.save();
    ctx.font = `700 ${Math.round(74 * scale)}px "Space Grotesk", sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 22 * scale;
    ctx.fillText('HOW IT BREATHES WHILE SWALLOWING', Math.round(78 * scale), Math.round(H - 135 * scale));

    ctx.font = `600 ${Math.round(28 * scale)}px "IBM Plex Mono", monospace`;
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('GLOTTIS SNORKEL · 43% STRETCHY SKIN · JAYNE ET AL. (2022)', Math.round(80 * scale), Math.round(H - 72 * scale));
    ctx.restore();
    return;
  }

  if (state.inVacuum) return;

  // 1. Sleek Top-Right Scientific Telemetry Pill
  if (state.shot && state.shot.badge) {
    const boxW = Math.round(620 * scale);
    const boxH = Math.round(68 * scale);
    const padX = W - boxW - Math.round(48 * scale);
    const padY = Math.round(42 * scale);

    ctx.save();
    ctx.fillStyle = 'rgba(10, 15, 22, 0.66)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
    ctx.lineWidth = Math.max(1, 1.5 * scale);
    ctx.beginPath();
    ctx.roundRect(padX, padY, boxW, boxH, Math.round(8 * scale));
    ctx.fill();
    ctx.stroke();

    // Accent indicator bar
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(padX, padY + Math.round(10 * scale), Math.round(4 * scale), boxH - Math.round(20 * scale));

    ctx.font = `600 ${Math.round(16 * scale)}px "IBM Plex Mono", monospace`;
    ctx.fillStyle = '#93c5fd';
    ctx.fillText(state.shot.badge, padX + Math.round(18 * scale), padY + Math.round(27 * scale));

    ctx.font = `600 ${Math.round(20 * scale)}px "Space Grotesk", sans-serif`;
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(state.shot.metric, padX + Math.round(18 * scale), padY + Math.round(53 * scale));
    ctx.restore();
  }

  // 2. Clean Widescreen Cinema Subtitle Bar at Bottom Safe Zone
  if (opts.showCaptions !== false) {
    const t = state.timeSec;
    const cue = SUBTITLE_CUES.find((c) => t >= c.t0 && t < c.t1);
    if (cue) {
      ctx.save();
      ctx.font = `600 ${Math.round(33 * scale)}px "Space Grotesk", sans-serif`;
      ctx.textAlign = 'center';
      const textW = ctx.measureText(cue.txt).width;
      const pillW = Math.min(W - Math.round(120 * scale), textW + Math.round(56 * scale));
      const pillH = Math.round(58 * scale);
      const pillX = Math.round((W - pillW) * 0.5);
      const pillY = Math.round(H - 96 * scale);

      ctx.fillStyle = 'rgba(8, 12, 18, 0.74)';
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, Math.round(10 * scale));
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 8 * scale;
      ctx.fillText(cue.txt, Math.round(W * 0.5), pillY + Math.round(40 * scale), pillW - Math.round(32 * scale));
      ctx.restore();
    }
  }
}
