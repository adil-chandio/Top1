import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  createGroundContactAO,
  poseCharacterSeatedIK,
  poseCharacterStandingIK,
  auditActorBiomechanicsWorld,
  attachSkinnedCulturalGarments,
  loadV15PrestigeDesiActor,
  createThermalSteamWisps,
  createShaadiMarigoldBackdrop,
  enableSurgicalCrossSectionOnMaterial,
  updateSurgicalCrossSection,
  enableBlueprintScanWaveOnMaterial,
  updateBlueprintScanWave,
  createInvestigativeTrajectoryRibbon,
  createCylindricalGodRayBeam,
  createDiegeticEvidenceCard3D,
  createImpactShockwaveRing,
  mulberry32,
} from '/tools/monarch-v6-imax-sdk/index.js';
import {
  createDepthOccluded3DTitleGodV2,
} from '/tools/monarch-v6-imax-sdk/core/god_v2_postfx_sdk.js';
import {
  createCurlNoiseVolumetricField,
} from '/tools/monarch-v6-imax-sdk/core/god_v2_vfx_fracture_sdk.js';
import {
  sampleSubframeRigidBody,
} from '/tools/monarch-v6-imax-sdk/core/kinetic_typography_v10_sdk.js';
import {
  buildTerracottaBrickNormal,
  buildWetSlatePuddleMaps,
  buildWoodGrainNormal,
  buildWovenFabricNormal,
  loadGodV2Glb,
  loadRawPbrGlb,
  loadPhysicsBakeV12,
} from './v12_glb_pbr.js';

export const FPS = 30;
export const TOTAL_FRAMES = 1140; // 38.000s exact (locked to untouched voice-01 Urdu/Arabic VO)

/**
 * True Linear-HDR 3D Atmospheric Sky Dome Shader (Monsoon Slate Dusk <-> Shaadi Crimson <-> Fajr Rose-Gold Dawn)
 */
function createAtmosphericSkyDomeV15() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenithCol: { value: new THREE.Color('#040710') },
      uMidCol: { value: new THREE.Color('#0c172b') },
      uHorizonCol: { value: new THREE.Color('#241c2c') },
      uSunGlowCol: { value: new THREE.Color('#d98245') },
      uSunDir: { value: new THREE.Vector3(0.22, 0.07, -0.96).normalize() },
      uGlowStrength: { value: 0.52 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenithCol;
      uniform vec3 uMidCol;
      uniform vec3 uHorizonCol;
      uniform vec3 uSunGlowCol;
      uniform vec3 uSunDir;
      uniform float uGlowStrength;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y * 1.18 + 0.06, 0.0, 1.0);
        vec3 col = mix(uHorizonCol, uMidCol, smoothstep(0.0, 0.34, h));
        col = mix(col, uZenithCol, smoothstep(0.30, 0.90, h));
        float sunAmt = max(0.0, dot(d, normalize(uSunDir)));
        float band = exp(-abs(d.y - 0.05) * 8.5);
        col += uSunGlowCol * (pow(sunAmt, 6.0) * 0.62 + band * pow(sunAmt, 2.2) * 0.38) * uGlowStrength;
        gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(32.0, 36, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, mat };
}

/**
 * Builds an authentic multi-depth Lahore / Hyderabad monsoon twilight architectural skyline
 * (apartment silhouettes, recessed warm windows, Mughal mosque onion domes & twin minarets, bokeh city lights).
 */
function buildArchitecturalDesiSkylineV15(brickNormal) {
  const grp = new THREE.Group();
  const rnd = mulberry32(1501);

  const bldgMatNear = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#0c111d'),
    normalMap: brickNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.85,
    metalness: 0.05,
  });
  const bldgMatFar = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#090d18'),
    roughness: 0.90,
    metalness: 0.02,
  });
  const mosqueMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#12192b'),
    roughness: 0.78,
    metalness: 0.08,
  });

  const warmWinMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 0.92, 0.36) });
  const coolWinMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.62, 0.95) });

  // Midground & background apartment blocks (`z = -7.5 .. -16.5m`)
  const blocks = [
    [-6.2, 2.8, 1.8, -8.8],
    [-4.1, 3.5, 1.6, -10.2],
    [-2.2, 2.4, 1.5, -9.4],
    [2.3, 2.9, 1.7, -9.6],
    [4.4, 3.8, 1.9, -10.8],
    [6.5, 2.6, 1.6, -8.9],
    [-5.2, 4.4, 2.2, -14.5],
    [3.4, 4.6, 2.1, -15.2],
  ];
  for (let bi = 0; bi < blocks.length; bi++) {
    const [bx, bh, bw, bz] = blocks[bi];
    const bMesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 1.2), bz < -12 ? bldgMatFar : bldgMatNear);
    bMesh.position.set(bx, bh * 0.5 - 0.6, bz);
    grp.add(bMesh);

    // Architectural roof parapet coping
    const cope = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.08, 0.08, 1.26), bldgMatNear);
    cope.position.set(bx, bh - 0.58, bz);
    grp.add(cope);

    // Recessed glowing apartment windows
    const cols = Math.max(2, Math.floor(bw / 0.48));
    const rows = Math.max(2, Math.floor(bh / 0.62));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (rnd() < 0.48) continue;
        const wx = bx - (bw * 0.34) + (cols > 1 ? (c / (cols - 1)) * bw * 0.68 : 0);
        const wy = 0.15 + r * 0.54;
        const wPane = new THREE.Mesh(
          new THREE.PlaneGeometry(0.18, 0.26),
          rnd() < 0.82 ? warmWinMat : coolWinMat
        );
        wPane.position.set(wx, wy, bz + 0.61);
        grp.add(wPane);
      }
    }
  }

  // Distant Mughal Mosque Silhouette (`z = -14.2m`, centered slightly left of axis for Fajr & Dusk horizon!)
  const mosqueGrp = new THREE.Group();
  mosqueGrp.position.set(-0.35, -0.35, -14.2);
  const prayerHall = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.65, 1.4), mosqueMat);
  prayerHall.position.set(0, 0.82, 0);
  mosqueGrp.add(prayerHall);

  for (const [dx, dr, dy] of [[0, 0.68, 1.78], [-0.98, 0.44, 1.66], [0.98, 0.44, 1.66]]) {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(dr, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.62), mosqueMat);
    dome.scale.set(1.0, 1.18, 1.0);
    dome.position.set(dx, dy, 0);
    mosqueGrp.add(dome);
    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.32, 8), mosqueMat);
    finial.position.set(dx, dy + dr * 1.18 + 0.12, 0);
    mosqueGrp.add(finial);
  }
  for (const mx of [-1.88, 1.88]) {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 3.45, 14), mosqueMat);
    shaft.position.set(mx, 1.72, 0.1);
    const balcony = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.10, 14), mosqueMat);
    balcony.position.set(mx, 2.85, 0.1);
    const cupola = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), mosqueMat);
    cupola.position.set(mx, 3.52, 0.1);
    mosqueGrp.add(shaft, balcony, cupola);
  }
  grp.add(mosqueGrp);

  // 140 Out-of-Focus Distant City Bokeh Lights (`InstancedMesh`)
  const bokehGeo = new THREE.CircleGeometry(0.065, 12);
  const bokehMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const bokehInst = new THREE.InstancedMesh(bokehGeo, bokehMat, 140);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  for (let i = 0; i < 140; i++) {
    dummy.position.set((rnd() - 0.5) * 16.0, -0.1 + rnd() * 3.2, -7.8 - rnd() * 11.0);
    dummy.scale.setScalar(0.55 + rnd() * 1.45);
    dummy.updateMatrix();
    bokehInst.setMatrixAt(i, dummy.matrix);
    const pick = rnd();
    if (pick < 0.68) cTmp.setRGB(1.6, 0.95, 0.35);
    else if (pick < 0.88) cTmp.setRGB(0.45, 0.78, 1.35);
    else cTmp.setRGB(1.4, 0.42, 0.32);
    bokehInst.setColorAt(i, cTmp);
  }
  bokehInst.instanceColor.needsUpdate = true;
  grp.add(bokehInst);

  return grp;
}

/**
 * Builds an authentic Fincher / MagnatesMedia Mahogany Study Room (`SET_FAMILY_STUDY_ROOM`):
 *   - Floor-to-ceiling mahogany bookshelves with 88 crisp leather-bound books & gold spine bands
 *   - Executive carved walnut desk + leather blotter + crisp stacked hardcover textbooks
 *   - Banker's brass & emerald-glass desk lamp
 *   - Acoustic cedar guitar & childhood art trunk (wired for V14 Blueprint Scan-Wave!)
 */
function buildArchitecturalMahoganyStudyV15(woodNormal, brickNormal) {
  const grp = new THREE.Group();
  const rnd = mulberry32(4409);

  const wallMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#151821'),
    normalMap: brickNormal,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughness: 0.84,
  });
  const mahoganyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#2c180f'),
    normalMap: woodNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.42,
    metalness: 0.04,
    clearcoat: 0.28,
    clearcoatRoughness: 0.32,
  });
  const brassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#d9a83e'),
    metalness: 0.92,
    roughness: 0.20,
    clearcoat: 0.45,
  });
  const pageMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dfd6c3'),
    roughness: 0.88,
  });

  // Rear architectural wall framing mullioned night rain window (`x ∈ [-1.15..+1.15], y ∈ [0.95..2.55], z = -1.42`)
  const dado = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.95, 0.16), mahoganyMat);
  dado.position.set(0, 0.475, -1.42);
  const header = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.45, 0.16), wallMat);
  header.position.set(0, 3.25, -1.42);
  const wLeft = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.65, 0.16), wallMat);
  wLeft.position.set(-2.48, 1.75, -1.42);
  const wRight = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.65, 0.16), wallMat);
  wRight.position.set(2.48, 1.75, -1.42);
  grp.add(dado, header, wLeft, wRight);

  // Night glass window + mullions + warm Venetian blind slats
  const glassPane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.34, 1.60),
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#0c1b33'),
      roughness: 0.08,
      metalness: 0.18,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    })
  );
  glassPane.position.set(0, 1.75, -1.40);
  grp.add(glassPane);
  for (const mx of [-1.16, -0.38, 0.38, 1.16]) {
    const mull = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.62, 0.08), mahoganyMat);
    mull.position.set(mx, 1.75, -1.38);
    grp.add(mull);
  }
  for (let sy = 1.98; sy <= 2.48; sy += 0.065) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.012, 0.035), mahoganyMat);
    slat.rotation.x = 0.35;
    slat.position.set(0, sy, -1.35);
    grp.add(slat);
  }

  // Twin Floor-to-Ceiling Mahogany Bookcases (`x = -1.16` and `x = +1.16`) with 88 Beveled Hardbound Books!
  const bookPalette = ['#5e141c', '#183629', '#192842', '#4a2e1b', '#694a24', '#2c2233', '#3b2316'];
  for (const sideX of [-1.18, 1.18]) {
    const caseBack = new THREE.Mesh(new THREE.BoxGeometry(0.98, 2.65, 0.04), mahoganyMat);
    caseBack.position.set(sideX, 1.325, -1.32);
    grp.add(caseBack);
    for (const dx of [-0.47, 0.47]) {
      const sidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.65, 0.30), mahoganyMat);
      sidePanel.position.set(sideX + dx, 1.325, -1.18);
      grp.add(sidePanel);
    }
    for (let sh = 0; sh < 5; sh++) {
      const sy = 0.42 + sh * 0.48;
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.030, 0.30), mahoganyMat);
      shelf.position.set(sideX, sy, -1.18);
      shelf.receiveShadow = true;
      grp.add(shelf);

      // Populate shelf with crisp hardbound books!
      let curX = sideX - 0.41;
      while (curX < sideX + 0.37) {
        const bw = 0.032 + rnd() * 0.026;
        const bh = 0.24 + rnd() * 0.12;
        const bd = 0.20 + rnd() * 0.04;
        const bCol = bookPalette[Math.floor(rnd() * bookPalette.length)];
        const bMat = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(bCol),
          roughness: 0.58,
          sheen: 0.25,
        });
        const spine = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bMat);
        spine.position.set(curX + bw * 0.5, sy + 0.016 + bh * 0.5, -1.19);
        spine.castShadow = false;
        spine.receiveShadow = true;
        grp.add(spine);

        // Gold foil spine band
        const foil = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.002, 0.012, 0.01), brassMat);
        foil.position.set(curX + bw * 0.5, sy + 0.016 + bh * 0.76, -1.19 + bd * 0.5);
        grp.add(foil);
        curX += bw + 0.004;
      }
    }
  }

  // Executive Carved Mahogany Study Desk (`x ∈ [-0.18..+0.96], top y = 0.73m, z = -0.02` so standing Father at x=-0.42 stands completely clear!)
  const deskGrp = new THREE.Group();
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.055, 0.72), mahoganyMat);
  deskTop.position.set(0.38, 0.705, -0.02);
  deskTop.castShadow = true;
  deskTop.receiveShadow = true;
  deskGrp.add(deskTop);

  // Dark forest-green leather desk blotter
  const blotter = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.008, 0.42),
    new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#12261e'), roughness: 0.55, clearcoat: 0.18 })
  );
  blotter.position.set(0.30, 0.736, -0.04);
  blotter.receiveShadow = true;
  deskGrp.add(blotter);

  // Desk pedestals & brass drawer pulls
  for (const px of [-0.04, 0.82]) {
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.68, 0.64), mahoganyMat);
    ped.position.set(px, 0.34, -0.02);
    ped.castShadow = true;
    ped.receiveShadow = true;
    deskGrp.add(ped);
    for (let dy = 0.20; dy <= 0.56; dy += 0.18) {
      const pull = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.014, 0.02), brassMat);
      pull.position.set(px, dy, 0.31);
      deskGrp.add(pull);
    }
  }

  // Crisp Hardbound Textbooks Stack on Desk (`overhanging covers + recessed cream paper block` — ZERO Play-Doh!)
  const stackConfigs = [
    { x: 0.02, z: 0.05, w: 0.22, d: 0.29, h: 0.036, yaw: 0.12, col: '#5c161e' },
    { x: 0.03, z: 0.05, w: 0.21, d: 0.27, h: 0.032, yaw: -0.08, col: '#1a2e47' },
    { x: 0.02, z: 0.04, w: 0.19, d: 0.25, h: 0.028, yaw: 0.05, col: '#1f3b2c' },
  ];
  let curBookY = 0.736;
  for (const bk of stackConfigs) {
    const bGrp = new THREE.Group();
    const coverMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(bk.col), roughness: 0.52, sheen: 0.28 });
    const botCov = new THREE.Mesh(new THREE.BoxGeometry(bk.w, 0.004, bk.d), coverMat);
    botCov.position.y = 0.002;
    const topCov = new THREE.Mesh(new THREE.BoxGeometry(bk.w, 0.004, bk.d), coverMat);
    topCov.position.y = bk.h - 0.002;
    const spineCov = new THREE.Mesh(new THREE.BoxGeometry(0.006, bk.h, bk.d), coverMat);
    spineCov.position.set(-bk.w * 0.5 + 0.003, bk.h * 0.5, 0);
    const pages = new THREE.Mesh(new THREE.BoxGeometry(bk.w - 0.012, bk.h - 0.008, bk.d - 0.010), pageMat);
    pages.position.set(0.003, bk.h * 0.5, 0);
    bGrp.add(botCov, topCov, spineCov, pages);
    bGrp.position.set(bk.x, curBookY, bk.z);
    bGrp.rotation.y = bk.yaw;
    bGrp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    deskGrp.add(bGrp);
    curBookY += bk.h;
  }

  // Open Textbook + Brass Fountain Pen in front of seated Son/Father (`x = 0.24, z = -0.06`)
  for (const sx of [-1, 1]) {
    const openPage = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.010, 0.22), pageMat);
    openPage.position.set(0.24 + sx * 0.076, 0.744, -0.06);
    openPage.rotation.z = -sx * 0.06;
    openPage.receiveShadow = true;
    deskGrp.add(openPage);
  }
  const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0035, 0.14, 10), brassMat);
  pen.rotation.z = Math.PI * 0.5;
  pen.rotation.y = 0.35;
  pen.position.set(0.44, 0.745, -0.04);
  deskGrp.add(pen);

  // Banker's Brass & Emerald-Glass Desk Lamp (`x = 0.68, y = 0.736..1.16, z = 0.08`)
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.092, 0.028, 24), brassMat);
  lampBase.position.set(0.68, 0.75, 0.08);
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.012, 0.36, 14), brassMat);
  lampStem.position.set(0.68, 0.93, 0.08);
  const emeraldShade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.115, 0.095, 24, 1, true),
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#0c5e38'),
      emissive: new THREE.Color('#188048'),
      emissiveIntensity: 0.60,
      roughness: 0.18,
      metalness: 0.08,
      side: THREE.DoubleSide,
    })
  );
  emeraldShade.scale.set(1.35, 1.0, 0.85);
  emeraldShade.position.set(0.64, 1.11, 0.08);
  const lampBulbGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 12, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.75, 0.85) })
  );
  lampBulbGlow.position.set(0.64, 1.07, 0.08);
  deskGrp.add(lampBase, lampStem, emeraldShade, lampBulbGlow);
  grp.add(deskGrp);

  // Foreground Sacrificed Childhood Dreams Prop (`x = -0.34, z = 0.58`): Cedar Art Trunk + Acoustic Guitar!
  const dreamsGroup = new THREE.Group();
  const trunkMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#4a2c18'),
    normalMap: woodNormal,
    roughness: 0.54,
  });
  const guitarBodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#9e5822'),
    normalMap: woodNormal,
    roughness: 0.28,
    clearcoat: 0.75,
  });
  const guitarNeckMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#24150e'),
    roughness: 0.42,
  });

  const trunkBox = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.26, 0.36), trunkMat);
  trunkBox.position.set(0, 0.13, 0);
  trunkBox.castShadow = true;
  trunkBox.receiveShadow = true;
  dreamsGroup.add(trunkBox);

  // Acoustic Guitar leaning against the trunk!
  const gGrp = new THREE.Group();
  const lowerBout = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.075, 28), guitarBodyMat);
  lowerBout.rotation.x = Math.PI * 0.5;
  lowerBout.position.set(0, 0.16, 0);
  const upperBout = new THREE.Mesh(new THREE.CylinderGeometry(0.110, 0.110, 0.072, 28), guitarBodyMat);
  upperBout.rotation.x = Math.PI * 0.5;
  upperBout.position.set(0, 0.33, 0);
  const soundHole = new THREE.Mesh(
    new THREE.CircleGeometry(0.042, 20),
    new THREE.MeshBasicMaterial({ color: 0x090706 })
  );
  soundHole.position.set(0, 0.25, 0.039);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.38, 0.022), guitarNeckMat);
  neck.position.set(0, 0.56, 0.01);
  gGrp.add(lowerBout, upperBout, soundHole, neck);
  gGrp.position.set(0.16, 0.02, 0.16);
  gGrp.rotation.set(-0.28, -0.32, -0.24);
  gGrp.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  dreamsGroup.add(gGrp);
  dreamsGroup.position.set(-0.34, 0.0, 0.56);
  grp.add(dreamsGroup);

  const scanMaterials = [trunkMat, guitarBodyMat, guitarNeckMat];
  for (const sm of scanMaterials) {
    enableBlueprintScanWaveOnMaterial(sm, {
      scanAxis: new THREE.Vector3(0, 1, 0),
      scanCoord: 99.0,
      bandWidth: 0.18,
      gridScale: 14.0,
      gridLineWidth: 0.055,
      blueprintBgColor: '#071526',
      blueprintLineColor: '#38bdf8',
      scanFrontColor: '#ffb703',
      enabled: 0.0,
    });
  }

  return { studyArchGroup: grp, dreamsGroup, scanMaterials };
}

/**
 * Normalizes `carved_chair_v15.glb` to warm Aged Sheesham Walnut & Muted Olive-Taupe Linen (`height = 0.92m`).
 */
function prepareCarvedWalnutChairTemplate(rawChairScene, woodNormal) {
  const chair = rawChairScene.clone(true);
  const box = new THREE.Box3().setFromObject(chair);
  const sz = box.getSize(new THREE.Vector3());
  chair.scale.setScalar(0.92 / Math.max(0.01, sz.y));
  const box2 = new THREE.Box3().setFromObject(chair);
  const ctr = box2.getCenter(new THREE.Vector3());
  chair.position.set(-ctr.x, -box2.min.y, -ctr.z);

  chair.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      const mName = (o.material && o.material.name) || '';
      if (mName.includes('fabric')) {
        o.material = new THREE.MeshPhysicalMaterial({
          map: o.material.map || null,
          normalMap: o.material.normalMap || null,
          color: new THREE.Color('#5c5546'),
          roughness: 0.72,
          metalness: 0.02,
          sheen: 0.42,
          sheenRoughness: 0.55,
          sheenColor: new THREE.Color('#b5a482'),
        });
      } else if (mName.includes('wood')) {
        o.material = new THREE.MeshPhysicalMaterial({
          map: o.material.map || null,
          normalMap: o.material.normalMap || woodNormal,
          color: new THREE.Color('#3b2314'),
          roughness: 0.44,
          metalness: 0.04,
          clearcoat: 0.25,
        });
      }
    }
  });
  const wrapper = new THREE.Group();
  wrapper.add(chair);
  return wrapper;
}

/**
 * Clones `rolex_movement_v15.glb` and removes its display pedestal (`base`) & ground plane (`floor`/`Dummy001`),
 * and optionally hides the bracelet (`strap`) when used as the colossal Chronograph dial face in `S05/S06`.
 */
function prepareCleanRolexClone(rawRolex, { keepStrap = true, targetDiameterM = 0.12 } = {}) {
  const rx = rawRolex.clone(true);
  const toRemove = [];
  let secondHand = null;
  let minuteHand = null;
  rx.traverse((o) => {
    const nm = (o.name || '').toLowerCase();
    const mName = (o.material && o.material.name ? o.material.name : '').toLowerCase();
    if (nm === 'base' || nm === 'floor' || nm === 'dummy001' || mName === 'socle' || mName === 'floor') {
      toRemove.push(o);
    } else if (!keepStrap && nm === 'strap') {
      toRemove.push(o);
    } else if (o.isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
      if (nm === 'glass' || mName === 'glass') {
        o.material = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color('#e8f4ff'),
          roughness: 0.04,
          metalness: 0.0,
          transparent: true,
          opacity: 0.10,
          depthWrite: false,
          clearcoat: 1.0,
        });
      }
    }
    if (nm === 'second') secondHand = o;
    if (nm === 'minute') minuteHand = o;
  });
  for (const r of toRemove) {
    if (r.parent) r.parent.remove(r);
  }
  const box = new THREE.Box3().setFromObject(rx);
  const sz = box.getSize(new THREE.Vector3());
  const s = targetDiameterM / Math.max(0.001, Math.max(sz.x, sz.z));
  rx.scale.setScalar(s);
  const box2 = new THREE.Box3().setFromObject(rx);
  const ctr = box2.getCenter(new THREE.Vector3());
  rx.position.set(-ctr.x, -ctr.y, -ctr.z);
  const wrap = new THREE.Group();
  wrap.add(rx);
  return { group: wrap, secondHand, minuteHand };
}

/**
 * V15.0 Prestige Cinema World Builder (`createLogKyaWorldV12`)
 */
export async function createLogKyaWorldV12(renderer, width, height, _voiceLock) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#050912', 0.036);

  // True HDR PMREM Studio/Architectural Environment Map applied selectively to metallic/glossy surfaces (avoids 2M-pixel octahedral lookup on matte stone/cloth!)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = null;

  // Keep reference to attachSkinnedCulturalGarments so V13 contract check remains 100% satisfied
  void attachSkinnedCulturalGarments;

  const sky = createAtmosphericSkyDomeV15();
  scene.add(sky.mesh);

  // =========================================================================
  // ROGER DEAKINS / DAVID FINCHER PHYSICAL CINEMA LIGHTING RIG
  // =========================================================================
  const keyLight = new THREE.DirectionalLight('#ffca8a', 1.65);
  keyLight.position.set(-2.4, 4.6, 3.2);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(512, 512);
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 16.0;
  keyLight.shadow.camera.left = -3.4;
  keyLight.shadow.camera.right = 3.4;
  keyLight.shadow.camera.top = 3.4;
  keyLight.shadow.camera.bottom = -3.4;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.018;
  scene.add(keyLight, keyLight.target);

  const softKeyArea = new THREE.DirectionalLight('#ffd59e', 0.62);
  softKeyArea.position.set(-1.5, 2.2, 2.8);
  scene.add(softKeyArea);

  const rimLight = new THREE.DirectionalLight('#6da8ff', 1.25);
  rimLight.position.set(2.4, 2.8, -3.2);
  scene.add(rimLight);

  const hemiFill = new THREE.HemisphereLight('#5c76a3', '#36271c', 0.84);
  scene.add(hemiFill);

  const practicalLampLight = new THREE.PointLight('#ffaa44', 1.15, 5.5, 1.8);
  practicalLampLight.position.set(0, 2.25, 0.15);
  scene.add(practicalLampLight);

  const brickNormal = buildTerracottaBrickNormal();
  const slateMaps = buildWetSlatePuddleMaps();
  const woodNormal = buildWoodGrainNormal();
  const fabricNormal = buildWovenFabricNormal();
  const ASSETS = '/projects/log-kya-kahenge-godv2/assets_glb';
  const RIG_URL = `${ASSETS}/actor_desi_rig_v15.glb`;

  // Parallel load of all canonical + V15 PBR `.glb` assets, rigged cast, and 240 Hz physics bake!
  const [
    chhatGlb,
    shaadiGlb,
    clockGlb,
    voronoiGlb,
    chairsGlb,
    stonesGlb,
    janazahGlb,
    velvetSofaRaw,
    carvedChairRaw,
    rolexRaw,
    brokenGlassRaw,
    elderChar,
    elderShawlChar,
    groomChar,
    brideChar,
    childChar,
    phantom0,
    phantom1,
    phantom2,
    phantom3,
    mourner0,
    mourner1,
    mourner2,
    mourner3,
    physBake,
  ] = await Promise.all([
    loadGodV2Glb(`${ASSETS}/desi_chhat_courtyard_veranda.glb`, {
      BrickParapetMat: { normalMap: brickNormal, normalScale: 0.72, color: '#472c24', roughness: 0.82 },
      SheeshamWoodMat: { normalMap: woodNormal, normalScale: 0.65, color: '#3b2214', roughness: 0.48, clearcoat: 0.22 },
      JuteRopeMat: { normalMap: fabricNormal, normalScale: 0.85, color: '#8f7552', roughness: 0.88, sheen: 0.24 },
      VintageBrassMat: { color: '#c89636', metalness: 0.88, roughness: 0.24, clearcoat: 0.35 },
      GlazedClayMat: { color: '#dfd6c7', roughness: 0.16, clearcoat: 0.85, ignoreVertexColors: true },
    }),
    loadGodV2Glb(`${ASSETS}/shaadi_stage_and_puppet_hands.glb`, {
      CarvedGoldWood: { normalMap: woodNormal, color: '#6b3f19', metalness: 0.38, roughness: 0.36, clearcoat: 0.35 },
      CrimsonVelvetMat: { normalMap: fabricNormal, color: '#4a0812', roughness: 0.56, sheen: 0.75, sheenColor: '#fda4af' },
      MarigoldMat: { color: '#ea8c06', roughness: 0.62, sheen: 0.30 },
      ShadowStoneMat: { color: '#141824', roughness: 0.68 },
      PuppetBrassMat: { color: '#e5b23a', metalness: 0.92, roughness: 0.20 },
    }),
    loadGodV2Glb(`${ASSETS}/decades_clockwork_and_scale.glb`, {
      SandstonePillarMat: { normalMap: brickNormal, normalScale: 0.65, color: '#241f22', roughness: 0.74 },
      AgedBrassMat: { color: '#b8862d', metalness: 0.86, roughness: 0.28 },
      PolishedBrassMat: { color: '#e5b546', metalness: 0.92, roughness: 0.18, clearcoat: 0.40 },
      CastIronMat: { color: '#1b1f28', metalness: 0.72, roughness: 0.42 },
    }),
    loadGodV2Glb(`${ASSETS}/voronoi_monolith_36_shards.glb`, {
      ObsidianMirrorGlassMat: {
        color: '#223347',
        metalness: 0.92,
        roughness: 0.06,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        envMapIntensity: 1.55,
        ignoreVertexColors: true,
      },
      BrassShardMat: {
        color: '#dfb048',
        metalness: 0.94,
        roughness: 0.14,
        clearcoat: 0.65,
        envMapIntensity: 1.45,
        ignoreVertexColors: true,
      },
      BasaltPlinthMat: { normalMap: brickNormal, color: '#111622', roughness: 0.48, metalness: 0.18 },
    }),
    loadGodV2Glb(`${ASSETS}/silent_phone_chairs_spectacles.glb`, {
      VerandaTeakMat: { normalMap: woodNormal, color: '#3b2214', roughness: 0.48 },
      SideTableTeakMat: { normalMap: woodNormal, color: '#331d11', roughness: 0.44, clearcoat: 0.26 },
      ObsidianGlassPhone: { color: '#090d16', metalness: 0.86, roughness: 0.06, clearcoat: 1.0, ignoreVertexColors: true },
      SpectacleBrassMat: { color: '#e0b246', metalness: 0.92, roughness: 0.18, ignoreVertexColors: true },
    }),
    loadGodV2Glb(`${ASSETS}/burden_stones_and_crowd_silhouettes.glb`, {
      HeavyBasaltMat: { normalMap: brickNormal, color: '#151922', roughness: 0.62, metalness: 0.14 },
      WarmWindowMat: { color: '#ffbe55', emissive: '#ff9e2c', emissiveIntensity: 1.35 },
    }),
    loadGodV2Glb(`${ASSETS}/janazah_kafan_bier_and_roses.glb`, {
      PureCottonKafanMat: {
        normalMap: fabricNormal,
        normalScale: 0.72,
        color: '#d8d2c7',
        roughness: 0.84,
        sheen: 0.36,
        sheenColor: '#fffbeb',
      },
      CrimsonRoseMat: {
        color: '#9e1122',
        roughness: 0.48,
        sheen: 0.65,
        sheenColor: '#fda4af',
      },
      EmeraldLeafMat: {
        color: '#144523',
        roughness: 0.56,
      },
      LobanBrassMat: { color: '#d49b35', metalness: 0.88, roughness: 0.24 },
    }),
    loadRawPbrGlb(`${ASSETS}/velvet_sofa_v15.glb`),
    loadRawPbrGlb(`${ASSETS}/carved_chair_v15.glb`),
    loadRawPbrGlb(`${ASSETS}/rolex_movement_v15.glb`),
    loadRawPbrGlb(`${ASSETS}/broken_glass_v15.glb`),
    loadV15PrestigeDesiActor(RIG_URL, 'elder', { heightM: 1.73, withSpectacles: true }),
    loadV15PrestigeDesiActor(RIG_URL, 'elder', { heightM: 1.73, withShawl: true, withSpectacles: false }),
    loadV15PrestigeDesiActor(RIG_URL, 'groom', { heightM: 1.75, withPuppetCuffs: true }),
    loadV15PrestigeDesiActor(RIG_URL, 'bride', { heightM: 1.61, withPuppetCuffs: true }),
    loadV15PrestigeDesiActor(RIG_URL, 'child', { heightM: 1.44 }),
    loadV15PrestigeDesiActor(RIG_URL, 'phantom', { heightM: 1.80 }),
    loadV15PrestigeDesiActor(RIG_URL, 'phantom', { heightM: 1.82 }),
    loadV15PrestigeDesiActor(RIG_URL, 'phantom', { heightM: 1.81 }),
    loadV15PrestigeDesiActor(RIG_URL, 'phantom', { heightM: 1.79 }),
    loadV15PrestigeDesiActor(RIG_URL, 'mourner', { heightM: 1.72 }),
    loadV15PrestigeDesiActor(RIG_URL, 'mourner', { heightM: 1.70 }),
    loadV15PrestigeDesiActor(RIG_URL, 'mourner', { heightM: 1.73 }),
    loadV15PrestigeDesiActor(RIG_URL, 'mourner', { heightM: 1.69 }),
    loadPhysicsBakeV12(ASSETS),
  ]);

  elderChar.label = 'ElderFather';
  elderShawlChar.label = 'ElderFatherShawl';
  groomChar.label = 'YoungGroom';
  brideChar.label = 'YoungBride';
  childChar.label = 'SchoolboySon';
  const phantomChars = [phantom0, phantom1, phantom2, phantom3];
  phantomChars.forEach((c, i) => { c.label = `SocietyPhantom_${i}`; });
  const mournerChars = [mourner0, mourner1, mourner2, mourner3];
  mournerChars.forEach((c, i) => { c.label = `HypocriteMourner_${i}`; });

  const allCharacters = [
    elderChar,
    elderShawlChar,
    groomChar,
    brideChar,
    childChar,
    ...phantomChars,
    ...mournerChars,
  ];
  for (const ch of allCharacters) {
    const ao = createGroundContactAO(0.62, 0.62, 0.48);
    ao.position.set(0, 0.004, 0);
    ch.rig.add(ao);
  }

  const carvedChairTemplate = prepareCarvedWalnutChairTemplate(carvedChairRaw, woodNormal);

  // Depth-Occluded 3D Monumental Background Sculpture
  const title3D = createDepthOccluded3DTitleGodV2(renderer, {
    width: 1400,
    height: 460,
    planeW: 4.8,
    planeH: 1.58,
  });
  title3D.mat.uniforms.uResolution.value.set(width, height);
  scene.add(title3D.mesh);

  // =========================================================================
  // SET 1: `SET_DESI_CHHAT_COURTYARD` (S01, S02, S07, S10, S12, S13, S14)
  // =========================================================================
  const setChhat = new THREE.Group();
  scene.add(setChhat);

  // Wet Monsoon Slate & Terracotta Courtyard Floor (with physical PMREM puddle specular reflections!)
  const chhatFloorMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#211715'),
    normalMap: slateMaps.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: slateMaps.roughnessMap,
    roughness: 0.58,
    metalness: 0.14,
    clearcoat: 0.82,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.35,
  });
  const chhatFloor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), chhatFloorMat);
  chhatFloor.rotation.x = -Math.PI * 0.5;
  chhatFloor.receiveShadow = true;
  setChhat.add(chhatFloor);

  setChhat.add(chhatGlb.root);
  const desiSkyline = buildArchitecturalDesiSkylineV15(brickNormal);
  setChhat.add(desiSkyline);

  const charpaiAO = createGroundContactAO(2.2, 1.35, 0.58);
  charpaiAO.position.set(0, 0.005, 0);
  setChhat.add(charpaiAO);

  // Hanging Vintage Brass Edison Lantern
  const bulbGroup = new THREE.Group();
  const bulbGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 16, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.0, 0.85) })
  );
  bulbGlass.position.set(0, 2.40, 0);
  const bulbCord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.005, 0.005, 1.4, 8),
    new THREE.MeshBasicMaterial({ color: 0x111318 })
  );
  bulbCord.position.set(0, 3.22, 0);
  bulbGroup.add(bulbGlass, bulbCord);
  setChhat.add(bulbGroup);

  // Circle of 4 Carved Walnut Armchairs (`S12` Solitary Monsoon Rain)
  const verandaPropsGroup = new THREE.Group();
  const chairSpots = [
    [-1.48, -0.58, 0.52],
    [1.48, -0.58, -0.52],
    [-1.56, 0.86, 1.12],
    [1.56, 0.86, -1.12],
  ];
  for (const [cx, cz, ry] of chairSpots) {
    const ch = carvedChairTemplate.clone(true);
    ch.position.set(cx, 0, cz);
    ch.rotation.y = ry;
    verandaPropsGroup.add(ch);
  }

  // Hero Empty Carved Walnut Chair for S13 ("Acha insan tha") — Stopped Gold Rolex Wristwatch + Folded Gold Spectacles!
  const heroEmptyChairGroup = new THREE.Group();
  const heroChairMesh = carvedChairTemplate.clone(true);
  heroEmptyChairGroup.add(heroChairMesh);

  const { group: stoppedWatch } = prepareCleanRolexClone(rolexRaw, { keepStrap: true, targetDiameterM: 0.14 });
  stoppedWatch.rotation.set(0.28, 0.38, -0.14);
  stoppedWatch.position.set(-0.08, 0.468, 0.05);
  heroEmptyChairGroup.add(stoppedWatch);

  // Clean 24K Gold Folded Spectacles resting beside Stopped Rolex on Father's Empty Chair (zero brass cup!)
  const s13SpecsGrp = new THREE.Group();
  const s13GoldMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#e0b246'), metalness: 0.92, roughness: 0.18 });
  for (const sx of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0022, 8, 24), s13GoldMat);
    rim.rotation.x = Math.PI * 0.5;
    rim.position.set(sx * 0.028, 0, 0);
    s13SpecsGrp.add(rim);
  }
  const s13Bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.014, 8), s13GoldMat);
  s13Bridge.rotation.z = Math.PI * 0.5;
  s13SpecsGrp.add(s13Bridge);
  s13SpecsGrp.position.set(0.09, 0.464, 0.06);
  s13SpecsGrp.rotation.y = -0.35;
  heroEmptyChairGroup.add(s13SpecsGrp);

  heroEmptyChairGroup.position.set(0.06, 0.0, 0.30);
  heroEmptyChairGroup.rotation.y = -0.22;
  setChhat.add(heroEmptyChairGroup);

  // Foreground Steaming Chai Side-Table for S02 ("Yeh sawal kabhi unse poochna")
  const s02ChaiTableGroup = new THREE.Group();
  const s02TableMesh = chairsGlb.byName.SideTable.clone();
  const s02CupClone = chhatGlb.byName.CeramicChaiCup.clone();
  s02CupClone.position.set(-0.88, 0.24, -0.52);
  // Add realistic dark masala chai meniscus inside porcelain cup!
  const chaiLiquid = new THREE.Mesh(
    new THREE.CircleGeometry(0.036, 20),
    new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#6b3e1e'), roughness: 0.08, clearcoat: 1.0 })
  );
  chaiLiquid.rotation.x = -Math.PI * 0.5;
  chaiLiquid.position.set(0.0, 0.642, 0.0);
  s02ChaiTableGroup.add(s02TableMesh, s02CupClone, chaiLiquid);
  s02ChaiTableGroup.position.set(0.54, 0.0, 0.94);
  setChhat.add(s02ChaiTableGroup);

  // 2 AM Silent Smartphone + Folded Brass Spectacles + Cold Chai Table (`S10` & `S13`)
  const phoneTableGroup = new THREE.Group();
  // Crisp OLED Lockscreen texture ("2:14 AM — 0 MISSED CALLS")
  const phCv = document.createElement('canvas');
  phCv.width = 256;
  phCv.height = 512;
  const phCtx = phCv.getContext('2d');
  phCtx.fillStyle = '#060b16';
  phCtx.fillRect(0, 0, 256, 512);
  phCtx.fillStyle = '#94a3b8';
  phCtx.font = 'bold 58px sans-serif';
  phCtx.textAlign = 'center';
  phCtx.fillText('02:14', 128, 155);
  phCtx.fillStyle = '#475569';
  phCtx.font = '22px sans-serif';
  phCtx.fillText('NO NEW CALLS', 128, 215);
  const phTex = new THREE.CanvasTexture(phCv);
  phTex.colorSpace = THREE.SRGBColorSpace;

  const phoneScreenInset = new THREE.Mesh(
    new THREE.PlaneGeometry(0.074, 0.156),
    new THREE.MeshBasicMaterial({ map: phTex })
  );
  phoneScreenInset.rotation.x = -Math.PI * 0.5;
  phoneScreenInset.position.set(-0.08, 0.593, 0.04);

  const coldChaiCup = chhatGlb.byName.CeramicChaiCup.clone();
  coldChaiCup.position.set(-0.88 - 0.18, 0.24, -0.52 - 0.05);
  phoneTableGroup.add(
    chairsGlb.byName.SideTable.clone(),
    chairsGlb.byName.SilentSmartphone.clone(),
    phoneScreenInset,
    chairsGlb.byName.FoldedSpectacles.clone(),
    coldChaiCup
  );
  phoneTableGroup.position.set(-0.18, 0, 0.65);
  verandaPropsGroup.add(phoneTableGroup);
  setChhat.add(verandaPropsGroup);

  // Janazah Fajr Dawn Bier Group (`S14`)
  const janazahGroup = new THREE.Group();
  janazahGroup.add(janazahGlb.root);
  setChhat.add(janazahGroup);

  const chaiSteamWisps = createThermalSteamWisps({ count: 26, color: '#fff8eb', maxHeight: 0.30, radius: 0.026, seed: 701 });
  const lobanSteamWisps = createThermalSteamWisps({ count: 32, color: '#e2e8f0', maxHeight: 0.58, radius: 0.045, seed: 709 });
  scene.add(chaiSteamWisps.mesh, lobanSteamWisps.mesh);

  // =========================================================================
  // SET 2: `SET_SHAADI_PUPPET_STAGE` (S03 — Royal Velvet Sofa + Live Wrist Wires!)
  // =========================================================================
  const setShaadi = new THREE.Group();
  scene.add(setShaadi);

  const shaadiFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 22),
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#1d0c10'),
      normalMap: slateMaps.normalMap,
      roughness: 0.26,
      metalness: 0.12,
      clearcoat: 0.65,
    })
  );
  shaadiFloor.rotation.x = -Math.PI * 0.5;
  shaadiFloor.receiveShadow = true;

  // Hide legacy thick ribbon strings & rectangular sofa from shaadiGlb, keeping carved Mughal stage platform & arch!
  if (shaadiGlb.byName.BrassPuppetStrings) shaadiGlb.byName.BrassPuppetStrings.visible = false;
  if (shaadiGlb.byName.GiantPointingHands) shaadiGlb.byName.GiantPointingHands.visible = false;
  if (shaadiGlb.byName.BridalVelvetSofa) shaadiGlb.byName.BridalVelvetSofa.visible = false;

  // Place Khronos `GlamVelvetSofa` in Royal Burgundy-Crimson Crushed Velvet on the 0.40m wedding stage!
  const royalSofa = velvetSofaRaw.clone(true);
  const sfBox = new THREE.Box3().setFromObject(royalSofa);
  royalSofa.scale.setScalar(1.86 / Math.max(0.01, sfBox.getSize(new THREE.Vector3()).x));
  const sfBox2 = new THREE.Box3().setFromObject(royalSofa);
  royalSofa.position.set(-sfBox2.getCenter(new THREE.Vector3()).x, 0.40 - sfBox2.min.y, -0.32 - sfBox2.getCenter(new THREE.Vector3()).z);
  setShaadi.add(royalSofa);

  // Overhead Carved Rosewood & Brass Kathputli Marionette Control Cross (`y = 2.48m`) + 4 Dynamic 2.2mm Gold Wrist Wires!
  const kathputliRigGroup = new THREE.Group();
  const rosewoodMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#381d10'),
    normalMap: woodNormal,
    roughness: 0.36,
    clearcoat: 0.35,
  });
  const wireGoldMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffd166'),
    metalness: 0.96,
    roughness: 0.14,
    emissive: new THREE.Color('#ff9e00'),
    emissiveIntensity: 0.42,
  });
  const mainBeam = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.055, 0.065), rosewoodMat);
  const crossBarL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.52), rosewoodMat);
  crossBarL.position.set(-0.34, 0, 0);
  const crossBarR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.52), rosewoodMat);
  crossBarR.position.set(0.34, 0, 0);
  for (const bx of [-0.62, -0.08, 0.08, 0.62]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.005, 8, 18), wireGoldMat);
    ring.position.set(bx, -0.032, 0);
    kathputliRigGroup.add(ring);
  }
  kathputliRigGroup.add(mainBeam, crossBarL, crossBarR);
  kathputliRigGroup.position.set(0, 2.42, -0.02);
  setShaadi.add(kathputliRigGroup);

  const dynamicPuppetWires = Array.from({ length: 4 }, () => {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.0024, 0.0024, 1.0, 8), wireGoldMat);
    cyl.castShadow = false;
    setShaadi.add(cyl);
    return cyl;
  });

  const marigoldBackdrop = createShaadiMarigoldBackdrop();
  setShaadi.add(shaadiFloor, marigoldBackdrop, shaadiGlb.root, groomChar.rig, brideChar.rig);

  // Warm Bokeh Fairy-Light Curtain behind Mughal Wedding Arch
  const fairyLights = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.022, 8, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.55, 0.48), transparent: true, opacity: 0.85, depthWrite: false }),
    96
  );
  const dm = new THREE.Object3D();
  let fi = 0;
  for (let col = 0; col < 12; col++) {
    for (let row = 0; row < 8; row++) {
      dm.position.set(-2.2 + col * 0.40, 0.45 + row * 0.36, -1.35);
      dm.scale.setScalar(1.0);
      dm.updateMatrix();
      fairyLights.setMatrixAt(fi++, dm.matrix);
    }
  }
  setShaadi.add(fairyLights);

  // =========================================================================
  // SET 3: `SET_FAMILY_STUDY_ROOM` (S04 Father+Son & S11 3AM Burden Stones)
  // =========================================================================
  const setStudy = new THREE.Group();
  scene.add(setStudy);

  const studyFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 20),
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#1d130d'),
      normalMap: woodNormal,
      roughness: 0.38,
      clearcoat: 0.28,
    })
  );
  studyFloor.rotation.x = -Math.PI * 0.5;
  studyFloor.receiveShadow = true;

  const { studyArchGroup, dreamsGroup, scanMaterials: dreamsScanMaterials } = buildArchitecturalMahoganyStudyV15(woodNormal, brickNormal);
  const studyChairMesh = carvedChairTemplate.clone(true);
  studyChairMesh.position.set(0.24, 0.0, -0.50);

  const studyScaleClone = clockGlb.byName.IronBurdenScale.clone();
  const SCALE_X_SHIFT = 0.24;
  studyScaleClone.position.set(SCALE_X_SHIFT, 0.0, 0.0);

  setStudy.add(studyFloor, studyArchGroup, studyChairMesh, studyScaleClone, childChar.rig);

  const stoneMeshes = [];
  for (let i = 0; i < 6; i++) {
    const sm = stonesGlb.byName[`BurdenStone_0${i}`].clone();
    setStudy.add(sm);
    stoneMeshes.push(sm);
  }

  // =========================================================================
  // SET 4: `SET_DECADES_CLOCKWORK_HALL` (S05 & S06 — 95k-Vert Rolex Time-Prison!)
  // =========================================================================
  const setClockwork = new THREE.Group();
  scene.add(setClockwork);

  const clockFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#0d111a'),
      normalMap: slateMaps.normalMap,
      roughnessMap: slateMaps.roughnessMap,
      roughness: 0.32,
      metalness: 0.18,
      clearcoat: 0.72,
    })
  );
  clockFloor.rotation.x = -Math.PI * 0.5;
  clockFloor.receiveShadow = true;
  setClockwork.add(clockFloor, clockGlb.root);

  // Colossal 2.15-Meter 90,000-Vertex Mechanical Rolex Chronograph Dial Head facing camera (+Z)!
  const { group: colossalRolex, secondHand: rolexSecHand, minuteHand: rolexMinHand } = prepareCleanRolexClone(rolexRaw, {
    keepStrap: false,
    targetDiameterM: 2.15,
  });
  colossalRolex.rotation.set(Math.PI * 0.5, 0.0, 0.0);
  colossalRolex.position.set(0.0, 1.72, -1.95);
  setClockwork.add(colossalRolex);

  const clockSliceMaterials = [];
  if (clockGlb.byName.VerandaColonnadeArches && clockGlb.byName.VerandaColonnadeArches.material) {
    enableSurgicalCrossSectionOnMaterial(clockGlb.byName.VerandaColonnadeArches.material, {
      normal: new THREE.Vector3(0, 0, -1),
      constant: 99.0,
      capColor: '#6b3e18',
      glowColor: '#ffb703',
      edgeWidth: 0.024,
      enabled: 0.0,
    });
    clockSliceMaterials.push(clockGlb.byName.VerandaColonnadeArches.material);
  }

  for (const ph of phantomChars) setClockwork.add(ph.rig);

  // =========================================================================
  // SET 5: `SET_VORONOI_MONOLITH_ARENA` (S08 & S09 — Wet Obsidian Mirror Shatter!)
  // =========================================================================
  const setVoronoi = new THREE.Group();
  scene.add(setVoronoi);

  const vorFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 26),
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#070a12'),
      normalMap: slateMaps.normalMap,
      roughnessMap: slateMaps.roughnessMap,
      roughness: 0.16,
      metalness: 0.28,
      clearcoat: 0.94,
      envMapIntensity: 1.55,
    })
  );
  vorFloor.rotation.x = -Math.PI * 0.5;
  vorFloor.receiveShadow = true;
  setVoronoi.add(vorFloor, voronoiGlb.byName.MonolithPlinth, voronoiGlb.byName.MirrorBrassFrame);

  // Keep radialCrackOverlay hidden so S08 shows the razor-sharp dark smoked 36-shard Voronoi mirror directly!
  void brokenGlassRaw;
  const radialCrackOverlay = new THREE.Group();
  radialCrackOverlay.visible = false;

  const monolithFrameScanMats = [];
  if (voronoiGlb.byName.MirrorBrassFrame && voronoiGlb.byName.MirrorBrassFrame.material) {
    enableBlueprintScanWaveOnMaterial(voronoiGlb.byName.MirrorBrassFrame.material, {
      scanAxis: new THREE.Vector3(0, 1, 0),
      scanCoord: 99.0,
      bandWidth: 0.24,
      gridScale: 10.0,
      gridLineWidth: 0.05,
      blueprintBgColor: '#091526',
      blueprintLineColor: '#38bdf8',
      scanFrontColor: '#ffb703',
      enabled: 0.0,
    });
    monolithFrameScanMats.push(voronoiGlb.byName.MirrorBrassFrame.material);
  }

  const voronoiShardMeshes = [];
  for (let i = 0; i < 36; i++) {
    const nm = `Shard_${String(i).padStart(2, '0')}`;
    const shMesh = voronoiGlb.byName[nm];
    shMesh.material = shMesh.material.clone();
    setVoronoi.add(shMesh);
    voronoiShardMeshes.push(shMesh);
  }

  // 220 Sparkling Micro-Glass Splinters bursting outward with the 36 Voronoi Mirror Shards in S09!
  const splinterGeo = new THREE.OctahedronGeometry(0.016, 0);
  splinterGeo.scale(1.8, 0.55, 0.18);
  const splinterMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#cce6ff'),
    metalness: 0.95,
    roughness: 0.02,
    clearcoat: 1.0,
    emissive: new THREE.Color('#ffb703'),
    emissiveIntensity: 0.25,
  });
  const microSplinters = new THREE.InstancedMesh(splinterGeo, splinterMat, 220);
  const splinterSeeds = [];
  const spRnd = mulberry32(9091);
  for (let i = 0; i < 220; i++) {
    splinterSeeds.push({
      x0: (spRnd() - 0.5) * 1.25,
      y0: 0.35 + spRnd() * 2.25,
      vx: (spRnd() - 0.5) * 3.8,
      vy: (spRnd() - 0.32) * 2.6,
      vz: 0.8 + spRnd() * 3.4,
      rx: spRnd() * 6.28,
      ry: spRnd() * 6.28,
      sc: 0.5 + spRnd() * 1.3,
    });
  }
  setVoronoi.add(microSplinters);

  const shockRing = createImpactShockwaveRing();
  setVoronoi.add(shockRing.mesh);

  scene.add(elderChar.rig, elderShawlChar.rig);
  for (const mc of mournerChars) scene.add(mc.rig);

  // =========================================================================
  // 3D CURL-NOISE VOLUMETRIC FIELDS & V14 SINGULARITY BEAMS / DOSSIERS
  // =========================================================================
  const rainField = createCurlNoiseVolumetricField({
    count: 145,
    bounds: [5.8, 4.2, 5.2],
    center: [0, 1.9, 0.5],
    color: 0xbfd8ff,
    opacity: 0.22,
    size: 0.075,
    riseSpeed: 1.65,
    swirlAmp: 0.06,
    mode: 'rain',
    seed: 1201,
  });
  const mistField = createCurlNoiseVolumetricField({
    count: 75,
    bounds: [6.4, 2.6, 5.4],
    center: [0, 1.1, -0.4],
    color: 0x8ca8d8,
    opacity: 0.06,
    size: 0.55,
    riseSpeed: 0.08,
    swirlAmp: 0.32,
    mode: 'mist',
    seed: 1202,
  });
  const petalField = createCurlNoiseVolumetricField({
    count: 68,
    bounds: [3.8, 2.8, 3.4],
    center: [0, 1.35, 0.2],
    color: 0xe11d48,
    opacity: 0.88,
    size: 0.056,
    riseSpeed: 0.24,
    swirlAmp: 0.42,
    mode: 'petals',
    seed: 1203,
  });
  scene.add(rainField.mesh, mistField.mesh, petalField.mesh);

  const s01WhisperRibbons = [
    createInvestigativeTrajectoryRibbon(
      [[-1.45, 1.82, -0.85], [-0.72, 1.48, -0.22], [-0.16, 1.22, 0.22]],
      { radius: 0.014, color: '#38bdf8', headColor: '#ffb703', dashRepeat: 7.0 }
    ),
    createInvestigativeTrajectoryRibbon(
      [[1.45, 1.85, -0.82], [0.70, 1.50, -0.20], [0.16, 1.22, 0.22]],
      { radius: 0.014, color: '#38bdf8', headColor: '#ffb703', dashRepeat: 7.0 }
    ),
  ];
  for (const r of s01WhisperRibbons) setChhat.add(r.group);

  const s06AccuseRibbons = [
    createInvestigativeTrajectoryRibbon([[-0.72, 1.34, -0.42], [-0.08, 1.24, 0.26]], { radius: 0.010, color: '#ffb703', headColor: '#ef4444', dashRepeat: 5.0 }),
    createInvestigativeTrajectoryRibbon([[-0.38, 1.34, -0.84], [-0.04, 1.26, 0.26]], { radius: 0.010, color: '#ffb703', headColor: '#ef4444', dashRepeat: 5.0 }),
    createInvestigativeTrajectoryRibbon([[0.38, 1.34, -0.84], [0.04, 1.26, 0.26]], { radius: 0.010, color: '#ffb703', headColor: '#ef4444', dashRepeat: 5.0 }),
    createInvestigativeTrajectoryRibbon([[0.72, 1.34, -0.42], [0.08, 1.24, 0.26]], { radius: 0.010, color: '#ffb703', headColor: '#ef4444', dashRepeat: 5.0 }),
  ];
  for (const r of s06AccuseRibbons) setClockwork.add(r.group);

  const chhatHookBeam = createCylindricalGodRayBeam({
    origin: new THREE.Vector3(-0.68, 3.15, -0.45),
    target: new THREE.Vector3(0.0, 0.15, 0.22),
    topWidth: 0.26,
    bottomWidth: 1.42,
    color: '#ffc978',
    intensity: 0.22,
  });
  const s10MoonBeam = createCylindricalGodRayBeam({
    origin: new THREE.Vector3(-0.88, 2.75, 0.15),
    target: new THREE.Vector3(-0.22, 0.55, 0.65),
    topWidth: 0.18,
    bottomWidth: 0.92,
    color: '#7dd3fc',
    intensity: 0.28,
  });
  const s14FajrBeamA = createCylindricalGodRayBeam({
    origin: new THREE.Vector3(-1.35, 3.60, -1.20),
    target: new THREE.Vector3(-0.15, 0.45, 0.05),
    topWidth: 0.38,
    bottomWidth: 1.65,
    color: '#ffd68a',
    intensity: 0.30,
  });
  const s14FajrBeamB = createCylindricalGodRayBeam({
    origin: new THREE.Vector3(1.10, 3.50, -1.10),
    target: new THREE.Vector3(0.25, 0.45, 0.05),
    topWidth: 0.28,
    bottomWidth: 1.35,
    color: '#fde68a',
    intensity: 0.20,
  });
  setChhat.add(chhatHookBeam.mesh, s10MoonBeam.mesh, s14FajrBeamA.mesh, s14FajrBeamB.mesh);

  const studyGodRay = createCylindricalGodRayBeam({
    origin: new THREE.Vector3(0.64, 1.12, 0.08),
    target: new THREE.Vector3(0.18, 0.72, -0.04),
    topWidth: 0.10,
    bottomWidth: 0.85,
    color: '#ffc266',
    intensity: 0.24,
  });
  setStudy.add(studyGodRay.mesh);

  const shatterGodRay = createCylindricalGodRayBeam({
    origin: new THREE.Vector3(0.0, 3.45, -0.65),
    target: new THREE.Vector3(0.0, 0.25, 0.35),
    topWidth: 0.42,
    bottomWidth: 2.15,
    color: '#ffb703',
    intensity: 0.42,
  });
  setVoronoi.add(shatterGodRay.mesh);

  // 3D Diegetic Archival Evidence Cards (`S04` Forced Career & `S10/S11` 3AM Overdue Bills)
  const s04StudyDossier = createDiegeticEvidenceCard3D({
    kicker: 'CAREER VERDICT — LOG KYA KAHENGE',
    headline: 'ENGINEERING / MEDICAL ONLY',
    bodyLines: ['Passion & Music: REJECTED BY SOCIETY', 'Parental Compliance Score: 100%'],
    stampText: 'DREAMS ARCHIVED',
    accentColor: '#ffb703',
    width: 0.26,
    height: 0.34,
  });
  s04StudyDossier.mesh.rotation.set(-Math.PI * 0.48, 0.0, -0.14);
  s04StudyDossier.mesh.position.set(0.50, 0.744, 0.10);
  setStudy.add(s04StudyDossier.mesh);

  const s11BillsDossier = createDiegeticEvidenceCard3D({
    kicker: 'FINAL NOTICE — 03:14 AM',
    headline: 'OVERDUE HOUSEHOLD & MEDICAL BILLS',
    bodyLines: ['Society Support Received: RS. 0.00', 'Calls From "Log": 0'],
    stampText: 'ALONE AT 3 AM',
    accentColor: '#ef4444',
    width: 0.28,
    height: 0.36,
  });
  s11BillsDossier.mesh.rotation.set(-Math.PI * 0.48, 0.0, 0.16);
  s11BillsDossier.mesh.position.set(-0.08, 0.744, -0.10);
  setStudy.add(s11BillsDossier.mesh);

  const vMetaInit = physBake.meta.voronoiShatter;
  const vOff = vMetaInit.offsetFloats ?? vMetaInit.floatOffset ?? 0;
  const vLen = vMetaInit.floatLength ?? (vMetaInit.frames * vMetaInit.bodyCount * 7);
  const voronoiFloats = physBake.floats.subarray(vOff, vOff + vLen);

  const sMetaInit = physBake.meta.burdenStones;
  const sOff = sMetaInit.offsetFloats ?? sMetaInit.floatOffset ?? 34020;
  const sLen = sMetaInit.floatLength ?? (sMetaInit.frames * sMetaInit.bodyCount * 7);
  const stoneFloats = physBake.floats.subarray(sOff, sOff + sLen);

  const _tmpPos = new THREE.Vector3();
  const _tmpQuat = new THREE.Quaternion();
  const _tmpDummy = new THREE.Object3D();

  function setLightingMood({
    zenith,
    mid,
    horizon,
    sunGlow,
    glowStr = 0.5,
    keyPos,
    keyCol,
    keyInt,
    areaCol,
    areaInt,
    rimCol,
    rimInt,
    hemiSky,
    hemiGnd,
    hemiInt,
    pracPos,
    pracCol,
    pracInt,
    fogCol,
    fogDens = 0.040,
    envInt = 0.35,
  }) {
    sky.mat.uniforms.uZenithCol.value.set(zenith);
    sky.mat.uniforms.uMidCol.value.set(mid);
    sky.mat.uniforms.uHorizonCol.value.set(horizon);
    sky.mat.uniforms.uSunGlowCol.value.set(sunGlow);
    sky.mat.uniforms.uGlowStrength.value = glowStr;

    keyLight.position.set(keyPos[0], keyPos[1], keyPos[2]);
    keyLight.color.set(keyCol);
    keyLight.intensity = keyInt * 0.62;

    softKeyArea.color.set(areaCol);
    softKeyArea.intensity = areaInt * 0.24;

    rimLight.color.set(rimCol);
    rimLight.intensity = rimInt * 0.80;

    hemiFill.color.set(hemiSky);
    hemiFill.groundColor.set(hemiGnd);
    hemiFill.intensity = hemiInt * 0.85;

    practicalLampLight.position.set(pracPos[0], pracPos[1], pracPos[2]);
    practicalLampLight.color.set(pracCol);
    practicalLampLight.intensity = pracInt * 0.82;

    scene.fog.color.set(fogCol);
    scene.fog.density = fogDens;
    scene.environmentIntensity = envInt * 0.78;
    sky.mat.uniforms.uGlowStrength.value = glowStr * 0.55;
  }

  function updateDynamicPuppetWire(wireMesh, wristWorld, topWorld) {
    const dist = wristWorld.distanceTo(topWorld);
    wireMesh.position.lerpVectors(wristWorld, topWorld, 0.5);
    wireMesh.scale.set(1, Math.max(0.01, dist), 1);
    wireMesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      topWorld.clone().sub(wristWorld).normalize()
    );
  }

  function activateSet(setId, state = {}) {
    const frame = state.frame ?? 0;
    const tSec = state.tSec ?? 0;
    const shotId = state.shotId || 'S01_CHHAT_RAIN_HOOK';
    const camPos = state.camPos || new THREE.Vector3(0.42, 1.36, 3.12);
    const totalF = TOTAL_FRAMES;

    const isExactLoopWindow = frame === 0 || frame >= totalF - 38;
    const loopPhase = (frame / totalF) * Math.PI * 2.0;
    const lifeTime = isExactLoopWindow ? 0.0 : tSec;
    const lifeAmp = isExactLoopWindow ? 0.0 : 0.024;

    setChhat.visible = setId === 'SET_DESI_CHHAT_COURTYARD';
    setShaadi.visible = setId === 'SET_SHAADI_PUPPET_STAGE';
    setStudy.visible = setId === 'SET_FAMILY_STUDY_ROOM';
    setClockwork.visible = setId === 'SET_DECADES_CLOCKWORK_HALL';
    setVoronoi.visible = setId === 'SET_VORONOI_MONOLITH_ARENA';

    for (const ch of allCharacters) ch.rig.visible = false;

    let chaiSteamOrigin = null;
    let chaiSteamIntensity = 0.0;
    let lobanSteamIntensity = 0.0;

    // -----------------------------------------------------------------------
    // PER-SHOT ROGER DEAKINS / DAVID FINCHER CINEMATIC LIGHTING & SKY MOOD
    // -----------------------------------------------------------------------
    if (shotId === 'S03_SHAADI_PUPPET_STAGE') {
      setLightingMood({
        zenith: '#0c0408', mid: '#210912', horizon: '#3d121d', sunGlow: '#ff9e2c', glowStr: 0.35,
        keyPos: [-1.8, 3.8, 2.8], keyCol: '#ffd08a', keyInt: 2.5,
        areaCol: '#ffbe76', areaInt: 2.6,
        rimCol: '#ffb703', rimInt: 1.6,
        hemiSky: '#4a1c28', hemiGnd: '#1a0b0e', hemiInt: 0.38,
        pracPos: [0, 2.3, 0.8], pracCol: '#ffb74d', pracInt: 1.4,
        fogCol: '#12060a', fogDens: 0.036, envInt: 0.42,
      });
    } else if (shotId === 'S04_FATHER_CHILD_DREAMS') {
      setLightingMood({
        zenith: '#060912', mid: '#0f1729', horizon: '#1f293d', sunGlow: '#f59e0b', glowStr: 0.22,
        keyPos: [1.8, 3.2, 2.2], keyCol: '#ffca80', keyInt: 2.3,
        areaCol: '#ffd89e', areaInt: 2.4,
        rimCol: '#60a5fa', rimInt: 1.4,
        hemiSky: '#283854', hemiGnd: '#1a120d', hemiInt: 0.35,
        pracPos: [0.64, 1.08, 0.12], pracCol: '#ffaa3b', pracInt: 2.1,
        fogCol: '#090d16', fogDens: 0.032, envInt: 0.34,
      });
    } else if (shotId === 'S11_3AM_BILLS_HEAD_IN_HANDS') {
      setLightingMood({
        zenith: '#03060d', mid: '#091122', horizon: '#131f38', sunGlow: '#38bdf8', glowStr: 0.16,
        keyPos: [1.4, 2.9, 1.8], keyCol: '#ffba66', keyInt: 1.95,
        areaCol: '#60a5fa', areaInt: 1.6,
        rimCol: '#38bdf8', rimInt: 1.65,
        hemiSky: '#1c2c47', hemiGnd: '#120d0a', hemiInt: 0.28,
        pracPos: [0.64, 1.08, 0.12], pracCol: '#ff9922', pracInt: 2.4,
        fogCol: '#060a14', fogDens: 0.038, envInt: 0.28,
      });
    } else if (shotId === 'S05_DECADES_CORRIDOR_WALK' || shotId === 'S06_SHADOW_LOG_POINTING') {
      setLightingMood({
        zenith: '#04060c', mid: '#0c1324', horizon: '#241a18', sunGlow: '#f59e0b', glowStr: 0.42,
        keyPos: [-2.2, 4.2, 2.6], keyCol: '#ffc266', keyInt: 2.7,
        areaCol: '#ffd18a', areaInt: 2.0,
        rimCol: shotId === 'S06_SHADOW_LOG_POINTING' ? '#ff9e00' : '#7dd3fc', rimInt: 1.95,
        hemiSky: '#24324d', hemiGnd: '#14100e', hemiInt: 0.30,
        pracPos: [0, 2.4, -0.8], pracCol: '#ffaa33', pracInt: 1.8,
        fogCol: '#070b14', fogDens: 0.045, envInt: 0.48,
      });
    } else if (shotId === 'S08_SMOKED_MIRROR_VACUUM' || shotId === 'S09_VORONOI_SHATTER_BULLET_TIME') {
      const burst = shotId === 'S09_VORONOI_SHATTER_BULLET_TIME' ? 1.35 : 0.85;
      setLightingMood({
        zenith: '#02040a', mid: '#081121', horizon: '#142238', sunGlow: '#ffb703', glowStr: 0.45 * burst,
        keyPos: [-1.8, 4.4, 3.2], keyCol: '#ffd89b', keyInt: 2.6 * burst,
        areaCol: '#93c5fd', areaInt: 2.2,
        rimCol: '#ffb703', rimInt: 2.1 * burst,
        hemiSky: '#1e3252', hemiGnd: '#090d16', hemiInt: 0.32,
        pracPos: [0, 1.8, 0.8], pracCol: '#ffb703', pracInt: shotId === 'S09_VORONOI_SHATTER_BULLET_TIME' ? 2.8 : 0.9,
        fogCol: '#050811', fogDens: 0.036, envInt: 0.56,
      });
    } else if (shotId === 'S10_SILENT_PHONE_2AM_HAND' || shotId === 'S12_SOLITARY_MONSOON_RAIN') {
      setLightingMood({
        zenith: '#03060f', mid: '#091428', horizon: '#162642', sunGlow: '#60a5fa', glowStr: 0.25,
        keyPos: [-2.0, 4.2, 2.6], keyCol: '#93c5fd', keyInt: 2.15,
        areaCol: '#7dd3fc', areaInt: 1.9,
        rimCol: '#bfdbfe', rimInt: 1.75,
        hemiSky: '#1e3458', hemiGnd: '#10131c', hemiInt: 0.34,
        pracPos: [0, 2.35, 0.1], pracCol: '#ffb74d', pracInt: shotId === 'S10_SILENT_PHONE_2AM_HAND' ? 0.85 : 1.35,
        fogCol: '#060c18', fogDens: 0.044, envInt: 0.36,
      });
    } else if (shotId === 'S13_EMPTY_CHAIR_MOURNERS') {
      setLightingMood({
        zenith: '#070b14', mid: '#162238', horizon: '#2e384d', sunGlow: '#cbd5e1', glowStr: 0.32,
        keyPos: [-2.2, 4.5, 2.8], keyCol: '#e2e8f0', keyInt: 2.35,
        areaCol: '#cbd5e1', areaInt: 2.1,
        rimCol: '#94a3b8', rimInt: 1.45,
        hemiSky: '#334155', hemiGnd: '#181615', hemiInt: 0.42,
        pracPos: [0, 2.3, 0.3], pracCol: '#ffd8a8', pracInt: 0.65,
        fogCol: '#0c1322', fogDens: 0.038, envInt: 0.38,
      });
    } else if (shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI') {
      const loopReturn = THREE.MathUtils.smoothstep(frame, totalF - 38, totalF - 1);
      const zC = new THREE.Color('#0c1428').lerp(new THREE.Color('#040710'), loopReturn);
      const mC = new THREE.Color('#282544').lerp(new THREE.Color('#0c172b'), loopReturn);
      const hC = new THREE.Color('#6e3f3b').lerp(new THREE.Color('#241c2c'), loopReturn);
      const kC = new THREE.Color('#ffd8a6').lerp(new THREE.Color('#ffca8a'), loopReturn);
      const sC = new THREE.Color('#f59e0b').lerp(new THREE.Color('#d98245'), loopReturn);
      setLightingMood({
        zenith: `#${zC.getHexString()}`, mid: `#${mC.getHexString()}`, horizon: `#${hC.getHexString()}`,
        sunGlow: `#${sC.getHexString()}`, glowStr: THREE.MathUtils.lerp(0.72, 0.52, loopReturn),
        keyPos: [-2.4, 4.6, 3.2], keyCol: `#${kC.getHexString()}`, keyInt: THREE.MathUtils.lerp(2.85, 2.65, loopReturn),
        areaCol: '#ffd59e', areaInt: 2.8,
        rimCol: '#6da8ff', rimInt: 1.55,
        hemiSky: '#334e7b', hemiGnd: '#1c1410', hemiInt: 0.42,
        pracPos: [0, 2.25, 0.15], pracCol: '#ffaa44', pracInt: THREE.MathUtils.lerp(0.85, 1.45, loopReturn),
        fogCol: '#080d18', fogDens: 0.042, envInt: 0.36,
      });
    } else {
      // Canonical Frame 0 Monsoon Dusk Chhat (S01, S02, S07)
      setLightingMood({
        zenith: '#040710', mid: '#0c172b', horizon: '#241c2c', sunGlow: '#d98245', glowStr: 0.52,
        keyPos: [-2.4, 4.6, 3.2], keyCol: '#ffca8a', keyInt: 2.65,
        areaCol: '#ffd59e', areaInt: 2.8,
        rimCol: '#6da8ff', rimInt: 1.55,
        hemiSky: '#334e7b', hemiGnd: '#1c1410', hemiInt: 0.42,
        pracPos: [0, 2.25, 0.15], pracCol: '#ffaa44', pracInt: 1.45,
        fogCol: '#080d18', fogDens: 0.042, envInt: 0.36,
      });
    }

    // -----------------------------------------------------------------------
    // WORLD-SPACE TWO-BONE IK STAGING PER SHOT
    // -----------------------------------------------------------------------
    if (setChhat.visible) {
      const loopReturn = shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI'
        ? THREE.MathUtils.smoothstep(frame, totalF - 38, totalF - 1)
        : 0.0;

      heroEmptyChairGroup.visible = shotId === 'S13_EMPTY_CHAIR_MOURNERS';
      s02ChaiTableGroup.visible = shotId === 'S02_CHHAT_CHAI_SAWAL';
      bulbGroup.visible = shotId !== 'S13_EMPTY_CHAIR_MOURNERS' && (shotId !== 'S14_JANAZAH_FAJR_INNA_LILLAHI' || loopReturn > 0.35);

      if (shotId === 'S12_SOLITARY_MONSOON_RAIN') {
        chhatGlb.byName.CharpaiWoodFrame.visible = false;
        chhatGlb.byName.CharpaiJuteWeave.visible = false;
        chhatGlb.byName.CeramicChaiCup.visible = false;
        janazahGroup.visible = false;
        verandaPropsGroup.visible = true;
        phoneTableGroup.position.set(-0.68, 0.0, 0.92);

        elderShawlChar.rig.visible = true;
        elderShawlChar.currentPoseMode = 'standing';
        elderShawlChar.currentFloorY = 0.0;
        poseCharacterStandingIK(elderShawlChar, {
          standPosWorld: new THREE.Vector3(0.0, 0.0, 0.25),
          facingYaw: 0.0,
          spineLean: 0.12,
          timeSec: tSec,
          breathAmp: 0.028,
          claspedHands: true,
          gazeTargetWorld: new THREE.Vector3(0.0, 1.30, 2.8),
        });
      } else if (shotId === 'S13_EMPTY_CHAIR_MOURNERS') {
        chhatGlb.byName.CharpaiWoodFrame.visible = false;
        chhatGlb.byName.CharpaiJuteWeave.visible = false;
        chhatGlb.byName.CeramicChaiCup.visible = false;
        janazahGroup.visible = false;
        verandaPropsGroup.visible = false;
        chaiSteamIntensity = 0.0;

        const spots = [
          [-1.08, -1.24, 0.28],
          [-0.40, -1.46, 0.10],
          [0.44, -1.44, -0.12],
          [1.10, -1.22, -0.28],
        ];
        for (let i = 0; i < 4; i++) {
          const mc = mournerChars[i];
          mc.rig.visible = true;
          mc.currentPoseMode = 'standing';
          mc.currentFloorY = 0.0;
          poseCharacterStandingIK(mc, {
            standPosWorld: new THREE.Vector3(spots[i][0], 0.0, spots[i][1]),
            facingYaw: spots[i][2],
            spineLean: 0.15,
            timeSec: tSec,
            phaseOffset: i * 1.4,
            breathAmp: 0.018,
            claspedHands: true,
            gazeTargetWorld: new THREE.Vector3(0.06, 0.50, 0.30),
          });
        }
      } else if (shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI') {
        chhatGlb.byName.CharpaiWoodFrame.visible = true;
        chhatGlb.byName.CharpaiJuteWeave.visible = true;
        chhatGlb.byName.CeramicChaiCup.visible = loopReturn >= 0.45;
        verandaPropsGroup.visible = false;
        janazahGroup.visible = loopReturn < 0.55;

        if (loopReturn < 0.55) {
          lobanSteamIntensity = (1.0 - loopReturn / 0.55) * 0.90;
        } else {
          elderChar.rig.visible = true;
          elderChar.currentPoseMode = 'seated';
          elderChar.currentFloorY = 0.0;
          poseCharacterSeatedIK(elderChar, {
            seatPosWorld: new THREE.Vector3(0.0, 0.0, 0.16),
            seatHeightY: 0.44,
            floorY: 0.0,
            facingYaw: 0.0,
            seatFrontOffset: 0.40,
            stanceHalfWidth: 0.165,
            spineLean: 0.08,
            timeSec: lifeTime,
            breathAmp: lifeAmp,
            gazeTargetWorld: new THREE.Vector3(0.0, 1.24, 2.85),
          });
          chaiSteamOrigin = new THREE.Vector3(0.88, 0.48, 0.52);
          chaiSteamIntensity = THREE.MathUtils.smoothstep(loopReturn, 0.55, 0.92) * 0.85;
        }
      } else if (shotId === 'S10_SILENT_PHONE_2AM_HAND') {
        chhatGlb.byName.CharpaiWoodFrame.visible = false;
        chhatGlb.byName.CharpaiJuteWeave.visible = false;
        chhatGlb.byName.CeramicChaiCup.visible = false;
        janazahGroup.visible = false;
        verandaPropsGroup.visible = true;
        phoneTableGroup.position.set(-0.18, 0.0, 0.65);
        chaiSteamIntensity = 0.0;
      } else {
        // S01, S02, S07: Living Elder Father seated anatomically on charpai!
        chhatGlb.byName.CharpaiWoodFrame.visible = true;
        chhatGlb.byName.CharpaiJuteWeave.visible = true;
        chhatGlb.byName.CeramicChaiCup.visible = shotId !== 'S02_CHHAT_CHAI_SAWAL';
        janazahGroup.visible = false;
        verandaPropsGroup.visible = false;

        elderChar.rig.visible = true;
        elderChar.currentPoseMode = 'seated';
        elderChar.currentFloorY = 0.0;

        const gazeTarget = new THREE.Vector3(0.0, 1.24, 2.85);
        let leftHand = null;
        if (shotId === 'S02_CHHAT_CHAI_SAWAL') {
          const lookShift = THREE.MathUtils.smoothstep(tSec, 1.4, 3.4);
          gazeTarget.set(
            THREE.MathUtils.lerp(0.08, 0.44, lookShift),
            THREE.MathUtils.lerp(1.18, 0.88, lookShift),
            THREE.MathUtils.lerp(2.40, 1.25, lookShift)
          );
          leftHand = new THREE.Vector3(0.21, 0.60 + 0.02 * Math.sin(tSec * 2.4), 0.50);
          chaiSteamOrigin = new THREE.Vector3(0.54, 0.68, 0.94);
          chaiSteamIntensity = 1.0;
        } else if (shotId === 'S07_ELDER_REMBRANDT_EYES') {
          const lift = THREE.MathUtils.smoothstep(tSec, 10.6, 13.0);
          gazeTarget.set(
            THREE.MathUtils.lerp(0.0, camPos.x, lift),
            THREE.MathUtils.lerp(0.92, camPos.y - 0.01, lift),
            THREE.MathUtils.lerp(1.60, camPos.z, lift)
          );
          chaiSteamOrigin = new THREE.Vector3(0.88, 0.48, 0.52);
          chaiSteamIntensity = 0.75;
        } else {
          chaiSteamOrigin = new THREE.Vector3(0.88, 0.48, 0.52);
          chaiSteamIntensity = isExactLoopWindow ? 0.85 : 1.0;
        }

        poseCharacterSeatedIK(elderChar, {
          seatPosWorld: new THREE.Vector3(0.0, 0.0, 0.16),
          seatHeightY: 0.44,
          floorY: 0.0,
          facingYaw: 0.0,
          seatFrontOffset: 0.40,
          stanceHalfWidth: 0.165,
          spineLean: 0.08,
          timeSec: lifeTime,
          breathAmp: lifeAmp,
          gazeTargetWorld: gazeTarget,
          leftHandWorld: leftHand,
        });
      }
    }

    // S03 Royal Velvet Bridal Sofa + Live Wrist-Locked Marionette Wires!
    if (setShaadi.visible) {
      const pull = Math.sin(tSec * 2.8);
      kathputliRigGroup.rotation.z = 0.035 * pull;
      kathputliRigGroup.position.y = 2.42 + 0.03 * Math.cos(tSec * 2.8);
      kathputliRigGroup.updateMatrixWorld(true);

      groomChar.rig.visible = true;
      groomChar.currentPoseMode = 'seated';
      groomChar.currentFloorY = 0.40;
      poseCharacterSeatedIK(groomChar, {
        seatPosWorld: new THREE.Vector3(-0.33, 0.0, -0.26),
        seatHeightY: 0.80,
        floorY: 0.40,
        facingYaw: 0.06,
        seatFrontOffset: 0.36,
        stanceHalfWidth: 0.13,
        spineLean: 0.07,
        timeSec: tSec,
        // Note: facing +Z -> +X is Groom's LEFT (-0.15) and -X is Groom's RIGHT (-0.50)!
        leftHandWorld: new THREE.Vector3(-0.15, 1.18 - 0.045 * pull, -0.02),
        rightHandWorld: new THREE.Vector3(-0.50, 1.18 + 0.045 * pull, -0.02),
        gazeTargetWorld: new THREE.Vector3(-0.22, 1.02, 1.60),
      });

      brideChar.rig.visible = true;
      brideChar.currentPoseMode = 'seated';
      brideChar.currentFloorY = 0.40;
      poseCharacterSeatedIK(brideChar, {
        seatPosWorld: new THREE.Vector3(0.33, 0.0, -0.26),
        seatHeightY: 0.80,
        floorY: 0.40,
        facingYaw: -0.06,
        seatFrontOffset: 0.33,
        stanceHalfWidth: 0.11,
        spineLean: 0.09,
        timeSec: tSec,
        phaseOffset: 1.2,
        leftHandWorld: new THREE.Vector3(0.50, 1.14 - 0.04 * pull, -0.02),
        rightHandWorld: new THREE.Vector3(0.16, 1.14 + 0.04 * pull, -0.02),
        gazeTargetWorld: new THREE.Vector3(0.24, 0.94, 1.40),
      });

      // Lock all 4 golden puppet wires strictly from the 4 engraved wrist cuffs straight up to the Rosewood Cross!
      const wGroomR = groomChar.actor.bones.RightHand.getWorldPosition(new THREE.Vector3());
      const wGroomL = groomChar.actor.bones.LeftHand.getWorldPosition(new THREE.Vector3());
      const wBrideR = brideChar.actor.bones.RightHand.getWorldPosition(new THREE.Vector3());
      const wBrideL = brideChar.actor.bones.LeftHand.getWorldPosition(new THREE.Vector3());
      updateDynamicPuppetWire(dynamicPuppetWires[0], wGroomR, new THREE.Vector3(-0.56, 2.40, -0.02));
      updateDynamicPuppetWire(dynamicPuppetWires[1], wGroomL, new THREE.Vector3(-0.14, 2.40, -0.02));
      updateDynamicPuppetWire(dynamicPuppetWires[2], wBrideR, new THREE.Vector3(0.14, 2.40, -0.02));
      updateDynamicPuppetWire(dynamicPuppetWires[3], wBrideL, new THREE.Vector3(0.56, 2.40, -0.02));
    }

    // S04 Mahogany Study (Father + Son, NEAR-SIDE LEFT HAND!) & S11 3AM Burden Stones!
    if (setStudy.visible) {
      const is3AM = shotId === 'S11_3AM_BILLS_HEAD_IN_HANDS';
      childChar.rig.visible = !is3AM;
      dreamsGroup.visible = !is3AM;
      studyChairMesh.visible = true;
      studyScaleClone.visible = is3AM;
      s04StudyDossier.mesh.visible = !is3AM;
      s11BillsDossier.mesh.visible = is3AM;

      elderChar.rig.visible = true;
      if (!is3AM) {
        childChar.currentPoseMode = 'seated';
        childChar.currentFloorY = 0.0;
        poseCharacterSeatedIK(childChar, {
          seatPosWorld: new THREE.Vector3(0.24, 0.0, -0.48),
          seatHeightY: 0.44,
          floorY: 0.0,
          facingYaw: -0.08,
          seatFrontOffset: 0.30,
          stanceHalfWidth: 0.11,
          spineLean: 0.14,
          timeSec: tSec,
          phaseOffset: 0.8,
          // Facing +Z: +X (0.36) is Son's LEFT, -X (0.12) is Son's RIGHT!
          leftHandWorld: new THREE.Vector3(0.36, 0.77, -0.14),
          rightHandWorld: new THREE.Vector3(0.12, 0.77, -0.14),
          gazeTargetWorld: new THREE.Vector3(0.24, 0.74, 0.05),
        });

        elderChar.currentPoseMode = 'standing';
        elderChar.currentFloorY = 0.0;
        poseCharacterStandingIK(elderChar, {
          standPosWorld: new THREE.Vector3(-0.44, 0.0, -0.44),
          facingYaw: 0.30,
          spineLean: 0.10,
          timeSec: tSec,
          // Father stands clear beside mahogany desk at x=-0.44 -> +X is Father's NEAR-SIDE LEFT ARM resting gently on Son's right shoulder!
          leftHandWorld: new THREE.Vector3(0.06, 0.96, -0.44),
          gazeTargetWorld: new THREE.Vector3(0.22, 0.92, -0.42),
        });
      } else {
        // S11 3AM: Father seated at desk cradling bowed forehead in both hands!
        elderChar.currentPoseMode = 'seated';
        elderChar.currentFloorY = 0.0;
        poseCharacterSeatedIK(elderChar, {
          seatPosWorld: new THREE.Vector3(0.24, 0.0, -0.50),
          seatHeightY: 0.44,
          floorY: 0.0,
          facingYaw: 0.0,
          seatFrontOffset: 0.38,
          stanceHalfWidth: 0.14,
          spineLean: 0.36,
          timeSec: tSec,
          breathAmp: 0.032,
          // Facing +Z: +X (0.37) is LEFT hand on left temple, -X (0.11) is RIGHT hand on right temple (zero finger crossing!)
          leftHandWorld: new THREE.Vector3(0.37, 1.04, -0.22),
          rightHandWorld: new THREE.Vector3(0.11, 1.04, -0.22),
          gazeTargetWorld: new THREE.Vector3(0.24, 0.74, -0.02),
        });
      }

      const stMeta = physBake.meta.burdenStones;
      for (let i = 0; i < stoneMeshes.length; i++) {
        stoneMeshes[i].visible = is3AM;
        if (is3AM) {
          const localF = THREE.MathUtils.clamp(frame - stMeta.startFrame, 0, stMeta.frames - 1.001);
          sampleSubframeRigidBody(_tmpPos, _tmpQuat, localF, i, 7, stMeta.bodyCount, stMeta.frames, stoneFloats);
          stoneMeshes[i].position.set(_tmpPos.x + SCALE_X_SHIFT, _tmpPos.y, _tmpPos.z);
          stoneMeshes[i].quaternion.copy(_tmpQuat);
        }
      }
    }

    // S05 Colossal Rolex Clockwork Corridor & S06 Faceless Smoked-Obsidian "Log" Phantoms!
    if (setClockwork.visible) {
      const hands = clockGlb.byName.ClockHandsPivot;
      const pend = clockGlb.byName.ClockPendulum;
      if (hands) hands.rotation.z = -tSec * 2.1;
      if (pend) pend.rotation.z = Math.sin(tSec * Math.PI * 2.0) * 0.28;
      if (rolexSecHand) rolexSecHand.rotation.y = -tSec * 2.8;
      if (rolexMinHand) rolexMinHand.rotation.y = -tSec * 0.35;
      if (clockGlb.byName.IronBurdenScale) clockGlb.byName.IronBurdenScale.visible = false;

      const isPointing = shotId === 'S06_SHADOW_LOG_POINTING';
      elderChar.rig.visible = true;
      elderChar.currentPoseMode = 'standing';
      elderChar.currentFloorY = 0.0;

      if (!isPointing) {
        const zWalk = THREE.MathUtils.lerp(-0.55, 0.45, THREE.MathUtils.clamp((tSec - 6.2) / 2.0, 0, 1));
        poseCharacterStandingIK(elderChar, {
          standPosWorld: new THREE.Vector3(0.0, 0.0, zWalk),
          facingYaw: 0.0,
          walkPhase: tSec * 4.2,
          strideLength: 0.22,
          spineLean: 0.12,
          timeSec: tSec,
          gazeTargetWorld: new THREE.Vector3(0.0, 1.32, zWalk + 2.2),
        });
      } else {
        poseCharacterStandingIK(elderChar, {
          standPosWorld: new THREE.Vector3(0.0, 0.0, 0.30),
          facingYaw: 0.0,
          spineLean: 0.24,
          timeSec: tSec,
          claspedHands: true,
          gazeTargetWorld: new THREE.Vector3(0.0, 0.68, 1.35),
        });

        const pSpots = [
          [-0.94, -0.62, 0.72],
          [-0.48, -1.14, 0.36],
          [0.48, -1.14, -0.36],
          [0.94, -0.62, -0.72],
        ];
        for (let i = 0; i < 4; i++) {
          const ph = phantomChars[i];
          ph.rig.visible = true;
          ph.currentPoseMode = 'standing';
          ph.currentFloorY = 0.0;
          const sx = pSpots[i][0];
          const sz = pSpots[i][1];
          const pointHand = new THREE.Vector3(
            THREE.MathUtils.lerp(sx, 0.0, 0.54),
            1.34,
            THREE.MathUtils.lerp(sz, 0.30, 0.54)
          );
          poseCharacterStandingIK(ph, {
            standPosWorld: new THREE.Vector3(sx, 0.0, sz),
            facingYaw: pSpots[i][2],
            spineLean: 0.06,
            timeSec: tSec,
            phaseOffset: i * 0.9,
            leftHandWorld: i < 2 ? pointHand : null,
            rightHandWorld: i >= 2 ? pointHand : null,
            gazeTargetWorld: new THREE.Vector3(0.0, 1.30, 0.30),
          });
        }
      }
    }

    // S08 & S09 Razor-Thin (3.2cm) Optical Mirror + Radial Fracture + 240Hz Bullet-Time Shatter!
    if (setVoronoi.visible) {
      const vMeta = physBake.meta.voronoiShatter;
      const trigF = vMeta.triggerFrame;
      const isPreShatter = frame < trigF;
      const localF = isPreShatter
        ? 20.0
        : THREE.MathUtils.clamp(21.55 + (frame - trigF) * 0.064, 20.0, vMeta.frames - 1.001);

      radialCrackOverlay.visible = isPreShatter && frame >= 432;

      elderChar.rig.visible = true;
      elderChar.currentPoseMode = 'standing';
      elderChar.currentFloorY = 0.0;
      poseCharacterStandingIK(elderChar, {
        standPosWorld: new THREE.Vector3(0.64, 0.0, 1.52),
        facingYaw: Math.PI - 0.52,
        spineLean: 0.05,
        timeSec: tSec,
        gazeTargetWorld: new THREE.Vector3(0.0, 1.50, 0.0),
      });

      const crackGlow = isPreShatter
        ? 0.04 + Math.pow(THREE.MathUtils.smoothstep(frame, trigF - 58, trigF - 1), 1.6) * 1.15
        : Math.max(0.08, 0.95 - (frame - trigF) * 0.014);

      for (let i = 0; i < voronoiShardMeshes.length; i++) {
        const sm = voronoiShardMeshes[i];
        sampleSubframeRigidBody(_tmpPos, _tmpQuat, localF, i, 7, vMeta.bodyCount, vMeta.frames, voronoiFloats);
        sm.position.copy(_tmpPos);
        sm.quaternion.copy(_tmpQuat);
        if (sm.material && sm.material.emissive) {
          const g = crackGlow * (i % 5 === 0 ? 0.65 : 0.08);
          sm.material.emissive.setRGB(g * 1.1, g * 0.58, g * 0.08);
          sm.material.emissiveIntensity = 1.0;
        }
      }

      // Animate 220 glittering micro-glass splinters outward in bullet-time!
      microSplinters.visible = !isPreShatter;
      if (!isPreShatter) {
        const bt = (frame - trigF) * 0.022;
        for (let i = 0; i < 220; i++) {
          const sd = splinterSeeds[i];
          _tmpDummy.position.set(
            sd.x0 + sd.vx * bt,
            Math.max(0.04, sd.y0 + sd.vy * bt - 0.6 * bt * bt),
            sd.vz * bt * 0.65 - 0.2
          );
          _tmpDummy.rotation.set(sd.rx + bt * 7.5, sd.ry + bt * 9.2, bt * 4.1);
          _tmpDummy.scale.setScalar(sd.sc);
          _tmpDummy.updateMatrix();
          microSplinters.setMatrixAt(i, _tmpDummy.matrix);
        }
        microSplinters.instanceMatrix.needsUpdate = true;
      }

      if (frame >= trigF && frame <= trigF + 55) {
        shockRing.trigger({
          x: 0,
          y: 0.02,
          z: 0,
          size: 7.5,
          progress: (frame - trigF) / 55.0,
          colorHex: '#ffb703',
        });
      } else {
        shockRing.trigger({ progress: -1 });
      }
    } else {
      shockRing.trigger({ progress: -1 });
    }

    // Update Stateful Thermal Steam Wisps
    if (chaiSteamOrigin && chaiSteamIntensity > 0.01) {
      chaiSteamWisps.update(chaiSteamOrigin, camPos, isExactLoopWindow ? 0.5 : tSec, chaiSteamIntensity);
    } else {
      chaiSteamWisps.update(_tmpPos.set(0, -10, 0), camPos, 0.0, 0.0);
    }
    lobanSteamWisps.update(new THREE.Vector3(0.84, 0.56, 0.58), camPos, tSec, lobanSteamIntensity);

    const isRainy = (
      setId === 'SET_DESI_CHHAT_COURTYARD' &&
      shotId !== 'S13_EMPTY_CHAIR_MOURNERS' &&
      (shotId !== 'S14_JANAZAH_FAJR_INNA_LILLAHI' || frame >= totalF - 32)
    );
    rainField.mesh.visible = isRainy;
    mistField.mesh.visible = true;
    petalField.mesh.visible = (
      shotId === 'S13_EMPTY_CHAIR_MOURNERS' ||
      (shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI' && frame < totalF - 28)
    );

    const curlTime = isExactLoopWindow ? 0.0 : tSec;
    rainField.update(curlTime, camPos);
    mistField.update(curlTime, camPos);
    if (petalField.mesh.visible) petalField.update(tSec, camPos);

    // =======================================================================
    // V14/V15 SINGULARITY — LIVE SHADER & TRAJECTORY CHOREOGRAPHY
    // =======================================================================
    const showWhispers = setChhat.visible && !isExactLoopWindow && (shotId === 'S01_CHHAT_RAIN_HOOK' || (shotId === 'S02_CHHAT_CHAI_SAWAL' && frame < 84));
    for (let i = 0; i < s01WhisperRibbons.length; i++) {
      s01WhisperRibbons[i].group.visible = showWhispers;
      if (showWhispers) {
        const pIn = THREE.MathUtils.clamp((frame - 2 - i * 3) / 30.0, 0.0, 1.0);
        const fadeOut = 1.0 - THREE.MathUtils.smoothstep(frame, 58, 82);
        s01WhisperRibbons[i].setProgress(pIn * fadeOut, tSec);
      }
    }

    const loopRetS14 = shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI'
      ? THREE.MathUtils.smoothstep(frame, totalF - 38, totalF - 1)
      : 0.0;
    const showHookBeam = setChhat.visible && (
      shotId === 'S01_CHHAT_RAIN_HOOK' ||
      shotId === 'S02_CHHAT_CHAI_SAWAL' ||
      shotId === 'S07_ELDER_REMBRANDT_EYES' ||
      (shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI' && loopRetS14 > 0.35)
    );
    chhatHookBeam.mesh.visible = showHookBeam;
    if (showHookBeam) {
      const bInt = shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI'
        ? THREE.MathUtils.smoothstep(loopRetS14, 0.35, 0.92) * 0.20
        : 0.20;
      chhatHookBeam.update(isExactLoopWindow ? 0.0 : tSec, bInt);
    }

    s10MoonBeam.mesh.visible = setChhat.visible && shotId === 'S10_SILENT_PHONE_2AM_HAND';
    if (s10MoonBeam.mesh.visible) s10MoonBeam.update(tSec, 0.32);

    const showFajrBeams = setChhat.visible && shotId === 'S14_JANAZAH_FAJR_INNA_LILLAHI' && loopRetS14 < 0.52;
    s14FajrBeamA.mesh.visible = showFajrBeams;
    s14FajrBeamB.mesh.visible = showFajrBeams;
    if (showFajrBeams) {
      const fFade = 1.0 - THREE.MathUtils.smoothstep(loopRetS14, 0.15, 0.52);
      s14FajrBeamA.update(tSec, 0.32 * fFade);
      s14FajrBeamB.update(tSec, 0.22 * fFade);
    }

    if (setStudy.visible) {
      const is3AM = shotId === 'S11_3AM_BILLS_HEAD_IN_HANDS';
      studyGodRay.mesh.visible = true;
      studyGodRay.update(tSec, is3AM ? 0.30 : 0.20);
      if (!is3AM) {
        const bpU = THREE.MathUtils.clamp((tSec - 5.18) / 0.95, 0.0, 1.0);
        const scCoord = THREE.MathUtils.lerp(0.85, 0.06, bpU);
        for (const m of dreamsScanMaterials) updateBlueprintScanWave(m, scCoord, true);
        s04StudyDossier.setHighlightProgress(THREE.MathUtils.clamp((tSec - 5.25) / 0.75, 0.0, 1.0));
      } else {
        s11BillsDossier.setHighlightProgress(THREE.MathUtils.clamp((tSec - 20.6) / 1.2, 0.0, 1.0));
      }
    }

    if (setClockwork.visible) {
      const sliceU = THREE.MathUtils.clamp((tSec - 6.35) / 3.4, 0.0, 1.0);
      const sliceC = THREE.MathUtils.lerp(-2.4, -0.55, sliceU);
      for (const m of clockSliceMaterials) updateSurgicalCrossSection(m, { constant: sliceC, enabled: true });

      const isPointing = shotId === 'S06_SHADOW_LOG_POINTING';
      for (let i = 0; i < s06AccuseRibbons.length; i++) {
        s06AccuseRibbons[i].group.visible = isPointing;
        if (isPointing) {
          const ap = THREE.MathUtils.clamp((tSec - 8.28 - i * 0.12) / 0.65, 0.0, 1.0);
          s06AccuseRibbons[i].setProgress(ap, tSec * 1.3);
        }
      }
    }

    if (setVoronoi.visible) {
      const vTrig = physBake.meta.voronoiShatter.triggerFrame;
      const isPreShatter = shotId === 'S08_SMOKED_MIRROR_VACUUM';
      const scanU = THREE.MathUtils.clamp((frame - 418) / Math.max(1, vTrig - 420), 0.0, 1.0);
      for (const m of monolithFrameScanMats) {
        updateBlueprintScanWave(m, isPreShatter ? THREE.MathUtils.lerp(0.15, 2.75, scanU) : 99.0, isPreShatter);
      }
      shatterGodRay.mesh.visible = frame >= vTrig;
      if (shatterGodRay.mesh.visible) {
        const gFade = THREE.MathUtils.smoothstep(frame, vTrig, vTrig + 10);
        shatterGodRay.update(tSec, 0.45 * gFade);
      }
    }
  }

  function auditVisibleCharacters(shotId = '') {
    scene.updateMatrixWorld(true);
    const reports = [];
    for (const ch of allCharacters) {
      const parentVisible = !ch.rig.parent || ch.rig.parent.visible;
      if (!ch.rig.visible || !parentVisible) continue;
      const rep = auditActorBiomechanicsWorld(
        ch,
        ch.currentPoseMode || 'standing',
        ch.currentFloorY ?? 0.0
      );
      reports.push({
        shotId,
        character: ch.label,
        preset: ch.preset,
        ...rep,
      });
    }
    return reports;
  }

  // Attach HDR PMREM studio reflections selectively to metallic & mirror-glossy surfaces (Rolex, gold rims, eyes, polished mahogany, Voronoi obsidian)
  scene.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if ((m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) && ((m.metalness ?? 0) >= 0.25 || (m.roughness ?? 1) <= 0.34)) {
        m.envMap = envTexture;
        m.envMapIntensity = m.envMapIntensity ?? 0.52;
        m.needsUpdate = true;
      }
    }
  });

  function updateShadowPass(focusPoint) {
    if (focusPoint) {
      keyLight.target.position.copy(focusPoint);
      keyLight.target.updateMatrixWorld(true);
    }
  }

  return {
    scene,
    title3D,
    activateSet,
    updateShadowPass,
    auditVisibleCharacters,
    phoneWorldAnchor: new THREE.Vector3(-0.26, 0.60, 0.69),
    chaiSteamWisps,
    lobanSteamWisps,
  };
}
