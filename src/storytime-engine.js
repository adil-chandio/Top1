// Storytime Stickman Engine — Ported from huashu-art-motion `y4_storytime.js` + `TOON.bean` (`toon.js`)
// Grammar: "Narration is the protagonist; visuals are reaction packs — character snaps poses in 0.1s with squash/stretch,
// lip-syncs on twos (12fps) from VO_ENV, cuts to over-the-shoulder monitor chaos, smash-cuts to silent deadpan close-up,
// and pulls out to tiny existential wide shot."

import { STORY_VO_ENV } from './storytime-vo-env.js';

export const STORY_W = 1920;
export const STORY_H = 1080;
export const STORY_DURATION = 40.0;
export const STORY_FPS = 24;

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a));

function rng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let z = Math.imul(s ^ (s >>> 15), 1 | s);
    z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

// Motion functions from huashu MO
export const SMO = {
  step: (t, fps = 24) => Math.floor(t * fps + 1e-6) / fps,
  expoOut: (p) => (p <= 0 ? 0 : p >= 1 ? 1 : 1 - Math.pow(2, -10 * p)),
  quintOut: (p) => { p = clamp(p); return 1 - Math.pow(1 - p, 5); },
  backOut: (p, s = 2.2) => { p = clamp(p); const q = p - 1; return 1 + (s + 1) * q * q * q + s * q * q; },
  springHz: (t, freq = 3, decay = 11) => (t <= 0 ? 0 : 1 - Math.exp(-decay * t) * Math.cos(TAU * freq * t)),
  settle: (t, amp, freq = 3.5, decay = 9) => (t <= 0 ? 0 : (amp * Math.sin(TAU * freq * t)) / Math.exp(decay * t)),
};

// Exact color palette from huashu `y4_storytime.md` §2
const PAL = {
  wall: '#DCE9EC',
  wallNight: '#CBD8E2',
  floor: '#E8DCC8',
  desk: '#E2C29B',
  deskSide: '#CDA97F',
  bgLine: '#5B6470',
  charLine: '#1B1B1F',
  skin: '#FFFFFF',      // Classic Marshmallow Storytime Stickman (TheOdd1sOut / Domics style!)
  shirt: '#3B82F6',     // Crisp Storyteller Hoodie/Tee Blue
  pants: '#334155',
  shoe: '#FAFAF6',
  hair: '#1E293B',
  skyNight: '#1E293B',
  moon: '#FEF08A',
  shelf: '#D9C3A0',
  books: ['#8FB3C9', '#E7A37B', '#B9C98F', '#C9B28F'],
  pot: '#E7A37B',
  leaf: '#8DBF8B',
  stand: '#9AA0AC',
  bezel: '#2B2D36',
  screen: '#181A24',
  mug: '#F26B4F',
  reactVoid: '#3D405B', // Exact y4_storytime reaction void color!
  sayBg: '#FFFFFF',
  sayInk: '#1B1B1F',
  mouthBg: '#6E2430',
  tongue: '#F07B7B',
  blush: 'rgba(255, 140, 120, 0.35)',
};

// Pre-generated syntax-highlighted code lines for monitor & insert shot
const CODE_COLS = ['#61AFEF', '#98C379', '#E5C07B', '#C678DD', '#56B6C2', '#ABB2BF'];
const ERR_COLS = ['#EF4444', '#F87171', '#FCA5A5', '#DC2626'];
const CODE_LINES = (() => {
  const r = rng(42);
  const out = [];
  let ind = 0;
  for (let i = 0; i < 220; i++) {
    if (r() < 0.2) ind = Math.min(4, ind + 1);
    else if (r() < 0.22) ind = Math.max(0, ind - 1);
    const toks = [];
    let x = ind * 32;
    const n = 2 + ((r() * 4) | 0);
    for (let k = 0; k < n; k++) {
      const w = 36 + r() * 145;
      toks.push([x, w, (r() * CODE_COLS.length) | 0]);
      x += w + 14;
    }
    out.push(toks);
  }
  return out;
})();

// Chapter Shot Guide for UI & QA
export const STORY_CHAPTERS = [
  { id: 1, at: 0.0, title: '11:00 PM — "5 Minute Fix"', label: '0:00 · Setup' },
  { id: 2, at: 7.0, title: 'Deleted One Semicolon (;)', label: '0:07 · Screen Insert' },
  { id: 3, at: 13.75, title: '3,400 RED ERRORS!', label: '0:13 · Compiler Chaos' },
  { id: 4, at: 18.05, title: 'Awkward Deadpan Silence', label: '0:18 · Smash Close-Up' },
  { id: 5, at: 20.25, title: '3:30 AM — Cold Coffee', label: '0:20 · Tiny Wide Shot' },
  { id: 6, at: 28.25, title: 'Ctrl+Z Punchline!', label: '0:28 · 4 Hours Gone' },
];

// Roman Urdu Subtitle Captions synced to the Urdu Voiceover!
export const STORY_CAPTIONS = [
  [0.35, 3.65, 'Kal raat 11 baje socha: bas 5 minute ka chota sa bug fix hai...'],
  [3.70, 6.75, '...fatafat fix kar ke aaram se so jaunga!'],
  [7.20, 11.45, 'Maine bas ek semicolon (;) hataya aur build chala di.'],
  [11.60, 15.10, 'Aur phir... POORI SCREEN LAAL!'],
  [15.20, 17.85, 'Teen hazaar chaar sau (3,400) ERRORS!'],
  // 18.05 -> 20.25: Intentionally NO caption & NO speech during the Smash Reaction Close-up!
  [20.40, 24.10, 'Raat ke 3:30 baj chuke thay, coffee thandi ho gayi thi...'],
  [24.15, 27.95, '...aur main apni zindagi ke faislon par ghaur kar raha tha.'],
  [28.40, 32.85, 'Aakhir tang aa kar Ctrl+Z dabaya, woh semicolon wapas lagaya...'],
  [33.10, 35.40, '...aur SAB CHAL PARA!'],
  [35.55, 39.10, '5 minute ka kaam, poore 4 GHANTAY kha gaya!'],
];

// Pose-to-Pose Keyframe Schedule: [time, poseName, expr, lookDir, speechBubble]
export const POSE_KEYS = [
  [0.00, 'rest', 'happy', [0, 0], null],
  [0.35, 'talk', 'happy', [0, 0], '11:00 PM · "Bas 5 min!"'],
  [2.50, 'point', 'happy', [0.8, -0.1], '11:00 PM · "Bas 5 min!"'],
  [4.45, 'proud', 'happy', [0, -0.1], 'Easy Fix -> Sleep (zzZ)'],
  [18.05, 'stiff', 'blank', [0, 0], null],          // Smash reaction close-up!
  [20.25, 'slump', 'blank', [-0.4, 0.2], null],     // Tiny existential wide shot
  [24.20, 'shrug', 'worry', [0, 0.2], 'Why did I choose coding...'],
  [28.25, 'type', 'talk', [0.9, 0.1], 'Ctrl + Z  [Undo]'],
  [31.20, 'point', 'talk', [0.9, 0], 'Semicolon (;) Wapas!'],
  [33.80, 'cheer', 'shock', [0.6, -0.1], 'BUILD PASSED!'],
  [35.55, 'shrug', 'worry', [0, 0], '5 Min = 4 GHANTAY?!'],
  [38.20, 'facepalm', 'blank', [0, 0.2], 'Goodnight @ 3:35 AM...'],
];

export const TOON_POSES = {
  rest:     { l: [-0.92, 1.05], r: [0.92, 1.05] },
  talk:     { l: [-0.92, 1.05], r: [1.12, 0.45] },
  point:    { l: [-0.90, 1.05], r: [1.78, -0.18] },
  proud:    { l: [-1.15, 0.52], r: [1.15, 0.52] },
  type:     { l: [0.55, 0.68],  r: [1.35, 0.66] },
  shrug:    { l: [-1.52, -0.08], r: [1.52, -0.08] },
  stiff:    { l: [-0.76, 1.22], r: [0.76, 1.22] },
  slump:    { l: [-0.68, 1.30], r: [0.68, 1.30] },
  cheer:    { l: [-1.45, -0.85], r: [1.45, -0.85] },
  facepalm: { l: [-0.90, 1.05], r: [0.22, -0.82] },
};

// Fixed blink schedule (2.4 - 3.4s apart, 83ms duration; slow 140ms blink at 19.3s deadpan!)
const BLINK_TIMES = [1.8, 4.9, 21.6, 25.1, 29.5, 32.8, 36.9];

// Lip-sync on twos (12fps) reading STORY_VO_ENV
export function mouthAt(t) {
  // Force mouth strictly closed during the silent reaction close-up (18.05 - 20.25s) per y4_storytime rule!
  if (t >= 18.02 && t < 20.28) return 0;
  const ts = SMO.step(t, 12);
  const idx = Math.round(ts * STORY_VO_ENV.fps);
  const v = idx >= 0 && idx < STORY_VO_ENV.a.length ? STORY_VO_ENV.a[idx] : 0;
  return v < 0.065 ? 0 : v < 0.21 ? 1 : 2;
}

// Evaluate Pose-to-Pose interpolation (0.10s expoOut snap + 7% volume-preserving squash settle!)
export function evalPoseAt(t) {
  const ts = SMO.step(t, 24);
  let k = 0;
  for (let i = 0; i < POSE_KEYS.length; i++) {
    if (ts >= POSE_KEYS[i][0]) k = i;
  }
  const cur = POSE_KEYS[k];
  const prv = POSE_KEYS[Math.max(0, k - 1)];
  const dt = ts - cur[0];
  const q = k === 0 ? 1 : SMO.expoOut(clamp(dt / 0.10));
  const pA = TOON_POSES[prv[1]] || TOON_POSES.rest;
  const pB = TOON_POSES[cur[1]] || TOON_POSES.rest;

  return {
    poseName: cur[1],
    pose: {
      l: [lerp(pA.l[0], pB.l[0], q), lerp(pA.l[1], pB.l[1], q)],
      r: [lerp(pA.r[0], pB.r[0], q), lerp(pA.r[1], pB.r[1], q)],
    },
    expr: cur[2],
    look: cur[3],
    bubble: cur[4],
    bubbleSince: t - cur[0],
    squash: k === 0 ? 1 : 1 + SMO.settle(dt, -0.075, 3.5, 9),
    since: dt,
  };
}

// Determine active camera mode based on y4_storytime 5-shot grammar
export function shotModeAt(t) {
  if (t >= 7.00 && t < 18.05) return 'insert_screen';   // Over-the-shoulder IDE monitor closeup!
  if (t >= 18.05 && t < 20.25) return 'smash_react';    // Smash-cut 2.1x deadpan face close-up in dark void!
  if (t >= 20.25 && t < 28.25) return 'tiny_wide';      // Comedic pull-out wide shot (tiny helpless character at 3:30 AM)
  if (t >= 35.55) return 'jump_in';                     // Jump-in 1.38x punchline shot!
  return 'medium';                                      // Classic waist-up medium desk shot
}

// Draw Storytime Marshmallow Stickman / Bean Character (ported from huashu TOON.bean)
export function drawStoryBean(c, o) {
  const R = o.s;
  const x = o.x;
  const y = o.y;
  const lw = o.lw || Math.max(5, R * 0.052);
  const sq = o.squash || 1;
  const pose = o.pose || TOON_POSES.rest;

  c.save();
  c.translate(x, y);
  c.scale(1 / Math.sqrt(sq), sq);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.strokeStyle = PAL.charLine;
  c.lineWidth = lw;

  const bodyTop = -R * 1.34;
  const shoulderY = bodyTop + R * 0.32;
  const shL = [-R * 0.42, shoulderY];
  const shR = [R * 0.42, shoulderY];

  // Stubby cartoon legs + white sneakers (visible in wide shot!)
  for (const sx of [-1, 1]) {
    c.fillStyle = PAL.skin;
    c.beginPath();
    c.roundRect(sx * R * 0.21 - R * 0.09, -R * 0.26, R * 0.18, R * 0.22, R * 0.05);
    c.fill();
    c.stroke();

    c.fillStyle = PAL.shoe;
    c.beginPath();
    c.ellipse(sx * R * 0.23, -R * 0.03, R * 0.17, R * 0.08, 0, 0, TAU);
    c.fill();
    c.stroke();
  }

  // Rounded marshmallow bean torso (hoodie/tee + shorts)
  const traceBody = () => {
    c.beginPath();
    c.moveTo(-R * 0.50, -R * 0.20);
    c.bezierCurveTo(-R * 0.63, -R * 0.76, -R * 0.55, bodyTop + R * 0.05, 0, bodyTop);
    c.bezierCurveTo(R * 0.55, bodyTop + R * 0.05, R * 0.63, -R * 0.76, R * 0.50, -R * 0.20);
    c.bezierCurveTo(R * 0.30, -R * 0.12, -R * 0.30, -R * 0.12, -R * 0.50, -R * 0.20);
    c.closePath();
  };

  c.fillStyle = PAL.shirt;
  traceBody();
  c.fill();
  c.save();
  traceBody();
  c.clip();
  c.fillStyle = PAL.pants;
  c.fillRect(-R, -R * 0.42, R * 2, R * 0.5);
  // Hoodie drawstring detail!
  c.strokeStyle = '#FFFFFF';
  c.lineWidth = Math.max(2.5, lw * 0.55);
  c.beginPath();
  c.moveTo(-R * 0.12, bodyTop + R * 0.16);
  c.lineTo(-R * 0.14, bodyTop + R * 0.48);
  c.moveTo(R * 0.12, bodyTop + R * 0.16);
  c.lineTo(R * 0.14, bodyTop + R * 0.48);
  c.stroke();
  c.restore();
  c.strokeStyle = PAL.charLine;
  c.lineWidth = lw;
  traceBody();
  c.stroke();

  // Noodle arms (double-stroked rounded tube + round marshmallow hands, exact TOON.bean technique!)
  const drawNoodleArm = (sh, tgt, side) => {
    const hx = sh[0] + tgt[0] * R * 0.62;
    const hy = sh[1] + tgt[1] * R * 0.62;
    const mx = (sh[0] + hx) / 2 + side * R * 0.08;
    const my = Math.max(sh[1], hy) + R * 0.12;

    c.beginPath();
    c.moveTo(sh[0], sh[1]);
    c.quadraticCurveTo(mx, my, hx, hy);
    c.strokeStyle = PAL.charLine;
    c.lineWidth = R * 0.17 + lw * 2;
    c.stroke();
    c.strokeStyle = PAL.skin;
    c.lineWidth = R * 0.17;
    c.stroke();

    // Short sleeve cap
    c.beginPath();
    c.moveTo(sh[0], sh[1]);
    c.lineTo(lerp(sh[0], mx, 0.52), lerp(sh[1], my, 0.52));
    c.strokeStyle = PAL.charLine;
    c.lineWidth = R * 0.25 + lw * 2;
    c.stroke();
    c.strokeStyle = PAL.shirt;
    c.lineWidth = R * 0.25;
    c.stroke();

    // Round marshmallow hand
    c.fillStyle = PAL.skin;
    c.strokeStyle = PAL.charLine;
    c.lineWidth = lw;
    c.beginPath();
    c.arc(hx, hy, R * 0.135, 0, TAU);
    c.fill();
    c.stroke();
    return [hx, hy];
  };

  drawNoodleArm(shL, pose.l, -1);
  // If facepalm, draw right arm AFTER head so the hand rests over the face!
  const isFacepalm = o.poseName === 'facepalm';
  if (!isFacepalm) drawNoodleArm(shR, pose.r, 1);

  // Head (0.93 aspect slightly wide marshmallow oval + tuft of messy hair!)
  const hy = bodyTop - R * 0.78 + (o.bob || 0);
  c.save();
  c.translate(0, hy);
  c.rotate(o.tilt || 0);

  // Signature Storytime Hair Tuft (Pappis rule: storytime avatars are distinguished by their hair tuft!)
  c.fillStyle = PAL.skin;
  c.strokeStyle = PAL.charLine;
  c.lineWidth = lw;

  // Head base oval
  c.beginPath();
  c.ellipse(0, 0, R * 1.0, R * 0.93, 0, 0, TAU);
  c.fill();
  c.stroke();

  // Iconic fluffy 2-spike tuft on top of marshmallow head
  c.beginPath();
  c.moveTo(-R * 0.28, -R * 0.86);
  c.quadraticCurveTo(-R * 0.42, -R * 1.28, -R * 0.06, -R * 1.12);
  c.quadraticCurveTo(R * 0.12, -R * 1.38, R * 0.34, -R * 1.04);
  c.quadraticCurveTo(R * 0.24, -R * 0.88, R * 0.18, -R * 0.86);
  c.fillStyle = PAL.skin;
  c.fill();
  c.stroke();
  // Cover seam line inside head
  c.fillStyle = PAL.skin;
  c.beginPath();
  c.ellipse(0, -R * 0.78, R * 0.32, R * 0.14, 0, 0, TAU);
  c.fill();

  // Eyebrows (primary emotion carrier in y4_storytime!)
  const ex = o.expr || 'talk';
  const lk = o.look || [0, 0];
  const browMap = {
    talk: [-0.02, 0.01],
    happy: [-0.07, 0.03],
    blank: [0.04, 0.0],
    worry: [-0.02, -0.12],
    shock: [-0.14, 0.03],
  };
  const brow = browMap[ex] || [0, 0];
  c.strokeStyle = PAL.charLine;
  c.lineWidth = lw * 1.35;
  for (const sx of [-1, 1]) {
    const by = -R * 0.18 + brow[0] * R;
    c.beginPath();
    c.moveTo(sx * R * 0.50, by);
    c.lineTo(sx * R * 0.20, by + brow[1] * R);
    c.stroke();
  }
  c.lineWidth = lw;

  // Dot eyes (shrinks to tiny 0.038R deadpan dots with no highlight on `blank`!)
  const gy = R * 0.14;
  for (const sx of [-1, 1]) {
    const gx = sx * R * 0.35;
    const pr = ex === 'blank' ? R * 0.042 : ex === 'shock' ? R * 0.062 : R * 0.088;
    c.fillStyle = PAL.charLine;
    if (o.blink) {
      c.beginPath();
      c.moveTo(gx - R * 0.09 + lk[0] * R * 0.07, gy);
      c.lineTo(gx + R * 0.09 + lk[0] * R * 0.07, gy);
      c.stroke();
    } else {
      const exX = gx + lk[0] * R * 0.09;
      const exY = gy + lk[1] * R * 0.07;
      c.beginPath();
      c.ellipse(exX, exY, pr, pr * (ex === 'blank' ? 1 : 1.24), 0, 0, TAU);
      c.fill();
      if (ex !== 'blank') {
        c.fillStyle = '#FFFFFF';
        c.beginPath();
        c.arc(exX - pr * 0.32, exY - pr * 0.42, pr * 0.34, 0, TAU);
        c.fill();
      }
    }
  }

  // Tired 3:30 AM eye-bags when in late-night slump/worry/facepalm shots (t >= 18.05)!
  if (o.tired) {
    c.strokeStyle = 'rgba(27, 27, 31, 0.45)';
    c.lineWidth = Math.max(2.5, lw * 0.55);
    for (const sx of [-1, 1]) {
      const gx = sx * R * 0.35;
      c.beginPath();
      c.arc(gx, gy + R * 0.11, R * 0.11, 0.25, Math.PI - 0.25);
      c.stroke();
    }
    c.strokeStyle = PAL.charLine;
    c.lineWidth = lw;
  }

  // Soft cheek blush
  c.fillStyle = PAL.blush;
  for (const sx of [-1, 1]) {
    c.beginPath();
    c.ellipse(sx * R * 0.66, R * 0.40, R * 0.11, R * 0.06, 0, 0, TAU);
    c.fill();
  }

  // 5 Mouth shapes: smile arc, deadpan flat line, wavy worry, half-open (1), wide-open with tongue (2)
  const m = o.mouth || 0;
  const my = R * 0.52;
  c.strokeStyle = PAL.charLine;
  c.lineWidth = lw;
  if (ex === 'blank' && !m) {
    c.beginPath();
    c.moveTo(-R * 0.13, my);
    c.lineTo(R * 0.13, my);
    c.stroke();
  } else if (ex === 'worry' && !m) {
    c.beginPath();
    c.moveTo(-R * 0.15, my + R * 0.03);
    c.quadraticCurveTo(-R * 0.05, my - R * 0.05, 0, my + R * 0.01);
    c.quadraticCurveTo(R * 0.06, my + R * 0.06, R * 0.15, my - R * 0.01);
    c.stroke();
  } else if (!m) {
    c.beginPath();
    c.moveTo(-R * 0.14, my - R * 0.02);
    c.quadraticCurveTo(0, my + R * 0.11, R * 0.14, my - R * 0.02);
    c.stroke();
  } else {
    const mh = m === 1 ? R * 0.12 : R * 0.24;
    const mw = m === 1 ? R * 0.15 : R * 0.20;
    c.fillStyle = PAL.mouthBg;
    c.beginPath();
    c.moveTo(-mw, my - R * 0.03);
    c.quadraticCurveTo(0, my - R * 0.07, mw, my - R * 0.03);
    c.quadraticCurveTo(mw * 0.9, my + mh, 0, my + mh);
    c.quadraticCurveTo(-mw * 0.9, my + mh, -mw, my - R * 0.03);
    c.closePath();
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = PAL.tongue;
    c.beginPath();
    c.ellipse(0, my + mh, mw * 0.65, mh * 0.48, 0, 0, TAU);
    c.fill();
    c.restore();
    c.stroke();
  }

  c.restore(); // end head

  if (isFacepalm) drawNoodleArm(shR, pose.r, 1);
  c.restore(); // end character

  return { head: [x, y + hy * sq] };
}

// Sweat drop sliding down temple (huashu TOON.sweat)
function drawSweatDrop(c, x, y, r, p) {
  if (p <= 0 || p >= 1) return;
  const yy = y + p * r * 3.0;
  const a = p < 0.82 ? 1 : 1 - (p - 0.82) / 0.18;
  c.save();
  c.globalAlpha = a;
  c.fillStyle = '#9ED8F5';
  c.strokeStyle = PAL.charLine;
  c.lineWidth = Math.max(3.5, r * 0.13);
  c.beginPath();
  c.moveTo(x, yy - r * 1.45);
  c.quadraticCurveTo(x + r * 1.05, yy + r * 0.1, x, yy + r);
  c.quadraticCurveTo(x - r * 1.05, yy + r * 0.1, x, yy - r * 1.45);
  c.fill();
  c.stroke();
  c.fillStyle = '#FFFFFF';
  c.beginPath();
  c.ellipse(x - r * 0.28, yy - r * 0.05, r * 0.18, r * 0.32, 0, 0, TAU);
  c.fill();
  c.restore();
}

// Pop-in comic marks "?!", "✓", etc. with 30% backOut overshoot (huashu TOON.mark)
function drawComicMark(c, text, x, y, p, size = 115, color = '#EF4444') {
  if (p <= 0) return;
  const sc = SMO.backOut(clamp(p), 2.8);
  c.save();
  c.translate(x, y);
  c.scale(sc, sc);
  c.font = `900 ${size}px sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.strokeStyle = '#FFFFFF';
  c.lineWidth = size * 0.16;
  c.strokeText(text, 0, 0);
  c.fillStyle = color;
  c.fillText(text, 0, 0);
  c.restore();
}

// Draw cozy bedroom background (light, low-saturation 3px #5B6470 lines so character's 10px black lines POP!)
function drawBedroom(c, t, isLateNight) {
  const fy = 1095;
  c.fillStyle = isLateNight ? PAL.wallNight : PAL.wall;
  c.fillRect(-1200, -900, 4400, 3000);

  c.fillStyle = PAL.floor;
  c.fillRect(-1200, fy, 4400, 1200);

  c.strokeStyle = PAL.bgLine;
  c.lineWidth = 3.5;
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(-1200, fy);
  c.lineTo(3200, fy);
  c.stroke();

  // Night Window on left wall (moon rises higher at 3:30 AM!)
  const wx = 120, wy = 130, ww = 330, wh = 240;
  c.save();
  c.beginPath();
  c.roundRect(wx, wy, ww, wh, 14);
  c.clip();
  c.fillStyle = PAL.skyNight;
  c.fillRect(wx, wy, ww, wh);
  // Twinkling stars
  const sr = rng(19);
  c.fillStyle = '#E2E8F0';
  for (let i = 0; i < 14; i++) {
    c.beginPath();
    c.arc(wx + 24 + sr() * (ww - 48), wy + 20 + sr() * (wh - 50), 2.2, 0, TAU);
    c.fill();
  }
  // Crescent / full moon
  const moonY = isLateNight ? wy + 58 : wy + 135;
  c.fillStyle = PAL.moon;
  c.beginPath();
  c.arc(wx + ww * 0.72, moonY, 32, 0, TAU);
  c.fill();
  c.restore();

  c.strokeStyle = PAL.bgLine;
  c.lineWidth = 3.5;
  c.beginPath();
  c.roundRect(wx, wy, ww, wh, 14);
  c.moveTo(wx + ww / 2, wy);
  c.lineTo(wx + ww / 2, wy + wh);
  c.moveTo(wx, wy + wh / 2);
  c.lineTo(wx + ww, wy + wh / 2);
  c.stroke();

  // Wall Digital Clock (shows 11:00 PM early, 03:30 AM after 20.25s!)
  const clkX = 530, clkY = 175;
  c.fillStyle = '#1E293B';
  c.beginPath();
  c.roundRect(clkX, clkY, 175, 68, 12);
  c.fill();
  c.stroke();
  c.fillStyle = isLateNight ? '#F87171' : '#38BDF8';
  c.font = '700 30px monospace';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(isLateNight ? '03:30 AM' : '11:00 PM', clkX + 87.5, clkY + 35);

  // Wall Bookshelf & Potted Plant on right (exact y4_storytime room props)
  const sx = 1320, sy = 370, sw = 420;
  c.fillStyle = PAL.shelf;
  c.fillRect(sx, sy, sw, 18);
  c.strokeRect(sx, sy, sw, 18);

  const br = rng(9);
  let bx = sx + 22;
  while (bx < sx + sw * 0.68) {
    const bw = 26 + br() * 22;
    const bh = 74 + br() * 42;
    c.fillStyle = PAL.books[(br() * 4) | 0];
    c.fillRect(bx, sy - bh, bw, bh);
    c.strokeRect(bx, sy - bh, bw, bh);
    bx += bw + 6;
  }

  const px = sx + sw * 0.84;
  c.fillStyle = PAL.pot;
  c.beginPath();
  c.moveTo(px - 30, sy);
  c.lineTo(px - 38, sy - 58);
  c.lineTo(px + 38, sy - 58);
  c.lineTo(px + 30, sy);
  c.closePath();
  c.fill();
  c.stroke();

  c.fillStyle = PAL.leaf;
  for (const [dx, a] of [[-18, -0.5], [0, 0], [18, 0.5]]) {
    c.beginPath();
    c.ellipse(px + dx, sy - 100, 16, 46, a, 0, TAU);
    c.fill();
    c.stroke();
  }
}

// Draw foreground desk, glowing computer monitor, and coffee mug (steaming at 11PM, ice-cold at 3:30AM!)
function drawForegroundDesk(c, t, isLateNight, buildFixed) {
  const dy = 968;
  c.lineWidth = 3.5;
  c.strokeStyle = PAL.bgLine;

  // Computer monitor on right side of desk
  const mx = 1140, my = dy - 340 - 62, mw = 520, mh = 340;
  c.fillStyle = PAL.stand;
  c.fillRect(mx + mw / 2 - 20, dy - 64, 40, 64);
  c.strokeRect(mx + mw / 2 - 20, dy - 64, 40, 64);
  c.beginPath();
  c.ellipse(mx + mw / 2, dy, 92, 11, 0, 0, TAU);
  c.fill();
  c.stroke();

  c.fillStyle = PAL.bezel;
  c.beginPath();
  c.roundRect(mx, my, mw, mh, 18);
  c.fill();
  c.stroke();

  // Screen content
  c.save();
  c.beginPath();
  c.roundRect(mx + 14, my + 14, mw - 28, mh - 28, 8);
  c.clip();
  const isErrorState = t >= 13.75 && !buildFixed;
  c.fillStyle = isErrorState ? '#2A1215' : buildFixed ? '#0F291E' : PAL.screen;
  c.fillRect(mx, my, mw, mh);

  const lh = 22;
  const off = isErrorState ? (t * 90) % lh : (t * 24) % lh;
  for (let i = 0; i < 18; i++) {
    const y = my + 28 + i * lh - off;
    for (const [x, w, col] of CODE_LINES[i % CODE_LINES.length]) {
      c.fillStyle = isErrorState
        ? ERR_COLS[col % ERR_COLS.length]
        : buildFixed
          ? '#34D399'
          : CODE_COLS[col % CODE_COLS.length];
      c.globalAlpha = 0.82;
      c.fillRect(mx + 28 + x * 0.32, y, w * 0.32, 8);
    }
  }
  c.restore();
  c.globalAlpha = 1;

  // Desk tabletop & front apron
  c.fillStyle = PAL.desk;
  c.fillRect(-1200, dy, 4400, 42);
  c.strokeRect(-1200, dy, 4400, 42);
  c.fillStyle = PAL.deskSide;
  c.fillRect(-1200, dy + 42, 4400, 900);
  c.strokeRect(-1200, dy + 42, 4400, 900);

  // Coffee Mug on left side of desk
  const cx = 215;
  c.fillStyle = PAL.mug;
  c.beginPath();
  c.roundRect(cx, dy - 94, 72, 94, 10);
  c.fill();
  c.stroke();
  c.beginPath();
  c.arc(cx + 80, dy - 52, 22, -1.2, 1.2);
  c.lineWidth = 8;
  c.stroke();
  c.lineWidth = 3.5;

  // At 11:00 PM: warm rising steam! At 3:30 AM: little blue ice-cold "THANDI" snowflake/arrow!
  if (!isLateNight) {
    c.strokeStyle = 'rgba(255,255,255,0.75)';
    c.lineWidth = 4;
    for (const dx of [22, 48]) {
      const wave = Math.sin(t * 4 + dx) * 6;
      c.beginPath();
      c.moveTo(cx + dx, dy - 108);
      c.quadraticCurveTo(cx + dx + wave, dy - 135, cx + dx - wave, dy - 162);
      c.stroke();
    }
  } else if (t >= 20.25 && t < 28.25) {
    c.fillStyle = '#0284C7';
    c.font = '800 24px sans-serif';
    c.textAlign = 'center';
    c.fillText('ICE COLD', cx + 36, dy - 120);
  }
}

// Over-the-Shoulder Computer Screen Insert Shot (7.00s -> 18.05s, ported from huashu `y4_storytime.js` `insert()`)
function drawScreenInsertShot(c, t) {
  const lt = t - 7.00;
  const T_DELETE = 8.35;    // Semicolon deleted!
  const T_BUILD  = 10.65;   // Build triggered!
  const T_RED    = 13.75;   // POORI SCREEN LAAL!
  const T_SLAM   = 15.25;   // 3,400 ERRORS! slammed onto screen!

  const redDt = t - T_RED;
  const slamDt = t - T_SLAM;

  const shake = (redDt > 0 && redDt < 0.35 ? SMO.settle(redDt, 14, 9, 13) : 0)
              + (slamDt > 0 && slamDt < 0.42 ? SMO.settle(slamDt, 22, 10, 12) : 0);
  const zoom = 1.05 - 0.05 * SMO.expoOut(clamp(lt / 0.26))
             + (slamDt > 0 ? 0.05 * SMO.expoOut(clamp(slamDt / 0.14)) : 0);

  c.fillStyle = '#13151F';
  c.fillRect(0, 0, STORY_W, STORY_H);

  const bx = STORY_W * 0.08;
  const by = STORY_H * 0.07;
  const bw = STORY_W * 0.84;
  const bh = STORY_H * 0.78;

  c.save();
  c.translate(STORY_W / 2 + shake, STORY_H / 2 - shake * 0.4);
  c.scale(zoom, zoom);
  c.translate(-STORY_W / 2, -STORY_H / 2);

  // Monitor Bezel
  c.fillStyle = '#2B2D36';
  c.beginPath();
  c.roundRect(bx, by, bw, bh, 32);
  c.fill();

  const sx = bx + 36, sy = by + 36, sw = bw - 72, sh = bh - 72;
  c.save();
  c.beginPath();
  c.roundRect(sx, sy, sw, sh, 14);
  c.clip();

  c.fillStyle = t >= T_RED ? '#1F0B0E' : '#181A24';
  c.fillRect(sx, sy, sw, sh);

  // Top IDE Window Bar
  c.fillStyle = '#232634';
  c.fillRect(sx, sy, sw, 62);
  ['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => {
    c.fillStyle = col;
    c.beginPath();
    c.arc(sx + 38 + i * 30, sy + 31, 9.5, 0, TAU);
    c.fill();
  });

  c.fillStyle = '#9AA3B8';
  c.font = '700 26px monospace';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('app.js — VS Code (Nightly)', sx + sw / 2, sy + 32);

  // Live Error Counter in Top Right!
  if (t >= T_BUILD) {
    const errCount = t < T_RED
      ? Math.floor(seg(t, T_BUILD, T_RED) * 48)
      : t < T_SLAM
        ? Math.floor(48 + Math.pow(seg(t, T_RED, T_SLAM), 2.1) * 3352)
        : 3400;
    c.fillStyle = errCount > 0 ? '#F87171' : '#9AA3B8';
    c.font = '800 28px monospace';
    c.textAlign = 'right';
    c.fillText(`✖ ${errCount.toLocaleString()} ERRORS`, sx + sw - 28, sy + 32);
  }

  // Phase 1 (7.00 -> 11.40): Code Editor showing line 42 where `;` gets deleted + `npm run build` button!
  if (t < 11.55) {
    const codeY = sy + 135;
    const hasSemi = t < T_DELETE;
    const cursorBlink = Math.floor(t * 4) % 2 === 0;

    const editorLines = [
      ['40', 'function fixTinyBug(user) {', '#61AFEF'],
      ['41', '  const status = checkAuth(user);', '#98C379'],
      ['42', `  return status.ok${hasSemi ? ';' : ''}${cursorBlink ? '|' : ''}`, hasSemi ? '#E5C07B' : '#F87171'],
      ['43', '}', '#61AFEF'],
    ];
    c.font = '600 36px monospace';
    c.textAlign = 'left';
    editorLines.forEach(([num, code, col], idx) => {
      const yy = codeY + idx * 62;
      if (idx === 2) {
        c.fillStyle = hasSemi ? 'rgba(56,189,248,0.10)' : 'rgba(239,68,68,0.18)';
        c.fillRect(sx, yy - 30, sw, 56);
      }
      c.fillStyle = '#5C6370';
      c.fillText(num, sx + 36, yy);
      c.fillStyle = col;
      c.fillText(code, sx + 115, yy);
    });

    // Deleted semicolon pop badge
    if (t >= T_DELETE) {
      const dp = clamp((t - T_DELETE) / 0.25);
      const sc = SMO.backOut(dp, 2.2);
      c.save();
      c.translate(sx + 820, codeY + 124);
      c.scale(sc, sc);
      c.fillStyle = '#EF4444';
      c.beginPath();
      c.roundRect(-125, -26, 250, 52, 14);
      c.fill();
      c.fillStyle = '#FFFFFF';
      c.font = '700 24px sans-serif';
      c.textAlign = 'center';
      c.fillText('Deleted  ";"', 0, 2);
      c.restore();
    }

    // Terminal box at bottom: `> npm run build`
    const termY = sy + sh - 165;
    c.fillStyle = '#11131C';
    c.fillRect(sx, termY, sw, 165);
    c.fillStyle = '#34D399';
    c.font = '700 32px monospace';
    c.textAlign = 'left';
    const cmd = t < 9.5 ? '$ ' : t < T_BUILD ? '$ npm run build'.slice(0, 2 + Math.floor(seg(t, 9.5, 10.5) * 14)) : '$ npm run build   [BUILDING...]';
    c.fillText(cmd, sx + 340, termY + 62);
  } else {
    // Phase 2 (11.55 -> 18.05): Accelerating Red Stack-Trace Wall + Giant "3,400 ERRORS!" Slam!
    const k = Math.max(0, t - 11.55);
    const scr = 55 * (k * 5 + Math.pow(k * 0.65, 3) * 8);
    const lh = 46;
    const top = sy + 72;
    const y0 = top + 40 - scr;

    for (let i = Math.max(0, Math.floor((top - y0) / lh)); ; i++) {
      const y = y0 + i * lh;
      if (y > sy + sh) break;
      if (y < top) continue;
      c.fillStyle = t >= T_RED ? '#7F1D1D' : '#4A4F66';
      c.fillRect(sx + 30, y - 10, 48, 16);
      for (const [x, w, col] of CODE_LINES[i % CODE_LINES.length]) {
        c.fillStyle = t >= T_RED ? ERR_COLS[(col + i) % ERR_COLS.length] : CODE_COLS[col % CODE_COLS.length];
        c.beginPath();
        c.roundRect(sx + 105 + x * 1.15, y - 12, w * 1.15, 20, 9);
        c.fill();
      }
    }

    // At 13.75s: Red Alert Vignette pulse ("POORI SCREEN LAAL!")
    if (t >= T_RED) {
      const pulse = 0.25 + 0.12 * Math.sin(t * 14);
      c.fillStyle = `rgba(220, 38, 38, ${pulse.toFixed(3)})`;
      c.fillRect(sx, top, sw, sh - 62);
    }

    // At 15.25s: Giant "3,400 ERRORS!" Slams onto the screen with backOut overshoot!
    if (slamDt > 0) {
      c.fillStyle = `rgba(12, 8, 12, ${(0.62 * SMO.expoOut(clamp(slamDt / 0.16))).toFixed(3)})`;
      c.fillRect(sx, top, sw, sh - 62);

      const sc = SMO.backOut(clamp(slamDt / 0.24), 3.2);
      c.save();
      c.translate(sx + sw / 2, sy + sh / 2 + 12);
      c.scale(sc, sc);
      c.font = '900 154px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      c.strokeStyle = '#13151F';
      c.lineWidth = 26;
      c.strokeText('3,400 ERRORS!', 0, 0);
      c.fillStyle = '#FFCB6B';
      c.fillText('3,400 ERRORS!', 0, 0);
      c.restore();
    }
  }

  c.restore(); // end screen clip
  c.restore(); // end monitor zoom/shake

  // Over-the-Shoulder Foreground Silhouette of Marshmallow Character's Back of Head (with cool monitor rim-light, per y4_storytime.md §4.5!)
  const hx = STORY_W * 0.19;
  const hy = STORY_H + 30 + (slamDt > 0 ? -SMO.settle(slamDt, 22, 4, 7) : 0) + Math.sin(t * 2.5) * 4;
  c.save();
  c.translate(hx, hy);
  // Shoulders
  c.fillStyle = '#2563EB';
  c.strokeStyle = PAL.charLine;
  c.lineWidth = 12;
  c.beginPath();
  c.ellipse(0, 20, 210, 120, 0, Math.PI, TAU);
  c.fill();
  c.stroke();
  // Back of marshmallow head + cool screen rim glow on right edge
  c.fillStyle = '#E2E8F0';
  c.beginPath();
  c.ellipse(0, -185, 158, 148, 0, 0, TAU);
  c.fill();
  // Rim highlight facing monitor
  c.strokeStyle = t >= T_RED ? '#F87171' : '#60A5FA';
  c.lineWidth = 10;
  c.beginPath();
  c.arc(6, -185, 150, -0.9, 0.7);
  c.stroke();
  // Outer ink contour
  c.strokeStyle = PAL.charLine;
  c.lineWidth = 12;
  c.beginPath();
  c.ellipse(0, -185, 158, 148, 0, 0, TAU);
  c.stroke();
  c.restore();
}

// Speech Bubble in screen space (pops with backOut, exact y4_storytime style)
function drawSpeechBubble(c, text, since) {
  if (!text || since < 0) return;
  const sc = SMO.backOut(clamp(since / 0.22), 2.2);
  c.save();
  c.font = '700 42px sans-serif';
  const tw = c.measureText(text).width;
  const bw = Math.max(260, tw + 76);
  const bh = 96;
  const bx = 860;
  const by = 148;

  c.translate(bx + 50, by + bh);
  c.scale(sc, sc);
  c.translate(-(bx + 50), -(by + bh));

  c.fillStyle = PAL.sayBg;
  c.strokeStyle = PAL.sayInk;
  c.lineWidth = 6;
  c.lineJoin = 'round';
  c.beginPath();
  c.roundRect(bx, by, bw, bh, 34);
  c.moveTo(bx + 55, by + bh);
  c.lineTo(bx + 18, by + bh + 46);
  c.lineTo(bx + 108, by + bh);
  c.fill();
  c.stroke();

  // Erase inner border seam of bubble tail
  c.fillStyle = PAL.sayBg;
  c.fillRect(bx + 58, by + bh - 6, 46, 10);

  c.fillStyle = PAL.sayInk;
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.fillText(text, bx + 38, by + bh / 2 + 2);
  c.restore();
}

// Crisp Storytime Subtitle Bar at bottom (Roman Urdu + Urdu narration sync)
function drawStoryCaption(c, t) {
  const cap = STORY_CAPTIONS.find(([s, e]) => t >= s && t <= e);
  if (!cap) return;
  const [, , line] = cap;

  c.save();
  c.font = '700 38px sans-serif';
  const tw = c.measureText(line).width;
  const padX = 36;
  const bw = tw + padX * 2;
  const bh = 68;
  const bx = (STORY_W - bw) / 2;
  const by = STORY_H - 106;

  c.fillStyle = 'rgba(20, 22, 31, 0.86)';
  c.beginPath();
  c.roundRect(bx, by, bw, bh, 18);
  c.fill();

  c.fillStyle = '#F8FAFC';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(line, STORY_W / 2, by + bh / 2 + 2);
  c.restore();
}

// Master Frame Renderer: renderStorytimeFrame(ctx, t)
export function renderStorytimeFrame(c, tRaw) {
  const t = clamp(tRaw, 0, STORY_DURATION);
  const mode = shotModeAt(t);
  const isLateNight = t >= 20.25;
  const buildFixed = t >= 33.80;

  c.save();

  // 1. Over-the-shoulder Screen Insert Shot (7.00s -> 18.05s)
  if (mode === 'insert_screen') {
    // Optional 0.22s whip-pan blur streak right at 7.00s!
    drawScreenInsertShot(c, t);
    if (t < 7.20) {
      const wp = 1 - (t - 7.00) / 0.20;
      c.fillStyle = `rgba(220, 233, 236, ${(wp * 0.45).toFixed(3)})`;
      c.fillRect(0, 0, STORY_W, STORY_H);
    }
    drawStoryCaption(c, t);
    c.restore();
    return { mode, mouth: 0 };
  }

  // Evaluate Character State (24fps stepped pose-to-pose + 12fps VO_ENV mouth)
  const st = evalPoseAt(t);
  const mouth = mouthAt(t);
  const slowDeadpanBlink = t >= 19.25 && t < 19.42;
  const normalBlink = BLINK_TIMES.some((b) => t >= b && t < b + 0.085);
  const blink = slowDeadpanBlink || normalBlink ? 1 : 0;

  const charX = 640;
  const charFootY = 1095;
  const baseR = 205;
  const breathe = 1 + 0.012 * Math.sin((TAU * t) / 1.6);
  const headBob = mouth * baseR * 0.015;

  // 2. Smash-Cut Reaction Close-up (18.05s -> 20.25s, exact y4_storytime.md §2 & §4.2!)
  if (mode === 'smash_react') {
    const lt = t - 18.05;
    // Remove room background -> Cold dark #3D405B void + dramatic radial vignette!
    c.fillStyle = PAL.reactVoid;
    c.fillRect(0, 0, STORY_W, STORY_H);
    const vig = c.createRadialGradient(STORY_W / 2, STORY_H / 2, 220, STORY_W / 2, STORY_H / 2, 1100);
    vig.addColorStop(0, 'rgba(61, 64, 91, 0)');
    vig.addColorStop(1, 'rgba(15, 17, 28, 0.72)');
    c.fillStyle = vig;
    c.fillRect(0, 0, STORY_W, STORY_H);

    // Smash zoom: starts at 1.22x and springs to 1.0x (freq 3, decay 11)
    const smashScale = 1 + 0.22 * Math.max(0, 1 - SMO.springHz(lt, 3, 11));
    c.save();
    c.translate(STORY_W / 2, STORY_H / 2);
    c.scale(smashScale, smashScale);
    c.translate(-STORY_W / 2, -STORY_H / 2);

    const bigR = 340; // Full face + deadpan mouth + hoodie collar centered in frame!
    const info = drawStoryBean(c, {
      x: STORY_W / 2,
      y: STORY_H + bigR * 1.18,
      s: bigR,
      poseName: 'stiff',
      pose: TOON_POSES.stiff,
      expr: 'blank',
      mouth: 0, // Strictly silent!
      blink,
      look: [0, 0],
      squash: 1,
      tired: true,
    });

    // Sweat drop sliding down temple starting 0.3s into the awkward silence!
    const swP = clamp((lt - 0.28) / 1.15);
    if (swP > 0) {
      const easedSw = SMO.expoOut(swP) * 0.55 + swP * 0.45;
      drawSweatDrop(c, STORY_W / 2 + bigR * 0.78, info.head[1] - bigR * 0.24, 30, easedSw);
    }
    c.restore();

    // 2-frame 50% white smash flash on cut entry (y4_storytime.md §4.2!)
    if (lt < 0.08) {
      c.fillStyle = `rgba(255, 255, 255, ${(0.52 * (1 - lt / 0.08)).toFixed(3)})`;
      c.fillRect(0, 0, STORY_W, STORY_H);
    }

    c.restore();
    return { mode, mouth: 0 };
  }

  // 3. Room Camera Shots: `medium`, `tiny_wide` (0.54x pull-out!), or `jump_in` (1.38x punchline!)
  let cam = { x: STORY_W / 2, y: STORY_H / 2, z: 1.0 };
  if (mode === 'medium') {
    // Opening settle 1.04 -> 1.00 in first 0.5s per y4_storytime.md §3
    const openZ = t < 0.55 ? lerp(1.04, 1.0, SMO.expoOut(t / 0.55)) : 1.0;
    cam = { x: STORY_W / 2, y: STORY_H / 2, z: openZ };
  } else if (mode === 'tiny_wide') {
    // Comedic wide shot: character looks tiny & helpless in the middle of the room at 3:30 AM!
    const p = clamp((t - 20.25) / 2.5);
    const z = lerp(0.58, 0.54, SMO.quintOut(p));
    cam = { x: 920, y: 610, z };
  } else if (mode === 'jump_in') {
    // Hard jump-in to 1.38x on the 4-hour punchline!
    cam = { x: charX + 110, y: 585, z: 1.38 };
  }

  c.save();
  c.translate(STORY_W / 2, STORY_H / 2);
  c.scale(cam.z, cam.z);
  c.translate(-cam.x, -cam.y);

  drawBedroom(c, t, isLateNight);

  const info = drawStoryBean(c, {
    x: charX,
    y: charFootY,
    s: baseR,
    poseName: st.poseName,
    pose: st.pose,
    expr: st.expr,
    mouth,
    blink,
    look: st.look,
    squash: st.squash * breathe,
    bob: headBob,
    tired: isLateNight,
  });

  // Desk sits in front of character's waist in medium/jump_in, and in wide shot too (consistent world canvas!)
  drawForegroundDesk(c, t, isLateNight, buildFixed);

  // Pop-in Comic Symbols ("?!" on 4-hour realization at 35.6s, "✅" on build pass at 33.9s!)
  if (t >= 33.90 && t < 35.50) {
    drawComicMark(c, '!', info.head[0] + baseR * 1.25, info.head[1] - baseR * 0.55, (t - 33.90) / 0.24, 125, '#10B981');
  }
  if (t >= 35.60 && t < 39.50) {
    const l = t - 35.60;
    c.save();
    const wobble = 0.12 + SMO.settle(l, 0.14, 3, 6);
    c.translate(info.head[0] + baseR * 1.28, info.head[1] - baseR * 0.58);
    c.rotate(wobble);
    drawComicMark(c, '?!', 0, 0, l / 0.26, 120, '#EF4444');
    c.restore();
  }

  c.restore(); // end world camera

  // Screen-space Speech Bubble (hidden during wide shot's quiet first half for comedic emptiness)
  if (st.bubble && !(mode === 'tiny_wide' && t < 24.20)) {
    drawSpeechBubble(c, st.bubble, st.bubbleSince);
  }

  drawStoryCaption(c, t);
  c.restore();

  return { mode, mouth, poseName: st.poseName };
}
