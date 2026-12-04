import * as THREE from 'three';
import { lensMmToThreeFovY } from '/tools/monarch-v6-imax-sdk/index.js';
import { FPS, TOTAL_FRAMES } from './film_kairos_world.js';

export const SHOT_CUTS = [0, 96, 192, 288, 384, 480]; // exact frame boundaries @ 30 fps

function easeInOutCubic(u) {
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}
function easeOutQuart(u) {
  return 1 - Math.pow(1 - u, 4);
}
function clamp01(x) { return Math.max(0, Math.min(1, x)); }

export function shotIndexForFrame(frame) {
  const f = Math.max(0, Math.min(TOTAL_FRAMES - 1, frame));
  for (let i = 0; i < SHOT_CUTS.length - 1; i++) {
    if (f >= SHOT_CUTS[i] && f < SHOT_CUTS[i + 1]) return i;
  }
  return 4;
}

export function createKairosDirector(renderer, world, composer, camA, W, H) {
  const camB = new THREE.PerspectiveCamera(45, W / H, 0.35, 320);
  const planShots = [
    { id: 'S01', lens: 24 },
    { id: 'S02', lens: 28 },
    { id: 'S03', lens: 24 },
    { id: 'S04', lens: 50 },
    { id: 'S05', lens: 24 },
  ];
  const bhDir = new THREE.Vector3(0.085, 0.37, -0.925).normalize();
  const prevFwd = new THREE.Vector3();
  const prevPos = new THREE.Vector3();
  let hasPrev = false;
  let lastFrame = -999;

  /**
   * Evaluates a single shot's camera, world state and sky parameters deterministically.
   * `frame` may be fractional for shutter sampling.
   */
  function evaluateShot(shotIdx, frame, camera) {
    const t = frame / FPS;
    const f0 = SHOT_CUTS[shotIdx];
    const f1 = SHOT_CUTS[shotIdx + 1];
    const u = clamp01((frame - f0) / Math.max(1, f1 - f0));
    const sid = planShots[shotIdx].id;
    const aspect = W / H;
    // Keep horizontal framing identical when previewing in 9:16 vs 16:9 by locking horizontal FOV!
    const baseFovY16 = lensMmToThreeFovY(planShots[shotIdx].lens, '16:9_long');
    const halfWidthTan = Math.tan(THREE.MathUtils.degToRad(baseFovY16 * 0.5)) * (16 / 9);
    camera.fov = THREE.MathUtils.radToDeg(2.0 * Math.atan(halfWidthTan / aspect));
    camera.aspect = aspect;

    let scene = world.canyonScene;
    let focusDist = 45.0;
    let aperture = 0.00008;
    let exposure = 0.98;
    let bloom = 0.40;
    let skyParams = {
      time: t,
      atmosphere: 1.0,
      bhDir,
      distanceRs: 32.0,
      diskInclDeg: 80.0,
      diskRollDeg: -8.0,
      diskIntensity: 1.0,
      hazeExtinction: 0.52,
    };

    if (shotIdx === 0) {
      // S01: Locked riverbank wide — walker strides left->right, talon impacts at ~0.53s, 1.73s, 2.93s
      camera.near = 0.35; camera.far = 320.0;
      camera.position.set(0.0, 1.4, 38.0);
      camera.lookAt(0.0, 7.8, -10.0);
      world.walker.setVisible(true);
      world.updateCanyon(t, 'S01');
      world.walker.pose(t + 0.31, { advance: true, timeOffset: -0.31 });
      focusDist = 41.0;
      skyParams.distanceRs = 34.0;
      skyParams.diskIntensity = 0.95;
    } else if (shotIdx === 1) {
      // S02: Low-angle monolith push-in with rising V14 blueprint scan wave (walker off-axis right)
      camera.near = 0.35; camera.far = 320.0;
      const e = easeInOutCubic(u);
      camera.position.set(
        THREE.MathUtils.lerp(6.0, 4.2, e),
        THREE.MathUtils.lerp(2.2, 3.1, e),
        THREE.MathUtils.lerp(26.0, 21.8, e)
      );
      camera.lookAt(-3.4, THREE.MathUtils.lerp(12.2, 13.4, e), -18.0);
      world.walker.setVisible(false);
      world.updateCanyon(t, 'S02');
      focusDist = camera.position.distanceTo(new THREE.Vector3(-3.5, 12.5, -18.0));
      aperture = 0.00025;
      skyParams.distanceRs = 32.0;
      skyParams.diskIntensity = 1.05;
    } else if (shotIdx === 2) {
      // S03: Upward tilt past monolith crown revealing raymarched Gargantua after audio vacuum
      camera.near = 0.35; camera.far = 360.0;
      camera.position.set(2.0, 3.0, 18.0);
      const e = easeOutQuart(clamp01((t - 6.4) / 1.65));
      const lookStart = new THREE.Vector3(-3.5, 22.0, -18.0);
      const lookEnd = camera.position.clone().addScaledVector(bhDir, 54.0);
      const look = lookStart.lerp(lookEnd, e);
      camera.lookAt(look);
      world.walker.setVisible(false);
      world.updateCanyon(t, 'S03');
      // Hyperfocal deep-focus: monolith (38 m) AND Gargantua (infinity) both stay crisp on 12-tap Vogel disk
      focusDist = 55.0;
      aperture = 0.000015;
      skyParams.distanceRs = THREE.MathUtils.lerp(30.0, 20.5, e);
      skyParams.hazeExtinction = THREE.MathUtils.lerp(0.55, 0.22, e);
      skyParams.diskIntensity = 1.18;
      bloom = 0.50;
      exposure = 0.94;
    } else if (shotIdx === 3) {
      // S04: Hard-vacuum orbital probe against unfiltered geodesic lensing
      scene = world.orbitScene;
      camera.near = 0.15; camera.far = 60.0;
      camera.position.set(0.5, 0.3, 7.5);
      camera.lookAt(0.0, 0.0, 0.0);
      world.walker.setVisible(false);
      world.updateOrbit(t);
      focusDist = 7.45;
      aperture = 0.00010;
      exposure = 1.0;
      bloom = 0.42;
      skyParams = {
        time: t,
        atmosphere: 0.0,
        bhDir: new THREE.Vector3(-0.055, -0.025, -1.0).normalize(),
        distanceRs: 22.5,
        diskInclDeg: 80.0,
        diskRollDeg: -13.0,
        diskIntensity: 1.15,
        hazeExtinction: 0.0,
      };
    } else {
      // S05: Return to exact S01 riverbank tripod lock; walker halted beneath hazy photon ring
      camera.near = 0.35; camera.far = 320.0;
      camera.position.set(0.0, 1.4, 38.0);
      camera.lookAt(0.0, 7.8, -10.0);
      world.walker.setVisible(true);
      world.updateCanyon(t, 'S05');
      world.walker.pose(3.51, { advance: false, timeOffset: t - 3.51 });
      focusDist = 41.0;
      const settle = 1.0 - clamp01((u - 0.35) / 0.65);
      skyParams.distanceRs = THREE.MathUtils.lerp(34.0, 28.0, settle);
      skyParams.diskIntensity = THREE.MathUtils.lerp(0.95, 1.10, settle);
    }

    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    return { sid, scene, focusDist, aperture, exposure, bloom, skyParams };
  }

  function renderSceneInto(rt, camera, evalResult) {
    world.sky.render(camera, evalResult.skyParams);
    renderer.setRenderTarget(rt);
    renderer.clear(true, true, true);
    if (evalResult.scene === world.canyonScene) {
      // Blit sky first (depthWrite=false), then opaque PBR + transparent VFX in sorted order
      world.sky.blitToActiveTarget();
      renderer.render(evalResult.scene, camera);
    } else {
      world.sky.blitToActiveTarget();
      renderer.render(evalResult.scene, camera);
    }
  }

  function render3DFrame(frame) {
    const shotIdx = shotIndexForFrame(frame);
    const t = frame / FPS;

    // Angular-pan 180°-shutter motion vector (zeroed across shot cuts!)
    const evalA = evaluateShot(shotIdx, frame, camA);
    const curFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camA.quaternion);
    let motionVec = [0.0, 0.0];
    const isCut = SHOT_CUTS.includes(frame) || lastFrame !== frame - 1;
    if (!isCut && hasPrev && evalA.scene === world.canyonScene) {
      const dFwd = curFwd.clone().sub(prevFwd);
      const dPos = camA.position.clone().sub(prevPos);
      // Sub-pixel 180° shutter motion vector: finalMat uses 3 discrete taps/side, so keep |mv| <= 0.0032 UV
      // (~2.3 px total spread -> <= 0.8 px per tap, zero discrete ghost lines on thin bright geometry!)
      motionVec = [
        THREE.MathUtils.clamp((dFwd.x - dPos.x * 0.002) * -0.06, -0.0032, 0.0032),
        THREE.MathUtils.clamp((dFwd.y - dPos.y * 0.002) * 0.06, -0.0032, 0.0032),
      ];
    }
    prevFwd.copy(curFwd);
    prevPos.copy(camA.position);
    hasPrev = true;
    lastFrame = frame;

    const renderEvalToRT = (rt, cam, ev) => {
      if (ev.scene === world.canyonScene) {
        world.renderReflection(cam, ev.skyParams);
        const wu = world.waterMat.userData.waterUniforms;
        wu.uProjSky.value.copy(cam.projectionMatrix);
        wu.uViewSky.value.copy(cam.matrixWorldInverse);
      }
      world.sky.render(cam, ev.skyParams);
      renderer.setRenderTarget(rt);
      renderer.clear(true, true, true);
      world.sky.blitToActiveTarget();
      renderer.render(ev.scene, cam);
    };

    renderEvalToRT(composer.rtA, camA, evalA);

    // Sub-bass / transient optical coupling on key impacts
    let audioSub = 0.0;
    let audioTrans = 0.0;
    if (shotIdx === 0) {
      for (const hitT of [0.53, 1.73, 2.93]) {
        const d = t - hitT;
        if (d >= 0 && d < 0.45) audioSub = Math.max(audioSub, Math.exp(-d * 9.0) * 0.85);
      }
    } else if (shotIdx === 2) {
      const d = t - 6.55;
      if (d >= 0) audioSub = Math.exp(-d * 2.2) * 0.65;
    } else if (shotIdx === 3) {
      audioSub = 0.18 + 0.08 * Math.sin(t * 3.0);
    }

    const postOpts = {
      focusDist: evalA.focusDist,
      aperture: evalA.aperture,
      bloomStrength: evalA.bloom,
      exposure: evalA.exposure,
      time: t,
      vignette: evalA.scene === world.orbitScene ? 0.18 : 0.26,
      grain: 0.011,
      chromatic: 0.0007,
      motionVec,
      audioSub,
      audioTrans,
      gtaoStrength: evalA.scene === world.orbitScene ? 0.35 : 0.48,
      scopeCrop: 0.0,
    };

    // Transition 1: S03 -> S04 Z-Portal Match-Through (mode 7) across f=285..293 (9 frames)
    if (frame >= 285 && frame < 294) {
      const evOut = evaluateShot(2, 287.99, camA);
      renderEvalToRT(composer.rtA, camA, evOut);
      const evIn = evaluateShot(3, 288.0 + (frame - 285) * 0.35, camB);
      renderEvalToRT(composer.rtB, camB, evIn);
      const p = (frame - 285) / 8.0;
      composer.composePreRendered(camA, camB, { mode: 7, progress: p, flashTint: 0xffc478 }, {
        ...postOpts,
        focusDist: p < 0.5 ? 120.0 : 7.45,
        aperture: 0.004,
        motionVec: [0.0, 0.0],
      });
      return { shot: 'S03->S04_PORTAL', t, ...evOut };
    }

    // Transition 2: S05 -> S01 Seamless Mist-Bokeh Loop Closure (mode 6) across f=456..479
    if (frame >= 456) {
      const p = (frame - 456) / 23.0;
      // Hold exact frame 0 on incoming B across the dissolve -> f=479 is bit-identical to f=0
      const loopFrame = Math.max(0, frame - 479);
      const evalB = evaluateShot(0, loopFrame, camB);
      renderEvalToRT(composer.rtB, camB, evalB);
      const loopPost = {
        ...postOpts,
        focusDist: THREE.MathUtils.lerp(evalA.focusDist, evalB.focusDist, p),
        aperture: THREE.MathUtils.lerp(evalA.aperture, evalB.aperture, p),
        bloomStrength: THREE.MathUtils.lerp(evalA.bloom, evalB.bloom, p),
        exposure: THREE.MathUtils.lerp(evalA.exposure, evalB.exposure, p),
        time: p >= 1.0 ? 0.0 : THREE.MathUtils.lerp(t, 0.0, p),
        motionVec: [motionVec[0] * (1.0 - p), motionVec[1] * (1.0 - p)],
        audioSub: audioSub * (1.0 - p),
      };
      composer.composePreRendered(camA, camB, { mode: 6, progress: p, flashTint: 0x8c7668 }, loopPost);
      return { shot: 'S05_LOOP', t, ...evalA };
    }

    composer.composePreRendered(camA, camB, null, postOpts);
    return { shot: evalA.sid, t, ...evalA };
  }

  return {
    render3DFrame,
    evaluateShot,
    camA,
    camB,
  };
}
