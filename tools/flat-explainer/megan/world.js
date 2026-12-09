// The world for "Why Were Insects Huge?" — one moonlit coal swamp, in metres.
// Everything lives near the origin: Skia silently culls draws behind a very large canvas
// translation, so props parked kilometres away with a close camera render as nothing.

export const WORLD = {
  // water surface of the swamp
  water: 0,
  // the giant griffenfly: 0.70 m wingspan, body ~0.25 m. Nothing in this film is drawn
  // to true relative scale — the badge says so.
  fly: { x: 0, y: 1.35, wingspan: 0.7 },
  // calamites (giant horsetails): straight ribbed stems, 6-10 m
  stems: [
    { x: -7.5, h: 7.4, r: 0.28, seed: 3 },
    { x: -4.4, h: 5.2, r: 0.2, seed: 4 },
    { x: 4.9, h: 6.6, r: 0.24, seed: 5 },
    { x: 7.9, h: 4.6, r: 0.19, seed: 6 },
    { x: 11.2, h: 5.8, r: 0.22, seed: 7 },
  ],
  // lepidodendrons: tall trunks that fork late and high
  trees: [
    { x: -11.5, h: 11.2, r: 0.42, seed: 11 },
    { x: 13.4, h: 9.6, r: 0.36, seed: 12 },
    { x: -15.5, h: 8.2, r: 0.3, seed: 13 },
  ],
  // modern dragonfly, for the honest comparison beat (0.19 m wingspan)
  modern: { x: 0, y: 1.9, wingspan: 0.19 },
};

/**
 * Camera framings for this episode. `span` is the world width visible in frame, in
 * metres, interpolated geometrically so a zoom reads as a steady glide.
 */
export const FRAMINGS = {
  // wide swamp, fly small against a forest
  'forest-wide': { space: 'sky', span: 34, x: 0, y: 5.2 },
  'forest-push': { space: 'sky', span: 26, x: 0, y: 4.8 },

  // looking up through the canopy
  'sky-high': { space: 'sky', span: 30, x: 0, y: 7.6 },
  'sky-out': { space: 'sky', span: 26, x: 0, y: 8.2 },

  // the two-wing comparison diagram
  'diagram-in': { space: 'sky', span: 4.4, x: 0, y: 3.05 },
  'diagram-out': { space: 'sky', span: 3.9, x: 0.05, y: 3.1 },

  // the closing wide: the animal still in its swamp, small against the forest it ruled
  // the closing wide: the animal sits in the upper third, clear of the line, so the last
  // shot is a silhouette against the moon instead of a caption with a drawing behind it
  'hold-in': { space: 'sky', span: 15.5, x: -1.1, y: 3.75 },
  'hold-out': { space: 'sky', span: 13.8, x: -0.9, y: 3.95 },

  // the reveal: a slow push that starts wide and finishes almost on the wings
  'reveal-up': { space: 'sky', span: 17, x: -0.3, y: 3.2 },
  'reveal-in': { space: 'sky', span: 6.2, x: 0.1, y: 1.7 },

  // close on the fly: tight enough that 70 cm fills a third of the frame
  'fly-in': { space: 'sky', span: 5.4, x: 0, y: 1.45 },
  'fly-out': { space: 'sky', span: 4.7, x: -0.06, y: 1.5 },
};

export { lerpKeys, project, applyCamera, resetTransform, screen, layer, shake, ease, noise1, traumaShake } from '../lib/world.js';
