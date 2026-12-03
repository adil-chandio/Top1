// ---------- PLANTHOPPER GEARS · 11 shots on photographed plates ----------
// Rule for the whole film: every frame that shows anatomy carries the
// "illustration" tag; every number is a measured claim from Burrows & Sutton
// (Science, 2013). The plates give the light; the overlays give the science.
const SHOTS = [];
window.SHOTS = SHOTS;
const E = n => EVT[n];
const SHs = i => SHOT_T[i].s;
const ENT = (n, i = 0) => (Array.isArray(E(n)) ? E(n)[i] : E(n));

function tagAt(ctx, t, extra, o = {}) {
  const a = clamp((t - .25) / .5);
  tag(ctx, 'illustration · not footage', 68, 236, { a: (.40 * a) * (o.dim || 1), size: 19 });
  if (extra) tag(ctx, extra, 68, 282, { a: .40 * a * (o.dim || 1), size: 19, col: rgba(PALG.cyan, .8) });
}
// the vignette that keeps plates and type from ever fighting
function plateScrim(ctx, o = {}) {
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, `rgba(5,8,13,${o.top == null ? .55 : o.top})`);
  g.addColorStop(.30, 'rgba(5,8,13,0)');
  g.addColorStop(.62, 'rgba(5,8,13,0)');
  g.addColorStop(.80, `rgba(5,8,13,${o.bot == null ? .55 : o.bot})`);
  g.addColorStop(1, `rgba(5,8,13,${o.botEnd == null ? .85 : o.botEnd})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (o.side) {
    const s = ctx.createLinearGradient(0, 0, W * .5, 0);
    s.addColorStop(0, `rgba(5,8,13,${o.side})`); s.addColorStop(1, 'rgba(5,8,13,0)');
    ctx.fillStyle = s; ctx.fillRect(0, 0, W * .5, H);
  }
  ctx.restore();
}
// a ruler: cyan ticks + a measured span, drawn on top of a plate
function ruler(ctx, o) {
  const k = clamp(o.k == null ? 1 : o.k);
  if (k <= .01) return;
  ctx.save(); ctx.globalAlpha *= clamp(k * 1.4);
  const n = o.ticks || 10, len = o.len, big = o.big || 5;
  ctx.lineCap = 'round';
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    if (u > easeOut(k)) continue;
    const px = o.x + lerp(-len / 2, len / 2, u) * (o.dir || 1);
    const size = i % big === 0 ? o.tick || 26 : (o.tick || 26) * .55;
    ctx.beginPath();
    ctx.moveTo(px, o.y); ctx.lineTo(px, o.y + (o.down ? size : -size));
    ctx.lineWidth = i % big === 0 ? 2.4 : 1.4;
    ctx.strokeStyle = rgba(o.col || PALG.cyan, i % big === 0 ? .75 : .40); ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(o.x - len / 2, o.y); ctx.lineTo(o.x + lerp(-len / 2, len / 2, easeOut(k)), o.y);
  ctx.lineWidth = 2; ctx.strokeStyle = rgba(o.col || PALG.cyan, .55); ctx.stroke();
  if (o.label) text(ctx, o.label, o.x, o.y - (o.down ? -1 : 1) * 46, o.fs || 40,
    rgba(o.col || PALG.cyan, .95), 'rgba(4,8,12,.6)', 6, 'Poppins', 700);
  ctx.restore();
}
// a moving focus box with corner brackets: the "we are measuring this" cue
function focusBox(ctx, o) {
  const k = clamp(o.k == null ? 1 : o.k);
  if (k <= .01) return;
  const { x, y, w, h } = o, L = o.L || 42;
  ctx.save(); ctx.globalAlpha *= clamp(k * 1.2);
  ctx.strokeStyle = rgba(o.col || PALG.gold, .9); ctx.lineWidth = o.lw || 3; ctx.lineCap = 'round';
  for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
    ctx.beginPath(); ctx.moveTo(cx + dx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * L); ctx.stroke();
  }
  if (o.label) {
    ctx.font = '600 20px Poppins'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillStyle = rgba(o.col || PALG.gold, .95);
    ctx.fillText(o.label, x, y - 26);
  }
  ctx.restore();
}
// a floating annotation: a dot on the subject, a hairline leader, a label
function annot(ctx, o) {
  const k = clamp(o.k == null ? 1 : o.k);
  if (k <= .01) return;
  ctx.save(); ctx.globalAlpha *= clamp(k * 1.3);
  const [px, py] = o.pt, [lx, ly] = o.lbl;
  const e = easeOut(k);
  ctx.strokeStyle = rgba(o.col || PALG.cyan, .55); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(lerp(px, lx, e), lerp(py, ly, e)); ctx.stroke();
  circle(ctx, px, py, 6); ctx.fillStyle = rgba(o.col || PALG.cyan, .95); ctx.fill();
  circle(ctx, px, py, 13 + 4 * Math.sin(o.t * 5)); ctx.strokeStyle = rgba(o.col || PALG.cyan, .35); ctx.lineWidth = 1.6; ctx.stroke();
  if (o.text) {
    ctx.font = '700 34px Poppins'; ctx.textBaseline = 'middle';
    ctx.textAlign = o.align || 'left';
    ctx.fillStyle = rgba(o.col || PALG.cyan, .98);
    ctx.fillText(o.text, lx + (o.align === 'right' ? -10 : 12) * 1, ly);
  }
  if (o.sub) {
    ctx.font = '400 24px Lora'; ctx.textAlign = o.align || 'left';
    ctx.fillStyle = 'rgba(238,243,250,.62)';
    ctx.fillText(o.sub, lx + (o.align === 'right' ? -10 : 12), ly + 38);
  }
  ctx.restore();
}


// The canonical closing frame. Shot 0 opens on it and shot 10 ends on it, so the
// film's last frame and first frame are the same drawing.
function heroFrame(ctx, t, o = {}) {
  // same plate, same camera parameters, at the head and at the tail of the film
  drawPlate(ctx, 'hero', t, { z: o.z == null ? 1.10 : o.z, cx: 700, cy: o.cy == null ? 760 : o.cy, x: o.x || 0, rot: o.rot || 0 });
  practical(ctx, 380, 520, 760, PALG.amber, .055);
  lightSweep(ctx, t, { a: .055, speed: .13, phase: o.phase || 0 });
  plateScrim(ctx, { top: .40, bot: .30, side: .40 });
}

// =====================================================================
// 0 — HOOK. the mesh, in the dark, turning.
// =====================================================================
SHOTS.push({ start: SHs(0), end: SHs(1), tr: 'cut', draw(ctx, lt, t) {
  const k = ease(lt / 5.9);
  heroFrame(ctx, t, { z: 1.10 + .10 * k, cy: 760 + 40 * k, x: -40 * k, rot: -.012 * k });
  // the click lands and the teeth flash
  const ck = t - ENT('hook_gear');
  if (ck >= 0 && ck < 1.8) {
    const p = clamp(ck / 1.8);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (1 - p) * .55;
    glowOrb(ctx, 560, 745, 220 + p * 420, PALG.gold, .35 * (1 - p));
    ctx.restore();
    // one hairline ring, not a shockwave
    ctx.save(); ctx.globalAlpha = (1 - p) * .5;
    circle(ctx, 560, 745, 90 + p * 300);
    ctx.lineWidth = 2 * (1 - p); ctx.strokeStyle = rgba(PALG.gold, .8); ctx.stroke();
    ctx.restore();
  }
  // identification, right side, out of the plate's busy area
  const idK = clamp((lt - .35) / .8);
  ctx.save(); ctx.globalAlpha = .78 * idK;
  microLabel(ctx, 'ISSUS COLEOPTRATUS', 1012, 236, { align: 'right', size: 19, a: .85, track: 3.4 });
  microLabel(ctx, 'NYMPH · 5 MM', 1012, 274, { align: 'right', size: 19, a: .55, track: 3.4, col: rgba(PALG.cyan, .95) });
  ctx.restore();
  // the invitation to look, right where the teeth are
  const hk = clamp((lt - 1.6) / .6);
  if (hk > .01) annot(ctx, { pt: [700, 780], lbl: [150, 500], k: hk, t, text: 'a gear, on a leg', sub: '10–12 tapered teeth', align: 'left', col: PALG.gold });
  tagAt(ctx, t);
}});

// =====================================================================
// 1 — SCALE. five millimetres. then one metre.
// =====================================================================
SHOTS.push({ start: SHs(1), end: SHs(2), tr: 'push', draw(ctx, lt, t) {
  const cut = 2.1;
  if (lt < cut) {
    // ---- A: the animal itself, small in frame, measured.
    const k = ease(lt / cut);
    drawPlate(ctx, 'scale', t, { z: 1.06 + .08 * k, cx: 470, cy: 900, x: -24 * k, sat: .72 });
    lightSweep(ctx, t, { a: .05, speed: .17, phase: .3 });
    plateScrim(ctx, { top: .45, bot: .45, side: .35 });
    const jk = easeOut(clamp(lt / .7));
    // caliper jaws: two cyan rules closing on the body
    const bx = 250, by = 1010, bw = 330 * jk, bh = 250 * jk;
    focusBox(ctx, { x: bx, y: by - bh * .5, w: bw, h: bh, k: 1, L: 34, col: PALG.cyan, label: '' });
    const lk = clamp((lt - .5) / .5);
    ctx.save(); ctx.globalAlpha = lk;
    text(ctx, '5 mm', bx + bw / 2, by - bh * .5 - 34, 40, 'rgba(238,243,250,.96)', 'rgba(4,8,12,.7)', 7, 'Poppins', 700);
    microLabel(ctx, 'BODY LENGTH · 4.9–5.2 MM', bx, by + bh * .5 + 44, { size: 17, a: .55, track: 2.6 });
    ctx.restore();
  } else {
    // ---- B: the same jump, against a metre.
    const k = ease((lt - cut) / (SHs(2) - SHs(1) - cut));
    drawPlate(ctx, 'scale', t, { z: 1.20 + .10 * k, cy: 1180, x: 40 * k, alpha: .82, sat: .72 });
    plateScrim(ctx, { top: .5, bot: .5, side: .55 });
    practical(ctx, 200, 300, 700, PALG.amber, .10);
    // the metre: a gold rule down the frame, drawing in
    const drawK = easeOut(clamp((lt - cut - .1) / .9));
    const y0 = 1400, y1 = 330;
    ctx.save(); ctx.globalAlpha = .9;
    ctx.strokeStyle = rgba(PALG.gold, .42); ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(868, y0); ctx.lineTo(868, lerp(y0, y1, drawK)); ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const yy = lerp(y0, y1, i / 10);
      if (yy < lerp(y0, y1, drawK)) continue;
      const big = i % 5 === 0;
      ctx.beginPath(); ctx.moveTo(868, yy); ctx.lineTo(868 - (big ? 46 : 24), yy);
      ctx.lineWidth = big ? 2.6 : 1.3; ctx.strokeStyle = rgba(PALG.gold, big ? .68 : .30); ctx.stroke();
    }
    ctx.restore();
    const lk = clamp((lt - cut - .5) / .6);
    ctx.save(); ctx.globalAlpha = lk;
    text(ctx, '1 m', 760, 800, 104, PALG.gold, 'rgba(4,8,12,.72)', 10, 'Poppins', 700);
    microLabel(ctx, 'JUMP DISTANCE', 760, 868, { align: 'center', size: 18, a: .5, track: 3.4 });
    ctx.restore();
    // and the animal, at the same scale, barely visible at the bottom
    const ak = clamp((lt - cut - .25) / .6);
    ctx.save(); ctx.globalAlpha = ak * .95;
    focusBox(ctx, { x: 386, y: 1290, w: 60, h: 44, k: ak, L: 14, lw: 2, col: PALG.amber });
    microLabel(ctx, 'THE SAME ANIMAL', 386, 1350, { size: 16, a: .45, track: 2.4 });
    ctx.restore();
  }
  tagAt(ctx, t);
}});

// =====================================================================
// 2 — ARC. the jump, with the numbers.
// =====================================================================
SHOTS.push({ start: SHs(2), end: SHs(3), tr: 'punch', draw(ctx, lt, t) {
  const k = ease(lt / 3.8);
  const jt = ENT('jump') - SHs(2);
  const launch = clamp((lt - jt + .35) / .6);
  drawPlate(ctx, 'arc', t, { z: 1.14 + .12 * k, cy: 800 - 60 * k, x: -30 + 30 * k, rot: -.01, sat: .55 });
  plateScrim(ctx, { top: .45, bot: .38 });
  lightSweep(ctx, t, { a: .07, speed: .21, phase: .5 });
  // speed streaks: the only "effect" on the plate, drawn as a few clean lines
  if (launch > .02) {
    const a = .42 * launch * (1 - clamp((lt - jt - .4) / .8));
    ctx.save(); ctx.globalAlpha = a;
    for (let i = 0; i < 7; i++) {
      const yy = 1240 - i * 46, len = 150 + (i % 3) * 110;
      const g = ctx.createLinearGradient(250, 0, 250 - len, 0);
      g.addColorStop(0, rgba(PALG.gold, .55)); g.addColorStop(1, rgba(PALG.gold, 0));
      ctx.fillStyle = g; ctx.fillRect(250 - len, yy, len, 3.5);
    }
    ctx.restore();
  }
  // the trace, drawn behind the animal as a thin gold line with a moving dot
  const trK = clamp((lt - jt + .3) / 1.5);
  if (trK > 0) {
    const P = [[240, 1290], [430, 700], [700, 470], [900, 900]];
    ctx.save();
    ctx.beginPath();
    const pts = [];
    for (let i = 0; i <= 80; i++) {
      const u = i / 80 * trK;
      let x, y;
      if (u < .33) { const v = u / .33; x = lerp(P[0][0], P[1][0], v); y = lerp(P[0][1], P[1][1], v * v); }
      else if (u < .66) { const v = (u - .33) / .33; x = lerp(P[1][0], P[2][0], v); y = lerp(P[1][1], P[2][1], 1 - (1 - v) * (1 - v)); }
      else { const v = (u - .66) / .34; x = lerp(P[2][0], P[3][0], v); y = lerp(P[2][1], P[3][1], v * v); }
      pts.push([x, y]);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.lineWidth = 3; ctx.strokeStyle = rgba(PALG.gold, .42); ctx.setLineDash([]); ctx.stroke();
    const last = pts[pts.length - 1];
    glowOrb(ctx, last[0], last[1], 60, PALG.gold, .30);
    circle(ctx, last[0], last[1], 6); ctx.fillStyle = PALG.gold; ctx.fill();
    ctx.restore();
  }
  // measured readouts, low and right, stacked like an instrument panel
  const r1 = clamp((lt - jt - .1) / .5);
  readout(ctx, { x: 566, y: 1010, w: 430, label: 'take-off speed', value: '3.9 m/s', k: r1, col: PALG.gold });
  const r2 = clamp((lt - jt - .55) / .5);
  readout(ctx, { x: 566, y: 1110, w: 430, label: 'in', value: '≈ 2 ms', k: r2, col: PALG.ink });
  const r3 = clamp((lt - jt - 1.0) / .5);
  readout(ctx, { x: 566, y: 1210, w: 430, label: 'acceleration', value: '≈ 400 g', k: r3, col: PALG.ink });
  // the arc peak snaps a bracket on when it passes
  const pk = clamp((lt - jt - 1.5) / .5);
  if (pk > 0) {
    ctx.save(); ctx.globalAlpha = pk * .8;
    ctx.setLineDash([4, 10]); ctx.lineWidth = 1.6; ctx.strokeStyle = rgba(PALG.gold, .5);
    ctx.beginPath(); ctx.moveTo(700, 470); ctx.lineTo(700, 1420); ctx.stroke(); ctx.setLineDash([]);
    microLabel(ctx, 'PEAK', 700, 440, { align: 'center', size: 16, a: .55, track: 3, col: rgba(PALG.gold, .9) });
    ctx.restore();
  }
  tagAt(ctx, t, 'trajectory from measured values');
}});

// =====================================================================
// 3 — SYNC. both legs, one instant, or the jump spins out.
// =====================================================================
SHOTS.push({ start: SHs(3), end: SHs(4), tr: 'cut', draw(ctx, lt, t) {
  const spinAt = ENT('spin') - SHs(3), stripAt = ENT('strip') - SHs(3);
  drawPlate(ctx, 'gear_macro', t, { z: 1.08 + .06 * ease(lt / 7.7), cx: 620, cy: 880, alpha: .55, blur: 2.5 });
  plateScrim(ctx, { top: .55, bot: .45 });
  ctx.save(); ctx.fillStyle = 'rgba(5,8,13,.45)'; ctx.fillRect(0, 0, W, H); ctx.restore();

  if (lt < spinAt) {
    // ---- A: the timing problem, as an instrument.
    const k = clamp(lt / .6);
    ctx.save(); ctx.globalAlpha = k;
    microLabel(ctx, 'BOTH LEGS · ONE INSTANT', 540, 560, { align: 'center', size: 21, a: .62, track: 3.6, col: rgba(PALG.cyan, .95) });
    const ax0 = 170, ax1 = 910, ay = 760;
    ctx.strokeStyle = 'rgba(238,243,250,.18)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(ax0, ay); ctx.lineTo(ax1, ay); ctx.stroke();
    for (let i = 0; i <= 12; i++) {
      const xx = lerp(ax0, ax1, i / 12);
      ctx.beginPath(); ctx.moveTo(xx, ay - 5); ctx.lineTo(xx, ay + 5);
      ctx.strokeStyle = 'rgba(238,243,250,.14)'; ctx.stroke();
    }
    const drift = kf(lt, [[0, 0], [3.2, 170]]);
    const pulseL = 400, pulseR = 400 + drift;
    for (const [xx, col, lab] of [[pulseL, PALG.amber, 'LEFT'], [pulseR, PALG.cyan, 'RIGHT']]) {
      glowOrb(ctx, xx, ay, 74, col, .22);
      rrect(ctx, xx - 7, ay - 64, 14, 128, 7); ctx.fillStyle = rgba(col, .96); ctx.fill();
      microLabel(ctx, lab, xx, ay + 92, { align: 'center', size: 16, a: .62, track: 2.4 });
    }
    if (drift > 40) {
      ctx.strokeStyle = rgba(PALG.coral, .85); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(pulseL, ay - 116); ctx.lineTo(pulseR, ay - 116); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(pulseL, ay - 126); ctx.lineTo(pulseL, ay - 106);
      ctx.moveTo(pulseR, ay - 126); ctx.lineTo(pulseR, ay - 106); ctx.stroke();
      text(ctx, 'Δt', (pulseL + pulseR) / 2, ay - 158, 42, PALG.coral, 'rgba(4,8,12,.6)', 6, 'Poppins', 700);
      const dk = clamp((drift - 40) / 80);
      ctx.save(); ctx.globalAlpha *= dk;
      microLabel(ctx, 'MISMATCH, AND THE JUMP ROTATES', 540, ay + 206, { align: 'center', size: 19, a: .85, track: 2.6, col: rgba(PALG.coral, .95) });
      ctx.restore();
    }
    ctx.restore();
  } else if (lt < stripAt) {
    // ---- B: what a mismatch looks like.
    const q = clamp((lt - spinAt) / (stripAt - spinAt));
    ctx.save(); ctx.fillStyle = 'rgba(5,8,13,.55)'; ctx.fillRect(0, 0, W, H); ctx.restore();
    ctx.save(); ctx.globalAlpha = clamp((lt - spinAt) / .3);
    const R = 250 * q;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.arc(540, 880, R + i * 54, q * 6 + i * 1.2, q * 6 + i * 1.2 + 1.7);
      ctx.lineWidth = 4 - i; ctx.strokeStyle = rgba(PALG.coral, .55 - i * .12); ctx.stroke();
    }
    text(ctx, 'spins out', 540, 1240, 58, PALG.coral, 'rgba(4,8,12,.7)', 8, 'Poppins', 700);
    ctx.restore();
  } else {
    // ---- C: nature's answer: a curved strip of teeth.
    const k = clamp((lt - stripAt) / .7);
    const e = easeOut(k);
    drawPlate(ctx, 'gear_macro', t, { z: 1.10 + .10 * e, cx: 620, cy: 880, alpha: .95 });
    plateScrim(ctx, { top: .45, bot: .45 });
    // trace the strip with an arc and mark every tooth
    ctx.save(); ctx.globalAlpha = e;
    const cx0 = 660, cy0 = 880, rr = 430;
    for (let i = 0; i < 11; i++) {
      const a = -1.25 + i * .21;
      const x = cx0 + Math.cos(a) * rr, y = cy0 + Math.sin(a) * rr * 1.28;
      const kk = clamp((e - i * .045) / .3);
      if (kk <= 0) continue;
      ctx.globalAlpha = e * kk;
      circle(ctx, x, y, 5.5); ctx.fillStyle = rgba(PALG.cyan, .95); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx0, cy0); ctx.lineTo(x, y);
      ctx.strokeStyle = rgba(PALG.cyan, .16); ctx.lineWidth = 1; ctx.stroke();
    }
    ctx.restore();
    const lk = clamp((lt - stripAt - .3) / .5);
    ctx.save(); ctx.globalAlpha = lk;
    text(ctx, 'a curved gear strip', 540, 1330, 50, 'rgba(238,243,250,.96)', 'rgba(4,8,12,.7)', 7, 'Poppins', 700);
    microLabel(ctx, 'CUT INTO THE MATING FACE OF EACH HIND LEG', 540, 1384, { align: 'center', size: 17, a: .55, track: 2.6 });
    ctx.restore();
  }
  tagAt(ctx, t);
}});

// =====================================================================
// 4 — MICRO. ten to twelve teeth. thirty microseconds.
// =====================================================================
SHOTS.push({ start: SHs(4), end: SHs(5), tr: 'cut', draw(ctx, lt, t) {
  const lock = ENT('micros') - SHs(4);
  const k = ease(lt / 6.2);
  drawPlate(ctx, 'gear_macro', t, { z: 1.16 + .18 * k, cx: 640, cy: 860, rot: -.02, x: -30 * k });
  plateScrim(ctx, { top: .42, bot: .50 });
  practical(ctx, 700, 500, 620, PALG.gold, .10);
  lightSweep(ctx, t, { a: .07, speed: .18, phase: .2 });

  // count the teeth as they pass: a tick per tooth, 10-12 of them
  const tk = clamp((lt - (ENT('teeth') - SHs(4))) / .5);
  if (tk > .01) {
    ctx.save(); ctx.globalAlpha = tk * (1 - clamp((lt - lock) / .3));
    for (let i = 0; i < 4; i++) {
      const a = -.5 + i * .30;
      const x = 640 + Math.cos(a - .3) * 380, y = 860 + Math.sin(a - .3) * 430;
      ctx.beginPath(); ctx.moveTo(300, 990); ctx.lineTo(x, y);
      ctx.strokeStyle = rgba(PALG.cyan, .35); ctx.lineWidth = 1.4; ctx.stroke();
      circle(ctx, x, y, 7); ctx.fillStyle = rgba(PALG.cyan, .95); ctx.fill();
    }
    ctx.restore();
    ctx.save(); ctx.globalAlpha = tk;
    microLabel(ctx, '10–12 TAPERED TEETH', 92, 1000, { size: 23, a: .88, track: 3.6, col: PALG.cyan });
    microLabel(ctx, '350–400 µm STRIP · ISSUS NYMPH', 92, 1046, { size: 18, a: .50, track: 2.6 });
    ctx.restore();
  }

  // the lock: a single hot event, then the number
  const lk2 = lt - lock;
  if (lk2 >= 0 && lk2 < .5) {
    const p = clamp(lk2 / .5);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    glowOrb(ctx, 660, 880, 180 + p * 520, PALG.gold, .34 * (1 - p));
    ctx.restore();
  }
  const ck = clamp((lk2 - .10) / .45);
  if (ck > 0) {
    ctx.save();
    ctx.fillStyle = rgrad(ctx, 540, 860, 720, [[0, 'rgba(5,8,13,.90)'], [.55, 'rgba(5,8,13,.66)'], [1, 'rgba(5,8,13,0)']]);
    ctx.fillRect(0, 300, W, 1240);
    ctx.restore();
    numCard(ctx, { x: 540, y: 800, value: 30, size: 320, unit: 'µs', col: PALG.gold, label: 'LEG SYNC', k: ck, labelSize: 36, plate: false });
    const sk = clamp((lk2 - .60) / .5);
    ctx.save(); ctx.globalAlpha = sk;
    microLabel(ctx, 'MEASURED · 21–30 µs', 540, 1050, { align: 'center', size: 23, a: .80, track: 4 });
    microLabel(ctx, 'FASTER THAN ONE FRAME OF ANY NORMAL CAMERA', 540, 1096, { align: 'center', size: 16, a: .42, track: 2.4 });
    ctx.restore();
  }
  tagAt(ctx, t);
}});

// =====================================================================
// 5 — PROOF. pull one leg of a dead insect; both fire.
// =====================================================================
SHOTS.push({ start: SHs(5), end: SHs(6), tr: 'cut', draw(ctx, lt, t) {
  const dead = ENT('dead') - SHs(5);
  const pull = clamp(lt / dead);
  const fired = lt >= dead ? clamp((lt - dead) / .25) : 0;
  drawPlate(ctx, 'proof', t, { z: 1.05 + .05 * ease(lt / 7.1), cy: 900, sat: .62 });
  plateScrim(ctx, { top: .45, bot: .42 });
  // a slow cyan scan line crossing the specimen, like a lab bench readout
  const sy = lerp(400, 1320, (Math.sin(lt * .5 - 1.2) * .5 + .5));
  ctx.save(); ctx.globalAlpha = .18;
  const g = ctx.createLinearGradient(0, sy - 90, 0, sy + 90);
  g.addColorStop(0, 'rgba(58,212,190,0)'); g.addColorStop(.5, 'rgba(58,212,190,.5)'); g.addColorStop(1, 'rgba(58,212,190,0)');
  ctx.fillStyle = g; ctx.fillRect(0, sy - 90, W, 180);
  ctx.restore();

  // the probe is already in the plate; annotate it
  const pk = clamp((lt - .4) / .6);
  if (pk > .01) {
    annot(ctx, { pt: [330, 830], lbl: [150, 640], k: pk * (1 - fired * .5), t, text: 'one leg', sub: 'pulled', col: PALG.cyan });
  }
  // the pin in the thorax
  const pinK = clamp((lt - .9) / .5);
  if (pinK > .01) {
    annot(ctx, { pt: [540, 690], lbl: [790, 560], k: pinK, t, text: 'pinned', sub: 'no nerve signal', align: 'left', col: PALG.cyan });
  }
  // both legs fire: two brackets snap open on the hind legs
  if (fired > 0) {
    const e = easeOut(fired);
    ctx.save(); ctx.globalAlpha = (1 - clamp((lt - dead - 2.2) / .6)) * .95;
    for (const [x, y, w, h] of [[330, 830, 150, 190], [740, 830, 150, 190]]) {
      focusBox(ctx, { x: x - w * e / 2, y: y - h * e / 2, w: w * e, h: h * e, k: 1, L: 26, col: PALG.gold });
    }
    ctx.restore();
    const l2 = clamp((lt - dead - .1) / .4);
    ctx.save(); ctx.globalAlpha = l2 * (1 - clamp((lt - dead - 2.4) / .6));
    text(ctx, 'BOTH LEGS FIRE', 540, 1230, 62, PALG.gold, 'rgba(4,8,12,.72)', 9, 'Poppins', 700);
    microLabel(ctx, 'PURE MECHANICS · A GEAR, NOT A NERVE', 540, 1294, { align: 'center', size: 18, a: .62, track: 2.8 });
    ctx.restore();
  }
  tagAt(ctx, t, 'specimen re-enactment');
}});

// =====================================================================
// 6 — TWIST. it throws the gears away.
// =====================================================================
SHOTS.push({ start: SHs(6), end: SHs(7), tr: 'punch', draw(ctx, lt, t) {
  const twist = ENT('twist') - SHs(6), thr = ENT('throw') - SHs(6), adultAt = ENT('adult') - SHs(6);
  // A: the shell
  const shellA = 1 - clamp((lt - adultAt + .4) / .6);
  if (shellA > .01) {
    drawPlate(ctx, 'twist', t, { z: 1.06 + .10 * ease(lt / 6.2), cy: 860, alpha: shellA, sat: .78 });
    plateScrim(ctx, { top: .42, bot: .45 });
    // the falling teeth in the plate get a slow drift down as the shell cracks
    const fk = clamp((lt - thr) / 1.6);
    if (fk > .01) {
      ctx.save(); ctx.globalAlpha = fk * .8;
      for (let i = 0; i < 6; i++) {
        const x = 380 + i * 60, y = 1180 + fk * (200 + i * 30);
        ctx.save(); ctx.translate(x, y); ctx.rotate(fk * 2 + i);
        gearStrip3(ctx, { x: 0, y: 0, r: 26, teeth: 7, rot: 0, span: 1.3, open: 1, alpha: .85, col: PALG.gold, rim: PALG.cyan });
        ctx.restore();
      }
      ctx.restore();
    }
    const lk = clamp((lt - twist) / .5);
    ctx.save(); ctx.globalAlpha = lk * shellA;
    text(ctx, 'the gears are shed', 540, 1300, 46, 'rgba(238,243,250,.95)', 'rgba(4,8,12,.7)', 7, 'Poppins', 700);
    ctx.restore();
  }
  // B: the adult, and the empty plate where the gear was
  const ak = clamp((lt - adultAt) / .6);
  if (ak > .01) {
    drawPlate(ctx, 'adult', t, { z: 1.06 + .06 * ease(clamp((lt - adultAt) / 2.4)), cy: 920, alpha: ak, sat: .72 });
    plateScrim(ctx, { top: .45, bot: .45 });
    practical(ctx, 760, 620, 560, PALG.gold, .10 * ak);
    const ek = clamp((lt - adultAt - .4) / .5);
    if (ek > .01) {
      ctx.save(); ctx.globalAlpha = ek;
      // the hind leg joint, empty
      const px = 660, py = 980;
      circle(ctx, px, py, 30 + 4 * Math.sin(t * 4)); ctx.strokeStyle = rgba(PALG.coral, .75); ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px - 20, py - 20); ctx.lineTo(px + 20, py + 20); ctx.strokeStyle = rgba(PALG.coral, .55); ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px + 20, py - 20); ctx.lineTo(px - 20, py + 20); ctx.stroke();
      microLabel(ctx, 'NO GEAR', px + 56, py - 12, { size: 26, a: .95, track: 4, col: PALG.coral });
      microLabel(ctx, 'THE ADULT MOULTS THE STRIP AWAY', px + 56, py + 40, { size: 17, a: .55, track: 2.4 });
      ctx.restore();
    }
  }
  tagAt(ctx, t);
}});

// =====================================================================
// 7 — INSIGHT. moult, repair, friction, and a longer jump.
// =====================================================================
SHOTS.push({ start: SHs(7), end: SHs(8), tr: 'cut', draw(ctx, lt, t) {
  const moult = ENT('moult') - SHs(7), fric = ENT('friction') - SHs(7), further = ENT('further') - SHs(7);
  // A: the young can regrow; the adult cannot
  if (lt < 5.2) {
    drawPlate(ctx, 'scale', t, { z: 1.1, cx: 520, cy: 900, alpha: .28, blur: 4 });
    plateScrim(ctx, { top: .5, bot: .45 });
    ctx.save(); ctx.fillStyle = 'rgba(5,8,13,.55)'; ctx.fillRect(0, 0, W, H); ctx.restore();
    const k = clamp(lt / .6);
    ctx.save(); ctx.globalAlpha = k;
    // five instars as five measured ticks, growing
    const bx = 130, by = 1220, bw = 820;
    microLabel(ctx, 'FIVE MOULTS, FIVE NEW GEARS', bx, by - 250, { size: 24, a: .9, track: 3.8, col: PALG.gold });
    for (let i = 0; i < 5; i++) {
      const kk = clamp((lt - i * .38) / .45);
      if (kk <= 0) continue;
      const x = bx + i * 186, h = 80 + i * 40;
      ctx.save(); ctx.globalAlpha = k * kk;
      rrect(ctx, x - 22, by - h * kk, 44, h * kk, 8);
      const g = ctx.createLinearGradient(0, by - h, 0, by);
      g.addColorStop(0, rgba(PALG.gold, .85)); g.addColorStop(1, rgba(PALG.amber, .18));
      ctx.fillStyle = g; ctx.fill();
      microLabel(ctx, String(i + 1), x, by + 52, { align: 'center', size: 18, a: .5, track: 0 });
      // a gear mark
      ctx.save(); ctx.translate(x, by - h * kk - 34);
      gear3(ctx, { x: 0, y: 0, r: 22 + i * 2.5, teeth: 9, rot: i, key: PALG.gold, bounce: PALG.cyan, spokes: 0, depth: .2 });
      ctx.restore();
      ctx.restore();
    }
    // the adult bar, crossed out
    const ak = clamp((lt - 2.6) / .6);
    if (ak > .01) {
      ctx.save(); ctx.globalAlpha = k * ak;
      const ax = 150, ay = 1290;
      rrect(ctx, ax - 22, ay - 70, 44, 70, 8); ctx.fillStyle = 'rgba(232,100,82,.85)'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(ax - 40, ay - 90); ctx.lineTo(ax + 40, ay - 10);
      ctx.strokeStyle = PALG.coral; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.stroke();
      microLabel(ctx, 'ADULT · CANNOT REPAIR A BROKEN ONE', ax + 70, ay - 36, { size: 23, a: .92, track: 2.6, col: PALG.coral });
      ctx.restore();
    }
    // the honest label for the why
    ctx.restore();
  } else if (lt < further - .25) {
    // B: friction. two surfaces, contact only.
    drawPlate(ctx, 'gear_macro', t, { z: 1.25, cx: 640, cy: 860, alpha: .32, blur: 3 });
    ctx.save(); ctx.fillStyle = 'rgba(5,8,13,.55)'; ctx.fillRect(0, 0, W, H); ctx.restore();
    const k = clamp((lt - 5.2) / .6);
    ctx.save(); ctx.globalAlpha = k;
    ctx.translate(540, 900);
    for (const side of [-1, 1]) {
      ctx.save(); ctx.rotate(side * .26);
      rrect(ctx, -54, side * 34 - 54, 108, 340, 44);
      const g = ctx.createLinearGradient(0, side * 34, 0, side * 34 + 300);
      g.addColorStop(0, 'rgba(36,50,68,.98)'); g.addColorStop(1, 'rgba(9,14,21,.98)');
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = rgba(PALG.cyan, .40); ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
    }
    for (let i = 0; i < 5; i++) {
      const a = -1.2 + i * .6;
      ctx.beginPath(); ctx.arc(0, 0, 78 + i * 24, a, a + .95);
      ctx.lineWidth = 3; ctx.strokeStyle = rgba(PALG.cyan, .26 + .12 * Math.sin(lt * 16 + i)); ctx.stroke();
    }
    glowOrb(ctx, 0, 0, 180, PALG.cyan, .16);
    ctx.restore();
    const lk = clamp((lt - 5.6) / .5);
    ctx.save(); ctx.globalAlpha = lk;
    text(ctx, 'friction', 540, 1300, 58, PALG.cyan, 'rgba(4,8,12,.7)', 8, 'Poppins', 700);
    microLabel(ctx, 'NO GEARS · CONTACT ALONE', 540, 1358, { align: 'center', size: 18, a: .55, track: 3 });
    ctx.restore();
  } else {
    // C: and it jumps further. measured, side by side.
    const k = clamp((lt - further + .25) / .6);
    drawPlate(ctx, 'adult_jump', t, { z: 1.16 + .08 * ease(clamp((lt - further) / 2)), cy: 860, alpha: .55 });
    plateScrim(ctx, { top: .5, bot: .5 });
    ctx.save(); ctx.globalAlpha = k;
    const bx = 170, bw = 620;
    microLabel(ctx, 'PEAK SPEED', bx, 660, { size: 19, a: .5, track: 3 });
    microLabel(ctx, 'NYMPH', bx, 730, { size: 20, a: .6, track: 2.6, col: rgba(PALG.amber, .95) });
    bar(ctx, { x: bx, y: 762, w: bw * .71, h: 20, k: clamp((lt - further) / .55), col: PALG.amber });
    text(ctx, '3.9 m/s', bx + bw + 34, 762 + 12, 34, PALG.ink, 'rgba(0,0,0,.55)', 6, 'Poppins', 700, 'left');
    microLabel(ctx, 'ADULT', bx, 862, { size: 20, a: .6, track: 2.6, col: rgba(PALG.gold, .95) });
    bar(ctx, { x: bx, y: 894, w: bw, h: 20, k: clamp((lt - further - .22) / .55), col: PALG.gold });
    text(ctx, '5.5 m/s', bx + bw + 34, 894 + 12, 34, PALG.ink, 'rgba(0,0,0,.55)', 6, 'Poppins', 700, 'left');
    const dk = clamp((lt - further - .55) / .5);
    ctx.save(); ctx.globalAlpha = k * dk;
    microLabel(ctx, 'DISTANCE', bx, 1000, { size: 19, a: .5, track: 3 });
    text(ctx, '1.0 m', bx + 30, 1064, 40, PALG.amber, 'rgba(0,0,0,.5)', 5, 'Poppins', 700, 'left');
    text(ctx, '1.1 m', bx + 322, 1064, 40, PALG.gold, 'rgba(0,0,0,.5)', 5, 'Poppins', 700, 'left');
    ctx.restore();
    ctx.restore();
  }
  tagAt(ctx, t, lt < 5.2 ? 'hypothesis · why the gears are lost' : (lt > further - .25 ? 'measured values' : ''));
}});

// =====================================================================
// 8 — PAYOFF. 1957 saw it. 2013 filmed it.
// =====================================================================
SHOTS.push({ start: SHs(8), end: SHs(9), tr: 'cut', draw(ctx, lt, t) {
  const y57 = ENT('y1957') - SHs(8), y13 = ENT('y2013') - SHs(8), cam = ENT('cam') - SHs(8);
  // ---- 1957: the drawing, described the way a plate caption describes it
  const out57 = clamp((lt - y13) / .6);
  if (out57 < 1) {
    ctx.save(); ctx.globalAlpha = (1 - out57);
    // deep paper: cold, unstyled, no photograph at all
    ctx.fillStyle = vgrad(ctx, 0, H, [[0, '#0a0f16'], [.5, '#0d141d'], [1, '#070b11']]);
    ctx.fillRect(0, 0, W, H);
    // a very faint photograph of the same joint, as if it were the reference the
    // engraver worked from - desaturated almost to nothing
    drawPlate(ctx, 'gear_macro', t, { z: 1.26, cx: 600, cy: 780, alpha: .10 * (1 - out57), gray: 1 });
    const k = clamp((lt - y57 + .5) / .9);
    const lk = easeOut(k);
    // the drawing itself: a measured bracket around the joint, drawn with a
    // draftsman's line, and a caption
    ctx.save(); ctx.globalAlpha *= lk;
    // three hairlines: the limb axis, the mesh line, and the tooth pitch
    ctx.strokeStyle = 'rgba(238,243,250,.34)'; ctx.lineWidth = 1.4;
    ctx.setLineDash([7, 9]);
    ctx.beginPath(); ctx.moveTo(120, 900); ctx.lineTo(960, 860); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(600, 420); ctx.lineTo(640, 1340); ctx.stroke();
    ctx.setLineDash([]);
    // the bracket
    ctx.strokeStyle = 'rgba(247,195,95,.55)'; ctx.lineWidth = 2;
    const bx0 = 300, by0 = 560, bx1 = 800, by1 = 1180, L = 46;
    for (const [cx2, cy2, dx, dy] of [[bx0, by0, 1, 1], [bx1, by0, -1, 1], [bx0, by1, 1, -1], [bx1, by1, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(cx2 + dx * L, cy2); ctx.lineTo(cx2, cy2); ctx.lineTo(cx2, cy2 + dy * L); ctx.stroke();
    }
    // tiny tooth-pitch ticks marching along the mesh line
    for (let i = 0; i < 11; i++) {
      const yy = 640 + i * 46;
      ctx.beginPath(); ctx.moveTo(620, yy); ctx.lineTo(660, yy + 4);
      ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(247,195,95,.35)'; ctx.stroke();
    }
    ctx.restore();
    // the year, as type
    const kk = clamp((lt - y57) / .6);
    ctx.save(); ctx.globalAlpha *= kk;
    text(ctx, '1957', 540, 520, 180, 'rgba(238,243,250,.90)', 'rgba(0,0,0,0)', 0, 'Lora', 700);
    microLabel(ctx, 'DESCRIBED · NOT UNDERSTOOD', 540, 632, { align: 'center', size: 20, a: .70, track: 5.4 });
    ctx.restore();
    // the caption block, in the voice of a paper
    const ck = clamp((lt - y57 - .5) / .7);
    ctx.save(); ctx.globalAlpha *= ck * .9;
    ctx.font = '400 25px Lora'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(238,243,250,.62)';
    ctx.fillText('“a row of minute teeth on the', 120, 1270);
    ctx.fillText('hind femur” — the whole note', 120, 1310);
    microLabel(ctx, 'FIG. 12 · THE FEMORAL ORGAN', 120, 1364, { size: 16, a: .45, track: 3 });
    ctx.restore();
    ctx.restore();
  }
  // ---- 2013: the same object, filmed
  const in13 = clamp((lt - y13) / .6);
  if (in13 > .01) {
    drawPlate(ctx, 'gear_macro', t, { z: 1.14 + .10 * clamp((lt - y13) / 3.2), cx: 640, cy: 860, alpha: in13 });
    plateScrim(ctx, { top: .46, bot: .45 });
    practical(ctx, 660, 520, 680, PALG.gold, .12 * in13);
    // camera brackets + timecode
    const bk = clamp((lt - y13 - .15) / .5);
    ctx.save(); ctx.globalAlpha = in13 * bk;
    const bx0 = 120, by0 = 430, bx1 = 960, by1 = 1390, L = 52;
    ctx.strokeStyle = rgba(PALG.cyan, .55); ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (const [cx, cy, dx, dy] of [[bx0, by0, 1, 1], [bx1, by0, -1, 1], [bx0, by1, 1, -1], [bx1, by1, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(cx + dx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * L); ctx.stroke();
    }
    for (let i = 1; i < 20; i++) {
      ctx.beginPath(); ctx.moveTo(bx0 + i * 42, by1); ctx.lineTo(bx0 + i * 42, by1 - (i % 5 ? 10 : 20));
      ctx.strokeStyle = rgba(PALG.cyan, .20); ctx.lineWidth = 1.3; ctx.stroke();
    }
    microLabel(ctx, 'HIGH-SPEED CAMERA', bx0 + 8, by0 - 36, { size: 19, a: .62, track: 2.8, col: rgba(PALG.cyan, .95) });
    const tc = Math.max(0, Math.round((lt - y13) * 400)) % 40;
    text(ctx, `t = ${String(tc).padStart(2, '0')} µs`, bx1 - 6, by0 - 36, 28, rgba(PALG.gold, .95), 'rgba(0,0,0,0)', 0, 'Poppins', 700, 'right');
    ctx.restore();
    const kk = clamp((lt - y13 - .1) / .6);
    ctx.save(); ctx.globalAlpha = in13 * kk;
    text(ctx, '2013', 540, 320, 150, 'rgba(247,195,95,.95)', 'rgba(0,0,0,0)', 0, 'Lora', 700);
    microLabel(ctx, 'FILMED AND MEASURED', 540, 404, { align: 'center', size: 20, a: .68, track: 6, col: rgba(PALG.gold, .95) });
    ctx.restore();
  }
  // ---- the proof of the mechanism, as a lockup over the measured plate
  const ck = clamp((lt - cam) / .8);
  if (ck > .01) {
    drawPlate(ctx, 'gear_macro', t, { z: 1.22 + .04 * ease(clamp((lt - cam) / 2)), cx: 640, cy: 800, alpha: ck });
    plateScrim(ctx, { top: .50, bot: .50 });
    ctx.save(); ctx.globalAlpha = ck;
    // three measured numbers, locked in a row, under a hairline
    const y0 = 930;
    // a soft plate behind the numbers so they never fight the teeth
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = rgrad(ctx, 540, y0 + 20, 700, [[0, 'rgba(4,7,12,.94)'], [.52, 'rgba(4,7,12,.80)'], [.82, 'rgba(4,7,12,.30)'], [1, 'rgba(4,7,12,0)']]);
    ctx.fillRect(0, y0 - 260, W, 620);
    ctx.restore();
    ctx.strokeStyle = 'rgba(247,195,95,.45)'; ctx.lineWidth = 2;
    const lw2 = 300 * easeOut(ck);
    ctx.beginPath(); ctx.moveTo(540 - lw2, y0 - 92); ctx.lineTo(540 + lw2, y0 - 92); ctx.stroke();
    const cells = [['10–12', 'TEETH'], ['350–400', 'µm STRIP'], ['21–30', 'µs SYNC']];
    cells.forEach(([v, l], i) => {
      const x = 196 + i * 344;
      text(ctx, v, x, y0, 44, PALG.gold, 'rgba(0,0,0,0)', 0, 'Poppins', 700);
      microLabel(ctx, l, x, y0 + 50, { align: 'center', size: 16, a: .58, track: 2.8 });
    });
    microLabel(ctx, 'BURROWS & SUTTON · SCIENCE · 2013', 540, y0 + 130, { align: 'center', size: 16, a: .38, track: 3 });
    ctx.restore();
  }
  tagAt(ctx, t);
}});

// =====================================================================
// 9 — LOOP. back to the teeth, now we know what they are.
// =====================================================================
SHOTS.push({ start: SHs(9), end: SHs(10), tr: 'cut', draw(ctx, lt, t) {
  // a hard cut to the opening plate, already moving, so the loop reads as one
  // continuous camera move rather than a reset
  const k = ease(clamp(lt / (SHs(10) - SHs(9))));
  drawPlate(ctx, 'hero', t, { z: 1.10 + .10 * (1 - k), cx: 700, cy: 760 + 40 * (1 - k), x: -40 * (1 - k), rot: -.012 * (1 - k) });
  lightSweep(ctx, t, { a: .06, speed: .13 });
  plateScrim(ctx, { top: .40, bot: .30, side: .40 });
  const ck = t - ENT('look');
  if (ck >= 0 && ck < 1.6) {
    const p = clamp(ck / 1.6);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    glowOrb(ctx, 560, 745, 160 + p * 300, PALG.gold, .26 * (1 - p));
    ctx.restore();
  }
  const idK = clamp((lt - .1) / .6);
  ctx.save(); ctx.globalAlpha = .78 * idK;
  microLabel(ctx, 'ISSUS COLEOPTRATUS', 1012, 236, { align: 'right', size: 19, a: .85, track: 3.4 });
  microLabel(ctx, 'NYMPH · 5 MM', 1012, 274, { align: 'right', size: 19, a: .55, track: 3.4, col: rgba(PALG.cyan, .95) });
  ctx.restore();
  tagAt(ctx, t);
}});

// =====================================================================
// 10 — OUTRO. the wide frame, the facts, the card, and the exact loop frame.
// =====================================================================
SHOTS.push({ start: SHs(10), end: DUR, tr: 'dip', draw(ctx, lt, t) {
  const cardIn = 4.2, cardOut = 9.6, back = 10.6;
  // ---- A: the animal, living its life, while the facts land
  if (lt < back + .9) {
    const fade = 1 - clamp((lt - back) / .9);
    drawPlate(ctx, 'scale', t, { z: 1.04 + .05 * ease(lt / 12), cx: 480, cy: 880, alpha: .95 * fade });
    plateScrim(ctx, { top: .5, bot: .45 });
    lightSweep(ctx, t, { a: .05, speed: .09, phase: .7 });
    const facts = [
      { t0: .4, t1: 3.4, a: '12,000+ SPECIES', b: 'of planthopper, and counting', col: PALG.gold },
      { t0: 3.6, t1: cardIn - .5, a: 'GEARS IN OTHER FAMILIES', b: 'seen in other Fulgoroidea nymphs — measured only in Issus', col: PALG.cyan },
    ];
    for (const f of facts) {
      const k = Math.min(clamp((lt - f.t0) / .6), 1 - clamp((lt - f.t1) / .6));
      if (k <= 0) continue;
      ctx.save(); ctx.globalAlpha = k * .95;
      microLabel(ctx, f.a, 84, 520, { size: 27, a: .96, track: 4, col: f.col });
      ctx.font = '400 24px Lora'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(238,243,250,.60)';
      ctx.fillText(f.b, 84, 566);
      ctx.restore();
    }
  }
  // ---- B: the title card
  const tk = Math.min(clamp((lt - cardIn) / .8), 1 - clamp((lt - cardOut) / .8));
  if (tk > .01) {
    ctx.save(); ctx.globalAlpha = tk;
    ctx.fillStyle = 'rgba(5,8,13,.80)'; ctx.fillRect(0, 0, W, H);
    practical(ctx, 540, 900, 900, PALG.amber, .10);
    const lk = easeOut(clamp((lt - cardIn - .1) / 1.0));
    ctx.strokeStyle = 'rgba(247,195,95,.42)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(540 - 320 * lk, 800); ctx.lineTo(540 + 320 * lk, 800); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(540 - 320 * lk, 1150); ctx.lineTo(540 + 320 * lk, 1150); ctx.stroke();
    text(ctx, 'PLANTHOPPER', 540, 912, 88, 'rgba(238,243,250,.97)', 'rgba(0,0,0,0)', 0, 'Poppins', 700);
    text(ctx, 'GEARS', 540, 1024, 158, PALG.gold, 'rgba(0,0,0,0)', 0, 'Poppins', 700);
    microLabel(ctx, 'ISSUS COLEOPTRATUS · NYMPH', 540, 1210, { align: 'center', size: 21, a: .70, track: 5.2 });
    microLabel(ctx, 'BURROWS & SUTTON · SCIENCE · 2013', 540, 1254, { align: 'center', size: 17, a: .44, track: 3.2 });
    ctx.save(); ctx.globalAlpha = tk * .55;
    microLabel(ctx, 'ALL ANATOMY IS AN ILLUSTRATION, NOT LABORATORY FOOTAGE', 540, 1610, { align: 'center', size: 15, a: .85, track: 2.2 });
    ctx.restore();
    ctx.restore();
  }
  // ---- C: the hero returns on exactly the frame the film opened with.
  //      Same plate, same framing, same light, no overlays: the last frame of the
  //      film IS frame 0, so the loop is invisible when it repeats.
  if (lt >= back) {
    const k = clamp((lt - back) / .9);
    ctx.save(); ctx.globalAlpha = k;
    heroFrame(ctx, t, { z: 1.10, cy: 760, phase: .62 });
    ctx.restore();
    return;
  }
  tagAt(ctx, t);
}});
