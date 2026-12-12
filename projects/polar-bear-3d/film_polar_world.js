import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import VOICE_LOCK from './voice-lock-polar-bear.json' with { type: 'json' };

export const FPS = VOICE_LOCK.fps;
export const DURATION = VOICE_LOCK.duration_s;
export const TOTAL_FRAMES = VOICE_LOCK.total_frames;

const gltfLoader = new GLTFLoader();
function loadGlb(url) {
  return new Promise((resolve, reject) => {
    gltfLoader.load(url, (g) => resolve(g.scene), undefined, reject);
  });
}

function makeSkyTexture() {
  const cv = document.createElement('canvas');
  cv.width = 16; cv.height = 256;
  const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#050a14');
  g.addColorStop(0.42, '#0b1b2e');
  g.addColorStop(0.72, '#15415c');
  g.addColorStop(1.0, '#2c6a80');
  c.fillStyle = g; c.fillRect(0, 0, 16, 256);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeAuroraTexture(hueA, hueB) {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 64;
  const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.25, hueA);
  g.addColorStop(0.55, hueB);
  g.addColorStop(0.85, hueA);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(0, 0, 256, 64);
  const gg = c.createLinearGradient(0, 0, 0, 64);
  gg.addColorStop(0, 'rgba(0,0,0,1)');
  gg.addColorStop(0.5, 'rgba(0,0,0,0)');
  gg.addColorStop(1, 'rgba(0,0,0,1)');
  c.globalCompositeOperation = 'destination-out';
  c.fillStyle = gg; c.fillRect(0, 0, 256, 64);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function blizzardLevel(t) {
  // 0..1 snow/fog intensity per shot: S01 heavy, S02 light, S03 med, S04 light, S05 heavy->whiteout
  if (t < 8) return 0.85;
  if (t < 20) return 0.32;
  if (t < 32) return 0.5;
  if (t < 45) return 0.34;
  return Math.min(1, 0.62 + (t - 45) / 15 * 0.38);
}

export async function createPolarBearWorld(renderer) {
  const scene = new THREE.Scene();
  scene.background = makeSkyTexture();
  scene.fog = new THREE.Fog(0x0e2233, 16, 52);

  // ---------------- LIGHTS ----------------
  scene.add(new THREE.HemisphereLight(0x9fd8ff, 0x141c26, 0.62));
  const key = new THREE.SpotLight(0xfff2dd, 1400, 70, 0.95, 0.45, 1.6);
  key.position.set(7.5, 11, 8.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 2; key.shadow.camera.far = 45;
  key.shadow.bias = -0.0008;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x3fc1ff, 2.6);
  rim.position.set(-7, 8, -11);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0x88aaff, 0.85);   // v9d: chest cave fix!
  fill.position.set(-2, 4, 12);
  scene.add(fill);
  const auroraGlow = new THREE.PointLight(0x59ffc0, 220, 60, 1.8);
  auroraGlow.position.set(-9, 15, -20);
  scene.add(auroraGlow);

  // ---------------- GROUND ----------------
  const ground = new THREE.Mesh(
    new THREE.BoxGeometry(70, 1.1, 70),
    new THREE.MeshStandardMaterial({ color: 0xdfeaf2, roughness: 0.93, metalness: 0.02 })
  );
  ground.position.set(2, 0.0, -2);
  ground.receiveShadow = true;
  scene.add(ground);

  // snow drift mounds
  const driftMat = new THREE.MeshStandardMaterial({ color: 0xeaf3fa, roughness: 0.95 });
  for (const [dx, dz, s] of [[-4.5, 3.2, 2.6], [8.2, -2.4, 3.2], [-8.5, -1.2, 2.2], [3.2, 5.6, 2.8], [-1.8, -4.2, 2.0]]) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), driftMat);
    m.scale.set(s, s * 0.22, s * 0.72);
    m.position.set(dx, 0.52, dz);
    m.receiveShadow = true;
    scene.add(m);
  }

  // ---------------- AURORA ----------------
  const aurora = [];
  const auroraSpecs = [
    ['rgba(64,255,180,0.55)', 'rgba(90,160,255,0.5)', [-12, 14.5, -26], 46, 11, -0.16],
    ['rgba(90,220,255,0.5)', 'rgba(180,110,255,0.42)', [10, 16.8, -28], 52, 12, -0.10],
    ['rgba(64,255,180,0.36)', 'rgba(70,190,255,0.34)', [0, 12.6, -30], 60, 9, -0.2],
  ];
  for (const [ha, hb, pos, w, h, rotX] of auroraSpecs) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        map: makeAuroraTexture(ha, hb), transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0.85,
      })
    );
    m.position.set(...pos);
    m.rotation.x = rotX;
    scene.add(m);
    aurora.push(m);
  }

  // ---------------- SNOW PARTICLES (pure function of t) ----------------
  const N = 1600;
  const snowGeo = new THREE.BufferGeometry();
  const snowPos = new Float32Array(N * 3);
  const snowSeed = new Float32Array(N * 3); // x0, y0, phase
  for (let i = 0; i < N; i++) {
    snowSeed[i * 3] = (Math.random() - 0.5) * 34 + 2;
    snowSeed[i * 3 + 1] = Math.random() * 12;
    snowSeed[i * 3 + 2] = Math.random() * Math.PI * 2;
    snowPos[i * 3] = snowSeed[i * 3];
    snowPos[i * 3 + 1] = snowSeed[i * 3 + 1];
    snowPos[i * 3 + 2] = (Math.random() - 0.5) * 30 - 2;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowMat = new THREE.PointsMaterial({
    color: 0xeaf6ff, size: 0.075, transparent: true, opacity: 0.85,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    map: (() => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 32;
      const c = cv.getContext('2d');
      const g = c.createRadialGradient(16, 16, 1, 16, 16, 15);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.55, 'rgba(255,255,255,0.65)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 32, 32);
      return new THREE.CanvasTexture(cv);
    })(),
  });
  const snow = new THREE.Points(snowGeo, snowMat);
  scene.add(snow);

  // ---------------- GLB CREATURES + RIDGE ----------------
  const [bearGlb, wolfGlb, ridgeGlb] = await Promise.all([
    loadGlb('/projects/polar-bear-3d/assets_glb/polar_bear_champion.glb'),
    loadGlb('/projects/polar-bear-3d/assets_glb/dire_wolf_challenger.glb'),
    loadGlb('/projects/polar-bear-3d/assets_glb/ice_age_ridge.glb'),
  ]);

  const bear = new THREE.Group();
  bear.add(bearGlb);
  bear.position.set(0, 0.55, 0);
  bear.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(bear);

  const wolf = new THREE.Group();
  wolf.add(wolfGlb);
  wolf.position.set(5.35, 0.55, 0.85);
  wolf.rotation.y = Math.PI * 0.96;
  wolf.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(wolf);

  const ridge = new THREE.Group();
  ridge.add(ridgeGlb);
  ridge.position.set(0, 0.95, -5.5);
  ridge.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(ridge);

  // place silhouette trios onto ridge ledges + force dramatic DARK stone materials
  const place = (prefix, dx, dy, dz, ry) => {
    ridgeGlb.traverse((o) => {
      if (o.isMesh && o.name.startsWith(prefix)) {
        o.position.set(dx, dy, dz);
        o.rotation.y = ry;
        if (o.material) {
          o.material.vertexColors = false;
          o.material.metalness = 0.0;
          if (o.name.includes('Tusks') || o.name.includes('Claws')) {
            o.material.color.set(0xcfc7b4);
            o.material.roughness = 0.55;
          } else {
            o.material.color.set(0x0a0d13);
            o.material.roughness = 1.0;
          }
          o.material.needsUpdate = true;
        }
      }
    });
  };
  place('SaberCat', -7.2, 2.25, -1.2, 0.5);
  place('CaveBear', -0.4, 2.35, -2.2, -0.25);
  place('Megatherium', 6.8, 2.2, -1.0, -0.6);

  // node lookup for animation
  const nodeMap = {};
  bear.traverse((o) => { nodeMap[o.name] = o; });
  wolf.traverse((o) => { nodeMap['W' + o.name] = o; });

  function update(t) {
    // snow: deterministic fall + wind
    const bliz = blizzardLevel(t);
    const pos = snow.geometry.attributes.position.array;
    for (let i = 0; i < N; i++) {
      const y0 = snowSeed[i * 3 + 1];
      const ph = snowSeed[i * 3 + 2];
      let y = (y0 - t * (1.15 + bliz * 1.9)) % 12;
      if (y < 0) y += 12;
      pos[i * 3 + 1] = y + 0.4;
      pos[i * 3] = snowSeed[i * 3] + Math.sin(t * 0.9 + ph) * (0.55 + bliz * 1.3) + (t * bliz * 0.55) % 4;
      const z0 = (((i * 7919) % 1000) / 1000 - 0.5) * 30 - 2;
      pos[i * 3 + 2] = z0 + Math.cos(t * 0.7 + ph) * 0.5;
    }
    snow.geometry.attributes.position.needsUpdate = true;
    snowMat.size = 0.06 + bliz * 0.075;
    snowMat.opacity = 0.55 + bliz * 0.4;
    scene.fog.near = 15 - bliz * 5.5;
    scene.fog.far = 52 - bliz * 16;

    // aurora drift
    aurora.forEach((a, i) => {
      a.position.x += Math.sin(t * 0.22 + i * 2.1) * 0.004;
      a.material.opacity = 0.62 + 0.25 * Math.sin(t * 0.5 + i * 1.7);
    });

    // bear life: breathing + weight + head toward wolf in S05
    const breathe = 1 + 0.018 * Math.sin(t * 1.7);
    if (nodeMap.BearTorsoSDF) nodeMap.BearTorsoSDF.scale.set(1, breathe, breathe);
    bear.position.y = 0.55 + 0.012 * Math.sin(t * 1.7 + 0.6);
    bear.rotation.y = -0.10 + 0.045 * Math.sin(t * 0.5) - (t > 45 ? Math.min(0.16, (t - 45) * 0.012) : 0);
    if (nodeMap.BearHeadSDF) {
      nodeMap.BearHeadSDF.rotation.y = 0.10 + 0.07 * Math.sin(t * 0.62) + (t > 45 ? 0.12 : 0);
      nodeMap.BearHeadSDF.rotation.z = 0.03 * Math.sin(t * 0.8);
    }

    // wolf life: pace + head low + tail sway + crouch ramp in S05
    const crouch = t > 45 ? Math.min(1, (t - 45) / 8) : 0;
    wolf.position.x = 5.35 + 0.22 * Math.sin(t * 0.85);
    wolf.position.y = 0.55 - crouch * 0.10 + 0.012 * Math.sin(t * 2.1);
    wolf.rotation.y = Math.PI * 0.96 + 0.06 * Math.sin(t * 0.7);
    if (nodeMap.WWolfHeadSDF) {
      nodeMap.WWolfHeadSDF.rotation.z = -0.10 - crouch * 0.18 + 0.05 * Math.sin(t * 1.3);
    }
    if (nodeMap.WWolfTail) {
      nodeMap.WWolfTail.rotation.y = 0.35 * Math.sin(t * 1.9);
    }
    if (nodeMap.WWolfTorsoSDF) {
      nodeMap.WWolfTorsoSDF.scale.y = 1 + 0.02 * Math.sin(t * 2.3);
    }
  }

  return { scene, bear, wolf, ridge, update, snow, key, rim, auroraGlow };
}
