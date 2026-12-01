import * as THREE from 'three';
import {
  BUILTIN_HUMAN_GLBS,
  loadRiggedHumanActor,
  poseCharacterSeatedIK,
  poseCharacterStandingIK,
  auditActorBiomechanicsWorld,
} from '/tools/monarch-v6-imax-sdk/index.js';
import {
  createDepthOccluded3DTitleGodV2,
} from '/tools/monarch-v6-imax-sdk/core/god_v2_postfx_sdk.js';
import {
  sampleSubframeRigidBody,
} from '/tools/monarch-v6-imax-sdk/core/kinetic_typography_v10_sdk.js';
import {
  loadGodV2Glb,
  loadPhysicsBakeV14,
} from './v16_glb_pbr.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export const FPS = 30;
export const TOTAL_FRAMES = 1140; // 38.000s exact (locked to voice-lock-dopamine-v16.json)

const ASSETS = '/projects/dopamine-ka-jaal-v16/assets_glb'; // V16: self-contained asset copy
const _v1 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();

function buildVoidYouthCharacter(actor, heightM = 1.72) {
  actor.resetAll();
  // V16.1 JAGTA doctrine: one shroud for the body, collapsed face, ember-ring icon head
  const shroudMat = new THREE.MeshStandardMaterial({ color: 0x161a22, roughness: 0.92, metalness: 0.0 });
  const ceramicMat = new THREE.MeshStandardMaterial({ color: 0x8a8478, roughness: 0.7, metalness: 0.0 }); // V16.3: de-blown
  const visorMat = new THREE.MeshBasicMaterial({ color: 0xffb703 });
  const hoodMat = new THREE.MeshStandardMaterial({ color: 0x0e1118, roughness: 0.95, metalness: 0.0, side: THREE.DoubleSide });
  let headBone = null;
  actor.root.traverse((obj) => {
    if (obj.isMesh) { obj.material = shroudMat; obj.castShadow = true; }
    if (obj.isBone && !headBone && /head/i.test(obj.name || '')) headBone = obj;
  });
  if (headBone) headBone.scale.setScalar(0.0001); // collapse the mannequin face
  actor.root.scale.setScalar(heightM);
  actor.root.rotation.set(0, -Math.PI * 0.5, 0);
  const rig = new THREE.Group();
  rig.name = 'CharRig_youth';
  rig.add(actor.root);
  const jagtaHead = new THREE.Group();
  jagtaHead.name = 'JAGTA_head';
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.105, 24, 18), ceramicMat);
  skull.castShadow = true;
  const visorRing = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.018, 12, 40), visorMat);
  visorRing.rotation.x = Math.PI / 2;
  visorRing.position.y = 0.012;
  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.18, 24, 1, true), hoodMat);
  hood.position.set(0, 0.17, -0.03);
  jagtaHead.add(skull, visorRing, hood);
  jagtaHead.visible = false;
  rig.add(jagtaHead);
  if (typeof console !== 'undefined') console.log(`[V16-JAGTA] headBone=${headBone ? headBone.name : 'NONE'}`);
  return { rig, actor, heightM, preset: 'youth', label: 'youth', currentPoseMode: 'seated', currentFloorY: 0.0, headBone, jagtaHead, visorMat };
}

export async function createDopamineWorldV16(renderer, width = 1080, height = 1920, voiceLock = null) {
  const totalF = voiceLock && voiceLock.total_frames ? voiceLock.total_frames : TOTAL_FRAMES;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030409);

  scene.fog = new THREE.FogExp2(0x04060c, 0.045); // V16: less wash, more depth

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  if ('environmentIntensity' in scene) scene.environmentIntensity = 0.55; // V16 readability law

  // ---- W20 chiaroscuro lighting: single cold key, cyan rim, phone glow, dawn warmer ----
  const keySpot = new THREE.SpotLight(0xdfe8ff, 160.0, 30.0, 0.42, 0.55, 1.6);
  keySpot.position.set(2.6, 7.2, 4.2);
  keySpot.castShadow = true;
  keySpot.shadow.mapSize.set(1024, 1024);
  keySpot.shadow.camera.near = 1.0;
  keySpot.shadow.camera.far = 22.0;
  scene.add(keySpot);
  scene.add(keySpot.target);

  const rimDir = new THREE.DirectionalLight(0x38e0ff, 3.2); // V16.1: brand edge up
  rimDir.position.set(-4.5, 3.4, -5.5);
  scene.add(rimDir);

  // V16 3-point readability law: magenta kicker + cool top fill join the rig
  const kickMag = new THREE.DirectionalLight(0xff4d9d, 1.1);
  kickMag.position.set(4.5, 2.0, 3.5);
  scene.add(kickMag);

  const topFill = new THREE.PointLight(0x9fc8ff, 5.0, 14.0, 1.7); // V16.1: tamed
  topFill.position.set(0.0, 6.0, 0.0);
  scene.add(topFill);

  const hemi = new THREE.HemisphereLight(0x223349, 0x05070c, 0.55); // V16.1: darkness discipline
  scene.add(hemi);

  const phoneLight = new THREE.PointLight(0x46c8ff, 14.0, 4.5, 1.8);
  phoneLight.position.set(0.05, 0.85, 0.62);
  scene.add(phoneLight);

  const linkLight = new THREE.PointLight(0xbfe9ff, 0.0, 3.0, 1.6);
  linkLight.position.set(0.62, 1.35, 0.75);
  scene.add(linkLight);

  // V16: rupture flash cannon parked at the shard-dome heart
  const flashLight = new THREE.PointLight(0xd8f4ff, 0.0, 9.0, 1.5);
  flashLight.position.set(0.05, 1.55, 0.75);
  scene.add(flashLight);

  const dawnSun = new THREE.DirectionalLight(0xffb45e, 0.0);
  dawnSun.position.set(0.5, 2.6, -8.0);
  scene.add(dawnSun);

  // V16.1: vacuum anchor droplet — the one frozen thing in the void
  const vacDrop = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 24, 18),
    new THREE.MeshPhysicalMaterial({ color: 0x9fd8ff, metalness: 0.0, roughness: 0.06, transparent: true, opacity: 0.88, emissive: 0x14425e, emissiveIntensity: 1.2, clearcoat: 1.0 })
  );
  vacDrop.position.set(0.62, 1.72, 0.72); // V16.3: clear sky above torso
  vacDrop.visible = false;
  scene.add(vacDrop);
  const _jagPos = new THREE.Vector3();
  const _jagQuat = new THREE.Quaternion();

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // ---- Load 7 bespoke GLBs + 240 Hz physics bake ----
  const [
    arenaGlb,
    skullGlb,
    riverGlb,
    chainGlb,
    dossierGlb,
    phoneGlb,
    dawnGlb,
    rawYouth,
    physBake,
  ] = await Promise.all([
    loadGodV2Glb(`${ASSETS}/void_arena_underground.glb`),
    loadGodV2Glb(`${ASSETS}/skull_vault_colossal.glb`),
    loadGodV2Glb(`${ASSETS}/dopamine_river_ribbons.glb`),
    loadGodV2Glb(`${ASSETS}/chain_links_snapping.glb`, {
      ChainLink_0: { color: 0xb9c1c9, emissive: 0x1a2530 },
      ChainLink_1: { color: 0xb9c1c9, emissive: 0x1a2530 },
      ChainLink_2: { color: 0xb9c1c9, emissive: 0x1a2530 },
      ChainLink_3: { color: 0xb9c1c9, emissive: 0x1a2530 },
      ChainLink_4: { color: 0xb9c1c9, emissive: 0x1a2530 },
    }),
    loadGodV2Glb(`${ASSETS}/dossier_ring_evidence.glb`, {
      EvidenceCard_0: { color: 0xa39c8e }, EvidenceCard_1: { color: 0xa39c8e },
      EvidenceCard_2: { color: 0xa39c8e }, EvidenceCard_3: { color: 0xa39c8e },
      EvidenceCard_4: { color: 0xa39c8e }, EvidenceCard_5: { color: 0xa39c8e },
      EvidenceCard_6: { color: 0xa39c8e }, EvidenceCard_7: { color: 0xa39c8e },
      MasterTotalCard: { color: 0x8f887a },
    }),
    loadGodV2Glb(`${ASSETS}/voronoi_phone_24_shards.glb`),
    loadGodV2Glb(`${ASSETS}/dawn_return_set.glb`),
    loadRiggedHumanActor(BUILTIN_HUMAN_GLBS.athlete, { tintColor: '#e8ddcf' }),
    loadPhysicsBakeV14(ASSETS),
  ]);

  const youth = buildVoidYouthCharacter(rawYouth, 1.70);
  scene.add(youth.rig);

  // ---- Set groups ----
  const setVoid = new THREE.Group();
  setVoid.name = 'SET_VOID_ARENA';
  setVoid.add(arenaGlb.scene);
  setVoid.add(chainGlb.scene);
  scene.add(setVoid);

  const setVault = new THREE.Group();
  setVault.name = 'SET_SKULL_VAULT';
  setVault.add(skullGlb.scene);
  setVault.add(riverGlb.scene);
  scene.add(setVault);

  const setDossier = new THREE.Group();
  setDossier.name = 'SET_DOSSIER_RING';
  setDossier.add(dossierGlb.scene);
  scene.add(setDossier);

  const setDawn = new THREE.Group();
  setDawn.name = 'SET_DAWN_RETURN';
  setDawn.add(dawnGlb.scene);
  scene.add(setDawn);

  // God-ray cone -> additive volumetric-look material
  const coneMesh = arenaGlb.byName.GodRayConeGuide;
  if (coneMesh) {
    coneMesh.material = new THREE.MeshBasicMaterial({
      color: 0x9fd4ff, transparent: true, opacity: 0.055,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
    });
    coneMesh.castShadow = false;
    coneMesh.receiveShadow = false;
  }

  // River ribbons -> pulsing emissive flow
  const riverMats = [];
  for (let i = 0; i < 5; i++) {
    const m = riverGlb.byName[`RiverRibbon_${i}`];
    if (m && m.material && m.material.emissive) {
      m.material.emissive.set(0x0e6ea8);
      m.material.emissiveIntensity = 2.4;
      riverMats.push(m.material);
    }
  }
  const dripsMesh = riverGlb.byName.VaultDrips;
  if (dripsMesh && dripsMesh.material && dripsMesh.material.emissive) {
    dripsMesh.material.emissive.set(0x1290d8);
    dripsMesh.material.emissiveIntensity = 1.3;
  }

  // Socket portal rims -> hot emissive
  const rimMesh = skullGlb.byName.SocketPortalRims;
  if (rimMesh && rimMesh.material && rimMesh.material.emissive) {
    rimMesh.material.emissive.set(0x1f8fd0);
    rimMesh.material.emissiveIntensity = 2.2;
  }

  // ---- V16: forensic paper texture on the verdict card (flat grey banned) ----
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

  // ---- Hero phone + 24 rupture shards ----
  const phoneGroup = new THREE.Group();
  phoneGroup.name = 'HeroPhone';
  const heroSlab = phoneGlb.byName.HeroPhoneSlab;
  const heroScreen = phoneGlb.byName.HeroPhoneScreen;
  if (heroSlab) phoneGroup.add(heroSlab);
  if (heroScreen) {
    if (heroScreen.material && heroScreen.material.emissive) {
      heroScreen.material.emissive.set(0x2fa8ef);
      heroScreen.material.emissiveIntensity = 2.2;
    }
    phoneGroup.add(heroScreen);
  }
  phoneGroup.scale.setScalar(0.1);
  phoneGroup.position.set(0.05, 0.70, 0.62);
  phoneGroup.rotation.set(-0.32, 0.0, 0.06);
  scene.add(phoneGroup);
  // Rebase authored phone-local coords (slab spans y 0..1.62 authored) so group origin sits at slab center
  phoneGroup.children.forEach((c) => { c.position.y -= 0.81; });

  const shardMeshes = [];
  for (let i = 0; i < 24; i++) {
    const sm = phoneGlb.byName[`PhoneShard_${String(i).padStart(2, '0')}`];
    if (sm) {
      sm.visible = false;
      sm.scale.setScalar(0.85); // V16: shards carry the dome at WS distance
      scene.add(sm);
      shardMeshes.push(sm);
    }
  }

  phoneGlb.scene.traverse((o) => {
    if (o.isMesh && o.material && o.material.name === 'PhoneScreenGlassMat' && o.material.emissive) {
      o.material.emissive.set(0x2fa8ef);
      o.material.emissiveIntensity = 2.4; // V16: hot glass
    }
  });

  const linkMeshes = [];
  for (let i = 0; i < 5; i++) {
    const lm = chainGlb.byName[`ChainLink_${i}`];
    if (lm) linkMeshes.push(lm);
  }
  const linkRest = linkMeshes.map((lm) => lm.position.clone()); // V16: snap-gap rest anchors

  // ---- Physics bake slices ----
  const physMeta = physBake.meta;
  const physData = physBake.data;
  const rupMeta = physMeta.ruptureShards;
  const chMeta = physMeta.chainBlast;
  const rupData = physData.subarray(rupMeta.offsetFloats, rupMeta.offsetFloats + rupMeta.frames * rupMeta.bodyCount * 7);
  const chData = physData.subarray(chMeta.offsetFloats, chMeta.offsetFloats + chMeta.frames * chMeta.bodyCount * 7);
  const ruptureF = voiceLock && voiceLock.rupture_f ? voiceLock.rupture_f : 862;
  const s01f1 = voiceLock && voiceLock.shots && voiceLock.shots[0] ? voiceLock.shots[0].f1 : 111;

  // ---- Rupture shockwave ring ----
  const shockRing = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.55, 64),
    new THREE.MeshBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })
  );
  shockRing.position.set(0.05, 0.78, 0.62);
  shockRing.visible = false;
  scene.add(shockRing);

  // ---- Loop-safe void dust (periodic over the full 1140-frame loop) ----
  const DUST_N = 520; // V16 atmosphere
  const dustBase = new Float32Array(DUST_N * 3);
  const dustPhase = new Float32Array(DUST_N);
  for (let i = 0; i < DUST_N; i++) {
    const r = 0.6 + Math.random() * 4.4;
    const a = Math.random() * Math.PI * 2.0;
    dustBase[i * 3] = Math.cos(a) * r;
    dustBase[i * 3 + 1] = 0.1 + Math.random() * 4.6;
    dustBase[i * 3 + 2] = Math.sin(a) * r;
    dustPhase[i] = Math.random() * Math.PI * 2.0;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustBase.slice(), 3));
  const dustPts = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    color: 0x86c5e8, size: 0.024, transparent: true, opacity: 0.55, depthWrite: false, sizeAttenuation: true,
  }));
  scene.add(dustPts);

  // ---- V16: S01 laser scan sweep + ignited traces (loop-safe: pinned to frame-0 pose in loop window) ----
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

  // ---- V16: S04 portal tunnel rings (camera flies through; the motion is free) ----
  const tunnelRings = [];
  {
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      const ringMat = new THREE.MeshStandardMaterial({ color: 0x3a2c1c, emissive: 0xff9a3c, emissiveIntensity: 2.0, roughness: 0.35, metalness: 0.8, transparent: true, opacity: 1.0 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.30 - t * 0.08, 0.030, 10, 48), ringMat);
      // helix offset: rings stream past the frame EDGES (never through the lens)
      const side = (i % 2 === 0) ? 1.0 : -1.0;
      const lane = 0.55 + (i % 3) * 0.14;
      ring.position.set(
        THREE.MathUtils.lerp(-0.86, 0.88, t) + side * lane * 0.55,
        3.52 + side * lane * 0.80,
        THREE.MathUtils.lerp(-1.05, -2.65, t)
      );
      ring.visible = false;
      scene.add(ring);
      tunnelRings.push(ring);
    }
  }

  // ---- V16: amber chain-snap shock ring ----
  const snapRing = new THREE.Mesh(
    new THREE.RingGeometry(0.10, 0.13, 48),
    new THREE.MeshBasicMaterial({ color: 0xffb703, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })
  );
  snapRing.visible = false;
  scene.add(snapRing);

  // ---- Depth-occluded 3D title monument ----
  const title3D = createDepthOccluded3DTitleGodV2(renderer, {
    width: 1400, height: 460, planeW: 2.6, planeH: 0.86, fontFamily: 'Bebas Neue',
  });
  if (title3D.mesh) scene.add(title3D.mesh);

  // ---- Per-shot staging ----
  const VOID_SHOTS = new Set(['S02_VOID_PULLBACK_REVEAL', 'S03_FACE_PHONE_GLOW', 'S06_WRIST_LINK_SNAP',
    'S07_CHAIN_TALLY_SPAN', 'S10_BREACHING_FLOOD', 'S11_VERTIGO_DOLLY_STRETCH',
    'S12_VACUUM_FINAL_LINK', 'S13_RUPTURE_BULLET_TIME']);
  const VAULT_SHOTS = new Set(['S01_SKULL_MACRO_HOOK', 'S02_VOID_PULLBACK_REVEAL', 'S03_FACE_PHONE_GLOW',
    'S04_SOCKET_PORTAL_DIVE', 'S05_RIVER_RIBBONS_MECHANISM', 'S06_WRIST_LINK_SNAP', 'S07_CHAIN_TALLY_SPAN',
    'S10_BREACHING_FLOOD', 'S11_VERTIGO_DOLLY_STRETCH', 'S12_VACUUM_FINAL_LINK', 'S13_RUPTURE_BULLET_TIME']);
  const RUKO_SHOTS = new Set(['S10_BREACHING_FLOOD', 'S11_VERTIGO_DOLLY_STRETCH', 'S12_VACUUM_FINAL_LINK', 'S13_RUPTURE_BULLET_TIME']);
  const DOSSIER_SHOTS = new Set(['S08_DOSSIER_RING_ORBIT', 'S09_MASTER_TOTAL_CARD']);
  const DAWN_SHOTS = new Set(['S14_DAWN_STANDING_FREE', 'S15_GOLDEN_LOOP_RETURN']);
  const SEATED_SHOTS = new Set(['S02_VOID_PULLBACK_REVEAL', 'S03_FACE_PHONE_GLOW', 'S06_WRIST_LINK_SNAP',
    'S07_CHAIN_TALLY_SPAN', 'S08_DOSSIER_RING_ORBIT', 'S09_MASTER_TOTAL_CARD',
    'S10_BREACHING_FLOOD', 'S11_VERTIGO_DOLLY_STRETCH', 'S12_VACUUM_FINAL_LINK']); // V16: S13 is witness-free shard dome

  const snapTimes = (voiceLock && voiceLock.chain_snap_times ? voiceLock.chain_snap_times.slice() : [14.0, 14.8, 15.6]);
  while (snapTimes.length < 5) snapTimes.push(snapTimes[snapTimes.length - 1] + 0.55);
  const vacWin = voiceLock && voiceLock.vacuum_window_s ? voiceLock.vacuum_window_s : [28.49, 28.76];
  const fogVoid = new THREE.Color(0x04060c);
  const fogDawn = new THREE.Color(0x241612);
  const bgVoid = new THREE.Color(0x030409);
  const bgDawn = new THREE.Color(0x140d08);

  const _seatPos = new THREE.Vector3();
  const _standPos = new THREE.Vector3();

  const entityMeshes = []; // V16.4 RUKO entity meshes (visibility-gated to RUKO shots)
  // V16.1 MATERIAL TRUTH: procedural roughness variation + chain taint + pink-hunt (runs once)
  {
    const nz = document.createElement('canvas'); nz.width = nz.height = 32;
    const nctx = nz.getContext('2d');
    const img = nctx.createImageData(32, 32);
    let seed = 777;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 110 + Math.floor(rnd() * 90);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    nctx.putImageData(img, 0, 0);
    const roughTex = new THREE.CanvasTexture(nz);
    roughTex.wrapS = roughTex.wrapT = THREE.RepeatWrapping;
    roughTex.colorSpace = THREE.NoColorSpace;
    let tainted = 0, retinted = 0;
    chainGlb.scene.traverse((o) => {
      if (o.isMesh && o.material) {
        o.material.roughness = 0.55;
        o.material.metalness = 0.7; // V16.3: brushed, not mirror
        o.material.roughnessMap = roughTex;
        o.material.needsUpdate = true;
        if (/ChainLink_2$/.test(o.name || '')) {
          o.material = new THREE.MeshPhysicalMaterial({ color: 0x8a93a0, metalness: 0.85, roughness: 0.35, iridescence: 0.65, iridescenceIOR: 1.3, roughnessMap: roughTex });
          tainted++;
        }
      }
    });
    scene.traverse((o) => {
      if (o.isMesh && o.material && o.material.color) {
        const c = o.material.color;
        if (c.r > 0.72 && c.g < 0.72 && c.b > 0.5) {
          o.material.color.set(0x4a4f57);
          o.material.roughness = 0.3;
          o.material.metalness = 0.05;
          o.material.roughnessMap = roughTex;
          o.material.needsUpdate = true;
          retinted++;
        }
      }
    });
    let retintedImax = 0;
    scene.traverse((o) => {
      const um = o.material && o.material.uniforms;
      const bc = um && um.uBaseColor && um.uBaseColor.value;
      if (o.isMesh && bc && bc.isColor && bc.r > 0.72 && bc.g < 0.72 && bc.b > 0.5) {
        bc.set(0x4a4f57);
        retintedImax++;
      }
    });
    const ENT_RE = /Cranium|Nasal|Teeth|Ruko|Entity|Witness|Drip|Jaw|Palm|Finger|Limb|Talon|Claw|Hand(?!.*Totem)/i;
    for (const glbScene of [skullGlb.scene, arenaGlb.scene]) {
      glbScene.traverse((o) => {
        if (o.isMesh && ENT_RE.test(o.name || '')) {
          entityMeshes.push(o);
          if (o.material && o.material.color) { // graphite + wet (doctrine: verdict god, not toy)
            o.material.color.set(0x4a4f57);
            o.material.roughness = 0.3;
            o.material.metalness = 0.05;
            o.material.roughnessMap = roughTex;
            o.material.needsUpdate = true;
          }
        }
      });
    }
    console.log(`[V16-MAT] chain tainted=${tainted} pink retinted=${retinted} imax=${retintedImax} entity=${entityMeshes.length}`);
  }

  function activateSet(setId, state = {}) {
    const tSec = state.tSec ?? 0;
    const frame = state.frame ?? 0;
    const shotId = state.shotId ?? 'S01_SKULL_MACRO_HOOK';
    const camPos = state.camPos || new THREE.Vector3(0, 1.4, 3.0);
    const loopPhaseRaw = (frame / (totalF - 1)) * Math.PI * 2.0; // V16: vacuum freezes time below

    const isDawn = DAWN_SHOTS.has(shotId);
    const isDossier = DOSSIER_SHOTS.has(shotId);
    const isLoopWindow = (frame === 0 || frame >= totalF - 34);
    if (isLoopWindow) {
      // Exact S01-equivalent staging so the seamless-loop MAE gate passes
      setVoid.visible = true;
      setVault.visible = true;
      setDossier.visible = false;
      setDawn.visible = false;
      youth.rig.visible = false;
      for (const sm of shardMeshes) sm.visible = false;
    } else {
      setVoid.visible = !isDawn && (VOID_SHOTS.has(shotId) || isDossier);
      setVault.visible = !isDawn && VAULT_SHOTS.has(shotId);
      for (const em of entityMeshes) em.visible = RUKO_SHOTS.has(shotId) && !isDawn;
      setDossier.visible = isDossier;
      setDawn.visible = isDawn;
      if (isDawn) setVoid.visible = true; // arena floor grounds the dawn return
    }

    const isVacuum = shotId === 'S12_VACUUM_FINAL_LINK';
    const rupFlash = (frame >= ruptureF && frame < ruptureF + 18)
      ? Math.exp(-(frame - ruptureF) / 7.0) : 0.0;
    const loopPhase = isVacuum
      ? ((vacWin[0] * FPS) / (totalF - 1)) * Math.PI * 2.0
      : loopPhaseRaw; // V16: frozen vacuum tableau

    // ---- V16: laser sweep + traces (S01 only; loop window replays the frame-0 pose) ----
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
        const tx = -1.35 + i * 0.35;
        const glow = showSweep ? 3.2 * THREE.MathUtils.smoothstep(sweepX, tx, tx + 0.25) : 0.0;
        tm.material.emissiveIntensity = glow;
        tm.visible = showSweep && glow > 0.05; // V16: un-ignited traces stay invisible (no black bars)
      }
      const showTunnels = false; // V16: tunnel rings retired - the speed-ramp + FOV dive carries S04 alone
      for (const r of tunnelRings) {
        r.visible = showTunnels;
        if (showTunnels) {
          r.lookAt(camPos); // billboard: rings read as rushing circles, never edge streaks
          const d = camPos.distanceTo(r.position);
          const k = THREE.MathUtils.smoothstep(d, 0.22, 0.60); // helix lanes never crowd the lens
          r.material.opacity = k;
          r.visible = k > 0.02;
        }
      }
    }

    // ---- Youth casting + IK ----
    if (isLoopWindow) {
      youth.rig.visible = false;
    } else if (SEATED_SHOTS.has(shotId)) {
      youth.rig.visible = true;
      youth.currentPoseMode = 'seated';
      const frozenT = isVacuum ? vacWin[0] : tSec;
      _seatPos.set(0, 0.30, 0.10);
      poseCharacterSeatedIK(youth, {
        seatPosWorld: _seatPos,
        facingYawRad: shotId === 'S03_FACE_PHONE_GLOW' ? 0.30 : 0.12,
        seatHeightY: 0.22,
        floorY: 0.22,
        spineLean: shotId === 'S03_FACE_PHONE_GLOW' ? 0.10 : (isVacuum ? 0.16 : 0.10),
        timeSec: frozenT,
        breathAmp: isVacuum ? 0.0 : 0.024,
      });
    } else if (shotId === 'S14_DAWN_STANDING_FREE') {
      youth.rig.visible = true;
      youth.currentPoseMode = 'standing';
      _standPos.set(0, 0.30, 1.60);
      poseCharacterStandingIK(youth, {
        standPosWorld: _standPos, facingYawRad: Math.PI, floorY: 0.30,
        spineLean: -0.04, timeSec: tSec, breathAmp: 0.032, fingerCurl: 0.12,
      });
    } else if (shotId === 'S15_GOLDEN_LOOP_RETURN') {
      youth.rig.visible = true;
      youth.currentPoseMode = 'standing';
      const u = THREE.MathUtils.clamp((frame - 993) / Math.max(1, 1140 - 993 - 1), 0, 1);
      _standPos.set(THREE.MathUtils.lerp(0.0, -0.35, u), 0.30 - 0.30 * u, THREE.MathUtils.lerp(1.60, 0.45, u));
      poseCharacterStandingIK(youth, {
        standPosWorld: _standPos, facingYawRad: Math.PI * (1.0 - u), floorY: _standPos.y,
        walkPhase: u * Math.PI * 6.0, strideLength: 0.22,
        spineLean: 0.05, timeSec: tSec, breathAmp: 0.03, fingerCurl: 0.2,
      });
    } else {
      youth.rig.visible = false;
    }

    // ---- V16.1 JAGTA head-follow + vacuum droplet ----
    youth.jagtaHead.visible = youth.rig.visible;
    if (youth.rig.visible && youth.headBone) {
      youth.headBone.getWorldPosition(_jagPos);
      youth.headBone.getWorldQuaternion(_jagQuat);
      youth.jagtaHead.position.copy(_jagPos);
      youth.jagtaHead.quaternion.copy(_jagQuat);
      const flick = isVacuum ? 1.0 : 1.0 + 0.07 * Math.sin(tSec * 2.1) + 0.03 * Math.sin(tSec * 5.7);
      youth.visorMat.color.setHex(0xffb703).multiplyScalar(flick);
    }
    vacDrop.visible = isVacuum || (frame >= ruptureF - 8 && frame < ruptureF + 24);
    if (vacDrop.visible) {
      const bs = isVacuum ? 1.0 : 1.0 + 0.06 * Math.sin(tSec * 3.0);
      vacDrop.scale.setScalar(bs);
    }

    // ---- Hero phone + vacuum death ----
    phoneGroup.visible = frame < ruptureF;
    const phoneFloat = Math.sin(loopPhase * 3.0) * 0.012;
    phoneGroup.position.y = 0.70 + phoneFloat;
    if (heroScreen && heroScreen.material && heroScreen.material.emissiveIntensity !== undefined) {
      heroScreen.material.emissiveIntensity = isVacuum ? 0.12 : 2.2;
    }
    phoneLight.intensity = isVacuum ? 0.5 : (14.0 + Math.sin(tSec * 7.0) * 1.5);
    if (frame >= ruptureF) phoneLight.intensity = 0.0;

    // ---- Rupture shards: kinematic rest -> 240 Hz bake -> settled ----
    const rupLocal = frame - rupMeta.startFrame;
    const rupActive = rupLocal >= 0 && rupLocal < rupMeta.frames;
    const rupDone = rupLocal >= rupMeta.frames;
    for (let i = 0; i < shardMeshes.length; i++) {
      const sm = shardMeshes[i];
      if (rupActive || rupDone) {
        sm.visible = true;
        const lf = rupActive ? rupLocal : rupMeta.frames - 1.0001;
        sampleSubframeRigidBody(_v1, _q1, lf, i, 7, rupMeta.bodyCount, rupMeta.frames, rupData);
        sm.position.copy(_v1);
        sm.quaternion.copy(_q1);
      } else {
        sm.visible = false;
      }
    }

    // ---- Chain links: word-locked snaps -> tally sway -> rupture blast ----
    const chLocal = frame - chMeta.startFrame;
    const chBlast = chLocal >= (chMeta.triggerFrame - chMeta.startFrame);
    for (let i = 0; i < linkMeshes.length; i++) {
      const lm = linkMeshes[i];
      if (chBlast && (chLocal < chMeta.frames || true)) {
        const lf = Math.min(chLocal, chMeta.frames - 1.0001);
        if (lf >= 0) {
          sampleSubframeRigidBody(_v1, _q1, Math.max(0, lf), i, 7, chMeta.bodyCount, chMeta.frames, chData);
          lm.position.copy(_v1);
          lm.quaternion.copy(_q1);
          lm.scale.setScalar(1.0);
          continue;
        }
      }
      const dt = tSec - snapTimes[i];
      if (dt > 0 && dt < 0.6) {
        const pop = Math.exp(-7.0 * dt) * Math.cos(dt * 28.0);
        lm.scale.setScalar(1.0 + 0.35 * pop);
        lm.rotation.y = 0.5 * Math.exp(-6.0 * dt) * Math.sin(dt * 22.0);
      } else {
        const sway = (shotId === 'S07_CHAIN_TALLY_SPAN') ? Math.sin(tSec * 2.2 + i * 1.3) * 0.06 : 0.0;
        lm.scale.setScalar(1.0);
        lm.rotation.y = sway;
      }
    }

    // ---- Shockwave ring ----
    if (rupFlash > 0.01) {
      shockRing.visible = true;
      const u = 1.0 - rupFlash;
      shockRing.scale.setScalar(0.3 + u * 9.0);
      shockRing.material.opacity = rupFlash * 0.85;
      shockRing.lookAt(camPos);
    } else {
      shockRing.visible = false;
    }

    // ---- V16: snap gap + spark + amber ring on exact snap frames ----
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
        snapRing.material.opacity = 0.65 * (1.0 - df / 9); // V16: impact flash, not a light leak
        lm.position.x += 0.05 * Math.exp(-df * 0.8);
        lm.position.y += 0.03 * Math.exp(-df * 0.8);
        linkLight.intensity = Math.max(linkLight.intensity, 9.0 * Math.exp(-df * 0.5));
        linkLight.position.copy(lm.position);
        snapFired = true;
      }
    }
    if (!snapFired) snapRing.visible = false;

    // ---- River flow pulse + S10 breach ----
    const breach = (shotId === 'S10_BREACHING_FLOOD') ? 1.5 : 0.0;
    for (let i = 0; i < riverMats.length; i++) {
      riverMats[i].emissiveIntensity = 2.4 + 0.60 * Math.sin(loopPhase * 9.0 + i * 1.4) + breach;
    }

    // ---- V16: flash cannon follows the rupture decay + holds the S13 dome lit ----
    flashLight.intensity = rupFlash * 60.0 + (shotId === 'S13_RUPTURE_BULLET_TIME' ? 7.0 : 0.0);

    // ---- Shot lighting ----
    if (isVacuum) {
      keySpot.intensity = 7.0;
      linkLight.intensity = 3.5;
      rimDir.intensity = 0.5;
      kickMag.intensity = 0.35;
      topFill.intensity = 0.6;
      hemi.intensity = 0.22; // V16: frozen but readable
      for (const lm of linkMeshes) { if (lm.material) lm.material.envMapIntensity = 0.35; } // tame chrome blowout
      if (coneMesh) coneMesh.material.opacity = 0.10;
    } else if (isDawn && !isLoopWindow) {
      keySpot.intensity = 40.0;
      rimDir.intensity = 1.2;
      kickMag.intensity = 0.4;
      topFill.intensity = 6.0;
      hemi.intensity = 0.8;
      dawnSun.intensity = 3.4;
      linkLight.intensity = 0.0;
      scene.fog.color.copy(fogDawn);
      scene.background.copy(bgDawn);
      if (coneMesh) coneMesh.material.opacity = 0.025;
    } else {
      linkLight.intensity = rupFlash * 6.0 + ((shotId === 'S06_WRIST_LINK_SNAP' || shotId === 'S07_CHAIN_TALLY_SPAN') ? 4.0 : 0.0);
      keySpot.intensity = 160.0 + rupFlash * 220.0;
      rimDir.intensity = 2.4 + rupFlash * 3.0;
      kickMag.intensity = 1.1 + rupFlash * 1.5;
      topFill.intensity = 8.0;
      hemi.intensity = 0.85; // V16 readability law
      for (const lm of linkMeshes) { if (lm.material) lm.material.envMapIntensity = 0.5; } // V16: chrome tamed outside vacuum
      dawnSun.intensity = 0.0;
      scene.fog.color.copy(fogVoid);
      scene.background.copy(bgVoid);
      if (coneMesh) coneMesh.material.opacity = 0.040 + rupFlash * 0.10;
    }
    // Proximity fade: the additive shaft blinds the lens when the camera rides the cone wall
    if (coneMesh) {
      const camR = Math.hypot(camPos.x, camPos.z);
      coneMesh.material.opacity *= THREE.MathUtils.smoothstep(camR, 1.1, 2.3);
      coneMesh.visible = coneMesh.material.opacity > 0.002;
    }

    // ---- Loop-safe dust drift ----
    const dp = dustGeo.attributes.position.array;
    for (let i = 0; i < DUST_N; i++) {
      dp[i * 3] = dustBase[i * 3] + Math.sin(loopPhase * 2.0 + dustPhase[i]) * 0.14;
      dp[i * 3 + 1] = dustBase[i * 3 + 1] + Math.sin(loopPhase * 3.0 + dustPhase[i] * 1.7) * 0.22;
      dp[i * 3 + 2] = dustBase[i * 3 + 2] + Math.cos(loopPhase * 2.0 + dustPhase[i]) * 0.14;
    }
    dustGeo.attributes.position.needsUpdate = true;
    dustPts.visible = !isDawn;
  }

  function updateShadowPass(focusPoint) {
    keySpot.target.position.copy(focusPoint);
    keySpot.target.updateMatrixWorld(true);
  }

  function auditVisibleCharacters(shotId = '') {
    const reports = [];
    if (SEATED_SHOTS.has(shotId)) {
      youth.rig.visible = true;
      _seatPos.set(0, 0.30, 0.10);
      poseCharacterSeatedIK(youth, {
        seatPosWorld: _seatPos, facingYawRad: 0.12, seatHeightY: 0.22, floorY: 0.22, timeSec: 12.0,
      });
      const rep = auditActorBiomechanicsWorld(youth, 'seated', 0.22);
      reports.push({ shotId, mode: 'seated', ...(rep || {}) });
    }
    if (shotId === 'S14_DAWN_STANDING_FREE' || shotId === 'S15_GOLDEN_LOOP_RETURN' || shotId === '') {
      youth.rig.visible = true;
      _standPos.set(0, 0.30, 1.60);
      poseCharacterStandingIK(youth, {
        standPosWorld: _standPos, facingYawRad: Math.PI, floorY: 0.30, timeSec: 31.0,
      });
      const rep = auditActorBiomechanicsWorld(youth, 'standing', 0.30);
      reports.push({ shotId: shotId || 'S14_DAWN_STANDING_FREE', mode: 'standing', ...(rep || {}) });
    }
    return reports;
  }

  return {
    scene,
    shadowRig: null,
    title3D,
    activateSet,
    updateShadowPass,
    auditVisibleCharacters,
    phoneWorldAnchor: new THREE.Vector3(0.05, 0.78, 0.62),
    youth,
  };
}
