// The world is ONE place, in metres, that the camera travels through.
// Scale beats reuse the same geometry rather than cutting to a new set, which is
// what makes the film feel like a single continuous space.

export const WORLD = {
  ground: 0,
  // Everyday fair-weather cumulus: 1 km across, flat base 600 m, top ~1.3 km.
  cumulus: { x: 0, y: 950, halfW: 500, base: 600, top: 1300 },
  // Where the water cube lands: directly under the cloud, so every prop in the film
  // stays near the world origin. This is deliberate — Skia silently culls draws made
  // after a very large canvas translation (world metres x pixels-per-metre), so a prop
  // parked kilometres away with a close camera renders as nothing at all.
  tub: { x: 0, w: 3.5 },
  // The same water as a cube: 500,000 L = 500 m³ = 7.94 m per side.
  // The USGS phrasing ("a 3.5 m cube") does not match its own 500 m³, so the film
  // says the honest thing and only quotes the USGS number where it is consistent.
  cube: { side: Math.cbrt(500) },
  // Mature tropical cumulonimbus: ~16 km top, anvil spreading wide.
  storm: { x: 0, base: 600, top: 16000, halfW: 9000, anvilX: -17000 },
};

/**
 * Camera framings. `span` is the world width visible in frame, in metres (sky) or
 * micrometres (micro). Span interpolates geometrically, so a zoom reads as a steady
 * glide instead of accelerating into the end.
 */
export const FRAMINGS = {
  // the cloud is 1000 m wide, so a 3400 m span leaves it ~59% of the frame width
  'hook-wide': { space: 'sky', span: 3400, x: 0, y: 520 },
  'hook-push': { space: 'sky', span: 2760, x: 14, y: 600 },

  'grid-in': { space: 'sky', span: 2450, x: 0, y: 1060 },
  'grid-out': { space: 'sky', span: 2250, x: 20, y: 1120 },

  'tub-push': { space: 'sky', span: 80, x: 0.4, y: 20 },
  'tub-close': { space: 'sky', span: 26, x: 0.6, y: 6.0 },
  'tub-hold': { space: 'sky', span: 25, x: 0.7, y: 6.1 },

  'micro-in': { space: 'micro', span: 150, x: 0, y: 0 },
  'micro-out': { space: 'micro', span: 98, x: 0, y: 0 },

  'storm-in': { space: 'sky', span: 52000, x: -1900, y: 9200 },
  'storm-out': { space: 'sky', span: 48000, x: -1900, y: 9500 },

  'return-in': { space: 'sky', span: 4300, x: 0, y: 800 },
  'return-out': { space: 'sky', span: 3900, x: 0, y: 780 },
};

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
        space: b.space,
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
