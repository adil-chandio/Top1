// film_planthopper_world.js — Monarch Cam · "Keede Ki Taangon Mein ASLI GEARS"
// Issus coleoptratus nymph · procedural micro-cinema world (no external assets)
// Every object here is generated from code: gear strips, legs, body, host stem, dust, adult ghost.

import * as THREE from 'three';

export const FPS = 30;
export const TOTAL_FRAMES = 2580; // 86.0 s

export const PALETTE = {
  obsidian: '#0D121A',
  slate: '#141D2B',
  amber: '#D98A32',
  cyan: '#3AD4BE',
  gold: '#F7C35F',
  coral: '#E86452',
  ink: '#EEF3FA',
};

const C = {
  obsidian: new THREE.Color(0x0d121a),
  slate: new THREE.Color(0x141d2b),
  amber: new THREE.Color(0xd98a32),
  cyan: new THREE.Color(0x3ad4be),
  gold: new THREE.Color(0xf7c35f),
  coral: new THREE.Color(0xe86452),
  ink: new THREE.Color(0xeef3fa),
};

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3);
const easeIn = (x) => Math.pow(clamp01(x), 3);
const easeInOut = (x) => {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
const lerp = (a, b, t) => a + (b - a) * t;

/** Seeded PRNG — deterministic across runs (no Math.random anywhere in the film). */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Real gear silhouette in polar space.
 * Issus specs (Burrows & Sutton 2013): 10-12 tapered teeth, ~200 um radius,
 * tooth 80 um root -> 30 um tip, 9 um thick, asymmetric (ratchets one way only),
 * fillet curve at the base (the same trick human gears use against shear).
 */
export function makeGearGeometry({
  teeth = 11,
  rRoot = 0.82,
  rTip = 1.0,
  thickness = 0.085,
  asymmetry = 0.62,
  samples = 26,
  holeRatio = 0.26,
} = {}) {
  const steps = teeth * samples;
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const period = ((a * teeth) / (Math.PI * 2)) % 1;
    // Asymmetric trapezoid: steep rise, wide crown, long filleted fall.
    const rise0 = 0.10;
    const rise1 = rise0 + lerp(0.14, 0.08, asymmetry);
    const crown1 = lerp(0.46, 0.40, asymmetry);
    const fall1 = crown1 + lerp(0.26, 0.36, asymmetry);
    let r;
    if (period < rise0) r = rRoot;
    else if (period < rise1) r = lerp(rRoot, rTip, smooth((period - rise0) / (rise1 - rise0)));
    else if (period < crown1) r = rTip;
    else if (period < fall1) r = lerp(rTip, rRoot, smooth((period - crown1) / (fall1 - crown1)));
    else r = rRoot;
    // base fillet: pull the last 6% of the fall curve inward smoothly
    if (period > fall1 && period < fall1 + 0.06) {
      const k = (period - fall1) / 0.06;
      r = lerp(rRoot, rRoot * 0.965, Math.sin(k * Math.PI) * 0.9);
    }
    pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
  }
  const shape = new THREE.Shape(pts);
  const hole = new THREE.Path();
  hole.absarc(0, 0, rRoot * holeRatio, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.16,
    bevelSize: thickness * 0.13,
    bevelSegments: 2,
    curveSegments: 3,
    steps: 1,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

function chitinMaterial() {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x7d4712),
    roughness: 0.26,
    metalness: 0.82,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0.05,
    flatShading: false,
  });
}

function makeDust(count = 1400, radius = 26, seed = 20261301) {
  const rnd = mulberry32(seed);
  const pos = new Float32Array(count * 3);
  const seedAttr = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const r = radius * Math.cbrt(rnd());
    const th = rnd() * Math.PI * 2;
    const ph = Math.acos(2 * rnd() - 1);
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = r * Math.cos(ph) * 0.55;
    pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    seedAttr[i] = rnd();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seedAttr, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0xf7c35f) },
      uOpacity: { value: 0.55 },
      uSize: { value: 2.4 },
      uPixelRatio: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime;
      uniform float uSize;
      uniform float uPixelRatio;
      varying float vSeed;
      void main() {
        vSeed = aSeed;
        vec3 p = position;
        float t = uTime * (0.05 + aSeed * 0.09);
        p.x += sin(t * 2.1 + aSeed * 31.0) * 0.55;
        p.y += cos(t * 1.7 + aSeed * 17.0) * 0.42 + sin(uTime * 0.12 + aSeed * 6.0) * 0.3;
        p.z += sin(t * 1.3 + aSeed * 53.0) * 0.5;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * uPixelRatio * (14.0 / max(0.001, -mv.z)) * (0.55 + aSeed);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vSeed;
      uniform vec3 uColor;
      uniform float uOpacity;
      void main() {
        vec2 d = gl_PointCoord - vec2(0.5);
        float r = length(d);
        if (r > 0.5) discard;
        float a = smoothstep(0.5, 0.0, r);
        a *= a;
        gl_FragColor = vec4(uColor * (0.7 + vSeed * 0.6), a * uOpacity);
      }
    `,
  });

  return new THREE.Points(geo, mat);
}

function makeLeg(material, { femurLen = 1.55, tibiaLen = 1.75, femurR = 0.075 } = {}) {
  const g = new THREE.Group();
  const seg = (len, r0, r1) => {
    const geo = new THREE.CylinderGeometry(r0, r1, len, 12, 1, false);
    geo.translate(0, -len / 2, 0);
    return new THREE.Mesh(geo, material);
  };
  const femur = seg(femurLen, femurR, femurR * 0.66);
  const tibia = seg(tibiaLen, femurR * 0.66, femurR * 0.30);
  const tarsus = seg(tibiaLen * 0.32, femurR * 0.30, femurR * 0.13);
  tibia.position.y = -femurLen;
  tarsus.position.y = -tibiaLen;
  const joint = new THREE.Mesh(new THREE.SphereGeometry(femurR * 1.05, 14, 10), material);
  joint.position.y = -femurLen;
  const knee = new THREE.Mesh(new THREE.SphereGeometry(femurR * 0.62, 12, 8), material);
  knee.position.y = -tibiaLen;
  g.add(femur, joint, tibia, knee, tarsus);
  g.userData = { femur, tibia, tarsus, joint };
  return g;
}

function makeEnvTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0.0, '#0a1018');
  bg.addColorStop(0.45, '#1d2730');
  bg.addColorStop(0.52, '#0e151d');
  bg.addColorStop(1.0, '#05080c');
  g.fillStyle = bg;
  g.fillRect(0, 0, 1024, 512);
  const blob = (x, y, r, col, a) => {
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, col.replace('ALPHA', a));
    rg.addColorStop(0.45, col.replace('ALPHA', a * 0.35));
    rg.addColorStop(1, col.replace('ALPHA', 0));
    g.fillStyle = rg;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  blob(300, 150, 300, 'rgba(255,196,128,ALPHA)', 1.0);
  blob(760, 210, 240, 'rgba(96,220,205,ALPHA)', 0.8);
  blob(520, 420, 300, 'rgba(120,130,150,ALPHA)', 0.22);
  blob(120, 330, 160, 'rgba(255,170,90,ALPHA)', 0.30);
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export async function createPlanthopperWorld(renderer) {
  const scene = new THREE.Scene();
  scene.background = C.obsidian.clone();
  scene.fog = new THREE.Fog(0x0d121a, 16, 42);

  // image-based lighting — without this, metalness 0.8 reads as black plastic
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromEquirectangular(makeEnvTexture());
  scene.environment = envRT.texture;
  scene.environmentIntensity = 1.15;

  // ---------- lighting: macro lab, amber key + cyan rim ----------
  const hemi = new THREE.HemisphereLight(0x33465c, 0x1a0f06, 0.95);
  scene.add(hemi);

  const key = new THREE.SpotLight(0xffb060, 46, 30, Math.PI * 0.22, 0.55, 1.6);
  key.position.set(3.2, 5.4, 3.0);
  key.target.position.set(0, 0, 0);
  scene.add(key, key.target);

  const rim = new THREE.SpotLight(0x3ad4be, 34, 34, Math.PI * 0.30, 0.7, 1.5);
  rim.position.set(-5.0, 1.6, -4.0);
  rim.target.position.set(0, 0, 0);
  scene.add(rim, rim.target);

  const fill = new THREE.DirectionalLight(0x93a4bb, 0.42);
  fill.position.set(-1.5, -2.0, 4.0);
  scene.add(fill);

  // specimen light — only used when the animal is on screen
  const spec = new THREE.SpotLight(0xffd6a0, 0, 26, Math.PI * 0.42, 0.6, 1.1);
  spec.position.set(2.4, 1.2, 6.2);
  spec.target.position.set(0, -3.4, 0);
  scene.add(spec, spec.target);

  // hard kicker for the specular glint on chitin
  const kick = new THREE.SpotLight(0xfff0d0, 26, 26, Math.PI * 0.12, 0.35, 1.4);
  kick.position.set(-1.6, 3.4, 5.2);
  kick.target.position.set(0, 0, 0);
  scene.add(kick, kick.target);

  // ---------- hero: the interlocking gear strip ----------
  const gearGroup = new THREE.Group();
  const matGear = chitinMaterial();
  const matGearB = chitinMaterial();
  matGearB.color = C.amber.clone().offsetHSL(0.02, -0.06, 0.06);

  const gearA = new THREE.Mesh(makeGearGeometry({ teeth: 11 }), matGear);
  const gearB = new THREE.Mesh(makeGearGeometry({ teeth: 11 }), matGearB);
  gearB.position.set(1.86, 0, 0);
  gearB.rotation.z = Math.PI / 11;

  // axle pins + a shallow chitin socket behind each gear (reads as "in the joint")
  const pinMat = new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 0.5, metalness: 0.85 });
  const pinGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.30, 20);
  const pinA = new THREE.Mesh(pinGeo, pinMat);
  pinA.rotation.x = Math.PI / 2;
  const pinB = pinA.clone();
  pinB.position.copy(gearB.position);
  gearGroup.add(gearA, gearB, pinA, pinB);

  // fillet-highlight ring used in Beat 7
  const filletRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.845, 0.012, 8, 180),
    new THREE.MeshBasicMaterial({ color: 0xf7c35f, transparent: true, opacity: 0 })
  );
  filletRing.position.z = 0.05;
  gearGroup.add(filletRing);

  // human/machine gear for the morph (straight, symmetric, steel)
  const humanGear = new THREE.Mesh(
    makeGearGeometry({ teeth: 14, rRoot: 0.86, rTip: 1.0, thickness: 0.14, asymmetry: 0.5, holeRatio: 0.34 }),
    new THREE.MeshStandardMaterial({ color: 0xc9d3de, roughness: 0.19, metalness: 0.88, envMapIntensity: 1.6, transparent: true, opacity: 1 })
  );
  humanGear.position.copy(gearA.position);

  const rigRoot = new THREE.Group();
  rigRoot.add(gearGroup);
  scene.add(rigRoot);

  // ---------- creature: Issus coleoptratus nymph ----------
  let legL, legR;
  const creature = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x6d5228), roughness: 0.44, metalness: 0.32, envMapIntensity: 1.25,
    emissive: new THREE.Color(0x1c1005), emissiveIntensity: 0.45,
  });
  const shellMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x8a6a34), roughness: 0.30, metalness: 0.55,
    emissive: new THREE.Color(0x140b03), emissiveIntensity: 0.5,
  });

  // stocky, blunt head — Issus is wedge-shaped, not a smooth egg
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 26), bodyMat);
  body.scale.set(1.10, 0.80, 0.70);

  // pronotum (the shield over the thorax) — the ridge that makes it read as a planthopper
  const pronotum = new THREE.Mesh(new THREE.SphereGeometry(0.62, 28, 20), shellMat);
  pronotum.position.set(0.34, 0.30, 0);
  pronotum.scale.set(0.95, 0.62, 1.02);

  // head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.40, 24, 18), shellMat);
  head.position.set(1.05, 0.02, 0);
  head.scale.set(1.05, 0.92, 0.92);

  // compound eyes
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x120f0c, roughness: 0.12, metalness: 0.9, envMapIntensity: 1.8 });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), eyeMat);
  const eyeR = eyeL.clone();
  eyeL.position.set(1.34, 0.10, 0.26);
  eyeR.position.set(1.34, 0.10, -0.26);

  // segmented abdomen: three descending rings
  const abdomen = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const seg = new THREE.Mesh(new THREE.SphereGeometry(0.58 - i * 0.10, 22, 14), bodyMat);
    seg.position.set(-0.85 - i * 0.42, -0.06 + i * 0.03, 0);
    seg.scale.set(0.72, 0.62, 0.86 - i * 0.09);
    abdomen.add(seg);
  }

  // antennae
  const antMat = new THREE.MeshStandardMaterial({ color: 0x3a2c16, roughness: 0.7, metalness: 0.2 });
  const antennae = new THREE.Group();
  for (const sgn of [1, -1]) {
    const a = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.008, 1.15, 8), antMat);
    a.position.set(1.45, 0.16, 0.18 * sgn);
    a.rotation.z = -0.9;
    a.rotation.x = 0.35 * sgn;
    antennae.add(a);
  }

  // six legs — hind pair is the big one (the jumper)
  const legs = [];
  const legSpec = [
    { z: 0.44, x: 0.52, y: -0.30, s: 0.72 },   // front
    { z: 0.56, x: 0.20, y: -0.34, s: 0.86 },   // mid
    { z: 0.62, x: 0.10, y: -0.42, s: 1.55 },   // hind (geared)
  ];
  for (const side of [1, -1]) {
    for (const sp of legSpec) {
      const leg = makeLeg(sp.s > 1 ? shellMat : bodyMat, sp.s > 1
        ? { femurLen: 1.55, tibiaLen: 1.85, femurR: 0.082 }
        : { femurLen: 1.05 * sp.s, tibiaLen: 1.15 * sp.s, femurR: 0.048 });
      leg.position.set(sp.x, sp.y, sp.z * side);
      leg.rotation.z = sp.s > 1 ? -0.30 : -0.55;
      leg.rotation.x = 0.28 * side;
      leg.userData.hind = sp.s > 1;
      legs.push(leg);
      creature.add(leg);
    }
  }
  legL = legs.find((l) => l.userData.hind && l.position.z > 0);
  legR = legs.find((l) => l.userData.hind && l.position.z < 0);

  creature.add(body, pronotum, head, eyeL, eyeR, abdomen, antennae);
  creature.position.set(0, -3.4, 0);
  creature.scale.setScalar(0.62);
  scene.add(creature);

  // separation glow behind the specimen so it never sinks into the void
  const sepTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(58,212,190,0.55)');
    gr.addColorStop(0.35, 'rgba(40,120,140,0.20)');
    gr.addColorStop(1, 'rgba(20,60,80,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  })();
  const sep = new THREE.Sprite(new THREE.SpriteMaterial({ map: sepTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  sep.scale.set(9, 6, 1);
  sep.position.set(0, -3.4, -2.6);
  scene.add(sep);

  // ---------- host stem (the plant it sits on) ----------
  const stemGeo = new THREE.CylinderGeometry(0.42, 0.5, 16, 20, 1, true);
  const stemMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x0e130c), roughness: 0.9, metalness: 0.05, side: THREE.DoubleSide,
  });
  const stem = new THREE.Mesh(stemGeo, stemMat);
  stem.rotation.z = 0.06;
  stem.position.set(-4.2, -9.5, -2.6);
  scene.add(stem);

  // ---------- stage plate (specimen slab) ----------
  const plate = new THREE.Mesh(
    new THREE.CircleGeometry(9, 64),
    new THREE.MeshStandardMaterial({ color: 0x05080d, roughness: 0.95, metalness: 0.05 })
  );
  plate.rotation.x = -Math.PI / 2;
  plate.position.y = -5.6;
  scene.add(plate);

  // ---------- falling teeth pool (moult) ----------
  const toothGeo = makeGearGeometry({ teeth: 11 });
  const teeth = [];
  const toothMat = new THREE.MeshStandardMaterial({
    color: C.amber.clone(), roughness: 0.4, metalness: 0.55,
    transparent: true, opacity: 1, emissive: new THREE.Color(0x2a1204), emissiveIntensity: 0.3,
  });
  for (let i = 0; i < 11; i++) {
    const t = new THREE.Mesh(toothGeo, toothMat.clone());
    t.visible = false;
    t.scale.setScalar(0.13);
    scene.add(t);
    teeth.push(t);
  }

  // ---------- jump arc (dotted) ----------
  const arcPts = [];
  for (let i = 0; i <= 90; i++) {
    const u = i / 90;
    arcPts.push(new THREE.Vector3(lerp(-3.2, 7.4, u), lerp(0, 0, u) + Math.sin(u * Math.PI) * 6.6, 0));
  }
  const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPts);
  const arc = new THREE.Line(arcGeo, new THREE.LineDashedMaterial({
    color: 0xf7c35f, dashSize: 0.16, gapSize: 0.12, transparent: true, opacity: 0,
  }));
  arc.computeLineDistances();
  arc.position.set(0, -3.4, 0);
  scene.add(arc);

  // ---------- dust ----------
  const dust = makeDust();
  scene.add(dust);

  // ---------- glow sprite for the gear "energy" beat ----------
  const glowTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,214,140,1)');
    grad.addColorStop(0.35, 'rgba(217,138,50,0.55)');
    grad.addColorStop(1, 'rgba(217,138,50,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xffffff, transparent: true, opacity: 0.0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  glow.scale.set(6, 6, 1);
  glow.position.copy(gearA.position);
  scene.add(glow);

  // =====================================================================
  //  BEAT STATE MACHINE — visibility, pose, per-beat object ownership
  // =====================================================================
  const tmpV = new THREE.Vector3();

  function setGearSpin(angleA, angleB) {
    gearA.rotation.z = angleA;
    gearB.rotation.z = angleB;
  }

  function setGearScale(s) {
    rigRoot.scale.setScalar(s);
  }

  function placeRig(x, y, z) {
    rigRoot.position.set(x, y, z);
  }

  /**
   * state = { beat, local, frame, tSec, gearSpin, gearTilt, bodyYaw, jumpU, ... }
   * The director computes the numbers; the world only applies them.
   */
  function evaluate(state) {
    const { beat } = state;

    // --- default visibility ---
    const gearVisible = beat === 1 || beat === 3 || beat === 5 || beat === 7 || beat === 8 || beat === 2;
    rigRoot.visible = gearVisible;
    creature.visible = beat === 2 || beat === 4 || beat === 6 || beat === 5;
    stem.visible = beat === 2 || beat === 4;
    plate.visible = beat === 2 || beat === 4 || beat === 6;

    // --- gear motion ---
    const spin = state.gearSpin ?? 0;
    const jitter = state.gearJitter ?? 0;
    setGearSpin(spin, -spin + Math.PI / 11 + jitter * Math.sin(state.frame * 2.7));
    setGearScale(state.gearScale ?? 1);
    placeRig(state.rigX ?? 0, state.rigY ?? 0, state.rigZ ?? 0);
    rigRoot.rotation.x = state.rigPitch ?? 0;
    rigRoot.rotation.y = state.rigYaw ?? 0;
    rigRoot.rotation.z = state.rigRoll ?? 0;

    // material glow: the gear "charges up" during sync moments
    const heat = state.gearHeat ?? 0;
    for (const m of [matGear, matGearB]) {
      m.emissiveIntensity = 0.05 + heat * 0.85;
      m.emissive.copy(C.amber).multiplyScalar(0.18 + heat * 0.55);
    }
    filletRing.material.opacity = state.fillet ?? 0;
    filletRing.rotation.z = spin;

    glow.material.opacity = Math.min(0.42, state.glow ?? 0);
    glow.position.set(
      rigRoot.position.x + (state.glowX ?? 0),
      rigRoot.position.y + (state.glowY ?? 0),
      rigRoot.position.z + (state.glowZ ?? 0)
    );
    glow.scale.setScalar((state.glowScale ?? 6));

    // human gear morph (beat 7)
    const morph = state.humanMorph ?? 0;
    humanGear.visible = morph > 0.001;
    humanGear.material.opacity = morph;
    humanGear.scale.setScalar(1.0 + (1 - morph) * 0.06);
    humanGear.position.set(state.rigX ?? 0, state.rigY ?? 0, state.rigZ ?? 0);
    humanGear.rotation.z = spin * 0.6 + (1 - morrow(morph)) * 2.4;
    matGear.opacity = 1;
    matGear.transparent = false;
    gearA.visible = morph < 0.999;
    gearB.visible = morph < 0.999;
    pinA.visible = pinB.visible = morph < 0.999;

    // --- creature ---
    creature.position.set(state.bodyX ?? 0, state.bodyY ?? -3.4, state.bodyZ ?? 0);
    creature.rotation.y = state.bodyYaw ?? 0;
    creature.rotation.z = state.bodyRoll ?? 0;
    body.scale.set(1.15, 0.78, 0.72);
    const crouch = state.crouch ?? 0;
    const kickAmt = state.kick ?? 0;
    for (const l of legs) {
      const side = l.position.z > 0 ? 1 : -1;
      if (l.userData.hind) {
        l.rotation.x = 0.28 * side + lerp(0, -0.55, crouch);
        l.rotation.z = -0.30 + (state.legSpread ?? 0) * 0.20 * side;
        l.userData.tibia.rotation.x = -0.95 - kickAmt * 1.25;
      } else {
        l.rotation.x = 0.28 * side + Math.sin(state.tSec * 1.1 + side) * 0.03;
      }
    }
    sep.material.opacity = state.sepOpacity ?? 0;

    // gear strips ride on the femurs during beats 2/4/6
    const stripOnLeg = beat === 2 || beat === 4 || beat === 6;
    if (stripOnLeg) {
      rigRoot.visible = state.showLegGears ?? true;
      rigRoot.scale.setScalar(state.legGearScale ?? 0.26);
      // creature-local leg offsets applied in WORLD space (creature sits at bodyY)
      const bx = state.bodyX ?? 0, by = state.bodyY ?? -3.4, bz = state.bodyZ ?? 0;
      placeRig(bx + 0.10, by - 1.55, bz + 0.58);
      rigRoot.rotation.set(0.25, 0.55, 0.2);
    }

    // falling teeth (beat 5 moult)
    const fall = state.toothFall; // array of {x,y,z,rx,ry,rz,o,s} or null
    for (let i = 0; i < teeth.length; i++) {
      const t = teeth[i];
      const d = fall ? fall[i] : null;
      if (!d) { t.visible = false; continue; }
      t.visible = d.o > 0.002;
      t.position.set(d.x, d.y, d.z);
      t.rotation.set(d.rx, d.ry, d.rz);
      t.scale.setScalar(d.s);
      t.material.opacity = d.o;
      t.material.color.copy(C.amber).lerp(new THREE.Color(0x8b93a0), d.grey ?? 0);
      t.material.emissiveIntensity = 0.3 * d.o;
    }

    // arc
    arc.material.opacity = state.arcOpacity ?? 0;
    arc.visible = (state.arcOpacity ?? 0) > 0.002;
    arc.scale.setScalar(state.arcScale ?? 1);

    // ambience
    dust.material.uniforms.uTime.value = state.tSec;
    dust.material.uniforms.uOpacity.value = state.dustOpacity ?? 0.5;
    dust.material.uniforms.uColor.value.copy(C.gold);
    key.intensity = state.keyIntensity ?? 46;
    rim.intensity = state.rimIntensity ?? 34;
    kick.intensity = state.kickIntensity ?? 22;
    spec.intensity = state.specIntensity ?? 0;
    const kt = state.lightTarget;
    if (kt) {
      key.target.position.set(kt[0], kt[1], kt[2]);
      rim.target.position.set(kt[0], kt[1], kt[2]);
      kick.target.position.set(kt[0], kt[1], kt[2]);
      spec.target.position.set(kt[0], kt[1], kt[2]);
      key.target.updateMatrixWorld();
      rim.target.updateMatrixWorld();
      kick.target.updateMatrixWorld();
      spec.target.updateMatrixWorld();
    }
    scene.fog.near = state.fogNear ?? 16;
    scene.fog.far = state.fogFar ?? 42;

    return { gearGroup, creature };
  }

  // small helper so the morph line stays readable
  function morrow(m) { return clamp01(m * 1.6); }

  return {
    scene,
    evaluate,
    parts: { gearA, gearB, rigRoot, gearGroup, creature, body, legL, legR, dust, arc, teeth, humanGear, filletRing, glow, key, rim },
    PALETTE,
  };
}
