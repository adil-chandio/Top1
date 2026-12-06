#!/usr/bin/env node
/**
 * MONARCH CAM V18 — Pillar 7A: Exact ω(t) Gear-Contact Telemetry Exporter.
 *
 * Modes:
 *   (default)        Boots page_plant_v18.html?w=64&h=64 with renderer.render no-op'd and samples
 *                    every visible V18 trochanter-L pivot θL(t) at 120 Hz (4 substeps/frame),
 *                    saving raw samples -> assets_v18/gear_omega_samples_v18.json, then post-processes.
 *   --post-only      Recomputes tooth-contact events from saved raw samples in <50 ms (no browser).
 *
 * Biophysical rules:
 *   - Hard cuts / piecewise choreography jumps reset ω (no cross-shot finite-difference spikes).
 *   - Tooth pitch = (380/200)/12 = 0.158333 rad (9.07 deg). Every |Δθ|/pitch = 1 physical engagement.
 *   - Multi-tooth sweeps inside one substep are sub-step interpolated (no phase-stacked clicks).
 *   - Real-time tooth-pass rate capped at 50,000 teeth/s (Issus 200 um pitch R @ ~5.2 m/s surface speed);
 *     S09 30 us sync lock maps 700x real-time (peak ~49.85k teeth/s), modal audio bank dilated 500-1000x.
 *   - Isolated non-meshing historical CT slice (S24/S25) excluded from joint contacts.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = '/home/user/Top1';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ASSETS = path.join(HERE, 'assets_v18');
const RAW_PATH = path.join(ASSETS, 'gear_omega_samples_v18.json');
const OUT_PATH = path.join(ASSETS, 'gear_omega_v18.json');
const SUBSTEPS = 4;
const FPS = 30;
const TOTAL_FRAMES = 2600;
const POST_ONLY = process.argv.includes('--post-only');

function postProcess({ samples, cues }) {
  const DTH = (380 / 200) / 12; // 0.158333 rad per tooth engagement
  const dt = 1 / (FPS * SUBSTEPS);
  const MAX_REAL_TEETH_S = 50000;
  const MESHING_SETS = new Set([
    'TROCHANTER_MICRON_STAGE', 'DEW_NETTLE_CANOPY', 'BALLISTIC_SCHLIEREN_BAY',
    'TENDON_REENACTMENT_BENCH', 'FINAL_MOULT_CATHEDRAL',
  ]);
  const events = [];
  const telemetry = [];
  let phaseAcc = 0;
  let prevTheta = null;
  let prevShot = null;
  let maxFReal = 0, maxFAt = 0;

  for (let i = 0; i < samples.length; i++) {
    const { t, shot, setId, theta } = samples[i];
    const prevT = i > 0 ? samples[i - 1].t : -1;
    // Piecewise choreography resets inside TROCHANTER_MICRON_STAGE at 19.633 (gear_strips-0.2) & 27.0
    const piecewiseJump = setId === 'TROCHANTER_MICRON_STAGE' &&
      ((prevT < cues.gear_strips_t - 0.2 && t >= cues.gear_strips_t - 0.2) || (prevT < 27.0 && t >= 27.0) ||
       (prevT < cues.teeth_count_t && t >= cues.teeth_count_t) || (prevT < cues.sync_30us_t - 0.05 && t >= cues.sync_30us_t - 0.05));
    if (theta === null || !MESHING_SETS.has(setId) || shot !== prevShot || piecewiseJump) {
      prevTheta = theta;
      prevShot = shot;
      phaseAcc = 0;
      if (i % SUBSTEPS === 0) telemetry.push([+t.toFixed(5), 0, 500, 0]);
      continue;
    }
    const omegaSigned = prevTheta === null ? 0 : (theta - prevTheta) / dt;
    const omegaAbs = Math.abs(omegaSigned);
    prevTheta = theta;
    prevShot = shot;

    // Real-time mapping vs modal audio dilation:
    let realDil = 500;
    if (shot === 'S09') realDil = 700; // 11.27 rad/s peak * 700 / 0.15833 = 49,837 teeth/s
    const modalDil = (shot === 'S09' || omegaAbs > 8.0) ? 1000 : 500;
    const fReal = Math.min(MAX_REAL_TEETH_S, (omegaAbs * realDil) / DTH);
    if (omegaAbs > 0 && fReal > maxFReal) { maxFReal = fReal; maxFAt = t; }

    const dPhase = (omegaAbs * dt) / DTH;
    const startPhase = phaseAcc;
    phaseAcc += dPhase;
    const nCross = Math.floor(phaseAcc);
    if (nCross > 0) {
      for (let k = 0; k < nCross; k++) {
        // Exact fraction of |Δθ| at which integer tooth (startPhase + k + 1) is crossed
        const frac = dPhase > 1e-12 ? ((k + 1 - startPhase) / dPhase) : (k + 1) / nCross;
        const tCross = t - dt + Math.min(1.0, Math.max(0.0, frac)) * dt;
        events.push({
          t_s: +tCross.toFixed(6),
          shot,
          set_id: setId,
          omega_film_rad_s: +omegaAbs.toFixed(4),
          real_dilation: realDil,
          dilation: modalDil,
          f_teeth_real_hz: +fReal.toFixed(1),
          energy01: +Math.min(1.0, omegaAbs / 12.0).toFixed(4),
        });
      }
      phaseAcc -= nCross;
    }
    if (i % SUBSTEPS === 0) telemetry.push([+t.toFixed(5), +omegaSigned.toFixed(4), modalDil, Math.round(fReal)]);
  }

  const out = {
    schema: 'pillar7_gear_omega_v18',
    substep_hz: FPS * SUBSTEPS,
    tooth_pitch_rad: DTH,
    tooth_pitch_deg: DTH * 180 / Math.PI,
    real_rate_cap_teeth_s: MAX_REAL_TEETH_S,
    peak_teeth_per_s_real: +maxFReal.toFixed(1),
    peak_at_s: +maxFAt.toFixed(4),
    total_tooth_engagements: events.length,
    events,
    frame_telemetry: telemetry,
  };
  fs.writeFileSync(OUT_PATH, JSON.stringify(out));
  console.log(JSON.stringify({
    peak_teeth_per_s_real: out.peak_teeth_per_s_real,
    peak_at_s: out.peak_at_s,
    total_tooth_engagements: out.total_tooth_engagements,
    shots_with_events: [...new Set(events.map((e) => e.shot))],
  }, null, 2));
}

if (POST_ONLY) {
  postProcess(JSON.parse(fs.readFileSync(RAW_PATH, 'utf8')));
  process.exit(0);
}

const req = createRequire('/tmp/v18_runtime/package.json');
const { createServer } = req('vite');
const { chromium } = req('playwright-core');

const vite = await createServer({
  configFile: false,
  root: ROOT,
  optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: { three: '/tmp/v18_runtime/node_modules/three' } },
  server: { host: '127.0.0.1', port: 5202, strictPort: false, fs: { allow: [ROOT, '/tmp/v18_runtime', '/tmp/v6_runtime', '/tmp/sparticuz_libs'] } },
  logLevel: 'error',
});
await vite.listen();
const port = vite.httpServer.address().port;

const browser = await chromium.launch({
  executablePath: '/tmp/chromium',
  headless: true,
  env: {
    ...process.env,
    LD_LIBRARY_PATH: '/tmp/sparticuz_libs/al2023/lib:/tmp/sparticuz_libs/swiftshader',
    VK_ICD_FILENAMES: '/tmp/sparticuz_libs/swiftshader/vk_swiftshader_icd.json',
    FONTCONFIG_PATH: '/tmp/sparticuz_libs/fonts',
  },
  args: ['--no-sandbox', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

try {
  const page = await browser.newPage({ viewport: { width: 64, height: 64 } });
  page.on('pageerror', (e) => console.error('[PAGEERR]', e.message));
  page.on('console', (m) => { if (m.text().startsWith('[OMEGA]')) console.log(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/projects/planthopper-gears-monarch-v18/page_plant_v18.html?w=64&h=64`);
  console.log('[OMEGA] page loaded, waiting for __IMAX_READY__...');
  await page.waitForFunction(() => window.__IMAX_READY__ === true, null, { timeout: 180000 });
  console.log('[OMEGA] world ready, sampling kinematics...');

  const result = await page.evaluate(async ({ SUBSTEPS, FPS, TOTAL_FRAMES }) => {
    const VL = (await import('/projects/planthopper-gears-monarch-v18/voice-lock-plant-v18.json')).default;
    const { world, director: dir, renderer } = window.__plantDebug;
    renderer.render = () => {};
    renderer.shadowMap.enabled = false;
    const CUES = VL.nle_cues;

    const samples = [];
    const nSteps = TOTAL_FRAMES * SUBSTEPS;
    for (let s = 0; s <= nSteps; s++) {
      const f = Math.min(TOTAL_FRAMES - 1.0001, s / SUBSTEPS);
      const t = f / FPS;
      const st = dir.evaluateFrame(f);
      const setGrp = world.sets[st.hud.setId];
      let theta = null;
      if (setGrp && setGrp.visible) {
        setGrp.traverse((o) => {
          if (!o.isMesh || o.geometry !== world.kit.gearGeo.trochanter_L) return;
          let vis = true;
          for (let p = o; p && p !== setGrp; p = p.parent) if (!p.visible) { vis = false; break; }
          if (vis && o.parent) theta = o.parent.rotation.z;
        });
      }
      samples.push([+t.toFixed(6), st.shot, st.hud.setId, theta === null ? null : +theta.toFixed(7)]);
      if (s % 650 === 0) { console.log(`[OMEGA] step ${s}/${nSteps}`); await new Promise((r) => setTimeout(r, 5)); }
    }
    return {
      samples: samples.map(([t, shot, setId, theta]) => ({ t, shot, setId, theta })),
      cues: {
        sync_30us_t: CUES.sync_30us_t, teeth_count_t: CUES.teeth_count_t, gear_strips_t: CUES.gear_strips_t,
        dead_jump_t: CUES.dead_jump_t, meter_jump_t: CUES.meter_jump_t, spin_out_t: CUES.spin_out_t,
      },
    };
  }, { SUBSTEPS, FPS, TOTAL_FRAMES });

  fs.writeFileSync(RAW_PATH, JSON.stringify(result));
  console.log(`[OMEGA] saved ${result.samples.length} raw samples -> ${RAW_PATH}`);
  postProcess(result);
} finally {
  await browser.close();
  await vite.close();
}
