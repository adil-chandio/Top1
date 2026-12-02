// ---------- the cast ----------
const HERO = { cols: ['#2a3346', '#2a3346'], hat: 'hair', hairCol: '#20242e' };   // the guy listening
const ADV = { cols: ['#3a2f3f', '#3a2f3f'], hat: 'hair', hairCol: '#1a1620' };    // the guy advising
const C = (base, extra) => Object.assign({}, base, extra);
const ST = i => SHOT_T[i].s;
const EVa = n => (Array.isArray(EVT[n]) ? EVT[n] : [EVT[n]]);
const BLINK = (t, ph = 0) => ((t + ph) % 2.9) < .1 ? 1 : 0;
const e0 = n => EVT[n];

const SHOTS = [];

// =================================================================
// 1 — HOOK: he is lit from one side in the dark, a bubble lights up
//     above him and says the thing everyone says.
// =================================================================
SHOTS.push({ start: ST(0), end: ST(1), tr: 'cut', draw(ctx, lt, t) {
  const cam = CAM(lt, [
    [0, { x: 540, y: 980, z: 1.02, r: 0 }],
    [.8, { x: 540, y: 1000, z: 1.12, r: -.004 }],
  ], { t, breath: .8 });
  stage(ctx, t, cam, { floorY: 1350 });
  applyCam(ctx, cam, 1);
  windowLight(ctx, 250, 600, 330, 560, t, { sky1: '#24406b', sky2: '#0d1a2e' });
  ceilingLamps(ctx, t, { xs: [760, 1010], drop: 150, jitter: 30 });
  lightPool(ctx, 430, 1350, 430, 92, .34);
  // he stands left of centre and looks up at the words coming at him
  drawStick(ctx, C(HERO, { x: 360, y: 1330, s: 750, lean: .03, now: t,
    life: { hit: e0('humble'), hitAmt: .8, breathHz: 1.4, phase: .3, wind: .07 },
    face: { eyes: 'normal', look: [.55, -.55], mouth: 'flat', blink: BLINK(t) },
    arms: { L: [.2, -.4], R: [.16, -.34] } }));
  // the bubbles stack down the right edge, clear of his face
  const k = kf(lt, [[.12, 0], [.4, 1, backOut]]);
  bubble(ctx, 790, 300, 540, 184, 'Be humble.', { pop: k, fs: 64, seed: 4, rot: -.03, tailW: 22, tailH: 34 });
  const k2 = kf(lt, [[.42, 0], [.68, 1, backOut]]);
  bubble(ctx, 800, 552, 520, 172, "Don't show off.", { pop: k2, fs: 50, seed: 9, rot: .022, tailW: 20, tailH: 30 });
  // a ghost of the same advice, already fading
  const g = kf(lt, [[.5, 0], [.8, .30]]);
  bubble(ctx, 806, 784, 500, 158, 'Be humble.', { pop: g, fs: 38, seed: 12, rot: -.05, col: 'rgba(255,196,107,.45)', stroke: 'rgba(255,196,107,.26)' });
  foreground(ctx, t, { seed: 61 });
  hud(ctx);
}});

// =================================================================
// 2 — "THEY'LL TELL YOU" — the advice giver leans in, close, lit warm.
//     He is sincere. That is the trick.
// =================================================================
SHOTS.push({ start: ST(1), end: ST(2), tr: 'push', draw(ctx, lt, t) {
  const cam = CAM(lt, [
    [0, { x: 540, y: 1000, z: 1.06, r: 0 }],
    [1.4, { x: 560, y: 1030, z: 1.18, r: .008 }],
    [3.4, { x: 548, y: 1060, z: 1.26, r: .004 }],
  ], { t, breath: .7 });
  stage(ctx, t, cam, { floorY: 1375, glowCol: 'rgba(255,180,110,.22)', gx: 760, gy: 420, gr: 640 });
  ceilingLamps(ctx, t, { xs: [180, 900], drop: 120, jitter: 26, shade: '#221a24', glow: 'rgba(255,200,140,.5)' });
  applyCam(ctx, cam, 1);
  lightPool(ctx, 430, 1375, 470, 100, .30, '255,190,120');
  const say = kf(lt, [[0, 0], [.2, 1]]);
  drawStick(ctx, C(ADV, { x: 420, y: 1350, s: 880, now: t,
    life: { recoil: e0('dont') - .1, breathHz: 1.2, phase: 1.1, wind: .05 },
    face: { eyes: 'half', look: [.35, -.1], mouth: say > .5 ? 'flat' : 'smile', browUp: .25, blink: BLINK(t, .6) },
    arms: { L: [.5, -.55], R: { ik: [.34, -.72], bend: -1 } },
    headTilt: -.04 }));
  // his words, stacked, and each one is a little closer to the lens
  const w1 = kf(lt, [[e0('humble') - ST(1) - .1, 0], [e0('humble') - ST(1) + .1, 1, backOut]]);
  bubble(ctx, 830, 372, 430, 152, 'be humble', { pop: w1, fs: 48, rot: -.04, seed: 2, tailW: 20, tailH: 30, tail: [-70, 0] });
  const w2 = kf(lt, [[e0('dont') - ST(1) - .1, 0], [e0('dont') - ST(1) + .1, 1, backOut]]);
  bubble(ctx, 800, 176, 490, 146, "don't show off", { pop: w2, fs: 42, rot: .03, seed: 6, tailW: 18, tailH: 26, tail: [-56, 0] });
  foreground(ctx, t, { seed: 61 });
  hud(ctx);
}});

// =================================================================
// 3 — THE FEED. He is inside a phone, scrolling. Every card is a
//     meal, an outfit, a moment - and the real person is not in them.
// =================================================================
SHOTS.push({ start: ST(2), end: ST(3), tr: 'whip', draw(ctx, lt, t) {
  const cam = CAM(lt, [
    [0, { x: 540, y: 940, z: 1.00, r: -.010 }],
    [3.0, { x: 540, y: 880, z: 1.06, r: .006 }],
    [6.0, { x: 548, y: 960, z: 1.11, r: -.004 }],
  ], { t, breath: .9 });
  stage(ctx, t, cam, { floorY: 1570, glowCol: 'rgba(120,190,255,.26)', gx: 540, gy: 520, gr: 780 });
  applyCam(ctx, cam, 1);
  // he stands behind the giant screen, half hidden by it
  drawStick(ctx, C(HERO, { x: 205, y: 1900, s: 1240, sil: '#04060b', shadow: false, now: t,
    life: { land: e0('meal'), landAmt: .7, breathHz: 1.7, phase: 2.2, wind: .04 },
    face: {}, arms: { L: [.30, -.26], R: [.36, -.30] } }));
  // the phone, huge, filling the frame; screen is a real scrolling feed
  phoneShell(ctx, 540, 830, 700, 1520, { screen1: '#132a45', screen2: '#060d18' });

  ctx.save();
  rrect(ctx, 540 - 336, 830 - 756, 672, 1512, 40); ctx.clip();

  // the cards: 3 events, spaced so all three are visible at once, with a slow
  // scroll that keeps moving between beats
  const CARD_H = 300, GAP = 26;
  const baseY = 470;
  const nudge = kf(lt, [[0, 0], [1.6, 0], [2.2, -1], [4.0, -1], [4.6, -2], [6.0, -2]]);
  const kinds = ['meal', 'outfit', 'moment', 'meal', 'outfit'];
  const evs = ['meal', 'outfit', 'moment'];
  for (let i = 0; i < 5; i++) {
    const y = baseY + i * (CARD_H + GAP) - nudge * (CARD_H + GAP);
    const evT = i < 3 ? e0(evs[i]) : e0('moment') + .5 * (i - 2);
    const k = kf(lt, [[evT - ST(2) - .18, 0], [evT - ST(2) + .06, 1, backOut]]);
    if (y < 120 || y > 1700) continue;
    // an empty slot, so the feed always looks full
    rrect(ctx, 540 - 300, y - CARD_H / 2, 600, CARD_H, 20);
    ctx.fillStyle = 'rgba(255,255,255,.045)'; ctx.fill();
    ctx.strokeStyle = 'rgba(160,190,225,.10)'; ctx.lineWidth = 2; ctx.stroke();
    if (k > .005) postCard(ctx, 540, y, 600, CARD_H, kinds[i], k, t);
  }

  // status bar, so the top of the screen is never dead
  text(ctx, '9:41', 540 - 300, 148, 28, 'rgba(225,238,255,.80)', 'transparent', 0, 'Poppins', 700);
  for (let i = 0; i < 4; i++) {
    rrect(ctx, 540 + 236 + i * 20, 136, 14, 20, 3);
    ctx.fillStyle = 'rgba(225,238,255,' + (.35 + i * .15) + ')'; ctx.fill();
  }

  // the handle and the like counters, so it reads as a social app
  text(ctx, '@her', 540 - 300, 222, 34, 'rgba(220,232,250,.55)', 'rgba(0,0,0,.5)', 0, 'Poppins', 700);
  text(ctx, '2 min ago', 540 + 210, 222, 26, 'rgba(220,232,250,.35)', 'rgba(0,0,0,.4)', 0, 'Poppins', 700);

  // story rail: the same life, over and over
  for (let i = 0; i < 5; i++) {
    const sx = 540 - 288 + i * 144, sy = 322;
    ctx.save();
    ctx.beginPath(); ctx.arc(sx, sy, 46, 0, TAU);
    const g2 = ctx.createLinearGradient(sx - 46, sy - 46, sx + 46, sy + 46);
    g2.addColorStop(0, i % 2 ? '#ff4557' : '#ffc46b');
    g2.addColorStop(1, i % 2 ? '#ffc46b' : '#5ff0d0');
    ctx.strokeStyle = g2; ctx.lineWidth = 6; ctx.stroke();
    ctx.beginPath(); ctx.arc(sx, sy, 36, 0, TAU);
    ctx.fillStyle = 'rgba(255,255,255,.10)'; ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.22)';
    ctx.beginPath(); ctx.arc(sx, sy - 8, 12, 0, TAU); ctx.fill();
    rrect(ctx, sx - 18, sy + 6, 36, 24, 10); ctx.fill();
    ctx.restore();
  }

  // likes floating up out of the screen
  const R = rng(17);
  for (let i = 0; i < 16; i++) {
    const ph = R() * 1;
    const yy = 1640 - ((lt * 200 * (.6 + R()) + ph * 1300) % 1420);
    const a = clamp(Math.sin(clamp((yy - 240) / 1400) * Math.PI) * .55);
    ctx.save(); ctx.globalAlpha = a * .85;
    ctx.translate(300 + R() * 480, yy); ctx.rotate(Math.sin(lt + i) * .22);
    ctx.fillStyle = i % 3 ? '#ff4557' : '#5ff0d0';
    ctx.beginPath(); ctx.arc(0, 0, 8 + (i % 3) * 4, 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // "Meanwhile" stamped on, then it holds
  foreground(ctx, t, { seed: 61 });
  hud(ctx);
}});

// =================================================================
SHOTS.push({ start: ST(3), end: ST(4), tr: 'punch', draw(ctx, lt, t) {
  const cam = CAM(lt, [
    [0, { x: 540, y: 1000, z: 1.08, r: .006 }],
    [2.6, { x: 520, y: 1020, z: 1.22, r: -.006 }],
  ], { t, breath: .8 });
  stage(ctx, t, cam, { floorY: 1385, glowCol: 'rgba(255,200,110,.26)', gx: 700, gy: 460, gr: 700 });
  ceilingLamps(ctx, t, { xs: [540], drop: 120, jitter: 0, glow: 'rgba(255,215,150,.5)' });
  applyCam(ctx, cam, 1);
  lightPool(ctx, 560, 1280, 470, 100, .30, '255,200,120');
  // money in the air, floating, as if weightless
  const R = rng(23);
  for (let i = 0; i < 12; i++) {
    const bx = 120 + R() * 840, by = 380 + R() * 700;
    const yy = by + Math.sin(t * 1.1 + i) * 16;
    ctx.save(); ctx.translate(bx, yy); ctx.rotate(Math.sin(t * .8 + i) * .5 + (R() - .5));
    rrect(ctx, -34, -20, 68, 40, 4); ctx.fillStyle = 'rgba(122,217,176,.85)'; ctx.fill();
    ctx.strokeStyle = 'rgba(10,40,30,.7)'; ctx.lineWidth = 2.5; ctx.stroke();
    text(ctx, '$', 0, 1, 26, '#0b2a22', 'transparent', 0, 'Poppins', 700);
    ctx.restore();
  }
  drawStick(ctx, C(ADV, { x: 430, y: 1370, s: 800, lean: .03, now: t,
    life: { hit: e0('money') + .1, hitAmt: .45, breathHz: 1.3, phase: .7, wind: .05 },
    face: { eyes: 'half', look: [.4, -.2], mouth: 'smile', browAng: -.1, blink: BLINK(t, 1.2) },
    arms: { L: [.4, -.5], R: { ik: [.5, -.62], bend: -1 } } }));
  // wallet in his hand, opening on "money"
  const wo = kf(lt, [[e0('money') - ST(3) - .1, 0], [e0('money') - ST(3) + .25, 1, backOut]]);
  wallet(ctx, 812, 1046, 1.05, wo);
  const k = kf(lt, [[e0('money') - ST(3) - .05, 0], [e0('money') - ST(3) + .15, 1, backOut]]);
  bubble(ctx, 640, 404, 560, 164, "money isn't", { pop: k, fs: 54, rot: -.025, seed: 5, tailW: 22, tailH: 30 });
  const k2 = kf(lt, [[e0('money') - ST(3) + .35, 0], [e0('money') - ST(3) + .55, 1, backOut]]);
  bubble(ctx, 690, 232, 470, 152, 'everything', { pop: k2, fs: 58, rot: .035, seed: 8, tailW: 18, tailH: 26 });
  foreground(ctx, t, { seed: 61 });
  hud(ctx);
}});

// =================================================================
// 5 — "THEY WON'T EVEN LOOK AT YOU IF YOU'RE BROKE" — the coldest
//     frame: he stands in a spotlight, everyone else walks past.
// =================================================================
SHOTS.push({ start: ST(4), end: ST(5), tr: 'cut', draw(ctx, lt, t) {
  const cam = CAM(lt, [
    [0, { x: 540, y: 1040, z: 1.0, r: 0 }],
    [1.6, { x: 540, y: 1060, z: 1.08, r: .004 }],
    [3.4, { x: 540, y: 1090, z: 1.2, r: 0 }],
  ], { t, breath: .5 });
  stage(ctx, t, cam, { floorY: 1395, glow: false, top: '#04060c', mid: '#0d1420', hor: '#141d2b', bot: '#05070c' });
  applyCam(ctx, cam, 1);
  // a cold street lamp high left: fills the top third with light, not void
  ceilingLamps(ctx, t, { xs: [160], drop: 96, jitter: 0, glow: 'rgba(190,220,255,.55)', shade: '#161e2c' });
  // one hard white-ish pool; everything outside it is black
  lightPool(ctx, 540, 1395, 330, 74, .7, '200,225,255');
  // passers-by, silhouettes, crossing in front and behind
  for (let i = 0; i < 5; i++) {
    const dir = i % 2 ? 1 : -1;
    const sp = 130 + i * 26;
    const px = ((lt * sp * dir + i * 340 + 1400) % 1500) - 210;
    const yy = 1310 + (i % 3) * 26;
    drawStick(ctx, C({ cols: ['#0c1018', '#0c1018'], hat: 'hair', hairCol: '#080a10' }, {
      x: px, y: yy, s: 250 + (i % 3) * 40, sil: '#070a10', shadow: false,
      face: {}, flip: dir, arms: { L: [.35, -.3], R: [.35, -.3] },
      legs: { L: [.28 * Math.sin(lt * 6 + i), -.1], R: [-.28 * Math.sin(lt * 6 + i), -.1] } }));
  }
  // him, lit, and the light is cold on purpose
  drawStick(ctx, C(HERO, { x: 540, y: 1360, s: 730, now: t,
    life: { land: e0('broke') - .05, landAmt: 1.15, hit: e0('look'), hitAmt: .6, breathHz: 1.1, phase: 3.1, wind: .06 },
    face: { eyes: 'normal', look: [.2, -.1], mouth: 'flat', browUp: -.15, blink: BLINK(t, 2.1) },
    arms: { L: [.16, -.3], R: [.16, -.3] } }));
  // the wallet: empty, on the floor
  if (lt > e0('look') - ST(4) - .2) {
    const k = kf(lt, [[e0('look') - ST(4) - .2, 0], [e0('look') - ST(4) + .3, 1]]);
    wallet(ctx, 236, 1440, .95 * k, 0);
    ctx.save(); ctx.globalAlpha = k * .9;
    bubble(ctx, 236, 1290, 150, 100, '0', { pop: k, fs: 54, col: COLD.red, stroke: 'rgba(255,69,87,.6)', seed: 21, tailOff: true });
    ctx.restore();
  }
  const k = kf(lt, [[e0('broke') - ST(4) - .1, 0], [e0('broke') - ST(4) + .12, 1, backOut]]);
  bubble(ctx, 540, 360, 940, 200, "if you're broke", { pop: k, fs: 70, rot: -.02, seed: 15, tailW: 30, tailH: 40,
    crack: clamp((lt - (e0('broke') - ST(4) + .55)) / 1.1) });
  foreground(ctx, t, { seed: 61 });
  hud(ctx);
}});

// =================================================================
// 6 — "JUST BE HAPPY WITH WHAT YOU HAVE" — a room full of unopened
//     boxes, and one man telling him to be grateful.
// =================================================================
// =================================================================
// 6 — "JUST BE HAPPY WITH WHAT YOU HAVE" — said by a man who has a lot,
//     to a man standing next to a pile of boxes he was given.
// =================================================================
SHOTS.push({ start: ST(5), end: ST(6), tr: 'push', draw(ctx, lt, t) {
  const cam = CAM(lt, [
    [0, { x: 540, y: 1000, z: 1.02, r: .004 }],
    [2.0, { x: 540, y: 985, z: 1.08, r: -.004 }],
    [3.6, { x: 545, y: 1020, z: 1.15, r: 0 }],
  ], { t, breath: .8 });
  stage(ctx, t, cam, { floorY: 1395, glowCol: 'rgba(255,190,120,.20)', gx: 640, gy: 560, gr: 760 });
  applyCam(ctx, cam, 1);
  lightPool(ctx, 300, 1395, 300, 74, .22, '255,205,140');
  lightPool(ctx, 800, 1395, 300, 74, .30, '255,205,140');

  // the pile of "what you have": wrapped, never opened
  boxStack(ctx, 258, 1392, 1.5, 8, t);

  // the receiver: same scale as the giver, empty hands, eyes on the pile
  drawStick(ctx, C(HERO, { x: 566, y: 1395, s: 630, now: t,
    life: { land: e0('have') - .05, landAmt: .5, breathHz: 1.4, phase: .2, wind: .05 },
    face: { eyes: 'wide', look: [-.55, .12], mouth: 'flat', blink: BLINK(t, .4) },
    arms: { L: [.20, -.22], R: [.26, -.26] } }));

  // the giver: warm-lit, smiling, one hand on the pile
  drawStick(ctx, C(ADV, { x: 906, y: 1395, s: 630, flip: -1, lean: -.03, now: t,
    life: { recoil: e0('happy_in'), breathHz: 1.15, phase: 1.8, wind: .04 },
    face: { eyes: 'happy', look: [-.7, .18], mouth: 'smile', blink: 0 },
    arms: { L: [.62, -.44], R: { ik: [-.50, -.52], bend: 1 } } }));

  const k = kf(lt, [[e0('happy_in') - ST(5) - .1, 0], [e0('happy_in') - ST(5) + .12, 1, backOut]]);
  bubble(ctx, 640, 420, 750, 182, 'just be happy', { pop: k, fs: 58, rot: -.03, seed: 7, tailW: 24, tailH: 30 });
  const k2 = kf(lt, [[e0('have') - ST(5) - .15, 0], [e0('have') - ST(5) + .1, 1, backOut]]);
  bubble(ctx, 620, 226, 810, 158, 'with what you have', { pop: k2, fs: 46, rot: .02, seed: 11, tailW: 20, tailH: 26 });
  foreground(ctx, t, { seed: 61 });
  hud(ctx);
}});

// =================================================================
// 7 — "COMPETING FOR THINGS THEY CAN'T AFFORD" — two of them running
//     on treadmills, chasing price tags that never arrive.
// =================================================================
SHOTS.push({ start: ST(6), end: ST(7), tr: 'whip', draw(ctx, lt, t) {
  const cam = CAM(lt, [
    [0, { x: 540, y: 1010, z: 1.02, r: -.006 }],
    [2.4, { x: 540, y: 990, z: 1.08, r: .004 }],
    [4.6, { x: 545, y: 1020, z: 1.16, r: 0 }],
  ], { t, breath: .6 });
  stage(ctx, t, cam, { floorY: 1405, glowCol: 'rgba(255,120,140,.20)', gx: 540, gy: 480, gr: 700 });
  ceilingLamps(ctx, t, { xs: [300, 800], drop: 110, jitter: 20, shade: '#241a22', glow: 'rgba(255,150,170,.45)' });
  applyCam(ctx, cam, 1);
  lightPool(ctx, 300, 1405, 300, 70, .26, '255,140,160');
  lightPool(ctx, 800, 1405, 300, 70, .26, '255,140,160');
  // treadmills
  treadmill(ctx, 300, 1300, 420, t, 1.0);
  treadmill(ctx, 800, 1300, 420, t, 1.15);
  const runL = lt * 7.2, runR = lt * 7.2 + 1.6;
  drawStick(ctx, C(ADV, { x: 300, y: 1355, s: 660, lean: .10, now: t,
    life: { land: ST(6) + .12 + Math.round((lt - .12) / .42) * .42, landAmt: .85, breathHz: 2.0, phase: .4, wind: .12 },
    face: { eyes: 'wide', look: [.6, -.1], mouth: 'o', browAng: .16, blink: 0 },
    arms: { L: [.9 + Math.sin(runL) * .7, -.6], R: [.5 - Math.sin(runL) * .8, -.7] },
    legs: { L: [.5 + Math.sin(runL) * .8, -.7], R: [.2 - Math.sin(runL) * .8, -.5] } }));
  drawStick(ctx, C(ADV, { x: 800, y: 1355, s: 660, lean: .10, flip: -1, now: t,
    life: { land: ST(6) + .34 + Math.round((lt - .34) / .42) * .42, landAmt: .85, breathHz: 2.0, phase: 2.3, wind: .12 },
    face: { eyes: 'wide', look: [-.6, -.1], mouth: 'o', browAng: .16, blink: 0 },
    arms: { L: [.6 + Math.sin(runR) * .7, -.7], R: [.9 - Math.sin(runR) * .7, -.6] },
    legs: { L: [.5 + Math.sin(runR) * .8, -.7], R: [.2 - Math.sin(runR) * .8, -.5] } }));
  // price tags dangling just out of reach, always pulling back
  const pull = 1 + Math.sin(t * 2.2) * .06;
  priceTag(ctx, 300 + Math.sin(t * 1.3) * 14, 640, 1.05 * pull, -.10 + Math.sin(t * 1.7) * .05, '$4,900', 1);
  priceTag(ctx, 800 + Math.sin(t * 1.1 + 1) * 14, 590, 1.10 * pull, .12 + Math.sin(t * 1.5 + 2) * .05, '$9,300', 1);
  // debt meters beside each treadmill, rising; screen space so the caption
  // zone stays clean, and the bars never ride up on the camera push
  for (const [x, k] of [[300, 1], [800, 1.2]]) {
    const frac = clamp(.18 + (lt * .11) * k);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = .85;
    rrect(ctx, x - 152, 1262, 304, 18, 9); ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fill();
    rrect(ctx, x - 152, 1262, 304 * frac, 18, 9); ctx.fillStyle = COLD.red; ctx.fill();
    text(ctx, 'DEBT', x - 152, 1226, 24, 'rgba(255,120,140,.70)', 'transparent', 0, 'Poppins', 700);
    ctx.restore();
  }
  const k = kf(lt, [[e0('compete_in') - ST(6) - .1, 0], [e0('compete_in') - ST(6) + .12, 1, backOut]]);
  bubble(ctx, 540, 340, 940, 180, "they're competing", { pop: k, fs: 60, rot: -.02, seed: 13, tailW: 26, tailH: 34 });
  const k2 = kf(lt, [[e0('afford') - ST(6) - .15, 0], [e0('afford') - ST(6) + .1, 1, backOut]]);
  bubble(ctx, 540, 190, 940, 150, "for things they can't afford", { pop: k2, fs: 42, rot: .015, seed: 19, tailW: 22, tailH: 28, col: COLD.red, stroke: 'rgba(255,69,87,.65)' });
  foreground(ctx, t, { seed: 61 });
  hud(ctx);
}});

// =================================================================
// 8 — "PEOPLE DON'T GIVE ADVICE" — the bubble is back but it is huge,
//     and he is looking straight through it. It cracks.
// =================================================================
SHOTS.push({ start: ST(7), end: ST(8), tr: 'punch', draw(ctx, lt, t) {
  const cam = CAM(lt, [
    [0, { x: 540, y: 980, z: 1.10, r: 0 }],
    [1.2, { x: 540, y: 1010, z: 1.20, r: -.006 }],
    [2.0, { x: 540, y: 1040, z: 1.34, r: 0 }],
  ], { t, breath: .45 });
  stage(ctx, t, cam, { floorY: 1405, glow: false, top: '#03050a', mid: '#060a12', hor: '#0a111b', bot: '#04060a' });
  applyCam(ctx, cam, 1);
  lightPool(ctx, 540, 1405, 300, 66, .5, '190,215,255');
  drawStick(ctx, C(HERO, { x: 540, y: 1365, s: 760, now: t,
    life: { hit: e0('advice') - .04, hitAmt: 1.1, breathHz: 1.0, phase: 1.4, wind: .08 },
    face: { eyes: 'squint', look: [0, -.1], mouth: 'flat', browAng: -.22, blink: 0 },
    arms: { L: [.12, -.2], R: [.12, -.2] } }));
  const k = kf(lt, [[e0('remember') - ST(7) - .05, 0], [e0('remember') - ST(7) + .14, 1, backOut]]);
  const crack = clamp((lt - (e0('advice') - ST(7) - .25)) / .9);
  const k2 = kf(lt, [[e0('advice') - ST(7) - .16, 0], [e0('advice') - ST(7) + .10, 1, backOut]]);
  if (k > .01) {
    const yy = 372, hh = 300;
    bubble(ctx, 540, yy, 990, hh, '', { pop: k, fs: 1, rot: -.012, seed: 27,
      tailOff: true, crack: Math.max(crack, k2 * .5), stroke: 'rgba(255,196,107,.7)',
      fill: 'rgba(14,18,28,.86)' });
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.translate(540, yy); ctx.rotate(-.012); ctx.scale(k, k);
    ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 30;
    text(ctx, "PEOPLE DON'T", 0, -62, 98, '#f4efe4', 'rgba(0,0,0,.6)', 0, 'Poppins', 700);
    if (k2 > .01) {
      ctx.globalAlpha = k2;
      text(ctx, 'GIVE ADVICE', 0, 74, 82, COLD.red, 'rgba(0,0,0,.6)', 0, 'Poppins', 700);
    }
    ctx.restore();
  }
  foreground(ctx, t, { seed: 61 });
  hud(ctx);
}});

// =================================================================
// 9 — "THEY GIVE CONTROL" — the word lands and the strings appear.
//     He is not being advised. He is being steered.
// =================================================================
SHOTS.push({ start: ST(8), end: ST(9), tr: 'cut', draw(ctx, lt, t) {
  const hit = e0('control_hit') - ST(8);
  const cam = CAM(lt, [
    [0, { x: 540, y: 1000, z: 1.02, r: 0 }],
    [hit, { x: 540, y: 1010, z: 1.06, r: 0 }],
    [hit + .25, { x: 540, y: 1010, z: 1.30, r: 0 }],
    [hit + 1.8, { x: 540, y: 1030, z: 1.22, r: 0 }],
  ], { t, breath: .4 });
  stage(ctx, t, cam, { floorY: 1415, glow: false, top: '#02040a', mid: '#05080f', hor: '#080d16', bot: '#03050a' });
  applyCam(ctx, cam, 1);
  lightPool(ctx, 540, 1415, 290, 62, .5, '255,90,110');
  // strings from above
  const sk = kf(lt, [[hit - .05, 0], [hit + .55, 1]]);
  const handY = -120 + (1 - sk) * -260;
  strings(ctx, [540, handY], [[478, 880], [602, 880], [452, 1080], [628, 1080]], sk);
  // the hand
  if (sk > 0) {
    ctx.save(); ctx.globalAlpha = sk;
    ellipse(ctx, 540, handY - 30, 120, 70); ctx.fillStyle = '#1b2231'; ctx.fill();
    ctx.strokeStyle = 'rgba(150,200,255,.4)'; ctx.lineWidth = 4; ctx.stroke();
    ctx.restore();
  }
  drawStick(ctx, C(HERO, { x: 540, y: 1365, s: 760, now: t,
    life: { hit: hit, hitAmt: 1.6, breathHz: .9, phase: .9, wind: .10 },
    arms: { L: [{ ik: [.30, -.60] }[0], -.4], R: { ik: [.42, -.58], bend: 1 } } }));
  // the word
  const k = kf(lt, [[hit - .30, 0], [hit - .05, 1, backOut]]);
  bigWord(ctx, 'CONTROL', 540, 392, 214, k, { fit: true, sw: 0, plate: .9, col: '#ffffff' });
  // a red bar that slams in under it on the hit
  const bar = kf(lt, [[hit, 0], [hit + .12, 1]]);
  if (bar > 0) {
    rrect(ctx, 540 - 430 * bar, 556, 860 * bar, 15, 7); ctx.fillStyle = COLD.red; ctx.fill();
  }
  foreground(ctx, t, { seed: 61 });
  hud(ctx);
}});

// =================================================================
// 10 — "LISTEN TO WHAT THEY DO, NOT WHAT THEY SAY."
//      Split frame: the bubble is empty and grey, the action is lit.
// =================================================================
// 10 — "LISTEN TO WHAT THEY DO, NOT WHAT THEY SAY."
//      Two columns, one read: the words float and fade, the action is solid
//      and lit, and the crate is actually in his hands.
// =================================================================
// 10 — "LISTEN TO WHAT THEY DO, NOT WHAT THEY SAY."
//      Two columns, one read: the words float and fade, the action is solid,
//      lit, and he is actually holding something.
// =================================================================
// =================================================================
// 10 — "LISTEN TO WHAT THEY DO, NOT WHAT THEY SAY."
//      Two columns, one read: the words float and fade, the action is solid,
//      lit, and he is actually holding something.
// =================================================================
SHOTS.push({ start: ST(9), end: DUR, tr: 'push', draw(ctx, lt, t) {
  const cam = CAM(lt, [
    [0, { x: 540, y: 1000, z: 1.00, r: 0 }],
    [3.4, { x: 540, y: 1010, z: 1.07, r: -.003 }],
  ], { t, breath: .6 });
  stage(ctx, t, cam, { floorY: 1420, glowCol: 'rgba(120,200,255,.18)', gx: 540, gy: 700, gr: 760 });
  applyCam(ctx, cam, 1);

  // warm light on the "do" side, cold light on the "say" side
  const warm = ctx.createLinearGradient(620, 0, 1080, 0);
  warm.addColorStop(0, 'rgba(255,170,100,0)');
  warm.addColorStop(1, 'rgba(255,170,100,.18)');
  ctx.fillStyle = warm; ctx.fillRect(620, 0, 460, 1920);
  const cold = ctx.createLinearGradient(0, 0, 470, 0);
  cold.addColorStop(0, 'rgba(120,170,235,.18)');
  cold.addColorStop(1, 'rgba(120,170,235,0)');
  ctx.fillStyle = cold; ctx.fillRect(0, 0, 470, 1920);
  lightPool(ctx, 262, 1420, 230, 54, .20, '160,195,235');
  lightPool(ctx, 806, 1420, 250, 58, .34, '255,190,120');

  // LEFT: what they say. A bubble with nothing in it.
  bubble(ctx, 262, 470, 380, 168, '...', {
    pop: 1, fs: 82, seed: 41, col: 'rgba(196,206,224,.72)',
    stroke: 'rgba(150,168,196,.45)', fill: 'rgba(16,21,32,.74)', tailW: 22, tailH: 30 });
  drawStick(ctx, C(HERO, { x: 268, y: 1420, s: 470, sil: '#252d3d', shadow: false, now: t,
    life: { breathHz: .9, phase: .5, wind: .04 },
    face: {}, arms: { L: [.60, -.34], R: [.34, -.48] } }));

  // RIGHT: what they do. Warm, lit, holding a crate.
  const carry = kf(lt, [[e0('do') - ST(9) - .30, 0], [e0('do') - ST(9) + .18, 1, backOut]]);
  drawStick(ctx, C(HERO, { x: 800, y: 1420, s: 520, flip: -1, now: t,
    life: { land: e0('do'), landAmt: .8, breathHz: 1.5, phase: 2.6, wind: .05 },
    face: { eyes: 'normal', look: [-.35, -.05], mouth: 'flat', blink: BLINK(t, 1.7) },
    arms: { L: [.70, -.80], R: [.62, -.86] } }));
  if (carry > .01) {
    ctx.save();
    ctx.globalAlpha = clamp(carry);
    const cy = 1420 - .44 * 520 + (1 - carry) * 40;
    ctx.translate(806, cy);
    rrect(ctx, -88, -56, 176, 112, 8); ctx.fillStyle = '#ab8050'; ctx.fill();
    ctx.strokeStyle = '#0b0d14'; ctx.lineWidth = 6; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,228,178,.55)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(-88, 0); ctx.lineTo(88, 0);
    ctx.moveTo(0, -56); ctx.lineTo(0, 56); ctx.stroke();
    ctx.restore();
  }

  // the two labels, sitting on one soft band above the caption
  const kl = kf(lt, [[e0('do') - ST(9) - .22, 0], [e0('do') - ST(9) + .14, 1]]);
  if (kl > .01) scrim(ctx, 1296, 88, .58 * clamp(kl));
  bigWord(ctx, 'what they say', 268, 1296, 44, kl, { col: 'rgba(205,214,230,.82)' });
  bigWord(ctx, 'what they do', 800, 1296, 44, kl, { col: COLD.amber });
  const uk = kf(lt, [[e0('do') - ST(9) + .12, 0], [e0('do') - ST(9) + .46, 1, easeOut]]);
  if (uk > 0) {
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = .95;
    rrect(ctx, 800 - 132 * uk, 1336, 264 * uk, 8, 4); ctx.fillStyle = COLD.amber; ctx.fill();
    ctx.restore();
  }
  foreground(ctx, t, { seed: 61 });
  hud(ctx);
}});
