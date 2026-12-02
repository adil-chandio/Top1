// type_compositor.js — the layer that was missing between the plate and the audience.
//
// The engine produced a photographed frame and stopped there. Every benchmark short in this
// category (Magnates Media, Fern, Zack D. Films) carries 25–35 designed text beats a minute,
// and every one of them is set, not typed: a display line that lands on a sub-beat, a mono
// numeral that behaves like evidence, micro-caps that whisper, and a crimson line that turns
// the meaning. The plan already declares all of that in `text_beats` — this file makes the
// declaration visible.
//
// Grammar (one beat, ~1.4 s apart):
//   in     words rise out of a mask, 55 ms stagger, 220 ms each, ease-out-cubic
//   accent the numeral or the last word carries the reserved gold; nothing else does
//   out    180 ms before the next beat: lift 24 px and fade, never linger over a cut
//
// Everything stays inside the safe area, everything is fitted to the gate, and the
// compositor reports its own measurements so a gate can judge it instead of trusting it.

const CSS_FONT_FACES = [
  { family: 'Chalk Display', file: 'fonts/bebas-neue-latin-400-normal.woff2' },
  { family: 'Condensed Heavy', file: 'fonts/barlow-condensed-latin-800-normal.woff2' },
  { family: 'Condensed Bold', file: 'fonts/barlow-condensed-latin-700-normal.woff2' },
  { family: 'Mono Evidence', file: 'fonts/roboto-mono-latin-500-normal.woff2' },
  { family: 'Mono Evidence', file: 'fonts/roboto-mono-latin-700-normal.woff2', weight: '700' },
];

export const PALETTE = {
  ink: '#05060A',
  bone: '#F2F4F7',
  steel: '#C9D3DD',
  gold: '#E0B072',      // reserved: the cane touches the world here, and nowhere else
  crimson: '#B3261E',
};

export const TYPE_STYLES = {
  display_chalk: {
    family: 'Chalk Display', weight: 400, size: 148, tracking: 0.005, lineHeight: 0.90,
    color: PALETTE.bone, align: 'left', anchorY: 0.30, chalk: 0.9, rule: false, uppercase: true,
  },
  display_crimson: {
    family: 'Chalk Display', weight: 400, size: 132, tracking: 0.005, lineHeight: 0.92,
    color: PALETTE.crimson, align: 'left', anchorY: 0.32, chalk: 0.35, rule: true, uppercase: true,
  },
  mono_gold: {
    family: 'Mono Evidence', weight: 500, size: 62, tracking: 0.12, lineHeight: 1.25,
    color: PALETTE.gold, align: 'left', anchorY: 0.70, chalk: 0.0, rule: false, uppercase: true,
  },
  micro_caps: {
    family: 'Condensed Bold', weight: 700, size: 46, tracking: 0.26, lineHeight: 1.35,
    color: PALETTE.steel, align: 'left', anchorY: 0.755, chalk: 0.1, rule: false, uppercase: true,
  },
  display_gold: {
    family: 'Chalk Display', weight: 400, size: 152, tracking: 0.01, lineHeight: 0.90,
    color: PALETTE.gold, align: 'left', anchorY: 0.30, chalk: 0.45, rule: true, uppercase: true,
  },
  chapter_card: {
    family: 'Condensed Heavy', weight: 800, size: 96, tracking: 0.04, lineHeight: 1.05,
    color: PALETTE.bone, align: 'center', anchorY: 0.46, chalk: 0.2, rule: true, uppercase: true,
  },
};

const IN_MS = 220;
const STAGGER_MS = 55;
const OUT_MS = 180;
const GAP_MS = 140;      // empty air after a beat leaves, before the next arrives

const easeOutCubic = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

// deterministic specks: Math.random() in a per-frame loop turns the chalk into crawling noise
// in motion. Seeded per (beat, frame) so the texture is stable across a beat and different
// between beats, which is what a real chalk surface does.
const mulberry32 = (a) => () => {
  a |= 0; a = (a + 0x6D2B79F5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

function words(text) { return text.split(/\s+/).filter(Boolean); }

export class TypeCompositor {
  constructor({ width = 1080, height = 1920, beats = [], safe = { l: 0.085, r: 0.085, t: 0.14, b: 0.17 } } = {}) {
    this.W = width; this.H = height;
    this.safe = safe;
    this.beats = [];
    this.loaded = false;
    this.layer = document.createElement('canvas');
    this.layer.width = width; this.layer.height = height;
    this.lctx = this.layer.getContext('2d');
    this.setBeats(beats);
    this.plateStats = null;
  }

  // The plate decides where the type may live. Measure the two bands a title can occupy and
  // put the words in the quieter one; if the plate is busy in both, add a scrim only over the
  // type block. This is the difference between "text on a frame" and "text in a frame".
  // stats can also arrive from the renderer's own tiny readback (see page_stick_master):
  // drawImage on a 1080x1920 WebGL-backed canvas costs seconds in software, a 108x192
  // render-target read costs milliseconds and carries the same two numbers.
  setPlateStats(stats) { this.plateStats = stats; return stats; }

  setPlate(source) {
    const w = 108, h = 192;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.drawImage(source, 0, 0, w, h);
    const band = (y0, y1) => {
      const d = g.getImageData(0, Math.round(y0 * h), w, Math.round((y1 - y0) * h)).data;
      let sum = 0, n = 0, sq = 0;
      for (let i = 0; i < d.length; i += 4) {
        const l = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
        sum += l; sq += l * l; n++;
      }
      const mean = sum / n;
      return { mean, sd: Math.sqrt(Math.max(0, sq / n - mean * mean)) };
    };
    const top = band(0.10, 0.44);
    const bottom = band(0.54, 0.90);
    this.plateStats = { top, bottom, prefer: top.mean <= bottom.mean ? 'top' : 'bottom' };
    return this.plateStats;
  }

  async loadFonts() {
    if (this.loaded) return true;
    for (const f of CSS_FONT_FACES) {
      try {
        const face = new FontFace(f.family, `url(${f.file})`, { weight: f.weight || '400' });
        await face.load();
        document.fonts.add(face);
      } catch (err) {
        console.warn('[type] font failed', f.file, err.message);
      }
    }
    this.loaded = true;
    return true;
  }

  // beats arrive from the plan: { t, text, role, style }. Timing is derived, never guessed:
  // a beat lives until the next one arrives, minus the gap the grammar reserves.
  setBeats(beats) {
    const sorted = [...beats].sort((a, b) => a.t - b.t);
    this.beats = sorted.map((b, i) => {
      const next = sorted[i + 1];
      const end = next ? next.t - GAP_MS / 1000 : b.t + 2.6;
      return { ...b, tStart: b.t, tEnd: end, style: TYPE_STYLES[b.style] ? b.style : 'display_chalk' };
    });
    return this.beats.length;
  }

  // The plan already tells us where the subject's eyes are in every shot. Type does not go
  // on top of them: a line across the eyes is the fastest way to lose a viewer and the
  // clearest sign that a title layer was pasted on instead of designed.
  setShots(shots = []) { this.shots = shots; this.shotAt = (t) => shots.find((s) => t >= s.t0 && t < s.t1) || null; }

  avoidZone(t) {
    const s = this.shotAt ? this.shotAt(t) : null;
    if (!s || !s.eye_trace_start_xy) return null;
    const [ex, ey] = s.eye_trace_start_xy;
    return { x0: Math.max(0, ex - 0.22), x1: Math.min(1, ex + 0.22), y0: Math.max(0, ey - 0.09), y1: Math.min(1, ey + 0.13) };
  }

  beatAt(t) { return this.beats.find((b) => t >= b.tStart - 0.05 && t <= b.tEnd) || null; }

  // Layout, not just fitting. A beat is wrapped the way an editor would set it: the whole
  // line first, then balanced breaks, never one word per line by accident and never more
  // than the style allows. If it still does not fit, the type is reduced, not the sentence.
  layout(style, words, maxWidth, maxLines) {
    const probe = this.lctx;
    const upd = style.uppercase ? words.map((w) => w.toUpperCase()) : words;
    const setFont = (px) => {
      probe.font = `${style.weight} ${px}px "${style.family}"`;
      probe.letterSpacing = `${(style.tracking * px).toFixed(2)}px`;
    };
    const measure = (t) => probe.measureText(t).width;
    const wrap = (px) => {
      setFont(px);
      const lines = [];
      let cur = [];
      for (const w of upd) {
        const test = [...cur, w].join(' ');
        if (cur.length && measure(test) > maxWidth) { lines.push(cur.join(' ')); cur = [w]; }
        else cur.push(w);
      }
      if (cur.length) lines.push(cur.join(' '));
      return lines;
    };
    let px = style.size;
    const minPx = style.size * 0.40;
    let lines = wrap(px);
    let widest = Math.max(...lines.map(measure));
    let guard = 0;
    while ((lines.length > maxLines || widest > maxWidth) && px > minPx && guard++ < 30) {
      px = Math.max(minPx, px * (lines.length > maxLines ? 0.90 : 0.95));
      lines = wrap(px);
      widest = Math.max(...lines.map(measure));
    }
    return { px, lines, widest, scale: +(px / style.size).toFixed(3), maxLines };
  }

  // one beat, drawn at local time u in [0,1] of its own life
  drawBeat(ctx, beat, t) {
    const st = TYPE_STYLES[beat.style];
    const { W, H } = this;
    const x0 = W * this.safe.l;
    const maxW = W * (1 - this.safe.l - this.safe.r);
    const maxLines = beat.style === 'micro_caps' ? 2 : 3;
    const fit = this.layout(st, words(beat.text), maxW, maxLines);
    const lines = fit.lines;
    const lh = fit.px * st.lineHeight;
    const totalH = lh * lines.length;

    const life = Math.max(0.2, beat.tEnd - beat.tStart);
    const tIn = t - beat.tStart;              // LOCAL time inside the beat, in seconds
    const outStart = life - OUT_MS / 1000;    // also local: mixing absolute and local time
                                              // silently faded every beat after 1.5 s to zero

    this.lctx.clearRect(0, 0, W, H);
    const lc = this.lctx;
    lc.save();
    lc.font = `${st.weight} ${fit.px}px "${st.family}"`;
    lc.letterSpacing = `${(st.tracking * fit.px).toFixed(2)}px`;
    lc.textBaseline = 'alphabetic';
    lc.textAlign = 'left';

    // placement: display lines seek the quiet band, evidence and micro-caps keep their floor
    let anchorY = st.anchorY;
    let bandMean = 0.0;
    if (beat.style === 'display_chalk' || beat.style === 'display_crimson' || beat.style === 'display_gold') {
      let band = this.plateStats ? this.plateStats.prefer : 'bottom';
      // the eye trace outranks darkness: never set a display line across the subject's eyes
      const avoid = this.avoidZone(beat.tStart + 0.2);
      if (avoid) band = avoid.y0 < 0.42 ? 'bottom' : 'top';
      anchorY = band === 'top' ? 0.215 : 0.60;
      if (this.plateStats) bandMean = this.plateStats[band].mean;
    } else if (this.plateStats) {
      bandMean = this.plateStats.bottom.mean;
    }
    this.lastPlacement = { anchorY: +anchorY.toFixed(3), bandMean: +bandMean.toFixed(3) };

    // scrim: a feathered shadow over the type block only, sized to the block, never the frame
    // a scrim is a fallback, not a habit: above 0.42 the letters carry their own shadow
    if (this.plateStats && bandMean > 0.30 && bandMean <= 0.42) {
      const pad = fit.px * 0.9;
      const sy0 = H * anchorY - fit.px - pad;
      const sy1 = H * anchorY + totalH + pad * 0.6;
      const grad = lc.createLinearGradient(0, sy0, 0, sy1);
      const a0 = Math.min(0.34, (bandMean - 0.30) * 2.2);
      grad.addColorStop(0, 'rgba(5,6,10,0)');
      grad.addColorStop(0.25, `rgba(5,6,10,${a0.toFixed(2)})`);
      grad.addColorStop(0.75, `rgba(5,6,10,${a0.toFixed(2)})`);
      grad.addColorStop(1, 'rgba(5,6,10,0)');
      lc.fillStyle = grad;
      lc.fillRect(0, sy0, W, sy1 - sy0);
    }

    let y = H * anchorY;
    if (st.align === 'center') {
      lc.textAlign = 'center';
      y = H * anchorY - totalH / 2 + fit.px * 0.8;
    }

    const outK = tIn > outStart ? Math.min(1, (tIn - outStart) / (OUT_MS / 1000)) : 0;

    lines.forEach((line, i) => {
      const wordIn = Math.max(0, Math.min(1, (tIn * 1000 - i * STAGGER_MS) / IN_MS));
      const e = easeOutCubic(wordIn);
      if (e <= 0.001) return;
      const baseY = y + i * lh;
      const lift = (1 - e) * fit.px * 0.55 - outK * 24;
      const alpha = e * (1 - outK);
      const text = st.uppercase ? line.toUpperCase() : line;
      // the accent: a numeral line, or the last word of a turn, carries the reserved gold
      const isEvidence = /\d/.test(text);
      const isTurnWord = beat.role === 'turn' && i === lines.length - 1;
      const colour = (isEvidence && beat.style === 'mono_gold') || isTurnWord ? (isTurnWord ? st.color : PALETTE.gold) : st.color;

      lc.globalAlpha = alpha;
      lc.fillStyle = colour;
      // Contrast guard WITHOUT canvas shadowBlur: a 32 px blur on a 1080x1920 canvas costs
      // ~4.5 s per frame in software raster and it was the single slowest thing in the whole
      // pipeline. Four offset passes of the same glyphs cost microseconds and read the same.
      if (bandMean > 0.42) {
        const o = Math.max(2, fit.px * 0.035);
        lc.globalAlpha = alpha * 0.55;
        lc.fillStyle = 'rgba(5,6,10,0.85)';
        for (const [dx, dy] of [[-o, 0], [o, 0], [0, -o], [0, o], [o * 0.7, o * 0.7], [-o * 0.7, -o * 0.7]]) {
          lc.fillText(text, (st.align === 'center' ? W / 2 : x0) + dx, baseY + lift + dy);
        }
        lc.globalAlpha = alpha;
        lc.fillStyle = colour;
      }
      const xx = st.align === 'center' ? W / 2 : x0;
      lc.fillText(text, xx, baseY + lift);

      // A single hairline rule under the display lines: the editorial fingerprint.
      if (st.rule && i === lines.length - 1) {
        const w = fit.widest * easeOutCubic(Math.min(1, tIn / 0.42));
        lc.globalAlpha = alpha * 0.55;
        lc.fillStyle = PALETTE.gold;
        lc.fillRect(xx, baseY + lift + fit.px * 0.26, w * (st.align === 'center' ? 0.35 : 1), 3);
      }
    });
    lc.restore();

    // chalk: the display faces are flat vectors, so take specks out of them like a hand would.
    // Done on the type layer only, so the plate underneath is never touched.
    if (st.chalk > 0) {
      lc.save();
      lc.globalCompositeOperation = 'destination-out';
      const rng = mulberry32(Math.round(beat.tStart * 1000) + 7919);
      const specks = Math.round(150 * st.chalk);
      for (let i = 0; i < specks; i++) {
        const rx = x0 + rng() * fit.widest;
        const ry = y - fit.px * 0.9 + rng() * (totalH + fit.px);
        lc.globalAlpha = 0.05 + rng() * 0.18;
        lc.beginPath();
        lc.arc(rx, ry, 0.6 + rng() * 2.4, 0, Math.PI * 2);
        lc.fill();
      }
      lc.restore();
    }

    ctx.drawImage(this.layer, 0, 0);
    return { px: Math.round(fit.px), scale: +fit.scale.toFixed(3), lines: lines.length, widest: Math.round(fit.widest) };
  }

  draw(ctx, t) {
    let info = null;
    for (const b of this.beats) {
      if (t >= b.tStart - 0.05 && t <= b.tEnd) { info = this.drawBeat(ctx, b, t); break; }
    }
    return { beat: this.beatAt(t)?.text || null, placement: this.lastPlacement, ...(info || {}) };
  }

  // the numbers a gate can hold this layer to
  report() {
    const gaps = [];
    for (let i = 1; i < this.beats.length; i++) gaps.push(+(this.beats[i].tStart - this.beats[i - 1].tStart).toFixed(2));
    const styles = {};
    for (const b of this.beats) styles[b.style] = (styles[b.style] || 0) + 1;
    return {
      beats: this.beats.length,
      styles,
      words: this.beats.reduce((n, b) => n + words(b.text).length, 0),
      min_gap_s: gaps.length ? Math.min(...gaps) : null,
      max_gap_s: gaps.length ? Math.max(...gaps) : null,
      beats_per_min: this.beats.length && this.beats[this.beats.length - 1].tEnd > this.beats[0].tStart
        ? +((this.beats.length / (this.beats[this.beats.length - 1].tEnd - this.beats[0].tStart)) * 60).toFixed(1) : null,
      safe_area: this.safe,
      fonts: CSS_FONT_FACES.map((f) => f.file),
    };
  }
}
