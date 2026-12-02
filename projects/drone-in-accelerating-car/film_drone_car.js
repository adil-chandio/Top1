import * as THREE from 'three';
import VOICE_LOCK from './voice-lock-drone-car.json' with { type: 'json' };

// MONARCH CAM — Drone in an Accelerating Car : 8-shot director.
export const SHOTS = VOICE_LOCK.shots;
export const CAPTIONS = VOICE_LOCK.captions;

const CAM_TABLE = {
  S01: { from: { pos: [0.6, 2.2, 3.2], look: [0, 1.9, -1.2], fov: 54 }, to: { pos: [0.25, 2.05, 1.6], look: [0, 1.9, -1.2], fov: 48 } },
  S02: { from: { pos: [-1.9, 2.5, -3.4], look: [0, 1.9, -1.0], fov: 50 }, to: { pos: [-1.6, 2.4, -3.1], look: [0, 1.85, -0.6], fov: 50 } },
  S03: { from: { pos: [3.9, 2.1, 0.6], look: [0, 1.9, -1.1], fov: 54 }, to: { pos: [3.4, 2.0, -0.4], look: [0, 1.9, -1.3], fov: 54 } },
  S04: { from: { pos: [0.2, 2.3, 4.4], look: [0, 2.0, -2.5], fov: 44 }, to: { pos: [0.1, 2.15, 1.2], look: [0, 2.0, -3.4], fov: 41 } },
  S05: { from: { pos: [-0.2, 2.35, 3.4], look: [-1.1, 2.05, -0.7], fov: 54 }, to: { pos: [-0.35, 2.3, 3.1], look: [-1.25, 2.1, -0.6], fov: 54 } },
  S06: { from: { pos: [-3.4, 1.6, 5.2], look: [0, 1.2, -0.6], fov: 47 }, to: { pos: [3.2, 1.55, 5.1], look: [0, 1.2, -0.6], fov: 47 } },
  S07: { from: { pos: [1.35, 1.9, -1.2], look: [1.9, 1.15, -4.4], fov: 54 }, to: { pos: [0.6, 2.1, 0.4], look: [-1.4, 2.0, -1.2], fov: 54 } },
  S08: { from: { pos: [0.4, 2.2, 2.2], look: [0, 1.8, -1.4], fov: 50 }, to: { pos: [0, 2.6, 6.2], look: [0, 1.8, -1.6], fov: 50 } },
};

function lerpV(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
function ease(k) { return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; }

export function createDroneCarDirector(world, camera) {
  function evaluateFrame(frame) {
    const t = frame / VOICE_LOCK.fps;
    world.update(t);
    const shot = SHOTS.find((s) => frame >= s.f0 && frame < s.f1) || SHOTS[SHOTS.length - 1];
    const cam = CAM_TABLE[shot.id];
    const k = ease(Math.min(Math.max((frame - shot.f0) / Math.max(shot.f1 - shot.f0, 1), 0), 1));
    const pos = lerpV(cam.from.pos, cam.to.pos, k);
    const look = lerpV(cam.from.look, cam.to.look, k);
    camera.position.set(pos[0], pos[1], pos[2]);
    camera.lookAt(look[0], look[1], look[2]);
    camera.fov = cam.from.fov + (cam.to.fov - cam.from.fov) * k;
    camera.updateProjectionMatrix();
    return { t, shot, postParams: {} };
  }
  return { evaluateFrame };
}

export function activeCaption(t) {
  return CAPTIONS.find((c) => t >= c.t0 && t < c.t1) || null;
}
