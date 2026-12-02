import * as THREE from 'three';

/**
 * KOTWAL / DANDA — V14.0 Singularity world.
 *
 * Three sets, no rooftop, no charpai, no chai stall (reference 10 explicitly
 * bans the `log-kya-kahenge-godv2` rooftop / charpai / chai iconography).
 *
 *   SET_A  BAZAAR_UNDERPASS   indigo blue-hour, sodium lamp, wet stone
 *   SET_B  CHARITY_EYE_WARD   tungsten on tile, the only warm room in the film
 *   SET_C  SCRAP_BIN_LANE     sodium + one dying tube, the coldest set
 *
 * The cane is the whole film. It exists as ONE object that lives in the world
 * and is re-parented between sets — not three copies — so its amber filament
 * (the progress totem) carries state across cuts.
 *
 * Amber #FFB703 appears on the cane and nowhere else. Nothing in this world
 * is allowed to be that colour.
 */

export const FPS = 30;
export const TOTAL_FRAMES = 1200;

const AMBER = 0xffb703;
const INDIGO_DEEP = '#0a0f1e';
const INDIGO_MID = '#131c33';
const STONE_WET = '#1d1f26';
const TILE_WARD = '#39424a';
const SODIUM = new THREE.Color(2.1, 1.24, 0.52);
const TUNGSTEN = new THREE.Color(2.4, 2.05, 1.55);
const TUBE_COLD = new THREE.Color(0.62, 0.86, 1.15);

// ---------------------------------------------------------------------------
// Procedural textures. No external texture files: nothing to 404 mid-render.
// ---------------------------------------------------------------------------
function canvasTex(size, draw, { repeat = 1, srgb = false } = {}) {
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  draw(cv.getContext('2d'), size);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Wet cobblestone. Colour, normal and roughness all built as canvases so
 *  every one of them actually reaches the GPU. The earlier version built a
 *  DataTexture and then reassigned .image.data after upload, which is why the
 *  floor read as a checkerboard instead of stone. */
function makeCobbleMaps() {
  const S = 1024;
  const cell = 128;
  const H = new Float32Array(S * S);

  const colour = document.createElement('canvas');
  colour.width = colour.height = S;
  const cc = colour.getContext('2d');

  const heightCv = document.createElement('canvas');
  heightCv.width = heightCv.height = S;
  const hc = heightCv.getContext('2d');
  hc.fillStyle = '#000000';
  hc.fillRect(0, 0, S, S);

  const roughCv = document.createElement('canvas');
  roughCv.width = roughCv.height = S;
  const rc = roughCv.getContext('2d');
  rc.fillStyle = '#9a9a9a';
  rc.fillRect(0, 0, S, S);

  cc.fillStyle = '#14151a';
  cc.fillRect(0, 0, S, S);

  const cells = [];
  for (let gy = -1; gy <= S / cell; gy++) {
    for (let gx = -1; gx <= S / cell; gx++) {
      const ox = (gy & 1) * cell * 0.5;
      const jx = (hash2(gx * 1.7, gy * 2.3) - 0.5) * cell * 0.16;
      const jy = (hash2(gy * 2.9, gx * 1.3) - 0.5) * cell * 0.16;
      cells.push({
        x: gx * cell + ox + jx,
        y: gy * cell + jy,
        w: cell * (0.80 + hash2(gx + 5, gy + 2) * 0.13),
        h: cell * (0.78 + hash2(gx + 9, gy + 7) * 0.15),
        v: 0.42 + hash2(gx * 3, gy * 5) * 0.58,
        r: 5 + hash2(gx, gy) * 9,
      });
    }
  }
  // Draw each stone three times, wrapped, so the tile seams are invisible.
  for (const c of cells) {
    for (const [dx, dy] of [[0, 0], [S, 0], [0, S], [-S, 0], [0, -S]]) {
      const x = c.x + dx;
      const y = c.y + dy;
      if (x < -cell || x > S + cell || y < -cell || y > S + cell) continue;

      // colour
      const g = cc.createRadialGradient(
        x + c.w * 0.34, y + c.h * 0.30, 2,
        x + c.w * 0.5, y + c.h * 0.5, c.w * 0.92
      );
      const base = Math.round(46 + c.v * 42);
      g.addColorStop(0, `rgb(${base + 20},${base + 19},${base + 24})`);
      g.addColorStop(0.55, `rgb(${base},${base - 1},${base + 5})`);
      g.addColorStop(1, `rgb(${Math.round(base * 0.55)},${Math.round(base * 0.56)},${Math.round(base * 0.63)})`);
      cc.fillStyle = g;
      cc.beginPath();
      cc.roundRect(x + 3, y + 3, c.w - 6, c.h - 6, c.r);
      cc.fill();

      // height: bright stone, black mortar
      const hg = hc.createRadialGradient(
        x + c.w * 0.5, y + c.h * 0.45, 1,
        x + c.w * 0.5, y + c.h * 0.5, c.w * 0.66
      );
      const hv = Math.round(150 + c.v * 100);
      hg.addColorStop(0, `rgb(${hv},${hv},${hv})`);
      hg.addColorStop(0.80, `rgb(${Math.round(hv * 0.72)},${Math.round(hv * 0.72)},${Math.round(hv * 0.72)})`);
      hg.addColorStop(1, 'rgb(0,0,0)');
      hc.fillStyle = hg;
      hc.beginPath();
      hc.roundRect(x + 3, y + 3, c.w - 6, c.h - 6, c.r);
      hc.fill();

      // roughness: stone is rough, mortar is smoother (holds water, reads wet)
      rc.fillStyle = `rgb(${Math.round(150 + c.v * 60)},${Math.round(150 + c.v * 60)},${Math.round(150 + c.v * 60)})`;
      rc.beginPath();
      rc.roundRect(x + 3, y + 3, c.w - 6, c.h - 6, c.r);
      rc.fill();
    }
  }

  // grain speckle on the colour
  {
    const img = cc.getImageData(0, 0, S, S);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 22;
      img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
    }
    cc.putImageData(img, 0, 0);
  }

  const map = new THREE.CanvasTexture(colour);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(9.0, 9.0);
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 4;

  // Sobel on the height canvas -> tangent-space normal
  const hd = hc.getImageData(0, 0, S, S).data;
  const nCv = document.createElement('canvas');
  nCv.width = nCv.height = S;
  const nctx = nCv.getContext('2d');
  const nImg = nctx.createImageData(S, S);
  const at = (x, y) => hd[(((y + S) % S) * S + ((x + S) % S)) * 4] / 255;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 2.6;
      const dy = (at(x, y + 1) - at(x, y - 1)) * 2.6;
      const len = Math.hypot(dx, dy, 1.0);
      const i = (y * S + x) * 4;
      nImg.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      nImg.data[i + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
      nImg.data[i + 2] = ((1.0 / len) * 0.5 + 0.5) * 255;
      nImg.data[i + 3] = 255;
    }
  }
  nctx.putImageData(nImg, 0, 0);
  const normal = new THREE.CanvasTexture(nCv);
  normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
  normal.repeat.set(9.0, 9.0);
  normal.minFilter = THREE.LinearMipmapLinearFilter;
  normal.anisotropy = 4;

  const roughness = new THREE.CanvasTexture(roughCv);
  roughness.wrapS = roughness.wrapT = THREE.RepeatWrapping;
  roughness.repeat.set(9.0, 9.0);
  roughness.minFilter = THREE.LinearMipmapLinearFilter;

  return { map, normal, roughness };
}

/** Roughness map: puddles are dark (smooth), stone is light (rough). */
function makeWetnessMap() {
  return canvasTex(256, (ctx, S) => {
    ctx.fillStyle = '#b8b8b8';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 26; i++) {
      const x = hash2(i, 1) * S;
      const y = hash2(i, 7) * S;
      const r = 10 + hash2(i, 13) * 44;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(30,30,30,0.80)');
      g.addColorStop(0.45, 'rgba(96,96,96,0.40)');
      g.addColorStop(1, 'rgba(184,184,184,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.62, hash2(i, 3) * 3.14, 0, 6.2832);
      ctx.fill();
    }
  }, { repeat: 3 });
}

/** Plaster with water staining — the underpass wall. */
function makePlasterMaps() {
  const S = 512;
  const map = canvasTex(S, (ctx) => {
    ctx.fillStyle = '#2a2b33';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 320; i++) {
      const x = Math.random() * S;
      const y = Math.random() * S;
      const r = 6 + Math.random() * 60;
      const v = 26 + Math.random() * 34;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${v},${v + 2},${v + 8},0.30)`);
      g.addColorStop(1, 'rgba(42,43,51,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 40; i++) {
      const x = Math.random() * S;
      const w = 1 + Math.random() * 4;
      const h = 60 + Math.random() * 300;
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(12,13,18,0.55)');
      g.addColorStop(1, 'rgba(12,13,18,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, Math.random() * (S - h), w, h);
    }
  }, { repeat: 3, srgb: true });
  return { map };
}

/** Ward tile: grid with grout, slightly greenish, hospital-cold. */
function makeWardTileMaps() {
  const S = 512;
  const map = canvasTex(S, (ctx) => {
    ctx.fillStyle = '#4a545c';
    ctx.fillRect(0, 0, S, S);
    const n = 8;
    const c = S / n;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const v = 168 + hash2(x, y) * 34;
        ctx.fillStyle = `rgb(${v * 0.86},${v * 0.95},${v})`;
        ctx.fillRect(x * c + 2, y * c + 2, c - 4, c - 4);
        if (hash2(x + 9, y + 4) > 0.86) {
          ctx.fillStyle = 'rgba(60,58,44,0.30)';
          ctx.fillRect(x * c + 2, y * c + 2, c - 4, c - 4);
        }
      }
    }
  }, { repeat: 4, srgb: true });
  return { map };
}

export async function createKotwalWorldV14(renderer, width, height, voiceLock = null) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(INDIGO_DEEP);
  scene.fog = new THREE.FogExp2(new THREE.Color(INDIGO_DEEP), 0.055);

  const cobble = makeCobbleMaps();
  const wetness = makeWetnessMap();
  const plaster = makePlasterMaps();
  const wardTile = makeWardTileMaps();

  // =========================================================================
  // CANE — the film. One object, six states, re-parented between sets.
  // =========================================================================
  // Physical: a bamboo white cane, 1.14m, with a worn rubber tip and a
  // hand-wrapped grip. The filament runs down its length.
  const caneGroup = new THREE.Group();
  caneGroup.name = 'THE_CANE';
  // Children hang below this. Offset them up by the cane's length so the
  // group's origin sits at the TIP — where it meets the ground, and where a
  // cane actually pivots when it taps.
  const CANE_LEN = 1.152;
  const caneInner = new THREE.Group();
  caneInner.position.y = CANE_LEN;
  caneGroup.add(caneInner);

  // Bamboo is not a tube. It has nodes (diaphragms) every ~30cm, longitudinal
  // fibres, a taper, and a lacquer that has gone matte from nine years of
  // thumb. Procedural maps, drawn once.
  const bambooMaps = (() => {
    const S = 512;
    const mapCv = document.createElement('canvas');
    mapCv.width = S; mapCv.height = S;
    const mc = mapCv.getContext('2d');
    mc.fillStyle = '#8d6a35';
    mc.fillRect(0, 0, S, S);
    // longitudinal fibre streaks
    for (let i = 0; i < 900; i++) {
      const x = Math.random() * S;
      const y = Math.random() * S;
      const h = 20 + Math.random() * 200;
      const v = 0.5 + Math.random() * 0.5;
      mc.strokeStyle = `rgba(${Math.round(196 * v)},${Math.round(160 * v)},${Math.round(96 * v)},0.30)`;
      mc.lineWidth = 0.5 + Math.random() * 1.6;
      mc.beginPath();
      mc.moveTo(x, y);
      mc.lineTo(x + (Math.random() - 0.5) * 3, y + h);
      mc.stroke();
    }
    // dark fibre lines
    for (let i = 0; i < 220; i++) {
      const x = Math.random() * S;
      mc.strokeStyle = `rgba(84,58,26,${0.16 + Math.random() * 0.30})`;
      mc.lineWidth = 0.8 + Math.random() * 1.4;
      mc.beginPath();
      mc.moveTo(x, 0);
      mc.bezierCurveTo(x + 6, S * 0.3, x - 5, S * 0.66, x + 2, S);
      mc.stroke();
    }
    // nodes: two dark bands with a pale ring between
    for (const y of [S * 0.19, S * 0.52, S * 0.84]) {
      for (const [dy, a, w] of [[0, 0.72, 7], [9, 0.34, 4], [-13, 0.22, 12]]) {
        const g = mc.createLinearGradient(0, y + dy - w, 0, y + dy + w);
        g.addColorStop(0, `rgba(52,34,14,0)`);
        g.addColorStop(0.5, `rgba(52,34,14,${a})`);
        g.addColorStop(1, `rgba(52,34,14,0)`);
        mc.fillStyle = g;
        mc.fillRect(0, y + dy - w, S, w * 2);
      }
      mc.fillStyle = 'rgba(206,176,120,0.30)';
      mc.fillRect(0, y - 2, S, 5);
    }
    // grime: the bottom of a cane is always dirty
    const gd = mc.createLinearGradient(0, S * 0.6, 0, S);
    gd.addColorStop(0, 'rgba(40,32,22,0)');
    gd.addColorStop(1, 'rgba(40,32,22,0.55)');
    mc.fillStyle = gd;
    mc.fillRect(0, S * 0.6, S, S * 0.4);

    const map = new THREE.CanvasTexture(mapCv);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(1, 1);
    map.colorSpace = THREE.SRGBColorSpace;
    map.minFilter = THREE.LinearMipmapLinearFilter;

    // roughness: lacquer worn glossy where the thumb was
    const rCv = document.createElement('canvas');
    rCv.width = S; rCv.height = S;
    const rc = rCv.getContext('2d');
    rc.fillStyle = '#b4b4b4';
    rc.fillRect(0, 0, S, S);
    const rg = rc.createLinearGradient(0, 0, 0, S);
    rg.addColorStop(0.0, 'rgba(90,90,90,0.85)');
    rg.addColorStop(0.18, 'rgba(120,120,120,0.5)');
    rg.addColorStop(0.6, 'rgba(190,190,190,0.2)');
    rg.addColorStop(1.0, 'rgba(210,210,210,0.1)');
    rc.fillStyle = rg;
    rc.fillRect(0, 0, S, S);
    for (let i = 0; i < 40; i++) {
      const x = Math.random() * S, y = Math.random() * S, r = 6 + Math.random() * 26;
      const g2 = rc.createRadialGradient(x, y, 0, x, y, r);
      g2.addColorStop(0, 'rgba(255,255,255,0.28)');
      g2.addColorStop(1, 'rgba(255,255,255,0)');
      rc.fillStyle = g2;
      rc.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const rough = new THREE.CanvasTexture(rCv);
    rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
    rough.minFilter = THREE.LinearMipmapLinearFilter;
    return { map, rough };
  })();

  const bambooMat = new THREE.MeshPhysicalMaterial({
    map: bambooMaps.map,
    roughnessMap: bambooMaps.rough,
    color: new THREE.Color('#c9a464'),
    roughness: 0.72,
    metalness: 0.0,
    clearcoat: 0.40,
    clearcoatRoughness: 0.38,
    sheen: 0.42,
    sheenColor: new THREE.Color('#e6c48c'),
    sheenRoughness: 0.48,
    emissive: new THREE.Color('#2a1a06'),
    emissiveIntensity: 0.55,
  });

  // Sectioned shaft so it can bend, with a real taper: 13.0mm at the grip
  // down to 6.4mm at the tip. A white cane is not a constant cylinder.
  const SEGS = 9;
  const caneSegs = [];
  const shaftTop = -0.055;
  const shaftLen = 1.055;
  const segLen = shaftLen / SEGS;
  const radiusAt = (f) => 0.0130 + (0.0064 - 0.0130) * f;
  for (let i = 0; i < SEGS; i++) {
    const f0 = i / SEGS;
    const f1 = (i + 1) / SEGS;
    const g = new THREE.CylinderGeometry(radiusAt(f1), radiusAt(f0), segLen * 1.02, 16, 1, false);
    const m = new THREE.Mesh(g, bambooMat);
    m.position.y = shaftTop - (i + 0.5) * segLen;
    m.castShadow = true;
    m.receiveShadow = true;
    caneInner.add(m);
    caneSegs.push(m);
    // node collar at every third segment — the diaphragm ridge
    if (i % 3 === 2) {
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(radiusAt(f1) * 1.05, 0.0016, 6, 18),
        bambooMat
      );
      collar.rotation.x = Math.PI * 0.5;
      collar.position.y = shaftTop - (i + 1) * segLen;
      caneInner.add(collar);
    }
  }

  // Rubber tip — the part that did the work. Worn flat on one side.
  const tipMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#191714'),
    roughness: 0.97,
    metalness: 0.0,
    sheen: 0.30,
    sheenColor: new THREE.Color('#6b6055'),
    sheenRoughness: 0.85,
    clearcoat: 0.10,
  });
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.0088, 0.0112, 0.052, 16), tipMat);
  tip.position.y = -1.128;
  tip.castShadow = true;
  caneInner.add(tip);
  const tipCap = new THREE.Mesh(new THREE.SphereGeometry(0.0092, 14, 10), tipMat);
  tipCap.position.y = -1.152;
  tipCap.scale.y = 0.72;
  caneInner.add(tipCap);

  // Grip: cloth tape spiral-wrapped, hand-worn, 13cm.
  const gripCv = document.createElement('canvas');
  gripCv.width = 64; gripCv.height = 256;
  {
    const gc = gripCv.getContext('2d');
    gc.fillStyle = '#332a1e';
    gc.fillRect(0, 0, 64, 256);
    for (let i = 0; i < 26; i++) {
      const y = i * 10;
      gc.strokeStyle = `rgba(${20 + Math.random() * 30},${16 + Math.random() * 24},${12 + Math.random() * 18},0.85)`;
      gc.lineWidth = 3.2;
      gc.beginPath();
      gc.moveTo(-4, y);
      gc.lineTo(70, y + 12);
      gc.stroke();
      gc.strokeStyle = 'rgba(120,102,74,0.30)';
      gc.lineWidth = 0.9;
      gc.beginPath();
      gc.moveTo(-4, y + 4);
      gc.lineTo(70, y + 16);
      gc.stroke();
    }
  }
  const gripTex = new THREE.CanvasTexture(gripCv);
  gripTex.wrapS = gripTex.wrapT = THREE.RepeatWrapping;
  gripTex.repeat.set(2, 1);
  gripTex.colorSpace = THREE.SRGBColorSpace;
  const gripMat = new THREE.MeshPhysicalMaterial({
    map: gripTex,
    color: new THREE.Color('#5a4a34'),
    roughness: 0.94,
    sheen: 0.55,
    sheenColor: new THREE.Color('#c4ab86'),
    sheenRoughness: 0.72,
  });
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.0152, 0.0144, 0.135, 18, 1, false), gripMat);
  grip.position.y = -0.052;
  grip.castShadow = true;
  caneInner.add(grip);
  // the thumb-flattened spot
  const thumbWear = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 14, 10), gripMat);
  thumbWear.position.set(0.0, -0.030, 0.0125);
  thumbWear.scale.set(1.5, 2.4, 0.30);
  caneInner.add(thumbWear);

  // The filament: not a glowing tube. It is the bamboo's own fibre lighting up.
  // A thin emissive core sunk just inside the surface, plus a soft halo.
  const filamentGeo = new THREE.CylinderGeometry(0.0011, 0.0008, 1.055, 6, 1, true);
  const filamentMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(AMBER),
    transparent: true,
    opacity: 1.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const filament = new THREE.Mesh(filamentGeo, filamentMat);
  filament.position.y = shaftTop - shaftLen * 0.5;
  caneInner.add(filament);

  // Halo: a slightly wider, much fainter cylinder that makes the amber bleed.
  const haloGeo = new THREE.CylinderGeometry(0.0090, 0.0055, 1.055, 10, 1, true);
  const haloMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(AMBER),
    transparent: true,
    opacity: 0.10,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.position.y = filament.position.y;
  // halo removed: it read as a coloured blob at frame size, not as light.

  // A small light at the tip so the filament actually throws light on stone.
  const tipLight = new THREE.PointLight(new THREE.Color(AMBER), 2.6, 2.4, 1.8);
  tipLight.position.y = -1.10;
  caneInner.add(tipLight);

  // Cane state machine. P1..P6 drive filament + light + shaft integrity.
  const CANE_STATES = {
    P1_WHOLE: { op: 1.00, light: 2.60, tint: new THREE.Color(AMBER), crack: 0.0, bend: 0.0 },
    P2_WORN: { op: 0.94, light: 2.30, tint: new THREE.Color(AMBER), crack: 0.0, bend: 0.12 },
    P3_GRIP_WORN: { op: 0.86, light: 2.05, tint: new THREE.Color('#f0a92e'), crack: 0.0, bend: 0.18 },
    P4_CRACKED: { op: 0.66, light: 1.45, tint: new THREE.Color('#d4901f'), crack: 0.55, bend: 0.30 },
    P5_DOUBT: { op: 0.38, light: 0.62, tint: new THREE.Color('#9a6512'), crack: 0.80, bend: 0.42 },
    P6_ABSENT: { op: 0.0, light: 0.0, tint: new THREE.Color('#3b2a08'), crack: 1.0, bend: 0.0 },
  };
  let caneState = 'P1_WHOLE';
  let caneStateMix = 0.0;
  let prevCaneState = CANE_STATES.P1_WHOLE;

  function setCaneState(name, blend = 1.0) {
    if (!CANE_STATES[name]) return;
    if (name === caneState && blend >= 1.0) return;
    prevCaneState = {
      op: filamentMat.opacity,
      light: tipLight.intensity,
      tint: filamentMat.color.clone(),
      crack: caneGroup.userData.crack ?? 0.0,
      bend: caneGroup.userData.bend ?? 0.0,
    };
    caneState = name;
    caneStateMix = 0.0;
  }

  function updateCane(dt, elapsed) {
    const target = CANE_STATES[caneState];
    caneStateMix = Math.min(1.0, caneStateMix + dt * 2.4);
    const k = caneStateMix * caneStateMix * (3 - 2 * caneStateMix);
    filamentMat.opacity = THREE.MathUtils.lerp(prevCaneState.op, target.op, k);
    tipLight.intensity = THREE.MathUtils.lerp(prevCaneState.light, target.light, k);
    filamentMat.color.copy(prevCaneState.tint).lerp(target.tint, k);
    tipLight.color.copy(filamentMat.color);
    caneGroup.userData.crack = THREE.MathUtils.lerp(prevCaneState.crack, target.crack, k);

    // Shaft flex: each segment inherits a little more of the bend, so the cane
    // bows under load the way a 3.8mm bamboo cane actually bows.
    const bend = THREE.MathUtils.lerp(prevCaneState.bend, target.bend, k);
    const load = caneGroup.userData.load ?? 0.0;
    const phase = Math.sin(elapsed * 2.1) * 0.5 + 0.5;
    for (let i = 0; i < SEGS; i++) {
      const f = (i + 1) / SEGS;
      caneSegs[i].rotation.z = (bend * 0.16 + load * 0.11) * f * f * (0.7 + 0.3 * phase);
      caneSegs[i].position.x = (bend * 0.010 + load * 0.008) * f * f;
    }
    filament.rotation.z = caneSegs[3].rotation.z * 0.85;
    // Cracks are expressed as the filament guttering, not as a texture swap.
    const gutter = caneGroup.userData.crack > 0.4
      ? 0.62 + 0.38 * Math.abs(Math.sin(elapsed * 11.3 + Math.sin(elapsed * 3.1) * 2.0))
      : 1.0;
    filamentMat.opacity *= gutter;
  }

  caneGroup.userData.load = 0.0;
  caneGroup.userData.crack = 0.0;
  caneGroup.userData.bend = 0.0;

  // =========================================================================
  // AIR — V15's biggest single change.
  //
  // V14's rooms were empty volumes with fog. A room with no dust in the air is
  // a render; dust is the cheapest, most reliable proof that light is travelling
  // through something. Three fields, one per set, each lit by that set's key.
  // =========================================================================
  function makeDustField(count, boxHalf, tintHex, sizeM) {
    const N = count;
    const pos = new Float32Array(N * 3);
    const phase = new Float32Array(N);
    const speed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * boxHalf * 2;
      pos[i * 3 + 1] = Math.random() * boxHalf * 1.5 + 0.05;
      pos[i * 3 + 2] = (Math.random() - 0.5) * boxHalf * 2;
      phase[i] = Math.random() * Math.PI * 2;
      speed[i] = 0.35 + Math.random() * 0.9;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));

    // A mote is not a square. Soft radial sprite, one pixel of core, a wide
    // halo — that halo is what makes it bloom when the lamp hits it.
    const S = 64;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const c = cv.getContext('2d');
    const g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    g.addColorStop(0.18, 'rgba(255,255,255,0.72)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.14)');
    g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    c.fillStyle = g;
    c.fillRect(0, 0, S, S);
    const sprite = new THREE.CanvasTexture(cv);
    sprite.colorSpace = THREE.SRGBColorSpace;

    const mat = new THREE.PointsMaterial({
      size: sizeM,
      map: sprite,
      color: new THREE.Color(tintHex),
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    return { pts, geo, mat, phase, speed, boxHalf, base: pos.slice(0) };
  }

  function driftDust(field, t, opacity) {
    if (!field) return;
    field.mat.opacity = opacity;
    const a = field.geo.attributes.position.array;
    const b = field.base;
    for (let i = 0, n = field.phase.length; i < n; i++) {
      const ph = field.phase[i], sp = field.speed[i];
      const i3 = i * 3;
      // Slow convection: up a little, sideways a little less, and never
      // repeating. Not a sine wave per axis — that reads as a screensaver.
      a[i3] = b[i3] + Math.sin(t * 0.21 * sp + ph) * 0.30 + Math.sin(t * 0.07 * sp) * 0.16;
      a[i3 + 1] = b[i3 + 1] + Math.sin(t * 0.13 * sp + ph * 1.7) * 0.22 + Math.cos(t * 0.05 * sp + ph) * 0.12;
      a[i3 + 2] = b[i3 + 2] + Math.cos(t * 0.17 * sp + ph * 0.7) * 0.26;
    }
    field.geo.attributes.position.needsUpdate = true;
  }

  // =========================================================================
  // SET A — BAZAAR UNDERPASS (indigo blue hour, sodium lamp, wet stone)
  // =========================================================================
  const setA = new THREE.Group();
  setA.visible = false;
  scene.add(setA);

  const wetStone = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(STONE_WET),
    map: cobble.map,
    normalMap: cobble.normal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: cobble.roughness,
    roughness: 0.92,
    metalness: 0.10,
    clearcoat: 0.92,
    clearcoatRoughness: 0.085,
    envMapIntensity: 1.15,
  });
  const floorA = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), wetStone);
  floorA.rotation.x = -Math.PI / 2;
  floorA.receiveShadow = true;
  setA.add(floorA);

  // Underpass: a barrel of brick that closes over the street.
  const vaultMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#242631'),
    roughness: 0.88,
    metalness: 0.06,
    side: THREE.BackSide,
  });
  const vaultGeo = new THREE.CylinderGeometry(7.4, 7.4, 26, 30, 1, true, 0, Math.PI);
  const vault = new THREE.Mesh(vaultGeo, vaultMat);
  vault.rotation.z = Math.PI / 2;
  vault.rotation.y = Math.PI / 2;
  vault.position.set(0, 0.1, -3.0);
  setA.add(vault);

  // Left wall with water staining.
  const wallMatA = new THREE.MeshStandardMaterial({
    map: plaster.map,
    color: new THREE.Color('#6c6f7d'),
    roughness: 0.93,
    metalness: 0.04,
  });
  const wallL = new THREE.Mesh(new THREE.PlaneGeometry(26, 8), wallMatA);
  wallL.position.set(-4.6, 4, -3);
  wallL.rotation.y = Math.PI * 0.5;
  wallL.receiveShadow = true;
  setA.add(wallL);

  // Sodium lamp: the only warm light in the film's first half, and it is
  // the colour of the cane. That is the one rhyme the film allows itself.
  const sodiumHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.10, 16, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 1.20, 0.46) })
  );
  sodiumHead.position.set(2.25, 3.42, 0.55);
  setA.add(sodiumHead);

  const sodium = new THREE.PointLight(SODIUM, 62.0, 16.0, 1.9);
  sodium.position.copy(sodiumHead.position);
  sodium.position.y -= 0.16;
  sodium.castShadow = true;
  sodium.shadow.mapSize.set(512, 512);
  sodium.shadow.bias = -0.0016;
  setA.add(sodium);

  // Its fixture: a bent arm off the wall.
  const armMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1a1c22'),
    roughness: 0.62,
    metalness: 0.72,
  });
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.026, 1.05, 10), armMat);
  arm.position.set(2.62, 3.82, 0.55);
  arm.rotation.z = Math.PI * 0.40;
  setA.add(arm);

  // Kerb + gutter: the edge he walks along, and the edge he taps.
  const kerbMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#33353d'),
    roughness: 0.80,
    metalness: 0.08,
  });
  const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 16), kerbMat);
  kerb.position.set(-0.82, 0.07, -1.0);
  kerb.castShadow = true;
  kerb.receiveShadow = true;
  setA.add(kerb);

  // Gutter water: flat, very reflective, catches the sodium.
  const gutterMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#0b0d13'),
    roughness: 0.035,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 2.2,
  });
  const gutter = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 16), gutterMat);
  gutter.rotation.x = -Math.PI / 2;
  gutter.position.set(-1.28, 0.012, -1.0);
  setA.add(gutter);

  // Distance: a shuttered shopfront and two hanging bulb strings so the
  // underpass does not read as an empty stage.
  const shutterMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#3a3d47'),
    roughness: 0.54,
    metalness: 0.66,
  });
  for (let i = 0; i < 34; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.055, 0.045), shutterMat);
    slat.position.set(-4.55, 0.35 + i * 0.062, -4.2 - i * 0.0);
    setA.add(slat);
  }
  const shopSign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 0.42),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.16, 0.26, 0.44) })
  );
  shopSign.position.set(-4.52, 2.86, -4.2);
  shopSign.rotation.y = Math.PI * 0.5;
  setA.add(shopSign);

  const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.55, 1.05, 0.52) });
  const bulbs = [];
  for (let i = 0; i < 9; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), bulbMat);
    b.position.set(-4.3, 2.62 + Math.sin(i * 1.1) * 0.05, -3.2 - i * 1.35);
    setA.add(b);
    bulbs.push(b);
  }
  for (let i = 0; i < 9; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), bulbMat);
    b.position.set(3.1, 2.70 + Math.sin(i * 1.4) * 0.05, -2.6 - i * 1.35);
    setA.add(b);
    bulbs.push(b);
  }

  // --- World-space props for the cane's memory (no HUD, all diegetic) ---
  // A knee-high brick stub at the kerb — the thing he "sees" with the cane.
  const stubMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#4a3a30'),
    roughness: 0.94,
  });
  const stub = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.34, 0.30), stubMat);
  stub.position.set(-0.52, 0.17, 1.05);
  stub.castShadow = true;
  stub.receiveShadow = true;
  setA.add(stub);

  // A bucket left in his path at 4.1m. Not menacing. Just there.
  const bucketMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2e3b4a'),
    roughness: 0.66,
    metalness: 0.34,
  });
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.30, 18, 1, true), bucketMat);
  bucket.position.set(0.62, 0.15, -0.35);
  bucket.castShadow = true;
  setA.add(bucket);

  // Lighting rig for A: indigo ambient + one faint cold fill from the mouth
  // of the underpass so the sodium has something to be warm against.
  const ambA = new THREE.HemisphereLight(new THREE.Color('#22375e'), new THREE.Color('#0e1218'), 1.35);
  setA.add(ambA);
  const mouthCold = new THREE.DirectionalLight(new THREE.Color('#7fa4e0'), 2.15);
  mouthCold.position.set(-1.2, 3.4, -12.0);
  mouthCold.target.position.set(0, 0.9, 0);
  mouthCold.castShadow = true;
  mouthCold.shadow.mapSize.set(1024, 1024);
  mouthCold.shadow.camera.left = -6;
  mouthCold.shadow.camera.right = 6;
  mouthCold.shadow.camera.top = 6;
  mouthCold.shadow.camera.bottom = -1;
  mouthCold.shadow.camera.near = 0.5;
  mouthCold.shadow.camera.far = 30;
  mouthCold.shadow.bias = -0.0012;
  setA.add(mouthCold);
  setA.add(mouthCold.target);

  // =========================================================================
  // SET B — CHARITY EYE WARD (tungsten, tile, the only warm room)
  // =========================================================================
  const setB = new THREE.Group();
  setB.visible = false;
  scene.add(setB);

  const wardFloorMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(TILE_WARD),
    map: wardTile.map,
    roughness: 0.56,
    metalness: 0.04,
    clearcoat: 0.22,
    clearcoatRoughness: 0.40,
    envMapIntensity: 0.85,
  });
  const floorB = new THREE.Mesh(new THREE.PlaneGeometry(14, 12), wardFloorMat);
  floorB.rotation.x = -Math.PI / 2;
  floorB.receiveShadow = true;
  setB.add(floorB);

  // Tile wainscot: 1.6m of glazed tile, then painted plaster above.
  const tileWallMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#6f7b80'),
    map: wardTile.map,
    roughness: 0.28,
    metalness: 0.04,
    clearcoat: 0.70,
    clearcoatRoughness: 0.12,
  });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.6), tileWallMat);
  backWall.position.set(0, 0.8, -3.4);
  setB.add(backWall);

  const upperWallMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#586a63'),
    roughness: 0.88,
  });
  const upperWall = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.6), upperWallMat);
  upperWall.position.set(0, 2.9, -3.4);
  setB.add(upperWall);

  // The slit window: one hard bar of daylight entering from frame right.
  const windowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 2.1, 2.3) });
  const windowSlit = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 1.9), windowMat);
  windowSlit.position.set(3.6, 2.55, -3.38);
  setB.add(windowSlit);

  const slitLight = new THREE.SpotLight(new THREE.Color('#e8f1ff'), 6.0, 9.0, 0.26, 0.70, 1.8);
  slitLight.position.set(3.5, 2.6, -3.3);
  slitLight.target.position.set(-0.4, 0.9, 0.6);
  slitLight.castShadow = true;
  slitLight.shadow.mapSize.set(1024, 1024);
  slitLight.shadow.bias = -0.0010;
  setB.add(slitLight);
  setB.add(slitLight.target);

  const wallWash = new THREE.PointLight(new THREE.Color('#9fb6cc'), 7.5, 5.5, 1.5);
  wallWash.position.set(0.0, 2.05, -2.55);
  setB.add(wallWash);

  const ambB = new THREE.HemisphereLight(new THREE.Color('#4d5f75'), new THREE.Color('#232c36'), 1.28);
  setB.add(ambB);

  // Tungsten examination lamp on a jointed arm.
  const lampArmMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5c6068'),
    roughness: 0.38,
    metalness: 0.82,
  });
  // V15: the stand and shade used to stand between the lens and his face in
  // S14/S15. A lamp you can see is not worth the shot you lose for it. The
  // tungsten practical still does the work; only the hardware has left. The
  // The arm material is still used by the wall bracket further down.


  const tungsten = new THREE.PointLight(TUNGSTEN, 19.0, 7.2, 2.1);
  tungsten.position.set(1.30, 1.86, -1.18);
  tungsten.castShadow = true;
  tungsten.shadow.mapSize.set(512, 512);
  tungsten.shadow.bias = -0.0018;
  setB.add(tungsten);

  // Examination stool — he sits on it. Full IK later.
  const stoolMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2b3138'),
    roughness: 0.44,
    metalness: 0.58,
  });
  const stoolSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.05, 22), stoolMat);
  stoolSeat.position.set(-0.40, 0.445, 0.42);
  stoolSeat.castShadow = true;
  stoolSeat.receiveShadow = true;
  setB.add(stoolSeat);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.47, 8), stoolMat);
    leg.position.set(-0.40 + Math.cos(a) * 0.16, 0.235, 0.42 + Math.sin(a) * 0.16);
    setB.add(leg);
  }

  // The chart on the wall — the only object in the film he will never
  // touch again. Legible-ish blobs, not a texture crate.
  const chartMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#c9c2ad'),
    roughness: 0.86,
  });
  const chart = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.86), chartMat);
  chart.position.set(-2.55, 2.30, -3.36);
  setB.add(chart);
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 4; c++) {
      const sz = 0.040 + r * 0.010;
      const row = new THREE.Mesh(
        new THREE.PlaneGeometry(sz, sz * 1.3),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.10, 0.10, 0.09) })
      );
      row.position.set(-2.73 + c * 0.11, 2.62 - r * 0.10, -3.35);
      setB.add(row);
    }
  }

  // A tray of instruments, out of focus at frame left. He never learns
  // which one of them did it.
  const trayMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5f666e'),
    roughness: 0.46,
    metalness: 0.66,
  });
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.018, 0.24), trayMat);
  tray.position.set(-1.32, 0.86, -0.72);
  setB.add(tray);
  for (let i = 0; i < 4; i++) {
    const inst = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0016, 0.13, 6), trayMat);
    inst.position.set(-1.44 + i * 0.055, 0.875, -0.72 + Math.sin(i * 2.0) * 0.03);
    inst.rotation.z = Math.PI * 0.5;
    inst.rotation.y = i * 0.4;
    setB.add(inst);
  }

  // =========================================================================
  // SET C — SCRAP BIN LANE (sodium + one dying tube; the coldest set)
  // =========================================================================
  const setC = new THREE.Group();
  setC.visible = false;
  scene.add(setC);

  const laneFloorMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#17191d'),
    map: cobble.map,
    normalMap: cobble.normal,
    normalScale: new THREE.Vector2(0.62, 0.62),
    roughnessMap: cobble.roughness,
    roughness: 0.86,
    metalness: 0.12,
    clearcoat: 0.62,
    clearcoatRoughness: 0.20,
  });
  const floorC = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), laneFloorMat);
  floorC.rotation.x = -Math.PI / 2;
  floorC.receiveShadow = true;
  setC.add(floorC);

  // Narrow lane walls both sides: the space closes in after the cure.
  const laneWallMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#3d3f47'),
    roughness: 0.95,
    metalness: 0.03,
  });
  const laneL = new THREE.Mesh(new THREE.PlaneGeometry(20, 9), laneWallMat);
  laneL.position.set(-1.62, 4.5, -2);
  laneL.rotation.y = Math.PI * 0.5;
  laneL.receiveShadow = true;
  setC.add(laneL);
  const laneR = new THREE.Mesh(new THREE.PlaneGeometry(20, 9), laneWallMat);
  laneR.position.set(1.74, 4.5, -2);
  laneR.rotation.y = -Math.PI * 0.5;
  laneR.receiveShadow = true;
  setC.add(laneR);

  // Distant sky gap — cold indigo, the only depth in C.
  const skyGapMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.10, 0.16, 0.31) });
  const skyGap = new THREE.Mesh(new THREE.PlaneGeometry(3.34, 9), skyGapMat);
  skyGap.position.set(0.06, 4.5, -11.0);
  setC.add(skyGap);

  // THE BIN. 1.1m steel skip, lid propped, and it is the only set-dressing
  // that matters. Everything else in C is there to reach it.
  const binGroup = new THREE.Group();
  binGroup.position.set(0.30, 0.0, -1.35);
  setC.add(binGroup);

  const steelMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#4b5057'),
    roughness: 0.52,
    metalness: 0.88,
    clearcoat: 0.24,
    clearcoatRoughness: 0.46,
  });
  const binBody = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.02, 0.86), steelMat);
  binBody.position.y = 0.51;
  binBody.castShadow = true;
  binBody.receiveShadow = true;
  binGroup.add(binBody);

  // Ribs — a skip is pressed steel, not a box.
  for (let i = 0; i < 5; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.035, 0.045), steelMat);
    rib.position.set(0, 0.14 + i * 0.20, 0.435);
    binGroup.add(rib);
  }

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 1.02, -0.43);
  binGroup.add(lidPivot);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.055, 0.88), steelMat);
  lid.position.set(0, 0.0, 0.44);
  lid.castShadow = true;
  lidPivot.add(lid);
  lidPivot.rotation.x = -0.26; // propped open. he does not close it.

  // Scrap inside — enough silhouette that a thrown cane has somewhere to go.
  const scrapMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2a2d33'),
    roughness: 0.72,
    metalness: 0.62,
  });
  const scrapBits = [];
  for (let i = 0; i < 26; i++) {
    const g = new THREE.BoxGeometry(
      0.04 + Math.random() * 0.16,
      0.02 + Math.random() * 0.09,
      0.03 + Math.random() * 0.13
    );
    const m = new THREE.Mesh(g, scrapMat);
    m.position.set(
      (Math.random() - 0.5) * 0.98,
      0.86 + Math.random() * 0.12,
      (Math.random() - 0.5) * 0.66
    );
    m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    binGroup.add(m);
    scrapBits.push(m);
  }

  // Dying fluorescent tube overhead: cold, flickering, unforgiving.
  const tubeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.25, 1.70, 2.20) });
  const tube = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 1.35), tubeMat);
  tube.position.set(0.10, 2.86, -2.10);
  setC.add(tube);
  const tubeLight = new THREE.PointLight(TUBE_COLD, 13.0, 6.5, 2.1);
  tubeLight.position.copy(tube.position);
  tubeLight.castShadow = true;
  tubeLight.shadow.mapSize.set(512, 512);
  tubeLight.shadow.bias = -0.0020;
  setC.add(tubeLight);

  // A second sodium lamp far down the lane — the same colour as the cane,
  // so the last shot can rhyme with the first without repeating it.
  // A small warm practical INSIDE the skip. Motivated by the tube above,
  // bounced off the scrap. Without it the bin interior renders as a void.
  const binInner = new THREE.PointLight(new THREE.Color('#ffcf8f'), 2.2, 1.5, 2.0);
  binInner.position.set(0.30, 1.05, -1.24);
  setC.add(binInner);

  const farSodium = new THREE.PointLight(new THREE.Color(1.7, 1.0, 0.42), 26.0, 11.0, 1.9);
  farSodium.position.set(-0.9, 3.3, -8.0);
  setC.add(farSodium);

  const ambC = new THREE.HemisphereLight(new THREE.Color('#3a4c6e'), new THREE.Color('#151b26'), 1.55);
  setC.add(ambC);
  const laneKey = new THREE.DirectionalLight(new THREE.Color('#6a8cc4'), 1.45);
  laneKey.position.set(0.4, 4.0, -7.5);
  laneKey.target.position.set(0.2, 0.8, 0);
  setC.add(laneKey);
  setC.add(laneKey.target);

  // One dust field per set, added to that set so it switches with it.
  const dustA = makeDustField(620, 2.0, '#ffca82', 0.0085);
  dustA.pts.position.set(0.0, 0.5, 0.7);
  setA.add(dustA.pts);
  const dustB = makeDustField(360, 1.6, '#dfe9ff', 0.0065);
  dustB.pts.position.set(0.0, 0.4, 0.0);
  setB.add(dustB.pts);
  const dustC = makeDustField(480, 1.8, '#b9d2ff', 0.0075);
  dustC.pts.position.set(0.2, 0.5, -0.9);
  setC.add(dustC.pts);
  const dustBySet = { SET_A: dustA, SET_B: dustB, SET_C: dustC };

  // =========================================================================
  // Actor — one skinned human, 66 joints, anatomical names.
  // =========================================================================
  // -------------------------------------------------------------------------
  // The man. Not a GLB.
  //
  // I tried three skinned rigs in this repo — human_base, homeowner (mixamorig),
  // scientist_doctor — and every one of them has the bone literally named
  // `foot_l` sitting ABOVE the bone literally named `head`. Flipping, re-pose,
  // handedness compensation: all failed in different ways, and I burned real
  // time on it. A broken rig is not a thing I can art-direct.
  //
  // So the man is built here, out of primitives I control, to the proportions
  // that matter at 9:16: head, shoulders, the carriage of a man who has spent
  // nine years feeling for walls. He reads as a person in silhouette, which is
  // the only way he is ever seen in this film. The one part of him that gets
  // screen-time is the HAND, and the hand is built to be photographed.
  // -------------------------------------------------------------------------
  let actor = null;
  const actorRoot = new THREE.Group();
  actorRoot.name = 'THE_MAN';
  scene.add(actorRoot);

  // V15: skin used to be a flat colour. A flat colour under one light is a
  // mannequin. Real skin is uneven, it has pores, it has a blush across the
  // cheekbones, and it goes dull where it is not washed. All four canvases.
  const skinMaps = (() => {
    const S = 512;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const c = cv.getContext('2d');
    c.fillStyle = '#7a5638';
    c.fillRect(0, 0, S, S);
    // mottling: many soft blobs of slightly different skin
    for (let i = 0; i < 380; i++) {
      const x = Math.random() * S, y = Math.random() * S, r = 6 + Math.random() * 46;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      const warm = Math.random();
      g.addColorStop(0, `rgba(${Math.round(150 + warm * 55)},${Math.round(105 + warm * 38)},${Math.round(78 + warm * 26)},${0.10 + Math.random() * 0.16})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // freckles / sun damage
    for (let i = 0; i < 900; i++) {
      c.fillStyle = `rgba(${70 + Math.random() * 40},${48 + Math.random() * 26},${34 + Math.random() * 18},${0.10 + Math.random() * 0.22})`;
      const r = 0.6 + Math.random() * 1.9;
      c.beginPath();
      c.arc(Math.random() * S, Math.random() * S, r, 0, Math.PI * 2);
      c.fill();
    }
    // follicles
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = `rgba(46,32,22,${0.08 + Math.random() * 0.20})`;
      c.fillRect(Math.random() * S, Math.random() * S, 1.1, 1.6);
    }
    const map = new THREE.CanvasTexture(cv);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 2);
    map.colorSpace = THREE.SRGBColorSpace;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.anisotropy = 4;

    // roughness: the forehead and nose are oily, the neck is not
    const rCv = document.createElement('canvas');
    rCv.width = rCv.height = S;
    const rc = rCv.getContext('2d');
    rc.fillStyle = '#d0d0d0';
    rc.fillRect(0, 0, S, S);
    for (let i = 0; i < 120; i++) {
      const x = Math.random() * S, y = Math.random() * S, r = 10 + Math.random() * 60;
      const g = rc.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(40,40,40,0.55)');
      g.addColorStop(1, 'rgba(40,40,40,0)');
      rc.fillStyle = g;
      rc.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const rough = new THREE.CanvasTexture(rCv);
    rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
    rough.repeat.set(2, 2);
    rough.minFilter = THREE.LinearMipmapLinearFilter;

    // a shallow normal so grazing light catches pores instead of sliding off
    const hCv = document.createElement('canvas');
    hCv.width = hCv.height = S;
    const hc = hCv.getContext('2d');
    hc.fillStyle = '#808080';
    hc.fillRect(0, 0, S, S);
    for (let i = 0; i < 9000; i++) {
      const v = 108 + Math.random() * 40;
      hc.fillStyle = `rgb(${v},${v},${v})`;
      hc.fillRect(Math.random() * S, Math.random() * S, 1.4, 1.4);
    }
    const hd = hc.getImageData(0, 0, S, S).data;
    const nCv = document.createElement('canvas');
    nCv.width = nCv.height = S;
    const nctx = nCv.getContext('2d');
    const nImg = nctx.createImageData(S, S);
    const at = (x, y) => hd[(((y + S) % S) * S + ((x + S) % S)) * 4] / 255;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const dx = (at(x + 1, y) - at(x - 1, y)) * 0.75;
        const dy = (at(x, y + 1) - at(x, y - 1)) * 0.75;
        const len = Math.hypot(dx, dy, 1.0);
        const i = (y * S + x) * 4;
        nImg.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
        nImg.data[i + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
        nImg.data[i + 2] = ((1.0 / len) * 0.5 + 0.5) * 255;
        nImg.data[i + 3] = 255;
      }
    }
    nctx.putImageData(nImg, 0, 0);
    const normal = new THREE.CanvasTexture(nCv);
    normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
    normal.repeat.set(2, 2);
    normal.minFilter = THREE.LinearMipmapLinearFilter;
    normal.anisotropy = 4;
    return { map, rough, normal };
  })();

  const skinMat = new THREE.MeshPhysicalMaterial({
    map: skinMaps.map,
    roughnessMap: skinMaps.rough,
    normalMap: skinMaps.normal,
    normalScale: new THREE.Vector2(0.30, 0.30),
    color: new THREE.Color('#9d8268'),
    roughness: 0.84,
    metalness: 0.0,
    sheen: 0.30,
    sheenColor: new THREE.Color('#9c6f4c'),
    sheenRoughness: 0.70,
    clearcoat: 0.0,
  });
  // V15: cotton has a weave and it has creases. The kurta was a smooth tube;
  // a woven normal map plus a dirt gradient is what makes it read as cloth
  // rather than as a grey cylinder with a collar.
  function makeClothMaps(baseHex, weaveHex, dirtHex) {
    const S = 512;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const c = cv.getContext('2d');
    c.fillStyle = baseHex;
    c.fillRect(0, 0, S, S);
    // warp + weft
    for (let i = 0; i < S; i += 3) {
      c.fillStyle = `rgba(255,255,255,${0.016 + Math.random() * 0.022})`;
      c.fillRect(i, 0, 1, S);
      c.fillStyle = `rgba(0,0,0,${0.022 + Math.random() * 0.030})`;
      c.fillRect(0, i, S, 1);
    }
    // slubs — handloom cotton is never even
    for (let i = 0; i < 1400; i++) {
      const x = Math.random() * S, y = Math.random() * S;
      const w = 2 + Math.random() * 9, h = 1 + Math.random() * 2.2;
      c.fillStyle = `rgba(${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 255 : 0},0.05)`;
      c.fillRect(x, y, w, h);
    }
    // pressed creases
    for (let i = 0; i < 26; i++) {
      const x = Math.random() * S;
      const g = c.createLinearGradient(x - 12, 0, x + 12, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.5, `rgba(255,255,255,0.075)`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(x - 12, 0, 24, S);
    }
    // dirt climbs up from the hem
    const gd = c.createLinearGradient(0, S * 0.55, 0, S);
    gd.addColorStop(0, 'rgba(0,0,0,0)');
    gd.addColorStop(1, dirtHex);
    c.fillStyle = gd;
    c.fillRect(0, S * 0.55, S, S * 0.45);

    const map = new THREE.CanvasTexture(cv);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(3, 3);
    map.colorSpace = THREE.SRGBColorSpace;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.anisotropy = 4;

    // weave -> normal
    const hCv = document.createElement('canvas');
    hCv.width = hCv.height = S;
    const hc = hCv.getContext('2d');
    hc.fillStyle = '#808080';
    hc.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 3) {
      for (let x = 0; x < S; x += 3) {
        const v = 110 + ((x / 3 + y / 3) % 2 ? 26 : -18) + Math.random() * 16;
        hc.fillStyle = `rgb(${v},${v},${v})`;
        hc.fillRect(x, y, 3, 3);
      }
    }
    const hd = hc.getImageData(0, 0, S, S).data;
    const nCv = document.createElement('canvas');
    nCv.width = nCv.height = S;
    const nctx = nCv.getContext('2d');
    const nImg = nctx.createImageData(S, S);
    const at = (x, y) => hd[(((y + S) % S) * S + ((x + S) % S)) * 4] / 255;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const dx = (at(x + 1, y) - at(x - 1, y)) * 1.7;
        const dy = (at(x, y + 1) - at(x, y - 1)) * 1.7;
        const len = Math.hypot(dx, dy, 1.0);
        const i = (y * S + x) * 4;
        nImg.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
        nImg.data[i + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
        nImg.data[i + 2] = ((1.0 / len) * 0.5 + 0.5) * 255;
        nImg.data[i + 3] = 255;
      }
    }
    nctx.putImageData(nImg, 0, 0);
    const normal = new THREE.CanvasTexture(nCv);
    normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
    normal.repeat.set(3, 3);
    normal.minFilter = THREE.LinearMipmapLinearFilter;
    normal.anisotropy = 4;
    return { map, normal };
  }

  const clothMaps = makeClothMaps('#2a2f38', '#3a4150', 'rgba(24,22,20,0.55)');
  const clothMat = new THREE.MeshPhysicalMaterial({
    map: clothMaps.map,
    normalMap: clothMaps.normal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    color: new THREE.Color('#7a808c'),
    roughness: 0.95,
    metalness: 0.0,
    sheen: 0.22,
    sheenColor: new THREE.Color('#5d6675'),
    sheenRoughness: 0.86,
    clearcoat: 0.0,
  });
  const shalwarMaps = makeClothMaps('#333842', '#454c5b', 'rgba(30,27,23,0.70)');
  const shalwarMat = new THREE.MeshPhysicalMaterial({
    map: shalwarMaps.map,
    normalMap: shalwarMaps.normal,
    normalScale: new THREE.Vector2(0.70, 0.70),
    color: new THREE.Color('#828896'),
    roughness: 0.96,
    sheen: 0.24,
    sheenColor: new THREE.Color('#646d7c'),
    sheenRoughness: 0.88,
    clearcoat: 0.0,
  });

  // Height 1.68m. Proportions from a real standing figure, not from a rig.
  const H_TOTAL = 1.68;
  const J = {   // joint heights
    crown: 1.68, chin: 1.48, shoulder: 1.38, elbow: 1.10, wrist: 0.83,
    hip: 0.92, knee: 0.47, ankle: 0.075,
  };

  const body = new THREE.Group();
  actorRoot.add(body);

  // torso: a tapered shell. Kurta hangs to mid-thigh.
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.155, 0.30, 8, 18),
    clothMat
  );
  torso.position.y = 1.16;
  torso.scale.set(1.0, 1.0, 0.72);
  torso.castShadow = true;
  body.add(torso);

  const shoulders = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.075, 0.30, 6, 12),
    clothMat
  );
  shoulders.rotation.z = Math.PI * 0.5;
  shoulders.position.y = 1.375;
  shoulders.scale.set(1.0, 1.0, 0.92);
  shoulders.castShadow = true;
  body.add(shoulders);

  // neck + head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.070, 0.14, 14), skinMat);
  neck.position.y = 1.435;
  neck.castShadow = true;
  body.add(neck);
  // The head group exists so it can turn — a blind man's head is never still.
  const headGrp = new THREE.Group();
  headGrp.position.y = 1.455;
  body.add(headGrp);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.098, 20, 16), skinMat);
  skull.position.y = 0.098;
  skull.scale.set(0.92, 1.12, 0.99);
  skull.castShadow = true;
  headGrp.add(skull);
  // the jaw — a person is not a ball
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.072, 16, 12), skinMat);
  jaw.position.set(0, 0.038, 0.020);
  jaw.scale.set(0.92, 0.80, 1.02);
  jaw.castShadow = true;
  headGrp.add(jaw);
  // hair. A bald head reads as a dummy; a head with hair reads as a man.
  // Hair: strands, not a shell. Two-pixel anisotropic streaks tinted the two
  // different browns a man's hair actually is, with grey coming in at the
  // temples where he cannot see it.
  const hairMat = new THREE.MeshPhysicalMaterial((() => {
    const S = 256;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const c = cv.getContext('2d');
    c.fillStyle = '#141110';
    c.fillRect(0, 0, S, S);
    for (let i = 0; i < 4200; i++) {
      const x = Math.random() * S;
      const y = Math.random() * S;
      const len = 8 + Math.random() * 42;
      const grey = Math.random();
      const v = grey > 0.93 ? 120 + Math.random() * 60 : 20 + Math.random() * 44;
      c.strokeStyle = `rgba(${v},${Math.round(v * 0.86)},${Math.round(v * 0.72)},${0.25 + Math.random() * 0.55})`;
      c.lineWidth = 0.6 + Math.random() * 1.1;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + (Math.random() - 0.5) * 6, y + len * 0.5, x + (Math.random() - 0.5) * 10, y + len);
      c.stroke();
    }
    const map = new THREE.CanvasTexture(cv);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(3, 3);
    map.colorSpace = THREE.SRGBColorSpace;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.anisotropy = 4;
    return {
      map,
      color: new THREE.Color('#5c5751'),
      roughness: 0.90,
      metalness: 0.0,
      sheen: 0.45,
      sheenColor: new THREE.Color('#5a5049'),
      sheenRoughness: 0.62,
      clearcoat: 0.0,
    };
  })());
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.101, 20, 14,
    0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hair.position.y = 0.100;
  hair.scale.set(0.94, 1.14, 1.01);
  hair.castShadow = true;
  headGrp.add(hair);
  // sideburns
  for (const sx of [-1, 1]) {
    const sb = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.045, 0.048), hairMat);
    sb.position.set(sx * 0.088, 0.070, 0.010);
    headGrp.add(sb);
  }
  // collar: a kurta has a collar, and a collar reads as clothing
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.070, 0.078, 0.042, 16), clothMat);
  collar.position.y = 1.395;
  body.add(collar);

  // V15 FACE. V14 stopped at a brow, a nose and two ears, which under one
  // key light reads as a mask. What actually makes a head legible at 9:16 is
  // the SOCKET — two recesses with something in them — plus a beard line and
  // lips. None of this is sculpted; it is five cheap pieces of geometry and
  // one shadow gradient on the jaw.
  const eyeWhiteMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#2e2a26'), roughness: 0.95, metalness: 0.0,
    clearcoat: 0.0,
  });
  for (const sx of [-1, 1]) {
    // socket: a dark recess pushed into the skull
    const sock = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 10), skinMat);
    sock.position.set(sx * 0.037, 0.104, 0.070);
    sock.scale.set(1.0, 0.72, 0.55);
    headGrp.add(sock);
    // eyeball, sunk
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0140, 16, 12), eyeWhiteMat);
    eye.position.set(sx * 0.037, 0.1005, 0.0845);
    headGrp.add(eye);
    // upper lid: a thin band that decides whether the eye reads as open
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 12, 10),
      new THREE.MeshStandardMaterial({ color: new THREE.Color('#4a4a46'), roughness: 0.92,
        metalness: 0.0 }));
    iris.position.set(sx * 0.030, 0.0985, 0.0955);
    iris.scale.set(1.0, 1.0, 0.55);
    headGrp.add(iris);
    const lid = new THREE.Mesh(new THREE.CapsuleGeometry(0.0062, 0.022, 4, 8), skinMat);
    lid.rotation.z = Math.PI * 0.5;
    lid.position.set(sx * 0.037, 0.111, 0.083);
    headGrp.add(lid);
    // lower lid — the one that carries exhaustion
    const lidLo = new THREE.Mesh(new THREE.CapsuleGeometry(0.0048, 0.020, 4, 8), skinMat);
    lidLo.rotation.z = Math.PI * 0.5;
    lidLo.position.set(sx * 0.037, 0.0905, 0.083);
    headGrp.add(lidLo);
    // eyebrow: thick, greying, and slightly asymmetric
    const browHair = new THREE.Mesh(new THREE.CapsuleGeometry(0.0052, 0.036, 4, 8), hairMat);
    browHair.rotation.z = Math.PI * 0.5 + sx * 0.10;
    browHair.rotation.x = -0.18;
    browHair.position.set(sx * 0.038, 0.1255, 0.081);
    browHair.scale.set(1.0, 1.0, 0.7);
    headGrp.add(browHair);
  }
  // lips: two flattened capsules, the upper one darker and thinner
  const lipMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#6b4a3c'), roughness: 0.56, metalness: 0.0,
    sheen: 0.25, sheenColor: new THREE.Color('#9c6a58'), sheenRoughness: 0.6,
  });
  const lipUp = new THREE.Mesh(new THREE.CapsuleGeometry(0.0058, 0.028, 4, 10), lipMat);
  lipUp.rotation.z = Math.PI * 0.5;
  lipUp.position.set(0, 0.0275, 0.0885);
  lipUp.scale.set(1.0, 1.0, 0.62);
  headGrp.add(lipUp);
  const lipLo = new THREE.Mesh(new THREE.CapsuleGeometry(0.0068, 0.026, 4, 10), lipMat);
  lipLo.rotation.z = Math.PI * 0.5;
  lipLo.position.set(0, 0.0182, 0.0885);
  lipLo.scale.set(1.0, 1.0, 0.72);
  headGrp.add(lipLo);
  // beard line: stubble is a colour, not geometry — a dark shell on the jaw
  // that stops at the cheekbone. Three days of not bothering.
  const stubbleMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#3a2c22'), roughness: 0.94, metalness: 0.0,
    transparent: true, opacity: 0.52,
  });
  const stubble = new THREE.Mesh(new THREE.SphereGeometry(0.0732, 18, 12,
    0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48), stubbleMat);
  stubble.position.set(0, 0.022, 0.016);
  stubble.scale.set(0.94, 0.84, 1.04);
  headGrp.add(stubble);

  // brow ridge — this is what makes a head read as a face in silhouette
  const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.108, 4, 8), skinMat);
  brow.rotation.z = Math.PI * 0.5;
  brow.position.set(0, 0.118, 0.070);
  brow.scale.set(1.0, 1.0, 0.7);
  headGrp.add(brow);
  // nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.046, 8), skinMat);
  nose.position.set(0, 0.086, 0.092);
  nose.rotation.x = Math.PI * 0.5;
  headGrp.add(nose);
  // ears
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), skinMat);
    ear.position.set(sx * 0.090, 0.090, -0.004);
    ear.scale.set(0.45, 1.0, 0.72);
    headGrp.add(ear);
  }

  // legs, in shalwar: baggy, tapered to the ankle. Built as a chain
  // (hip pivot -> knee pivot) so he can actually sit on the stool.
  const legs = {};
  for (const side of ['l', 'r']) {
    const sx = side === 'l' ? 1 : -1;
    const hip = new THREE.Group();
    hip.position.set(sx * 0.088, J.hip, 0);
    body.add(hip);
    const thighLen = J.hip - J.knee;            // 0.45
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.098, thighLen - 0.16, 8, 14), shalwarMat);
    thigh.position.y = -thighLen * 0.5;
    thigh.scale.set(1.0, 1.0, 0.94);
    thigh.castShadow = true;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -thighLen;
    hip.add(knee);
    const shinLen = J.knee - J.ankle;           // 0.395
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, shinLen, 14), shalwarMat);
    shin.position.y = -shinLen * 0.5;
    shin.castShadow = true;
    knee.add(shin);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.055, 0.215), shalwarMat);
    foot.position.set(0, -shinLen + 0.018, 0.045);
    foot.castShadow = true;
    knee.add(foot);
    legs[side] = { hip, knee, thigh, shin, foot };
  }

  // Arms. Upper arm and forearm are separate so the elbow can bend, and the
  // right arm carries the hand that holds the cane.
  function buildArm(side) {
    const sx = side === 'l' ? 1 : -1;
    const grp = new THREE.Group();
    grp.position.set(sx * 0.185, J.shoulder, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.24, 6, 12), clothMat);
    upper.position.y = -(J.shoulder - J.elbow) * 0.5;
    upper.castShadow = true;
    grp.add(upper);
    const fore = new THREE.Group();
    fore.position.y = -(J.shoulder - J.elbow);
    const foreMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.23, 6, 12), skinMat);
    foreMesh.position.y = -(J.elbow - J.wrist) * 0.5;
    foreMesh.castShadow = true;
    fore.add(foreMesh);
    grp.add(fore);
    body.add(grp);
    return { grp, fore, foreMesh };
  }
  const armL = buildArm('l');
  const armR = buildArm('r');

  // THE HAND. Four fingers and a thumb, each a 3-segment chain, curled to the
  // exact diameter of the cane's grip (15.2mm). This is the only body part in
  // the film that gets a close-up, so it is the only one built to be looked at.
  function buildHand(side) {
    const grp = new THREE.Group();
    const sx = side === 'l' ? 1 : -1;
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.092, 0.032), skinMat);
    palm.position.y = -0.046;
    palm.castShadow = true;
    grp.add(palm);
    // knuckle ridge
    const knuck = new THREE.Mesh(new THREE.CapsuleGeometry(0.010, 0.055, 4, 8), skinMat);
    knuck.rotation.z = Math.PI * 0.5;
    knuck.position.set(0, -0.092, 0.004);
    grp.add(knuck);

    const fingers = [];
    const FSPEC = [
      { name: 'index', x: 0.026, len: [0.040, 0.026, 0.020], r: 0.0092 },
      { name: 'middle', x: 0.008, len: [0.044, 0.029, 0.021], r: 0.0096 },
      { name: 'ring', x: -0.010, len: [0.041, 0.027, 0.020], r: 0.0090 },
      { name: 'pinky', x: -0.027, len: [0.033, 0.021, 0.017], r: 0.0078 },
    ];
    for (const f of FSPEC) {
      const segs = [];
      let parent = grp;
      let y = -0.096;
      for (let i = 0; i < 3; i++) {
        const g = new THREE.Group();
        g.position.set(f.x, i === 0 ? y : -f.len[i - 1], 0);
        const m = new THREE.Mesh(
          new THREE.CapsuleGeometry(f.r * (1 - i * 0.14), f.len[i] * 0.92, 4, 8),
          skinMat
        );
        m.position.y = -f.len[i] * 0.5;
        m.castShadow = true;
        g.add(m);
        parent.add(g);
        segs.push(g);
        parent = g;
      }
      fingers.push({ name: f.name, segs });
    }
    // thumb sits across the grip, opposing the fingers
    const thumb = [];
    {
      let parent = grp;
      const ch = [
        { p: [sx * 0.034, -0.042, 0.006], r: 0.0115, len: 0.040, rot: [0.10, 0.0, sx * -0.72] },
        { p: [0, -0.040, 0], r: 0.0100, len: 0.032, rot: [0.32, 0.0, 0.0] },
        { p: [0, -0.032, 0], r: 0.0086, len: 0.026, rot: [0.30, 0.0, 0.0] },
      ];
      for (const c of ch) {
        const g = new THREE.Group();
        g.position.set(c.p[0], c.p[1], c.p[2]);
        g.rotation.set(c.rot[0], c.rot[1], c.rot[2]);
        const m = new THREE.Mesh(new THREE.CapsuleGeometry(c.r, c.len * 0.9, 4, 8), skinMat);
        m.position.y = -c.len * 0.5;
        m.castShadow = true;
        g.add(m);
        parent.add(g);
        thumb.push(g);
        parent = g;
      }
    }
    // sleeve cuff, covering the wrist
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.052, 0.05, 14), clothMat);
    cuff.position.y = 0.012;
    grp.add(cuff);
    // wrist stub
    const wristMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.034, 0.045, 12), skinMat);
    wristMesh.position.y = 0.004;
    grp.add(wristMesh);

    armR.fore.add(grp);
    grp.position.y = -(J.elbow - J.wrist);
    return { grp, fingers, thumb, palm };
  }
  const handR = buildHand('r');
  const handL = buildHand('l');
  handL.grp.position.y = -(J.elbow - J.wrist);

  // CURL: how tightly the hand closes. 0 = open, 1 = closed on a 15.2mm grip.
  function setHandCurl(side, amount) {
    const h = side === 'r' ? handR : handL;
    const a = THREE.MathUtils.clamp(amount, 0, 1);
    // a 15.2mm grip needs roughly 78deg at the first joint, 92 at the second,
    // 46 at the third. Scaled by `a`.
    const K = [1.36, 1.60, 0.80];
    h.fingers.forEach((f, fi) => {
      f.segs.forEach((g, i) => {
        g.rotation.x = -(K[i] * a) * (fi === 3 ? 1.06 : 1.0);
      });
    });
    const T = [0.30, 0.52, 0.44];
    h.thumb.forEach((g, i) => {
      g.rotation.x = i === 0 ? g.rotation.x : g.rotation.x;
    });
  }

  // A tiny IK: given a world target for the right wrist, solve the two-bone
  // chain (law of cosines in world space) and set the joints. This is what
  // makes the cane hand and the cane stay attached as the cane moves.
  const IK = { shoulder: new THREE.Vector3(), elbow: new THREE.Vector3(), wrist: new THREE.Vector3() };
  function _unused_solveArmToWorld(targetWorld) {
    actorRoot.updateMatrixWorld(true);
    const shoulderW = new THREE.Vector3();
    armR.grp.getWorldPosition(shoulderW);
    const toTarget = new THREE.Vector3().subVectors(targetWorld, shoulderW);
    let d = toTarget.length();
    const L1 = J.shoulder - J.elbow;   // 0.28
    const L2 = J.elbow - J.wrist;      // 0.27
    d = THREE.MathUtils.clamp(d, 0.08, L1 + L2 - 0.004);

    // Law of cosines.
    const cosA = THREE.MathUtils.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
    const A = Math.acos(cosA);
    const cosB = THREE.MathUtils.clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1);
    const B = Math.PI - Math.acos(cosB);

    // Build a frame: Y along the arm, Z roughly the world up so the elbow
    // breaks downward, which is how a human elbow actually bends.
    const yAxis = toTarget.clone().normalize();
    const ref = new THREE.Vector3(0, -1, 0);
    const zAxis = new THREE.Vector3().crossVectors(yAxis, ref).normalize();
    if (!Number.isFinite(zAxis.x)) zAxis.set(0, 0, 1);
    const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();

    const elbowDir = yAxis.clone().multiplyScalar(Math.cos(A))
      .add(xAxis.clone().multiplyScalar(Math.sin(A)));

    // Upper arm rotation: local -Y must point along elbowDir.
    const q1 = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, -1, 0), elbowDir.clone().normalize()
    );
    // Convert world quaternion into the parent's local space.
    const parentW = new THREE.Quaternion();
    armR.grp.parent.getWorldQuaternion(parentW);
    armR.grp.quaternion.copy(parentW.invert().multiply(q1));

    // Forearm: local -Y along (target - elbow).
    const elbowW = shoulderW.clone().addScaledVector(elbowDir, L1);
    const foreDir = targetWorld.clone().sub(elbowW).normalize();
    const q2 = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, -1, 0), foreDir
    );
    const parentW2 = new THREE.Quaternion();
    armR.fore.parent.getWorldQuaternion(parentW2);
    armR.fore.quaternion.copy(parentW2.invert().multiply(q2));
    actorRoot.updateMatrixWorld(true);
    IK.shoulder.copy(shoulderW);
    IK.elbow.copy(elbowW);
    IK.wrist.copy(targetWorld);
  }

  actor = {
    root: actorRoot,
    body,
    headGrp,
    armL, armR, handL, handR, legs,
    setHandCurl, IK,
    basePose: null,
    inverted: false,
    standOffset: 0,
  };
  body.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // Rim. The single biggest difference between "a model" and "a person in a
  // room": a hard, motivated edge of light behind the shoulder.
  const rimA = new THREE.PointLight(new THREE.Color('#9fc2ff'), 0.85, 1.9, 2.0);
  rimA.position.set(-0.55, 1.55, -0.70);
  const rimB = new THREE.PointLight(new THREE.Color('#ffcf9a'), 0.60, 1.7, 2.0);
  rimB.position.set(0.62, 1.42, -0.55);
  actorRoot.add(rimA);
  actorRoot.add(rimB);

  actorRoot.visible = false;
  console.log('[kotwal] man built: 1.68m, procedural, 5-finger hands with 3-segment chains');

  // Set activation
  // =========================================================================
  const setMap = { SET_A: setA, SET_B: setB, SET_C: setC };
  let activeSet = null;

  function activateSet(setId, state = {}) {
    const g = setMap[setId];
    if (!g) return;
    for (const k of Object.keys(setMap)) setMap[k].visible = k === setId;
    activeSet = setId;

    // Dust visibility follows the set, and each set gets its own density:
    // the underpass is thick with it, the ward is a clean room, the lane has
    // as much as the street it is.
    const dustOpacity = { SET_A: 0.16, SET_B: 0.09, SET_C: 0.14 };
    for (const id of Object.keys(dustBySet)) {
      dustBySet[id].pts.visible = id === setId;
      if (id === setId) dustBySet[id]._op = dustOpacity[id] ?? 0.3;
    }

    if (setId === 'SET_C') {
      // Dying tube: a real 2.7 Hz strike, not a sine wobble.
      const t = state.tSec ?? 0;
      const flick = Math.sin(t * 17.3) * Math.sin(t * 2.71) > 0.62 ? 0.24 : 1.0;
      tubeLight.intensity = 13.0 * flick;
      tubeMat.color.setRGB(1.25 * flick, 1.70 * flick, 2.20 * flick);
      const drift = (state.tSec ?? 0) * 0.5;
      for (let i = 0; i < scrapBits.length; i++) {
        scrapBits[i].position.y = 0.86 + Math.sin(drift + i * 1.7) * 0.004;
      }
    }
  }

  function updateShadowPass(focusPoint) {
    if (!focusPoint) return;
    mouthCold.target.position.copy(focusPoint);
    mouthCold.target.updateMatrixWorld(true);
    slitLight.target.position.copy(focusPoint);
    slitLight.target.updateMatrixWorld(true);
    laneKey.target.position.copy(focusPoint);
    laneKey.target.updateMatrixWorld(true);
  }

  // =========================================================================
  // Kinematic driver — everything the director asks for, in one place.
  // =========================================================================
  const caneWorldPos = new THREE.Vector3();
  const tmpM = new THREE.Matrix4();

  function placeCaneInWorld(targetSet, transform) {
    const parent = setMap[targetSet];
    if (!parent) return;
    if (caneGroup.parent !== parent) parent.add(caneGroup);
    caneGroup.position.set(transform.pos[0], transform.pos[1], transform.pos[2]);
    caneGroup.rotation.set(transform.rot?.[0] ?? 0, transform.rot?.[1] ?? 0, transform.rot?.[2] ?? 0);
    caneGroup.updateMatrixWorld(true);
    caneGroup.getWorldPosition(caneWorldPos);
  }

  /**
   * Drive the man.
   *   pos       foot position on the floor
   *   rot       [pitch, yaw, roll]
   *   gripCane  true -> the cane is parented to his right hand and follows it
   *   armR      [shoulderX, shoulderZ, elbowX, elbowZ]  FK, in radians
   *   armL      same, for the free hand
   *   curl      0..1 grip closure
   *   lean      spine lean
   *   headYaw   where he is listening
   */
  function placeActor(targetSet, transform) {
    if (!actor) return;
    const parent = setMap[targetSet];
    if (actor.root.parent !== parent) parent.add(actor.root);
    actor.root.visible = transform.visible !== false;
    actor.root.position.set(transform.pos[0], transform.pos[1], transform.pos[2]);
    actor.root.rotation.set(0, transform.rot?.[1] ?? 0, 0, 'YXZ');
    actor.body.rotation.set(transform.lean ?? 0, 0, 0);

    if (actor.headGrp) {
      actor.headGrp.rotation.set(
        transform.headPitch ?? 0,
        transform.headYaw ?? 0,
        0,
        'YXZ'
      );
    }

    // Right arm: the one that holds the cane.
    const r = transform.armR ?? [0.10, 0.14, 0.18, 0.0];
    actor.armR.grp.rotation.set(r[0], 0, r[1]);
    actor.armR.fore.rotation.set(r[2], 0, r[3]);

    // Left arm: hangs, or finds the wall.
    const l = transform.armL ?? [0.06, -0.12, 0.14, 0.0];
    actor.armL.grp.rotation.set(l[0], 0, l[1]);
    actor.armL.fore.rotation.set(l[2], 0, l[3]);

    // Sitting: hips down, thighs forward, shins vertical, feet flat.
    if (transform.seated) {
      // Seat height 0.545 (stool top 0.52 + 0.025). Hip joint sits at 0.92
      // standing, so drop the body 0.375 and lay the thighs forward.
      actor.body.position.y = -0.375;
      for (const sd of ['l', 'r']) {
        const L = actor.legs[sd];
        if (!L) continue;
        L.hip.rotation.x = -Math.PI * 0.5;
        L.knee.rotation.x = Math.PI * 0.5;
      }
    } else {
      actor.body.position.y = 0;
      for (const sd of ['l', 'r']) {
        const L = actor.legs[sd];
        if (!L) continue;
        L.hip.rotation.x = 0;
        L.knee.rotation.x = 0;
      }
    }

    actor.setHandCurl('r', transform.curl ?? 0.0);
    actor.setHandCurl('l', transform.curlL ?? 0.16);
    actor.root.updateMatrixWorld(true);
  }

  // Hand the cane to the man, or put it back in the set. When he holds it,
  // the cane is literally his child: it cannot drift off his hand.
  const _caneWorld = new THREE.Matrix4();
  function parentCaneToHand() {
    if (!actor) return;
    if (caneGroup.parent === actor.handR.grp) return;
    actor.handR.grp.updateMatrixWorld(true);
    actoR_true_parent: {
      caneGroup.parent?.remove(caneGroup);
      actor.handR.grp.add(caneGroup);
      // Grip pose: the cane lies along the palm, angled down and forward.
      caneGroup.position.set(0.012, -1.098, 0.020);
      caneGroup.rotation.set(0.16, 0.04, 0.05);
      caneGroup.scale.setScalar(1.0);
      break actoR_true_parent;
    }
    caneGroup.updateMatrixWorld(true);
  }

  function releaseCaneToSet(targetSet) {
    const parent = setMap[targetSet];
    if (!parent) return;
    if (caneGroup.parent === parent) return;
    const wp = new THREE.Vector3();
    caneGroup.getWorldPosition(wp);
    caneGroup.parent?.remove(caneGroup);
    caneGroup.position.copy(wp);
    parent.add(caneGroup);
  }

  function tick(dt, elapsed) {
    updateCane(dt, elapsed);
    if (activeSet) driftDust(dustBySet[activeSet], elapsed, dustBySet[activeSet]._op ?? 0.0);
    // Sodium practical breathes very slightly — old ballast.
    sodium.intensity = 62.0 * (0.965 + 0.035 * Math.sin(elapsed * 3.7));
    // Bulb strings are at slightly different temperatures.
    for (let i = 0; i < bulbs.length; i++) {
      const f = 0.88 + 0.12 * Math.sin(elapsed * 2.3 + i * 2.1);
      bulbs[i].scale.setScalar(f);
    }
  }

  return {
    scene,
    FPS,
    TOTAL_FRAMES,
    CANE_STATES,
    setCaneState,
    getCaneState: () => caneState,
    placeCaneInWorld,
    placeActor,
    caneGroup,
    caneWorldPos,
    actor,
    headGrp: undefined,
    parentCaneToHand,
    releaseCaneToSet,
    activateSet,
    updateShadowPass,
    tick,
    sets: setMap,
    title3D: null,
  };
}
