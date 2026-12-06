#!/usr/bin/env node
/**
 * MONARCH CAM V18 — Runtime Director Linter (all 2,600 frames evaluated through the REAL director).
 * Uses Vite ssrLoadModule in-process (zero browser, zero GPU, ~2 s).
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const req = createRequire('/tmp/v18_runtime/package.json');
const { createServer } = req('vite');
const ROOT = '/home/user/Top1';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.dirname(HERE);

const vite = await createServer({
  configFile: false,
  root: ROOT,
  optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: { three: '/tmp/v18_runtime/node_modules/three' } },
  server: { middlewareMode: true },
  logLevel: 'error',
});

try {
  const THREE = await import('/tmp/v18_runtime/node_modules/three/build/three.module.js');
  // Load film_plant_v18.js via Vite SSR and expose getHonestyLabel for full-frame audit
  const fpSrc = fs.readFileSync(path.join(PROJ, 'film_plant_v18.js'), 'utf8');
  const tmpMod = path.join(PROJ, '_lint_fp_v18_tmp.js');
  fs.writeFileSync(tmpMod, fpSrc + '\nexport { getHonestyLabel };\n');
  try {
    const mod = await vite.ssrLoadModule('/projects/planthopper-gears-monarch-v18/_lint_fp_v18_tmp.js');
    const VL = JSON.parse(fs.readFileSync(path.join(PROJ, 'voice-lock-plant-v18.json'), 'utf8'));
    const PLAN = JSON.parse(fs.readFileSync(path.join(ROOT, 'projects/planthopper-gears-monarch-v1/director-plan.json'), 'utf8'));

    const errors = [];
    const shots = VL.shots;
    let cur = 0;
    for (const s of shots) {
      if (s.f0 !== cur) errors.push(`${s.id}: gap/overlap f0=${s.f0} expected ${cur}`);
      if ((s.f1 - s.f0) / 30 > 4.5001) errors.push(`${s.id}: duration > 4.5s`);
      cur = s.f1;
    }
    if (shots.length !== 28) errors.push(`Expected 28 shots, got ${shots.length}`);
    if (cur !== 2600) errors.push(`Final frame ${cur} != 2600`);
    if (JSON.stringify(VL.protected_climax_windows_s) !== JSON.stringify([[41.9651, 43.9021]])) {
      errors.push(`protected_climax_windows_s changed: ${JSON.stringify(VL.protected_climax_windows_s)}`);
    }
    for (const ps of PLAN.shots) {
      const p = ps.camera_pos_xyz, l = ps.look_at_xyz;
      if (![...p, ...l].every(Number.isFinite)) errors.push(`${ps.id}: non-finite camera`);
      if (Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]) < 1e-5) errors.push(`${ps.id}: zero camera distance`);
    }

    const camera = new THREE.PerspectiveCamera(20, 9 / 16, 1e-5, 1);
    const world = { updateWorldState() {} };
    const dir = mod.createPlantDirectorV18(world, camera);

    let nonDupViol = 0, protViol = 0, loupeMonViol = 0, camViol = 0, missingHonesty = 0;
    const shotsSeen = new Set();
    const PROT = VL.protected_climax_windows_s;
    for (let f = 0; f < 2600; f++) {
      const st = dir.evaluateFrame(f);
      const rawT = f / 30;
      const inProt = PROT.some(([a, b]) => rawT >= a && rawT <= b);
      const monActive = !!(st.nle.embedText && st.nle.embedText.opacity > 0.12);
      const capActive = (st.nle.captionScrim || 0) > 0.01;
      shotsSeen.add(st.shot);

      if (monActive && capActive) { nonDupViol++; if (nonDupViol <= 3) errors.push(`f=${f} (${st.shot}): monumental '${st.nle.embedText.word}' + kinetic caption simultaneously active`); }
      if (monActive && st.nle.loupe) { loupeMonViol++; if (loupeMonViol <= 3) errors.push(`f=${f} (${st.shot}): monumental + loupe simultaneously active`); }
      if (inProt && (capActive || st.nle.loupe)) { protViol++; if (protViol <= 3) errors.push(`f=${f} (${st.shot}): HUD/loupe intrudes into protected climax`); }
      const cp = camera.position;
      if (![cp.x, cp.y, cp.z, camera.fov, camera.near, camera.far].every(Number.isFinite) || cp.length() < 1e-5) camViol++;
      // Living specimen botanical portrait (DEW_NETTLE_CANOPY) exempt per V17-locked HUD; all lab/illustration sets labeled
      if (st.hud.setId !== 'DEW_NETTLE_CANOPY' && !mod.getHonestyLabel(st)) {
        missingHonesty++;
        if (missingHonesty <= 3) errors.push(`f=${f} (${st.shot}, ${st.hud.setId}): missing honesty label`);
      }
    }
    if (camViol > 0) errors.push(`${camViol} frames with invalid camera`);
    if (shotsSeen.size !== 28) errors.push(`Only ${shotsSeen.size}/28 shots visited`);

    // Seamless loop camera/state convergence at final frame
    const s0 = dir.evaluateFrame(0);
    const cam0 = camera.position.clone();
    const fov0 = camera.fov;
    dir.evaluateFrame(2599.9999);
    const loopCamDelta = camera.position.distanceTo(cam0);
    if (loopCamDelta > 1e-9 || Math.abs(camera.fov - fov0) > 1e-9) {
      errors.push(`Loop camera mismatch: dPos=${loopCamDelta} dFov=${Math.abs(camera.fov - fov0)}`);
    }
    void s0;

    // Redistribution / IP guard
    const fea = JSON.parse(fs.readFileSync(path.join(PROJ, 'assets_v18/pillar6_fea_v18.json'), 'utf8'));
    if (!fea.fea.source.includes('CC-BY 4.0')) errors.push('Guilbert 2025 CC-BY 4.0 attribution missing');
    for (const b of ['refs_v18', 'nymph_qa_vs_real', 'morphosource', 'pyiqa']) {
      if (fpSrc.toLowerCase().includes(b)) errors.push(`Banned reference string '${b}' in film_plant_v18.js`);
    }

    const report = {
      status: errors.length ? 'FAIL' : 'PASS',
      error_count: errors.length,
      errors,
      frames_evaluated: 2600,
      shots_visited: shotsSeen.size,
      non_duplication_violations: nonDupViol,
      protected_climax_intrusions: protViol,
      monumental_loupe_collisions: loupeMonViol,
      camera_guard_violations: camViol,
      missing_honesty_labels: missingHonesty,
      loop_camera_delta_m: loopCamDelta,
    };
    const outPath = path.join(ROOT, 'exports/planthopper-gears-monarch-v18/master/director_lint_v18.json');
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = errors.length ? 1 : 0;
  } finally {
    fs.rmSync(path.join(PROJ, '_lint_fp_v18_tmp.js'), { force: true });
  }
} finally {
  await vite.close();
}
