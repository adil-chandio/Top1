// =============================================================================
// THE CONTROLLED MONSTER (V16) — World Builder  (revision 2)
// Single physical location, one continuous 180° line:
//   ROOM  z ∈ [+2.8 .. -2.2]  · concrete box, one 2400K bulb on a wire
//   MIRROR z = -2.2           · 2.6m black glass panel, floor to 2.62m
//   STREET beyond the doorway · rain, wet asphalt, one 2200K sodium lamp, rabbit
// The mirror gets its OWN rig clone, posed independently: that is the film.
// =============================================================================
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  loadV15PrestigeDesiActor,
  poseCharacterStandingIK,
  auditActorBiomechanicsWorld,
  setImaxLightingPreset,
  SHARED_LIGHT_UNIFORMS,
  makeGodV2Material,
  buildStoneGritTexture,
  buildLoftGeometry,
  createLoopLockedDustMotes,
  createVolumetricSpotlightCone,
  createImpactShockwaveRing,
  createBallisticParticleSystem,
  mulberry32,
} from '/tools/monarch-v6-imax-sdk/index.js';

export const FPS = 30;
export const TOTAL_FRAMES = 1080;

export const MIRROR_Z = -2.2;
const RIG_URL = '/projects/controlled-monster-v16/assets_glb/actor_monster_v16.glb';

// ── The monster is a silhouette, not a lit body ───────────────────────────
// Unlit near-black crust (immune to the post stack's exposure and bloom), with
// ember accents drawn as separate additive geometry so they can never wash the
// form out. What you see is a shape against a lit wall: that is the whole point.
function makeMonsterCrust() {
  // three's own standard material: the street's sodium and the room's bulb rim
  // the shape instead of leaving a keyhole in the frame. Albedo stays near zero.
  const m = new THREE.MeshStandardMaterial({ color: 0x0b0e13, roughness: 0.82, metalness: 0.05 });
  m.fog = false;
  return m;
}

function makeEmberAccent(colorHex = '#FF4A1F', opacity = 0.55) {
  return new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
}

// Thin glowing sutures that follow the body's own surface, chest-biased.
function addEmberSutures(group, ringsForShape) {
  const mat = makeEmberAccent('#FF5A22', 0.55);
  const strips = [
    { y0: 1.14, y1: 1.30, x: 0.00, z: 0.470, w: 0.016, h: 0.16, rot: 0.00 },
    { y0: 1.10, y1: 1.24, x: 0.09, z: 0.462, w: 0.012, h: 0.14, rot: -0.34 },
    { y0: 1.10, y1: 1.24, x: -0.09, z: 0.462, w: 0.012, h: 0.14, rot: 0.34 },
    { y0: 1.30, y1: 1.42, x: 0.05, z: 0.450, w: 0.010, h: 0.12, rot: 0.62 },
    { y0: 1.30, y1: 1.42, x: -0.05, z: 0.450, w: 0.010, h: 0.12, rot: -0.62 },
    { y0: 1.02, y1: 1.14, x: 0.14, z: 0.452, w: 0.009, h: 0.12, rot: -0.80 },
    { y0: 1.02, y1: 1.14, x: -0.14, z: 0.452, w: 0.009, h: 0.12, rot: 0.80 },
    { y0: 1.22, y1: 1.36, x: 0.24, z: 0.408, w: 0.008, h: 0.14, rot: 0.42 },
    { y0: 1.22, y1: 1.36, x: -0.24, z: 0.408, w: 0.008, h: 0.14, rot: -0.42 },
  ];
  const parts = [];
  for (const st of strips) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(st.w, st.h), mat);
    m.position.set(st.x, (st.y0 + st.y1) / 2, st.z);
    m.rotation.z = st.rot;
    m.renderOrder = 12;
    group.add(m);
    parts.push(m);
  }
  void ringsForShape;
  return { mat, parts };
}

function ringAt(cx, cy, cz, rx, rz, n, noise, seed) {
  const rnd = mulberry32(seed);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const wob = 1 + (rnd() - 0.5) * noise;
    pts.push([cx + Math.cos(a) * rx * wob, cy, cz + Math.sin(a) * rz * wob]);
  }
  return pts;
}

// ── The monster: 2.45m, silhouette-first, no muzzle, no spots ───────────────
function buildMonster() {
  const group = new THREE.Group();
  const skin = makeMonsterCrust();

  const torso = [
    ringAt(0, 0.00, 0.00, 0.24, 0.20, 30, 0.03, 3),
    ringAt(0, 0.16, 0.00, 0.40, 0.30, 30, 0.06, 5),
    ringAt(0, 0.36, -0.01, 0.44, 0.32, 30, 0.08, 7),
    ringAt(0, 0.58, -0.02, 0.36, 0.27, 30, 0.08, 11),
    ringAt(0, 0.80, -0.02, 0.44, 0.33, 30, 0.09, 13),
    ringAt(0, 1.00, 0.00, 0.60, 0.40, 30, 0.10, 17),
    ringAt(0, 1.16, 0.01, 0.74, 0.44, 30, 0.10, 19),
    ringAt(0, 1.30, 0.01, 0.70, 0.40, 30, 0.09, 23),
    ringAt(0, 1.42, 0.00, 0.50, 0.32, 30, 0.08, 29),
    ringAt(0, 1.52, -0.01, 0.32, 0.25, 30, 0.06, 31),
    ringAt(0, 1.60, 0.00, 0.19, 0.18, 30, 0.03, 37),
  ];
  const body = new THREE.Mesh(buildLoftGeometry(torso, true, true), skin);
  body.castShadow = true;
  group.add(body);

  // Skull: long, low, brow-forward. No cone muzzle.
  const skull = [
    ringAt(0, 1.58, 0.01, 0.18, 0.18, 26, 0.03, 41),
    ringAt(0, 1.68, 0.04, 0.23, 0.25, 26, 0.05, 43),
    ringAt(0, 1.78, 0.06, 0.24, 0.28, 26, 0.05, 47),
    ringAt(0, 1.88, 0.04, 0.20, 0.24, 26, 0.04, 53),
    ringAt(0, 1.95, 0.00, 0.13, 0.16, 26, 0.03, 59),
    ringAt(0, 1.99, -0.03, 0.06, 0.08, 26, 0.02, 61),
  ];
  const head = new THREE.Mesh(buildLoftGeometry(skull, true, true), skin);
  head.castShadow = true;
  group.add(head);

  function horn(side) {
    const rings = [];
    const seg = 18;
    for (let i = 0; i < seg; i++) {
      const u = i / (seg - 1);
      const rad = 0.085 * (1 - u * 0.9);
      rings.push(ringAt(
        side * (0.13 + u * 0.40 - u * u * 0.10),
        1.90 + u * 0.34 - u * u * 0.22,
        -0.02 - u * 0.34,
        rad, rad, 12, 0.05, 71 + i + (side > 0 ? 50 : 0)
      ));
    }
    const m = new THREE.Mesh(buildLoftGeometry(rings, true, true), skin);
    m.castShadow = true;
    return m;
  }
  group.add(horn(1), horn(-1));

  function arm(side) {
    const rings = [];
    const seg = 13;
    for (let i = 0; i < seg; i++) {
      const u = i / (seg - 1);
      const rad = 0.145 * (1 - u * 0.46);
      rings.push(ringAt(
        side * (0.66 + u * 0.10 - u * u * 0.06),
        1.26 - u * 0.58 - u * u * 0.34,
        0.02 + u * 0.06,
        rad, rad * 0.92, 14, 0.08, 101 + i * 3 + (side > 0 ? 40 : 0)
      ));
    }
    const m = new THREE.Mesh(buildLoftGeometry(rings, true, true), skin);
    m.castShadow = true;
    return m;
  }
  group.add(arm(1), arm(-1));

  // Eyes: two small hot points, nothing else.
  const eyes = [];
  for (const side of [1, -1]) {
    const e = new THREE.Mesh(
      new THREE.SphereGeometry(0.017, 12, 10),
      new THREE.MeshBasicMaterial({ color: '#FF8A34', transparent: true, opacity: 0.9 })
    );
    e.position.set(side * 0.088, 1.795, 0.245);
    group.add(e);
    eyes.push(e);
  }

  const sutures = addEmberSutures(group, null);

  // the chest ember itself: one additive billboard, small and controlled
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 128; glowCanvas.height = 128;
  const gctx = glowCanvas.getContext('2d');
  const gg = gctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  gg.addColorStop(0.0, 'rgba(255,150,70,0.95)');
  gg.addColorStop(0.35, 'rgba(255,74,31,0.42)');
  gg.addColorStop(1.0, 'rgba(255,60,20,0.0)');
  gctx.fillStyle = gg;
  gctx.fillRect(0, 0, 128, 128);
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  const chestGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.46),
    new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
  );
  chestGlow.position.set(0, 1.28, 0.50);
  chestGlow.renderOrder = 13;
  group.add(chestGlow);

  group.visible = false;
  return { group, skin, eyes, sutures, chestGlow };
}

// ── Room shell with a real doorway to the rain ─────────────────────────────
const ROOM = { x0: -3.0, x1: 3.0, z0: -2.2, z1: 2.9, h: 2.85, doorX0: 1.05, doorX1: 2.25 };

function buildRoomShell(stoneTex) {
  const grp = new THREE.Group();
  const floorMat = makeGodV2Material({ color: '#0c0f13', roughness: 0.58, specular: '#3d4a57', rimStrength: 0.0, rimTint: '#000000' });
  const wallMat = makeGodV2Material({ color: '#0d1015', roughness: 0.96, specular: '#10161c' });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 5.1), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 0.35);
  floor.receiveShadow = true;
  grp.add(floor);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 5.1), makeGodV2Material({ color: '#0b0d11', roughness: 0.95 }));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, ROOM.h, 0.35);
  grp.add(ceil);

  // left wall (−X) and back wall (behind camera, +Z)
  const left = new THREE.Mesh(new THREE.PlaneGeometry(5.1, ROOM.h), wallMat);
  left.position.set(ROOM.x0, ROOM.h / 2, 0.35);
  left.rotation.y = Math.PI / 2;
  left.receiveShadow = true;
  grp.add(left);

  const back = new THREE.Mesh(new THREE.PlaneGeometry(6.0, ROOM.h), wallMat);
  back.position.set(0, ROOM.h / 2, ROOM.z1);
  back.rotation.y = Math.PI;
  grp.add(back);

  // right wall (+X) is split around a 1.2m doorway at floor level
  const rightSegs = [
    { z0: ROOM.z0, z1: ROOM.doorX0 - 1.05 + 0.35, y0: 0, y1: ROOM.h },
    { z0: 2.6, z1: ROOM.z1, y0: 0, y1: ROOM.h },
    { z0: 0.0, z1: 1.2, y0: 2.05, y1: ROOM.h },
  ];
  // simple, explicit: two wall planes + a header above the opening
  const segA = new THREE.Mesh(new THREE.PlaneGeometry(2.2, ROOM.h), wallMat);
  segA.position.set(ROOM.x1, ROOM.h / 2, ROOM.z0 - 0.55 + 0.9);
  segA.rotation.y = -Math.PI / 2;
  grp.add(segA);
  const segB = new THREE.Mesh(new THREE.PlaneGeometry(2.0, ROOM.h), wallMat);
  segB.position.set(ROOM.x1, ROOM.h / 2, 2.25);
  segB.rotation.y = -Math.PI / 2;
  grp.add(segB);
  const header = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.8), wallMat);
  header.position.set(ROOM.x1, 2.45, 0.6);
  header.rotation.y = -Math.PI / 2;
  grp.add(header);

  // doorway jamb + threshold, so the opening reads as built, not a hole
  const jambMat = makeGodV2Material({ color: '#1b1f25', metalness: 0.25, roughness: 0.62 });
  for (const z of [-0.06, 1.26]) {
    const j = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.06, 0.10), jambMat);
    j.position.set(ROOM.x1, 1.03, z);
    grp.add(j);
  }
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, 1.42), jambMat);
  head.position.set(ROOM.x1, 2.08, 0.6);
  grp.add(head);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.03, 1.34), jambMat);
  sill.position.set(ROOM.x1, 0.015, 0.6);
  grp.add(sill);

  // 1.9m door at the back wall: the plan's scale reference, closed, dead.
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.9, 0.08), makeGodV2Material({ color: '#0a0c10', roughness: 0.78 }));
  door.position.set(-1.9, 0.95, ROOM.z1 - 0.05);
  grp.add(door);

  // the practical: bare bulb, wire, hot filament
  const bulbPos = new THREE.Vector3(-0.34, 2.16, -0.30);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), new THREE.MeshBasicMaterial({ color: '#FFE7C4' }));
  bulb.position.copy(bulbPos);
  grp.add(bulb);
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.61, 5), new THREE.MeshBasicMaterial({ color: '#07080a' }));
  wire.position.set(bulbPos.x, bulbPos.y + 0.33, bulbPos.z);
  grp.add(wire);

  const practical = new THREE.PointLight('#FFB877', 2.9, 4.6, 2.0);
  practical.position.copy(bulbPos);
  practical.castShadow = true;
  practical.shadow.mapSize.set(512, 512);
  practical.shadow.bias = -0.0015;
  practical.shadow.camera.near = 0.05;
  grp.add(practical);


  return { group: grp, practical, bulb, bulbPos };
}

// ── The mirror: black glass panel + frame, at MIRROR_Z ─────────────────────
function buildMirror(stoneTex) {
  const grp = new THREE.Group();
  const W = 2.6, H = 2.62;

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0a1218', metalness: 0.40, roughness: 0.03,
    transparent: true, opacity: 0.10, transmission: 0,
    clearcoat: 1.0, clearcoatRoughness: 0.02, depthWrite: false,
  });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(W, H), glassMat);
  glass.position.set(0, H / 2, MIRROR_Z + 0.012);
  glass.renderOrder = 8;
  grp.add(glass);

  // wet sheen + impact ripple driven by uniforms
  const sheen = new THREE.Mesh(
    new THREE.PlaneGeometry(W, H),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 }, uBreach: { value: 0 }, uRipple: { value: 0 },
        uTint: { value: new THREE.Color('#9dc0e8') },
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform float uTime; uniform float uBreach; uniform float uRipple; uniform vec3 uTint; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){
          vec2 g = vec2(vUv.x * 26.0, vUv.y * 4.0 - uTime * 0.16);
          vec2 cell = floor(g);
          float r = h(cell);
          float drop = smoothstep(0.86, 0.995, r) * smoothstep(0.40, 0.0, length(fract(g) - vec2(0.5, 0.58)));
          float sheen = drop * 0.20 * smoothstep(0.0, 0.10, vUv.y);
          // strike ripple: concentric rings from the fist point
          vec2 d = (vUv - vec2(0.50, 0.46)) * vec2(1.0, 1.28);
          float rr = length(d);
          float rings = sin(rr * 96.0 - uRipple * 26.0) * exp(-rr * 6.0) * uRipple;
          // breach cracks
          float ang = atan(d.y, d.x);
          float crack = pow(clamp(1.0 - abs(sin(ang * 7.0 + 1.3)), 0.0, 1.0), 30.0) * smoothstep(0.02, 0.55, rr);
          float a = sheen + max(rings, 0.0) * 0.22 + crack * uBreach * 1.1;
          gl_FragColor = vec4(uTint * a * 1.5, a);
        }
      `,
    })
  );
  sheen.position.set(0, H / 2, MIRROR_Z + 0.02);
  sheen.renderOrder = 9;
  grp.add(sheen);

  const frameMat = makeGodV2Material({ color: '#171b21', metalness: 0.68, roughness: 0.40, specular: '#7f9cbb' });
  for (const [w, h, d, x, y] of [
    [W + 0.14, 0.09, 0.11, 0, H + 0.03],
    [W + 0.14, 0.09, 0.11, 0, 0.02],
    [0.09, H + 0.10, 0.11, -(W / 2) - 0.03, H / 2],
    [0.09, H + 0.10, 0.11, (W / 2) + 0.03, H / 2],
  ]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), frameMat);
    m.position.set(x, y, MIRROR_Z + 0.02);
    m.castShadow = true;
    grp.add(m);
  }

  // a hairline of light on the frame's top edge: the plane reads even in the dark
  const edgeMat = new THREE.MeshBasicMaterial({ color: '#B9D2EA', transparent: true, opacity: 0.42 });
  const edgeTop = new THREE.Mesh(new THREE.BoxGeometry(W + 0.13, 0.012, 0.012), edgeMat);
  edgeTop.position.set(0, H + 0.072, MIRROR_Z + 0.075);
  grp.add(edgeTop);
  for (const side of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.BoxGeometry(0.012, H + 0.10, 0.012), edgeMat);
    e.position.set(side * (W / 2 + 0.072), H / 2, MIRROR_Z + 0.075);
    grp.add(e);
  }

  return { group: grp, glass, glassMat, sheen };
}

// ── Street: wet asphalt slab + sodium lamp + warehouse wall, outside the door ─
function buildStreet(stoneTex) {
  const grp = new THREE.Group();
  const asphalt = makeGodV2Material({ color: '#05070a', roughness: 0.30, specular: '#5b7f9e', specPower: 0.35, rimStrength: 0.0, rimTint: '#000000' });
  const road = new THREE.Mesh(new THREE.PlaneGeometry(26, 18), asphalt);
  road.rotation.x = -Math.PI / 2;
  road.position.set(4.0, -0.02, 0.6);
  road.receiveShadow = true;
  grp.add(road);

  const wallMat = makeGodV2Material({ color: '#070a0d', roughness: 0.94, specular: '#0e1319', rimStrength: 0.0, rimTint: '#000000' });
  const farWall = new THREE.Mesh(new THREE.PlaneGeometry(26, 8.5), wallMat);
  farWall.position.set(4.0, 4.2, -6.4);
  grp.add(farWall);

  // sodium lamp: post + head + point light, 5m up, 4m out from the door
  // the lamp itself stays out of frame, north of the shot: only its light is seen
  const head = new THREE.Object3D();
  head.position.set(5.85, 4.96, -1.6);
  grp.add(head);
  const sodium = new THREE.PointLight('#FF9E33', 11.0, 18.0, 2.0);
  sodium.position.set(5.85, 4.9, -1.6);
  // the lamp's spill on the wet ground right where the two men stand
  const spillPool = new THREE.PointLight('#FFAE5A', 5.2, 7.5, 2.0);
  spillPool.position.set(4.55, 2.9, 1.30);
  grp.add(spillPool);
  sodium.castShadow = true;
  sodium.shadow.mapSize.set(512, 512);
  grp.add(sodium);

  // the sodium scatters onto the far wall: a lit pool so shadows read as shapes
  const wallWash = new THREE.SpotLight('#FFC079', 8.0, 14.0, Math.PI * 0.20, 0.95, 1.6);
  wallWash.position.set(5.9, 4.2, 1.20);
  wallWash.target.position.set(4.7, 2.4, -6.3);
  grp.add(wallWash, wallWash.target);

  // hard cold cone that pins the rabbit, 3.2m out from the door
  const cone = createVolumetricSpotlightCone({
    color: '#d3e6ff', intensity: 0.16, topRadius: 0.10, bottomRadius: 1.05, height: 4.2, renderOrder: 19,
  });
  cone.position.set(5.10, 4.2, 0.70);
  grp.add(cone);
  const rabbitLight = new THREE.SpotLight('#E6F0FF', 4.0, 7.5, Math.PI * 0.085, 0.55, 2.2);
  rabbitLight.position.set(5.10, 4.15, 0.70);
  rabbitLight.target.position.set(5.10, 0.0, 0.70);
  rabbitLight.castShadow = true;
  rabbitLight.shadow.mapSize.set(512, 512);
  rabbitLight.shadow.bias = -0.001;
  grp.add(rabbitLight, rabbitLight.target);

  // rabbit: bone-white, ears up, no cartoon face
  const rabbitMat = makeGodV2Material({
    color: '#b8b2a6', roughness: 0.74, sheen: 0.35, sheenColor: '#e8dcc8', subsurface: 0.18, specular: '#d8cdb8',
  });
  const rabbit = new THREE.Group();
  const body = new THREE.Mesh(
    buildLoftGeometry([
      ringAt(0, 0.04, 0, 0.048, 0.070, 16, 0, 1),
      ringAt(0, 0.11, 0, 0.095, 0.130, 16, 0, 2),
      ringAt(0, 0.18, 0, 0.080, 0.108, 16, 0, 3),
      ringAt(0, 0.235, 0.02, 0.044, 0.052, 16, 0, 4),
    ], true, true),
    rabbitMat
  );
  body.castShadow = true;
  rabbit.add(body);
  const rhead = new THREE.Mesh(new THREE.SphereGeometry(0.050, 16, 12), rabbitMat);
  rhead.position.set(0, 0.268, 0.040);
  rhead.castShadow = true;
  rabbit.add(rhead);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.0115, 0.088, 6, 10), rabbitMat);
    ear.position.set(side * 0.021, 0.336, 0.028);
    ear.rotation.z = side * 0.13;
    ear.rotation.x = -0.14;
    ear.castShadow = true;
    rabbit.add(ear);
  }
  rabbit.position.set(5.10, 0.0, 0.70);
  rabbit.rotation.y = -1.9;
  // contact shadow: a soft dark ellipse so it sits on the wet asphalt
  const rShadowCanvas = document.createElement('canvas');
  rShadowCanvas.width = 64; rShadowCanvas.height = 64;
  const rsctx = rShadowCanvas.getContext('2d');
  const rsg = rsctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  rsg.addColorStop(0, 'rgba(0,0,0,0.78)');
  rsg.addColorStop(0.55, 'rgba(0,0,0,0.30)');
  rsg.addColorStop(1, 'rgba(0,0,0,0)');
  rsctx.fillStyle = rsg;
  rsctx.fillRect(0, 0, 64, 64);
  const rShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.52, 0.52),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(rShadowCanvas), transparent: true, depthWrite: false })
  );
  rShadow.rotation.x = -Math.PI / 2;
  rShadow.position.set(5.10, 0.008, 0.70);
  rShadow.renderOrder = 4;
  grp.add(rShadow);
  grp.add(rabbit);

  return { group: grp, sodium, spillPool, wallWash, rabbitLight, rabbit, cone, head };
}

// ── Wolf shadow: a horned, hunched mass on the street wall ─────────────────
function buildWolfShadow() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 1024;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;

  ctx.clearRect(0, 0, 1024, 1024);
  ctx.fillStyle = 'rgba(0,0,0,0.95)';
  // hunched body
  ctx.beginPath();
  ctx.moveTo(300, 1000);
  ctx.bezierCurveTo(250, 780, 286, 610, 356, 540);
  ctx.bezierCurveTo(430, 466, 480, 436, 512, 430);
  ctx.bezierCurveTo(548, 436, 600, 466, 672, 540);
  ctx.bezierCurveTo(742, 610, 778, 780, 728, 1000);
  ctx.closePath();
  ctx.fill();
  // head low & forward
  ctx.beginPath();
  ctx.moveTo(430, 486);
  ctx.bezierCurveTo(432, 404, 464, 350, 512, 336);
  ctx.bezierCurveTo(560, 350, 592, 404, 594, 486);
  ctx.closePath();
  ctx.fill();
  // horns sweeping back
  ctx.beginPath();
  ctx.moveTo(456, 372);
  ctx.bezierCurveTo(396, 316, 320, 274, 236, 252);
  ctx.bezierCurveTo(322, 240, 404, 278, 474, 338);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(568, 372);
  ctx.bezierCurveTo(628, 316, 704, 274, 788, 252);
  ctx.bezierCurveTo(702, 240, 620, 278, 550, 338);
  ctx.closePath();
  ctx.fill();
  // jaw teeth
  for (let i = 0; i < 7; i++) {
    const x = 448 + i * 22;
    ctx.beginPath();
    ctx.moveTo(x, 464);
    ctx.lineTo(x + 8, 508);
    ctx.lineTo(x + 16, 464);
    ctx.closePath();
    ctx.fill();
  }
  // shoulders / arms hanging
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(512 + side * 100, 540);
    ctx.bezierCurveTo(512 + side * 214, 620, 512 + side * 244, 800, 512 + side * 214, 1000);
    ctx.bezierCurveTo(512 + side * 152, 1000, 512 + side * 120, 850, 512 + side * 112, 700);
    ctx.closePath();
    ctx.fill();
  }
  tex.needsUpdate = true;

  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uMap: { value: tex }, uOpacity: { value: 0.0 }, uWobble: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform sampler2D uMap; uniform float uOpacity; uniform float uWobble; varying vec2 vUv;
      void main(){
        vec2 uv = vUv + vec2(sin(vUv.y * 22.0 + uWobble * 1.7) * 0.004, 0.0);
        float a = texture2D(uMap, uv).a * uOpacity;
        gl_FragColor = vec4(vec3(0.012, 0.013, 0.016), a);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 7.0), mat);
  mesh.position.set(4.55, 2.85, -6.30);
  mesh.renderOrder = 6;
  return { mesh, mat };
}

// ── Rain (instanced streaks) ───────────────────────────────────────────────
function buildRain(count = 2400) {
  const rnd = mulberry32(20260101);
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.010, 0.44),
    new THREE.MeshBasicMaterial({ color: '#9fc0dd', transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    count
  );
  mesh.frustumCulled = false;
  const d = [];
  for (let i = 0; i < count; i++) {
    d.push({ x: 4.2 + rnd() * 11.0, y: rnd() * 7.0, z: -6.2 + rnd() * 4.4, sp: 7 + rnd() * 7, len: 0.8 + rnd() * 1.8, tilt: -0.08 - rnd() * 0.14 });
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
  function update(t) {
    for (let i = 0; i < count; i++) {
      const o = d[i];
      const y = ((o.y - t * o.sp) % 7.0 + 7.0) % 7.0;
      p.set(o.x, y, o.z);
      e.set(0, 0, o.tilt);
      q.setFromEuler(e);
      s.set(1, o.len, 1);
      m4.compose(p, q, s);
      mesh.setMatrixAt(i, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return { mesh, update };
}

// ── Assembly ───────────────────────────────────────────────────────────────
export async function createControlledMonsterWorld(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#04060a');
  scene.fog = new THREE.FogExp2('#05070b', 0.075);
  setImaxLightingPreset('monsoon_storm');
  // One motivated source must own the room. Starve the ambient key/fill so the
  // bulb is the only thing modelling a face, and shadows can actually go black.
  SHARED_LIGHT_UNIFORMS.uKeyColor.value.multiplyScalar(0.20);
  SHARED_LIGHT_UNIFORMS.uFillColor.value.multiplyScalar(0.16);
  SHARED_LIGHT_UNIFORMS.uRimLightCol.value.multiplyScalar(0.30);
  SHARED_LIGHT_UNIFORMS.uSkyColor.value.multiplyScalar(0.30);
  SHARED_LIGHT_UNIFORMS.uGroundColor.value.multiplyScalar(0.25);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.05).texture;

  const stoneMaps = buildStoneGritTexture({ grainCount: 4200, grainRadius: 2.6, baseHex: '#242a32', seed: 91 });
  const stoneTex = stoneMaps.normal;
  stoneTex.wrapS = THREE.RepeatWrapping;
  stoneTex.wrapT = THREE.RepeatWrapping;
  stoneTex.repeat.set(7, 7);

  // hero + his reflection: two independent rigs from the same GLB
  // Dark, unremarkable tailoring: he must read as a man, never as a costume.
  const HERO = { preset: 'executive', heightM: 1.80 };
  const heroChar = await loadV15PrestigeDesiActor(RIG_URL, HERO.preset, { heightM: HERO.heightM });
  const mirrorChar = await loadV15PrestigeDesiActor(RIG_URL, HERO.preset, { heightM: HERO.heightM });

  for (const ch of [heroChar, mirrorChar]) {
    ch.rig.traverse((o) => {
      if (o.isMesh || o.isSkinnedMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (m && 'envMap' in m) { m.envMap = env; m.envMapIntensity = 0.35; m.needsUpdate = true; }
        }
      }
    });
  }
  // the reflection lives on the far side of the mirror plane, flipped in Z
  mirrorChar.rig.scale.z = -mirrorChar.rig.scale.z;

  const room = buildRoomShell(stoneTex);
  const mirror = buildMirror(stoneTex);
  const street = buildStreet(stoneTex);
  const monster = buildMonster();
  const monsterMirror = buildMonster();
  monsterMirror.group.scale.z = -1;
  monsterMirror.group.visible = false;
  // shaft of street light that spills through the broken panel (S12 only)
  const inrush = createVolumetricSpotlightCone({
    color: '#cfe2ff', intensity: 0.0, topRadius: 0.06, bottomRadius: 1.15, height: 4.6, renderOrder: 20,
  });
  inrush.position.set(-0.06, 2.60, MIRROR_Z - 0.04);
  inrush.rotation.x = Math.PI * 0.07;
  scene.add(inrush);

  const wolf = buildWolfShadow();
  const rain = buildRain();

  scene.add(room.group, mirror.group, street.group, wolf.mesh, rain.mesh,
    heroChar.rig, mirrorChar.rig, monster.group, monsterMirror.group);

  const embers = createLoopLockedDustMotes({
    count: 70, radius: 0.016, color: '#FF8A3C', loopDurationS: 36.0,
    bounds: { x0: -1.4, xSpan: 2.8, y0: 0.9, y1: 2.3, z0: -2.1, zSpan: 2.0 },
  });
  scene.add(embers.mesh);

  const shockwave = createImpactShockwaveRing();
  scene.add(shockwave.mesh);

  const shards = createBallisticParticleSystem({ count: 260, radius: 0.024, color: '#cfe3f7', gravity: 9.6, restitution: 0.30, floorY: 0.0 });
  scene.add(shards.mesh);

  const HERO_POS = new THREE.Vector3(-0.16, 0, -1.50);   // 0.70m off the glass: a fist can reach it
  const MIRror_WORLD_Z = (z) => 2 * MIRROR_Z - z;         // reflection of a world z

  function poseRig(char, { x, z, yaw, tSec, pose, mirrorSide }) {
    const opts = {
      standPosWorld: new THREE.Vector3(x, 0, z),
      facingYawRad: yaw,
      floorY: 0.0,
      timeSec: tSec,
      spineLean: pose === 'strike' ? 0.22 : 0.05,
      breathAmp: pose === 'breath' ? 0.030 : 0.016,
      fingerCurl: pose === 'strike' ? 0.9 : 0.45,
      rightHandWorld: pose === 'strike' ? new THREE.Vector3(x + 0.05, 1.62, z - 0.62)
        : pose === 'lift' ? new THREE.Vector3(x + 0.10, 1.06, z - 0.30)
        : pose === 'swing' ? new THREE.Vector3(x + 0.02, 1.44, z - 0.66)
        : pose === 'walk' ? new THREE.Vector3(x + 0.18, 0.95, z - 0.10)
        : null,
      leftHandWorld: pose === 'strike' ? new THREE.Vector3(x + 0.02, 1.05, z - 0.56)
        : pose === 'lift' ? new THREE.Vector3(x - 0.06, 1.02, z - 0.28)
        : pose === 'swing' ? new THREE.Vector3(x - 0.02, 1.40, z - 0.60)
        : pose === 'walk' ? new THREE.Vector3(x - 0.18, 0.95, z - 0.10)
        : null,
      walkPhase: pose === 'walk' ? 0.5 : 0.0,
      gazeTargetWorld: null,
    };
    if (mirrorSide) {
      // the clone is Z-flipped, so mirror the target coords about the glass plane
      opts.standPosWorld.z = MIRror_WORLD_Z(z);
      opts.rightHandWorld = opts.rightHandWorld ? new THREE.Vector3(opts.rightHandWorld.x, opts.rightHandWorld.y, MIRror_WORLD_Z(opts.rightHandWorld.z)) : null;
      opts.leftHandWorld = opts.leftHandWorld ? new THREE.Vector3(opts.leftHandWorld.x, opts.leftHandWorld.y, MIRror_WORLD_Z(opts.leftHandWorld.z)) : null;
    }
    poseCharacterStandingIK(char, opts);
  }

  const state = {
    scene, room, mirror, street, monster, monsterMirror, wolf, rain,
    heroChar, mirrorChar, embers, shockwave, shards, inrush,
    HERO_POS, MIRROR_Z, MIRror_WORLD_Z,
    heroAuditMode: 'standing',
  };

  // hero (real) + reflection (independent timing = the lie)
  function stageHero({ tSec, poseHero = 'idle', poseReflection = 'idle', yawHero = 0.0, lagSec = 0.30, x = null, z = null, street = false }) {
    const hx = x == null ? HERO_POS.x : x;
    const hz = z == null ? HERO_POS.z : z;
    // yaw 0 = facing +Z (toward camera), yaw PI = facing the glass at −Z
    poseRig(heroChar, { x: hx, z: hz, yaw: yawHero, tSec, pose: poseHero });
    // the reflection only exists where there is a mirror to reflect it
    const inRoom = !street;
    mirrorChar.rig.visible = inRoom;
    if (inRoom) {
      poseRig(mirrorChar, { x: hx, z: hz, yaw: yawHero, tSec: tSec - lagSec, pose: poseReflection, mirrorSide: true });
      mirrorChar.rig.position.x = 0; // posed in world space already
    }
  }

  function auditHero() {
    return auditActorBiomechanicsWorld(heroChar, { mode: 'standing', floorY: 0.0 });
  }

  // The weight: a slab of iron on the floor that lives in his right hand, so the
  // IK hand target swings it for him. Hidden until he chooses to lift it.
  function attachWeight(char) {
    const hand = char.actor.bones.RightHand || char.actor.bones.rightHand;
    const plate = new THREE.Group();
    const ironMat = new THREE.MeshBasicMaterial({ color: '#0b0d10' });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.085, 0.16), ironMat);
    plate.add(slab);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.05), ironMat);
      ear.position.set(side * 0.145, 0, 0);
      plate.add(ear);
    }
    // a single ember-hot edge so the weight is legible in the dark
    const hot = new THREE.Mesh(
      new THREE.BoxGeometry(0.302, 0.008, 0.012),
      new THREE.MeshBasicMaterial({ color: '#FF6A28', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    hot.position.set(0, 0.048, 0.082);
    plate.add(hot);
    plate.position.set(0, -0.09, 0.02);
    plate.rotation.z = Math.PI * 0.5;
    if (hand) hand.add(plate);
    plate.visible = false;
    return plate;
  }

  // Ghost eyes: the head mesh may be faceless by design, so the man always has
  // two catchlights under the bulb. Small, dark, alive.
  function attachFace(char) {
    const headBone = char.actor.bones.Head || char.actor.bones.head;
    const group = new THREE.Group();
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#07080a' });
    const browMat = new THREE.MeshBasicMaterial({ color: '#07080a' });
    for (const side of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.0118, 10, 8), eyeMat);
      e.position.set(side * 0.030, 0.026, 0.0575);
      group.add(e);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.0055, 0.006), browMat);
      brow.position.set(side * 0.031, 0.0445, 0.0595);
      brow.rotation.z = side * 0.14;
      group.add(brow);
    }
    // a shadow of stubble over the jaw keeps the head from reading as plastic
    const jaw = new THREE.Mesh(
      new THREE.SphereGeometry(0.052, 14, 10, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.40),
      new THREE.MeshBasicMaterial({ color: '#12141a', transparent: true, opacity: 0.30, depthWrite: false })
    );
    jaw.position.set(0, 0.006, 0.004);
    jaw.scale.set(1.02, 1.10, 1.04);
    group.add(jaw);
    if (headBone) headBone.add(group);
    else char.rig.add(group);
    return group;
  }
  // Re-tailor the actor: executive silhouette, but no white shirt under a black
  // coat — a dull charcoal man whose only bright detail is his skin in the bulb.
  heroChar.rig.traverse((o) => {
    if (!(o.isMesh || o.isSkinnedMesh) || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const n = (o.name || '').toLowerCase();
    // the GLB ships baked colour textures: kill them for a clean, re-graded read
    for (const m of mats) { if (m && m.map) { m.map = null; } }
    for (const m of mats) {
      if (!m || !m.color) continue;
      if (o.name === 'EyeLeft' || o.name === 'EyeRight') { m.color.set('#3a3d42'); m.roughness = 0.28; }
      else if (n.includes('teeth')) m.color.set('#585a55');
      else if (n.includes('hair') || n.includes('headwear')) m.color.set('#0a0a0c');
      else if (n.includes('buttons')) m.color.set('#252c36'), m.metalness = 0.55;
      else if (n.includes('head')) m.roughness = 0.58;
      else if (n.includes('shoes')) m.color.set('#07080a');
      else if (n.includes('trousers')) m.color.set('#0a0c10'), m.roughness = 0.90;
      else if (n.includes('waistcoat')) m.color.set('#0a0e13'), m.roughness = 0.74;
      else if (n.includes('shirt')) m.color.set('#141a22'), m.roughness = 0.82;
      else if (n === '' || n.includes('sherwani') || n.includes('coat')) m.color.set('#0c1016'), m.roughness = 0.88;
      m.envMapIntensity = 0.22;
      m.needsUpdate = true;
    }
  });

  attachFace(heroChar);
  attachFace(mirrorChar);
  const weight = attachWeight(heroChar);

  // The reflection is glass-cold: same geometry, flatter light, less warmth.
  mirrorChar.rig.traverse((o) => {
    if (!(o.isMesh || o.isSkinnedMesh) || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || !m.color) continue;
      m.color.lerp(new THREE.Color('#1d2a3a'), 0.55);
      m.envMapIntensity = 0.10;
      m.needsUpdate = true;
    }
  });

  // probe hook: lets the still pipeline audit state from outside
  state.__debug = { setAmbientScale: (k) => {
    SHARED_LIGHT_UNIFORMS.uKeyColor.value.multiplyScalar(k);
    SHARED_LIGHT_UNIFORMS.uFillColor.value.multiplyScalar(k);
  } };

  return Object.assign(state, { stageHero, auditHero, weight, HERO_SPEC: HERO });
}
