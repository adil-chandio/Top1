import * as THREE from 'three';
import { lensMmToThreeFovY } from '/tools/monarch-v6-imax-sdk/index.js';
import { FPS, TOTAL_FRAMES } from './film_abyssal_world.js';

export const SHOT_CUTS = [0, 102, 180, 270, 360, 426, 495, 606, 720, 900];

function clamp01(x) { return Math.max(0, Math.min(1, x)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function easeInOutCubic(u) { return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
function easeInOutSine(u) { return -(Math.cos(Math.PI * u) - 1) / 2; }
function easeOutCubic(u) { return 1 - Math.pow(1 - u, 3); }
function easeOutQuart(u) { return 1 - Math.pow(1 - u, 4); }
function easeInCubic(u) { return u * u * u; }
function smoothstep(a, b, x) { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); }

export function shotIndexForFrame(frame) {
  const f = Math.max(0, Math.min(TOTAL_FRAMES - 1, frame));
  for (let i = 0; i < SHOT_CUTS.length - 1; i++) {
    if (f >= SHOT_CUTS[i] && f < SHOT_CUTS[i + 1]) return i;
  }
  return SHOT_CUTS.length - 2;
}

export function createAbyssalDirector(renderer, world, composer, camA, W, H) {
  const camB = new THREE.PerspectiveCamera(45, W / H, 0.15, 240);
  const shots = [
    { id: 'S01', lens: 24 },
    { id: 'S02', lens: 24 },
    { id: 'S03', lens: 35 },
    { id: 'S04', lens: 90 },
    { id: 'S05', lens: 50 },
    { id: 'S06', lens: 28 },
    { id: 'S07', lens: 24 },
    { id: 'S08', lens: 35 },
    { id: 'S09', lens: 24 },
  ];
  const prevFwd = new THREE.Vector3();
  const prevPos = new THREE.Vector3();
  let hasPrev = false;
  let lastFrame = -999;

  const BUOY_REST = new THREE.Vector3(-0.35, 0.85, -0.35);

  function sonarShellState(t) {
    const out = [];
    for (const t0 of [12.40, 13.40]) {
      const dt = t - t0;
      if (dt >= 0 && dt < 1.85) {
        const r = 0.25 + dt * 9.2;
        out.push({ center: BUOY_REST.clone(), radius: r, alpha: Math.pow(1 - dt / 1.85, 1.4) * 0.85 * smoothstep(0.0, 0.06, dt) });
      } else {
        out.push(null);
      }
    }
    return out;
  }

  function evaluateShot(shotIdx, frame, camera) {
    const t = frame / FPS;
    const f0 = SHOT_CUTS[shotIdx];
    const f1 = SHOT_CUTS[shotIdx + 1];
    const u = clamp01((frame - f0) / Math.max(1, f1 - f0));
    const sid = shots[shotIdx].id;
    const aspect = W / H;
    const baseFovY16 = lensMmToThreeFovY(shots[shotIdx].lens, '16:9_long');
    const halfWidthTan = Math.tan(THREE.MathUtils.degToRad(baseFovY16 * 0.5)) * (16 / 9);
    camera.fov = THREE.MathUtils.radToDeg(2.0 * Math.atan(halfWidthTan / aspect));
    camera.aspect = aspect;
    camera.near = shotIdx === 3 ? 0.05 : 0.15;
    camera.far = 240.0;

    let scene = world.trenchScene;
    let focusDist = 28.0;
    let aperture = 0.00004;
    let exposure = 1.05;
    let bloom = 0.42;
    let extinctionScale = 1.0;
    let riftOpen = 1.0;
    let riftCollapse = 0.0;
    let riftIntensity = 1.0;
    let vacuum = 0.0;
    let panic = 0.0;
    let subState = null;
    let devonianState = null;

    if (shotIdx === 0) {
      // S01: Hadal trench EWS — Kronos-7 descends toward the violet hex rift above coral vents
      camera.position.set(0.0, 1.2, 30.0);
      camera.lookAt(0.0, 3.0, 0.0);
      const e = easeOutCubic(u);
      subState = {
        pos: new THREE.Vector3(lerp(-2.4, -0.2, e), lerp(2.55, 2.78, e), lerp(11.0, 3.6, e)),
        lookTarget: new THREE.Vector3(1.5, 3.2, -4.0),
        lampPower: 1.05,
        spotIntensity: 115.0,
      };
      focusDist = 28.5;
      aperture = 0.00003;
      riftOpen = 0.92 + 0.04 * Math.sin(t * 1.8);
      riftIntensity = 1.0;
    } else if (shotIdx === 1) {
      // S02: Push-in as hexagonal rift dilates and swallows Kronos-7's bow
      const e = easeInOutCubic(u);
      camera.position.set(0.0, lerp(2.4, 2.6, e), lerp(18.0, 13.5, e));
      camera.lookAt(0.5, 2.9, -2.5);
      const touch = smoothstep(0.55, 1.0, u);
      subState = {
        pos: new THREE.Vector3(lerp(0.8, 1.5, u), lerp(3.0, 3.2, u), lerp(6.5, -3.0, u)),
        lookTarget: new THREE.Vector3(1.5, 3.2, -12.0),
        lampPower: 1.15 + touch * 0.6,
        spotIntensity: 120.0,
        riftCharge: 1.0 + touch * 1.8,
      };
      riftOpen = lerp(0.90, 1.10, easeOutCubic(u));
      riftIntensity = 1.05 + touch * 0.95;
      bloom = 0.44 + touch * 0.18;
      focusDist = camera.position.distanceTo(new THREE.Vector3(1.5, 3.2, -4.0));
      aperture = 0.00004;
    } else if (shotIdx === 2) {
      // S03: Paleozoic sea — Anomalocaris glides past in metachronal lobe-wave propulsion
      scene = world.devonianScene;
      const e = easeOutCubic(u);
      camera.position.set(lerp(-2.8, -1.35, e), 1.6, lerp(7.2, 6.6, e));
      camera.lookAt(lerp(0.0, 0.45, e), 1.35, 0.6);
      const ax = lerp(-1.2, 1.4, u);
      // Sub stays OFF-FRAME LEFT; only its twin volumetric headlamp shafts rake the Anomalocaris!
      subState = {
        pos: new THREE.Vector3(-8.2, 3.2, 2.2),
        lookTarget: new THREE.Vector3(ax + 0.4, 1.35, 2.0),
        lampPower: 1.10,
        spotIntensity: 150.0,
      };
      devonianState = {
        anom: {
          pos: [ax, 1.35 + Math.sin(t * 2.1) * 0.06, 2.05],
          yaw: -0.85 + Math.sin(t * 0.9) * 0.08, // 3/4 front: both stalked eyes + oral cone + spiny appendages
          pitch: Math.sin(t * 1.7) * 0.04,
          roll: Math.sin(t * 1.3) * 0.08,
        },
      };
      // Scale Anomalocaris for MWS presence (~2.0 m adult display specimen)
      world.updateWorldScaleAnom = 1.55;
      focusDist = camera.position.distanceTo(new THREE.Vector3(ax, 1.35, 1.45));
      aperture = 0.00004;
      exposure = 1.10;
    } else if (shotIdx === 3) {
      // S04: 90mm MACRO — 3/4 front close-up on Opabinia's 5 stalked eyes + 5-spined proboscis claw pinch
      scene = world.devonianScene;
      camera.position.set(0.95, 1.34, 1.88);
      camera.lookAt(-0.01, 1.09, 0.03);
      const strike = smoothstep(10.0, 10.22, t) * (1.0 - smoothstep(10.55, 11.25, t));
      const probeLift = 0.26 - strike * 0.46 + Math.sin(t * 1.6) * 0.04;
      subState = {
        pos: new THREE.Vector3(2.6, 2.3, 2.2),
        lookTarget: new THREE.Vector3(-0.05, 1.15, 0.0),
        lampPower: 0.45,
        spotIntensity: 12.0,
      };
      devonianState = {
        opab: {
          pos: [-0.25, 1.08 + Math.sin(t * 1.9) * 0.010, -0.25],
          yaw: -0.78,
          pitch: 0.03,
          roll: 0.03,
          proboscisLift: probeLift,
          proboscisSweep: Math.sin(t * 1.2) * 0.04,
          keyIntensity: 9.5,
          keyTarget: [-0.02, 1.15, 0.02],
        },
        trilobiteStartle: strike * 0.15,
      };
      focusDist = camera.position.distanceTo(new THREE.Vector3(-0.04, 1.20, 0.0));
      aperture = 0.00011;
      exposure = 1.08;
      bloom = 0.36;
      extinctionScale = 0.45;
    } else if (shotIdx === 4) {
      // S05: Lateral truck — belly bay drops sonar decoy; cyan acoustic shells at 12.4s & 13.4s
      scene = world.devonianScene;
      const e = easeInOutSine(u);
      camera.position.set(lerp(3.9, 1.4, e), lerp(1.95, 1.85, e), 7.8);
      camera.lookAt(lerp(-0.4, -0.7, e), 1.45, 0.1);
      const drop = smoothstep(12.05, 12.38, t);
      const buoyPos = new THREE.Vector3(lerp(-0.75, BUOY_REST.x, drop), lerp(1.35, BUOY_REST.y, drop), lerp(0.45, BUOY_REST.z, drop));
      let buoyFlash = 4.0;
      for (const t0 of [12.40, 13.40]) {
        const dt = t - t0;
        if (dt >= 0 && dt < 0.35) buoyFlash += 45.0 * Math.exp(-dt * 10.0);
      }
      subState = {
        pos: new THREE.Vector3(lerp(-0.9, -0.6, u), 2.10, lerp(0.6, 0.2, u)),
        lookTarget: new THREE.Vector3(0.2, 1.1, -4.0),
        lampPower: 1.10,
        spotIntensity: 80.0,
        buoyPos,
        buoyFlash,
        sonarShells: sonarShellState(t),
      };
      const startle = smoothstep(12.45, 13.3, t) * 0.7 + smoothstep(13.45, 14.2, t) * 0.5;
      devonianState = {
        anom: { pos: [lerp(-5.5, -8.5, startle), 3.2, -5.5], yaw: 2.4, roll: 0.25 * startle },
        trilobiteStartle: startle,
      };
      focusDist = camera.position.distanceTo(new THREE.Vector3(-0.6, 1.6, 0.2));
      aperture = 0.00005;
      exposure = 1.08;
    } else if (shotIdx === 5) {
      // S06: Wide dread — sonar fades, 330ms digital vacuum at 16.10..16.43s, twin amber eye glints at 16.35s
      scene = world.devonianScene;
      camera.position.set(0.0, 1.0, 22.0);
      camera.lookAt(0.0, 2.0, -6.0);
      vacuum = smoothstep(16.08, 16.13, t) * (1.0 - smoothstep(16.42, 16.50, t));
      const eyeIgnite = smoothstep(16.30, 16.37, t);
      const lampFade = 1.0 - smoothstep(14.6, 16.0, t) * 0.75;
      subState = {
        pos: new THREE.Vector3(-1.6, 2.3, 3.5),
        lookTarget: new THREE.Vector3(0.8, 2.3, -8.0),
        lampPower: lampFade * (1.0 - vacuum * 0.6),
        spotIntensity: 85.0,
        buoyPos: BUOY_REST.clone(),
        buoyFlash: Math.max(0, 3.0 * (1 - (t - 14.2) / 1.8)) * (1 - vacuum),
        sonarShells: sonarShellState(t),
      };
      devonianState = {
        dunk: {
          visible: true,
          pos: [0.8, 1.9, -7.2],
          yaw: Math.PI / 2 - 0.08, // facing +Z toward sub/camera out of the blackness!
          gape: 0.04,
          eyeGlow: (0.5 + eyeIgnite * 6.0) * (0.3 + 0.7 * vacuum),
          jawLight: 0.4 * (1 - vacuum),
          eyeGlintsWorld: [[0.44, 2.42, -3.65], [1.16, 2.42, -3.65]],
          glintStrength: eyeIgnite * (0.55 + 0.45 * vacuum),
        },
      };
      focusDist = 26.0;
      aperture = 0.00003;
      exposure = 1.12;
      bloom = 0.46 + vacuum * 0.35;
    } else if (shotIdx === 6) {
      // S07: Low 24mm orbit-arc — 8.8m Dunkleosteus bursts out of the trench, four-bar gape flaring
      scene = world.devonianScene;
      const e = easeOutQuart(u);
      const arc = lerp(-0.38, 0.12, e);
      const camR = lerp(13.6, 11.4, e);
      camera.position.set(Math.sin(arc) * camR - 0.5, lerp(0.55, 1.15, e), Math.cos(arc) * camR);
      const charge = easeOutCubic(clamp01((t - 16.5) / 2.9));
      const dz = lerp(-7.2, 2.0, charge);
      const dx = lerp(0.8, -2.4, charge);
      camera.lookAt(lerp(0.2, -0.9, charge), lerp(1.9, 2.0, charge), lerp(-2.0, 0.9, charge));
      panic = smoothstep(17.0, 18.2, t) * 0.85;
      // Sub climbs up-right away from lunge path; its beams rake across the armored flank
      subState = {
        pos: new THREE.Vector3(lerp(-0.5, 4.5, smoothstep(17.0, 19.6, t)), lerp(2.4, 3.0, charge), lerp(3.2, 5.4, charge)),
        lookTarget: new THREE.Vector3(dx + 2.0, 2.1, dz + 0.5),
        lampPower: 1.45,
        spotIntensity: 150.0,
        buoyPos: BUOY_REST.clone(),
        buoyFlash: 6.0,
      };
      const yaw = lerp(Math.PI / 2 - 0.08, 0.82, smoothstep(16.8, 19.2, t));
      devonianState = {
        dunk: {
          visible: true,
          pos: [dx, 2.0, dz],
          yaw,
          pitch: Math.sin(t * 1.8) * 0.04,
          roll: -0.10 * charge,
          gape: lerp(0.12, 0.95, smoothstep(16.9, 18.8, t)),
          eyeGlow: 5.5,
          jawLight: 18.0,
        },
      };
      focusDist = camera.position.distanceTo(new THREE.Vector3(dx + 1.5, 2.0, dz + 1.0));
      aperture = 0.000035;
      exposure = 1.08;
      bloom = 0.48;
    } else if (shotIdx === 7) {
      // S08: MCU 35mm — guillotine bone-blade slam on sonar decoy at 20.90s + cavitation torus
      scene = world.devonianScene;
      const slamT = 20.90;
      const shakeDt = t - slamT;
      const shake = shakeDt >= 0 ? smoothstep(0.0, 0.05, shakeDt) * Math.exp(-shakeDt * 5.5) * 0.03 : 0.0;
      camera.position.set(
        1.6 + Math.sin(t * 91.0) * shake,
        2.1 + Math.cos(t * 83.0) * shake * 0.7,
        8.6,
      );
      camera.lookAt(0.10, 1.80, 1.10);
      // Dunk root placed so jaws sit right over BUOY_REST in 3/4 starboard profile
      const lungeIn = easeOutCubic(clamp01((t - 20.2) / 0.65));
      const retreat = smoothstep(21.35, 23.9, t);
      const rootPos = [
        lerp(-2.6, -3.15, lungeIn) - retreat * 4.2,
        1.18 + Math.sin(t * 2.0) * 0.03 - retreat * 0.3,
        lerp(1.15, 0.35, lungeIn) - retreat * 5.5,
      ];
      // Snout points +X & slightly -Z so starboard blades face camera at z=7.8
      const yaw = -0.38 + retreat * 1.25;
      let gape = 1.0;
      if (t >= slamT) {
        gape = 1.0 - smoothstep(slamT, slamT + 0.12, t);
        // Secondary crush chew at 22.15s
        const chew = smoothstep(21.65, 21.95, t) * (1.0 - smoothstep(22.15, 22.28, t));
        gape = Math.max(gape, chew * 0.42);
      }
      // Jaws reach buoy at slam; buoy crumples & vanishes in cyan sparks
      const crushed = t >= slamT + 0.05;
      const spark = shakeDt >= 0 && shakeDt < 0.6 ? 12.0 * Math.exp(-shakeDt * 8.0) : 0.0;
      const cavDt = t - slamT;
      const cav = cavDt >= 0 && cavDt < 0.95
        ? { radius: 0.35 + easeOutCubic(cavDt / 0.95) * 4.2, progress: cavDt / 0.95, alpha: Math.pow(1 - cavDt / 0.95, 1.3) * 1.15 }
        : null;
      panic = lerp(0.85, 1.0, smoothstep(slamT, slamT + 0.15, t)) * (1 - retreat * 0.45);
      const bitePoint = new THREE.Vector3(3.85, 0.02, 0.38).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(new THREE.Vector3(...rootPos));
      subState = {
        pos: new THREE.Vector3(4.4, 2.9, 4.4),
        lookTarget: new THREE.Vector3(-0.2, 1.8, 0.6),
        lampPower: 1.15,
        spotIntensity: 62.0,
        buoyPos: bitePoint,
        buoyFlash: 1.6 + spark,
        buoyScale: crushed ? 0.22 : 1.0,
      };
      devonianState = {
        dunk: {
          visible: true,
          pos: rootPos,
          yaw,
          pitch: -0.04 + (t >= slamT ? Math.exp(-Math.max(0, shakeDt) * 6.0) * 0.05 : 0),
          roll: 0.04,
          gape,
          eyeGlow: 5.0 + (shakeDt >= 0 ? Math.exp(-shakeDt * 4.0) * 8.0 : 0),
          jawLight: 15.0 + spark * 0.4,
          cavitation: cav,
        },
        trilobiteStartle: 1.6,
      };
      // Blade shear plane ~0.35 m ahead of root+3.6 along snout
      const bladeWorld = new THREE.Vector3(3.4, 0.35, 0.55).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(new THREE.Vector3(...rootPos));
      focusDist = camera.position.distanceTo(bladeWorld);
      aperture = 0.00006;
      exposure = 1.06;
      bloom = 0.44 + (cav ? cav.alpha * 0.10 : 0);
    } else {
      // S09: Return to exact S01 tripod lock — Kronos-7 reverses out of sealing rift, 0.8s mist-loop
      camera.position.set(0.0, 1.2, 30.0);
      camera.lookAt(0.0, 3.0, 0.0);
      const e = easeInOutCubic(clamp01(u / 0.82));
      subState = {
        pos: new THREE.Vector3(lerp(1.5, 0.6, e), lerp(3.2, 2.85, e), lerp(-2.8, 6.5, e)),
        lookTarget: new THREE.Vector3(1.5, 3.2, -4.0), // backing out stern-first, bow still facing rift!
        lampPower: 1.15,
        spotIntensity: 110.0,
        riftCharge: 1.6 - e * 0.6,
      };
      const seal = smoothstep(25.4, 29.15, t);
      riftOpen = lerp(1.0, 0.0, easeInCubic(seal));
      riftCollapse = smoothstep(27.8, 29.15, t) * (1.0 - smoothstep(29.15, 29.55, t));
      riftIntensity = 1.1 + riftCollapse * 0.8;
      if (t > 29.2) riftIntensity = Math.max(0.0, 1.0 - smoothstep(29.15, 29.5, t));
      panic = 0.25 * (1 - seal);
      focusDist = 28.5;
      aperture = 0.00003;
      bloom = 0.42 + riftCollapse * 0.25;
    }

    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    // Anomalocaris staging scale (only applied when visible in S03/S05)
    // Kept idempotent so repeated frame evaluation never accumulates scale.
    world.setAnomScale?.(shotIdx === 2 ? 1.55 : 1.0);

    world.updateWorld({
      time: t,
      activeScene: scene,
      camera,
      riftOpen,
      riftCollapse,
      riftIntensity,
      vacuum,
      panic,
      subState,
      devonianState,
      extinctionScale,
    });

    return { sid, scene, focusDist, aperture, exposure, bloom, vacuum, panic };
  }

  function renderEvalToRT(rt, cam, ev) {
    renderer.setRenderTarget(rt);
    renderer.clear(true, true, true);
    world.backdrop.render(cam, { paleozoic: ev.scene === world.devonianScene ? 1.0 : 0.0 });
    renderer.render(ev.scene, cam);
  }

  function render3DFrame(frame) {
    const shotIdx = shotIndexForFrame(frame);
    const t = frame / FPS;

    const evalA = evaluateShot(shotIdx, frame, camA);
    const curFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camA.quaternion);
    let motionVec = [0.0, 0.0];
    const isCut = SHOT_CUTS.includes(frame) || lastFrame !== frame - 1;
    if (!isCut && hasPrev) {
      const dFwd = curFwd.clone().sub(prevFwd);
      const dPos = camA.position.clone().sub(prevPos);
      motionVec = [
        THREE.MathUtils.clamp((dFwd.x - dPos.x * 0.002) * -0.06, -0.0032, 0.0032),
        THREE.MathUtils.clamp((dFwd.y - dPos.y * 0.002) * 0.06, -0.0032, 0.0032),
      ];
    }
    prevFwd.copy(curFwd);
    prevPos.copy(camA.position);
    hasPrev = true;
    lastFrame = frame;

    renderEvalToRT(composer.rtA, camA, evalA);

    // Sub-bass / transient optical coupling on diegetic sound anchors
    let audioSub = 0.0;
    let audioTrans = 0.0;
    if (t >= 4.6) audioSub += Math.exp(-(t - 4.6) * 2.5) * 0.35;
    for (const hitT of [12.40, 13.40]) {
      const d = t - hitT;
      if (d >= 0 && d < 0.35) audioTrans = Math.max(audioTrans, Math.exp(-d * 12.0) * 0.22);
    }
    if (t >= 16.60 && shotIdx === 6) audioSub = Math.max(audioSub, 0.45 + 0.35 * Math.exp(-(t - 16.6) * 1.8));
    const slamD = t - 20.90;
    if (slamD >= 0 && shotIdx === 7) {
      audioSub = Math.max(audioSub, Math.exp(-slamD * 3.2) * 0.75);
      audioTrans = Math.max(audioTrans, Math.exp(-slamD * 14.0) * 0.30);
    }
    if (t >= 29.0 && shotIdx === 8) audioSub = Math.max(audioSub, Math.exp(-(t - 29.0) * 5.0) * 0.55);

    const postOpts = {
      focusDist: evalA.focusDist,
      aperture: evalA.aperture,
      bloomStrength: evalA.bloom,
      exposure: evalA.exposure,
      time: t,
      vignette: shotIdx === 5 ? 0.34 : 0.25,
      grain: 0.011,
      chromatic: 0.0007,
      motionVec,
      audioSub,
      audioTrans,
      gtaoStrength: shotIdx === 3 ? 0.30 : 0.45,
      scopeCrop: 0.0,
    };

    // Loop closure: S09 -> S01 Seamless Mist-Bokeh Dissolve (mode 6) across f=876..899 (0.8s)
    if (frame >= 876) {
      const p = (frame - 876) / 23.0;
      const loopFrame = Math.max(0, frame - 899);
      const evalB = evaluateShot(0, loopFrame, camB);
      renderEvalToRT(composer.rtB, camB, evalB);
      const loopPost = {
        ...postOpts,
        focusDist: lerp(evalA.focusDist, evalB.focusDist, p),
        aperture: lerp(evalA.aperture, evalB.aperture, p),
        bloomStrength: lerp(evalA.bloom, evalB.bloom, p),
        exposure: lerp(evalA.exposure, evalB.exposure, p),
        vignette: lerp(postOpts.vignette, 0.25, p),
        time: p >= 1.0 ? 0.0 : lerp(t, 0.0, p),
        motionVec: [motionVec[0] * (1.0 - p), motionVec[1] * (1.0 - p)],
        audioSub: audioSub * (1.0 - p),
        audioTrans: audioTrans * (1.0 - p),
      };
      composer.composePreRendered(camA, camB, { mode: 6, progress: p, flashTint: 0x2d3b66 }, loopPost);
      return { shot: 'S09_LOOP', t, ...evalA };
    }

    composer.composePreRendered(camA, camB, null, postOpts);
    return { shot: evalA.sid, t, ...evalA };
  }

  return { render3DFrame, evaluateShot, camA, camB };
}
