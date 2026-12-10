// Pure `35_shinkai` 40-Second Motivational Anime Short Film — "Raat Se Sunehri Subah Tak" (Chasing Dreams)
// Faithful implementation of `references/风格配方/35_shinkai.md` & `scripts/engine/scenes/35_shinkai.js`:
//   • Exact 2-pass Cumulonimbus Clouds (shadow gradient base + sun-offset radial highlight + soft/crisp dual composite)
//   • Window Glass Raindrops (bottom rim arc + 0.22 alpha body + top-left glint + sliding wet trail — never soap bubbles!)
//   • Swaying Sheer White Window Curtain + Wall Light Parallelogram + Coffee Steam (`P.steam`)
//   • Japanese Fumikiri Railway Crossing (blinking red warning lights, utility poles, sagging power wires, glowing dawn train)
//   • Wet Post-Rain Asphalt Mirror Reflection + Tyndall God-Rays + 10-Point Rotating Starburst + 840px Anamorphic Streak + 5 Hexagonal Lens Bokeh + Soft-Light Warm/Cool Split!

export const SHINKAI_W = 1920;
export const SHINKAI_H = 1080;
export const SHINKAI_DURATION = 40.0;
export const SHINKAI_FPS = 30;

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (p) => { p = clamp(p); return p * p * p * (10 - 15 * p + 6 * p * p); };
const backOut = (p, s = 1.3) => { p = clamp(p); const q = p - 1; return 1 + (s + 1) * q * q * q + s * q * q; };

function rng(seed = 808) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let z = Math.imul(s ^ (s >>> 15), 1 | s);
    z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

export const SHINKAI_CHAPTERS = [
  { id: 1, at: 0.0, title: '2:00 AM Rainy Window Desk', label: '0:00 · Act I: Midnight Rain' },
  { id: 2, at: 11.8, title: 'First Dawn Train Crossing', label: '0:12 · Act II: Fumikiri Dawn' },
  { id: 3, at: 21.8, title: 'Sun Breaks the Clouds', label: '0:22 · Act III: Wet Mirror Road' },
  { id: 4, at: 31.5, title: 'Golden Rooftop Horizon', label: '0:32 · Act IV: Sunrise Finale' },
];

export const SHINKAI_CAPTIONS = [
  [0.35, 5.90, 'Raat ke 2 bajay, khirki ke sheeshay par phisalti barish ki boondein...'],
  [6.00, 11.65, 'Duniya jab so rahi hoti hai — tab khwab jaag rahay hotay hain.'],
  [12.10, 16.70, 'Kai baar raasta dhundla lagta hai, magar subah ki pehli train jaisay hi guzarti hai...'],
  [16.80, 21.65, '...aasman ka gehra neela rang batata hai ke andhera hamesha nahi rehta.'],
  [22.05, 26.75, 'Phir achanak badalon ka seena cheer kar suraj ki pehli sunehri kiran nikalti hai...'],
  [26.85, 31.40, '...aur kal ki barish mein bheegi sarkein aainay ki tarah chamak uthti hain!'],
  [31.80, 35.80, 'Yaad rakhna dost — jo raat ki khamoshi mein akelay chalnay ka hausla rakhtay hain...'],
  [35.90, 39.75, '...ek din SUNEHRI AASMAN unhi ke naam hota hai!'],
];

// Scratch canvas helper (works in both Browser & Node @napi-rs/canvas)
const scratchPool = new Map();
function getScratch(key, likeCanvas, w = SHINKAI_W, h = SHINKAI_H) {
  let e = scratchPool.get(key);
  if (!e || e.w !== w || e.h !== h) {
    const cv = typeof document !== 'undefined' && document.createElement
      ? Object.assign(document.createElement('canvas'), { width: w, height: h })
      : new likeCanvas.constructor(w, h);
    e = { cv, ctx: cv.getContext('2d'), w, h };
    scratchPool.set(key, e);
  }
  e.ctx.setTransform(1, 0, 0, 1, 0, 0);
  e.ctx.globalAlpha = 1;
  e.ctx.globalCompositeOperation = 'source-over';
  e.ctx.clearRect(0, 0, w, h);
  return e;
}

// Pre-generated 82 Towering Cumulonimbus Cloud Blobs (`35_shinkai.md` 70+12 tower recipe!)
const CLOUD_TOWER = (() => {
  const r = rng(808);
  const out = [];
  for (let i = 0; i < 72; i++) {
    const h = Math.pow(r(), 0.8);
    const y = 690 - h * 470;
    const w = h > 0.84 ? 460 : lerp(390, 150, h);
    out.push({
      x: 1120 + (r() - 0.5) * w * 1.55 + h * 70,
      y: y + (r() - 0.5) * 36,
      r: lerp(96, 44, h) * (0.72 + r() * 0.58),
      ph: r() * TAU,
    });
  }
  for (let i = 0; i < 14; i++) {
    out.push({
      x: 420 + r() * 340,
      y: 440 + r() * 140,
      r: 34 + r() * 38,
      ph: r() * TAU,
    });
  }
  return out.sort((a, b) => b.y - a.y);
})();

// Signature Shinkai Lens Flare (`35_shinkai.md` exact parameters:
// r=130 sun core, 10 rotating starburst spikes at 0.25 rad/s, 840x4 horizontal streak,
// and 5 hexagonal aperture ghosts at 0.45 / 0.75 / 1.25 / 1.6 / 2.0 along Sun -> Center!)
function drawShinkaiLensFlare(c, sunX, sunY, t, intensity = 1) {
  if (intensity <= 0.01) return;
  c.save();
  c.globalAlpha = intensity;

  // 1. Sun Core (r = 130, warm white -> gold)
  const core = c.createRadialGradient(sunX, sunY, 0, sunX, sunY, 138);
  core.addColorStop(0.0, 'rgba(255, 255, 252, 0.98)');
  core.addColorStop(0.32, 'rgba(255, 244, 204, 0.78)');
  core.addColorStop(0.68, 'rgba(255, 210, 135, 0.28)');
  core.addColorStop(1.0, 'rgba(255, 190, 110, 0)');
  c.fillStyle = core;
  c.beginPath();
  c.arc(sunX, sunY, 138, 0, TAU);
  c.fill();

  // 2. 10 Rotating Starburst Rays (alternating 170px / 95px, rotating at 0.25 rad/s!)
  c.save();
  c.translate(sunX, sunY);
  c.rotate(t * 0.25);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    const len = i % 2 === 0 ? 175 : 98;
    const rg = c.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
    rg.addColorStop(0, 'rgba(255, 252, 235, 0.65)');
    rg.addColorStop(1, 'rgba(255, 252, 235, 0)');
    c.strokeStyle = rg;
    c.lineWidth = i % 2 === 0 ? 2.6 : 1.6;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    c.stroke();
  }
  c.restore();

  // 3. Signature 840x4px Anamorphic Horizontal Streak (`35_shinkai.md`: keep to 840px, alpha 0.38!)
  const st = c.createLinearGradient(sunX - 420, sunY, sunX + 420, sunY);
  st.addColorStop(0.0, 'rgba(165, 230, 255, 0)');
  st.addColorStop(0.35, 'rgba(195, 240, 255, 0.36)');
  st.addColorStop(0.5, 'rgba(255, 255, 255, 0.72)');
  st.addColorStop(0.65, 'rgba(195, 240, 255, 0.36)');
  st.addColorStop(1.0, 'rgba(165, 230, 255, 0)');
  c.fillStyle = st;
  c.fillRect(sunX - 420, sunY - 2.5, 840, 5);

  // 4. 5 Hexagonal Aperture Ghosts along Sun -> Screen Center line!
  const ghosts = [
    [0.45, 24, '134, 239, 172', 0.11],
    [0.75, 38, '253, 224, 71', 0.09],
    [1.25, 54, '147, 197, 253', 0.10],
    [1.60, 32, '249, 168, 212', 0.08],
    [2.00, 72, '196, 181, 253', 0.07],
  ];
  for (const [mul, rad, rgb, al] of ghosts) {
    const gx = lerp(sunX, SHINKAI_W / 2, mul);
    const gy = lerp(sunY, SHINKAI_H / 2, mul);
    c.fillStyle = `rgba(${rgb}, ${al})`;
    c.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = Math.PI / 6 + (k * TAU) / 6;
      const hx = gx + Math.cos(a) * rad;
      const hy = gy + Math.sin(a) * rad;
      if (k === 0) c.moveTo(hx, hy);
      else c.lineTo(hx, hy);
    }
    c.closePath();
    c.fill();
  }

  c.restore();
}

// Signature Shinkai Cumulonimbus Sky Renderer (supports Dawn -> Cloud-Break -> Golden Sunrise palettes!)
function drawCumulonimbusSky(c, t, { sunX = 1060, sunY = 285, warmth = 1, maxY = SHINKAI_H } = {}) {
  const sg = c.createLinearGradient(0, 0, 0, maxY);
  if (warmth > 0.6) {
    // Golden Sunrise / Twilight Magic Hour
    sg.addColorStop(0.00, '#0E3F91');
    sg.addColorStop(0.34, '#2979DB');
    sg.addColorStop(0.64, '#80CAFF');
    sg.addColorStop(0.84, '#FFD6A5');
    sg.addColorStop(1.00, '#FFF1D6');
  } else {
    // Crisp Crystal Daytime / Cloud-Break Blue (`35_shinkai.js` exact hexes!)
    sg.addColorStop(0.00, '#1360D0');
    sg.addColorStop(0.45, '#3F9BF0');
    sg.addColorStop(0.82, '#A8DCFF');
    sg.addColorStop(1.00, '#E8F6FF');
  }
  c.fillStyle = sg;
  c.fillRect(0, 0, SHINKAI_W, maxY);

  // High-altitude Airplane Contrail (`35_shinkai.js`: diagonal thin white trail + bright tip!)
  const px = 320 + ((t * 34) % 980);
  const py = 240 - (px - 320) * 0.14;
  const ctg = c.createLinearGradient(px - 280, py + 39, px, py);
  ctg.addColorStop(0, 'rgba(255, 255, 255, 0)');
  ctg.addColorStop(1, 'rgba(255, 252, 245, 0.88)');
  c.strokeStyle = ctg;
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(px - 280, py + 39);
  c.lineTo(px, py);
  c.stroke();
  c.fillStyle = '#FFFFFF';
  c.beginPath();
  c.arc(px + 3, py - 0.5, 2.8, 0, TAU);
  c.fill();

  // Pass 1: Cool Blue-Lavender Cloud Shadow Silhouette (`#B7C6E6` -> `#8297C6`)
  const drift = (t % 20) * 9;
  const shadowTop = warmth > 0.6 ? '#A6BAE3' : '#B7C6E6';
  const shadowBot = warmth > 0.6 ? '#6D82B4' : '#8297C6';

  for (const b of CLOUD_TOWER) {
    const bx = b.x + drift - 90;
    const by = b.y - Math.sin(t * 0.8 + b.ph) * 3;
    const br = b.r * (1 + 0.04 * Math.sin(t * 1.3 + b.ph));
    if (by - br > maxY) continue;
    const g = c.createLinearGradient(0, by - br, 0, by + br);
    g.addColorStop(0, shadowTop);
    g.addColorStop(1, shadowBot);
    c.fillStyle = g;
    c.beginPath();
    c.arc(bx, by, br, 0, TAU);
    c.fill();
  }

  // Pass 2: Sun-Biased Bright Volumetric Spheres (`35_shinkai.md`: offset toward sun, 0.82r radial gradient!)
  for (const b of CLOUD_TOWER) {
    const bx = b.x + drift - 90;
    const by = b.y - Math.sin(t * 0.8 + b.ph) * 3;
    const br = b.r * (1 + 0.04 * Math.sin(t * 1.3 + b.ph));
    if (by - br > maxY) continue;
    const sunDir = clamp((sunX - bx) / 500, -1, 1);
    const ox = bx + br * 0.24 * sunDir;
    const oy = by - br * 0.28;
    const rr = br * 0.84;
    const g = c.createRadialGradient(ox, oy, rr * 0.06, ox, oy, rr);
    if (warmth > 0.6) {
      g.addColorStop(0.0, '#FFFDF8');
      g.addColorStop(0.58, '#FFEBD0');
      g.addColorStop(1.0, 'rgba(255, 224, 185, 0)');
    } else {
      g.addColorStop(0.0, '#FFFFFF');
      g.addColorStop(0.60, '#F6F8FF');
      g.addColorStop(1.0, 'rgba(226, 233, 250, 0)');
    }
    c.fillStyle = g;
    c.beginPath();
    c.arc(ox, oy, rr, 0, TAU);
    c.fill();
  }

  // Distant Flapping Birds Silhouette (`35_shinkai.js`: 3 birds with V-wing beat!)
  for (let k = 0; k < 3; k++) {
    const bx = 460 + ((t * 78) % 1100) + k * 42;
    const by = 290 + k * 18 + Math.sin(t * 3 + k) * 7;
    const flap = Math.sin(t * 14 + k * 1.8) * 7;
    c.strokeStyle = warmth > 0.6 ? '#2B3A5C' : '#3A4A6A';
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(bx - 11, by - flap);
    c.lineTo(bx, by);
    c.lineTo(bx + 11, by - flap);
    c.stroke();
  }
}

// Shared Cel-Shaded Backlit Stickman Protagonist (`P.cel` rim-light + wind-swept red scarf!)
function drawCelStickman(c, { x, y, scale = 1, t = 0, pose = 'stand', rimCol = '#FFF3B0', rimDir = 1, coreCol = '#192338' }) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  c.lineCap = 'round';
  c.lineJoin = 'round';

  // Wind-blown Crimson Scarf with sunlit golden rim!
  const sw1 = Math.sin(t * 4.2) * 14;
  const sw2 = Math.cos(t * 3.6) * 16;
  const headY = pose === 'sit' ? -155 : -214;
  const neckY = headY + 30;

  if (pose !== 'sit') {
    c.strokeStyle = rimCol;
    c.lineWidth = 20;
    c.beginPath();
    c.moveTo(0, neckY + 4);
    c.bezierCurveTo(-65 * rimDir, neckY - 8 + sw1, -135 * rimDir, neckY + 24 - sw2, -198 * rimDir, neckY + 10 + sw1);
    c.stroke();

    c.strokeStyle = '#E11D48';
    c.lineWidth = 14;
    c.stroke();
  }

  const trace = (ox, oy = 0) => {
    c.beginPath();
    if (pose === 'sit') {
      // Seated at desk leaning slightly forward over glowing notebook/laptop
      c.arc(14 + ox, headY + oy, 27, 0, TAU);
      c.moveTo(8 + ox, neckY + oy);
      c.lineTo(-8 + ox, -68 + oy); // torso
      c.moveTo(-8 + ox, -68 + oy);
      c.lineTo(38 + ox, -52 + oy);
      c.lineTo(42 + ox, 0 + oy);   // legs on chair
      c.moveTo(6 + ox, neckY + 14 + oy);
      c.lineTo(54 + ox, -92 + oy);
      c.lineTo(88 + ox, -96 + oy); // arm writing / typing on desk!
    } else if (pose === 'walk') {
      const stride = Math.sin(t * 5.2) * 28;
      c.arc(4 + ox, headY + oy, 27, 0, TAU);
      c.moveTo(0 + ox, neckY + oy);
      c.lineTo(0 + ox, -96 + oy);
      c.moveTo(0 + ox, -96 + oy);
      c.lineTo(-stride + ox, 0 + oy);
      c.moveTo(0 + ox, -96 + oy);
      c.lineTo(stride + ox, 0 + oy);
      c.moveTo(0 + ox, neckY + 16 + oy);
      c.lineTo(stride * 0.8 + ox, -108 + oy);
      c.moveTo(0 + ox, neckY + 16 + oy);
      c.lineTo(-stride * 0.8 + ox, -108 + oy);
    } else {
      // Heroic Rooftop Sunrise Pose (`stand` / `reach`)
      c.arc(4 + ox, headY + oy, 28, 0, TAU);
      c.moveTo(0 + ox, neckY + oy);
      c.lineTo(0 + ox, -96 + oy);
      c.moveTo(0 + ox, -96 + oy);
      c.lineTo(-26 + ox, 0 + oy);
      c.moveTo(0 + ox, -96 + oy);
      c.lineTo(30 + ox, 0 + oy);
      c.moveTo(0 + ox, neckY + 16 + oy);
      c.lineTo(-34 + ox, -104 + oy);
      // Right arm reaching gently toward the rising sun!
      const reach = pose === 'reach' ? 1 : 0;
      c.moveTo(0 + ox, neckY + 16 + oy);
      c.lineTo(lerp(28, 64, reach) + ox, lerp(-104, -206, reach) + oy);
    }
  };

  // Sunlit Rim Pass (`35_shinkai.md`: crisp 4.5px offset rim!)
  c.strokeStyle = rimCol;
  c.lineWidth = 23;
  trace(4.5 * rimDir, -1.5);
  c.stroke();

  // Cel Core Pass
  c.strokeStyle = coreCol;
  c.lineWidth = 19;
  trace(0, 0);
  c.stroke();
  c.fillStyle = coreCol;
  c.beginPath();
  c.arc((pose === 'sit' ? 14 : 4), headY, 26, 0, TAU);
  c.fill();

  c.restore();
}

// ============================================================================
// ACT I (0.00 -> 11.80s): 2:00 AM Rainy Window Desk, Sliding Raindrops, Curtain & Warm Lamp!
// ============================================================================
function renderAct1RainNight(c, t) {
  // Subtle slow push-in toward the rainy window & dreamer (`1.00 -> 1.07`)
  const camZ = lerp(1.0, 1.07, smooth(t / 11.8));
  c.save();
  c.translate(SHINKAI_W / 2, SHINKAI_H / 2);
  c.scale(camZ, camZ);
  c.translate(-SHINKAI_W / 2, -SHINKAI_H / 2);

  // 1. Cozy Night Bedroom Wall (Cool midnight blue-indigo shadows + warm desk-lamp glow!)
  const wall = c.createLinearGradient(0, 0, SHINKAI_W, SHINKAI_H);
  wall.addColorStop(0, '#10192E');
  wall.addColorStop(0.55, '#17233D');
  wall.addColorStop(1, '#1F2942');
  c.fillStyle = wall;
  c.fillRect(0, 0, SHINKAI_W, 780);

  // Perspective Wooden Floorboards (`35_shinkai.js`)
  const floor = c.createLinearGradient(0, 780, 0, SHINKAI_H);
  floor.addColorStop(0, '#2B222C');
  floor.addColorStop(1, '#18131B');
  c.fillStyle = floor;
  c.fillRect(0, 780, SHINKAI_W, SHINKAI_H - 780);
  c.strokeStyle = 'rgba(10, 8, 14, 0.55)';
  c.lineWidth = 2;
  for (let i = -14; i <= 14; i++) {
    c.beginPath();
    c.moveTo(960 + i * 80, 780);
    c.lineTo(960 + i * 195, SHINKAI_H);
    c.stroke();
  }

  // 2. Large Aluminum-Framed Sliding Window (`x: 240..1080, y: 100..620`)
  const wx = 240, wy = 100, ww = 840, wh = 520;
  c.save();
  c.beginPath();
  c.rect(wx, wy, ww, wh);
  c.clip();

  // Rainy Tokyo Night Sky + Blurred City Bokeh Lights outside window!
  const nSky = c.createLinearGradient(0, wy, 0, wy + wh);
  nSky.addColorStop(0, '#070E20');
  nSky.addColorStop(0.65, '#13254A');
  nSky.addColorStop(1, '#243B67');
  c.fillStyle = nSky;
  c.fillRect(wx, wy, ww, wh);

  // Distant rain-misted apartment skyline + warm bokeh lights
  c.fillStyle = '#0D1830';
  for (let bx = wx; bx < wx + ww; bx += 62) {
    const bh = 90 + ((bx * 29) % 150);
    c.fillRect(bx, wy + wh - bh, 54, bh);
  }
  const br = rng(19);
  for (let i = 0; i < 34; i++) {
    const ox = wx + 30 + br() * (ww - 60);
    const oy = wy + wh - 30 - br() * 210;
    const rad = 10 + br() * 26;
    const col = i % 3 === 0 ? '255, 190, 110' : i % 3 === 1 ? '125, 211, 252' : '251, 113, 133';
    const g = c.createRadialGradient(ox, oy, 0, ox, oy, rad);
    g.addColorStop(0, `rgba(${col}, 0.48)`);
    g.addColorStop(1, `rgba(${col}, 0)`);
    c.fillStyle = g;
    c.beginPath();
    c.arc(ox, oy, rad, 0, TAU);
    c.fill();
  }

  // Diagonal falling rain streaks outside window
  c.strokeStyle = 'rgba(186, 230, 253, 0.22)';
  c.lineWidth = 1.5;
  for (let i = 0; i < 55; i++) {
    const rx = wx + ((i * 73 - t * 90) % ww + ww) % ww;
    const ry = wy + ((i * 97 + t * 480) % wh);
    c.beginPath();
    c.moveTo(rx, ry);
    c.lineTo(rx - 14, ry + 52);
    c.stroke();
  }

  // Signature Shinkai Window Glass Raindrops (`35_shinkai.md` pitfall fix:
  // ONLY bottom crescent arc + 0.22 alpha refraction + top-left white highlight + sliding wet trail!)
  const dr = rng(64);
  for (let i = 0; i < 34; i++) {
    let dx = wx + 24 + dr() * (ww - 48);
    let dy = wy + 24 + dr() * (wh - 48);
    let r = 3.2 + dr() * 5.2;
    if (i < 3) {
      // 3 Hero sliding raindrops with wet trail!
      r = 8.5 - i * 1.2;
      dx = wx + 190 + i * 260 + Math.sin(t * 1.5 + i) * 4;
      dy = wy + 80 + ((t * (38 + i * 9) + i * 140) % (wh - 110));
      const trailG = c.createLinearGradient(dx, dy - 110, dx, dy);
      trailG.addColorStop(0, 'rgba(200, 230, 255, 0)');
      trailG.addColorStop(1, 'rgba(200, 230, 255, 0.36)');
      c.strokeStyle = trailG;
      c.lineWidth = 3.2;
      c.beginPath();
      c.moveTo(dx, dy - 110);
      c.lineTo(dx, dy - r);
      c.stroke();
    }
    if (Math.abs(dx - (wx + ww / 2)) < 18) continue; // skip window center mullion
    c.fillStyle = 'rgba(210, 235, 255, 0.22)';
    c.beginPath();
    c.arc(dx, dy, r, 0, TAU);
    c.fill();
    c.strokeStyle = 'rgba(15, 35, 75, 0.55)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(dx, dy, r, 0.25, Math.PI - 0.25);
    c.stroke();
    c.fillStyle = '#FFFFFF';
    c.beginPath();
    c.arc(dx - r * 0.34, dy - r * 0.34, r * 0.28, 0, TAU);
    c.fill();
  }
  c.restore();

  // Window Frame & Center Mullion + Sill
  c.strokeStyle = '#33415C';
  c.lineWidth = 14;
  c.strokeRect(wx, wy, ww, wh);
  c.fillStyle = '#33415C';
  c.fillRect(wx + ww / 2 - 8, wy, 16, wh);
  c.fillStyle = '#3E4E6C';
  c.fillRect(wx - 22, wy + wh, ww + 44, 22);

  // Swaying Translucent White Sheer Curtain on Right of Window (`35_shinkai.js`)!
  const wv = Math.sin(t * 2.1) * 18 + Math.sin(t * 4.4) * 5;
  c.fillStyle = 'rgba(226, 236, 255, 0.32)';
  c.beginPath();
  c.moveTo(wx + ww - 95, wy - 4);
  c.lineTo(wx + ww + 28, wy - 4);
  c.bezierCurveTo(wx + ww + 38, wy + 220, wx + ww + 20 + wv * 0.3, wy + 390, wx + ww + 34, wy + wh + 40);
  c.lineTo(wx + ww - 95 - wv, wy + wh + 40);
  c.bezierCurveTo(wx + ww - 125 - wv * 1.2, wy + 390, wx + ww - 95 - wv * 0.5, wy + 220, wx + ww - 95, wy - 4);
  c.closePath();
  c.fill();

  // Wall Calendar ("DEC") + Grid Squares (`35_shinkai.js`)
  c.fillStyle = '#E2E8F0';
  c.fillRect(1480, 180, 148, 195);
  c.fillStyle = '#E11D48';
  c.fillRect(1480, 180, 148, 42);
  c.fillStyle = '#FFFFFF';
  c.font = '800 19px sans-serif';
  c.textAlign = 'center';
  c.fillText('DREAMS', 1554, 207);
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 6; col++) {
      c.fillStyle = r === 2 && col === 4 ? '#E11D48' : '#94A3B8';
      c.fillRect(1494 + col * 21, 240 + r * 30, 13, 13);
    }
  }

  // 3. Wooden Study Desk + Warm Golden Desk Lamp Cone + Steaming Coffee Mug (`P.steam`)!
  const deskY = 690;
  // Warm Desk Lamp Light Cone (Contrast of warm amber lamp vs cool blue rain!)
  const lampX = 1275, lampY = 515;
  const cone = c.createRadialGradient(lampX - 45, lampY + 90, 10, lampX - 65, lampY + 135, 420);
  cone.addColorStop(0, 'rgba(255, 224, 150, 0.58)');
  cone.addColorStop(0.45, 'rgba(255, 185, 95, 0.22)');
  cone.addColorStop(1, 'rgba(255, 160, 70, 0)');
  c.fillStyle = cone;
  c.beginPath();
  c.arc(lampX - 65, lampY + 135, 420, 0, TAU);
  c.fill();

  // Stickman Dreamer seated on wooden study chair working through the night!
  // Chair backrest & seat behind/under Stickman
  c.fillStyle = '#3B281E';
  c.fillRect(942, 655, 16, 225);
  c.fillRect(1024, 718, 16, 162);
  c.fillRect(942, 712, 98, 16);

  drawCelStickman(c, {
    x: 995,
    y: 808,
    scale: 1.18,
    t,
    pose: 'sit',
    rimCol: '#FFE08A',
    rimDir: 1,
    coreCol: '#141D32',
  });

  // Desk tabletop & legs
  c.fillStyle = '#4A3427';
  c.fillRect(880, deskY + 24, 24, 210);
  c.fillRect(1380, deskY + 24, 24, 210);
  c.fillStyle = '#8C6245';
  c.fillRect(840, deskY, 590, 28);
  c.fillStyle = '#FCD34D';
  c.globalAlpha = 0.35;
  c.fillRect(960, deskY, 380, 6);
  c.globalAlpha = 1;

  // Open Notebook / Laptop + Architect Desk Lamp + Steaming Coffee Mug!
  c.fillStyle = '#E2E8F0';
  c.beginPath();
  c.moveTo(1115, deskY);
  c.lineTo(1205, deskY);
  c.lineTo(1235, deskY - 78);
  c.lineTo(1198, deskY - 78);
  c.closePath();
  c.fill();

  // Desk Lamp Arm & Shade
  c.strokeStyle = '#334155';
  c.lineWidth = 7;
  c.beginPath();
  c.moveTo(1335, deskY);
  c.lineTo(1360, 575);
  c.lineTo(lampX, lampY);
  c.stroke();
  c.fillStyle = '#1E293B';
  c.beginPath();
  c.arc(lampX, lampY, 26, Math.PI * 0.85, Math.PI * 2.05);
  c.fill();

  // Coffee Mug + Rising Steam (`P.steam`)
  const cupX = 945, cupY = deskY - 34;
  c.fillStyle = '#F8FAFC';
  c.beginPath();
  c.roundRect(cupX - 18, cupY, 36, 34, 6);
  c.fill();
  for (let k = 0; k < 3; k++) {
    const ph = t * 2.6 + k * 2.1;
    const sg = c.createLinearGradient(0, cupY, 0, cupY - 68);
    sg.addColorStop(0, 'rgba(255, 248, 235, 0.52)');
    sg.addColorStop(1, 'rgba(255, 248, 235, 0)');
    c.strokeStyle = sg;
    c.lineWidth = 3;
    c.beginPath();
    for (let s = 0; s <= 16; s++) {
      const q = s / 16;
      const sx = cupX + (k - 1) * 9 + Math.sin(ph - q * 4.5) * 8 * q;
      const sy = cupY - 4 - q * 64;
      if (s === 0) c.moveTo(sx, sy);
      else c.lineTo(sx, sy);
    }
    c.stroke();
  }

  c.restore();
}

// ============================================================================
// ACT II (11.80 -> 21.80s): Pre-Dawn Japanese Railway Crossing (`Fumikiri`) + Glowing First Train!
// ============================================================================
function renderAct2DawnCrossing(c, t) {
  const lt = t - 11.80;

  // Deep Cobalt-Sapphire Pre-Dawn Sky brightening slowly at the horizon!
  const horizonGlow = smooth(lt / 9.5);
  const sky = c.createLinearGradient(0, 0, 0, 780);
  sky.addColorStop(0.00, '#071636');
  sky.addColorStop(0.45, '#12387A');
  sky.addColorStop(0.78, lerp(0.5, 1, horizonGlow) > 0.7 ? '#4B8CE8' : '#2659A8');
  sky.addColorStop(1.00, horizonGlow > 0.4 ? '#FBD3A7' : '#6BA6E8');
  c.fillStyle = sky;
  c.fillRect(0, 0, SHINKAI_W, 780);

  // Morning Venus Star twinkling in deep upper sky
  c.fillStyle = '#FFFFFF';
  c.globalAlpha = 0.65 + 0.35 * Math.sin(t * 4);
  c.beginPath();
  c.arc(1460, 165, 3.2, 0, TAU);
  c.fill();
  c.globalAlpha = 1;

  // Soft Dawn Cloud Bank along horizon
  for (let i = 0; i < 18; i++) {
    const cx = 120 + i * 115 + lt * 6;
    const cy = 665 + Math.sin(i * 1.7) * 26;
    const cr = 68 + (i % 3) * 24;
    c.fillStyle = 'rgba(130, 160, 215, 0.38)';
    c.beginPath();
    c.arc(cx, cy, cr, 0, TAU);
    c.fill();
  }

  // Distant Town Silhouette
  c.fillStyle = '#0E1B36';
  for (let x = 0; x < SHINKAI_W; x += 64) {
    const h = 42 + ((x * 41) % 80);
    c.fillRect(x, 730 - h, 56, h + 50);
  }

  // Overhead Electric Catenary Masts & Sagging Wires!
  c.strokeStyle = '#101D38';
  c.lineWidth = 8;
  for (const mx of [360, 960, 1560]) {
    c.beginPath();
    c.moveTo(mx, 280);
    c.lineTo(mx, 740);
    c.moveTo(mx - 45, 320);
    c.lineTo(mx + 45, 320);
    c.stroke();
  }
  c.lineWidth = 2.2;
  c.beginPath();
  c.moveTo(0, 325);
  c.quadraticCurveTo(660, 355, 1920, 322);
  c.moveTo(0, 368);
  c.lineTo(1920, 368);
  c.stroke();

  // Express Morning Commuter Train streaking Left -> Right (`t = 14.0 -> 19.6s`) with Warm Glowing Windows!
  if (t >= 13.8 && t <= 20.0) {
    const tp = (t - 13.8) / 6.2;
    const trainX = lerp(-1800, 2200, tp);
    const trainY = 545;

    // Train body (Japanese commuter silver-blue + cyan stripe)
    c.fillStyle = '#1E293B';
    c.beginPath();
    c.roundRect(trainX, trainY, 1680, 172, 18);
    c.fill();
    c.fillStyle = '#38BDF8';
    c.fillRect(trainX, trainY + 112, 1680, 12);

    // Warm Golden Glowing Passenger Windows streaking light onto our hero!
    for (let wx = trainX + 48; wx < trainX + 1620; wx += 118) {
      const wg = c.createLinearGradient(wx, trainY + 28, wx, trainY + 96);
      wg.addColorStop(0, '#FFFBEB');
      wg.addColorStop(1, '#FDE047');
      c.fillStyle = wg;
      c.beginPath();
      c.roundRect(wx, trainY + 28, 86, 66, 8);
      c.fill();
    }
  }

  // Railway Embankment & Ballast
  c.fillStyle = '#0A1224';
  c.fillRect(0, 718, SHINKAI_W, 362);
  c.strokeStyle = '#475569';
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(0, 722);
  c.lineTo(SHINKAI_W, 722);
  c.stroke();

  // Iconic Yellow-and-Black Striped Fumikiri Crossing Gate + Blinking Red Warning Lights!
  const gateLift = smooth(clamp((t - 19.4) / 1.8)); // Gate lifts after train passes at 19.4s!
  // Signal Pole on right (`x = 1320`)
  c.fillStyle = '#1E293B';
  c.fillRect(1312, 415, 22, 365);
  // Yellow/Black hazard stripes on pole
  for (let sy = 520; sy < 720; sy += 32) {
    c.fillStyle = '#FACC15';
    c.fillRect(1312, sy, 22, 16);
  }

  // Alternating Blinking Red Fumikiri Lights!
  const blinkSide = Math.floor(t * 3.8) % 2;
  const lightsOn = t < 19.6;
  for (const [idx, lx] of [[0, 1290], [1, 1354]]) {
    c.fillStyle = '#0F172A';
    c.beginPath(); c.arc(lx, 495, 20, 0, TAU); c.fill();
    const active = lightsOn && blinkSide === idx;
    if (active) {
      const rg = c.createRadialGradient(lx, 495, 2, lx, 495, 58);
      rg.addColorStop(0, 'rgba(255, 80, 80, 0.95)');
      rg.addColorStop(1, 'rgba(239, 68, 68, 0)');
      c.fillStyle = rg;
      c.beginPath(); c.arc(lx, 495, 58, 0, TAU); c.fill();
    }
    c.fillStyle = active ? '#FF4D4D' : '#450A0A';
    c.beginPath(); c.arc(lx, 495, 12, 0, TAU); c.fill();
  }

  // Crossing Barrier Bar (rotates up as gateLift goes 0 -> 1!)
  c.save();
  c.translate(1322, 635);
  c.rotate(gateLift * 1.15);
  for (let bx = 0; bx > -760; bx -= 48) {
    c.fillStyle = (Math.abs(bx) / 48) % 2 === 0 ? '#FACC15' : '#111827';
    c.fillRect(bx - 48, -9, 48, 18);
  }
  c.restore();

  // Stickman Hero waiting patiently in foreground looking up as train light flickers across him!
  const trainFlicker = t >= 14.2 && t <= 19.4 ? 0.5 + 0.5 * Math.sin(t * 26) : 0.35;
  drawCelStickman(c, {
    x: 685,
    y: 945,
    scale: 1.32,
    t,
    pose: 'stand',
    rimCol: trainFlicker > 0.6 ? '#FEF08A' : '#93C5FD',
    rimDir: 1,
    coreCol: '#0F172A',
  });
}

// ============================================================================
// ACT III (21.80 -> 31.50s): Sun Breaks Towering Clouds + Wet Rain-Puddle Mirror Road!
// ============================================================================
function renderAct3CloudBreak(c, t) {
  const lt = t - 21.80;
  const sunX = 1080;
  const sunY = lerp(355, 275, smooth(lt / 9.7));
  const roadY = 740;

  // 1. Towering Crisp Shinkai Sky & Cumulonimbus Clouds!
  drawCumulonimbusSky(c, t, { sunX, sunY, warmth: smooth(lt / 8.5) * 0.75, maxY: roadY });

  // 2. Tyndall Crepuscular God-Rays bursting out from behind the cloud tower!
  const rayAlpha = smooth(clamp(lt / 1.8));
  c.save();
  c.globalAlpha = rayAlpha * (0.78 + 0.22 * Math.sin(t * 3.1));
  for (let i = -3; i <= 3; i++) {
    const ang = Math.PI * 0.54 + i * 0.13;
    const lg = c.createLinearGradient(sunX, sunY, sunX + Math.cos(ang) * 980, sunY + Math.sin(ang) * 980);
    lg.addColorStop(0, 'rgba(255, 248, 215, 0.32)');
    lg.addColorStop(1, 'rgba(255, 248, 215, 0)');
    c.fillStyle = lg;
    c.beginPath();
    c.moveTo(sunX, sunY);
    c.lineTo(sunX + Math.cos(ang - 0.04) * 1200, sunY + Math.sin(ang - 0.04) * 1200);
    c.lineTo(sunX + Math.cos(ang + 0.04) * 1200, sunY + Math.sin(ang + 0.04) * 1200);
    c.closePath();
    c.fill();
  }
  c.restore();

  // 3. Wet Post-Rain Asphalt Street + Mirror Puddle Reflection of the Sky & Clouds!
  c.fillStyle = '#182238';
  c.fillRect(0, roadY, SHINKAI_W, SHINKAI_H - roadY);

  // Large Mirror Rain Puddle across center-right of street (`y: 775..1030`) reflecting the sky upside-down!
  c.save();
  c.beginPath();
  c.ellipse(1040, 905, 760, 118, 0, 0, TAU);
  c.clip();

  // Inverted Sky + Sun Shimmer inside the puddle!
  const pg = c.createLinearGradient(0, roadY, 0, SHINKAI_H);
  pg.addColorStop(0, '#FFD6A5');
  pg.addColorStop(0.45, '#68B5FF');
  pg.addColorStop(1, '#1E56B5');
  c.fillStyle = pg;
  c.fillRect(240, 770, 1600, 270);

  // Reflected glowing clouds & sun column in puddle
  const sunCol = c.createRadialGradient(sunX, 865, 10, sunX, 865, 260);
  sunCol.addColorStop(0, 'rgba(255, 253, 235, 0.85)');
  sunCol.addColorStop(0.5, 'rgba(255, 220, 150, 0.42)');
  sunCol.addColorStop(1, 'rgba(255, 200, 120, 0)');
  c.fillStyle = sunCol;
  c.fillRect(sunX - 280, 770, 560, 260);

  // Subtle horizontal water ripples across puddle
  c.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  c.lineWidth = 2;
  for (let ry = 800; ry < 1010; ry += 22) {
    const rx = 520 + Math.sin(ry * 0.1 + t * 2.5) * 90;
    c.beginPath();
    c.moveTo(rx, ry);
    c.lineTo(rx + 260, ry);
    c.stroke();
  }
  c.restore();

  // Japanese Utility Pole & Power Wires on left
  c.fillStyle = '#1B2845';
  c.fillRect(220, 190, 18, roadY - 190);
  c.fillRect(184, 235, 90, 9);
  c.strokeStyle = 'rgba(27, 40, 69, 0.72)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(0, 285);
  c.quadraticCurveTo(110, 305, 228, 238);
  c.quadraticCurveTo(720, 345, SHINKAI_W, 275);
  c.stroke();

  // Stickman Hero walking confidently forward along the sunlit wet road (+ inverted puddle reflection!)
  const walkX = lerp(420, 860, lt / 9.7);
  // Inverted reflection of Stickman in wet asphalt!
  c.save();
  c.globalAlpha = 0.28;
  c.translate(walkX, 845);
  c.scale(1, -0.65);
  drawCelStickman(c, { x: 0, y: 0, scale: 1.15, t, pose: 'walk', rimCol: '#FFF3B0', rimDir: 1, coreCol: '#1E293B' });
  c.restore();

  drawCelStickman(c, {
    x: walkX,
    y: 845,
    scale: 1.15,
    t,
    pose: 'walk',
    rimCol: '#FFF5B8',
    rimDir: 1,
    coreCol: '#1B253B',
  });

  // Shinkai Starburst Lens Flare!
  drawShinkaiLensFlare(c, sunX, sunY, t, smooth(clamp((lt - 0.5) / 1.5)));
}

// ============================================================================
// ACT IV (31.50 -> 40.00s): Golden Sunrise Overlook Rooftop Finale!
// ============================================================================
function renderAct4RooftopSunrise(c, t) {
  const lt = t - 31.50;
  const sunX = 1090;
  const sunY = lerp(310, 245, smooth(lt / 8.5));

  // Gentle epic camera pull-back revealing the vast golden sky (`1.08 -> 1.00`)
  const camZ = lerp(1.08, 1.0, smooth(lt / 7.5));
  c.save();
  c.translate(SHINKAI_W / 2, SHINKAI_H / 2);
  c.scale(camZ, camZ);
  c.translate(-SHINKAI_W / 2, -SHINKAI_H / 2);

  // 1. Full Golden-Hour Shinkai Sky + Towering Sunlit Cumulonimbus!
  drawCumulonimbusSky(c, t, { sunX, sunY, warmth: 1.0, maxY: 840 });

  // 2. Tyndall Sunbeams + 60 Twinkling Golden Dust Motes (`35_shinkai.js` `P.particles`)!
  c.save();
  for (let i = -4; i <= 4; i++) {
    const ang = Math.PI * 0.56 + i * 0.12;
    const lg = c.createLinearGradient(sunX, sunY, sunX + Math.cos(ang) * 1150, sunY + Math.sin(ang) * 1150);
    lg.addColorStop(0, 'rgba(255, 246, 205, 0.28)');
    lg.addColorStop(1, 'rgba(255, 220, 160, 0)');
    c.fillStyle = lg;
    c.beginPath();
    c.moveTo(sunX, sunY);
    c.lineTo(sunX + Math.cos(ang - 0.042) * 1350, sunY + Math.sin(ang - 0.042) * 1350);
    c.lineTo(sunX + Math.cos(ang + 0.042) * 1350, sunY + Math.sin(ang + 0.042) * 1350);
    c.closePath();
    c.fill();
  }
  c.restore();

  // Panorama Golden-Misted City Valley below Overlook!
  c.fillStyle = '#2A3A5E';
  for (let x = 0; x < SHINKAI_W; x += 48) {
    const bh = 38 + ((x * 53) % 92);
    c.fillRect(x, 835 - bh, 42, bh + 30);
  }
  // Golden morning mist veil over distant buildings
  const mist = c.createLinearGradient(0, 710, 0, 845);
  mist.addColorStop(0, 'rgba(255, 225, 175, 0)');
  mist.addColorStop(1, 'rgba(255, 225, 175, 0.42)');
  c.fillStyle = mist;
  c.fillRect(0, 710, SHINKAI_W, 135);

  // Overlook Terrace Floor & Clean Anime Iron Railing (`y = 715..835`)
  c.fillStyle = '#121B2E';
  c.fillRect(0, 835, SHINKAI_W, 245);
  c.strokeStyle = '#33476E';
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(0, 715);
  c.lineTo(SHINKAI_W, 715);
  c.moveTo(0, 748);
  c.lineTo(SHINKAI_W, 748);
  for (let rx = 45; rx < SHINKAI_W; rx += 92) {
    c.moveTo(rx, 715);
    c.lineTo(rx, 835);
  }
  c.stroke();

  // Utility Pole Silhouette on Left
  c.fillStyle = '#141E33';
  c.fillRect(245, 200, 20, 635);
  c.fillRect(205, 248, 100, 10);
  c.fillRect(214, 296, 82, 8);
  c.strokeStyle = 'rgba(20, 30, 51, 0.72)';
  c.lineWidth = 2.4;
  for (const wy of [250, 298]) {
    c.beginPath();
    c.moveTo(0, wy + 44);
    c.quadraticCurveTo(125, wy + 68, 252, wy);
    c.quadraticCurveTo(690, wy + 112, SHINKAI_W, wy + 52);
    c.stroke();
  }

  // Heroic Cel-Shaded Backlit Stickman Raising Hand Toward the Sunrise!
  const reachP = smooth(clamp((lt - 1.2) / 1.4));
  drawCelStickman(c, {
    x: 645,
    y: 835,
    scale: 1.22,
    t,
    pose: reachP > 0.5 ? 'reach' : 'stand',
    rimCol: '#FFF3B0',
    rimDir: 1,
    coreCol: '#192338',
  });

  // 60 Twinkling Sunlit Dust Motes rising gently (`35_shinkai.md`)
  const mr = rng(91);
  for (let i = 0; i < 60; i++) {
    const mx = (mr() * SHINKAI_W + lt * 16) % SHINKAI_W;
    const my = ((mr() * 840 - lt * (18 + (i % 14))) % 840 + 840) % 840;
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 4.5 + i * 1.3));
    const rr = 2 + (i % 4) * 1.3;
    const mg = c.createRadialGradient(mx, my, 0, mx, my, rr * 2.6);
    mg.addColorStop(0, `rgba(255, 250, 230, ${(0.82 * tw).toFixed(3)})`);
    mg.addColorStop(1, 'rgba(255, 250, 230, 0)');
    c.fillStyle = mg;
    c.beginPath();
    c.arc(mx, my, rr * 2.6, 0, TAU);
    c.fill();
  }

  // Full Signature Shinkai Rotating Starburst + 840px Streak + 5 Hexagonal Ghosts!
  drawShinkaiLensFlare(c, sunX, sunY, t, 1.0);

  c.restore();

  // Subtle Cinematic Title Card in Final 4 Seconds (`36.0 -> 40.0s`)
  if (t >= 36.0) {
    const tp = backOut(clamp((t - 36.0) / 0.65), 1.2);
    c.save();
    c.translate(SHINKAI_W / 2, 128);
    c.scale(tp, tp);
    c.font = '800 28px sans-serif';
    const w1 = c.measureText('SUNEHRI AASMAN  ·  35_SHINKAI ANIME FILM').width;
    const pillW = Math.max(820, w1 + 96);
    c.fillStyle = 'rgba(12, 22, 44, 0.82)';
    c.beginPath();
    c.roundRect(-pillW / 2, -42, pillW, 84, 42);
    c.fill();
    c.strokeStyle = 'rgba(253, 230, 138, 0.68)';
    c.lineWidth = 2;
    c.stroke();

    c.fillStyle = '#FEF3C7';
    c.font = '800 28px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('SUNEHRI AASMAN  ·  35_SHINKAI ANIME FILM', 0, -9);
    c.fillStyle = '#93C5FD';
    c.font = '700 17px monospace';
    c.fillText('CHASING DREAMS FROM 2:00 AM RAIN TO GOLDEN SUNRISE', 0, 20);
    c.restore();
  }
}

// Crisp Cinema Subtitle Bar + Warm/Cool Soft-Light Color Grade (`35_shinkai.js` final pass!)
function applyShinkaiGradeAndCaptions(c, t) {
  // Signature Shinkai Warm-Highlight / Cool-Shadow Split (`soft-light`)
  c.save();
  c.globalCompositeOperation = 'soft-light';
  const tg = c.createLinearGradient(0, 0, SHINKAI_W, SHINKAI_H);
  tg.addColorStop(0, 'rgba(255, 220, 170, 0.28)');
  tg.addColorStop(1, 'rgba(80, 120, 220, 0.28)');
  c.fillStyle = tg;
  c.fillRect(0, 0, SHINKAI_W, SHINKAI_H);
  c.restore();

  const cap = SHINKAI_CAPTIONS.find(([s, e]) => t >= s && t <= e);
  if (!cap) return;
  const [, , line] = cap;

  c.save();
  c.font = '700 34px sans-serif';
  const tw = c.measureText(line).width;
  const bw = tw + 70;
  const bh = 64;
  const bx = (SHINKAI_W - bw) / 2;
  const by = SHINKAI_H - 94;

  c.fillStyle = 'rgba(8, 14, 28, 0.84)';
  c.beginPath();
  c.roundRect(bx, by, bw, bh, 32);
  c.fill();
  c.strokeStyle = 'rgba(186, 230, 253, 0.30)';
  c.lineWidth = 1.8;
  c.stroke();

  c.fillStyle = '#F8FAFC';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(line, SHINKAI_W / 2, by + bh / 2 + 2);
  c.restore();
}

// Master Deterministic Frame Renderer: renderShinkaiFilmFrame(ctx, t)
export function renderShinkaiFilmFrame(c, tRaw) {
  const t = clamp(tRaw, 0, SHINKAI_DURATION);
  c.save();

  let act = 1;
  // Smooth cinematic cross-dissolves / light-blooms between the 4 Shinkai Acts!
  if (t < 11.45) {
    renderAct1RainNight(c, t);
    act = 1;
  } else if (t < 12.15) {
    // Dissolve Act 1 -> Act 2
    const p = smooth((t - 11.45) / 0.70);
    const sB = getScratch('shB', c.canvas);
    renderAct1RainNight(c, t);
    renderAct2DawnCrossing(sB.ctx, t);
    c.globalAlpha = p;
    c.drawImage(sB.cv, 0, 0);
    c.globalAlpha = 1;
    act = 2;
  } else if (t < 21.45) {
    renderAct2DawnCrossing(c, t);
    act = 2;
  } else if (t < 22.20) {
    // Warm Dawn Light Bloom Transition into Cloud-Break (`Act 2 -> Act 3`)!
    const p = (t - 21.45) / 0.75;
    if (p < 0.5) renderAct2DawnCrossing(c, t);
    else renderAct3CloudBreak(c, t);
    const flash = Math.sin(p * Math.PI);
    c.fillStyle = `rgba(255, 248, 225, ${(flash * 0.78).toFixed(3)})`;
    c.fillRect(0, 0, SHINKAI_W, SHINKAI_H);
    act = 3;
  } else if (t < 31.15) {
    renderAct3CloudBreak(c, t);
    act = 3;
  } else if (t < 31.85) {
    // Golden Sunburst Transition (`Act 3 -> Act 4`)!
    const p = smooth((t - 31.15) / 0.70);
    const sB = getScratch('shB', c.canvas);
    renderAct3CloudBreak(c, t);
    renderAct4RooftopSunrise(sB.ctx, t);
    c.globalAlpha = p;
    c.drawImage(sB.cv, 0, 0);
    c.globalAlpha = 1;
    const flash = Math.sin(p * Math.PI);
    c.fillStyle = `rgba(255, 243, 196, ${(flash * 0.45).toFixed(3)})`;
    c.fillRect(0, 0, SHINKAI_W, SHINKAI_H);
    act = 4;
  } else {
    renderAct4RooftopSunrise(c, t);
    act = 4;
  }

  applyShinkaiGradeAndCaptions(c, t);
  c.restore();

  return { act };
}
