// ---------- the cast ----------
const HERO = { cols: PAL.red, hat: 'hair', hairCol: '#3a2a22' };
const C = (base, extra) => Object.assign({}, base, extra);
const handheld = (t, a = 4) => shake(t * .35, a, 1, 2);
const ST = i => SHOT_T[i].s;
const EV = n => (Array.isArray(EVT[n]) ? EVT[n] : [EVT[n]]);
const BLINK = (t, ph = 0) => ((t + ph) % 2.7) < .1 ? 1 : 0;

const SHOTS = [];

// 1 — hook: the signpost, the year, the question
SHOTS.push({ start: ST(0), end: ST(1), tr: 'whip', draw(ctx, lt, t) {
  const e = n => EV(n)[0] - ST(0);
  const hh = handheld(t, 3);
  const cam = { x: 540 + hh[0], y: 900 + hh[1] - lt * 6, z: 1.0 + lt * .05, r: Math.sin(t * .5) * .006 };
  worldBG(ctx, t, cam, { sunX: 940, sunY: 300, sunR: 62, sunPow: .8 });
  applyCam(ctx, cam, 1);
  const drop = kf(lt, [[0, -640], [.36, 0, backOut]]);
  drawSignpost(ctx, 600, 1165 + drop, t, lt);
  const ask = kf(lt, [[e('q_marks') - .12, 0], [e('q_marks') + .12, 1]]);
  drawStick(ctx, C(HERO, { x: 235, y: 1175, s: 430, armLen: 1.25, headTilt: -.06,
    face: { eyes: 'normal', look: [.7, -.55], mouth: ask > .5 ? 'o' : 'flat', browUp: ask, blink: BLINK(t) },
    arms: { L: [.3, -.1], R: { ik: [lerp(.3, .13, ask), lerp(-.42, -.86, ask)], bend: -1 } } }));
  const h0 = e('ai_se') - .05, hop = (lt > h0 && lt < h0 + .45) ? Math.sin((lt - h0) / .45 * Math.PI) : 0;
  drawBot(ctx, { x: 885, y: 1175 - hop * 70, s: 310, t, flip: -1, mood: 'happy', look: [.6, -.5], power: 1, shadowScale: 1 - hop * .25,
    arms: { L: [.25, -.2], R: [2.55 + Math.sin(t * 9) * .25, .3] } });
  [[330, 700, 0], [195, 650, 1], [285, 600, 2]].forEach(([qx, qy, i]) => {
    const a = kf(lt, [[e('q_marks') + i * .12, 0], [e('q_marks') + .16 + i * .12, 1, backOut]]);
    drawQ(ctx, qx, qy - (lt - e('q_marks')) * 24, .78 + i * .1, a, ['#ff5a4d', '#ffb02e', '#8d5cf0'][i], Math.sin(t * 3 + i) * .12);
  });
} });

// 2 — "AI sirf jawab nahi dega": a question, an answer
SHOTS.push({ start: ST(1), end: ST(2), tr: 'cut', draw(ctx, lt, t) {
  const e = n => EV(n)[0] - ST(1);
  const hh = handheld(t, 3);
  const cam = { x: 540 + hh[0], y: 890 + hh[1], z: 1.02 + lt * .03, r: 0 };
  roomBG(ctx, t, cam, {});
  applyCam(ctx, cam, 1);
  drawPlant(ctx, 965, 1192, .9);
  const ask = kf(lt, [[e('ask') - .06, 0], [e('ask') + .14, 1, backOut]]);
  const ans = kf(lt, [[e('answer') - .06, 0], [e('answer') + .14, 1, backOut]]);
  drawStick(ctx, C(HERO, { x: 300, y: 1190, s: 440, face: { eyes: 'normal', look: [.8, -.1], mouth: lt > e('answer_ok') ? 'smile' : 'flat', blink: BLINK(t), browUp: ask > .5 && ans < .5 ? 1 : 0 },
    arms: { L: [.3, -.1], R: { ik: [.34, -.52], bend: -1 } },
    prop: (c, k, h) => { if (k !== 'R') return; c.save(); c.translate(h[0], h[1]); c.rotate(.18); c.scale(.0017, .0017); rrect(c, -30, -84, 60, 100, 12); fillStroke(c, '#2b2f3a', 9); rrect(c, -21, -72, 42, 74, 5); fillStroke(c, '#8fd8ff', 0); c.restore(); } }));
  drawBot(ctx, { x: 780, y: 1190, s: 400, t, flip: -1, mood: 'happy', look: [.7, 0], blink: BLINK(t, 1),
    arms: ans > .5 ? { L: [1.15 + Math.sin(t * 7) * .12, -1.7], R: [.25, -.2] } : { L: [.25, -.2], R: [.25, -.2] } });
  if (ask > 0) { ctx.save(); ctx.translate(300, 575); ctx.scale(ask, ask); bubblePath(ctx, 200, 150, 10); fillStroke(ctx, '#ffffff', 6); text(ctx, '?', 0, 4, 100, '#2f8cff', null, 0, 'Poppins', 700); ctx.restore(); }
  if (ans > 0) {
    ctx.save(); ctx.translate(760, 560); ctx.scale(ans, ans); bubblePath(ctx, 350, 230, -40); fillStroke(ctx, '#f0fff9', 6);
    EV('answer_lines').forEach((x, i) => { const k = clamp((lt - (x - ST(1))) / .1); if (k > 0) { rrect(ctx, -140, -78 + i * 48, (i === 2 ? 150 : 270) * k, 24, 12); ctx.fillStyle = ['#18b7a6', '#8d5cf0', '#ff8a3d'][i]; ctx.fill(); } });
    drawCheck(ctx, 96, 44, .8, kf(lt, [[e('answer_ok') - .03, 0], [e('answer_ok') + .14, 1, backOut]]));
    ctx.restore();
  }
  hud(ctx); drawNum(ctx, 1, 170, 330, kf(lt, [[0, 0], [.26, 1, backOut]]));
} });

// 3 — "khud kaam bhi karega": the bot at the laptop, tasks ticked off
SHOTS.push({ start: ST(2), end: ST(3), tr: 'whip', draw(ctx, lt, t) {
  const e = n => EV(n)[0] - ST(2);
  const hh = handheld(t, 3);
  const cam = { x: 575 + hh[0], y: 870 + hh[1], z: 1.1 + lt * .04, r: 0 };
  roomBG(ctx, t, cam, {});
  applyCam(ctx, cam, 1);
  const ticks = EV('ticks').map(x => kf(lt, [[x - ST(2) - .03, 0], [x - ST(2) + .12, 1, backOut]]));
  drawChecklist(ctx, 860, 540, 300, 390, { ticks });
  drawStick(ctx, C(HERO, { x: 185, y: 1195, s: 390, face: { eyes: 'wide', look: [.8, -.2], mouth: 'o', browUp: 1 },
    arms: { L: [.3, -.1], R: { ik: [.22, -.5], bend: -1 } },
    prop: (c, k, h) => { if (k !== 'R') return; c.save(); c.translate(h[0], h[1]); c.scale(.0018, .0018); rrect(c, -22, -58, 44, 58, 8); fillStroke(c, '#fffdf6', 7); c.fillStyle = '#6b3f2e'; c.fillRect(-17, -50, 34, 10); c.restore(); } }));
  drawBot(ctx, { x: 585, y: 1195 + Math.sin(t * 30) * 3, s: 560, t, mood: 'happy', look: [0, .5], blink: BLINK(t, .4), power: 1, shadow: false });
  drawDesk(ctx, 585, 1195, 700, 175);
  drawLaptop(ctx, 585, 1020, .85, { t });
  for (let i = 0; i < 6; i++) { const ph = (t * 2.2 + i * .37) % 1; ctx.save(); ctx.globalAlpha = (1 - ph) * .9; rrect(ctx, 495 + i * 36 - 9, 955 - ph * 70 - 9, 18, 18, 5); fillStroke(ctx, ['#63f5d8', '#ffd23a', '#ff7ab6'][i % 3], 3); ctx.restore(); }
  EV('ticks').forEach((x, i) => { const k = clamp((lt - (x - ST(2))) / .7); if (k > 0 && k < 1) drawPlane(ctx, lerp(465, 110 + i * 30, k), lerp(900, 470 - i * 40, k) - Math.sin(k * Math.PI) * 50, .95, -.95 + k * .4); });
  hud(ctx); drawNum(ctx, 1, 170, 330, 1);
} });

// 4 — "lekin Gartner ke mutabiq, 2027 tak": the project board and the deadline
SHOTS.push({ start: ST(3), end: ST(4), tr: 'cut', draw(ctx, lt, t) {
  const e = n => EV(n)[0] - ST(3);
  const hh = handheld(t, 3);
  const cam = { x: 540 + hh[0], y: 860 + hh[1], z: 1.0 + lt * .03, r: 0 };
  roomBG(ctx, t, cam, { wall: '#eef4ff', wall2: '#d8e6fb', trim: '#b4c9ee', floor: '#c79a6b', floor2: '#a3764b' });
  applyCam(ctx, cam, 1);
  drawBoard(ctx, 540, 615, 840, 590, { cols: ['IDEAS', 'RUNNING', 'DONE'] });
  const ck = kf(lt, [[e('cal') - .08, 0], [e('cal') + .14, 1, backOut]]);
  if (ck > 0) {
    ctx.save(); ctx.translate(560, 1050); ctx.scale(ck, ck); drawCalendar(ctx, 0, 0, 290, 230, { head: '#e0392f', headText: 'DEC', big: '2027', bigSize: 80 });
    const ring = clamp((lt - e('cal') - .15) / .35);
    if (ring > 0) { ctx.beginPath(); ctx.ellipse(0, 38, 128, 62, -.05, -Math.PI / 2, -Math.PI / 2 + TAU * ring); ctx.lineWidth = 9; ctx.strokeStyle = '#e0392f'; ctx.lineCap = 'round'; ctx.stroke(); }
    ctx.restore();
  }
  drawStick(ctx, C(HERO, { x: 185, y: 1195, s: 420, face: { eyes: 'normal', look: [.7, -.5], mouth: 'flat', browAng: .15, blink: BLINK(t) }, arms: { L: [.3, -.1], R: [2.25, .25] } }));
  drawBot(ctx, { x: 900, y: 1195, s: 330, t, flip: -1, mood: 'neutral', look: [.6, -.5], blink: BLINK(t, 1.2) });
  hud(ctx); drawPill(ctx, 540, 245, 'GARTNER KA ANDAZA', { k: kf(lt, [[e('gartner') - .08, 0], [e('gartner') + .12, 1, backOut]]), col: '#2a1250', size: 38 });
} });

// 5 — "40% se zyada agent projects band ho sakte hain": ten agents, four switch off
SHOTS.push({ start: ST(4), end: ST(5), tr: 'cut', draw(ctx, lt, t) {
  const e = n => EV(n)[0] - ST(4);
  const hh = handheld(t, 3);
  const offs = EV('off').map(x => x - ST(4));
  const sh = offs.reduce((m, x) => Math.max(m, lt > x ? Math.max(0, 1 - (lt - x) * 5) : 0), 0), hk = shake(t * 3, 14 * sh, 3);
  const cam = { x: 540 + hh[0] + hk[0], y: 880 + hh[1] + hk[1], z: 1.0 + lt * .03, r: 0 };
  applyCam(ctx, cam, .1); drawSky(ctx, '#7a6bf2', '#d6d0ff', -400, 1300);
  applyCam(ctx, cam, 1);
  ctx.fillStyle = '#efeaff'; ctx.fillRect(-2000, 1300, 5080, 3000); ctx.fillStyle = 'rgba(60,40,140,.14)'; ctx.fillRect(-2000, 1300, 5080, 12);
  ctx.strokeStyle = 'rgba(90,70,160,.10)'; ctx.lineWidth = 3;
  for (let i = -7; i <= 7; i++) { ctx.beginPath(); ctx.moveTo(540 + i * 60, 1300); ctx.lineTo(540 + i * 300, 2700); ctx.stroke(); }
  for (let j = 1; j < 6; j++) { const yy = 1300 + j * j * 22; ctx.beginPath(); ctx.moveTo(-2000, yy); ctx.lineTo(3080, yy); ctx.stroke(); }
  const offAt = { 0: offs[0], 3: offs[1], 6: offs[2], 8: offs[3] }, fl = e('flick'), tag = ['#2f8cff', '#18b7a6', '#ff8a3d', '#8d5cf0', '#ff3d6e'];
  for (let i = 0; i < 10; i++) {
    const col = i % 5, row = Math.floor(i / 5), x = 170 + col * 185, y = 930 + row * 250;
    const to = offAt[i], isOff = to != null && lt >= to, k = to != null ? clamp((lt - to) / .22) : 0;
    const flick = i === 4 && lt > fl && Math.sin(lt * 46) > 0;
    ctx.fillStyle = 'rgba(40,20,60,.18)'; rrect(ctx, x - 80 + 6, y - 206 + 8, 160, 216, 18); ctx.fill();
    rrect(ctx, x - 80, y - 206, 160, 216, 18); fillStroke(ctx, isOff ? '#d9d5e6' : '#ffffff', 6);
    rrect(ctx, x - 62, y - 34, 124, 30, 9); fillStroke(ctx, isOff ? '#b9b4c9' : tag[col], 4);
    text(ctx, 'P' + (i + 1), x, y - 18, 20, '#fff', null, 0, 'Poppins', 700);
    drawBot(ctx, { x, y: y - 44, s: 150, t, ph: i * 1.3, mood: (isOff || flick) ? 'off' : 'happy', lean: isOff ? .2 * k : 0, squash: isOff ? 1 - .07 * k : 1, power: isOff ? 0 : 1, shadow: false, blink: BLINK(t, i * .3) });
    if (k > 0) { drawCross(ctx, x + 52, y - 176, .62, backOut(k)); if (k < 1) puff(ctx, x, y - 110, 50 + k * 40, t, '#e9e6f5', 3 + i, 1 - k); }
  }
  const cu = clamp((lt - e('count')) / .55), val = Math.round(40 * easeOut(cu));
  const pop = kf(lt, [[e('count') - .05, 0], [e('count') + .12, 1, backOut]]);
  hud(ctx);
  if (pop > 0) {
    const bump = 1 + .12 * Math.max(0, 1 - Math.abs(cu - 1) * 6);
    ctx.save(); ctx.translate(540, 455); ctx.scale(pop * bump, pop * bump);
    text(ctx, val + '%', -34, 0, 210, '#fff', INK, 22, 'Poppins', 700);
    const pk = kf(lt, [[e('plus') - .05, 0], [e('plus') + .12, 1, backOut]]);
    if (pk > 0) text(ctx, '+', 248, -52, 150 * pk, '#ffd23a', INK, 18, 'Poppins', 700);
    ctx.restore();
  }
  drawPill(ctx, 540, 625, 'GARTNER · 2027 TAK', { k: pop, col: '#2a1250', size: 36 });
} });

// 6 — "doosra badlaav: AI screen se bahar": the bot leaves the phone
SHOTS.push({ start: ST(5), end: ST(6), tr: 'whip', draw(ctx, lt, t) {
  const e = n => EV(n)[0] - ST(5);
  const hh = handheld(t, 3);
  const out = e('bot_out'), j = clamp((lt - out) / .5);
  const land = lt > out + .5 ? kf(lt, [[out + .5, .8], [out + .72, 1, backOut]]) : 1;
  const cam = { x: 540 + hh[0], y: 900 + hh[1], z: 1.0 + lt * .03, r: 0 };
  worldBG(ctx, t, cam, { sunX: 150, sunY: 300, sunR: 60, sunPow: .7, base: 1020 });
  applyCam(ctx, cam, 1);
  const wob = j > 0 ? Math.sin((lt - out) * 30) * Math.exp(-(lt - out) * 5) * .06 : 0;
  ctx.save(); ctx.translate(540, 1165); ctx.rotate(wob);
  drawPhone(ctx, 0, -375, 430, 730, {});
  if (j <= 0) {
    ctx.save(); rrect(ctx, -197, -722, 394, 694, 32); ctx.clip();
    drawBot(ctx, { x: 0, y: -135, s: 330, t, mood: 'happy', look: [0, 0], shadow: false, arms: { L: [.25, -.2], R: [2.6 + Math.sin(t * 9) * .25, .3] } });
    ctx.restore();
  }
  const fl = j > 0 ? Math.max(0, 1 - (lt - out) / .3) : 0;
  if (fl > 0) { rrect(ctx, -197, -722, 394, 694, 32); ctx.fillStyle = `rgba(255,255,255,${fl * .9})`; ctx.fill(); }
  ctx.restore();
  if (j > 0 && j < 1) burst(ctx, 655, 855, 100 * (.5 + j), 12, '#ffe14d', 5);
  if (j > 0) drawBot(ctx, { x: lerp(540, 810, ease(j)), y: lerp(1030, 1200, j) - Math.sin(j * Math.PI) * 260, s: 330, t, mood: 'wow', squash: land, shadow: j >= 1, arms: { L: [2.5, .3], R: [2.5, .3] } });
  const sur = j > 0;
  drawStick(ctx, C(HERO, { x: 200 - (sur ? 30 : 0), y: 1200 - (j > 0 && j < 1 ? Math.sin(j * Math.PI) * 50 : 0), s: 430,
    face: sur ? { eyes: 'wide', mouth: 'o', browUp: 1, look: [.8, -.2] } : { eyes: 'normal', look: [.8, -.3], mouth: 'smile', blink: BLINK(t) },
    arms: sur ? POSE.handsUp.arms : { L: [.3, -.1], R: [.9, -2.1] } }));
  hud(ctx); drawNum(ctx, 2, 170, 330, kf(lt, [[0, 0], [.26, 1, backOut]]));
} });

// 7 — "robots, drones aur gaariyan": the street fills up
SHOTS.push({ start: ST(6), end: ST(7), tr: 'cut', draw(ctx, lt, t) {
  const e = n => EV(n)[0] - ST(6);
  const hh = handheld(t, 3);
  const cam = { x: 540 + hh[0], y: 900 + hh[1], z: 1.0 + lt * .03, r: 0 };
  worldBG(ctx, t, cam, { base: 900, sunX: 930, sunY: 280, sunR: 60, sunPow: .7 });
  applyCam(ctx, cam, 1);
  ctx.fillStyle = '#5a5f6c'; ctx.fillRect(-2000, 1040, 5080, 172);
  line(ctx, -2000, 1040, 3080, 1040, 6, '#e9e4d8'); line(ctx, -2000, 1212, 3080, 1212, 6, '#e9e4d8');
  for (let i = 0; i < 12; i++) { const x = ((i * 220 - t * 120) % 2640 + 2640) % 2640 - 700; rrect(ctx, x, 1118, 110, 14, 7); ctx.fillStyle = '#ffd23a'; ctx.fill(); }
  drawStick(ctx, C(HERO, { x: 540, y: 1012, s: 340, headTilt: Math.sin(lt * 5) * .08,
    face: { eyes: 'wide', look: [Math.sin(lt * 5) * .8, -.3], mouth: 'grin', browUp: 1 },
    arms: lt > e('car') + .25 ? POSE.handsUp.arms : { L: [.5, -.4], R: [.5, -.4] } }));
  const kr = easeOut(clamp((lt - e('rover') + .1) / .6)), kd = easeOut(clamp((lt - e('drone') + .1) / .6)), kc = easeOut(clamp((lt - e('car') + .1) / .5));
  drawRover(ctx, lerp(-190, 250, kr), 1172, .95, t);
  drawDrone(ctx, lerp(1260, 770, kd), lerp(240, 470, kd), .95, t);
  drawCar(ctx, lerp(1330, 800, kc), 1178, .8, t, { flip: -1 });
  hud(ctx); drawNum(ctx, 2, 170, 330, 1);
} });

// 8 — "insaan jaise robots abhi door hain": a long road, a tiny figure
SHOTS.push({ start: ST(7), end: ST(8), tr: 'whip', draw(ctx, lt, t) {
  const e = n => EV(n)[0] - ST(7);
  const hh = handheld(t, 3);
  const cam = { x: 540 + hh[0], y: 940 + hh[1], z: 1.0 + lt * .03, r: 0 };
  worldBG(ctx, t, cam, { base: 860, skyline: false, sunX: 540, sunY: 800, sunR: 110, sunPow: 1.0, skyTop: '#58b4ee', skyBot: '#fdebc4' });
  applyCam(ctx, cam, 1);
  drawRoadVP(ctx, 540, 862, 2100, { half: 660 });
  drawHumanoid(ctx, { x: 540, y: 884, s: 46, t, walk: 1 });
  drawStick(ctx, C(HERO, { x: 215, y: 1195, s: 440, armLen: 1.2, face: { eyes: 'normal', look: [.6, -.3], mouth: 'flat', browOne: 1, blink: BLINK(t) }, arms: { L: [.3, -.1], R: [2.1, .3] } }));
  drawBot(ctx, { x: 870, y: 1195, s: 340, t, flip: -1, mood: 'neutral', look: [.6, -.2], blink: BLINK(t, 1) });
  sweat(ctx, 935, 880 + (lt % 1) * 30, 22, clamp(1 - (lt % 1)));
  const zk = kf(lt, [[e('zoom') - .08, 0], [e('zoom') + .14, 1, backOut]]);
  if (zk > 0) {
    hud(ctx);
    const zx = 540, zy = 480, zr = 215 * zk;
    ctx.save(); circle(ctx, zx, zy, zr); ctx.clip();
    const g = ctx.createLinearGradient(0, zy - 215, 0, zy + 215); g.addColorStop(0, '#58b4ee'); g.addColorStop(.62, '#fdebc4'); g.addColorStop(.62, '#8fd67a'); g.addColorStop(1, '#5cb85c');
    ctx.fillStyle = g; ctx.fillRect(zx - 220, zy - 220, 440, 440);
    path(ctx, [[zx - 16, zy + 48], [zx + 16, zy + 48], [zx + 130, zy + 220], [zx - 130, zy + 220]]); ctx.fillStyle = '#5a5f6c'; ctx.fill();
    for (let i = 0; i < 4; i++) { const k = (i / 4 + t * .25) % 1, yy = zy + 60 + k * k * 150; rrect(ctx, zx - 4 - k * 6, yy, 8 + k * 12, 10 + k * 18, 4); ctx.fillStyle = '#ffd23a'; ctx.fill(); }
    drawHumanoid(ctx, { x: zx, y: zy + 196, s: 250 * zk, t, walk: 1, shadow: false });
    ctx.restore();
    circle(ctx, zx, zy, zr); ctx.lineWidth = 16; ctx.strokeStyle = '#fff'; ctx.stroke();
    circle(ctx, zx, zy, zr + 8); ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
    const sx = 540 + (540 - cam.x) * cam.z, sy = 960 + (872 - cam.y) * cam.z;
    ctx.setLineDash([16, 13]); ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(35,25,55,.5)'; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(zx, zy + zr + 8); ctx.stroke(); ctx.setLineDash([]);
  }
} });

// 9 — "teesra: qanoon": the gavel, the date, the rules
SHOTS.push({ start: ST(8), end: ST(9), tr: 'whip', draw(ctx, lt, t) {
  const e = n => EV(n)[0] - ST(8);
  const hit = e('gavel'), gk = clamp((lt - (hit - .28)) / .28);
  const sh = lt > hit ? Math.max(0, 1 - (lt - hit) * 4.5) : 0, hk = shake(t * 3, 24 * sh, 3);
  const hh = handheld(t, 3);
  const cam = { x: 540 + hh[0] + hk[0], y: 900 + hh[1] + hk[1], z: 1.0 + lt * .022, r: 0 };
  roomBG(ctx, t, cam, { wall: '#eef4ff', wall2: '#d6e4fa', trim: '#aec6ee', floor: '#c79a6b', floor2: '#a3764b' });
  applyCam(ctx, cam, 1);
  const fk = kf(lt, [[e('flag') - .08, 0], [e('flag') + .14, 1, backOut]]);
  if (fk > 0) { ctx.save(); ctx.translate(440, 385); ctx.scale(fk, fk); rrect(ctx, -200, -125, 400, 250, 22); fillStroke(ctx, '#1f4fb5', 7); drawStars(ctx, 0, 0, 82, 12, t, 1.15); ctx.restore(); }
  const ck = kf(lt, [[e('cal2') - .08, 0], [e('cal2') + .14, 1, backOut]]);
  if (ck > 0) {
    ctx.save(); ctx.translate(885, 640); ctx.scale(ck, ck); drawCalendar(ctx, 0, 0, 270, 230, { head: '#e0392f', headText: 'DEC', big: '2027', bigSize: 76 });
    const ring = clamp((lt - e('cal2') - .2) / .35);
    if (ring > 0) { ctx.beginPath(); ctx.ellipse(0, 38, 120, 58, -.05, -Math.PI / 2, -Math.PI / 2 + TAU * ring); ctx.lineWidth = 9; ctx.strokeStyle = '#e0392f'; ctx.lineCap = 'round'; ctx.stroke(); }
    ctx.restore();
  }
  const bk = kf(lt, [[hit - .4, 0], [hit - .16, 1, backOut]]);
  drawBookUp(ctx, 700, 1150, .8 * bk, 'AI\nACT', 'EUROPE');
  const cert = kf(lt, [[e('cert') - .08, 0], [e('cert') + .14, 1, backOut]]);
  drawBot(ctx, { x: 935, y: 1195, s: 300, t, flip: -1, mood: 'happy', look: [.5, -.2], blink: BLINK(t, .7),
    arms: { L: cert > .3 ? { ik: [.26, -.52], bend: -1 } : [.25, -.2], R: [.25, -.2] },
    prop: cert > 0 ? (c, hand) => { c.save(); c.translate(hand.L[0], hand.L[1] - .06); c.scale(-.0019 * cert, .0019 * cert); rrect(c, -44, -62, 88, 110, 10); fillStroke(c, '#fffdf6', 7); text(c, 'AI', 0, -28, 34, '#2a4f9e', null, 0, 'Poppins', 700); drawCheck(c, 0, 20, .5, 1); c.restore(); } : null });
  const ang = lt < hit ? lerp(-.55, 2.36, easeIn(gk)) : lerp(2.36, .9, easeOut(clamp((lt - hit - .35) / .5)));
  const hd = kf(lt, [[hit - .28, [.22, -.95]], [hit, [.3, -.8], easeIn]]);
  if (lt > hit && lt < hit + .45) { const k = (lt - hit) / .45; burst(ctx, 430, 1000, 50 + k * 80, 10, '#ffe14d', 5); }
  drawStick(ctx, C(HERO, { x: 215, y: 1195, s: 430, armLen: 1.3, face: { eyes: 'normal', look: [.8, .3], mouth: lt > hit ? 'grin' : 'flat', browAng: .2, blink: BLINK(t) },
    arms: { L: [.3, -.1], R: { ik: hd, bend: -1 } },
    prop: (c, k, h) => { if (k !== 'R') return; c.save(); c.translate(h[0], h[1]); c.rotate(ang); c.scale(.0012, .0012); gavelShape(c); c.restore(); } }));
  drawDesk(ctx, 430, 1195, 250, 150); drawBlock(ctx, 430, 1045, 1);
  hud(ctx); drawNum(ctx, 3, 170, 330, kf(lt, [[0, 0], [.26, 1, backOut]]));
} });

// 10 — "yani agle saal ... par insaan ki nigrani zaroori": the human stays in charge
SHOTS.push({ start: ST(9), end: DUR, tr: 'cut', draw(ctx, lt, t) {
  const e = n => EV(n)[0] - ST(9);
  const hh = handheld(t, 3);
  const pr = e('press'), press = kf(lt, [[pr, 0], [pr + .14, 1], [pr + .75, 1], [pr + 1.0, 0]]), fin = e('end');
  const cam = { x: 540 + hh[0], y: 880 + hh[1], z: 1.0 + lt * .02, r: 0 };
  roomBG(ctx, t, cam, { wall: '#dff5f1', wall2: '#c2e8e1', trim: '#8fd0c6', floor: '#7f93aa', floor2: '#5f7289' });
  applyCam(ctx, cam, 1);
  drawBanner(ctx, 540, 300 + kf(lt, [[0, -560], [.36, 0, backOut]]), { small: 'AGLE SAAL', big: '2027' });
  const busy = press < .5, tap = Math.sin(t * 22) * .018;
  drawBot(ctx, { x: 320, y: 1010, s: 400, t, mood: press > .5 ? 'wow' : 'happy', look: busy ? [0, .6] : [.7, 0], blink: BLINK(t, .5), power: busy ? 1 : 0, shadow: false,
    arms: busy ? { L: { ik: [-.17, -.33 + tap], bend: -1 }, R: { ik: [.17, -.33 - tap], bend: 1 } } : { L: [.25, -.2], R: fin > 0 ? [2.5, .3] : [.25, -.2] } });
  drawGear(ctx, 118, 640, 66 * kf(lt, [[e('ai_kaam') - .1, 0], [e('ai_kaam') + .14, 1, backOut]]), lt < pr + .14 ? t * 3 : (lt < pr + .75 ? (pr + .14) * 3 : t * 3 - .61 * 3), '#ffb02e');
  drawBigButton(ctx, 880, 872, 1, press);
  drawStick(ctx, C(HERO, { x: 760, y: 1010, s: 430, armLen: 1.2, hat: 'cap', hatCol: '#2f63c9',
    face: { eyes: 'normal', look: press > .3 ? [.4, .5] : [-.6, .3], mouth: 'smile', eyesL: (lt > fin && lt < fin + .6) ? 'happy' : undefined, blink: BLINK(t) },
    arms: { L: [.3, -.1], R: { ik: [lerp(.3, .256, press), lerp(-.5, -.415, press)], bend: 1 } } }));
  drawConsole(ctx, 540, 1200, 940, 310, t, { flash: kf(lt, [[pr, 0], [pr + .1, 1], [pr + .5, 1], [pr + .9, 0]]) });
  hud(ctx);
  drawPill(ctx, 745, 505, 'INSAAN KI NIGRANI', { k: kf(lt, [[e('nigrani') - .08, 0], [e('nigrani') + .14, 1, backOut]]), col: '#2f63c9', size: 36 });
  const sa = kf(lt, [[fin, 0], [fin + .15, 1], [fin + .8, 0]]);
  sparkle(ctx, 480, 640, 60 * sa, sa); sparkle(ctx, 640, 560, 44 * sa, sa); sparkle(ctx, 250, 600, 40 * sa, sa);
} });
