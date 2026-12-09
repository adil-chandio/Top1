import {
  PALETTE as P, rr, circle, cloudShape, mulberry32, clamp, lerp,
  easeOutCubic, easeOutBack, easeOutQuint, withGlow, text, chip,
} from '../lib/style.js';
import { WORLD, project, applyCamera, resetTransform } from './world.js';

/**
 * Origin at a point in world space with NO flip: this is raw canvas orientation, where
 * -y is UP in the world. Use it for things that stand on the ground: `rr(-w/2, -h, w, h)`
 * is a box sitting on y=0 and rising h metres. Objects that build upward in canvas
 * coordinates (clouds) use `upright` instead.
 */
function stand(ctx, x, y, fn) {
  ctx.save();
  ctx.translate(x, y);
  const shape = fn();
  ctx.restore();
  return shape;
}

/**
 * Move the origin to a point in world space and flip to ordinary maths orientation:
 * +y is UP. Anything standing on the point is drawn at positive local y, e.g.
 * `rr(-w/2, 0, w, h)` for a box sitting on the ground. Text is never drawn inside one
 * (it would be upside down), and the flip is why canvas-oriented art like cloudShape
 * (which builds upward from a baseline) lands the right way up.
 */
function upright(ctx, x, y, fn) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, -1);
  const shape = fn();
  ctx.restore();
  return shape;
}

/**
 * Draw a cloud in world coordinates: `base` is the altitude of its flat underside.
 * The fill happens inside the flipped frame, which is why callers cannot get the
 * geometry right and the paint wrong.
 */
function cloud(ctx, opts) {
  const { base, height, shade = 0.8, rim = null, ...rest } = opts;
  return upright(ctx, 0, base, () => {
    const shape = cloudShape(ctx, { ...rest, y: -height, h: height });
    shape.fill(ctx);
    if (shade) shape.shade(ctx, shade);
    if (rim) {
      ctx.save();
      shape.path();
      ctx.clip('nonzero');
      const g = ctx.createLinearGradient(-rest.w / 2, height, rest.w * 0.2, 0);
      g.addColorStop(0, rim);
      g.addColorStop(1, 'rgba(255,138,92,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-rest.w, -height, rest.w * 2, height * 2);
      ctx.restore();
    }
    return shape;
  });
}

function screen(ctx, cam, W, H, fn) {
  resetTransform(ctx);
  fn(W, H, W / cam.span);
  applyCamera(ctx, cam, W, H);
}

/** A dimension line with caps, plus the µm chip once the measuring beat lands. */
function drawMeasure(ctx, sx, sy, r, k, local) {
  const kk = easeOutCubic(k);
  ctx.save();
  ctx.globalAlpha = kk;
  ctx.strokeStyle = P.sun;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sx - r * kk, sy);
  ctx.lineTo(sx + r * kk, sy);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(sx - r * kk, sy - 12);
  ctx.lineTo(sx - r * kk, sy + 12);
  ctx.moveTo(sx + r * kk, sy - 12);
  ctx.lineTo(sx + r * kk, sy + 12);
  ctx.stroke();
  ctx.restore();
  if (local > 2.9) {
    chip(ctx, '≈ 20 µm', sx + r + 104, sy - 54, {
      size: 40, font: 'NunitoHeavy', fg: P.sun, border: 'rgba(255,209,102,0.45)',
    });
  }
}

/** Thin leader line in world space, for labelling without a caption box. */
function line(ctx, x0, y0, x1, y1) {
  ctx.save();
  ctx.strokeStyle = 'rgba(127,233,255,0.55)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.setLineDash([]);
  if (outline) {
    // the cube edge, so the measured volume is a box and not a haze
    ctx.globalAlpha = 0.85 * reveal;
    ctx.strokeStyle = 'rgba(199,232,255,0.9)';
    ctx.lineWidth = 5;
    rr(ctx, x0, y0, size, size * reveal, 26);
    ctx.stroke();
  }
  ctx.restore();
}

function dot(ctx, x, y, r) {
  circle(ctx, x, y, r);
  ctx.fill();
}

// ---------------------------------------------------------------- the hero cloud

function drawCumulus(ctx, cam, t, opts = {}) {
  const { alpha = 1, glow = 0, light = 1, x = WORLD.cumulus.x } = opts;
  const c = WORLD.cumulus;
  const bob = 10 * Math.sin(t * 0.42);
  const drift = 22 * Math.sin(t * 0.27);
  ctx.save();
  ctx.globalAlpha = alpha;
  const height = 700;
  cloud(ctx, {
    x: x - c.halfW + drift,
    base: c.base + bob,
    height,
    w: c.halfW * 2,
    seed: 21,
    puffs: 9,
    top: '#ffffff',
    mid: '#e6f0ff',
    bottom: '#9dc0f4',
    glow,
    glowColor: 'rgba(127,233,255,0.5)',
    shade: 0.9 * light,
    rim: 'rgba(255,209,102,0.22)',
  });
  ctx.restore();
  return { base: c.base + bob, top: c.base + bob + height * 0.94 };
}

function drawCompanions(ctx, t, alpha = 1) {
  const far = [
    { x: -1150, y: 700, w: 340, a: 0.30 },
    { x: 1050, y: 780, w: 420, a: 0.26 },
    { x: 1700, y: 560, w: 260, a: 0.2 },
    { x: -1900, y: 900, w: 300, a: 0.22 },
  ];
  for (const [i, f] of far.entries()) {
    ctx.save();
    ctx.globalAlpha = f.a * alpha;
    cloud(ctx, {
      x: f.x - f.w / 2 + Math.sin(t * 0.18 + i * 2) * 40,
      base: f.y,
      height: f.w * 0.5,
      w: f.w,
      seed: 40 + i * 13,
      puffs: 7,
      top: '#dfe9ff',
      mid: '#b9cdf0',
      bottom: '#6f8fd0',
      shade: 0.35,
    });
    ctx.restore();
  }
}

/**
 * Ground. Drawn in screen space from the projected horizon so it can never paint the
 * sky, with a town silhouette for human scale when the horizon is far away.
 */
function drawGround(ctx, t, cam, W, H) {
  const [, gy] = project(cam, W, H, 0, 0);
  if (gy < -H || gy > H * 2.2) return;
  const ppu = W / cam.span;
  resetTransform(ctx);
  ctx.save();
  // skyline: a very shallow undulation, then straight down off frame
  ctx.beginPath();
  ctx.moveTo(0, Math.max(gy, -H));
  for (let sx = 0; sx <= W; sx += 16) {
    const wx = cam.x + (sx - W / 2) / ppu;
    const y = gy + Math.sin(wx * 0.0009 + 1.2) * 7 + Math.sin(wx * 0.0031) * 3;
    ctx.lineTo(sx, y);
  }
  ctx.lineTo(W, H + 10);
  ctx.lineTo(0, H + 10);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, gy, 0, gy + H * 0.55);
  g.addColorStop(0, '#0b152f');
  g.addColorStop(0.35, '#070e22');
  g.addColorStop(1, '#03060f');
  ctx.fillStyle = g;
  ctx.fill();
  // town, only when the horizon is far enough out to be a town
  if (ppu < 0.45) {
    const rnd = mulberry32(303);
    for (let i = 0; i < 44; i += 1) {
      const wx = -3400 + rnd() * 6800;
      const bw = 20 + rnd() * 44;
      const bh = 9 + rnd() * 26;
      const sx = W / 2 + (wx - cam.x) * ppu;
      const by = gy + Math.sin(wx * 0.0009 + 1.2) * 7;
      ctx.fillStyle = 'rgba(6,12,28,0.98)';
      rr(ctx, sx, by - bh, bw, bh + 5, 3);
      ctx.fill();
      if (rnd() > 0.5) {
        ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 0.7 + i * 1.7));
        ctx.fillStyle = rnd() > 0.65 ? P.sun : '#8fe9ff';
        ctx.fillRect(sx + bw * 0.26, by - bh * 0.68, 3, 3);
        ctx.globalAlpha = 1;
      }
    }
  }
  // soft horizon glow
  const hg = ctx.createLinearGradient(0, gy - 30, 0, gy + 22);
  hg.addColorStop(0, 'rgba(127,233,255,0)');
  hg.addColorStop(0.75, 'rgba(127,233,255,0.16)');
  hg.addColorStop(1, 'rgba(127,233,255,0)');
  ctx.fillStyle = hg;
  ctx.fillRect(0, gy - 30, W, 52);
  ctx.restore();
  applyCamera(ctx, cam, W, H);
}

/** The 1 km³ cube of air: 10 x 10 x 10 cells of 100 m. */
function drawAirCube(ctx, t, reveal = 1, cellAlpha = 0.5, outline = false) {
  const c = WORLD.cumulus;
  const size = 1000;
  const x0 = c.x - c.halfW;
  const y0 = c.base;
  ctx.save();
  // volume fill
  ctx.globalAlpha = 0.85 * reveal;
  const vg = ctx.createLinearGradient(0, y0, 0, y0 + size);
  vg.addColorStop(0, 'rgba(138,108,240,0.10)');
  vg.addColorStop(0.6, 'rgba(127,233,255,0.07)');
  vg.addColorStop(1, 'rgba(127,233,255,0.02)');
  ctx.fillStyle = vg;
  rr(ctx, x0, y0, size, size * reveal, 26);
  ctx.fill();
  ctx.globalAlpha = 1;
  // cells
  ctx.globalAlpha = cellAlpha * reveal;
  ctx.strokeStyle = 'rgba(127,233,255,0.75)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([12, 14]);
  ctx.lineDashOffset = -t * 16;
  ctx.beginPath();
  for (let i = 0; i <= 10; i += 1) {
    const gx = x0 + i * (size / 10);
    ctx.moveTo(gx, y0);
    ctx.lineTo(gx, y0 + size * reveal);
  }
  for (let j = 0; j <= 10; j += 1) {
    const gy = y0 + j * (size / 10) * reveal;
    ctx.moveTo(x0, gy);
    ctx.lineTo(x0 + size, gy);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  if (outline) {
    // the cube edge, so the measured volume is a box and not a haze
    ctx.globalAlpha = 0.85 * reveal;
    ctx.strokeStyle = 'rgba(199,232,255,0.9)';
    ctx.lineWidth = 5;
    rr(ctx, x0, y0, size, size * reveal, 26);
    ctx.stroke();
  }
  ctx.restore();
}

/** A 1.8 m person, for honest scale next to the water cube. */
function drawPerson(ctx, x, t, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  stand(ctx, x, 0, () => {
    const h = 1.8;
    ctx.fillStyle = '#1c2a49';
    rr(ctx, -h * 0.14, -h * 0.46, h * 0.28, h * 0.46, h * 0.1); // legs
    ctx.fill();
    ctx.fillStyle = '#2b3c63';
    rr(ctx, -h * 0.17, -h * 0.84, h * 0.34, h * 0.44, h * 0.13); // torso
    ctx.fill();
    ctx.fillStyle = '#39496f';
    dot(ctx, 0, -h * 0.93, h * 0.1); // head
    ctx.globalAlpha = alpha * (0.6 + 0.15 * Math.sin(t * 1.4));
    ctx.strokeStyle = 'rgba(255,209,102,0.85)';
    ctx.lineWidth = h * 0.022;
    ctx.beginPath();
    ctx.arc(0, -h * 0.93, h * 0.1, -0.9, 1.9);
    ctx.stroke();
  });
  ctx.restore();
}

// ---------------------------------------------------------------- scenes

export function buildScenes() {
  const scenes = {};

  // 1. HOOK — the harmless puff, framed against a whole sky.
  scenes.hook = {
    draw(ctx, { t, cam, local, W, H }) {
      const intro = easeOutCubic(clamp(local / 1.3));
      drawCompanions(ctx, t, intro * 0.9);
      drawGround(ctx, t, cam, W, H);
      drawCumulus(ctx, cam, t, { alpha: intro, glow: 28 + 8 * Math.sin(t * 0.9) });
      // after the question lands, a quiet weight pulse under the cloud
      const pulse = clamp((local - 3.6) / 0.8);
      if (pulse > 0) {
        screen(ctx, cam, W, H, (w, h) => {
          const [, by] = project(cam, w, h, 0, 610);
          const k = easeOutCubic(pulse);
          ctx.save();
          ctx.globalAlpha = 0.5 * k;
          ctx.strokeStyle = P.cyan;
          ctx.lineWidth = 3;
          ctx.setLineDash([10, 12]);
          ctx.lineDashOffset = t * 22;
          ctx.beginPath();
          ctx.ellipse(w * 0.5, by, 300 * k, 26 * k, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        });
      }
      // timed out of the frame by the next beat, which starts at 7.0 s
      return { title: { text: 'How much', sub: 'does a cloud weigh?', outAt: 5.4 } };
    },
  };

  // 2. VOLUME — one cubic kilometre of air, marked cell by cell.
  scenes.volume = {
    draw(ctx, { t, cam, local, W, H }) {
      const reveal = easeOutQuint(clamp(local / 1.5));
      drawGround(ctx, t, cam, W, H);
      drawCompanions(ctx, t, 0.5);
      drawAirCube(ctx, t, reveal, 0.4);
      drawCumulus(ctx, cam, t, { alpha: 0.62, light: 0.8 });
      drawAirCube(ctx, t, reveal, 0.85, true);
      // ruler: 1 km up the left edge of the cube
      screen(ctx, cam, W, H, (w, h) => {
        const k = clamp((local - 0.9) / 1.1);
        if (k <= 0) return;
        const [rx, y0] = project(cam, w, h, WORLD.cumulus.x - 520, 600);
        const [, y1] = project(cam, w, h, WORLD.cumulus.x - 520, 600 + 1000 * easeOutCubic(k));
        ctx.save();
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = P.mist;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(rx, y0);
        ctx.lineTo(rx, y1);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(rx - 15, y0);
        ctx.lineTo(rx + 15, y0);
        ctx.moveTo(rx - 15, y1);
        ctx.lineTo(rx + 15, y1);
        ctx.stroke();
        ctx.restore();
        if (k > 0.9) {
          text(ctx, '1 km', rx - 24, (y0 + y1) / 2, {
            size: 34, font: 'NunitoSemi', color: P.mist, align: 'right',
          });
        }
      });
    },
  };

  // 3. COUNT — half a gram of water in every cubic metre.
  scenes.count = {
    draw(ctx, { t, cam, local, W, H }) {
      const c = WORLD.cumulus;
      const reveal = easeOutQuint(clamp(local / 1.1));
      drawAirCube(ctx, t, reveal, 0.34);
      drawCumulus(ctx, cam, t, { alpha: 0.92 });
      const rnd = mulberry32(31);
      const cell = 100;
      const base = c.base;
      ctx.save();
      for (let i = 0; i < 10; i += 1) {
        for (let j = 0; j < 10; j += 1) {
          const cx0 = c.x - c.halfW + i * cell + cell / 2;
          const cy0 = base + j * cell + cell / 2;
          // only cells inside the cloud body: the water is in the cloud, not the sky
          const inside = ((cx0 - c.x) / 470) ** 2 + ((cy0 - 930) / 330) ** 2 <= 1;
          if (!inside) continue;
          const at = 0.4 + ((i + j) / 20) * 2.6 + rnd() * 0.5;
          const k = clamp((local - at) / 0.6);
          if (k <= 0) continue;
          const pop = easeOutBack(k, 1.8);
          const cx = cx0 + (rnd() - 0.5) * 16;
          const cy = cy0 + (rnd() - 0.5) * 16;
          const r = 22 * pop;
          const bob = Math.sin(t * 1.3 + i * 1.7 + j) * 5;
          withGlow(ctx, 'rgba(127,233,255,0.95)', 20, () => {
            const dg = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
            dg.addColorStop(0, '#ffffff');
            dg.addColorStop(1, P.cyan);
            ctx.fillStyle = dg;
            dot(ctx, cx, cy + bob, r);
          });
        }
      }
      ctx.restore();
      // the sum, landing with the narration
      screen(ctx, cam, W, H, (w, h) => {
        const k = clamp((local - 4.8) / 0.8);
        if (k <= 0) return;
        const pop = easeOutBack(k, 1.5);
        ctx.save();
        ctx.globalAlpha = clamp(k * 1.4);
        ctx.translate(w * 0.5, h * 0.835);
        ctx.scale(pop, pop);
        const label = '0.5 g  ×  1,000,000 m³  =  500,000 kg';
        ctx.font = '54px NunitoBlack';
        const tw = ctx.measureText(label).width;
        rr(ctx, -tw / 2 - 44, -54, tw + 88, 108, 54);
        ctx.fillStyle = 'rgba(7,14,34,0.88)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(127,233,255,0.4)';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        text(ctx, label, 0, 2, { size: 54, font: 'NunitoBlack', color: P.white });
        ctx.restore();
      });
    },
  };

  // 4. SCALE — 500 tonnes of water as one 7.9 m cube, next to a person and a bathtub.
  //
  // These props are drawn in SCREEN space from projected corners. Deep-zoom world
  // transforms (75 px per metre) hit rasteriser limits that silently clipped the top of
  // a world-space rounded rect; projecting first makes the drawing exact at any zoom and
  // keeps it a pure function of the camera.
  scenes.scale = {
    draw(ctx, { t, cam, local, W, H }) {
      drawGround(ctx, t, cam, W, H);
      const side = WORLD.cube.side;
      const x = WORLD.tub.x;
      const drop = clamp(local / 1.2);
      const y = lerp(side * 1.6, 0, easeOutQuint(drop));
      const settled = clamp((local - 1.2) / 1.3);
      const squash = 1 - 0.09 * Math.sin(clamp((local - 1.2) / 0.4) * Math.PI);
      const bob = Math.sin(t * 1.1) * 0.04 * settled;
      screen(ctx, cam, W, H, (w, h, ppu) => {
        const P = (wx, wy) => project(cam, w, h, wx, wy);
        const [cx, groundY] = P(x, y + bob);
        const cw = side * ppu;
        const chh = side * squash * ppu;
        const topY = groundY - chh;
        const perX = P(x - side * 0.74, 0)[0];
        const tubLeft = P(x + side * 0.9 - 0.85, 0)[0];
        const tubW = 1.7 * ppu;
        const tubH = 0.56 * ppu;
        const capH = side * 0.045 * ppu;
        const rad = Math.max(6, cw * 0.05);

        // contact shadow
        ctx.save();
        ctx.globalAlpha = 0.45 * drop;
        ctx.fillStyle = '#02060f';
        ctx.beginPath();
        ctx.ellipse(cx, groundY + 2, cw * 0.6, Math.max(4, chh * 0.06), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // the water cube
        ctx.save();
        // top face (the water surface)
        const topG = ctx.createLinearGradient(0, topY - capH, 0, topY);
        topG.addColorStop(0, '#d7f9ff');
        topG.addColorStop(1, '#6fe4fa');
        ctx.fillStyle = topG;
        rr(ctx, cx - cw / 2, topY - capH, cw, capH + rad, rad);
        ctx.fill();
        // front face
        const front = ctx.createLinearGradient(cx - cw / 2, topY, cx + cw / 2, groundY);
        front.addColorStop(0, '#63e0fa');
        front.addColorStop(0.5, '#2f8ce0');
        front.addColorStop(1, '#1b4fae');
        ctx.fillStyle = front;
        rr(ctx, cx - cw / 2, topY, cw, chh, rad);
        ctx.fill();
        // interior depth + surface shimmer, clipped to the front face
        ctx.save();
        rr(ctx, cx - cw / 2, topY, cw, chh, rad);
        ctx.clip();
        const deep = ctx.createLinearGradient(0, topY, 0, groundY);
        deep.addColorStop(0, 'rgba(6,26,74,0)');
        deep.addColorStop(1, 'rgba(6,26,74,0.62)');
        ctx.fillStyle = deep;
        ctx.fillRect(cx - cw / 2, topY, cw, chh);
        // flank shading keeps it a solid block rather than a flat sticker
        const flank = ctx.createLinearGradient(cx - cw / 2, 0, cx + cw / 2, 0);
        flank.addColorStop(0, 'rgba(255,255,255,0.16)');
        flank.addColorStop(0.45, 'rgba(255,255,255,0)');
        flank.addColorStop(1, 'rgba(4,18,54,0.34)');
        ctx.fillStyle = flank;
        ctx.fillRect(cx - cw / 2, topY, cw, chh);
        ctx.strokeStyle = 'rgba(255,255,255,0.3)';
        ctx.lineWidth = Math.max(2, cw * 0.012);
        for (let i = 0; i < 4; i += 1) {
          const yy = topY + chh * (0.2 + i * 0.2);
          ctx.beginPath();
          ctx.moveTo(cx - cw * 0.3, yy);
          ctx.quadraticCurveTo(cx, yy + Math.sin(t * 1.5 + i) * chh * 0.02, cx + cw * 0.3, yy);
          ctx.stroke();
        }
        ctx.restore();
        ctx.restore();

        // person for scale
        const pa = clamp((local - 0.9) / 0.8);
        if (pa > 0) {
          const ph = 1.8 * ppu;
          const [, py0] = P(0, 0);
          ctx.save();
          ctx.globalAlpha = pa;
          const pr = Math.max(2, ph * 0.03);
          ctx.fillStyle = '#1c2a49';
          rr(ctx, perX - ph * 0.14, py0 - ph * 0.46, ph * 0.28, ph * 0.46, pr);
          ctx.fill();
          ctx.fillStyle = '#2b3c63';
          rr(ctx, perX - ph * 0.17, py0 - ph * 0.84, ph * 0.34, ph * 0.44, pr * 1.3);
          ctx.fill();
          ctx.fillStyle = '#39496f';
          dot(ctx, perX, py0 - ph * 0.93, ph * 0.1);
          ctx.globalAlpha = pa * (0.6 + 0.15 * Math.sin(t * 1.4));
          ctx.strokeStyle = 'rgba(255,209,102,0.85)';
          ctx.lineWidth = Math.max(1.5, ph * 0.022);
          ctx.beginPath();
          ctx.arc(perX, py0 - ph * 0.93, ph * 0.1, -0.9, 1.9);
          ctx.stroke();
          ctx.restore();
        }

        // the bathtub that same water would fill
        const ta = clamp((local - 1.4) / 0.8);
        if (ta > 0) {
          const [, gy] = P(0, 0);
          ctx.save();
          ctx.globalAlpha = ta;
          ctx.fillStyle = '#c3d4ee';
          const footW = Math.max(6, 0.18 * ppu);
          const footH = Math.max(5, 0.17 * ppu);
          rr(ctx, tubLeft + tubW * 0.14, gy - footH, footW, footH, footH * 0.4);
          ctx.fill();
          rr(ctx, tubLeft + tubW * 0.68, gy - footH, footW, footH, footH * 0.4);
          ctx.fill();
          ctx.fillStyle = '#f2f6ff';
          rr(ctx, tubLeft, gy - footH - tubH, tubW, tubH + 2, tubW * 0.14);
          ctx.fill();
          ctx.fillStyle = '#7fe9ff';
          rr(ctx, tubLeft + tubW * 0.05, gy - footH - tubH * 0.86, tubW * 0.9, tubH * 0.68, tubH * 0.24);
          ctx.fill();
          ctx.restore();
        }

        // labels, each anchored to its own object
        const ka = clamp((local - 1.5) / 0.9);
        if (ka > 0) {
          ctx.save();
          ctx.globalAlpha = ka;
          chip(ctx, '500,000 litres', cx, topY - capH - 58, {
            size: 34, font: 'NunitoHeavy', fg: P.white,
            bg: 'rgba(6,13,32,0.72)', border: 'rgba(127,233,255,0.45)',
          });
          // height, on the cube's right flank
          const rx = cx + cw / 2;
          ctx.strokeStyle = 'rgba(201,216,255,0.7)';
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(rx, topY);
          ctx.lineTo(rx, groundY);
          ctx.moveTo(rx - 10, topY);
          ctx.lineTo(rx + 10, topY);
          ctx.moveTo(rx - 10, groundY);
          ctx.lineTo(rx + 10, groundY);
          ctx.stroke();
          text(ctx, '7.9 m', rx + 18, (topY + groundY) / 2, {
            size: 30, font: 'NunitoSemi', color: P.mist, align: 'left',
          });
          const [, perHead] = P(0, 2.1);
          text(ctx, '1.8 m', perX, perHead, { size: 28, font: 'NunitoSemi', color: P.mist });
          const [, tubTop] = P(0, 0.95);
          text(ctx, 'one bathtub', tubLeft + tubW / 2, tubTop, {
            size: 28, font: 'NunitoSemi', color: P.cyan,
          });
          ctx.restore();
        }
      });
    },
  };

  // 5. FLOAT — the micro world: droplets far too small to fall.
  scenes.float = {
    draw(ctx, { t, cam, W, H, local }) {
      const rnd = mulberry32(97);
      const drops = Array.from({ length: 30 }, () => ({
        x: (rnd() - 0.5) * 150,
        y: (rnd() - 0.5) * 96,
        r: 6 + rnd() * 9,
        ph: rnd() * 10,
        drift: 1.2 + rnd() * 2.2,
      }));
      resetTransform(ctx);
      // warm up-current haze, screen space, behind the droplets
      ctx.save();
      const haze = ctx.createLinearGradient(0, H, 0, 0);
      haze.addColorStop(0, 'rgba(138,108,240,0.22)');
      haze.addColorStop(0.6, 'rgba(90,80,190,0.06)');
      haze.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, 0, W, H);
      // rising air: soft rounded streaks
      ctx.lineCap = 'round';
      for (let i = 0; i < 22; i += 1) {
        const u = (i + 0.5) / 22;
        const bx = u * W + Math.sin(t * 0.5 + i) * 26;
        const phase = ((t * (60 + (i % 4) * 22) + i * 137) % (H + 220)) - 110;
        ctx.globalAlpha = 0.1 + 0.07 * Math.sin(i * 1.3);
        ctx.strokeStyle = P.violet;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(bx, H - phase);
        ctx.quadraticCurveTo(bx + Math.sin(t + i) * 8, H - phase - 40, bx, H - phase - 84);
        ctx.stroke();
      }
      ctx.restore();
      // droplets, fixed on-screen size so 20 µm stays legible
      for (const [i, d] of drops.entries()) {
        const drift = Math.sin(t * 0.5 + d.ph) * d.drift;
        const rise = ((t * 1.5 + d.ph * 9) % 120) - 60;
        const [sx, sy] = project(cam, W, H, d.x + drift, d.y + rise * 0.5);
        const r = Math.max(9, Math.min(30, (d.r / cam.span) * W + 9));
        const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 2.8);
        glow.addColorStop(0, 'rgba(127,233,255,0.4)');
        glow.addColorStop(1, 'rgba(127,233,255,0)');
        ctx.fillStyle = glow;
        dot(ctx, sx, sy, r * 2.8);
        const g = ctx.createLinearGradient(sx, sy - r, sx, sy + r);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.75, P.cyan);
        g.addColorStop(1, '#4fb8ff');
        ctx.fillStyle = g;
        dot(ctx, sx, sy, r);
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        dot(ctx, sx - r * 0.3, sy - r * 0.36, r * 0.24);
        if (i === 0) {
          // the measured droplet
          const k = clamp((local - 2.2) / 0.9);
          if (k > 0) {
            drawMeasure(ctx, sx, sy, r * 1.9, k, local);
          }
        }
      }
    },
  };

  // 6. TWIST — the same world, a storm tower, ten to sixteen times the water.
  scenes.twist = {
    draw(ctx, { t, cam, local, W, H }) {
      const build = easeOutQuint(clamp(local / 5.6));
      const top = lerp(4200, WORLD.storm.top, build);
      drawGround(ctx, t, cam, W, H);

      // One silhouette per part: a union of ellipses in a single path, so the tower
      // never reads as a stack of separate lobes.
      const towerTop = top - 700;
      const towerBase = WORLD.storm.base;

      // --- the tower
      const lobes = [];
      const steps = 26;
      for (let i = 0; i < steps; i += 1) {
        const u = i / (steps - 1);
        const y = lerp(towerBase + 120, towerTop, u);
        // A cumulonimbus tower is broad at the base, broadens again under the anvil,
        // and bulges like cauliflower all the way up.
        const flare = u > 0.72 ? ((u - 0.72) / 0.28) ** 2 * 1500 : 0;
        const taper = 4300 - 1500 * u + flare;
        const bumps = 1 + 0.045 * Math.sin(u * 23) + 0.03 * Math.sin(u * 57 + 1.2);
        const halfW = taper * bumps * lerp(0.55, 1, build);
        lobes.push([Math.sin(u * Math.PI) * -220, y, halfW, lerp(1300, 1150, u)]);
      }
      const towerPath = () => {
        ctx.beginPath();
        for (const [ox, cy, rx, ry] of lobes) {
          ctx.moveTo(ox + rx, cy);
          ctx.ellipse(ox, cy, rx, ry, 0, 0, Math.PI * 2);
        }
      };
      ctx.save();
      towerPath();
      const tg = ctx.createLinearGradient(0, towerBase, 0, towerTop);
      tg.addColorStop(0, '#39466e');
      tg.addColorStop(0.45, '#66759f');
      tg.addColorStop(0.8, '#9aa8cc');
      tg.addColorStop(1, '#cdd8ef');
      ctx.fillStyle = tg;
      ctx.fill('nonzero');
      // clipped lighting: lit left flank, shadowed right flank
      ctx.save();
      towerPath();
      ctx.clip('nonzero');
      const lit = ctx.createLinearGradient(-3200, 0, 3400, 0);
      lit.addColorStop(0, 'rgba(255,255,255,0.22)');
      lit.addColorStop(0.42, 'rgba(255,255,255,0.02)');
      lit.addColorStop(1, 'rgba(8,14,34,0.45)');
      ctx.fillStyle = lit;
      ctx.fillRect(-4200, towerBase - 400, 8400, towerTop - towerBase + 1200);
      // lightning heartbeat inside the cloud, never a strobe
      const strike = Math.max(0, Math.sin(local * 1.7) ** 14);
      if (strike > 0.03) {
        const flash = ctx.createLinearGradient(0, towerBase, 0, top);
        flash.addColorStop(0, `rgba(226,244,255,${0.55 * strike})`);
        flash.addColorStop(1, 'rgba(127,233,255,0)');
        ctx.fillStyle = flash;
        ctx.fillRect(-3400, towerBase, 6800, towerTop - towerBase);
      }
      ctx.restore();
      ctx.restore();

      // --- the anvil: a wide, flat glaciated sheet at the tropopause
      const capW = lerp(14000, 46000, easeOutCubic(clamp((local - 2.0) / 4.0)));
      const capY = top - 40;
      const anvil = [];
      const cols = 22;
      for (let i = 0; i < cols; i += 1) {
        const u = (i + 0.5) / cols;
        const bell = Math.sin(u * Math.PI) ** 0.5;
        anvil.push([
          (u - 0.5) * capW,
          capY + Math.sin(i * 2.3) * 90 - bell * 240,
          (capW / cols) * 1.75,
          lerp(300, 700, bell),
        ]);
      }
      const anvilPath = () => {
        ctx.beginPath();
        for (const [cx, cy, rx, ry] of anvil) {
          ctx.moveTo(cx + rx, cy);
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        }
      };
      ctx.save();
      anvilPath();
      const ag = ctx.createLinearGradient(0, capY - 700, 0, capY + 420);
      ag.addColorStop(0, '#f6f9ff');
      ag.addColorStop(0.6, '#d3ddf2');
      ag.addColorStop(1, '#93a3cd');
      ctx.fillStyle = ag;
      ctx.fill('nonzero');
      ctx.restore();

      // --- ground haze: the tower's base belongs to the same air as the ground
      screen(ctx, cam, W, H, (w, h) => {
        const [, gy] = project(cam, w, h, 0, 0);
        const g = ctx.createLinearGradient(0, gy - h * 0.16, 0, gy + h * 0.02);
        g.addColorStop(0, 'rgba(20,34,74,0)');
        g.addColorStop(0.7, 'rgba(26,42,86,0.55)');
        g.addColorStop(1, 'rgba(10,18,42,0.9)');
        ctx.fillStyle = g;
        ctx.fillRect(0, gy - h * 0.16, w, h * 0.2);
      });

      // --- the water concentration, bottom-left, away from the tower
      screen(ctx, cam, W, H, (w, h) => {
        const k = clamp((local - 2.6) / 0.9);
        if (k <= 0) return;
        ctx.save();
        ctx.globalAlpha = k;
        chip(ctx, '6–8 g of water per m³  ·  ten to sixteen times the puff from the start', 48, h - 108, {
          size: 32, font: 'NunitoSemi', fg: P.mist,
          bg: 'rgba(6,13,32,0.72)', border: 'rgba(127,233,255,0.32)', align: 'left',
        });
        ctx.restore();
      });

      // --- height ruler at the anvil edge
      screen(ctx, cam, W, H, (w, h) => {
        const k = clamp((local - 1.2) / 1.2);
        if (k <= 0) return;
        const [rx, y0] = project(cam, w, h, WORLD.storm.anvilX, 0);
        const [, y1] = project(cam, w, h, WORLD.storm.anvilX, lerp(0, top, easeOutCubic(k)));
        ctx.save();
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = P.coral;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(rx, y0);
        ctx.lineTo(rx, y1);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(rx - 18, y0);
        ctx.lineTo(rx + 18, y0);
        ctx.moveTo(rx - 18, y1);
        ctx.lineTo(rx + 18, y1);
        ctx.stroke();
        ctx.restore();
        if (k > 0.75) {
          const inside = rx > 300;
          text(ctx, 'up to 16 km', inside ? rx - 26 : rx + 26, (y0 + y1) / 2, {
            size: 36, font: 'NunitoHeavy', color: P.coral,
            align: inside ? 'right' : 'left',
          });
        }
      });
    },
  };

  // 7. RETURN — one breath, a few hundred million droplets.
  scenes.return = {
    draw(ctx, { t, cam, local, W, H }) {
      drawCompanions(ctx, t, 0.8);
      drawGround(ctx, t, cam, W, H);
      drawCumulus(ctx, cam, t, { alpha: 0.95, glow: 24 });
      screen(ctx, cam, W, H, (w, h) => {
        const inhale = Math.sin(clamp((local - 0.3) / 3.6) * Math.PI);
        ctx.save();
        ctx.globalAlpha = 0.1 + 0.1 * inhale;
        const bg = ctx.createRadialGradient(w * 0.8, h * 0.5, 10, w * 0.8, h * 0.5, 280);
        bg.addColorStop(0, 'rgba(255,255,255,0.85)');
        bg.addColorStop(1, 'rgba(127,233,255,0)');
        ctx.fillStyle = bg;
        dot(ctx, w * 0.8, h * 0.5, 280 + inhale * 40);
        ctx.restore();
        // motes streaming into the breath
        const rnd = mulberry32(404);
        ctx.save();
        for (let i = 0; i < 64; i += 1) {
          const ph = rnd();
          const speed = 0.3 + rnd() * 0.8;
          const life = ((local * speed + ph * 3) % 3) / 3;
          const sx = lerp(w * 0.06, w * 0.8, easeOutCubic(life)) + (rnd() - 0.5) * 90;
          const sy = h * (0.16 + rnd() * 0.6) + Math.sin(local * 1.4 + i) * 12;
          ctx.globalAlpha = Math.sin(life * Math.PI) * 0.75;
          ctx.fillStyle = P.cyan;
          dot(ctx, sx, sy, 2 + rnd() * 3.2);
        }
        ctx.restore();
        const k = clamp((local - 1.2) / 0.9);
        if (k > 0) {
          ctx.save();
          ctx.globalAlpha = clamp(k);
          const pop = easeOutBack(k, 1.5);
          ctx.translate(w * 0.5, h * 0.085);
          ctx.scale(pop, pop);
          chip(ctx, 'a breath  ·  a few hundred million droplets', 0, 0, {
            size: 40, font: 'NunitoSemi', fg: P.mist,
          });
          ctx.restore();
        }
      });
    },
  };

  // 8. HOLD — land the answer and hold still.
  scenes.hold = {
    draw(ctx, { t, cam, local, W, H }) {
      drawCompanions(ctx, t, 0.85);
      drawGround(ctx, t, cam, W, H);
      drawCumulus(ctx, cam, t, { alpha: 1, glow: 36 });
      screen(ctx, cam, W, H, (w, h) => {
        const k = clamp(local / 0.9);
        const pop = easeOutBack(k, 1.4);
        ctx.save();
        ctx.translate(w * 0.5, h * 0.10);
        ctx.scale(pop, pop);
        ctx.globalAlpha = clamp(k * 1.3);
        const a = '500 tonnes';
        const b = 'and it floats';
        ctx.font = '92px NunitoBlack';
        const wa = ctx.measureText(a).width;
        ctx.font = '58px NunitoSemi';
        const wb = ctx.measureText(b).width;
        const total = wa + 36 + wb;
        text(ctx, a, -total / 2, 0, {
          size: 92, font: 'NunitoBlack', color: P.white, align: 'left', glow: 24,
        });
        text(ctx, b, -total / 2 + wa + 36, 6, {
          size: 58, font: 'NunitoSemi', color: P.cyan, align: 'left',
        });
        ctx.restore();
      });
    },
  };

  return scenes;
}
