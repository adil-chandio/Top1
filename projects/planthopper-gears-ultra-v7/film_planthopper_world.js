import * as THREE from 'three';
import {
  mulberry32,
  buildNormalFromCanvas,
  GLM,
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
import VOICE_LOCK from './voice-lock-planthopper-gears-ultra-v7.json';

/**
 * MONARCH ULTRA GOD-MODE V7.0 — PLANTHOPPER GEARS ("IS08")
 * "This Bug's Legs Run On Real Gears" — Monarch Cam · Micro Machine Biology
 *
 * Worlds (visibility-toggled sets, hen-egg-ultra-v7 pattern):
 *   GEAR_MACRO  (S01/S03/S08) — obsidian macro void, twin interlocked amber gear strips, leaf bokeh wall
 *   NYMPH_LEAF  (S02)         — monstera-leaf macro garden, Living nymph IS08 on the midrib, ghost-arc hologram
 *   LAB_BENCH   (S04)         — Burrows & Sutton tendon-pull re-enactment: force gauge, press pin, dead-leg snap
 *   MOULT       (S05)         — exuvia split; the two discarded amber gear strips; 4 teeth thunk (240 Hz bake)
 *   DIPTYCH     (S06)         — petri dishes: NYMPH (geared, amber) vs ADULT (friction, cyan) beside god-ray
 *   MUSEUM      (S07)         — museum pedestal; gear morphs amber -> steel across 1957 -> 2013 halo ring
 *
 * Loop law: EVERY animation channel is either static, or sinusoidal with period dividing 99 s,
 * or a one-shot effect finished before the loop seam. Frame 0 == Frame 2969 by construction.
 */

export const FPS = 30;
export const DURATION = 99.0;
export const TOTAL_FRAMES = 2970;
const TWO_PI = Math.PI * 2.0;

const S03_FLASH_T = 22.10;      // "ten to twelve teeth... meshed" sync glint
const S04_PRESS_T = 30.40;      // sensor pin touches down
const S04_FIRE_T  = 33.40;      // BOTH LEGS FIRED (sub impact)
const S04_GHOST_T = 37.95;      // strouhal whoosh; hologram launch
const S05_CRACK_T = 44.72;      // exuvia split + teeth release (240 Hz bake start)
const S05_TEETH_START_T = 44.70;
const S06_IGNITE_T = 65.45;     // friction side ignites
const S06_BRAAM_T  = 68.70;     // 5.5 m/s braam
const S07_G1957_T  = 76.55;
const S07_G2013_T  = 79.75;
const PROTECTED = VOICE_LOCK.protected_climax_windows_s;

function beat01(t, t0, t1) { return GLM.clamp((t - t0) / Math.max(1e-6, t1 - t0), 0.0, 1.0); }
function sstep(a, b, x) { return GLM.smoothstep(a, b, x); }

// --------------------------------------------------------------- canvas textures
function buildObsidianStoneTexture(seed = 9917) {
  const S = 512; const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d'); const rng = mulberry32(seed);
  ctx.fillStyle = '#141312'; ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    const x = rng() * S, y = rng() * S, r = 0.5 + rng() * 2.4;
    const v = 18 + Math.floor(rng() * 26);
    ctx.fillStyle = `rgba(${v + 8}, ${v + 6}, ${v + 4}, ${0.35 + rng() * 0.4})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TWO_PI); ctx.fill();
  }
  for (let i = 0; i < 26; i++) {
    const x = rng() * S, y = rng() * S, len = 18 + rng() * 60, ang = rng() * Math.PI;
    ctx.strokeStyle = `rgba(6, 6, 6, ${0.25 + rng() * 0.3})`;
    ctx.lineWidth = 0.8 + rng() * 1.4;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); ctx.stroke();
  }
  const albedo = new THREE.CanvasTexture(cv);
  albedo.colorSpace = THREE.SRGBColorSpace; albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  const normal = buildNormalFromCanvas(cv, 1.7, 512);
  return { albedo, normal };
}

function buildForceGaugeDialTexture() {
  const S = 256; const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  ctx.fillStyle = '#efe7d4'; ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 4, 0, TWO_PI); ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = '#2a2b2e'; ctx.stroke();
  const cx = S / 2, cy = S * 0.56, R = 92;
  const a0 = Math.PI * 0.82, a1 = Math.PI * 2.18; // dial arc from 148° to -32°
  for (let i = 0; i <= 60; i += 2) {
    const frac = i / 60; const ang = a0 + (a1 - a0) * frac;
    const major = (i % 10 === 0);
    const r0 = R - (major ? 22 : 12), r1 = R - 2;
    ctx.strokeStyle = i >= 40 ? '#b3321f' : '#2a2b2e';
    ctx.lineWidth = major ? 5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
    ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
    ctx.stroke();
    if (major) {
      ctx.fillStyle = i >= 40 ? '#b3321f' : '#2a2b2e';
      ctx.font = '700 26px "IBM Plex Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const rt = R - 40;
      ctx.fillText(String(i), cx + Math.cos(ang) * rt, cy + Math.sin(ang) * rt);
    }
  }
  ctx.fillStyle = '#2a2b2e'; ctx.font = '700 17px "IBM Plex Mono", monospace';
  ctx.fillText('FORCE · N', cx, cy + 40);
  ctx.font = '700 11px "IBM Plex Mono", monospace'; ctx.fillStyle = '#77746a';
  ctx.fillText('BURROWS & SUTTON 2013', cx, cy + 62);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

function buildNameplateTexture(text, sub) {
  const W = 512, H = 128; const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0.0, '#e8c569'); g.addColorStop(0.38, '#c9a24e'); g.addColorStop(0.62, '#8a6a2c'); g.addColorStop(1.0, '#5e451e');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(60, 42, 12, 0.9)'; ctx.lineWidth = 6; ctx.strokeRect(6, 6, W - 12, H - 12);
  ctx.fillStyle = '#2e2210'; ctx.textAlign = 'center';
  ctx.font = '700 42px "Space Grotesk", sans-serif'; ctx.fillText(text, W / 2, sub ? 58 : 74);
  if (sub) { ctx.font = '700 20px "IBM Plex Mono", monospace'; ctx.fillText(sub, W / 2, 96); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

function buildBenchTexture(seed = 5511) {
  const S = 512; const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d'); const rng = mulberry32(seed);
  ctx.fillStyle = '#191a1b'; ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 1500; i++) {
    const x = rng() * S, y = rng() * S, r = 0.6 + rng() * 3.2;
    ctx.fillStyle = `rgba(${34 + rng() * 22 | 0}, ${34 + rng() * 22 | 0}, ${36 + rng() * 22 | 0}, 0.5)`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TWO_PI); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 3);
  return tex;
}

// =============================================================================
// MAIN WORLD FACTORY
// =============================================================================
export async function createPlanthopperGearsWorldV7(renderer) {
  const BASE = '/projects/planthopper-gears-ultra-v7/assets_glb';

  const [
    nymphGlb, nymphRigGlb, nymphLabGlb, nymphMiniGlb,
    adultMiniGlb, gearMacroGlb, gearMuseumGlb, leafGlb, shellGlb,
    physBinBuf,
  ] = await Promise.all([
    loadGlbAsset(`${BASE}/nymph_sdf.glb`),
    loadGlbAsset(`${BASE}/nymph_sdf.glb`),
    loadGlbAsset(`${BASE}/nymph_sdf.glb`),
    loadGlbAsset(`${BASE}/nymph_sdf.glb`),
    loadGlbAsset(`${BASE}/adult_sdf.glb`),
    loadGlbAsset(`${BASE}/gear_hero.glb`),
    loadGlbAsset(`${BASE}/gear_hero.glb`),
    loadGlbAsset(`${BASE}/leaf_garden.glb`),
    loadGlbAsset(`${BASE}/shell_moult.glb`),
    fetch(`${BASE}/physics_bake_gears_v7.bin`).then((r) => r.arrayBuffer()),
  ]);
  const physFloats = new Float32Array(physBinBuf);
  const TEETH_START = S05_TEETH_START_T;
  const TEETH_FRAMES = 96;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b0d0e');

  const stoneTex = buildObsidianStoneTexture(9917);
  const gaugeTex = buildForceGaugeDialTexture();
  const benchTex = buildBenchTexture(5511);
  const plateNymphTex = buildNameplateTexture('NYMPH', 'IS08 · GEARED');
  const plateAdultTex = buildNameplateTexture('ADULT', 'FRICTION-COUPLED');
  const plate1957 = buildNameplateTexture('1957', 'FIRST SEEN');
  const plate2013 = buildNameplateTexture('2013', 'HIGH-SPEED CAMERA');

  // ------------------------------------------------------------ shared dome & ground
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color('#1a2126') },
      uMid: { value: new THREE.Color('#0e1214') },
      uBot: { value: new THREE.Color('#050708') },
      uGlow: { value: new THREE.Color('#f4a83c') },   // warm amber horizon glow (leans into macro)
      uGlowAmt: { value: 0.16 },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uTop, uMid, uBot, uGlow; uniform float uGlowAmt;
      varying vec3 vDir;
      void main(){
        float h = vDir.y;
        vec3 col = h > 0.0 ? mix(uMid, uTop, pow(h, 0.72)) : mix(uMid, uBot, pow(-h, 0.62));
        float hz = exp(-abs(h) * 5.4);
        col += uGlow * hz * uGlowAmt;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(46.0, 24, 14), domeMat);
  scene.add(dome);

  const groundMat = makeGlbPbrMaterial({ color: '#1b1a19', metalness: 0.12, roughness: 0.66, map: benchTex, normalMap: stoneTex.normal, hasVertexAO: false, mapRepeat: [6, 6] });
  const ground = new THREE.Mesh(new THREE.CylinderGeometry(26.0, 26.0, 0.28, 48, 1), groundMat);
  ground.position.y = -0.14;
  scene.add(ground);

  const contactAO = createGroundContactAO({ width: 14, depth: 14, opacity: 0.62, floorY: 0.001 });
  scene.add(contactAO);

  // volumetric blades & dust (loop-locked: periods divide 99 s)
  const bladeA = createVolumetricLightBlade({ color: '#ffd9a0', intensity: 0.30, length: 8.5, width: 2.4, originX: 2.2 });
  bladeA.position.set(0.4, 3.1, -0.8); bladeA.rotation.z = -0.42;
  scene.add(bladeA);
  const bladeB = createVolumetricLightBlade({ color: '#7fe3ec', intensity: 0.18, length: 7.5, width: 1.7, originX: -1.8 });
  bladeB.position.set(-0.7, 2.7, 0.9); bladeB.rotation.z = 0.38;
  scene.add(bladeB);
  function retintBlade(blade, hex) { blade.traverse((o) => { if (o.material && o.material.uniforms && o.material.uniforms.uColor) o.material.uniforms.uColor.value.set(hex); }); }

  const dust = createLoopLockedDustMotes({ count: 220, radius: 0.040, color: '#ffe3b0', loopDurationS: 99.0, bounds: { x0: -6.2, xSpan: 12.4, y0: 0.3, ySpan: 4.4, z0: -6.2, zSpan: 12.4 } });
  scene.add(dust.mesh);

  // amber spore field (micro-machines of light) — instanced, additive
  const sporeGeo = new THREE.SphereGeometry(0.018, 6, 5);
  const sporeMat = new THREE.MeshBasicMaterial({ color: '#ffc66e', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const SPORES = 90;
  const sporeInst = new THREE.InstancedMesh(sporeGeo, sporeMat, SPORES);
  sporeInst.frustumCulled = false;
  scene.add(sporeInst);
  const sporeSeeds = [];
  { const r = mulberry32(31415); for (let i = 0; i < SPORES; i++) sporeSeeds.push({ a: r() * TWO_PI, rad: 0.8 + r() * 4.6, y: 0.15 + r() * 3.4, sp: 0.55 + r() * 0.8, ph: r() * TWO_PI }); }
  const mDummy = new THREE.Object3D();

  // sync flash shockwave rings (S03 + S04 fire + S05 crack)
  const flashRingS03 = createImpactShockwaveRing();
  flashRingS03.mesh.rotation.set(0, 0, 0); // vertical, faces macro camera
  scene.add(flashRingS03.mesh);
  const fireRingS04 = createImpactShockwaveRing();
  fireRingS04.mesh.rotation.set(0, 0, 0);
  scene.add(fireRingS04.mesh);
  const crackRingS05 = createImpactShockwaveRing();
  crackRingS05.mesh.rotation.set(0, 0, 0);
  scene.add(crackRingS05.mesh);

  // spark burst (S04 snap / S05 crack) — analytic arcs, deterministic
  const sparkGeo = new THREE.ConeGeometry(0.011, 0.055, 5);
  const sparkMat = new THREE.MeshBasicMaterial({ color: '#ffcf8a', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  const SPARKS = 34;
  const sparkInst = new THREE.InstancedMesh(sparkGeo, sparkMat, SPARKS);
  sparkInst.frustumCulled = false; sparkInst.visible = false;
  scene.add(sparkInst);
  const sparkSeeds = [];
  { const r = mulberry32(777); for (let i = 0; i < SPARKS; i++) sparkSeeds.push({ th: r() * TWO_PI, sp: 1.5 + r() * 2.4, vy: 0.8 + r() * 1.6, tilt: r() * TWO_PI }); }

  // =========================================================================
  // SET 1 — GEAR_MACRO (S01 / S03 / S08): obsidian void, twin interlocked gears
  // =========================================================================
  const gearMacroRoot = new THREE.Group();
  scene.add(gearMacroRoot);

  // backdrop wall: giant out-of-focus leaf silhouette (dark, veiny) — sells "we are INSIDE the garden"
  const leafBigMat = makeGlbPbrMaterial({ color: '#152615', metalness: 0.0, roughness: 0.9, emissive: '#030a04', subsurface: 0.12 });
  const leafBig = new THREE.Mesh(new THREE.CircleGeometry(3.4, 40), leafBigMat);
  leafBig.position.set(-2.6, 2.3, -4.6);
  leafBig.scale.set(1.0, 1.65, 1.0);
  leafBig.rotation.z = 0.38;
  gearMacroRoot.add(leafBig);
  // vein strokes on the silhouette (thin dark boxes fanned from a stem point)
  const veinMat = new THREE.MeshBasicMaterial({ color: '#060f07', transparent: true, opacity: 0.85 });
  for (let i = -4; i <= 4; i++) {
    const vein = new THREE.Mesh(new THREE.BoxGeometry(0.018, 1.9, 0.01), veinMat);
    vein.position.set(-2.6 + i * 0.34, 2.35, -4.55);
    vein.rotation.z = 0.38 + i * 0.22;
    gearMacroRoot.add(vein);
  }

  // hero gear assembly (amber, machined, 12T)
  const gearNodes = gearMacroGlb.nodes;
  const gearGroup = new THREE.Group();
  const gear12 = gearNodes.gear12;
  const gearHub = gearNodes.gear_hub;
  const timingRing = gearNodes.timing_ring;
  const gear12Mat = applyGlbPbrMaterial(gear12, { color: '#e8a52c', emissive: '#3a2405', metalness: 0.90, roughness: 0.27, rimTint: [1.0, 0.78, 0.35], rimStrength: 0.5, clearcoat: 0.55, subsurface: 0.08 });
  applyGlbPbrMaterial(gearHub, { color: '#b7bcc6', metalness: 0.97, roughness: 0.19, rimTint: [0.9, 0.95, 1.0], rimStrength: 0.4 });
  applyGlbPbrMaterial(timingRing, { color: '#8f939c', metalness: 0.97, roughness: 0.16 });
  ['bolt_0','bolt_1','bolt_2','bolt_3','bolt_4','bolt_5'].forEach((n) => applyGlbPbrMaterial(gearNodes[n], { color: '#7d828c', metalness: 0.97, roughness: 0.2 }));
  gearGroup.add(gearMacroGlb.scene);
  gearGroup.position.set(0.0, 0.66, 0.0);
  gearGroup.rotation.set(0.06, 0.0, 0.0);
  const gearBaseScale = 1.28;
  gearGroup.scale.setScalar(gearBaseScale);
  gearMacroRoot.add(gearGroup);

  // twin micro gears for S03 meshing macro (counter-rotating, phase-locked 12:12)
  const meshRig = new THREE.Group();
  const gearMacroGlb2 = gearMuseumGlb; // separate load for independent transforms (museum uses it too, but transforms are local)
  const gearB12 = gearNodes.gear12; // placeholder; we build clones from geometry instead
  const gearGeo = extractFirstGeometry(gear12);
  const twinMatA = makeGlbPbrMaterial({ color: '#e8a52c', emissive: '#402505', metalness: 0.88, roughness: 0.28, rimTint: [1.0, 0.76, 0.32], rimStrength: 0.38, clearcoat: 0.35 });
  const twinMatB = makeGlbPbrMaterial({ color: '#d18f1f', emissive: '#331d04', metalness: 0.9, roughness: 0.32, rimTint: [1.0, 0.72, 0.3], rimStrength: 0.38, clearcoat: 0.35 });
  const twinA = new THREE.Mesh(gearGeo, twinMatA);
  const twinB = new THREE.Mesh(gearGeo, twinMatB);
  twinA.scale.setScalar(0.60);
  twinB.scale.setScalar(0.435);
  // centers tangent: r_out_A + r_out_B = 0.62*0.60 + 0.62*0.435 ≈ 0.642
  twinA.position.set(-0.315, 0.66, 0.02);
  twinB.position.set( 0.327, 0.52, 0.02);
  meshRig.add(twinA, twinB);
  // axle pins (bright steel cylinders)
  const axleMat = makeGlbPbrMaterial({ color: '#b8bec9', metalness: 0.98, roughness: 0.12 });
  const axleGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.5, 12);
  const axleA = new THREE.Mesh(axleGeo, axleMat); axleA.rotation.x = Math.PI / 2; axleA.position.copy(twinA.position);
  const axleB = new THREE.Mesh(axleGeo, axleMat); axleB.rotation.x = Math.PI / 2; axleB.position.copy(twinB.position);
  meshRig.add(axleA, axleB);
  // obsidian backplate
  const backPlate = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.7, 0.1), makeGlbPbrMaterial({ color: '#10100f', metalness: 0.3, roughness: 0.5, normalMap: stoneTex.normal, mapRepeat: [2, 1.4] }));
  backPlate.position.set(0.0, 0.6, -0.22);
  meshRig.add(backPlate);
  meshRig.visible = false; // only for S03
  gearMacroRoot.add(meshRig);

  // floating "30 µs" glint sprite (S03 flash) — additive disc
  const glintMat = new THREE.MeshBasicMaterial({ color: '#fff2c8', transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false });
  const glint = new THREE.Mesh(new THREE.CircleGeometry(0.16, 24), glintMat);
  glint.position.set(0.012, 0.578, 0.28);
  gearMacroRoot.add(glint);

  // =========================================================================
  // SET 2 — NYMPH_LEAF (S02): monstera garden wide; IS08 on the midrib
  // =========================================================================
  const nymphLeafRoot = new THREE.Group();
  scene.add(nymphLeafRoot);

  const leafNodes = leafGlb.nodes;
  applyGlbPbrMaterial(leafNodes.leaf_blade, { color: '#1e3a1e', metalness: 0.02, roughness: 0.6, subsurface: 0.3, rimTint: [0.62, 0.95, 0.5], rimStrength: 0.22 });
  applyGlbPbrMaterial(leafNodes.leaf_midrib, { color: '#31491f', metalness: 0.0, roughness: 0.7 });
  applyGlbPbrMaterial(leafNodes.leaf_stem, { color: '#2e4220', metalness: 0.0, roughness: 0.72 });
  const leafGroup = leafGlb.scene;
  leafGroup.position.set(0.25, -0.35, 0.15);
  leafGroup.scale.setScalar(1.06);
  nymphLeafRoot.add(leafGroup);

  const nymphNodes = nymphGlb.nodes;
  applyGlbPbrMaterial(nymphNodes.body, { color: '#4a4530', metalness: 0.2, roughness: 0.44, subsurface: 0.22, rimTint: [0.95, 0.78, 0.42], rimStrength: 0.34 });
  ['wingpad_L','wingpad_R'].forEach((n) => applyGlbPbrMaterial(nymphNodes[n], { color: '#2b2c1e', metalness: 0.12, roughness: 0.34, rimTint: [0.8, 0.9, 0.55], rimStrength: 0.3 }));
  ['eye_L','eye_R'].forEach((n) => applyGlbPbrMaterial(nymphNodes[n], { color: '#0e0a06', metalness: 0.25, roughness: 0.05, clearcoat: 0.9, rimTint: [0.9, 0.7, 0.4], rimStrength: 0.55 }));
  ['frontfemur_L','frontfemur_R','fronttibia_L','fronttibia_R','midfemur_L','midfemur_R','midtibia_L','midtibia_R'].forEach((n) => applyGlbPbrMaterial(nymphNodes[n], { color: '#3a3220', metalness: 0.15, roughness: 0.48 }));
  ['hindfemur_L','hindfemur_R'].forEach((n) => applyGlbPbrMaterial(nymphNodes[n], { color: '#463c26', metalness: 0.18, roughness: 0.42, rimTint: [1.0, 0.75, 0.35], rimStrength: 0.32 }));
  ['hindtibia_L','hindtibia_R'].forEach((n) => applyGlbPbrMaterial(nymphNodes[n], { color: '#3a3220', metalness: 0.15, roughness: 0.48 }));
  applyGlbPbrMaterial(nymphNodes.gear_strip_L, { color: '#eda92e', emissive: '#4a2c05', metalness: 0.9, roughness: 0.24, rimTint: [1.0, 0.78, 0.3], rimStrength: 0.55, clearcoat: 0.6 });
  applyGlbPbrMaterial(nymphNodes.gear_strip_R, { color: '#eda92e', emissive: '#4a2c05', metalness: 0.9, roughness: 0.24, rimTint: [1.0, 0.78, 0.3], rimStrength: 0.55, clearcoat: 0.6 });
  ['coxa_L','coxa_R'].forEach((n) => applyGlbPbrMaterial(nymphNodes[n], { color: '#463c26', metalness: 0.18, roughness: 0.44 }));
  ['antenna_L','antenna_R'].forEach((n) => applyGlbPbrMaterial(nymphNodes[n], { color: '#2d2818', metalness: 0.1, roughness: 0.5 }));

  const nymphGroup = new THREE.Group();
  nymphGroup.add(nymphGlb.scene);
  nymphGroup.position.set(-0.30, 0.475, 0.62);   // standing on the leaf midrib, facing +x
  nymphGroup.rotation.y = -0.32;
  nymphGroup.scale.setScalar(0.34);              // ~5mm body -> stage scale
  nymphLeafRoot.add(nymphGroup);
  const nymphBreath = nymphGroup; // scale pulsing applied around base 0.34

  // ghost trajectory hologram (drawn over t in S02 second half) + endpoint ring
  const ghostCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.30, 0.60, 0.62),
    new THREE.Vector3(0.55, 0.78, 0.60),
    new THREE.Vector3(1.55, 1.02, 0.55),
    new THREE.Vector3(2.75, 0.86, 0.48),
    new THREE.Vector3(3.6, 0.34, 0.44),
  ]);
  const ghostGeo = new THREE.TubeGeometry(ghostCurve, 140, 0.012, 6, false);
  const ghostMat = new THREE.MeshBasicMaterial({ color: '#ffc46a', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const ghostTube = new THREE.Mesh(ghostGeo, ghostMat);
  ghostTube.frustumCulled = false;
  nymphLeafRoot.add(ghostTube);
  const ghostDotGeo = new THREE.SphereGeometry(0.028, 8, 6);
  const ghostDotMat = new THREE.MeshBasicMaterial({ color: '#ffe6a8', blending: THREE.AdditiveBlending, transparent: true, opacity: 0.95, depthWrite: false });
  const ghostDots = new THREE.InstancedMesh(ghostDotGeo, ghostDotMat, 22);
  ghostDots.frustumCulled = false;
  nymphLeafRoot.add(ghostDots);
  const ghostRing = new THREE.Mesh(new THREE.RingGeometry(0.09, 0.125, 26), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  ghostRing.position.copy(ghostCurve.getPoint(1.0));
  ghostRing.rotation.x = -Math.PI / 2.4;
  nymphLeafRoot.add(ghostRing);
  const GHOST_TOTAL = ghostGeo.index ? ghostGeo.index.count / 3 : 0; // triangles

  // =========================================================================
  // SET 3 — LAB_BENCH (S04): Burrows & Sutton tendon-pull re-enactment
  // =========================================================================
  const labRoot = new THREE.Group();
  scene.add(labRoot);

  const benchTop = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.16, 3.4), makeGlbPbrMaterial({ color: '#1f2022', metalness: 0.18, roughness: 0.55, map: benchTex, normalMap: stoneTex.normal, mapRepeat: [2.2, 1.2] }));
  benchTop.position.set(0, -0.08, 0);
  labRoot.add(benchTop);

  // dead specimen, laid on its right side, hind legs uppermost (as in the paper)
  const labNodes = nymphLabGlb.nodes;
  applyGlbPbrMaterial(labNodes.body, { color: '#5b563e', metalness: 0.15, roughness: 0.46, subsurface: 0.14 });
  ['wingpad_L','wingpad_R'].forEach((n) => applyGlbPbrMaterial(labNodes[n], { color: '#252619', metalness: 0.08, roughness: 0.4 }));
  ['eye_L','eye_R'].forEach((n) => applyGlbPbrMaterial(labNodes[n], { color: '#0d0a06', metalness: 0.15, roughness: 0.08 }));
  ['frontfemur_L','frontfemur_R','fronttibia_L','fronttibia_R','midfemur_L','midfemur_R','midtibia_L','midtibia_R'].forEach((n) => applyGlbPbrMaterial(labNodes[n], { color: '#352f1f', metalness: 0.12, roughness: 0.5 }));
  ['hindfemur_L','hindfemur_R','hindtibia_L','hindtibia_R'].forEach((n) => applyGlbPbrMaterial(labNodes[n], { color: '#403724', metalness: 0.14, roughness: 0.46 }));
  applyGlbPbrMaterial(labNodes.gear_strip_L, { color: '#c99a3a', metalness: 0.85, roughness: 0.35 });
  applyGlbPbrMaterial(labNodes.gear_strip_R, { color: '#c99a3a', metalness: 0.85, roughness: 0.35 });
  ['coxa_L','coxa_R'].forEach((n) => applyGlbPbrMaterial(labNodes[n], { color: '#403724', metalness: 0.12, roughness: 0.5 }));
  ['antenna_L','antenna_R'].forEach((n) => applyGlbPbrMaterial(labNodes[n], { color: '#29251a', metalness: 0.08, roughness: 0.55 }));

  const labSpecimen = new THREE.Group();
  labSpecimen.add(nymphLabGlb.scene);
  labSpecimen.position.set(-0.42, 0.115, 0.18);
  labSpecimen.rotation.set(Math.PI / 2 - 0.18, 0.0, 2.35); // on its side; legs up
  labSpecimen.scale.setScalar(0.30);
  labRoot.add(labSpecimen);

  // hind-leg fire pivots (left/right) — pivoted at coxa, driven analytically at 33.40s
  function makeFirePivot(nodeFemur, nodeTibia, nodeCoxa, side) {
    const pivot = new THREE.Group();
    const coxaPos = new THREE.Vector3();
    // The GLB bakes legs with translation on the nodes; re-parent them into a pivot located at the coxa origin.
    const local = labSpecimen; // build pivot in specimen local space (bug local +x forward)
    pivot.position.set(-0.10, -0.16, side * 0.315);
    nodeFemur.position.set(nodeFemur.position.x - pivot.position.x, nodeFemur.position.y - pivot.position.y, nodeFemur.position.z - pivot.position.z);
    nodeTibia.position.set(nodeTibia.position.x - pivot.position.x, nodeTibia.position.y - pivot.position.y, nodeTibia.position.z - pivot.position.z);
    pivot.add(nodeFemur, nodeTibia);
    local.add(pivot);
    return pivot;
  }
  // NOTE: GLB nodes already carry coxa translation (-0.10,-0.16,±0.315); zero it relative to pivot.
  const fireL = makeFirePivot(labNodes.hindfemur_L, labNodes.hindtibia_L, labNodes.coxa_L, +1);
  const fireR = makeFirePivot(labNodes.hindfemur_R, labNodes.hindtibia_R, labNodes.coxa_R, -1);

  // force-gauge tower (right side) + needle
  const gaugeGroup = new THREE.Group();
  const gaugePole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.5, 10), makeGlbPbrMaterial({ color: '#2a2b2e', metalness: 0.85, roughness: 0.35 }));
  gaugePole.position.y = 0.75;
  gaugeGroup.add(gaugePole);
  const gaugeBody = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.085, 26), makeGlbPbrMaterial({ color: '#34363a', metalness: 0.8, roughness: 0.3 }));
  gaugeBody.rotation.x = Math.PI / 2;
  gaugeBody.position.set(0, 1.52, 0);
  gaugeGroup.add(gaugeBody);
  const dial = new THREE.Mesh(new THREE.CircleGeometry(0.265, 26), new THREE.MeshBasicMaterial({ map: gaugeTex }));
  dial.position.set(0, 1.52, 0.048);
  gaugeGroup.add(dial);
  const needlePivot = new THREE.Group();
  needlePivot.position.set(0, 1.60, 0.052);
  const needle = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.20, 0.006), new THREE.MeshBasicMaterial({ color: '#b3321f' }));
  needle.position.y = 0.075;
  needlePivot.add(needle);
  gaugeGroup.add(needlePivot);
  gaugeGroup.position.set(1.62, 0.0, -0.72);
  gaugeGroup.rotation.y = -0.5;
  labRoot.add(gaugeGroup);

  // press probe (brass pin on a slow gantry) descending onto the hind femur
  const pressGroup = new THREE.Group();
  const gantry = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.18), makeGlbPbrMaterial({ color: '#3d3f45', metalness: 0.9, roughness: 0.28 }));
  const probeRod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.62, 8), makeGlbPbrMaterial({ color: '#c9a24e', metalness: 0.95, roughness: 0.2 }));
  probeRod.position.y = -0.31;
  const probeTip = new THREE.Mesh(new THREE.ConeGeometry(0.030, 0.075, 10), makeGlbPbrMaterial({ color: '#e8c569', metalness: 0.95, roughness: 0.18 }));
  probeTip.rotation.x = Math.PI;
  probeTip.position.y = -0.66;
  pressGroup.add(gantry, probeRod, probeTip);
  pressGroup.position.set(-0.62, 1.35, 0.34);
  labRoot.add(pressGroup);

  // holographic re-enactment nymph (cyan wireframe) launching across the bench
  const holoMat = new THREE.MeshBasicMaterial({ color: '#8ff5ff', wireframe: true, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false });
  const holoGroup = new THREE.Group();
  {
    // cheap wireframe bug built from primitives — independent of all GLB rigs
    const mk = (geo, x, y, z, sx = 1, sy = 1, sz = 1, rz = 0) => {
      const m = new THREE.Mesh(geo, holoMat);
      m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.z = rz;
      holoGroup.add(m);
    };
    mk(new THREE.CapsuleGeometry(0.16, 0.34, 4, 10), -0.12, 0, 0, 1.35, 1.0, 0.95, Math.PI / 2); // abdomen+thorax capsule
    mk(new THREE.SphereGeometry(0.145, 10, 8), 0.22, 0.01, 0);                                   // head
    mk(new THREE.ConeGeometry(0.05, 0.14, 6), 0.36, -0.02, 0, 1, 1, 1, -Math.PI / 2);            // snout
    mk(new THREE.CylinderGeometry(0.035, 0.028, 0.34, 6), -0.02, -0.17, 0.10, 1, 1, 1, 0.5);      // hind leg L
    mk(new THREE.CylinderGeometry(0.035, 0.028, 0.34, 6), -0.02, -0.17, -0.10, 1, 1, 1, 0.5);     // hind leg R
    mk(new THREE.CylinderGeometry(0.026, 0.02, 0.26, 6), 0.16, -0.15, 0.12, 1, 1, 1, -0.35);      // front leg L
    mk(new THREE.CylinderGeometry(0.026, 0.02, 0.26, 6), 0.16, -0.15, -0.12, 1, 1, 1, -0.35);     // front leg R
    mk(new THREE.BoxGeometry(0.16, 0.05, 0.02), -0.05, 0.135, 0.045);                            // wing pad L
    mk(new THREE.BoxGeometry(0.16, 0.05, 0.02), -0.05, 0.135, -0.045);                           // wing pad R
  }
  holoGroup.position.set(-1.6, 0.35, -0.55);
  holoGroup.scale.setScalar(0.26);
  holoGroup.rotation.y = -0.9;
  labRoot.add(holoGroup);
  holoGroup.visible = false;

  // landing ring on bench (≈1 m mark)
  const landRing = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.21, 30), new THREE.MeshBasicMaterial({ color: '#6df2ff', transparent: true, opacity: 0.0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  landRing.rotation.x = -Math.PI / 2;
  landRing.position.set(1.55, 0.012, -0.55);
  labRoot.add(landRing);

  // =========================================================================
  // SET 4 — MOULT (S05): the exuvia splits; the gears are left behind
  // =========================================================================
  const moultRoot = new THREE.Group();
  scene.add(moultRoot);

  // bench slab (y=0 top, matching the 240 Hz bake world frame)
  const moultBench = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.4, 0.18, 36), makeGlbPbrMaterial({ color: '#211c17', metalness: 0.1, roughness: 0.62, map: benchTex, mapRepeat: [2.4, 2.4] }));
  moultBench.position.y = -0.09;
  moultRoot.add(moultBench);

  // twig (broken stem) under the shell
  const twigMat = makeGlbPbrMaterial({ color: '#2d241a', metalness: 0.0, roughness: 0.85 });
  const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 1.55, 8), twigMat);
  twig.rotation.z = Math.PI / 2 - 0.06;
  twig.rotation.y = 0.35;
  twig.position.set(0.05, 0.075, 0.0);
  moultRoot.add(twig);

  // exuvia halves (open like a split fruit)
  const shellNodes = shellGlb.nodes;
  applyGlbPbrMaterial(shellNodes.shell_L, { color: '#8a7c56', metalness: 0.05, roughness: 0.7, subsurface: 0.18, rimTint: [0.9, 0.72, 0.4], rimStrength: 0.3 });
  applyGlbPbrMaterial(shellNodes.shell_R, { color: '#8a7c56', metalness: 0.05, roughness: 0.7, subsurface: 0.18, rimTint: [0.9, 0.72, 0.4], rimStrength: 0.3 });
  const shellL = shellNodes.shell_L;
  const shellR = shellNodes.shell_R;
  // GLB nodes: each shell was built centered at origin (upper dome). Split open & tilt back.
  const shellLG = new THREE.Group(); shellLG.add(shellL);
  shellLG.position.set(-0.34, 0.36, 0.02);
  shellLG.rotation.set(0.12, 0.0, 1.02);   // tilted open, leaning left-back
  moultRoot.add(shellLG);
  const shellRG = new THREE.Group(); shellRG.add(shellR);
  shellRG.position.set(0.33, 0.345, -0.02);
  shellRG.rotation.set(-0.10, 0.06, -0.94);
  moultRoot.add(shellRG);

  // THE TWO DISCARDED GEAR STRIPS (extracted from a fresh nymph load, laid flat on the bench)
  const rigNodes = nymphRigGlb.nodes;
  const stripMatL = applyGlbPbrMaterial(rigNodes.gear_strip_L, { color: '#d99a26', emissive: '#33200a', metalness: 0.88, roughness: 0.3, rimTint: [1.0, 0.74, 0.3], rimStrength: 0.6, clearcoat: 0.5 });
  const stripMatR = applyGlbPbrMaterial(rigNodes.gear_strip_R, { color: '#d99a26', emissive: '#33200a', metalness: 0.88, roughness: 0.3, rimTint: [1.0, 0.74, 0.3], rimStrength: 0.6, clearcoat: 0.5 });
  const stripLG = new THREE.Group(); stripLG.add(rigNodes.gear_strip_L);
  rigNodes.gear_strip_L.position.set(0, 0, 0); rigNodes.gear_strip_L.rotation.set(0, 0, 0);
  stripLG.position.set(-0.22, 0.052, 0.315);
  stripLG.rotation.set(-Math.PI / 2, 0.18, 0.35);
  stripLG.scale.setScalar(0.62);
  moultRoot.add(stripLG);
  const stripRG = new THREE.Group(); stripRG.add(rigNodes.gear_strip_R);
  rigNodes.gear_strip_R.position.set(0, 0, 0); rigNodes.gear_strip_R.rotation.set(0, 0, 0);
  stripRG.position.set(0.30, 0.052, 0.075);
  stripRG.rotation.set(-Math.PI / 2, -0.23, -0.42);
  stripRG.scale.setScalar(0.62);
  moultRoot.add(stripRG);

  // 4 dropped teeth driven by the 240 Hz cannon-es bake
  const toothNodes = [shellNodes.tooth0, shellNodes.tooth1, shellNodes.tooth2, shellNodes.tooth3];
  toothNodes.forEach((tn) => applyGlbPbrMaterial(tn, { color: '#e3a82c', emissive: '#3a2708', metalness: 0.88, roughness: 0.28, clearcoat: 0.55 }));
  const teethRig = new THREE.Group();
  teethRig.position.set(0.0, 0.0, 0.0); // bake world == world origin here
  const toothRest = [
    { p: [-0.42, 0.60,  0.345], r: [0.4, 0.2, 0.3] },
    { p: [-0.17, 0.66, -0.26],  r: [1.1, 0.7, 0.8] },
    { p: [ 0.21, 0.64,  0.29],  r: [0.2, 1.4, 1.1] },
    { p: [ 0.45, 0.59, -0.285], r: [1.4, 0.3, 0.5] },
  ];
  toothNodes.forEach((tn, i) => {
    tn.position.set(toothRest[i].p[0], toothRest[i].p[1], toothRest[i].p[2]);
    tn.rotation.set(toothRest[i].r[0], toothRest[i].r[1], toothRest[i].r[2]);
    tn.scale.setScalar(0.85);
    teethRig.add(tn);
  });
  moultRoot.add(teethRig);

  // low warm spot pool + faint cyan rim card (catches the strips)
  const spotGeo = new THREE.CircleGeometry(1.5, 30);
  const spotMat = new THREE.MeshBasicMaterial({ color: '#ff9a3c', transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false });
  const spotPool = new THREE.Mesh(spotGeo, spotMat);
  spotPool.rotation.x = -Math.PI / 2;
  spotPool.position.set(0, 0.006, 0);
  moultRoot.add(spotPool);

  // =========================================================================
  // SET 5 — DIPTYCH (S06): nymph (geared) vs adult (friction-coupled) petri dishes
  // =========================================================================
  const diptychRoot = new THREE.Group();
  scene.add(diptychRoot);

  const dishMat = new THREE.MeshPhongMaterial({ color: '#9fb6bd', transparent: true, opacity: 0.26, shininess: 95, specular: '#bfeaf2', depthWrite: false });
  const dishFloorMat = makeGlbPbrMaterial({ color: '#232620', metalness: 0.2, roughness: 0.42 });
  function makeDish(x) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.84, 0.10, 30, 1, false), dishMat);
    base.position.y = 0.05;
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.42, 30, 1, true), dishMat);
    wall.position.y = 0.31;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.022, 8, 40), makeGlbPbrMaterial({ color: '#dfe7ee', metalness: 0.78, roughness: 0.32, rimTint: [0.62, 0.9, 1.0], rimStrength: 0.7 }));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.52;
    const floorDisc = new THREE.Mesh(new THREE.CircleGeometry(0.74, 26), dishFloorMat);
    floorDisc.rotation.x = -Math.PI / 2;
    floorDisc.position.y = 0.105;
    g.add(floorDisc);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.16, 1.7), makeGlbPbrMaterial({ color: '#171716', metalness: 0.15, roughness: 0.5, map: benchTex }));
    plinth.position.y = -0.09;
    g.add(base, wall, rim, plinth);
    g.position.set(x, 0.0, 0.0);
    return g;
  }
  diptychRoot.add(makeDish(-1.35), makeDish(1.35));
  const glowGeoN = new THREE.CircleGeometry(0.58, 22);
  const glowFloorN = new THREE.Mesh(glowGeoN, new THREE.MeshBasicMaterial({ color: '#d88a1e', transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false }));
  glowFloorN.rotation.x = -Math.PI / 2;
  glowFloorN.position.set(-1.35, 0.112, 0.02);
  diptychRoot.add(glowFloorN);
  const glowFloorA = new THREE.Mesh(glowGeoN, new THREE.MeshBasicMaterial({ color: '#0f5a52', transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false }));
  glowFloorA.rotation.x = -Math.PI / 2;
  glowFloorA.position.set(1.35, 0.112, 0.02);
  diptychRoot.add(glowFloorA);

  // pedestal nameplates
  const plateGeoN = new THREE.PlaneGeometry(0.62, 0.155);
  const plateN = new THREE.Mesh(plateGeoN, new THREE.MeshBasicMaterial({ map: plateNymphTex }));
  plateN.position.set(-1.35, 0.045, 1.02); plateN.rotation.x = -0.42;
  const plateA = new THREE.Mesh(plateGeoN, new THREE.MeshBasicMaterial({ map: plateAdultTex }));
  plateA.position.set(1.35, 0.045, 1.02); plateA.rotation.x = -0.42;
  diptychRoot.add(plateN, plateA);

  // mini nymph (left dish, amber gear strips)
  const miniN = nymphMiniGlb.nodes;
  applyGlbPbrMaterial(miniN.body, { color: '#4a4530', metalness: 0.2, roughness: 0.44, subsurface: 0.18 });
  ['wingpad_L','wingpad_R'].forEach((n) => applyGlbPbrMaterial(miniN[n], { color: '#2b2c1e', roughness: 0.36 }));
  ['hindfemur_L','hindfemur_R','hindtibia_L','hindtibia_R','frontfemur_L','frontfemur_R','fronttibia_L','fronttibia_R','midfemur_L','midfemur_R','midtibia_L','midtibia_R'].forEach((n) => applyGlbPbrMaterial(miniN[n], { color: '#3a3220', roughness: 0.48 }));
  ['eye_L','eye_R'].forEach((n) => applyGlbPbrMaterial(miniN[n], { color: '#0e0a06', roughness: 0.06 }));
  const miniGearMatL = applyGlbPbrMaterial(miniN.gear_strip_L, { color: '#eda92e', emissive: '#ffb02e', emissiveIntensity: 1.0, metalness: 0.9, roughness: 0.24, rimTint: [1.0, 0.8, 0.32], rimStrength: 0.6 });
  const miniGearMatR = applyGlbPbrMaterial(miniN.gear_strip_R, { color: '#eda92e', emissive: '#ffb02e', metalness: 0.9, roughness: 0.24, rimTint: [1.0, 0.8, 0.32], rimStrength: 0.6 });
  ['coxa_L','coxa_R'].forEach((n) => applyGlbPbrMaterial(miniN[n], { color: '#463c26', roughness: 0.44 }));
  ['antenna_L','antenna_R'].forEach((n) => applyGlbPbrMaterial(miniN[n], { color: '#2d2818', roughness: 0.5 }));
  const miniNymph = new THREE.Group(); miniNymph.add(nymphMiniGlb.scene);
  miniNymph.scale.setScalar(0.235);
  miniNymph.position.set(-1.35, 0.30, 0.02);
  miniNymph.rotation.y = 0.5;
  diptychRoot.add(miniNymph);

  // mini adult (right dish, cyan friction pads)
  const miniA = adultMiniGlb.nodes;
  applyGlbPbrMaterial(miniA.body, { color: '#3f3d28', metalness: 0.2, roughness: 0.42, subsurface: 0.2 });
  ['elytron_L','elytron_R'].forEach((n) => applyGlbPbrMaterial(miniA[n], { color: '#232a22', metalness: 0.28, roughness: 0.28, clearcoat: 0.6, rimTint: [0.6, 0.85, 0.7], rimStrength: 0.3 }));
  ['hindfemur_L','hindfemur_R','hindtibia_L','hindtibia_R','frontfemur_L','frontfemur_R','fronttibia_L','fronttibia_R','midfemur_L','midfemur_R','midtibia_L','midtibia_R'].forEach((n) => applyGlbPbrMaterial(miniA[n], { color: '#38301f', roughness: 0.46 }));
  ['eye_L','eye_R'].forEach((n) => applyGlbPbrMaterial(miniA[n], { color: '#0d0a06', roughness: 0.06 }));
  const padMatL = applyGlbPbrMaterial(miniA.friction_pad_L, { color: '#1f6f68', emissive: '#093028', metalness: 0.05, roughness: 0.6, rimTint: [0.4, 0.95, 0.88], rimStrength: 0.4 });
  const padMatR = applyGlbPbrMaterial(miniA.friction_pad_R, { color: '#1f6f68', emissive: '#093028', metalness: 0.05, roughness: 0.6, rimTint: [0.4, 0.95, 0.88], rimStrength: 0.4 });
  applyGlbPbrMaterial(miniA.coxa_L, { color: '#403a26', roughness: 0.44 });
  applyGlbPbrMaterial(miniA.coxa_R, { color: '#403a26', roughness: 0.44 });
  ['antenna_L','antenna_R'].forEach((n) => applyGlbPbrMaterial(miniA[n], { color: '#2a2618', roughness: 0.5 }));
  const miniAdult = new THREE.Group(); miniAdult.add(adultMiniGlb.scene);
  miniAdult.scale.setScalar(0.235);
  miniAdult.position.set(1.35, 0.30, 0.02);
  miniAdult.rotation.y = -0.55;
  diptychRoot.add(miniAdult);

  // cyan ignite wave (S06) — a light card that sweeps across the adult dish
  const igniteMat = new THREE.MeshBasicMaterial({ color: '#54f0dc', transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const igniteCard = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.15), igniteMat);
  igniteCard.position.set(0.75, 0.5, 0.0);
  igniteCard.rotation.y = Math.PI / 2.3;
  diptychRoot.add(igniteCard);

  // =========================================================================
  // SET 6 — MUSEUM (S07): 1957 first seen -> 2013 high-speed camera (gear morphs)
  // =========================================================================
  const museumRoot = new THREE.Group();
  scene.add(museumRoot);

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.62, 1.02, 26), makeGlbPbrMaterial({ color: '#171514', metalness: 0.25, roughness: 0.4, normalMap: stoneTex.normal, mapRepeat: [1.6, 1.6] }));
  plinth.position.y = 0.51;
  museumRoot.add(plinth);
  const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.10, 26), makeGlbPbrMaterial({ color: '#471522', metalness: 0.0, roughness: 0.92, subsurface: 0.3 }));
  cushion.position.y = 1.07;
  museumRoot.add(cushion);

  const museumNodes = gearMuseumGlb.nodes;
  const museumGearMat = applyGlbPbrMaterial(museumNodes.gear12, { color: '#e8a52c', emissive: '#33200a', metalness: 0.88, roughness: 0.27, rimTint: [1.0, 0.76, 0.32], rimStrength: 0.5, clearcoat: 0.5 });
  applyGlbPbrMaterial(museumNodes.gear_hub, { color: '#c8842a', metalness: 0.95, roughness: 0.22 });
  applyGlbPbrMaterial(museumNodes.timing_ring, { color: '#8f939c', metalness: 0.97, roughness: 0.16 });
  ['bolt_0','bolt_1','bolt_2','bolt_3','bolt_4','bolt_5'].forEach((n) => applyGlbPbrMaterial(museumNodes[n], { color: '#7d828c', metalness: 0.97, roughness: 0.2 }));
  const museumGear = new THREE.Group();
  museumGear.add(gearMuseumGlb.scene);
  museumGear.position.set(0, 1.53, 0);
  museumGear.rotation.set(0.30, 0.0, 0.14);
  museumGear.scale.setScalar(0.62);
  museumRoot.add(museumGear);

  // 1957/2013 halo ring (cyan hologram torus) + tick plates
  const haloMat = new THREE.MeshBasicMaterial({ color: '#58e6f2', transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.013, 8, 64), haloMat);
  halo.position.set(0, 1.53, 0);
  halo.rotation.x = Math.PI / 2.6;
  museumRoot.add(halo);
  const haloInner = new THREE.Mesh(new THREE.TorusGeometry(0.375, 0.008, 8, 48), haloMat.clone());
  haloInner.position.set(0, 1.53, 0);
  haloInner.rotation.x = Math.PI / 2.6;
  museumRoot.add(haloInner);

  const plate1957Mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.18), new THREE.MeshBasicMaterial({ map: plate1957, transparent: true, opacity: 0.0, depthWrite: false }));
  plate1957Mesh.position.set(-1.05, 2.15, 0.15);
  plate1957Mesh.rotation.y = 0.35;
  museumRoot.add(plate1957Mesh);
  const plate2013Mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.18), new THREE.MeshBasicMaterial({ map: plate2013, transparent: true, opacity: 0.0, depthWrite: false }));
  plate2013Mesh.position.set(1.05, 2.15, 0.15);
  plate2013Mesh.rotation.y = -0.35;
  museumRoot.add(plate2013Mesh);

  // volumetric cone from above (additive cone, museum only)
  const coneMat = new THREE.MeshBasicMaterial({ color: '#ffe9c0', transparent: true, opacity: 0.10, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.6, 26, 1, true), coneMat);
  cone.position.set(0, 2.65, 0);
  museumRoot.add(cone);

  // =========================================================================
  // Shadow rig + bookkeeping
  // =========================================================================
  const shadowRig = createTexelSnappedShadowRig(renderer, { mapSize: 1024 });

  // set visibility helper
  function setSetVisibility(activeSet) {
    gearMacroRoot.visible = activeSet === 'GEAR_MACRO';
    nymphLeafRoot.visible = activeSet === 'NYMPH_LEAF';
    labRoot.visible       = activeSet === 'LAB_BENCH';
    moultRoot.visible     = activeSet === 'MOULT';
    diptychRoot.visible   = activeSet === 'DIPTYCH';
    museumRoot.visible    = activeSet === 'MUSEUM';
    // ambient blades retint per set
    if (activeSet === 'NYMPH_LEAF') { retintBlade(bladeA, '#ffe6b0'); retintBlade(bladeB, '#8af0a0'); }
    else if (activeSet === 'MOULT' || activeSet === 'MUSEUM') { retintBlade(bladeA, '#ffc890'); retintBlade(bladeB, '#ff9a50'); }
    else { retintBlade(bladeA, '#ffd9a0'); retintBlade(bladeB, '#7fe3ec'); }
  }

  const gearAmber = new THREE.Color('#e8a52c');
  const gearSteel = new THREE.Color('#9aa3b1');
  const stripAmberEmissive = new THREE.Color('#33200a');
  const stripCyanEmissive = new THREE.Color('#0f6a62');
  const tmpColor = new THREE.Color();

  function gearSpinRamp(t) {
    // S03 window 14.5..28.4s: ease 0 -> 720 degrees (2 full revolutions, 12T gear => returns to phase).
    // Kept strictly under the 15-degree half-tooth pitch (peak ~2.6 deg/frame) to avoid wagon-wheel strobing at 30 fps.
    const u = sstep(14.5, 28.4, t);
    return u * u * (3 - 2 * u) * (720 * Math.PI / 180);
  }
  function loopSway(t) {
    // periods 33 s and 11 s — both divide 99 s => frame0 == frameLast
    return THREE.MathUtils.degToRad(3.4) * Math.sin(TWO_PI * t / 33) + THREE.MathUtils.degToRad(1.6) * Math.sin(TWO_PI * t / 11 + 1.7);
  }

  function updateWorldState({ time: t, shotId, shotU }) {
    const setFor = (id) => id.startsWith('S02') ? 'NYMPH_LEAF'
      : id.startsWith('S04') ? 'LAB_BENCH'
      : id.startsWith('S05') ? 'MOULT'
      : id.startsWith('S06') ? 'DIPTYCH'
      : id.startsWith('S07') ? 'MUSEUM'
      : 'GEAR_MACRO';
    setSetVisibility(setFor(shotId));

    // ---------- shared: spores, dust
    for (let i = 0; i < SPORES; i++) {
      const s = sporeSeeds[i];
      const ang = s.a + TWO_PI * (t * s.sp / 99.0) * 3.0;
      mDummy.position.set(Math.cos(ang) * s.rad, s.y + Math.sin(TWO_PI * t * 2 / 99 + s.ph) * 0.18, Math.sin(ang) * s.rad);
      const tw = 0.6 + 0.4 * Math.sin(TWO_PI * t * 5 / 99 + s.ph * 3.0);
      mDummy.scale.setScalar(tw);
      mDummy.rotation.set(0, 0, 0);
      mDummy.updateMatrix();
      sporeInst.setMatrixAt(i, mDummy.matrix);
    }
    sporeInst.instanceMatrix.needsUpdate = true;
    dust.update(t);

    // ---------- GEAR_MACRO / S01,S03,S08
    {
      const inS03 = shotId.startsWith('S03');
      gearGroup.visible = !inS03;
      meshRig.visible = inS03;

      gearGroup.rotation.z = loopSway(t) + gearSpinRamp(t);
      // amber shimmer from hook ticks (t=1.15 & 3.32) & S03 flash
      const hookPulse = Math.exp(-Math.pow((t - 1.16) / 0.26, 2)) + Math.exp(-Math.pow((t - 3.32) / 0.26, 2));
      const flash03 = Math.exp(-Math.pow((t - S03_FLASH_T) / 0.22, 2));
      const em = 0.32 + 0.26 * Math.sin(TWO_PI * t / 33 + 0.6) + hookPulse * 0.28 + flash03 * 0.42;
      gear12Mat.uniforms.uEmissive.value.set(0.30 * em + 0.05, 0.17 * em + 0.02, 0.03 * em);
      if (gear12Mat.uniforms.uRimStrength) gear12Mat.uniforms.uRimStrength.value = 0.45 + hookPulse * 0.25;

      const spin = gearSpinRamp(t);
      twinA.rotation.z = spin * 1.3 + loopSway(t);
      twinB.rotation.z = -spin * 1.3 + Math.PI / 12 + loopSway(t) * 0.7; // +15° half-tooth mesh phase
      twinMatA.uniforms.uEmissive.value.set(0.26 + flash03 * 0.30, 0.15 + flash03 * 0.17, 0.03 + flash03 * 0.05);
      twinMatB.uniforms.uEmissive.value.set(0.22 + flash03 * 0.30, 0.13 + flash03 * 0.17, 0.025 + flash03 * 0.05);
      // flash glint quad + shockwave ring
      glintMat.opacity = flash03 * 0.85;
      glint.scale.setScalar(0.55 + flash03 * 0.85);
      const ringP = beat01(t, S03_FLASH_T - 0.02, S03_FLASH_T + 1.05);
      flashRingS03.trigger({ x: twinA.position.x + 0.28, y: twinA.position.y - 0.07, z: 0.28, size: 1.15, progress: (ringP > 0 && ringP < 1) ? ringP : -1.0, colorHex: '#ffd98a' });
    }

    // ---------- NYMPH_LEAF / S02
    {
      const breathe = 1.0 + 0.013 * Math.sin(TWO_PI * t * 7 / 99 + 0.8);
      nymphGroup.scale.setScalar(0.34 * breathe);
      // antennae micro-saccades (loop-safe periods)
      nymphNodes.antenna_L.rotation.z = 0.16 * Math.sin(TWO_PI * t * 11 / 99 + 0.5) + 0.07 * Math.sin(TWO_PI * t * 23 / 99);
      nymphNodes.antenna_R.rotation.z = -0.16 * Math.sin(TWO_PI * t * 11 / 99 + 2.1) - 0.07 * Math.sin(TWO_PI * t * 23 / 99 + 1.2);
      // whole-body scanning head turn (slow side-to-side, period 49.5 = 99/2)
      nymphGroup.rotation.y = -0.32 + 0.16 * Math.sin(TWO_PI * t * 2 / 99 + 0.9);
      leafGroup.rotation.z = 0.012 * Math.sin(TWO_PI * t / 33 + 0.4) + 0.006 * Math.sin(TWO_PI * t / 11);
      // ghost trajectory draw: sweep in after "full meter" line lands (u>0.30), hold, fade at shot end
      const draw = sstep(0.30, 0.88, shotU) * (1.0 - sstep(0.965, 1.0, shotU));
      const idxCount = ghostGeo.index ? ghostGeo.index.count : 0;
      ghostTube.geometry.setDrawRange(0, Math.floor(idxCount * draw));
      ghostMat.opacity = 0.85 * (1.0 - sstep(0.93, 1.0, shotU));
      // dots along arc
      for (let i = 0; i < 22; i++) {
        const frac = (i + 0.5) / 22;
        const visible = draw > frac * 0.985;
        const head = Math.max(0.0, 1.0 - Math.abs(draw - frac) * 9.0);
        const p = ghostCurve.getPoint(frac);
        mDummy.position.copy(p);
        mDummy.scale.setScalar(visible ? (0.55 + 0.9 * head) : 0.0001);
        mDummy.rotation.set(0, 0, 0);
        mDummy.updateMatrix();
        ghostDots.setMatrixAt(i, mDummy.matrix);
      }
      ghostDots.instanceMatrix.needsUpdate = true;
      ghostDotMat.opacity = 0.9 * (1.0 - sstep(0.93, 1.0, shotU));
      ghostRing.material.opacity = (0.55 + 0.4 * Math.sin(TWO_PI * t * 3 / 99)) * sstep(0.80, 0.92, shotU) * (1.0 - sstep(0.965, 1.0, shotU));
      ghostRing.scale.setScalar(1.0 + 0.15 * Math.sin(TWO_PI * t * 3 / 99));
    }

    // ---------- LAB_BENCH / S04
    {
      // press probe: descends 30.4..33.3, contact hold, quick retract 34.0..35.0
      const pressIn = GLM.easeInOutCubic(beat01(t, 29.55, 33.30));
      const retract = sstep(34.15, 35.15, t);
      const pressY = GLM.mix(1.35, 0.335, pressIn) + retract * 0.42;
      pressGroup.position.y = pressY;
      pressGroup.rotation.y = 0.06 * Math.sin(TWO_PI * t * 2 / 99 + 0.9);
      // needle: idle 4N → load 9N during press → FIRE spike 47N @33.40 decaying → settle
      let newton;
      if (t < S04_PRESS_T) newton = 4 + 0.6 * Math.sin(TWO_PI * t * 13 / 99);
      else if (t < S04_FIRE_T) newton = GLM.mix(6.0, 9.5, beat01(t, S04_PRESS_T, S04_FIRE_T - 0.05));
      else {
        const dtF = t - S04_FIRE_T;
        newton = 9.5 + 37.5 * Math.exp(-dtF * 2.1) * Math.cos(dtF * 9.0) * (dtF < 2.2 ? 1 : 0) + 2.0 * Math.exp(-dtF * 0.8);
        newton = Math.max(5.0, newton);
      }
      needlePivot.rotation.z = GLM.mix(1.13, -1.13, GLM.clamp(newton / 60.0, 0.0, 1.0));

      // leg fire: snap at 33.40 with overshoot + micro-wobble
      const fireU = beat01(t, S04_FIRE_T, S04_FIRE_T + 0.115);
      const fire = fireU * fireU * (3 - 2 * fireU);
      const wob = Math.exp(-Math.max(0, t - S04_FIRE_T) * 3.2) * Math.sin(Math.max(0, t - S04_FIRE_T) * 16.0) * 0.14 * fire;
      fireL.rotation.z = -0.98 * fire - wob;
      fireR.rotation.z = -0.92 * fire + wob * 0.85;
      // specimen recoil kick
      const kick = Math.exp(-Math.pow((t - S04_FIRE_T - 0.06) / 0.30, 2));
      labSpecimen.rotation.z = 2.35 + kick * 0.10;
      labSpecimen.position.y = 0.115 + kick * 0.022;
      // sparks burst at the coxae
      const sparkU = beat01(t, S04_FIRE_T + 0.015, S04_FIRE_T + 1.05);
      if (sparkU > 0 && sparkU < 1) {
        sparkInst.visible = true;
        sparkMat.color.set('#ffcf8a');
        for (let i = 0; i < SPARKS; i++) {
          const s = sparkSeeds[i];
          const life = 0.95 * (0.55 + 0.45 * ((i * 0.37) % 1));
          const lt = (t - S04_FIRE_T - 0.015) / life;
          if (lt <= 0 || lt >= 1) { mDummy.scale.setScalar(0.0001); }
          else {
            const r0 = 0.06;
            const px = -0.30 + Math.cos(s.th) * r0 + Math.cos(s.th) * s.sp * lt;
            const py = 0.16 + s.vy * lt - 2.6 * lt * lt;
            const pz = 0.30 + Math.sin(s.th) * r0 + Math.sin(s.th) * s.sp * 0.6 * lt;
            mDummy.position.set(px, py, pz);
            mDummy.rotation.set(s.tilt + lt * 6.0, s.th, 0);
            mDummy.scale.setScalar(0.9 * (1.0 - lt) + 0.15);
          }
          mDummy.updateMatrix();
          sparkInst.setMatrixAt(i, mDummy.matrix);
        }
        sparkInst.instanceMatrix.needsUpdate = true;
      } else {
        sparkInst.visible = false;
      }
      const fireRingP = beat01(t, S04_FIRE_T - 0.02, S04_FIRE_T + 1.15);
      fireRingS04.trigger({ x: -0.30, y: 0.16, z: 0.31, size: 1.6, progress: (fireRingP > 0 && fireRingP < 1) ? fireRingP : -1.0, colorHex: '#ffc98a' });

      // hologram re-enactment launch (37.95..~40.7)
      const ghostU = beat01(t, S04_GHOST_T, S04_GHOST_T + 1.75);
      const holoVisible = ghostU > 0.0 && ghostU < 1.0;
      holoGroup.visible = holoVisible;
      if (holoVisible) {
        const arcH = 0.95 * Math.sin(ghostU * Math.PI);
        holoGroup.position.set(GLM.mix(-1.6, 1.45, ghostU), 0.32 + arcH, -0.55);
        holoGroup.rotation.z = Math.cos(ghostU * Math.PI) * 0.42;
        holoGroup.rotation.y = -0.9 + ghostU * 0.5;
        holoMat.opacity = 0.95 * Math.pow(Math.sin(ghostU * Math.PI * 0.94 + 0.06), 0.30);
      }
      const landPulse = sstep(S04_GHOST_T + 1.35, S04_GHOST_T + 1.72, t) * Math.exp(-Math.max(0, t - S04_GHOST_T - 1.72) * 2.2);
      landRing.material.opacity = GLM.clamp(landPulse * 0.9, 0, 0.85);
      landRing.scale.setScalar(1.0 + landPulse * 0.55);
    }

    // ---------- MOULT / S05
    {
      const preCrack = t >= S05_CRACK_T - 0.35 && t < S05_CRACK_T;
      const tremble = preCrack ? 0.05 * Math.sin(t * 44.0) * beat01(t, S05_CRACK_T - 0.35, S05_CRACK_T) : 0;
      const kick = Math.exp(-Math.pow((t - S05_CRACK_T) / 0.33, 2));
      shellLG.rotation.z = 1.02 + 0.16 * kick + tremble;
      shellRG.rotation.z = -0.94 - 0.14 * kick - tremble * 0.8;
      shellLG.position.y = 0.36 + 0.05 * kick;
      shellRG.position.y = 0.345 + 0.045 * kick;

      // teeth: rest until 44.70s, then 240 Hz bake
      const fi = (t - S05_TEETH_START_T) * FPS;
      if (t < S05_TEETH_START_T) {
        toothNodes.forEach((tn, i) => {
          tn.position.set(toothRest[i].p[0], toothRest[i].p[1], toothRest[i].p[2]);
          tn.rotation.set(toothRest[i].r[0], toothRest[i].r[1], toothRest[i].r[2]);
        });
      } else if (fi < TEETH_FRAMES) {
        const f0 = Math.floor(fi), f1 = Math.min(TEETH_FRAMES - 1, f0 + 1), fr = fi - f0;
        for (let i = 0; i < 4; i++) {
          const tn = toothNodes[i];
          const o0 = (f0 * 4 + i) * 7, o1 = (f1 * 4 + i) * 7;
          tn.position.set(
            GLM.mix(physFloats[o0], physFloats[o1], fr),
            GLM.mix(physFloats[o0 + 1], physFloats[o1 + 1], fr),
            GLM.mix(physFloats[o0 + 2], physFloats[o1 + 2], fr)
          );
          // quaternion slerp-ish (nlerp is fine at 30 fps)
          const qa = new THREE.Quaternion(physFloats[o0 + 3], physFloats[o0 + 4], physFloats[o0 + 5], physFloats[o0 + 6]);
          const qb = new THREE.Quaternion(physFloats[o1 + 3], physFloats[o1 + 4], physFloats[o1 + 5], physFloats[o1 + 6]);
          qa.slerp(qb, fr);
          tn.quaternion.copy(qa);
        }
      } else {
        const fLast = TEETH_FRAMES - 1;
        for (let i = 0; i < 4; i++) {
          const tn = toothNodes[i];
          const o = (fLast * 4 + i) * 7;
          tn.position.set(physFloats[o], physFloats[o + 1], physFloats[o + 2]);
          tn.quaternion.set(physFloats[o + 3], physFloats[o + 4], physFloats[o + 5], physFloats[o + 6]);
        }
      }

      // stripped gears: sharp amber glint at the crack, then a dying cyan shimmer at 47.3s
      const crackGlint = Math.exp(-Math.pow((t - S05_CRACK_T - 0.05) / 0.30, 2));
      const cyanShimmer = Math.exp(-Math.pow((t - 47.35) / 0.24, 2));
      tmpColor.copy(stripAmberEmissive).lerp(new THREE.Color('#ff9a2e'), crackGlint * 0.8).lerp(stripCyanEmissive, cyanShimmer * 0.75);
      stripMatL.uniforms.uEmissive.value.set(tmpColor.r, tmpColor.g, tmpColor.b);
      stripMatR.uniforms.uEmissive.value.set(tmpColor.r, tmpColor.g, tmpColor.b);
      spotPool.material.opacity = 0.12 + 0.04 * Math.sin(TWO_PI * t / 33 + 1.1) + crackGlint * 0.08;
      // cyan spark burst at crack
      const sparkU = beat01(t, S05_CRACK_T, S05_CRACK_T + 0.95);
      if (sparkU > 0 && sparkU < 1) {
        sparkInst.visible = true;
        sparkMat.color.set('#8df2ff');
        for (let i = 0; i < SPARKS; i++) {
          const s = sparkSeeds[i];
          const life = 0.85 * (0.55 + 0.45 * ((i * 0.37) % 1));
          const lt = (t - S05_CRACK_T) / life;
          if (lt <= 0 || lt >= 1) { mDummy.scale.setScalar(0.0001); }
          else {
            const px = 0.02 + Math.cos(s.th) * 0.10 + Math.cos(s.th) * s.sp * 0.8 * lt;
            const py = 0.40 + s.vy * 0.8 * lt - 2.3 * lt * lt;
            const pz = 0.05 + Math.sin(s.th) * 0.10 + Math.sin(s.th) * s.sp * 0.5 * lt;
            mDummy.position.set(px, py, pz);
            mDummy.rotation.set(s.tilt + lt * 6.0, s.th, 0);
            mDummy.scale.setScalar(0.85 * (1.0 - lt) + 0.12);
          }
          mDummy.updateMatrix();
          sparkInst.setMatrixAt(i, mDummy.matrix);
        }
        sparkInst.instanceMatrix.needsUpdate = true;
      } else if (sparkMat.color.getHex() !== 0xffcf8a && shotId !== 'S04') {
        sparkInst.visible = false;
      }
      const crackRingP = beat01(t, S05_CRACK_T - 0.02, S05_CRACK_T + 1.1);
      crackRingS05.trigger({ x: 0.0, y: 0.42, z: 0.0, size: 2.3, progress: (crackRingP > 0 && crackRingP < 1) ? crackRingP : -1.0, colorHex: '#ffd0a0' });
    }

    // ---------- DIPTYCH / S06
    {
      const idleA = Math.sin(TWO_PI * t * 2 / 99 + 0.7);
      const idleB = Math.sin(TWO_PI * t * 3 / 99 + 2.4);
      miniNymph.position.y = 0.30 + 0.006 * idleA;
      miniAdult.position.y = 0.30 + 0.006 * idleB;
      miniNymph.rotation.y = 0.5 + 0.14 * Math.sin(TWO_PI * t * 2 / 99);
      miniAdult.rotation.y = -0.55 + 0.14 * Math.sin(TWO_PI * t * 2 / 99 + 1.9);
      // amber throb on the nymph side (alive, gearing)
      const throb = 0.55 + 0.45 * Math.sin(TWO_PI * t * 6 / 99 + 0.3);
      miniGearMatL.uniforms.uEmissive.value.set(0.62 + 0.55 * throb, 0.36 + 0.34 * throb, 0.07 + 0.07 * throb);
      miniGearMatR.uniforms.uEmissive.value.copy(miniGearMatL.uniforms.uEmissive.value);
      // cyan ignite sweep across adult side
      const ignite = sstep(S06_IGNITE_T, S06_IGNITE_T + 2.1, t);
      igniteCard.position.x = GLM.mix(0.62, 2.12, sstep(S06_IGNITE_T, S06_IGNITE_T + 1.55, t));
      igniteMat.opacity = 0.72 * Math.sin(sstep(S06_IGNITE_T, S06_IGNITE_T + 1.55, t) * Math.PI);
      const padEm = GLM.mix(0.16, 0.85, ignite) + Math.exp(-Math.pow((t - S06_BRAAM_T) / 0.30, 2)) * 0.6;
      padMatL.uniforms.uEmissive.value.set(0.03 + 0.10 * padEm, 0.16 + 0.72 * padEm, 0.13 + 0.60 * padEm);
      padMatR.uniforms.uEmissive.value.copy(padMatL.uniforms.uEmissive.value);
      if (padMatL.uniforms.uRimStrength) padMatL.uniforms.uRimStrength.value = 0.35 + ignite * 0.5;
      if (padMatR.uniforms.uRimStrength) padMatR.uniforms.uRimStrength.value = 0.35 + ignite * 0.5;
    }

    // ---------- MUSEUM / S07
    {
      const morph = sstep(71.6, 84.2, t);
      tmpColor.copy(gearAmber).lerp(gearSteel, morph);
      museumGearMat.uniforms.uBaseColor.value.set(tmpColor.r, tmpColor.g, tmpColor.b);
      if (museumGearMat.uniforms.uMetalness) museumGearMat.uniforms.uMetalness.value = GLM.mix(0.88, 0.97, morph);
      if (museumGearMat.uniforms.uRoughness) museumGearMat.uniforms.uRoughness.value = GLM.mix(0.27, 0.14, morph);
      // halo materializes 2013
      const haloU = sstep(73.5, 78.5, t);
      haloMat.opacity = haloU * 0.62;
      haloInner.material.opacity = haloU * 0.45;
      halo.rotation.z = TWO_PI * t / 33;
      haloInner.rotation.z = -TWO_PI * t / 22;
      const pulse1957 = sstep(S07_G1957_T - 0.25, S07_G1957_T + 0.35, t) * (1.0 - sstep(83.6, 84.6, t));
      const pulse2013 = sstep(S07_G2013_T - 0.25, S07_G2013_T + 0.45, t) * (1.0 - sstep(84.8, 85.9, t));
      plate1957Mesh.material.opacity = GLM.clamp(pulse1957, 0, 1);
      plate2013Mesh.material.opacity = GLM.clamp(pulse2013, 0, 1);
      // gear breathes / micro oscillation (period 33 s — divides 99)
      museumGear.rotation.y = 0.28 * Math.sin(TWO_PI * t / 33 + 1.1) + morph * 0.35;
      museumGear.rotation.z = 0.12 + 0.05 * Math.sin(TWO_PI * t / 11);
      // 2013 ping flash on the ring
      const ping = Math.exp(-Math.pow((t - S07_G2013_T) / 0.3, 2));
      haloMat.color.setRGB(0.35 + ping * 0.65, 0.9 + ping * 0.1, 0.95 + ping * 0.05);
      coneMat.opacity = 0.10 + 0.05 * haloU;
    }

    return { activeSet: shotId };
  }

  return {
    scene,
    gearMacroRoot,
    nymphLeafRoot,
    labRoot,
    moultRoot,
    diptychRoot,
    museumRoot,
    dust,
    shadowRig,
    updateWorldState,
  };
}
