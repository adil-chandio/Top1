// Monarch SOUL — procedural Three.js visualizer driven by the SOUL camera plan.
// Deterministic: every frame is a pure function of (manifest, frame).

import * as THREE from 'three';
import {
  buildLoftGeometry,
  createImpactShockwaveRing,
  createLoopLockedDustMotes,
  createTexelSnappedShadowRig,
  createVolumetricLightBlade,
  makeImaxMaterial,
  setImaxLightingPreset,
} from '/tools/monarch-v6-imax-sdk/index.js';
import { easeInOutCubic, easeOutBack, snapGlide } from '/tools/soul/camera-engine.mjs';

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const lerp = (a, b, p) => a + (b - a) * p;

function loftSpoonGeometry(THREElib, { bowl = 1, handle = 1 } = {}) {
  const rings = [];
  const profile = [
    [0.00, 0.05, 0.05],
    [0.16, 0.48, 0.62],
    [0.38, 0.74, 0.92],
    [0.60, 0.78, 0.96],
    [0.82, 0.52, 0.62],
    [0.98, 0.17, 0.20],
    [1.12, 0.13, 0.13],
    [2.55, 0.105, 0.105],
    [2.95, 0.12, 0.13],
    [3.12, 0.17, 0.23],
    [3.18, 0.10, 0.15],
  ];
  const cols = 28;
  for (const [y, rx, rz] of profile) {
    const ring = [];
    for (let c = 0; c < cols; c++) {
      const a = (c / cols) * Math.PI * 2;
      ring.push([Math.cos(a) * rx * bowl, y * handle, Math.sin(a) * rz * bowl]);
    }
    rings.push(ring);
  }
  return buildLoftGeometry(rings, true, true);
}

export function createSoulWorld({ renderer, manifest }) {
  setImaxLightingPreset('cinema_lab');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#04060a');

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    makeImaxMaterial({ color: '#0b1016', specular: '#8fb4c8', specPower: 0.28, rimStrength: 0.12 }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const pedestalRings = [];
  for (const [y, r] of [[0, 1.35], [0.06, 1.48], [0.26, 1.5], [0.32, 1.38]]) {
    const ring = [];
    for (let c = 0; c < 40; c++) {
      const a = (c / 40) * Math.PI * 2;
      ring.push([Math.cos(a) * r, y, Math.sin(a) * r]);
    }
    pedestalRings.push(ring);
  }
  const pedestal = new THREE.Mesh(
    buildLoftGeometry(pedestalRings, true, true),
    makeImaxMaterial({ color: '#161d27', specular: '#9fb6c8', specPower: 0.5, rimStrength: 0.22 }),
  );
  scene.add(pedestal);

  const spoonGeo = loftSpoonGeometry(THREE);
  const metal = new THREE.Mesh(
    spoonGeo,
    makeImaxMaterial({
      color: '#c7d3dd', specular: '#ffffff', specPower: 0.95,
      rimTint: [0.55, 0.82, 1.0], rimStrength: 0.62, translucent: 0.04,
    }),
  );
  metal.position.set(0.55, 0.32, 0);
  metal.rotation.z = -0.16;
  scene.add(metal);

  const wood = new THREE.Mesh(
    loftSpoonGeometry(THREE, { bowl: 0.82, handle: 0.86 }),
    makeImaxMaterial({
      color: '#7a4a22', specular: '#d9a066', specPower: 0.32,
      rimTint: [1.0, 0.55, 0.22], rimStrength: 0.34, translucent: 0.18,
    }),
  );
  wood.position.set(-1.05, 0.30, -0.25);
  wood.rotation.z = 0.2;
  scene.add(wood);

  const thermalRings = [];
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.95 + i * 0.22, 0.018, 8, 96),
      new THREE.MeshBasicMaterial({
        color: i === 1 ? '#ffb36b' : '#7fe7ff',
        transparent: true, opacity: 0.35,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0.55, 0.85 + i * 0.62, 0);
    ring.renderOrder = 12 + i;
    scene.add(ring);
    thermalRings.push(ring);
  }

  const dust = createLoopLockedDustMotes({
    count: 80,
    radius: 0.035,
    color: '#cfe8ff',
    loopDurationS: Math.max(4, manifest.durationSec),
    bounds: { x0: -3.5, xSpan: 7, y0: 0.4, ySpan: 3.4, z0: -2.5, zSpan: 5 },
    renderOrder: 24,
  });
  scene.add(dust.mesh);

  const blade = createVolumetricLightBlade({
    color: '#8fd8ff', intensity: 0.16, length: 11, width: 7, originX: 0,
  });
  blade.position.set(0, 2.6, -2.2);
  scene.add(blade);

  const shockwave = createImpactShockwaveRing();
  scene.add(shockwave.mesh);

  const shadowRig = createTexelSnappedShadowRig(renderer, { mapSize: 1024 });

  return { scene, metal, wood, thermalRings, dust, shockwave, shadowRig };
}

const MOVE_EASE = {
  'push-in': (p) => easeOutBack(p, 0.24),
  'dolly-in': (p) => easeOutBack(p, 0.24),
  'pull-out': easeInOutCubic,
  'orbit-l': easeInOutCubic,
  'orbit-r': easeInOutCubic,
  'crane-up': easeInOutCubic,
  'crane-down': easeInOutCubic,
  'tilt-up': easeInOutCubic,
  'handheld-drift': (p) => p,
  'whip-pan': snapGlide,
  'dolly-zoom': easeInOutCubic,
  'static-held': () => 0,
};

export function createSoulDirector({ world, camera, manifest }) {
  const target = new THREE.Vector3(0, 1.5, 0);
  const payoff = manifest.shots.find((s) => s.role === 'payoff');

  function evaluateFrame(frame) {
    const t = frame / manifest.fps;
    let shot = manifest.shots[manifest.shots.length - 1];
    for (const s of manifest.shots) {
      if (frame >= s.frameStart && frame < s.frameEnd) { shot = s; break; }
    }
    const span = Math.max(1e-3, shot.t1 - shot.t0);
    const p = clamp((t - shot.t0) / span, 0, 1);
    const ease = MOVE_EASE[shot.move] ?? easeInOutCubic;
    const e = clamp(ease(p), -0.2, 1.2);

    let radius = 5.0;
    let angle = 0;
    let height = 2.1;
    let targetY = 1.5;
    let fovScale = 1;
    switch (shot.move) {
      case 'push-in': radius = lerp(6.0, 4.1, e); height = lerp(2.2, 1.9, e); angle = 0.08 * e; break;
      case 'dolly-in': radius = lerp(5.6, 3.9, e); height = 2.0; angle = -0.12 * (1 - e); break;
      case 'pull-out': radius = lerp(4.1, 6.4, e); height = lerp(1.9, 2.7, e); break;
      case 'orbit-l': angle = lerp(-0.55, 0.35, e); radius = 4.7; height = 2.1; break;
      case 'orbit-r': angle = lerp(0.55, -0.35, e); radius = 4.7; height = 2.1; break;
      case 'crane-up': height = lerp(1.0, 3.6, e); radius = 5.0; angle = lerp(0.12, -0.08, e); break;
      case 'crane-down': height = lerp(3.6, 1.1, e); radius = 5.0; break;
      case 'tilt-up': targetY = lerp(0.9, 2.3, e); height = 1.8; radius = 4.8; break;
      case 'handheld-drift':
        radius = 4.8; angle = 0.06 * Math.sin(t * 0.9); height = 2.0 + 0.08 * Math.sin(t * 1.3); break;
      case 'whip-pan': angle = lerp(-0.75, 0.75, e); radius = 4.5; height = 2.0; break;
      case 'dolly-zoom': radius = lerp(4.2, 6.6, e); fovScale = lerp(1.0, 0.68, e); height = 2.0; break;
      case 'static-held': default: radius = 5.0; height = 2.1; angle = 0; break;
    }

    const shake = shot.shake ?? 0;
    const jx = shake * 0.05 * (Math.sin(t * 17.3) + 0.5 * Math.sin(t * 29.7));
    const jy = shake * 0.04 * (Math.cos(t * 15.1) + 0.5 * Math.sin(t * 23.9));
    const jz = shake * 0.05 * Math.sin(t * 19.7 + 1.3);

    target.set(jx * 0.3, targetY + jy * 0.3, 0);
    camera.position.set(
      target.x + radius * Math.sin(angle) + jx,
      height + jy,
      target.z + radius * Math.cos(angle) + jz,
    );
    camera.fov = clamp(shot.fovY * fovScale, 12, 95);
    camera.near = 0.1;
    camera.far = 60;
    camera.updateProjectionMatrix();
    camera.lookAt(target);

    const frozen = shot.role === 'vacuum';
    const animT = frozen ? shot.t0 : t;
    world.metal.rotation.y = animT * 0.35;
    world.wood.rotation.y = -animT * 0.22;
    const thermal = 0.5 + 0.5 * Math.sin(animT * 2.2);
    world.thermalRings.forEach((ring, i) => {
      const s = 1 + 0.07 * thermal * (i + 1) * (0.5 + shot.intensity);
      ring.scale.setScalar(s);
      ring.material.opacity = 0.16 + 0.34 * thermal;
    });
    world.dust.update(animT);

    if (payoff && t >= payoff.t0 && t < payoff.t0 + 0.9) {
      world.shockwave.trigger({
        x: 0.55, y: 0.55, z: 0, size: 5.5,
        progress: (t - payoff.t0) / 0.9, colorHex: '#ffd187',
      });
    } else {
      world.shockwave.trigger({ progress: -1 });
    }

    const focusDist = camera.position.distanceTo(target);
    return {
      frame,
      time: t,
      shot,
      shotIndex: shot.index,
      fovY: camera.fov,
      focusDist,
      thermal,
      post: {
        focusDist,
        dofRange: 2.2,
        maxBlur: 2.6,
        bloomAmt: 0.34 + shot.intensity * 0.22,
        exposure: 1.16,
        time: animT,
      },
    };
  }

  return { evaluateFrame };
}

export function drawSoulHud(ctx, state, manifest) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.clearRect(0, 0, W, H);
  const { shot, time, frame } = state;

  ctx.save();
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(8,12,18,0.55)';
  ctx.fillRect(48, 52, 620, 132);
  ctx.fillStyle = '#9fe8ff';
  ctx.font = '700 28px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText('MONARCH SOUL // BODY OPTICS', 70, 70);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '600 26px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText(`${shot.role.toUpperCase()}  ${shot.move}  ${shot.focalMm.toFixed(1)}mm  fovY ${state.fovY.toFixed(1)}`, 70, 112);
  ctx.fillStyle = 'rgba(255,255,255,0.66)';
  ctx.font = '500 22px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText(`f=${frame}  t=${time.toFixed(2)}s  shot ${state.shotIndex + 1}/${manifest.shots.length}`, 70, 148);

  // Beat-cadence strip: 2.5 s visual-upgrade grid + narrative beat marks.
  const barX = 90;
  const barY = Math.min(1490, H - 330);
  const barW = Math.min(800, W - 220);
  const windowStart = time - 1.0;
  const windowSpan = 4.0;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(barX, barY, barW, 3);
  for (const mark of manifest.cadence.marks) {
    if (mark.t < windowStart || mark.t > windowStart + windowSpan) continue;
    const x = barX + ((mark.t - windowStart) / windowSpan) * barW;
    ctx.fillStyle = mark.kind === 'visual-upgrade' ? '#ffc873' : '#7fe7ff';
    ctx.fillRect(x, barY - (mark.kind === 'visual-upgrade' ? 18 : 11), 3, mark.kind === 'visual-upgrade' ? 24 : 17);
  }
  ctx.fillStyle = '#ff7a7a';
  ctx.fillRect(barX + (1.0 / windowSpan) * barW - 1, barY - 24, 2, 36);

  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.font = '500 22px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText(`${manifest.slug}  |  seed ${manifest.seed}  |  ${manifest.style}`, barX, barY + 26);
  if (shot.role === 'vacuum') {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '700 40px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText('V A C U U M', W / 2, H * 0.22);
  }
  ctx.restore();
}