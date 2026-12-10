// Next-Level Expressive Sci-Fi Anime Hero Character System ("Aryan — Chrono-Runner")
// Features:
//  - Multi-layer jewel anime eyes (sclera + upper eyelid shadow + dual-gradient iris + dark pupil + 2 specular glints + dynamic pupil dilation + blink + gaze tracking!)
//  - Full facial emotion engine ('calm', 'shock', 'focus', 'strain', 'joy') with dynamic eyebrows, sweat drop, cheek warmth, and lip-synced anime mouth!
//  - Detailed Sci-Fi Wardrobe: High-collar Chrono-Tech Jacket with neon cyan LED piping, shoulder armor pads, hoodie strings, glowing chest chronometer emblem, billowing dual-tail longcoat, utility belt, cargo pants with knee pads, and antigravity jet-boots!
//  - Holographic Chrono-Gauntlet on foreground forearm + 2-Bone IK (`solveIK2`) full-body pose & camera-scale engine (supports full-body action, waist-up medium shots, and extreme close-ups cleanly!).

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

export function solveIK2(sx, sy, tx, ty, l1, l2, flip = 1) {
  const dx = tx - sx;
  const dy = ty - sy;
  const dist = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01);
  const base = Math.atan2(dy, dx);
  const cosA = clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * Math.max(0.001, dist)), -1, 1);
  const ang = base + flip * Math.acos(cosA);
  const ex = sx + Math.cos(ang) * l1;
  const ey = sy + Math.sin(ang) * l1;
  const hx = sx + Math.cos(base) * dist;
  const hy = sy + Math.sin(base) * dist;
  return { ex, ey, hx, hy, ang1: ang, ang2: Math.atan2(hy - ey, hx - ex) };
}

function drawCapsuleLimb(c, ax, ay, bx, by, wA, wB, fill, shade, rim, outline = '#121829') {
  const ang = Math.atan2(by - ay, bx - ax);
  const nx = Math.cos(ang + Math.PI / 2);
  const ny = Math.sin(ang + Math.PI / 2);

  const trace = (ox = 0, oy = 0) => {
    c.beginPath();
    c.moveTo(ax + ox + nx * (wA * 0.5), ay + oy + ny * (wA * 0.5));
    c.lineTo(bx + ox + nx * (wB * 0.5), by + oy + ny * (wB * 0.5));
    c.arc(bx + ox, by + oy, wB * 0.5, ang + Math.PI / 2, ang - Math.PI / 2, true);
    c.lineTo(ax + ox - nx * (wA * 0.5), ay + oy - ny * (wA * 0.5));
    c.arc(ax + ox, ay + oy, wA * 0.5, ang - Math.PI / 2, ang - Math.PI * 1.5, true);
    c.closePath();
  };

  c.save();
  trace(0, 0);
  c.fillStyle = shade || fill;
  c.fill();
  c.clip();

  // Base fill shifted away from shadow side for crisp anime cel-shading
  trace(nx * wA * 0.16, ny * wA * 0.16);
  c.fillStyle = fill;
  c.fill();

  if (rim) {
    c.strokeStyle = rim;
    c.lineWidth = Math.max(2, wA * 0.14);
    trace(0, 0);
    c.stroke();
  }
  c.restore();

  if (outline) {
    trace(0, 0);
    c.strokeStyle = outline;
    c.lineWidth = Math.max(1.8, wA * 0.085);
    c.lineJoin = 'round';
    c.stroke();
  }
}

// Deterministic blink schedule (natural double & single blinks, overridden during shock)
export function getAutoBlink(t, expr = 'calm') {
  if (expr === 'shock') return 0;
  const cyc = (t * 0.42 + 0.17) % 1;
  if (cyc < 0.038) {
    const u = cyc / 0.038;
    return Math.sin(u * Math.PI);
  }
  if (cyc > 0.52 && cyc < 0.552) {
    const u = (cyc - 0.52) / 0.032;
    return Math.sin(u * Math.PI);
  }
  return 0;
}

// Draw a detailed jewel-shaded Anime Eye (centered at local 0,0)
function drawAnimeEye(c, rx, ry, opts = {}) {
  const {
    lookX = 0,       // -1..1
    lookY = 0,       // -1..1
    blink = 0,       // 0..1
    pupilScale = 1,  // 0.65 (shock) .. 1.18 (wonder)
    irisTop = '#0e4c92',
    irisBot = '#4ef2ff',
    glow = 0.25,
    expr = 'calm',
    side = 1,        // -1 left eye, +1 right eye
  } = opts;

  const open = clamp(1 - blink, 0.04, 1);
  const h = ry * open * (expr === 'shock' ? 1.22 : expr === 'strain' ? 0.78 : expr === 'focus' ? 0.90 : 1.0);

  c.save();
  if (blink > 0.88) {
    // Closed curved anime lash arc
    c.strokeStyle = '#141726';
    c.lineWidth = Math.max(2.6, rx * 0.20);
    c.lineCap = 'round';
    c.beginPath();
    const smileArc = expr === 'joy' ? -ry * 0.35 : ry * 0.24;
    c.moveTo(-rx * 1.05, 0);
    c.quadraticCurveTo(0, smileArc, rx * 1.05, 0);
    c.stroke();
    c.restore();
    return;
  }

  // Happy ^ ^ crescent override if extreme joy smile
  if (expr === 'joySmile') {
    c.strokeStyle = '#141726';
    c.lineWidth = Math.max(3.0, rx * 0.22);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-rx, ry * 0.2);
    c.quadraticCurveTo(0, -ry * 0.85, rx, ry * 0.2);
    c.stroke();
    c.restore();
    return;
  }

  // Eye almond/rounded-rect silhouette clip
  const eyePath = () => {
    c.beginPath();
    c.moveTo(-rx, h * 0.08);
    c.bezierCurveTo(-rx * 0.85, -h * 1.05, rx * 0.85, -h * 1.05, rx, h * 0.05);
    c.bezierCurveTo(rx * 0.82, h * 0.98, -rx * 0.82, h * 0.98, -rx, h * 0.08);
    c.closePath();
  };

  eyePath();
  c.fillStyle = '#f6f9ff';
  c.fill();

  c.save();
  eyePath();
  c.clip();

  // Sclera top shadow band (classic Shinkai/ufotable eye depth!)
  c.fillStyle = 'rgba(118, 142, 188, 0.38)';
  c.fillRect(-rx * 1.2, -h * 1.1, rx * 2.4, h * 0.62);

  // Iris position + size
  const ix = lookX * rx * 0.32;
  const iy = lookY * h * 0.24;
  const irx = rx * 0.66 * clamp(pupilScale, 0.62, 1.18);
  const iry = ry * 0.86 * clamp(pupilScale, 0.62, 1.18);

  // Outer dark iris ring
  c.fillStyle = '#091b3a';
  c.beginPath();
  c.ellipse(ix, iy, irx, iry, 0, 0, TAU);
  c.fill();

  // Jewel gradient inside iris (deep sapphire top -> luminous cyan/gold bottom)
  const ig = c.createLinearGradient(ix, iy - iry, ix, iy + iry);
  ig.addColorStop(0, irisTop);
  ig.addColorStop(0.55, '#1b7fe0');
  ig.addColorStop(1, irisBot);
  c.fillStyle = ig;
  c.beginPath();
  c.ellipse(ix, iy, irx * 0.88, iry * 0.88, 0, 0, TAU);
  c.fill();

  // Lower luminous crescent inside iris
  c.fillStyle = 'rgba(165, 252, 255, 0.58)';
  c.beginPath();
  c.ellipse(ix, iy + iry * 0.34, irx * 0.62, iry * 0.34, 0, 0, Math.PI);
  c.fill();

  // Center dark pupil
  const pr = (expr === 'shock' ? 0.30 : 0.44) * irx;
  c.fillStyle = '#050a18';
  c.beginPath();
  c.ellipse(ix, iy - iry * 0.04, pr, pr * 1.18, 0, 0, TAU);
  c.fill();

  // Primary crisp white specular highlight (upper-left) + secondary tiny glint (lower-right)
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.ellipse(ix - irx * 0.34, iy - iry * 0.34, irx * 0.27, iry * 0.23, -0.3, 0, TAU);
  c.fill();

  c.fillStyle = 'rgba(255,255,255,0.88)';
  c.beginPath();
  c.arc(ix + irx * 0.30, iy + iry * 0.30, irx * 0.13, 0, TAU);
  c.fill();

  // Optional cyber/golden reflection spark in eye during climax
  if (glow > 0.05) {
    c.fillStyle = `rgba(255, 226, 138, ${clamp(glow, 0, 0.85)})`;
    c.beginPath();
    c.arc(ix + irx * 0.05, iy + iry * 0.42, irx * 0.18, 0, TAU);
    c.fill();
  }

  c.restore(); // end eye clip

  // Thick sculpted upper lash line + outer wing flick
  c.strokeStyle = '#0e1222';
  c.lineWidth = Math.max(2.6, rx * 0.22);
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-rx * 1.06, h * 0.10);
  c.bezierCurveTo(-rx * 0.82, -h * 1.08, rx * 0.82, -h * 1.08, rx * 1.08, h * 0.06);
  c.stroke();

  // Subtle lower lid crease
  c.strokeStyle = 'rgba(20, 26, 48, 0.55)';
  c.lineWidth = Math.max(1.3, rx * 0.09);
  c.beginPath();
  c.moveTo(-rx * 0.62, h * 0.88);
  c.quadraticCurveTo(0, h * 1.02, rx * 0.62, h * 0.86);
  c.stroke();

  // Upper eyelid fold line (anime double-lid detail)
  c.strokeStyle = 'rgba(32, 38, 66, 0.62)';
  c.lineWidth = Math.max(1.3, rx * 0.09);
  c.beginPath();
  c.moveTo(-rx * 0.78, -h * 0.92);
  c.quadraticCurveTo(side * rx * 0.05, -h * 1.32, rx * 0.82, -h * 0.88);
  c.stroke();

  c.restore();
}

// Draw Expressive Anime Head (3/4 heroic angle, facing +1 right or -1 left in caller transform)
// Head local origin (0,0) = base of neck!
export function drawHeroHead(c, R, opts = {}) {
  const {
    expr = 'calm',     // 'calm' | 'shock' | 'focus' | 'strain' | 'joy'
    mouthOpen = 0,     // 0..1 (from VO envelope or scream)
    blink = 0,         // 0..1
    lookX = 0.2,       // -1..1
    lookY = 0,         // -1..1
    wind = 0.3,        // 0..1 hair wind billow
    t = 0,
    rimColor = '#58f3ff',
    irisTop = '#0c4389',
    irisBot = '#52f6ff',
    visorDown = 0,     // 0..1 translucent HUD visor slide
    sweat = false,
  } = opts;

  c.save();

  // 1. Back hair spikes (behind neck & ear)
  c.fillStyle = '#0d1326';
  c.beginPath();
  c.moveTo(-R * 0.52, -R * 0.28);
  c.lineTo(-R * (0.98 + wind * 0.24), -R * 0.42 + Math.sin(t * 7) * R * 0.04 * wind);
  c.lineTo(-R * 0.78, -R * 0.78);
  c.lineTo(-R * (1.12 + wind * 0.28), -R * 1.06 + Math.cos(t * 6.3) * R * 0.05 * wind);
  c.lineTo(-R * 0.82, -R * 1.48);
  c.lineTo(-R * 0.25, -R * 1.85);
  c.lineTo(R * 0.42, -R * 1.72);
  c.closePath();
  c.fill();

  // 2. Muscular anime neck + shadow triangle under jaw
  c.fillStyle = '#d99f7e';
  c.beginPath();
  c.moveTo(-R * 0.26, R * 0.12);
  c.lineTo(-R * 0.22, -R * 0.36);
  c.lineTo(R * 0.22, -R * 0.34);
  c.lineTo(R * 0.26, R * 0.14);
  c.closePath();
  c.fill();

  // Cast jaw shadow on neck
  c.fillStyle = '#ad7357';
  c.beginPath();
  c.moveTo(-R * 0.22, -R * 0.36);
  c.lineTo(R * 0.22, -R * 0.34);
  c.lineTo(R * 0.14, -R * 0.06);
  c.lineTo(-R * 0.23, -R * 0.14);
  c.closePath();
  c.fill();

  // 3. Ear (left/back side of 3/4 head) + glowing sci-fi comms earpiece!
  c.fillStyle = '#ecc0a3';
  c.strokeStyle = '#1a1d30';
  c.lineWidth = Math.max(1.8, R * 0.032);
  c.beginPath();
  c.ellipse(-R * 0.58, -R * 0.78, R * 0.17, R * 0.24, -0.18, 0, TAU);
  c.fill();
  c.stroke();
  // Cyan cyber earpiece LED
  c.fillStyle = rimColor;
  c.beginPath();
  c.arc(-R * 0.57, -R * 0.78, R * 0.065, 0, TAU);
  c.fill();

  // 4. Sculpted 3/4 Anime Face Contour (forehead -> nose bridge -> chin -> jawline)
  const facePath = () => {
    c.beginPath();
    c.moveTo(-R * 0.54, -R * 1.08);
    c.bezierCurveTo(-R * 0.56, -R * 1.56, R * 0.58, -R * 1.62, R * 0.74, -R * 1.08);
    // Slight brow -> nose bridge -> crisp anime nose tip -> chin -> jaw
    c.lineTo(R * 0.77, -R * 0.84);
    c.lineTo(R * 0.86, -R * 0.68); // nose tip
    c.lineTo(R * 0.76, -R * 0.58);
    c.quadraticCurveTo(R * 0.72, -R * 0.26, R * 0.34, -R * 0.16); // chin
    c.quadraticCurveTo(-R * 0.18, -R * 0.20, -R * 0.52, -R * 0.58); // jaw to ear
    c.closePath();
  };

  facePath();
  c.fillStyle = '#f6cfb4';
  c.fill();

  // Cel-shaded face shadow on away-from-light left side + rim highlight on nose/cheek
  c.save();
  facePath();
  c.clip();
  c.fillStyle = '#dca284';
  c.beginPath();
  c.moveTo(-R * 0.62, -R * 1.7);
  c.lineTo(-R * 0.16, -R * 1.6);
  c.quadraticCurveTo(-R * 0.30, -R * 0.75, R * 0.06, -R * 0.12);
  c.lineTo(-R * 0.65, -R * 0.12);
  c.closePath();
  c.fill();

  // Rim highlight along front forehead/nose/chin facing light/rift
  c.strokeStyle = rimColor;
  c.globalAlpha = 0.65;
  c.lineWidth = Math.max(3, R * 0.07);
  c.beginPath();
  c.moveTo(R * 0.68, -R * 1.32);
  c.lineTo(R * 0.86, -R * 0.68);
  c.lineTo(R * 0.38, -R * 0.17);
  c.stroke();
  c.globalAlpha = 1;

  // Subtle warm cheek blush / exertion flush
  if (expr === 'joy' || expr === 'strain') {
    c.fillStyle = expr === 'joy' ? 'rgba(255, 138, 128, 0.26)' : 'rgba(255, 110, 110, 0.18)';
    c.beginPath();
    c.ellipse(R * 0.08, -R * 0.60, R * 0.18, R * 0.08, -0.1, 0, TAU);
    c.ellipse(R * 0.62, -R * 0.62, R * 0.13, R * 0.07, -0.1, 0, TAU);
    c.fill();
  }
  c.restore();

  facePath();
  c.strokeStyle = '#181c2e';
  c.lineWidth = Math.max(2.0, R * 0.036);
  c.lineJoin = 'round';
  c.stroke();

  // Crisp anime nose shadow wedge
  c.fillStyle = '#c98c6e';
  c.beginPath();
  c.moveTo(R * 0.76, -R * 0.73);
  c.lineTo(R * 0.84, -R * 0.68);
  c.lineTo(R * 0.72, -R * 0.64);
  c.closePath();
  c.fill();

  // 5. TWO EXPRESSIVE JEWEL ANIME EYES (Near eye larger, far 3/4 eye slightly narrower in perspective!)
  const pupilScale = expr === 'shock' ? 0.68 : expr === 'joy' ? 1.14 : expr === 'focus' ? 0.92 : 1.0;
  const eyeGlow = expr === 'joy' || expr === 'strain' ? 0.55 : 0.22;

  // Near Eye (left of nose)
  c.save();
  c.translate(R * 0.14, -R * 0.84);
  drawAnimeEye(c, R * 0.22, R * 0.19, {
    lookX, lookY, blink, pupilScale, irisTop, irisBot, glow: eyeGlow, expr, side: -1,
  });
  c.restore();

  // Far Eye (right of nose, 3/4 foreshortened)
  c.save();
  c.translate(R * 0.60, -R * 0.85);
  drawAnimeEye(c, R * 0.145, R * 0.175, {
    lookX: lookX * 0.85, lookY, blink, pupilScale, irisTop, irisBot, glow: eyeGlow, expr, side: 1,
  });
  c.restore();

  // 6. DYNAMIC EYEBROWS (drive emotion unmistakably!)
  c.strokeStyle = '#101528';
  c.lineWidth = Math.max(3.0, R * 0.062);
  c.lineCap = 'round';
  const drawBrows = () => {
    let nearInnerY = -R * 1.08;
    let nearOuterY = -R * 1.10;
    let farInnerY = -R * 1.08;
    let farOuterY = -R * 1.10;

    if (expr === 'shock') {
      nearInnerY = -R * 1.24; nearOuterY = -R * 1.18;
      farInnerY = -R * 1.23; farOuterY = -R * 1.17;
    } else if (expr === 'focus') {
      nearInnerY = -R * 0.98; nearOuterY = -R * 1.14;
      farInnerY = -R * 0.99; farOuterY = -R * 1.13;
    } else if (expr === 'strain') {
      nearInnerY = -R * 0.94; nearOuterY = -R * 1.16;
      farInnerY = -R * 0.95; farOuterY = -R * 1.15;
    } else if (expr === 'joy') {
      nearInnerY = -R * 1.15; nearOuterY = -R * 1.13;
      farInnerY = -R * 1.14; farOuterY = -R * 1.12;
    }

    // Near brow (outer = -0.10, inner = +0.34)
    c.beginPath();
    c.moveTo(-R * 0.10, nearOuterY);
    c.quadraticCurveTo(R * 0.12, Math.min(nearOuterY, nearInnerY) - R * 0.04, R * 0.35, nearInnerY);
    c.stroke();

    // Far brow (inner = +0.47, outer = +0.74)
    c.beginPath();
    c.moveTo(R * 0.47, farInnerY);
    c.quadraticCurveTo(R * 0.61, Math.min(farOuterY, farInnerY) - R * 0.03, R * 0.74, farOuterY);
    c.stroke();

    // Extra furrow wrinkle between brows in intense strain
    if (expr === 'strain') {
      c.lineWidth = Math.max(1.6, R * 0.03);
      c.beginPath();
      c.moveTo(R * 0.39, -R * 0.98);
      c.lineTo(R * 0.41, -R * 0.89);
      c.stroke();
    }
  };
  drawBrows();

  // 7. ANIME MOUTH + LIP-SYNC + TEETH / GRIT / SMILE!
  const mx = R * 0.44;
  const my = -R * 0.41;
  const openAmt = clamp(mouthOpen + (expr === 'shock' ? 0.35 : expr === 'strain' ? 0.42 : 0), 0, 1);

  c.save();
  c.translate(mx, my);
  if (expr === 'strain' && mouthOpen < 0.25) {
    // Gritted determined teeth!
    const mw = R * 0.28;
    const mh = R * 0.11;
    c.fillStyle = '#ffffff';
    c.strokeStyle = '#181c2e';
    c.lineWidth = Math.max(1.8, R * 0.032);
    c.beginPath();
    c.roundRect(-mw * 0.55, -mh * 0.5, mw, mh, R * 0.03);
    c.fill();
    c.stroke();
    c.beginPath();
    c.moveTo(-mw * 0.5, 0);
    c.lineTo(mw * 0.42, 0);
    c.stroke();
  } else if (openAmt > 0.10) {
    // Open speaking / shouting anime mouth with upper teeth band & warm tongue!
    const mw = R * (0.16 + openAmt * 0.16);
    const mh = R * (0.06 + openAmt * 0.20);
    c.beginPath();
    c.moveTo(-mw, -mh * 0.35);
    c.quadraticCurveTo(0, -mh * 0.65, mw * 0.88, -mh * 0.30);
    c.quadraticCurveTo(mw * 0.75, mh * 0.95, 0, mh);
    c.quadraticCurveTo(-mw * 0.85, mh * 0.92, -mw, -mh * 0.35);
    c.closePath();
    c.fillStyle = '#5a1e2b';
    c.fill();

    c.save();
    c.clip();
    // Upper white teeth strip
    c.fillStyle = '#ffffff';
    c.fillRect(-mw * 1.1, -mh * 0.7, mw * 2.2, mh * 0.52);
    // Warm pink tongue arc at bottom
    c.fillStyle = '#d96570';
    c.beginPath();
    c.ellipse(0, mh * 0.85, mw * 0.72, mh * 0.55, 0, 0, TAU);
    c.fill();
    c.restore();

    c.strokeStyle = '#181c2e';
    c.lineWidth = Math.max(1.8, R * 0.032);
    c.stroke();
  } else {
    // Closed expressive mouth (warm smile in joy, resolute line in focus/calm)
    c.strokeStyle = '#181c2e';
    c.lineWidth = Math.max(2.0, R * 0.035);
    c.lineCap = 'round';
    c.beginPath();
    if (expr === 'joy') {
      c.moveTo(-R * 0.16, -R * 0.02);
      c.quadraticCurveTo(R * 0.02, R * 0.11, R * 0.16, -R * 0.04);
    } else {
      c.moveTo(-R * 0.13, 0);
      c.quadraticCurveTo(0, expr === 'focus' ? -R * 0.03 : R * 0.03, R * 0.13, -R * 0.01);
    }
    c.stroke();
  }
  c.restore();

  // Optional anime sweat drop on temple during shock/strain
  if (sweat) {
    const sx = -R * 0.18;
    const sy = -R * 0.96 + ((t * 0.9) % 1) * R * 0.10;
    c.fillStyle = 'rgba(155, 238, 255, 0.88)';
    c.strokeStyle = '#1c3b63';
    c.lineWidth = Math.max(1.4, R * 0.024);
    c.beginPath();
    c.moveTo(sx, sy - R * 0.14);
    c.quadraticCurveTo(sx + R * 0.08, sy + R * 0.02, sx, sy + R * 0.08);
    c.quadraticCurveTo(sx - R * 0.08, sy + R * 0.02, sx, sy - R * 0.14);
    c.fill();
    c.stroke();
  }

  // 8. LAYERED WIND-SWEPT ANIME HAIR + SPECULAR HALO BAND!
  const wShift = Math.sin(t * 6.2) * R * 0.07 * wind - wind * R * 0.12;
  const hairPath = () => {
    c.beginPath();
    c.moveTo(-R * 0.64, -R * 0.86);
    c.quadraticCurveTo(-R * 0.78, -R * 1.56, -R * 0.12, -R * 1.84);
    c.quadraticCurveTo(R * 0.56, -R * 1.92, R * 0.92, -R * 1.38);
    // Layered front bangs sweeping across forehead without hiding eyebrows completely
    c.lineTo(R * (0.76 + wShift / R * 0.5), -R * 1.04);
    c.lineTo(R * 0.66, -R * 1.26);
    c.lineTo(R * (0.48 + wShift / R), -R * 0.94);
    c.lineTo(R * 0.36, -R * 1.24);
    c.lineTo(R * (0.14 + wShift / R), -R * 0.92);
    c.lineTo(R * 0.02, -R * 1.24);
    c.lineTo(-R * 0.24 + wShift, -R * 0.96);
    c.lineTo(-R * 0.34, -R * 1.18);
    c.lineTo(-R * 0.54 + wShift * 0.8, -R * 0.74);
    c.closePath();
  };

  hairPath();
  c.fillStyle = '#141c36';
  c.fill();

  c.save();
  hairPath();
  c.clip();
  // Top hair sheen gradient
  const hg = c.createLinearGradient(0, -R * 1.88, 0, -R * 0.85);
  hg.addColorStop(0, '#2a3c6e');
  hg.addColorStop(0.55, '#151e3b');
  hg.addColorStop(1, '#0b1022');
  c.fillStyle = hg;
  c.fillRect(-R * 1.2, -R * 2.0, R * 2.4, R * 1.4);

  // Classic animezig-zag angel-halo hair highlight band + rim tint!
  c.fillStyle = rimColor;
  c.globalAlpha = 0.42;
  c.beginPath();
  c.moveTo(-R * 0.42, -R * 1.42);
  c.quadraticCurveTo(R * 0.18, -R * 1.62, R * 0.74, -R * 1.34);
  c.lineTo(R * 0.66, -R * 1.22);
  c.quadraticCurveTo(R * 0.16, -R * 1.46, -R * 0.38, -R * 1.28);
  c.closePath();
  c.fill();
  c.globalAlpha = 1;
  c.restore();

  hairPath();
  c.strokeStyle = '#090d1b';
  c.lineWidth = Math.max(2.0, R * 0.035);
  c.lineJoin = 'round';
  c.stroke();

  // 9. Optional Translucent Sci-Fi HUD Tactical Visor over eyes!
  if (visorDown > 0.02) {
    c.save();
    c.globalAlpha = clamp(visorDown, 0, 1) * 0.78;
    const vy = lerp(-R * 1.35, -R * 0.84, clamp(visorDown, 0, 1));
    c.fillStyle = 'rgba(42, 234, 255, 0.28)';
    c.strokeStyle = '#6cf7ff';
    c.lineWidth = Math.max(2, R * 0.036);
    c.beginPath();
    c.moveTo(-R * 0.32, vy - R * 0.16);
    c.quadraticCurveTo(R * 0.36, vy - R * 0.26, R * 0.88, vy - R * 0.12);
    c.lineTo(R * 0.82, vy + R * 0.18);
    c.quadraticCurveTo(R * 0.34, vy + R * 0.24, -R * 0.22, vy + R * 0.12);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  }

  c.restore();
}

// Full Next-Level Sci-Fi Hero ("Aryan") with Detailed Clothes, Jacket, Coat Tails, Gauntlet & Expressive Head!
// Anchor `(x, y)` = ground point between feet when `scale = 1` (character height ~ 430 * scale px).
export function drawSciFiHero(c, opts = {}) {
  const {
    x = 960,
    y = 900,
    scale = 1.0,
    face = 1,          // +1 facing right, -1 facing left
    pose = 'stand',    // 'stand' | 'gauntlet' | 'sprint' | 'leap' | 'brace' | 'sunrise'
    phase = 0,
    lean = 0,
    headTilt = 0,
    expr = 'calm',
    mouthOpen = 0,
    blink = 0,
    lookX = 0.25,
    lookY = 0,
    wind = 0.35,
    t = 0,
    rimColor = '#58f3ff',
    emblemColor = '#4ef2ff',
    irisTop = '#0c4389',
    irisBot = '#52f6ff',
    visorDown = 0,
    sweat = false,
    gauntletGlow = 0.4,
    bootThruster = 0,
  } = opts;

  c.save();
  c.translate(x, y);
  c.scale(face * scale, scale);

  // Skeleton proportions (local units, total height ~ 430u)
  const headR = 46;
  const s = Math.sin(phase * TAU);
  const co = Math.cos(phase * TAU);

  let hipX = 0;
  let hipY = -205;
  let bodyLean = lean;

  // Target foot & hand coordinates in local space (relative to origin 0,0)
  let footFar = [-26, 0];
  let footNear = [28, 0];
  let handFar = [48, -225];
  let handNear = [-26, -210];
  let elbowFlipNear = 1;
  let elbowFlipFar = 1;

  if (pose === 'stand') {
    hipY = -206 + Math.sin(t * 2.4) * 3;
    bodyLean = 0.04 + lean;
    footFar = [-24, 0];
    footNear = [28, 0];
    handFar = [34, -198];
    handNear = [-28, -192];
  } else if (pose === 'gauntlet') {
    // Raising left/near forearm with glowing hologram gauntlet in front of chest/face!
    hipY = -204 + Math.sin(t * 2.6) * 2.5;
    bodyLean = 0.06 + lean;
    footFar = [-32, 0];
    footNear = [34, 0];
    handFar = [44, -205];
    handNear = [64, -278];
    elbowFlipNear = 1;
  } else if (pose === 'sprint') {
    hipY = -194 - Math.abs(co) * 14;
    bodyLean = 0.34 + lean;
    footFar = [-86 * s, -22 * Math.max(0, -s)];
    footNear = [86 * s, -22 * Math.max(0, s)];
    handFar = [74 * -s + 26, -250 - 26 * Math.abs(s)];
    handNear = [74 * s + 12, -245 - 26 * Math.abs(co)];
    elbowFlipNear = 1;
    elbowFlipFar = 1;
  } else if (pose === 'leap') {
    hipY = -215;
    bodyLean = 0.28 + lean;
    footFar = [-68, 22];
    footNear = [64, -36];
    handFar = [92, -326];
    handNear = [-62, -252];
  } else if (pose === 'brace') {
    // Bracing wide against time-singularity shockwave, BOTH hands thrust forward holding crystal shards!
    hipY = -188 + Math.sin(t * 18) * 1.8;
    bodyLean = 0.24 + lean;
    footFar = [-66, 0];
    footNear = [68, 0];
    handFar = [116, -278];
    handNear = [108, -250];
    elbowFlipNear = 1;
    elbowFlipFar = 1;
  } else if (pose === 'sunrise') {
    hipY = -208 + Math.sin(t * 1.8) * 2;
    bodyLean = -0.03 + lean;
    footFar = [-24, 0];
    footNear = [28, 0];
    handFar = [84, -298];
    handNear = [-24, -196];
  }

  const shX = hipX + Math.sin(bodyLean) * 118;
  const shY = hipY - Math.cos(bodyLean) * 118;
  const neckX = hipX + Math.sin(bodyLean) * 134;
  const neckY = hipY - Math.cos(bodyLean) * 134;

  // Solve 2-bone IK for both legs & arms
  const legFar = solveIK2(hipX - 8, hipY, footFar[0], footFar[1] - 18, 102, 100, -1);
  const legNear = solveIK2(hipX + 8, hipY, footNear[0], footNear[1] - 18, 102, 100, -1);
  const armFar = solveIK2(shX + 8, shY + 8, handFar[0], handFar[1], 72, 68, elbowFlipFar);
  const armNear = solveIK2(shX - 10, shY + 10, handNear[0], handNear[1], 72, 68, elbowFlipNear);

  // 1. BACK FLOWING SCI-FI TRENCH / JACKET COAT-TAILS (billowing dynamically in wind!)
  const wWave1 = Math.sin(t * 5.4) * 18 * wind;
  const wWave2 = Math.cos(t * 4.7 + 1.1) * 15 * wind;
  c.save();
  c.fillStyle = '#121d38';
  c.strokeStyle = '#0a1020';
  c.lineWidth = 2.6;
  c.beginPath();
  c.moveTo(hipX - 24, hipY - 12);
  c.bezierCurveTo(
    hipX - 72 - wind * 58, hipY + 42 + wWave1 * 0.5,
    hipX - 110 - wind * 95, hipY + 102 + wWave1,
    hipX - 92 - wind * 115, hipY + 144 + wWave2
  );
  c.lineTo(hipX - 28 - wind * 65, hipY + 126 + wWave1 * 0.6);
  c.quadraticCurveTo(hipX - 10, hipY + 62, hipX + 18, hipY + 6);
  c.closePath();
  c.fill();
  c.stroke();

  // Glowing cyan trim along coat-tail edge!
  c.strokeStyle = emblemColor;
  c.lineWidth = 2.4;
  c.beginPath();
  c.moveTo(hipX - 92 - wind * 115, hipY + 144 + wWave2);
  c.lineTo(hipX - 28 - wind * 65, hipY + 126 + wWave1 * 0.6);
  c.stroke();
  c.restore();

  // Helper to draw Sci-Fi Antigravity Boot at ankle
  const drawBoot = (ax, ay, fx, fy, isNear) => {
    const dark = isNear ? '#1a233b' : '#12182b';
    const plate = isNear ? '#dfe9f8' : '#b7c7df';
    c.save();
    c.translate(fx, fy);
    // Antigravity thruster jet under sole!
    if (bootThruster > 0.05) {
      const tg = c.createRadialGradient(0, 4, 2, -12, 18, 42 * bootThruster);
      tg.addColorStop(0, '#ffffff');
      tg.addColorStop(0.35, emblemColor);
      tg.addColorStop(1, 'rgba(56,240,255,0)');
      c.fillStyle = tg;
      c.beginPath();
      c.ellipse(-6, 12, 26 * bootThruster, 18 * bootThruster, -0.2, 0, TAU);
      c.fill();
    }
    // Boot silhouette
    c.fillStyle = dark;
    c.strokeStyle = '#0b0f1d';
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(-18, -24);
    c.lineTo(14, -24);
    c.lineTo(36, -6);
    c.quadraticCurveTo(42, 0, 34, 2);
    c.lineTo(-20, 2);
    c.quadraticCurveTo(-24, -10, -18, -24);
    c.closePath();
    c.fill();
    c.stroke();

    // White armored shin/toe plate + glowing cyan sole strip
    c.fillStyle = plate;
    c.beginPath();
    c.moveTo(-4, -22);
    c.lineTo(14, -22);
    c.lineTo(28, -8);
    c.lineTo(6, -8);
    c.closePath();
    c.fill();

    c.strokeStyle = emblemColor;
    c.lineWidth = 3.0;
    c.beginPath();
    c.moveTo(-18, -2);
    c.lineTo(32, -2);
    c.stroke();
    c.restore();
  };

  // 2. FAR ARM (drawn behind torso)
  drawCapsuleLimb(c, shX + 8, shY + 8, armFar.ex, armFar.ey, 26, 22, '#1d2d52', '#101a33', null);
  drawCapsuleLimb(c, armFar.ex, armFar.ey, armFar.hx, armFar.hy, 21, 16, '#243763', '#131f3b', emblemColor);
  // Far gloved hand
  c.fillStyle = '#1b2238';
  c.strokeStyle = '#0b0f1d';
  c.lineWidth = 2;
  c.beginPath();
  c.arc(armFar.hx, armFar.hy, 10.5, 0, TAU);
  c.fill();
  c.stroke();

  // 3. FAR LEG (cargo trousers + armored knee pad + boot)
  drawCapsuleLimb(c, hipX - 8, hipY, legFar.ex, legFar.ey, 34, 27, '#1c243b', '#101526', null);
  drawCapsuleLimb(c, legFar.ex, legFar.ey, legFar.hx, legFar.hy, 26, 20, '#192136', '#0e1322', null);
  drawBoot(legFar.hx, legFar.hy, footFar[0], footFar[1], false);

  // 4. NEAR LEG (cargo trousers + cyan-lit knee armor + boot)
  drawCapsuleLimb(c, hipX + 8, hipY, legNear.ex, legNear.ey, 36, 28, '#26314f', '#161d33', rimColor);
  drawCapsuleLimb(c, legNear.ex, legNear.ey, legNear.hx, legNear.hy, 27, 21, '#222c47', '#141a2e', rimColor);
  // Tactical knee pad
  c.fillStyle = '#dce7f7';
  c.strokeStyle = '#0d1324';
  c.lineWidth = 2.2;
  c.beginPath();
  c.roundRect(legNear.ex - 11, legNear.ey - 13, 24, 24, 6);
  c.fill();
  c.stroke();
  drawBoot(legNear.hx, legNear.hy, footNear[0], footNear[1], true);

  // 5. DETAILED SCI-FI TORSO & CHRONO-TECH JACKET!
  c.save();
  c.translate(hipX, hipY);
  c.rotate(bodyLean);

  // Inner dark compression tech-shirt + glowing Chrono Core on chest
  c.fillStyle = '#13192b';
  c.strokeStyle = '#0a0e1a';
  c.lineWidth = 2.5;
  c.beginPath();
  c.moveTo(-26, 4);
  c.lineTo(-32, -122);
  c.lineTo(30, -122);
  c.lineTo(26, 4);
  c.closePath();
  c.fill();
  c.stroke();

  // Left & Right Two-Tone White/Navy Sci-Fi Jacket Panels (open V-front showing chest core!)
  // Left (near) jacket panel — crisp white/silver tech fabric with navy shadow & cyan LED piping
  c.fillStyle = '#eef4ff';
  c.strokeStyle = '#11182b';
  c.lineWidth = 2.5;
  c.beginPath();
  c.moveTo(-34, -124);
  c.lineTo(-4, -118);
  c.lineTo(-6, 12);
  c.lineTo(-40, 18);
  c.quadraticCurveTo(-44, -56, -34, -124);
  c.closePath();
  c.fill();
  c.stroke();

  // Cel shadow strip on back of jacket panel
  c.fillStyle = '#b9cae6';
  c.beginPath();
  c.moveTo(-34, -122);
  c.lineTo(-20, -120);
  c.lineTo(-24, 15);
  c.lineTo(-40, 18);
  c.closePath();
  c.fill();

  // Right (far/front) jacket lapel panel
  c.fillStyle = '#d7e4f7';
  c.beginPath();
  c.moveTo(14, -120);
  c.lineTo(34, -118);
  c.lineTo(32, 10);
  c.lineTo(12, 8);
  c.closePath();
  c.fill();
  c.stroke();

  // Glowing Cyan/Gold LED Piping on Jacket Lapels + Shoulder Armor Pad
  c.strokeStyle = emblemColor;
  c.lineWidth = 2.8;
  c.beginPath();
  c.moveTo(-7, -114);
  c.lineTo(-8, 8);
  c.moveTo(15, -114);
  c.lineTo(14, 6);
  c.stroke();

  // Glowing Chest Chronometer Ring Emblem
  c.strokeStyle = emblemColor;
  c.lineWidth = 2.6;
  c.beginPath();
  c.arc(4, -76, 11, 0, TAU);
  c.stroke();
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.arc(4, -76, 4.5, 0, TAU);
  c.fill();

  // High Tech Jacket Stand-Collar + Floating Hoodie Drawstrings
  c.fillStyle = '#1c2b4f';
  c.strokeStyle = '#0b1020';
  c.lineWidth = 2.4;
  c.beginPath();
  c.moveTo(-32, -118);
  c.lineTo(-36, -144);
  c.lineTo(28, -142);
  c.lineTo(32, -116);
  c.quadraticCurveTo(4, -108, -32, -118);
  c.closePath();
  c.fill();
  c.stroke();

  c.strokeStyle = emblemColor;
  c.lineWidth = 2.2;
  c.beginPath();
  c.moveTo(-34, -138);
  c.lineTo(26, -136);
  c.stroke();

  // Utility Belt + Glowing Chrono-Buckle
  c.fillStyle = '#171d2e';
  c.strokeStyle = '#090d18';
  c.lineWidth = 2.2;
  c.beginPath();
  c.roundRect(-34, -6, 66, 15, 4);
  c.fill();
  c.stroke();
  c.fillStyle = emblemColor;
  c.fillRect(-4, -3, 14, 9);

  c.restore(); // end torso local space

  // 6. EXPRESSIVE ANIME HEAD (3/4 view with jewel eyes, brows, lip-sync & wind hair!)
  c.save();
  c.translate(neckX, neckY);
  c.rotate(headTilt + bodyLean * 0.35);
  drawHeroHead(c, headR, {
    expr, mouthOpen, blink, lookX, lookY, wind, t, rimColor, irisTop, irisBot, visorDown, sweat,
  });
  c.restore();

  // 7. NEAR FOREGROUND ARM + SCI-FI SHOULDER PAULDRON + HOLOGRAPHIC CHRONO-GAUNTLET!
  drawCapsuleLimb(c, shX - 10, shY + 10, armNear.ex, armNear.ey, 28, 23, '#eef4ff', '#b7c9e6', rimColor);
  // Armored shoulder pad with cyan stripe
  c.save();
  c.translate(shX - 12, shY + 8);
  c.rotate(armNear.ang1 - 0.9);
  c.fillStyle = '#f5f8ff';
  c.strokeStyle = '#11182b';
  c.lineWidth = 2.3;
  c.beginPath();
  c.roundRect(-18, -14, 34, 24, 8);
  c.fill();
  c.stroke();
  c.fillStyle = emblemColor;
  c.fillRect(-12, -4, 22, 4);
  c.restore();

  // Forearm + Glowing Chrono-Gauntlet!
  drawCapsuleLimb(c, armNear.ex, armNear.ey, armNear.hx, armNear.hy, 23, 18, '#1e2f57', '#101a34', emblemColor);
  c.save();
  const fAng = Math.atan2(armNear.hy - armNear.ey, armNear.hx - armNear.ex);
  c.translate((armNear.ex * 0.32 + armNear.hx * 0.68), (armNear.ey * 0.32 + armNear.hy * 0.68));
  c.rotate(fAng);
  c.fillStyle = '#162445';
  c.strokeStyle = emblemColor;
  c.lineWidth = 2.4;
  c.beginPath();
  c.roundRect(-20, -13, 38, 26, 6);
  c.fill();
  c.stroke();
  // Glowing gauntlet core dial
  if (gauntletGlow > 0.05) {
    const gg = c.createRadialGradient(2, 0, 1, 2, 0, 26 * (0.7 + gauntletGlow * 0.6));
    gg.addColorStop(0, '#ffffff');
    gg.addColorStop(0.35, emblemColor);
    gg.addColorStop(1, 'rgba(64,242,255,0)');
    c.fillStyle = gg;
    c.beginPath();
    c.arc(2, 0, 26 * (0.7 + gauntletGlow * 0.6), 0, TAU);
    c.fill();
  }
  c.restore();

  // Fingerless tactical glove hand
  c.fillStyle = '#1b2238';
  c.strokeStyle = '#0b0f1d';
  c.lineWidth = 2.2;
  c.beginPath();
  c.arc(armNear.hx, armNear.hy, 11.5, 0, TAU);
  c.fill();
  c.stroke();
  c.fillStyle = '#f2c7aa';
  c.beginPath();
  c.arc(armNear.hx + Math.cos(fAng) * 5, armNear.hy + Math.sin(fAng) * 5, 6.2, 0, TAU);
  c.fill();

  c.restore();

  // Return world coordinates of near hand & head for attaching holograms / lightning / shards!
  return {
    gauntletPos: [x + face * scale * armNear.hx, y + scale * armNear.hy],
    farHandPos: [x + face * scale * armFar.hx, y + scale * armFar.hy],
    headPos: [x + face * scale * neckX, y + scale * (neckY - headR * 0.85)],
  };
}
