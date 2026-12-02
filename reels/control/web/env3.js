// ---------- CONTROL: environment, props and the visual grammar ----------
// The whole reel runs on one idea: what they SAY is a floating bubble;
// what they DO is solid, lit and physical. So bubbles are translucent amber
// (lies), objects are solid and lit from one side (truth).

const COLD = {
  ink: '#0b0d14',
  night: '#080a11',
  night2: '#111725',
  floor: '#151b28',
  floor2: '#0a0e16',
  cyan: '#5ff0d0',
  ice: '#9fd8ff',
  amber: '#ffc46b',
  red: '#ff4557',
  paper: '#f4efe4',
  grey: '#8f9bb3',
  dim: '#4a5468',
};

function nightBG(ctx, t, cam, o = {}) {
  applyCam(ctx, cam, 1);
  const g = ctx.createLinearGradient(0, -400, 0, 1500);
  g.addColorStop(0, o.top || '#060810');
  g.addColorStop(.45, o.mid || '#0e1420');
  g.addColorStop(.72, o.hor || '#16202f');
  g.addColorStop(1, o.bot || '#0a0e16');
  ctx.fillStyle = g; ctx.fillRect(-2200, -2000, 5400, 4200);
  // a single cold light source: the window/backlight
  if (o.glow !== false) {
    const gx = o.gx == null ? 540 : o.gx, gy = o.gy == null ? 470 : o.gy, gr = o.gr || 720;
    const rg = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
    rg.addColorStop(0, o.glowCol || 'rgba(120,190,255,.30)');
    rg.addColorStop(.55, 'rgba(90,140,220,.10)');
    rg.addColorStop(1, 'rgba(40,70,140,0)');
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = rg;
    ctx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2); ctx.restore();
  }
}

// dark room with a floor line and a hard falloff - the default stage
function stage(ctx, t, cam, o = {}) {
  nightBG(ctx, t, cam, o);
  applyCam(ctx, cam, 1);
  const fy = o.floorY == null ? 1240 : o.floorY;
  const fg = ctx.createLinearGradient(0, fy, 0, fy + 900);
  fg.addColorStop(0, o.floor || '#1a2130');
  fg.addColorStop(1, o.floor2 || '#080b12');
  ctx.fillStyle = fg; ctx.fillRect(-2200, fy, 5400, 3000);
  ctx.fillStyle = 'rgba(150,200,255,.10)'; ctx.fillRect(-2200, fy, 5400, 3);
}

// hanging pendant lamps: they fill the top of the frame and give the scene a
// ceiling, which is what a 9:16 frame is missing
function ceilingLamps(ctx, t, o = {}) {
  const xs = o.xs || [210, 540, 870];
  const yTop = o.yTop == null ? -40 : o.yTop;
  const drop = o.drop == null ? 190 : o.drop;
  xs.forEach((x, i) => {
    const d = drop + (o.jitter || 40) * Math.sin(i * 2.1);
    const sway = Math.sin(t * .7 + i * 1.4) * (o.sway || 5);
    const ex = x + sway, ey = yTop + d;
    // cord
    ctx.strokeStyle = 'rgba(120,140,175,.42)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x, yTop); ctx.lineTo(ex, ey - 26); ctx.stroke();
    // shade
    ctx.save(); ctx.translate(ex, ey);
    ctx.beginPath();
    ctx.moveTo(-34, -26); ctx.lineTo(34, -26); ctx.lineTo(58, 26); ctx.lineTo(-58, 26); ctx.closePath();
    ctx.fillStyle = o.shade || '#1a2233'; ctx.fill();
    ctx.strokeStyle = 'rgba(150,190,255,.30)'; ctx.lineWidth = 3; ctx.stroke();
    // hot filament glow
    const g = ctx.createRadialGradient(0, 40, 0, 0, 40, 190);
    g.addColorStop(0, o.glow || 'rgba(255,214,150,.55)');
    g.addColorStop(.35, 'rgba(255,190,120,.16)');
    g.addColorStop(1, 'rgba(255,180,110,0)');
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 40, 190, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  });
}

// a window with city light behind it, for the "night" back wall
function windowLight(ctx, x, y, w, h, t, o = {}) {
  ctx.save();
  rrect(ctx, x - w / 2 - 12, y - h / 2 - 12, w + 24, h + 24, 10);
  ctx.fillStyle = o.frame || '#0a0d16'; ctx.fill();
  rrect(ctx, x - w / 2, y - h / 2, w, h, 4);
  const g = ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2);
  g.addColorStop(0, o.sky1 || '#2c4a78'); g.addColorStop(1, o.sky2 || '#12233d');
  ctx.fillStyle = g; ctx.fill();
  ctx.save(); ctx.clip();
  const R = rng(31);
  for (let i = 0; i < 26; i++) {
    const bx = x - w / 2 + R() * w, by = y - h / 2 + h * (.35 + R() * .66);
    const bw = 10 + R() * 26, bh = 20 + R() * 90;
    ctx.fillStyle = 'rgba(120,180,240,.16)'; ctx.fillRect(bx, by - bh, bw, bh);
    if (R() < .5) {
      ctx.fillStyle = 'rgba(255,220,150,' + (.25 + R() * .4) + ')';
      for (let k = 0; k < 5; k++) if (R() < .55) ctx.fillRect(bx + 3 + (k % 2) * 8, by - bh + 8 + Math.floor(k / 2) * 16, 5, 7);
    }
  }
  ctx.restore();
  ctx.fillStyle = o.bar || '#080b12'; ctx.fillRect(x - 3, y - h / 2, 6, h); ctx.fillRect(x - w / 2, y - 3, w, 6);
  ctx.restore();
}

// ---------- speech bubble: the lie ----------
// o.col = text colour, o.fill = bubble fill, o.crack = 0..1 shatter, o.tail = [dx,dy]
function bubble(ctx, x, y, w, h, txt, o = {}) {
  const pop = o.pop == null ? 1 : o.pop;
  const crack = o.crack || 0;
  const rot = o.rot || 0;
  if (pop <= .001) return;
  // keep every tail out of the caption safe zone: if the body sits low, the
  // tail points UP at the speaker instead of down into the words
  o = Object.assign({}, o);
  if (o.tailW != null) {
    const th = o.tailH || 30;
    const base = o.tail || [0, 0];
    if (y + h / 2 + th > 1128) {
      o.tail = [base[0], -h / 2 - th];
      o.up = true;
    }
  }
  if (o.up) {                       // draw an upward tail, then hide the downward one
    const tw2 = o.tailW || 30, th2 = o.tailH || 30, t2 = o.tail;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.translate(x, y); ctx.rotate(rot); ctx.scale(pop, pop);
    ctx.beginPath();
    ctx.moveTo(-tw2 / 2 + t2[0], -h / 2 + 2);
    ctx.quadraticCurveTo(t2[0] * .6 - 10, -h / 2 - th2 * .6, t2[0] * 1.5 - 4, -h / 2 - th2);
    ctx.quadraticCurveTo(t2[0] * .4 + 8, -h / 2 - th2 * .45, tw2 / 2 + t2[0], -h / 2 + 2);
    ctx.closePath();
    ctx.fillStyle = o.fill || 'rgba(18,24,36,.80)'; ctx.fill();
    ctx.lineWidth = o.lw || 5; ctx.strokeStyle = o.stroke || 'rgba(255,196,107,.85)'; ctx.stroke();
    ctx.restore();
    o.tailOff = true;
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);      // screen space: the camera must not move the words
  ctx.translate(x, y); ctx.rotate(rot); ctx.scale(pop, pop);
  const tw = o.tailW || 30, th = o.tailH || 46, tail = o.tail || [0, 0];
  const path_ = () => bubblePath(ctx, w, h, 0, tw, th);
  // glass fill so the picture reads through it
  path_();
  ctx.fillStyle = o.fill || 'rgba(18,24,36,.80)';
  ctx.fill();
  ctx.save(); path_(); ctx.clip();
  const gg = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  gg.addColorStop(0, 'rgba(255,196,107,.16)');
  gg.addColorStop(1, 'rgba(255,196,107,.02)');
  ctx.fillStyle = gg; ctx.fillRect(-w / 2 - 40, -h / 2 - 40, w + 80, h + 80);
  ctx.restore();
  path_();
  ctx.lineWidth = o.lw || 5; ctx.strokeStyle = o.stroke || 'rgba(255,196,107,.85)';
  ctx.stroke();
  // tail
  if (o.tailOff !== true) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-tw / 2 + tail[0], h / 2 - 2);
    ctx.quadraticCurveTo(tail[0] * .6 - 10, h / 2 + th * .6, tail[0] * 1.5 - 4, h / 2 + th);
    ctx.quadraticCurveTo(tail[0] * .4 + 8, h / 2 + th * .45, tw / 2 + tail[0], h / 2 - 2);
    ctx.closePath();
    ctx.fillStyle = o.fill || 'rgba(18,24,36,.80)'; ctx.fill();
    ctx.lineWidth = o.lw || 5; ctx.strokeStyle = o.stroke || 'rgba(255,196,107,.85)'; ctx.stroke();
    ctx.restore();
  }
  // the words
  const fs = o.fs || 54;
  text(ctx, txt, 0, o.dy || 0, fs, o.col || COLD.amber, o.outline || 'rgba(0,0,0,.55)', o.sw || 0, 'Poppins', 700);
  if (crack > 0) {
    // shatter lines + falling shards: the moment you stop believing it
    ctx.save(); path_(); ctx.clip();
    const R = rng(o.seed || 3);
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 3;
    for (let i = 0; i < 7; i++) {
      const a = R() * TAU, r0 = 10 + R() * 30, r1 = Math.max(w, h) * (.4 + R() * .5);
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a + .2) * r1 * .6, Math.sin(a + .2) * r1 * .6);
      ctx.lineTo(Math.cos(a - .1) * r1, Math.sin(a - .1) * r1); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
  if (crack > 0) {
    const R = rng((o.seed || 3) + 1);
    for (let i = 0; i < 9; i++) {
      const a = R() * TAU, sp = 60 + R() * 200;
      const px = x + Math.cos(a) * sp * crack * 2.2, py = y + Math.sin(a) * sp * crack * 1.6 + crack * crack * 220;
      ctx.save(); ctx.translate(px, py); ctx.rotate(a + crack * 3);
      ctx.globalAlpha = Math.max(0, 1 - crack * 1.2);
      path(ctx, [[-12, -8], [14, -10], [10, 10], [-10, 8]]);
      ctx.fillStyle = 'rgba(255,196,107,.55)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,196,107,.9)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
    }
  }
}

// ---------- the feed: a wall of posts ----------
function postCard(ctx, x, y, w, h, kind, k, t, o = {}) {
  if (k <= .001) return;
  ctx.save();
  ctx.translate(x, y);
  const sc = .7 + .3 * backOut(clamp(k));
  ctx.scale(sc, sc);
  ctx.globalAlpha = clamp(k * 2);
  // card
  rrect(ctx, -w / 2, -h / 2, w, h, 18); ctx.fillStyle = '#f7f2ea'; ctx.fill();
  ctx.save(); rrect(ctx, -w / 2, -h / 2, w, h, 18); ctx.clip();
  if (kind === 'meal') {
    const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, '#ffd9a0'); g.addColorStop(1, '#f0a458');
    ctx.fillStyle = g; ctx.fillRect(-w / 2, -h / 2, w, h * .74);
    circle(ctx, 0, -h * .12, w * .30); ctx.fillStyle = '#fffaf0'; ctx.fill();
    circle(ctx, 0, -h * .12, w * .23); ctx.fillStyle = '#e8642f'; ctx.fill();
    for (const [dx, dy, r] of [[-.09, -.05, .05], [.08, -.08, .045], [0, .05, .04], [.11, .04, .035]]) {
      circle(ctx, dx * w, -h * .12 + dy * w, r * w); ctx.fillStyle = '#ffd24a'; ctx.fill();
    }
    line(ctx, w * .05, -h * .34, w * .26, -h * .52, 5, '#cfd8e6');
    line(ctx, w * .26, -h * .52, w * .34, -h * .44, 5, '#cfd8e6');
  } else if (kind === 'outfit') {
    ctx.fillStyle = '#dfe6f2'; ctx.fillRect(-w / 2, -h / 2, w, h * .74);
    // a mirror selfie silhouette
    const mx = 0, my = -h * .06;
    rrect(ctx, mx - w * .17, my - h * .20, w * .34, h * .22, w * .10); ctx.fillStyle = '#2c3550'; ctx.fill();
    rrect(ctx, mx - w * .20, my + h * .02, w * .16, h * .22, 8); ctx.fillStyle = '#33406b'; ctx.fill();
    rrect(ctx, mx + w * .04, my + h * .02, w * .16, h * .22, 8); ctx.fillStyle = '#33406b'; ctx.fill();
    circle(ctx, mx, my - h * .26, w * .085); ctx.fillStyle = '#f0d3b8'; ctx.fill();
    // mirror frame
    ctx.strokeStyle = '#b9c4d6'; ctx.lineWidth = 6;
    ctx.strokeRect(-w / 2 + 8, -h / 2 + 8, w - 16, h * .74 - 16);
  } else {
    // 'moment' - a sunset selfie
    const g = ctx.createLinearGradient(0, -h / 2, 0, h * .24);
    g.addColorStop(0, '#ffb36b'); g.addColorStop(.55, '#ff7a6b'); g.addColorStop(1, '#7a4bb0');
    ctx.fillStyle = g; ctx.fillRect(-w / 2, -h / 2, w, h * .74);
    circle(ctx, w * .22, -h * .10, w * .10); ctx.fillStyle = 'rgba(255,240,200,.95)'; ctx.fill();
    circle(ctx, -w * .08, h * .05, w * .13); ctx.fillStyle = '#2c2233'; ctx.fill();
    circle(ctx, -w * .08, -h * .04, w * .085); ctx.fillStyle = '#3b2f42'; ctx.fill();
  }
  ctx.restore();
  // caption bars + a like tick
  rrect(ctx, -w / 2 + 16, h * .16, w * .52, 14, 7); ctx.fillStyle = '#c9c2b4'; ctx.fill();
  rrect(ctx, -w / 2 + 16, h * .26, w * .30, 12, 6); ctx.fillStyle = '#ded8cc'; ctx.fill();
  circle(ctx, w / 2 - 34, h / 2 - 32, 13); ctx.fillStyle = '#ff4557'; ctx.fill();
  ctx.restore();
}

function phoneShell(ctx, x, y, w, h, o = {}) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(o.rot || 0);
  ctx.fillStyle = 'rgba(0,0,0,.5)'; rrect(ctx, -w / 2 + 16, -h / 2 + 20, w, h, 54); ctx.fill();
  rrect(ctx, -w / 2, -h / 2, w, h, 54); ctx.fillStyle = '#12161f'; ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(150,200,255,.35)'; ctx.stroke();
  rrect(ctx, -w / 2 + 14, -h / 2 + 14, w - 28, h - 28, 44);
  const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  g.addColorStop(0, o.screen1 || '#1b3556'); g.addColorStop(1, o.screen2 || '#08111e');
  ctx.fillStyle = g; ctx.fill();
  ctx.restore();
}

// ---------- props ----------
function wallet(ctx, x, y, s, open = 0) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.rotate(-.06);
  rrect(ctx, -90, -58, 180, 116, 16); ctx.fillStyle = '#3a2a22'; ctx.fill();
  ctx.strokeStyle = '#0b0d14'; ctx.lineWidth = 5; ctx.stroke();
  rrect(ctx, -90, -58, 180, 40, [16, 16, 0, 0]); ctx.fillStyle = '#4a362a'; ctx.fill();
  if (open > 0) {
    ctx.save(); ctx.translate(0, -58); ctx.rotate(-open * .5);
    rrect(ctx, -80, -24, 160, 40, 8); ctx.fillStyle = '#6fd6b0'; ctx.fill();
    text(ctx, '$', 0, -4, 30, '#0b2a22', 'transparent', 0, 'Poppins', 700);
    ctx.restore();
  }
  rrect(ctx, 6, 8, 34, 26, 6); ctx.fillStyle = '#c9a24a'; ctx.fill();
  ctx.restore();
}

function priceTag(ctx, x, y, s, rot, label, hot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(-54, -40); ctx.lineTo(46, -40); ctx.lineTo(66, 0); ctx.lineTo(46, 40); ctx.lineTo(-54, 40);
  ctx.closePath();
  ctx.fillStyle = hot > .5 ? '#ff4557' : '#f7f2ea'; ctx.fill();
  ctx.strokeStyle = '#0b0d14'; ctx.lineWidth = 4; ctx.stroke();
  circle(ctx, -38, 0, 9); ctx.fillStyle = '#0b0d14'; ctx.fill();
  text(ctx, label, 8, 2, 30, '#0b0d14', 'transparent', 0, 'Poppins', 700);
  ctx.restore();
}

function moneyStack(ctx, x, y, s, n, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  for (let i = 0; i < n; i++) {
    const yy = -i * 13, wob = Math.sin(t * 1.6 + i * .7) * 2;
    rrect(ctx, -80 + wob, yy - 26, 160, 26, 5);
    ctx.fillStyle = i % 3 === 0 ? '#7ad9b0' : '#6fc9a4'; ctx.fill();
    ctx.strokeStyle = '#123a2e'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(-60 + wob, yy - 20, 40, 4);
  }
  ctx.restore();
}

function treadmill(ctx, x, y, w, t, speed = 1) {
  ctx.save(); ctx.translate(x, y);
  // belt
  rrect(ctx, -w / 2, -34, w, 52, 12); ctx.fillStyle = '#1b2231'; ctx.fill();
  ctx.strokeStyle = '#0b0d14'; ctx.lineWidth = 5; ctx.stroke();
  ctx.save(); rrect(ctx, -w / 2, -34, w, 52, 12); ctx.clip();
  ctx.strokeStyle = 'rgba(150,200,255,.28)'; ctx.lineWidth = 4;
  const off = (t * 520 * speed) % 60;
  for (let i = -1; i < w / 60 + 1; i++) {
    const bx = -w / 2 + i * 60 + off;
    ctx.beginPath(); ctx.moveTo(bx, -34); ctx.lineTo(bx + 26, 18); ctx.stroke();
  }
  ctx.restore();
  // rollers
  circle(ctx, -w / 2 + 16, -8, 14); ctx.fillStyle = '#39465e'; ctx.fill();
  circle(ctx, w / 2 - 16, -8, 14); ctx.fillStyle = '#39465e'; ctx.fill();
  ctx.restore();
}

// marionette strings from a hand above
function strings(ctx, hand, targets, a = 1) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a;
  ctx.strokeStyle = 'rgba(180,220,255,.55)'; ctx.lineWidth = 2;
  for (const p of targets) {
    ctx.beginPath(); ctx.moveTo(hand[0], hand[1]);
    ctx.quadraticCurveTo((hand[0] + p[0]) / 2 + 12, (hand[1] + p[1]) / 2, p[0], p[1]);
    ctx.stroke();
  }
  ctx.restore();
}

// a hard, cold spotlight pool on the floor
function lightPool(ctx, x, y, rx, ry, a = .5, col = '120,190,255') {
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
  g.addColorStop(0, 'rgba(' + col + ',' + (a * .55) + ')');
  g.addColorStop(.6, 'rgba(' + col + ',' + (a * .16) + ')');
  g.addColorStop(1, 'rgba(' + col + ',0)');
  ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx); ctx.translate(-x, -y);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rx, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.restore();
}

// caption-less typography for the big words
function bigWord(ctx, str, x, y, size, k, o = {}) {
  if (k <= .001) return;
  const e = clamp(k);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.translate(x, y);
  const sc = (o.from == null ? .82 : o.from) + (1 - (o.from == null ? .82 : o.from)) * backOut(e);
  ctx.scale(sc, sc);
  ctx.globalAlpha = Math.min(1, e * 3);
  const fs = o.fit ? Math.min(size, 980 / (str.length * .62)) : size;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.85)'; ctx.shadowBlur = fs * .30; ctx.shadowOffsetY = fs * .05;
  text(ctx, str, 0, 0, fs, o.col || '#f4efe4', o.outline || 'rgba(0,0,0,.6)', o.sw || 0, 'Poppins', 700);
  ctx.restore();
  if (o.strike > 0) {
    const w = ctx.measureText(str).width;
    ctx.strokeStyle = o.strikeCol || COLD.red; ctx.lineWidth = Math.max(8, fs * .09);
    ctx.beginPath(); ctx.moveTo(-w / 2, o.strikeY || 0); ctx.lineTo(-w / 2 + w * o.strike, o.strikeY || 0); ctx.stroke();
  }
  ctx.restore();
}

// a fan of unopened boxes: the "have" the advice is about
function boxStack(ctx, x, y, s, n, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / 3), col = i % 3;
    const bx = (col - 1) * 96 + (row % 2) * 30, by = -row * 78;
    const wob = Math.sin(t * .8 + i) * 1.5;
    rrect(ctx, bx - 44 + wob, by - 70, 88, 70, 6);
    ctx.fillStyle = i % 2 ? '#3a3346' : '#463b52'; ctx.fill();
    ctx.strokeStyle = '#0b0d14'; ctx.lineWidth = 4; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,196,107,.45)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(bx + wob, by - 70); ctx.lineTo(bx + wob, by); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bx - 44 + wob, by - 70); ctx.lineTo(bx + 44 + wob, by - 70); ctx.stroke();
  }
  ctx.restore();
}

// out-of-focus foreground: dark bokeh shapes along the bottom edge. This is what
// stops the lower third reading as empty floor.
function foreground(ctx, t, o = {}) {
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  const R = rng(o.seed || 61);
  for (let i = 0; i < (o.n || 7); i++) {
    const x = R() * 1180 - 50, y = 1660 + R() * 300, r = 60 + R() * 130;
    const g = ctx.createRadialGradient(x, y, r * .2, x, y, r);
    const c = o.col || '10,14,22';
    g.addColorStop(0, 'rgba(' + c + ',.92)');
    g.addColorStop(.7, 'rgba(' + c + ',.62)');
    g.addColorStop(1, 'rgba(' + c + ',0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y + Math.sin(t * .6 + i) * 4, r, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// a full-width horizontal scrim: soft top and bottom fade, no vertical edges,
// so a row of labels or a lower-third can sit over busy art and still read
function scrim(ctx, y, h, a = .6, col = '3,5,10') {
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  const g = ctx.createLinearGradient(0, y - h, 0, y + h);
  g.addColorStop(0, 'rgba(' + col + ',0)');
  g.addColorStop(.42, 'rgba(' + col + ',' + a + ')');
  g.addColorStop(.58, 'rgba(' + col + ',' + a + ')');
  g.addColorStop(1, 'rgba(' + col + ',0)');
  ctx.fillStyle = g; ctx.fillRect(0, y - h, W, h * 2);
  ctx.restore();
}
