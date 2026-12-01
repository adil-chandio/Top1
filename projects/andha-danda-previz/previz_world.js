import * as THREE from 'three';

export const TOTAL_SHOTS = 9;

export const SHOT_CAPTIONS = [
  ['S1 — THE BLIND MAN', 'ek andha insan tha…'],
  ['S2 — THE CANE GUIDES', 'uska ek hi sahara: uska danda'],
  ['S3 — TOGETHER', 'har jagah guide · support · madad'],
  ['S4 — THE SURGERY', 'phir ek din ilaj hone wala tha'],
  ['S5 — FIRST LIGHT', 'aur ilaj successful raha'],
  ['S6 — HE SEES', 'lekin ankhen milne ke baad…'],
  ['S7 — THE RELEASE', 'usne sab se pehle…'],
  ['S8 — DISCARDED', 'dande ko kachre mein phenk diya'],
  ['S9 — NOT ABOUT THE STICK', 'yeh baat dande ke liye NAHI thi'],
];

export function createPrevizStage() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030409);
  scene.fog = new THREE.FogExp2(0x04060c, 0.055);

  const key = new THREE.SpotLight(0xdfe8ff, 170.0, 30.0, 0.5, 0.6, 1.6);
  key.position.set(2.5, 7.0, 4.0);
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0x38e0ff, 3.0);
  rim.position.set(-4.5, 3.4, -5.5);
  scene.add(rim);
  const kick = new THREE.DirectionalLight(0xff4d9d, 0.9);
  kick.position.set(4.5, 2.0, 3.5);
  scene.add(kick);
  const hemi = new THREE.HemisphereLight(0x223349, 0x05070c, 0.5);
  scene.add(hemi);
  const practical = new THREE.PointLight(0xffb703, 4.0, 9.0, 1.8);
  practical.position.set(0, 1.2, 1.5);
  scene.add(practical);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(9, 48),
    new THREE.MeshStandardMaterial({ color: 0x0a0d13, roughness: 0.9, metalness: 0.0 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // ---- Figure (JAGTA lineage: robe + ceramic head + hood, milky lenses → amber eyes)
  const shroudMat = new THREE.MeshStandardMaterial({ color: 0x161a22, roughness: 0.92 });
  const ceramicMat = new THREE.MeshStandardMaterial({ color: 0x8a8478, roughness: 0.7 });
  const lensMat = new THREE.MeshStandardMaterial({ color: 0xdfe4ea, roughness: 0.35 }); // milky unseeing
  const eyeOpenMat = new THREE.MeshBasicMaterial({ color: 0xffb703 }); // amber sight
  const hoodMat = new THREE.MeshStandardMaterial({ color: 0x0e1118, roughness: 0.95, side: THREE.DoubleSide });

  const figure = new THREE.Group();
  figure.name = 'BlindMan';
  const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 1.25, 24), shroudMat);
  robe.position.y = 0.625;
  robe.castShadow = true;
  const cape = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.32, 24), shroudMat);
  cape.position.y = 1.16;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.105, 24, 18), ceramicMat);
  skull.position.y = 1.42;
  skull.castShadow = true;
  const lensL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), lensMat);
  lensL.position.set(-0.04, 1.45, 0.088);
  const lensR = lensL.clone();
  lensR.position.x = 0.04;
  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.2, 24, 1, true), hoodMat);
  hood.position.set(0, 1.58, -0.01);
  const armR = new THREE.Group();
  armR.position.set(0.20, 1.12, 0.02);
  const armMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.42, 12), shroudMat);
  armMesh.position.y = -0.21;
  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.045), shroudMat);
  hand.position.y = -0.44;
  armR.add(armMesh, hand);
  figure.add(robe, cape, skull, lensL, lensR, hood, armR);
  scene.add(figure);

  // ---- White cane (grip at group origin, shaft down 0.8)
  const cane = new THREE.Group();
  cane.name = 'Cane';
  const caneMat = new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.5 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.8, 12), caneMat);
  shaft.position.y = -0.4;
  shaft.castShadow = true;
  const grip = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), caneMat);
  const tip = new THREE.Mesh(
    new THREE.SphereGeometry(0.024, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.6 })
  );
  tip.position.y = -0.8;
  cane.add(shaft, grip, tip);
  scene.add(cane);

  // echo rings at cane tip (S2)
  const tipRings = new THREE.Group();
  [[0.1, 0.5], [0.2, 0.3], [0.3, 0.16]].forEach(([r, op]) => {
    const m = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.008, 8, 40),
      new THREE.MeshBasicMaterial({ color: 0x46c8ff, transparent: true, opacity: op })
    );
    m.rotation.x = -Math.PI / 2;
    tipRings.add(m);
  });
  tipRings.position.set(0.22, 0.02, 0.93); // v4: true tip landing
  scene.add(tipRings);

  // ---- Trash bin (S8/S9)
  const bin = new THREE.Group();
  bin.name = 'TrashBin';
  const binMat = new THREE.MeshStandardMaterial({ color: 0x23272f, roughness: 0.55, metalness: 0.7, side: THREE.DoubleSide });
  const binWall = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.6, 24, 1, true), binMat);
  binWall.position.y = 0.3;
  const binBottom = new THREE.Mesh(new THREE.CircleGeometry(0.26, 24), binMat);
  binBottom.rotation.x = -Math.PI / 2;
  binBottom.position.y = 0.01;
  const binRim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.02, 10, 32), binMat);
  binRim.rotation.x = Math.PI / 2;
  binRim.position.y = 0.6;
  bin.add(binWall, binBottom, binRim);
  scene.add(bin);

  // ---- Surgery door of light (S4/S5)
  const door = new THREE.Group();
  door.name = 'SurgeryDoor';
  const postMat = new THREE.MeshStandardMaterial({ color: 0x11141a, roughness: 0.8 });
  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), postMat);
  postL.position.set(-0.56, 1.1, 0);
  const postR = postL.clone();
  postR.position.x = 0.56;
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.12, 0.12), postMat);
  lintel.position.y = 2.2;
  const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.1), new THREE.MeshBasicMaterial({ color: 0xfff2d8 }));
  glowPlane.position.y = 1.06;
  door.add(postL, postR, lintel, glowPlane);
  door.position.set(0, 0, -1.5);
  scene.add(door);

  // bandage strip (S5)
  const bandage = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.035, 0.015),
    new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.8 })
  );
  bandage.position.set(0.24, 1.36, 0.42);
  bandage.rotation.set(0.4, 0.3, -0.5);
  scene.add(bandage);

  function setEyes(open) {
    lensL.material = open ? eyeOpenMat : lensMat;
    lensR.material = open ? eyeOpenMat : lensMat;
  }

  const CAM = {};
  function stageShot(i) {
    // reset
    figure.visible = true;
    cane.visible = true;
    tipRings.visible = false;
    bin.visible = false;
    door.visible = false;
    bandage.visible = false;
    setEyes(false);
    practical.intensity = 4.0;
    practical.color.setHex(0xffb703);
    practical.position.set(0, 1.2, 1.5);
    switch (i) {
      case 0: // S1 hook: lone figure + cane in the void
        figure.position.set(0, 0, 0);
        figure.rotation.y = -0.3;
        armR.rotation.x = -0.62;
        cane.position.set(0.22, 0.78, 0.27);
        cane.rotation.set(0.12, 0, -0.12);
        Object.assign(CAM, { pos: [1.6, 1.5, 3.2], look: [0, 1.0, 0], fov: 40 });
        break;
      case 1: // S2 ECU cane tip + echo rings (mid-step tap, clear of the robe)
        figure.position.set(0, 0, -0.2);
        figure.rotation.y = -0.3;
        armR.rotation.x = -0.85;
        cane.position.set(0.3, 0.75, 0.55);
        cane.rotation.set(-0.5, 0, -0.1); // v4: -x swings the tip FORWARD (+z)
        tipRings.visible = true;
        Object.assign(CAM, { pos: [0.75, 0.3, 1.55], look: [0.22, 0.05, 0.93], fov: 34 });
        break;
      case 2: // S3 walking profile, cane forward
        figure.position.set(0, 0, 0.3);
        figure.rotation.y = -1.2;
        armR.rotation.x = -0.85;
        cane.position.set(0.1, 0.72, 0.95);
        cane.rotation.set(0.35, 0, -0.1);
        practical.intensity = 7.0;
        Object.assign(CAM, { pos: [2.4, 1.3, 2.6], look: [0, 0.9, 0.2], fov: 38 });
        break;
      case 3: // S4 surgery door, silhouette entering
        door.visible = true;
        figure.position.set(0, 0, 0.2);
        figure.rotation.y = Math.PI;
        armR.rotation.x = -0.3;
        cane.position.set(-0.2, 0.72, 0.35);
        cane.rotation.set(0.1, 0, 0.12);
        practical.color.setHex(0xfff2d8);
        practical.intensity = 22.0;
        practical.position.set(0, 1.4, -1.0);
        Object.assign(CAM, { pos: [0.4, 1.4, 3.4], look: [0, 1.2, -1.2], fov: 42 });
        break;
      case 4: // S5 first light, bandage falling
        door.visible = true;
        bandage.visible = true;
        figure.position.set(0, 0, 0);
        figure.rotation.y = 0.15;
        armR.rotation.x = -0.5;
        cane.position.set(0.24, 0.72, 0.3);
        cane.rotation.set(0.1, 0, -0.12);
        practical.color.setHex(0xfff2d8);
        practical.intensity = 16.0;
        practical.position.set(0, 1.5, -0.6);
        Object.assign(CAM, { pos: [0.5, 1.5, 1.6], look: [0, 1.42, 0], fov: 36 });
        break;
      case 5: // S6 HE SEES — amber eyes ECU
        figure.position.set(0, 0, 0);
        figure.rotation.y = 0.1;
        armR.rotation.x = -0.5;
        cane.position.set(0.26, 0.7, 0.32);
        cane.rotation.set(0.1, 0, -0.12);
        setEyes(true);
        practical.intensity = 10.0;
        Object.assign(CAM, { pos: [0.18, 1.48, 0.75], look: [0, 1.44, 0], fov: 32 });
        break;
      case 6: // S7 the release — cane frozen mid-fall
        figure.position.set(0, 0, 0);
        figure.rotation.y = -0.4;
        armR.rotation.x = -1.0;
        setEyes(true);
        cane.position.set(0.55, 0.45, 0.45);
        cane.rotation.set(0.4, 0.2, 0.9);
        practical.intensity = 6.0;
        Object.assign(CAM, { pos: [1.3, 0.9, 2.2], look: [0.4, 0.6, 0.3], fov: 38 });
        break;
      case 7: // S8 discarded — the man is GONE, only the cane in the bin
        figure.visible = false;
        bin.visible = true;
        bin.position.set(0, 0, 0);
        cane.position.set(0.02, 0.62, 0.02);
        cane.rotation.set(0.1, 0, 0.35);
        practical.intensity = 2.0;
        Object.assign(CAM, { pos: [0.9, 2.2, 1.6], look: [0, 0.35, 0], fov: 40 });
        break;
      default: // S9 moral — empty path, cane silhouette, dawn warmth
        figure.visible = false;
        bin.visible = true;
        bin.position.set(-0.9, 0, -0.6);
        cane.position.set(-0.88, 0.70, -0.58);
        cane.rotation.set(0.1, 0, 0.35);
        practical.color.setHex(0xff9a3c);
        practical.intensity = 14.0;
        practical.position.set(0.5, 1.0, -2.5);
        Object.assign(CAM, { pos: [2.2, 1.6, 3.6], look: [-0.3, 0.8, -0.5], fov: 44 });
        break;
    }
    return CAM;
  }

  return { scene, stageShot };
}
