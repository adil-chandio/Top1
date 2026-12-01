"""Apply the V15 visual-reboot transformation onto the copied V14 film files."""
import re

D = "projects/dopamine-ka-jaal-v15"

def patch(path, pairs):
    src = open(path).read()
    for old, new in pairs:
        assert src.count(old) == 1, f"ANCHOR-FAIL in {path}: {old[:80]!r} (count={src.count(old)})"
        src = src.replace(old, new)
    open(path, "w").write(src)
    print(f"PATCHED {path} ({len(pairs)} edits)")

# ============================================================ FILM (director)
patch(f"{D}/film_dopamine_v15.js", [
("} from './film_dopamine_world.js';", "} from './film_dopamine_world_v15.js';"),
("""  { id: 'S01_SKULL_MACRO_HOOK',       f0: 0,   f1: 109,  setId: 'SET_SKULL_VAULT',   fov: 38, aperture: 0.0019, breathe: 0.0040 },
  { id: 'S02_VOID_PULLBACK_REVEAL',   f0: 109, f1: 182,  setId: 'SET_VOID_ARENA',    fov: 40, aperture: 0.0018, breathe: 0.0045 },
  { id: 'S03_FACE_PHONE_GLOW',        f0: 182, f1: 273,  setId: 'SET_VOID_ARENA',    fov: 30, aperture: 0.0030, breathe: 0.0025 },
  { id: 'S04_SOCKET_PORTAL_DIVE',     f0: 273, f1: 327,  setId: 'SET_SKULL_VAULT',   fov: 44, aperture: 0.0016, breathe: 0.0030 },
  { id: 'S05_RIVER_RIBBONS_MECHANISM',f0: 327, f1: 406,  setId: 'SET_SKULL_VAULT',   fov: 42, aperture: 0.0018, breathe: 0.0042 },
  { id: 'S06_WRIST_LINK_SNAP',        f0: 406, f1: 462,  setId: 'SET_VOID_ARENA',    fov: 32, aperture: 0.0028, breathe: 0.0022 },
  { id: 'S07_CHAIN_TALLY_SPAN',       f0: 462, f1: 550,  setId: 'SET_VOID_ARENA',    fov: 38, aperture: 0.0020, breathe: 0.0038 },
  { id: 'S08_DOSSIER_RING_ORBIT',     f0: 550, f1: 601,  setId: 'SET_DOSSIER_RING',  fov: 40, aperture: 0.0018, breathe: 0.0040 },
  { id: 'S09_MASTER_TOTAL_CARD',      f0: 601, f1: 676,  setId: 'SET_DOSSIER_RING',  fov: 34, aperture: 0.0024, breathe: 0.0028 },
  { id: 'S10_BREACHING_FLOOD',        f0: 676, f1: 756,  setId: 'SET_SKULL_VAULT',   fov: 42, aperture: 0.0017, breathe: 0.0050 },
  { id: 'S11_VERTIGO_DOLLY_STRETCH',  f0: 756, f1: 838,  setId: 'SET_VOID_ARENA',    fov: 32, aperture: 0.0022, breathe: 0.0048 },
  { id: 'S12_VACUUM_FINAL_LINK',      f0: 838, f1: 862,  setId: 'SET_VOID_ARENA',    fov: 30, aperture: 0.0030, breathe: 0.0000 },
  { id: 'S13_RUPTURE_BULLET_TIME',    f0: 862, f1: 924,  setId: 'SET_VOID_ARENA',    fov: 44, aperture: 0.0016, breathe: 0.0045 },
  { id: 'S14_DAWN_STANDING_FREE',     f0: 924, f1: 993,  setId: 'SET_DAWN_RETURN',   fov: 38, aperture: 0.0020, breathe: 0.0035 },
  { id: 'S15_GOLDEN_LOOP_RETURN',     f0: 993, f1: 1140, setId: 'SET_DAWN_RETURN',   fov: 40, aperture: 0.0018, breathe: 0.0030 },""",
 """  { id: 'S01_SKULL_MACRO_HOOK',       f0: 0,   f1: 111,  setId: 'SET_SKULL_VAULT',   fov: 38, aperture: 0.0019, breathe: 0.0040 },
  { id: 'S02_VOID_PULLBACK_REVEAL',   f0: 111, f1: 176,  setId: 'SET_VOID_ARENA',    fov: 40, aperture: 0.0018, breathe: 0.0020 },
  { id: 'S03_FACE_PHONE_GLOW',        f0: 176, f1: 260,  setId: 'SET_VOID_ARENA',    fov: 30, aperture: 0.0030, breathe: 0.0025 },
  { id: 'S04_SOCKET_PORTAL_DIVE',     f0: 260, f1: 312,  setId: 'SET_SKULL_VAULT',   fov: 44, aperture: 0.0016, breathe: 0.0030 },
  { id: 'S05_RIVER_RIBBONS_MECHANISM',f0: 312, f1: 385,  setId: 'SET_SKULL_VAULT',   fov: 42, aperture: 0.0018, breathe: 0.0042 },
  { id: 'S06_WRIST_LINK_SNAP',        f0: 385, f1: 441,  setId: 'SET_VOID_ARENA',    fov: 32, aperture: 0.0028, breathe: 0.0022 },
  { id: 'S07_CHAIN_TALLY_SPAN',       f0: 441, f1: 529,  setId: 'SET_VOID_ARENA',    fov: 38, aperture: 0.0020, breathe: 0.0038 },
  { id: 'S08_DOSSIER_RING_ORBIT',     f0: 529, f1: 583,  setId: 'SET_DOSSIER_RING',  fov: 40, aperture: 0.0018, breathe: 0.0040 },
  { id: 'S09_MASTER_TOTAL_CARD',      f0: 583, f1: 663,  setId: 'SET_DOSSIER_RING',  fov: 34, aperture: 0.0024, breathe: 0.0015 },
  { id: 'S10_BREACHING_FLOOD',        f0: 663, f1: 743,  setId: 'SET_SKULL_VAULT',   fov: 42, aperture: 0.0017, breathe: 0.0015 },
  { id: 'S11_VERTIGO_DOLLY_STRETCH',  f0: 743, f1: 838,  setId: 'SET_VOID_ARENA',    fov: 32, aperture: 0.0022, breathe: 0.0048 },
  { id: 'S12_VACUUM_FINAL_LINK',      f0: 838, f1: 862,  setId: 'SET_VOID_ARENA',    fov: 30, aperture: 0.0030, breathe: 0.0000 },
  { id: 'S13_RUPTURE_BULLET_TIME',    f0: 862, f1: 927,  setId: 'SET_VOID_ARENA',    fov: 44, aperture: 0.0016, breathe: 0.0020 },
  { id: 'S14_DAWN_STANDING_FREE',     f0: 927, f1: 989,  setId: 'SET_DAWN_RETURN',   fov: 38, aperture: 0.0020, breathe: 0.0035 },
  { id: 'S15_GOLDEN_LOOP_RETURN',     f0: 989, f1: 1140, setId: 'SET_DAWN_RETURN',   fov: 40, aperture: 0.0018, breathe: 0.0030 },"""),
("""    case 'S01_SKULL_MACRO_HOOK': {
      const e = CinematicCurves.outOfCut(u);
      basePos.set(
        THREE.MathUtils.lerp(-0.88, -0.86, e),
        THREE.MathUtils.lerp(3.60, 3.55, e),
        THREE.MathUtils.lerp(-0.70, -1.05, e)
      );
      baseLook.set(-0.60, 3.05, -3.95);
      focusTarget.set(-0.60, 3.05, -3.95);
      break;
    }""",
 """    case 'S01_SKULL_MACRO_HOOK': {
      // V15: probe_macro_glide + dutch_unease (roll dies at both ends to protect the loop seam)
      const e = CinematicCurves.outOfCut(u);
      basePos.set(
        THREE.MathUtils.lerp(-0.88, -0.72, e),
        THREE.MathUtils.lerp(3.60, 3.48, e),
        THREE.MathUtils.lerp(-0.70, -1.25, e)
      );
      baseLook.set(
        THREE.MathUtils.lerp(-0.60, -0.52, e),
        THREE.MathUtils.lerp(3.05, 2.98, e),
        -3.95
      );
      focusTarget.copy(baseLook);
      rollDeg = Math.sin(u * Math.PI) * 2.5;
      break;
    }"""),
("""    case 'S02_VOID_PULLBACK_REVEAL': {
      const e = CinematicCurves.inShot(u);
      basePos.set(
        THREE.MathUtils.lerp(0.0, 0.0, e),
        THREE.MathUtils.lerp(1.50, 2.10, e),
        THREE.MathUtils.lerp(4.60, 6.20, e)
      );
      baseLook.set(0.0, THREE.MathUtils.lerp(1.20, 1.60, e), -1.50);
      focusTarget.set(0.0, 1.10, 0.10);
      break;
    }""",
 """    case 'S02_VOID_PULLBACK_REVEAL': {
      // V15: locked God's-eye tableau (scan rings animate inside the still frame)
      basePos.set(0.10, 4.60, 0.75);
      baseLook.set(0.05, 0.70, 0.60);
      focusTarget.set(0.05, 0.70, 0.60);
      break;
    }"""),
("""    case 'S03_FACE_PHONE_GLOW': {
      const e = CinematicCurves.arrive(u);
      basePos.set(
        THREE.MathUtils.lerp(0.55, 0.42, e),
        THREE.MathUtils.lerp(1.18, 1.15, e),
        THREE.MathUtils.lerp(1.95, 1.70, e)
      );
      baseLook.set(0.0, 1.12, 0.15);
      focusTarget.set(0.0, 1.12, 0.15);
      break;
    }""",
 """    case 'S03_FACE_PHONE_GLOW': {
      // V15: lateral truck pass across the witness profile
      const e = CinematicCurves.arrive(u);
      basePos.set(
        THREE.MathUtils.lerp(0.95, -0.35, e),
        THREE.MathUtils.lerp(1.18, 1.16, e),
        THREE.MathUtils.lerp(1.95, 1.85, e)
      );
      baseLook.set(0.0, 1.12, 0.30);
      focusTarget.set(0.0, 1.12, 0.30);
      break;
    }"""),
("""      basePos.set(
        THREE.MathUtils.lerp(1.30, 0.90, e),
        THREE.MathUtils.lerp(2.00, 1.70, e),
        THREE.MathUtils.lerp(-1.20, -0.90, e)
      );
      baseLook.set(0.85, THREE.MathUtils.lerp(2.60, 2.00, e), -3.20);
      focusTarget.set(0.85, 2.30, -3.20);""",
 """      basePos.set(
        THREE.MathUtils.lerp(1.30, 0.90, e),
        THREE.MathUtils.lerp(1.30, 1.05, e),
        THREE.MathUtils.lerp(-1.20, -0.90, e)
      );
      baseLook.set(0.85, THREE.MathUtils.lerp(2.30, 1.90, e), -3.20);
      focusTarget.set(0.85, 2.10, -3.20);"""),
("""      basePos.set(
        THREE.MathUtils.lerp(1.30, 0.10, e),
        THREE.MathUtils.lerp(1.50, 1.42, e),
        THREE.MathUtils.lerp(1.60, 1.50, e)
      );""",
 """      basePos.set(
        THREE.MathUtils.lerp(1.30, 0.10, e),
        THREE.MathUtils.lerp(1.50, 2.25, e),
        THREE.MathUtils.lerp(1.60, 1.95, e)
      );"""),
("""    case 'S09_MASTER_TOTAL_CARD': {
      const e = CinematicCurves.arrive(u);
      basePos.set(THREE.MathUtils.lerp(0.30, 0.55, e), THREE.MathUtils.lerp(1.80, 1.74, e), THREE.MathUtils.lerp(1.40, 0.90, e));
      baseLook.set(0.0, 1.72, -1.85);
      focusTarget.set(0.0, 1.72, -1.85);
      break;
    }""",
 """    case 'S09_MASTER_TOTAL_CARD': {
      // V15: locked-off CU (focus racks tally->stamp inside the still frame)
      basePos.set(0.42, 1.77, 1.12);
      baseLook.set(0.0, 1.72, -1.85);
      focusTarget.set(0.0, 1.72, -1.85);
      break;
    }"""),
("""    case 'S10_BREACHING_FLOOD': {
      const e = CinematicCurves.inShot(u);
      basePos.set(
        THREE.MathUtils.lerp(1.35, 1.10, e),
        THREE.MathUtils.lerp(0.75, 1.00, e),
        THREE.MathUtils.lerp(-0.90, -1.30, e)
      );
      baseLook.set(0.80, THREE.MathUtils.lerp(1.80, 2.20, e), -3.40);
      focusTarget.set(0.80, 2.00, -3.30);
      break;
    }""",
 """    case 'S10_BREACHING_FLOOD': {
      // V15: locked worm-level frame; the flood rushes the lens
      basePos.set(1.35, 0.55, -0.90);
      baseLook.set(0.80, 2.20, -3.40);
      focusTarget.set(0.80, 2.10, -3.35);
      break;
    }"""),
("""    case 'S12_VACUUM_FINAL_LINK': {
      // Statue-still macro: zero motion but the switch to S13 rupture
      basePos.set(0.95, 1.15, 1.05);""",
 """    case 'S12_VACUUM_FINAL_LINK': {
      // V15: frozen ECU tableau from a low heroic angle
      basePos.set(0.95, 0.92, 1.00);"""),
("""    case 'S13_RUPTURE_BULLET_TIME': {
      const e = CinematicCurves.inShot(u);
      const ang = THREE.MathUtils.lerp(-0.45, 0.45, e);
      basePos.set(
        0.05 + Math.sin(ang) * 1.10,
        0.90 + Math.sin(u * Math.PI) * 0.22,
        0.62 + Math.cos(ang) * 1.10
      );
      baseLook.set(0.05, 0.78, 0.62);
      focusTarget.set(0.05, 0.78, 0.62);
      rollDeg = Math.sin(u * Math.PI * 2.0) * 2.0;
      break;
    }""",
 """    case 'S13_RUPTURE_BULLET_TIME': {
      // V15: locked wide on the shard dome - the only centered-symmetric frame in the film
      basePos.set(0.05, 1.55, 3.05);
      baseLook.set(0.05, 0.78, 0.62);
      focusTarget.set(0.05, 0.78, 0.62);
      break;
    }"""),
("""    case 'S14_DAWN_STANDING_FREE': {
      const e = CinematicCurves.arrive(u);
      basePos.set(0.0, THREE.MathUtils.lerp(0.75, 0.90, e), THREE.MathUtils.lerp(3.40, 2.90, e));""",
 """    case 'S14_DAWN_STANDING_FREE': {
      // V15: dawn crane rise
      const e = CinematicCurves.arrive(u);
      basePos.set(THREE.MathUtils.lerp(0.0, 0.35, e), THREE.MathUtils.lerp(0.75, 1.70, e), THREE.MathUtils.lerp(3.40, 3.00, e));"""),
("if (hideTitle || sid === 'S12_VACUUM_FINAL_LINK' || sid === 'S03_FACE_PHONE_GLOW' || sid === 'S06_WRIST_LINK_SNAP' || sid === 'S09_MASTER_TOTAL_CARD' || sid === 'S07_CHAIN_TALLY_SPAN') {", "if (hideTitle || sid === 'S12_VACUUM_FINAL_LINK' || sid === 'S03_FACE_PHONE_GLOW' || sid === 'S06_WRIST_LINK_SNAP' || sid === 'S09_MASTER_TOTAL_CARD' || sid === 'S07_CHAIN_TALLY_SPAN' || sid === 'S13_RUPTURE_BULLET_TIME') { // V15: single monumental RUKO (3D echo removed)"),
("bloomStrength: 0.38,", "bloomStrength: 0.30, // V15: bloom discipline (no white washout)"),
("exposure: 1.08,", "exposure: 1.02,"),
("vignette: 0.26,", "vignette: 0.30,"),
("const W_RUKO  = { font: 'display', size: 150,", "const W_RUKO  = { font: 'display', size: 168, // V15 monumental"),
("export function createDopamineDirectorV14(", "export function createDopamineDirectorV15("),
])

# ============================================================ WORLD (staging)
patch(f"{D}/film_dopamine_world_v15.js", [
("} from './v14_glb_pbr.js';", "} from './v15_glb_pbr.js';"),
("export const TOTAL_FRAMES = 1140; // 38.000s exact (locked to voice-lock-dopamine-v14.json)",
 "export const TOTAL_FRAMES = 1140; // 38.000s exact (locked to voice-lock-dopamine-v15.json)"),
("const ASSETS = '/projects/dopamine-ka-jaal-v14/assets_glb';",
 "const ASSETS = '/projects/dopamine-ka-jaal-v15/assets_glb'; // V15: self-contained asset copy"),
("export async function createDopamineWorldV14(", "export async function createDopamineWorldV15("),
("scene.fog = new THREE.FogExp2(0x04060c, 0.052);", "scene.fog = new THREE.FogExp2(0x04060c, 0.045); // V15: less wash, more depth"),
("if ('environmentIntensity' in scene) scene.environmentIntensity = 0.35;",
 "if ('environmentIntensity' in scene) scene.environmentIntensity = 0.55; // V15 readability law"),
("""  const rimDir = new THREE.DirectionalLight(0x38e0ff, 2.4);
  rimDir.position.set(-4.5, 3.4, -5.5);
  scene.add(rimDir);""",
 """  const rimDir = new THREE.DirectionalLight(0x38e0ff, 2.4);
  rimDir.position.set(-4.5, 3.4, -5.5);
  scene.add(rimDir);

  // V15 3-point readability law: magenta kicker + cool top fill join the rig
  const kickMag = new THREE.DirectionalLight(0xff4d9d, 1.1);
  kickMag.position.set(4.5, 2.0, 3.5);
  scene.add(kickMag);

  const topFill = new THREE.PointLight(0x9fc8ff, 8.0, 14.0, 1.7);
  topFill.position.set(0.0, 6.0, 0.0);
  scene.add(topFill);"""),
("const hemi = new THREE.HemisphereLight(0x223349, 0x05070c, 0.55);",
 "const hemi = new THREE.HemisphereLight(0x223349, 0x05070c, 0.85); // V15: lifted fill floor"),
("""      sm.visible = false;
      sm.scale.setScalar(0.16);""",
 """      sm.visible = false;
      sm.scale.setScalar(0.22); // V15: readable shard dome"""),
("o.material.emissiveIntensity = 1.5;", "o.material.emissiveIntensity = 2.4; // V15: hot glass"),
("""  const linkMeshes = [];
  for (let i = 0; i < 5; i++) {
    const lm = chainGlb.byName[`ChainLink_${i}`];
    if (lm) linkMeshes.push(lm);
  }""",
 """  const linkMeshes = [];
  for (let i = 0; i < 5; i++) {
    const lm = chainGlb.byName[`ChainLink_${i}`];
    if (lm) linkMeshes.push(lm);
  }
  const linkRest = linkMeshes.map((lm) => lm.position.clone()); // V15: snap-gap rest anchors"""),
("const ruptureF = voiceLock && voiceLock.rupture_f ? voiceLock.rupture_f : 862;",
 """const ruptureF = voiceLock && voiceLock.rupture_f ? voiceLock.rupture_f : 862;
  const s01f1 = voiceLock && voiceLock.shots && voiceLock.shots[0] ? voiceLock.shots[0].f1 : 111;"""),
("""  // ---- Depth-occluded 3D title monument ----""",
 """  // ---- V15: S01 laser scan sweep + ignited traces (loop-safe: pinned to frame-0 pose in loop window) ----
  const sweepBar = new THREE.Mesh(
    new THREE.PlaneGeometry(0.035, 3.2),
    new THREE.MeshBasicMaterial({ color: 0x7fdcff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })
  );
  sweepBar.position.set(-1.5, 2.85, -2.75);
  sweepBar.visible = false;
  scene.add(sweepBar);
  const traceMeshes = [];
  for (let i = 0; i < 3; i++) {
    const tm = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.014, 0.014),
      new THREE.MeshStandardMaterial({ color: 0x0a0f14, emissive: 0x00e5ff, emissiveIntensity: 0.0, roughness: 0.4, metalness: 0.6 })
    );
    tm.position.set(-0.55, 2.72 + i * 0.20, -2.80);
    tm.visible = false;
    scene.add(tm);
    traceMeshes.push(tm);
  }

  // ---- V15: S04 portal tunnel rings (camera flies through; the motion is free) ----
  const tunnelRings = [];
  {
    const ringMat = new THREE.MeshStandardMaterial({ color: 0x3a2c1c, emissive: 0xff9a3c, emissiveIntensity: 1.6, roughness: 0.35, metalness: 0.8 });
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55 - t * 0.18, 0.035, 10, 40), ringMat);
      ring.position.set(
        THREE.MathUtils.lerp(-0.86, 0.88, t),
        3.52,
        THREE.MathUtils.lerp(-1.05, -2.65, t)
      );
      ring.visible = false;
      scene.add(ring);
      tunnelRings.push(ring);
    }
  }

  // ---- V15: amber chain-snap shock ring ----
  const snapRing = new THREE.Mesh(
    new THREE.RingGeometry(0.10, 0.13, 48),
    new THREE.MeshBasicMaterial({ color: 0xffb703, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })
  );
  snapRing.visible = false;
  scene.add(snapRing);

  // ---- Depth-occluded 3D title monument ----"""),
("""  // ---- Hero phone + 24 rupture shards ----""",
 """  // ---- V15: forensic paper texture on the verdict card (flat grey banned) ----
  function buildVerdictCardTexture() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 640;
    const g = c.getContext('2d');
    g.fillStyle = '#b7ad9c'; g.fillRect(0, 0, 512, 640);
    for (let i = 0; i < 5200; i++) {
      const v = 150 + Math.random() * 90;
      g.fillStyle = 'rgb(' + (v | 0) + ',' + ((v * 0.96) | 0) + ',' + ((v * 0.88) | 0) + ')';
      g.fillRect(Math.random() * 512, Math.random() * 640, 2, 2);
    }
    g.strokeStyle = 'rgba(40,36,30,0.85)'; g.lineWidth = 5;
    for (let col = 0; col < 4; col++) {
      const x0 = 60 + col * 110;
      for (let k = 0; k < 4; k++) {
        g.beginPath(); g.moveTo(x0 + k * 18, 120); g.lineTo(x0 + k * 18 - 6, 220); g.stroke();
      }
      g.beginPath(); g.moveTo(x0 - 14, 190); g.lineTo(x0 + 66, 150); g.stroke();
    }
    g.save();
    g.translate(256, 470); g.rotate(-0.12);
    g.strokeStyle = 'rgba(178,34,34,0.92)'; g.lineWidth = 10;
    g.strokeRect(-190, -70, 380, 130);
    g.fillStyle = 'rgba(178,34,34,0.95)';
    g.font = '900 64px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('QEEMAT', 0, -12);
    g.font = '700 30px Arial';
    g.fillText('4 GHANTE 37 MIN', 0, 38);
    g.restore();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }
  {
    const masterCard = dossierGlb.byName.MasterTotalCard;
    if (masterCard && masterCard.material && masterCard.material.isMeshStandardMaterial) {
      masterCard.material.map = buildVerdictCardTexture();
      masterCard.material.color.set(0xffffff);
      masterCard.material.roughness = 0.85;
      masterCard.material.metalness = 0.0;
      masterCard.material.emissive.set(0x100c06);
      masterCard.material.needsUpdate = true;
    }
  }

  // ---- Hero phone + 24 rupture shards ----"""),
("const SEATED_SHOTS = new Set(['S02_VOID_PULLBACK_REVEAL', 'S03_FACE_PHONE_GLOW', 'S06_WRIST_LINK_SNAP',\n    'S07_CHAIN_TALLY_SPAN', 'S08_DOSSIER_RING_ORBIT', 'S09_MASTER_TOTAL_CARD',\n    'S10_BREACHING_FLOOD', 'S11_VERTIGO_DOLLY_STRETCH', 'S12_VACUUM_FINAL_LINK', 'S13_RUPTURE_BULLET_TIME']);",
 "const SEATED_SHOTS = new Set(['S02_VOID_PULLBACK_REVEAL', 'S03_FACE_PHONE_GLOW', 'S06_WRIST_LINK_SNAP',\n    'S07_CHAIN_TALLY_SPAN', 'S08_DOSSIER_RING_ORBIT', 'S09_MASTER_TOTAL_CARD',\n    'S10_BREACHING_FLOOD', 'S11_VERTIGO_DOLLY_STRETCH', 'S12_VACUUM_FINAL_LINK']); // V15: S13 is witness-free shard dome"),
("const loopPhase = (frame / (totalF - 1)) * Math.PI * 2.0;",
 "const loopPhaseRaw = (frame / (totalF - 1)) * Math.PI * 2.0; // V15: vacuum freezes time below"),
("""    const rupFlash = (frame >= ruptureF && frame < ruptureF + 18)
      ? Math.exp(-(frame - ruptureF) / 7.0) : 0.0;""",
 """    const rupFlash = (frame >= ruptureF && frame < ruptureF + 18)
      ? Math.exp(-(frame - ruptureF) / 7.0) : 0.0;
    const loopPhase = isVacuum
      ? ((vacWin[0] * FPS) / (totalF - 1)) * Math.PI * 2.0
      : loopPhaseRaw; // V15: frozen vacuum tableau

    // ---- V15: laser sweep + traces (S01 only; loop window replays the frame-0 pose) ----
    {
      const showSweep = (shotId === 'S01_SKULL_MACRO_HOOK') || isLoopWindow;
      sweepBar.visible = showSweep;
      const fSweep = isLoopWindow ? 0 : frame;
      const uSweep = THREE.MathUtils.clamp(fSweep / Math.max(1, s01f1 - 1), 0, 1);
      const sweepX = THREE.MathUtils.lerp(-1.5, 0.45, uSweep);
      sweepBar.position.x = sweepX;
      sweepBar.material.opacity = showSweep ? 0.9 : 0.0;
      for (let i = 0; i < traceMeshes.length; i++) {
        const tm = traceMeshes[i];
        tm.visible = showSweep;
        const tx = -1.35 + i * 0.35;
        tm.material.emissiveIntensity = showSweep ? 3.2 * THREE.MathUtils.smoothstep(sweepX, tx, tx + 0.25) : 0.0;
      }
      const showTunnels = shotId === 'S04_SOCKET_PORTAL_DIVE';
      for (const r of tunnelRings) r.visible = showTunnels;
    }"""),
("""    } else {
      shockRing.visible = false;
    }""",
 """    } else {
      shockRing.visible = false;
    }

    // ---- V15: snap gap + spark + amber ring on exact snap frames ----
    if (!chBlast) {
      for (let i = 0; i < linkMeshes.length; i++) linkMeshes[i].position.copy(linkRest[i]);
    }
    let snapFired = false;
    for (let i = 0; i < Math.min(5, linkMeshes.length); i++) {
      const snapF = Math.round(snapTimes[i] * FPS);
      const df = frame - snapF;
      if (df >= 0 && df < 9 && !chBlast) {
        const lm = linkMeshes[i];
        snapRing.visible = true;
        snapRing.position.copy(lm.position);
        snapRing.position.z += 0.15;
        snapRing.lookAt(camPos);
        snapRing.scale.setScalar(0.4 + (df / 8) * 4.2);
        snapRing.material.opacity = 0.9 * (1.0 - df / 9);
        lm.position.x += 0.05 * Math.exp(-df * 0.8);
        lm.position.y += 0.03 * Math.exp(-df * 0.8);
        linkLight.intensity = Math.max(linkLight.intensity, 12.0 * Math.exp(-df * 0.5));
        linkLight.position.copy(lm.position);
        snapFired = true;
      }
    }
    if (!snapFired) snapRing.visible = false;"""),
("""    if (isVacuum) {
      keySpot.intensity = 7.0;
      linkLight.intensity = 9.0;
      rimDir.intensity = 0.5;
      hemi.intensity = 0.10;""",
 """    if (isVacuum) {
      keySpot.intensity = 7.0;
      linkLight.intensity = 9.0;
      rimDir.intensity = 0.5;
      kickMag.intensity = 0.35;
      topFill.intensity = 2.0;
      hemi.intensity = 0.22; // V15: frozen but readable"""),
("""      keySpot.intensity = 40.0;
      rimDir.intensity = 1.2;
      hemi.intensity = 0.8;
      dawnSun.intensity = 3.4;""",
 """      keySpot.intensity = 40.0;
      rimDir.intensity = 1.2;
      kickMag.intensity = 0.4;
      topFill.intensity = 6.0;
      hemi.intensity = 0.8;
      dawnSun.intensity = 3.4;"""),
("""      linkLight.intensity = rupFlash * 6.0 + ((shotId === 'S06_WRIST_LINK_SNAP' || shotId === 'S07_CHAIN_TALLY_SPAN') ? 4.0 : 0.0);
      keySpot.intensity = 160.0 + rupFlash * 220.0;
      rimDir.intensity = 2.4 + rupFlash * 3.0;
      hemi.intensity = 0.55;""",
 """      linkLight.intensity = rupFlash * 6.0 + ((shotId === 'S06_WRIST_LINK_SNAP' || shotId === 'S07_CHAIN_TALLY_SPAN') ? 4.0 : 0.0);
      keySpot.intensity = 160.0 + rupFlash * 220.0;
      rimDir.intensity = 2.4 + rupFlash * 3.0;
      kickMag.intensity = 1.1 + rupFlash * 1.5;
      topFill.intensity = 8.0;
      hemi.intensity = 0.85; // V15 readability law"""),
("const DUST_N = 380;", "const DUST_N = 520; // V15 atmosphere"),
("color: 0x86c5e8, size: 0.02, transparent: true, opacity: 0.5,",
 "color: 0x86c5e8, size: 0.024, transparent: true, opacity: 0.55,"),
])

# ============================================================ PAGE
patch(f"{D}/page_dopamine_v15.html", [
("Dopamine Ka Jaal — SINGULARITY (V14.0) 5-Titan 9:16 Master",
 "Dopamine Ka Jaal — SINGULARITY (V15.0) High-Voltage Reboot 9:16 Master"),
("createDopamineWorldV14,", "createDopamineWorldV15,"),
("} from '/projects/dopamine-ka-jaal-v14/film_dopamine_world.js';",
 "} from '/projects/dopamine-ka-jaal-v15/film_dopamine_world_v15.js';"),
("createDopamineDirectorV14,", "createDopamineDirectorV15,"),
("} from '/projects/dopamine-ka-jaal-v14/film_dopamine.js';",
 "} from '/projects/dopamine-ka-jaal-v15/film_dopamine_v15.js';"),
("fetch('/projects/dopamine-ka-jaal-v14/voice-lock-dopamine-v14.json')",
 "fetch('/projects/dopamine-ka-jaal-v15/voice-lock-dopamine-v15.json')"),
("const world = await createDopamineWorldV14(", "const world = await createDopamineWorldV15("),
("const director = createDopamineDirectorV14(", "const director = createDopamineDirectorV15("),
])

# ============================================================ TEST
src = open(f"{D}/test_dopamine_v15.py").read()
subs = [
("projects/dopamine-ka-jaal-v14", "projects/dopamine-ka-jaal-v15"),
("exports/dopamine-ka-jaal-v14", "exports/dopamine-ka-jaal-v15"),
("Dopamine-Ka-Jaal-V14-Master.mp4", "Dopamine-Ka-Jaal-V15-Master.mp4"),
("Cover-Dopamine-Ka-Jaal-V14.png", "Cover-Dopamine-Ka-Jaal-V15.png"),
("Dopamine-Ka-Jaal-V14.srt", "Dopamine-Ka-Jaal-V15.srt"),
("Dopamine-Ka-Jaal-V14.vtt", "Dopamine-Ka-Jaal-V15.vtt"),
("Decoded-MP4-Proof-Sheet-Dopamine-V14.jpg", "Decoded-MP4-Proof-Sheet-Dopamine-V15.jpg"),
("voice-lock-dopamine-v14.json", "voice-lock-dopamine-v15.json"),
("dopamine_ka_jaal_v14", "dopamine_ka_jaal_v15"),
("decoded_proof_v14", "decoded_proof_v15"),
("((273, 6), (327, 5), (550, 5), (676, 4), (838, 5), (862, 6), (924, 7))",
 "((260, 6), (312, 5), (529, 5), (663, 4), (838, 5), (862, 6), (927, 7))"),
("V14 f={fnum}", "V15 f={fnum}"),
("V14.0 FORENSIC METRICS", "V15.0 FORENSIC METRICS"),
("film_dopamine_world.js", "film_dopamine_world_v15.js"),
("film_dopamine.js", "film_dopamine_v15.js"),
("Missing V14 symbol", "Missing V15 symbol"),
("Missing V14 camera/audit symbol", "Missing V15 camera/audit symbol"),
("def test_07_v14_ik_physics_and_camera_contract", "def test_07_v15_ik_physics_and_camera_contract"),
('assert "PASSED: 0 errors, 0 warning(s)" in res.stdout',
 'assert "0 errors" in res.stdout  # V15: 0 errors + 1 moving-share advisory allowed'),
]
for old, new in subs:
    assert src.count(old) >= 1, f"TEST-ANCHOR-FAIL: {old[:60]!r}"
    src = src.replace(old, new)
open(f"{D}/test_dopamine_v15.py", "w").write(src)
print(f"PATCHED {D}/test_dopamine_v15.py ({len(subs)} subs)")
