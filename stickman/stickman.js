import { ANOM_CHAPTERS, ANOM_DURATION, renderAnomalocarisFrame } from '../src/anomalocaris-engine.js';
import { CHRONO_CHAPTERS, CHRONO_DURATION, renderChronoFilmFrame } from '../src/chrono-engine.js';
import {
  MONSTER_CHAPTERS, MONSTER_DURATION, MONSTER_FONTS, SHOTS, renderMonsterFilmFrame, setMonsterFrames,
} from '../src/monster-engine.js';
import { MULTI_CHAPTERS, MULTI_DURATION, renderMultiverseFrame } from '../src/multiverse-engine.js';
import { SHINKAI_CHAPTERS, SHINKAI_DURATION, renderShinkaiFilmFrame } from '../src/shinkai-engine.js';
import { DURATION as ACTION_DUR, STICKMAN_CHAPTERS, renderStickmanFrame } from '../src/stickman-engine.js';
import { STORY_CHAPTERS, STORY_DURATION, renderStorytimeFrame } from '../src/storytime-engine.js';

// The dark-philosophy film renders from painted keyframe plates; they are fetched once here so the
// canvas timeline can scrub them exactly like the rendered MP4.
let monsterAssets = Promise.resolve();
function loadMonsterAssets() {
  const faces = [
    [MONSTER_FONTS.display, MONSTER_FONTS.displayUrl],
    [MONSTER_FONTS.subtitle, MONSTER_FONTS.subtitleUrl],
  ];
  const fonts = faces.map(
    ([family, url]) =>
      new FontFace(family, `url(${url})`)
        .load()
        .then((face) => document.fonts.add(face))
        .catch(() => {}),
  );
  const plates = SHOTS.map(
    (shot) =>
      new Promise((res) => {
        const img = new Image();
        img.onload = () => res([shot.file, img]);
        img.onerror = () => res([shot.file, null]);
        img.src = `/plates/monster/${shot.file}.webp`;
      }),
  );
  return Promise.all([Promise.all(fonts), Promise.all(plates)]).then(([, loaded]) => {
    const map = {};
    for (const [key, img] of loaded) if (img) map[key] = img;
    setMonsterFrames(map);
  });
}

const FILMS = {
  monster: {
    titleHtml: '“The Controlled Monster” <span>— Dark Cinematic Philosophy Film</span>',
    subtitle:
      '36-second neo-noir philosophy film on why harmlessness is not goodness — eight painted cinematic plates (rain-soaked midnight street, 85mm portrait, spotlighted rabbit, predator eyes in the dark, the shadow colossus, a burning cathedral, a fanged close-up, the final verdict) driven by real camera moves, rain/ember atmosphere, anamorphic flashes and Anton-set typography.',
    mp4: '/demos/controlled-monster-dark.mp4',
    poster: '/demos/controlled-monster-dark.webp',
    duration: MONSTER_DURATION,
    defaultScrub: 20.6,
    chapters: MONSTER_CHAPTERS,
    render: renderMonsterFilmFrame,
  },
  chrono: {
    titleHtml: '“Akhri 50 Seconds: Chrono-Paradox” <span>— Next-Level Expressive Sci-Fi Anime Movie</span>',
    subtitle:
      '50-second Sci-Fi Anime Movie featuring Hero “Aryan” with jewel-shaded anime eyes, dynamic eyebrows, lip-synced expressions, Chrono-Tech jacket, billowing coat-tails, holographic gauntlet & antigravity boots across 5 acts!',
    mp4: '/demos/chrono-paradox-scifi.mp4',
    poster: '/demos/chrono-paradox-scifi.webp',
    duration: CHRONO_DURATION,
    defaultScrub: 8.6,
    chapters: CHRONO_CHAPTERS,
    render: renderChronoFilmFrame,
  },
  shinkai: {
    titleHtml: '“Sunehri Aasman” <span>— 40s Pure Makoto Shinkai Anime Film</span>',
    subtitle:
      '100% pure 35_shinkai aesthetic across 4 emotional acts: 2:00 AM sliding window raindrops & steaming coffee desk → pre-dawn Japanese Fumikiri railway crossing → sun breaking towering cumulonimbus clouds over a mirror rain puddle → golden sunrise rooftop with rotating starburst flare & Urdu narration.',
    mp4: '/demos/shinkai-chasing-dreams.mp4',
    poster: '/demos/shinkai-chasing-dreams.webp',
    duration: SHINKAI_DURATION,
    defaultScrub: 37.2,
    chapters: SHINKAI_CHAPTERS,
    render: renderShinkaiFilmFrame,
  },
  multiverse: {
    titleHtml: 'Stickman Multiverse Odyssey <span>— All 7 Huashu Skills Hybrid</span>',
    subtitle:
      'Ultimate pure-code fusion of y5_kinetic_type → y4_storytime → TRANSITIONS.vox_slap → y2_vox → TRANSITIONS.kzBloom → y1_kurzgesagt → TRANSITIONS.cardFlip → t1_3b1b → 14_8bit → 35_shinkai with Urdu narration & era-adaptive synth score!',
    mp4: '/demos/stickman-multiverse-odyssey.mp4',
    poster: '/demos/stickman-multiverse-odyssey.webp',
    duration: MULTI_DURATION,
    defaultScrub: 53.0,
    chapters: MULTI_CHAPTERS,
    render: renderMultiverseFrame,
  },
  explainer: {
    titleHtml: 'Anomalocaris (500M Years Ago) <span>— Kurzgesagt Ancient Explainer</span>',
    subtitle:
      'Built on alchaincyf/huashu-art-motion’s y1_kurzgesagt + TOON.flat grammar: zero-outline two-tone flat-shaded Cambrian ocean, Stickman Scuba Diver 1m scale comparison, logarithmic CAM.zlerp scale-dive into 16,000+ hexagonal compound eye lenses, and 32-plate radial circular jaw anatomy with Urdu narration.',
    mp4: '/demos/anomalocaris-kurzgesagt.mp4',
    poster: '/demos/anomalocaris-kurzgesagt.webp',
    duration: ANOM_DURATION,
    defaultScrub: 22.8,
    chapters: ANOM_CHAPTERS,
    render: renderAnomalocarisFrame,
  },
  storytime: {
    titleHtml: '“Bas 5 Minute Ka Bug Fix...” <span>— Storytime Stickman</span>',
    subtitle:
      'Built on alchaincyf/huashu-art-motion’s y4_storytime + TOON.bean grammar: marshmallow avatar, 0.1s pose-to-pose snaps with 7% squash/stretch, 12fps lip-sync driven by Urdu voiceover RMS envelope, over-the-shoulder VS Code insert, silent deadpan smash close-up, and 3:30 AM wide shot.',
    mp4: '/demos/stickman-storytime-bug.mp4',
    poster: '/demos/stickman-storytime-bug.webp',
    duration: STORY_DURATION,
    defaultScrub: 36.4,
    chapters: STORY_CHAPTERS,
    render: renderStorytimeFrame,
  },
  action: {
    titleHtml: 'Rooftop Duel <span>— Action &amp; Parkour Stickman</span>',
    subtitle:
      'Pure-code 2D stickman action choreography built with RIG.ik2 + RIG.drawCapsule: Catmull-Rom wind scarf, continuous world camera with impact shake & bullet-time laser dodge, plus 132 BPM synthesized combat Foley.',
    mp4: '/demos/stickman-rooftop-duel.mp4',
    poster: '/demos/stickman-rooftop-duel.webp',
    duration: ACTION_DUR,
    defaultScrub: 11.15,
    chapters: STICKMAN_CHAPTERS,
    render: renderStickmanFrame,
  },
};

const styleBtns = {
  monster: document.querySelector('#style-monster'),
  chrono: document.querySelector('#style-chrono'),
  shinkai: document.querySelector('#style-shinkai'),
  multiverse: document.querySelector('#style-multiverse'),
  explainer: document.querySelector('#style-explainer'),
  storytime: document.querySelector('#style-storytime'),
  action: document.querySelector('#style-action'),
};
const headingEl = document.querySelector('#film-heading');
const subtitleEl = document.querySelector('#film-subtitle');
const downloadBtn = document.querySelector('#download-mp4');

const tabVideo = document.querySelector('#tab-video');
const tabCanvas = document.querySelector('#tab-canvas');
const panelVideo = document.querySelector('#panel-video');
const panelCanvas = document.querySelector('#panel-canvas');
const video = document.querySelector('#mp4-player');

const canvas = document.querySelector('#live-canvas');
const ctx = canvas.getContext('2d');
const playBtn = document.querySelector('#canvas-play');
const scrub = document.querySelector('#canvas-scrub');
const timeReadout = document.querySelector('#canvas-time');
const speedSelect = document.querySelector('#canvas-speed');
const chapterBar = document.querySelector('#chapter-bar');

let activeKey = 'monster';
let mode = 'video';
let canvasPlaying = false;
let canvasTime = FILMS.monster.defaultScrub;
let lastTick = 0;

function currentFilm() {
  return FILMS[activeKey];
}

function highlightChapter(t) {
  const chs = currentFilm().chapters;
  const buttons = chapterBar.querySelectorAll('.chapter-btn');
  let activeIdx = 0;
  for (let i = 0; i < chs.length; i++) {
    if (t >= chs[i].at - 0.05) activeIdx = i;
  }
  buttons.forEach((btn, idx) => btn.classList.toggle('active', idx === activeIdx));
}

function updateCanvasUI(t) {
  const film = currentFilm();
  canvasTime = Math.max(0, Math.min(film.duration, t));
  film.render(ctx, canvasTime);
  scrub.value = canvasTime.toFixed(2);
  timeReadout.textContent = `${canvasTime.toFixed(2)}s / ${film.duration.toFixed(2)}s`;
  highlightChapter(canvasTime);
}

window.seek = (t) => updateCanvasUI(Number(t) || 0);

function rebuildChapters() {
  const film = currentFilm();
  chapterBar.innerHTML = '';
  film.chapters.forEach((ch) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chapter-btn';
    btn.innerHTML = `<small>${ch.label.split(' · ')[0]}</small><strong>${ch.title}</strong>`;
    btn.addEventListener('click', () => {
      if (mode === 'video') {
        video.currentTime = ch.at;
        video.play().catch(() => {});
      } else {
        updateCanvasUI(ch.at);
      }
    });
    chapterBar.appendChild(btn);
  });
}

function selectFilm(key) {
  activeKey = key;
  const film = currentFilm();

  for (const [k, btn] of Object.entries(styleBtns)) {
    const on = k === key;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-selected', String(on));
  }

  headingEl.innerHTML = film.titleHtml;
  subtitleEl.textContent = film.subtitle;
  downloadBtn.href = film.mp4;

  video.pause();
  video.poster = film.poster;
  video.src = film.mp4;
  video.load();

  scrub.max = String(film.duration);
  canvasPlaying = false;
  playBtn.textContent = '▶ Play';
  rebuildChapters();
  updateCanvasUI(film.defaultScrub);
}

for (const [k, btn] of Object.entries(styleBtns)) {
  btn.addEventListener('click', () => selectFilm(k));
}

video.addEventListener('timeupdate', () => {
  if (mode === 'video') highlightChapter(video.currentTime);
});

function setMode(next) {
  mode = next;
  const isVid = mode === 'video';
  tabVideo.classList.toggle('active', isVid);
  tabVideo.setAttribute('aria-selected', String(isVid));
  tabCanvas.classList.toggle('active', !isVid);
  tabCanvas.setAttribute('aria-selected', String(!isVid));
  panelVideo.hidden = !isVid;
  panelCanvas.hidden = isVid;

  if (isVid) {
    canvasPlaying = false;
    playBtn.textContent = '▶ Play';
  } else {
    video.pause();
    updateCanvasUI(video.currentTime > 0.1 ? video.currentTime : canvasTime);
  }
}

tabVideo.addEventListener('click', () => setMode('video'));
tabCanvas.addEventListener('click', () => setMode('canvas'));

playBtn.addEventListener('click', () => {
  canvasPlaying = !canvasPlaying;
  lastTick = performance.now();
  playBtn.textContent = canvasPlaying ? '⏸ Pause' : '▶ Play';
});

scrub.addEventListener('input', (e) => {
  canvasPlaying = false;
  playBtn.textContent = '▶ Play';
  updateCanvasUI(parseFloat(e.target.value));
});

function loop(now) {
  if (mode === 'canvas' && canvasPlaying) {
    const dt = Math.min(0.1, (now - lastTick) / 1000) * parseFloat(speedSelect.value || '1');
    updateCanvasUI((canvasTime + dt) % currentFilm().duration);
  }
  lastTick = now;
  requestAnimationFrame(loop);
}

selectFilm('monster');
monsterAssets = loadMonsterAssets()
  .then(() => { if (mode === 'canvas' && activeKey === 'monster') updateCanvasUI(canvasTime); })
  .catch(() => {});
requestAnimationFrame(loop);
