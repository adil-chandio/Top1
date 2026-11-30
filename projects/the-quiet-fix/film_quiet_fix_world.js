/**
 * THE QUIET FIX — Original V1 World Builder  (v2 — compressed portrait layout)
 * ============================================================================
 * From-scratch diorama: fog chasm, twin cliff masses, self-hammered spear rungs
 * driven tip-first into a sheer cliff face (WORK, LEARN, BUILD, GROW, SUCCESS
 * summit + golden trophy), dead-eyed crowd on the near ledge.
 * Zero third-party assets, zero logos, zero watermarks — pure diegetic cinema.
 * Deterministic: every visual state is a pure function of frame index.
 *
 * World span (x): near ledge −6.0…−0.8 | chasm | far face 0.95…6.4, summit y=12.75.
 */
import * as THREE from 'three';

export const FPS = 30;
export const TOTAL_FRAMES = 596;
export const DUR_S = TOTAL_FRAMES / FPS;

// Canonical station ladder (face x=3.35, z=1.30 plane)
export const FACE_X = 3.35;
export const FACE_Z = 1.30;
export const STATIONS = [
  { id: 'WORK',    y: 5.28 },
  { id: 'LEARN',   y: 7.38 },
  { id: 'BUILD',   y: 9.22 },
  { id: 'GROW',    y: 10.98 },
  { id: 'SUCCESS', y: 12.15 },
];
// Gate-0.5 locked hit frames (30 fps)
export const HIT = {
  hook: 31, leapWindup: 48, leapOff: 60, snag: 86, rung1Wedge: 106,
  workSlam: 132, plant: 152, learnSlam: 183, buildSlam: 231,
  growGather: 261, growSlam: 276, invertTicks: 300, landing: 315,
  beckon: 345, hardCut: 378, crowdCheer: 382, beamEnter: 396, beamHit: 418,
  recoilSettle: 432, bedStop: 465, vacuum0: 470, vacuum1: 482, ignition: 486,
};
// Spear rung y positions (tip driven into the face, shaft juts left)
export const RUNG_Y = { work: 4.62, learn: 6.72, build: 8.57, grow: 10.32 };

export const C = {
  skyTop: 0x2B3A55, skyMid: 0x1E2939, skyLow: 0x131B28,
  fog: 0x151E2C,
  obsidian: 0x05070C,
  rimCool: 0x9FB6CE,
  bone: 0xE8E4D8,
  gold: 0xE3B04B,
  goldHot: 0xFFE9A8,
  goldDeep: 0x8A5E1E,
  bloodBand: 0xB03030,
};

// ================================================================ canvas kit
function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function skyGradientTexture() {
  return makeCanvas(64, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.0, '#1C2637');
    g.addColorStop(0.28, '#182131');
    g.addColorStop(0.42, '#141C2B');
    g.addColorStop(0.60, '#111924');
    g.addColorStop(0.78, '#0F1622');
    g.addColorStop(0.90, '#0C121C');
    g.addColorStop(1.0, '#0A101A');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * 9.0;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
    ctx.putImageData(img, 0, 0);
  });
}

function cliffStrataTexture() {
  return makeCanvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#0E141F'; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) {
      const band = Math.sin(y * 0.055) * 0.5 + Math.sin(y * 0.171 + 1.7) * 0.3 + Math.sin(y * 0.013 + 0.4) * 0.6;
      const l = 6 + band * 3.4;
      ctx.fillStyle = `rgb(${(l + 6) | 0},${(l + 9) | 0},${(l + 15) | 0})`;
      ctx.fillRect(0, y, w, 4);
    }
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = Math.random() * 1.6 + 0.3;
      const a = Math.random() * 0.16 + 0.03;
      ctx.fillStyle = Math.random() < 0.5 ? `rgba(160,175,200,${a})` : `rgba(0,0,0,${a * 1.6})`;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 26; i++) {
      const x = Math.random() * w;
      ctx.strokeStyle = `rgba(0,0,0,${0.22 + Math.random() * 0.2})`;
      ctx.lineWidth = 1 + Math.random() * 1.6;
      ctx.beginPath(); ctx.moveTo(x, Math.random() * h * 0.3);
      ctx.lineTo(x + (Math.random() - 0.5) * 22, h * (0.4 + Math.random() * 0.6));
      ctx.stroke();
    }
  });
}

function crackDecalTexture(seed) {
  let s = seed >>> 0 || 1;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967295; };
  return makeCanvas(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2;
    const pit = ctx.createRadialGradient(cx, cy, 1, cx, cy, 26);
    pit.addColorStop(0, 'rgba(232,228,216,0.9)');
    pit.addColorStop(0.55, 'rgba(160,168,182,0.35)');
    pit.addColorStop(1, 'rgba(160,168,182,0)');
    ctx.fillStyle = pit; ctx.fillRect(0, 0, w, h);
    const branches = 8 + Math.floor(rand() * 3);
    for (let b = 0; b < branches; b++) {
      let ang = (b / branches) * Math.PI * 2 + rand() * 0.5;
      let r = 10, x = cx, y = cy;
      ctx.strokeStyle = `rgba(226,231,240,${0.58 - rand() * 0.28})`;
      ctx.lineWidth = 1.0 + rand() * 0.9;
      ctx.beginPath(); ctx.moveTo(x, y);
      const segs = 4 + Math.floor(rand() * 3);
      for (let i = 0; i < segs; i++) {
        r += 14 + rand() * 22;
        ang += (rand() - 0.5) * 0.55;
        x = cx + Math.cos(ang) * r; y = cy + Math.sin(ang) * r;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    for (let i = 0; i < 26; i++) {
      const ang = rand() * Math.PI * 2, r = 8 + rand() * 58;
      ctx.fillStyle = `rgba(230,234,242,${0.35 + rand() * 0.4})`;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, 0.6 + rand() * 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function dotSpriteTexture() {
  return makeCanvas(64, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}

function radialGlowTexture(inner, mid) {
  return makeCanvas(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0, inner);
    g.addColorStop(0.32, mid);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}

function stationTexture(text, lit) {
  return makeCanvas(640, 176, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    try { ctx.letterSpacing = '26px'; } catch (e) { /* older engines */ }
    ctx.font = '400 96px "Bebas Neue", "Arial Narrow", sans-serif';
    if (lit) {
      ctx.shadowColor = 'rgba(255,255,255,0.9)';
      ctx.shadowBlur = 26;
      ctx.fillStyle = '#DAD6C8';
      ctx.fillText(text, w / 2, h / 2 + 4);
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(text, w / 2, h / 2 + 4);
    } else {
      ctx.fillStyle = '#49515E';
      ctx.fillText(text, w / 2, h / 2 + 4);
    }
    ctx.shadowBlur = 0;
    ctx.fillRect(30, h / 2 - 3, 46, 6);
  });
}

function titleTexture() {
  return makeCanvas(1024, 220, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    try { ctx.letterSpacing = '34px'; } catch (e) { /* older engines */ }
    ctx.font = '400 118px "Bebas Neue", "Arial Narrow", sans-serif';
    ctx.shadowColor = 'rgba(232,228,216,0.35)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#CFCABA';
    ctx.fillText('THE QUIET FIX', w / 2, h / 2 + 6);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#DDD9CC';
    ctx.fillText('THE QUIET FIX', w / 2, h / 2 + 6);
  });
}

function beamTexture() {
  return makeCanvas(256, 1024, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0.0, 'rgba(255,220,130,0)');
    g.addColorStop(0.28, 'rgba(255,214,120,0.22)');
    g.addColorStop(0.44, 'rgba(255,238,180,0.72)');
    g.addColorStop(0.5, 'rgba(255,250,224,1.0)');
    g.addColorStop(0.56, 'rgba(255,238,180,0.72)');
    g.addColorStop(0.72, 'rgba(255,214,120,0.22)');
    g.addColorStop(1.0, 'rgba(255,220,130,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const v = ctx.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, 'rgba(255,255,255,0.34)');
    v.addColorStop(0.7, 'rgba(255,255,255,0.60)');
    v.addColorStop(1, 'rgba(255,255,255,0.82)');
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);
  });
}

// ============================================================== figure kit
export function buildFigure(opts = {}) {
  const { deadEyes = false, hero = false, rimShell = true } = opts;
  const group = new THREE.Group();
  const matBody = new THREE.MeshStandardMaterial({
    color: C.obsidian, roughness: 0.78, metalness: 0.05,
  });
  const matEye = new THREE.MeshStandardMaterial({
    color: 0xFFFFFF, emissive: 0xF2F2F2, emissiveIntensity: deadEyes ? 0.55 : 0.95,
    roughness: 0.3,
  });
  matEye.userData.isEye = true;
  const matBand = new THREE.MeshStandardMaterial({
    color: C.bloodBand, roughness: 0.6, emissive: 0x2A0505, emissiveIntensity: 0.6,
  });

  const parts = {};
  const addPart = (name, geo, x, y, z, parent = null) => {
    const m = new THREE.Mesh(geo, matBody);
    m.position.set(x, y, z);
    (parent || group).add(m);
    parts[name] = m;
    return m;
  };

  const hipY = 0.92;
  const mkLeg = (side) => {
    const sx = side === 'L' ? -0.135 : 0.135;
    const hip = new THREE.Group(); hip.position.set(sx, hipY, 0); group.add(hip);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.096, 0.34, 4, 10), matBody);
    thigh.position.set(0, -0.20, 0); hip.add(thigh);
    const knee = new THREE.Group(); knee.position.set(0, -0.40, 0); hip.add(knee);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.32, 4, 10), matBody);
    shin.position.set(0, -0.20, 0); knee.add(shin);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.085, 0.3), matBody);
    foot.position.set(0, -0.42, 0.055); knee.add(foot);
    return { hip, knee, thigh, shin };
  };
  parts.legL = mkLeg('L'); parts.legR = mkLeg('R');

  addPart('pelvis', new THREE.CapsuleGeometry(0.155, 0.16, 4, 10), 0, 1.00, 0).scale.set(1.15, 1, 0.8);
  const spine = new THREE.Group(); spine.position.set(0, 1.06, 0); group.add(spine);
  parts.spine = spine;
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.185, 0.34, 5, 12), matBody);
  chest.position.set(0, 0.24, 0); spine.add(chest);

  const mkArm = (side) => {
    const sx = side === 'L' ? -0.235 : 0.235;
    const shoulder = new THREE.Group(); shoulder.position.set(sx, 0.42, 0); spine.add(shoulder);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.28, 4, 10), matBody);
    upper.position.set(0, -0.17, 0); shoulder.add(upper);
    const elbow = new THREE.Group(); elbow.position.set(0, -0.345, 0); shoulder.add(elbow);
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.066, 0.27, 4, 10), matBody);
    fore.position.set(0, -0.155, 0); elbow.add(fore);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), matBody);
    hand.position.set(0, -0.335, 0); elbow.add(hand);
    return { shoulder, elbow, hand };
  };
  parts.armL = mkArm('L'); parts.armR = mkArm('R');

  const head = new THREE.Group(); head.position.set(0, 0.62, 0); spine.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.30, 18, 14), matBody);
  skull.scale.set(0.92, 1.02, 0.94); head.add(skull);
  for (let i = 0; i < 6; i++) {
    const ang = (-0.9 + i * 0.36);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.26, 6), matBody);
    spike.position.set(Math.sin(ang) * 0.24, 0.235 + Math.cos(i * 2.1) * 0.028, -Math.cos(ang) * 0.16 - 0.06);
    spike.rotation.set(-0.5 + Math.cos(i * 1.7) * 0.22, 0, Math.sin(ang) * 0.55);
    head.add(spike);
  }
  const eyeGeo = new THREE.CircleGeometry(0.052, 12);
  const mkEye = (sx) => {
    const e = new THREE.Mesh(eyeGeo, matEye);
    e.position.set(sx * 0.112, 0.045, 0.272);
    head.add(e);
    return e;
  };
  parts.eyeL = mkEye(-1); parts.eyeR = mkEye(1);
  const lidGeo = new THREE.BoxGeometry(0.115, 0.05, 0.014);
  const matLid = new THREE.MeshStandardMaterial({ color: 0x05070C, roughness: 0.8 });
  const mkLid = (eye) => {
    const lid = new THREE.Mesh(lidGeo, matLid);
    lid.position.set(eye.position.x, eye.position.y + 0.026, eye.position.z + 0.004);
    head.add(lid);
    return lid;
  };
  parts.lidL = deadEyes ? mkLid(parts.eyeL) : null;
  parts.lidR = deadEyes ? mkLid(parts.eyeR) : null;

  if (hero) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.018, 6, 14), matBand);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, -0.09, 0);
    parts.armR.elbow.add(band);
    parts.band = band;
  }

  if (rimShell) {
    const rimMat = new THREE.ShaderMaterial({
      uniforms: {
        rimColor: { value: new THREE.Color(C.rimCool) },
        rimStrength: { value: 0.62 },
        rimPow: { value: 2.35 },
      },
      vertexShader: `
        varying vec3 vN; varying vec3 vV;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 rimColor; uniform float rimStrength; uniform float rimPow;
        varying vec3 vN; varying vec3 vV;
        void main() {
          float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), rimPow);
          gl_FragColor = vec4(rimColor * f * rimStrength, f * rimStrength);
        }`,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      depthWrite: false,
    });
    for (const t of [chest, skull]) {
      const shell = new THREE.Mesh(t.geometry, rimMat);
      shell.scale.setScalar(1.055);
      t.add(shell);
    }
  }

  group.userData.parts = parts;
  return group;
}

export function buildSpear(len = 2.5) {
  const g = new THREE.Group();
  const matIron = new THREE.MeshStandardMaterial({ color: 0x2E3442, roughness: 0.38, metalness: 0.85 });
  const matTip = new THREE.MeshStandardMaterial({ color: 0x49505F, roughness: 0.3, metalness: 0.92, emissive: 0x0A0C12, emissiveIntensity: 0.4 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.036, len, 8), matIron);
  g.add(shaft);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.42, 8), matTip);
  head.position.y = len / 2 + 0.18; g.add(head);
  const socket = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), matIron);
  socket.position.y = len / 2 + 0.015; g.add(socket);
  const butt = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), matIron);
  butt.position.y = -len / 2; g.add(butt);
  return g;
}

// ==================================================================== world
export function createQuietFixWorld() {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(C.fog, 0.016);

  const camera = new THREE.PerspectiveCamera(46, 9 / 16, 0.1, 120);

  // ---------------- sky backdrop
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 55),
    new THREE.MeshBasicMaterial({ map: skyGradientTexture(), fog: false, transparent: true })
  );
  sky.position.set(0, 9.5, -14.5);
  scene.add(sky);

  // ---------------- stars
  const starCount = 210;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const a = (i * 2.399963) % (Math.PI * 2);
    const r = 16 + (i * 7.13) % 14;
    starPos[i * 3] = Math.cos(a) * r;
    starPos[i * 3 + 1] = 7.5 + (i * 3.71) % 12;
    starPos[i * 3 + 2] = -13.2 + (i % 5) * 0.15;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xD9E2F0, size: 0.085, map: dotSpriteTexture(), alphaTest: 0.02, sizeAttenuation: true, fog: false, transparent: true, opacity: 0.62, depthWrite: false,
  })));

  // ---------------- ridge silhouettes (3 parallax layers)
  const ridgeSpecs = [
    { z: -12.0, color: 0x232F46, amp: 1.6, base: 4.4, seed: 7 },
    { z: -8.6,  color: 0x1A2434, amp: 2.4, base: 3.4, seed: 13 },
    { z: -5.6,  color: 0x131B28, amp: 3.1, base: 2.4, seed: 29 },
  ];
  for (const rs of ridgeSpecs) {
    const shape = new THREE.Shape();
    shape.moveTo(-30, -5);
    shape.lineTo(-30, rs.base);
    let x = -30, k = 0;
    while (x < 30) {
      const step = 2.1 + ((Math.sin(rs.seed * 12.9 + k * 4.7) * 0.5 + 0.5) * 2.2);
      const y = rs.base + (Math.sin(rs.seed * 7.7 + k * 2.63) * 0.5 + 0.5) * rs.amp;
      shape.lineTo(x + step * 0.5, y);
      shape.lineTo(x + step, rs.base + Math.sin(rs.seed + k * 1.9) * 0.35);
      x += step; k++;
    }
    shape.lineTo(30, -5);
    shape.closePath();
    const ridge = new THREE.Mesh(
      new THREE.ShapeGeometry(shape),
      new THREE.MeshBasicMaterial({ color: rs.color, fog: false, transparent: true })
    );
    ridge.position.set(0, 0, rs.z);
    scene.add(ridge);
  }

  // ---------------- chasm haze glow
  const haze = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 15),
    new THREE.MeshBasicMaterial({
      map: radialGlowTexture('rgba(66,82,110,0.55)', 'rgba(40,52,74,0.22)'),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    })
  );
  haze.material.userData.isHaze = true;
  haze.position.set(0.1, 5.4, -4.6);
  haze.renderOrder = 2;
  scene.add(haze);

  // ---------------- drifting fog wisps (foreground life)
  const wispTex = radialGlowTexture('rgba(150,164,188,0.30)', 'rgba(120,134,158,0.12)');
  const wisps = [];
  const wispDefs = [
    { x: -0.6, y: 2.6, z: 0.4, w: 6.4, h: 1.7, ph: 0.0, sp: 0.0011 },
    { x: 0.4,  y: 5.8, z: -0.9, w: 7.6, h: 2.2, ph: 2.1, sp: 0.0008 },
    { x: -0.3, y: 8.9, z: -1.6, w: 6.8, h: 2.0, ph: 4.4, sp: 0.00095 },
  ];
  for (const wd of wispDefs) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(wd.w, wd.h),
      new THREE.MeshBasicMaterial({
        map: wispTex, transparent: true, opacity: 0.5, depthWrite: false,
        blending: THREE.AdditiveBlending, fog: false,
      })
    );
    m.position.set(wd.x, wd.y, wd.z);
    m.renderOrder = 3;
    m.userData = wd;
    scene.add(m);
    wisps.push(m);
  }

  // ---------------- cliffs
  const strataTex = cliffStrataTexture();
  strataTex.wrapS = strataTex.wrapT = THREE.RepeatWrapping;
  strataTex.repeat.set(1.5, 2.5);
  const cliffMat = new THREE.MeshStandardMaterial({
    map: strataTex, color: 0xFFFFFF, roughness: 0.94, metalness: 0.02,
  });

  const mkCliff = (points, depth) => {
    const shape = new THREE.Shape();
    points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    geo.translate(0, 0, -depth / 2);
    const mesh = new THREE.Mesh(geo, cliffMat);
    scene.add(mesh);
    return mesh;
  };

  // near ledge (crowd side) — compressed x, lip ≈ −1.0
  mkCliff([
    [-6.0, -5], [-6.0, 4.0], [-1.34, 4.0], [-1.02, 3.32], [-1.29, 1.55],
    [-0.9, -0.7], [-1.25, -3.0], [-0.8, -5],
  ], 2.4);

  // far cliff — flat face z=±1.3 at x 0.95…6.4, summit plateau y=12.75
  mkCliff([
    [1.32, -5], [1.0, -1.5], [1.34, 1.9], [0.95, 4.4], [1.32, 6.9],
    [0.98, 9.3], [1.3, 11.15], [1.12, 12.75], [6.4, 12.75], [6.4, -5],
  ], 2.6);

  // ---------------- station letter plates on the face (dim + lit additive)
  const stations = [];
  for (const s of STATIONS) {
    const dimTex = stationTexture(s.id, false);
    const litTex = stationTexture(s.id, true);
    const dim = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 0.69),
      new THREE.MeshBasicMaterial({ map: dimTex, transparent: true, depthWrite: false, opacity: 0.6, fog: false })
    );
    const lit = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 0.69),
      new THREE.MeshBasicMaterial({ map: litTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false })
    );
    dim.material.userData.isStation = true; lit.material.userData.isStation = true;
    dim.position.set(FACE_X, s.y, FACE_Z + 0.02); dim.renderOrder = 6;
    lit.position.set(FACE_X, s.y, FACE_Z + 0.035); lit.renderOrder = 7;
    scene.add(dim); scene.add(lit);
    stations.push({ id: s.id, y: s.y, dim, lit, level: 0 });
  }

  // ---------------- summit plinth + lathe-turned golden trophy
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.52, 0.44, 18),
    new THREE.MeshStandardMaterial({ color: 0x12161F, roughness: 0.7, metalness: 0.25 })
  );
  plinth.position.set(3.35, 12.97, 0.35);
  scene.add(plinth);
  const rimGold = new THREE.Mesh(
    new THREE.CylinderGeometry(0.43, 0.43, 0.055, 18),
    new THREE.MeshStandardMaterial({ color: C.goldDeep, emissive: C.goldDeep, emissiveIntensity: 0.5, roughness: 0.4, metalness: 0.8 })
  );
  rimGold.position.set(3.35, 13.19, 0.35);
  scene.add(rimGold);

  const trophyProfile = [
    new THREE.Vector2(0.02, 0.0), new THREE.Vector2(0.30, 0.0), new THREE.Vector2(0.30, 0.07),
    new THREE.Vector2(0.13, 0.10), new THREE.Vector2(0.11, 0.34), new THREE.Vector2(0.20, 0.42),
    new THREE.Vector2(0.145, 0.50), new THREE.Vector2(0.155, 0.56), new THREE.Vector2(0.34, 0.72),
    new THREE.Vector2(0.335, 1.06), new THREE.Vector2(0.24, 1.22), new THREE.Vector2(0.10, 1.27),
  ];
  const trophy = new THREE.Mesh(
    new THREE.LatheGeometry(trophyProfile, 26),
    new THREE.MeshStandardMaterial({
      color: C.gold, roughness: 0.24, metalness: 1.0,
      emissive: C.goldDeep, emissiveIntensity: 0.42,
    })
  );
  trophy.material.userData.isTrophy = true;
  trophy.position.set(3.35, 13.22, 0.35);
  scene.add(trophy);
  const handleMat = trophy.material;
  for (const side of [1, -1]) {
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.045, 8, 18, Math.PI * 1.15), handleMat);
    h.position.set(3.35 + side * 0.33, 14.18, 0.35);
    h.rotation.set(0, side > 0 ? 0 : Math.PI, side > 0 ? -0.28 : 0.28);
    scene.add(h);
  }

  // ---------------- pinned rung spears (tip-first into the face)
  const rungSpecs = [
    { key: 'work',  y: RUNG_Y.work,  tilt: 0.41 },
    { key: 'learn', y: RUNG_Y.learn, tilt: 0.46 },
    { key: 'build', y: RUNG_Y.build, tilt: 0.38 },
    { key: 'grow',  y: RUNG_Y.grow,  tilt: 0.48 },
  ];
  const rungs = {};
  for (const spec of rungSpecs) {
    // peg driven up-in tip-low into the face; butt lifts toward the chasm/camera
    const spear = buildSpear(1.5);
    spear.position.set(2.35, spec.y + 0.455, 2.35);
    spear.rotation.x = -Math.PI / 2 - spec.tilt;
    spear.rotation.y = -0.06;
    spear.visible = false;
    scene.add(spear);
    rungs[spec.key] = spear;
  }

  // ---------------- the climber (hero)
  const hero = buildFigure({ hero: true, deadEyes: false, rimShell: true });
  hero.position.set(-2.9, 4.0, 0.75);
  scene.add(hero);
  const heroHandR = new THREE.Group();
  hero.userData.parts.armR.elbow.add(heroHandR);
  heroHandR.position.set(0, -0.34, 0.02);
  const heroSpear = buildSpear(2.35);
  heroSpear.scale.setScalar(0.92);
  heroSpear.rotation.set(0.4, 0.2, 1.25);
  heroSpear.position.set(0.1, -0.05, 0.08);
  heroHandR.add(heroSpear);
  const heroHandL = new THREE.Group();
  hero.userData.parts.armL.elbow.add(heroHandL);
  heroHandL.position.set(0, -0.34, 0.02);
  // quiver of un-forged rungs slung across his back (they vanish as each is planted)
  const slungSpears = [];
  for (let i = 0; i < 3; i++) {
    const slung = buildSpear(1.9);
    slung.scale.setScalar(0.62);
    slung.position.set(0.02 * (i - 1), 0.42 + i * 0.06, -0.205);
    slung.rotation.z = 0.72 + (i - 1) * 0.1;
    slung.rotation.x = 0.18;
    hero.userData.parts.spine.add(slung);
    slungSpears.push(slung);
  }
  const hammer = new THREE.Group();
  const haft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.031, 0.66, 8),
    new THREE.MeshStandardMaterial({ color: 0x7E2A2A, roughness: 0.62, metalness: 0.15 })
  );
  hammer.add(haft);
  const headH = new THREE.Mesh(
    new THREE.BoxGeometry(0.155, 0.095, 0.095),
    new THREE.MeshStandardMaterial({ color: 0x3A4150, roughness: 0.32, metalness: 0.88 })
  );
  headH.position.y = 0.36; hammer.add(headH);
  hammer.rotation.set(0.5, 0, 0.45);
  hammer.position.set(0, -0.04, 0.06);
  heroHandL.add(hammer);

  // ---------------- the crowd on the near ledge (dead-eyed followers)
  const crowd = [];
  const crowdDefs = [
    { x: -4.40, z: 0.55, s: 0.97, r: 0.18 }, { x: -3.80, z: 0.75, s: 1.05, r: 0.30 },
    { x: -3.20, z: 0.45, s: 0.90, r: 0.12 }, { x: -2.62, z: 0.70, s: 1.00, r: 0.26 },
    { x: -2.05, z: 0.60, s: 1.06, r: 0.35 }, { x: -1.60, z: 0.50, s: 0.95, r: 0.15 },
  ];
  for (const cd of crowdDefs) {
    const fig = buildFigure({ deadEyes: true, rimShell: true });
    fig.position.set(cd.x, 4.0, cd.z);
    fig.scale.setScalar(cd.s);
    fig.rotation.y = cd.r;
    const p = fig.userData.parts;
    p.armR.shoulder.rotation.set(0.32, 0, -0.28);
    p.armR.elbow.rotation.set(0.5, 0, 0);
    p.armL.shoulder.rotation.set(0.38, 0, 0.3);
    p.armL.elbow.rotation.set(0.55, 0, 0);
    p.legL.hip.rotation.set(0.02, 0, 0.04);
    p.legR.hip.rotation.set(-0.02, 0, -0.045);
    const spear = buildSpear(2.45);
    spear.position.set(0.34, 1.05, 0.05);
    spear.rotation.z = 0.055 + (crowd.length % 2) * 0.05;
    fig.add(spear);
    scene.add(fig);
    crowd.push(fig);
  }
  const leaderIndex = 3;
  const leader = crowd[leaderIndex];

  // ---------------- impact crack decals (unique procedural variants)
  const crackSpecs = [
    { f: HIT.rung1Wedge, pos: [2.35, RUNG_Y.work, 1.31], v: 11, size: 0.88 },
    { f: HIT.workSlam,   pos: [2.35, RUNG_Y.work, 1.32], v: 23, size: 0.78 },
    { f: HIT.learnSlam,  pos: [2.35, RUNG_Y.learn, 1.31], v: 37, size: 0.85 },
    { f: HIT.buildSlam,  pos: [2.35, RUNG_Y.build, 1.32], v: 41, size: 0.82 },
    { f: HIT.growSlam,   pos: [2.35, RUNG_Y.grow, 1.31], v: 53, size: 0.88 },
  ];
  const cracks = [];
  for (const spec of crackSpecs) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(spec.size, spec.size),
      new THREE.MeshBasicMaterial({
        map: crackDecalTexture(spec.v), transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending, fog: false,
      })
    );
    m.material.userData.isCrack = true;
    m.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    m.renderOrder = 9;
    scene.add(m);
    cracks.push({ mesh: m, hit: spec.f });
  }

  const flashTex = radialGlowTexture('rgba(255,250,230,0.8)', 'rgba(255,214,120,0.32)');
  const flashes = [];
  for (const spec of crackSpecs) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(1.0, 1.0),
      new THREE.MeshBasicMaterial({ map: flashTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
    );
    m.material.userData.isCrack = true;
    m.position.set(spec.pos[0], spec.pos[1], spec.pos[2] + 0.02);
    m.renderOrder = 10;
    scene.add(m);
    flashes.push({ mesh: m, hit: spec.f });
  }

  // ---------------- spark bursts (deterministic analytic ballistics)
  const hash01 = (i, salt) => {
    let x = (i * 2654435761 + salt * 40503) >>> 0;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
  const bursts = [
    { hit: HIT.rung1Wedge, origin: [2.35, RUNG_Y.work + 0.1, 1.45], count: 16, salt: 101 },
    { hit: HIT.workSlam,   origin: [2.35, RUNG_Y.work + 0.1, 1.45], count: 26, salt: 202 },
    { hit: HIT.learnSlam,  origin: [2.35, RUNG_Y.learn + 0.1, 1.45], count: 26, salt: 303 },
    { hit: HIT.buildSlam,  origin: [2.35, RUNG_Y.build + 0.1, 1.45], count: 26, salt: 404 },
    { hit: HIT.growSlam,   origin: [2.35, RUNG_Y.grow + 0.1, 1.45], count: 30, salt: 505 },
    { hit: HIT.beamHit,    origin: [-2.62, 4.95, 0.9], count: 84, salt: 606, gold: true },
    { hit: 135, origin: [2.02, 5.58, 1.26], count: 9, salt: 911 },
    { hit: 165, origin: [2.48, 7.55, 1.26], count: 9, salt: 922 },
    { hit: 215, origin: [2.02, 9.44, 1.26], count: 9, salt: 933 },
    { hit: 264, origin: [2.58, 4.35, 1.26], count: 9, salt: 944 },
    { hit: 287, origin: [2.18, 11.18, 1.26], count: 9, salt: 955 },
  ];
  const burstPoints = bursts.map(({ hit, origin, count, salt, gold }) => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({
      color: gold ? 0xFFD878 : 0xFFF3D0, size: gold ? 0.075 : 0.055, map: dotSpriteTexture(), alphaTest: 0.02,
      transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending,
      depthWrite: false, sizeAttenuation: true, fog: false,
    }));
    pts.renderOrder = 11;
    pts.frustumCulled = false;
    scene.add(pts);
    return { hit, origin: new THREE.Vector3(...origin), count, salt, geo, pts, gold: !!gold };
  });

  // ---------------- hurled blades (contempt across the chasm)
  const streakTex = makeCanvas(16, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.4, 'rgba(215,228,255,0.32)');
    g.addColorStop(1, 'rgba(200,215,240,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0x161B22, roughness: 0.32, metalness: 0.9,
    emissive: 0x0D1117, emissiveIntensity: 0.7,
  });
  const bladeDefs = [
    { release: 116, embedF: 135, embed: [2.02, 5.58, 1.26], seed: 11 },
    { release: 146, embedF: 165, embed: [2.48, 7.55, 1.26], seed: 22 },
    { release: 196, embedF: 215, embed: [2.02, 9.44, 1.26], seed: 33 },
    { release: 245, embedF: 264, embed: [2.58, 4.35, 1.26], seed: 44 },
    { release: 268, embedF: 287, embed: [2.18, 11.18, 1.26], seed: 55 },
  ];
  const blades = bladeDefs.map((d) => {
    const g = new THREE.Group();
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.62, 5), bladeMat);
    leaf.scale.z = 0.4;               // flat leaf profile
    g.add(leaf);
    const streak = new THREE.Mesh(
      new THREE.PlaneGeometry(0.1, 1.5),
      new THREE.MeshBasicMaterial({ map: streakTex, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
    );
    streak.position.y = -0.88;        // trail behind the tip (local -Y is tail)
    g.add(streak);
    g.visible = false;
    g.renderOrder = 11;
    scene.add(g);
    return { group: g, def: d };
  });

  // ---------------- volumetric golden beam (top-right sky → crowd leader)
  const beamTex = beamTexture();
  const beamGroup = new THREE.Group();
  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const beamLen = 13.6;
  beamMat.userData.isBeam = true;
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.25, beamLen), beamMat);
  beamGroup.add(beam);
  const beamImpact = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 1.7),
    new THREE.MeshBasicMaterial({ map: flashTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
  );
  beamImpact.material.userData.isBeam = true;
  beamImpact.position.set(0, -beamLen / 2 + 0.4, 0.05);
  beamGroup.add(beamImpact);
  const beamFrom = new THREE.Vector3(2.7, 16.4, 2.2);
  const beamTo = new THREE.Vector3(-2.62, 4.85, 0.85);
  const beamDir = beamTo.clone().sub(beamFrom);
  beamGroup.position.copy(beamFrom.clone().add(beamDir.clone().multiplyScalar(0.5)));
  beamGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), beamDir.clone().normalize());
  beamGroup.userData.baseQuat = beamGroup.quaternion.clone();   // orientation anchor for local-axis sway
  beamGroup.renderOrder = 12;
  scene.add(beamGroup);
  const beamLight = new THREE.PointLight(0xFFD878, 0.0, 7.0, 1.4);
  beamLight.position.copy(beamTo).add(new THREE.Vector3(0, 1.15, 0.95));
  scene.add(beamLight);

  // ---------------- lights
  const hemi = new THREE.HemisphereLight(0x33415C, 0x05070C, 0.66); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xC9D6E8, 1.35); key.position.set(5.5, 11.0, 6.5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xA8C4DE, 1.12); rim.position.set(-6.0, 6.0, -3.5); scene.add(rim);
  const faceFill = new THREE.DirectionalLight(0x3A4763, 0.5); faceFill.position.set(2.0, 5.0, 9.0); scene.add(faceFill);
  const trophySpot = new THREE.PointLight(0xE3B04B, 0.0, 5.0, 1.7);
  trophySpot.position.set(3.35, 14.4, 1.3);
  scene.add(trophySpot);

  // ---------------- title card (THE QUIET FIX — text only, zero logos)
  const title = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 0.988),
    new THREE.MeshBasicMaterial({ map: titleTexture(), transparent: true, opacity: 0, depthWrite: false, fog: false })
  );
  title.position.set(0, 3.1, 1.6);
  title.renderOrder = 30;
  scene.add(title);

  // ---------------- ambient motes
  const moteCount = 34;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = -2.5 + hash01(i, 77) * 6.0;
    motePos[i * 3 + 1] = 2.0 + hash01(i, 78) * 9.5;
    motePos[i * 3 + 2] = -0.5 + hash01(i, 79) * 3.2;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({
    color: 0x8E99AB, size: 0.03, map: dotSpriteTexture(), alphaTest: 0.02, transparent: true, opacity: 0.32,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  scene.add(motes);

  return {
    scene, camera,
    hero, heroHandR, heroSpear, hammer, slungSpears,
    crowd, leader, leaderIndex,
    rungs, stations, cracks, flashes, burstPoints,
    beamGroup, beamMat, beamImpact, beamLight, blades,
    trophy, trophySpot, plinth, sky, title, motes, haze, wisps,
    hemi, key, rim, faceFill,
    hash01,
  };
}
