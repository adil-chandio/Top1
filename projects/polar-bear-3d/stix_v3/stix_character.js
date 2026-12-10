// STIX v3 — CODE-DRAWN channel character (Dr.Stone-style genius stickman, C-COOL locked look!)
// Built on huashu-art-motion skill grammar: MO easing/spring + TOON.poseAt pose-to-pose + squash + blink + sweat!
// NO IMAGES — pure code, per user law (2026-12-10)!
(() => {
const { clamp, lerp } = U;
const INK = '#141414', SKIN = '#FFFFFF', GOLD = '#F5D264', TEAL = '#38A88F';
const COAT = '#FFFFFF', COAT_SH = '#E4E7EC', TANK = '#262626', IRIS = '#A66B2F';
const AMBER = '#D98A32', GOLD_M = '#E8B84B';

// pose arm-targets in head-radius units (skill POSES convention!)
const STIX_POSES = {
  rest:   { l: [-1.05, 1.15], r: [1.05, 1.15] },
  talk:   { l: [-1.25, 0.75], r: [1.15, 0.45] },
  point:  { l: [-1.05, 1.15], r: [2.15, -0.25] },
  cross:  { l: [1.05, 0.42], r: [-1.05, 0.68] },          // SIGNATURE C-COOL!
  eureka: { l: [-1.05, 1.15], r: [0.75, -1.85] },
  shock:  { l: [-1.45, -1.35], r: [1.45, -1.35] },
  grin:   { l: [-1.15, 1.05], r: [1.25, 0.85] },
};

// ---- drawing helpers ----
function spikes(c, cx, cy, rIn, rOut, n, phase, fill) {
  c.beginPath();
  for (let i = 0; i < 2 * n; i++) {
    const a = phase + i * Math.PI / n, r = i % 2 === 0 ? rOut : rIn;
    const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
    i ? c.lineTo(x, y) : c.moveTo(x, y);
  }
  c.closePath(); c.fillStyle = fill; c.fill(); c.stroke();
}

function drawStix(c, o) {
  const R = o.s, sq = o.squash || 1;
  c.save();
  c.translate(o.x, o.y);
  c.scale(1 / Math.sqrt(sq), sq);
  c.lineJoin = 'round'; c.lineCap = 'round';
  c.strokeStyle = INK; c.lineWidth = R * 0.075;
  const legTop = -R * 0.28;
  // legs + boots (amber trim!)
  for (const sx of [-1, 1]) {
    c.beginPath(); c.moveTo(sx * R * 0.34, legTop); c.lineTo(sx * R * 0.52, -R * 0.12); c.stroke();
    c.fillStyle = SKIN; c.beginPath(); c.roundRect(sx * R * 0.52 - R * 0.30, -R * 0.16, R * 0.62, R * 0.30, R * 0.10); c.fill(); c.stroke();
    c.fillStyle = AMBER; c.fillRect(sx * R * 0.52 - R * 0.26, -R * 0.02, R * 0.54, R * 0.10);
  }
  const bodyTop = -R * 1.42;
  // coat (open trapezoid + shadow panels + tank V!)
  c.fillStyle = COAT;
  c.beginPath();
  c.moveTo(-R * 0.86, bodyTop + R * 0.18); c.lineTo(R * 0.86, bodyTop + R * 0.18);
  c.lineTo(R * 1.02, legTop + R * 0.16); c.lineTo(-R * 1.02, legTop + R * 0.16); c.closePath();
  c.fill(); c.stroke();
  c.fillStyle = COAT_SH;
  c.beginPath(); c.moveTo(-R * 0.86, bodyTop + R * 0.18); c.lineTo(-R * 0.30, bodyTop + R * 0.18); c.lineTo(-R * 0.42, legTop + R * 0.16); c.lineTo(-R * 1.02, legTop + R * 0.16); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(R * 0.86, bodyTop + R * 0.18); c.lineTo(R * 0.30, bodyTop + R * 0.18); c.lineTo(R * 0.42, legTop + R * 0.16); c.lineTo(R * 1.02, legTop + R * 0.16); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = TANK;
  c.beginPath(); c.moveTo(-R * 0.30, bodyTop + R * 0.22); c.lineTo(R * 0.30, bodyTop + R * 0.22); c.lineTo(R * 0.22, legTop + R * 0.10); c.lineTo(-R * 0.22, legTop + R * 0.10); c.closePath(); c.fill(); c.stroke();
  // medallion + chain!
  c.strokeStyle = GOLD_M; c.lineWidth = R * 0.05;
  c.beginPath(); c.moveTo(-R * 0.24, bodyTop + R * 0.30); c.lineTo(0, bodyTop + R * 0.86); c.moveTo(R * 0.24, bodyTop + R * 0.30); c.lineTo(0, bodyTop + R * 0.86); c.stroke();
  c.fillStyle = GOLD_M; c.beginPath(); c.arc(0, bodyTop + R * 0.98, R * 0.17, 0, U.TAU); c.fill();
  c.strokeStyle = INK; c.lineWidth = R * 0.075; c.stroke();
  // popped collar!
  c.fillStyle = COAT;
  c.beginPath(); c.moveTo(-R * 0.32, bodyTop + R * 0.22); c.lineTo(-R * 0.82, bodyTop - R * 0.62); c.lineTo(-R * 0.10, bodyTop + R * 0.10); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(R * 0.32, bodyTop + R * 0.22); c.lineTo(R * 0.82, bodyTop - R * 0.62); c.lineTo(R * 0.10, bodyTop + R * 0.10); c.closePath(); c.fill(); c.stroke();
  // ---- head group (tilt + bob!) ----
  const hy = bodyTop - R * 0.52 + (o.bob || 0);
  c.save(); c.translate(0, hy); c.rotate(o.tilt || 0);
  spikes(c, 0, -R * 0.10, R * 1.00, R * 1.66, 11, 0.25, GOLD);
  spikes(c, 0, -R * 0.05, R * 0.92, R * 1.34, 9, 0.55, TEAL);
  c.fillStyle = SKIN; c.beginPath(); c.arc(0, 0, R, 0, U.TAU); c.fill(); c.stroke();
  // teal fringe!
  for (const [dx, w2, ln] of [[-0.52, 0.30, 0.42], [0.02, 0.34, 0.30], [0.55, 0.28, 0.46]]) {
    c.beginPath(); c.moveTo((dx - w2) * R, -R * 0.92); c.lineTo((dx + w2) * R, -R * 0.92); c.lineTo((dx + w2 * 0.15) * R, (-0.92 + ln) * R); c.closePath();
    c.fillStyle = TEAL; c.fill(); c.stroke();
  }
  // eyes (sharp anime!) — blink/wide/closed via o.eyes!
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
  // brows!
  for (const sd of [-1, 1]) {
    const bx = sd * R * 0.42, by = -R * 0.42, tilt2 = (o.browUp ? -sd : sd) * R * 0.16;
    c.beginPath(); c.moveTo(bx - R * 0.26, by + tilt2); c.lineTo(bx + R * 0.26, by - tilt2 * 0.6); c.stroke();
  }
  // mouth (0 closed-smirk / 1 open-talk / 2 O / 3 grin!)!
  const my = R * 0.52, mw = R * 0.34, m = o.mouth | 0;
  if (m === 0) { c.beginPath(); c.arc(-R * 0.02, my - R * 0.06, mw * 1.15, 0.35, 2.27); c.stroke(); }
  else if (m === 1) {
    c.fillStyle = INK; c.beginPath(); c.ellipse(0, my + R * 0.08, mw * 0.62, mw * 0.72, 0, 0, U.TAU); c.fill();
    c.fillStyle = '#FF7878'; c.beginPath(); c.ellipse(0, my + R * 0.19, mw * 0.42, mw * 0.30, 0, 0, U.TAU); c.fill();
  } else if (m === 2) { c.fillStyle = INK; c.beginPath(); c.ellipse(0, my + R * 0.05, mw * 0.52, mw * 0.68, 0, 0, U.TAU); c.fill(); }
  else {
    c.fillStyle = INK; c.beginPath(); c.ellipse(0, my + R * 0.05, mw * 1.02, mw * 0.88, 0, 0, Math.PI); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, my + R * 0.02, mw * 0.86, mw * 0.52, 0, 0, Math.PI); c.fill();
    c.fillStyle = INK; c.beginPath(); c.arc(0, my - R * 0.10, mw * 0.72, Math.PI, 0); c.stroke();
  }
  c.restore(); // head
  // ---- arms (noodles to pose targets, skill grammar!) ----
  const pose = o.pose || STIX_POSES.rest;
  const shoulderY = bodyTop + R * 0.30;
  const arm = (sh, tgt) => {
    const hx = tgt[0] * R, hy2 = sh[1] + tgt[1] * R;
    c.beginPath(); c.moveTo(sh[0], sh[1]);
    c.quadraticCurveTo((sh[0] + hx) * 0.5 + (tgt[0] > 0 ? R * 0.18 : -R * 0.18), (sh[1] + hy2) * 0.5, hx, hy2);
    c.lineWidth = R * 0.115; c.stroke(); c.lineWidth = R * 0.075;
    c.fillStyle = INK; c.beginPath(); c.arc(hx, hy2, R * 0.185, 0, U.TAU); c.fill();
  };
  arm([-R * 0.80, shoulderY], pose.l);
  arm([R * 0.80, shoulderY], pose.r);
  c.restore(); // squash
}

// ---- THE SHOWCASE (10s, 24fps!) — skill motion grammar! ----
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
  // bg: obsidian + subtle vignette ring (channel palette, no cards!)
  c.fillStyle = '#0D121A'; c.fillRect(0, 0, W, H);
  const g = c.createRadialGradient(W / 2, H * 0.46, 60, W / 2, H * 0.46, 620);
  g.addColorStop(0, 'rgba(21,30,45,0.9)'); g.addColorStop(1, 'rgba(13,18,26,0)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // floor line (tiny grounding, not a panel!)
  c.strokeStyle = 'rgba(247,195,95,0.28)'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(W * 0.18, H * 0.86); c.lineTo(W * 0.82, H * 0.86); c.stroke();

  const ts = MO.step(t, 24);
  const st = TOON.poseAt(KEYS, ts, STIX_POSES);
  // mouth: on-twos flap during talk phases!
  const saying = KEYS.find(k => ts >= k[0] && ts < (KEYS[KEYS.indexOf(k) + 1] ? KEYS[KEYS.indexOf(k) + 1][0] : 99));
  const phrase = saying ? saying[2] : 'smirk';
  const flap = [0, 1, 2, 1, 0, 1][Math.floor(MO.step(ts, 12) * 12) % 6];
  const mouth = phrase === 'smirk' ? 0 : phrase === 'shock' ? 2 : phrase === 'grin' || phrase === 'laugh' ? 3 : flap;
  const eyes = phrase === 'shock' ? 'wide' : (phrase === 'laugh' ? 'closed' : 'sharp');
  const blink = TOON.blinkAt(ts, BLINKS) && eyes === 'sharp';
  // reaction zoom beat on shock (skill: 砸镜 2.2→1.9 zoom-snap!)!
  const shockT = ts - 7.0;
  const z = shockT >= 0 && shockT < 1.5 ? 1 + 0.22 * (1 - MO.springHz(shockT, 3, 11)) : 1;
  c.save();
  c.translate(W / 2, H * 0.52); c.scale(z, z); c.translate(-W / 2, -H * 0.52);
  drawStix(c, {
    x: W / 2, y: H * 0.845, s: 118,
    pose: st.pose, squash: st.squash, mouth, eyes, blink,
    bob: Math.sin(ts * 2.2) * 3.2, tilt: Math.sin(ts * 1.35) * 0.022,
    browUp: phrase === 'shock',
  });
  // sweat on shock (skill TOON.sweat grammar — drawn by hand to avoid TY dependency!)!
  if (shockT >= 0.3 && shockT < 1.5) {
    const p = clamp((shockT - 0.3) / 0.9);
    const sx = W / 2 + 168, sy = H * 0.30 - p * 26;
    c.fillStyle = '#9ADCF0'; c.strokeStyle = INK; c.lineWidth = 4;
    c.beginPath(); c.moveTo(sx, sy - 26); c.quadraticCurveTo(sx + 16, sy, sx, sy + 12); c.quadraticCurveTo(sx - 16, sy, sx, sy - 26); c.closePath(); c.fill(); c.stroke();
  }
  c.restore();
  // caption (small FOREVER law = 26px, 1 line, fade+slide per line!)!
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
})();
