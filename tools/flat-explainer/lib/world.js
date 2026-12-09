// Camera maths shared by every episode.
//
// An episode supplies its own world (metres) and its own named framings; this module
// only knows how to glide between framings and how to project world points to a frame.

/**
 * Interpolate camera keys. `span` is the world width visible in frame, interpolated
 * geometrically so a zoom reads as a steady glide instead of accelerating into the end.
 * Each key carries its own `t` (seconds into the beat).
 */
export function lerpKeys(keys, t) {
  if (t <= keys[0].t) return keys[0];
  if (t >= keys[keys.length - 1].t) return keys[keys.length - 1];
  for (let i = 0; i < keys.length - 1; i += 1) {
    const a = keys[i];
    const b = keys[i + 1];
    if (t >= a.t && t <= b.t) {
      let u = (t - a.t) / (b.t - a.t || 1);
      u = u * u * (3 - 2 * u); // smoothstep, so neither end snaps
      return {
        space: b.space ?? a.space,
        span: Math.exp(Math.log(a.span) + (Math.log(b.span) - Math.log(a.span)) * u),
        x: a.x + (b.x - a.x) * u,
        y: a.y + (b.y - a.y) * u,
      };
    }
  }
  return keys[keys.length - 1];
}

export function project(cam, W, H, x, y) {
  const ppu = W / cam.span;
  return [W / 2 + (x - cam.x) * ppu, H / 2 - (y - cam.y) * ppu];
}

export function applyCamera(ctx, cam, W, H) {
  const ppu = W / cam.span;
  ctx.setTransform(ppu, 0, 0, -ppu, W / 2 - cam.x * ppu, H / 2 + cam.y * ppu);
  return ppu;
}

export function resetTransform(ctx) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

/** Screen-space drawing helper: temporarily drop the world transform. */
export function screen(ctx, cam, W, H, fn) {
  resetTransform(ctx);
  fn(W, H, W / cam.span);
  applyCamera(ctx, cam, W, H);
}
