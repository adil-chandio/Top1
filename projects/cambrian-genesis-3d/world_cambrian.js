/**
 * CAMBRIAN GENESIS — "The Alien Dynasty" (508 MYA · Burgess Shale)
 * 100% Procedural Three.js + Custom GLSL World Engine (`world_cambrian.js`)
 *
 * World contents (zero imported art assets, zero AI textures):
 *   1. Abyssal Water Column: custom skydome shader (depth gradient + caustic shafts + silt haze),
 *      marine snow field, volumetric light blades piercing from the photic surface.
 *   2. Burgess Shale Seafloor: procedurally painted + normal-mapped mudstone with microbial mat
 *      filaments and buried cracked plates.
 *   3. Hydrothermal Black Smokers: 4 lathe-built chimneys with looping mineral plumes.
 *   4. Anomalocaris canadensis: 13 pairs of undulating swimming flaps, 7-podomere raptorial
 *      appendages, hexagonally-lensed compound eyes (24,000 facets) and a 32-plate Peytoia
 *      oral cone camera shutter.
 *   5. Trilobite swarm, 5-eyed Opabinia with clawed proboscis, spined Hallucigenia.
 *   6. Burgess Shale fossilization: rising mud slide, slab surface, engraved fossil impressions.
 */
import * as THREE from 'three';
import {
  mulberry32,
  setImaxLightingPreset,
  SHARED_LIGHT_UNIFORMS,
} from '/tools/monarch-v6-imax-sdk/index.js';
import { makeSurfaceMaterial as makeImaxMaterial } from '/projects/cambrian-genesis-3d/surface_cambrian.js';

export const FPS = 30;
export const DURATION = 30.0;
export const TOTAL_FRAMES = 900;

const TAU = Math.PI * 2;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

// =============================================================================
// 1. PROCEDURAL CANVAS TEXTURES (100% painted in code)
// =============================================================================
function makeCanvas(size) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  return { cv, ctx: cv.getContext('2d') };
}

function buildShaleFloorTextures(seed = 50801) {
  const S = 512;
  const { cv, ctx } = makeCanvas(S);
  const rng = mulberry32(seed);

  ctx.fillStyle = '#20272a';
  ctx.fillRect(0, 0, S, S);

  // Silt wash blotches
  for (let i = 0; i < 260; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const r = 8 + rng() * 62;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    const warm = rng() > 0.62;
    g.addColorStop(0, warm ? 'rgba(120,96,66,0.20)' : 'rgba(56,74,80,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Cracked shale plates
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 90; i++) {
    const x = rng() * S;
    const y = rng() * S;
    ctx.strokeStyle = `rgba(10,14,16,${0.25 + rng() * 0.45})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    let px = x;
    let py = y;
    const seg = 2 + Math.floor(rng() * 4);
    for (let s = 0; s < seg; s++) {
      px += (rng() - 0.5) * 70;
      py += (rng() - 0.5) * 70;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // Microbial mat filaments
  for (let i = 0; i < 150; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const len = 6 + rng() * 26;
    const ang = rng() * TAU;
    ctx.strokeStyle = `rgba(${40 + rng() * 40 | 0},${120 + rng() * 70 | 0},${100 + rng() * 60 | 0},${0.10 + rng() * 0.22})`;
    ctx.lineWidth = 0.8 + rng() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(
      x + Math.cos(ang) * len * 0.6 + (rng() - 0.5) * 12,
      y + Math.sin(ang) * len * 0.6 + (rng() - 0.5) * 12,
      x + Math.cos(ang) * len,
      y + Math.sin(ang) * len
    );
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(cv);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  // Height -> normal map
  const { cv: ncv, ctx: nctx } = makeCanvas(S);
  const img = ctx.getImageData(0, 0, S, S).data;
  const height = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) {
    height[i] = (img[i * 4] * 0.35 + img[i * 4 + 1] * 0.45 + img[i * 4 + 2] * 0.2) / 255;
  }
  const nImg = nctx.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const xm = (x - 1 + S) % S;
      const xp = (x + 1) % S;
      const ym = (y - 1 + S) % S;
      const yp = (y + 1) % S;
      const dx = (height[y * S + xp] - height[y * S + xm]) * 2.6;
      const dy = (height[yp * S + x] - height[ym * S + x]) * 2.6;
      const nz = 1.0;
      const len = Math.hypot(dx, dy, nz);
      const o = (y * S + x) * 4;
      nImg.data[o] = ((dx / len) * 0.5 + 0.5) * 255;
      nImg.data[o + 1] = ((dy / len) * 0.5 + 0.5) * 255;
      nImg.data[o + 2] = ((nz / len) * 0.5 + 0.5) * 255;
      nImg.data[o + 3] = 255;
    }
  }
  nctx.putImageData(nImg, 0, 0);
  const normalMap = new THREE.CanvasTexture(ncv);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;

  return { map, normalMap };
}

function buildChitinTexture(seed = 771) {
  const S = 512;
  const { cv, ctx } = makeCanvas(S);
  const rng = mulberry32(seed);
  ctx.fillStyle = '#8a3a12';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 220; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const r = 10 + rng() * 50;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, rng() > 0.5 ? 'rgba(220,150,82,0.28)' : 'rgba(72,26,12,0.32)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Segment plates / pore pits
  for (let i = 0; i < 2600; i++) {
    const x = rng() * S;
    const y = rng() * S;
    ctx.fillStyle = `rgba(30,12,6,${0.14 + rng() * 0.4})`;
    ctx.beginPath();
    ctx.arc(x, y, 0.7 + rng() * 2.4, 0, TAU);
    ctx.fill();
  }
  const map = new THREE.CanvasTexture(cv);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** Radial additive sprite used for marine snow, vent smoke, silt bursts. */
function buildGlowSprite(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const S = 128;
  const { cv, ctx } = makeCanvas(S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.45, 'rgba(255,255,255,0.34)');
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Burgess Shale fossil-impression plate: real engraved silhouettes, generated in canvas code. */
function buildFossilSlabTexture(seed = 4412) {
  const W = 1024;
  const H = 1536;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  const rng = mulberry32(seed);

  ctx.fillStyle = '#2b3336';
  ctx.fillRect(0, 0, W, H);

  // Slate veining
  for (let i = 0; i < 460; i++) {
    const y0 = rng() * H;
    ctx.strokeStyle = `rgba(${200 + rng() * 40 | 0},${200 + rng() * 40 | 0},${205 + rng() * 40 | 0},${0.02 + rng() * 0.05})`;
    ctx.lineWidth = 0.6 + rng() * 2.4;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    for (let x = 0; x < W; x += 64) {
      ctx.lineTo(x, y0 + Math.sin(x * 0.01 + i) * (4 + rng() * 12) + (rng() - 0.5) * 8);
    }
    ctx.stroke();
  }
  // Fossil bedding planes
  for (let i = 0; i < 26; i++) {
    ctx.strokeStyle = `rgba(120,124,120,${0.05 + rng() * 0.10})`;
    ctx.lineWidth = 1 + rng() * 3;
    ctx.beginPath();
    ctx.moveTo(0, rng() * H);
    ctx.bezierCurveTo(W * 0.3, rng() * H, W * 0.7, rng() * H, W, rng() * H);
    ctx.stroke();
  }

  const fossil = (drawFn, cx, cy, scale, rot, alpha) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // dark impression halo
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 7;
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 16;
    drawFn(ctx, true);
    // bone-white mineralized film
    ctx.shadowBlur = 0;
    const grad = ctx.createLinearGradient(-180, -140, 180, 140);
    grad.addColorStop(0, 'rgba(246,240,224,1.0)');
    grad.addColorStop(0.55, 'rgba(214,214,198,0.95)');
    grad.addColorStop(1, 'rgba(160,170,162,0.85)');
    ctx.strokeStyle = grad;
    ctx.fillStyle = grad;
    ctx.lineWidth = 2.2;
    drawFn(ctx, false);
    ctx.restore();
  };

  // Anomalocaris impression (frontal appendage + body + flaps)
  fossil(
    (c, pass) => {
      c.beginPath();
      c.ellipse(0, -20, 74, 168, 0, 0, TAU);
      if (pass) c.stroke(); else { c.globalAlpha *= 0.30; c.fill(); }
      // lateral flaps
      for (let i = 0; i < 13; i++) {
        const y = -150 + i * 22;
        for (const s of [-1, 1]) {
          c.beginPath();
          c.moveTo(s * 60, y);
          c.quadraticCurveTo(s * 132, y + 12, s * 108, y + 40);
          c.quadraticCurveTo(s * 78, y + 34, s * 58, y + 22);
          if (pass) c.stroke(); else c.stroke();
        }
      }
      // head + raptorial appendages
      c.beginPath();
      c.ellipse(0, -206, 62, 44, 0, 0, TAU);
      if (pass) c.stroke(); else { c.globalAlpha *= 0.34; c.fill(); c.globalAlpha = 1; }
      for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(s * 40, -196);
        c.quadraticCurveTo(s * 190, -250, s * 150, -338);
        ctx.lineWidth = pass ? 8 : 4.5;
        c.stroke();
        ctx.lineWidth = 2.2;
      }
      // eyes
      for (const s of [-1, 1]) {
        c.beginPath();
        c.arc(s * 58, -224, 17, 0, TAU);
        c.stroke();
        c.beginPath();
        c.arc(s * 58, -224, 9, 0, TAU);
        c.stroke();
      }
    },
    512,
    430,
    1.0,
    0.08,
    0.95
  );

  // Trilobite impression
  fossil(
    (c, pass) => {
      c.beginPath();
      c.ellipse(0, 0, 78, 116, 0, 0, TAU);
      c.stroke();
      if (!pass) { c.globalAlpha *= 0.25; c.fill(); c.globalAlpha = 1; }
      for (let i = -4; i <= 4; i++) {
        c.beginPath();
        c.moveTo(-62, i * 22);
        c.quadraticCurveTo(0, i * 22 + 12, 62, i * 22);
        c.stroke();
      }
      c.beginPath();
      c.ellipse(0, -78, 34, 34, 0, 0, TAU);
      c.stroke();
      c.beginPath();
      c.arc(-16, -88, 5, 0, TAU);
      c.stroke();
      c.beginPath();
      c.arc(16, -88, 5, 0, TAU);
      c.stroke();
      for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(s * 74, -60);
        c.quadraticCurveTo(s * 112, -10, s * 92, 70);
        c.stroke();
      }
    },
    300,
    1010,
    0.95,
    -0.22,
    0.9
  );

  // Opabinia impression (5 eyes + proboscis)
  fossil(
    (c, pass) => {
      for (let i = 0; i < 9; i++) {
        c.beginPath();
        c.ellipse(0, 40 + i * 20, 40 - i * 2.4, 12, 0, 0, TAU);
        c.stroke();
      }
      for (let i = 0; i < 5; i++) {
        const a = -1.9 + i * 0.42;
        const ex = Math.cos(a) * 58;
        const ey = -56 + Math.sin(a) * 42;
        c.beginPath();
        c.moveTo(0, -10);
        c.lineTo(ex, ey);
        c.stroke();
        c.beginPath();
        c.arc(ex, ey, 9, 0, TAU);
        c.stroke();
      }
      c.beginPath();
      c.moveTo(0, -30);
      c.quadraticCurveTo(-30, -120, -92, -150);
      c.lineWidth = pass ? 7 : 4;
      c.stroke();
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(-92, -150);
      c.lineTo(-108, -136);
      c.moveTo(-92, -150);
      c.lineTo(-112, -158);
      c.stroke();
    },
    730,
    830,
    0.78,
    0.34,
    0.86
  );

  // Hallucigenia impression (spines + legs)
  fossil(
    (c, pass) => {
      c.beginPath();
      c.moveTo(-150, -16);
      c.bezierCurveTo(-70, -70, 60, 60, 152, 8);
      c.lineWidth = pass ? 14 : 9;
      c.stroke();
      c.lineWidth = 2.2;
      for (let i = 0; i < 7; i++) {
        const x = -120 + i * 40;
        const y = -18 + Math.sin(i * 0.8) * 12;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x - 6, y - 86);
        c.stroke();
        c.beginPath();
        c.moveTo(x, y + 8);
        c.lineTo(x + 4, y + 54);
        c.stroke();
      }
    },
    250,
    400,
    0.62,
    0.62,
    0.72
  );

  // Micro-fossil scatter
  for (let i = 0; i < 120; i++) {
    ctx.strokeStyle = `rgba(206,206,192,${0.10 + rng() * 0.25})`;
    ctx.lineWidth = 1;
    const x = rng() * W;
    const y = rng() * H;
    ctx.beginPath();
    ctx.arc(x, y, 1.5 + rng() * 4.5, 0, TAU);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

// =============================================================================
// 2. CUSTOM GLSL — ABYSS WATER COLUMN
// =============================================================================
function createAbyssDome() {
  const geo = new THREE.SphereGeometry(420, 40, 28);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uGlow: { value: 0.0 },
      uDeep: { value: new THREE.Color('#000102') },
      uMid: { value: new THREE.Color('#031f2c') },
      uShaft: { value: new THREE.Color('#1fa8c4') },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec3 vDir;
      uniform float uTime;
      uniform float uGlow;
      uniform vec3 uDeep;
      uniform vec3 uMid;
      uniform vec3 uShaft;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float up = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uDeep, uMid, pow(up, 1.4));

        // Faint photic surface far above the Burgess shelf (508 MYA sunlight, 40 m down)
        float surf = smoothstep(0.80, 1.0, up);
        col += uShaft * surf * (0.020 + 0.010 * sin(uTime * 0.6));

        // Drifting silt clouds + vertical god-ray filament noise
        float n = fbm(vec2(atan(d.z, d.x) * 2.4, d.y * 3.2 - uTime * 0.035));
        float rays = pow(max(0.0, fbm(vec2(atan(d.z, d.x) * 9.0, d.y * 1.2 - uTime * 0.02))), 2.0);
        col += uShaft * rays * 0.020 * smoothstep(0.10, 1.0, up);
        col *= 0.86 + 0.24 * n;

        // Crushing horizon darkness for megalophobic depth
        col *= 1.0 - 0.72 * smoothstep(0.46, 0.02, up);
        col += uShaft * uGlow * 0.010;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

function createCausticShafts() {
  const group = new THREE.Group();
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#63e6ff') },
      uStrength: { value: 0.10 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec2 vUv;
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uStrength;
      float noise(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      void main() {
        float lateral = smoothstep(0.0, 0.34, vUv.x) * smoothstep(1.0, 0.66, vUv.x);
        float depthFade = pow(clamp(vUv.y, 0.0, 1.0), 1.6);
        float flicker = 0.62 + 0.38 * sin(uTime * 0.9 + vUv.y * 5.0 + vUv.x * 8.0);
        float micro = 0.75 + 0.25 * noise(vec2(vUv.x * 26.0, vUv.y * 9.0 - uTime * 0.6));
        float a = lateral * depthFade * flicker * micro * uStrength;
        gl_FragColor = vec4(uColor * a * 1.6, a);
      }
    `,
  });

  for (let i = 0; i < 7; i++) {
    const w = 12 + (i % 3) * 9;
    const h = 120 + (i % 4) * 26;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 1, 24), mat);
    const ang = (i / 7) * TAU + 0.4;
    plane.position.set(Math.cos(ang) * (26 + i * 5), h * 0.42, Math.sin(ang) * (24 + i * 6) - 18);
    plane.rotation.y = ang;
    plane.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.10;
    plane.renderOrder = 20;
    plane.frustumCulled = false;
    group.add(plane);
  }
  group.userData.material = mat;
  return group;
}

// =============================================================================
// 3. CREATURE BUILDERS
// =============================================================================
function makeFinGeometry(len = 1.0, wid = 0.46, curve = 0.30) {
  const geo = new THREE.PlaneGeometry(1, 1, 10, 6);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i) - 0.5;
    const taper = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.62)), 0.55) * 0.92 + 0.08;
    pos.setX(i, (u - 0.18) * len);
    pos.setY(i, v * wid * taper);
    pos.setZ(i, -Math.pow(u, 1.8) * curve * len - Math.abs(v) * 0.045);
  }
  geo.computeVertexNormals();
  geo.translate(len * 0.18, 0, 0);
  return geo;
}

/** Hexagonal compound-eye shader — 24,000 ommatidia, wet specular, bioluminescent scan. */
function makeCompoundEyeMaterial(colorA = '#0b3b3a', colorB = '#7dffd1') {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpen: { value: 0.0 },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
      uScan: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vLocal;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vLocal = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vLocal;
      varying vec2 vUv;
      uniform float uTime;
      uniform float uOpen;
      uniform float uScan;
      uniform vec3 uColorA;
      uniform vec3 uColorB;

      // Uniform hexagonal ommatidia lattice via triplanar projection (no pole stretching)
      float hexDist(vec2 p) {
        p = abs(p);
        return max(dot(p, normalize(vec2(1.0, 1.7320508))), p.x);
      }
      vec4 hexCoords(vec2 uv) {
        vec2 r = vec2(1.0, 1.7320508);
        vec2 h = r * 0.5;
        vec2 a = mod(uv, r) - h;
        vec2 b = mod(uv - h, r) - h;
        vec2 gv = dot(a, a) < dot(b, b) ? a : b;
        vec2 id = uv - gv;
        return vec4(gv, id);
      }

      void main() {
        vec3 n = normalize(vN);
        vec3 v = normalize(vV);
        vec3 lp = normalize(vLocal);
        float fres = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.6);

        vec3 aw = pow(abs(lp), vec3(5.0));
        aw /= max(1e-4, aw.x + aw.y + aw.z);

        vec4 hA = hexCoords(lp.yz * 56.0);
        vec4 hB = hexCoords(lp.zx * 56.0);
        vec4 hC = hexCoords(lp.xy * 56.0);
        float d = hexDist(hA.xy) * aw.x + hexDist(hB.xy) * aw.y + hexDist(hC.xy) * aw.z;
        vec2 hid = hA.zw * aw.x + hB.zw * aw.y + hC.zw * aw.z;

        float facet = smoothstep(0.50, 0.16, d);
        float edge = smoothstep(0.16, 0.50, d);
        float fid = fract(sin(dot(floor(hid * 4.0), vec2(12.9898, 78.233))) * 43758.5453);
        float sparkle = pow(fid, 9.0) * (0.4 + 0.6 * sin(uTime * 1.9 + fid * 54.0));
        float scan = exp(-pow((fract(uTime * 0.18) - 0.5) * 6.0, 2.0)) * 0.5;

        vec3 col = mix(uColorA * 0.50, uColorA * 3.4, facet);
        col += uColorB * (edge * 0.26 + facet * 0.10) * (0.55 + 0.85 * fid);
        col += uColorB * sparkle * 0.26;
        col += uColorB * scan * 0.34;
        col += vec3(0.45, 0.72, 0.74) * fres * (0.16 + uOpen * 0.30);

        // Wet corneal dome highlight
        float dome = pow(clamp(dot(n, normalize(v + vec3(0.3, 0.5, 0.2))), 0.0, 1.0), 44.0);
        col += vec3(0.75, 0.95, 0.92) * dome * 0.34;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function buildAnomalocaris() {
  const root = new THREE.Group();
  const chitinMap = buildChitinTexture(3301);
  chitinMap.repeat.set(2, 2);

  const shellMat = makeImaxMaterial({
    color: '#4d2410',
    emissive: '#0d0401',
    specular: '#ffc98a',
    specPower: 0.66,
    map: chitinMap,
    mapRepeat: [2, 2],
    rimTint: [0.42, 0.84, 1.0],
    rimStrength: 0.58,
    translucent: 0.10,
    bandFreq: 11.0,
    poreScale: 5.2,
    glowAmt: 0.28,
    receiveShadow: false,
  });
  const flapMat = makeImaxMaterial({
    color: '#66300f',
    emissive: '#120602',
    specular: '#ffdcac',
    specPower: 0.48,
    map: chitinMap,
    mapRepeat: [3, 3],
    rimTint: [0.36, 0.88, 1.0],
    rimStrength: 0.90,
    translucent: 0.52,
    bandFreq: 6.0,
    poreScale: 4.0,
    side: THREE.DoubleSide,
    glowAmt: 0.38,
    side: THREE.DoubleSide,
    receiveShadow: false,
  });
  const limbMat = makeImaxMaterial({
    color: '#70350f',
    emissive: '#150703',
    specular: '#ffe8c2',
    specPower: 0.78,
    rimTint: [0.44, 0.88, 1.0],
    rimStrength: 0.66,
    translucent: 0.10,
    bandFreq: 16.0,
    poreScale: 7.0,
    glowAmt: 0.26,
    receiveShadow: false,
  });
  const eyeMat = makeCompoundEyeMaterial('#020b0b', '#25857a');

  const body = new THREE.Group();
  root.add(body);

  // ---- Trunk: 13 articulated segments tapering to the tail ----
  const segments = [];
  for (let i = 0; i < 13; i++) {
    const u = i / 12;
    const r = lerp(0.66, 0.16, Math.pow(u, 0.85));
    const h = lerp(0.60, 0.20, u);
    const seg = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 14), shellMat);
    seg.scale.set(r * 1.28, h, lerp(0.34, 0.24, u));
    seg.position.set(0, 0, -i * 0.38);
    seg.userData.baseY = 0;
    body.add(seg);
    segments.push(seg);

    // Dorsal keel plate
    const keel = new THREE.Mesh(new THREE.ConeGeometry(r * 0.30, h * 0.9, 8, 1, true), shellMat);
    keel.position.set(0, h * 0.82, -i * 0.38);
    keel.rotation.x = Math.PI * 0.5;
    body.add(keel);
  }

  // ---- 13 pairs of lateral swimming flaps ----
  const flapGeo = makeFinGeometry(1.28, 0.52, 0.42);
  const flaps = [];
  for (let i = 0; i < 13; i++) {
    const u = i / 12;
    const scale = lerp(1.15, 0.42, Math.pow(u, 0.8));
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * lerp(0.68, 0.20, u), -0.04, -i * 0.38);
      pivot.scale.set(side * scale, scale, scale);
      pivot.rotation.z = side > 0 ? -0.34 : 0.34;
      const flap = new THREE.Mesh(flapGeo, flapMat);
      flap.rotation.x = 0.06;
      pivot.add(flap);
      body.add(pivot);
      flaps.push({ pivot, side, phase: i * 0.46, baseZ: pivot.rotation.z });
    }
  }

  // ---- Cephalic shield ----
  const head = new THREE.Group();
  head.position.set(0, 0.02, 0.34);
  body.add(head);

  const shield = new THREE.Mesh(new THREE.SphereGeometry(1, 30, 20), shellMat);
  shield.scale.set(0.78, 0.40, 0.60);
  shield.position.set(0, 0.05, 0.10);
  shield.rotation.x = -0.06;
  head.add(shield);

  // Lateral carapace flanges (horseshoe shield rim, not a flat disc)
  for (const side of [-1, 1]) {
    const flangeGeo = new THREE.SphereGeometry(1, 20, 14, 0, Math.PI * 1.05, 0, Math.PI * 0.62);
    const flange = new THREE.Mesh(flangeGeo, shellMat);
    flange.scale.set(0.30, 0.20, 0.52);
    flange.position.set(side * 0.62, -0.03, 0.22);
    flange.rotation.z = side * 0.42;
    flange.rotation.y = side * 0.18;
    head.add(flange);
  }

  // Sclerite brow ridge over each eye stalk
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 7), shellMat);
    brow.position.set(side * 0.46, 0.30, 0.28);
    brow.rotation.z = side * 0.9;
    brow.rotation.x = -0.5;
    head.add(brow);
  }

  // ---- Stalked compound eyes (24,000 lenses) ----
  const eyes = [];
  for (const side of [-1, 1]) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.13, 0.42, 10), limbMat);
    stalk.position.set(side * 0.52, 0.24, 0.40);
    stalk.rotation.z = side * 0.55;
    stalk.rotation.x = -0.42;
    head.add(stalk);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.26, 32, 22), eyeMat);
    eye.position.set(side * 0.74, 0.44, 0.52);
    head.add(eye);
    eyes.push(eye);
  }

  // ---- Raptorial frontal appendages: 7 podomeres each, curling spines ----
  const arms = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.36, -0.04, 0.72);
    head.add(arm);
    const podomere = [];
    let parent = arm;
    for (let k = 0; k < 7; k++) {
      const g = new THREE.Group();
      const len = lerp(0.34, 0.20, k / 6);
      if (k > 0) g.position.set(0, 0, len * 0.94);
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(lerp(0.115, 0.062, k / 6), lerp(0.135, 0.075, k / 6), len, 10), limbMat);
      shell.rotation.x = Math.PI * 0.5;
      shell.position.z = len * 0.5;
      g.add(shell);
      // Ventral spines on each podomere
      for (let s = 0; s < 3; s++) {
        const spine = new THREE.Mesh(new THREE.ConeGeometry(0.026, lerp(0.22, 0.12, k / 6), 6), limbMat);
        spine.position.set(0, -lerp(0.12, 0.07, k / 6), len * (0.22 + s * 0.3));
        spine.rotation.x = Math.PI * 0.92;
        g.add(spine);
      }
      parent.add(g);
      podomere.push(g);
      parent = g;
    }
    arms.push({ group: arm, podomere, side });
  }

  // ---- Peytoia oral cone: 32 razor plates arranged as a living camera shutter ----
  const oralRoot = new THREE.Group();
  oralRoot.position.set(0, -0.26, 0.40);
  oralRoot.rotation.x = 0.16;
  head.add(oralRoot);

  const oralMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpen: { value: 0.0 },
      uRim: { value: new THREE.Color('#c9591a') },
      uDeep: { value: new THREE.Color('#120407') },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      uniform float uTime;
      uniform float uOpen;
      uniform vec3 uRim;
      uniform vec3 uDeep;
      void main() {
        float tip = smoothstep(0.0, 0.85, vUv.y);
        vec3 col = mix(uDeep * 1.4, uDeep * 2.6 + uRim * 0.10, tip);
        float rim = pow(1.0 - clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0), 1.9);
        col += uRim * rim * (0.26 + uOpen * 0.34);
        col += uRim * tip * tip * 0.15 * (0.7 + 0.3 * sin(uTime * 2.6 + vUv.y * 11.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  // Radial gullet funnel (dark chitin throat)
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.14, 0.52, 28, 1, true), oralMat);
  funnel.rotation.x = Math.PI * 0.5;
  funnel.position.z = -0.20;
  oralRoot.add(funnel);

  // Outer sclerite ring
  const ringMat = makeImaxMaterial({
    color: '#4a1c08',
    emissive: '#1a0401',
    specular: '#ffb877',
    specPower: 0.7,
    rimTint: [1.0, 0.52, 0.2],
    rimStrength: 0.55,
    receiveShadow: false,
  });
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.50, 0.045, 8, 40), ringMat);
  oralRoot.add(outerRing);

  // 32 aperture blades pointing inward, tips meeting at the optical axis
  const bladeGeo = new THREE.BoxGeometry(0.052, 0.46, 0.016);
  bladeGeo.translate(0, 0.23, 0);
  const plates = [];
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * TAU;
    const holder = new THREE.Group();
    const blade = new THREE.Mesh(bladeGeo, oralMat);
    holder.add(blade);
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.10, 4), oralMat);
    tooth.position.set(0, 0.47, 0);
    holder.add(tooth);
    oralRoot.add(holder);
    plates.push({ holder, a });
  }

  // Throat depth plate so the mouth never looks hollow/washed out
  const throat = new THREE.Mesh(
    new THREE.CircleGeometry(0.30, 28),
    new THREE.MeshBasicMaterial({ color: 0x090102, side: THREE.DoubleSide })
  );
  throat.position.z = -0.34;
  oralRoot.add(throat);

  // ---- Tail fan ----
  const tail = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(makeFinGeometry(0.86, 0.34, 0.20), flapMat);
    blade.position.set(0, 0, -4.9);
    blade.rotation.z = (i - 1) * 0.30;
    blade.rotation.y = Math.PI * 0.5 + (i - 1) * 0.20;
    tail.add(blade);
  }
  body.add(tail);

  root.userData = { segments, flaps, eyes, arms, plates, oralRoot, shellMat, flapMat, eyeMat, oralMat, head, body, tail };
  return root;
}

/** small helper to keep cone height expressions readable */
function devil(v) {
  return v;
}

function buildTrilobites() {
  const group = new THREE.Group();
  const bodyGeo = new THREE.SphereGeometry(1, 18, 12);
  const mat = makeImaxMaterial({
    color: '#443618',
    emissive: '#040301',
    specular: '#e8d49a',
    specPower: 0.52,
    rimTint: [0.40, 0.76, 1.0],
    rimStrength: 0.24,
    translucent: 0.06,
    receiveShadow: false,
  });
  const rng = mulberry32(9911);
  const items = [];
  for (let i = 0; i < 14; i++) {
    const t = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, mat);
    body.scale.set(0.34, 0.16, 0.62);
    t.add(body);
    // Cephalon + pygidium lobes
    const ceph = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), mat);
    ceph.scale.set(1, 0.5, 0.62);
    ceph.position.z = -0.44;
    t.add(ceph);
    // Axial ridges
    for (let r = 0; r < 6; r++) {
      const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.05, 12, 1, true), mat);
      rib.rotation.x = Math.PI * 0.5;
      rib.position.set(0, 0.04, -0.24 + r * 0.15);
      rib.scale.set(1, 1, 0.6);
      t.add(rib);
    }
    const ang = rng() * TAU;
    const rad = 3.2 + rng() * 15;
    t.position.set(Math.cos(ang) * rad, 0.16, Math.sin(ang) * rad - 6);
    t.rotation.y = rng() * TAU;
    t.scale.setScalar(0.8 + rng() * 0.9);
    group.add(t);
    items.push(t);
  }
  return { group, items };
}

function buildOpabinia() {
  const root = new THREE.Group();
  const mat = makeImaxMaterial({
    color: '#241016',
    emissive: '#0a0503',
    specular: '#d8b6ac',
    specPower: 0.30,
    specAmt: 0.22,
    rimTint: [0.44, 0.90, 1.0],
    rimStrength: 0.34,
    translucent: 0.08,
    bandFreq: 12.0,
    poreScale: 6.0,
    glowAmt: 0.16,
    receiveShadow: false,
  });
  const segments = [];
  for (let i = 0; i < 10; i++) {
    const u = i / 9;
    const r = lerp(0.26, 0.09, u) * (1 - 0.18 * Math.abs(Math.sin(i * 0.5)));
    const seg = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), mat);
    seg.scale.set(r, r * 0.92, 0.18);
    seg.position.set(0, 0, -i * 0.21);
    root.add(seg);
    segments.push(seg);
  }
  // Proboscis: flexible trunk with terminal claw
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.02, 0.14),
    new THREE.Vector3(0.05, 0.15, 0.58),
    new THREE.Vector3(0.02, 0.10, 1.05),
    new THREE.Vector3(-0.05, 0.02, 1.48),
    new THREE.Vector3(0.0, 0.20, 1.80),
  ]);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.055, 8, false), mat);
  root.add(trunk);
  const clawMat = makeImaxMaterial({
    color: '#3a352a',
    emissive: '#080705',
    specular: '#c9bfa4',
    specPower: 0.45,
    specAmt: 0.18,
    rimTint: [0.46, 0.88, 1.0],
    rimStrength: 0.24,
    receiveShadow: false,
  });
  for (let i = 0; i < 5; i++) {
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.20, 5), clawMat);
    claw.position.set(Math.cos(i * 1.25) * 0.055, 0.26, 1.86 + Math.sin(i * 1.25) * 0.05);
    claw.rotation.x = -0.7 + Math.sin(i) * 0.2;
    claw.rotation.z = Math.cos(i * 1.25) * 0.4;
    root.add(claw);
  }
  // Five eyes on short stalks
  const eyeMat = makeCompoundEyeMaterial('#0a1410', '#3d8f63');
  const eyes = [];
  for (let i = 0; i < 5; i++) {
    const a = -2.0 + i * 0.42;
    const base = new THREE.Vector3(0, 0.14, 0.12);
    const tipPos = new THREE.Vector3(Math.cos(a) * 0.26, 0.46 + Math.sin(i * 1.7) * 0.08, 0.16 + Math.sin(a) * 0.20);
    const stalk = new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(base, tipPos), 6, 0.020, 6, false), mat);
    root.add(stalk);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 10), eyeMat);
    eye.position.copy(tipPos);
    root.add(eye);
    eyes.push(eye);
  }
  root.userData = { segments, eyes, mat };
  return root;
}

function buildHallucigenia() {
  const root = new THREE.Group();
  const bodyMat = makeImaxMaterial({
    color: '#4a4130',
    emissive: '#050402',
    specular: '#efe4c4',
    specPower: 0.34,
    rimTint: [0.44, 0.86, 1.0],
    rimStrength: 0.62,
    translucent: 0.06,
    receiveShadow: false,
  });
  const spineMat = makeImaxMaterial({
    color: '#4e4636',
    emissive: '#0a0805',
    specular: '#c8bda2',
    specPower: 0.45,
    specAmt: 0.30,
    rimTint: [0.46, 0.88, 1.0],
    rimStrength: 0.34,
    bandFreq: 9.0,
    poreScale: 6.0,
    glowAmt: 0.12,
    receiveShadow: false,
  });

  const seg = [];
  for (let i = 0; i < 10; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), bodyMat);
    const r = 0.10 + Math.sin((i / 9) * Math.PI) * 0.06;
    s.scale.set(r, r, 0.16);
    s.position.set(0, 0, -i * 0.17);
    root.add(s);
    seg.push(s);
  }
  const legs = [];
  const spines = [];
  for (let i = 0; i < 8; i++) {
    const z = -0.12 - i * 0.16;
    const sag = Math.sin((i / 7) * Math.PI);
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.008, 0.26 + sag * 0.10, 5), bodyMat);
      leg.position.set(side * (0.09 + sag * 0.05), -0.13 - sag * 0.03, z);
      leg.rotation.z = side * (1.0 + sag * 0.24);
      leg.rotation.x = Math.sin(i) * 0.2;
      root.add(leg);
      legs.push({ mesh: leg, side, i });

      const spine = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.30 + sag * 0.20, 5), spineMat);
      spine.position.set(side * (0.06 + sag * 0.04), 0.16 + sag * 0.09, z);
      spine.rotation.z = side * (0.34 + sag * 0.3);
      spine.rotation.x = -0.12;
      root.add(spine);
      spines.push({ mesh: spine, side, i });
    }
  }
  root.userData = { seg, legs, spines };
  return root;
}

// =============================================================================
// 4. ENVIRONMENT RIGS
// =============================================================================
function buildSeafloor(textures) {
  const group = new THREE.Group();

  const geo = new THREE.PlaneGeometry(260, 260, 128, 128);
  const pos = geo.attributes.position;
  const rng = mulberry32(2024);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const n =
      Math.sin(x * 0.16) * Math.cos(y * 0.13) * 0.5 +
      Math.sin(x * 0.42 + 1.7) * Math.cos(y * 0.37) * 0.22 +
      (rng() - 0.5) * 0.16;
    pos.setZ(i, n * 1.15);
  }
  geo.computeVertexNormals();

  const mat = makeImaxMaterial({
    color: '#2f3c3f',
    emissive: '#000000',
    specular: '#7fb3bb',
    specPower: 0.22,
    map: textures.map,
    normalMap: textures.normalMap,
    normalScale: 0.9,
    mapRepeat: [26, 26],
    rimTint: [0.30, 0.62, 0.78],
    rimStrength: 0.16,
    translucent: 0.02,
    strata: 0.55,
    bandFreq: 4.0,
    poreScale: 2.0,
    detail: 1.25,
    fogDensity: 0.017,
    glowAmt: 0.16,
    receiveShadow: false,
  });
  mat.uniforms.uMap.value.repeat.set(26, 26);
  mat.uniforms.uMap.value.needsUpdate = true;

  const floor = new THREE.Mesh(geo, mat);
  floor.rotation.x = -Math.PI * 0.5;
  floor.position.y = -0.35;
  group.add(floor);

  // Silt haze plane just above the floor (additive depth cue)
  const hazeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color('#1d5b66') } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      precision highp float;
      varying vec2 vUv;
      uniform float uTime;
      uniform vec3 uColor;
      void main() {
        vec2 p = vUv * 8.0 + vec2(uTime * 0.05, uTime * 0.03);
        float n = sin(p.x * 1.7 + sin(p.y * 1.3)) * 0.5 + 0.5;
        float a = smoothstep(0.0, 0.40, 1.0 - vUv.y) * (0.020 + n * 0.020);
        gl_FragColor = vec4(uColor * a * 1.4, a);
      }
    `,
  });
  const haze = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), hazeMat);
  haze.rotation.x = -Math.PI * 0.5;
  haze.position.y = 0.6;
  haze.renderOrder = 18;
  group.add(haze);

  return { group, floor, hazeMat };
}

function buildRocks() {
  const group = new THREE.Group();
  const rng = mulberry32(5521);
  const rockMat = makeImaxMaterial({
    color: '#232f33',
    emissive: '#000000',
    specular: '#8fb6bd',
    specPower: 0.20,
    rimTint: [0.30, 0.62, 0.82],
    rimStrength: 0.20,
    translucent: 0.02,
    strata: 0.85,
    bandFreq: 3.4,
    poreScale: 1.7,
    fogDensity: 0.030,
    glowAmt: 0.10,
    receiveShadow: false,
  });

  for (let v = 0; v < 3; v++) {
    const geo = new THREE.IcosahedronGeometry(1, 3);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const n =
        1 +
        0.20 * Math.sin(x * 3.1 + v) * Math.cos(z * 2.7) +
        0.14 * Math.sin(y * 4.4 + v * 2.0) +
        0.08 * Math.sin(x * 9.0 + z * 7.0);
      p.setXYZ(i, x * n, y * n * 0.72, z * n);
    }
    geo.computeVertexNormals();
    const inst = new THREE.InstancedMesh(geo, rockMat, 18);
    inst.frustumCulled = false;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    const pp = new THREE.Vector3();
    for (let i = 0; i < 18; i++) {
      const ang = rng() * TAU;
      const rad = 8 + rng() * 52;
      const s = 0.6 + rng() * 4.6;
      pp.set(Math.cos(ang) * rad, -0.2 + s * 0.16, Math.sin(ang) * rad - 12);
      q.setFromEuler(new THREE.Euler(rng() * 0.4, rng() * TAU, rng() * 0.4));
      sc.set(s, s * (0.6 + rng() * 0.8), s * (0.8 + rng() * 0.5));
      m.compose(pp, q, sc);
      inst.setMatrixAt(i, m);
    }
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  }

  // Alien monolith spires (megalophobic scale)
  const spireMat = makeImaxMaterial({
    color: '#1b262b',
    emissive: '#000000',
    specular: '#79a9b4',
    specPower: 0.26,
    rimTint: [0.26, 0.58, 0.86],
    rimStrength: 0.34,
    strata: 0.9,
    bandFreq: 2.6,
    poreScale: 1.3,
    fogDensity: 0.034,
    glowAmt: 0.06,
    receiveShadow: false,
  });
  for (let i = 0; i < 9; i++) {
    const h = 14 + rng() * 40;
    const geo = new THREE.CylinderGeometry(0.5 + rng() * 1.6, 2.4 + rng() * 3.4, h, 7, 5);
    const p2 = geo.attributes.position;
    for (let k = 0; k < p2.count; k++) {
      const nx = p2.getX(k) + Math.sin(p2.getY(k) * 0.7 + i) * 0.5;
      const nz = p2.getZ(k) + Math.cos(p2.getY(k) * 0.6 + i * 2.0) * 0.5;
      p2.setX(k, nx);
      p2.setZ(k, nz);
    }
    geo.computeVertexNormals();
    const spire = new THREE.Mesh(geo, spireMat);
    const ang = rng() * TAU;
    const rad = 26 + rng() * 44;
    spire.position.set(Math.cos(ang) * rad, h * 0.42, Math.sin(ang) * rad - 26);
    spire.rotation.y = rng() * TAU;
    group.add(spire);
  }

  return group;
}

function buildVents() {
  const group = new THREE.Group();
  const rng = mulberry32(7301);
  const rockMat = makeImaxMaterial({
    color: '#15100d',
    emissive: '#050201',
    specular: '#ff9a52',
    specPower: 0.42,
    rimTint: [1.0, 0.42, 0.12],
    rimStrength: 0.50,
    translucent: 0.03,
    strata: 0.8,
    bandFreq: 7.0,
    poreScale: 3.2,
    fogDensity: 0.026,
    glowAmt: 0.30,
    receiveShadow: false,
  });

  const ventSpots = [
    [-17, -20, 1.55],
    [9, -26, 1.30],
    [23, -15, 1.05],
    [-6, -33, 1.20],
  ];
  const ventGroups = [];
  for (let v = 0; v < ventSpots.length; v++) {
    const [x, z, s] = ventSpots[v];
    const vg = new THREE.Group();
    vg.position.set(x, 0, z);
    vg.scale.setScalar(s);
    group.add(vg);

    const profile = [];
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      const jag = Math.sin(u * 13 + v * 2.1) * 0.09 + Math.sin(u * 27 + v) * 0.045;
      profile.push(new THREE.Vector2(lerp(0.52, 0.15, Math.pow(u, 0.6)) + jag, u * 4.8));
    }
    const chimney = new THREE.Mesh(new THREE.LatheGeometry(profile, 16), rockMat);
    vg.add(chimney);
    // Satellite chimneys around the main spire
    for (let k = 0; k < 3; k++) {
      const a = rng() * TAU;
      const hh = 2.0 + rng() * 2.4;
      const sub = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.30, hh, 7, 3), rockMat);
      sub.position.set(Math.cos(a) * (0.55 + rng() * 0.5), hh * 0.5, Math.sin(a) * (0.55 + rng() * 0.5));
      sub.rotation.z = (rng() - 0.5) * 0.4;
      vg.add(sub);
    }

    // Sulfur crust lip
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.055, 8, 18), rockMat);
    lip.rotation.x = Math.PI * 0.5;
    lip.position.y = 4.72;
    vg.add(lip);

    // Mineral plume particles
    const COUNT = 150;
    const positions = new Float32Array(COUNT * 3);
    const seedArr = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      const a = rng() * TAU;
      const r = rng() * 0.34;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = 4.6 + rng() * 0.4;
      positions[i * 3 + 2] = Math.sin(a) * r;
      seedArr[i] = rng();
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    pg.setAttribute('aSeed', new THREE.BufferAttribute(seedArr, 1));
    const pm = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uSprite: { value: buildGlowSprite('rgba(255,210,150,1)') },
        uRise: { value: 7.0 },
        uColor: { value: new THREE.Color('#ff7a2a') },
        uSize: { value: 46.0 },
        uOpacity: { value: 1.0 },
      },
      vertexShader: `
        attribute float aSeed;
        uniform float uTime;
        uniform float uRise;
        uniform float uSize;
        varying float vFade;
        varying float vHeat;
        void main() {
          vec3 p = position;
          float life = fract(uTime * 0.16 + aSeed);
          p.y += life * uRise;
          p.x += sin(life * 6.0 + aSeed * 21.0) * life * 1.05;
          p.z += cos(life * 5.0 + aSeed * 13.0) * life * 0.95;
          vFade = (1.0 - life) * smoothstep(0.0, 0.10, life);
          vHeat = 1.0 - life;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = uSize * (0.4 + life * 1.5) / max(0.5, -mv.z);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform sampler2D uSprite;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vFade;
        varying float vHeat;
        void main() {
          vec4 s = texture2D(uSprite, gl_PointCoord);
          float a = s.a * vFade * uOpacity;
          vec3 col = mix(uColor, vec3(0.10, 0.06, 0.05), 1.0 - vHeat);
          gl_FragColor = vec4(col * a * 1.5, a);
        }
      `,
    });
    const plume = new THREE.Points(pg, pm);
    plume.frustumCulled = false;
    plume.renderOrder = 21;
    vg.add(plume);

    // Vent glow light-shaft glow card
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 13, 1, 1),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uColor: { value: new THREE.Color('#ff8434') }, uTime: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          precision highp float;
          varying vec2 vUv;
          uniform vec3 uColor;
          uniform float uTime;
          void main() {
            float radial = pow(1.0 - abs(vUv.x - 0.5) * 2.0, 2.2);
            float up = pow(clamp(vUv.y, 0.0, 1.0), 1.5);
            float flick = 0.72 + 0.28 * sin(uTime * 3.1 + vUv.y * 8.0);
            float a = radial * up * flick * 0.20;
            gl_FragColor = vec4(uColor * a, a);
          }
        `,
      })
    );
    glow.position.y = 7.0;
    glow.scale.setScalar(1.0);
    glow.renderOrder = 19;
    vg.add(glow);

    ventGroups.push({ group: vg, plumeMat: pm, glowMat: glow.material });
  }
  return { group, ventGroups };
}

/** Physical volumetric light shafts descending from the photic zone (additive cone beams). */
function buildGodRayBeams() {
  const group = new THREE.Group();
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#4fc4de') },
      uStrength: { value: 0.85 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uStrength;
      float h21(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float n21(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x),
                   mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      void main() {
        float down = pow(clamp(vUv.y, 0.0, 1.0), 1.6);
        float streak = n21(vec2(vUv.x * 9.0, vUv.y * 3.0 - uTime * 0.05));
        streak = smoothstep(0.25, 0.95, streak);
        float facing = clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0);
        float capFade = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.86, 1.0, vUv.y));
        float a = down * (0.15 + streak * 0.85) * (facing * facing * 0.9) * capFade * uStrength;
        gl_FragColor = vec4(uColor * a * 1.2, a);
      }
    `,
  });

  const beams = [
    { x: -9.5, z: -26, r: 8.0, h: 60, tilt: 0.10 },
    { x: 1.5, z: -31, r: 10.0, h: 66, tilt: -0.06 },
    { x: 11.5, z: -27, r: 6.5, h: 54, tilt: 0.16 },
    { x: -17.5, z: -14, r: 6.5, h: 56, tilt: -0.14 },
    { x: 20.0, z: -36, r: 8.5, h: 60, tilt: 0.05 },
  ];
  for (let i = 0; i < beams.length; i++) {
    const b = beams[i];
    const cone = new THREE.Mesh(new THREE.ConeGeometry(b.r, b.h, 26, 1, true), mat);
    cone.position.set(b.x, b.h * 0.5 - 3.0, b.z);
    cone.rotation.z = b.tilt;
    cone.rotation.x = b.tilt * 0.5;
    cone.renderOrder = 19;
    cone.frustumCulled = false;
    group.add(cone);
  }
  group.userData.material = mat;
  return group;
}

/** Soft radial glow card used as a backlight pool behind the fauna. */
function buildBackGlow() {
  const tex = buildGlowSprite('rgba(120,225,246,1)');
  const mat = new THREE.SpriteMaterial({
    map: tex,
    color: new THREE.Color('#2b93ad'),
    transparent: true,
    opacity: 0.26,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(44, 34, 1);
  sprite.position.set(0.5, 5.0, -26.0);
  sprite.renderOrder = 17;
  return sprite;
}

/** Distant shoals of tiny Cambrian swimmers (instanced, cheap) for parallax life. */
function buildShoal(count = 90) {
  const rng = mulberry32(6602);
  const geo = new THREE.SphereGeometry(0.5, 8, 6);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x8fe8ff,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const inst = new THREE.InstancedMesh(geo, mat, count);
  inst.frustumCulled = false;
  inst.renderOrder = 22;
  const data = [];
  for (let i = 0; i < count; i++) {
    data.push({
      cx: (rng() - 0.5) * 44,
      cy: 2.5 + rng() * 12,
      cz: -10 - rng() * 34,
      r: 1.0 + rng() * 4.0,
      sp: 0.15 + rng() * 0.35,
      ph: rng() * TAU,
      s: 0.05 + rng() * 0.10,
    });
  }
  inst.userData = { data, mat };
  return inst;
}

function buildMarineSnow(count = 1500) {
  const rng = mulberry32(1777);
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (rng() - 0.5) * 130;
    positions[i * 3 + 1] = rng() * 48;
    positions[i * 3 + 2] = (rng() - 0.5) * 130 - 12;
    seeds[i] = rng();
    sizes[i] = 0.6 + rng() * 2.6;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uSprite: { value: buildGlowSprite('rgba(206,246,255,1)') },
      uColor: { value: new THREE.Color('#7fc9e4') },
      uOpacity: { value: 0.30 },
      uPixelRatio: { value: 1 },
    },
    vertexShader: `
      attribute float aSeed;
      attribute float aSize;
      uniform float uTime;
      varying float vA;
      void main() {
        vec3 p = position;
        float drift = uTime * (0.16 + aSeed * 0.22);
        p.y = mod(p.y - drift, 48.0);
        p.x += sin(uTime * 0.34 + aSeed * 31.0) * 1.15;
        p.z += cos(uTime * 0.29 + aSeed * 17.0) * 1.15;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * 9.0 / max(0.6, -mv.z);
        vA = smoothstep(0.0, 3.0, p.y) * smoothstep(48.0, 40.0, p.y) * (0.45 + aSeed * 0.55);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform sampler2D uSprite;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vA;
      void main() {
        float s = texture2D(uSprite, gl_PointCoord).a;
        float a = s * vA * uOpacity;
        if (a < 0.008) discard;
        gl_FragColor = vec4(uColor * a, a);
      }
    `,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 23;
  return { points, mat };
}

function buildBurialSystem() {
  const rng = mulberry32(8801);
  const COUNT = 900;
  const positions = new Float32Array(COUNT * 3);
  const seeds = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    const a = rng() * TAU;
    const r = Math.sqrt(rng()) * 22;
    positions[i * 3] = Math.cos(a) * r;
    positions[i * 3 + 1] = rng() * 26;
    positions[i * 3 + 2] = Math.sin(a) * r;
    seeds[i] = rng();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uSprite: { value: buildGlowSprite('rgba(180,170,150,1)') },
      uColor: { value: new THREE.Color('#b9ab8e') },
    },
    vertexShader: `
      attribute float aSeed;
      uniform float uProgress;
      varying float vA;
      void main() {
        vec3 p = position;
        float fall = 1.0 - uProgress;
        p.y = p.y * fall * 1.4 + 0.1;
        p.x += sin(aSeed * 24.0 + uProgress * 5.0) * 1.2;
        vA = smoothstep(0.0, 0.12, uProgress) * (1.0 - smoothstep(0.72, 1.0, uProgress)) * (0.30 + aSeed * 0.7);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (16.0 + aSeed * 26.0) / max(0.6, -mv.z);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform sampler2D uSprite;
      uniform vec3 uColor;
      varying float vA;
      void main() {
        float s = texture2D(uSprite, gl_PointCoord).a;
        float a = s * vA * 0.55;
        if (a < 0.006) discard;
        gl_FragColor = vec4(uColor * a, a);
      }
    `,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 24;
  return { points, mat };
}

function buildFossilSlab() {
  const tex = buildFossilSlabTexture(6112);
  const group = new THREE.Group();

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTex: { value: tex },
      uReveal: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec2 vUv;
      uniform sampler2D uTex;
      uniform float uReveal;
      uniform float uTime;
      void main() {
        vec3 t = texture2D(uTex, vUv).rgb;
        vec2 d = vUv - 0.5;
        float pool = smoothstep(0.62, 0.05, length(d));
        float shimmer = 0.90 + 0.10 * sin(uTime * 0.8 + vUv.y * 12.0);
        vec3 col = t * (0.85 + pool * 1.45) * shimmer;
        col += vec3(0.015, 0.055, 0.070) * (1.0 - pool) * 0.5;
        col *= uReveal;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const slab = new THREE.Mesh(new THREE.PlaneGeometry(30, 42), mat);
  slab.rotation.x = -Math.PI * 0.5;
  slab.position.y = 1.55;
  group.add(slab);

  // Slate side-wall blocks for depth so the slab reads as a lifted plate
  const edgeMat = makeImaxMaterial({
    color: '#0d1113',
    emissive: '#000000',
    specular: '#8fb6bd',
    specPower: 0.4,
    rimTint: [0.4, 0.7, 0.9],
    rimStrength: 0.3,
    receiveShadow: false,
  });
  for (let i = 0; i < 8; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(2.4 + (i % 3) * 1.2, 0.4, 1.1), edgeMat);
    b.position.set(-10 + i * 2.8, -0.42, 24.0 + Math.sin(i) * 0.3);
    b.rotation.y = 0.08 * Math.sin(i * 2.0);
    group.add(b);
  }
  group.visible = false;
  return { group, mat, tex };
}

// =============================================================================
// 5. WORLD ASSEMBLY
// =============================================================================
export async function createCambrianWorld(renderer) {
  setImaxLightingPreset('abyssal_biolum');
  // Cambrian grade: push the bioluminescent key so silhouettes and shale both read.
  SHARED_LIGHT_UNIFORMS.uKeyColor.value.multiplyScalar(1.12);
  SHARED_LIGHT_UNIFORMS.uFillColor.value.multiplyScalar(1.95);
  SHARED_LIGHT_UNIFORMS.uSkyColor.value.multiplyScalar(2.20);
  SHARED_LIGHT_UNIFORMS.uGroundColor.value.multiplyScalar(2.10);
  SHARED_LIGHT_UNIFORMS.uRimLightCol.value.multiplyScalar(1.00);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x03151f, 0.0128);

  const dome = createAbyssDome();
  scene.add(dome);

  const shafts = createCausticShafts();
  scene.add(shafts);

  const floorTex = buildShaleFloorTextures(30801);
  const seafloor = buildSeafloor(floorTex);
  scene.add(seafloor.group);

  scene.add(buildRocks());
  const vents = buildVents();
  scene.add(vents.group);

  const snow = buildMarineSnow(1100);
  scene.add(snow.points);

  const godRays = buildGodRayBeams();
  scene.add(godRays);

  const backGlow = buildBackGlow();
  scene.add(backGlow);

  const ventBackGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: buildGlowSprite('rgba(255,196,132,1)'),
    color: new THREE.Color('#ff8a3c'),
    transparent: true,
    opacity: 0.20,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  ventBackGlow.scale.set(34, 26, 1);
  ventBackGlow.position.set(11.5, 5.0, -27.0);
  ventBackGlow.renderOrder = 17;
  scene.add(ventBackGlow);

  const shoal = buildShoal(90);
  scene.add(shoal);

  const openHaze = new THREE.Sprite(new THREE.SpriteMaterial({
    map: buildGlowSprite('rgba(150,235,252,1)'),
    color: new THREE.Color('#2f8fa8'),
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  openHaze.scale.set(104, 78, 1);
  openHaze.position.set(2, 15, -32);
  openHaze.renderOrder = 16;
  scene.add(openHaze);

  const burial = buildBurialSystem();
  scene.add(burial.points);

  // ---- Creatures ----
  const anomalocaris = buildAnomalocaris();
  anomalocaris.position.set(0.4, 5.2, -7.2);
  anomalocaris.rotation.y = 0.22;
  scene.add(anomalocaris);

  const trilobites = buildTrilobites();
  scene.add(trilobites.group);
  const triBase = trilobites.items.map((it) => it.position.clone());

  const opabinia = buildOpabinia();
  opabinia.position.set(6.2, 2.15, -15.6);
  opabinia.rotation.y = -1.25;
  opabinia.scale.setScalar(1.85);
  scene.add(opabinia);

  const hallucigenia = buildHallucigenia();
  hallucigenia.position.set(11.0, 0.22, -14.6);
  hallucigenia.rotation.y = 0.66;
  hallucigenia.scale.setScalar(2.9);
  scene.add(hallucigenia);

  const slab = buildFossilSlab();
  scene.add(slab.group);

  const creatureRoots = { anomalocaris, trilobites: trilobites.group, opabinia, hallucigenia };

  // ---- Ambient bio-luminescent particulate around the fauna ----
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0x63ffe0,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const motes = new THREE.Group();
  const rng = mulberry32(3131);
  for (let i = 0; i < 26; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.028 + rng() * 0.05, 8, 6), glowMat);
    s.userData.phase = rng() * TAU;
    s.userData.base = new THREE.Vector3((rng() - 0.5) * 26, rng() * 6, (rng() - 0.5) * 30 - 8);
    motes.add(s);
  }
  scene.add(motes);

  function updateShadows() { /* custom surface shader: analytic lighting, no shadow pass */ }

  const staging = { dim: 1, haze: 1, iris: 0.22, strike: 0, lunge: 0, scatter: 0, exposure: 1, bloom: 0.4 };
  function setStaging(s2) { Object.assign(staging, s2); }

  const world0Focus = new THREE.Vector3(0, 4.6, -5.0);

  const state = {
    shot: 'S01',
    shotP: 0,
    t: 0,
    frame: 0,
    env: [0, 0],
    beat: 0,
    irisOpen: 0.18,
    burial: 0,
    fossilReveal: 0,
  };

  function update({ t, frame, shot, shotP, env, choreo }) {
    state.t = t;
    state.frame = frame;
    state.shot = shot;
    state.shotP = shotP;
    state.env = env || [0, 0];
    state.irisOpen = staging.iris;

    dome.material.uniforms.uTime.value = t;
    dome.material.uniforms.uGlow.value = env ? env[0] : 0;
    shafts.userData.material.uniforms.uTime.value = t;
    shafts.userData.material.uniforms.uStrength.value = 0.09 + (env ? env[0] * 0.04 : 0);

    seafloor.hazeMat.uniforms.uTime.value = t;
    snow.mat.uniforms.uTime.value = t;

    for (const v of vents.ventGroups) {
      v.plumeMat.uniforms.uTime.value = t;
      v.glowMat.uniforms.uTime.value = t;
      v.plumeMat.uniforms.uOpacity.value = 0.55 + (env ? env[1] * 0.35 : 0);
    }

    godRays.userData.material.uniforms.uTime.value = t;
    godRays.userData.material.uniforms.uStrength.value = (1.25 + (env ? env[0] * 0.35 : 0)) * staging.dim;
    scene.fog.density = 0.0128 * (1 + (1 - staging.haze) * 2.2);
    dome.material.uniforms.uGlow.value = (env ? env[0] : 0) * staging.dim;
    shafts.userData.material.uniforms.uStrength.value = (0.09 + (env ? env[0] * 0.04 : 0)) * staging.dim;

    const shoalData = shoal.userData.data;
    const tmpM = new THREE.Matrix4();
    const tmpQ = new THREE.Quaternion();
    const tmpS = new THREE.Vector3();
    const tmpP = new THREE.Vector3();
    for (let i = 0; i < shoalData.length; i++) {
      const d0 = shoalData[i];
      const ang = d0.ph + t * d0.sp;
      tmpP.set(d0.cx + Math.cos(ang) * d0.r, d0.cy + Math.sin(ang * 1.3) * 0.9, d0.cz + Math.sin(ang) * d0.r);
      tmpQ.identity();
      tmpS.set(d0.s * 1.9, d0.s * 0.55, d0.s * 0.8);
      tmpM.compose(tmpP, tmpQ, tmpS);
      shoal.setMatrixAt(i, tmpM);
    }
    shoal.instanceMatrix.needsUpdate = true;
    backGlow.material.opacity = (0.30 + (env ? env[0] * 0.18 : 0)) * staging.dim;

    for (const m of motes.children) {
      const p = m.userData.phase;
      m.position.copy(m.userData.base);
      m.position.x += Math.sin(t * 0.6 + p) * 0.9;
      m.position.y += Math.sin(t * 0.9 + p * 1.7) * 0.55;
      m.position.z += Math.cos(t * 0.5 + p) * 0.9;
    }

    // ---------- Anomalocaris locomotion ----------
    const u = anomalocaris.userData;
    const swim = t * 2.05;
    for (let i = 0; i < u.segments.length; i++) {
      const seg = u.segments[i];
      const wave = Math.sin(swim - i * 0.42);
      seg.position.y = wave * 0.055 * (1 - i * 0.04);
      seg.rotation.z = wave * 0.075;
      seg.rotation.y = Math.sin(swim - i * 0.42 + 0.6) * 0.022;
    }
    for (const f of u.flaps) {
      const wave = Math.sin(swim - f.phase);
      f.pivot.rotation.z = f.baseZ + f.side * wave * 0.52;
      f.pivot.rotation.x = Math.cos(swim - f.phase) * 0.30;
      f.pivot.scale.y = Math.abs(1 + wave * 0.12);
    }
    for (const arm of u.arms) {
      for (let k = 0; k < arm.podomere.length; k++) {
        const g = arm.podomere[k];
        const w = Math.sin(swim * 1.35 + k * 0.6 + (arm.side > 0 ? 0 : Math.PI));
        g.rotation.x = -0.16 + w * 0.20;
        g.rotation.y = w * 0.14;
      }
      arm.group.rotation.y = arm.side * 0.34 + Math.sin(swim * 0.8) * 0.08;
      arm.group.rotation.x = 0.42 + Math.sin(swim * 0.6 + (arm.side > 0 ? 0 : 1.2)) * 0.06;
    }
    if (staging.strike > 0.001) {
      const st = staging.strike;
      for (const arm of u.arms) {
        arm.group.rotation.x += st * (1.45 - arm.side * 0.12);
        arm.group.rotation.y += arm.side * st * 0.45;
        for (let k = 0; k < arm.podomere.length; k++) {
          arm.podomere[k].rotation.x -= st * 0.42 * (1 - k * 0.12);
        }
      }
    }
    u.eyeMat.uniforms.uTime.value = t;
    u.eyeMat.uniforms.uScan.value = (t * 0.30) % 1.0;
    u.oralMat.uniforms.uTime.value = t;

    // Oral iris: opens wider during the "living camera shutter" beat
    const iris = state.irisOpen;
    u.oralMat.uniforms.uOpen.value = iris;
    const shutterPitch = 0.05 + iris * 0.92;
    const ringR = 0.255 + iris * 0.20;
    const qz = new THREE.Quaternion();
    const qx = new THREE.Quaternion();
    const zAxis = new THREE.Vector3(0, 0, 1);
    const xAxis = new THREE.Vector3(1, 0, 0);
    for (const pl of u.plates) {
      pl.holder.position.set(Math.cos(pl.a) * ringR, Math.sin(pl.a) * ringR, 0);
      qz.setFromAxisAngle(zAxis, pl.a + Math.PI * 0.5);
      qx.setFromAxisAngle(xAxis, shutterPitch);
      pl.holder.quaternion.copy(qz).multiply(qx);
    }

    // Eye shader scan lines for other creatures
    for (const eye of opabinia.userData.eyes) {
      if (eye.material.uniforms) {
        eye.material.uniforms.uTime.value = t;
        eye.material.uniforms.uScan.value = (t * 0.22 + eye.position.x) % 1.0;
      }
    }

    // ---------- Opabinia: proboscis probing + 5-eye weave ----------
    const ou = opabinia.userData;
    for (let i = 0; i < ou.segments.length; i++) {
      const w = Math.sin(t * 2.2 - i * 0.5);
      ou.segments[i].position.y = w * 0.05;
      ou.segments[i].rotation.y = w * 0.03;
    }
    for (let i = 0; i < ou.eyes.length; i++) {
      ou.eyes[i].position.x += Math.sin(t * 0.9 + i) * 0.0006;
      ou.eyes[i].position.y += Math.cos(t * 1.1 + i * 1.3) * 0.0006;
    }
    opabinia.rotation.y = -0.7 + Math.sin(t * 0.42) * 0.14;

    // ---------- Hallucigenia: leg gait wave ----------
    const hu = hallucigenia.userData;
    for (const l of hu.legs) {
      l.mesh.rotation.x = Math.sin(t * 3.0 + l.i * 0.9 + (l.side > 0 ? 0 : Math.PI)) * 0.42;
      l.mesh.rotation.z = l.side * (1.0 + Math.abs(Math.sin(t * 3.0 + l.i * 0.9)) * 0.18);
    }
    for (const s of hu.spines) {
      s.mesh.rotation.z = s.side * (0.34 + Math.abs(Math.sin(t * 1.6 + s.i * 0.7)) * 0.10);
    }
    hallucigenia.position.y = 0.16 + Math.abs(Math.sin(t * 1.8)) * 0.04;

    // Trilobite scuttles + panic scatter
    const sc = staging.scatter;
    for (let i = 0; i < trilobites.items.length; i++) {
      const it = trilobites.items[i];
      const b = triBase[i];
      const dx = b.x - 6.0;
      const dirX = dx >= 0 ? 1 : -1;
      it.rotation.y = b.x * 0.11 + Math.sin(t * 0.7 + i) * 0.10 + sc * 0.55 * dirX;
      it.position.x = b.x + dirX * sc * (1.1 + (i % 5) * 0.42);
      it.position.z = b.z - sc * (0.7 + (i % 3) * 0.55);
      it.position.y = 0.16 + Math.abs(Math.sin(t * 2.4 + i * 0.8)) * 0.02 + sc * 0.05;
    }

    // Root choreography last: it must win over the procedural idle motion above.
    if (choreo) {
      const a = choreo.anom;
      anomalocaris.position.set(a.p[0], a.p[1], a.p[2]);
      anomalocaris.rotation.set(a.rx, a.ry, a.rz);
      opabinia.position.set(choreo.opa.p[0], choreo.opa.p[1], choreo.opa.p[2]);
      opabinia.rotation.set(0, choreo.opa.ry, choreo.opa.rz);
      hallucigenia.position.set(choreo.hal.p[0], choreo.hal.p[1], choreo.hal.p[2]);
      hallucigenia.rotation.y = choreo.hal.ry;
    }
  }

  return {
    scene,
    state,
    update,
    creatures: creatureRoots,
    anomalocaris,
    opabinia,
    hallucigenia,
    trilobites,
    vents,
    godRays,
    backGlow,
    shoal,
    burial,
    slab,
    seafloor,
    snow,
    shafts,
    dome,
    updateShadows,
    setStaging,
  };
}
