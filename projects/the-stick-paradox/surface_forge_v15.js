/* =============================================================================
 * surface_forge_v15.js — procedural PBR surface library for The Stick Paradox
 *
 * Every map here is synthesised in-engine from a seeded value-noise field: albedo,
 * a real height field -> tangent-space normal map, and a roughness/AO pair derived
 * from the SAME height, so a surface that looks worn also catches the dawn correctly.
 * No external textures, no AI-generated imagery: this is geometry of light on stone.
 *
 * The point is physical believability at 1080x1920: joints that are darker AND
 * recessed AND grittier than the flag faces; plaster that is polished where a shoulder
 * has brushed it for forty years; brass that is bright on the crown of a wear pattern
 * and green in the pits; cotton that shows a weave under rim light and goes matte in
 * the middle of a fold.
 * ========================================================================== */

const TAU = Math.PI * 2;

/* ------------------------------------------------------- deterministic noise */
function hash3(x, y, z, seed) {
  let h = x * 374761393 + y * 668265263 + z * 2147483647 + seed * 1274126177;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** periodic value noise; period keeps every map tileable */
function vnoise(x, y, z, period, seed) {
  const p = Math.max(1, period | 0);
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const wrap = (i) => ((i % p) + p) % p;
  const n000 = hash3(wrap(xi), wrap(yi), wrap(zi), seed), n100 = hash3(wrap(xi + 1), wrap(yi), wrap(zi), seed);
  const n010 = hash3(wrap(xi), wrap(yi + 1), wrap(zi), seed), n110 = hash3(wrap(xi + 1), wrap(yi + 1), wrap(zi), seed);
  const n001 = hash3(wrap(xi), wrap(yi), wrap(zi + 1), seed), n101 = hash3(wrap(xi + 1), wrap(yi), wrap(zi + 1), seed);
  const n011 = hash3(wrap(xi), wrap(yi + 1), wrap(zi + 1), seed), n111 = hash3(wrap(xi + 1), wrap(yi + 1), wrap(zi + 1), seed);
  const a = n000 + (n100 - n000) * u, b = n010 + (n110 - n010) * u;
  const c = n001 + (n101 - n001) * u, d = n011 + (n111 - n011) * u;
  const ab = a + (b - a) * v, cd = c + (d - c) * v;
  return ab + (cd - ab) * w;
}
/** fbm over 2D tileable noise (z fixed) */
function fbm(u, v, oct, freq, seed, period) {
  let s = 0, amp = 0.5, tot = 0;
  for (let o = 0; o < oct; o++) {
    const f = freq * (1 << o);
    s += amp * vnoise(u * f, v * f, o * 3.7, Math.max(1, Math.round(period * (1 << o))), seed + o * 17);
    tot += amp; amp *= 0.52;
  }
  return s / tot;
}
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
const mixRGB = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];

/* ------------------------------------------------------------- canvas plumbing */
function makeCanvas(size, painter) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  painter(c.getContext('2d'), size);
  return c;
}

/**
 * Build the three maps of one material from a single height/albedo generator.
 * gen(uv) -> { h: 0..1 height, c: [r,g,b] 0..255 albedo, rough: 0..1 }
 * The normal map is a Sobel derivative of the same h field, so relief and colour
 * can never disagree, and every map tiles exactly.
 */
function forgeMaps(THREE, size, gen, opt = {}) {
  const N = opt.normalStrength ?? 2.4;
  const field = new Float32Array(size * size);
  const alb = new Uint8ClampedArray(size * size * 4);
  const rgh = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const o = gen(x / size, y / size);
      const i = y * size + x;
      field[i] = o.h;
      alb[i * 4] = o.c[0]; alb[i * 4 + 1] = o.c[1]; alb[i * 4 + 2] = o.c[2]; alb[i * 4 + 3] = 255;
      const r = clamp01(o.rough) * 255;
      rgh[i * 4] = r; rgh[i * 4 + 1] = r; rgh[i * 4 + 2] = r; rgh[i * 4 + 3] = 255;
    }
  }
  // tangent-space normals from the height field (wrap sampling keeps it tileable)
  const nrm = new Uint8ClampedArray(size * size * 4);
  const at = (x, y) => field[(((y % size) + size) % size) * size + (((x % size) + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y + 1), t = at(x, y + 1), tr = at(x + 1, y + 1);
      const l = at(x - 1, y), r = at(x + 1, y);
      const bl = at(x - 1, y - 1), b = at(x, y - 1), br = at(x + 1, y - 1);
      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * N;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * N;
      const len = Math.hypot(-dx, -dy, 1);
      const i = (y * size + x) * 4;
      nrm[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      nrm[i + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
      nrm[i + 2] = (1 / len) * 255;
      nrm[i + 3] = 255;
    }
  }
  const data = (buf, srgb) => {
    const t = new THREE.DataTexture(buf, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = opt.anisotropy ?? 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const map = data(alb, true);
  const normalMap = data(nrm, false);
  const roughnessMap = data(rgh, false);
  map.repeat = normalMap.repeat = roughnessMap.repeat = new THREE.Vector2(opt.repeat ?? 1, opt.repeat ?? 1);
  return { map, normalMap, roughnessMap, size };
}
function setRepeat(mats, rx, ry) {
  // the maps are cached and shared between materials, but each surface tiles them at
  // its own real-world scale - so a repeat change clones (the GPU source stays shared)
  const retile = (m, key) => {
    const t = m[key];
    if (!t) return;
    if (t.repeat.x === rx && t.repeat.y === ry) return;
    const c = t.clone();          // inherits RepeatWrapping + anisotropy from the source
    c.repeat.set(rx, ry);
    c.needsUpdate = true;
    m[key] = c;
  };
  for (const m of mats) if (m) { retile(m, 'map'); retile(m, 'normalMap'); retile(m, 'roughnessMap'); }
  return mats;
}

/* =============================================================================
 * SURFACES — each returns a generator for forgeMaps
 * ========================================================================== */

/** Hand-laid sandstone flags: recessed, dirt-filled joints, worn crowns, grit. */
function flagstoneGen(size, opt = {}) {
  const cols = opt.cols ?? 9, rows = opt.rows ?? 9;
  const crownK = opt.crownK ?? 1, gritK = opt.gritK ?? 1, jointK = opt.jointK ?? 1;
  const pal = opt.palette ?? [[178, 166, 146], [166, 152, 133], [190, 177, 154], [152, 142, 128], [172, 155, 136]];
  const jointW = opt.joint ?? 0.030;
  return (u, v) => {
    // brick-offset flag grid with jittered boundaries
    const row = Math.floor(v * rows);
    const off = (row % 2) * 0.5 + (hash3(row, 7, 1, 99) - 0.5) * 0.06;
    const cx = u * cols + off, cy = v * rows;
    const gx = Math.floor(cx), gy = Math.floor(cy);
    const fx = cx - gx - 0.5, fy = cy - gy - 0.5;
    const seedId = hash3(((gx % cols) + cols) % cols, ((gy % rows) + rows) % rows, 0, 4242);
    const tone = pal[Math.floor(seedId * pal.length) % pal.length];
    const d = Math.max(Math.abs(fx), Math.abs(fy));                       // square-ish flag
    const joint = (1 - smoothstep(0.5 - jointW, 0.5 - jointW * 0.25, d)) * jointK;   // 1 in joint
    const grit = fbm(u, v, 3, 74, 1201, size);
    const wear = fbm(u, v, 3, 11, 555, size);                                // broad polish map
    // sweep arcs: the courtyard is brushed in wide curves every evening
    const sweep = Math.sin((Math.hypot(u - 0.5, v - 0.5) * 46 + fbm(u, v, 2, 5, 616, size) * 3.2)) * 0.5 + 0.5;
    const crown = 1 - smoothstep(0.0, 0.55, d) * 0.55 * crownK;              // dome the flag face
    let h = crown * 0.62 + grit * 0.20 * gritK - joint * 0.5 + wear * 0.06 + sweep * 0.05;
    // chips on a few flag corners
    if (seedId > 0.72 && d > 0.34) h -= 0.22 * smoothstep(0.34, 0.5, d);
    h = clamp01(h * 0.9 + 0.06);
    let c = mixRGB(tone, [138, 124, 103], joint * 0.34);                     // silt, not black grout
    c = mixRGB(c, [222, 210, 188], clamp01((1 - wear) * 0.16 * (1 - joint)));// sun-bleached wear
    const gritD = 0.965 + grit * 0.07 * gritK;
    c = [c[0] * gritD, c[1] * gritD, c[2] * gritD];
    const rough = clamp01(0.88 - (1 - wear) * 0.32 * (1 - joint) + joint * 0.10 + grit * 0.06 - sweep * 0.03);
    return { h, c, rough };
  };
}

/** Lime plaster over masonry: trowel arcs, hairline cracks, rising damp, soot. */
function plasterGen(size, opt = {}) {
  const base = opt.base ?? [232, 220, 200];
  const cool = opt.cool ?? [204, 199, 192];
  const damp = opt.damp ?? [152, 138, 118];
  return (u, v) => {
    const trowel = fbm(u, v, 4, 27, 77, size);
    const fine = fbm(u, v, 5, 108, 313, size);
    const patch = fbm(u, v, 2, 7.5, 909, size);
    let h = 0.42 + trowel * 0.26 + fine * 0.30;
    // a lime wash is brushed, not trowelled: long soft streaks in one direction, plus
    // the roller-end drips every painter leaves at the bottom of a second coat
    const brush = Math.sin(u * 118 + fbm(u, v, 2, 7, 71, size) * 9.0) * 0.5 + 0.5;
    h += brush * 0.075;
    h -= smoothstep(0.86, 1.0, v) * 0.05 * (0.4 + 0.6 * fbm(u, 0.25, 2, 40, 313, size));
    // vertical hairline cracks: a wandering 1D ridge
    const cw = Math.abs(fbm(u, 0.5, 2, 6.5, 1717, size) - (v * 1.0)) ;
    const crack = Math.exp(-Math.pow(cw * 300, 2)) * smoothstep(0.42, 0.74, patch);
    h -= crack * 0.55;
    // damp + salt at the base of the wall
    const dampK = smoothstep(0.74, 1.0, v) * (0.55 + 0.45 * fbm(u, v, 3, 11, 404, size));
    h -= dampK * 0.10;
    let c = mixRGB(base, cool, clamp01(patch * 0.85 + (trowel - 0.5) * 0.55));
    c = mixRGB(c, damp, dampK * 0.72);
    c = mixRGB(c, [126, 112, 96], crack * 0.6);
    // a re-plastered repair patch: flatter, slightly different hue, painted edge
    const rep = smoothstep(0.62, 0.70, fbm(u + 0.21, v - 0.13, 2, 4.2, 6262, size));
    c = mixRGB(c, [212, 202, 186], rep * 0.55);
    h = lerp(h, 0.5 + fine * 0.10, rep * 0.55);
    const rough = clamp01(0.80 + trowel * 0.16 - (1 - fine) * 0.06 + dampK * 0.10);
    c = [c[0] * (0.93 + fine * 0.14), c[1] * (0.93 + fine * 0.14), c[2] * (0.93 + fine * 0.14)];
    return { h, c, rough };
  };
}

/** Khadi cotton: visible weave, soft fold shading, matte except on the crests. */
function cottonGen(size, opt = {}) {
  const base = opt.base ?? [236, 231, 219];
  const shade = opt.shade ?? [198, 192, 178];
  const thread = opt.thread ?? 88;
  return (u, v) => {
    const wx = Math.sin(u * TAU * thread) * 0.5 + 0.5;
    const wy = Math.sin(v * TAU * thread) * 0.5 + 0.5;
    const weave = (wx * wy) * 0.6 + Math.max(wx, wy) * 0.4;
    const slub = fbm(u, v, 4, 26, 211, size);                    // hand-spun thick/thin
    const fold = fbm(u, v, 3, 5.5, 88, size);
    const nubs = fbm(u, v, 4, 120, 909, size);
    const h = clamp01(weave * 0.34 + slub * 0.30 + fold * 0.26 + nubs * 0.10);
    let c = mixRGB(shade, base, clamp01(0.52 + weave * 0.16 + slub * 0.32));
    c = mixRGB(c, [250, 246, 236], smoothstep(0.62, 0.98, fold) * 0.5);  // sun-bleached crest
    c = mixRGB(c, [168, 160, 146], smoothstep(0.34, 0.0, fold) * 0.55);  // shaded valley
    const rough = clamp01(0.80 + (1 - weave) * 0.16 - smoothstep(0.6, 1.0, fold) * 0.10);
    return { h, c, rough };
  };
}

/** Teak cane shaft: long grain, oiled sheen that has worn off where the hand rides. */
function woodGen(size, opt = {}) {
  const base = opt.base ?? [86, 54, 33];
  const dark = opt.dark ?? [42, 26, 17];
  return (u, v) => {
    const rings = Math.sin((fbm(u * 0.35, v, 3, 3.2, 41, size) * 5.5 + v * 92)) * 0.5 + 0.5;
    const grain = fbm(u * 0.6, v, 5, 130, 7, size);
    const dents = fbm(u, v, 3, 22, 606, size);
    const h = clamp01(rings * 0.34 + grain * 0.34 + dents * 0.22 + 0.10);
    let c = mixRGB(dark, base, clamp01(rings * 0.7 + grain * 0.35));
    c = mixRGB(c, [150, 108, 66], smoothstep(0.66, 0.98, rings) * 0.35);
    const rough = clamp01(0.56 - rings * 0.22 + grain * 0.12 + smoothstep(0.8, 1.0, dents) * 0.2);
    return { h, c, rough };
  };
}

/** Unlacquered brass: bright on the high spots, verdigris in the pits. */
function brassGen(size, opt = {}) {
  return (u, v) => {
    const pits = fbm(u, v, 4, 34, 88, size);
    const polish = fbm(u, v, 3, 9, 505, size);
    const h = clamp01(0.5 + pits * 0.24 - (1 - polish) * 0.2);
    const pat = smoothstep(0.44, 0.12, polish);                    // tarnished hollows
    let c = mixRGB([214, 168, 74], [120, 92, 44], pat * 0.8);
    c = mixRGB(c, [86, 132, 104], smoothstep(0.55, 0.2, polish) * 0.35); // verdigris
    c = mixRGB(c, [255, 232, 168], smoothstep(0.62, 0.95, pits) * 0.5);  // freshly rubbed crown
    const rough = clamp01(0.16 + pat * 0.5 + (1 - pits) * 0.12);
    return { h, c, rough };
  };
}

/** Neem bark: deep vertical furrows, lichen plates on the weather side. */
function barkGen(size, opt = {}) {
  return (u, v) => {
    const fur = Math.abs(fbm(u * 1.6, v * 0.16, 4, 30, 33, size) - 0.5) * 2;
    const ridge = 1 - smoothstep(0.15, 0.75, fur);
    const fine = fbm(u, v, 5, 96, 78, size);
    const lichen = smoothstep(0.60, 0.80, fbm(u, v, 3, 6.5, 1414, size));
    const h = clamp01(ridge * 0.7 + fine * 0.2 + 0.08);
    let c = mixRGB([74, 60, 47], [140, 124, 100], ridge * 0.55);
    c = mixRGB(c, [166, 176, 138], lichen * 0.55);
    const rough = clamp01(0.90 - ridge * 0.10 + fine * 0.06);
    return { h, c, rough };
  };
}

/** Corrugated galvanised drum: rolled ribs, dents, rust bloom at the seams. */
function galvGen(size, opt = {}) {
  return (u, v) => {
    const rib = Math.sin(v * TAU * 9) * 0.5 + 0.5;
    const dent = fbm(u, v, 3, 7, 404, size);
    const spangle = fbm(u, v, 4, 64, 1616, size);
    const h = clamp01(rib * 0.55 + dent * 0.3 + 0.08);
    let c = mixRGB([126, 132, 136], [186, 192, 194], rib * 0.7 + spangle * 0.3);
    c = mixRGB(c, [96, 74, 58], smoothstep(0.52, 0.86, dent) * 0.55 + smoothstep(0.75, 0.95, rib) * 0.0);
    const rust = smoothstep(0.62, 0.9, fbm(u * 0.7, v, 3, 12, 222, size)) * (1 - rib * 0.5);
    c = mixRGB(c, [142, 78, 40], rust * 0.8);
    const rough = clamp01(0.42 - rib * 0.16 + spangle * 0.2 + rust * 0.5);
    return { h, c, rough };
  };
}

/** Clinic terrazzo: polished aggregate, deep sheen, a few stains. */
function terrazzoGen(size, opt = {}) {
  return (u, v) => {
    let h = 0.5, c = [226, 222, 214];
    const cells = 26;
    const gi = Math.floor(u * cells), gj = Math.floor(v * cells);
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const id = hash3(gi + ox, gj + oy, 0, 77);
        if (id > 0.46) continue;
        const cx = (gi + ox + hash3(gi + ox, gj + oy, 1, 77)) / cells;
        const cy = (gj + oy + hash3(gi + ox, gj + oy, 2, 77)) / cells;
        const r = 0.007 + id * 0.012;
        const d = Math.hypot(u - cx, v - cy) / r;
        if (d < 1) {
          const tone = [[168, 160, 146], [120, 116, 108], [204, 196, 178], [96, 104, 100]][Math.floor(id * 1000) % 4];
          const k = 1 - smoothstep(0.55, 1.0, d);
          c = mixRGB(c, tone, k * 0.9);
          h = lerp(h, 0.5 + (id - 0.5) * 0.16, k);
        }
      }
    }
    const micro = fbm(u, v, 4, 120, 9, size);
    const scratch = Math.exp(-Math.pow((fbm(u, v * 0.2, 2, 40, 555, size) - v) * 260, 2));
    h = clamp01(h + micro * 0.05 - scratch * 0.05);
    c = [c[0] * (0.97 + micro * 0.06), c[1] * (0.97 + micro * 0.06), c[2] * (0.97 + micro * 0.06)];
    const rough = clamp01(0.14 + micro * 0.10 + scratch * 0.25);
    return { h, c, rough };
  };
}

/** Skin: pores + fine stubble + per-region oiliness, tinted warm under dawn. */
function skinGen(size, opt = {}) {
  const base = opt.base ?? [126, 84, 62];
  const light = opt.light ?? [172, 126, 96];
  return (u, v) => {
    const pore = fbm(u, v, 5, 210, 31, size);
    const stub = fbm(u, v, 4, 320, 82, size);
    const plane = fbm(u, v, 3, 9, 4, size);
    const h = clamp01(pore * 0.5 + stub * 0.22 + plane * 0.28 + 0.1);
    let c = mixRGB(base, light, clamp01(plane * 0.7 + pore * 0.3));
    c = mixRGB(c, [96, 62, 52], smoothstep(0.55, 0.95, stub) * 0.22);   // beard shadow
    const rough = clamp01(0.44 + pore * 0.22 - smoothstep(0.6, 0.9, plane) * 0.14);
    return { h, c, rough };
  };
}

/* =============================================================================
 * The dawn itself. A 2:1 equirect with a real horizon: zenith indigo, a rose
 * belt, and a burnt-amber floor light coming up off the street, plus thin
 * alto-cumulus bands and a sun that is still below the parapet line.
 * ========================================================================== */
function dawnSkyCanvas(size = 2048, opt = {}) {
  const w = size, h = size / 2;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const sunU = opt.sunU ?? 0.30, sunV = opt.sunV ?? 0.62;
  const stops = opt.stops ?? [
    [0.00, [14, 22, 46]], [0.14, [26, 36, 68]], [0.30, [58, 58, 88]], [0.40, [96, 74, 92]],
    [0.52, [150, 96, 96]], [0.62, [206, 132, 82]], [0.70, [240, 176, 104]],
    [0.76, [252, 214, 150]], [0.82, [246, 226, 186]], [1.00, [176, 158, 134]],
  ];
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  for (const [p, rgb] of stops) grad.addColorStop(p, `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
  // horizontal cloud banding: thin, elongated, warmer as it descends
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const band = fbm(u * 2.2, v * 7.0, 4, 5, 7717, 512);
      const streak = Math.pow(clamp01(band), 3.2);
      const shade = Math.pow(clamp01(1 - band), 2.6) * 0.55;          // cool bellies under the lit edges
      const altitude = smoothstep(0.22, 0.52, v) * (1 - smoothstep(0.80, 0.92, v));
      const k = streak * altitude * 0.70;
      const i = (y * w + x) * 4;
      d[i] = clamp01((d[i] + k * 210) / 255) * 255;
      d[i + 1] = clamp01((d[i + 1] + k * 168) / 255) * 255;
      d[i + 2] = clamp01((d[i + 2] + k * 140) / 255) * 255;
      const ks = shade * altitude * 0.75;                              // subtractive cloud shadow
      d[i] = clamp01((d[i] - ks * 46) / 255) * 255;
      d[i + 1] = clamp01((d[i + 1] - ks * 40) / 255) * 255;
      d[i + 2] = clamp01((d[i + 2] - ks * 22) / 255) * 255;
      // high cirrus
      const cir = Math.pow(clamp01(fbm(u * 4.6 + v * 1.6, v * 15.0, 4, 9, 1234, 512) - 0.06), 3.0)
        * (1 - smoothstep(0.05, 0.62, v)) + Math.pow(clamp01(fbm(u * 9.0, v * 26.0, 2, 5, 8181, 512)), 4) * 0.75;
      const cirK = Math.min(cir, 0.85);
      d[i] = clamp01((d[i] + cirK * 74) / 255) * 255;
      d[i + 1] = clamp01((d[i + 1] + cirK * 70) / 255) * 255;
      d[i + 2] = clamp01((d[i + 2] + cirK * 82) / 255) * 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // the sun: a small disc behind the haze plus a wide bloom, and a vertical pillar
  const sx = sunU * w, sy = sunV * h;
  const bloom = ctx.createRadialGradient(sx, sy, 2, sx, sy, w * 0.30);
  bloom.addColorStop(0, 'rgba(255,246,214,1)');
  bloom.addColorStop(0.06, 'rgba(255,222,148,0.85)');
  bloom.addColorStop(0.24, 'rgba(250,170,92,0.30)');
  bloom.addColorStop(0.60, 'rgba(214,124,86,0.10)');
  bloom.addColorStop(1, 'rgba(200,120,90,0)');
  ctx.fillStyle = bloom; ctx.fillRect(0, 0, w, h);
  const disc = ctx.createRadialGradient(sx, sy, 0, sx, sy, w * 0.020);
  disc.addColorStop(0, 'rgba(255,255,244,1)'); disc.addColorStop(0.55, 'rgba(255,238,186,0.92)');
  disc.addColorStop(1, 'rgba(255,206,130,0)');
  ctx.fillStyle = disc; ctx.beginPath(); ctx.arc(sx, sy, w * 0.020, 0, TAU); ctx.fill();
  // below the horizon the ground glows with returned light
  const gr = ctx.createLinearGradient(0, h * 0.86, 0, h);
  gr.addColorStop(0, 'rgba(255,206,150,0)'); gr.addColorStop(1, 'rgba(255,196,138,0.42)');
  ctx.fillStyle = gr; ctx.fillRect(0, h * 0.86, w, h * 0.14);
  return c;
}

/* =============================================================================
 * Public API
 * ========================================================================== */
export function createSurfaceForge(THREE, opts = {}) {
  const S = opts.size ?? 512;
  const cache = new Map();
  const mk = (key, gen, opt) => {
    if (!cache.has(key)) cache.set(key, forgeMaps(THREE, S, gen, opt));
    return cache.get(key);
  };
  const phys = (maps, o = {}) => {
    const mat = new THREE.MeshPhysicalMaterial({
      map: maps.map, normalMap: maps.normalMap, roughnessMap: maps.roughnessMap,
      normalScale: new THREE.Vector2(o.normalScale ?? 1, o.normalScale ?? 1),
      roughness: o.roughness ?? 1, metalness: o.metalness ?? 0,
      envMapIntensity: o.envMapIntensity ?? 1.0,
      sheen: o.sheen ?? 0,
      clearcoat: o.clearcoat ?? 0, clearcoatRoughness: o.clearcoatRoughness ?? 0.35,
      side: o.side ?? THREE.FrontSide,
      transparent: o.transparent ?? false, opacity: o.opacity ?? 1,
      alphaTest: o.alphaTest ?? 0,
      dithering: true,
    });
    // three warns on an explicit undefined, so only hand over what the caller asked for
    if (o.sheenColor !== undefined) mat.sheenColor = new THREE.Color(o.sheenColor);
    if (o.sheenRoughness !== undefined) mat.sheenRoughness = o.sheenRoughness;
    return mat;
  };

  const forge = {
    /** one shared 2:1 dawn sky: scene.background + PMREM scene.environment */
    skyTexture() {
      const t = new THREE.CanvasTexture(dawnSkyCanvas(opts.skySize ?? 1536, opts.sky ?? {}));
      t.mapping = THREE.EquirectangularReflectionMapping;
      t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      return t;
    },
    paving(rx = 3, ry = 3) {
      // the street is 26 x 46 m and one tile holds 6 x 5 flags, so rx=30 -> ~0.14 m pavers
      const m = mk('pav', flagstoneGen(S, { cols: 6, rows: 5, crownK: 0.35, gritK: 0.55, jointK: 0.7 }),
        { normalStrength: 1.5, anisotropy: 8 });
      const mat = phys(m, { roughness: 0.94, envMapIntensity: 0.5, normalScale: 0.5 });
      setRepeat([mat], rx, ry);
      return mat;
    },
    plaster(rx = 2, ry = 1.4, tint) {
      const m = mk('plaster', plasterGen(S, tint ? { base: tint } : {}), { normalStrength: 2.2 });
      const mat = phys(m, { roughness: 0.92, envMapIntensity: 0.5, normalScale: 0.85 });
      setRepeat([mat], rx, ry);
      return mat;
    },
    cloth(rx, ry, base, shade) {
      const m = mk('cloth' + (base ? base.join() : ''), cottonGen(S, { base, shade }), { normalStrength: 1.5 });
      const mat = phys(m, { roughness: 0.95, envMapIntensity: 0.45, normalScale: 0.55, sheen: 0.22, sheenColor: 0xf2e6cf, sheenRoughness: 0.85 });
      if (rx) setRepeat([mat], rx, ry);
      return mat;
    },
    wood(rx = 1, ry = 4) {
      const m = mk('wood', woodGen(S), { normalStrength: 1.5 });
      const mat = phys(m, { roughness: 0.5, envMapIntensity: 0.85, normalScale: 0.6, clearcoat: 0.22, clearcoatRoughness: 0.42 });
      setRepeat([mat], rx, ry);
      return mat;
    },
    brass(rx = 1, ry = 1) {
      const m = mk('brass', brassGen(S), { normalStrength: 1.2 });
      const mat = phys(m, { roughness: 0.3, metalness: 1, envMapIntensity: 1.35, normalScale: 0.5 });
      setRepeat([mat], rx, ry);
      return mat;
    },
    bark(rx = 2, ry = 6) {
      const m = mk('bark', barkGen(S), { normalStrength: 3.0 });
      const mat = phys(m, { roughness: 1, envMapIntensity: 0.4, normalScale: 1.4 });
      setRepeat([mat], rx, ry);
      return mat;
    },
    galvanised(rx = 3, ry = 1) {
      const m = mk('galv', galvGen(S), { normalStrength: 2.6 });
      const mat = phys(m, { roughness: 0.55, metalness: 0.72, envMapIntensity: 1.05, normalScale: 0.9 });
      setRepeat([mat], rx, ry);
      return mat;
    },
    terrazzo(rx = 4, ry = 4) {
      const m = mk('terrazzo', terrazzoGen(S), { normalStrength: 0.9 });
      const mat = phys(m, { roughness: 0.28, envMapIntensity: 0.95, normalScale: 0.35, clearcoat: 0.35, clearcoatRoughness: 0.22 });
      setRepeat([mat], rx, ry);
      return mat;
    },
    /** relief only: pores and oil variation, the colour stays the cast's own paint */
    skinDetail(rx = 22, ry = 22) {
      const m = mk('skin', skinGen(S), { normalStrength: 0.55 });
      const mat = new THREE.MeshPhysicalMaterial({
        normalMap: m.normalMap.clone(), roughnessMap: m.roughnessMap.clone(),
        normalScale: new THREE.Vector2(0.42, 0.42), roughness: 0.58, metalness: 0,
        envMapIntensity: 0.55, clearcoat: 0.16, clearcoatRoughness: 0.62, sheen: 0.26, dithering: true,
      });
      mat.sheenColor = new THREE.Color('#ff9f72');
      for (const t of [mat.normalMap, mat.roughnessMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.needsUpdate = true; }
      return mat;
    },
    skin(rx = 3, ry = 3) {
      const m = mk('skin', skinGen(S), { normalStrength: 1.1 });
      const mat = phys(m, { roughness: 0.62, envMapIntensity: 0.7, normalScale: 0.5, clearcoat: 0.18, clearcoatRoughness: 0.6, sheen: 0.3, sheenColor: 0xffb488 });
      setRepeat([mat], rx, ry);
      return mat;
    },
    /** a single leaf-cluster card (alpha cut from the same noise field) */
    leafCard() {
      if (!cache.has('leaf')) {
        const c = makeCanvas(256, (ctx, s) => {
          ctx.clearRect(0, 0, s, s);
          for (let i = 0; i < 900; i++) {
            const a = Math.random() * Math.PI * 2, r = Math.pow(Math.random(), 0.62) * s * 0.46;
            const x = s / 2 + Math.cos(a) * r, y = s / 2 + Math.sin(a) * r * 0.9;
            const g = 40 + Math.random() * 60, rr = 26 + Math.random() * 12, gg = 58 + Math.random() * 34, bb = 26 + Math.random() * 12;
            ctx.fillStyle = `rgba(${rr},${Math.round(g + 34)},${bb},${0.55 + Math.random() * 0.45})`;
            ctx.save(); ctx.translate(x, y); ctx.rotate(Math.random() * Math.PI);
            ctx.beginPath(); ctx.ellipse(0, 0, 3.6 + Math.random() * 5, 1.6 + Math.random() * 2.2, 0, 0, TAU); ctx.fill(); ctx.restore();
          }
        });
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        cache.set('leaf', t);
      }
      return cache.get('leaf');
    },
  };
  return forge;
}
