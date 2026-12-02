import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  loadV15PrestigeDesiActor,
  poseCharacterStandingIK,
  auditActorBiomechanicsWorld,
  createLoopLockedDustMotes,
  createCylindricalGodRayBeam,
  createGroundContactAO,
  buildLoftGeometry,
  mulberry32,
} from '/tools/monarch-v6-imax-sdk/index.js';

export const FPS = 30;
export const DURATION = 28.0;
export const TOTAL_FRAMES = 840;
export const RIG_URL = '/projects/log-kya-kahenge-godv2/assets_glb/actor_desi_rig_v15.glb';

const GOLD = '#C8A96A';
const GOLD_HI = '#E6C87A';
const GRAPHITE = '#111318';
const CYAN = '#36E0FF';
const IVORY = '#D8D2C4';

function std(color, roughness = 0.6, metalness = 0.05, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}
function mesh(geo, material, parent, pos, rot) {
  const m = new THREE.Mesh(geo, material);
  if (pos) m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
function box(parent, size, pos, material, rot) {
  return mesh(new THREE.BoxGeometry(...size), material, parent, pos, rot);
}
function cyl(parent, rt, rb, h, pos, material, seg = 24, rot) {
  return mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material, parent, pos, rot);
}
function torus(parent, r, t, pos, material, rot, arc = Math.PI * 2) {
  return mesh(new THREE.TorusGeometry(r, t, 10, 48, arc), material, parent, pos, rot);
}
function canvasLabel(text, w = 512, h = 160, fg = '#111318', bg = '#D8D2C4', font = 'bold 54px sans-serif') {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  x.fillStyle = fg; x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, w / 2, h / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function textPlane(parent, text, w, h, pos, opts = {}) {
  const tex = canvasLabel(text, 512, 160, opts.fg || '#111318', opts.bg || '#D8D2C4', opts.font || 'bold 58px sans-serif');
  const m = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, ...opts.mat }), parent, pos);
  return m;
}
function makeGoldBar(parent, x, z, h = 3.4, r = 0.035, y = 1.7, mat = null) {
  const m = cyl(parent, r, r, h, [x, y, z], mat || std(GOLD_HI, 0.24, 0.88), 16);
  return m;
}
function makeCage(parent, { x = 0, z = 0, w = 2.4, d = 2.1, h = 3.4, gold = true } = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g);
  const barMat = gold ? std(GOLD_HI, 0.23, 0.9) : std('#70747C', 0.52, 0.72);
  const n = 9;
  for (let i = 0; i < n; i++) {
    const bx = -w / 2 + (i / (n - 1)) * w;
    makeGoldBar(g, bx, d / 2, h, gold ? 0.032 : 0.045, h / 2, barMat);
    makeGoldBar(g, bx, -d / 2, h, gold ? 0.032 : 0.045, h / 2, barMat);
  }
  for (let i = 0; i < 5; i++) {
    const bz = -d / 2 + (i / 4) * d;
    makeGoldBar(g, -w / 2, bz, h, gold ? 0.032 : 0.045, h / 2, barMat);
    makeGoldBar(g, w / 2, bz, h, gold ? 0.032 : 0.045, h / 2, barMat);
  }
  for (const yy of [0.08, h - 0.06]) {
    box(g, [w + .12, .07, .07], [0, yy, d / 2], barMat);
    box(g, [w + .12, .07, .07], [0, yy, -d / 2], barMat);
    box(g, [.07, .07, d + .12], [w / 2, yy, 0], barMat);
    box(g, [.07, .07, d + .12], [-w / 2, yy, 0], barMat);
  }
  return g;
}
function makeChain(parent, points, radius = .028, color = GOLD_HI, linkScale = 1.0) {
  const g = new THREE.Group(); parent.add(g);
  const mat = std(color, .28, .82);
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const len = curve.getLength();
  const n = Math.max(6, Math.floor(len / (radius * 3.1 * linkScale)));
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const p = curve.getPoint(u);
    const tan = curve.getTangent(Math.min(1, u + .001)).normalize();
    const link = mesh(new THREE.TorusGeometry(radius * 1.55 * linkScale, radius * .52, 8, 18), mat, g, [p.x, p.y, p.z]);
    link.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
    if (i % 2) link.rotateZ(Math.PI / 2);
  }
  return g;
}
function makeRouter(parent, pos = [0, 0, 0], scale = 1) {
  const g = new THREE.Group(); g.position.set(...pos); g.scale.setScalar(scale); parent.add(g);
  box(g, [.42, .07, .26], [0, .035, 0], std('#D9DDE2', .3, .12));
  box(g, [.34, .012, .04], [0, .076, .08], std('#A8B0BA', .5, .1));
  const led = mesh(new THREE.SphereGeometry(.012, 12, 8), new THREE.MeshBasicMaterial({ color: CYAN }), g, [.13, .078, .09]);
  for (const x of [-.14, .14]) {
    const ant = cyl(g, .009, .012, .32, [x, .22, -.07], std('#C9CED6', .35, .15), 12);
    ant.rotation.x = -.18;
  }
  const glow = new THREE.PointLight(CYAN, 0.0, 3.2, 1.8); glow.position.set(0, .2, .1); g.add(glow);
  g.userData = { led, glow };
  return g;
}
function makeWifiArcs(parent, center = [0, 3.9, 0], baseR = .5, count = 3) {
  const g = new THREE.Group(); g.position.set(...center); parent.add(g);
  const mats = [];
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const arc = mesh(new THREE.TorusGeometry(baseR + i * .34, .018 + i * .004, 8, 80, Math.PI * .82), mat, g, [0, 0, 0], [0, 0, Math.PI * .09]);
    arc.rotation.x = Math.PI / 2;
    mats.push(mat);
  }
  const dot = mesh(new THREE.SphereGeometry(.07, 16, 12), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }), g, [0, 0, 0]);
  g.userData = { mats, dot };
  return g;
}
function makeAlarmClock(parent, pos = [0, 0, 0]) {
  const g = new THREE.Group(); g.position.set(...pos); parent.add(g);
  const body = std('#24272E', .32, .62);
  const brass = std('#B99A5B', .28, .78);
  cyl(g, .22, .22, .11, [0, 0, 0], body, 48, [Math.PI / 2, 0, 0]);
  torus(g, .215, .018, [0, 0, .062], brass, null);
  const face = cyl(g, .198, .198, .008, [0, 0, .066], std('#E8E0CE', .7, .02), 48, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    box(g, [.008, .025, .006], [Math.sin(a) * .16, Math.cos(a) * .16, .072], std('#17191E', .5, .1), [0, 0, -a]);
  }
  const handM = box(g, [.012, .13, .008], [0, .04, .078], std('#111318', .4, .2)); handM.geometry.translate(0, .04, 0);
  const handH = box(g, [.014, .09, .008], [0, .025, .082], std('#111318', .4, .2)); handH.geometry.translate(0, .03, 0);
  for (const x of [-.14, .14]) {
    const bell = mesh(new THREE.SphereGeometry(.085, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), brass, g, [x, .2, 0]);
    cyl(g, .012, .012, .11, [x, .13, 0], brass, 12, [0, 0, x > 0 ? -.45 : .45]);
  }
  cyl(g, .022, .022, .02, [0, 0, .09], brass, 16, [Math.PI / 2, 0, 0]);
  g.userData = { handM, handH };
  return g;
}
function makeMask(parent, pos, rotY = 0, scale = 1) {
  const g = new THREE.Group(); g.position.set(...pos); g.rotation.y = rotY; g.scale.setScalar(scale); parent.add(g);
  const porcelain = std('#D8D2C4', .38, .04);
  const face = mesh(new THREE.SphereGeometry(.17, 28, 20), porcelain, g, [0, 0, 0]);
  face.scale.set(.82, 1.08, .55);
  for (const x of [-.062, .062]) {
    const eye = mesh(new THREE.SphereGeometry(.024, 14, 10), new THREE.MeshBasicMaterial({ color: '#111318' }), g, [x, .025, .145]);
    eye.scale.set(1.25, .58, .45);
  }
  const nose = mesh(new THREE.ConeGeometry(.025, .11, 12), porcelain, g, [0, -.035, .15]); nose.rotation.x = Math.PI / 2;
  const mouth = box(g, [.085, .008, .012], [0, -.095, .14], std('#8B7D70', .6, .02));
  return g;
}
function makeStairs(parent) {
  const g = new THREE.Group(); parent.add(g);
  const stone = std('#6B6862', .82, .04);
  const blockMat = std('#8A8174', .88, .02);
  for (let i = 0; i < 8; i++) {
    box(g, [1.15, .16, .34], [0, .08 + i * .19, -.18 - i * .31], stone);
  }
  for (let i = 0; i < 4; i++) {
    const b = box(g, [.36, .48, .32], [-.34 + (i % 2) * .68, .28 + Math.floor(i / 2) * .44, -.85 - Math.floor(i / 2) * .42], blockMat);
    b.rotation.y = (i - 1.5) * .08;
  }
  textPlane(g, 'HOME', .34, .11, [-.34, .3, -.52], { font: 'bold 46px sans-serif' });
  textPlane(g, 'FAMILY', .34, .11, [.34, .3, -.52], { font: 'bold 42px sans-serif' });
  textPlane(g, 'DUTY', .34, .11, [-.34, .74, -.94], { font: 'bold 46px sans-serif' });
  const sky = mesh(new THREE.PlaneGeometry(1.7, 1.25), new THREE.MeshBasicMaterial({ color: '#F3D9A4' }), g, [0, 2.15, -2.05]);
  return { g, sky };
}
function makeBills(parent) {
  const g = new THREE.Group(); parent.add(g);
  const paper = std('#D8D2C4', .9, 0);
  for (let i = 0; i < 6; i++) {
    const b = box(g, [.36, .012, .5], [(i % 3) * .04 - .04, i * .013, (i % 2) * .03], paper);
    b.rotation.y = (i - 2.5) * .05;
    textPlane(g, 'BILL', .18, .07, [b.position.x, b.position.y + .008, b.position.z], { font: 'bold 64px sans-serif', mat: { side: THREE.DoubleSide } }).rotation.x = -Math.PI / 2;
  }
  const badge = box(g, [.22, .28, .025], [.28, .17, .06], std('#3B2B20', .5, .12), [-.15, 0, -.12]);
  textPlane(g, 'ID', .1, .08, [.28, .19, .075], { font: 'bold 90px sans-serif', bg: '#C8A96A' }).rotation.y = -.12;
  return g;
}

export async function createPrettierCageWorld(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#050608');
  scene.fog = new THREE.FogExp2('#07080B', 0.055);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), .04).texture;

  const hemi = new THREE.HemisphereLight('#C7D2E2', '#33281E', 1.05); scene.add(hemi);
  const key = new THREE.DirectionalLight('#FFD9A0', 3.1); key.position.set(3.2, 5.5, 3.8); scene.add(key);
  const rim = new THREE.DirectionalLight('#9DB7D8', 2.1); rim.position.set(-3.5, 3.0, -2.5); scene.add(rim);
  const goldPool = new THREE.PointLight('#E6C87A', 3.2, 10, 1.55); goldPool.position.set(1.6, 2.6, 1.4); scene.add(goldPool);
  const cyanPool = new THREE.PointLight(CYAN, 0.0, 8, 1.6); cyanPool.position.set(0, 2.4, .8); scene.add(cyanPool);

  const floor = mesh(new THREE.PlaneGeometry(30, 30), std('#0B0D11', .42, .32), scene, [0, 0, 0], [-Math.PI / 2, 0, 0]);
  const floorRing = mesh(new THREE.RingGeometry(2.8, 3.6, 96), new THREE.MeshBasicMaterial({ color: '#1B1B1B', transparent: true, opacity: .6, side: THREE.DoubleSide }), scene, [0, .006, 0], [-Math.PI / 2, 0, 0]);
  const ao = createGroundContactAO({ width: 5.5, depth: 4.5, opacity: .58, floorY: 0 }); scene.add(ao);

  const modern = await loadV15PrestigeDesiActor(RIG_URL, 'groom', { heightM: 1.75, withPuppetCuffs: false });
  const grand = await loadV15PrestigeDesiActor(RIG_URL, 'elder', { heightM: 1.72, withShawl: true, withSpectacles: true });
  const modernWardrobe = {
    Actor_SherwaniCoat:'#17191F', Actor_Waistcoat:'#24262D', Actor_Shirt:'#C8CDD4',
    Actor_Trousers:'#111318', Actor_Shoes:'#0A0B0E', Actor_Buttons:'#C8A96A',
  };
  const grandWardrobe = {
    Actor_SherwaniCoat:'#4E4E4A', Actor_Waistcoat:'#282824', Actor_Shirt:'#B7B1A4',
    Actor_Trousers:'#3B3B38', Actor_Shoes:'#1C1916', Actor_Buttons:'#777168',
  };
  function dressActor(char, palette) {
    char.rig.traverse(o => {
      if (!(o.isMesh && o.material)) return;
      o.material.envMap = env;
      o.material.envMapIntensity = 0.55;
      if (palette[o.name]) {
        o.material.color.set(palette[o.name]);
        if (o.name === 'Actor_SherwaniCoat') o.material.roughness = 0.62;
      }
      if (/Head|Body/.test(o.name) && o.material.map) o.material.roughness = 0.58;
    });
  }
  dressActor(modern, modernWardrobe);
  dressActor(grand, grandWardrobe);
  scene.add(modern.rig, grand.rig);

  const dust = createLoopLockedDustMotes({ count: 80, radius: .012, color: '#E6C87A', loopDurationS: 28, bounds: { x0: -2.4, xSpan: 4.8, y0: .35, ySpan: 3.1, z0: -2.2, zSpan: 4.4 }, renderOrder: 24 });
  scene.add(dust.mesh);

  const godRay = createCylindricalGodRayBeam({ origin: new THREE.Vector3(0, 4.5, 0), target: new THREE.Vector3(0, 0, 0), topWidth: .28, bottomWidth: 1.65, color: '#E6C87A', intensity: .34 });
  scene.add(godRay.mesh);

  const shots = {};
  function newShot(id) { const g = new THREE.Group(); g.visible = false; scene.add(g); shots[id] = g; return g; }

  // S01 / S12 close cage portrait
  const close = newShot('S01');
  const closeCage = makeCage(close, { w: 1.75, d: 1.5, h: 3.1, gold: true });
  closeCage.position.set(0, 0, .15);
  const s01Phone = box(close, [.09, .17, .015], [.25, 1.18, .25], std('#14171C', .24, .4), [0, 0, -.12]);
  const s01Led = mesh(new THREE.SphereGeometry(.008, 10, 8), new THREE.MeshBasicMaterial({ color: CYAN }), s01Phone, [.025, .05, .009]);

  // S02 dual cage wide
  const dual = newShot('S02');
  const modernCage = makeCage(dual, { x: .82, w: 1.7, d: 1.6, h: 3.3, gold: true });
  const grandCage = makeCage(dual, { x: -.82, w: 1.7, d: 1.6, h: 3.3, gold: false });
  const dualSep = box(dual, [.03, 3.3, 1.65], [0, 1.65, 0], std('#2A2D33', .4, .5));

  // S03 bills macro
  const bills = newShot('S03');
  box(bills, [1.8, .09, 1.15], [.7, .88, 0], std('#241B16', .55, .1));
  const billsProp = makeBills(bills); billsProp.position.set(.65, .94, 0);
  const billChain = makeChain(bills, [[.62, 1.12, .08], [.75, 1.35, .02], [.58, 1.52, -.05], [.82, 1.62, -.08]], .022, GOLD_HI, .85);
  const billKey = new THREE.SpotLight('#FFE7BE', 18, 6, .72, .55, 1.4); billKey.position.set(.2, 2.6, 1.2); billKey.target.position.set(.7, .9, 0); bills.add(billKey, billKey.target);

  // S04 office exit
  const office = newShot('S04');
  const doorFrame = new THREE.Group(); office.add(doorFrame);
  box(doorFrame, [.08, 2.5, .12], [1.0, 1.25, -.3]);
  box(doorFrame, [.08, 2.5, .12], [.15, 1.25, -.3]);
  box(doorFrame, [.93, .08, .12], [.575, 2.5, -.3]);
  const exitGlow = mesh(new THREE.PlaneGeometry(.78, 2.4), new THREE.MeshBasicMaterial({ color: '#E9D8AC', transparent: true, opacity: .26 }), office, [.575, 1.25, -.36]);
  const officeKey = new THREE.PointLight('#F4D9A6', 5.5, 7, 1.5); officeKey.position.set(.4, 2.3, 1.0); office.add(officeKey);
  box(office, [1.1, .08, .6], [-.7, .75, -.15], std('#241B16', .5, .1));
  makeChain(office, [[-.7, .82, -.1], [-.2, .95, .0], [.35, 1.05, .05], [.72, 1.1, .1]], .024, GOLD_HI, 1.0);

  // S05 mouth macro (actor head close)
  const mouth = newShot('S05');
  const goldThread = new THREE.CatmullRomCurve3([new THREE.Vector3(-.32, 1.47, .23), new THREE.Vector3(-.12, 1.5, .28), new THREE.Vector3(.1, 1.46, .28), new THREE.Vector3(.3, 1.5, .22)]);
  const mouthThread = mesh(new THREE.TubeGeometry(goldThread, 40, .0055, 8, false), new THREE.MeshStandardMaterial({ color: GOLD_HI, roughness: .25, metalness: .85 }), mouth);
  const mouthMasks = new THREE.Group(); mouth.add(mouthMasks);
  for (let i = 0; i < 5; i++) makeMask(mouthMasks, [-.65 + i * .32, 1.55 + (i % 2) * .18, -.55], 0, .8);

  // S06 mask gallery
  const gallery = newShot('S06');
  const maskWall = new THREE.Group(); gallery.add(maskWall);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) makeMask(maskWall, [-.8 + c * .4, 1.0 + r * .48, -.55 - (c % 2) * .08], (c - 2) * .12, .82);

  // S07 dream stairs
  const stairs = newShot('S07');
  const stairSet = makeStairs(stairs);
  const skyLight = new THREE.PointLight('#F3D9A4', 5.5, 9, 1.4); skyLight.position.set(0, 2.4, -1.6); stairs.add(skyLight);
  const stairFill = new THREE.PointLight('#FFE7BE', 2.5, 6, 1.5); stairFill.position.set(1.2, 1.4, 1.4); stairs.add(stairFill);

  // S08 alarm clock + shackle
  const alarm = newShot('S08');
  box(alarm, [1.0, .07, .62], [0, .72, 0], std('#2B211B', .55, .1));
  const alarmClock = makeAlarmClock(alarm, [0, 1.03, 0]);
  const alarmKey = new THREE.SpotLight('#FFE2B0', 12, 6, .7, .5, 1.4); alarmKey.position.set(.4, 2.3, 1.1); alarmKey.target.position.set(0, .9, 0); alarm.add(alarmKey, alarmKey.target);
  makeChain(alarm, [[.15, .92, .02], [.18, .62, .1], [.12, .36, .22], [0, .16, .35]], .018, '#777B82', .8);
  torus(alarm, .085, .018, [0, .13, .38], std('#777B82', .4, .75), [Math.PI / 2, 0, 0]);
  box(alarm, [.22, .07, .36], [0, .05, .38], std('#17191E', .3, .2));

  // S09 mirror
  const mirror = newShot('S09');
  const mirrorFrame = new THREE.Group(); mirror.add(mirrorFrame);
  box(mirrorFrame, [.08, 2.55, .1], [-1.0, 1.28, -.75], std(GOLD_HI, .25, .82));
  box(mirrorFrame, [.08, 2.55, .1], [1.0, 1.28, -.75], std(GOLD_HI, .25, .82));
  box(mirrorFrame, [2.08, .08, .1], [0, 2.55, -.75], std(GOLD_HI, .25, .82));
  box(mirrorFrame, [2.08, .08, .1], [0, .03, -.75], std(GOLD_HI, .25, .82));
  const mirrorGlass = mesh(new THREE.PlaneGeometry(1.92, 2.45), new THREE.MeshStandardMaterial({ color: '#7C8794', roughness: .12, metalness: .82, transparent: true, opacity: .38, side: THREE.DoubleSide }), mirror, [0, 1.28, -.72]);
  const mirrorKey = new THREE.PointLight('#D6E2F0', 5.5, 8, 1.4); mirrorKey.position.set(-1.0, 2.4, 1.4); mirror.add(mirrorKey);
  const mirrorWarm = new THREE.PointLight('#E6C87A', 3.5, 7, 1.5); mirrorWarm.position.set(1.2, 1.3, .6); mirror.add(mirrorWarm);

  // S10 dual wide orbit
  const dual2 = newShot('S10');
  makeCage(dual2, { x: .82, w: 1.7, d: 1.6, h: 3.3, gold: true });
  makeCage(dual2, { x: -.82, w: 1.7, d: 1.6, h: 3.3, gold: false });

  // S11 router + phone
  const routerShot = newShot('S11');
  const pedestal = cyl(routerShot, .34, .4, 1.18, [0, .59, 0], std('#15181D', .4, .45), 40);
  const router = makeRouter(routerShot, [0, 1.21, 0], 1.15);
  const phone = box(routerShot, [.14, .28, .018], [.22, 1.55, .12], std('#11141A', .2, .45), [0, 0, -.18]);
  const routerWarm = new THREE.SpotLight('#FFE7BE', 14, 7, .72, .5, 1.4); routerWarm.position.set(.6, 2.6, 1.4); routerWarm.target.position.set(0, 1.1, 0); routerShot.add(routerWarm, routerWarm.target);
  const routerCyan = new THREE.PointLight(CYAN, 2.5, 5, 1.5); routerCyan.position.set(-.6, 1.6, 1.0); routerShot.add(routerCyan);
  const phoneScreen = mesh(new THREE.PlaneGeometry(.12, .24), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0 }), phone, [0, 0, .011]);
  for (const x of [-1.0, 1.0]) for (let i = 0; i < 4; i++) makeGoldBar(routerShot, x, -.5 + i * .33, 3.1, .032, 1.55);

  // S12 full cage + wifi
  const finale = newShot('S12');
  const finalCage = makeCage(finale, { w: 2.5, d: 2.2, h: 3.4, gold: true });
  const wifi = makeWifiArcs(finale, [0, 3.95, 0], .45, 3);
  const finalRouter = makeRouter(finale, [0, 0, .55], .85);
  const finalKey = new THREE.PointLight('#FFE7BE', 4.5, 9, 1.4); finalKey.position.set(1.5, 2.8, 2.0); finale.add(finalKey);
  const finalFill = new THREE.PointLight('#C8D8EA', 2.2, 8, 1.5); finalFill.position.set(-1.8, 1.6, 1.4); finale.add(finalFill);

  // Dedicated close-cage used by loop tail
  const loopClose = new THREE.Group(); scene.add(loopClose); loopClose.visible = false;
  const loopCage = makeCage(loopClose, { w: 1.75, d: 1.5, h: 3.1, gold: true }); loopCage.position.set(0, 0, .15);

  function placeActor(char, x, z, yaw, opts = {}) {
    poseCharacterStandingIK(char, {
      standPosWorld: new THREE.Vector3(x, 0, z),
      facingYaw: yaw,
      floorY: 0,
      timeSec: opts.timeSec || 0,
      breathAmp: opts.breathAmp ?? .022,
      spineLean: opts.spineLean ?? .05,
      fingerCurl: opts.fingerCurl ?? .38,
      gazeTargetWorld: opts.gaze || new THREE.Vector3(x, 1.45, z + 1.5),
      leftHandWorld: opts.leftHand || null,
      rightHandWorld: opts.rightHand || null,
    });
  }

  const faceFill = new THREE.PointLight('#FFE7BE', 1.6, 7, 1.6); faceFill.position.set(.4, 2.0, 2.2); scene.add(faceFill);
  const elderFill = new THREE.PointLight('#C8D2DE', .9, 6, 1.7); elderFill.position.set(-1.2, 1.8, 1.8); scene.add(elderFill);

  function setActive(id) {
    for (const [k, g] of Object.entries(shots)) g.visible = (k === id);
  }
  function updateShot(id, t, frame, u) {
    dust.update(t);
    if (godRay.mat?.uniforms?.uTime) godRay.mat.uniforms.uTime.value = t;
    cyanPool.intensity = 0;
    s01Led.material.color.set(CYAN);
    if (id === 'S01' || (id === 'S12' && t >= 26.4)) {
      placeActor(modern, 0, .12, 0, { timeSec: t, gaze: new THREE.Vector3(0, 1.48, 1.7) });
      grand.rig.visible = false; modern.rig.visible = true;
      s01Led.material.color.multiplyScalar(.6 + .4 * Math.sin(t * 6.28 * 2));
    } else if (id === 'S02') {
      modern.rig.visible = grand.rig.visible = true;
      placeActor(modern, .82, .05, -.16, { timeSec: t, gaze: new THREE.Vector3(.82, 1.45, 1.8) });
      placeActor(grand, -.82, .05, .16, { timeSec: t, gaze: new THREE.Vector3(-.82, 1.4, 1.8) });
    } else if (id === 'S03') {
      modern.rig.visible = false; grand.rig.visible = false;
      billChain.rotation.y = Math.sin(t * 1.5) * .04;
    } else if (id === 'S04') {
      modern.rig.visible = true; grand.rig.visible = false;
      placeActor(modern, -.18, .2, .35, { timeSec: t, gaze: new THREE.Vector3(.6, 1.45, -.2), rightHand: new THREE.Vector3(.4, 1.25, .25) });
    } else if (id === 'S05') {
      modern.rig.visible = true; grand.rig.visible = false;
      placeActor(modern, 0, 0, 0, { timeSec: t, gaze: new THREE.Vector3(0, 1.5, 2), breathAmp: .014 });
      mouthThread.scale.setScalar(.94 + .06 * Math.sin(t * 3));
    } else if (id === 'S06') {
      modern.rig.visible = true; grand.rig.visible = false;
      placeActor(modern, 0, .2, 0, { timeSec: t, gaze: new THREE.Vector3(0, .8, 1.4), spineLean: .14, breathAmp: .02 });
      maskWall.rotation.y = Math.sin(t * .5) * .04;
    } else if (id === 'S07') {
      modern.rig.visible = true; grand.rig.visible = false;
      placeActor(modern, 0, .45, 0, { timeSec: t, gaze: new THREE.Vector3(0, 2.0, -1.4), leftHand: new THREE.Vector3(-.22, 1.0, .2), rightHand: new THREE.Vector3(.22, 1.02, .2) });
    } else if (id === 'S08') {
      modern.rig.visible = false; grand.rig.visible = false;
      alarmClock.userData.handM.rotation.z = -t * .35;
      alarmClock.userData.handH.rotation.z = -t * .08;
      alarmClock.position.x = Math.sin(t * 38) * .003 * Math.min(1, Math.max(0, t - 13.4));
    } else if (id === 'S09') {
      modern.rig.visible = grand.rig.visible = true;
      placeActor(modern, 0, .15, 0, { timeSec: t, gaze: new THREE.Vector3(0, 1.45, -.7) });
      placeActor(grand, 0, -1.65, Math.PI, { timeSec: t, gaze: new THREE.Vector3(0, 1.4, -.7) });
      grand.rig.traverse(o => { if (o.isMesh && o.material) { o.material.color?.lerp?.(new THREE.Color('#7C8794'), .05); } });
      mirrorGlass.material.opacity = .28 + .18 * u;
    } else if (id === 'S10') {
      modern.rig.visible = grand.rig.visible = true;
      placeActor(modern, .82, .05, -.12, { timeSec: t, gaze: new THREE.Vector3(-.82, 1.45, .1) });
      placeActor(grand, -.82, .05, .12, { timeSec: t, gaze: new THREE.Vector3(.82, 1.4, .1) });
    } else if (id === 'S11') {
      modern.rig.visible = false; grand.rig.visible = false;
      router.userData.glow.intensity = Math.max(0, (t - 22.4) * 3.2);
      router.userData.led.material.color.set(CYAN);
      phoneScreen.material.opacity = Math.max(0, Math.min(.88, (t - 22.6) * 1.2));
      cyanPool.intensity = Math.max(0, (t - 22.6) * .8);
    } else if (id === 'S12') {
      modern.rig.visible = true; grand.rig.visible = false;
      placeActor(modern, 0, .1, 0, { timeSec: t, gaze: new THREE.Vector3(0, 1.5, 2) });
      const w = Math.max(0, Math.min(1, (t - 23.0) * 1.4));
      wifi.userData.mats.forEach((m, i) => { m.opacity = w * (.55 - i * .1); });
      wifi.userData.dot.material.opacity = w;
      finalRouter.userData.glow.intensity = w * 2.2;
      cyanPool.intensity = w * 1.25;
      godRay.mat.uniforms.uColor.value.set(w > .1 ? CYAN : '#E6C87A');
    }
  }

  return {
    scene, modern, grand, shots, dust, godRay, cyanPool, goldPool, key, rim, hemi, env, faceFill, elderFill,
    setActive, updateShot, placeActor,
    audit() {
      return {
        modern: auditActorBiomechanicsWorld(modern, 'standing', 0),
        grand: auditActorBiomechanicsWorld(grand, 'standing', 0),
      };
    },
  };
}
