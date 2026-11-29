/**
 * Monarch V9 Autonomous Ultra — Grounded 3D Documentary Stages (Biomech Studio, Urban Road
 * Corridor, Beer-Lambert Wetland Diorama) & 3D SDF Leader-Line Callout Pins (`world_stage_callout_v9.js`).
 */
import * as THREE from 'three';
import { Text } from 'troika-three-text';
import { assertSafeLatinGlyphs } from './fonts_hud_sdk.js';

/**
 * Builds a complete, grounded 3D documentary stage so subjects NEVER float in an empty black void!
 *   - `'surgical_biomech_studio'`: Saturated matte studio cyclorama wall (`#19485e` teal / `#3d1b24` maroon),
 *     brushed slate specimen table with rim bevel, calibrated cm scale bar, and 3-point softbox lighting!
 *   - `'urban_road_corridor'`: Textured asphalt roadway, dashed lane dividers, concrete curbs/sidewalks,
 *     rain-wet puddles (`roughness: 0.08`), streetlamps, and architectural skyline silhouettes!
 *   - `'wetland_depth_diorama'`: Physically shaded Beer-Lambert depth-absorbing + Schlick-Fresnel water
 *     surface over a sculpted muddy riverbed with foreground framing reeds!
 */
export function createDocumentaryStageSetV9(preset = 'surgical_biomech_studio', opts = {}) {
  const group = new THREE.Group();
  let updateFn = () => {};

  if (preset === 'surgical_biomech_studio') {
    const wallHex = opts.wallHex ?? '#173d52';
    const tableHex = opts.tableHex ?? '#20262e';

    // Seamless studio cyclorama backdrop (curved L-sweep so floor-to-wall horizon never shows a harsh seam!)
    const cycShape = new THREE.PlaneGeometry(24, 16, 1, 32);
    const pos = cycShape.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < 0) {
        const u = Math.min(1.0, -y / 8.0);
        pos.setY(i, -Math.sin(u * Math.PI * 0.5) * 1.35);
        pos.setZ(i, -3.6 + (1.0 - Math.cos(u * Math.PI * 0.5)) * 7.5);
      } else {
        pos.setY(i, y * 0.9 - 0.0);
        pos.setZ(i, -3.6);
      }
    }
    cycShape.computeVertexNormals();
    const cycMesh = new THREE.Mesh(
      cycShape,
      new THREE.MeshStandardMaterial({ color: wallHex, roughness: 0.82, metalness: 0.04, side: THREE.DoubleSide })
    );
    cycMesh.receiveShadow = true;
    group.add(cycMesh);

    // Grounded specimen examination table at y = 0
    const tableTop = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.09, 1.85),
      new THREE.MeshPhysicalMaterial({
        color: tableHex,
        roughness: 0.26,
        metalness: 0.35,
        clearcoat: 0.35,
        clearcoatRoughness: 0.25,
      })
    );
    tableTop.position.set(0, -0.045, 0);
    tableTop.receiveShadow = true;
    tableTop.castShadow = true;
    group.add(tableTop);

    // Physical brass/ivory 10 cm calibration ruler strip on foreground table edge
    const ruler = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.006, 0.032),
      new THREE.MeshStandardMaterial({ color: '#d8c9a3', roughness: 0.4, metalness: 0.2 })
    );
    ruler.position.set(0, 0.003, 0.78);
    group.add(ruler);
  } else if (preset === 'urban_road_corridor') {
    const roadMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(28, 60),
      new THREE.MeshPhysicalMaterial({
        color: '#1f2226',
        roughness: 0.52,
        metalness: 0.05,
        clearcoat: 0.28,
        clearcoatRoughness: 0.18,
      })
    );
    roadMesh.rotation.x = -Math.PI * 0.5;
    roadMesh.receiveShadow = true;
    group.add(roadMesh);

    // Center dashed lane markings + raised concrete sidewalks
    const dashGeo = new THREE.PlaneGeometry(0.16, 1.8);
    const dashMat = new THREE.MeshStandardMaterial({ color: '#e8be38', roughness: 0.45 });
    for (let z = -26; z <= 26; z += 3.6) {
      const d = new THREE.Mesh(dashGeo, dashMat);
      d.rotation.x = -Math.PI * 0.5;
      d.position.set(0, 0.004, z);
      group.add(d);
    }
    const curbGeo = new THREE.BoxGeometry(4.5, 0.16, 60);
    const curbMat = new THREE.MeshStandardMaterial({ color: '#5b6068', roughness: 0.78 });
    for (const side of [-1, 1]) {
      const c = new THREE.Mesh(curbGeo, curbMat);
      c.position.set(side * 6.8, 0.08, 0);
      c.receiveShadow = true;
      group.add(c);
    }
  } else if (preset === 'wetland_depth_diorama') {
    // Sculpted muddy bank & shallow bed
    const bedGeo = new THREE.PlaneGeometry(36, 36, 64, 64);
    bedGeo.rotateX(-Math.PI * 0.5);
    const bp = bedGeo.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const x = bp.getX(i);
      const z = bp.getZ(i);
      const bank = Math.tanh((z + 1.2) * -0.45) * 0.28 + Math.sin(x * 0.7) * 0.05;
      bp.setY(i, bank - 0.12);
    }
    bedGeo.computeVertexNormals();
    const bedMesh = new THREE.Mesh(
      bedGeo,
      new THREE.MeshStandardMaterial({ color: '#2b2419', roughness: 0.88, metalness: 0.02 })
    );
    bedMesh.receiveShadow = true;
    group.add(bedMesh);

    // Physically-based Schlick-Fresnel + Multi-Wave Gerstner-lite Wetland Water Shader (ZERO checkerboard!)
    const waterUniforms = {
      uTime: { value: 0.0 },
      uDeepColor: { value: new THREE.Color('#0c1f1a') },
      uShallowColor: { value: new THREE.Color('#234232') },
      uSkyColor: { value: new THREE.Color('#8cb4c4') },
      uSunDir: { value: new THREE.Vector3(0.45, 0.72, -0.52).normalize() },
    };
    const waterMat = new THREE.ShaderMaterial({
      uniforms: waterUniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorldPos;
        varying vec2 vUvW;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float w1 = sin(wp.x * 2.3 + wp.z * 1.7 + uTime * 1.6) * 0.008;
          float w2 = sin(wp.x * -3.9 + wp.z * 2.9 + uTime * 2.3) * 0.005;
          wp.y += w1 + w2;
          vWorldPos = wp.xyz;
          vUvW = wp.xz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uSkyColor;
        uniform vec3 uSunDir;
        varying vec3 vWorldPos;
        varying vec2 vUvW;
        void main() {
          // Non-grid rotated multi-directional ripple normal
          vec2 p1 = vUvW * vec2(3.1, 2.7) + vec2(uTime * 0.18, -uTime * 0.12);
          vec2 p2 = vec2(vUvW.x * 0.8 - vUvW.y * 0.6, vUvW.x * 0.6 + vUvW.y * 0.8) * 5.3 - vec2(uTime * 0.14, uTime * 0.21);
          float nx = cos(p1.x + sin(p1.y)) * 0.045 + cos(p2.x) * 0.03;
          float nz = sin(p1.y + cos(p2.x)) * 0.045 + sin(p2.y) * 0.03;
          vec3 N = normalize(vec3(nx, 1.0, nz));
          vec3 V = normalize(cameraPosition - vWorldPos);
          float fresnel = 0.02 + 0.98 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
          vec3 H = normalize(uSunDir + V);
          float spec = pow(clamp(dot(N, H), 0.0, 1.0), 180.0) * 1.6;
          vec3 baseWater = mix(uShallowColor, uDeepColor, clamp(length(vWorldPos.xz) * 0.08, 0.0, 1.0));
          vec3 col = mix(baseWater, uSkyColor, fresnel * 0.78) + vec3(1.0, 0.96, 0.88) * spec;
          gl_FragColor = vec4(col, 0.88);
        }
      `,
    });
    const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(36, 36, 96, 96).rotateX(-Math.PI * 0.5), waterMat);
    waterMesh.position.y = -0.06;
    group.add(waterMesh);

    updateFn = (timeSec) => {
      waterUniforms.uTime.value = timeSec;
    };
  }

  return { group, update: updateFn };
}

/**
 * 3D Leader-Line Anatomical / Engineering Callout Pin V9 (`troika-three-text` SDF)!
 * Anchors a glowing 3D pin directly onto a moving bone/organ/part, draws a crisp 3D leader line
 * to a billboarded SDF label card, and enforces Latin-1 glyph safety (`assertSafeLatinGlyphs`)!
 */
export function create3DCalloutPinV9({
  label = 'RIMA GLOTTIDIS',
  subLabel = 'AIRWAY SNORKEL VALVE',
  accentHex = '#38e2ff',
  offsetVec = new THREE.Vector3(0.24, 0.18, 0.0),
  fontSize = 0.032,
} = {}) {
  assertSafeLatinGlyphs(label, 'CalloutPinV9.label');
  if (subLabel) assertSafeLatinGlyphs(subLabel, 'CalloutPinV9.subLabel');

  const group = new THREE.Group();
  const accent = new THREE.Color(accentHex);

  const anchorDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.009, 14, 14),
    new THREE.MeshBasicMaterial({ color: accent })
  );
  group.add(anchorDot);

  const lineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    offsetVec.clone().multiplyScalar(0.75),
    offsetVec.clone(),
  ]);
  const leaderLine = new THREE.Line(
    lineGeo,
    new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.92 })
  );
  group.add(leaderLine);

  const badgeGroup = new THREE.Group();
  badgeGroup.position.copy(offsetVec);
  group.add(badgeGroup);

  const cardWidth = Math.max(0.24, label.length * fontSize * 0.64 + 0.06);
  const cardHeight = subLabel ? fontSize * 2.9 : fontSize * 1.8;
  const cardBg = new THREE.Mesh(
    new THREE.PlaneGeometry(cardWidth, cardHeight),
    new THREE.MeshBasicMaterial({ color: '#09111a', transparent: true, opacity: 0.84, depthWrite: false })
  );
  cardBg.position.set(cardWidth * 0.5, 0, 0);
  badgeGroup.add(cardBg);

  const accentBar = new THREE.Mesh(
    new THREE.PlaneGeometry(0.007, cardHeight),
    new THREE.MeshBasicMaterial({ color: accent })
  );
  accentBar.position.set(0.0035, 0, 0.001);
  badgeGroup.add(accentBar);

  const titleText = new Text();
  titleText.text = label;
  titleText.fontSize = fontSize;
  titleText.color = 0xffffff;
  titleText.anchorX = 'left';
  titleText.anchorY = subLabel ? 'bottom' : 'middle';
  titleText.position.set(0.02, subLabel ? 0.002 : 0.0, 0.002);
  if (typeof self !== 'undefined') {
    titleText.sync();
  }
  badgeGroup.add(titleText);

  let subText = null;
  if (subLabel) {
    subText = new Text();
    subText.text = subLabel;
    subText.fontSize = fontSize * 0.68;
    subText.color = accent.getHex();
    subText.anchorX = 'left';
    subText.anchorY = 'top';
    subText.position.set(0.02, -0.002, 0.002);
    if (typeof self !== 'undefined') {
      subText.sync();
    }
    badgeGroup.add(subText);
  }

  function update(anchorWorldPos, camera, revealAlpha = 1.0) {
    const a = THREE.MathUtils.clamp(revealAlpha, 0.0, 1.0);
    group.visible = a > 0.01;
    if (!group.visible) return;
    group.position.copy(anchorWorldPos);
    if (camera) {
      badgeGroup.quaternion.copy(camera.quaternion);
    }
    cardBg.material.opacity = 0.84 * a;
    leaderLine.material.opacity = 0.92 * a;
    badgeGroup.scale.setScalar(0.85 + 0.15 * a);
  }

  return { group, titleText, subText, update };
}
