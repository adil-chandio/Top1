/**
 * CAMBRIAN GENESIS — DIRECTOR & CINEMATIC TYPOGRAPHY (`director_cambrian.js`)
 * 6-shot 30.000s (900f @ 30fps) cut locked to the voice-00 master.
 *
 *  S01  0–145   Abyssal descent · alien ocean cathedral · "CAMBRIAN GENESIS"
 *  S02  145–252 Anomalocaris apex reveal (megalophobic low angle)
 *  S03  252–383 24,000-lens compound eye macro · blueprint -> PBR scan
 *  S04  383–604 "Wait." vertigo contra-zoom -> 32-plate camera-shutter iris snap
 *  S05  604–727 Opabinia & Hallucigenia silhouetted by black smokers
 *  S06  727–900 Mudslide burial -> Burgess Shale fossil plate -> end title
 */
import * as THREE from 'three';

export const FPS = 30;
export const TOTAL_FRAMES = 900;
export const DURATION = 30.0;

const TAU = Math.PI * 2;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeInOut = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
const easeOut = (x) => 1 - Math.pow(1 - x, 3);

const SHOTS = [
  { id: 'S01', f0: 0, title: 'CAMBRIAN GENESIS', kicker: 'BURGESS SHALE · 508 MILLION YEARS BEFORE PRESENT' },
  { id: 'S02', f0: 145, title: 'ANOMALOCARIS', kicker: "EARTH'S FIRST APEX PREDATOR" },
  { id: 'S03', f0: 252, title: '24,000 LENSES', kicker: 'COMPOUND EYE · HEXAGONAL OMMATIDIA' },
  { id: 'S04', f0: 383, title: '32 PLATES', kicker: 'PEYTOIA ORAL CONE · LIVING CAMERA SHUTTER' },
  { id: 'S05', f0: 604, title: 'THE OTHERS', kicker: 'OPABINIA REGALIS · HALLUCIGENIA SPARSIA' },
  { id: 'S06', f0: 727, title: 'FROZEN IN BLACK STONE', kicker: 'THE BURGESS SHALE · 508 MYA' },
];

function shotAt(frame) {
  for (let i = SHOTS.length - 1; i >= 0; i--) {
    if (frame >= SHOTS[i].f0) {
      const s = SHOTS[i];
      const next = SHOTS[i + 1] ? SHOTS[i + 1].f0 : TOTAL_FRAMES;
      return { shot: s, p: clamp01((frame - s.f0) / Math.max(1, next - s.f0)), index: i };
    }
  }
  return { shot: SHOTS[0], p: 0, index: 0 };
}

// Deterministic hand-held camera noise (no RNG drift between worker restarts)
function handheld(t, seed) {
  return (
    Math.sin(t * 1.7 + seed * 2.1) * 0.5 +
    Math.sin(t * 3.3 + seed * 5.7) * 0.3 +
    Math.sin(t * 7.1 + seed * 11.3) * 0.2
  );
}

export function createCambrianDirector(world, camera, lock) {
  const words = lock && lock.words ? lock.words : [];
  const lines = lock && lock.lines ? lock.lines : [];
  const frameEnv = lock && lock.frame_audio_env ? lock.frame_audio_env : null;

  const eyeWorldA = new THREE.Vector3();
  const eyeWorldB = new THREE.Vector3();
  const oralWorld = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();
  const camPos = new THREE.Vector3();

  const anomalies = world.anomalocaris.userData;

  function computeIris(frame, p) {
    // Opens across S04's opening vertigo, snaps shut in bullet-time on the trilobite
    const t = frame / FPS;
    let open = 0.18;
    if (t > 14.9 && t < 17.1) open = lerp(0.18, 1.0, smooth(14.9, 16.6, t));
    else if (t >= 17.1 && t < 17.85) open = lerp(1.0, 0.04, Math.pow(smooth(17.1, 17.82, t), 3.0));
    else if (t >= 17.85) open = 0.04 + Math.sin((t - 17.85) * 6.0) * 0.03 + 0.02;
    else if (t < 14.9 && t > 13.2) open = 0.2 + 0.16 * smooth(13.2, 14.9, t);
    return open;
  }

  function evaluateFrame(frame) {
    const { shot, p, index } = shotAt(frame);
    const t = frame / FPS;
    const env = frameEnv ? frameEnv[Math.min(frameEnv.length - 1, frame)] : [0, 0];
    const sub = env ? env[0] : 0;
    const trans = env ? env[1] : 0;

    // Creature world anchors (used by macro cameras & callouts)
    world.anomalocaris.updateMatrixWorld(true);
    anomalies.eyes[1].getWorldPosition(eyeWorldA);
    anomalies.eyes[0].getWorldPosition(eyeWorldB);
    anomalies.oralRoot.getWorldPosition(oralWorld);

    let fov = 48;
    let roll = 0;
    let focusDist = 22;
    let dofRange = 26;
    let maxBlur = 2.6;
    let bloomAmt = 0.44;
    let exposure = 1.16;
    let shake = 0.0;

    let irisOpen = computeIris(frame, p);
    let burial = 0;
    let fossilReveal = 0;
    const shadowFocus = new THREE.Vector3(0, 4.6, -5.0);
    let shadowHalf = 14;

    // Local-space helpers that follow the creature's current orientation
    const cq = world.anomalocaris.quaternion;
    const cpos = world.anomalocaris.position;
    const localPt = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(cq).add(cpos);

    // ---------------- S01 · ABYSSAL DESCENT ----------------
    if (shot.id === 'S01') {
      const d = easeInOut(p);
      camPos.set(
        lerp(5.2, 1.9, d) + Math.sin(t * 0.22) * 1.2,
        lerp(16.0, 5.7, d),
        lerp(11.0, 1.8, d)
      );
      lookTarget.set(
        lerp(0.1, 0.4, d),
        lerp(6.2, 5.0, d),
        lerp(-16.0, -7.4, d)
      );
      fov = lerp(50, 46, d);
      roll = lerp(-0.06, 0.03, d) + handheld(t, 1) * 0.006;
      focusDist = camPos.distanceTo(world.anomalocaris.position);
      dofRange = 26;
      maxBlur = 2.8;
      bloomAmt = 0.26 + sub * 0.16;
      exposure = lerp(0.72, 0.92, d);
      shake = 0.0022;
      shadowFocus.set(0.4, 4.6, -8.0);
      shadowHalf = 26;
    }

    // ---------------- S02 · APEX REVEAL ----------------
    if (shot.id === 'S02') {
      const d = easeInOut(p);
      world.anomalocaris.position.set(lerp(0.7, 0.05, d), lerp(5.3, 4.5, d), lerp(-4.9, -3.1, d));
      world.anomalocaris.rotation.set(0.04, lerp(0.46, 0.74, d), lerp(-0.05, 0.06, d));
      camPos.set(lerp(2.4, 2.9, d), lerp(3.35, 2.65, d), lerp(2.5, 3.4, d));
      const head = localPt(0, 0.2, 0.6);
      lookTarget.copy(head);
      fov = lerp(42, 48, d);
      roll = -0.075 + Math.sin(t * 0.5) * 0.018;
      focusDist = camPos.distanceTo(head) * 0.92;
      dofRange = 14;
      maxBlur = 3.0;
      bloomAmt = 0.30 + trans * 0.16;
      exposure = 0.88;
      shake = 0.0032;
      shadowFocus.copy(world.anomalocaris.position);
      shadowHalf = 9.5;
    }

    // ---------------- S03 · 24,000 LENSES ----------------
    if (shot.id === 'S03') {
      const d = easeInOut(p);
      world.anomalocaris.position.set(0.0, 4.6, -5.0);
      world.anomalocaris.rotation.set(0.05, 0.55 + d * 0.08, -0.02);
      world.anomalocaris.updateMatrixWorld(true);
      anomalies.eyes[0].getWorldPosition(eyeWorldA);
      const dist = lerp(2.10, 1.35, easeOut(clamp01(p * 1.3)));
      const dir = new THREE.Vector3(-0.80, 0.34 - d * 0.10, 0.46 + d * 0.16).normalize();
      const off = dir.clone().multiplyScalar(dist).applyQuaternion(world.anomalocaris.quaternion);
      camPos.copy(eyeWorldA).add(off);
      lookTarget.copy(eyeWorldA);
      fov = lerp(46, 36, d);
      roll = lerp(0.05, -0.04, d);
      focusDist = dist * 0.92;
      dofRange = lerp(1.5, 0.80, d);
      maxBlur = 4.2;
      bloomAmt = 0.34 + sub * 0.20;
      exposure = lerp(0.88, 0.98, d);
      shake = 0.0012;
      shadowFocus.copy(world.anomalocaris.position);
      shadowHalf = 6.0;
    }

    // ---------------- S04 · WAIT · IRIS SHUTTER ----------------
    if (shot.id === 'S04') {
      const vertigo = smooth(383, 452, frame);
      const shutter = smooth(500, 566, frame);
      const dist = lerp(1.55, 4.6, vertigo) * lerp(1.0, 0.42, shutter);
      const off = new THREE.Vector3(
        lerp(0.10, -0.26, p),
        lerp(-0.42, -0.16, p) + Math.sin(t * 0.7) * 0.02,
        dist
      ).applyQuaternion(world.anomalocaris.quaternion);
      camPos.copy(oralWorld).add(off);
      lookTarget.copy(oralWorld);
      fov = lerp(56, 23, vertigo) + shutter * 5.0;
      roll = lerp(0.02, -0.13, p);
      focusDist = dist * 0.95;
      dofRange = lerp(2.2, 1.2, p);
      maxBlur = lerp(2.6, 4.4, shutter);
      bloomAmt = 0.32 + trans * 0.26;
      exposure = lerp(0.78, 0.92, p);
      shake = lerp(0.0030, 0.0010, p);
      shadowFocus.copy(world.anomalocaris.position);
      shadowHalf = 8.0;
    }

    // ---------------- S05 · THE OTHERS ----------------
    if (shot.id === 'S05') {
      const d = easeInOut(p);
      camPos.set(lerp(1.6, -0.8, d), lerp(2.85, 1.35, d), lerp(-9.4, -11.6, d));
      lookTarget.set(lerp(7.4, 9.0, d), lerp(2.35, 1.35, d), lerp(-16.4, -15.4, d));
      fov = lerp(42, 48, d);
      roll = lerp(-0.02, 0.035, d) + handheld(t, 7) * 0.007;
      focusDist = camPos.distanceTo(world.opabinia.position) * 0.85;
      dofRange = 11;
      maxBlur = 3.2;
      bloomAmt = 0.30 + sub * 0.14;
      exposure = 1.02;
      shake = 0.0030;
      shadowFocus.set(8.0, 1.6, -15.0);
      shadowHalf = 12.0;
    }

    // ---------------- S06 · FROZEN IN BLACK STONE ----------------
    if (shot.id === 'S06') {
      const bury = smooth(727, 792, frame);
      burial = bury;
      fossilReveal = smooth(782, 856, frame);
      const crane = easeInOut(smooth(748, 900, frame));
      camPos.set(
        lerp(5.6, 0.8, crane),
        lerp(2.30, 26.0, crane),
        lerp(1.6, 6.5, crane)
      );
      lookTarget.set(0, lerp(2.4, 0.0, crane), lerp(-5.6, -4.0, crane));
      fov = lerp(48, 52, crane);
      roll = lerp(0.05, 0.0, crane) + handheld(t, 13) * 0.004;
      focusDist = lerp(3.0, 26.0, crane);
      dofRange = lerp(3.2, 44.0, crane);
      maxBlur = lerp(4.2, 2.2, crane);
      bloomAmt = lerp(0.34, 0.24, crane);
      exposure = lerp(0.84, 0.78, crane);
      shake = lerp(0.0045, 0.0010, crane);
      shadowFocus.set(0, 1.5, -5.0);
      shadowHalf = lerp(9.0, 26.0, crane);
    }

    // Camera micro-shake from sub-bass envelope + hand-held noise
    camPos.x += handheld(t * 1.4, 3) * shake * 3.2;
    camPos.y += handheld(t * 1.7, 9) * shake * 2.6;
    camPos.z += handheld(t * 1.1, 17) * shake * 2.0;

    camera.position.copy(camPos);
    camera.fov = fov;
    camera.rotation.z = roll;
    camera.updateProjectionMatrix();
    lookTarget.y += handheld(t * 0.9, 21) * shake * 1.6;
    camera.lookAt(lookTarget);
    camera.rotation.z = roll;
    camera.updateMatrixWorld(true);

    // Stage burial & fossil plate
    world.burial.mat.uniforms.uProgress.value = burial;
    world.burial.mat.uniforms.uTime.value = t;
    world.burial.points.visible = burial > 0.001 && burial < 0.999;
    world.slab.group.visible = fossilReveal > 0.02;
    const buried = burial > 0.55;
    world.opabinia.visible = !buried;
    world.hallucigenia.visible = !buried;
    world.trilobites.visible = !buried;
    world.slab.mat.uniforms.uReveal.value = 0.30 + fossilReveal * 0.95;
    world.slab.mat.uniforms.uTime.value = t;
    world.slab.group.position.y = lerp(-2.2, 1.55, fossilReveal);

    // Creatures sink & darken into the shale during burial
    if (burial > 0) {
      world.anomalocaris.position.y = lerp(world.anomalocaris.position.y, 1.2, burial);
      world.anomalocaris.rotation.z = lerp(world.anomalocaris.rotation.z, 0.5, burial * 0.5);
    }

    // HUD payload
    const caption = activeCaption(t);
    const kicker = shotKicker(shot, t);

    // Camera-space callout projection helper
    const project = (worldVec, ndcX, ndcY) => {
      tmp.copy(worldVec).project(camera);
      return {
        x: (tmp.x * 0.5 + 0.5) * 1280,
        y: (-tmp.y * 0.5 + 0.5) * 720,
        visible: tmp.z < 1,
        ndcX,
        ndcY,
      };
    };

    const callouts = [];
    if (shot.id === 'S02' && p > 0.25) {
      callouts.push({
        anchor: project(eyeWorldA, 0.5, 0.5),
        label: 'ANOMALOCARIS CANADENSIS',
        value: '1.0 M · RADIODONTA',
        dir: 1,
      });
    }
    if (shot.id === 'S03') {
      callouts.push({
        anchor: project(eyeWorldA, 0.5, 0.5),
        label: p < 0.55 ? 'HEXAGONAL OMMATIDIA' : '24,000 INDIVIDUAL LENSES',
        value: p < 0.55 ? 'CRYSTAL CONE ARRAY' : 'RESOLUTION BEYOND ANY CAMBRIAN EYE',
        dir: -1,
        reticle: true,
      });
    }
    if (shot.id === 'S04') {
      callouts.push({
        anchor: project(oralWorld, 0.5, 0.5),
        label: 'PEYTOIA ORAL CONE',
        value: '32 SCLEROTIZED PLATES',
        dir: 1,
        reticle: true,
      });
    }
    if (shot.id === 'S05') {
      callouts.push({
        anchor: project(world.opabinia.position.clone().setY(2.4), 0.5, 0.5),
        label: 'OPABINIA REGALIS',
        value: '5 EYES · CLAWED PROBOSCIS',
        dir: 1,
      });
      callouts.push({
        anchor: project(world.hallucigenia.position.clone().setY(0.5), 0.5, 0.5),
        label: 'HALLUCIGENIA SPARSIA',
        value: '7 SPINE PAIRS · 7 LEG PAIRS',
        dir: -1,
      });
    }

    return {
      frame,
      time: t,
      shot: shot.id,
      shotIndex: index,
      shotP: p,
      env,
      postParams: {
        focusDist,
        dofRange,
        maxBlur,
        bloomAmt,
        exposure,
        motionVec: new THREE.Vector2(
          (world.anomalocaris.position.x - eyeWorldA.x) * 0.0025,
          (world.anomalocaris.position.y - eyeWorldA.y) * 0.0025
        ),
        time: frame >= TOTAL_FRAMES - 1 ? 0.0 : t,
      },
      world: { irisOpen, burial, fossilReveal },
      shadowFocus: shadowFocus.clone(),
      shadowHalf: shadowHalf,
      hud: {
        shot: shot.id,
        title: shot.title,
        kicker,
        caption,
        callouts,
        subtitle: subtitleFor(t),
        showTitle: titleAlpha(t),
        progress: t / DURATION,
      },
    };
  }

  function activeCaption(t) {
    for (const ln of lines) {
      if (t >= ln.t0 - 0.18 && t <= ln.t1 + 0.55) return ln.text;
    }
    return '';
  }

  function shotKicker(shot, t) {
    if (shot.id === 'S01') return 'BURGESS SHALE · 508 MILLION YEARS BEFORE PRESENT';
    if (shot.id === 'S02') return "EARTH'S FIRST APEX PREDATOR";
    if (shot.id === 'S03') return 'COMPOUND EYE · 24,000 HEXAGONAL LENSES';
    if (shot.id === 'S04') return 'PEYTOIA ORAL CONE · 32 ROTATING PLATES';
    if (shot.id === 'S05') return 'THE ALIEN SUPPORTING CAST';
    return 'THE ENTIRE DYNASTY · FROZEN IN STONE';
  }

  function subtitleFor(t) {
    if (t > 24.4) return 'OF EVERY ANIMAL ALIVE TODAY.';
    return '';
  }

  function titleAlpha(t) {
    if (t < 0.35) return smooth(0.35, 1.15, t);
    if (t > 4.0 && t < 5.4) return 1 - smooth(4.0, 5.4, t);
    return t >= 4.0 ? 0 : 1;
  }

  return { evaluateFrame, SHOTS, words, lines };
}

// =============================================================================
// TYPOGRAPHY / HUD (Space Grotesk + IBM Plex Mono, GPU-composited canvas)
// =============================================================================
export function drawCambrianHud(ctx, state, words, opts = {}) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const s = W / 1280; // scale factor: all layout authored at 1280x720
  ctx.clearRect(0, 0, W, H);
  if (opts.clean) return;

  const hud = state.hud;
  const shot = hud.shot;
  const t = state.time;
  const p = state.shotP;

  const SANS = 'Space Grotesk, sans-serif';
  const MONO = 'IBM Plex Mono, monospace';

  // ---------- Persistent frame furniture ----------
  // Vignette-ish corner brackets
  const corner = (x, y, dx, dy) => {
    ctx.beginPath();
    ctx.moveTo(x, y + dy * 34 * s);
    ctx.lineTo(x, y);
    ctx.lineTo(x + dx * 34 * s, y);
    ctx.stroke();
  };
  ctx.save();
  ctx.strokeStyle = 'rgba(126,232,246,0.30)';
  ctx.lineWidth = 1.25 * s;
  const m = 40 * s;
  corner(m, m, 1, 1);
  corner(W - m, m, -1, 1);
  corner(m, H - m, 1, -1);
  corner(W - m, H - m, -1, -1);
  ctx.restore();

  // Top rail: mission slate
  ctx.save();
  ctx.globalAlpha = 0.86;
  ctx.font = `500 ${13 * s}px ${MONO}`;
  ctx.fillStyle = 'rgba(168,240,255,0.86)';
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = `${2.6 * s}px`;
  ctx.fillText('SINGULARITY PALEONTOLOGY LAB', m + 8 * s, m + 16 * s);
  ctx.globalAlpha = 0.55;
  ctx.font = `500 ${11 * s}px ${MONO}`;
  ctx.fillStyle = 'rgba(198,226,232,0.8)';
  ctx.textAlign = 'right';
  ctx.fillText(
    `SHOT ${shot} · 508 MYA · F${String(state.frame).padStart(4, '0')}/0900`,
    W - m - 8 * s,
    m + 16 * s
  );
  ctx.restore();

  // Progress hairline (bottom)
  ctx.save();
  ctx.globalAlpha = 0.34;
  ctx.strokeStyle = 'rgba(140,226,240,0.9)';
  ctx.lineWidth = 1 * s;
  ctx.beginPath();
  ctx.moveTo(m, H - m);
  ctx.lineTo(W - m, H - m);
  ctx.stroke();
  const pw = (W - m * 2) * clamp01(hud.progress);
  ctx.strokeStyle = 'rgba(126,255,228,1)';
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.moveTo(m, H - m);
  ctx.lineTo(m + pw, H - m);
  ctx.stroke();
  ctx.restore();

  // ---------- Shot kicker (top-left below slate) ----------
  if (shot === 'S01' || shot === 'S06') {
    const age = clamp01((t - (SHOTS.find((x) => x.id === shot)?.f0 || 0) / FPS) / 0.5);
    ctx.save();
    ctx.globalAlpha = 0.9 * age;
    ctx.font = `500 ${12.5 * s}px ${MONO}`;
    ctx.fillStyle = 'rgba(255,186,120,0.92)';
    ctx.letterSpacing = `${2.2 * s}px`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(hud.kicker, m + 8 * s, m + 44 * s);
    ctx.restore();
  }

  // ---------- Big kinetic title (S01 + finale) ----------
  if (shot === 'S01' && hud.showTitle > 0.001) {
    const a = hud.showTitle;
    const grow = smooth(0.4, 2.2, t);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(6,20,24,0.34)';
    const tx = m + 8 * s;
    const ty = H * 0.47;
    ctx.font = `300 ${86 * s}px ${SANS}`;
    ctx.letterSpacing = `${lerp(26, 4, grow) * s}px`;
    ctx.fillText('CAMBRIAN', tx + 3 * s, ty + 3 * s);
    ctx.fillStyle = 'rgba(232,252,255,0.96)';
    ctx.fillText('CAMBRIAN', tx, ty);
    ctx.font = `300 ${86 * s}px ${SANS}`;
    ctx.letterSpacing = `${lerp(30, 6, grow) * s}px`;
    ctx.fillStyle = 'rgba(255,150,84,0.96)';
    ctx.fillText('GENESIS', tx, ty + 92 * s);

    ctx.letterSpacing = `${4 * s}px`;
    ctx.font = `500 ${13 * s}px ${MONO}`;
    ctx.fillStyle = 'rgba(198,236,244,0.86)';
    ctx.fillText('508,000,000 YEARS BEFORE PRESENT', tx + 2 * s, ty + 134 * s);

    // Accent rule
    ctx.strokeStyle = 'rgba(255,150,84,0.86)';
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(tx, ty + 154 * s);
    ctx.lineTo(tx + (150 + grow * 210) * s, ty + 154 * s);
    ctx.stroke();
    ctx.restore();
  }

  // ---------- Shot title stamps ----------
  if (shot === 'S02' || shot === 'S03' || shot === 'S04' || shot === 'S05') {
    const local = p;
    const a = smooth(0.04, 0.20, local) * (1 - smooth(0.84, 0.99, local));
    if (a > 0.002) {
      ctx.save();
      ctx.globalAlpha = a;
      const slide = (1 - smooth(0.04, 0.28, local)) * 26 * s;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      const tx = m + 8 * s + slide;
      const ty = 132 * s;
      ctx.font = `300 ${38 * s}px ${SANS}`;
      ctx.letterSpacing = `${5 * s}px`;
      ctx.fillStyle = 'rgba(238,253,255,0.96)';
      ctx.fillText(hud.title, tx, ty);
      ctx.font = `500 ${11.5 * s}px ${MONO}`;
      ctx.letterSpacing = `${3.4 * s}px`;
      ctx.fillStyle = 'rgba(255,164,96,0.92)';
      ctx.fillText(hud.kicker, tx + 2 * s, ty + 24 * s);
      ctx.strokeStyle = 'rgba(126,232,246,0.45)';
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(tx, ty + 34 * s);
      ctx.lineTo(tx + 210 * s, ty + 34 * s);
      ctx.stroke();
      ctx.restore();
    }
  }

  // ---------- S06 final title ----------
  if (shot === 'S06') {
    const a = smooth(0.55, 0.78, p);
    if (a > 0.002) {
      ctx.save();
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `300 ${60 * s}px ${SANS}`;
      ctx.letterSpacing = `${lerp(18, 9, smooth(0.55, 0.95, p)) * s}px`;
      ctx.fillStyle = 'rgba(240,252,255,0.97)';
      ctx.fillText('FROZEN IN BLACK STONE', W * 0.5, H * 0.44);
      ctx.font = `500 ${12 * s}px ${MONO}`;
      ctx.letterSpacing = `${4 * s}px`;
      ctx.fillStyle = 'rgba(255,170,104,0.92)';
      ctx.fillText('THE BURGESS SHALE · 508 MILLION YEARS AGO', W * 0.5, H * 0.44 + 52 * s);
      ctx.strokeStyle = 'rgba(126,232,246,0.42)';
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(W * 0.5 - 150 * s, H * 0.44 + 72 * s);
      ctx.lineTo(W * 0.5 + 150 * s, H * 0.44 + 72 * s);
      ctx.stroke();
      ctx.restore();
    }
  }

  // ---------- Callouts with leader lines ----------
  for (const c of hud.callouts) {
    if (!c.anchor || !c.anchor.visible) continue;
    const ax = c.anchor.x;
    const ay = c.anchor.y;
    if (ax < 60 * s || ax > W - 60 * s || ay < 60 * s || ay > H - 60 * s) continue;
    const dir = c.dir >= 0 ? 1 : -1;
    const lx = ax + dir * 74 * s;
    const ly = ay - 62 * s;
    ctx.save();
    ctx.globalAlpha = 0.94;

    if (c.reticle) {
      ctx.strokeStyle = 'rgba(126,255,228,0.9)';
      ctx.lineWidth = 1.3 * s;
      const r = 26 * s;
      for (let k = 0; k < 4; k++) {
        const a0 = (k / 4) * TAU + 0.18;
        ctx.beginPath();
        ctx.arc(ax, ay, r, a0, a0 + 0.55);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(ax, ay, 3 * s, 0, TAU);
      ctx.fillStyle = 'rgba(255,180,110,1)';
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(150,240,250,0.72)';
    ctx.lineWidth = 1.1 * s;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(lx, ly + 14 * s);
    ctx.lineTo(lx + dir * 46 * s, ly + 14 * s);
    ctx.stroke();

    ctx.textAlign = dir > 0 ? 'left' : 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `600 ${13 * s}px ${MONO}`;
    ctx.letterSpacing = `${1.8 * s}px`;
    ctx.fillStyle = 'rgba(240,253,255,0.97)';
    ctx.fillText(c.label, lx + dir * 8 * s, ly + 2 * s);
    ctx.font = `500 ${10.5 * s}px ${MONO}`;
    ctx.letterSpacing = `${1.5 * s}px`;
    ctx.fillStyle = 'rgba(255,178,112,0.9)';
    ctx.fillText(c.value, lx + dir * 8 * s, ly + 18 * s);
    ctx.restore();
  }

  // ---------- Bottom narration caption (word-level karaoke) ----------
  if (hud.caption) {
    const capA = state.shot === 'S06' ? 1 - smooth(0.45, 0.6, p) : 1;
    if (capA > 0.01) {
      ctx.save();
      ctx.globalAlpha = 0.94 * capA;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `400 ${24 * s}px ${SANS}`;
      ctx.letterSpacing = `${1.2 * s}px`;

      const maxW = W * 0.72;
      const words = hud.caption.split(' ');
      const linesOut = [];
      let cur = '';
      for (const w of words) {
        const test = cur ? `${cur} ${w}` : w;
        if (ctx.measureText(test).width > maxW && cur) {
          linesOut.push(cur);
          cur = w;
        } else cur = test;
      }
      if (cur) linesOut.push(cur);

      const lh = 34 * s;
      const baseY = H - 96 * s - (linesOut.length - 1) * lh;
      // Soft legibility scrim
      const g = ctx.createLinearGradient(0, baseY - lh, 0, H - m);
      g.addColorStop(0, 'rgba(2,10,14,0)');
      g.addColorStop(0.5, 'rgba(2,10,14,0.34)');
      g.addColorStop(1, 'rgba(2,10,14,0.50)');
      ctx.fillStyle = g;
      ctx.fillRect(0, baseY - lh * 1.2, W, lh * (linesOut.length + 2));

      for (let i = 0; i < linesOut.length; i++) {
        ctx.fillStyle = 'rgba(242,254,255,0.97)';
        ctx.fillText(linesOut[i], W * 0.5, baseY + i * lh);
      }
      ctx.restore();
    }
  }
}

/** Integro-differential digital-rain reticle for the eye macro (extra optical instrument vibe). */
export function drawEyeInstrument(ctx, state) {
  if (state.hud.shot !== 'S03' && state.hud.shot !== 'S04') return;
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const s = W / 1280;
  const cx = W * 0.5;
  const cy = H * 0.5;
  const t = state.time;
  ctx.save();
  ctx.globalAlpha = 0.34;
  ctx.strokeStyle = 'rgba(126,255,228,0.6)';
  ctx.lineWidth = 1 * s;
  ctx.beginPath();
  ctx.arc(cx, cy, 138 * s, t * 0.6, t * 0.6 + 1.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 152 * s, -t * 0.4, -t * 0.4 + 0.9);
  ctx.stroke();
  ctx.restore();
}
