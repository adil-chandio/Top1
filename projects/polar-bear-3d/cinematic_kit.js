// MONARCH CAM — CINEMATIC KIT v1 (reusable look module: split-tone + vignette + grain + letterbox)
// One-time template: import into ANY film page for an instant filmic grade (zero extra render passes).

const GRAIN_TILE = (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const c = cv.getContext('2d');
  const img = c.createImageData(256, 256);
  let seed = 1337;
  for (let i = 0; i < img.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const v = 128 + ((seed % 64) - 32);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  return cv;
})();

export function drawCinematicGrade(ctx, t, opts = {}) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const strength = opts.strength ?? 1;

  // 1. Split-tone: cool shadows (teal wash) + warm key glow top-right
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  const cool = ctx.createLinearGradient(0, H, W, 0);
  cool.addColorStop(0, 'rgba(20,60,110,0.55)');
  cool.addColorStop(1, 'rgba(255,170,90,0.30)');
  ctx.fillStyle = cool;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // 2. Deep contrast wash (filmic bottom lift removal)
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  const grade = ctx.createLinearGradient(0, 0, 0, H);
  grade.addColorStop(0, 'rgba(200,214,230,1)');
  grade.addColorStop(0.55, 'rgba(178,192,212,1)');
  grade.addColorStop(1, 'rgba(148,166,196,1)');
  ctx.fillStyle = grade;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // 3. Vignette
  ctx.save();
  const vg = ctx.createRadialGradient(W * 0.5, H * 0.48, Math.min(W, H) * 0.28, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(0.62, 'rgba(4,8,16,0.16)');
  vg.addColorStop(1, 'rgba(2,5,12,0.62)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // 4. Animated film grain (deterministic per frame-time)
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.10 * strength;
  const gx = -Math.floor((t * 24) % 256);
  const gy = -Math.floor((t * 37) % 256);
  for (let y = gy; y < H; y += 256) {
    for (let x = gx; x < W; x += 256) {
      ctx.drawImage(GRAIN_TILE, x, y);
    }
  }
  ctx.restore();
}

export function drawLetterbox(ctx, opts = {}) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const bar = Math.round(H * (opts.barRatio ?? 0.058));
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, bar);
  ctx.fillRect(0, H - bar, W, bar);
  return bar;
}
