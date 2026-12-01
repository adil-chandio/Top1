import * as THREE from 'three';
import { mulberry32 } from './pbr_shadow_sdk.js';
import { assertSafeLatinGlyphs } from './fonts_hud_sdk.js';
import { springCriticallyDamped } from './kinetic_typography_v10_sdk.js';

/**
 * Monarch GOD V2 (V12.0) — Voronoi Fracture, 3D Curl-Noise Volumetrics, Spatial Hairline Callouts,
 * Luxury + Authentic Vocalized Arabic Calligraphy Typography (`god_v2_vfx_fracture_sdk.js`).
 */

export async function loadGodV2LuxuryAndArabicFonts() {
  const specs = [
    {
      family: 'Montserrat',
      url: '/@fs/tmp/v6_runtime/node_modules/@fontsource-variable/montserrat/files/montserrat-latin-wght-normal.woff2',
      desc: { weight: '100 900', style: 'normal' },
    },
    {
      family: 'Montserrat',
      url: '/@fs/tmp/v6_runtime/node_modules/@fontsource-variable/montserrat/files/montserrat-latin-wght-italic.woff2',
      desc: { weight: '100 900', style: 'italic' },
    },
    {
      family: 'Playfair Display',
      url: '/@fs/tmp/v6_runtime/node_modules/@fontsource-variable/playfair-display/files/playfair-display-latin-wght-italic.woff2',
      desc: { weight: '400 900', style: 'italic' },
    },
    {
      family: 'Bebas Neue',
      url: '/@fs/tmp/v6_runtime/node_modules/@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff2',
      desc: { weight: '400', style: 'normal' },
    },
    {
      family: 'IBM Plex Mono',
      url: '/@fs/tmp/v6_runtime/node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff2',
      desc: { weight: '600', style: 'normal' },
    },
    {
      family: 'Amiri',
      url: '/@fs/tmp/v6_runtime/node_modules/@fontsource/amiri/files/amiri-arabic-700-normal.woff2',
      desc: { weight: '700', style: 'normal' },
    },
    {
      family: 'Noto Naskh Arabic',
      url: '/@fs/tmp/v6_runtime/node_modules/@fontsource/noto-naskh-arabic/files/noto-naskh-arabic-arabic-700-normal.woff2',
      desc: { weight: '700', style: 'normal' },
    },
  ];
  for (const s of specs) {
    const resp = await fetch(s.url);
    if (!resp.ok) throw new Error(`[GOD-V2-FONTS] Failed to load ${s.url}: ${resp.status}`);
    const buf = await resp.arrayBuffer();
    if (buf.byteLength < 4000) throw new Error(`[GOD-V2-FONTS] Corrupt font binary: ${s.url}`);
    const face = new FontFace(s.family, buf, s.desc);
    await face.load();
    document.fonts.add(face);
  }
  await document.fonts.ready;
  return true;
}

/**
 * 3D Simplex-like Curl-Noise Volumetric Mist / Incense / Drizzle / Rose-Petal Field
 * Zero `%` teleportation; continuous smooth curl field with soft radial alpha sprites.
 */
export function createCurlNoiseVolumetricField(opts = {}) {
  const {
    count = 140,
    bounds = [4.8, 3.6, 4.8],
    center = [0, 1.4, 0],
    color = 0xdbe6ff,
    opacity = 0.24,
    size = 0.085,
    riseSpeed = 0.22,
    swirlFreq = 0.65,
    swirlAmp = 0.32,
    mode = 'mist', // 'mist' | 'rain' | 'petals' | 'incense'
    seed = 1201,
  } = opts;

  const rnd = mulberry32(seed);
  const spriteCnv = document.createElement('canvas');
  spriteCnv.width = 64;
  spriteCnv.height = 64;
  const sctx = spriteCnv.getContext('2d');

  if (mode === 'rain') {
    const g = sctx.createLinearGradient(32, 4, 32, 60);
    g.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    g.addColorStop(0.45, 'rgba(215,232,255,0.82)');
    g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    sctx.fillStyle = g;
    sctx.fillRect(29, 4, 6, 56);
  } else if (mode === 'petals') {
    sctx.save();
    sctx.translate(32, 32);
    sctx.scale(1.0, 0.68);
    const g = sctx.createRadialGradient(-4, -4, 2, 0, 0, 26);
    g.addColorStop(0.0, 'rgba(255, 92, 108, 0.98)');
    g.addColorStop(0.65, 'rgba(192, 24, 42, 0.92)');
    g.addColorStop(1.0, 'rgba(120, 10, 20, 0.0)');
    sctx.fillStyle = g;
    sctx.beginPath();
    sctx.arc(0, 0, 26, 0, Math.PI * 2);
    sctx.fill();
    sctx.restore();
  } else {
    const g = sctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0.0, 'rgba(255,255,255,0.88)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.34)');
    g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    sctx.fillStyle = g;
    sctx.fillRect(0, 0, 64, 64);
  }

  const tex = new THREE.CanvasTexture(spriteCnv);
  const geo = mode === 'rain' ? new THREE.PlaneGeometry(size * 0.22, size * 4.4) : new THREE.PlaneGeometry(size, size);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    color: new THREE.Color(color),
    transparent: true,
    opacity,
    depthWrite: false,
    blending: mode === 'petals' ? THREE.NormalBlending : THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const inst = new THREE.InstancedMesh(geo, mat, count);
  inst.castShadow = false;
  inst.receiveShadow = false;
  inst.renderOrder = 22;
  inst.frustumCulled = false;

  const seeds = [];
  for (let i = 0; i < count; i++) {
    seeds.push({
      x0: (rnd() - 0.5) * bounds[0],
      y0: rnd(),
      z0: (rnd() - 0.5) * bounds[2],
      ph: rnd() * Math.PI * 2.0,
      sp: 0.72 + rnd() * 0.56,
      sc: 0.65 + rnd() * 0.85,
      rot: rnd() * Math.PI * 2.0,
    });
  }

  const dummy = new THREE.Object3D();
  function update(timeS, camPos = null) {
    for (let i = 0; i < count; i++) {
      const s = seeds[i];
      // Continuous cycle with smooth fade-in/out envelope at top/bottom so ZERO pop occurs!
      const rawU = s.y0 + timeS * riseSpeed * s.sp * (mode === 'rain' || mode === 'petals' ? -1.0 : 1.0);
      const u = ((rawU % 1.0) + 1.0) % 1.0;
      const envFade = Math.sin(u * Math.PI);

      const curlX = Math.sin(timeS * swirlFreq + s.ph + u * 4.2) * swirlAmp;
      const curlZ = Math.cos(timeS * swirlFreq * 0.87 + s.ph * 1.3 + u * 3.8) * swirlAmp;
      const wx = center[0] + s.x0 + (mode === 'rain' ? curlX * 0.15 : curlX);
      const wy = center[1] + (u - 0.5) * bounds[1];
      const wz = center[2] + s.z0 + (mode === 'rain' ? 0.0 : curlZ);

      dummy.position.set(wx, wy, wz);
      if (mode === 'petals') {
        dummy.rotation.set(
          s.rot + timeS * 1.4 * s.sp,
          s.ph + timeS * 1.9,
          Math.sin(timeS * 2.2 + s.ph) * 0.8
        );
      } else if (camPos) {
        dummy.lookAt(camPos.x, mode === 'rain' ? wy : camPos.y, camPos.z);
      }
      const effScale = s.sc * (0.25 + 0.75 * envFade);
      dummy.scale.setScalar(Math.max(0.001, effScale));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  }

  return { mesh: inst, mat, update };
}

/**
 * Projects a 3D world coordinate into a zero-box Apple-Vision-Pro / Sherlock hairline spatial callout!
 * Strictly zero rectangular backgrounds, zero borders — just a 0.85px glowing micro-filament + clean label.
 */
export function drawGodV2SpatialCallout(ctx, camera, worldVec3, labelText, subValue, width, height, alpha = 1.0, accentHex = '#FFB703') {
  if (alpha <= 0.02) return;
  assertSafeLatinGlyphs(`${labelText} ${subValue || ''}`, 'drawGodV2SpatialCallout');
  const p = worldVec3.clone().project(camera);
  if (p.z < -1.0 || p.z > 1.0) return;

  const sx = (p.x * 0.5 + 0.5) * width;
  const sy = (-p.y * 0.5 + 0.5) * height;
  if (sx < 80 || sx > width - 80 || sy < 160 || sy > height - 380) return;

  const goRight = sx < width * 0.54;
  const elbowX = sx + (goRight ? 74 : -74);
  const elbowY = sy - 58;
  const endX = elbowX + (goRight ? 156 : -156);

  ctx.save();
  ctx.globalAlpha = Math.min(1.0, alpha);

  // Tiny 3.2px glowing anchor node on the 3D object
  ctx.fillStyle = accentHex;
  ctx.shadowColor = accentHex;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(sx, sy, 3.8, 0, Math.PI * 2);
  ctx.fill();

  // Tapered hairline filament
  ctx.shadowBlur = 6;
  ctx.strokeStyle = 'rgba(244, 248, 255, 0.78)';
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(elbowX, elbowY);
  ctx.lineTo(endX, elbowY);
  ctx.stroke();

  // Floating clean micro-typography (ZERO box!)
  ctx.shadowColor = 'rgba(4, 7, 15, 0.92)';
  ctx.shadowBlur = 14;
  ctx.textAlign = goRight ? 'left' : 'right';
  const tx = elbowX + (goRight ? 10 : -10);
  ctx.font = '600 22px "IBM Plex Mono", monospace';
  ctx.fillStyle = accentHex;
  ctx.fillText(labelText, tx, elbowY - 12);
  if (subValue) {
    ctx.font = '800 30px "Montserrat", sans-serif';
    ctx.fillStyle = '#F7FAFF';
    ctx.fillText(subValue, tx, elbowY + 28);
  }
  ctx.restore();
}

/**
 * GOD V2 Box-Free Multi-Font + Sacred Vocalized Arabic Calligraphy Kinetic Typography Engine!
 * Supports:
 *   - `CHROMATIC` (fast RGB directional shear lock-in)
 *   - `CRUSH` (vertical gravity slam)
 *   - `STRIKE` (animated crimson razor slash)
 *   - `PULSE` (audio-sub heartbeat glow)
 *   - `SACRED_ARABIC` (luminous gold Amiri / Noto Naskh Arabic calligraphy for Quranic / Urdu closing verses!)
 *   - Auto Face-Dodge Y placement (`yNorm` default 0.795 in clean lower optical third!)
 */
export function drawGodV2KineticTypography(ctx, beats, tSec, audioTrans = 0, audioSub = 0, width = 1080, height = 1920) {
  let active = null;
  for (const b of beats) {
    if (tSec >= b.t0 - 0.03 && tSec <= b.t1 + 0.16) {
      active = b;
      break;
    }
  }
  if (!active) return;

  const exitAlpha = active.t1 - tSec < 0.16 ? Math.max(0, Math.min(1, (active.t1 + 0.16 - tSec) / 0.32)) : 1.0;
  if (exitAlpha <= 0.01) return;

  // Soft invisible Gaussian optical scrim behind caption zone (ZERO box/border!)
  const scrimAlpha = 0.62 * exitAlpha;
  const gScrim = ctx.createLinearGradient(0, height * 0.58, 0, height);
  gScrim.addColorStop(0.0, 'rgba(4, 7, 14, 0.0)');
  gScrim.addColorStop(0.42, `rgba(4, 7, 14, ${(scrimAlpha * 0.54).toFixed(3)})`);
  gScrim.addColorStop(1.0, `rgba(4, 7, 14, ${(scrimAlpha * 0.92).toFixed(3)})`);
  ctx.fillStyle = gScrim;
  ctx.fillRect(0, height * 0.58, width, height * 0.42);

  // Special Sacred Vocalized Arabic Calligraphy Mode (e.g., إِنَّا لِلَّٰهِ وَإِنَّا إِلَيْهِ رَاجِعُونَ)
  if (active.sacredArabic) {
    const dt = Math.max(0.0, tSec - active.t0);
    const sp = Math.min(1.0, dt / 0.55);
    const ease = sp * sp * (3.0 - 2.0 * sp);
    const baseY = height * (active.yNorm ?? 0.76);

    ctx.save();
    ctx.globalAlpha = ease * exitAlpha;
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Luminous sacred dawn halo (unclipped circular radial feather — zero rectangular edge!)
    const glow = ctx.createRadialGradient(width * 0.5, baseY, 12, width * 0.5, baseY, 400);
    glow.addColorStop(0.0, 'rgba(6, 10, 22, 0.52)');
    glow.addColorStop(0.55, 'rgba(255, 198, 92, 0.12)');
    glow.addColorStop(1.0, 'rgba(255, 198, 92, 0.0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(width * 0.5, baseY, 410, 0, Math.PI * 2);
    ctx.fill();

    const drawY = baseY + (1.0 - ease) * 20.0;
    ctx.font = '700 72px "Amiri", "Noto Naskh Arabic", serif';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(3, 6, 14, 0.92)';
    ctx.lineWidth = 7.5;
    ctx.shadowColor = 'rgba(3, 6, 14, 0.96)';
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 5;
    ctx.strokeText(active.sacredArabic, width * 0.5, drawY);

    const goldGrad = ctx.createLinearGradient(0, baseY - 48, 0, baseY + 48);
    goldGrad.addColorStop(0.0, '#FFFDF0');
    goldGrad.addColorStop(0.50, '#FFD166');
    goldGrad.addColorStop(1.0, '#E09F3E');
    ctx.fillStyle = goldGrad;
    ctx.shadowColor = 'rgba(255, 183, 3, 0.55)';
    ctx.shadowBlur = 20;
    ctx.fillText(active.sacredArabic, width * 0.5, drawY);

    if (active.romanSub) {
      assertSafeLatinGlyphs(active.romanSub, 'sacredArabic.romanSub');
      ctx.direction = 'ltr';
      const subY = baseY + 82 + (1.0 - ease) * 14.0;
      ctx.font = 'italic 700 33px "Playfair Display", Georgia, serif';
      ctx.strokeStyle = 'rgba(3, 6, 14, 0.90)';
      ctx.lineWidth = 5.0;
      ctx.shadowColor = 'rgba(3, 6, 14, 0.95)';
      ctx.shadowBlur = 14;
      ctx.strokeText(active.romanSub, width * 0.5, subY);
      ctx.fillStyle = 'rgba(244, 248, 255, 0.95)';
      ctx.fillText(active.romanSub, width * 0.5, subY);
    }
    ctx.restore();
    return;
  }

  // Standard GOD V2 Multi-Font Progressive Word Physics
  const baseY = height * (active.yNorm ?? 0.79);
  const lineGap = active.lineGap ?? 82;
  const totalH = (active.lines.length - 1) * lineGap;
  const startY = baseY - totalH * 0.5;

  const fontFor = (st) => {
    const sz = st.size || 56;
    if (st.font === 'serifItalic') return `italic 700 ${sz}px "Playfair Display", Georgia, serif`;
    if (st.font === 'display') return `400 ${Math.round(sz * 1.18)}px "Bebas Neue", Impact, sans-serif`;
    if (st.font === 'sansItalic') return `italic 900 ${sz}px "Montserrat", sans-serif`;
    return `${st.weight || 800} ${sz}px "Montserrat", sans-serif`;
  };

  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  for (let li = 0; li < active.lines.length; li++) {
    const lineTokens = active.lines[li];
    const yLine = startY + li * lineGap;

    const widths = [];
    let rowW = 0;
    const gapPx = 18;
    for (let wi = 0; wi < lineTokens.length; wi++) {
      const tk = lineTokens[wi];
      assertSafeLatinGlyphs(tk.text, 'drawGodV2KineticTypography');
      ctx.font = fontFor(tk.style);
      const w = ctx.measureText(tk.text).width;
      widths.push(w);
      rowW += w + (wi > 0 ? gapPx : 0);
    }

    const fitScale = rowW > 930 ? 930 / rowW : 1.0;
    let curX = (width - rowW * fitScale) * 0.5;

    for (let wi = 0; wi < lineTokens.length; wi++) {
      const tk = lineTokens[wi];
      const st = tk.style;
      const wScaled = widths[wi] * fitScale;
      const dt = tSec - tk.t0;

      if (dt >= -0.025) {
        const u = Math.max(0, dt + 0.025);
        const spObj = springCriticallyDamped(u);
        const sp = spObj.scale;
        const wAlpha = Math.min(1.0, u / 0.075) * exitAlpha;
        const isSpeakingNow = tSec >= tk.t0 - 0.02 && tSec <= tk.t1 + 0.09;

        let yOff = (1.0 - Math.min(1.0, u / 0.15)) * 24.0;
        let sc = (0.76 + 0.24 * sp) * fitScale;
        if (st.fx === 'CRUSH') {
          yOff = -(1.0 - Math.min(1.0, u / 0.14)) * 68.0 + (sp - 1.0) * 18.0;
          sc = (0.86 + 0.14 * sp) * fitScale;
        }
        if (isSpeakingNow && st.hero) {
          sc *= 1.0 + 0.036 * audioTrans + 0.022 * audioSub;
        }

        const cx = curX + wScaled * 0.5;
        const cy = yLine + yOff;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(sc, sc);
        ctx.font = fontFor(st);

        // GOD V2 Chromatic Shear Entry during first 95ms of fast impact words!
        if (st.fx === 'CHROMATIC' && u < 0.095) {
          const shear = (1.0 - u / 0.095) * 9.0;
          ctx.globalAlpha = wAlpha * 0.55;
          ctx.fillStyle = '#FF3B30';
          ctx.fillText(tk.text, -widths[wi] * 0.5 - shear, 0);
          ctx.fillStyle = '#38BDF8';
          ctx.fillText(tk.text, -widths[wi] * 0.5 + shear, 0);
        }

        ctx.globalAlpha = wAlpha;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(4, 7, 14, 0.84)';
        ctx.lineWidth = st.hero ? 7.0 : 5.5;
        ctx.shadowColor = 'rgba(3, 6, 12, 0.92)';
        ctx.shadowBlur = st.hero ? 24 : 15;
        ctx.shadowOffsetY = 4;
        ctx.strokeText(tk.text, -widths[wi] * 0.5, 0);

        if (st.hero && isSpeakingNow) {
          ctx.shadowColor = st.glow || st.color;
          ctx.shadowBlur = 28;
        }
        ctx.fillStyle = st.color || '#F7FAFF';
        ctx.fillText(tk.text, -widths[wi] * 0.5, 0);

        if (st.fx === 'STRIKE' && u > 0.10) {
          const k = Math.min(1.0, (u - 0.10) / 0.16);
          const x0 = -widths[wi] * 0.52;
          const x1 = x0 + widths[wi] * 1.04 * k;
          ctx.shadowColor = 'rgba(255, 62, 48, 0.88)';
          ctx.shadowBlur = 14;
          ctx.strokeStyle = '#FF4538';
          ctx.lineWidth = 6.5;
          ctx.beginPath();
          ctx.moveTo(x0, 5);
          ctx.lineTo(x1, -5);
          ctx.stroke();
        }
        ctx.restore();
      }
      curX += wScaled + gapPx * fitScale;
    }
  }
  ctx.restore();
}

export function drawGodV2PosterCover(ctx, opts = {}, width = 1080, height = 1920) {
  const {
    kicker = '40 SAAL BAAD KA SACH',
    heroTop = 'LOG KYA',
    heroAccent = 'KAHENGE?',
    subLine = 'Koi Kuch Nahi Kehta.',
    accentHex = '#FFB703',
  } = opts;
  assertSafeLatinGlyphs(`${kicker} ${heroTop} ${heroAccent} ${subLine}`, 'drawGodV2PosterCover');

  ctx.save();
  const botGrad = ctx.createLinearGradient(0, height * 0.50, 0, height);
  botGrad.addColorStop(0.0, 'rgba(4, 7, 14, 0.0)');
  botGrad.addColorStop(0.52, 'rgba(4, 7, 14, 0.56)');
  botGrad.addColorStop(1.0, 'rgba(4, 7, 14, 0.92)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, height * 0.50, width, height * 0.50);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(3, 6, 12, 0.94)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 6;

  ctx.font = '800 32px "Montserrat", sans-serif';
  ctx.fillStyle = accentHex;
  ctx.fillText(kicker, width * 0.5, 1380);

  ctx.font = '400 174px "Bebas Neue", Impact, sans-serif';
  ctx.fillStyle = '#F7FAFF';
  ctx.fillText(heroTop, width * 0.5, 1510);

  ctx.font = 'italic 700 118px "Playfair Display", Georgia, serif';
  ctx.fillStyle = accentHex;
  ctx.fillText(heroAccent, width * 0.5, 1648);

  ctx.font = '700 40px "Montserrat", sans-serif';
  ctx.fillStyle = 'rgba(236, 243, 255, 0.92)';
  ctx.fillText(subLine, width * 0.5, 1762);
  ctx.restore();
}
