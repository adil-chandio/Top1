import * as THREE from 'three';
import {
  CinematicCurves,
  evaluatePhysicalCameraRig,
  createGodV2CinemaComposer,
} from '/tools/monarch-v6-imax-sdk/index.js';
import { drawGodV2KineticTypography } from '/tools/monarch-v6-imax-sdk/core/god_v2_vfx_fracture_sdk.js';
import { createPrettierCageWorld, FPS, TOTAL_FRAMES, DURATION } from './film_prettier_cage_world.js';

export const SHOT_TEMPLATES = [
  { id:'S01', f0:0,   f1:45,  lens:50, fov:27.0, aperture:.0013, breathe:.0020, key:'close', move:'static' },
  { id:'S02', f0:45,  f1:90,  lens:28, fov:45.3, aperture:.0009, breathe:.0035, key:'dual', move:'pull_out' },
  { id:'S03', f0:90,  f1:156, lens:65, fov:20.1, aperture:.0016, breathe:.0015, key:'bills', move:'push_in' },
  { id:'S04', f0:156,f1:216, lens:35, fov:36.3, aperture:.0012, breathe:.0020, key:'office', move:'static' },
  { id:'S05', f0:216,f1:276, lens:85, fov:15.7, aperture:.0017, breathe:.0012, key:'mouth', move:'static' },
  { id:'S06', f0:276,f1:330, lens:85, fov:15.7, aperture:.0016, breathe:.0014, key:'gallery', move:'static' },
  { id:'S07', f0:330,f1:402, lens:35, fov:36.3, aperture:.0011, breathe:.0032, key:'stairs', move:'crane_arc' },
  { id:'S08', f0:402,f1:462, lens:60, fov:22.7, aperture:.0014, breathe:.0018, key:'alarm', move:'tilt' },
  { id:'S09', f0:462,f1:546, lens:28, fov:45.3, aperture:.0010, breathe:.0035, key:'mirror', move:'pull_out' },
  { id:'S10', f0:546,f1:642, lens:35, fov:36.3, aperture:.0010, breathe:.0030, key:'dual2', move:'orbit_arc' },
  { id:'S11', f0:642,f1:735, lens:50, fov:27.0, aperture:.0013, breathe:.0025, key:'router', move:'push_in' },
  { id:'S12', f0:735,f1:840, lens:28, fov:45.3, aperture:.0009, breathe:.0038, key:'finale', move:'pull_out' },
];

export const CAPTION_BEATS = [
  { t0:.10, t1:1.18, rows:[[{text:'You think',t0:.10,t1:.50,style:'SETUP',size:64},{text:"you're",t0:.50,t1:.78,style:'HERO_GOLD',size:64},{text:'free',t0:.78,t1:1.105,style:'HERO_GOLD',size:76}]] },
  { t0:3.12, t1:5.52, rows:[[{text:'Bills.',t0:3.15,t1:3.70,style:'CRUSH',size:76},{text:'Judgment.',t0:3.78,t1:4.45,style:'HERO_EMBER',size:76}],[{text:'Responsibilities.',t0:4.52,t1:5.485,style:'HERO_GOLD',size:70}]] },
  { t0:7.32, t1:9.98, rows:[[{text:"You can't",t0:7.35,t1:8.05,style:'SETUP',size:66},{text:'leave',t0:8.05,t1:8.55,style:'HERO_CYAN',size:72}],[{text:'travel',t0:8.60,t1:9.08,style:'HERO_CYAN',size:72},{text:'or',t0:9.08,t1:9.32,style:'SETUP',size:60},{text:'explore',t0:9.32,t1:9.98,style:'HERO_CYAN',size:72}]] },
  { t0:11.12, t1:14.38, rows:[[{text:'Wake',t0:11.15,t1:11.58,style:'SETUP',size:66},{text:'at',t0:11.58,t1:11.88,style:'SETUP',size:60},{text:'the',t0:11.88,t1:12.15,style:'SETUP',size:60},{text:'same',t0:12.15,t1:12.55,style:'HERO_EMBER',size:68},{text:'time',t0:12.55,t1:13.00,style:'HERO_EMBER',size:68}],[{text:'every',t0:13.05,t1:13.48,style:'SETUP',size:62},{text:'day.',t0:13.48,t1:14.37,style:'HERO_EMBER',size:76}]] },
  { t0:14.55, t1:16.51, rows:[[{text:"You're",t0:14.55,t1:15.00,style:'SETUP',size:66},{text:'not',t0:15.00,t1:15.30,style:'SETUP',size:66},{text:'an',t0:15.30,t1:15.52,style:'SETUP',size:58},{text:'adult',t0:15.52,t1:16.505,style:'CRUSH',size:84}]] },
  { t0:17.52, t1:18.82, rows:[[{text:"You're",t0:17.55,t1:18.00,style:'SETUP',size:66},{text:'a',t0:18.00,t1:18.18,style:'SETUP',size:58},{text:'bill',t0:18.18,t1:18.805,style:'HERO_GOLD',size:80}]] },
  { t0:19.08, t1:21.65, rows:[[{text:'Just',t0:19.10,t1:19.45,style:'SETUP',size:62},{text:'paying',t0:19.45,t1:19.88,style:'HERO_EMBER',size:70},{text:'in',t0:19.88,t1:20.10,style:'SETUP',size:56}],[{text:'bills',t0:20.10,t1:20.42,style:'HERO_GOLD',size:74},{text:'and',t0:20.42,t1:20.66,style:'SETUP',size:56},{text:'judgment.',t0:20.66,t1:21.635,style:'HERO_EMBER',size:72}]] },
  { t0:22.98, t1:23.80, rows:[[{text:'With',t0:23.00,t1:23.20,style:'SETUP',size:62},{text:'Wi-Fi.',t0:23.20,t1:23.795,style:'HERO_CYAN',size:92}]] },
];

export const SEAMS = [
  { cutFrame:90,  halfSpan:5, mode:1, outIdx:1,  inIdx:2,  whipDir:[1,0] },
  { cutFrame:216, halfSpan:4, mode:7, outIdx:3,  inIdx:4,  flashTint:0xC8A96A },
  { cutFrame:330, halfSpan:5, mode:3, outIdx:5,  inIdx:6 },
  { cutFrame:402, halfSpan:4, mode:2, outIdx:6,  inIdx:7,  whipDir:[0,1] },
  { cutFrame:462, halfSpan:5, mode:5, outIdx:7,  inIdx:8 },
  { cutFrame:546, halfSpan:6, mode:4, outIdx:8,  inIdx:9 },
  { cutFrame:642, halfSpan:5, mode:8, outIdx:9,  inIdx:10, flashTint:0x36E0FF },
  { cutFrame:735, halfSpan:7, mode:6, outIdx:10, inIdx:11, flashTint:0xC8A96A },
];

export function findShotIndex(shots, frame) {
  const f = THREE.MathUtils.clamp(frame, 0, TOTAL_FRAMES - 1);
  for (let i = 0; i < shots.length; i++) if (f >= shots[i].f0 && f < shots[i].f1) return i;
  return shots.length - 1;
}

const V = (x,y,z) => new THREE.Vector3(x,y,z);

export function computeShotCamera(shots, idx, frame) {
  const s = shots[idx];
  const u = THREE.MathUtils.clamp((frame - s.f0) / Math.max(1, s.f1 - s.f0 - 1), 0, 1);
  const e = CinematicCurves.inShot(u);
  const pos = V(0,1.5,3), look = V(0,1.4,0);
  switch (s.id) {
    case 'S01': pos.set(0,1.55,1.8); look.set(0,1.45,0); break;
    case 'S02': pos.set(3.4 + .45*e,2.2 + .1*e,5.0 + .8*e); look.set(0,1.4,0); break;
    case 'S03': pos.set(1.1-.28*e,2.2-.3*e,1.5-.45*e); look.set(.7,1.0,0); break;
    case 'S04': pos.set(-2.0,1.5,2.6); look.set(0,1.2,0); break;
    case 'S05': pos.set(.4,1.6,1.7); look.set(0,1.55,0); break;
    case 'S06': pos.set(-.9,1.4,1.5); look.set(0,1.45,0); break;
    case 'S07': pos.set(2.4-.5*e,1.8+.75*e,3.4-.35*e); look.set(0,1.7,0); break;
    case 'S08': pos.set(.7,.78+.42*e,1.5); look.set(0,.78+.18*e,0); break;
    case 'S09': pos.set(-2.6-.4*e,2.0+.1*e,4.0+.8*e); look.set(0,1.2,0); break;
    case 'S10': {
      const a = .34 + e*.32;
      pos.set(Math.sin(a)*6.9,2.3,Math.cos(a)*6.9); look.set(0,1.4,0); break;
    }
    case 'S11': pos.set(1.8-.45*e,1.5-.15*e,2.8-.55*e); look.set(0,1.35,0); break;
    case 'S12': pos.set(0,2.6+.18*e,6.4+1.05*e); look.set(0,1.5,0); break;
  }
  return { pos, look, fov:s.fov, dutchDeg:0, breathAmp:s.breathe };
}

export async function createPrettierCageFilm(renderer, { width = 1080, height = 1920, voiceLock = null } = {}) {
  const W = createPrettierCageWorld ? await createPrettierCageWorld(renderer) : null;
  const camera = new THREE.PerspectiveCamera(45, width/height, .05, 500);
  const composer = createGodV2CinemaComposer(renderer, width, height, { linearHdrScene:false });
  const c2d = document.createElement('canvas'); c2d.width = width; c2d.height = height;
  const ctx = c2d.getContext('2d');
  const tex = new THREE.CanvasTexture(c2d); tex.colorSpace = THREE.SRGBColorSpace;
  const capScene = new THREE.Scene();
  const capCam = new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const capQuad = new THREE.Mesh(new THREE.PlaneGeometry(2,2), new THREE.MeshBasicMaterial({ map:tex, transparent:true, depthTest:false, depthWrite:false }));
  capScene.add(capQuad);
  const hud = { time:0, audioTrans:0 };
  const state = { hud };
  const KBEATS = buildVoiceLockedBeats(voiceLock, height);

  function renderFrame(frame, { captions = true } = {}) {
    const t = frame / FPS;
    const idx = findShotIndex(SHOT_TEMPLATES, frame);
    const shot = SHOT_TEMPLATES[idx];
    W.setActive(shot.id);
    const u = THREE.MathUtils.clamp((frame - shot.f0)/Math.max(1,shot.f1-shot.f0-1),0,1);
    W.updateShot(shot.id, t, frame, u);
    const c = computeShotCamera(SHOT_TEMPLATES, idx, frame);
    const rig = evaluatePhysicalCameraRig({ frame, totalFrames:TOTAL_FRAMES, fps:FPS, pos:c.pos, look:c.look, fov:c.fov, rollDeg:0, breathe:c.breathAmp, impacts:[{frame:402,amp:.4,decay:.3},{frame:735,amp:.35,decay:.28}] });
    camera.position.copy(rig.pos); camera.fov = rig.fov;
    camera.up.set(0, Math.cos(rig.rollRad), Math.sin(rig.rollRad)).normalize();
    camera.lookAt(rig.look);
    const focusDist = Math.max(.3, rig.pos.distanceTo(rig.look));
    camera.near = THREE.MathUtils.clamp(focusDist*.08, .02, 1.4); camera.far = Math.max(120, focusDist*30);
    camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    hud.time = t; hud.audioTrans = frame >= 642 && frame < 735 ? .22 : 0;
    ctx.clearRect(0,0,width,height);
    if (captions) drawGodV2KineticTypography(ctx, KBEATS, t, hud.audioTrans, 0, width, height);
    tex.needsUpdate = true;
    composer.renderSingle(W.scene, camera, { focusDist, aperture:shot.aperture, time:t, grain:.035, vignette:.28, chromatic:.0012, exposure:1.28, bloomStrength:.48, audioSub:0, audioTrans:hud.audioTrans });
    renderer.autoClear = false; renderer.render(capScene, capCam); renderer.autoClear = true;
    return { idx, shot, t, u, focusDist, rig };
  }

  return { W, scene:W.scene, camera, composer, renderFrame, shots:SHOT_TEMPLATES, ctx, c2d, hud };
}

export { FPS, TOTAL_FRAMES, DURATION };

export function buildVoiceLockedBeats(vl, height = 1920) {
  if (!vl || !vl.captions) return [];
  const scale = height / 1920;
  const heroes = {
    "FREE?":'HERO_GOLD',"BILLS":'HERO_GOLD',"BILLS.":'HERO_GOLD',"JUDGMENT.":'HERO_EMBER',
    "RESPONSIBILITIES.":'HERO_GOLD',"WAKE":'HERO_EMBER',"DREAMS":'HERO_CYAN',
    "GRANDFATHER.":'HERO_GOLD',"WI-FI.":'HERO_CYAN',"MAN.":'CRUSH',"ADULT.":'CRUSH',
    "SPEAK":'HERO_CYAN',"LEAVE":'HERO_CYAN',"EXPLORE":'HERO_CYAN',"TRAVEL":'HERO_CYAN',
    "PAYING":'HERO_EMBER',"TIME.":'HERO_EMBER',"DAY.":'HERO_EMBER',"EVERY":'HERO_EMBER',
  };
  return vl.captions.map((cap, idx) => {
    const words = cap.words.map(w => {
      const key = w.w.toUpperCase();
      const style = heroes[key] || (w.w.length > 9 ? 'HERO_GOLD' : 'SETUP');
      const size = Math.round((style === 'SETUP' ? 58 : 70) * scale);
      return { text:w.w, t0:w.t0, t1:w.t1, style:{ style, size, hero:style !== 'SETUP', fx:style === 'CRUSH' ? 'CRUSH' : undefined } };
    });
    // Balanced two-line split, max five words per row
    let split = Math.ceil(words.length / 2);
    if (words.length > 8) split = Math.ceil(words.length / 2);
    const rows = [words.slice(0, split), words.slice(split)].filter(r => r.length);
    return { t0:cap.t0, t1:cap.t1, yNorm:.80, lineGap:Math.round(height*.049), lines:rows, words };
  });
}
