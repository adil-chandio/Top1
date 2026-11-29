import * as THREE from 'three';
import {
  mulberry32,
  buildNormalFromCanvas,
  buildWoodPlankTexture,
  GLM,
  buildLoftGeometry,
  createGroundContactAO,
  createTexelSnappedShadowRig,
  createVolumetricLightBlade,
  createLoopLockedDustMotes,
  createImpactShockwaveRing,
} from '/tools/monarch-v6-imax-sdk/index.js';
import {
  makeGlbPbrMaterial,
  applyGlbPbrMaterial,
  extractFirstGeometry,
  loadGlbAsset,
} from './v8_glb_pbr.js';
import VOICE_LOCK from './voice-lock-hen-egg-ultra-v7.json';

/**
 * MONARCH CAM V8.0 AUTONOMOUS `.glb` + `240 Hz` REAL PHYSICS EDITION
 * "This Egg Took Twenty-Five Hours to Build" (`monarch-cam-hen-egg-ultra-v7`)
 *
 * 100% Genuine Binary glTF 2.0 `.glb` 3D Assets + `cannon-es` `240 Hz` Rigid-Body Physics:
 *   1. `timber_coop_barn.glb`         — Beveled oak planks, slatted cedar wall, knee braces & forged iron bolts
 *   2. `living_hen_sdf.glb`           — Seamless Marching-Cubes SDF hen + 9 articulated anatomical nodes
 *   3. `hero_egg_and_chronometer.glb` — Microporous prolate-ovoid egg + machined brass 25h chronometer & crystal
 *   4. `factory_stamper_gantry.glb`   — CNC steel gantry + 3 spring-hinged claws (`240 Hz` hard-stop recoil)
 *   5. `brass_balance_scale.glb`      — Hinged brass beam + pendular pans + `96` colliding `cannon-es` stones + egg drop
 *   6. `hen_internal_anatomy.glb`     — SDF 4-chamber beating heart, F1-F5 ovarian follicles & ~65cm left oviduct
 *   7. `femur_skeleton_xray.glb`      — `30,916`-tri SDF femur with smooth CSG marrow window + fused pelvis/spine
 */

export const FPS = 30;
export const DURATION = 34.0;
export const TOTAL_FRAMES = 1020;

const S02_START_F = VOICE_LOCK.shots.find((s) => s.id === 'S02')?.f0 ?? 102;
const S08_START_F = VOICE_LOCK.shots.find((s) => s.id === 'S08')?.f0 ?? 564;

// =============================================================================
// 1. PROCEDURAL HIGH-RES TEXTURES & SOBEL NORMAL MAPS
// =============================================================================
function buildSpeckledEggshellTextures(seed = 2501) {
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const rng = mulberry32(seed);

  const grad = ctx.createLinearGradient(0, 0, 0, S);
  grad.addColorStop(0.0, '#e8c8a5');
  grad.addColorStop(0.5, '#dcb388');
  grad.addColorStop(1.0, '#cfa276');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  for (let i = 0; i < 120; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const r = 14 + rng() * 44;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    const light = rng() > 0.48;
    g.addColorStop(0.0, light ? 'rgba(250, 236, 216, 0.16)' : 'rgba(156, 98, 58, 0.14)');
    g.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  for (let i = 0; i < 3800; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const r = 0.6 + rng() * 1.3;
    ctx.fillStyle = rng() > 0.35 ? 'rgba(118, 72, 42, 0.24)' : 'rgba(252, 240, 225, 0.20)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 360; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const r = 1.1 + Math.pow(rng(), 2.2) * 5.2;
    ctx.fillStyle = `rgba(${92 + Math.floor(rng() * 34)}, ${46 + Math.floor(rng() * 24)}, ${24 + Math.floor(rng() * 16)}, ${0.34 + rng() * 0.45})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.7 + rng() * 0.5), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const albedo = new THREE.CanvasTexture(cv);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  const normal = buildNormalFromCanvas(cv, 2.3, 512);
  return { albedo, normal };
}

function buildFeatherPlumageTextures(seed = 8812) {
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const rng = mulberry32(seed);

  ctx.fillStyle = '#7c341a';
  ctx.fillRect(0, 0, S, S);

  const rows = 14;
  const cols = 10;
  const rw = S / cols;
  const rh = S / rows;
  for (let r = -1; r <= rows; r++) {
    for (let c = -1; c <= cols; c++) {
      const cx = (c + (r % 2) * 0.5) * rw;
      const cy = r * rh;
      const shade = 0.82 + rng() * 0.34;
      const g = ctx.createRadialGradient(cx, cy - rh * 0.2, 2, cx, cy, rw * 0.85);
      g.addColorStop(0.0, `rgb(${Math.round(174 * shade)}, ${Math.round(82 * shade)}, ${Math.round(38 * shade)})`);
      g.addColorStop(0.72, `rgb(${Math.round(122 * shade)}, ${Math.round(48 * shade)}, ${Math.round(21 * shade)})`);
      g.addColorStop(1.0, `rgb(${Math.round(62 * shade)}, ${Math.round(22 * shade)}, ${Math.round(10 * shade)})`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rw * 0.62, rh * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(232, 158, 90, 0.30)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - rh * 0.65);
      ctx.lineTo(cx, cy + rh * 0.68);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(42, 14, 6, 0.26)';
      ctx.lineWidth = 0.9;
      for (let b = -4; b <= 4; b++) {
        const by = cy + b * (rh * 0.13);
        ctx.beginPath();
        ctx.moveTo(cx, by);
        ctx.lineTo(cx - rw * 0.48, by + rh * 0.16);
        ctx.moveTo(cx, by);
        ctx.lineTo(cx + rw * 0.48, by + rh * 0.16);
        ctx.stroke();
      }
    }
  }

  const albedo = new THREE.CanvasTexture(cv);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  const normal = buildNormalFromCanvas(cv, 2.9, 512);
  return { albedo, normal };
}

function buildMucosaTissueTextures(seed = 4409) {
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const rng = mulberry32(seed);

  ctx.fillStyle = '#c97478';
  ctx.fillRect(0, 0, S, S);

  for (let x = 0; x < S; x += 16) {
    const g = ctx.createLinearGradient(x, 0, x + 16, 0);
    g.addColorStop(0.0, 'rgba(132, 48, 56, 0.42)');
    g.addColorStop(0.5, 'rgba(246, 198, 196, 0.36)');
    g.addColorStop(1.0, 'rgba(132, 48, 56, 0.42)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 16, S);
  }

  ctx.strokeStyle = 'rgba(168, 36, 44, 0.30)';
  for (let i = 0; i < 85; i++) {
    let px = rng() * S;
    let py = rng() * S;
    ctx.lineWidth = 0.8 + rng() * 1.6;
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let s = 0; s < 5; s++) {
      px += (rng() - 0.5) * 38;
      py += 16 + rng() * 28;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  const albedo = new THREE.CanvasTexture(cv);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  const normal = buildNormalFromCanvas(cv, 2.6, 512);
  return { albedo, normal };
}

function build25HourChronometerTexture() {
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const cx = S * 0.5;
  const cy = S * 0.5;

  const g = ctx.createRadialGradient(cx, cy, 12, cx, cy, 240);
  gradStops: {
    g.addColorStop(0.0, '#fcf8ee');
    g.addColorStop(0.84, '#f0e3c8');
    g.addColorStop(1.0, '#cbb48c');
  }
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, 246, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#3b2b1d';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, 224, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(232, 169, 56, 0.58)';
  ctx.beginPath();
  ctx.arc(cx, cy, 198, -Math.PI * 0.5, -Math.PI * 0.5 + (3.0 / 25.0) * Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(217, 78, 52, 0.54)';
  ctx.beginPath();
  ctx.arc(cx, cy, 198, -Math.PI * 0.5 + (4.2 / 25.0) * Math.PI * 2, -Math.PI * 0.5 + (24.2 / 25.0) * Math.PI * 2);
  ctx.stroke();

  for (let h = 0; h < 25; h++) {
    const ang = -Math.PI * 0.5 + (h / 25.0) * Math.PI * 2;
    const major = (h % 5 === 0);
    const r0 = major ? 176 : 190;
    const r1 = 216;
    ctx.strokeStyle = '#2d2015';
    ctx.lineWidth = major ? 5.5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
    ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
    ctx.stroke();

    if (major) {
      const tx = cx + Math.cos(ang) * 146;
      const ty = cy + Math.sin(ang) * 146;
      ctx.fillStyle = h === 0 ? '#d94e34' : '#2b1e14';
      ctx.font = '700 32px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(h === 0 ? '25H' : `${h}`, tx, ty);
    }
  }

  ctx.fillStyle = '#5a3f28';
  ctx.font = '700 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('OVIDUCT CYCLE', cx, cy + 68);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPlaqueTexture(line1, line2, accentHex = '#e8a938') {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 192;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#241810';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 172);
  ctx.fillStyle = accentHex;
  ctx.font = '700 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(line1, 256, 84);
  ctx.fillStyle = '#f5ecde';
  ctx.font = '700 34px monospace';
  ctx.fillText(line2, 256, 142);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAvianEggGeometry(height = 0.64, radius = 0.235, rows = 44, cols = 48) {
  const rings = [];
  for (let r = 0; r < rows; r++) {
    const v = r / (rows - 1);
    const theta = v * Math.PI;
    const y = Math.cos(theta) * (height * 0.5);
    const asym = 1.0 - 0.145 * Math.cos(theta);
    const rad = Math.max(0.0015, Math.sin(theta) * radius * asym);
    const ring = [];
    for (let c = 0; c < cols; c++) {
      const phi = (c / cols) * Math.PI * 2;
      ring.push([Math.cos(phi) * rad, y, Math.sin(phi) * rad]);
    }
    rings.push(ring);
  }
  return buildLoftGeometry(rings, true, true);
}

function buildTubeAlongSpline(points, radiusFn, radialSegs = 24, tubularSegs = 64, capEnds = true) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const rings = [];
  for (let i = 0; i <= tubularSegs; i++) {
    const u = i / tubularSegs;
    const pt = curve.getPointAt(u);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const ring = [];
    for (let c = 0; c < radialSegs; c++) {
      const ang = (c / radialSegs) * Math.PI * 2;
      const rad = typeof radiusFn === 'function' ? radiusFn(u, ang) : radiusFn;
      const vx = pt.x + (N.x * Math.cos(ang) + B.x * Math.sin(ang)) * rad;
      const vy = pt.y + (N.y * Math.cos(ang) + B.y * Math.sin(ang)) * rad;
      const vz = pt.z + (N.z * Math.cos(ang) + B.z * Math.sin(ang)) * rad;
      ring.push([vx, vy, vz]);
    }
    rings.push(ring);
  }
  return { geo: buildLoftGeometry(rings, true, capEnds), curve };
}

// =============================================================================
// 2. LIVING `.glb` SDF HEN + `.glb` INTERNAL ANATOMY + SPRING-PENDULUM BIOMECHANICS
// =============================================================================
function buildLivingHenGlbRig(henGlb, anatomyGlb, featherTex, eggTex, mucosaTex) {
  const root = new THREE.Group();
  const breathGroup = new THREE.Group();
  root.add(breathGroup);

  const henNodes = henGlb.nodes;
  const anatNodes = anatomyGlb.nodes;

  // Apply GGX Metallic-Roughness + Baked Cavity-AO + Feather Normal Maps to all 9 `.glb` hen nodes!
  const torsoNode = henNodes.HenTorsoSDF;
  const leftWingNode = henNodes.HenLeftWing;
  const rightWingNode = henNodes.HenRightWing;
  const tailFanNode = henNodes.HenTailFan;
  const headNode = henNodes.HenHeadSDF;
  const combNode = henNodes.HenCombWattlesSDF;
  const beakNode = henNodes.HenKeratinBeak;
  const legsNode = henNodes.HenScaledLegs;
  const clawsNode = henNodes.HenKeratinClaws;

  applyGlbPbrMaterial(torsoNode, {
    color: '#ee7838',
    emissive: '#321005',
    metalness: 0.02,
    roughness: 0.52,
    subsurface: 0.46,
    map: featherTex.albedo,
    normalMap: featherTex.normal,
    normalScale: 0.58,
    mapRepeat: [2.6, 2.4],
    rimTint: [1.0, 0.72, 0.38],
    rimStrength: 0.36,
  });

  const wingOpts = {
    color: '#f28242',
    emissive: '#341106',
    metalness: 0.03,
    roughness: 0.48,
    subsurface: 0.42,
    map: featherTex.albedo,
    normalMap: featherTex.normal,
    normalScale: 0.54,
    mapRepeat: [2.0, 2.0],
    rimTint: [1.0, 0.76, 0.42],
    rimStrength: 0.38,
  };
  applyGlbPbrMaterial(leftWingNode, wingOpts);
  applyGlbPbrMaterial(rightWingNode, wingOpts);
  applyGlbPbrMaterial(tailFanNode, { ...wingOpts, color: '#d8622b', roughness: 0.50 });

  applyGlbPbrMaterial(headNode, {
    color: '#f07c3e',
    emissive: '#341106',
    metalness: 0.02,
    roughness: 0.50,
    subsurface: 0.44,
    map: featherTex.albedo,
    normalMap: featherTex.normal,
    normalScale: 0.44,
    mapRepeat: [1.8, 1.8],
    rimTint: [1.0, 0.74, 0.40],
    rimStrength: 0.16,
  });

  applyGlbPbrMaterial(combNode, {
    color: '#cf2428',
    emissive: '#380608',
    metalness: 0.02,
    roughness: 0.32,
    clearcoat: 0.45,
    subsurface: 0.72,
    rimTint: [1.0, 0.36, 0.30],
    rimStrength: 0.54,
  });

  applyGlbPbrMaterial(beakNode, {
    color: '#e2b25e',
    metalness: 0.06,
    roughness: 0.26,
    clearcoat: 0.55,
    subsurface: 0.20,
    rimTint: [1.0, 0.90, 0.66],
    rimStrength: 0.32,
  });

  applyGlbPbrMaterial(legsNode, {
    color: '#dba048',
    metalness: 0.04,
    roughness: 0.40,
    subsurface: 0.14,
    rimTint: [0.95, 0.76, 0.42],
    rimStrength: 0.26,
  });
  applyGlbPbrMaterial(clawsNode, {
    color: '#4a3828',
    metalness: 0.08,
    roughness: 0.32,
    clearcoat: 0.40,
  });

  // Ground legs stay planted on the oak bench while thorax breathes & shifts weight!
  root.add(legsNode, clawsNode);

  // Tail pivot for subtle inertial pitch counterbalance
  const tailPivot = new THREE.Group();
  tailPivot.position.set(1.02, 1.76, 0.0);
  tailFanNode.position.set(-1.02, -1.76, 0.0);
  tailPivot.add(tailFanNode);

  breathGroup.add(torsoNode, leftWingNode, rightWingNode, tailPivot);

  // Articulated Avian Neck + Head + Secondary Wattle/Comb Spring Pivot (`[-0.74, 2.26, 0]`)!
  const neckPivot = new THREE.Group();
  neckPivot.position.set(-0.66, 1.92, 0.0);
  breathGroup.add(neckPivot);

  const headPivot = new THREE.Group();
  headPivot.position.set(-0.08, 0.34, 0.0); // Seated seamlessly inside the SDF neck top!
  headNode.position.set(0, 0, 0);
  beakNode.position.set(0, 0, 0);
  headPivot.add(headNode, beakNode);

  // Secondary inertial spring pivot for comb & wattles!
  const combSpringPivot = new THREE.Group();
  combSpringPivot.position.set(0, 0, 0);
  combNode.position.set(0, 0, 0);
  combSpringPivot.add(combNode);
  headPivot.add(combSpringPivot);

  // Crisp glossy obsidian avian eyes + amber iris rings + blinking upper/lower eyelids!
  const matObsidianEye = makeGlbPbrMaterial({ color: '#0d0a09', metalness: 0.08, roughness: 0.08, clearcoat: 0.95 });
  const matGoldenIris = makeGlbPbrMaterial({ color: '#e69424', emissive: '#281402', roughness: 0.25, clearcoat: 0.75 });
  const matEyelid = makeGlbPbrMaterial({ color: '#d47e5c', roughness: 0.55, subsurface: 0.35 });
  const eyelids = [];
  for (const zs of [-1, 1]) {
    const eyeGrp = new THREE.Group();
    eyeGrp.position.set(-0.08, 0.05, zs * 0.168);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.038, 16, 14), matGoldenIris);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 12), matObsidianEye);
    pupil.position.set(-0.008, 0.0, zs * 0.015);
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.043, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), matEyelid);
    lid.scale.set(1.0, 0.08, 1.0);
    eyeGrp.add(iris, pupil, lid);
    headPivot.add(eyeGrp);
    eyelids.push(lid);
  }
  neckPivot.add(headPivot);

  // ===========================================================================
  // S04 `.glb` INTERNAL ANATOMY (`hen_internal_anatomy.glb`)!
  // ===========================================================================
  const cutawayGroup = new THREE.Group();
  cutawayGroup.visible = false;
  breathGroup.add(cutawayGroup);

  // Recessed dark-crimson sagittal thoracic window behind heart, follicles & coiled oviduct!
  const cavityBackdrop = new THREE.Mesh(
    new THREE.SphereGeometry(0.54, 28, 22),
    makeGlbPbrMaterial({ color: '#2b090d', emissive: '#100204', roughness: 0.78, subsurface: 0.15 })
  );
  cavityBackdrop.position.set(0.14, 1.52, 0.16);
  cavityBackdrop.scale.set(1.32, 0.86, 0.14);
  cutawayGroup.add(cavityBackdrop);

  const avianHeart = anatNodes.AvianHeartSDF;
  avianHeart.position.set(-0.38, 1.46, 0.34);
  applyGlbPbrMaterial(avianHeart, {
    color: '#d4222c',
    emissive: '#4a080d',
    roughness: 0.22,
    clearcoat: 0.88,
    subsurface: 0.58,
    rimTint: [1.0, 0.44, 0.38],
    rimStrength: 0.54,
  });

  const ribcageMesh = anatNodes.CutawayRibcage;
  ribcageMesh.position.z = 0.12;
  applyGlbPbrMaterial(ribcageMesh, {
    color: '#f2e7d4',
    emissive: '#1b140d',
    roughness: 0.36,
    subsurface: 0.18,
    rimTint: [1.0, 0.90, 0.72],
    rimStrength: 0.38,
  });

  const folliclesMesh = anatNodes.OvarianFolliclesSDF;
  folliclesMesh.position.z = 0.16;
  applyGlbPbrMaterial(folliclesMesh, {
    color: '#f8a220',
    emissive: '#582803',
    roughness: 0.18,
    clearcoat: 0.86,
    subsurface: 0.72,
    rimTint: [1.0, 0.86, 0.40],
    rimStrength: 0.56,
  });

  const oviductCutMesh = anatNodes.CoiledLeftOviduct;
  oviductCutMesh.position.z = 0.14;
  const matOviductCut = applyGlbPbrMaterial(oviductCutMesh, {
    color: '#f4c0c2',
    emissive: '#3e1418',
    roughness: 0.22,
    clearcoat: 0.86,
    subsurface: 0.65,
    map: mucosaTex.albedo,
    normalMap: mucosaTex.normal,
    normalScale: 0.45,
    transparent: true,
    opacity: 0.92,
    receiveShadow: false,
    rimTint: [1.0, 0.80, 0.70],
    rimStrength: 0.65,
  });
  oviductCutMesh.traverse((o) => { if (o.isMesh) { o.renderOrder = 14; o.castShadow = false; } });

  // Spline matching `CoiledLeftOviduct` (`+0.14` Z offset) for traveling luminous ovum!
  const oviductCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.14, 1.80, 0.38),
    new THREE.Vector3(-0.36, 1.66, 0.46),
    new THREE.Vector3(-0.18, 1.46, 0.54),
    new THREE.Vector3( 0.18, 1.58, 0.56),
    new THREE.Vector3( 0.44, 1.38, 0.52),
    new THREE.Vector3( 0.68, 1.48, 0.44),
    new THREE.Vector3( 0.84, 1.32, 0.34),
  ]);
  const cutawayTravelYolk = new THREE.Mesh(
    new THREE.SphereGeometry(0.088, 22, 18),
    makeGlbPbrMaterial({ color: '#ffb830', emissive: '#944a04', roughness: 0.18, clearcoat: 0.85, subsurface: 0.75 })
  );
  cutawayTravelYolk.renderOrder = 12;

  cutawayGroup.add(avianHeart, ribcageMesh, folliclesMesh, oviductCutMesh, cutawayTravelYolk);

  // Golden sagittal scan-plane ring wipe!
  const matScanRing = new THREE.MeshBasicMaterial({
    color: '#ffcf70',
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const scanPlaneRing = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.63, 48), matScanRing);
  scanPlaneRing.rotation.y = Math.PI * 0.5;
  scanPlaneRing.position.set(0.0, 1.50, 0.18);
  scanPlaneRing.renderOrder = 21;
  scanPlaneRing.visible = false;
  breathGroup.add(scanPlaneRing);

  function updateHen(time, cutawayOpen = 0.0, oviductTravelU = 0.25) {
    const w0 = (Math.PI * 2.0) / DURATION;
    const breath = Math.sin(10.0 * w0 * time);
    breathGroup.position.y = breath * 0.018;
    breathGroup.scale.set(1.0 + breath * 0.010, 1.0 + breath * 0.014, 1.0 + breath * 0.012);

    // Crisp avian micro-saccade head turn + inertial secondary comb/wattle lag + tail counterbalance!
    const saccadeQuant = Math.tanh(Math.sin(7.0 * w0 * time) * 3.2) * 0.16;
    const saccadeDelayed = Math.tanh(Math.sin(7.0 * w0 * (time - 0.075)) * 3.2) * 0.16;
    const headVel = saccadeQuant - saccadeDelayed;

    neckPivot.rotation.z = Math.sin(5.0 * w0 * time) * 0.045;
    headPivot.rotation.y = saccadeQuant + Math.sin(3.0 * w0 * time) * 0.08;
    headPivot.rotation.z = Math.cos(6.0 * w0 * time) * 0.05;
    // Secondary inertial lag on wattles/comb & tail!
    combSpringPivot.rotation.z = -headVel * 0.65 + Math.sin(14.0 * w0 * time) * 0.018;
    combSpringPivot.rotation.x = headVel * 0.45;
    tailPivot.rotation.z = -breath * 0.032 + Math.sin(5.0 * w0 * time) * 0.025;

    const rig = window.MONARCH_V7_RIG;
    const blink = rig ? rig.evalNaturalBlink(time, [1.4, 4.9, 5.18, 8.2, 19.6, 27.2, 31.2]) : 0.0;
    for (const lid of eyelids) {
      lid.scale.y = 0.08 + 0.92 * blink;
    }

    // S04 Sagittal Cutaway: Left wing folds smoothly up & torso parts to expose `.glb` internal anatomy!
    const cut = GLM.clamp(cutawayOpen, 0.0, 1.0);
    torsoNode.scale.z = 1.0 - 0.44 * cut;
    leftWingNode.position.set(0.0, cut * 0.56, -cut * 0.24);
    leftWingNode.rotation.x = -cut * 0.72;
    leftWingNode.visible = cut < 0.78;
    cutawayGroup.visible = cut > 0.02;

    if (cutawayGroup.visible) {
      if (matOviductCut) matOviductCut.uniforms.uOpacity.value = 0.90 * cut;
      const pt = oviductCurve.getPointAt(GLM.clamp(oviductTravelU, 0.04, 0.92));
      cutawayTravelYolk.position.copy(pt);
      const pulse = 1.0 + 0.15 * Math.pow(Math.max(0.0, Math.sin(time * Math.PI * 2.0 * 4.2)), 4.0);
      avianHeart.scale.setScalar(pulse);
      cutawayTravelYolk.scale.setScalar(1.0 + 0.12 * Math.sin(time * 9.0));

      if (cut > 0.03 && cut < 0.995) {
        scanPlaneRing.visible = true;
        scanPlaneRing.position.x = GLM.mix(-0.68, 0.94, cut);
        matScanRing.opacity = 0.72 * Math.sin(cut * Math.PI);
      } else {
        scanPlaneRing.visible = false;
      }
    } else {
      scanPlaneRing.visible = false;
    }
  }

  return {
    root,
    cutawayGroup,
    oviductCutMesh,
    scanPlaneRing,
    updateHen,
  };
}

// =============================================================================
// 3. MASTER V8.0 `.glb` + `240 Hz` `cannon-es` MULTI-SET WORLD FACTORY
// =============================================================================
export async function createHenEggUltraWorldV7(renderer) {
  const BASE = '/projects/monarch-cam-hen-egg-ultra-v7/assets_glb';
  const [
    barnGlb,
    henGlb,
    eggWatchGlb,
    gantryGlb,
    scaleGlb,
    anatomyGlb,
    femurGlb,
    physMeta,
    physBinBuf,
  ] = await Promise.all([
    loadGlbAsset(`${BASE}/timber_coop_barn.glb`),
    loadGlbAsset(`${BASE}/living_hen_sdf.glb`),
    loadGlbAsset(`${BASE}/hero_egg_and_chronometer.glb`),
    loadGlbAsset(`${BASE}/factory_stamper_gantry.glb`),
    loadGlbAsset(`${BASE}/brass_balance_scale.glb`),
    loadGlbAsset(`${BASE}/hen_internal_anatomy.glb`),
    loadGlbAsset(`${BASE}/femur_skeleton_xray.glb`),
    fetch(`${BASE}/physics_bake_v8.json`).then((r) => r.json()),
    fetch(`${BASE}/physics_bake_v8.bin`).then((r) => r.arrayBuffer()),
  ]);
  const physFloats = new Float32Array(physBinBuf);
  console.log(`[V8 GLB + 240Hz Physics] Loaded all 7 .glb assets & ${physMeta.s08Scale.frames} 240Hz frames!`);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#241810');

  const woodTex = buildWoodPlankTexture(4412);
  const eggTex = buildSpeckledEggshellTextures(2501);
  const featherTex = buildFeatherPlumageTextures(8812);
  const mucosaTex = buildMucosaTissueTextures(4409);
  const dialTex = build25HourChronometerTexture();

  // Warm morning sky / surgical X-ray dome
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color('#58402d') },
      uMidColor: { value: new THREE.Color('#9c724e') },
      uBotColor: { value: new THREE.Color('#2c1b11') },
      uXrayMode: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uBotColor;
      uniform float uXrayMode;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 warm = mix(uBotColor, mix(uMidColor, uTopColor, smoothstep(0.45, 0.95, h)), smoothstep(0.1, 0.55, h));
        vec3 xray = mix(vec3(0.03, 0.02, 0.025), vec3(0.11, 0.05, 0.055), smoothstep(0.2, 0.85, h));
        gl_FragColor = vec4(mix(warm, xray, uXrayMode), 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(65.0, 32, 24), skyMat));

  // ===========================================================================
  // SET 1: `coopRoot` — `.glb` TIMBER BARN, NEST, EGG, CHRONOMETER, GANTRY & SCALE
  // ===========================================================================
  const coopRoot = new THREE.Group();
  scene.add(coopRoot);

  // 1A. `timber_coop_barn.glb` Architecture (Beveled Oak Planks + Cedar Wall + Knee Braces + Wrought Iron Bolts)
  applyGlbPbrMaterial(barnGlb.nodes.OakWorktableBench, {
    color: '#8e603d',
    metalness: 0.02,
    roughness: 0.58,
    map: woodTex.albedo,
    normalMap: woodTex.normal,
    normalScale: 0.52,
    mapRepeat: [2.5, 2.0],
    rimTint: [0.96, 0.78, 0.54],
    rimStrength: 0.22,
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 2,
  });
  applyGlbPbrMaterial(barnGlb.nodes.CedarBarnStructure, {
    color: '#724a2d',
    metalness: 0.02,
    roughness: 0.64,
    map: woodTex.albedo,
    normalMap: woodTex.normal,
    normalScale: 0.46,
    mapRepeat: [3.2, 1.2],
    rimTint: [1.0, 0.80, 0.54],
    rimStrength: 0.24,
  });
  applyGlbPbrMaterial(barnGlb.nodes.ForgedIronBolts, {
    color: '#34383e',
    metalness: 0.88,
    roughness: 0.34,
    envIntensity: 1.15,
  });
  coopRoot.add(barnGlb.scene);

  const sunWindowGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(16.0, 7.5),
    new THREE.MeshBasicMaterial({ color: '#ffecd0' })
  );
  sunWindowGlow.position.set(0, 3.5, -3.48);
  coopRoot.add(sunWindowGlow);

  // 1B. Woven Golden Oat-Straw Nest + `.glb` `HeroAvianEgg`!
  const nestGroup = new THREE.Group();
  nestGroup.position.set(0.0, 0.01, 0.36);
  coopRoot.add(nestGroup);

  const nestAO = createGroundContactAO(2.4, 2.2, 0.54);
  nestAO.position.set(0, 0.008, 0);
  nestGroup.add(nestAO);

  const matStraw = makeGlbPbrMaterial({
    color: '#dfb464',
    metalness: 0.02,
    roughness: 0.48,
    subsurface: 0.32,
    rimTint: [1.0, 0.88, 0.55],
    rimStrength: 0.44,
  });
  const strawStalkGeo = buildTubeAlongSpline(
    [[-0.52, 0.02, 0], [-0.16, 0.06, 0.06], [0.22, 0.05, -0.04], [0.54, 0.01, 0.02]],
    (u) => GLM.mix(0.022, 0.010, Math.abs(u - 0.5) * 1.4),
    8, 14, true
  ).geo;
  const strawInst = new THREE.InstancedMesh(strawStalkGeo, matStraw, 190);
  const rngStraw = mulberry32(31415);
  const sDummy = new THREE.Object3D();
  for (let i = 0; i < 190; i++) {
    const ang = (i / 190) * Math.PI * 2 + (rngStraw() - 0.5) * 0.25;
    const rad = 0.32 + Math.pow(rngStraw(), 0.65) * 0.72;
    const rimLift = GLM.smoothstep(0.35, 0.95, rad) * 0.20;
    sDummy.position.set(Math.cos(ang) * rad, 0.03 + rimLift + rngStraw() * 0.08, Math.sin(ang) * rad * 0.88);
    sDummy.rotation.set((rngStraw() - 0.5) * 0.28, -ang + Math.PI * 0.5 + (rngStraw() - 0.5) * 0.45, (rngStraw() - 0.5) * 0.26);
    sDummy.scale.setScalar(0.72 + rngStraw() * 0.58);
    sDummy.updateMatrix();
    strawInst.setMatrixAt(i, sDummy.matrix);
  }
  strawInst.instanceMatrix.needsUpdate = true;
  nestGroup.add(strawInst);

  // Genuine `.glb` `HeroAvianEgg` (with microporous vertex relief + baked AO + porcelain clearcoat)!
  const heroEggGeo = extractFirstGeometry(eggWatchGlb.nodes.HeroAvianEgg);
  const heroEgg = eggWatchGlb.nodes.HeroAvianEgg;
  const matHeroEgg = applyGlbPbrMaterial(heroEgg, {
    color: '#efd8bf',
    metalness: 0.02,
    roughness: 0.36,
    clearcoat: 0.32,
    subsurface: 0.34,
    map: eggTex.albedo,
    normalMap: eggTex.normal,
    normalScale: 0.42,
    rimTint: [1.0, 0.86, 0.62],
    rimStrength: 0.42,
  });
  heroEgg.position.set(0.02, 0.30, 0.02);
  heroEgg.rotation.set(0.10, 0.25, -1.16);
  heroEgg.traverse((o) => { if (o.isMesh) o.renderOrder = 5; });
  nestGroup.add(heroEgg);

  // Subtle loop-locked rising morning warmth wisps
  const matWarmthWisp = new THREE.MeshBasicMaterial({
    color: '#ffeed2',
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const warmthWisps = [];
  for (let w = 0; w < 3; w++) {
    const wPts = [];
    for (let k = 0; k <= 18; k++) {
      const s = k / 18;
      const a = w * 2.1 + s * Math.PI * 2.0;
      wPts.push([0.02 + Math.cos(a) * 0.09 * s, 0.44 + s * 0.62, 0.02 + Math.sin(a) * 0.08 * s]);
    }
    const wm = new THREE.Mesh(
      buildTubeAlongSpline(wPts, (u) => Math.sin(u * Math.PI) * 0.022 + 0.004, 8, 22, false).geo,
      matWarmthWisp
    );
    wm.renderOrder = 21;
    wm.castShadow = false;
    nestGroup.add(wm);
    warmthWisps.push(wm);
  }

  // 1C. `.glb` Machined Solid-Brass `25-Hour` Chronometer (`hero_egg_and_chronometer.glb`)!
  const watchGroup = new THREE.Group();
  watchGroup.position.set(-0.54, 0.35, 0.72);
  watchGroup.rotation.set(-0.52, 0.28, 0.10);
  coopRoot.add(watchGroup);

  const watchCase = eggWatchGlb.nodes.ChronometerBrassCase;
  applyGlbPbrMaterial(watchCase, {
    color: '#d8a242',
    metalness: 0.88,
    roughness: 0.20,
    clearcoat: 0.35,
    envIntensity: 1.25,
    rimTint: [1.0, 0.88, 0.50],
    rimStrength: 0.38,
  });

  const watchDial = new THREE.Mesh(
    new THREE.CircleGeometry(0.244, 48),
    makeGlbPbrMaterial({ color: '#ffffff', map: dialTex, roughness: 0.30, clearcoat: 0.25 })
  );
  watchDial.position.z = 0.0468;

  const matWatchArc = new THREE.MeshBasicMaterial({
    color: '#ffb938',
    transparent: true,
    opacity: 0.50,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const watchSweepRing = new THREE.Mesh(new THREE.RingGeometry(0.168, 0.194, 48), matWatchArc);
  watchSweepRing.position.z = 0.0488;
  watchSweepRing.renderOrder = 21;

  const watchHandPivot = new THREE.Group();
  const watchSpadeHand = eggWatchGlb.nodes.WatchSpadeHand;
  applyGlbPbrMaterial(watchSpadeHand, {
    color: '#1b2c44',
    metalness: 0.90,
    roughness: 0.18,
    envIntensity: 1.2,
  });
  watchHandPivot.add(watchSpadeHand);

  const watchCrystal = eggWatchGlb.nodes.WatchSapphireCrystal;
  applyGlbPbrMaterial(watchCrystal, {
    color: '#f4f9ff',
    metalness: 0.02,
    roughness: 0.08,
    clearcoat: 0.35,
    transparent: true,
    opacity: 0.08,
    receiveShadow: false,
    envIntensity: 0.55,
  });
  watchCrystal.traverse((o) => { if (o.isMesh) { o.renderOrder = 20; o.castShadow = false; } });

  watchGroup.add(watchCase, watchDial, watchSweepRing, watchHandPivot, watchCrystal);

  // 1D. S02 `.glb` CNC Brushed-Steel Factory Gantry + `240 Hz` Spring-Loaded Claw Physics (`factory_stamper_gantry.glb`)!
  const factoryFoilGroup = new THREE.Group();
  factoryFoilGroup.position.set(0.02, 0.32, 0.38);
  factoryFoilGroup.visible = false;
  coopRoot.add(factoryFoilGroup);

  const gantryHead = gantryGlb.nodes.SteelGantryHead;
  applyGlbPbrMaterial(gantryHead, {
    color: '#8896a4',
    metalness: 0.88,
    roughness: 0.25,
    clearcoat: 0.25,
    envIntensity: 1.25,
    rimTint: [0.80, 0.90, 1.0],
    rimStrength: 0.42,
  });
  factoryFoilGroup.add(gantryHead);

  const clawTemplate = gantryGlb.nodes.RoboticCaliperClaw;
  applyGlbPbrMaterial(clawTemplate, {
    color: '#7a8896',
    metalness: 0.90,
    roughness: 0.22,
    envIntensity: 1.25,
  });
  const caliperClaws = [];
  for (let c = 0; c < 3; c++) {
    const yawGrp = new THREE.Group();
    yawGrp.rotation.y = (c / 3) * Math.PI * 2 + 0.52;
    const pinPivot = new THREE.Group();
    pinPivot.position.set(0.64, 0.0, 0.0);
    const clawInst = c === 0 ? clawTemplate : clawTemplate.clone(true);
    clawInst.position.set(0, 0, 0);
    pinPivot.add(clawInst);
    yawGrp.add(pinPivot);
    gantryHead.add(yawGrp);
    caliperClaws.push(pinPivot);
  }

  const matLaserScan = new THREE.MeshBasicMaterial({
    color: '#ff3b28',
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const laserScanRing = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.012, 10, 48), matLaserScan);
  laserScanRing.rotation.x = Math.PI * 0.5;
  laserScanRing.position.y = 0.04;
  laserScanRing.renderOrder = 21;
  factoryFoilGroup.add(laserScanRing);

  // 1E. Living `.glb` SDF Laying Hen + `.glb` Internal Anatomy (`henRig`)!
  const henRig = buildLivingHenGlbRig(henGlb, anatomyGlb, featherTex, eggTex, mucosaTex);
  henRig.root.position.set(0.18, 0.0, -0.58);
  henRig.root.rotation.y = 0.16;
  coopRoot.add(henRig.root);

  // 1F. S08 `.glb` Solid-Brass Balance Scale + `240 Hz` `cannon-es` Rigid-Body Physics (`brass_balance_scale.glb`)!
  const balanceScaleGroup = new THREE.Group();
  balanceScaleGroup.position.set(0.0, 0.01, 0.42);
  balanceScaleGroup.visible = false;
  coopRoot.add(balanceScaleGroup);

  const brassPbrOpts = {
    color: '#d8a242',
    metalness: 0.88,
    roughness: 0.22,
    clearcoat: 0.30,
    envIntensity: 1.25,
    rimTint: [1.0, 0.88, 0.50],
    rimStrength: 0.38,
  };
  const scaleStand = scaleGlb.nodes.ScaleStandStatic;
  const scaleBeam = scaleGlb.nodes.ScaleBeamHinged;
  const leftPanMesh = scaleGlb.nodes.ScalePanPendulum;
  const rightPanMesh = leftPanMesh.clone(true);
  const oakScoop = scaleGlb.nodes.OakFeedScoop;

  applyGlbPbrMaterial(scaleStand, brassPbrOpts);
  applyGlbPbrMaterial(scaleBeam, brassPbrOpts);
  applyGlbPbrMaterial(leftPanMesh, { ...brassPbrOpts, side: THREE.DoubleSide });
  applyGlbPbrMaterial(rightPanMesh, { ...brassPbrOpts, side: THREE.DoubleSide });
  applyGlbPbrMaterial(oakScoop, {
    color: '#8f5e3b',
    metalness: 0.03,
    roughness: 0.52,
    map: woodTex.albedo,
    normalMap: woodTex.normal,
    normalScale: 0.45,
  });

  // Dynamic rigid-body egg (`eggBody` in `cannon-es`) cloned from `HeroAvianEgg` `.glb` geometry!
  const scaleEggMesh = new THREE.Mesh(
    heroEggGeo,
    makeGlbPbrMaterial({
      color: '#efd8bf',
      metalness: 0.02,
      roughness: 0.34,
      clearcoat: 0.34,
      subsurface: 0.34,
      hasVertexAO: true,
      map: eggTex.albedo,
      normalMap: eggTex.normal,
      normalScale: 0.42,
      rimTint: [1.0, 0.86, 0.62],
      rimStrength: 0.42,
    })
  );
  scaleEggMesh.scale.setScalar(0.90);

  // `96` Individual Colliding `cannon-es` Limestone Grit Stones!
  const STONE_N = physMeta.s08Scale.stoneCount;
  const stoneRadii = physMeta.s08Scale.stoneRadii;
  const matLimestone = makeGlbPbrMaterial({
    color: '#e2dac8',
    metalness: 0.02,
    roughness: 0.62,
    subsurface: 0.12,
    rimTint: [1.0, 0.95, 0.86],
    rimStrength: 0.25,
  });
  const feedStoneInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.0, 1), matLimestone, STONE_N);

  const plaqueFeed = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.28, 0.05),
    makeGlbPbrMaterial({ color: '#ffffff', map: buildPlaqueTexture('DAILY FEED', '~2.0g Ca IN', '#e8a938'), roughness: 0.38 })
  );
  plaqueFeed.position.set(-1.00, 0.16, 0.38);
  plaqueFeed.rotation.x = -0.28;

  const plaqueShell = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.28, 0.05),
    makeGlbPbrMaterial({ color: '#ffffff', map: buildPlaqueTexture('1 EGGSHELL', '2.2g+ Ca PEAK', '#d94e34'), roughness: 0.38 })
  );
  plaqueShell.position.set(1.00, 0.16, 0.38);
  plaqueShell.rotation.x = -0.28;

  balanceScaleGroup.add(scaleStand, scaleBeam, leftPanMesh, rightPanMesh, oakScoop, scaleEggMesh, feedStoneInst, plaqueFeed, plaqueShell);

  // ===========================================================================
  // SET 2: `oviductRoot` — WET CLEARCOAT MAGNUM LUMEN, YOLK & CALCITE PALISADES
  // ===========================================================================
  const oviductRoot = new THREE.Group();
  oviductRoot.visible = false;
  scene.add(oviductRoot);

  const matLumenWall = makeGlbPbrMaterial({
    color: '#96363e',
    emissive: '#1e0609',
    metalness: 0.02,
    roughness: 0.24,
    clearcoat: 0.88,
    subsurface: 0.48,
    map: mucosaTex.albedo,
    normalMap: mucosaTex.normal,
    normalScale: 0.78,
    mapRepeat: [5.0, 4.0],
    rimTint: [1.0, 0.66, 0.58],
    rimStrength: 0.50,
    side: THREE.DoubleSide,
  });

  const lumenGroup = new THREE.Group();
  oviductRoot.add(lumenGroup);

  const lumenRings = [];
  const lumenRows = 56;
  const lumenCols = 44;
  for (let r = 0; r < lumenRows; r++) {
    const u = r / (lumenRows - 1);
    const x = GLM.mix(-3.6, 3.6, u);
    const yCurve = Math.sin(u * Math.PI * 1.4) * 0.20;
    const baseR = 2.25 - 0.38 * Math.exp(-Math.pow((u - 0.55) / 0.12, 2)) + 0.42 * Math.exp(-Math.pow((u - 0.76) / 0.15, 2));
    const ring = [];
    for (let c = 0; c < lumenCols; c++) {
      const ang = GLM.mix(Math.PI * 1.68, Math.PI * 0.32, c / (lumenCols - 1));
      const pleat = 1.0 + 0.12 * Math.cos(ang * 14.0 + u * 6.0);
      ring.push([x, yCurve + Math.sin(ang) * baseR * pleat, Math.cos(ang) * baseR * pleat - 0.35]);
    }
    lumenRings.push(ring);
  }
  lumenGroup.add(new THREE.Mesh(buildLoftGeometry(lumenRings, false, false), matLumenWall));

  const matMucosaFold = makeGlbPbrMaterial({
    color: '#bc4d54',
    emissive: '#26080b',
    roughness: 0.22,
    clearcoat: 0.88,
    subsurface: 0.52,
    rimTint: [1.0, 0.72, 0.64],
    rimStrength: 0.54,
  });
  for (let k = 0; k < 16; k++) {
    const u = (k + 0.5) / 16;
    const x = GLM.mix(-3.2, 3.0, u);
    const yC = Math.sin(u * Math.PI * 1.4) * 0.20;
    const rArch = 1.92 - 0.34 * Math.exp(-Math.pow((u - 0.55) / 0.12, 2)) + 0.36 * Math.exp(-Math.pow((u - 0.76) / 0.15, 2));
    const archPts = [];
    for (let s = 0; s <= 24; s++) {
      const ang = GLM.mix(Math.PI * 0.36, Math.PI * 1.64, s / 24);
      archPts.push([x + Math.sin(s * 0.5) * 0.04, yC + Math.sin(ang) * rArch, Math.cos(ang) * rArch - 0.32]);
    }
    lumenGroup.add(new THREE.Mesh(buildTubeAlongSpline(archPts, 0.075, 12, 28, false).geo, matMucosaFold));
  }

  const yolkAssembly = new THREE.Group();
  oviductRoot.add(yolkAssembly);

  const matVitellineYolk = makeGlbPbrMaterial({
    color: '#f69e1c',
    emissive: '#582802',
    roughness: 0.14,
    clearcoat: 0.92,
    subsurface: 0.76,
    rimTint: [1.0, 0.86, 0.38],
    rimStrength: 0.56,
  });
  const yolkCore = new THREE.Mesh(new THREE.SphereGeometry(0.42, 40, 36), matVitellineYolk);
  yolkCore.renderOrder = 5;
  yolkAssembly.add(yolkCore);

  const matChalaza = makeGlbPbrMaterial({
    color: '#f7f2e8',
    emissive: '#221e18',
    roughness: 0.28,
    clearcoat: 0.72,
    subsurface: 0.50,
  });
  const chalazaCords = [];
  for (const dir of [-1, 1]) {
    const chPts = [];
    for (let k = 0; k <= 24; k++) {
      const s = k / 24;
      const a = s * Math.PI * 4.5 * dir;
      const r = 0.045 * (1.0 - s * 0.65);
      chPts.push([dir * (0.38 + s * 0.52), Math.sin(a) * r, Math.cos(a) * r]);
    }
    const chMesh = new THREE.Mesh(buildTubeAlongSpline(chPts, (u) => GLM.mix(0.048, 0.016, u), 12, 28, true).geo, matChalaza);
    chMesh.renderOrder = 6;
    yolkAssembly.add(chMesh);
    chalazaCords.push(chMesh);
  }

  const matAlbumenShell = makeGlbPbrMaterial({
    color: '#fff6e4',
    emissive: '#262018',
    roughness: 0.12,
    clearcoat: 0.94,
    subsurface: 0.65,
    rimTint: [0.96, 0.94, 0.88],
    rimStrength: 0.64,
    transparent: true,
    opacity: 0.42,
    receiveShadow: false,
  });
  const albumenEnvelope = new THREE.Mesh(createAvianEggGeometry(1.38, 0.50, 36, 40), matAlbumenShell);
  albumenEnvelope.rotation.z = -Math.PI * 0.5;
  albumenEnvelope.renderOrder = 15;
  albumenEnvelope.castShadow = false;
  yolkAssembly.add(albumenEnvelope);

  const albumenRibbons = [];
  for (let rb = 0; rb < 6; rb++) {
    const phase = (rb / 6) * Math.PI * 2;
    const rPts = [];
    for (let k = 0; k <= 32; k++) {
      const s = k / 32;
      const x = GLM.mix(-0.78, 0.72, s);
      const envR = Math.sin(s * Math.PI) * 0.58 + 0.08;
      const a = phase + s * Math.PI * 3.2;
      rPts.push([x, Math.sin(a) * envR, Math.cos(a) * envR]);
    }
    const ribMat = makeGlbPbrMaterial({
      color: '#fff7e8',
      emissive: '#262018',
      roughness: 0.14,
      clearcoat: 0.92,
      subsurface: 0.62,
      rimTint: [0.96, 0.94, 0.88],
      rimStrength: 0.60,
      transparent: true,
      opacity: 0.38,
      receiveShadow: false,
    });
    const ribMesh = new THREE.Mesh(
      buildTubeAlongSpline(rPts, (u) => Math.sin(u * Math.PI) * 0.052 + 0.012, 12, 36, true).geo,
      ribMat
    );
    ribMesh.renderOrder = 14;
    ribMesh.castShadow = false;
    yolkAssembly.add(ribMesh);
    albumenRibbons.push(ribMesh);
  }

  const PROTEIN_DROP_N = 120;
  const matProteinDrop = new THREE.MeshBasicMaterial({
    color: '#fff5e0',
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const proteinDropletsInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 8, 8), matProteinDrop, PROTEIN_DROP_N);
  proteinDropletsInst.renderOrder = 20;
  proteinDropletsInst.castShadow = false;
  oviductRoot.add(proteinDropletsInst);

  const matMembraneLattice = makeGlbPbrMaterial({
    color: '#fffbf2',
    emissive: '#382c1e',
    roughness: 0.34,
    subsurface: 0.60,
    normalMap: eggTex.normal,
    normalScale: 0.55,
    rimTint: [1.0, 0.92, 0.76],
    rimStrength: 0.74,
    transparent: true,
    opacity: 0.0,
    receiveShadow: false,
  });
  const membraneLattice = new THREE.Mesh(createAvianEggGeometry(1.42, 0.52, 36, 40), matMembraneLattice);
  membraneLattice.rotation.z = -Math.PI * 0.5;
  membraneLattice.renderOrder = 17;
  membraneLattice.castShadow = false;
  yolkAssembly.add(membraneLattice);

  // S07 `100mm` MACRO CALCITE (`CaCO3`) PALISADE CRYSTAL GROWTH BED!
  const calciteMacroGroup = new THREE.Group();
  calciteMacroGroup.position.set(0.95, -0.35, 0.0);
  calciteMacroGroup.visible = false;
  oviductRoot.add(calciteMacroGroup);

  const membraneDome = new THREE.Mesh(
    new THREE.SphereGeometry(1.65, 42, 28, 0, Math.PI * 2, 0, Math.PI * 0.36),
    makeGlbPbrMaterial({ color: '#e6ddd0', roughness: 0.52, subsurface: 0.25, rimTint: [1.0, 0.90, 0.76], rimStrength: 0.32 })
  );
  membraneDome.position.y = -1.52;
  calciteMacroGroup.add(membraneDome);

  const hexPrismGeo = new THREE.CylinderGeometry(0.050, 0.036, 0.40, 6, 1);
  hexPrismGeo.translate(0, 0.20, 0);
  hexPrismGeo.computeVertexNormals();
  const hexCapGeo = new THREE.CylinderGeometry(0.018, 0.050, 0.028, 6, 1);
  hexCapGeo.translate(0, 0.414, 0);
  hexCapGeo.computeVertexNormals();

  const matCalcite = makeGlbPbrMaterial({
    color: '#f4ecde',
    emissive: '#221a10',
    roughness: 0.22,
    clearcoat: 0.68,
    subsurface: 0.42,
    normalMap: eggTex.normal,
    normalScale: 0.32,
    rimTint: [1.0, 0.88, 0.62],
    rimStrength: 0.62,
  });
  const matCalciteCap = makeGlbPbrMaterial({
    color: '#fcf6ea',
    emissive: '#2b2012',
    roughness: 0.16,
    clearcoat: 0.82,
    subsurface: 0.46,
    rimTint: [1.0, 0.90, 0.64],
    rimStrength: 0.70,
  });

  const CALCITE_N = 260;
  const calciteInst = new THREE.InstancedMesh(hexPrismGeo, matCalcite, CALCITE_N);
  const calciteCapInst = new THREE.InstancedMesh(hexCapGeo, matCalciteCap, CALCITE_N);
  const calciteSeeds = [];
  const rngCal = mulberry32(1820);
  const poreCenters = [[-0.22, 0.14], [0.20, 0.16], [0.02, -0.16]];
  let placed = 0;
  while (placed < CALCITE_N) {
    const gx = (rngCal() - 0.5) * 1.38;
    const gz = (rngCal() - 0.5) * 1.18;
    if (gx * gx + gz * gz > 0.72) continue;
    if (poreCenters.some(([px, pz]) => Math.hypot(gx - px, gz - pz) < 0.125)) continue;
    const rSurface = Math.sqrt(Math.max(0.1, 1.65 * 1.65 - gx * gx - gz * gz)) - 1.52;
    calciteSeeds.push({
      x: gx, y: rSurface, z: gz,
      nx: gx / 1.65, nz: gz / 1.65,
      rotY: rngCal() * Math.PI,
      wScale: 0.78 + rngCal() * 0.46,
      hScale: 0.72 + rngCal() * 0.54,
      birthOrder: rngCal(),
    });
    placed++;
  }
  calciteMacroGroup.add(calciteInst, calciteCapInst);

  const UTERINE_ION_N = 90;
  const matUterineIon = new THREE.MeshBasicMaterial({
    color: '#ffe29e',
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const uterineIonInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.014, 8, 8), matUterineIon, UTERINE_ION_N);
  uterineIonInst.renderOrder = 21;
  uterineIonInst.castShadow = false;
  calciteMacroGroup.add(uterineIonInst);

  // ===========================================================================
  // SET 3: `boneXrayRoot` — `.glb` SDF FEMUR CUTAWAY (`30,916` TRIS) -> EGG CLIMAX!
  // ===========================================================================
  const boneXrayRoot = new THREE.Group();
  boneXrayRoot.visible = false;
  scene.add(boneXrayRoot);

  const ghostTorso = new THREE.Mesh(
    createAvianEggGeometry(2.75, 0.88, 28, 32),
    makeGlbPbrMaterial({
      color: '#6e4638',
      emissive: '#180c08',
      roughness: 0.45,
      subsurface: 0.45,
      rimTint: [0.95, 0.65, 0.45],
      rimStrength: 0.70,
      transparent: true,
      opacity: 0.22,
      receiveShadow: false,
    })
  );
  ghostTorso.position.set(0.15, 0.62, -0.10);
  ghostTorso.rotation.z = -1.32;
  ghostTorso.renderOrder = 18;
  ghostTorso.castShadow = false;
  boneXrayRoot.add(ghostTorso);

  // Genuine `.glb` `SectionedAvianFemurSDF` (`30,916` tris with smooth CSG front marrow window!) & `PelvisSpineSkeleton`!
  const femurCutMesh = femurGlb.nodes.SectionedAvianFemurSDF;
  const pelvisSpineMesh = femurGlb.nodes.PelvisSpineSkeleton;
  const bonePbrOpts = {
    color: '#eee3cf',
    emissive: '#1d150e',
    metalness: 0.03,
    roughness: 0.36,
    subsurface: 0.22,
    rimTint: [1.0, 0.88, 0.70],
    rimStrength: 0.44,
    side: THREE.DoubleSide,
  };
  applyGlbPbrMaterial(femurCutMesh, bonePbrOpts);
  applyGlbPbrMaterial(pelvisSpineMesh, bonePbrOpts);
  femurCutMesh.traverse((o) => { if (o.isMesh) o.renderOrder = 5; });
  boneXrayRoot.add(pelvisSpineMesh, femurCutMesh);

  // `180` Spongy Medullary Bone Trabeculae inside the `.glb` Femur CSG Marrow Window (`#D94E34` Reserved Climax Accent!)
  const matMedullaryCoral = makeGlbPbrMaterial({
    color: '#d94e34',
    emissive: '#8f2210',
    roughness: 0.28,
    clearcoat: 0.55,
    subsurface: 0.48,
    rimTint: [1.0, 0.45, 0.28],
    rimStrength: 0.72,
  });
  const spiculeGeo = new THREE.CylinderGeometry(0.017, 0.023, 0.24, 7);
  const MEDULLARY_N = 180;
  const medullaryInst = new THREE.InstancedMesh(spiculeGeo, matMedullaryCoral, MEDULLARY_N);
  const medullarySeeds = [];
  const rngMed = mulberry32(2509);
  for (let i = 0; i < MEDULLARY_N; i++) {
    const u = 0.12 + rngMed() * 0.76;
    const bx = GLM.mix(-0.62, -0.26, u) + (rngMed() - 0.5) * 0.20;
    const by = GLM.mix(-0.62, 0.74, u);
    const bz = 0.22 + (rngMed() - 0.5) * 0.14;
    medullarySeeds.push({
      x: bx, y: by, z: bz,
      rx: rngMed() * Math.PI, ry: rngMed() * Math.PI, rz: rngMed() * Math.PI,
      s0: 0.72 + rngMed() * 0.62,
    });
  }
  medullaryInst.renderOrder = 6;
  boneXrayRoot.add(medullaryInst);

  // Vascular Arterial Arcs carrying mobilized `Ca2+` from Femur -> Uterine Eggshell (`[0.68, 0.48, 0.18]`)
  const matVascularCoral = makeGlbPbrMaterial({
    color: '#d94e34',
    emissive: '#6e190c',
    roughness: 0.25,
    clearcoat: 0.75,
    transparent: true,
    opacity: 0.72,
    receiveShadow: false,
  });
  const vesselPaths = [
    [[-0.42, 0.18, 0.26], [-0.14, 0.68, 0.32], [0.24, 0.78, 0.28], [0.64, 0.52, 0.20]],
    [[-0.54, -0.28, 0.25], [-0.16, 0.28, 0.36], [0.28, 0.46, 0.30], [0.66, 0.44, 0.20]],
  ];
  const vesselCurves = [];
  const vesselMeshes = [];
  for (const vp of vesselPaths) {
    const built = buildTubeAlongSpline(vp, 0.026, 12, 36, false);
    const vm = new THREE.Mesh(built.geo, matVascularCoral);
    vm.renderOrder = 14;
    vm.castShadow = false;
    boneXrayRoot.add(vm);
    vesselCurves.push(built.curve);
    vesselMeshes.push(vm);
  }

  // Calcifying Uterine Egg cloned from `HeroAvianEgg` `.glb` geometry!
  const matXrayEgg = makeGlbPbrMaterial({
    color: '#f4e8d4',
    emissive: '#422214',
    roughness: 0.28,
    clearcoat: 0.45,
    subsurface: 0.45,
    hasVertexAO: true,
    map: eggTex.albedo,
    normalMap: eggTex.normal,
    normalScale: 0.40,
    rimTint: [1.0, 0.68, 0.42],
    rimStrength: 0.66,
  });
  const xrayEgg = new THREE.Mesh(heroEggGeo, matXrayEgg);
  xrayEgg.scale.setScalar(1.28);
  xrayEgg.position.set(0.68, 0.48, 0.18);
  xrayEgg.rotation.z = -1.18;
  xrayEgg.renderOrder = 7;
  boneXrayRoot.add(xrayEgg);

  const sealShockwave = createImpactShockwaveRing({ color: '#ffd996', renderOrder: 23 });
  sealShockwave.mesh.rotation.set(0, 0, 0);
  boneXrayRoot.add(sealShockwave.mesh);

  const sealShockwaveInner = createImpactShockwaveRing({ color: '#ff6e48', renderOrder: 23 });
  sealShockwaveInner.mesh.rotation.set(0, 0, 0);
  boneXrayRoot.add(sealShockwaveInner.mesh);

  const ION_N = 280;
  const matIon = new THREE.MeshBasicMaterial({
    color: '#ffbe78',
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const ionInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.026, 10, 8), matIon, ION_N);
  ionInst.renderOrder = 22;
  ionInst.castShadow = false;
  boneXrayRoot.add(ionInst);

  // ===========================================================================
  // VOLUMETRIC SUNBEAMS, LOOP-LOCKED DUST MOTES & 30 Hz SHADOW RIG
  // ===========================================================================
  const sunBlade = createVolumetricLightBlade({
    color: '#ffe2ad',
    intensity: 0.18,
    length: 9.5,
    width: 6.5,
    originX: 3.8,
    renderOrder: 22,
  });
  sunBlade.position.set(0.6, 2.85, -0.4);
  sunBlade.rotation.z = -0.48;
  scene.add(sunBlade);

  const dust = createLoopLockedDustMotes({
    count: 95,
    radius: 0.018,
    color: '#ffe8bd',
    loopDurationS: DURATION,
    bounds: { x0: -2.6, xSpan: 5.2, y0: 0.32, ySpan: 2.8, z0: -2.2, zSpan: 2.5 },
    renderOrder: 24,
  });
  scene.add(dust.mesh);

  const shadowRig = createTexelSnappedShadowRig(renderer, {
    mapSize: 512,
    excludeObjects: [
      sunBlade,
      dust.mesh,
      ...warmthWisps,
      watchSweepRing,
      watchCrystal,
      laserScanRing,
      henRig.oviductCutMesh,
      henRig.scanPlaneRing,
      albumenEnvelope,
      ...albumenRibbons,
      proteinDropletsInst,
      membraneLattice,
      uterineIonInst,
      ghostTorso,
      ...vesselMeshes,
      ionInst,
      sealShockwave.mesh,
      sealShockwaveInner.mesh,
    ],
  });

  // ===========================================================================
  // FRAME-DETERMINISTIC `.glb` + `240 Hz` PHYSICS UPDATE (`updateWorldState`)
  // ===========================================================================
  const mDummy = new THREE.Object3D();
  const qTmp = new THREE.Quaternion();
  const s02Frames = physMeta.s02Gantry.frames;
  const s08Stride = physMeta.s08Scale.floatsPerFrame;
  const s08MaxF = physMeta.s08Scale.frames - 1;

  function sampleBody7(baseOffset, fFloat, targetObj) {
    const f0 = GLM.clamp(Math.floor(fFloat), 0, s08MaxF);
    const f1 = GLM.clamp(f0 + 1, 0, s08MaxF);
    const a = fFloat - f0;
    const p0 = f0 * s08Stride + baseOffset;
    const p1 = f1 * s08Stride + baseOffset;
    targetObj.position.set(
      GLM.mix(physFloats[p0],     physFloats[p1],     a),
      GLM.mix(physFloats[p0 + 1], physFloats[p1 + 1], a),
      GLM.mix(physFloats[p0 + 2], physFloats[p1 + 2], a)
    );
    targetObj.quaternion.set(
      physFloats[p0 + 3], physFloats[p0 + 4], physFloats[p0 + 5], physFloats[p0 + 6]
    );
    if (a > 0.001) {
      qTmp.set(physFloats[p1 + 3], physFloats[p1 + 4], physFloats[p1 + 5], physFloats[p1 + 6]);
      targetObj.quaternion.slerp(qTmp, a);
    }
  }

  function updateWorldState({
    time,
    activeSet,
    cutawayOpen = 0.0,
    oviductTravelU = 0.25,
    foilProgress = 0.0,
    yolkProgress = 0.0,
    membraneWrapProgress = 0.0,
    calciteProgress = 0.0,
    scaleTipProgress = -1.0,
    boneStreamProgress = 0.0,
    shellSealTime = 26.15,
    shellSealPulse = 0.0,
    eggHeroGlow = 0.0,
  }) {
    coopRoot.visible = (activeSet === 'COOP');
    oviductRoot.visible = (activeSet === 'OVIDUCT');
    boneXrayRoot.visible = (activeSet === 'BONE');
    sunBlade.visible = (activeSet === 'COOP');
    skyMat.uniforms.uXrayMode.value = activeSet === 'COOP' ? 0.0 : 1.0;

    // 1. Set 1 (`COOP`): `.glb` Chronometer Escapement, `.glb` Hen, `240 Hz` Steel Gantry & `240 Hz` `cannon-es` Scale!
    if (coopRoot.visible) {
      const w0 = (Math.PI * 2.0) / DURATION;
      // 4 Hz mechanical escapement tick with subtle hairspring overshoot (`f=0` -> exact `0.0` for 0.000 loop MAE!)
      const totalTicks = Math.round(DURATION * 4.0);
      const tickPhase = (time * 4.0) % 1.0;
      const tickIdx = Math.floor(time * 4.0);
      const springOvershoot = (time > 0.02)
        ? Math.exp(-tickPhase * 18.0) * Math.sin(tickPhase * 34.0) * 0.008
        : 0.0;
      watchHandPivot.rotation.z = -(tickIdx / totalTicks) * Math.PI * 2.0 - springOvershoot;
      matWatchArc.opacity = 0.36 + 0.16 * Math.sin(8.0 * w0 * time);

      warmthWisps.forEach((wm, wi) => {
        wm.rotation.y = Math.sin(3.0 * w0 * time + wi * 2.1) * 0.28;
        wm.position.y = 0.015 * Math.sin(6.0 * w0 * time + wi * 1.4);
      });
      if (matHeroEgg) {
        matHeroEgg.uniforms.uEmissive.value.set(0.18 * eggHeroGlow, 0.09 * eggHeroGlow, 0.03 * eggHeroGlow);
      }

      henRig.updateHen(time, cutawayOpen, oviductTravelU);

      // S02: Real `240 Hz` Pneumatic Gantry Thrust & Staggered Claw Hard-Stop Recoil!
      factoryFoilGroup.visible = foilProgress > 0.001;
      if (factoryFoilGroup.visible) {
        const localF = GLM.clamp(time * FPS - S02_START_F, 0, s02Frames.length - 1);
        const idx0 = Math.floor(localF);
        const idx1 = Math.min(s02Frames.length - 1, idx0 + 1);
        const frac = localF - idx0;
        const st0 = s02Frames[idx0];
        const st1 = s02Frames[idx1];
        gantryHead.position.y = GLM.mix(st0[0], st1[0], frac);
        gantryHead.rotation.y = GLM.mix(st0[1], st1[1], frac);
        for (let c = 0; c < 3; c++) {
          caliperClaws[c].rotation.z = -GLM.mix(st0[2 + c], st1[2 + c], frac);
        }
        laserScanRing.position.y = 0.02 + Math.sin(time * 14.0) * 0.14;
        matLaserScan.opacity = 0.88 * (1.0 - GLM.smoothstep(0.10, 0.36, foilProgress));
      }

      // S08: Real `240 Hz` `cannon-es` Balance Beam, Pendular Pans, `96` Colliding Limestone Stones & Dropping Egg!
      balanceScaleGroup.visible = scaleTipProgress >= 0.0;
      nestGroup.visible = !balanceScaleGroup.visible;
      watchGroup.visible = !balanceScaleGroup.visible;
      if (balanceScaleGroup.visible) {
        henRig.root.position.set(0.46, 0.0, -1.68);
        const physF = GLM.clamp(time * FPS - S08_START_F, 0, s08MaxF);

        sampleBody7(0,  physF, scaleBeam);
        sampleBody7(7,  physF, leftPanMesh);
        sampleBody7(14, physF, rightPanMesh);
        sampleBody7(21, physF, scaleEggMesh);
        const fInt = GLM.clamp(Math.round(physF), 0, s08MaxF);
        scaleEggMesh.visible = physFloats[fInt * s08Stride + 28] > 0.5;

        // Oak feed scoop tilts smoothly over left pan during pouring window (`0.02..0.38`), then retracts cleanly!
        const pourTilt = GLM.smoothstep(0.02, 0.14, scaleTipProgress) * (1.0 - GLM.smoothstep(0.34, 0.46, scaleTipProgress));
        const scoopRetract = GLM.smoothstep(0.36, 0.52, scaleTipProgress);
        oakScoop.position.set(-1.26 - scoopRetract * 0.45, 1.62 + scoopRetract * 0.42, 0.0);
        oakScoop.rotation.set(0.16, 0.0, -0.08 - pourTilt * 0.34);
        oakScoop.visible = scaleTipProgress < 0.52;

        // Update all `96` individual `cannon-es` colliding limestone stones!
        for (let i = 0; i < STONE_N; i++) {
          const base = 29 + i * 8;
          const vis = physFloats[fInt * s08Stride + base + 7];
          if (vis > 0.5) {
            sampleBody7(base, physF, mDummy);
            mDummy.scale.setScalar(stoneRadii[i]);
          } else {
            mDummy.position.set(0, -10, 0);
            mDummy.scale.setScalar(0.0001);
          }
          mDummy.updateMatrix();
          feedStoneInst.setMatrixAt(i, mDummy.matrix);
        }
        feedStoneInst.instanceMatrix.needsUpdate = true;
      } else {
        henRig.root.position.set(0.18, 0.0, -0.58);
      }
    }

    // 2. Set 2 (`OVIDUCT`): Viscous Peristaltic Magnum Rotation & Calcite Palisade Crystallization!
    if (oviductRoot.visible) {
      const inCalciteMacro = calciteProgress > 0.001;
      lumenGroup.visible = !inCalciteMacro;
      yolkAssembly.visible = !inCalciteMacro;
      proteinDropletsInst.visible = !inCalciteMacro && membraneWrapProgress <= 0.01;
      calciteMacroGroup.visible = inCalciteMacro;

      if (!inCalciteMacro) {
        const yx = GLM.mix(-1.15, 0.85, yolkProgress);
        const yy = Math.sin(yolkProgress * Math.PI * 1.4) * 0.14;
        yolkAssembly.position.set(yx, yy, 0.0);
        // Viscous shear differential rotation: core spins fastest, chalazae twist with phase lag!
        yolkCore.rotation.x = time * 1.55;
        yolkCore.rotation.z = Math.sin(time * 2.0) * 0.13;
        chalazaCords.forEach((ch, ci) => {
          ch.rotation.x = time * 1.32 * (ci === 0 ? 1.0 : -1.0);
        });
        const wrapGrow = GLM.clamp(yolkProgress * 1.28, 0.18, 1.0);
        albumenEnvelope.scale.setScalar(wrapGrow);
        matAlbumenShell.uniforms.uOpacity.value = GLM.mix(0.16, 0.52, wrapGrow);
        albumenRibbons.forEach((rm, idx) => {
          rm.rotation.x = time * 1.85 + idx * 0.34;
          rm.scale.setScalar(GLM.clamp(wrapGrow * 1.10, 0.24, 1.02));
        });

        membraneLattice.visible = membraneWrapProgress > 0.01;
        if (membraneLattice.visible) {
          matMembraneLattice.uniforms.uOpacity.value = 0.44 * GLM.smoothstep(0.02, 0.45, membraneWrapProgress);
          membraneLattice.rotation.x = time * 0.45;
        }

        if (proteinDropletsInst.visible) {
          for (let i = 0; i < PROTEIN_DROP_N; i++) {
            const cyc = ((time * 0.85 + i * 0.073) % 1.0);
            const ang = i * 2.399 + time * 2.6;
            const rad = GLM.mix(1.35, 0.44 * wrapGrow, cyc);
            const dx = (((i % 15) / 14) - 0.5) * 1.55;
            mDummy.position.set(yx + dx * (1.0 - 0.45 * cyc), yy + Math.sin(ang) * rad, Math.cos(ang) * rad * 0.75);
            mDummy.scale.setScalar(Math.sin(cyc * Math.PI) * 1.15);
            mDummy.updateMatrix();
            proteinDropletsInst.setMatrixAt(i, mDummy.matrix);
          }
          proteinDropletsInst.instanceMatrix.needsUpdate = true;
        }
      } else {
        const waveGlow = 0.25 + 0.45 * Math.sin(calciteProgress * Math.PI);
        matCalciteCap.uniforms.uEmissive.value.set(0.28 * waveGlow, 0.20 * waveGlow, 0.08 * waveGlow);

        for (let i = 0; i < CALCITE_N; i++) {
          const sd = calciteSeeds[i];
          const localGrow = GLM.smoothstep(sd.birthOrder * 0.55, sd.birthOrder * 0.55 + 0.40, calciteProgress);
          const sy = Math.max(0.04, localGrow * sd.hScale);
          const sxz = sd.wScale * (0.35 + 0.65 * localGrow);
          mDummy.position.set(sd.x, sd.y, sd.z);
          mDummy.rotation.set(sd.nz * 0.38, sd.rotY, -sd.nx * 0.38);
          mDummy.scale.set(sxz, sy, sxz);
          mDummy.updateMatrix();
          calciteInst.setMatrixAt(i, mDummy.matrix);
          calciteCapInst.setMatrixAt(i, mDummy.matrix);
        }
        calciteInst.instanceMatrix.needsUpdate = true;
        calciteCapInst.instanceMatrix.needsUpdate = true;

        for (let i = 0; i < UTERINE_ION_N; i++) {
          const sd = calciteSeeds[(i * 3) % CALCITE_N];
          const fall = ((time * 1.15 + i * 0.113) % 1.0);
          const tipY = sd.y + 0.42 * sd.hScale * GLM.clamp(calciteProgress * 1.2, 0.1, 1.0);
          mDummy.position.set(
            sd.x + Math.sin(time * 3.0 + i) * 0.04,
            GLM.mix(tipY + 0.68, tipY + 0.02, fall),
            sd.z + Math.cos(time * 2.7 + i) * 0.04
          );
          mDummy.scale.setScalar(Math.sin(fall * Math.PI) * 1.1);
          mDummy.updateMatrix();
          uterineIonInst.setMatrixAt(i, mDummy.matrix);
        }
        uterineIonInst.instanceMatrix.needsUpdate = true;
      }
    }

    // 3. Set 3 (`BONE`): `.glb` SDF Femur Medullary Mobilization -> Helical Eggshell Climax!
    if (boneXrayRoot.visible) {
      const resorb = GLM.smoothstep(0.04, 0.84, boneStreamProgress);
      const coralGlow = 0.58 + 0.72 * Math.sin(Math.min(1.0, boneStreamProgress) * Math.PI);
      matMedullaryCoral.uniforms.uEmissive.value.set(0.72 * coralGlow, 0.17 * coralGlow, 0.08 * coralGlow);

      for (let i = 0; i < MEDULLARY_N; i++) {
        const ms = medullarySeeds[i];
        const shrink = ms.s0 * (1.0 - 0.48 * resorb);
        mDummy.position.set(ms.x, ms.y, ms.z);
        mDummy.rotation.set(ms.rx, ms.ry, ms.rz);
        mDummy.scale.set(shrink, ms.s0, shrink);
        mDummy.updateMatrix();
        medullaryInst.setMatrixAt(i, mDummy.matrix);
      }
      medullaryInst.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < ION_N; i++) {
        if (i < 180) {
          const curve = vesselCurves[i % vesselCurves.length];
          const uStream = ((boneStreamProgress * 2.10 - (i / 180) * 1.15) % 1.0 + 1.0) % 1.0;
          const active = boneStreamProgress > (i / 180) * 0.40 && boneStreamProgress < 0.96;
          if (active) {
            const pt = curve.getPointAt(uStream);
            const jitter = 0.042 * Math.sin(i * 3.7 + time * 9.0);
            mDummy.position.set(pt.x + jitter, pt.y + jitter * 0.7, pt.z + 0.03);
            mDummy.scale.setScalar(0.78 + 0.58 * Math.sin(uStream * Math.PI));
          } else {
            mDummy.scale.setScalar(0.0001);
          }
        } else {
          const vi = i - 180;
          const vActive = GLM.smoothstep(0.18, 0.35, boneStreamProgress) * (1.0 - GLM.smoothstep(0.84, 0.96, boneStreamProgress));
          if (vActive > 0.01) {
            const tighten = GLM.mix(0.56, 0.33, GLM.smoothstep(0.25, 0.85, boneStreamProgress));
            const a = vi * 0.62 + time * 6.8;
            const axial = ((vi / 100) - 0.5) * 0.82;
            mDummy.position.set(
              0.68 + axial * 0.88 + Math.cos(a) * tighten * 0.35,
              0.48 + Math.sin(a) * tighten,
              0.18 + Math.cos(a) * tighten
            );
            mDummy.scale.setScalar(vActive * (0.72 + 0.45 * Math.sin(time * 10.0 + vi)));
          } else {
            mDummy.scale.setScalar(0.0001);
          }
        }
        mDummy.updateMatrix();
        ionInst.setMatrixAt(i, mDummy.matrix);
      }
      ionInst.instanceMatrix.needsUpdate = true;

      const sealed = GLM.smoothstep(0.56, 0.86, boneStreamProgress);
      xrayEgg.rotation.y = time * 0.55 * (1.0 - sealed);
      matXrayEgg.uniforms.uEmissive.value.set(
        0.24 + 0.52 * shellSealPulse,
        0.15 + 0.42 * shellSealPulse,
        0.08 + 0.26 * shellSealPulse
      );
      matXrayEgg.uniforms.uSubsurface.value = GLM.mix(0.56, 0.22, sealed);

      const shockProg = (time >= shellSealTime - 0.06 && time <= shellSealTime + 1.15)
        ? (time - (shellSealTime - 0.06)) / 1.21
        : -1.0;
      const shockInnerProg = (time >= shellSealTime + 0.08 && time <= shellSealTime + 1.05)
        ? (time - (shellSealTime + 0.08)) / 0.97
        : -1.0;
      sealShockwave.trigger({ x: 0.68, y: 0.48, z: 0.28, size: 2.45, progress: shockProg, colorHex: '#ffd996' });
      sealShockwaveInner.trigger({ x: 0.68, y: 0.48, z: 0.30, size: 1.65, progress: shockInnerProg, colorHex: '#ff6e48' });
    }

    dust.update(time);
  }

  return {
    scene,
    coopRoot,
    oviductRoot,
    boneXrayRoot,
    heroEgg,
    henRig,
    watchGroup,
    balanceScaleGroup,
    calciteMacroGroup,
    sunBlade,
    dust,
    shadowRig,
    updateWorldState,
  };
}
