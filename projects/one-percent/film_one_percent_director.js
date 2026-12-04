/**
 * ONE PERCENT — director.
 * Camera comes from shot_table.json (anchor-relative solve, so the motion is exactly
 * the plan the linter approved). Typography is timed to the locked word tokens.
 */
import * as THREE from 'three';
import { lensMmToThreeFovY, createGodV2CinemaComposer } from '/tools/monarch-v6-imax-sdk/index.js';

const EASE = {
  easeInOutCubic: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  easeOutCubic: (x) => 1 - Math.pow(1 - x, 3),
  easeOutQuart: (x) => 1 - Math.pow(1 - x, 4),
  linear: (x) => x,
};

const vec = (a) => new THREE.Vector3(a[0], a[1], a[2]);

export function shotAt(shots, f) {
  for (const s of shots) if (f >= s.f0 && f < s.f1) return s;
  return shots[shots.length - 1];
}

const GATE_W_MM = 20.25;
const GATE_H_MM = 36.0;
const VFOV_GATE = 2 * Math.atan(GATE_H_MM / 2 / 50.0);   // vertical gate at unit distance

/**
 * Distance-first solve: the camera keeps its authored direction (azimuth/elevation)
 * around the live subject and its distance is whatever makes the subject fill
 * `want_h_m` of frame height. So the framing is a rule, not a magic number.
 */
export function solveCamera(shot, k, look) {
  const az = THREE.MathUtils.degToRad(shot.az_deg[0] + (shot.az_deg[1] - shot.az_deg[0]) * k);
  const el = THREE.MathUtils.degToRad(shot.el_deg[0] + (shot.el_deg[1] - shot.el_deg[0]) * k);
  const lens = shot.lens_mm_equiv;
  const visH = (GATE_H_MM / lens) * 1.0;                 // visible height at 1 m
  const minD = (shot.want_h_m || 0.6) > 0.6 ? 0.75 : 0.18;
  const dist = THREE.MathUtils.clamp((shot.want_h_m || 0.6) / visH, minD, 3.4);
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  const pos = look.clone().addScaledVector(dir, dist);
  // keep the camera inside the room
  pos.x = THREE.MathUtils.clamp(pos.x, -1.50, 1.70);
  pos.z = THREE.MathUtils.clamp(pos.z, -0.85, 2.55);
  pos.y = THREE.MathUtils.clamp(pos.y, 0.12, 2.45);
  return { pos, dist: pos.distanceTo(look) };
}

export function cameraForShot(shot, f, liveAnchor = null, lookTarget = null) {
  const span = Math.max(1, shot.f1 - shot.f0);
  const u = Math.min(1, Math.max(0, (f - shot.f0) / span));
  const ease = EASE[shot.ease || 'easeInOutCubic'] || EASE.easeInOutCubic;
  const k = shot.move === 'static' ? 0 : ease(u);
  const live = lookTarget ? lookTarget.clone() : (liveAnchor ? liveAnchor.clone() : vec(shot.anchor_look));
  const look = live;
  let pos = solveCamera(shot, k, look).pos;
  const jitter = shot.move === 'static' ? 0.0012 : 0.0026;
  pos.x += Math.sin(f * 0.037) * jitter;
  pos.y += Math.sin(f * 0.061 + 1.7) * jitter * 0.8;
  const fov = lensMmToThreeFovY(shot.lens_mm_equiv, '9:16_short');
  return { pos, look, fov, dist: pos.distanceTo(look) };
}

// ---------------------------------------------------------------- typography
const ACCENT = '#FF3B30';

function makeCaptionLayer(W, H) {
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;

  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: { tLayer: { value: tex } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D tLayer; varying vec2 vUv; void main(){ vec4 c = texture2D(tLayer, vUv); gl_FragColor = vec4(c.rgb, c.a); }',
    transparent: true, depthTest: false, depthWrite: false,
  });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  return { ctx, tex, scene, cam };
}

function drawPhrase(ctx, W, H, phrase, alpha, tNow) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const maxW = W * 0.86;
  let size = Math.round(W * (phrase.length <= 1 ? 0.098 : phrase.length === 2 ? 0.079 : phrase.length === 3 ? 0.064 : 0.0555));
  let pieces = [];
  let total = 0;
  for (let iter = 0; iter < 6; iter++) {
    pieces = phrase.map((p) => {
      const emph = p.emph;
      const font = emph ? `700 ${Math.round(size * 1.04)}px "Space Grotesk", sans-serif` : `600 ${size}px "Space Grotesk", sans-serif`;
      ctx.font = font;
      return { p, font, w: ctx.measureText(p.w).width, emph, size };
    });
    total = pieces.reduce((a, b) => a + b.w, 0) + size * 0.30 * (pieces.length - 1);
    if (total <= maxW) break;
    size = Math.round(size * 0.92);
  }
  const gap = pieces[0].size * 0.30;
  const y = H * 0.815;

  const band = size * 2.1;
  const g = ctx.createLinearGradient(0, y - band, 0, y + band);
  g.addColorStop(0, 'rgba(3,5,8,0)');
  g.addColorStop(0.5, `rgba(3,5,8,${0.34 * alpha})`);
  g.addColorStop(1, 'rgba(3,5,8,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, y - band, W, band * 2);

  let x = W / 2 - total / 2;
  for (const pc of pieces) {
    const age = Math.max(0, tNow - pc.p.t0);
    const pop = Math.min(1, age / 0.16);
    const over = 1 + 0.16 * Math.sin(pop * Math.PI) * (1 - pop * 0.4);
    ctx.save();
    ctx.translate(x + pc.w / 2, y);
    ctx.scale(over, over);
    ctx.globalAlpha = alpha * (0.55 + 0.45 * Math.min(1, age / 0.10));
    ctx.font = pc.font;
    if (pc.p.numeral) {
      ctx.shadowColor = 'rgba(255,59,48,0.42)';
      ctx.shadowBlur = pc.size * 0.50;
      ctx.fillStyle = '#FFE9DA';
    } else if (pc.emph) {
      ctx.shadowColor = 'rgba(0,0,0,0.78)';
      ctx.shadowBlur = pc.size * 0.36;
      ctx.fillStyle = '#FFF6E8';
    } else {
      ctx.shadowColor = 'rgba(0,0,0,0.78)';
      ctx.shadowBlur = pc.size * 0.30;
      ctx.fillStyle = '#E4EBF1';
    }
    ctx.fillText(pc.p.w, 0, 0);
    ctx.restore();
    x += pc.w + gap;
  }
  ctx.restore();
}

function drawPill(ctx, W, H, cx, cy, w, h, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const r = h / 2;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2 + r, cy - h / 2);
  ctx.lineTo(cx + w / 2 - r * 0.35, cy - h / 2);
  ctx.quadraticCurveTo(cx + w / 2, cy - h / 2, cx + w / 2, cy);
  ctx.quadraticCurveTo(cx + w / 2, cy + h / 2, cx + w / 2 - r * 0.35, cy + h / 2);
  ctx.lineTo(cx - w / 2 + r, cy + h / 2);
  ctx.quadraticCurveTo(cx - w / 2, cy + h / 2, cx - w / 2, cy);
  ctx.quadraticCurveTo(cx - w / 2, cy - h / 2, cx - w / 2 + r, cy - h / 2);
  ctx.closePath();
  ctx.lineWidth = Math.max(2, h * 0.05);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.shadowColor = 'rgba(255,59,48,0.75)';
  ctx.shadowBlur = h * 1.2;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.save();
  ctx.clip();
  const grad = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
  grad.addColorStop(0, ACCENT);
  grad.addColorStop(1, '#FF7A55');
  ctx.fillStyle = grad;
  ctx.fillRect(cx - w / 2 + h * 0.10, cy - h / 2 + h * 0.10, h * 0.40, h - h * 0.20);
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.fillRect(cx + w / 2 + h * 0.04, cy - h * 0.13, h * 0.07, h * 0.26);
  ctx.restore();
}

function drawTitle(ctx, W, H, alpha) {
  if (alpha <= 0.002) return;
  ctx.save();
  const sc = ctx.createRadialGradient(W / 2, H * 0.52, W * 0.05, W / 2, H * 0.52, W * 0.80);
  sc.addColorStop(0, `rgba(2,3,5,${0.55 * alpha})`);
  sc.addColorStop(0.7, `rgba(2,3,5,${0.28 * alpha})`);
  sc.addColorStop(1, 'rgba(2,3,5,0)');
  ctx.fillStyle = sc;
  ctx.fillRect(0, 0, W, H);

  drawPill(ctx, W, H, W / 2, H * 0.375, W * 0.30, H * 0.050, alpha);

  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = W * 0.05;
  ctx.fillStyle = '#F4EFE6';
  ctx.font = `700 ${Math.round(W * 0.128)}px "Space Grotesk", sans-serif`;
  ctx.fillText('ONE', W / 2, H * 0.470);
  ctx.font = `700 ${Math.round(W * 0.128 * 1.26)}px "Space Grotesk", sans-serif`;
  ctx.fillText('PERCENT', W / 2, H * 0.470 + W * 0.148);

  ctx.globalAlpha = alpha * 0.95;
  ctx.shadowBlur = W * 0.04;
  ctx.font = `italic 500 ${Math.round(W * 0.042)}px "Playfair Display", serif`;
  ctx.fillStyle = '#F1DFC2';
  ctx.fillText('your phone gets a full charge', W / 2, H * 0.650);
  ctx.fillText('every night', W / 2, H * 0.650 + W * 0.058);
  ctx.font = `500 ${Math.round(W * 0.034)}px "IBM Plex Mono", monospace`;
  ctx.globalAlpha = alpha * 0.80;
  ctx.fillStyle = '#C6D0DA';
  ctx.fillText('WHEN DID YOU', W / 2, H * 0.650 + W * 0.128);
  ctx.restore();
}

// ---------------------------------------------------------------- director
export function createOnePercentDirector(renderer, world, camera, W, H, lock, shotTable) {
  const composer = createGodV2CinemaComposer(renderer, W, H, { linearHdrScene: true });
  const caption = makeCaptionLayer(W, H);
  const shots = shotTable.shots;

  // phrase cards from the word tokens
  const DANGLING = new Set(['BECAUSE', 'THAT', 'THE', 'A', 'OF', 'TO', 'FOR', 'AND', 'IS', 'ARE', 'WAS', 'YOUR', 'YOU', 'WHAT', 'SO']);
  const EMPH = new Set(['ONE', 'PERCENT', 'THREE', 'EMPTY', 'MIND', 'BATTERY', 'NEVER', 'DIED', 'DIE', 'SLOWER', 'YOURSELF', 'FIRST']);
  const NUM = new Set(['ONE', 'PERCENT', 'THREE']);
  const tokens = lock.word_tokens || [];
  const words = [];
  for (let i = 0; i < tokens.length; i++) {
    const tk = tokens[i];
    const nxt = tokens[i + 1];
    const clean = tk.w.replace(/[.,?]$/g, '');
    if (!clean) continue;
    words.push({ w: clean, t0: tk.t0, t1: nxt ? nxt.t0 : tk.t1 + 0.35, punct: /[.,?]$/.test(tk.w) });
  }
  const phrases = [];
  let cur = [];
  for (const wd of words) {
    cur.push(wd);
    const full = cur.length >= 3;
    if (full || wd.punct) {
      const last = cur[cur.length - 1].w.toUpperCase();
      if (DANGLING.has(last) && !wd.punct && cur.length < 5) continue;
      phrases.push(cur.map((p) => ({ ...p, emph: EMPH.has(p.w.toUpperCase()), numeral: NUM.has(p.w.toUpperCase()) })));
      cur = [];
    }
  }
  if (cur.length) phrases.push(cur.map((p) => ({ ...p, emph: EMPH.has(p.w.toUpperCase()), numeral: NUM.has(p.w.toUpperCase()) })));

  const totalFrames = lock.total_frames;
  const endCardFrame = Math.round(52.55 * 30);

  function render(frame, opts = {}) {
    const f = Math.max(0, Math.min(totalFrames - 1, Math.round(frame)));
    const t = f / 30;
    const shot = shotAt(shots, f);
    // pose the world FIRST: the look target must be measured on this frame, not the last one
    world.update(f, shot, t);
    const lookTarget = world.lookTargetFor ? world.lookTargetFor(shot.id) : null;
    const cam = cameraForShot(shot, f, world.eyeAnchor, lookTarget);

    camera.fov = cam.fov;
    camera.aspect = W / H;
    camera.near = Math.max(0.02, cam.dist * 0.05);
    camera.far = 26.0;
    camera.position.copy(cam.pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(cam.look);
    if (shot.id === 'S06_EYE_REFLECTION') camera.rotateZ(0.012 * Math.sin(t * 1.3));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    camera.userData.dist = cam.dist;

    // ---- captions
    const ctx = caption.ctx;
    ctx.clearRect(0, 0, W, H);
    if (f >= endCardFrame) {
      drawTitle(ctx, W, H, Math.min(1, (f - endCardFrame) / 16));
    } else {
      for (const ph of phrases) {
        const t0 = ph[0].t0;
        const t1 = ph[ph.length - 1].t1;
        if (t >= t0 - 0.05 && t <= t1 + 0.10) {
          const a = Math.min(1, (t - (t0 - 0.05)) / 0.12) * Math.min(1, Math.max(0, (t1 + 0.10 - t) / 0.18));
          if (a > 0.002) drawPhrase(ctx, W, H, ph, a, t);
        }
      }
    }
    caption.tex.needsUpdate = true;

    const dist = cam.dist;
    const endFade = f >= endCardFrame ? Math.min(1, (f - endCardFrame) / 22) : 0;
    composer.renderSingle(world.scene, camera, {
      focusDist: dist,
      aperture: shot.doF === 'deep' ? 0.25 : 0.75,
      bloomStrength: 0.30,
      exposure: (world.getExposure ? world.getExposure() : 1.0) * 0.92 * (1.0 - endFade * 0.82),
      time: t,
      vignette: 0.42,
      grain: 0.030,
      chromatic: 0.010,
      gtaoStrength: 0.20,
    });
    renderer.autoClear = false;
    renderer.render(caption.scene, caption.cam);
    renderer.autoClear = true;
    return { frame: f, shotId: shot.id };
  }

  return { render, shotAt: (f) => shotAt(shots, f) };
}
