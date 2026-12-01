import * as THREE from 'three';
import { makeGodV2Material } from './god_v2_postfx_sdk.js';
import { mulberry32 } from './pbr_shadow_sdk.js';

/**
 * Monarch V13.0 Invincible God-Mode — Purpose-Built Cinema Easing Curves,
 * Physical Operator Camera Rig, Stateful Prop Steam & Cultural Set Dressing SDK
 * (`tools/monarch-v6-imax-sdk/core/cinematic_camera_env_sdk.js`).
 */

/**
 * Exact Newton-Raphson + bisection CSS/Cinema Cubic-Bezier solver `t in [0,1] -> y in [0,1]`.
 */
export function cubicBezier(x1, y1, x2, y2) {
  const cx = 3.0 * x1;
  const bx = 3.0 * (x2 - x1) - cx;
  const ax = 1.0 - cx - bx;
  const cy = 3.0 * y1;
  const by = 3.0 * (y2 - y1) - cy;
  const ay = 1.0 - cy - by;
  const sampleX = (s) => ((ax * s + bx) * s + cx) * s;
  const sampleY = (s) => ((ay * s + by) * s + cy) * s;
  const sampleDX = (s) => (3.0 * ax * s + 2.0 * bx) * s + cx;

  return function evaluate(t) {
    if (t <= 0.0) return 0.0;
    if (t >= 1.0) return 1.0;
    let s = t;
    for (let i = 0; i < 8; i++) {
      const err = sampleX(s) - t;
      if (Math.abs(err) < 1e-6) return sampleY(s);
      const d = sampleDX(s);
      if (Math.abs(d) < 1e-6) break;
      s -= err / d;
    }
    let lo = 0.0;
    let hi = 1.0;
    s = t;
    for (let i = 0; i < 32; i++) {
      const err = sampleX(s) - t;
      if (Math.abs(err) < 1e-6) break;
      if (err > 0.0) hi = s;
      else lo = s;
      s = 0.5 * (lo + hi);
    }
    return sampleY(s);
  };
}

export const CinematicCurves = {
  inShot: cubicBezier(0.65, 0.0, 0.10, 1.0),    // Push-in / drift inside a shot: peaks at 40%, long velvet settle
  intoCut: cubicBezier(0.80, 0.0, 0.10, 1.0),   // Tension build accelerating into an impact cut
  outOfCut: cubicBezier(0.05, 0.85, 0.30, 1.0), // Kinetic arrival out of a cut settling smoothly
  travel: cubicBezier(0.45, 0.0, 0.10, 1.0),    // Weighted dolly across space
  arrive: cubicBezier(0.25, 0.80, 0.25, 1.0),   // Already-moving entrance, zero bounce
  settle: cubicBezier(0.22, 1.0, 0.36, 1.0),    // Subtle organic settle
};

const _eye = new THREE.Vector3();
const _aim = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();

function multiSineWobble(t, f1, f2, f3) {
  return (Math.sin(t * f1) + 0.6 * Math.sin(t * f2 + 1.3) + 0.3 * Math.sin(t * f3 + 4.1)) / 1.9;
}

/**
 * Physical Camera Operator Rig (`evaluatePhysicalCameraRig`):
 *   - Distance-scaled operator chest breathing (`breathe`, seamlessly tapered to `0.0` at loop seam `f=0` / `f=totalFrames-1`!)
 *   - Exponentially damped rigid-body impact trauma (`impacts: [{ frame, amp, decay }]`)
 *   - Dutch roll (`rollDeg`) + World-space subject `focusTarget` DoF locking!
 */
export function evaluatePhysicalCameraRig({
  frame,
  totalFrames = 1140,
  fps = 30,
  pos,
  look,
  fov = 36,
  rollDeg = 0.0,
  breathe = 0.006,
  impacts = [],
  focusTarget = null,
}) {
  const t = frame / fps;
  _eye.copy(pos);
  _aim.copy(look);
  const dist = Math.max(0.25, _eye.distanceTo(_aim));

  _fwd.subVectors(_aim, _eye).normalize();
  _right.crossVectors(_fwd, new THREE.Vector3(0, 1, 0)).normalize();
  _up.crossVectors(_right, _fwd).normalize();

  // Loop-safe envelope: smoothly zeroes operator drift across first/last 12 frames so Loop-Seam MAE === 0.000!
  const seamEnv = THREE.MathUtils.smoothstep(frame, 0, 14) * THREE.MathUtils.smoothstep(totalFrames - 1 - frame, 0, 14);

  let dx = 0.0;
  let dy = 0.0;
  let dRollRad = THREE.MathUtils.degToRad(rollDeg);

  if (breathe > 0.0 && seamEnv > 0.0001) {
    dx += Math.sin(t * 0.85) * breathe * dist * seamEnv;
    dy += Math.sin(t * 0.63 + 1.7) * breathe * dist * 0.72 * seamEnv;
    dRollRad += Math.sin(t * 0.47 + 0.8) * breathe * 0.35 * seamEnv;
  }

  for (const imp of impacts) {
    const df = frame - imp.frame;
    const dur = imp.durationFrames ?? 26;
    if (df >= 0 && df <= dur) {
      const trauma = (imp.amp ?? 1.0) * Math.exp(-df * (imp.decay ?? 0.22));
      const scale = trauma * dist * 0.018;
      dx += multiSineWobble(t, 37.1, 59.3, 83.7) * scale;
      dy += multiSineWobble(t + 9.7, 41.9, 53.1, 91.3) * scale;
      dRollRad += multiSineWobble(t + 3.3, 29.3, 47.7, 71.9) * trauma * 0.014;
    }
  }

  const outPos = _eye.clone().addScaledVector(_right, dx).addScaledVector(_up, dy);
  const focusDist = focusTarget ? Math.max(0.3, outPos.distanceTo(focusTarget)) : dist;

  return {
    pos: outPos,
    look: _aim.clone(),
    fov,
    rollRad: dRollRad,
    focusDist,
  };
}

/**
 * Stateful Thermal Steam / Incense Wisp System (`createThermalSteamWisps`):
 *   Renders soft, rising translucent curl-drifting wisps above hot `chai` (`S01-S02`) or `loban` incense (`S14`),
 *   and turns `0.0` (stone-cold stillness) in `S10` & `S13` when the father's cup has gone cold!
 */
export function createThermalSteamWisps({ count = 26, color = '#f8fafc', maxHeight = 0.34, radius = 0.028, seed = 707 } = {}) {
  const sz = 64;
  const rgba = new Uint8Array(sz * sz * 4);
  for (let y = 0; y < sz; y++) {
    for (let x = 0; x < sz; x++) {
      const dx = (x - 31.5) / 30.0;
      const dy = (y - 31.5) / 30.0;
      const r2 = dx * dx + dy * dy;
      const falloff = r2 >= 1.0 ? 0.0 : Math.pow(1.0 - r2, 2.2) * 0.68;
      const idx = (y * sz + x) * 4;
      rgba[idx] = 250;
      rgba[idx + 1] = 252;
      rgba[idx + 2] = 255;
      rgba[idx + 3] = Math.round(falloff * 255);
    }
  }
  const tex = new THREE.DataTexture(rgba, sz, sz, THREE.RGBAFormat);
  tex.needsUpdate = true;

  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    color: new THREE.Color(color),
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const geo = new THREE.PlaneGeometry(1.0, 1.0);
  const inst = new THREE.InstancedMesh(geo, mat, count);
  inst.frustumCulled = false;
  inst.renderOrder = 32;

  const rng = mulberry32(seed);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  const radii = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    phases[i] = rng();
    speeds[i] = 0.32 + rng() * 0.24;
    radii[i] = (rng() - 0.5) * 2.0;
  }

  const dummy = new THREE.Object3D();
  function update(originWorld, cameraPos, timeSec, intensity = 1.0) {
    inst.visible = intensity > 0.01;
    if (!inst.visible) return;
    mat.opacity = 0.32 * intensity;
    for (let i = 0; i < count; i++) {
      const life = (phases[i] + timeSec * speeds[i]) % 1.0;
      const y = originWorld.y + life * maxHeight;
      const swayX = Math.sin(timeSec * 1.9 + i * 1.7) * radius * (0.4 + life * 1.8) + radii[i] * radius * 0.5;
      const swayZ = Math.cos(timeSec * 1.5 + i * 2.3) * radius * (0.4 + life * 1.5);
      const sc = (0.045 + life * 0.11) * Math.sin(life * Math.PI);
      dummy.position.set(originWorld.x + swayX, y, originWorld.z + swayZ);
      dummy.lookAt(cameraPos);
      dummy.scale.setScalar(Math.max(0.001, sc));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  }

  return { mesh: inst, update };
}

/**
 * Builds rich South Asian Shaadi Marigold (`Gainda`) Flower Garlands + Deep Royal Velvet Backdrop
 * so wedding scenes (`S03`) have tactile cultural depth instead of flat painted walls!
 */
export function createShaadiMarigoldBackdrop() {
  const group = new THREE.Group();

  // Deep royal crimson-plum pleated velvet stage curtain (`z = -1.38`) so gold lights & garlands pop with cinema contrast!
  const curtainGeo = new THREE.PlaneGeometry(5.6, 4.2, 48, 8);
  const cp = curtainGeo.getAttribute('position');
  for (let i = 0; i < cp.count; i++) {
    const x = cp.getX(i);
    cp.setZ(i, Math.sin(x * 16.0) * 0.045);
  }
  curtainGeo.computeVertexNormals();
  const curtainMat = makeGodV2Material({
    color: '#420d18',
    specular: '#ffb703',
    specPower: 0.32,
    sheen: 0.48,
    sheenColor: '#fb7185',
    rimTint: '#ffb703',
    rimStrength: 0.25,
  });
  const curtainMesh = new THREE.Mesh(curtainGeo, curtainMat);
  curtainMesh.position.set(0, 1.95, -1.32);
  curtainMesh.receiveShadow = true;
  group.add(curtainMesh);

  // Hanging vertical + scalloped Marigold (`Gainda`) floral garlands (orange + saffron alternating blossoms!)
  const orangeMat = makeGodV2Material({
    color: '#f97316',
    subsurface: 0.45,
    subsurfaceColor: '#ffba08',
    sheen: 0.28,
    sheenColor: '#fde047',
  });
  const yellowMat = makeGodV2Material({
    color: '#eab308',
    subsurface: 0.42,
    subsurfaceColor: '#fef08a',
    sheen: 0.28,
    sheenColor: '#ffffff',
  });

  const flowerGeo = new THREE.IcosahedronGeometry(0.036, 1);
  const orangeInst = new THREE.InstancedMesh(flowerGeo, orangeMat, 220);
  const yellowInst = new THREE.InstancedMesh(flowerGeo, yellowMat, 220);
  orangeInst.castShadow = true;
  yellowInst.castShadow = true;

  const dm = new THREE.Object3D();
  let oi = 0;
  let yi = 0;

  // 9 vertical hanging lari strands
  for (let s = 0; s < 9; s++) {
    const sx = -1.68 + s * 0.42;
    for (let b = 0; b < 26; b++) {
      const sy = 0.55 + b * 0.088;
      dm.position.set(sx + Math.sin(b * 0.7 + s) * 0.008, sy, -1.18);
      dm.scale.setScalar(0.92 + ((b + s) % 3) * 0.1);
      dm.updateMatrix();
      if ((b + s) % 2 === 0 && oi < 220) orangeInst.setMatrixAt(oi++, dm.matrix);
      else if (yi < 220) yellowInst.setMatrixAt(yi++, dm.matrix);
    }
  }
  // 4 scalloped top toran swags across the mandap arch (`y ~ 2.45..2.75`)
  for (let sw = 0; sw < 4; sw++) {
    const x0 = -1.60 + sw * 0.80;
    const x1 = x0 + 0.80;
    for (let k = 0; k < 20; k++) {
      const u = k / 19;
      const x = THREE.MathUtils.lerp(x0, x1, u);
      const sag = Math.sin(u * Math.PI) * 0.24;
      dm.position.set(x, 2.72 - sag, -0.92);
      dm.scale.setScalar(1.08);
      dm.updateMatrix();
      if (k % 2 === 0 && oi < 220) orangeInst.setMatrixAt(oi++, dm.matrix);
      else if (yi < 220) yellowInst.setMatrixAt(yi++, dm.matrix);
    }
  }
  orangeInst.count = oi;
  yellowInst.count = yi;
  orangeInst.instanceMatrix.needsUpdate = true;
  yellowInst.instanceMatrix.needsUpdate = true;
  group.add(orangeInst, yellowInst);

  return group;
}
