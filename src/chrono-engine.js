// "AKHRI 50 SECONDS: CHRONO-PARADOX" — 50.0s Next-Level Expressive Sci-Fi Anime Movie Engine
// (`1920x1080` @ `30fps`, `src/chrono-engine.js`)
// Combines our Next-Level Expressive Sci-Fi Hero (`src/scifi-hero.js` — jewel anime eyes, dynamic eyebrows,
// lip-sync, Chrono-Tech jacket, billowing coat-tails, holographic gauntlet & antigravity boots) with 5 cinematic sci-fi acts!

import { drawHeroHead, drawSciFiHero, getAutoBlink } from './scifi-hero.js';

export const CHRONO_W = 1920;
export const CHRONO_H = 1080;
export const CHRONO_DURATION = 50.0;
export const CHRONO_FPS = 30;

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (p) => { p = clamp(p); return p * p * p * (10 - 15 * p + 6 * p * p); };

function rng(seed = 2099) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let z = Math.imul(s ^ (s >>> 15), 1 | s);
    z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

export const CHRONO_CHAPTERS = [
  { id: 1, at: 0.0, title: '11:59 PM Time-Freeze Shock', label: '0:00 · Act I: Time Freeze' },
  { id: 2, at: 12.0, title: 'Hologram Gauntlet & Shattered Sky', label: '0:12 · Act II: Sky Rift Alert' },
  { id: 3, at: 22.0, title: 'Zero-G Parkour Across Frozen Cars', label: '0:22 · Act III: Zero-G Sprint' },
  { id: 4, at: 32.0, title: 'Singularity Core Crystal Fusion', label: '0:32 · Act IV: Core Climax' },
  { id: 5, at: 41.5, title: 'Golden Time-Wave & Living Dawn', label: '0:42 · Act V: Dawn Restored' },
];

export const CHRONO_CAPTIONS = [
  [0.35, 6.00, 'Raat ke 11:59 par achanak saari duniya tham gayi — barish ki boondein hawa mein jam gayin!'],
  [6.10, 11.65, 'Meri ghari ulti chalnay lagi... sirf PACHAS SECONDS baqi hain!'],
  [12.20, 16.65, 'Meray hologram gauntlet ne khatray ka signal diya — shehar ke upar Time-Crystal toot chuka hai!'],
  [16.75, 21.30, 'Aur poori kayinat sheeshay ki tarah bikhar rahi hai!'],
  [22.15, 26.50, 'Ab ruknay ka waqt nahi! Hawa mein ruki hui gaariyon aur sheeshay par chhalang lagata hua...'],
  [26.60, 31.10, '...main seedha Time-Rift ke dil ki taraf daur para!'],
  [32.15, 36.20, 'Toofani kashish ne mujhay peechay dhakela, magar main ne poori taqat laga kar...'],
  [36.30, 40.25, '...Crystal ke dono tukron ko EK SATH JOR DIYA!'],
  [41.70, 45.70, 'Aur phir ek sunehri lehar phaili — ruki hui barish barsi, ghari aagay barhi...'],
  [45.80, 49.70, '...aur nayi subah ne poori duniya ko phir se ZINDA kar diya!'],
];

// Deterministic voice-activity cadence fallback (used in browser live-canvas mode when PCM envelope isn't passed)
function fallbackVoMouth(t) {
  for (const [t0, t1] of CHRONO_CAPTIONS) {
    if (t >= t0 && t <= t1) {
      const syll = 0.5 + 0.5 * Math.sin(t * 17.5) * Math.cos(t * 7.3);
      return syll > 0.32 ? clamp((syll - 0.25) * 1.15, 0, 0.92) : 0.06;
    }
  }
  return 0;
}

// Pre-seeded scene props
const RAIN_BEADS = (() => {
  const r = rng(1159);
  const arr = [];
  for (let i = 0; i < 95; i++) {
    arr.push({
      x: r() * CHRONO_W,
      y: r() * CHRONO_H,
      rad: 3.5 + r() * 8.5,
      spd: 560 + r() * 480,
      ph: r() * TAU,
    });
  }
  return arr;
})();

const CITY_BUILDINGS = (() => {
  const r = rng(2099);
  const arr = [];
  for (let i = 0; i < 24; i++) {
    const w = 78 + r() * 94;
    const h = 240 + r() * 470;
    arr.push({
      x: i * 86 - 40,
      w,
      h,
      hue: r() > 0.5 ? '#3af2ff' : '#ff4fd8',
      winSeed: Math.floor(r() * 1000),
    });
  }
  return arr;
})();

const SKY_SHARDS = (() => {
  const r = rng(4096);
  const arr = [];
  for (let i = 0; i < 34; i++) {
    const ang = r() * TAU;
    const dist = 90 + r() * 640;
    const sz = 22 + r() * 58;
    arr.push({
      ang,
      dist,
      sz,
      rot: r() * TAU,
      spin: (r() - 0.5) * 0.6,
      pts: [
        [Math.cos(0.2) * sz, Math.sin(0.2) * sz * 0.7],
        [Math.cos(2.1) * sz * 1.2, Math.sin(2.1) * sz * 0.8],
        [Math.cos(3.9) * sz * 0.9, Math.sin(3.9) * sz * 0.9],
        [Math.cos(5.3) * sz * 0.6, Math.sin(5.3) * sz * 0.6],
      ],
    });
  }
  return arr;
})();

const SUNRISE_CLOUDS = (() => {
  const r = rng(777);
  const out = [];
  for (let i = 0; i < 84; i++) {
    const h = Math.pow(r(), 0.78);
    out.push({
      x: 1120 + (r() - 0.5) * lerp(920, 260, h),
      y: 665 - h * 460 + (r() - 0.5) * 34,
      r: lerp(108, 48, h) * (0.78 + r() * 0.52),
      ph: r() * TAU,
    });
  }
  return out.sort((a, b) => b.y - a.y);
})();

// Shared Shinkai/Sci-Fi Starburst Lens Flare
function drawStarburstFlare(c, sx, sy, t, colCore = '#fff8df', colTint = 'rgba(110,235,255,0.45)', intensity = 1) {
  if (intensity <= 0.01) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = clamp(intensity, 0, 1);

  const g = c.createRadialGradient(sx, sy, 0, sx, sy, 175);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.24, colCore);
  g.addColorStop(0.58, colTint);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.beginPath();
  c.arc(sx, sy, 175, 0, TAU);
  c.fill();

  // 10 rotating starburst needles
  c.save();
  c.translate(sx, sy);
  c.rotate(t * 0.28);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    const len = i % 2 === 0 ? 190 : 105;
    c.strokeStyle = i % 2 === 0 ? 'rgba(255,250,235,0.52)' : colTint;
    c.lineWidth = i % 2 === 0 ? 2.6 : 1.5;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    c.stroke();
  }
  c.restore();

  // Anamorphic horizontal sci-fi streak (kept crisp & localized: 860px wide)
  const sg = c.createLinearGradient(sx - 430, sy, sx + 430, sy);
  sg.addColorStop(0, 'rgba(80,230,255,0)');
  sg.addColorStop(0.35, colTint);
  sg.addColorStop(0.5, 'rgba(255,255,255,0.85)');
  sg.addColorStop(0.65, colTint);
  sg.addColorStop(1, 'rgba(80,230,255,0)');
  c.fillStyle = sg;
  c.fillRect(sx - 430, sy - 2.5, 860, 5);

  // 5 Hexagonal aperture bokeh ghosts along Sun -> Center axis
  const dx = CHRONO_W * 0.5 - sx;
  const dy = CHRONO_H * 0.5 - sy;
  const ghosts = [
    [0.45, 22, 'rgba(110, 240, 255, 0.20)'],
    [0.78, 36, 'rgba(255, 175, 235, 0.16)'],
    [1.22, 18, 'rgba(145, 255, 220, 0.20)'],
    [1.58, 48, 'rgba(255, 220, 140, 0.14)'],
    [1.95, 28, 'rgba(130, 185, 255, 0.16)'],
  ];
  for (const [m, rad, col] of ghosts) {
    const gx = sx + dx * m;
    const gy = sy + dy * m;
    c.fillStyle = col;
    c.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + 0.25;
      const px = gx + Math.cos(a) * rad;
      const py = gy + Math.sin(a) * rad;
      if (k === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
    c.fill();
  }
  c.restore();
}

// Neon Cyber-Metropolis Backdrop + Giant Digital Clock Tower + Sky Time-Rift
function drawCyberCityBackdrop(c, t, opts = {}) {
  const {
    scrollX = 0,
    riftOpen = 0.3,
    riftX = 1280,
    riftY = 260,
    clockText = '11:59',
    horizonY = 760,
  } = opts;

  // Deep cyber-indigo sky gradient
  const sky = c.createLinearGradient(0, 0, 0, horizonY);
  sky.addColorStop(0, '#050716');
  sky.addColorStop(0.48, '#10193d');
  sky.addColorStop(0.82, '#1c2b5e');
  sky.addColorStop(1, '#2b3970');
  c.fillStyle = sky;
  c.fillRect(0, 0, CHRONO_W, CHRONO_H);

  // Fractured Time-Rift Vortex in the Sky!
  if (riftOpen > 0.02) {
    c.save();
    const rg = c.createRadialGradient(riftX, riftY, 8, riftX, riftY, 390 * riftOpen);
    rg.addColorStop(0, '#ffffff');
    rg.addColorStop(0.22, '#6df7ff');
    rg.addColorStop(0.52, 'rgba(168, 72, 255, 0.62)');
    rg.addColorStop(1, 'rgba(12, 18, 48, 0)');
    c.fillStyle = rg;
    c.fillRect(riftX - 450, riftY - 450, 900, 900);

    // Jagged lightning-glass reality cracks radiating from rift
    c.strokeStyle = '#9efbff';
    c.lineWidth = 2.6;
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * TAU + 0.3;
      c.beginPath();
      let px = riftX;
      let py = riftY;
      c.moveTo(px, py);
      for (let s = 1; s <= 4; s++) {
        const len = s * 62 * riftOpen;
        const jag = (k % 2 === 0 ? 1 : -1) * (s % 2 === 0 ? 18 : -14);
        px = riftX + Math.cos(a) * len - Math.sin(a) * jag;
        py = riftY + Math.sin(a) * len + Math.cos(a) * jag * 0.6;
        c.lineTo(px, py);
      }
      c.stroke();
    }

    // Floating crystalline sky shards around the rift
    for (let i = 0; i < SKY_SHARDS.length; i++) {
      const sh = SKY_SHARDS[i];
      const sx = riftX + Math.cos(sh.ang + t * 0.04) * sh.dist * riftOpen;
      const sy = riftY + Math.sin(sh.ang + t * 0.04) * sh.dist * 0.48 * riftOpen;
      c.save();
      c.translate(sx, sy);
      c.rotate(sh.rot + t * sh.spin * 0.25);
      c.fillStyle = i % 2 === 0 ? 'rgba(115, 244, 255, 0.28)' : 'rgba(214, 128, 255, 0.24)';
      c.strokeStyle = 'rgba(210, 252, 255, 0.72)';
      c.lineWidth = 1.5;
      c.beginPath();
      sh.pts.forEach((p, idx) => (idx === 0 ? c.moveTo(p[0], p[1]) : c.lineTo(p[0], p[1])));
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
    }
    c.restore();
  }

  // City Skyline Buildings + Glowing Neon Windows & Signs
  for (let i = 0; i < CITY_BUILDINGS.length; i++) {
    const b = CITY_BUILDINGS[i];
    const bx = ((b.x - scrollX * 0.35) % 2060 + 2060) % 2060 - 100;
    const by = horizonY - b.h;
    c.fillStyle = i % 2 === 0 ? '#0b1126' : '#111a38';
    c.fillRect(bx, by, b.w, b.h + 40);

    // Neon roof trim
    c.fillStyle = b.hue;
    c.globalAlpha = 0.65;
    c.fillRect(bx, by, b.w, 3);
    c.globalAlpha = 1;

    // Lit skyscraper window grid
    c.fillStyle = i % 3 === 0 ? 'rgba(90, 240, 255, 0.42)' : 'rgba(255, 196, 120, 0.32)';
    for (let wy = by + 18; wy < horizonY - 24; wy += 24) {
      for (let wx = bx + 10; wx < bx + b.w - 14; wx += 18) {
        if (((wx * 13 + wy * 7 + b.winSeed) % 11) > 4) {
          c.fillRect(wx, wy, 9, 12);
        }
      }
    }
  }

  // Iconic Chrono-Tower with Giant Glowing Digital Clock (`11:59` / Countdown)
  const tx = ((1470 - scrollX * 0.45) % 2200 + 2200) % 2200 - 120;
  c.fillStyle = '#090e21';
  c.strokeStyle = '#39e7ff';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(tx - 68, horizonY);
  c.lineTo(tx - 52, 190);
  c.lineTo(tx, 110);
  c.lineTo(tx + 52, 190);
  c.lineTo(tx + 68, horizonY);
  c.closePath();
  c.fill();
  c.stroke();

  c.fillStyle = 'rgba(8, 22, 46, 0.92)';
  c.strokeStyle = '#56f4ff';
  c.lineWidth = 2.2;
  c.beginPath();
  c.roundRect(tx - 56, 215, 112, 48, 8);
  c.fill();
  c.stroke();

  c.fillStyle = '#7bf9ff';
  c.font = '700 26px "Space Grotesk", monospace';
  c.textAlign = 'center';
  c.fillText(clockText, tx, 248);
  c.textAlign = 'left';
}

// Draw Frozen Hover-Car in Mid-Air (for Act I & Act III Zero-G Parkour!)
function drawHoverCar(c, x, y, tilt = -0.12, color = '#e63e6d') {
  c.save();
  c.translate(x, y);
  c.rotate(tilt);

  // Cyan under-chassis antigravity thruster glow
  const ug = c.createRadialGradient(0, 26, 4, 0, 26, 95);
  ug.addColorStop(0, 'rgba(104, 247, 255, 0.72)');
  ug.addColorStop(1, 'rgba(104, 247, 255, 0)');
  c.fillStyle = ug;
  c.fillRect(-110, -10, 220, 80);

  // Sleek cyberpunk coupe body
  c.fillStyle = color;
  c.strokeStyle = '#0d1224';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(-115, 14);
  c.lineTo(-92, -14);
  c.lineTo(-34, -36);
  c.lineTo(46, -36);
  c.lineTo(108, -6);
  c.lineTo(118, 16);
  c.lineTo(92, 26);
  c.lineTo(-96, 26);
  c.closePath();
  c.fill();
  c.stroke();

  // Glass canopy
  c.fillStyle = '#192c54';
  c.beginPath();
  c.moveTo(-74, -12);
  c.lineTo(-28, -31);
  c.lineTo(38, -31);
  c.lineTo(82, -8);
  c.closePath();
  c.fill();

  // Headlight beam cone (frozen in air!)
  const hg = c.createLinearGradient(112, 4, 280, 28);
  hg.addColorStop(0, 'rgba(255, 248, 200, 0.68)');
  hg.addColorStop(1, 'rgba(255, 248, 200, 0)');
  c.fillStyle = hg;
  c.beginPath();
  c.moveTo(114, -2);
  c.lineTo(285, -34);
  c.lineTo(285, 48);
  c.lineTo(114, 14);
  c.closePath();
  c.fill();

  c.restore();
}

// Draw Suspended 3D Glassy Raindrops (when `freeze = 1`, drops float as jewel spheres; when `freeze = 0`, streak as rain!)
function drawChronoRain(c, t, freeze = 1, warm = false) {
  c.save();
  for (let i = 0; i < RAIN_BEADS.length; i++) {
    const b = RAIN_BEADS[i];
    // Integrate motion smoothly: fast before freeze, suspended with tiny zero-G bob during freeze!
    const fallY = freeze < 0.99
      ? (b.y + t * b.spd * (1 - freeze)) % CHRONO_H
      : (b.y + 2.2 * b.spd) % CHRONO_H + Math.sin(t * 2.1 + b.ph) * 5;
    const rx = (b.x - (1 - freeze) * t * 70 + CHRONO_W * 4) % CHRONO_W;

    if (freeze < 0.45) {
      // Falling rain streak
      c.strokeStyle = warm ? 'rgba(255, 232, 185, 0.48)' : 'rgba(150, 226, 255, 0.46)';
      c.lineWidth = Math.max(1.4, b.rad * 0.24);
      c.beginPath();
      c.moveTo(rx, fallY);
      c.lineTo(rx - 7, fallY + 28 * (1 - freeze));
      c.stroke();
    } else {
      // Frozen 3D crystal water droplet suspended in mid-air (`35_shinkai` crescent + glint!)
      const r = b.rad * (0.65 + 0.35 * freeze);
      c.fillStyle = 'rgba(150, 235, 255, 0.20)';
      c.beginPath();
      c.arc(rx, fallY, r, 0, TAU);
      c.fill();

      c.strokeStyle = 'rgba(56, 175, 235, 0.62)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(rx, fallY, r, 0.25, Math.PI - 0.25);
      c.stroke();

      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(rx - r * 0.34, fallY - r * 0.34, Math.max(1.3, r * 0.26), 0, TAU);
      c.fill();
    }
  }
  c.restore();
}

// Holographic Countdown HUD Overlay (`T-MINUS 00:49.8` + Chrono-Paradox telemetry)
function drawChronoHudBadge(c, t, title, sub, remainSec, restored = false) {
  c.save();
  c.font = '700 21px "Space Grotesk", "DM Sans", sans-serif';
  const wTitle = c.measureText(title).width;
  c.font = '500 15px "DM Sans", sans-serif';
  const wSub = c.measureText(sub).width;
  const pillW = Math.max(690, Math.ceil(Math.max(wTitle, wSub)) + 260);

  c.fillStyle = 'rgba(7, 13, 30, 0.76)';
  c.strokeStyle = restored ? 'rgba(255, 214, 126, 0.68)' : 'rgba(88, 243, 255, 0.58)';
  c.lineWidth = 1.8;
  c.beginPath();
  c.roundRect(42, 34, pillW, 66, 16);
  c.fill();
  c.stroke();

  // Accent bar
  c.fillStyle = restored ? '#ffd26a' : '#4ef2ff';
  c.beginPath();
  c.roundRect(56, 48, 6, 38, 3);
  c.fill();

  c.fillStyle = '#f4f8ff';
  c.fillText(title, 76, 63);

  c.fillStyle = restored ? '#ffe29c' : '#9beeff';
  c.font = '500 15px "DM Sans", sans-serif';
  c.fillText(sub, 76, 86);

  // Right side of pill: Live Chronometer Counter!
  const timerBoxX = 42 + pillW - 168;
  c.fillStyle = restored ? 'rgba(255, 196, 82, 0.20)' : 'rgba(255, 62, 118, 0.22)';
  c.beginPath();
  c.roundRect(timerBoxX, 44, 152, 46, 10);
  c.fill();

  c.fillStyle = restored ? '#ffd97d' : '#ff6b96';
  c.font = '700 22px "Space Grotesk", monospace';
  c.textAlign = 'center';
  const label = restored ? '12:00 AM' : `T-${remainSec.toFixed(1).padStart(4, '0')}s`;
  c.fillText(label, timerBoxX + 76, 74);
  c.textAlign = 'left';
  c.restore();
}

// ============================================================================
// ACT I (0.0s – 12.0s): 11:59 PM TIME-FREEZE SHOCK & EXPRESSIVE CLOSE-UP!
//  - Subshot 1A (0.0–6.2s): Wide rainy neon street -> at t=2.3s a cyan Time-Shockwave freezes rain & hover-cars in mid-air!
//  - Subshot 1B (6.2–12.0s): Dramatic ANIME FACE CLOSE-UP! Jewel eyes widen & pupils contract in shock as frozen raindrops reflect in his irises!
// ============================================================================
function renderAct1TimeFreeze(c, t, mouthOpen) {
  const freeze = t < 2.2 ? 0 : smooth((t - 2.2) / 0.65);
  const remain = clamp(50 - t, 0, 50);

  if (t < 6.2) {
    // Wide Neon Overpass Shot
    drawCyberCityBackdrop(c, t, {
      scrollX: 0,
      riftOpen: freeze * 0.45,
      riftX: 1320,
      riftY: 230,
      clockText: '11:59',
      horizonY: 790,
    });

    // Wet neon asphalt street
    const road = c.createLinearGradient(0, 785, 0, CHRONO_H);
    road.addColorStop(0, '#0a1229');
    road.addColorStop(1, '#050814');
    c.fillStyle = road;
    c.fillRect(0, 785, CHRONO_W, 295);

    // Neon cyan/magenta lane reflections
    c.fillStyle = 'rgba(74, 242, 255, 0.16)';
    c.fillRect(0, 820, CHRONO_W, 8);
    c.fillStyle = 'rgba(255, 79, 216, 0.14)';
    c.fillRect(0, 910, CHRONO_W, 12);

    // Hover-car skidding & freezing mid-air!
    const carT = t < 2.2 ? t : 2.2 + (1 - Math.exp(-(t - 2.2) * 4)) * 0.18;
    drawHoverCar(c, 320 + carT * 210, 705 - freeze * 18, -0.08 * freeze, '#e63e6d');

    // Time-Stop Expanding Cyan Ring at t = 2.2s..3.5s
    if (t >= 2.2 && t < 3.6) {
      const u = (t - 2.2) / 1.4;
      c.save();
      c.strokeStyle = `rgba(120, 250, 255, ${(1 - u) * 0.85})`;
      c.lineWidth = 18 * (1 - u) + 2;
      c.beginPath();
      c.arc(1180, 420, u * 1650, 0, TAU);
      c.stroke();
      c.restore();
    }

    // Hero Aryan on foreground wet walkway reacting to the sudden time-stop!
    const expr = t < 2.25 ? 'calm' : 'shock';
    drawSciFiHero(c, {
      x: 1140,
      y: 945,
      scale: 1.08,
      face: -1,
      pose: t < 2.4 ? 'stand' : 'gauntlet',
      expr,
      mouthOpen,
      blink: getAutoBlink(t, expr),
      lookX: t < 2.3 ? 0.15 : 0.45,
      lookY: t < 2.3 ? 0.05 : -0.28,
      wind: freeze > 0.8 ? 0.12 : 0.55,
      t,
      sweat: t > 2.6,
      gauntletGlow: freeze * 0.85,
    });

    drawChronoRain(c, t, freeze, false);
  } else {
    // Subshot 1B (6.2s - 12.0s): EXTREME EXPRESSIVE ANIME CLOSE-UP!
    // Showcases detailed jewel eyes, contracting pupils, eyebrows, sweat drop, high-collar Chrono-Tech jacket & reverse digital watch!
    const lt = t - 6.2;
    const camZoom = 1 + lt * 0.025;

    c.save();
    c.translate(CHRONO_W * 0.5, CHRONO_H * 0.5);
    c.scale(camZoom, camZoom);
    c.translate(-CHRONO_W * 0.5, -CHRONO_H * 0.5);

    // Bokeh neon city night background
    const bg = c.createLinearGradient(0, 0, CHRONO_W, CHRONO_H);
    bg.addColorStop(0, '#060a1d');
    bg.addColorStop(0.55, '#12204a');
    bg.addColorStop(1, '#25174f');
    c.fillStyle = bg;
    c.fillRect(0, 0, CHRONO_W, CHRONO_H);

    // Out-of-focus neon city bokeh circles
    const bokeh = [
      [280, 260, 110, 'rgba(78, 242, 255, 0.18)'],
      [480, 620, 145, 'rgba(255, 79, 216, 0.15)'],
      [1540, 240, 130, 'rgba(98, 245, 255, 0.22)'],
      [1680, 680, 160, 'rgba(165, 92, 255, 0.18)'],
      [1320, 420, 95, 'rgba(255, 205, 112, 0.16)'],
    ];
    for (const [bx, by, br, col] of bokeh) {
      c.fillStyle = col;
      c.beginPath();
      c.arc(bx, by, br, 0, TAU);
      c.fill();
    }

    // Heroic Portrait Bust (scale 3.35 -> giant crisp anime eyes & jacket collar!)
    drawSciFiHero(c, {
      x: 785,
      y: 1790,
      scale: 3.35,
      face: 1,
      pose: 'gauntlet',
      expr: lt < 2.8 ? 'shock' : 'focus',
      mouthOpen,
      blink: getAutoBlink(t, lt < 2.8 ? 'shock' : 'focus'),
      lookX: lerp(0.1, 0.55, smooth(lt / 2.2)),
      lookY: lerp(-0.18, 0.12, smooth((lt - 1.5) / 2.2)),
      wind: 0.22,
      t,
      sweat: true,
      gauntletGlow: 1.0,
    });

    // Floating holographic reverse countdown ring projected in front of his gauntlet & eyes!
    const hx = 1365;
    const hy = 585;
    c.save();
    c.translate(hx, hy);
    c.strokeStyle = 'rgba(92, 247, 255, 0.78)';
    c.lineWidth = 3;
    c.setLineDash([14, 10]);
    c.beginPath();
    c.arc(0, 0, 148, -t * 1.4, -t * 1.4 + TAU * 0.82);
    c.stroke();
    c.setLineDash([]);

    c.strokeStyle = 'rgba(255, 92, 152, 0.75)';
    c.lineWidth = 2.2;
    c.beginPath();
    c.arc(0, 0, 118, t * 2.1, t * 2.1 + TAU * 0.65);
    c.stroke();

    c.fillStyle = 'rgba(8, 24, 48, 0.76)';
    c.beginPath();
    c.roundRect(-108, -42, 216, 84, 14);
    c.fill();
    c.strokeStyle = '#63f6ff';
    c.stroke();

    c.fillStyle = '#ff6b98';
    c.font = '700 16px "Space Grotesk", sans-serif';
    c.textAlign = 'center';
    c.fillText('CHRONO REVERSAL', 0, -14);
    c.fillStyle = '#ffffff';
    c.font = '700 34px "Space Grotesk", monospace';
    c.fillText(`00:${remain.toFixed(1).padStart(4, '0')}`, 0, 26);
    c.textAlign = 'left';
    c.restore();

    // Large foreground suspended crystal raindrops right in front of his face!
    drawChronoRain(c, t, 1.0, false);
    c.restore();
  }

  drawChronoHudBadge(
    c,
    t,
    'ACT I · 11:59 PM TIME-FREEZE ANOMALY',
    'Jewel Anime Eye Rig · Contracting Shock Pupils · Suspended 3D Raindrops',
    remain,
    false
  );
}

// ============================================================================
// ACT II (12.0s – 22.0s): HOLOGRAM GAUNTLET PROJECTION & SHATTERED SKY RIFT
//  - Waist-up dynamic 3/4 shot: Aryan scans the fractured 3D wireframe Time-Crystal hologram
//    rising from his wrist gauntlet, then slides down his glowing HUD tactical visor with fierce resolve!
// ============================================================================
function renderAct2HologramAlert(c, t, mouthOpen) {
  const lt = t - 12.0;
  const remain = clamp(50 - t, 0, 50);

  drawCyberCityBackdrop(c, t, {
    scrollX: 220 + lt * 12,
    riftOpen: 0.72 + 0.08 * Math.sin(t * 2.2),
    riftX: 1360,
    riftY: 250,
    clockText: 'ERR!',
    horizonY: 820,
  });

  // Rooftop parapet wall in foreground
  c.fillStyle = '#0c1328';
  c.fillRect(0, 815, CHRONO_W, 265);
  c.fillStyle = '#47f0ff';
  c.fillRect(0, 815, CHRONO_W, 3);

  // Tactically slide translucent cyan visor down after 18.2s!
  const visor = smooth((t - 18.2) / 0.75);
  const heroRef = drawSciFiHero(c, {
    x: 640,
    y: 1235,
    scale: 2.05,
    face: 1,
    pose: 'gauntlet',
    expr: lt < 3.2 ? 'shock' : 'focus',
    mouthOpen,
    blink: getAutoBlink(t, 'focus'),
    lookX: 0.48,
    lookY: -0.16,
    wind: 0.45,
    t,
    visorDown: visor,
    gauntletGlow: 1.0,
  });

  // 3D Hologram Projection Cone + Rotating Shattered Time-Crystal Halves above Gauntlet!
  const [gx, gy] = heroRef.gauntletPos;
  const holoX = gx + 170;
  const holoY = gy - 210;

  c.save();
  c.globalCompositeOperation = 'lighter';
  const cone = c.createLinearGradient(gx, gy, holoX, holoY - 110);
  cone.addColorStop(0, 'rgba(84, 246, 255, 0.52)');
  cone.addColorStop(1, 'rgba(84, 246, 255, 0.02)');
  c.fillStyle = cone;
  c.beginPath();
  c.moveTo(gx, gy);
  c.lineTo(holoX - 185, holoY - 125);
  c.lineTo(holoX + 185, holoY - 125);
  c.closePath();
  c.fill();

  // Rotating 3D Wireframe Split Crystal Halves + Alert Rings
  c.translate(holoX, holoY);
  const sep = 34 + 10 * Math.sin(t * 3.4);
  for (const side of [-1, 1]) {
    c.save();
    c.translate(side * sep, Math.sin(t * 4 + side) * 6);
    c.rotate(side * 0.22 + Math.sin(t * 1.7) * 0.12);
    c.fillStyle = side < 0 ? 'rgba(72, 242, 255, 0.26)' : 'rgba(255, 92, 198, 0.26)';
    c.strokeStyle = side < 0 ? '#7df9ff' : '#ff7ce0';
    c.lineWidth = 2.6;
    c.beginPath();
    c.moveTo(0, -86);
    c.lineTo(54, -18);
    c.lineTo(28, 72);
    c.lineTo(-42, 48);
    c.lineTo(-48, -32);
    c.closePath();
    c.fill();
    c.stroke();
    // Internal facet lines
    c.beginPath();
    c.moveTo(0, -86);
    c.lineTo(6, 12);
    c.lineTo(54, -18);
    c.moveTo(6, 12);
    c.lineTo(28, 72);
    c.moveTo(6, 12);
    c.lineTo(-48, -32);
    c.stroke();
    c.restore();
  }

  // Holographic Warning Readout Panel
  c.fillStyle = 'rgba(10, 28, 56, 0.78)';
  c.strokeStyle = '#5ef4ff';
  c.lineWidth = 1.8;
  c.beginPath();
  c.roundRect(-165, 102, 330, 64, 10);
  c.fill();
  c.stroke();

  c.fillStyle = '#ff739e';
  c.font = '700 16px "Space Grotesk", monospace';
  c.textAlign = 'center';
  c.fillText('ALERT: CHRONO-CRYSTAL FRACTURED', 0, 128);
  c.fillStyle = '#bffbff';
  c.font = '500 15px "DM Sans", sans-serif';
  c.fillText('REALITY COLLAPSE IN T-MINUS ' + remain.toFixed(1) + 's', 0, 152);
  c.textAlign = 'left';
  c.restore();

  drawChronoRain(c, t, 1.0, false);
  drawChronoHudBadge(
    c,
    t,
    'ACT II · HOLOGRAPHIC GAUNTLET & SKY RIFT',
    'Chrono-Tech Jacket · Sliding Tactical HUD Visor · 3D Wireframe Core Scan',
    remain,
    false
  );
}

// ============================================================================
// ACT III (22.0s – 32.0s): ZERO-GRAVITY SPRINT ACROSS FROZEN CARS & SHARDS!
//  - Dynamic tracking camera + anime speedlines as Aryan sprints & leaps across
//    mid-air suspended hover-cars, streetlamps, and giant glass shards with antigravity boot thrusters!
// ============================================================================
function renderAct3ZeroGSprint(c, t, mouthOpen) {
  const lt = t - 22.0;
  const remain = clamp(50 - t, 0, 50);
  const scrollX = 650 + lt * 460;

  // Slight kinetic Dutch-angle camera tilt!
  c.save();
  c.translate(CHRONO_W * 0.5, CHRONO_H * 0.5);
  c.rotate(-0.045 + Math.sin(lt * 2.4) * 0.015);
  c.scale(1.06, 1.06);
  c.translate(-CHRONO_W * 0.5, -CHRONO_H * 0.5);

  drawCyberCityBackdrop(c, t, {
    scrollX,
    riftOpen: 0.95,
    riftX: 1520,
    riftY: 270,
    clockText: `00:${Math.ceil(remain)}`,
    horizonY: 880,
  });

  // Anime diagonal speedlines across sky!
  c.save();
  c.strokeStyle = 'rgba(130, 245, 255, 0.22)';
  c.lineWidth = 2;
  for (let i = 0; i < 28; i++) {
    const sy = ((i * 41) % CHRONO_H);
    const sx = CHRONO_W - (((t * 1950 + i * 230) % (CHRONO_W + 500)) - 250);
    c.beginPath();
    c.moveTo(sx, sy);
    c.lineTo(sx + 210, sy - 14);
    c.stroke();
  }
  c.restore();

  // Repeating mid-air stepping platforms (frozen hover-cars + giant crystal shards)
  const platforms = [
    { x: 420, y: 760, type: 'car', col: '#ff4378', tilt: -0.14 },
    { x: 960, y: 650, type: 'shard', col: '#6cf7ff', tilt: 0.08 },
    { x: 1490, y: 560, type: 'car', col: '#4e7cff', tilt: -0.18 },
    { x: 2020, y: 660, type: 'shard', col: '#d87bff', tilt: -0.06 },
  ];

  const worldShift = (lt * 420) % 1600;
  for (let rep = -1; rep <= 1; rep++) {
    for (const p of platforms) {
      const px = p.x + rep * 1600 - worldShift;
      if (px < -320 || px > CHRONO_W + 320) continue;
      if (p.type === 'car') {
        drawHoverCar(c, px, p.y, p.tilt, p.col);
      } else {
        // Giant floating architectural glass/crystal slab
        c.save();
        c.translate(px, p.y);
        c.rotate(p.tilt);
        c.fillStyle = 'rgba(92, 238, 255, 0.28)';
        c.strokeStyle = '#9efbff';
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(-125, 10);
        c.lineTo(-45, -24);
        c.lineTo(120, -14);
        c.lineTo(88, 26);
        c.closePath();
        c.fill();
        c.stroke();
        c.restore();
      }
    }
  }

  // Hero parabolic parkour arc + sprint cycle!
  const jumpCycle = (lt * 0.78) % 1;
  const inAir = jumpCycle > 0.34 && jumpCycle < 0.86;
  const airArc = inAir ? Math.sin(((jumpCycle - 0.34) / 0.52) * Math.PI) : 0;
  const heroX = 760 + Math.sin(lt * 1.5) * 70;
  const heroY = 675 - airArc * 175;

  // Cyan afterimage motion trail behind hero during leaps!
  if (inAir) {
    c.save();
    c.globalAlpha = 0.24;
    drawSciFiHero(c, {
      x: heroX - 68,
      y: heroY + 26,
      scale: 1.06,
      face: 1,
      pose: 'leap',
      phase: lt * 2.8,
      expr: 'focus',
      mouthOpen: 0,
      blink: 0,
      wind: 1.0,
      t: t - 0.06,
      rimColor: '#4ef2ff',
      visorDown: 1,
      bootThruster: 0.9,
    });
    c.restore();
  }

  drawSciFiHero(c, {
    x: heroX,
    y: heroY,
    scale: 1.12,
    face: 1,
    pose: inAir ? 'leap' : 'sprint',
    phase: lt * 2.9,
    expr: 'focus',
    mouthOpen,
    blink: getAutoBlink(t, 'focus'),
    lookX: 0.55,
    lookY: -0.18,
    wind: 0.95,
    t,
    visorDown: 1.0,
    gauntletGlow: 0.9,
    bootThruster: inAir ? 1.0 : 0.55,
  });

  drawChronoRain(c, t, 1.0, false);
  c.restore();

  drawChronoHudBadge(
    c,
    t,
    'ACT III · ZERO-GRAVITY PARKOUR SPRINT',
    '2-Bone IK Sprint & Leap · Antigravity Boot Thrusters · Billowing Trench Coat',
    remain,
    false
  );
}

// ============================================================================
// ACT IV (32.0s – 41.5s): SINGULARITY CORE & CRYSTAL FUSION CLIMAX!
//  - Inside the roaring Chrono-Singularity above the city! Electromagnetic lightning & wind push Aryan back;
//    with gritted teeth, glowing golden-cyan anime eyes, and maximum effort, he slams the two Crystal Halves together at t=40.3s!
// ============================================================================
function renderAct4CoreFusion(c, t, mouthOpen) {
  const lt = t - 32.0;
  const fusionProgress = smooth(lt / 8.2); // 0 -> 1 at t=40.2s!
  const fused = t >= 40.25;
  const flashWhite = t >= 40.20 ? smooth((t - 40.20) / 0.55) * (t > 41.0 ? 1 - smooth((t - 41.0) / 0.5) : 1) : 0;
  const remain = clamp(50 - t, 0.1, 50);

  // Camera shake builds up as the two halves resist fusion, then locks still in vacuum!
  const shakeAmt = !fused ? fusionProgress * 7.5 : 0;
  const shX = Math.sin(t * 43) * shakeAmt;
  const shY = Math.cos(t * 37) * shakeAmt * 0.7;

  c.save();
  c.translate(shX, shY);

  // Swirling cosmic singularity vortex background
  const bg = c.createRadialGradient(1180, 480, 30, 1180, 480, 1150);
  bg.addColorStop(0, fused ? '#fff8d8' : '#7ef9ff');
  bg.addColorStop(0.24, fused ? '#ffb84d' : '#5e34b8');
  bg.addColorStop(0.62, '#14133b');
  bg.addColorStop(1, '#050613');
  c.fillStyle = bg;
  c.fillRect(-30, -30, CHRONO_W + 60, CHRONO_H + 60);

  // Concentric rotating runic/chronometer energy rings around core (1220, 490)
  const cx = 1220;
  const cy = 490;
  c.save();
  c.translate(cx, cy);
  for (let rIdx = 0; rIdx < 3; rIdx++) {
    const rad = 180 + rIdx * 115;
    c.strokeStyle = rIdx % 2 === 0 ? 'rgba(110, 246, 255, 0.42)' : 'rgba(255, 130, 235, 0.35)';
    c.lineWidth = 3 - rIdx * 0.6;
    c.setLineDash([28, 16]);
    c.beginPath();
    c.arc(0, 0, rad, t * (rIdx % 2 ? -0.9 : 1.1), t * (rIdx % 2 ? -0.9 : 1.1) + TAU * 0.85);
    c.stroke();
  }
  c.setLineDash([]);
  c.restore();

  // Floating stone/metal spire platform under Aryan's boots
  c.fillStyle = '#0d1329';
  c.strokeStyle = '#5cf4ff';
  c.lineWidth = 2.5;
  c.beginPath();
  c.moveTo(260, 1080);
  c.lineTo(470, 845);
  c.lineTo(1060, 845);
  c.lineTo(1180, 1080);
  c.closePath();
  c.fill();
  c.stroke();

  // Hero bracing with all his strength (`pose: 'brace'`, `expr: 'strain'`, visor retracting so we see his fierce glowing eyes & gritted teeth!)
  const visor = 1 - smooth(lt / 1.4);
  const heroRef = drawSciFiHero(c, {
    x: 740,
    y: 852,
    scale: 1.55,
    face: 1,
    pose: 'brace',
    expr: fused ? 'joy' : 'strain',
    mouthOpen,
    blink: 0,
    lookX: 0.62,
    lookY: -0.06,
    wind: 1.15,
    t,
    rimColor: fused ? '#ffd978' : '#6cf8ff',
    emblemColor: fused ? '#ffd264' : '#58f3ff',
    irisTop: fused ? '#9c5208' : '#0c4389',
    irisBot: fused ? '#ffe378' : '#52f6ff',
    visorDown: visor,
    sweat: !fused,
    gauntletGlow: 1.2,
    bootThruster: 0.85,
  });

  // Two Giant Glowing Time-Crystal Halves being pushed together between his hands & the Singularity!
  const gap = fused ? 0 : lerp(175, 4, fusionProgress);
  const coreX = lerp(1160, 1020, fusionProgress * 0.4);
  const coreY = 465;

  // Lightning arcs connecting Aryan's gauntlets to the Crystal Halves!
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.strokeStyle = fused ? '#ffe89c' : '#7ef9ff';
  c.lineWidth = 3.4;
  for (const hPos of [heroRef.gauntletPos, heroRef.farHandPos]) {
    c.beginPath();
    c.moveTo(hPos[0], hPos[1]);
    const mx = (hPos[0] + coreX) * 0.5 + Math.sin(t * 31) * 18;
    const my = (hPos[1] + coreY) * 0.5 + Math.cos(t * 27) * 22;
    c.lineTo(mx, my);
    c.lineTo(coreX - gap * 0.5, coreY);
    c.stroke();
  }

  for (const side of [-1, 1]) {
    c.save();
    c.translate(coreX + side * gap, coreY + Math.sin(t * 14 + side) * (fused ? 0 : 5));
    c.fillStyle = fused ? 'rgba(255, 232, 142, 0.88)' : side < 0 ? 'rgba(86, 246, 255, 0.68)' : 'rgba(255, 110, 224, 0.68)';
    c.strokeStyle = '#ffffff';
    c.lineWidth = 3.5;
    c.beginPath();
    if (side < 0) {
      c.moveTo(0, -115);
      c.lineTo(4, 115);
      c.lineTo(-78, 38);
      c.lineTo(-74, -44);
    } else {
      c.moveTo(0, -115);
      c.lineTo(76, -42);
      c.lineTo(78, 40);
      c.lineTo(-4, 115);
    }
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  }
  c.restore();

  drawStarburstFlare(c, coreX, coreY, t, fused ? '#fff3c4' : '#d8fcff', fused ? 'rgba(255,198,90,0.55)' : 'rgba(92,244,255,0.48)', 0.55 + fusionProgress * 0.45);

  // Inset Dramatic Eye + Gritted-Teeth Reaction Cut-In Banner (34.2s – 38.8s) for peak anime intensity!
  if (t >= 34.2 && t < 38.8) {
    const cutIn = Math.min(smooth((t - 34.2) / 0.35), smooth((38.8 - t) / 0.35));
    c.save();
    c.globalAlpha = cutIn;
    c.beginPath();
    c.moveTo(0, 145);
    c.lineTo(760, 115);
    c.lineTo(690, 355);
    c.lineTo(0, 385);
    c.closePath();
    c.fillStyle = 'rgba(8, 18, 44, 0.92)';
    c.fill();
    c.strokeStyle = '#6cf8ff';
    c.lineWidth = 3.5;
    c.stroke();
    c.clip();

    // Speedlines inside anime cut-in
    c.strokeStyle = 'rgba(110, 245, 255, 0.25)';
    for (let i = 0; i < 14; i++) {
      const ly = 130 + i * 19;
      c.beginPath();
      c.moveTo(20, ly);
      c.lineTo(740, ly - 18);
      c.stroke();
    }

    c.save();
    c.translate(310, 405);
    c.scale(3.15, 3.15);
    drawHeroHead(c, 46, {
      expr: 'strain',
      mouthOpen: Math.min(0.18, mouthOpen * 0.25),
      blink: 0,
      lookX: 0.58,
      lookY: -0.05,
      wind: 1.0,
      t,
      rimColor: '#7af9ff',
      sweat: true,
    });
    c.restore();
    c.restore();
  }

  c.restore(); // end camera shake

  // Golden-White Fusion Flash Wave at t = 40.25s..41.5s!
  if (flashWhite > 0.01) {
    const rWave = smooth((t - 40.20) / 1.25) * 2200;
    c.save();
    const wg = c.createRadialGradient(coreX, coreY, 0, coreX, coreY, Math.max(40, rWave));
    wg.addColorStop(0, `rgba(255, 255, 245, ${flashWhite})`);
    wg.addColorStop(0.65, `rgba(255, 218, 128, ${flashWhite * 0.85})`);
    wg.addColorStop(1, 'rgba(255, 190, 90, 0)');
    c.fillStyle = wg;
    c.fillRect(0, 0, CHRONO_W, CHRONO_H);
    c.restore();
  }

  drawChronoHudBadge(
    c,
    t,
    fused ? 'ACT IV · CHRONO-CRYSTAL FUSED!' : 'ACT IV · SINGULARITY CORE CLIMAX',
    'Anime Cut-In Close-Up · Gritted Teeth & Glowing Eyes · Electromagnetic Crystal Lock',
    fused ? 0.0 : remain,
    fused
  );
}

// ============================================================================
// ACT V (41.5s – 50.0s): GOLDEN TIME-WAVE & SHINKAI SUNRISE RESTORATION!
//  - The sky heals into radiant Makoto Shinkai cobalt-to-gold clouds! Frozen raindrops melt and fall gently,
//    birds fly across the restored futuristic skyline, the clock ticks forward to `12:00 AM`, and Aryan smiles warmly!
// ============================================================================
function renderAct5DawnRestored(c, t, mouthOpen) {
  const lt = t - 41.5;
  const sunX = 1360;
  const sunY = lerp(520, 415, smooth(lt / 7.5));

  // Radiant Shinkai Dawn Sky (deep sapphire zenith -> lavender -> peach-gold horizon!)
  const sky = c.createLinearGradient(0, 0, 0, 790);
  sky.addColorStop(0, '#0f2557');
  sky.addColorStop(0.38, '#2d5ca8');
  sky.addColorStop(0.70, '#cf7ca8');
  sky.addColorStop(0.90, '#ffba7a');
  sky.addColorStop(1, '#fff0be');
  c.fillStyle = sky;
  c.fillRect(0, 0, CHRONO_W, CHRONO_H);

  // Sculpted 2-Pass Golden Sunrise Cumulonimbus Clouds (`35_shinkai` signature!)
  for (const b of SUNRISE_CLOUDS) {
    const bx = b.x - lt * 10;
    const br = b.r * (1 + 0.04 * Math.sin(t * 1.3 + b.ph));
    c.fillStyle = '#7e8fc2';
    c.beginPath();
    c.arc(bx, b.y, br, 0, TAU);
    c.fill();
  }
  for (const b of SUNRISE_CLOUDS) {
    const bx = b.x - lt * 10;
    const br = b.r * (1 + 0.04 * Math.sin(t * 1.3 + b.ph));
    const g = c.createRadialGradient(bx + br * 0.25, b.y - br * 0.28, br * 0.08, bx, b.y, br * 0.92);
    g.addColorStop(0, '#fff9e6');
    g.addColorStop(0.55, '#ffd49e');
    g.addColorStop(1, 'rgba(255, 198, 145, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(bx + br * 0.16, b.y - br * 0.18, br * 0.88, 0, TAU);
    c.fill();
  }

  // Restored futuristic skyline bathed in golden morning mist + `12:00` tower!
  for (let i = 0; i < CITY_BUILDINGS.length; i++) {
    const b = CITY_BUILDINGS[i];
    const bx = b.x;
    const by = 790 - b.h * 0.62;
    c.fillStyle = 'rgba(38, 48, 88, 0.72)';
    c.fillRect(bx, by, b.w * 0.9, b.h * 0.62 + 30);
    // Golden sunrise rim on right side of buildings
    c.fillStyle = 'rgba(255, 214, 138, 0.45)';
    c.fillRect(bx + b.w * 0.9 - 4, by, 4, b.h * 0.62);
  }

  // Restored Chrono-Tower showing `12:00` in warm gold!
  c.fillStyle = '#1d2444';
  c.strokeStyle = '#ffd67d';
  c.lineWidth = 2.2;
  c.beginPath();
  c.moveTo(1560 - 58, 790);
  c.lineTo(1560 - 44, 240);
  c.lineTo(1560, 165);
  c.lineTo(1560 + 44, 240);
  c.lineTo(1560 + 58, 790);
  c.closePath();
  c.fill();
  c.stroke();

  c.fillStyle = 'rgba(26, 22, 42, 0.88)';
  c.beginPath();
  c.roundRect(1560 - 50, 260, 100, 42, 8);
  c.fill();
  c.stroke();
  c.fillStyle = '#ffe088';
  c.font = '700 22px "Space Grotesk", monospace';
  c.textAlign = 'center';
  c.fillText('12:00', 1560, 289);
  c.textAlign = 'left';

  //Flock of birds flying freely again across the golden sky!
  c.strokeStyle = '#2d2442';
  c.lineWidth = 2.4;
  for (let i = 0; i < 7; i++) {
    const bx = 760 + lt * 78 + i * 54;
    const by = 320 - i * 16 + Math.sin(t * 5 + i) * 6;
    const wing = Math.sin(t * 9 + i * 1.2) * 8;
    c.beginPath();
    c.moveTo(bx - 11, by - wing);
    c.quadraticCurveTo(bx - 4, by - 4, bx, by);
    c.quadraticCurveTo(bx + 4, by - 4, bx + 11, by - wing);
    c.stroke();
  }

  // Rooftop overlook deck + sleek futuristic glass railing
  const floor = c.createLinearGradient(0, 790, 0, CHRONO_H);
  floor.addColorStop(0, '#2a3359');
  floor.addColorStop(1, '#12182e');
  c.fillStyle = floor;
  c.fillRect(0, 790, CHRONO_W, 290);

  // Golden sun puddle reflection on wet rooftop tiles!
  const pg = c.createRadialGradient(1320, 880, 10, 1320, 880, 380);
  pg.addColorStop(0, 'rgba(255, 236, 172, 0.52)');
  pg.addColorStop(1, 'rgba(255, 190, 110, 0)');
  c.fillStyle = pg;
  c.fillRect(880, 790, 880, 260);

  // Railing posts & top bar
  c.strokeStyle = '#ffd996';
  c.lineWidth = 3.5;
  c.beginPath();
  c.moveTo(0, 725);
  c.lineTo(CHRONO_W, 725);
  c.stroke();
  for (let rx = 80; rx < CHRONO_W; rx += 180) {
    c.strokeStyle = 'rgba(42, 52, 88, 0.85)';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(rx, 725);
    c.lineTo(rx, 792);
    c.stroke();
  }

  // Hero Aryan in warm golden rim-light (`pose: 'sunrise'`, `expr: 'joy'`, warm amber-gold reflected in his jewel eyes, smiling peacefully!)
  drawSciFiHero(c, {
    x: 690,
    y: 945,
    scale: 1.52,
    face: 1,
    pose: 'sunrise',
    expr: 'joy',
    mouthOpen,
    blink: getAutoBlink(t, 'joy'),
    lookX: 0.42,
    lookY: -0.14,
    wind: 0.42,
    t,
    rimColor: '#ffe08c',
    emblemColor: '#ffd166',
    irisTop: '#7a3e10',
    irisBot: '#ffdf7e',
    visorDown: 0,
    sweat: false,
    gauntletGlow: 0.55,
  });

  // Gentle warm sun-shower droplets falling freely again + Golden Starburst Lens Flare!
  const melt = 1 - smooth(lt / 1.4);
  drawChronoRain(c, t, melt, true);
  drawStarburstFlare(c, sunX, sunY, t, '#fff7d6', 'rgba(255, 198, 105, 0.46)', 0.95);

  // Floating golden dust motes
  c.fillStyle = 'rgba(255, 244, 196, 0.72)';
  for (let i = 0; i < 42; i++) {
    const mx = ((i * 137 + lt * 26) % CHRONO_W);
    const my = ((i * 89 - lt * 34) % CHRONO_H + CHRONO_H) % CHRONO_H;
    const mr = 1.6 + (i % 3) * 1.1;
    c.beginPath();
    c.arc(mx, my, mr, 0, TAU);
    c.fill();
  }

  // Opening golden flash fade-out from Act IV fusion
  if (lt < 0.85) {
    c.fillStyle = `rgba(255, 248, 225, ${(1 - lt / 0.85) * 0.78})`;
    c.fillRect(0, 0, CHRONO_W, CHRONO_H);
  }

  drawChronoHudBadge(
    c,
    t,
    'ACT V · TIMELINE RESTORED · 12:00 AM DAWN',
    'Warm Golden Rim-Light · Smiling Jewel Eyes · Shinkai Sunrise Finale',
    0.0,
    true
  );
}

// Cinematic Subtitle Pill + Bottom Timeline Progress Bar
function drawChronoCaptions(c, t) {
  let active = null;
  for (const cap of CHRONO_CAPTIONS) {
    if (t >= cap[0] && t <= cap[1]) {
      active = cap;
      break;
    }
  }
  if (active) {
    const [t0, t1, text] = active;
    const alpha = Math.min(1, (t - t0) / 0.22, (t1 - t) / 0.22);
    c.save();
    c.globalAlpha = clamp(alpha, 0, 1);
    c.font = '600 26px "DM Sans", "Space Grotesk", sans-serif';
    const tw = c.measureText(text).width;
    const pw = Math.min(1760, tw + 68);
    const px = (CHRONO_W - pw) * 0.5;
    const py = CHRONO_H - 96;

    c.fillStyle = 'rgba(6, 11, 26, 0.80)';
    c.strokeStyle = t >= 41.5 ? 'rgba(255, 214, 122, 0.55)' : 'rgba(92, 244, 255, 0.48)';
    c.lineWidth = 1.6;
    c.beginPath();
    c.roundRect(px, py, pw, 54, 14);
    c.fill();
    c.stroke();

    c.fillStyle = '#f8fbff';
    c.textAlign = 'center';
    c.fillText(text, CHRONO_W * 0.5, py + 35);
    c.textAlign = 'left';
    c.restore();
  }

  // Subtle bottom progress bar
  const prog = clamp(t / CHRONO_DURATION, 0, 1);
  c.fillStyle = 'rgba(255,255,255,0.14)';
  c.fillRect(0, CHRONO_H - 5, CHRONO_W, 5);
  c.fillStyle = t >= 41.5 ? '#ffd166' : '#4ef2ff';
  c.fillRect(0, CHRONO_H - 5, CHRONO_W * prog, 5);
}

export function renderChronoFilmFrame(c, rawT, opts = {}) {
  const t = clamp(rawT, 0, CHRONO_DURATION);
  const { voEnvelope = null, envFps = 30 } = opts;

  let mouthOpen = 0;
  if (voEnvelope && voEnvelope.length > 0) {
    const idx = Math.min(voEnvelope.length - 1, Math.max(0, Math.floor(t * envFps)));
    mouthOpen = voEnvelope[idx];
  } else {
    mouthOpen = fallbackVoMouth(t);
  }

  let act = 1;
  if (t < 12.0) {
    act = 1;
    renderAct1TimeFreeze(c, t, mouthOpen);
  } else if (t < 22.0) {
    act = 2;
    renderAct2HologramAlert(c, t, mouthOpen);
  } else if (t < 32.0) {
    act = 3;
    renderAct3ZeroGSprint(c, t, mouthOpen);
  } else if (t < 41.5) {
    act = 4;
    renderAct4CoreFusion(c, t, mouthOpen);
  } else {
    act = 5;
    renderAct5DawnRestored(c, t, mouthOpen);
  }

  // Subtle sci-fi warm/cool cinematic color grade vignette
  c.save();
  const vig = c.createRadialGradient(CHRONO_W * 0.5, CHRONO_H * 0.5, 520, CHRONO_W * 0.5, CHRONO_H * 0.5, 1180);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(4, 7, 20, 0.34)');
  c.fillStyle = vig;
  c.fillRect(0, 0, CHRONO_W, CHRONO_H);
  c.restore();

  drawChronoCaptions(c, t);
  return { act, t, mouthOpen };
}
