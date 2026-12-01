/**
 * Monarch V8.0 Autonomous Ultra — Bespoke 3D Anatomical Burmese Python (`Python bivittatus`),
 * Unfused Mandible + Viscoelastic 43% Intermandibular Skin, Swinging Quadrate Skull Osteology,
 * Recurved Hook Teeth & Cartilage-Ringed Glottis Windpipe Snorkel Engine!
 *
 * Scientific Reference:
 *   Jayne, B. C., Bamberger, A. L., Mader, D. R., & Bartoszek, I. A. (2022).
 *   "Scaling of Gape and Prey Size in Burmese Pythons and Brown Tree Snakes",
 *   Integrative Organismal Biology, 4(1), obac033.
 */
import * as THREE from 'three';

/**
 * Generates high-detail procedural PBR Albedo + Tangent-Space Scale Normal Map + Wet Mucosa Textures!
 */
export function createPythonTexturesV8() {
  // 1. Burmese Python (`Python bivittatus`) Giraffe-Blotch Scale Albedo + Hexagonal Scale Bump/Normal
  const size = 512;
  const albCanvas = document.createElement('canvas');
  albCanvas.width = size;
  albCanvas.height = size;
  const ctx = albCanvas.getContext('2d');

  // Warm tan-olive base hide
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0.0, '#c8ab76');
  grad.addColorStop(0.5, '#9f8252');
  grad.addColorStop(1.0, '#d8c396');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Iconic dark espresso-mahogany giraffe saddle blotches with golden-cream borders!
  const blotches = [
    [90, 95, 72, 48], [250, 80, 84, 52], [415, 100, 76, 46],
    [45, 225, 65, 44], [185, 215, 88, 56], [345, 230, 82, 50],
    [110, 355, 80, 52], [275, 350, 90, 54], [435, 365, 68, 46],
    [195, 465, 78, 42], [370, 470, 74, 40],
  ];
  for (const [bx, by, rx, ry] of blotches) {
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(Math.sin(bx * 0.05) * 0.28);
    // Cream-gold border halo
    ctx.fillStyle = '#e5cf9c';
    ctx.beginPath();
    ctx.ellipse(0, 0, rx + 7, ry + 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Dark mahogany-chocolate center
    ctx.fillStyle = '#2d1c11';
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    // Rich warm umber inner sheen
    ctx.fillStyle = '#472d1b';
    ctx.beginPath();
    ctx.ellipse(-rx * 0.12, -ry * 0.12, rx * 0.68, ry * 0.64, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Overlapping diamond dermal scale outlines on albedo + height buffer for tangent normal map!
  const nrmCanvas = document.createElement('canvas');
  nrmCanvas.width = size;
  nrmCanvas.height = size;
  const nctx = nrmCanvas.getContext('2d');
  const nImg = nctx.createImageData(size, size);
  const hGrid = new Float32Array(size * size);

  const scaleCols = 28;
  const scaleRows = 32;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gy = (y / size) * scaleRows;
      const row = Math.floor(gy);
      const gx = (x / size) * scaleCols + (row % 2) * 0.5;
      const fx = (gx - Math.floor(gx)) - 0.5;
      const fy = (gy - row) - 0.5;
      // Diamond imbricate reptile scale dome
      const d = Math.abs(fx) * 1.25 + Math.abs(fy) * 1.25;
      const dome = Math.max(0.0, 1.0 - d * d * 1.45);
      hGrid[y * size + x] = dome;
    }
  }

  // Convert height field -> RGB tangent-space normal map + subtle scalegroove shading on albedo!
  const albImg = ctx.getImageData(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (hGrid[y * size + xp] - hGrid[y * size + xm]) * 2.4;
      const dy = (hGrid[yp * size + x] - hGrid[ym * size + x]) * 2.4;
      let nx = -dx, ny = -dy, nz = 1.0;
      const inv = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= inv; ny *= inv; nz *= inv;

      const idx = (y * size + x) * 4;
      nImg.data[idx + 0] = Math.round((nx * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      const shade = 0.78 + 0.26 * hGrid[y * size + x];
      albImg.data[idx + 0] = Math.min(255, Math.round(albImg.data[idx + 0] * shade));
      albImg.data[idx + 1] = Math.min(255, Math.round(albImg.data[idx + 1] * shade));
      albImg.data[idx + 2] = Math.min(255, Math.round(albImg.data[idx + 2] * shade));
    }
  }
  ctx.putImageData(albImg, 0, 0);
  nctx.putImageData(nImg, 0, 0);

  const pythonAlbedo = new THREE.CanvasTexture(albCanvas);
  pythonAlbedo.wrapS = pythonAlbedo.wrapT = THREE.RepeatWrapping;
  pythonAlbedo.colorSpace = THREE.SRGBColorSpace;

  const pythonNormal = new THREE.CanvasTexture(nrmCanvas);
  pythonNormal.wrapS = pythonNormal.wrapT = THREE.RepeatWrapping;

  // 2. Vascularized Wet Pink Oral Mucosa & Stretchy Intermandibular Skin Texture!
  const mucCanvas = document.createElement('canvas');
  mucCanvas.width = 256;
  mucCanvas.height = 256;
  const mctx = mucCanvas.getContext('2d');
  const mGrad = mctx.createLinearGradient(0, 0, 256, 256);
  mGrad.addColorStop(0.0, '#c96b72');
  mGrad.addColorStop(0.5, '#de868c');
  mGrad.addColorStop(1.0, '#b55660');
  mctx.fillStyle = mGrad;
  mctx.fillRect(0, 0, 256, 256);
  // Subtle longitudinal elastic pleats & fine capillaries
  for (let i = 0; i < 36; i++) {
    mctx.strokeStyle = i % 3 === 0 ? 'rgba(135, 32, 45, 0.28)' : 'rgba(255, 205, 208, 0.22)';
    mctx.lineWidth = 1.5;
    mctx.beginPath();
    const x0 = (i / 36) * 256;
    mctx.moveTo(x0, 0);
    mctx.bezierCurveTo(x0 + 8, 85, x0 - 8, 170, x0, 256);
    mctx.stroke();
  }
  const mucosaTex = new THREE.CanvasTexture(mucCanvas);
  mucosaTex.wrapS = mucosaTex.wrapT = THREE.RepeatWrapping;
  mucosaTex.colorSpace = THREE.SRGBColorSpace;

  // 4. Dappled Mammalian Fur Albedo & Hair-Strand Normal Map (for Swallowed Prey Carcass!)
  const furCanvas = document.createElement('canvas');
  furCanvas.width = 512;
  furCanvas.height = 512;
  const fctx = furCanvas.getContext('2d');
  fctx.fillStyle = '#5a3e28';
  fctx.fillRect(0, 0, 512, 512);
  let fSeed = 91827;
  const frand = () => {
    fSeed = (fSeed * 1664525 + 1013904223) >>> 0;
    return fSeed / 4294967296;
  };
  for (let i = 0; i < 6500; i++) {
    const fx = frand() * 512;
    const fy = frand() * 512;
    const len = 10 + frand() * 18;
    const shade = frand();
    fctx.strokeStyle = shade > 0.72 ? 'rgba(168,128,92,0.55)' : shade > 0.35 ? 'rgba(98,68,44,0.65)' : 'rgba(42,27,16,0.65)';
    fctx.lineWidth = 1.2 + frand() * 1.4;
    fctx.beginPath();
    fctx.moveTo(fx, fy);
    fctx.lineTo(fx + (frand() - 0.5) * 4, fy + len);
    fctx.stroke();
  }
  const furTex = new THREE.CanvasTexture(furCanvas);
  furTex.wrapS = furTex.wrapT = THREE.RepeatWrapping;
  furTex.repeat.set(3, 3);
  furTex.colorSpace = THREE.SRGBColorSpace;

  // 5. Mossy Everglades Peat & Fallen Cypress Needles Ground Texture
  const peatCanvas = document.createElement('canvas');
  peatCanvas.width = 512;
  peatCanvas.height = 512;
  const pctx = peatCanvas.getContext('2d');
  pctx.fillStyle = '#2d331f';
  pctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4800; i++) {
    const px = frand() * 512;
    const py = frand() * 512;
    const r = 2 + frand() * 11;
    const pick = frand();
    pctx.fillStyle = pick > 0.65 ? 'rgba(68,88,38,0.42)' : pick > 0.32 ? 'rgba(58,46,30,0.48)' : 'rgba(28,34,20,0.52)';
    pctx.beginPath();
    pctx.ellipse(px, py, r, r * 0.6, frand() * Math.PI, 0, Math.PI * 2);
    pctx.fill();
  }
  const peatTex = new THREE.CanvasTexture(peatCanvas);
  peatTex.wrapS = peatTex.wrapT = THREE.RepeatWrapping;
  peatTex.repeat.set(6, 6);
  peatTex.colorSpace = THREE.SRGBColorSpace;

  // 6. Soft Radial Gaussian Breath-Mist Sprite Texture (prevents square gl.POINTS blocks!)
  const mistCanvas = document.createElement('canvas');
  mistCanvas.width = 64;
  mistCanvas.height = 64;
  const msCtx = mistCanvas.getContext('2d');
  const radG = msCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
  radG.addColorStop(0.0, 'rgba(224, 248, 255, 0.95)');
  radG.addColorStop(0.45, 'rgba(165, 243, 252, 0.42)');
  radG.addColorStop(1.0, 'rgba(165, 243, 252, 0.0)');
  msCtx.fillStyle = radG;
  msCtx.fillRect(0, 0, 64, 64);
  const mistSpriteTex = new THREE.CanvasTexture(mistCanvas);

  return { pythonAlbedo, pythonNormal, mucosaTex, furTex, peatTex, mistSpriteTex };
}

/**
 * Builds a single backward-curved recurved snake hook tooth (`hooks, not cutlery`)!
 */
function createRecurvedHookToothGeo(length = 0.042, baseRadius = 0.0055) {
  const pts = [];
  const segs = 10;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    // Curves downward (-Y) and sharply BACKWARD (-Z into the throat!)
    const y = -Math.sin(u * 1.15) * length * 0.78;
    const z = -(1.0 - Math.cos(u * 1.25)) * length * 0.85;
    pts.push(new THREE.Vector3(0, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 12, baseRadius, 8, false);
  const pos = geo.attributes.position;
  // Taper smoothly to a needle-sharp ivory point!
  for (let i = 0; i < pos.count; i++) {
    const ringIdx = Math.floor(i / 9);
    const u = Math.min(1.0, ringIdx / 12);
    const c = curve.getPointAt(u);
    const taper = Math.max(0.04, Math.pow(1.0 - u, 0.85));
    pos.setXYZ(
      i,
      c.x + (pos.getX(i) - c.x) * taper,
      c.y + (pos.getY(i) - c.y) * taper,
      c.z + (pos.getZ(i) - c.z) * taper
    );
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the Hero Articulated Burmese Python Head, Muscular Coiled Body, Unfused Left/Right Mandibles,
 * Dynamic 43% Stretchy Intermandibular Skin, Recurved Hook Teeth, Mammalian Prey & Protruding
 * Cartilage-Ringed Glottis Windpipe Snorkel!
 */
export function createHeroBurmesePythonRigV8(textures) {
  const root = new THREE.Group();
  root.name = 'HeroBurmesePythonV8';

  const scaleMat = new THREE.MeshStandardMaterial({
    map: textures.pythonAlbedo,
    normalMap: textures.pythonNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.34,
    metalness: 0.04,
  });

  const bellyScaleMat = new THREE.MeshStandardMaterial({
    color: 0xdccaa2,
    normalMap: textures.pythonNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.38,
  });

  const mucosaMat = new THREE.MeshStandardMaterial({
    map: textures.mucosaTex,
    roughness: 0.20,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  // Stretchy Intermandibular Chin Skin Material (supports emissive tension highlight in Act 6!)
  const stretchySkinMat = new THREE.MeshStandardMaterial({
    map: textures.mucosaTex,
    color: 0xd98a88,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0.0,
    roughness: 0.26,
    side: THREE.DoubleSide,
  });

  const toothMat = new THREE.MeshStandardMaterial({
    color: 0xf7f2e4,
    roughness: 0.16,
  });

  const cartilageMat = new THREE.MeshStandardMaterial({
    color: 0xf2efe6,
    emissive: new THREE.Color(0x38bdf8),
    emissiveIntensity: 0.15,
    roughness: 0.28,
  });

  // 1. Sinuous Muscular 4.4-Meter Coiled Body Behind the Neck (`z < 0`, head faces `+Z`!)
  const bodyWaypoints = [
    new THREE.Vector3( 0.00,  0.16, -0.18), // Neck behind skull
    new THREE.Vector3(-0.18,  0.13, -0.72),
    new THREE.Vector3(-0.62,  0.11, -1.35),
    new THREE.Vector3(-0.35,  0.10, -2.05),
    new THREE.Vector3( 0.48,  0.11, -2.35),
    new THREE.Vector3( 0.92,  0.10, -1.68),
    new THREE.Vector3( 0.65,  0.09, -0.95),
    new THREE.Vector3( 1.18,  0.07, -0.45),
    new THREE.Vector3( 1.55,  0.05, -1.15),
  ];
  const bodyCurve = new THREE.CatmullRomCurve3(bodyWaypoints);
  const bodySegs = 140;
  const bodyRadSegs = 24;
  const bodyGeo = new THREE.TubeGeometry(bodyCurve, bodySegs, 0.145, bodyRadSegs, false);
  const bPos = bodyGeo.attributes.position;
  const bUv = bodyGeo.attributes.uv;
  for (let i = 0; i < bPos.count; i++) {
    const ring = Math.floor(i / (bodyRadSegs + 1));
    const u = Math.min(1.0, ring / bodySegs);
    const c = bodyCurve.getPointAt(u);
    // Muscular girth profile: thick mid-body, slightly narrower neck, tapered tail!
    const girth = u < 0.08
      ? THREE.MathUtils.lerp(0.76, 1.02, u / 0.08)
      : Math.pow(Math.max(0.08, 1.0 - Math.max(0.0, (u - 0.35) / 0.65)), 0.72);
    const vx = bPos.getX(i) - c.x;
    const vy = bPos.getY(i) - c.y;
    const vz = bPos.getZ(i) - c.z;
    // Slight ventral flattening so the belly rests naturally on mossy ground!
    bPos.setXYZ(i, c.x + vx * girth * 1.12, c.y + vy * girth * 0.86, c.z + vz * girth * 1.12);
    bUv.setXY(i, u * 14.0, (i % (bodyRadSegs + 1)) / bodyRadSegs * 2.0);
  }
  bodyGeo.computeVertexNormals();
  const bodyMesh = new THREE.Mesh(bodyGeo, scaleMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  root.add(bodyMesh);

  // 2. Articulated Head Pivot (`headPivot` at `(0, 0.22, 0)` facing `+Z`)
  const headPivot = new THREE.Group();
  headPivot.position.set(0.0, 0.22, 0.0);
  root.add(headPivot);

  // Upper Cranium / Snout Group (`upperJawGroup`)
  const upperJawGroup = new THREE.Group();
  headPivot.add(upperJawGroup);

  // Sculpted Wedge-Shaped Burmese Python Upper Head (`width = 0.22m` resting head width!)
  const headGeo = new THREE.SphereGeometry(0.14, 36, 24);
  const hp = headGeo.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    let x = hp.getX(i);
    let y = hp.getY(i);
    let z = hp.getZ(i);
    // Elongate snout along +Z (`z in [-0.16 .. +0.26]`), flatten ventral palate (`y >= -0.015`)
    const zNorm = (z / 0.14) * 0.5 + 0.5; // 0 at rear, 1 at snout tip
    const widthProfile = zNorm < 0.35
      ? THREE.MathUtils.lerp(0.82, 1.12, zNorm / 0.35) // Wide temporal/quadrate cheeks at rear!
      : THREE.MathUtils.lerp(1.12, 0.48, (zNorm - 0.35) / 0.65); // Tapered blunt python snout!
    x *= widthProfile * 0.86;
    z = (zNorm - 0.32) * 0.40;
    y = y < 0 ? y * 0.18 : y * (0.58 - zNorm * 0.16);
    hp.setXYZ(i, x, y, z);
  }
  headGeo.computeVertexNormals();
  const upperHeadMesh = new THREE.Mesh(headGeo, scaleMat);
  upperHeadMesh.castShadow = true;
  upperJawGroup.add(upperHeadMesh);

  // Oral Roof Palate Mucosa lining underneath upper head
  const palateMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.18, 0.34, 8, 8).rotateX(Math.PI * 0.5),
    mucosaMat
  );
  palateMesh.position.set(0, -0.008, 0.06);
  upperJawGroup.add(palateMesh);

  // Golden-Amber Reptile Eyes with Vertical Slit Pupils + Supraocular Brow Scales!
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xd49b2a, roughness: 0.08, });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x050505 });
  [-1, 1].forEach((side) => {
    const eyeGrp = new THREE.Group();
    eyeGrp.position.set(side * 0.082, 0.044, 0.095);
    const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.019, 18, 14), eyeMat);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.030, 0.012), pupilMat);
    slit.position.set(side * 0.014, 0, 0.006);
    eyeGrp.add(eyeball, slit);
    upperJawGroup.add(eyeGrp);

    // Iconic Burmese Python Infrared Labial Heat-Sensing Pits along upper lip!
    for (let p = 0; p < 5; p++) {
      const pit = new THREE.Mesh(
        new THREE.SphereGeometry(0.0055, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0x1a0d0a, roughness: 0.7 })
      );
      const pu = p / 4;
      pit.position.set(side * THREE.MathUtils.lerp(0.078, 0.036, pu), -0.004, THREE.MathUtils.lerp(0.12, 0.245, pu));
      upperJawGroup.add(pit);
    }
  });

  // Upper Recurved Hook Teeth: Outer Maxillary Row + Inner Pterygoid-Palatine Walking Rows!
  const hookGeo = createRecurvedHookToothGeo(0.036, 0.0048);
  const leftPterygoidBar = new THREE.Group();
  const rightPterygoidBar = new THREE.Group();
  upperJawGroup.add(leftPterygoidBar, rightPterygoidBar);

  [-1, 1].forEach((side) => {
    const pBar = side < 0 ? leftPterygoidBar : rightPterygoidBar;
    for (let t = 0; t < 7; t++) {
      const u = t / 6;
      // Outer maxillary hook tooth
      const tm = new THREE.Mesh(hookGeo, toothMat);
      tm.position.set(side * THREE.MathUtils.lerp(0.088, 0.044, u), -0.006, THREE.MathUtils.lerp(-0.02, 0.21, u));
      upperJawGroup.add(tm);

      // Inner palatine-pterygoid ratchet tooth!
      const tp = new THREE.Mesh(hookGeo, toothMat);
      tp.scale.setScalar(0.92);
      tp.position.set(side * THREE.MathUtils.lerp(0.042, 0.024, u), -0.008, THREE.MathUtils.lerp(-0.04, 0.18, u));
      pBar.add(tp);
    }
  });

  // 3. UNFUSED LEFT & RIGHT LOWER MANDIBLES + SWINGING QUADRATE CORNER PIVOTS!
  const leftQuadratePivot = new THREE.Group();
  const rightQuadratePivot = new THREE.Group();
  leftQuadratePivot.position.set(-0.095, 0.015, -0.105);
  rightQuadratePivot.position.set( 0.095, 0.015, -0.105);
  headPivot.add(leftQuadratePivot, rightQuadratePivot);

  const leftMandible = new THREE.Group();
  const rightMandible = new THREE.Group();
  leftQuadratePivot.add(leftMandible);
  rightQuadratePivot.add(rightMandible);

  function buildMandibleHalf(side) {
    const grp = side < 0 ? leftMandible : rightMandible;
    // Curved muscular jaw ramus extending from quadrate corner (`z = 0`) to unfused chin tip (`z = +0.33`)!
    const ramusCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, -0.035, 0.0),
      new THREE.Vector3(-side * 0.012, -0.048, 0.12),
      new THREE.Vector3(-side * 0.032, -0.045, 0.24),
      new THREE.Vector3(-side * 0.056, -0.036, 0.33), // Unfused anterior tip (leaves a clear gap at chin!)
    ]);
    const ramusGeo = new THREE.TubeGeometry(ramusCurve, 24, 0.024, 12, false);
    const ramusMesh = new THREE.Mesh(ramusGeo, bellyScaleMat);
    ramusMesh.castShadow = true;
    grp.add(ramusMesh);

    // Glistening pink mucosal gum ridge on top of lower jaw + backward-curved dentary hook teeth!
    const gumGeo = new THREE.TubeGeometry(ramusCurve, 20, 0.018, 10, false);
    const gumMesh = new THREE.Mesh(gumGeo, mucosaMat);
    gumMesh.position.y = 0.012;
    grp.add(gumMesh);

    // Smooth anatomical rounded caps on anterior unfused chin tips (zero hollow open tube ends!)
    const tipPt = ramusCurve.getPointAt(1.0);
    const chinCap = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 12), bellyScaleMat);
    chinCap.position.copy(tipPt);
    const gumCap = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 10), mucosaMat);
    gumCap.position.set(tipPt.x, tipPt.y + 0.012, tipPt.z);
    grp.add(chinCap, gumCap);

    for (let t = 0; t < 6; t++) {
      const pt = ramusCurve.getPointAt(0.22 + (t / 5) * 0.72);
      const dt = new THREE.Mesh(hookGeo, toothMat);
      dt.scale.setScalar(0.84);
      // Lower teeth curve UP (+Y) and BACKWARD (-Z)!
      dt.rotation.z = Math.PI;
      dt.position.set(pt.x, pt.y + 0.018, pt.z);
      grp.add(dt);
    }

    // Track 5 medial attachment nodes along this jaw half so the stretchy 43% skin mesh bridges them live!
    const medialNodes = [];
    for (let k = 0; k < 5; k++) {
      const n = new THREE.Object3D();
      const pt = ramusCurve.getPointAt(0.15 + (k / 4) * 0.85);
      n.position.set(pt.x, pt.y + 0.005, pt.z);
      grp.add(n);
      medialNodes.push(n);
    }
    return medialNodes;
  }

  const leftMedialNodes = buildMandibleHalf(-1);
  const rightMedialNodes = buildMandibleHalf(1);

  // 4. DYNAMIC VISCOELASTIC INTERMANDIBULAR SKIN & LIGAMENT MESH (THE 43% STRETCHY SKIN!)
  // Bridges `leftMedialNodes[0..4]` <-> `rightMedialNodes[0..4]` in `headPivot` local space every frame!
  const skinCols = 8;
  const skinRows = 5;
  const stretchySkinGeo = new THREE.PlaneGeometry(1, 1, skinCols - 1, skinRows - 1);
  const stretchySkinMesh = new THREE.Mesh(stretchySkinGeo, stretchySkinMat);
  stretchySkinMesh.receiveShadow = true;
  headPivot.add(stretchySkinMesh);

  // 5. THE HERO GLOTTIS & TRACHEAL WINDPIPE SNORKEL WITH CARTILAGE RINGS!
  // Sits far forward on the floor of the mouth and pushes forward/outward past the prey to breathe!
  const snorkelGroup = new THREE.Group();
  snorkelGroup.name = 'GlottisWindpipeSnorkelV8';
  snorkelGroup.position.set(0.032, -0.068, 0.16);
  headPivot.add(snorkelGroup);

  const tracheaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.025, -0.022, -0.22),
    new THREE.Vector3(-0.010, -0.012, -0.08),
    new THREE.Vector3( 0.000,  0.000,  0.05),
    new THREE.Vector3( 0.008,  0.010,  0.145), // Protruding forward snorkel nozzle!
  ]);
  const sheathMat = new THREE.MeshStandardMaterial({
    color: 0xe2828a,
    roughness: 0.18,
    transparent: true,
    opacity: 0.88,
  });
  const sheathMesh = new THREE.Mesh(new THREE.TubeGeometry(tracheaCurve, 28, 0.021, 16, false), sheathMat);
  snorkelGroup.add(sheathMesh);

  // 14 Sculpted Ivory-White C-Shaped Hyaline Cartilage Rings inside the Trachea!
  const cartilageRings = [];
  for (let r = 0; r < 14; r++) {
    const u = 0.08 + (r / 13) * 0.86;
    const pt = tracheaCurve.getPointAt(u);
    const tan = tracheaCurve.getTangentAt(u);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.0185, 0.0034, 10, 22, Math.PI * 1.72), // C-shaped tracheal ring!
      cartilageMat
    );
    ring.position.copy(pt);
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
    ring.rotation.z += Math.PI * 0.14;
    snorkelGroup.add(ring);
    cartilageRings.push(ring);
  }

  // Muscular Glottis Valve Rim & Dark Open Breathing Lumen (`Watch the hole it breathes through!`)
  const glottisTipPos = tracheaCurve.getPointAt(1.0);
  const glottisValveGroup = new THREE.Group();
  glottisValveGroup.position.copy(glottisTipPos);
  snorkelGroup.add(glottisValveGroup);

  const glottisRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.019, 0.0055, 14, 24),
    new THREE.MeshStandardMaterial({ color: 0xf49ca4, roughness: 0.15, })
  );
  const glottisHole = new THREE.Mesh(
    new THREE.CircleGeometry(0.016, 20),
    new THREE.MeshBasicMaterial({ color: 0x070304 }) // Crisp high-contrast open breathing hole!
  );
  glottisHole.position.z = 0.001;
  glottisValveGroup.add(glottisRim, glottisHole);

  // Rhythmic Oxygen Airflow Streamlines / Cool Swamp Mist Puff at the Snorkel Nozzle!
  const airParticlesCount = 64;
  const airGeo = new THREE.BufferGeometry();
  const airPos = new Float32Array(airParticlesCount * 3);
  airGeo.setAttribute('position', new THREE.BufferAttribute(airPos, 3));
  const airMat = new THREE.PointsMaterial({
    map: textures.mistSpriteTex,
    color: 0xbaf6ff,
    size: 0.026,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const airStreamPoints = new THREE.Points(airGeo, airMat);
  glottisValveGroup.add(airStreamPoints);

  // 6. REALISTIC FURRED MAMMALIAN PREY HINDQUARTERS (`1.75x` wider than resting python head, sculpted fur + tucked legs!)
  const preyGroup = new THREE.Group();
  preyGroup.name = 'SwallowedPreyMealV8';
  const preyFurMat = new THREE.MeshStandardMaterial({
    map: textures.furTex,
    roughness: 0.88,
    metalness: 0.0,
  });
  const preyTorsoGeo = new THREE.SphereGeometry(0.135, 36, 24);
  const ptp = preyTorsoGeo.attributes.position;
  for (let i = 0; i < ptp.count; i++) {
    let x = ptp.getX(i), y = ptp.getY(i), z = ptp.getZ(i);
    // Broad haunches (`width = 0.34m` vs `0.19m` resting head!), flattened ventral belly so snorkel clears cleanly underneath!
    const haunch = 1.0 + 0.16 * Math.sin((z / 0.135) * 2.2);
    x *= 1.26 * haunch;
    y = y < 0 ? y * 0.56 : y * 0.72;
    z *= 1.18;
    ptp.setXYZ(i, x, y, z);
  }
  preyTorsoGeo.computeVertexNormals();
  const preyTorso = new THREE.Mesh(preyTorsoGeo, preyFurMat);
  preyTorso.castShadow = true;
  preyTorso.receiveShadow = true;
  preyGroup.add(preyTorso);

  // Sculpted Organic Mammalian Hind Thighs & Rounded Hooves (sealed spheres — zero open tube cylinders!)
  const hoofMat = new THREE.MeshStandardMaterial({ color: 0x1c1512, roughness: 0.45 });
  [-1, 1].forEach((side) => {
    const thigh = new THREE.Mesh(new THREE.SphereGeometry(0.036, 18, 14), preyFurMat);
    thigh.scale.set(0.85, 0.72, 2.45);
    thigh.position.set(side * 0.088, -0.022, 0.14);
    thigh.rotation.y = -side * 0.22;
    const hoof = new THREE.Mesh(new THREE.SphereGeometry(0.021, 14, 10), hoofMat);
    hoof.scale.set(0.78, 0.65, 1.45);
    hoof.position.set(side * 0.068, -0.024, 0.235);
    preyGroup.add(thigh, hoof);
  });
  headPivot.add(preyGroup);

  const _wPosL = new THREE.Vector3();
  const _wPosR = new THREE.Vector3();

  /**
   * Updates all biomechanical degrees of freedom deterministically at `timeSec`!
   */
  function updatePose({
    timeSec = 0.0,
    gapeOpen = 0.85,        // 0 = closed resting head, 1 = massive 1.85x stretched gape!
    walkCycle = 0.0,        // > 0 activates Left-Right-Left-Right independent jaw walking!
    showPrey = true,
    swallowDepth = 0.16,    // +Z position of prey in jaws (smaller = deeper swallowed)
    snorkelExtend = 0.85,   // How far forward the glottis snorkel pushes out past the meal
    xrayTrachea = false,    // Reveals the 14 C-shaped cartilage rings inside the snorkel!
    highlightSkin43 = 0.0,  // Glows the 43% stretchy intermandibular skin for Act 6!
  } = {}) {
    // Independent Left vs Right jaw walking phase (`One side grips while the other reaches forward`)
    const walkL = Math.sin(timeSec * 2.6) * walkCycle;
    const walkR = -walkL;

    // Quadrate corner outward splay (`opens at the corners without breaking`)
    const splayAngle = gapeOpen * 0.52;
    leftQuadratePivot.position.set(-0.095 - gapeOpen * 0.088, 0.015 - gapeOpen * 0.035, -0.105 + walkL * 0.038);
    rightQuadratePivot.position.set( 0.095 + gapeOpen * 0.088, 0.015 - gapeOpen * 0.035, -0.105 + walkR * 0.038);

    leftQuadratePivot.rotation.set(gapeOpen * 0.48 + walkL * 0.08, -splayAngle * 0.45, -splayAngle * 0.25);
    rightQuadratePivot.rotation.set(gapeOpen * 0.48 + walkR * 0.08,  splayAngle * 0.45,  splayAngle * 0.25);

    upperJawGroup.rotation.x = -gapeOpen * 0.36;
    leftPterygoidBar.position.z = walkL * 0.032;
    rightPterygoidBar.position.z = walkR * 0.032;

    // Prey positioned cleanly inside stretched jaws so upper snout + eyes grip from above and snorkel clears below!
    preyGroup.visible = showPrey;
    preyGroup.position.set(0.0, 0.008 - gapeOpen * 0.012, swallowDepth);

    // Protrude Glottis Snorkel forward & slightly right so it clears the compressed prey floor cleanly!
    snorkelGroup.position.set(
      0.036 * snorkelExtend,
      -0.068 - gapeOpen * 0.095,
      0.115 + snorkelExtend * 0.135
    );
    snorkelGroup.rotation.x = 0.15 * gapeOpen;

    // Rhythmic Snorkel Breathing (`inhale` / `exhale` valve dilation — NEVER stops breathing!)
    const breathWave = 0.5 + 0.5 * Math.sin(timeSec * 3.1); // ~0.5 Hz steady respiration
    const valveScale = 0.62 + 0.52 * breathWave;
    glottisRim.scale.set(1.0 + 0.12 * breathWave, valveScale, 1.0);
    glottisHole.scale.set(0.95 + 0.15 * breathWave, Math.max(0.28, valveScale), 1.0);

    // X-Ray Cartilage Ring Cutaway Mode (Act 5 & Act 9 — disable depthWrite so all 14 rings shine cleanly!)
    sheathMat.opacity = xrayTrachea ? 0.22 : 0.88;
    sheathMat.depthWrite = !xrayTrachea;
    cartilageMat.emissiveIntensity = xrayTrachea ? 0.82 : 0.14;

    // Update Soft Volumetric Oxygen Airflow Mist Plume at Glottis Opening
    const ap = airGeo.attributes.position;
    const flowDir = Math.cos(timeSec * 3.1) >= 0 ? -1.0 : 1.0;
    airMat.opacity = snorkelExtend > 0.2 ? (0.18 + 0.28 * breathWave) : 0.0;
    for (let i = 0; i < airParticlesCount; i++) {
      const seed = (i * 0.75487766) % 1;
      const radU = Math.sqrt(((i * 0.56984029) % 1));
      const cyc = ((timeSec * 1.25 * (flowDir > 0 ? 1 : -1) + seed) % 1 + 1) % 1;
      const zOff = 0.010 + cyc * 0.085;
      const spread = (0.006 + cyc * 0.036) * radU;
      const ang = i * 4.1731 + timeSec * 0.8;
      ap.setXYZ(i, Math.cos(ang) * spread, Math.sin(ang) * spread * 0.7 - cyc * 0.008, zOff);
    }
    ap.needsUpdate = true;

    // Live-update Dynamic 43% Stretchy Intermandibular Skin Mesh between Unfused Left & Right Jaws!
    headPivot.updateMatrixWorld(true);
    const sPos = stretchySkinGeo.attributes.position;
    for (let r = 0; r < skinRows; r++) {
      leftMedialNodes[r].getWorldPosition(_wPosL);
      rightMedialNodes[r].getWorldPosition(_wPosR);
      headPivot.worldToLocal(_wPosL);
      headPivot.worldToLocal(_wPosR);

      for (let c = 0; c < skinCols; c++) {
        const u = c / (skinCols - 1);
        const sag = Math.sin(u * Math.PI) * (-0.022 - gapeOpen * 0.038);
        const x = THREE.MathUtils.lerp(_wPosL.x, _wPosR.x, u);
        const y = THREE.MathUtils.lerp(_wPosL.y, _wPosR.y, u) + sag;
        const z = THREE.MathUtils.lerp(_wPosL.z, _wPosR.z, u);
        sPos.setXYZ(r * skinCols + c, x, y, z);
      }
    }
    sPos.needsUpdate = true;
    stretchySkinGeo.computeVertexNormals();

    stretchySkinMat.emissive.setRGB(0.95, 0.26, 0.12);
    stretchySkinMat.emissiveIntensity = highlightSkin43 * 0.78;
  }

  return {
    root,
    headPivot,
    upperJawGroup,
    leftMandible,
    rightMandible,
    snorkelGroup,
    glottisValveGroup,
    stretchySkinMesh,
    preyGroup,
    updatePose,
  };
}

/**
 * Builds the Museum-Grade 3D Articulated Snake Skull Osteology Rig + Single-Hinge Mammal Comparison
 * for Act 3 ("Nothing pops out... unfused chin... long bone called the quadrate swings outward")
 * & Act 7 ("Gape is not the ceiling. The throat is.")!
 */
export function createSnakeSkullOsteologyRigV8() {
  const root = new THREE.Group();
  root.name = 'SnakeSkullOsteologyRigV8';

  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xece4d0,
    roughness: 0.42,
    metalness: 0.04,
  });

  const quadrateMat = new THREE.MeshStandardMaterial({
    color: 0xf4d284,
    emissive: new THREE.Color(0xd97706),
    emissiveIntensity: 0.0,
    roughness: 0.34,
  });

  const ligamentMat = new THREE.MeshStandardMaterial({
    color: 0xe15b64,
    emissive: new THREE.Color(0xe11d48),
    emissiveIntensity: 0.25,
    roughness: 0.28,
  });

  const jointCapsuleMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: new THREE.Color(0x10b981),
    emissiveIntensity: 0.35,
    roughness: 0.22,
    transparent: true,
    opacity: 0.75,
  });

  // 1. Sculpted Organic Reptile Neurocranium, Orbital Arches & Nasal Bridge (`zero BoxGeometry`!)
  const brainGeo = new THREE.SphereGeometry(0.145, 36, 24);
  const bp = brainGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    let x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i);
    const zNorm = (z / 0.145) * 0.5 + 0.5; // 0 = rear occipital, 1 = anterior nasal tip
    // Narrow waist at orbital sockets (`zNorm ~ 0.55`), broader parietal crest at rear, tapered snout!
    const waist = 1.0 - 0.34 * Math.exp(-Math.pow((zNorm - 0.58) / 0.18, 2.0));
    const taper = THREE.MathUtils.lerp(0.76, 0.34, zNorm) * waist;
    const ridge = y > 0 ? 1.0 + 0.22 * Math.exp(-Math.pow(x / 0.04, 2.0)) : 0.42;
    bp.setXYZ(i, x * taper, y * 0.48 * ridge, (zNorm - 0.44) * 0.36);
  }
  brainGeo.computeVertexNormals();
  const braincase = new THREE.Mesh(brainGeo, boneMat);
  braincase.position.set(0, 0.145, 0.02);
  braincase.castShadow = true;
  root.add(braincase);

  // Supratemporal & Prefrontal Orbital Bone Arches
  [-1, 1].forEach((side) => {
    const browArch = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.095, 0.155, -0.14),
      new THREE.Vector3(side * 0.088, 0.175, -0.02),
      new THREE.Vector3(side * 0.078, 0.165,  0.09),
      new THREE.Vector3(side * 0.042, 0.145,  0.22),
    ]);
    const browMesh = new THREE.Mesh(new THREE.TubeGeometry(browArch, 20, 0.012, 10, false), boneMat);
    root.add(browMesh);
  });

  // Upper Maxilla & Snout Arch + Recurved Teeth
  const hookGeo = createRecurvedHookToothGeo(0.048, 0.006);
  [-1, 1].forEach((side) => {
    const maxCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.11, 0.10, -0.08),
      new THREE.Vector3(side * 0.115, 0.09, 0.08),
      new THREE.Vector3(side * 0.068, 0.095, 0.25),
    ]);
    const maxMesh = new THREE.Mesh(new THREE.TubeGeometry(maxCurve, 20, 0.016, 10, false), boneMat);
    root.add(maxMesh);
    for (let t = 0; t < 6; t++) {
      const pt = maxCurve.getPointAt(0.15 + (t / 5) * 0.8);
      const tooth = new THREE.Mesh(hookGeo, boneMat);
      tooth.position.copy(pt);
      root.add(tooth);
    }
  });

  // 2. Left & Right Swinging QUADRATE Bones (`Supratemporal -> Quadrate -> Mandible` 4-bar linkage!)
  const leftQuadGroup = new THREE.Group();
  const rightQuadGroup = new THREE.Group();
  leftQuadGroup.position.set(-0.105, 0.155, -0.14);
  rightQuadGroup.position.set( 0.105, 0.155, -0.14);
  root.add(leftQuadGroup, rightQuadGroup);

  const leftLowJaw = new THREE.Group();
  const rightLowJaw = new THREE.Group();

  [-1, 1].forEach((side) => {
    const qGrp = side < 0 ? leftQuadGroup : rightQuadGroup;
    const jGrp = side < 0 ? leftLowJaw : rightLowJaw;

    // Intact Synovial Joint Capsule Sphere #1 (Skull <-> Quadrate — NEVER dislocates!)
    const capTop = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 14), jointCapsuleMat);
    qGrp.add(capTop);

    // Long Strut-Like Quadrate Bone (`0.18m` downward & backward/outward strut)
    const quadCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.022, -0.085, -0.018),
      new THREE.Vector3(side * 0.036, -0.165, -0.025),
    ]);
    const quadMesh = new THREE.Mesh(new THREE.TubeGeometry(quadCurve, 16, 0.017, 12, false), quadrateMat);
    quadMesh.castShadow = true;
    qGrp.add(quadMesh);

    // Intact Synovial Joint Capsule #2 (Quadrate <-> Lower Mandible — NEVER pops out!)
    jGrp.position.set(side * 0.036, -0.165, -0.025);
    qGrp.add(jGrp);
    const capBot = new THREE.Mesh(new THREE.SphereGeometry(0.021, 16, 14), jointCapsuleMat);
    jGrp.add(capBot);

    // Unfused Lower Mandible Bone (`Compound + Dentary`)
    const dentCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-side * 0.010, -0.012, 0.16),
      new THREE.Vector3(-side * 0.042, -0.006, 0.31),
      new THREE.Vector3(-side * 0.072,  0.004, 0.42), // Stops BEFORE midline — UNFUSED CHIN!
    ]);
    const dentMesh = new THREE.Mesh(new THREE.TubeGeometry(dentCurve, 24, 0.018, 12, false), boneMat);
    dentMesh.castShadow = true;
    jGrp.add(dentMesh);

    for (let t = 0; t < 6; t++) {
      const pt = dentCurve.getPointAt(0.28 + (t / 5) * 0.68);
      const dt = new THREE.Mesh(hookGeo, boneMat);
      dt.rotation.z = Math.PI;
      dt.scale.setScalar(0.85);
      dt.position.set(pt.x, pt.y + 0.014, pt.z);
      jGrp.add(dt);
    }
  });

  // 3. Elastic Intermandibular Chin Ligament bridging the unfused left & right dentary tips!
  const chinTipL = new THREE.Object3D();
  chinTipL.position.set(0.072, 0.004, 0.42);
  leftLowJaw.add(chinTipL);

  const chinTipR = new THREE.Object3D();
  chinTipR.position.set(-0.072, 0.004, 0.42);
  rightLowJaw.add(chinTipR);

  const chinLigamentMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.011, 1.0, 12).rotateZ(Math.PI * 0.5),
    ligamentMat
  );
  root.add(chinLigamentMesh);

  // Optional Cranial Throat Bottleneck Ring (for Act 7 "Gape is not the ceiling — the throat is!")
  const throatCeilingRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.115, 0.009, 14, 36),
    new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: new THREE.Color(0xe11d48),
      emissiveIntensity: 0.85,
      roughness: 0.2,
    })
  );
  throatCeilingRing.position.set(0, 0.06, -0.10);
  throatCeilingRing.visible = false;
  root.add(throatCeilingRing);

  const _pL = new THREE.Vector3();
  const _pR = new THREE.Vector3();

  function updateSkull({
    timeSec = 0.0,
    quadrateSwing = 0.5,
    independentChinWalk = 0.0,
    highlightQuadrate = 0.0,
    showThroatCeiling = false,
  } = {}) {
    const wL = Math.sin(timeSec * 2.4) * independentChinWalk;
    const wR = -wL;

    // Swing Quadrate bones outward laterally (`z` roll) without ANY joint dislocation!
    const swingRad = quadrateSwing * 0.68;
    leftQuadGroup.rotation.set(wL * 0.18, -quadrateSwing * 0.22, -swingRad);
    rightQuadGroup.rotation.set(wR * 0.18, quadrateSwing * 0.22,  swingRad);

    // Counter-rotate lower jaws so rami open wide while staying 100% seated in synovial sockets!
    leftLowJaw.rotation.set(quadrateSwing * 0.36 + wL * 0.15, 0, swingRad * 0.62);
    rightLowJaw.rotation.set(quadrateSwing * 0.36 + wR * 0.15, 0, -swingRad * 0.62);

    quadrateMat.emissiveIntensity = highlightQuadrate * 0.85;
    throatCeilingRing.visible = showThroatCeiling;

    // Stretch elastic chin ligament cleanly between the two moving unfused chin tips!
    root.updateMatrixWorld(true);
    chinTipL.getWorldPosition(_pL);
    chinTipR.getWorldPosition(_pR);
    root.worldToLocal(_pL);
    root.worldToLocal(_pR);

    chinLigamentMesh.position.copy(_pL).add(_pR).multiplyScalar(0.5);
    const dist = Math.max(0.02, _pL.distanceTo(_pR));
    const thick = THREE.MathUtils.clamp(0.12 / Math.sqrt(dist), 0.45, 1.35);
    chinLigamentMesh.scale.set(dist, thick, thick);
    chinLigamentMesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(1, 0, 0),
      _pR.clone().sub(_pL).normalize()
    );
  }

  return { root, updateSkull, throatCeilingRing };
}

/**
 * Builds the Bruce Jayne (2022) Side-by-Side Comparative Gape Cross-Section Stage:
 *   - Left: Brown Tree Snake (`Boiga irregularis`) — `1x` gape area, `17%` stretchy intermandibular skin
 *   - Right: Burmese Python (`Python bivittatus`) — `4x–6x` gape area at equal body length, `43%` stretchy skin!
 */
export function createJayneGapeComparisonRigV8() {
  const root = new THREE.Group();
  root.name = 'Jayne2022GapeComparisonV8';

  function buildGapeDisc(radius, skinFraction, boneHex, skinHex, xOffset) {
    const grp = new THREE.Group();
    grp.position.set(xOffset, 0.62, 0.0);

    const skinAngle = Math.PI * 2.0 * skinFraction;
    const boneAngle = Math.PI * 2.0 * (1.0 - skinFraction);

    // Upper/Lateral Bony Jaw Frame Sector (`57%` Python / `83%` Brown Tree Snake)
    const boneSector = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 48, -Math.PI * 0.5 + skinAngle * 0.5, boneAngle),
      new THREE.MeshStandardMaterial({
        color: boneHex,
        roughness: 0.35,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      })
    );
    // Ventral Stretchy Intermandibular Skin Sector (`43%` Python vs `17%` Brown Tree Snake!)
    const skinMat = new THREE.MeshStandardMaterial({
      color: skinHex,
      emissive: new THREE.Color(skinHex),
      emissiveIntensity: 0.45,
      roughness: 0.25,
      transparent: true,
      opacity: 0.90,
      side: THREE.DoubleSide,
    });
    const skinSector = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 36, -Math.PI * 0.5 - skinAngle * 0.5, skinAngle),
      skinMat
    );
    skinSector.position.z = 0.008;

    // Outer calibrated measurement ring
    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.011, 14, 64),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.7 })
    );

    // Brass optical mount post onto lab bench
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.024, 0.62, 16),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.32, metalness: 0.82 })
    );
    post.position.y = -0.31;

    grp.add(boneSector, skinSector, outerRing, post);
    return { grp, skinSector, skinMat, boneSector };
  }

  // Area ratio = 5.2x -> Radius ratio = sqrt(5.2) = 2.28x!
  const brownTree = buildGapeDisc(0.145, 0.17, 0x64748b, 0xf59e0b, -0.34);
  const python    = buildGapeDisc(0.330, 0.43, 0x38bdf8, 0xf43f5e,  0.26);

  root.add(brownTree.grp, python.grp);

  function updateComparison({ expandProgress = 1.0, emphasizeSkin43 = 0.0, timeSec = 0.0 } = {}) {
    const s = Math.max(0.08, expandProgress);
    brownTree.grp.scale.setScalar(s);
    python.grp.scale.setScalar(s);

    const pulse = 0.45 + 0.35 * Math.sin(timeSec * 3.5);
    python.skinMat.emissiveIntensity = THREE.MathUtils.lerp(0.22, 1.05 + pulse * 0.3, emphasizeSkin43);
    brownTree.skinMat.emissiveIntensity = THREE.MathUtils.lerp(0.18, 0.65, emphasizeSkin43);
    python.skinSector.position.z = 0.008 + emphasizeSkin43 * 0.032;
  }

  return { root, brownTree, python, updateComparison };
}
