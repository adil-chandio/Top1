// ---------- the cast ----------
const HERO = { cols: PAL.red, hat: 'hair', hairCol: '#3a2a22' };
const C = (base, extra) => Object.assign({}, base, extra);
const ST = i => SHOT_T[i].s;
const EV = n => (Array.isArray(EVT[n]) ? EVT[n] : [EVT[n]]);
const BLINK = (t, ph = 0) => ((t + ph) % 2.7) < .1 ? 1 : 0;
const T = n => EV(n)[0];
const lt0 = i => SHOT_T[i].s;

const SHOTS = [];

// ------------------------------------------------------------------
// 1 — HOOK: wide street, the 2027 signpost, then a push-in as the
//     question lands. Foreground hedge blurs past in the foreground.
// ------------------------------------------------------------------
SHOTS.push({ start: ST(0), end: ST(1), tr: 'push', draw(ctx, lt, t) {
  const e = n => EV(n)[0] - ST(0);
  const cam = CAM(lt, [
    [0, { x: 470, y: 1010, z: .94, r: -.02 }],
    [.55, { x: 560, y: 930, z: 1.06, r: .008 }],
    [2.3, { x: 610, y: 760, z: 1.3, r: .015 }],
  ], { t, breath: 1.2 });
  worldBG(ctx, t, cam, { sunX: 900, sunY: 320, sunR: 66, sunPow: .9 });
  // far foreground framing: hedge blobs, they rush past as we push in
  applyCam(ctx, cam, 1);
  const drop = kf(lt, [[0, -680], [.42, 0, backOut]]);
  drawSignpost(ctx, 600, 1165 + drop, t, lt);
  const ask = kf(lt, [[e('q_marks') - .12, 0], [e('q_marks') + .1, 1]]);
  drawStick(ctx, C(HERO, { x: 232, y: 1178, s: 438, armLen: 1.25, headTilt: -.06,
    face: { eyes: 'normal', look: [.7, -.55], mouth: ask > .5 ? 'o' : 'flat', browUp: ask, blink: BLINK(t) },
    arms: { L: [.3, -.1], R: { ik: [lerp(.3, .13, ask), lerp(-.42, -.86, ask)], bend: -1 } } }));
  const h0 = e('ai_se') - .05, hop = (lt > h0 && lt < h0 + .45) ? Math.sin((lt - h0) / .45 * Math.PI) : 0;
  drawBot(ctx, { x: 890, y: 1178 - hop * 74, s: 312, t, flip: -1, mood: 'happy', look: [.6, -.5], power: 1, shadowScale: 1 - hop * .25,
    arms: { L: [.25, -.2], R: [2.55 + Math.sin(t * 9) * .25 + hop * .2, .3 + hop * .1] } });
  [[330, 705, 0], [192, 652, 1], [286, 598, 2]].forEach(([qx, qy, i]) => {
    const a = kf(lt, [[e('q_marks') + i * .12, 0], [e('q_marks') + .16 + i * .12, 1, backOut]]);
    drawQ(ctx, qx, qy - (lt - e('q_marks')) * 26, .82 + i * .11, a, ['#ff5a4d', '#ffb02e', '#8d5cf0'][i], Math.sin(t * 3 + i) * .12);
  });
  // foreground out-of-focus leaves at the bottom corners for depth
  hud(ctx);
  ctx.save(); ctx.filter = 'blur(9px)'; ctx.globalAlpha = .95;
  for (const [fx, fy, s, c1] of [[60, 1880, 1.5, '#1f7a44'], [1020, 1900, 1.7, '#2b8a4e'], [330, 1960, 1.2, '#1b6b3b']]) {
    ctx.save(); ctx.translate(fx, fy); ctx.scale(s, s); ctx.rotate(fx > 500 ? .4 : -.5);
    for (const [aa, ll] of [[-.5, 190], [0, 240], [.5, 200]]) {
      ctx.save(); ctx.rotate(aa); ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-46, -ll * .6, 0, -ll); ctx.quadraticCurveTo(46, -ll * .6, 0, 0);
      ctx.fillStyle = c1; ctx.fill(); ctx.restore();
    }
    ctx.restore();
  }
  ctx.restore();
  motes(ctx, t, { n: 22, y0: 300, y1: 1250, a: .5, col: 'rgba(255,250,215,.9)' });
} });

// ------------------------------------------------------------------
// 2 — "AI sirf jawab nahi dega": starts tight on the bot's face-screen,
//     pulls back to the two-shot as the question bubble pops.
// ------------------------------------------------------------------
SHOTS.push({ start: ST(1), end: ST(2), tr: 'cut', draw(ctx, lt, t) {
  const e = n => EV(n)[0] - ST(1);
  const cam = CAM(lt, [
    [0, { x: 782, y: 880, z: 1.9, r: .02 }],
    [.5, { x: 706, y: 902, z: 1.44, r: .012 }],
    [1.12, { x: 562, y: 928, z: 1.1, r: 0 }],
    [2.7, { x: 545, y: 930, z: 1.03, r: 0 }],
  ], { t, breath: .8 });
  roomBG(ctx, t, cam, { frame: [700, 470, 348, 268, '#ffe6a6'] });
  applyCam(ctx, cam, 1);
  // framed poster: three little arrows pointing up (the year ahead)
  ctx.save(); ctx.translate(700, 470);
  for (let i = 0; i < 3; i++) {
    const a = .55 + Math.sin(t * 1.6 + i * 1.1) * .08;
    ctx.save(); ctx.translate(-88 + i * 88, 40); ctx.rotate((i - 1) * .18);
    path(ctx, [[-26, 34], [26, 34], [26, -6], [44, -6], [0, -54], [-44, -6], [-26, -6]]);
    fillStroke(ctx, ['#8fd8ff', '#63f5d8', '#ffd23a'][i], 5); ctx.globalAlpha = a; ctx.restore();
  }
  ctx.restore();
  drawPlant(ctx, 968, 1192, .92);
  // wall shadow cast of our two characters (soft, sells the light)
  ctx.save(); ctx.globalAlpha = .12; ctx.fillStyle = '#3a2a3a';
  ellipse(ctx, 720, 980, 260, 330, .2); ellipse(ctx, 330, 1010, 190, 290, -.16); ctx.restore();
  const ask = kf(lt, [[e('ask') - .06, 0], [e('ask') + .14, 1, backOut]]);
  const ans = kf(lt, [[e('answer') - .06, 0], [e('answer') + .14, 1, backOut]]);
  drawStick(ctx, C(HERO, { x: 300, y: 1190, s: 442, face: { eyes: 'normal', look: [.8, -.1], mouth: lt > e('answer_ok') ? 'smile' : 'flat', blink: BLINK(t), browUp: ask > .5 && ans < .5 ? 1 : 0 },
    arms: { L: [.3, -.1], R: { ik: [.34, -.52], bend: -1 } },
    prop: (c, k, h) => { if (k !== 'R') return; c.save(); c.translate(h[0], h[1]); c.rotate(.18); c.scale(.0017, .0017); rrect(c, -30, -84, 60, 100, 12); fillStroke(c, '#2b2f3a', 9); rrect(c, -21, -72, 42, 74, 5); fillStroke(c, '#8fd8ff', 0); c.restore(); } }));
  drawBot(ctx, { x: 780, y: 1190, s: 404, t, flip: -1, mood: 'happy', look: [.7, 0], blink: BLINK(t, 1),
    arms: ans > .5 ? { L: [1.15 + Math.sin(t * 7) * .12, -1.7], R: [.25, -.2] } : { L: [.25, -.2], R: [.25, -.2] } });
  if (ask > 0) { ctx.save(); ctx.translate(300, 560); ctx.scale(ask, ask); ctx.rotate(Math.sin(t * 2) * .02); bubblePath(ctx, 210, 158, 12); fillStroke(ctx, '#ffffff', 6); text(ctx, '?', 0, 4, 104, '#2f8cff', null, 0, 'Poppins', 700); ctx.restore(); }
  if (ans > 0) {
    ctx.save(); ctx.translate(758, 548); ctx.scale(ans, ans);
    ctx.fillStyle = 'rgba(20,10,30,.16)'; bubblePath(ctx, 360, 238, -40); ctx.translate(8, 10); ctx.fill(); ctx.translate(-8, -10);
    bubblePath(ctx, 360, 238, -40); fillStroke(ctx, '#f0fff9', 6);
    EV('answer_lines').forEach((x, i) => { const k = clamp((lt - (x - ST(1))) / .1); if (k > 0) { rrect(ctx, -145, -82 + i * 50, (i === 2 ? 152 : 278) * k, 26, 13); ctx.fillStyle = ['#18b7a6', '#8d5cf0', '#ff8a3d'][i]; ctx.fill(); } });
    drawCheck(ctx, 100, 46, .84, kf(lt, [[e('answer_ok') - .03, 0], [e('answer_ok') + .14, 1, backOut]]));
    ctx.restore();
  }
  hud(ctx); drawNum(ctx, 1, 170, 330, kf(lt, [[0, 0], [.26, 1, backOut]]));
  rimLight(ctx, 980, 300, 'rgba(255,236,190,.30)', 900);
} });

// ------------------------------------------------------------------
// 3 — "khud kaam bhi karega": over-the-shoulder, dolly onto the laptop
//     as tasks tick off and paper planes fly out of the screen.
// ------------------------------------------------------------------
SHOTS.push({ start: ST(2), end: ST(3), tr: 'whip', draw(ctx, lt, t) {
  const e = n => EV(n)[0] - ST(2);
  const cam = CAM(lt, [
    [0, { x: 505, y: 850, z: 1.08, r: -.035 }],
    [.55, { x: 560, y: 910, z: 1.15, r: -.01 }],
    [1.05, { x: 585, y: 965, z: 1.24, r: .012 }],
  ], { t, breath: .9 });
  roomBG(ctx, t, cam, {});
  applyCam(ctx, cam, 1);
  const ticks = EV('ticks').map(x => kf(lt, [[x - ST(2) - .03, 0], [x - ST(2) + .12, 1, backOut]]));
  drawChecklist(ctx, 862, 512, 292, 386, { ticks });
  const typeK = Math.sin(t * 15) * (lt < .55 ? 1 : .35);
  drawBot(ctx, { x: 585 + typeK * 4, y: 1195 + Math.sin(t * 30) * 3, s: 560, t, mood: 'happy', look: [0, .5], blink: BLINK(t, .4), power: 1, shadow: false,
    arms: { L: { ik: [-.2 + typeK * .03, -.34], bend: -1 }, R: { ik: [.2 - typeK * .03, -.34], bend: 1 } } });
  drawDesk(ctx, 585, 1195, 700, 175);
  drawLaptop(ctx, 585, 1020, .85, { t });
  // task chips fly from the screen into the checklist
  for (let i = 0; i < 5; i++) {
    const t0 = i * .19 - .12, p = ((lt - t0) / .78 + 3) % 1;
    if (p <= 0 || p >= 1) continue;
    const ex = easeInOut2(p);
    ctx.save(); ctx.globalAlpha = Math.min(1, Math.sin(p * Math.PI) * 2.2);
    const px = lerp(500, 700, ex) + Math.sin(p * 6) * 24, py = lerp(940, 400 + i * 42, ex) - Math.sin(p * Math.PI) * 70;
    ctx.translate(px, py); ctx.rotate(p * 5 + i);
    rrect(ctx, -15, -15, 30, 30, 7); fillStroke(ctx, ['#63f5d8', '#ffd23a', '#ff7ab6', '#a78bfa', '#63f5d8'][i], 4);
    ctx.restore();
  }
  drawStick(ctx, C(HERO, { x: 158, y: 1202, s: 388, face: { eyes: 'wide', look: [.8, -.2], mouth: 'o', browUp: 1 },
    arms: { L: [.3, -.1], R: { ik: [.22, -.5], bend: -1 } },
    prop: (c, k, h) => { if (k !== 'R') return; c.save(); c.translate(h[0], h[1]); c.scale(.0018, .0018); rrect(c, -22, -58, 44, 58, 8); fillStroke(c, '#fffdf6', 7); c.fillStyle = '#6b3f2e'; c.fillRect(-17, -50, 34, 10); c.restore(); } }));
  // screen light spill on the desk and the bot's chin
  ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = .35;
  const sg = ctx.createRadialGradient(585, 950, 10, 585, 950, 320);
  sg.addColorStop(0, 'rgba(120,255,235,.5)'); sg.addColorStop(1, 'rgba(120,255,235,0)');
  ctx.fillStyle = sg; ctx.fillRect(300, 700, 570, 480); ctx.restore();
  for (let i = 0; i < 6; i++) { const ph = (t * 2.2 + i * .37) % 1; ctx.save(); ctx.globalAlpha = (1 - ph) * .9; rrect(ctx, 495 + i * 36 - 9, 955 - ph * 70 - 9, 18, 18, 5); fillStroke(ctx, ['#63f5d8', '#ffd23a', '#ff7ab6'][i % 3], 3); ctx.restore(); }
  EV('ticks').forEach((x, i) => { const k = clamp((lt - (x - ST(2))) / .7); if (k > 0 && k < 1) drawPlane(ctx, lerp(465, 110 + i * 30, k), lerp(900, 470 - i * 40, k) - Math.sin(k * Math.PI) * 55, .95, -.95 + k * .4); });
  hud(ctx); drawNum(ctx, 1, 170, 330, 1);
  rimLight(ctx, 200, 380, 'rgba(255,240,200,.22)', 800);
} });

// ------------------------------------------------------------------
// 4 — "Gartner ke mutabiq, 2027 tak": low angle looking up at the
//     project board, then tilt down to the calendar slamming in.
// ------------------------------------------------------------------
SHOTS.push({ start: ST(3), end: ST(4), tr: 'cut', draw(ctx, lt, t) {
  const e = n => EV(n)[0] - ST(3);
  const cam = CAM(lt, [
    [0, { x: 520, y: 812, z: 1.14, r: -.03 }],
    [1.2, { x: 545, y: 1052, z: 1.44, r: .015 }],
    [2.45, { x: 552, y: 1008, z: 1.58, r: .02 }],
  ], { t, breath: .7 });
  roomBG(ctx, t, cam, { wall: '#eef4ff', wall2: '#d8e6fb', trim: '#b4c9ee', floor: '#c79a6b', floor2: '#a3764b' });
  applyCam(ctx, cam, 1);
  drawBoard(ctx, 540, 615, 846, 596, { cols: ['IDEAS', 'RUNNING', 'DONE'] });
  const ck = kf(lt, [[e('cal') - .16, 0], [e('cal') + .06, 1, backOut]]);
  if (ck > 0) {
    ctx.save(); ctx.translate(556, 1042 + (1 - ck) * -220); ctx.scale(ck, ck);
    ctx.save(); ctx.globalAlpha = .3; ctx.translate(14, 26); drawCalendar(ctx, 0, 0, 300, 238, { head: '#e0392f', headText: 'DEC', big: '2027', bigSize: 82 }); ctx.restore();
    drawCalendar(ctx, 0, 0, 300, 238, { head: '#e0392f', headText: 'DEC', big: '2027', bigSize: 82 });
    const ring = clamp((lt - e('cal') - .22) / .3);
    if (ring > 0) { ctx.beginPath(); ctx.ellipse(0, 40, 132, 62, -.05, -Math.PI / 2, -Math.PI / 2 + TAU * ring); ctx.lineWidth = 10; ctx.strokeStyle = '#e0392f'; ctx.lineCap = 'round'; ctx.stroke(); }
    ctx.restore();
    dustRing(ctx, 556, 1180, clamp((lt - e('cal') - .02) / .5), .55);
  }
  drawStick(ctx, C(HERO, { x: 182, y: 1200, s: 412, face: { eyes: 'normal', look: [.7, -.5], mouth: 'flat', browAng: .15, blink: BLINK(t) }, arms: { L: [.3, -.1], R: [2.25, .25] } }));
  drawBot(ctx, { x: 905, y: 1200, s: 330, t, flip: -1, mood: 'neutral', look: [.6, -.5], blink: BLINK(t, 1.2) });
  hud(ctx);
  // the pill lifts off the board as the camera tilts down so it never sits on a card
  const pk = kf(lt, [[e('gartner') - .08, 0], [e('gartner') + .12, 1, backOut]]);
  const py = 150 + kf(lt, [[1.05, 0], [1.6, -26]]) * pk;
  drawPill(ctx, 540, py, 'GARTNER KA ANDAZA', { k: pk, col: '#2a1250', size: 38 });
  motes(ctx, t, { n: 14, y0: 200, y1: 1000, a: .35, col: 'rgba(210,225,255,.9)' });
} });

// ------------------------------------------------------------------
// 5 — "40% se zyada": top-down grid of ten agents, camera cranes back
//     and up as four of them die with power-down flashes; the number
//     punches in.
// ------------------------------------------------------------------
SHOTS.push({ start: ST(4), end: ST(5), tr: 'cut', draw(ctx, lt, t) {
  const e = n => EV(n)[0] - ST(4);
  const offs = EV('off').map(x => x - ST(4));
  const sh = offs.reduce((m, x) => Math.max(m, lt > x ? Math.max(0, 1 - (lt - x) * 5) : 0), 0);
  const punch = kf(lt, [[e('count') - .02, 0], [e('count') + .1, 1, easeIn], [e('count') + .34, 0]]);
  const cam = CAM(lt, [
    [0, { x: 540, y: 900, z: 1.12, r: -.02 }],
    [2.0, { x: 540, y: 890, z: 1.0, r: 0 }],
    [3.85, { x: 540, y: 872, z: 1.02, r: .01 }],
  ], { t, breath: .6, add: [0, -90 * punch] });
  applyCam(ctx, cam, .08); drawSky(ctx, '#6f5ce8', '#d9d3ff', -500, 1300);
  applyCam(ctx, cam, .2);
  ctx.save(); ctx.globalAlpha = .5;
  for (let i = 0; i < 9; i++) { circle(ctx, 120 + i * 110, 300 + Math.sin(i) * 60, 2.2); ctx.fillStyle = '#fff'; ctx.fill(); }
  ctx.restore();
  applyCam(ctx, cam, 1);
  ctx.fillStyle = '#efeaff'; ctx.fillRect(-2400, 1300, 6000, 3200); ctx.fillStyle = 'rgba(60,40,140,.16)'; ctx.fillRect(-2400, 1300, 6000, 13);
  ctx.strokeStyle = 'rgba(90,70,160,.10)'; ctx.lineWidth = 3;
  for (let i = -8; i <= 8; i++) { ctx.beginPath(); ctx.moveTo(540 + i * 60, 1300); ctx.lineTo(540 + i * 320, 2900); ctx.stroke(); }
  for (let j = 1; j < 7; j++) { const yy = 1300 + j * j * 20; ctx.beginPath(); ctx.moveTo(-2400, yy); ctx.lineTo(3600, yy); ctx.stroke(); }
  const offAt = { 0: offs[0], 3: offs[1], 6: offs[2], 8: offs[3] }, fl = e('flick'), tag = ['#2f8cff', '#18b7a6', '#ff8a3d', '#8d5cf0', '#ff3d6e'];
  for (let i = 0; i < 10; i++) {
    const col = i % 5, row = Math.floor(i / 5), x = 170 + col * 185, y = 858 + row * 236;
    const to = offAt[i], isOff = to != null && lt >= to, k = to != null ? clamp((lt - to) / .22) : 0;
    const flick = i === 4 && lt > fl && Math.sin(lt * 46) > 0;
    const pop = kf(lt, [[.02 + i * .028, 0], [.28 + i * .028, 1, backOut]]);
    if (pop <= 0) continue;
    ctx.save(); ctx.translate(x, y - 100); ctx.scale(pop, pop); ctx.translate(-x, -(y - 100));
    ctx.fillStyle = 'rgba(40,20,60,.18)'; rrect(ctx, x - 80 + 6, y - 206 + 8, 160, 216, 18); ctx.fill();
    rrect(ctx, x - 80, y - 206, 160, 216, 18); fillStroke(ctx, isOff ? '#d9d5e6' : '#ffffff', 6);
    rrect(ctx, x - 62, y - 34, 124, 30, 9); fillStroke(ctx, isOff ? '#b9b4c9' : tag[col], 4);
    text(ctx, 'P' + (i + 1), x, y - 18, 20, '#fff', null, 0, 'Poppins', 700);
    drawBot(ctx, { x, y: y - 44, s: 150, t, ph: i * 1.3, mood: (isOff || flick) ? 'off' : 'happy', lean: isOff ? .2 * k : 0, squash: isOff ? 1 - .07 * k : 1, power: isOff ? 0 : 1, shadow: false, blink: BLINK(t, i * .3) });
    if (k > 0) { drawCross(ctx, x + 52, y - 176, .62, backOut(k)); if (k < 1) puff(ctx, x, y - 110, 50 + k * 40, t, '#e9e6f5', 3 + i, 1 - k); }
    ctx.restore();
  }
  const cu = clamp((lt - e('count')) / .55), val = Math.round(40 * easeOut(cu));
  const pop = kf(lt, [[e('count') - .05, 0], [e('count') + .1, 1, backOut]]);
  hud(ctx);
  if (pop > 0) {
    const bump = 1 + .16 * Math.max(0, 1 - Math.abs(cu - 1) * 6);
    ctx.save(); ctx.translate(540, 430); ctx.scale(pop * bump, pop * bump);
    ctx.save(); ctx.globalAlpha = .35; text(ctx, val + '%', -30, 12, 214, '#2a1250', null, 0, 'Poppins', 700); ctx.restore();
    text(ctx, val + '%', -34, 0, 196, '#fff', INK, 22, 'Poppins', 700);
    const pk = kf(lt, [[e('plus') - .05, 0], [e('plus') + .1, 1, backOut]]);
    if (pk > 0) text(ctx, '+', 252, -54, 156 * pk, '#ffd23a', INK, 18, 'Poppins', 700);
    ctx.restore();
  }
  drawPill(ctx, 540, 600, 'GARTNER · 2027 TAK', { k: pop, col: '#2a1250', size: 34 });
} });

// ------------------------------------------------------------------
// 6 — "AI screen se bahar": the bot bursts out of the phone, camera
//     tilts up to catch the arc, then settles into a low hero framing.
// ------------------------------------------------------------------
SHOTS.push({ start: ST(5), end: ST(6), tr: 'whip', draw(ctx, lt, t) {
  const e = n => EV(n)[0] - ST(5);
  const out = e('bot_out'), j = clamp((lt - out) / .5);
  // anticipation: the phone strains, the bot gets wound up, sparks lift off the glass
  const ant = clamp((lt - (out - 1.5)) / 1.5), trem = ant > 0 && j <= 0 ? Math.pow(ant, 2.2) * 9 : 0;
  const land = lt > out + .5 ? kf(lt, [[out + .5, .8], [out + .74, 1, backOut]]) : 1;
  const cam = CAM(lt, [
    [0, { x: 540, y: 940, z: 1.0, r: 0 }],
    [out - ST(5), { x: 570, y: 900, z: 1.1, r: -.02 }],
    [out - ST(5) + .3, { x: 610, y: 800, z: 1.16, r: .03 }],
    [out - ST(5) + .55, { x: 585, y: 880, z: 1.08, r: .01 }],
    [3.2, { x: 560, y: 930, z: 1.0, r: 0 }],
  ], { t, breath: 1 });
  worldBG(ctx, t, cam, { sunX: 140, sunY: 300, sunR: 62, sunPow: .8, base: 1000 });
  applyCam(ctx, cam, 1);
  const wob = j > 0 ? Math.sin((lt - out) * 30) * Math.exp(-(lt - out) * 5) * .07 : 0;
  ctx.save(); ctx.translate(540 + Math.sin(lt * 41) * trem, 1165 + Math.cos(lt * 37) * trem * .6); ctx.rotate(wob);
  drawPhone(ctx, 0, -378, 438, 742, {});
  if (j <= 0) {
    ctx.save(); rrect(ctx, -200, -728, 400, 700, 32); ctx.clip();
    drawBot(ctx, { x: 0, y: -135 + Math.sin(lt * 17) * 4 * ant, s: 332, t, mood: ant > .55 ? 'wow' : 'happy', look: [0, 0], shadow: false,
      arms: ant > .55 ? { L: [2.5 + Math.sin(t * 22) * .3, .3], R: [2.5 + Math.cos(t * 22) * .3, .3] } : { L: [.25, -.2], R: [2.6 + Math.sin(t * 9) * .25, .3] } });
    // screen scanline sweep + charge-up glow
    ctx.fillStyle = 'rgba(150,255,240,.10)'; ctx.fillRect(-200, -728 + ((t * 260) % 700), 400, 42);
    if (ant > 0) {
      const cg = ctx.createRadialGradient(0, -378, 20, 0, -378, 430 - ant * 130);
      cg.addColorStop(0, `rgba(120,255,240,${.04 + ant * .26})`); cg.addColorStop(.6, `rgba(90,200,255,${.02 + ant * .10})`); cg.addColorStop(1, 'rgba(90,200,255,0)');
      ctx.fillStyle = cg; ctx.fillRect(-200, -728, 400, 700);
      for (let k = 0; k < 12; k++) {
        const ph = (lt * (.5 + k * .05) + k * .37) % 1;
        circle(ctx, Math.sin(k * 2.1 + lt * 3) * 150, -660 + ph * 620, 2 + (1 - ph) * 5);
        ctx.fillStyle = `rgba(190,255,250,${(1 - ph) * ant * .8})`; ctx.fill();
      }
    }
    ctx.restore();
  }
  const fl = j > 0 ? Math.max(0, 1 - (lt - out) / .34) : 0;
  if (fl > 0) { rrect(ctx, -200, -728, 400, 700, 32); ctx.fillStyle = `rgba(255,255,255,${fl})`; ctx.fill(); }
  ctx.restore();
  if (j > .1 && j < 1) { const bk = clamp((j - .1) / .9); burst(ctx, 700, 800, 96 * (.5 + bk), 13, '#ffe14d', 5); }
  if (j > .5) dustRing(ctx, 812, 1204, clamp((j - .5) / .5), .65);
  if (j > 0) drawBot(ctx, { x: lerp(540, 812, ease(j)), y: lerp(1010, 1204, j) - Math.sin(j * Math.PI) * 300, s: 336, t, mood: 'wow', squash: land, shadow: j >= 1, arms: { L: [2.5, .3], R: [2.5, .3] } });
  const sur = j > 0;
  drawStick(ctx, C(HERO, { x: 196 - (sur ? 34 : 0) + (j <= 0 ? ant * 26 : 0), y: 1202 - (j > 0 && j < 1 ? Math.sin(j * Math.PI) * 54 : 0), s: 432,
    face: sur ? { eyes: 'wide', mouth: 'o', browUp: 1, look: [.8, -.2] } : { eyes: 'normal', look: [.8, -.3], mouth: 'smile', blink: BLINK(t) },
    arms: sur ? { L: [.55, -.35], R: { ik: [.2, -.92], bend: -1 } } : { L: [.3, -.1], R: [.9, -2.1] } }));
  hud(ctx); drawNum(ctx, 2, 170, 330, kf(lt, [[0, 0], [.26, 1, backOut]]));
  rimLight(ctx, 220, 560, 'rgba(255,236,190,.24)', 780);
} });

// ------------------------------------------------------------------
// 7 — "robots, drones aur gaariyan": low street camera. The rover
//     blasts through the foreground, the drone crosses, the car pulls
//     up. Camera pans with the action.
// ------------------------------------------------------------------
SHOTS.push({ start: ST(6), end: ST(7), tr: 'cut', draw(ctx, lt, t) {
  const e = n => EV(n)[0] - ST(6);
  const pan = kf(lt, [[0, 0], [.9, -40], [1.5, 20], [2.0, 0]]);
  const cam = CAM(lt, [
    [0, { x: 470, y: 980, z: 1.2, r: -.025 }],
    [.65, { x: 520, y: 950, z: 1.14, r: 0 }],
    [2.0, { x: 560, y: 930, z: 1.06, r: .01 }],
  ], { t, breath: 1.15, add: [pan, 0] });
  worldBG(ctx, t, cam, { base: 900, sunX: 930, sunY: 280, sunR: 60, sunPow: .7 });
  applyCam(ctx, cam, 1);
  ctx.fillStyle = '#5a5f6c'; ctx.fillRect(-2400, 1040, 6000, 172);
  line(ctx, -2400, 1040, 3600, 1040, 6, '#e9e4d8'); line(ctx, -2400, 1212, 3600, 1212, 6, '#e9e4d8');
  for (let i = 0; i < 14; i++) { const x = ((i * 220 - t * 120) % 3080 + 3080) % 3080 - 900; rrect(ctx, x, 1118, 110, 14, 7); ctx.fillStyle = '#ffd23a'; ctx.fill(); }
  drawStick(ctx, C(HERO, { x: 540, y: 1012, s: 344, headTilt: Math.sin(lt * 5) * .08,
    face: { eyes: 'wide', look: [Math.sin(lt * 5) * .8, -.3], mouth: lt > e('car') ? 'grin' : 'smile', browUp: 1 },
    arms: lt > e('car') + .2 ? { L: [2.6, .34], R: [2.45, .3] } : { L: [.6, -.5], R: [.55, -.45] } }));
  const kr = easeOut(clamp((lt - e('rover') + .12) / .55)), kd = easeOut(clamp((lt - e('drone') + .1) / .6)), kc = easeOut(clamp((lt - e('car') + .12) / .46));
  // rover bursts through in the near foreground (bigger = closer)
  drawRover(ctx, lerp(-380, 250, kr), 1236, 1.02, t);
  drawDrone(ctx, lerp(1330, 690, kd), lerp(210, 430, kd), 1.30, t);
  drawCar(ctx, lerp(1510, 700, kc), 1094, .70, t, { flip: -1 });
  // motion streaks behind the car and rover when they move fast
  const sp = Math.max(0, 1 - Math.abs(lt - (e('car') + .16)) * 5);
  if (sp > 0) speedLines(ctx, 900, 1094, sp * .55, 260, 9, 'rgba(255,255,255,.55)');
  hud(ctx); drawNum(ctx, 2, 170, 330, 1);
  dustRing(ctx, 300, 1300, clamp((lt - e('rover')) / .6), .25);
} });

// ------------------------------------------------------------------
// 8 — "insaan jaise robots abhi door hain": long-lens compression down
//     the road; slow dolly in, heat haze, then the magnifier circle.
// ------------------------------------------------------------------
SHOTS.push({ start: ST(7), end: ST(8), tr: 'whip', draw(ctx, lt, t) {
  const e = n => EV(n)[0] - ST(7);
  const cam = CAM(lt, [
    [0, { x: 540, y: 950, z: 1.0, r: 0 }],
    [2.16, { x: 540, y: 812, z: 1.5, r: 0 }],
  ], { t, breath: .55 });
  worldBG(ctx, t, cam, { base: 860, skyline: false, sunX: 540, sunY: 800, sunR: 116, sunPow: 1.0, skyTop: '#4aa8ea', skyBot: '#ffe9b8' });
  applyCam(ctx, cam, 1);
  drawRoadVP(ctx, 540, 862, 2100, { half: 660 });
  drawHumanoid(ctx, { x: 540, y: 884, s: 46, t, walk: 1 });
  drawStick(ctx, C(HERO, { x: 205, y: 1200, s: 444, armLen: 1.2, face: { eyes: 'normal', look: [.6, -.3], mouth: 'flat', browOne: 1, blink: BLINK(t) }, arms: { L: [.3, -.1], R: [2.1, .3] } }));
  drawBot(ctx, { x: 880, y: 1200, s: 342, t, flip: -1, mood: 'neutral', look: [.6, -.2], blink: BLINK(t, 1) });
  sweat(ctx, 946, 884 + (lt % 1) * 30, 22, clamp(1 - (lt % 1)));
  // heat shimmer above the tarmac
  ctx.save(); ctx.globalAlpha = .22;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath(); ctx.moveTo(480 + i * 34, 900);
    for (let k = 0; k <= 8; k++) ctx.lineTo(480 + i * 34 + Math.sin(t * 6 + k + i) * 7, 900 + k * 12);
    ctx.strokeStyle = '#fff8dc'; ctx.lineWidth = 3; ctx.stroke();
  }
  ctx.restore();
  const zk = kf(lt, [[e('zoom') - .1, 0], [e('zoom') + .12, 1, backOut]]);
  if (zk > 0) {
    hud(ctx);
    const zx = 540, zy = 470, zr = 222 * zk;
    ctx.save(); circle(ctx, zx, zy, zr); ctx.beginPath(); ctx.arc(zx, zy, zr, 0, TAU); ctx.clip();
    const g = ctx.createLinearGradient(0, zy - 222, 0, zy + 222); g.addColorStop(0, '#4aa8ea'); g.addColorStop(.62, '#ffe9b8'); g.addColorStop(.62, '#8fd67a'); g.addColorStop(1, '#5cb85c');
    ctx.fillStyle = g; ctx.fillRect(zx - 230, zy - 230, 460, 460);
    path(ctx, [[zx - 16, zy + 50], [zx + 16, zy + 50], [zx + 134, zy + 230], [zx - 134, zy + 230]]); ctx.fillStyle = '#5a5f6c'; ctx.fill();
    for (let i = 0; i < 4; i++) { const k = (i / 4 + t * .25) % 1, yy = zy + 62 + k * k * 152; rrect(ctx, zx - 4 - k * 6, yy, 8 + k * 12, 10 + k * 18, 4); ctx.fillStyle = '#ffd23a'; ctx.fill(); }
    drawHumanoid(ctx, { x: zx, y: zy + 200, s: 258 * zk, t, walk: 1, shadow: false });
    ctx.restore();
    circle(ctx, zx, zy, zr); ctx.lineWidth = 17; ctx.strokeStyle = '#fff'; ctx.stroke();
    circle(ctx, zx, zy, zr + 9); ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
    const sx = 540 + (540 - cam.x) * cam.z, sy = 960 + (870 - cam.y) * cam.z;
    ctx.setLineDash([16, 13]); ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(35,25,55,.5)'; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(zx, zy + zr + 9); ctx.stroke(); ctx.setLineDash([]);
  }
  motes(ctx, t, { n: 16, y0: 500, y1: 1150, a: .3, col: 'rgba(255,240,190,.9)' });
} });

// ------------------------------------------------------------------
// 9 — "teesra: qanoon": whip-pan to the gavel, hammer slam with shake
//     and flash, then a pan across to the statute, the date, the flag.
// ------------------------------------------------------------------
SHOTS.push({ start: ST(8), end: ST(9), tr: 'whip', draw(ctx, lt, t) {
  const e = n => EV(n)[0] - ST(8);
  const hit = e('gavel'), gk = clamp((lt - (hit - .28)) / .28);
  const cam = CAM(lt, [
    [0, { x: 480, y: 880, z: 1.02, r: -.04 }],
    [hit - .3, { x: 545, y: 900, z: 1.06, r: -.015 }],
    [hit + .1, { x: 535, y: 905, z: 1.1, r: .01 }],
    [hit + .5, { x: 560, y: 890, z: 1.04, r: 0 }],
    [4.0, { x: 575, y: 880, z: 1.12, r: .008 }],
    [5.1, { x: 560, y: 885, z: 1.16, r: 0 }],
  ], { t, breath: .9 });
  roomBG(ctx, t, cam, { wall: '#eef4ff', wall2: '#d6e4fa', trim: '#aec6ee', floor: '#c79a6b', floor2: '#a3764b' });
  applyCam(ctx, cam, 1);
  // window light bars on the wall
  ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = .18;
  for (let i = 0; i < 4; i++) { ctx.fillStyle = '#ffeec8'; ctx.save(); ctx.translate(-260 + i * 300, 200); ctx.rotate(.16); ctx.fillRect(0, 0, 120, 700); ctx.restore(); }
  ctx.restore();
  const fk = kf(lt, [[e('flag') - .08, 0], [e('flag') + .14, 1, backOut]]);
  if (fk > 0) { ctx.save(); ctx.translate(512, 360); ctx.scale(fk, fk); rrect(ctx, -196, -122, 392, 244, 22); fillStroke(ctx, '#1f4fb5', 7); drawStars(ctx, 0, 0, 80, 12, t, 1.12); ctx.restore(); }
  const ck = kf(lt, [[e('cal2') - .08, 0], [e('cal2') + .14, 1, backOut]]);
  if (ck > 0) {
    ctx.save(); ctx.translate(885, 636); ctx.scale(ck, ck); drawCalendar(ctx, 0, 0, 272, 232, { head: '#e0392f', headText: 'DEC', big: '2027', bigSize: 78 });
    const ring = clamp((lt - e('cal2') - .2) / .35);
    if (ring > 0) { ctx.beginPath(); ctx.ellipse(0, 40, 122, 58, -.05, -Math.PI / 2, -Math.PI / 2 + TAU * ring); ctx.lineWidth = 9; ctx.strokeStyle = '#e0392f'; ctx.lineCap = 'round'; ctx.stroke(); }
    ctx.restore();
  }
  const bk = kf(lt, [[hit - .4, 0], [hit - .16, 1, backOut]]);
  drawBookUp(ctx, 700, 1150, .8 * bk, 'AI\nACT', 'EUROPE');
  const cert = kf(lt, [[e('cert') - .08, 0], [e('cert') + .14, 1, backOut]]);
  drawBot(ctx, { x: 938, y: 1198, s: 302, t, flip: -1, mood: 'happy', look: [.5, -.2], blink: BLINK(t, .7),
    arms: { L: cert > .3 ? { ik: [.26, -.52], bend: -1 } : [.25, -.2], R: [.25, -.2] },
    prop: cert > 0 ? (c, hand) => { c.save(); c.translate(hand.L[0], hand.L[1] - .06); c.scale(-.0019 * cert, .0019 * cert); rrect(c, -44, -62, 88, 110, 10); fillStroke(c, '#fffdf6', 7); text(c, 'AI', 0, -28, 34, '#2a4f9e', null, 0, 'Poppins', 700); drawCheck(c, 0, 20, .5, 1); c.restore(); } : null });
  const ang = lt < hit ? lerp(-.55, 2.36, easeIn(gk)) : lerp(2.36, .9, easeOut(clamp((lt - hit - .35) / .5)));
  const hd = kf(lt, [[hit - .28, [.22, -.95]], [hit, [.3, -.8], easeIn]]);
  if (lt > hit && lt < hit + .5) { const k = (lt - hit) / .5; burst(ctx, 432, 1002, 54 + k * 96, 11, '#ffe14d', 5); dustRing(ctx, 432, 1050, k, .7); }
  drawStick(ctx, C(HERO, { x: 212, y: 1198, s: 434, armLen: 1.3, face: { eyes: 'normal', look: [.8, .3], mouth: lt > hit ? 'grin' : 'flat', browAng: .2, blink: BLINK(t) },
    arms: { L: [.3, -.1], R: { ik: hd, bend: -1 } },
    prop: (c, k, h) => { if (k !== 'R') return; c.save(); c.translate(h[0], h[1]); c.rotate(ang); c.scale(.0012, .0012); gavelShape(c); c.restore(); } }));
  drawDesk(ctx, 432, 1198, 252, 150); drawBlock(ctx, 432, 1048, 1);
  hud(ctx); drawNum(ctx, 3, 170, 330, kf(lt, [[0, 0], [.26, 1, backOut]]));
  rimLight(ctx, 980, 420, 'rgba(220,235,255,.26)', 820);
} });

// ------------------------------------------------------------------
// 10 — "insaan ki nigrani": crane down the 2027 banner into the control
//      room; the human presses the big red button; pull back for the
//      final hero frame.
// ------------------------------------------------------------------
SHOTS.push({ start: ST(9), end: DUR, tr: 'cut', draw(ctx, lt, t) {
  const e = n => EV(n)[0] - ST(9);
  const pr = e('press'), press = kf(lt, [[pr, 0], [pr + .14, 1], [pr + .75, 1], [pr + 1.0, 0]]), fin = e('end');
  const cam = CAM(lt, [
    [0, { x: 540, y: 620, z: 1.4, r: -.03 }],
    [1.1, { x: 545, y: 880, z: 1.06, r: .01 }],
    [3.2, { x: 540, y: 900, z: 1.0, r: 0 }],
    [fin - .45, { x: 540, y: 880, z: 1.06, r: 0 }],
    [fin + .25, { x: 540, y: 940, z: 1.14, r: .006 }],
    [5.35, { x: 540, y: 948, z: 1.26, r: .008 }],
  ], { t, breath: .85 });
  roomBG(ctx, t, cam, { wall: '#dff5f1', wall2: '#c2e8e1', trim: '#8fd0c6', floor: '#7f93aa', floor2: '#5f7289' });
  applyCam(ctx, cam, 1);
  // console glow on the back wall
  ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = .28;
  const gg = ctx.createRadialGradient(540, 980, 40, 540, 980, 620);
  gg.addColorStop(0, 'rgba(110,255,230,.55)'); gg.addColorStop(1, 'rgba(110,255,230,0)');
  ctx.fillStyle = gg; ctx.fillRect(0, 500, 1080, 900); ctx.restore();
  drawBanner(ctx, 540, 300 + kf(lt, [[0, -560], [.36, 0, backOut]]), { small: 'AGLE SAAL', big: '2027' });
  const busy = press < .5, tap = Math.sin(t * 22) * .018;
  drawBot(ctx, { x: 320, y: 1010, s: 402, t, mood: press > .5 ? 'wow' : 'happy', look: busy ? [0, .6] : [.7, 0], blink: BLINK(t, .5), power: busy ? 1 : 0, shadow: false,
    arms: busy ? { L: { ik: [-.17, -.33 + tap], bend: -1 }, R: { ik: [.17, -.33 - tap], bend: 1 } } : { L: [.25, -.2], R: fin > 0 ? [2.5, .3] : [.25, -.2] } });
  drawGear(ctx, 118, 640, 66 * kf(lt, [[e('ai_kaam') - .1, 0], [e('ai_kaam') + .14, 1, backOut]]), lt < pr + .14 ? t * 3 : (lt < pr + .75 ? (pr + .14) * 3 : t * 3 - .61 * 3), '#ffb02e');
  drawBigButton(ctx, 880, 872, 1, press);
  drawStick(ctx, C(HERO, { x: 760, y: 1010, s: 432, armLen: 1.2, headTilt: -.04,
    face: { eyes: 'normal', look: press > .3 ? [.4, .5] : [-.6, .3], mouth: 'smile', eyesL: (lt > fin && lt < fin + .6) ? 'happy' : undefined, blink: BLINK(t) },
    arms: { L: [.3, -.1], R: { ik: [lerp(.3, .256, press), lerp(-.5, -.415, press)], bend: 1 } } }));
  drawConsole(ctx, 540, 1200, 946, 312, t, { flash: kf(lt, [[pr, 0], [pr + .1, 1], [pr + .5, 1], [pr + .9, 0]]) });
  // the claim is printed on the console itself, so it never crosses a face
  ctx.save();
  const lk = kf(lt, [[e('nigrani') - .08, 0], [e('nigrani') + .14, 1, backOut]]);
  if (lk > 0) { ctx.translate(862, 1153); const ls = .9 + .1 * lk; ctx.scale(ls * lk, ls * lk); ctx.translate(-862, -1153); drawPill(ctx, 862, 1153, 'INSAAN KI NIGRANI', { k: 1, col: '#2f63c9', size: 26 }); }
  ctx.restore();
  // a slow volumetric sweep crosses the room after the button lands
  const sw = clamp((lt - pr - .1) / 1.5);
  if (sw > 0 && sw < 1) {
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = Math.sin(sw * Math.PI) * .38;
    ctx.translate(lerp(-320, 1500, sw), 760); ctx.rotate(-.32);
    const lg = ctx.createLinearGradient(-260, 0, 260, 0);
    lg.addColorStop(0, 'rgba(190,255,240,0)'); lg.addColorStop(.5, 'rgba(230,255,248,.85)'); lg.addColorStop(1, 'rgba(190,255,240,0)');
    ctx.fillStyle = lg; ctx.fillRect(-260, -700, 520, 1500); ctx.restore();
  }
  hud(ctx);
  const sa = kf(lt, [[fin, 0], [fin + .15, 1], [fin + .8, 0]]);
  sparkle(ctx, 480, 640, 62 * sa, sa); sparkle(ctx, 640, 556, 46 * sa, sa); sparkle(ctx, 250, 600, 42 * sa, sa);
  rimLight(ctx, 870, 520, 'rgba(190,255,240,.22)', 700);
} });
