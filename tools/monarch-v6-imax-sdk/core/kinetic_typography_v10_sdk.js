import * as THREE from 'three';
import { GLM } from './sculpt_ik_rig_sdk.js';

/**
 * MONARCH V10.5 GOD-LEVEL BOX-FREE LUXURY KINETIC TYPOGRAPHY & SUB-FRAME BULLET-TIME SDK
 * (`tools/monarch-v6-imax-sdk/core/kinetic_typography_v10_sdk.js`)
 *
 * Enforces the V10.5 Zero-Box Pure Cinema Law:
 *   - 0 top UI banner boxes, 0 middle callout tag boxes, 0 bottom caption boxes, 0 black scope bars.
 *   - Multi-font luxury pairing (`Montserrat` Variable 800/900 Italic + `Playfair Display` 700 Italic + `Bebas Neue`).
 *   - Progressive syllable-locked spring entrance (`springCriticallyDamped`), specular hero light-sheen,
 *     tapered laser underline, gravity-crush slam (`CRUSH`), and forensic razor strike-through (`STRIKE`).
 *   - Sub-frame `240 Hz` rigid-body `lerp` + `slerp` interpolation & `warpBulletTimeFrame` speed-ramps.
 */

export async function loadLuxuryKineticFonts(runtimeRoot = '/@fs/tmp/v6_runtime/node_modules') {
  const fontSpecs = [
    {
      family: 'Montserrat',
      url: `${runtimeRoot}/@fontsource-variable/montserrat/files/montserrat-latin-wght-normal.woff2`,
      desc: { style: 'normal', weight: '100 900' },
    },
    {
      family: 'Montserrat',
      url: `${runtimeRoot}/@fontsource-variable/montserrat/files/montserrat-latin-wght-italic.woff2`,
      desc: { style: 'italic', weight: '100 900' },
    },
    {
      family: 'Bebas Neue',
      url: `${runtimeRoot}/@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff2`,
      desc: { style: 'normal', weight: '400' },
    },
    {
      family: 'Playfair Display',
      url: `${runtimeRoot}/@fontsource-variable/playfair-display/files/playfair-display-latin-wght-italic.woff2`,
      desc: { style: 'italic', weight: '400 900' },
    },
  ];
  for (const sp of fontSpecs) {
    const resp = await fetch(sp.url);
    if (!resp.ok) throw new Error(`[V10.5 Kinetic SDK] Failed to load font ${sp.url}: ${resp.status}`);
    const ff = new FontFace(sp.family, await resp.arrayBuffer(), sp.desc);
    await ff.load();
    document.fonts.add(ff);
  }
  await document.fonts.ready;
}

/**
 * Smooth C1-continuous Bullet-Time frame remapper:
 * Warps linear frame `f` inside `[f0..f1]` so `[slowStartU..slowEndU]` slows down to `minRate` (e.g. `0.06x`),
 * then speed-ramps (`~300%`) cleanly back to `f1` with zero seam discontinuity!
 */
export function warpBulletTimeFrame(f, f0, f1, slowStartU = 0.24, slowEndU = 0.68, minRate = 0.06) {
  if (f <= f0 || f >= f1) return f;
  const span = Math.max(1, f1 - f0);
  const u = (f - f0) / span;
  let wU = u;
  if (u < slowStartU) {
    const k = u / slowStartU;
    wU = k * 0.42;
  } else if (u < slowEndU) {
    const k = (u - slowStartU) / Math.max(0.001, slowEndU - slowStartU);
    wU = 0.42 + k * minRate * 1.4;
  } else {
    const endSlowW = 0.42 + minRate * 1.4;
    const k = (u - slowEndU) / Math.max(0.001, 1.0 - slowEndU);
    const slam = k * k * (3.0 - 2.0 * k);
    wU = endSlowW + (1.0 - endSlowW) * slam;
  }
  return f0 + wU * span;
}

const _p0 = new THREE.Vector3();
const _p1 = new THREE.Vector3();
const _q0 = new THREE.Quaternion();
const _q1 = new THREE.Quaternion();

/**
 * Sub-frame `Vector3.lerpVectors` + `Quaternion.slerpQuaternions` sampler for `240 Hz` physics bakes,
 * eliminating staircase stepping during `0.05x` Matrix Bullet-Time!
 */
export function sampleSubframeRigidBody(outPos, outQuat, frameFloat, bodyIdx, stride, count, totalFrames, dataFloat32) {
  const fClamped = Math.max(0, Math.min(totalFrames - 1.0001, frameFloat));
  const fLo = Math.floor(fClamped);
  const fHi = Math.min(totalFrames - 1, fLo + 1);
  const frac = fClamped - fLo;

  const off0 = (fLo * count + bodyIdx) * stride;
  const off1 = (fHi * count + bodyIdx) * stride;

  _p0.set(dataFloat32[off0], dataFloat32[off0 + 1], dataFloat32[off0 + 2]);
  _p1.set(dataFloat32[off1], dataFloat32[off1 + 1], dataFloat32[off1 + 2]);
  outPos.lerpVectors(_p0, _p1, frac);

  _q0.set(dataFloat32[off0 + 3], dataFloat32[off0 + 4], dataFloat32[off0 + 5], dataFloat32[off0 + 6]);
  _q1.set(dataFloat32[off1 + 3], dataFloat32[off1 + 4], dataFloat32[off1 + 5], dataFloat32[off1 + 6]);
  outQuat.slerpQuaternions(_q0, _q1, frac);
}

/**
 * Builds structured V10.5 kinetic phrase beats from `word_tokens` + `beatSpecs`.
 */
export function buildKineticBeatsFromSpecs(rawWords, beatSpecs, scaleMul = 1.09) {
  return beatSpecs.map((spec, bIdx) => {
    const flatSpecs = spec.rows.flat();
    const firstTok = rawWords[flatSpecs[0].i];
    const lastTok = rawWords[flatSpecs[flatSpecs.length - 1].i];
    const nextSpec = beatSpecs[bIdx + 1];
    const nextStart = nextSpec ? rawWords[nextSpec.rows.flat()[0].i].t0 : 999.0;

    const t0 = firstTok.t0 - 0.045;
    const naturalHold = lastTok.t1 + 0.14;
    const t1 = Math.min(naturalHold, nextStart - 0.012);

    const rows = spec.rows.map((r) =>
      r.map((cell) => {
        const rw = rawWords[cell.i];
        return {
          text: cell.txt || rw.w,
          t0: rw.t0,
          t1: rw.t1,
          style: cell.s || 'SETUP',
          size: Math.round((cell.sz || (cell.s === 'SETUP' ? 50 : 76)) * scaleMul),
          underline: Boolean(cell.ul),
        };
      })
    );
    return { t0, t1, rows };
  });
}

export function getKineticScrimStrength(beats, t) {
  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    if (t >= b.t0 - 0.08 && t <= b.t1 + 0.08) {
      const fin = GLM.smoothstep(b.t0 - 0.08, b.t0 + 0.06, t);
      const fout = 1.0 - GLM.smoothstep(b.t1 - 0.06, b.t1 + 0.08, t);
      return fin * fout;
    }
  }
  return 0.0;
}

export function springCriticallyDamped(ageS) {
  if (ageS <= 0) return { scale: 0.72, yOff: 28.0, alpha: 0.0, tilt: -0.04 };
  const u = Math.min(1.0, ageS / 0.165);
  const decay = Math.exp(-9.5 * u);
  const osc = Math.cos(13.5 * u);
  const scale = 1.0 - 0.28 * decay * osc;
  const yOff = 28.0 * Math.pow(1.0 - Math.min(1.0, ageS / 0.125), 3.0);
  const alpha = GLM.smoothstep(0.0, 0.055, ageS);
  const tilt = -0.045 * Math.pow(1.0 - Math.min(1.0, ageS / 0.13), 2.0);
  return { scale, yOff, alpha, tilt };
}

function getFontString(tk) {
  if (tk.style === 'SERIF') return `italic 700 ${tk.size}px "Playfair Display", Georgia, serif`;
  if (tk.style === 'SETUP') return `800 ${tk.size}px "Montserrat", "Space Grotesk", sans-serif`;
  if (tk.style === 'CRUSH') return `900 ${tk.size}px "Montserrat", "Space Grotesk", sans-serif`;
  return `italic 900 ${tk.size}px "Montserrat", "Space Grotesk", sans-serif`;
}

function buildWordFill(ctx, tk, x, y) {
  const topY = y - tk.size * 0.88;
  const botY = y + tk.size * 0.14;
  const g = ctx.createLinearGradient(x, topY, x, botY);
  if (tk.style === 'HERO_GOLD') {
    g.addColorStop(0.0, '#FFFDF2');
    g.addColorStop(0.42, '#FDE047');
    g.addColorStop(0.78, '#F59E0B');
    g.addColorStop(1.0, '#EA580C');
  } else if (tk.style === 'HERO_CYAN') {
    g.addColorStop(0.0, '#FFFFFF');
    g.addColorStop(0.45, '#BAE6FD');
    g.addColorStop(0.85, '#38BDF8');
    g.addColorStop(1.0, '#0284C7');
  } else if (tk.style === 'HERO_EMBER' || tk.style === 'CRUSH' || tk.style === 'STRIKE') {
    g.addColorStop(0.0, '#FFF1F2');
    g.addColorStop(0.42, '#FDA4AF');
    g.addColorStop(0.78, '#FB7185');
    g.addColorStop(1.0, '#EA580C');
  } else if (tk.style === 'SERIF') {
    g.addColorStop(0.0, '#FFFFFF');
    g.addColorStop(0.55, '#FEF3C7');
    g.addColorStop(1.0, '#FBBF24');
  } else {
    g.addColorStop(0.0, '#FFFFFF');
    g.addColorStop(0.65, '#F8FAFC');
    g.addColorStop(1.0, '#CBD5E1');
  }
  return g;
}

function getGlowColor(style, alpha = 0.65) {
  if (style === 'HERO_GOLD' || style === 'SERIF') return `rgba(245, 158, 11, ${alpha})`;
  if (style === 'HERO_CYAN') return `rgba(56, 189, 248, ${alpha})`;
  if (style === 'HERO_EMBER' || style === 'CRUSH' || style === 'STRIKE') return `rgba(251, 113, 133, ${alpha})`;
  return `rgba(15, 23, 42, ${alpha})`;
}

export function drawSculpturalPosterCoverV10(ctx, W, H, line1 = '57,000 YEARS', line2 = 'in frozen mud.') {
  ctx.save();
  const topG = ctx.createLinearGradient(0, 0, 0, 660);
  topG.addColorStop(0.0, 'rgba(4, 12, 22, 0.88)');
  topG.addColorStop(0.55, 'rgba(4, 12, 22, 0.42)');
  topG.addColorStop(1.0, 'rgba(4, 12, 22, 0.0)');
  ctx.fillStyle = topG;
  ctx.fillRect(0, 0, W, 660);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  ctx.font = '400 164px "Bebas Neue", "Montserrat", sans-serif';
  ctx.shadowColor = 'rgba(2, 8, 18, 0.92)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 8;
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(3, 10, 22, 0.88)';
  ctx.strokeText(line1, W / 2, 236);

  const g1 = ctx.createLinearGradient(0, 105, 0, 240);
  g1.addColorStop(0.0, '#FFFFFF');
  g1.addColorStop(0.55, '#FDE68A');
  g1.addColorStop(1.0, '#F59E0B');
  ctx.fillStyle = g1;
  ctx.fillText(line1, W / 2, 236);

  ctx.font = 'italic 700 84px "Playfair Display", Georgia, serif';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(3, 10, 22, 0.88)';
  ctx.strokeText(line2, W / 2, 332);
  const g2 = ctx.createLinearGradient(0, 265, 0, 340);
  g2.addColorStop(0.0, '#FFFFFF');
  g2.addColorStop(0.6, '#BAE6FD');
  g2.addColorStop(1.0, '#38BDF8');
  ctx.fillStyle = g2;
  ctx.fillText(line2, W / 2, 332);
  ctx.restore();
}

export function drawKineticTypographyV10(ctx, state, beats, opts = { showCaptions: true }) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const hud = state.hud || { time: 0, audioTrans: 0 };
  ctx.clearRect(0, 0, W, H);

  if (opts.coverMode) {
    drawSculpturalPosterCoverV10(ctx, W, H, opts.coverLine1 || '57,000 YEARS', opts.coverLine2 || 'in frozen mud.');
    return;
  }
  if (!opts.showCaptions) return;

  const t = hud.time;
  const beat = beats.find((b) => t >= b.t0 && t < b.t1);
  if (!beat) return;

  const exitAlpha = GLM.clamp((beat.t1 - t) / 0.085, 0.0, 1.0);
  const exitLiftY = (1.0 - exitAlpha) * -14.0;
  if (exitAlpha <= 0.01) return;

  const numRows = beat.rows.length;
  const baseCenterY = numRows === 1 ? Math.round(H * 0.808) : Math.round(H * 0.782);
  const rowStepY = Math.round(H * 0.049);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.textBaseline = 'alphabetic';

  for (let rIdx = 0; rIdx < numRows; rIdx++) {
    const row = beat.rows[rIdx];
    const rowY = baseCenterY + rIdx * rowStepY + exitLiftY;

    const gap = 24;
    const widths = row.map((tk) => {
      ctx.font = getFontString(tk);
      return ctx.measureText(tk.text).width;
    });
    const rawRowW = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, row.length - 1);
    const maxSafeW = W * 0.86;
    const rowFitScale = rawRowW > maxSafeW ? (maxSafeW / rawRowW) : 1.0;

    ctx.save();
    ctx.translate(W * 0.5, rowY);
    ctx.scale(rowFitScale, rowFitScale);

    let curX = -rawRowW * 0.5;
    for (let wIdx = 0; wIdx < row.length; wIdx++) {
      const tk = row[wIdx];
      const wW = widths[wIdx];
      const age = t - (tk.t0 - 0.042);

      if (age >= 0.0) {
        const isHero = tk.style !== 'SETUP';
        const isCurrent = (t >= tk.t0 - 0.02 && t <= tk.t1 + 0.04);
        const uWord = GLM.clamp((t - tk.t0) / Math.max(0.08, tk.t1 - tk.t0), 0.0, 1.0);

        let { scale, yOff, alpha, tilt } = springCriticallyDamped(age);
        if (tk.style === 'CRUSH') {
          const uCrush = Math.min(1.0, age / 0.14);
          yOff = -48.0 * Math.pow(1.0 - uCrush, 3.0);
          const tremor = (age > 0.09 && age < 0.28) ? Math.sin(age * 95.0) * 4.5 * (1.0 - (age - 0.09) / 0.19) : 0.0;
          yOff += tremor;
          scale = 1.0 + 0.24 * Math.pow(1.0 - uCrush, 2.0);
          tilt = 0.0;
        } else if (isHero && isCurrent) {
          scale *= (1.0 + 0.055 * Math.sin(uWord * Math.PI) + 0.03 * (hud.audioTrans || 0.0));
        } else if (!isHero) {
          tilt = 0.0;
          if (t > tk.t1 + 0.06) alpha *= 0.92;
        }

        const wordAlpha = alpha * exitAlpha;
        const wordCenterX = curX + wW * 0.5;
        const wordCenterY = -tk.size * 0.34;

        ctx.save();
        ctx.globalAlpha = wordAlpha;
        ctx.translate(wordCenterX, wordCenterY + yOff);
        if (Math.abs(tilt) > 0.001) ctx.rotate(tilt);
        ctx.scale(scale, scale);
        ctx.translate(-wordCenterX, -wordCenterY);

        ctx.font = getFontString(tk);
        ctx.textAlign = 'left';

        if (age < 0.055) {
          ctx.save();
          ctx.globalAlpha = wordAlpha * 0.28 * (1.0 - age / 0.055);
          ctx.fillStyle = isHero ? '#FDE68A' : '#E2E8F0';
          ctx.fillText(tk.text, curX, tk.style === 'CRUSH' ? -18 : 16);
          ctx.restore();
        }

        ctx.shadowColor = 'rgba(2, 8, 18, 0.94)';
        ctx.shadowBlur = isHero ? 30 : 22;
        ctx.shadowOffsetY = isHero ? 8 : 6;
        ctx.lineWidth = isHero ? 10.5 : 8.0;
        ctx.strokeStyle = 'rgba(3, 10, 22, 0.92)';
        ctx.strokeText(tk.text, curX, 0);

        ctx.shadowColor = isHero ? getGlowColor(tk.style, isCurrent ? 0.68 : 0.36) : 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = isHero ? (isCurrent ? 26 : 14) : 8;
        ctx.shadowOffsetY = 0;
        ctx.fillStyle = buildWordFill(ctx, tk, curX, 0);
        ctx.fillText(tk.text, curX, 0);

        if (isHero && isCurrent && uWord > 0.02 && uWord < 0.98) {
          const sheenX = curX + (uWord * 1.3 - 0.15) * wW;
          const sheenG = ctx.createLinearGradient(sheenX - 48, -tk.size, sheenX + 48, 0);
          sheenG.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
          sheenG.addColorStop(0.5, 'rgba(255, 255, 255, 0.55)');
          sheenG.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
          ctx.shadowBlur = 0;
          ctx.fillStyle = sheenG;
          ctx.fillText(tk.text, curX, 0);
        }

        if (tk.underline) {
          const ulP = GLM.smoothstep(0.04, 0.34, age);
          if (ulP > 0.01) {
            const ulW = wW * ulP;
            const ulY = 13;
            const ulG = ctx.createLinearGradient(curX, ulY, curX + wW, ulY);
            const cMain = tk.style === 'HERO_CYAN' ? '#38BDF8' : (tk.style === 'HERO_GOLD' ? '#FBBF24' : '#FB7185');
            ulG.addColorStop(0.0, 'rgba(255, 255, 255, 0.15)');
            ulG.addColorStop(0.5, cMain);
            ulG.addColorStop(1.0, '#FFFFFF');
            ctx.shadowColor = cMain;
            ctx.shadowBlur = 14;
            ctx.fillStyle = ulG;
            ctx.beginPath();
            ctx.roundRect(curX, ulY, ulW, 5.5, 3);
            ctx.fill();
          }
        }

        if (tk.style === 'STRIKE' && age > 0.09) {
          const slashP = GLM.smoothstep(0.09, 0.25, age);
          const x0 = curX - 8;
          const y0 = -tk.size * 0.26;
          const x1 = x0 + (wW + 16) * slashP;
          const y1 = y0 - (tk.size * 0.22) * slashP;

          ctx.shadowColor = 'rgba(2, 8, 18, 0.88)';
          ctx.shadowBlur = 8;
          ctx.strokeStyle = 'rgba(3, 10, 22, 0.82)';
          ctx.lineWidth = 8.0;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();

          ctx.shadowColor = '#FF3B30';
          ctx.shadowBlur = 16;
          ctx.strokeStyle = '#FF4D4D';
          ctx.lineWidth = 4.8;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
        }

        ctx.restore();
      }
      curX += wW + gap;
    }
    ctx.restore();
  }
  ctx.restore();
}
