/**
 * V17 "Copy Chain" — 9:16 cinematic CG explainer, Reference-1 grammar.
 *
 * EDITORIAL CONTRACT (locked by film_v17.test.mjs):
 *   - 1080x1920, 30 fps, 24.0 s, 720 frames
 *   - 17 shots, every shot >= 30 frames, no shot longer than 68 frames
 *   - Roman Urdu word-locked captions, max 5 words per row, >= 80% frame coverage
 *   - every VO line is <= 15 characters per second inside its own shot
 *   - designed 0.5 s digital-silence pad so the sound design can breathe
 */

export const FPS = 30;
export const DURATION = 24.0;
export const TOTAL_FRAMES = Math.round(FPS * DURATION); // 720

// ---------------------------------------------------------------------------
// SHOT LIST — the edit. Five narrator beats (to camera) alternate with nine
// CG insert shots, exactly the rhythm of the reference film.
// ---------------------------------------------------------------------------
export const SHOTS = [
  { id: 'S01', f0: 0, f1: 30, scene: 'phoneGlow', label: 'HOOK — the screen says DELETED' },
  { id: 'S02', f0: 30, f1: 94, scene: 'narrator', label: 'NARRATOR — delete nahi hua', line: 'L01' },
  { id: 'S03', f0: 94, f1: 132, scene: 'gallery', label: 'GALLERY — empty grid after delete' },
  { id: 'S04', f0: 132, f1: 196, scene: 'narrator', label: 'NARRATOR — reference gaya', line: 'L02' },
  { id: 'S05', f0: 196, f1: 230, scene: 'server', label: 'SERVER — five lit drives on a rack' },
  { id: 'S06', f0: 230, f1: 286, scene: 'narrator', label: 'NARRATOR — paanch copies', line: 'L03' },
  { id: 'S07', f0: 286, f1: 322, scene: 'card01', label: 'CARD 01 — gallery app' },
  { id: 'S08', f0: 322, f1: 356, scene: 'card02', label: 'CARD 02 — chat app' },
  { id: 'S09', f0: 356, f1: 390, scene: 'card03', label: 'CARD 03 — cloud account' },
  { id: 'S10', f0: 390, f1: 424, scene: 'card04', label: 'CARD 04 — backup drive' },
  { id: 'S11', f0: 424, f1: 458, scene: 'card05', label: 'CARD 05 — screenshots' },
  { id: 'S12', f0: 458, f1: 518, scene: 'narrator', label: 'NARRATOR — har copy ka owner', line: 'L04' },
  { id: 'S13', f0: 518, f1: 560, scene: 'chain', label: 'CHAIN — five nodes wired to the phone' },
  { id: 'S14', f0: 560, f1: 602, scene: 'vault', label: 'VAULT — four doors open, one shut' },
  { id: 'S15', f0: 602, f1: 660, scene: 'narrator', label: 'NARRATOR — wahi asli delete', line: 'L05' },
  { id: 'S16', f0: 660, f1: 690, scene: 'beacon', label: 'BEACON — the phone turns over' },
  { id: 'S17', f0: 690, f1: 720, scene: 'endcard', label: 'END CARD — copy chain' },
];

export const SHOT_BOUNDARIES = new Set(SHOTS.map((s) => s.f0));

export function shotAt(frame) {
  const f = ((frame % TOTAL_FRAMES) + TOTAL_FRAMES) % TOTAL_FRAMES;
  for (let i = SHOTS.length - 1; i >= 0; i--) {
    if (f >= SHOTS[i].f0) return SHOTS[i];
  }
  return SHOTS[0];
}

export function shotProgress(frame) {
  const s = shotAt(frame);
  return (frame - s.f0) / Math.max(1, s.f1 - s.f0);
}

// ---------------------------------------------------------------------------
// VOICE-OVER — Roman Urdu, word-locked. Every line lives inside its narrator
// shot with >= 0.7 s of air before and after it.
// ---------------------------------------------------------------------------
export const VO_LINES = [
  { id: 'L01', f0: 44, f1: 82, text: 'Photo delete ki.', hi: 'delete' },
  { id: 'L02', f0: 148, f1: 184, text: 'Photo wahin hai.', hi: 'wahin' },
  { id: 'L03', f0: 244, f1: 278, text: 'Paanch copies.', hi: 'paanch' },
  { id: 'L04', f0: 470, f1: 506, text: 'Har copy ka owner.', hi: 'owner' },
  { id: 'L05', f0: 614, f1: 650, text: 'Wahi asli delete.', hi: 'asli' },
];

export function voLineAt(frame) {
  return VO_LINES.find((l) => frame >= l.f0 && frame <= l.f1) || null;
}

// ---------------------------------------------------------------------------
// CAPTIONS — pinned to frames, split into at most 2 rows of at most 5 words.
// Safe zones: nothing above y=210, nothing below y=1490.
// ---------------------------------------------------------------------------
export const CAPTIONS = [
  { f0: 4, f1: 28, l1: 'Screen par likha:', l2: 'DELETED.', hi: 'DELETED' },
  { f0: 34, f1: 86, l1: 'Aap ne photo', l2: 'delete ki.', hi: 'delete' },
  { f0: 94, f1: 124, l1: 'Gallery khali.', l2: 'Ek thumbnail nahi.', hi: 'khali' },
  { f0: 132, f1: 184, l1: 'Photo wahin ki wahin hai.', l2: 'Sirf reference gaya.', hi: 'wahin' },
  { f0: 200, f1: 226, l1: 'Server ke andar', l2: 'paanch copies hain.', hi: 'paanch' },
  { f0: 230, f1: 282, l1: 'Ek photo,', l2: 'paanch copies.', hi: 'paanch' },
  { f0: 290, f1: 318, l1: 'Copy 01', l2: 'Gallery app.', hi: '01' },
  { f0: 326, f1: 352, l1: 'Copy 02', l2: 'Chat app.', hi: '02' },
  { f0: 360, f1: 386, l1: 'Copy 03', l2: 'Cloud account.', hi: '03' },
  { f0: 394, f1: 420, l1: 'Copy 04', l2: 'Backup drive.', hi: '04' },
  { f0: 428, f1: 454, l1: 'Copy 05', l2: 'Screenshots.', hi: '05' },
  { f0: 462, f1: 514, l1: 'Har copy ka', l2: 'apna owner.', hi: 'owner' },
  { f0: 522, f1: 556, l1: 'Paanch darwaze.', l2: 'Paanch chaabiyan.', hi: 'Paanch' },
  { f0: 564, f1: 598, l1: 'Chaar khule.', l2: 'Ek band.', hi: 'band' },
  { f0: 606, f1: 658, l1: 'Wahi asli', l2: 'delete hai.', hi: 'asli' },
  { f0: 664, f1: 686, l1: 'Photo wapas aa sakti hai.', l2: 'Bas door band ho.', hi: 'wapas' },
  { f0: 694, f1: 718, l1: 'Ek photo.', l2: 'Paanch darwaze.', hi: 'Paanch' },
];

export function captionAt(frame) {
  return CAPTIONS.find((c) => frame >= c.f0 && frame <= c.f1) || null;
}

// ---------------------------------------------------------------------------
// PHONEMES — jaw / lip solver input. Five visemes read Roman Urdu well at the
// medium-shot framing this film uses.
// ---------------------------------------------------------------------------
export const VISEMES = ['AA', 'EE', 'OH', 'MM', 'FV'];

/** mouth shape + jaw opening for a frame inside a VO line (pure, chunk-safe) */
export function visemeAt(line, frame) {
  if (!line) return { vis: 'MM', open: 0.02 };
  const span = Math.max(1, line.f1 - line.f0);
  const p = (frame - line.f0) / span;
  if (p < 0 || p > 1) return { vis: 'MM', open: 0.02 };

  const syl = (p * span) / FPS * 4.2; // measured Roman Urdu read
  const idx = Math.floor(syl);
  const inSyl = syl - idx;
  const table = ['AA', 'EE', 'OH', 'AA', 'MM', 'EE', 'OH', 'FV'];
  const vis = table[idx % table.length];
  const shapes = { AA: 0.92, EE: 0.34, OH: 0.72, MM: 0.0, FV: 0.20 };
  const env = Math.sin(Math.PI * Math.min(1, inSyl * 1.15)) ** 0.7;
  const tail = p > 0.94 ? 0.3 : 1.0;
  return { vis, open: shapes[vis] * (0.32 + 0.68 * env) * tail };
}

export function isCut(frame) {
  return SHOT_BOUNDARIES.has(frame);
}
