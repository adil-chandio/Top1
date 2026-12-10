// STIX v3.1 — CODE character, PROPER body + hands (user fix 2026-12-10)!
// Skill grammar: MO easing/spring + TOON.poseAt + squash + blink + sweat! PURE CODE — no images!
(() => {
const { clamp, lerp } = U;
const INK = '#141414', SKIN = '#FFFFFF', GOLD = '#F5D264', TEAL = '#38A88F';
const COAT = '#FFFFFF', COAT_SH = '#E4E7EC', TANK = '#262626', IRIS = '#A66B2F';
const AMBER = '#D98A32', GOLD_M = '#E8B84B';

const STIX_POSES = {
  rest:   { l: [-1.15, 1.35], r: [1.15, 1.35] },
  talk:   { l: [-1.35, 0.95], r: [1.35, 0.55] },
  point:  { l: [-1.15, 1.35], r: [2.45, -0.15] },
  cross:  { l: [1.15, 0.52], r: [-1.15, 0.82] },
  eureka: { l: [-1.15, 1.35], r: [0.85, -2.15] },
  shock:  { l: [-1.75, -1.45], r: [1.75, -1.45] },
  grin:   { l: [-1.25, 1.25], r: [1.45, 0.95] },
};

function spikes(c, cx, cy, rIn, rOut, n, phase, fill) {
  c.beginPath();
  for (let i = 0; i < 2 * n; i++) {
    const a = phase + i * Math.PI / n, r = i % 2 === 0 ? rOut : rIn;
    const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
    i ? c.lineTo(x, y) : c.moveTo(x, y);
  }
  c.closePath(); c.fillStyle = fill; c.fill(); c.stroke();
}

// mitten glove hand (palm + thumb + grooves!)!
function hand(c, x, y, ang, R, lw) {
  c.save(); c.translate(x, y); c.rotate(ang);
  c.fillStyle = INK;
  c.beginPath(); c.roundRect(-R * 0.20, -R * 0.16, R * 0.42, R * 0.34, R * 0.14); c.fill();
  c.beginPath(); c.arc(-R * 0.16, -R * 0.20, R * 0.13, 0, U.TAU); c.fill();  // thumb!
  c.strokeStyle = 'rgba(255,255,255,0.34)'; c.lineWidth = lw * 0.55;
  for (let i = 0; i < 2; i++) {
    c.beginPath(); c.moveTo(R * 0.04 + i * R * 0.10, -R * 0.10); c.lineTo(R * 0.04 + i * R * 0.10, R * 0.12); c.stroke();
  }
  c.restore();
}

function drawStix(c, o) {
  const R = o.s, sq = o.squash || 1;
  c.save();
  c.translate(o.x, o.y);
  c.scale(1 / Math.sqrt(sq), sq);
  c.lineJoin = 'round'; c.lineCap = 'round';
  c.strokeStyle = INK; c.lineWidth = R * 0.075;
  const hipY = -R * 0.52, footY = -R * 0.10;
  // legs (thigh + shin, slight stance!) + boots!
  for (const sx of [-1, 1]) {
    const kx = sx * R * 0.46, ky = hipY + (footY - hipY) * 0.52;
    c.beginPath(); c.moveTo(sx * R * 0.30, hipY); c.lineTo(kx, ky); c.lineTo(sx * R * 0.52, footY + R * 0.06); c.stroke();
    c.fillStyle = SKIN; c.beginPath(); c.roundRect(sx * R * 0.52 - R * 0.32, footY - R * 0.08, R * 0.66, R * 0.32, R * 0.12); c.fill(); c.stroke();
    c.fillStyle = AMBER; c.beginPath(); c.roundRect(sx * R * 0.52 - R * 0.28, footY + R * 0.10, R * 0.58, R * 0.12, R * 0.05); c.fill(); c.stroke();
  }
  const bodyTop = -R * 1.62, shoulderY = bodyTop + R * 0.22;
  // coat: shoulders curve + trapezoid + tails!
  c.fillStyle = COAT;
  c.beginPath();
  c.moveTo(-R * 0.78, shoulderY - R * 0.10);
  c.quadraticCurveTo(-R * 1.02, shoulderY + R * 0.28, -R * 0.98, bodyTop + R * 0.75);
  c.lineTo(-R * 1.10, hipY + R * 0.42);
  c.lineTo(R * 1.10, hipY + R * 0.42);
  c.lineTo(R * 0.98, bodyTop + R * 0.75);
  c.quadraticCurveTo(R * 1.02, shoulderY + R * 0.28, R * 0.78, shoulderY - R * 0.10);
  c.closePath(); c.fill(); c.stroke();
  // coat shadow panels (open front!)!
  c.fillStyle = COAT_SH;
  c.beginPath(); c.moveTo(-R * 0.78, shoulderY - R * 0.08); c.lineTo(-R * 0.34, bodyTop + R * 0.30); c.lineTo(-R * 0.44, hipY + R * 0.40); c.lineTo(-R * 1.08, hipY + R * 0.40); c.lineTo(-R * 0.96, bodyTop + R * 0.72); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(R * 0.78, shoulderY - R * 0.08); c.lineTo(R * 0.34, bodyTop + R * 0.30); c.lineTo(R * 0.44, hipY + R * 0.40); c.lineTo(R * 1.08, hipY + R * 0.40); c.lineTo(R * 0.96, bodyTop + R * 0.72); c.closePath(); c.fill(); c.stroke();
  // black tank + ATOM logo (science mark!)!
  c.fillStyle = TANK;
  c.beginPath(); c.moveTo(-R * 0.34, bodyTop + R * 0.26); c.lineTo(R * 0.34, bodyTop + R * 0.26); c.lineTo(R * 0.26, hipY + R * 0.32); c.lineTo(-R * 0.26, hipY + R * 0.32); c.closePath(); c.fill(); c.stroke();
  c.strokeStyle = GOLD_M; c.lineWidth = R * 0.038;
  for (let i = 0; i < 3; i++) {
    c.beginPath(); c.ellipse(0, bodyTop + R * 0.92, R * 0.22, R * 0.085, i * Math.PI / 3, 0, U.TAU); c.stroke();
  }
  c.fillStyle = GOLD_M; c.beginPath(); c.arc(0, bodyTop + R * 0.92, R * 0.055, 0, U.TAU); c.fill();
  // medallion + chain!
  c.strokeStyle = GOLD_M; c.lineWidth = R * 0.05;
  c.beginPath(); c.moveTo(-R * 0.26, bodyTop + R * 0.34); c.lineTo(-R * 0.04, bodyTop + R * 0.70); c.moveTo(R * 0.26, bodyTop + R * 0.34); c.lineTo(R * 0.04, bodyTop + R * 0.70); c.stroke();
  c.strokeStyle = INK; c.lineWidth = R * 0.075;
  // belt (gold!)!
  c.fillStyle = GOLD_M; c.fillRect(-R * 0.28, hipY + R * 0.10, R * 0.56, R * 0.12);
  // popped collar!
  c.fillStyle = COAT;
  c.beginPath(); c.moveTo(-R * 0.36, bodyTop + R * 0.30); c.lineTo(-R * 0.92, bodyTop - R * 0.52); c.lineTo(-R * 0.12, bodyTop + R * 0.16); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(R * 0.36, bodyTop + R * 0.30); c.lineTo(R * 0.92, bodyTop - R * 0.52); c.lineTo(R * 0.12, bodyTop + R * 0.16); c.closePath(); c.fill(); c.stroke();
  // ---- head ----
  const hy = bodyTop - R * 0.58 + (o.bob || 0);
  c.save(); c.translate(0, hy); c.rotate(o.tilt || 0);
  spikes(c, 0, -R * 0.10, R * 1.00, R * 1.66, 11, 0.25, GOLD);
  spikes(c, 0, -R * 0.05, R * 0.92, R * 1.34, 9, 0.55, TEAL);
  c.fillStyle = SKIN; c.beginPath(); c.arc(0, 0, R, 0, U.TAU); c.fill(); c.stroke();
  for (const [dx, w2, ln] of [[-0.52, 0.30, 0.42], [0.02, 0.34, 0.30], [0.55, 0.28, 0.46]]) {
    c.beginPath(); c.moveTo((dx - w2) * R, -R * 0.92); c.lineTo((dx + w2) * R, -R * 0.92); c.lineTo((dx + w2 * 0.15) * R, (-0.92 + ln) * R); c.closePath();
    c.fillStyle = TEAL; c.fill(); c.stroke();
  }
  const eyes = o.eyes || 'sharp';
  for (const sd of [-1, 1]) {
    const ex = sd * R * 0.40, ey = R * 0.04, ew = R * 0.30, eh = R * (eyes === 'wide' ? 0.39 : 0.26);
    if (eyes === 'closed' || o.blink) {
      c.beginPath(); c.arc(ex, ey, ew * 0.9, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
      continue;
    }
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(ex, ey, ew, eh, 0, 0, U.TAU); c.fill(); c.stroke();
    c.fillStyle = IRIS; c.beginPath(); c.arc(ex, ey, ew * 0.58, 0, U.TAU); c.fill();
    c.fillStyle = INK; c.beginPath(); c.arc(ex, ey, ew * 0.30, 0, U.TAU); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(ex - ew * 0.22, ey - ew * 0.26, ew * 0.14, 0, U.TAU); c.fill();
    c.beginPath(); c.moveTo(ex - ew * 1.08, ey - eh * 0.75); c.lineTo(ex + ew * 1.08, ey - eh * (eyes === 'wide' ? 0.9 : 1.12)); c.lineWidth = R * 0.10; c.stroke(); c.lineWidth = R * 0.075;
  }
  for (const sd of [-1, 1]) {
    const bx = sd * R * 0.42, by = -R * 0.42, tilt2 = (o.browUp ? -sd : sd) * R * 0.16;
    c.beginPath(); c.moveTo(bx - R * 0.26, by + tilt2); c.lineTo(bx + R * 0.26, by - tilt2 * 0.6); c.stroke();
  }
  const my = R * 0.52, mw = R * 0.34, m = o.mouth | 0;
  if (m === 0) { c.beginPath(); c.arc(-R * 0.02, my - R * 0.06, mw * 1.15, 0.35, 2.27); c.stroke(); }
  else if (m === 1) {
    c.fillStyle = INK; c.beginPath(); c.ellipse(0, my + R * 0.08, mw * 0.62, mw * 0.72, 0, 0, U.TAU); c.fill();
    c.fillStyle = '#FF7878'; c.beginPath(); c.ellipse(0, my + R * 0.19, mw * 0.42, mw * 0.30, 0, 0, U.TAU); c.fill();
  } else if (m === 2) { c.fillStyle = INK; c.beginPath(); c.ellipse(0, my + R * 0.05, mw * 0.52, mw * 0.68, 0, 0, U.TAU); c.fill(); }
  else {
    c.fillStyle = INK; c.beginPath(); c.ellipse(0, my + R * 0.05, mw * 1.02, mw * 0.88, 0, 0, Math.PI); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, my + R * 0.02, mw * 0.86, mw * 0.52, 0, 0, Math.PI); c.fill();
    c.strokeStyle = INK; c.beginPath(); c.arc(0, my - R * 0.10, mw * 0.72, Math.PI, 0); c.stroke();
  }
  c.restore(); // head
  // ---- arms: two-segment + mitten hands ----
  const pose = o.pose || STIX_POSES.rest;
  const arm = (sh, tgt) => {
    const wx = tgt[0] * R, wy = sh[1] + tgt[1] * R;
    const ex = lerp(sh[0], wx, 0.52) + (tgt[0] > 0 ? R * 0.22 : -R * 0.22);
    const ey = lerp(sh[1], wy, 0.52) + R * (tgt[1] < -0.5 ? -0.12 : 0.16);
    c.beginPath(); c.moveTo(sh[0], sh[1]); c.quadraticCurveTo(ex, ey, wx, wy); c.lineWidth = R * 0.115; c.stroke(); c.lineWidth = R * 0.075;
    hand(c, wx, wy, Math.atan2(wy - ey, wx - ex) - Math.PI / 2, R, R * 0.075);
  };
  arm([-R * 0.82, shoulderY], pose.l);
  arm([R * 0.82, shoulderY], pose.r);
  c.restore(); // squash
}

// ---- STIX v3 showcase (kept!) ----
const KEYS = [
  [0.0, 'rest', 'smirk'], [1.3, 'talk', 'talk'], [2.7, 'point', 'talk'],
  [4.1, 'cross', 'smirk'], [5.5, 'eureka', 'grin'], [7.0, 'shock', 'shock'], [8.5, 'grin', 'laugh'],
];
const BLINKS = [0.9, 2.25, 3.6, 5.0, 6.45, 8.8];
const CAPS = [
  [0.15, 1.15, 'THIS IS STIX.'], [1.35, 2.55, 'Ten billion percent genius.'],
  [2.75, 3.95, 'He explains. You survive.'], [4.15, 5.35, 'Cooler than the Ice Age.'],
  [5.55, 6.85, 'EUREKA!'], [7.05, 8.35, 'Shocked? Him too.'], [8.55, 9.95, 'STIX.'],
];
window.drawSTIXShowcase = function (t) {
  const c = document.getElementById('cv').getContext('2d');
  const W = 1280, H = 720;
  c.fillStyle = '#0D121A'; c.fillRect(0, 0, W, H);
  const g = c.createRadialGradient(W / 2, H * 0.46, 60, W / 2, H * 0.46, 620);
  g.addColorStop(0, 'rgba(21,30,45,0.9)'); g.addColorStop(1, 'rgba(13,18,26,0)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(247,195,95,0.28)'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(W * 0.18, H * 0.86); c.lineTo(W * 0.82, H * 0.86); c.stroke();
  const ts = MO.step(t, 24);
  const st = TOON.poseAt(KEYS, ts, STIX_POSES);
  const saying = KEYS.find(k => ts >= k[0] && ts < (KEYS[KEYS.indexOf(k) + 1] ? KEYS[KEYS.indexOf(k) + 1][0] : 99));
  const phrase = saying ? saying[2] : 'smirk';
  const flap = [0, 1, 2, 1, 0, 1][Math.floor(MO.step(ts, 12) * 12) % 6];
  const mouth = phrase === 'smirk' ? 0 : phrase === 'shock' ? 2 : phrase === 'grin' || phrase === 'laugh' ? 3 : flap;
  const eyes = phrase === 'shock' ? 'wide' : (phrase === 'laugh' ? 'closed' : 'sharp');
  const blink = TOON.blinkAt(ts, BLINKS) && eyes === 'sharp';
  const shockT = ts - 7.0;
  const z = shockT >= 0 && shockT < 1.5 ? 1 + 0.22 * (1 - MO.springHz(shockT, 3, 11)) : 1;
  c.save();
  c.translate(W / 2, H * 0.52); c.scale(z, z); c.translate(-W / 2, -H * 0.52);
  drawStix(c, {
    x: W / 2, y: H * 0.845, s: 118, pose: st.pose, squash: st.squash, mouth, eyes, blink,
    bob: Math.sin(ts * 2.2) * 3.2, tilt: Math.sin(ts * 1.35) * 0.022, browUp: phrase === 'shock',
  });
  if (shockT >= 0.3 && shockT < 1.5) {
    const p = clamp((shockT - 0.3) / 0.9);
    const sx = W / 2 + 168, sy = H * 0.30 - p * 26;
    c.fillStyle = '#9ADCF0'; c.strokeStyle = INK; c.lineWidth = 4;
    c.beginPath(); c.moveTo(sx, sy - 26); c.quadraticCurveTo(sx + 16, sy, sx, sy + 12); c.quadraticCurveTo(sx - 16, sy, sx, sy - 26); c.closePath(); c.fill(); c.stroke();
  }
  c.restore();
  const cap = CAPS.find(k => t >= k[0] && t < k[1]);
  if (cap) {
    const l = t - cap[0], out = cap[1] - t;
    const a = clamp(l / 0.22) * clamp(out / 0.22);
    const dy = lerp(14, 0, MO.expoOut(clamp(l / 0.3)));
    c.globalAlpha = a;
    c.font = '700 26px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#F7C35F';
    c.fillText(cap[2], W / 2, H * 0.93 + dy);
    c.globalAlpha = 1;
  }
};
window.STIX_POSES = STIX_POSES;
window.drawStix = drawStix;
})();
