import * as THREE from 'three';

export const TOTAL_SHOTS = 9;

export const SHOT_CAPTIONS = [
  ['S1 — YOU THINK YOU\u2019RE FREE?', 'you think you\u2019re free?'],
  ['S2 — THE JOB', 'can\u2019t leave your job \u2014 bills'],
  ['S3 — THE JUDGMENT', 'can\u2019t speak your mind \u2014 judgment'],
  ['S4 — RESPONSIBILITIES', 'can\u2019t follow your dreams \u2014 responsibilities'],
  ['S5 — NOT EVEN THAT', 'can\u2019t even choose when to wake up'],
  ['S6 — NOT FREE', 'so you\u2019re not free, man'],
  ['S7 — THEN: IRON BARS', 'your grandfather\u2019s cage'],
  ['S8 — NOW: GLASS + CHROME', 'yours. prettier. same.'],
  ['S9 — WITH WI-FI.', 'with Wi-Fi.'],
];

export function createPrevizStage() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070c);
  scene.fog = new THREE.FogExp2(0x05070c, 0.045);

  // ---- Light rig: motivated key + mandatory rim + practical (Director v2)
  const key = new THREE.SpotLight(0xdfe8ff, 170.0, 30.0, 0.55, 0.6, 1.6);
  key.position.set(2.5, 7.0, 4.0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0005;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0x46c8ff, 3.2);
  rim.position.set(-4.5, 3.4, -5.5);
  scene.add(rim);
  const hemi = new THREE.HemisphereLight(0x223349, 0x05070c, 0.5);
  scene.add(hemi);
  const practical = new THREE.PointLight(0xffb703, 4.0, 10.0, 1.8);
  practical.position.set(0, 1.2, 1.5);
  scene.add(practical);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(10, 48),
    new THREE.MeshStandardMaterial({ color: 0x0a0d13, roughness: 0.85, metalness: 0.15 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // ---- material library (P1-mini: no flat colors, PBR sets)
  const M = {
    suit: new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.85, metalness: 0.05 }),
    ceramic: new THREE.MeshStandardMaterial({ color: 0x8a8478, roughness: 0.55 }),
    darkLens: new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.25, metalness: 0.4 }),
    hood: new THREE.MeshStandardMaterial({ color: 0x0e1118, roughness: 0.95, side: THREE.DoubleSide }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xb8c2d4, roughness: 0.25, metalness: 0.9 }),
    darkChrome: new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.35, metalness: 0.85 }),
    rust: new THREE.MeshStandardMaterial({ color: 0x6b3a1f, roughness: 1.0, metalness: 0.3 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x2e2119, roughness: 0.8, metalness: 0.05 }),
    paper: new THREE.MeshStandardMaterial({ color: 0xd8d4c8, roughness: 0.9 }),
    paperGlow: new THREE.MeshStandardMaterial({ color: 0xfff2d8, roughness: 0.7, emissive: 0xffd9a0, emissiveIntensity: 0.55 }),
    tape: new THREE.MeshStandardMaterial({ color: 0x3a3f47, roughness: 0.9 }),
    eyeWhite: new THREE.MeshStandardMaterial({ color: 0xe8ecf2, roughness: 0.3 }),
    pupil: new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.2 }),
    gold: new THREE.MeshStandardMaterial({ color: 0x8a6a1f, roughness: 0.5, emissive: 0xffb703, emissiveIntensity: 0.7 }),
    grayBlock: new THREE.MeshStandardMaterial({ color: 0x4a4f58, roughness: 0.9 }),
    ironDark: new THREE.MeshStandardMaterial({ color: 0x1c1f26, roughness: 0.6, metalness: 0.7 }),
    clockFace: new THREE.MeshBasicMaterial({ color: 0xf4f7ff }),
    cyan: new THREE.MeshBasicMaterial({ color: 0x39c6ff }),
    elder: new THREE.MeshStandardMaterial({ color: 0x3a3f47, roughness: 0.95 }),
    fabric: new THREE.MeshStandardMaterial({ color: 0x232936, roughness: 0.95 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9fc4e8, roughness: 0.1, metalness: 0.4, transparent: true, opacity: 0.28 }),
  };

  // ---- Trapped icon (faceless, DARK seeing eyes — he sees, still caged)
  function buildIcon(suitMat) {
    const g = new THREE.Group();
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 1.25, 24), suitMat);
    robe.position.y = 0.625; robe.castShadow = true;
    const cape = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.32, 24), suitMat);
    cape.position.y = 1.16;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.105, 24, 18), M.ceramic);
    skull.position.y = 1.42; skull.castShadow = true;
    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), M.darkLens);
    eL.position.set(-0.04, 1.45, 0.088);
    const eR = eL.clone(); eR.position.x = 0.04;
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.2, 24, 1, true), M.hood);
    hood.position.set(0, 1.58, -0.01);
    const armR = new THREE.Group(); armR.position.set(0.20, 1.12, 0.02);
    const armMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.42, 12), suitMat);
    armMesh.position.y = -0.21;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.045), suitMat);
    hand.position.y = -0.44;
    armR.add(armMesh, hand);
    g.add(robe, cape, skull, eL, eR, hood, armR);
    g.userData.armR = armR;
    return g;
  }
  const figure = buildIcon(M.suit); figure.name = 'TrappedIcon'; scene.add(figure);

  // ---- Elder (stooped, cane)
  const elder = new THREE.Group(); elder.name = 'Elder';
  {
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.30, 1.0, 20), M.elder);
    robe.position.y = 0.5; robe.castShadow = true;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.09, 20, 14), M.ceramic);
    skull.position.set(0, 1.08, 0.08);
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.18, 20, 1, true), M.hood);
    hood.position.set(0, 1.22, 0.06);
    const cane = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.85, 10), M.wood);
    cane.position.set(0.24, 0.42, 0.1);
    elder.add(robe, skull, hood, cane);
    elder.rotation.x = 0.14;
    scene.add(elder);
  }

  // ---- Modern chrome cage (S1/S8) + FG bars (S1) + room cage (S6) + rust cage (S7)
  function barWall(n, spread, h, r, mat, tilt) {
    const g = new THREE.Group();
    for (let k = 0; k < n; k++) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 12), mat);
      b.position.set((k - (n - 1) / 2) * spread, h / 2, 0);
      if (tilt) b.rotation.z = ((k * 37) % 5 - 2) * 0.012;
      b.castShadow = true;
      g.add(b);
    }
    const railT = new THREE.Mesh(new THREE.BoxGeometry(n * spread + 0.1, 0.06, 0.08), mat);
    railT.position.y = h;
    const railB = railT.clone(); railB.position.y = 0.03;
    g.add(railT, railB);
    return g;
  }
  const cageModern = new THREE.Group(); cageModern.name = 'CageModern';
  {
    const front = barWall(9, 0.22, 2.2, 0.02, M.chrome, false);
    front.position.z = 0.8;
    const back = barWall(9, 0.22, 2.2, 0.02, M.chrome, false);
    back.position.z = -0.8;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.1), M.glass);
    glass.position.set(1.0, 1.05, 0); glass.rotation.y = -Math.PI / 2;
    cageModern.add(front, back, glass); scene.add(cageModern);
  }
  const fgBars = new THREE.Group(); fgBars.name = 'FGBars';
  [-0.35, 0.05, 0.45].forEach((x) => {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 3.2, 12), M.darkChrome);
    b.position.set(x, 1.4, 0); fgBars.add(b);
  });
  fgBars.position.set(0, 0, 1.2); scene.add(fgBars);
  const roomCage = new THREE.Group(); roomCage.name = 'RoomCage';
  {
    const back = barWall(11, 0.3, 2.6, 0.025, M.darkChrome, false); back.position.set(0, 0, -1.6);
    const left = barWall(9, 0.3, 2.6, 0.025, M.darkChrome, false); left.rotation.y = Math.PI / 2; left.position.set(-1.7, 0, 0);
    const right = barWall(9, 0.3, 2.6, 0.025, M.darkChrome, false); right.rotation.y = Math.PI / 2; right.position.set(1.7, 0, 0);
    roomCage.add(back, left, right); scene.add(roomCage);
  }
  const cageOld = new THREE.Group(); cageOld.name = 'CageOld';
  {
    const front = barWall(7, 0.24, 1.9, 0.028, M.rust, true); front.position.z = 0.7;
    const back = barWall(7, 0.24, 1.9, 0.028, M.rust, true); back.position.z = -0.7;
    cageOld.add(front, back); scene.add(cageOld);
  }

  // ---- Desk + bills + job chain (S2)
  const desk = new THREE.Group(); desk.name = 'Desk';
  {
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.05, 0.5), M.wood);
    top.position.y = 0.72; top.castShadow = true;
    desk.add(top);
    [[-0.42, -0.2], [0.42, -0.2], [-0.42, 0.2], [0.42, 0.2]].forEach(([x, z]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 0.05), M.wood);
      leg.position.set(x, 0.36, z); desk.add(leg);
    });
    const billPos = [[-0.25, 0.0, 0.3], [0.05, 0.02, -0.5], [0.3, 0.04, 0.9], [-0.05, 0.06, 1.4], [0.18, 0.08, -1.1]];
    billPos.forEach(([x, dy, rot], k) => {
      const bill = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.006, 0.3), k === 2 ? M.paperGlow : M.paper);
      bill.position.set(x, 0.75 + dy, (k % 2) * 0.1 - 0.05);
      bill.rotation.y = rot; desk.add(bill);
    });
    scene.add(desk);
  }
  function makeChain(a, b, n, mat) {
    const g = new THREE.Group();
    for (let k = 0; k < n; k++) {
      const t = n === 1 ? 0 : k / (n - 1);
      const link = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.012, 8, 16), mat);
      link.position.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * 0.05, a[2] + (b[2] - a[2]) * t);
      link.rotation.y = (k % 2) * Math.PI / 2;
      g.add(link);
    }
    return g;
  }

  // ---- Eye wall + mouth tape (S3)
  const eyeWall = new THREE.Group(); eyeWall.name = 'EyeWall';
  {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.2), new THREE.MeshStandardMaterial({ color: 0x0a0d13, roughness: 0.95 }));
    panel.position.set(0, 1.3, -1.25); eyeWall.add(panel);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) {
      const eye = new THREE.Group();
      const w = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), M.eyeWhite);
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), M.pupil);
      p.position.z = 0.055; p.scale.z = 0.6;
      eye.add(w, p);
      eye.position.set((c - 2) * 0.42, 0.85 + r * 0.42, -1.2);
      eyeWall.add(eye);
    }
    scene.add(eyeWall);
  }
  const tape = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.032, 0.012), M.tape);
  tape.position.set(0, 1.36, 0.1); scene.add(tape);

  // ---- Fork road + crates + ankle weights (S4)
  const forkRoad = new THREE.Group(); forkRoad.name = 'ForkRoad';
  {
    const gold = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 4.0), M.gold);
    gold.rotation.x = -Math.PI / 2; gold.rotation.z = 0.35; gold.position.set(-1.0, 0.01, -1.6);
    const gray = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 4.0), M.grayBlock);
    gray.rotation.x = -Math.PI / 2; gray.rotation.z = -0.35; gray.position.set(1.0, 0.01, -1.6);
    forkRoad.add(gold, gray);
    [[-0.9, 0.25, -1.1, 0.1], [-0.35, 0.25, -1.35, -0.2], [-0.62, 0.75, -1.2, 0.5]].forEach(([x, y, z, rot]) => {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), M.grayBlock);
      crate.position.set(x, y, z); crate.rotation.y = rot; crate.castShadow = true;
      forkRoad.add(crate);
    });
    scene.add(forkRoad);
  }
  const weights = new THREE.Group(); weights.name = 'Weights';
  {
    const w1 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), M.ironDark);
    w1.position.set(0.55, 0.15, 0.25); w1.castShadow = true;
    const w2 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), M.ironDark);
    w2.position.set(-0.5, 0.16, 0.3); w2.castShadow = true;
    weights.add(w1, w2); scene.add(weights);
  }

  // ---- Alarm clock (S5)
  const alarm = new THREE.Group(); alarm.name = 'Alarm';
  {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 32), M.ironDark);
    body.rotation.x = Math.PI / 2; body.position.y = 0.5; body.castShadow = true;
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.13, 32), M.clockFace);
    face.position.set(0, 0.5, 0.051);
    const bellL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), M.chrome);
    bellL.position.set(-0.11, 0.68, 0);
    const bellR = bellL.clone(); bellR.position.x = 0.11;
    const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.07, 0.03), M.chrome);
    hammer.position.set(0, 0.7, 0);
    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8), M.chrome);
    legL.position.set(-0.09, 0.32, 0); legL.rotation.z = 0.3;
    const legR = legL.clone(); legR.position.x = 0.09; legR.rotation.z = -0.3;
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.24, 0.4), M.wood);
    stand.position.y = 0.12;
    alarm.add(body, face, bellL, bellR, hammer, legL, legR, stand);
    [[0.26, 0.4], [0.38, 0.22]].forEach(([r, op]) => {
      const w = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.008, 8, 40),
        new THREE.MeshBasicMaterial({ color: 0xf4f7ff, transparent: true, opacity: op })
      );
      w.position.set(0, 0.55, 0); alarm.add(w);
    });
    scene.add(alarm);
  }

  // ---- Bed (S6)
  const bed = new THREE.Group(); bed.name = 'Bed';
  {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 1.7), M.wood);
    frame.position.y = 0.15;
    const mat = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.12, 1.6), M.fabric);
    mat.position.y = 0.32;
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.1, 0.3), M.paper);
    pillow.position.set(0, 0.4, -0.6);
    bed.add(frame, mat, pillow); scene.add(bed);
  }

  // ---- Wi-Fi glyph + dark bars (S9)
  const wifi = new THREE.Group(); wifi.name = 'Wifi';
  {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), M.cyan);
    wifi.add(dot);
    [0.09, 0.155, 0.22].forEach((r) => {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(r, 0.016, 10, 32, Math.PI / 2), M.cyan);
      arc.rotation.z = Math.PI / 4;
      arc.position.y = 0.01;
      wifi.add(arc);
    });
    wifi.position.set(0, 1.2, 0.06);
    scene.add(wifi);
  }
  const wifiBars = barWall(5, 0.24, 2.4, 0.028, M.darkChrome, false);
  wifiBars.name = 'WifiBars'; scene.add(wifiBars);

  // chains (built per staging need, endpoints fixed here)
  const chainJob = makeChain([0.05, 0.68, 0.12], [0.62, 0.12, 0.25], 7, M.chrome);
  chainJob.name = 'ChainJob'; scene.add(chainJob);
  const chainAnkle = makeChain([0.12, 0.12, 0.35], [0.55, 0.28, 0.25], 6, M.ironDark);
  chainAnkle.name = 'ChainAnkle'; scene.add(chainAnkle);

  const CAM = {};
  function stageShot(i) {
    // reset all
    [figure, elder, cageModern, fgBars, roomCage, cageOld, desk, chainJob, eyeWall, tape,
      forkRoad, weights, chainAnkle, alarm, bed, wifi, wifiBars].forEach((o) => { o.visible = false; });
    figure.position.set(0, 0, 0); figure.rotation.set(0, 0, 0);
    figure.userData.armR.rotation.set(0, 0, 0);
    key.color.setHex(0xdfe8ff); key.intensity = 170.0;
    rim.color.setHex(0x46c8ff); rim.intensity = 3.2;
    practical.color.setHex(0xffb703); practical.intensity = 4.0;
    practical.position.set(0, 1.2, 1.5);
    switch (i) {
      case 0: // S1 hook: through the bars
        figure.visible = true; fgBars.visible = true;
        figure.position.set(0, 0, -0.4);
        figure.rotation.y = -0.15;
        figure.userData.armR.rotation.x = -0.5;
        practical.color.setHex(0x46c8ff); practical.intensity = 5.0;
        practical.position.set(0, 1.4, -1.5);
        Object.assign(CAM, { pos: [0.3, 1.4, 2.2], look: [0, 1.15, -0.4], fov: 40 });
        break;
      case 1: // S2 job: desk + bills + chain
        figure.visible = true; desk.visible = true; chainJob.visible = true;
        figure.position.set(-0.35, 0, 0);
        figure.rotation.y = 0.9;
        figure.userData.armR.rotation.x = -0.7;
        desk.position.set(0.45, 0, 0.1);
        practical.color.setHex(0xffd9a0); practical.intensity = 12.0;
        practical.position.set(0.45, 1.2, 0.1);
        Object.assign(CAM, { pos: [1.7, 1.45, 2.4], look: [0.05, 0.7, 0], fov: 40 });
        break;
      case 2: // S3 judgment: sealed mouth + eye wall
        figure.visible = true; eyeWall.visible = true; tape.visible = true;
        figure.position.set(0, 0, 0.4);
        figure.rotation.y = 0;
        tape.position.set(0, 1.36, 0.5);
        practical.color.setHex(0xe8edf5); practical.intensity = 9.0;
        practical.position.set(0, 2.2, 0.4);
        Object.assign(CAM, { pos: [0, 1.4, 2.5], look: [0, 1.28, 0.2], fov: 38 });
        break;
      case 3: // S4 responsibilities: blocked gold road + weights
        figure.visible = true; forkRoad.visible = true; weights.visible = true; chainAnkle.visible = true;
        figure.position.set(0, 0, 0.3);
        figure.rotation.y = 1.1;
        practical.color.setHex(0xffb703); practical.intensity = 10.0;
        practical.position.set(-1.0, 0.6, -1.6);
        Object.assign(CAM, { pos: [3.2, 2.3, 2.7], look: [-0.5, 0.3, -0.9], fov: 44 });
        break;
      case 4: // S5 alarm ECU
        alarm.visible = true;
        practical.color.setHex(0xffffff); practical.intensity = 6.0;
        practical.position.set(0, 0.6, 0.5);
        rim.color.setHex(0xc9d4e8);
        Object.assign(CAM, { pos: [0.2, 0.62, 1.6], look: [0, 0.52, 0], fov: 32 });
        break;
      case 5: // S6 verdict: the room IS the cage
        figure.visible = true; roomCage.visible = true; bed.visible = true; desk.visible = true;
        figure.position.set(0.4, 0, 0.2);
        figure.rotation.y = -0.6;
        bed.position.set(-0.85, 0, -0.7);
        desk.position.set(0.9, 0, -0.9);
        desk.rotation.y = -0.4;
        practical.color.setHex(0xe8edf5); practical.intensity = 8.0;
        practical.position.set(0, 2.2, 0);
        Object.assign(CAM, { pos: [0.5, 2.6, 4.4], look: [0, 0.7, -0.3], fov: 46 });
        break;
      case 6: // S7 THEN: rust cage + elder (SAME cam as S8)
        elder.visible = true; cageOld.visible = true;
        elder.position.set(0, 0, -0.1);
        key.color.setHex(0xffd9b0); key.intensity = 120.0;
        rim.color.setHex(0x7a4a22); rim.intensity = 3.6;
        practical.color.setHex(0xb26a35); practical.intensity = 11.0;
        practical.position.set(-1.2, 1.6, 1.0);
        Object.assign(CAM, { pos: [1.35, 1.35, 2.6], look: [0, 0.95, -0.1], fov: 40 });
        break;
      case 7: // S8 NOW: chrome cage + icon, mirror pose
        figure.visible = true; cageModern.visible = true;
        figure.position.set(0, 0, -0.1);
        figure.rotation.y = 0;
        figure.userData.armR.rotation.x = -0.5;
        practical.color.setHex(0x9fc4e8); practical.intensity = 11.0;
        practical.position.set(-1.2, 1.6, 1.0);
        rim.color.setHex(0x39c6ff); rim.intensity = 4.0;
        Object.assign(CAM, { pos: [1.35, 1.35, 2.6], look: [0, 0.95, -0.1], fov: 40 });
        break;
      default: // S9 punch: Wi-Fi blazing on dark bars
        wifi.visible = true; wifiBars.visible = true;
        wifi.scale.set(0.72, 0.72, 0.72);
        key.intensity = 60.0;
        rim.color.setHex(0x39c6ff); rim.intensity = 4.5;
        practical.color.setHex(0x39c6ff); practical.intensity = 16.0;
        practical.position.set(0, 1.2, 0.6);
        Object.assign(CAM, { pos: [0, 1.2, 1.9], look: [0, 1.2, 0], fov: 30 });
        break;
    }
    return CAM;
  }

  return { scene, stageShot };
}
