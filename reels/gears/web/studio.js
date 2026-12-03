// ---------- STUDIO: the visual language of "Planthopper Gears" ----------
// A macro-photography look built from gradients, not from line art. Everything
// here is a pure function of time so any frame can be re-rendered alone.
//
// palette (from the brief)
//   Obsidian #0D121A   Slate #141D2B   Chitin Amber #D98A32
//   Arthrodial Cyan #3AD4BE   Spine Gold #F7C35F   Limit Coral #E86452
//   Ink #EEF3FA
const PALG = {
  obs: '#0D121A', slate: '#141D2B', amber: '#D98A32', cyan: '#3AD4BE',
  gold: '#F7C35F', coral: '#E86452', ink: '#EEF3FA',
  amberDim: '#8a5520', cyanDim: '#1e7d72',
};
const rgbOf = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const rgba = (h, a) => { const [r, g, b] = rgbOf(h); return `rgba(${r},${g},${b},${a})`; };
const PAL_RGB = Object.fromEntries(Object.entries(PALG).map(([k, v]) => [k, rgbOf(v)]));

// ---------- light ----------
function vgrad(ctx, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach(([p, c]) => g.addColorStop(p, c));
  return g;
}
function rgrad(ctx, x, y, r, stops) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(1, r));
  stops.forEach(([p, c]) => g.addColorStop(p, c));
  return g;
}
// a soft practical light: the thing that makes a dark frame feel photographed
function practical(ctx, x, y, r, col = PALG.amber, a = .30) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = rgrad(ctx, x, y, r, [[0, rgba(col, a)], [.35, rgba(col, a * .45)], [1, rgba(col, 0)]]);
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}
// a shaft of light through dust, chopped by a slow shimmer
function shaft(ctx, x, y0, wTop, wBot, len, a, rot = 0) {
  if (a <= 0) return;
  ctx.save(); ctx.translate(x, y0); ctx.rotate(rot);
  const g = ctx.createLinearGradient(0, 0, 0, len);
  g.addColorStop(0, `rgba(255,232,190,${a})`);
  g.addColorStop(.45, `rgba(255,220,170,${a * .38})`);
  g.addColorStop(1, 'rgba(255,220,170,0)');
  ctx.fillStyle = g; ctx.beginPath();
  ctx.moveTo(-wTop / 2, 0); ctx.lineTo(wTop / 2, 0);
  ctx.lineTo(wBot / 2, len); ctx.lineTo(-wBot / 2, len); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function glowOrb(ctx, x, y, r, col, a) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = rgrad(ctx, x, y, r, [[0, rgba(col, a)], [.55, rgba(col, a * .30)], [1, rgba(col, 0)]]);
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
}
// shallow-depth-of-field bokeh: rings with a soft edge, additive
function bokehField(ctx, t, o = {}) {
  const n = o.n || 16, R = rng(o.seed || 7), col = o.col || '#D98A32';
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const bx = (R() * 1.4 - .2) * W, by = (R() * 1.2 - .1) * H;
    const r = (o.r || 90) * (.35 + R() * 1.5);
    const a = (o.a || .10) * (.4 + .6 * Math.abs(Math.sin(t * .21 + R() * TAU)));
    const dx = Math.sin(t * .13 + i) * 14, dy = Math.cos(t * .17 + i * 1.7) * 10;
    const g = ctx.createRadialGradient(bx + dx, by + dy, r * .55, bx + dx, by + dy, r);
    g.addColorStop(0, rgba(col, 0)); g.addColorStop(.82, rgba(col, a * .55)); g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx + dx, by + dy, r, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// ---------- gears: 3D relief, drawn the way a real object sits under light ----------
// The trick that makes flat canvas shapes read as machined metal is not a
// gradient fill: it is drawing the SAME silhouette once per light direction,
// offset by a couple of pixels, and letting the layers stack. A gear gets
//   shadow -> body -> per-tooth extrusion (a darker copy nudged toward the
//   lower-right) -> key rim (nudged up-left) -> cool bounce -> specular.
// That reads dimensional at any scale and costs no real 3D.
function gearPath(ctx, cx, cy, R, teeth, rot, depth = .17, tip = .32) {
  const rRoot = R * (1 - depth), step = TAU / teeth, pts = [];
  const at = (ang, rr) => [cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr];
  for (let i = 0; i < teeth; i++) {
    const a = rot + i * step, h = step * .5;
    pts.push(at(a - h * .98, rRoot));
    pts.push(at(a - h * .80, rRoot + (R - rRoot) * .30));
    pts.push(at(a - h * tip, R * .97));
    pts.push(at(a - h * tip * .52, R));
    pts.push(at(a + h * tip * .52, R));
    pts.push(at(a + h * tip, R * .97));
    pts.push(at(a + h * .80, rRoot + (R - rRoot) * .30));
    pts.push(at(a + h * .98, rRoot));
  }
  path(ctx, pts);
}
function gear3(ctx, o) {
  const { x, y, r, teeth = 24, rot = 0, alpha = 1, depth = .16, tip = .32 } = o;
  const key = o.key || PALG.gold, bounce = o.bounce || PALG.cyan;
  const edge = o.edge || '#2a3a4d';
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y);

  // cast shadow: the wheel sits ON a surface
  ctx.save();
  ctx.filter = 'blur(26px)';
  ctx.fillStyle = 'rgba(0,0,0,.72)';
  ctx.beginPath(); ctx.ellipse(r * .10, r * .20, r * 1.02, r * .98, 0, 0, TAU); ctx.fill();
  ctx.restore();

  const dx = r * .020, dy = r * .026;      // the extrusion offset (light from upper-left)

  // extruded side wall: body silhouette pushed down-right, in dark slate
  ctx.save();
  gearPath(ctx, dx * 2.4, dy * 2.4, r, teeth, rot, depth, tip);
  const wall = ctx.createLinearGradient(-r, -r, r, r);
  if (o.cool) { wall.addColorStop(0, '#39485c'); wall.addColorStop(.5, '#16202c'); wall.addColorStop(1, '#060a10'); }
  else { wall.addColorStop(0, '#5a3d22'); wall.addColorStop(.5, '#241708'); wall.addColorStop(1, '#070403'); }
  ctx.fillStyle = wall; ctx.fill();
  ctx.restore();

  // the top face: chitin, not steel. warm brown-black with an amber sheen
  gearPath(ctx, 0, 0, r, teeth, rot, depth, tip);
  const face = ctx.createRadialGradient(-r * .34, -r * .40, r * .06, 0, 0, r * 1.02);
  face.addColorStop(0, o.cool ? '#55687d' : '#7d5a33');
  face.addColorStop(.42, o.cool ? '#2b3849' : '#3a2a18');
  face.addColorStop(.80, o.cool ? '#131c27' : '#1a1209');
  face.addColorStop(1, o.cool ? '#090f16' : '#0a0704');
  ctx.fillStyle = face; ctx.fill();

  // the key light: a warm falloff over the upper-left of the face
  ctx.save(); gearPath(ctx, 0, 0, r, teeth, rot, depth, tip); ctx.clip('evenodd');
  ctx.fillStyle = rgrad(ctx, -r * .45, -r * .50, r * .95, [[0, 'rgba(255,226,176,.30)'], [.55, 'rgba(255,210,150,.07)'], [1, 'rgba(255,210,150,0)']]);
  ctx.fillRect(-r, -r, r * 2, r * 2);
  // the cool bounce from the lower right
  ctx.fillStyle = rgrad(ctx, r * .52, r * .58, r * .9, [[0, 'rgba(58,212,190,.20)'], [1, 'rgba(58,212,190,0)']]);
  ctx.fillRect(-r, -r, r * 2, r * 2);
  // machining rings, very faint
  for (let i = 1; i <= 3; i++) {
    ctx.beginPath(); ctx.arc(0, 0, r * (.30 + i * .17), 0, TAU);
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(200,225,240,.05)'; ctx.stroke();
  }
  ctx.restore();

  // per-tooth relief: the lit flank of every tooth, and the shadowed flank
  const step = TAU / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = rot + i * step, h = step * .5, rRoot = r * (1 - depth);
    // lit leading flank (toward the key, i.e. up-left of the tooth)
    ctx.beginPath();
    ctx.moveTo(Math.cos(a - h * .80) * rRoot, Math.sin(a - h * .80) * rRoot);
    ctx.lineTo(Math.cos(a - h * tip) * r * .97, Math.sin(a - h * tip) * r * .97);
    ctx.lineTo(Math.cos(a - h * tip * .52) * r, Math.sin(a - h * tip * .52) * r);
    ctx.lineWidth = Math.max(1.6, r * .014); ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(key, .55); ctx.stroke();
    // shadowed trailing flank
    ctx.beginPath();
    ctx.moveTo(Math.cos(a + h * .80) * rRoot, Math.sin(a + h * .80) * rRoot);
    ctx.lineTo(Math.cos(a + h * tip) * r * .97, Math.sin(a + h * tip) * r * .97);
    ctx.lineWidth = Math.max(1.4, r * .012);
    ctx.strokeStyle = 'rgba(4,8,14,.85)'; ctx.stroke();
  }

  // cool bounce on the opposite rim
  ctx.save();
  gearPath(ctx, 0, 0, r, teeth, rot, depth, tip);
  ctx.lineWidth = Math.max(1.2, r * .008);
  ctx.strokeStyle = rgba(bounce, .42); ctx.stroke();
  ctx.restore();

  // hub: recessed, with a lit lip
  ctx.beginPath(); ctx.arc(0, 0, r * .235, 0, TAU);
  const hub = ctx.createRadialGradient(-r * .06, -r * .07, r * .02, 0, 0, r * .235);
  hub.addColorStop(0, o.cool ? '#3a4a5d' : '#5c4227'); hub.addColorStop(.7, o.cool ? '#101823' : '#180f06'); hub.addColorStop(1, '#050a10');
  ctx.fillStyle = hub; ctx.fill();
  ctx.lineWidth = Math.max(2, r * .018); ctx.strokeStyle = rgba(key, .48); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r * .085, 0, TAU);
  ctx.fillStyle = rgba(bounce, .50); ctx.fill();
  glowOrb(ctx, 0, 0, r * .16, bounce, .20);

  // spokes: cut through to the dark, each with a lit inner edge
  const spokes = o.spokes == null ? 5 : o.spokes;
  for (let i = 0; i < spokes; i++) {
    const a0 = rot + i * TAU / spokes, a1 = a0 + TAU / spokes * .46;
    ctx.beginPath();
    ctx.arc(0, 0, r * .66, a0, a1);
    ctx.arc(0, 0, r * .26, a1, a0, true); ctx.closePath();
    ctx.fillStyle = 'rgba(4,7,12,.94)'; ctx.fill();
    ctx.lineWidth = Math.max(1.2, r * .010); ctx.strokeStyle = 'rgba(150,185,215,.16)'; ctx.stroke();
  }
  ctx.restore();
}
// a curved strip of teeth: the planthopper's gear is an arc cut into the femur,
// so the plate under it is the leg itself, lit like the rest of the body.
function gearStrip3(ctx, o) {
  const { x, y, r, teeth = 11, rot = 0, span = 1.9, open = 1, alpha = 1 } = o;
  const key = o.col || PALG.gold, bounce = o.rim || PALG.cyan;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y);
  const a0 = rot - span / 2 * open, a1 = rot + span / 2 * open;
  const step = (a1 - a0) / Math.max(1, teeth);
  const rRoot = r * .80;
  // the femur plate
  ctx.beginPath();
  ctx.arc(0, 0, rRoot * 1.04, a0 - step * .6, a1 + step * .6);
  ctx.arc(0, 0, rRoot * .46, a1 + step * .6, a0 - step * .6, true); ctx.closePath();
  const pg = ctx.createRadialGradient(-r * .3, -r * .35, r * .1, 0, 0, r * 1.1);
  pg.addColorStop(0, '#4b5e73'); pg.addColorStop(.5, '#1d2a38'); pg.addColorStop(1, '#080d14');
  ctx.fillStyle = pg; ctx.fill();
  ctx.lineWidth = Math.max(1.4, r * .012); ctx.strokeStyle = rgba(key, .28); ctx.stroke();
  // teeth, each with a lit leading edge and a dark trailing edge
  for (let i = 0; i < teeth; i++) {
    const a = a0 + step * (i + .5), w = step * .26;
    const p = [
      [Math.cos(a - step * .48) * rRoot * 1.02, Math.sin(a - step * .48) * rRoot * 1.02],
      [Math.cos(a - w) * r, Math.sin(a - w) * r],
      [Math.cos(a + w) * r, Math.sin(a + w) * r],
      [Math.cos(a + step * .48) * rRoot * 1.02, Math.sin(a + step * .48) * rRoot * 1.02],
    ];
    path(ctx, p);
    const mid = (p[0][0] + p[3][0]) / 2, midy = (p[0][1] + p[3][1]) / 2;
    const tg = ctx.createLinearGradient(mid, midy, (p[1][0] + p[2][0]) / 2, (p[1][1] + p[2][1]) / 2);
    tg.addColorStop(0, '#131d28'); tg.addColorStop(1, o.warm ? '#6b5232' : '#3a4b5f');
    ctx.fillStyle = tg; ctx.fill();
    ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); ctx.lineTo(p[1][0], p[1][1]); ctx.lineTo(p[2][0], p[2][1]);
    ctx.lineWidth = Math.max(1.8, r * .016); ctx.strokeStyle = rgba(key, .92); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(p[3][0], p[3][1]); ctx.lineTo(p[2][0], p[2][1]);
    ctx.lineWidth = Math.max(1.2, r * .010); ctx.strokeStyle = 'rgba(3,6,10,.9)'; ctx.stroke();
  }
  ctx.restore();
}


// A femur with the gear strip cut into its mating edge. `side` = +1 the strip
// faces right, -1 it faces left. Teeth index from -1..1 along the arc.
// A macro view of one mating face: a chitin limb whose edge carries a row of
// big tapered teeth. `dir` = +1 the teeth point right, -1 they point left.
// The limb runs OFF frame, which is what makes the scale read as a micrograph.
function meshFace(ctx, o) {
  const { x, y, dir = 1, teeth = 9, alpha = 1, phase = 0 } = o;
  const R = o.R || 470;              // radius of the tooth roots
  const h = o.h || 120;              // tooth height
  const span = o.span || 1.62;       // how much of the arc is visible
  const key = o.key || PALG.gold;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.scale(dir, 1);
  // limb body: a mass whose inner edge is the root arc, running off to -x
  const a0 = -span / 2, a1 = span / 2;
  // the limb fills the frame behind the mating edge: no straight cut, because a
  // macro photograph of a 5 mm animal never shows the end of a limb
  ctx.beginPath();
  ctx.arc(0, 0, R, a1, a0, true);
  ctx.lineTo(-1700, Math.sin(a0) * R - 1500);
  ctx.lineTo(-1900, 0);
  ctx.lineTo(-1700, Math.sin(a1) * R + 1500);
  ctx.closePath();
  // the limb falls away from the mating edge into pure shadow
  const bg = ctx.createLinearGradient(-220, 0, 0, 0);
  bg.addColorStop(0, '#05080c');
  bg.addColorStop(.55, '#0b1119');
  bg.addColorStop(.86, '#18222f');
  bg.addColorStop(1, '#243242');
  ctx.fillStyle = bg; ctx.fill();
  ctx.save(); ctx.clip();
  // light pooling at the mating edge
  ctx.fillStyle = rgrad(ctx, 0, 0, R + 260, [[0, 'rgba(255,190,112,.16)'], [.55, 'rgba(255,180,100,.05)'], [1, 'rgba(255,180,100,0)']]);
  ctx.fillRect(-1600, -R - 300, 1800, 2 * R + 600);
  // the limb's surface grain: fine, slightly wavy striations
  for (let i = 0; i < 16; i++) {
    const yy = -R + i * (2 * R / 15);
    ctx.beginPath();
    for (let k = 0; k <= 10; k++) {
      const xx = -1500 + k * 150;
      const yv = yy + Math.sin(k * .9 + i * 1.7) * 7;
      k ? ctx.lineTo(xx, yv) : ctx.moveTo(xx, yv);
    }
    ctx.lineWidth = 1.8; ctx.strokeStyle = `rgba(190,214,235,${.028 + (i % 4) * .010})`; ctx.stroke();
  }
  // rim light along the root arc
  ctx.beginPath(); ctx.arc(0, 0, R - 3, a0, a1);
  ctx.lineWidth = 6; ctx.strokeStyle = rgba(key, .30); ctx.stroke();
  ctx.restore();
  // teeth: taller in the middle of the arc, shorter at the ends, so the strip
  // reads as a curve cut into a limb rather than a row of identical flags
  const step = span / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = a0 + step * (i + .5) + phase;
    const w = step * .30;
    const taper = .62 + .38 * Math.cos((a / (span / 2)) * Math.PI * .5);
    const hh = h * taper;
    const rT = R + hh * .55;
    const p = [
      [Math.cos(a - step * .47) * (R - 6), Math.sin(a - step * .47) * (R - 6)],
      [Math.cos(a - w * 2.1) * (R + h * .18), Math.sin(a - w * 2.1) * (R + h * .18)],
      [Math.cos(a - w) * rT, Math.sin(a - w) * rT],
      [Math.cos(a - w * .34) * (R + hh), Math.sin(a - w * .34) * (R + hh)],
      [Math.cos(a + w * .34) * (R + hh), Math.sin(a + w * .34) * (R + hh)],
      [Math.cos(a + w) * rT, Math.sin(a + w) * rT],
      [Math.cos(a + w * 2.1) * (R + h * .18), Math.sin(a + w * 2.1) * (R + h * .18)],
      [Math.cos(a + step * .47) * (R - 6), Math.sin(a + step * .47) * (R - 6)],
    ];
    path(ctx, p);
    const tg = ctx.createLinearGradient(Math.cos(a) * R, Math.sin(a) * R, Math.cos(a) * (R + hh), Math.sin(a) * (R + hh));
    tg.addColorStop(0, '#2c1e0d');
    tg.addColorStop(.5, '#6d4d22');
    tg.addColorStop(1, '#b98a3d');
    ctx.fillStyle = tg; ctx.fill();
    // the lit flank (facing the key) and the shadow side
    ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); ctx.lineTo(p[2][0], p[2][1]); ctx.lineTo(p[3][0], p[3][1]); ctx.lineTo(p[4][0], p[4][1]);
    ctx.lineWidth = 3.6; ctx.lineJoin = 'round'; ctx.strokeStyle = rgba(key, .92); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(p[7][0], p[7][1]); ctx.lineTo(p[6][0], p[6][1]); ctx.lineTo(p[5][0], p[5][1]);
    ctx.lineWidth = 2.6; ctx.strokeStyle = 'rgba(6,4,2,.92)'; ctx.stroke();
  }
  ctx.restore();
}

// ---------- the animal ----------
// A planthopper nymph in profile, facing +x in local units (body ~1.0 long).
// Everything is drawn in local units and scaled by `s` px/unit.
function legChain(ctx, hip, angs, lens, col, lw, o = {}) {
  let p = hip;
  const pts = [p];
  for (let i = 0; i < angs.length; i++) {
    p = [p[0] + Math.cos(angs[i]) * lens[i], p[1] + Math.sin(angs[i]) * lens[i]];
    pts.push(p);
  }
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]));
  ctx.lineWidth = lw * 1.9; ctx.strokeStyle = 'rgba(2,5,9,.55)'; ctx.stroke();
  ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.stroke();
  if (o.rim) { ctx.lineWidth = lw * .34; ctx.strokeStyle = o.rim; ctx.stroke(); }
  ctx.restore();
  return pts;
}
// o.cock: 0 = fully extended (jump), 1 = fully cocked. `g`: gear visibility.
function nymph(ctx, o) {
  const s = o.s || 300, flip = o.flip || 1, cock = o.cock == null ? .85 : o.cock;
  const lw = o.lw || s * .026;
  ctx.save(); ctx.globalAlpha *= (o.alpha == null ? 1 : o.alpha);
  ctx.translate(o.x, o.y); ctx.scale(s * flip, s);
  ctx.rotate(o.lean || 0);
  const body = o.body || '#1b2738', rimc = o.rim || '#D98A32';
  const gx = o.gearX == null ? .02 : o.gearX, gy = o.gearY == null ? .02 : o.gearY;

  // ---- far side legs (behind the body, darker) ----
  const farCol = 'rgba(14,20,30,.95)', farRim = 'rgba(217,138,50,.22)';
  const hindA = lerp(-2.85, -1.02, 1 - cock);   // femur: cocked points up-back
  const hindB = lerp(1.15, .52, 1 - cock);      // tibia folds down
  legChain(ctx, [-.05, .05], [hindA, hindB, .95], [.34, .46, .13], farCol, lw * .82, { rim: farRim });
  legChain(ctx, [.10, .06], [1.75, 1.25, .9], [.26, .30, .10], farCol, lw * .62, { rim: farRim });
  legChain(ctx, [.19, .05], [1.55, 1.15, .9], [.22, .26, .09], farCol, lw * .55, { rim: farRim });

  // ---- abdomen ----
  const ab = ctx.createLinearGradient(0, -.20, 0, .22);
  ab.addColorStop(0, 'rgba(52,72,96,.98)'); ab.addColorStop(.45, body); ab.addColorStop(1, 'rgba(9,14,22,1)');
  ctx.beginPath();
  ctx.moveTo(.16, -.10);
  ctx.bezierCurveTo(.02, -.22, -.36, -.20, -.60, -.02);
  ctx.bezierCurveTo(-.70, .05, -.64, .13, -.44, .15);
  ctx.bezierCurveTo(-.16, .19, .07, .14, .17, .04);
  ctx.closePath();
  ctx.fillStyle = ab; ctx.fill();
  // segment ridges
  ctx.save(); ctx.clip();
  for (let i = 1; i <= 5; i++) {
    const x = .12 - i * .13;
    ctx.beginPath(); ctx.moveTo(x + .03, -.24); ctx.quadraticCurveTo(x - .05, 0, x + .05, .20);
    ctx.lineWidth = s * .006; ctx.strokeStyle = 'rgba(160,190,210,.20)'; ctx.stroke();
  }
  ctx.fillStyle = rgrad(ctx, -.30, -.10, .42, [[0, 'rgba(255,224,180,.20)'], [1, 'rgba(255,224,180,0)']]);
  ctx.fillRect(-.8, -.3, .9, .6);
  ctx.restore();
  // dorsal rim light
  ctx.beginPath(); ctx.moveTo(.14, -.105);
  ctx.bezierCurveTo(.0, -.215, -.36, -.195, -.59, -.018);
  ctx.lineWidth = s * .011; ctx.strokeStyle = rgba(rimc, .55); ctx.stroke();

  // ---- thorax + head ----
  ctx.beginPath(); ctx.ellipse(.24, -.045, .17, .135, -.18, 0, TAU);
  const th = ctx.createLinearGradient(.10, -.16, .34, .08);
  th.addColorStop(0, 'rgba(70,92,118,1)'); th.addColorStop(1, 'rgba(12,18,28,1)');
  ctx.fillStyle = th; ctx.fill();
  ctx.beginPath(); ctx.ellipse(.42, -.075, .105, .085, -.28, 0, TAU);
  ctx.fillStyle = '#243349'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(.42, -.075, .105, .085, -.28, 0, TAU);
  ctx.lineWidth = s * .008; ctx.strokeStyle = rgba(rimc, .40); ctx.stroke();
  // eye
  circle(ctx, .465, -.10, .026); ctx.fillStyle = '#0a1018'; ctx.fill();
  circle(ctx, .472, -.108, .009); ctx.fillStyle = rgba(PALG.cyan, .9); ctx.fill();
  // beak
  ctx.beginPath(); ctx.moveTo(.47, -.02); ctx.lineTo(.52, .10); ctx.lineTo(.45, .04); ctx.closePath();
  ctx.fillStyle = '#101724'; ctx.fill();
  // antennae
  ctx.beginPath(); ctx.moveTo(.50, -.13); ctx.quadraticCurveTo(.60, -.22, .66, -.16);
  ctx.lineWidth = s * .008; ctx.strokeStyle = 'rgba(190,210,225,.5)'; ctx.stroke();
  // wing buds (nymph)
  if (o.wings !== false) {
    ctx.beginPath(); ctx.moveTo(.16, -.12);
    ctx.quadraticCurveTo(-.06, -.30, -.34, -.17);
    ctx.quadraticCurveTo(-.10, -.08, .16, -.12); ctx.closePath();
    ctx.fillStyle = 'rgba(120,150,175,.22)'; ctx.fill();
    ctx.lineWidth = s * .006; ctx.strokeStyle = 'rgba(200,225,240,.35)'; ctx.stroke();
  }

  // ---- hip plate + the gear ----
  ctx.beginPath(); ctx.ellipse(gx, gy, .072, .062, .15, 0, TAU);
  ctx.fillStyle = '#0d1520'; ctx.fill();
  ctx.lineWidth = s * .008; ctx.strokeStyle = rgba(rimc, .45); ctx.stroke();
  if (o.gearShow > .01) {
    ctx.save();
    ctx.rotate((o.gearRot || 0));
    ctx.translate(gx, gy);
    ctx.scale(1 / s, 1 / s);                     // gear() works in px
    gear3(ctx, { x: 0, y: 0, r: s * .085, teeth: 11, rot: 0, alpha: o.gearShow, col: PALG.amber, rim: PALG.cyan, spokes: 0 });
    ctx.restore();
  }

  // ---- near hind leg: the jump lever ----
  const pts = legChain(ctx, [gx + .01, gy + .02], [hindA, hindB, .95], [.34, .46, .13],
    'rgba(30,42,58,1)', lw, { rim: rgba(rimc, .70) });
  // the femur plate that carries the gear strip, seen edge-on
  if (o.stripShow > .01) {
    const a = hindA;
    ctx.save(); ctx.translate(gx, gy); ctx.rotate(0); ctx.scale(1 / s, 1 / s);
    gearStrip3(ctx, {
      x: Math.cos(a) * s * .17, y: Math.sin(a) * s * .17, r: s * .10,
      teeth: 10, rot: a + Math.PI / 2, span: 1.35, open: o.stripShow, alpha: o.stripShow,
    });
    ctx.restore();
  }
  // tarsus claws
  const foot = pts[pts.length - 1];
  for (const d of [-.5, .5]) {
    ctx.beginPath(); ctx.moveTo(foot[0], foot[1]);
    ctx.lineTo(foot[0] + Math.cos(hindB + d * .55) * .05, foot[1] + Math.sin(hindB + d * .55) * .05);
    ctx.lineWidth = lw * .55; ctx.strokeStyle = 'rgba(215,190,150,.7)'; ctx.stroke();
  }
  ctx.restore();
  return pts[pts.length - 1];
}
// the adult: bigger, wings swept back, and the hip plate is empty
function adult(ctx, o) {
  const s = o.s || 300, flip = o.flip || 1;
  const lw = o.lw || s * .028;
  ctx.save(); ctx.globalAlpha *= (o.alpha == null ? 1 : o.alpha);
  ctx.translate(o.x, o.y); ctx.scale(s * flip, s); ctx.rotate(o.lean || 0);
  const rimc = o.rim || PALG.gold;
  const farCol = 'rgba(16,23,34,.95)';
  legChain(ctx, [-.02, .05], [-2.95, 1.10, .95], [.40, .55, .15], farCol, lw * .8, { rim: rgba(rimc, .25) });
  legChain(ctx, [.12, .06], [1.75, 1.25, .9], [.30, .36, .11], farCol, lw * .6);
  legChain(ctx, [.22, .05], [1.55, 1.15, .9], [.26, .32, .10], farCol, lw * .55);

  // abdomen, longer and flatter than the nymph
  const ab = ctx.createLinearGradient(0, -.22, 0, .24);
  ab.addColorStop(0, 'rgba(60,78,102,.98)'); ab.addColorStop(.5, '#182332'); ab.addColorStop(1, '#080d15');
  ctx.beginPath();
  ctx.moveTo(.18, -.11);
  ctx.bezierCurveTo(.02, -.24, -.44, -.22, -.70, -.03);
  ctx.bezierCurveTo(-.80, .05, -.72, .14, -.50, .17);
  ctx.bezierCurveTo(-.18, .21, .08, .15, .19, .05);
  ctx.closePath(); ctx.fillStyle = ab; ctx.fill();
  ctx.save(); ctx.clip();
  for (let i = 1; i <= 6; i++) {
    const x = .14 - i * .15;
    ctx.beginPath(); ctx.moveTo(x + .03, -.26); ctx.quadraticCurveTo(x - .05, 0, x + .05, .22);
    ctx.lineWidth = s * .005; ctx.strokeStyle = 'rgba(170,195,215,.18)'; ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.moveTo(.16, -.115);
  ctx.bezierCurveTo(.0, -.235, -.44, -.215, -.69, -.028);
  ctx.lineWidth = s * .012; ctx.strokeStyle = rgba(rimc, .60); ctx.stroke();

  // wings: two translucent swept blades with veins
  for (const [k, a] of [[0, -.035], [1, .015]]) {
    ctx.save(); ctx.translate(.12 - k * .04, -.14 - k * .015); ctx.rotate(-.06 + a);
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-.28, -.10, -.66, -.04, -.86, .10);
    ctx.bezierCurveTo(-.60, .13, -.24, .10, 0, .02); ctx.closePath();
    ctx.fillStyle = 'rgba(150,185,205,.13)'; ctx.fill();
    ctx.lineWidth = s * .005; ctx.strokeStyle = 'rgba(210,232,245,.34)'; ctx.stroke();
    for (let v = 1; v <= 3; v++) {
      ctx.beginPath(); ctx.moveTo(-.04, .01);
      ctx.quadraticCurveTo(-.35, -.02 + v * .03, -.80, .09 + v * .012);
      ctx.lineWidth = s * .003; ctx.strokeStyle = 'rgba(210,232,245,.16)'; ctx.stroke();
    }
    ctx.restore();
  }
  // thorax, head
  ctx.beginPath(); ctx.ellipse(.26, -.05, .18, .14, -.16, 0, TAU);
  const th = ctx.createLinearGradient(.12, -.16, .38, .08);
  th.addColorStop(0, 'rgba(88,110,136,1)'); th.addColorStop(1, 'rgba(13,19,29,1)');
  ctx.fillStyle = th; ctx.fill();
  ctx.beginPath(); ctx.ellipse(.45, -.08, .11, .09, -.28, 0, TAU);
  ctx.fillStyle = '#2a3a52'; ctx.fill();
  circle(ctx, .495, -.105, .028); ctx.fillStyle = '#080d15'; ctx.fill();
  circle(ctx, .503, -.114, .0095); ctx.fillStyle = rgba(PALG.cyan, .9); ctx.fill();
  ctx.beginPath(); ctx.moveTo(.51, -.02); ctx.lineTo(.56, .11); ctx.lineTo(.49, .05); ctx.closePath();
  ctx.fillStyle = '#0e1522'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(.54, -.14); ctx.quadraticCurveTo(.66, -.24, .74, -.17);
  ctx.lineWidth = s * .008; ctx.strokeStyle = 'rgba(200,220,235,.5)'; ctx.stroke();

  // near hind leg
  legChain(ctx, [.01, .05], [-2.95, 1.10, .95], [.40, .55, .15], 'rgba(34,47,64,1)', lw, { rim: rgba(rimc, .7) });
  // the empty hip plate: this is the point of the shot
  if (o.showEmpty) {
    ctx.beginPath(); ctx.ellipse(.0, .03, .075, .065, .15, 0, TAU);
    ctx.fillStyle = '#0b1219'; ctx.fill();
    ctx.lineWidth = s * .008; ctx.strokeStyle = rgba(PALG.coral, .35 + .3 * o.showEmpty); ctx.stroke();
    ctx.save(); ctx.scale(1 / s, 1 / s);
    if (o.showEmpty > .3) {
      const k = clamp(o.showEmpty);
      ctx.globalAlpha *= k;
      ctx.strokeStyle = rgba(PALG.coral, .95); ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, s * .03, 26, -.9, .9); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(14, s * .03 - 22); ctx.lineTo(34, s * .03 - 34); ctx.stroke();
      text(ctx, 'no gears', 40, s * .03 - 44, 26, rgba(PALG.coral, .95), 'rgba(4,8,12,.6)', 6, 'Poppins', 600, 'left');
    }
    ctx.restore();
  }
  ctx.restore();
}

// ---------- type & cards ----------
const CAPS_ = '#EEF3FA';
function microLabel(ctx, str, x, y, o = {}) {
  const size = o.size || 22, a = o.a == null ? .62 : o.a;
  ctx.save(); ctx.globalAlpha *= a;
  ctx.font = `600 ${size}px Poppins`; ctx.textAlign = o.align || 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = o.col || CAPS_;
  const sp = o.track == null ? size * .18 : o.track;
  try { ctx.letterSpacing = sp + 'px'; } catch (e) {}
  ctx.fillText(str, x, y);
  try { ctx.letterSpacing = '0px'; } catch (e) {}
  ctx.restore();
}
// the honesty tag: thin rule + small caps, always bottom-left above the plate
function tag(ctx, str, x, y, o = {}) {
  const a = o.a == null ? .55 : o.a;
  if (a <= .01) return;
  ctx.save(); ctx.globalAlpha *= a;
  const size = o.size || 21;
  ctx.font = `600 ${size}px Poppins`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const w = ctx.measureText(str).width;
  ctx.strokeStyle = o.col || 'rgba(238,243,250,.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y - size * .95); ctx.lineTo(x + w, y - size * .95); ctx.stroke();
  let cx = x;
  [...str].forEach(ch => { ctx.fillStyle = o.col || 'rgba(238,243,250,.86)'; ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + size * .14; });
  ctx.restore();
}
// a big number that counts up, with a hairline box and a caption under it
function numCard(ctx, o) {
  const k = clamp(o.k == null ? 1 : o.k);
  if (k <= .001) return;
  const x = o.x, y = o.y, size = o.size || 210, a = o.alpha == null ? 1 : o.alpha;
  ctx.save(); ctx.globalAlpha *= a * clamp(k * 1.4);
  ctx.translate(x, y);
  const sc = .92 + .08 * backOut(clamp(k));
  ctx.scale(sc, sc);
  if (o.plate !== false) {
    ctx.fillStyle = rgrad(ctx, 0, 0, size * 1.5, [[0, 'rgba(5,8,13,.55)'], [1, 'rgba(5,8,13,0)']]);
    ctx.fillRect(-size * 1.6, -size * 1.4, size * 3.2, size * 2.8);
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const num = typeof o.value === 'number'
    ? (o.dec ? o.value.toFixed(o.dec) : Math.round(o.value).toLocaleString('en-US')) : o.value;
  ctx.font = `700 ${size}px Poppins`;
  ctx.shadowColor = rgba(o.col || PALG.gold, .42); ctx.shadowBlur = 60;
  ctx.fillStyle = o.col || PALG.gold; ctx.fillText(num, 0, 0);
  ctx.shadowBlur = 0;
  if (o.unit) text(ctx, o.unit, size * (String(num).length) * .30 + 8, -size * .26, size * .34, rgba(o.col || PALG.gold, .95), 'rgba(0,0,0,0)', 0, 'Poppins', 600, 'left');
  if (o.label) microLabel(ctx, o.label, 0, size * .62, { align: 'center', size: o.labelSize || 30, a: .92, track: 3 });
  if (o.sub) { ctx.font = `400 26px Lora`; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(238,243,250,.60)'; ctx.fillText(o.sub, 0, size * .62 + 46); }
  ctx.restore();
}
// a small, precise readout: label + value on a hairline row
function readout(ctx, o) {
  const a = o.a == null ? 1 : o.a, k = clamp(o.k == null ? 1 : o.k);
  if (a * k <= .01) return;
  ctx.save(); ctx.globalAlpha *= a * k;
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.font = `600 24px Poppins`;
  ctx.fillStyle = rgba(PALG.ink, .52);
  ctx.fillText(o.label, o.x, o.y);
  ctx.textAlign = 'right';
  ctx.font = `700 30px Poppins`; ctx.fillStyle = o.col || PALG.ink;
  ctx.fillText(o.value, o.x + o.w, o.y);
  ctx.strokeStyle = 'rgba(238,243,250,.13)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(o.x, o.y + 24); ctx.lineTo(o.x + o.w, o.y + 24); ctx.stroke();
  ctx.restore();
}
// a horizontal bar that grows from the left, with the metric at its tip
function bar(ctx, o) {
  const k = clamp(o.k == null ? 1 : o.k);
  if (k <= .001) return;
  ctx.save();
  const h = o.h || 14;
  rrect(ctx, o.x, o.y, o.w, h, h / 2);
  ctx.fillStyle = 'rgba(238,243,250,.10)'; ctx.fill();
  rrect(ctx, o.x, o.y, Math.max(2, o.w * easeOut(k)), h, h / 2);
  const g = ctx.createLinearGradient(o.x, 0, o.x + o.w, 0);
  g.addColorStop(0, rgba(o.col || PALG.amber, .55)); g.addColorStop(1, rgba(o.col || PALG.amber, 1));
  ctx.fillStyle = g;
  ctx.shadowColor = rgba(o.col || PALG.amber, .55); ctx.shadowBlur = 24;
  ctx.fill(); ctx.shadowBlur = 0;
  ctx.restore();
}

// ---------- sets ----------
// the dark macro stage: a cold field, a warm practical, drifting dust
function macroBG(ctx, t, o = {}) {
  ctx.fillStyle = vgrad(ctx, 0, H, [[0, '#080c13'], [.45, '#0d121a'], [1, '#05080d']]);
  ctx.fillRect(0, 0, W, H);
  practical(ctx, o.lx == null ? 320 : o.lx, o.ly == null ? 420 : o.ly, o.lr || 900, PALG.amber, o.la || .16);
  practical(ctx, o.cx2 == null ? 820 : o.cx2, o.cy2 == null ? 1500 : o.cy2, 800, PALG.cyan, o.ca || .07);
  bokehField(ctx, t, { n: 13, seed: o.seed || 3, col: PALG.amber, a: .10, r: 74 });
  // fine dust
  ctx.save(); ctx.fillStyle = 'rgba(255,236,206,.55)';
  const R = rng(o.seed || 9);
  for (let i = 0; i < 40; i++) {
    const bx = R() * W, sp = .4 + R(), ph = R() * TAU;
    const y = (H - ((t * 12 * sp + R() * H) % (H + 200))) + 100;
    ctx.globalAlpha = .10 + .22 * Math.abs(Math.sin(t * .7 + ph));
    ctx.beginPath(); ctx.arc(bx + Math.sin(t * .4 + ph) * 18, y, .9 + R() * 2.1, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
// a leaf edge lit from behind: the insect's world at 1:1
function leaf(ctx, o) {
  const { x, y, len = 900, w = 320, rot = -.12, seed = 2, lit = 1 } = o;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  const R = rng(seed);
  ctx.beginPath(); ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * .25, -w * .55, len * .72, -w * .42, len, 0);
  ctx.bezierCurveTo(len * .72, w * .30, len * .25, w * .42, 0, 0); ctx.closePath();
  const g = ctx.createLinearGradient(0, -w * .5, len, w * .4);
  g.addColorStop(0, 'rgba(22,34,30,.98)'); g.addColorStop(.5, 'rgba(16,26,26,.98)'); g.addColorStop(1, 'rgba(8,14,16,.98)');
  ctx.fillStyle = g; ctx.fill();
  // backlight through the blade
  ctx.save(); ctx.clip();
  ctx.fillStyle = rgrad(ctx, len * .55, -w * .1, len * .6, [[0, `rgba(247,195,95,${.22 * lit})`], [1, 'rgba(247,195,95,0)']]);
  ctx.fillRect(0, -w, len, w * 2);
  // veins
  for (let i = 1; i < 9; i++) {
    const k = i / 9;
    ctx.beginPath(); ctx.moveTo(len * k, 0);
    ctx.quadraticCurveTo(len * (k + .05), -w * .30 * (1 - k * .5), len * (k + .10), -w * .40 * (1 - k * .4));
    ctx.lineWidth = 1.5; ctx.strokeStyle = `rgba(247,195,95,${.10 + .08 * R()})`; ctx.stroke();
  }
  ctx.restore();
  // rim light on the silhouette
  ctx.beginPath(); ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * .25, -w * .55, len * .72, -w * .42, len, 0);
  ctx.lineWidth = 3; ctx.strokeStyle = `rgba(247,195,95,${.28 * lit})`; ctx.stroke();
  ctx.restore();
}
// the "plate": a technical sheet look used for the 1957 drawing
function plate(ctx, o) {
  const a = o.a == null ? 1 : o.a; if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  ctx.fillStyle = o.col || 'rgba(238,243,250,.045)';
  ctx.fillRect(o.x, o.y, o.w, o.h);
  ctx.strokeStyle = o.line || 'rgba(238,243,250,.13)'; ctx.lineWidth = 1.5;
  ctx.strokeRect(o.x, o.y, o.w, o.h);
  ctx.restore();
}
