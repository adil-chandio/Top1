// ---------- extra world, props and the AI bot for the "AI 2027" reel ----------
const BOT = { body: '#f6f3ec', shade: '#ddd6c9', accent: '#18b7a6', screen: '#1c2333', eye: '#63f5d8' };
const botPal = o => o.mood === 'off'
  ? { body: '#cbc6be', shade: '#aba69e', accent: '#8f8b84', screen: '#5c5f66', eye: '#93969e' }
  : Object.assign({}, BOT, o.cols || {});
const hud = ctx => ctx.setTransform(1, 0, 0, 1, 0, 0);

// ---------- the AI bot: a friendly desk robot with a screen face ----------
function drawBot(ctx, o) {
  const s = o.s || 300, t = o.t || 0, flip = o.flip || 1, lw = .02, off = o.mood === 'off';
  const P = botPal(o), mood = o.mood || 'happy';
  ctx.save(); ctx.translate(o.x, o.y);
  if (o.alpha != null) ctx.globalAlpha = o.alpha;
  if (o.shadow !== false) { ctx.save(); ctx.scale(s, s); ellipse(ctx, 0, 0, .27 * (o.shadowScale || 1), .04 * (o.shadowScale || 1)); ctx.fillStyle = 'rgba(40,20,30,.22)'; ctx.fill(); ctx.restore(); }
  ctx.scale(s * flip, s * (o.squash || 1)); ctx.rotate(o.lean || 0);
  if (!off) ctx.translate(0, Math.sin(t * 3 + (o.ph || 0)) * .008);
  // legs
  const legs = o.legs || { L: [.1, 0], R: [.1, 0] };
  for (const [k, side] of [['L', -1], ['R', 1]]) {
    const fx = side * .09 + side * Math.sin(legs[k][0]) * .19, fy = -.21 + Math.cos(legs[k][0]) * .19;
    line(ctx, side * .09, -.22, fx, fy, .045, INK);
    rrect(ctx, fx - .055 + side * .015, fy - .03, .11, .05, .022); fillStroke(ctx, P.accent, lw);
  }
  // arms
  const arms = o.arms || { L: [.25, -.2], R: [.25, -.2] }, hand = {};
  for (const [k, side] of [['L', -1], ['R', 1]]) {
    const a = arms[k]; let a1, a2;
    if (a.ik) [a1, a2] = ik(side, side * .2, -.47, a.ik[0], a.ik[1], .15, .14, a.bend || 1); else [a1, a2] = a;
    const p = limbPts(side * .2, -.47, side, a1, a2, .15, .14); hand[k] = p[2];
    ctx.beginPath(); ctx.moveTo(...p[0]); ctx.lineTo(...p[1]); ctx.lineTo(...p[2]); ctx.lineWidth = .042; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
    circle(ctx, p[2][0], p[2][1], .046); fillStroke(ctx, P.body, lw);
  }
  // body
  const bw = .4, bt = -.56, bb = -.18;
  const torso = () => { ctx.beginPath(); ctx.roundRect(-bw / 2, bt, bw, bb - bt, [.08, .08, .12, .12]); };
  torso(); ctx.fillStyle = P.body; ctx.fill(); shadeShape(ctx, torso, 1, .16, .36, [-bw / 2, bt, bw, bb - bt]); torso(); fillStroke(ctx, null, lw);
  rrect(ctx, -.1, -.47, .2, .12, .03); fillStroke(ctx, P.accent, lw * .8);
  circle(ctx, 0, -.41, .026); ctx.fillStyle = off ? '#77736d' : (Math.sin(t * 6 + (o.ph || 0)) > 0 ? '#fff' : P.eye); ctx.fill();
  rrect(ctx, -.05, -.62, .1, .08, .02); fillStroke(ctx, P.shade, lw * .8);
  // head
  ctx.save(); ctx.translate(0, -.8); ctx.rotate(o.headTilt || 0);
  const hw = .5, hh = .36, head = () => { ctx.beginPath(); ctx.roundRect(-hw / 2, -hh / 2, hw, hh, .1); };
  head(); ctx.fillStyle = P.body; ctx.fill(); shadeShape(ctx, head, 1, .14, .34, [-hw / 2, -hh / 2, hw, hh]); head(); fillStroke(ctx, null, lw);
  rrect(ctx, -hw / 2 + .05, -hh / 2 + .05, hw - .1, hh - .1, .06); fillStroke(ctx, P.screen, lw * .7);
  const look = o.look || [0, 0], blink = o.blink || 0;
  for (const side of [-1, 1]) {
    const ex = side * .095 + look[0] * .03, ey = -.012 + look[1] * .025;
    ctx.lineCap = 'round'; ctx.strokeStyle = P.eye; ctx.fillStyle = P.eye;
    if (off) { line(ctx, ex - .034, ey - .034, ex + .034, ey + .034, .024, P.eye); line(ctx, ex + .034, ey - .034, ex - .034, ey + .034, .024, P.eye); }
    else if (mood === 'happy') { ctx.beginPath(); ctx.arc(ex, ey + .022, .04, Math.PI * 1.1, Math.PI * 1.9); ctx.lineWidth = .026; ctx.stroke(); }
    else if (mood === 'sad') { ctx.beginPath(); ctx.arc(ex, ey - .034, .04, Math.PI * .15, Math.PI * .85); ctx.lineWidth = .026; ctx.stroke(); }
    else if (mood === 'wow') { circle(ctx, ex, ey, .046); ctx.fill(); }
    else { ellipse(ctx, ex, ey, .036, .044 * (1 - blink * .9)); ctx.fill(); }
  }
  if (!off) {
    ctx.strokeStyle = P.eye; ctx.lineWidth = .022; ctx.beginPath();
    if (mood === 'sad') { ctx.arc(0, .105, .036, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
    else if (mood === 'wow') { ellipse(ctx, 0, .085, .022, .028); ctx.fillStyle = P.eye; ctx.fill(); }
    else if (mood === 'neutral') { ctx.moveTo(-.04, .085); ctx.lineTo(.04, .085); ctx.stroke(); }
    else { ctx.arc(0, .05, .046, Math.PI * .15, Math.PI * .85); ctx.stroke(); }
  }
  line(ctx, 0, -hh / 2, 0, -hh / 2 - .09, .022, INK);
  circle(ctx, 0, -hh / 2 - .11, .036); fillStroke(ctx, off ? '#7d7973' : (o.power > 0 ? mix('#ff5a4d', '#ffe14d', .5 + .5 * Math.sin(t * 9)) : '#ff5a4d'), lw * .8);
  ctx.restore();
  if (o.prop) o.prop(ctx, hand, s);
  ctx.restore();
}

// ---------- a human-shaped robot (still far away) ----------
function drawHumanoid(ctx, o) {
  const s = o.s || 300, t = o.t || 0, lw = .02, flip = o.flip || 1;
  const metal = o.col || '#b9c2cf', dark = '#6f7b8c', eye = o.eye || '#63f5d8';
  ctx.save(); ctx.translate(o.x, o.y); ctx.scale(s * flip, s);
  if (o.shadow !== false) { ellipse(ctx, 0, 0, .2, .035); ctx.fillStyle = 'rgba(40,20,30,.22)'; ctx.fill(); }
  const sw = Math.sin(t * 7) * (o.walk || 0);
  for (const side of [-1, 1]) {
    const a = side * sw * .5;
    const kx = side * .07 + Math.sin(a) * .2, ky = -.42 + Math.cos(a) * .2, fx = kx + Math.sin(a * .6) * .2, fy = ky + Math.cos(a * .6) * .2;
    ctx.beginPath(); ctx.moveTo(side * .07, -.42); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.lineWidth = .058; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * .07, -.42); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.lineWidth = .03; ctx.strokeStyle = metal; ctx.stroke();
    rrect(ctx, fx - .05 + side * .012, fy - .025, .1, .045, .02); fillStroke(ctx, dark, lw * .7);
  }
  const torso = () => { ctx.beginPath(); ctx.roundRect(-.13, -.8, .26, .42, [.09, .09, .06, .06]); };
  torso(); ctx.fillStyle = metal; ctx.fill(); shadeShape(ctx, torso, 1, .18, .38, [-.13, -.8, .26, .42]); torso(); fillStroke(ctx, null, lw);
  circle(ctx, 0, -.62, .035); fillStroke(ctx, eye, lw * .6);
  for (const side of [-1, 1]) {
    const p = limbPts(side * .13, -.74, side, .15 + side * sw * .6, -.3, .19, .18);
    ctx.beginPath(); ctx.moveTo(...p[0]); ctx.lineTo(...p[1]); ctx.lineTo(...p[2]); ctx.lineWidth = .052; ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(...p[0]); ctx.lineTo(...p[1]); ctx.lineTo(...p[2]); ctx.lineWidth = .026; ctx.strokeStyle = metal; ctx.stroke();
    circle(ctx, p[2][0], p[2][1], .035); fillStroke(ctx, dark, lw * .7);
  }
  rrect(ctx, -.035, -.86, .07, .08, .015); fillStroke(ctx, dark, lw * .7);
  const head = () => { ctx.beginPath(); ctx.roundRect(-.13, -1.08, .26, .23, .09); };
  head(); ctx.fillStyle = metal; ctx.fill(); head(); fillStroke(ctx, null, lw);
  rrect(ctx, -.095, -1.02, .19, .09, .035); fillStroke(ctx, '#2a3550', lw * .6);
  for (const sx of [-1, 1]) { circle(ctx, sx * .045, -.975, .018); ctx.fillStyle = eye; ctx.fill(); }
  ctx.restore();
}

// ---------- outdoor world ----------
function drawSkyline(ctx, base, o = {}) {
  const R = rng(o.seed || 21), haze = o.haze == null ? .5 : o.haze, sky = o.skyBot || '#c9ecfb';
  let x = -320;
  while (x < 1400) {
    const w = 70 + R() * 90, h = 150 + R() * 330;
    rrect(ctx, x, base - h, w, h + 30, 6); ctx.fillStyle = mix(mix('#5b6ee1', '#8a5cf0', R()), sky, haze); ctx.fill();
    ctx.fillStyle = mix('#ffe9a8', sky, haze * .9);
    const cols = Math.max(2, Math.floor(w / 26)), rows = Math.floor(h / 44);
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) if (R() < .55) ctx.fillRect(x + 10 + i * (w - 20) / cols, base - h + 16 + j * 44, 12, 18);
    x += w + 6 + R() * 26;
  }
}
function drawHills(ctx, base, o = {}) {
  const sky = o.skyBot || '#c9ecfb';
  ctx.beginPath(); ctx.moveTo(-400, base + 70);
  for (let x = -400; x <= 1500; x += 40) ctx.lineTo(x, base - 70 - Math.sin(x * .004 + 1) * 50 - Math.sin(x * .011) * 18);
  ctx.lineTo(1500, base + 70); ctx.closePath(); ctx.fillStyle = mix('#63c174', sky, .35); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-400, base + 100);
  for (let x = -400; x <= 1500; x += 40) ctx.lineTo(x, base - 20 - Math.sin(x * .006 + 4) * 34);
  ctx.lineTo(1500, base + 100); ctx.closePath(); ctx.fillStyle = mix('#3fa35b', sky, .22); ctx.fill();
}
function drawGround(ctx, base, o = {}) {
  const g = ctx.createLinearGradient(0, base, 0, base + 1000);
  g.addColorStop(0, o.groundTop || '#8fd67a'); g.addColorStop(1, o.groundBot || '#5cb85c');
  ctx.fillStyle = g; ctx.fillRect(-2000, base, 5080, 3000);
  const R = rng(9); ctx.strokeStyle = 'rgba(40,110,60,.45)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) { const x = -300 + R() * 1700, y = base + 50 + R() * 760; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 8, y - 16); ctx.moveTo(x + 6, y); ctx.lineTo(x + 10, y - 20); ctx.stroke(); }
}
function drawTree(ctx, x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  rrect(ctx, -12, -120, 24, 120, 6); fillStroke(ctx, '#8a5530', 5);
  const blobs = [[0, -190, 80], [-55, -150, 55], [55, -150, 55], [0, -130, 60]];
  ctx.beginPath(); blobs.forEach(b => { ctx.moveTo(b[0] + b[2], b[1]); ctx.arc(b[0], b[1], b[2], 0, TAU); });
  ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke(); ctx.fillStyle = '#3fa35b'; ctx.fill();
  ctx.beginPath(); blobs.forEach(b => { ctx.moveTo(b[0] + b[2] * .6 - 12, b[1] - b[2] * .3); ctx.arc(b[0] - 12, b[1] - b[2] * .3, b[2] * .55, 0, TAU); });
  ctx.fillStyle = '#6fd07a'; ctx.fill();
  ctx.restore();
}
function worldBG(ctx, t, cam, o = {}) {
  const base = o.base || 1000;
  applyCam(ctx, cam, .06); drawSky(ctx, o.skyTop || '#3ea6ee', o.skyBot || '#c9ecfb');
  applyCam(ctx, cam, .1); if (o.sun !== false) drawSun(ctx, o.sunX || 900, o.sunY || 300, o.sunR || 70, t, o.sunPow || .9);
  applyCam(ctx, cam, .16);
  drawCloud(ctx, 140 + t * 6, 360, 110, 1); drawCloud(ctx, 790 + t * 4, 230, 85, 2); drawCloud(ctx, 1070 + t * 5, 540, 62, 3, .9); drawCloud(ctx, -130 + t * 5, 620, 72, 4, .9);
  applyCam(ctx, cam, .32); if (o.skyline !== false) drawSkyline(ctx, base, o);
  applyCam(ctx, cam, .6); if (o.hills !== false) drawHills(ctx, base, o);
  applyCam(ctx, cam, 1); drawGround(ctx, base, o);
}

// ---------- indoor room ----------
function roomBG(ctx, t, cam, o = {}) {
  applyCam(ctx, cam, 1);
  const g = ctx.createLinearGradient(0, -200, 0, 1060); g.addColorStop(0, o.wall || '#fff1d6'); g.addColorStop(1, o.wall2 || '#ffe0b0');
  ctx.fillStyle = g; ctx.fillRect(-1500, -1500, 4100, 2600);
  ctx.fillStyle = 'rgba(255,255,255,.28)';
  for (let x = -1400; x < 2500; x += 150) ctx.fillRect(x, -1500, 46, 2550);
  if (o.frame) { const [fx, fy, fw, fh, col] = o.frame; rrect(ctx, fx - fw / 2, fy - fh / 2, fw, fh, 12); fillStroke(ctx, '#fffaf0', 7); rrect(ctx, fx - fw / 2 + 18, fy - fh / 2 + 18, fw - 36, fh - 36, 6); fillStroke(ctx, col || '#8fd8ff', 5); }
  ctx.fillStyle = o.trim || '#e6b98a'; ctx.fillRect(-1500, 1040, 4100, 30);
  const fg = ctx.createLinearGradient(0, 1070, 0, 2000); fg.addColorStop(0, o.floor || '#d29a62'); fg.addColorStop(1, o.floor2 || '#ab7343');
  ctx.fillStyle = fg; ctx.fillRect(-1500, 1070, 4100, 2200);
  ctx.strokeStyle = 'rgba(90,50,20,.26)'; ctx.lineWidth = 4;
  for (let i = -16; i <= 16; i++) { ctx.beginPath(); ctx.moveTo(540 + i * 80, 1070); ctx.lineTo(540 + i * 400, 2400); ctx.stroke(); }
  ctx.fillStyle = 'rgba(60,30,10,.2)'; ctx.fillRect(-1500, 1070, 4100, 16);
}
function drawPlant(ctx, x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  for (const [a, l] of [[-.6, 150], [-.2, 190], [.25, 180], [.65, 140]]) { ctx.save(); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(0, -60); ctx.quadraticCurveTo(-34, -60 - l * .5, 0, -60 - l); ctx.quadraticCurveTo(34, -60 - l * .5, 0, -60); fillStroke(ctx, '#3fa35b', 5); ctx.restore(); }
  path(ctx, [[-56, -70], [56, -70], [42, 0], [-42, 0]]); fillStroke(ctx, '#e07a4a', 6);
  rrect(ctx, -64, -84, 128, 24, 8); fillStroke(ctx, '#f08a5a', 6);
  ctx.restore();
}

// ---------- small marks ----------
function drawQ(ctx, x, y, s, a = 1, col = '#ff5a4d', rot = 0) {
  if (a <= 0) return; ctx.save(); ctx.globalAlpha = clamp(a); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
  text(ctx, '?', 0, 0, 100, col, INK, 14, 'Poppins', 700); ctx.restore();
}
function drawCheck(ctx, x, y, s, k = 1, col = '#2f9a4a') {
  if (k <= 0) return; ctx.save(); ctx.translate(x, y); ctx.scale(s * k, s * k);
  ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(-6, 22); ctx.lineTo(34, -34); ctx.lineWidth = 14; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore();
}
function drawCross(ctx, x, y, s, k = 1, col = '#e0392f') {
  if (k <= 0) return; ctx.save(); ctx.translate(x, y); ctx.scale(s * k, s * k); ctx.lineWidth = 16; ctx.strokeStyle = col; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-30, -30); ctx.lineTo(30, 30); ctx.moveTo(30, -30); ctx.lineTo(-30, 30); ctx.stroke(); ctx.restore();
}
function drawPill(ctx, x, y, label, o = {}) {
  const size = o.size || 34, k = o.k == null ? 1 : o.k; if (k <= 0) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.rotate(o.rot || 0);
  ctx.font = `700 ${size}px Poppins`; const w = ctx.measureText(label).width + size * 1.3, h = size * 1.75;
  ctx.fillStyle = 'rgba(40,20,30,.22)'; rrect(ctx, -w / 2 + 5, -h / 2 + 8, w, h, h / 2); ctx.fill();
  rrect(ctx, -w / 2, -h / 2, w, h, h / 2); fillStroke(ctx, o.col || '#2a1250', 5);
  text(ctx, label, 0, 2, size, o.fg || '#fff', null, 0, 'Poppins', 700);
  ctx.restore();
}
function drawNum(ctx, n, x, y, k, col = '#ff3d6e') {
  if (k <= 0) return; ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  circle(ctx, 5, 9, 64); ctx.fillStyle = 'rgba(40,20,30,.22)'; ctx.fill();
  circle(ctx, 0, 0, 64); fillStroke(ctx, col, 7); text(ctx, String(n), 0, 5, 80, '#fff', null, 0, 'Poppins', 700);
  ctx.restore();
}
function bubblePath(ctx, w, h, tx, tw = 46, th = 46) {
  const r = Math.min(46, h / 2), x0 = -w / 2, y0 = -h / 2, x1 = w / 2, y1 = h / 2;
  ctx.beginPath(); ctx.moveTo(x0 + r, y0); ctx.lineTo(x1 - r, y0); ctx.quadraticCurveTo(x1, y0, x1, y0 + r);
  ctx.lineTo(x1, y1 - r); ctx.quadraticCurveTo(x1, y1, x1 - r, y1);
  ctx.lineTo(tx + tw / 2, y1); ctx.lineTo(tx, y1 + th); ctx.lineTo(tx - tw / 2, y1);
  ctx.lineTo(x0 + r, y1); ctx.quadraticCurveTo(x0, y1, x0, y1 - r);
  ctx.lineTo(x0, y0 + r); ctx.quadraticCurveTo(x0, y0, x0 + r, y0); ctx.closePath();
}

// ---------- signpost, calendar, banner ----------
function arrowBoard(ctx, w, h, dir, col, label, size = 50) {
  const tip = dir * w / 2, tail = -dir * w / 2, c = dir * (w / 2 - 48);
  ctx.beginPath(); ctx.moveTo(tail + dir * 10, -h / 2); ctx.lineTo(c, -h / 2); ctx.lineTo(tip, 0); ctx.lineTo(c, h / 2); ctx.lineTo(tail + dir * 10, h / 2);
  ctx.quadraticCurveTo(tail, h / 2, tail, h / 2 - 10); ctx.lineTo(tail, -h / 2 + 10); ctx.quadraticCurveTo(tail, -h / 2, tail + dir * 10, -h / 2); ctx.closePath();
  fillStroke(ctx, col, 6);
  text(ctx, label, -dir * 16, 2, size, '#fff', null, 0, 'Poppins', 700);
}
function drawSignpost(ctx, x, y, t, lt, o = {}) {
  const h = o.h || 560;
  const boards = o.boards || [['AI', 1, '#2f8cff'], ['ROBOTS', -1, '#18b7a6'], ['RULES', 1, '#8d5cf0']];
  ellipse(ctx, x + 6, y + 4, 78, 14); ctx.fillStyle = 'rgba(40,20,30,.2)'; ctx.fill();
  rrect(ctx, x - 18, y - h, 36, h, 8); fillStroke(ctx, '#a8743f', 6);
  ctx.fillStyle = 'rgba(60,30,10,.22)'; ctx.fillRect(x + 2, y - h + 8, 16, h - 12);
  circle(ctx, x, y - h - 20, 116); fillStroke(ctx, '#fffdf6', 8);
  circle(ctx, x, y - h - 20, 94); ctx.lineWidth = 9; ctx.strokeStyle = '#e0392f'; ctx.stroke();
  text(ctx, o.year || '2027', x, y - h - 16, 76, INK, null, 0, 'Poppins', 700);
  boards.forEach(([label, dir, col], i) => {
    const k = backOut(clamp((lt - .06 - i * .09) / .26)); if (k <= 0) return;
    ctx.save(); ctx.translate(x, y - h + 150 + i * 112); ctx.rotate(Math.sin(t * 2.4 + i * 1.9) * .04 + (1 - k) * dir * .6); ctx.scale(k, k);
    arrowBoard(ctx, 330, 86, dir, col, label, 50);
    ctx.restore();
  });
}
function drawCalendar(ctx, x, y, w, h, o = {}) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(o.rot || 0); ctx.scale(o.s || 1, o.s || 1);
  ctx.fillStyle = 'rgba(40,20,30,.2)'; rrect(ctx, -w / 2 + 10, -h / 2 + 14, w, h, 26); ctx.fill();
  rrect(ctx, -w / 2, -h / 2, w, h, 26); fillStroke(ctx, '#fffdf6', 7);
  ctx.save(); rrect(ctx, -w / 2, -h / 2, w, h, 26); ctx.clip(); ctx.fillStyle = o.head || '#e0392f'; ctx.fillRect(-w / 2, -h / 2, w, h * .27); ctx.restore();
  rrect(ctx, -w / 2, -h / 2, w, h, 26); fillStroke(ctx, null, 7);
  for (const rx of [-w * .25, w * .25]) { rrect(ctx, rx - 9, -h / 2 - 26, 18, 56, 9); fillStroke(ctx, '#5a4a48', 5); }
  if (o.headText) text(ctx, o.headText, 0, -h / 2 + h * .145, h * .115, '#fff', null, 0, 'Poppins', 700);
  if (o.big) text(ctx, o.big, 0, h * .17, o.bigSize || h * .34, o.bigCol || INK, null, 0, 'Poppins', 700);
  ctx.restore();
}
function drawBanner(ctx, x, y, o = {}) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(o.rot || 0); ctx.scale(o.s || 1, o.s || 1);
  line(ctx, -230, -80, -300, -460, 4, INK); line(ctx, 230, -80, 300, -460, 4, INK);
  ctx.fillStyle = 'rgba(40,20,30,.22)'; rrect(ctx, -260 + 8, -92 + 12, 520, 184, 30); ctx.fill();
  rrect(ctx, -260, -92, 520, 184, 30); fillStroke(ctx, '#ff3d6e', 7);
  text(ctx, o.small || 'AGLE SAAL', 0, -50, 34, '#fff', null, 0, 'Poppins', 700);
  text(ctx, o.big || '2027', 0, 28, 112, '#fff', null, 0, 'Poppins', 700);
  ctx.restore();
}

// ---------- desk, laptop, phone, board ----------
function drawDesk(ctx, x, y, w, h = 170, col = '#d9a05a') {
  rrect(ctx, x - w / 2 + 14, y - h + 26, w - 28, h - 26, 8); fillStroke(ctx, '#b97f45', 6);
  ctx.save(); rrect(ctx, x - w / 2 + 14, y - h + 26, w - 28, h - 26, 8); ctx.clip(); ctx.fillStyle = 'rgba(60,30,10,.16)'; ctx.fillRect(x + w * .12, y - h, w, h); ctx.restore();
  rrect(ctx, x - w / 2, y - h, w, 38, 10); fillStroke(ctx, col, 6);
}
function drawLaptop(ctx, x, y, s, o = {}) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  rrect(ctx, -150, -210, 300, 200, 14); fillStroke(ctx, '#3a3f4c', 6);
  rrect(ctx, -132, -194, 264, 168, 8); fillStroke(ctx, o.screen || '#1c2333', 4);
  ctx.save(); rrect(ctx, -132, -194, 264, 168, 8); ctx.clip();
  const R = rng(4), cols = ['#63f5d8', '#ffd23a', '#ff7ab6', '#8fd8ff'];
  for (let i = 0; i < 7; i++) { const w = (60 + R() * 150) * (((o.t || 0) * 1.5 + i) % 5 + 1) / 5; ctx.fillStyle = cols[i % 4]; rrect(ctx, -118 + (i % 3) * 22, -180 + i * 22, w, 10, 5); ctx.fill(); }
  ctx.restore();
  path(ctx, [[-190, -10], [190, -10], [220, 16], [-220, 16]]); fillStroke(ctx, '#c9ced8', 6);
  rrect(ctx, -40, -2, 80, 8, 4); ctx.fillStyle = '#8d95a6'; ctx.fill();
  ctx.restore();
}
function drawPhone(ctx, x, y, w, h, o = {}) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(o.rot || 0);
  ctx.fillStyle = 'rgba(40,20,30,.22)'; rrect(ctx, -w / 2 + 14, -h / 2 + 18, w, h, 46); ctx.fill();
  rrect(ctx, -w / 2, -h / 2, w, h, 46); fillStroke(ctx, '#2b2f3a', 8);
  rrect(ctx, -w / 2 + 18, -h / 2 + 18, w - 36, h - 36, 32); fillStroke(ctx, o.screen || '#dff3ff', 5);
  rrect(ctx, -46, -h / 2 + 30, 92, 20, 10); ctx.fillStyle = '#2b2f3a'; ctx.fill();
  ctx.restore();
}
function drawPlane(ctx, x, y, s, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
  path(ctx, [[-46, -16], [50, 0], [-46, 16], [-30, 0]]); fillStroke(ctx, '#ffffff', 5);
  path(ctx, [[-30, 0], [50, 0], [-22, 30]]); fillStroke(ctx, '#dfe8f5', 5);
  ctx.restore();
}
function drawChecklist(ctx, x, y, w, h, o = {}) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(40,20,30,.2)'; rrect(ctx, -w / 2 + 8, -h / 2 + 10, w, h, 18); ctx.fill();
  rrect(ctx, -w / 2, -h / 2, w, h, 18); fillStroke(ctx, '#fffdf6', 7);
  rrect(ctx, -w / 2 + 30, -h / 2 - 26, w - 60, 50, 10); fillStroke(ctx, '#8d5cf0', 6);
  const rows = o.rows || 3, rh = (h - 60) / rows;
  for (let i = 0; i < rows; i++) {
    const ry = -h / 2 + 30 + rh * (i + .5);
    rrect(ctx, -w / 2 + 34, ry - 28, 56, 56, 10); fillStroke(ctx, '#ffffff', 6);
    const tk = (o.ticks || [])[i] || 0; if (tk > 0) drawCheck(ctx, -w / 2 + 62, ry + 2, 1, tk);
    rrect(ctx, -w / 2 + 116, ry - 9, w * (.42 + .1 * ((i * 37) % 3)), 18, 9); ctx.fillStyle = '#d9d2c4'; ctx.fill();
  }
  ctx.restore();
}
function drawBoard(ctx, x, y, w, h, o = {}) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(40,20,30,.2)'; rrect(ctx, -w / 2 + 10, -h / 2 + 14, w, h, 20); ctx.fill();
  rrect(ctx, -w / 2, -h / 2, w, h, 20); fillStroke(ctx, '#f3ead8', 7);
  const cols = o.cols || ['IDEAS', 'RUNNING', 'DONE'], cw = (w - 40) / cols.length, tint = ['#ffe9a8', '#ffd0e0', '#d0f0ff', '#e2ffd0'];
  cols.forEach((c, i) => {
    const cx = -w / 2 + 20 + cw * i;
    rrect(ctx, cx + 8, -h / 2 + 20, cw - 16, 54, 12); fillStroke(ctx, ['#8fd8ff', '#ffd23a', '#7fe3a0'][i % 3], 5);
    text(ctx, c, cx + cw / 2, -h / 2 + 49, 28, INK, null, 0, 'Poppins', 700);
    const R = rng(31 + i), n = i === 1 ? 4 : 3;
    for (let k = 0; k < n; k++) {
      const cy = -h / 2 + 94 + k * 104;
      rrect(ctx, cx + 14, cy, cw - 28, 86, 10); fillStroke(ctx, tint[(k + i) % 4], 5);
      rrect(ctx, cx + 28, cy + 20, 46, 38, 9); fillStroke(ctx, '#1c2333', 4);
      for (const sx of [-1, 1]) { circle(ctx, cx + 51 + sx * 9, cy + 39, 5); ctx.fillStyle = '#63f5d8'; ctx.fill(); }
      rrect(ctx, cx + 88, cy + 26, cw - 28 - 110 - R() * 26, 10, 5); ctx.fillStyle = 'rgba(60,40,30,.35)'; ctx.fill();
      rrect(ctx, cx + 88, cy + 48, cw - 28 - 110 - R() * 44, 10, 5); ctx.fillStyle = 'rgba(60,40,30,.22)'; ctx.fill();
    }
  });
  ctx.restore();
}

// ---------- street ----------
function drawDrone(ctx, x, y, s, t, o = {}) {
  ctx.save(); ctx.translate(x, y + Math.sin(t * 5) * 6 * s); ctx.rotate(Math.sin(t * 2.3) * .05 + (o.tilt || 0)); ctx.scale(s, s);
  for (const sx of [-1, 1]) {
    line(ctx, sx * 30, -10, sx * 105, -26, 10, INK);
    ellipse(ctx, sx * 105, -34, 78 * Math.abs(Math.sin(t * 40 + sx)) + 12, 9, 0); fillStroke(ctx, 'rgba(220,240,255,.75)', 4, 'rgba(34,28,34,.6)');
  }
  if (o.pack !== false) { line(ctx, -26, 26, -26, 62, 4); line(ctx, 26, 26, 26, 62, 4); rrect(ctx, -50, 58, 100, 84, 8); fillStroke(ctx, '#d9a05a', 6); line(ctx, -50, 100, 50, 100, 5, '#b07a3a'); line(ctx, 0, 58, 0, 142, 5, '#b07a3a'); }
  const body = () => { ctx.beginPath(); ctx.roundRect(-62, -26, 124, 58, 26); };
  body(); ctx.fillStyle = '#f6f3ec'; ctx.fill(); shadeShape(ctx, body, 1, .15, .36, [-62, -26, 124, 58]); body(); fillStroke(ctx, null, 6);
  circle(ctx, 0, 4, 20); fillStroke(ctx, '#1c2333', 5); circle(ctx, 0, 4, 9); ctx.fillStyle = '#63f5d8'; ctx.fill(); circle(ctx, -3, 1, 3); ctx.fillStyle = '#fff'; ctx.fill();
  rrect(ctx, -8, -44, 16, 20, 5); fillStroke(ctx, '#18b7a6', 4);
  ctx.restore();
}
function drawCar(ctx, x, y, s, t, o = {}) {
  ctx.save(); ctx.translate(x, y + Math.sin(t * 9) * 2.5 * s); ctx.scale(s * (o.flip || 1), s);
  ellipse(ctx, 0, 4, 230, 16); ctx.fillStyle = 'rgba(40,20,30,.25)'; ctx.fill();
  const body = () => { ctx.beginPath(); ctx.moveTo(-220, -30); ctx.lineTo(-220, -86); ctx.quadraticCurveTo(-215, -112, -170, -116); ctx.lineTo(-120, -120); ctx.quadraticCurveTo(-80, -196, -10, -198); ctx.lineTo(60, -198); ctx.quadraticCurveTo(110, -194, 140, -122); ctx.lineTo(190, -112); ctx.quadraticCurveTo(226, -104, 226, -70); ctx.lineTo(226, -30); ctx.closePath(); };
  body(); ctx.fillStyle = o.col || '#ff5a4d'; ctx.fill();
  ctx.save(); body(); ctx.clip(); ctx.fillStyle = 'rgba(40,10,30,.16)'; ctx.fillRect(60, -220, 200, 220); ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fillRect(-240, -130, 480, 14); ctx.restore();
  body(); fillStroke(ctx, null, 6);
  path(ctx, [[-98, -122], [-66, -180], [-8, -182], [-8, -122]]); fillStroke(ctx, '#bfeaff', 5);
  path(ctx, [[10, -122], [10, -182], [58, -182], [112, -122]]); fillStroke(ctx, '#bfeaff', 5);
  rrect(ctx, 196, -92, 24, 20, 6); fillStroke(ctx, '#fff3b0', 4); rrect(ctx, -218, -92, 20, 20, 6); fillStroke(ctx, '#ff9a9a', 4);
  rrect(ctx, -34, -214, 68, 20, 8); fillStroke(ctx, '#3a3f4c', 5); line(ctx, 0, -214, 0, -244, 5); circle(ctx, 0, -250, 12); fillStroke(ctx, '#63f5d8', 4);
  for (const wx of [-130, 130]) { circle(ctx, wx, -26, 44); fillStroke(ctx, '#2b2f3a', 6); circle(ctx, wx, -26, 17); fillStroke(ctx, '#c9ced8', 4); const a = t * 9; line(ctx, wx, -26, wx + Math.cos(a) * 17, -26 + Math.sin(a) * 17, 4); }
  ctx.restore();
}
function drawRover(ctx, x, y, s, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ellipse(ctx, 0, 4, 120, 12); ctx.fillStyle = 'rgba(40,20,30,.25)'; ctx.fill();
  rrect(ctx, -70, -196, 140, 110, 10); fillStroke(ctx, '#d9a05a', 6); line(ctx, -70, -142, 70, -142, 5, '#b07a3a'); line(ctx, 0, -196, 0, -86, 5, '#b07a3a');
  const body = () => { ctx.beginPath(); ctx.roundRect(-104, -96, 208, 70, 26); };
  body(); ctx.fillStyle = '#f6f3ec'; ctx.fill(); shadeShape(ctx, body, 1, .15, .36, [-104, -96, 208, 70]); body(); fillStroke(ctx, null, 6);
  rrect(ctx, -70, -82, 140, 42, 14); fillStroke(ctx, '#1c2333', 4);
  const blink = (Math.sin(t * 2.1) > .97) ? 1 : 0;
  for (const sx of [-1, 1]) { ellipse(ctx, sx * 28, -62, 11, 11 * (1 - blink * .9)); ctx.fillStyle = '#63f5d8'; ctx.fill(); }
  line(ctx, 78, -96, 78, -136, 5); circle(ctx, 78, -142, 9); fillStroke(ctx, '#ff5a4d', 4);
  for (const wx of [-62, 62]) { circle(ctx, wx, -22, 28); fillStroke(ctx, '#2b2f3a', 6); circle(ctx, wx, -22, 10); fillStroke(ctx, '#c9ced8', 4); const a = t * 8; line(ctx, wx, -22, wx + Math.cos(a) * 10, -22 + Math.sin(a) * 10, 3); }
  ctx.restore();
}
function drawRoadVP(ctx, vx, vy, y1, o = {}) {
  const half = o.half || 520, x0 = vx - half, x1 = vx + half;
  path(ctx, [[vx - 10, vy], [vx + 10, vy], [x1, y1], [x0, y1]]); fillStroke(ctx, '#5a5f6c', 6);
  line(ctx, vx - 8, vy, x0 + 26, y1, 6, '#f4f1ea'); line(ctx, vx + 8, vy, x1 - 26, y1, 6, '#f4f1ea');
  for (let i = 0; i < 9; i++) {
    const pa = Math.pow(i / 9, 2.2), pb = Math.pow((i + .5) / 9, 2.2);
    const ya = lerp(vy, y1, pa), yb = lerp(vy, y1, pb), wa = lerp(2, 18, pa), wb = lerp(2, 18, pb);
    path(ctx, [[vx - wa, ya], [vx + wa, ya], [vx + wb, yb], [vx - wb, yb]]); ctx.fillStyle = '#ffd23a'; ctx.fill();
  }
}

// ---------- law ----------
function drawBookUp(ctx, x, y, s, title, sub, o = {}) {
  if (s <= 0) return; ctx.save(); ctx.translate(x, y); ctx.rotate(o.rot || 0); ctx.scale(s, s);
  ellipse(ctx, 0, 6, 190, 18); ctx.fillStyle = 'rgba(40,20,30,.25)'; ctx.fill();
  rrect(ctx, -150, -430, 320, 430, 10); fillStroke(ctx, '#fffaf0', 6);
  const cover = () => { ctx.beginPath(); ctx.roundRect(-166, -444, 316, 440, 14); };
  cover(); ctx.fillStyle = o.col || '#2a4f9e'; ctx.fill();
  ctx.save(); cover(); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(-166, -444, 70, 440); ctx.fillStyle = 'rgba(0,0,20,.18)'; ctx.fillRect(60, -444, 100, 440); ctx.restore();
  cover(); fillStroke(ctx, null, 7);
  rrect(ctx, -136, -414, 256, 380, 10); ctx.lineWidth = 5; ctx.strokeStyle = '#f2c230'; ctx.stroke();
  title.split('\n').forEach((l, i) => text(ctx, l, -8, -330 + i * 92, 86, '#fff', null, 0, 'Poppins', 700));
  if (sub) text(ctx, sub, -8, -110, 34, '#f2c230', null, 0, 'Poppins', 700);
  ctx.restore();
}
function gavelShape(c) {
  rrect(c, -11, -300, 22, 300, 8); fillStroke(c, '#9a5a2a', 6);
  rrect(c, -92, -372, 184, 86, 18); fillStroke(c, '#c07a3d', 6);
  c.fillStyle = 'rgba(60,30,10,.2)'; c.fillRect(-92, -316, 184, 30);
  for (const sx of [-1, 1]) { rrect(c, sx * 92 - 13, -382, 26, 106, 8); fillStroke(c, '#e8c04a', 5); }
}
function drawBlock(ctx, x, y, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  rrect(ctx, -70, -30, 140, 30, 8); fillStroke(ctx, '#8a5530', 6); rrect(ctx, -56, -38, 112, 14, 6); fillStroke(ctx, '#a86a3a', 5);
  ctx.restore();
}
function drawStars(ctx, x, y, r, n = 12, t = 0, s = 1) {
  for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i * TAU / n + t * .2; star5(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r, 15 * s, 0, '#ffd23a'); }
}

// ---------- control room ----------
function drawConsole(ctx, x, y, w, h, t, o = {}) {
  ctx.save(); ctx.translate(x, y);
  rrect(ctx, -w / 2, -h, w, h, 22); fillStroke(ctx, '#56627a', 7);
  ctx.save(); rrect(ctx, -w / 2, -h, w, h, 22); ctx.clip(); ctx.fillStyle = 'rgba(0,0,20,.2)'; ctx.fillRect(-w / 2, -h * .5, w, h); ctx.restore();
  rrect(ctx, -w / 2, -h, w, h, 22); fillStroke(ctx, null, 7);
  rrect(ctx, -w / 2 - 14, -h - 16, w + 28, 40, 14); fillStroke(ctx, '#6c7a94', 7);
  const sw = (w - 110) / 3;
  for (let i = 0; i < 3; i++) {
    const sx = -w / 2 + 35 + i * (sw + 20), sy = -h + 50, sh = h * .42;
    rrect(ctx, sx, sy, sw, sh, 12); fillStroke(ctx, '#1c2333', 5);
    ctx.save(); rrect(ctx, sx, sy, sw, sh, 12); ctx.clip();
    ctx.strokeStyle = ['#63f5d8', '#ffd23a', '#ff7ab6'][i]; ctx.lineWidth = 6; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.beginPath();
    for (let k = 0; k <= 14; k++) { const px = sx + k * sw / 14, py = sy + sh * .55 + Math.sin(k * .9 + t * 3 + i * 2) * sh * .22 - (i === 1 ? (k / 14 - .5) * sh * .5 : 0); k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
    ctx.stroke(); ctx.restore();
  }
  for (let i = 0; i < 9; i++) { circle(ctx, -w / 2 + 70 + i * (w - 140) / 8, -h * .2, 12); fillStroke(ctx, o.flash > .5 ? '#ff3b30' : ['#63f5d8', '#ffd23a', '#ff5a4d'][(i + Math.floor(t * 4)) % 3], 4); }
  ctx.restore();
}
function drawBigButton(ctx, x, y, s, press = 0) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  rrect(ctx, -72, -20, 144, 36, 10); fillStroke(ctx, '#c9ced8', 6);
  ellipse(ctx, 0, -20 - press * 12, 54, 30 - press * 6); fillStroke(ctx, press > .5 ? '#c22a22' : '#ff3b30', 6);
  ellipse(ctx, -16, -30 - press * 12, 16, 7, -.3); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fill();
  ctx.restore();
}
function drawGear(ctx, x, y, r, rot, col = '#ffb02e', teeth = 8) {
  if (r <= 0) return; ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.beginPath();
  for (let i = 0; i < teeth * 2; i++) { const a = i * Math.PI / teeth, rr = i % 2 ? r : r * .76; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); ctx.lineTo(Math.cos(a + Math.PI / teeth * .5) * rr, Math.sin(a + Math.PI / teeth * .5) * rr); }
  ctx.closePath(); fillStroke(ctx, col, 6); circle(ctx, 0, 0, r * .3); fillStroke(ctx, '#fffdf6', 5);
  ctx.restore();
}
