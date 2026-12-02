// exposure_law.js — L0: the exposure law.
//
// The plan declares the band (production_design.color_script.value_targets: YAVG 44-61).
// v1 never metered a shot: exposure was two hardcoded numbers (1.28 / 0.72) which — as the
// probe then proved — never even reached the picture, because the post target is not
// tone-mapped. With the HDR post path (render_post.js, hdr:true) exposure is real, and this
// law sets it the way a camera does: meter the shot, then choose.
//
// Two knobs, because they fix different failures:
//   exposure — slides the whole histogram (fixes YAVG; limited by clipping)
//   fill     — lifts only the shadows (fixes dead black without touching highlights)
//
// How it meters, and why it is cheap:
//   exposure is a multiply in front of the tone curve, so the shot is rendered ONCE into a
//   small scene-linear float target and every candidate exposure is evaluated in JS through
//   the same AgX curve + sRGB transfer + grade the post pass applies. Only a fill change
//   needs a re-render.
// Why it is deterministic:
//   a shot is metered at three fixed instants (20/50/80 % of the shot), never at "whatever
//   frame was rendered first" — so parallel render workers agree and chunk seams cannot flicker.
//
// The ruler is the audit's ruler (tools/audit_frames.mjs):
//   dead black = max(r,g,b) <= 6        clipped = max >= 250 && min >= 240
//
// The designed void (SC_DARK_VOID) is exempt from the band: black is the design there.
// It is exposed for its highlights (p99) so the subject keeps its colour.
//
// Flag: ?exposure=1 (implies ?hdr=1). Off by default; the shipped baseline is untouched.

const SUBJECT_Y = 60;              // centre-weighted target: where the subject should sit
const BAND_LO = 44, BAND_HI = 61;  // plan value_targets (frame mean) — the subject target
const BAND_SAFE_LO = 46, BAND_SAFE_HI = 59;   // is clamped so the frame stays inside this
const DEAD_MAX_PCT = 8;            // audit step 1: max(r,g,b) <= 6
const NEAR_MAX_PCT = 20;           // near-black (<= 14). V15 measures 15.8 % on the same ruler
const CLIP_MAX_PCT = 0.5;          // audit step 1
const VOID_P99 = 190;              // void shots: brightest 1 % of the frame sits here
const EXP_MIN = 0.03, EXP_MAX = 8.0;
const FILL_STEPS = 4;              // fill levels tried per shot (each is a re-render)
const FILL_GAIN = 1.6;
const FILL_MAX_X = 3.0;            // fill may reach 3x its base and no further: past that
                                   // the hemisphere is the key and the modelling goes flat

// S11's plan text asks for a blown reflection ("over-exposed two stops inside the
// reflection"), so it is allowed more clip — and the report says so instead of hiding it.
const SHOT_OVERRIDES = {
  S11: { allowClipPct: 4, note: 'designed over-exposure in reflection' },
};

// ---- the same display transform the HDR post pass runs (AgX r160 -> sRGB -> grade) ----
const mul = (c, r, g, b, o) => {
  o[0] = c[0] * r + c[3] * g + c[6] * b;
  o[1] = c[1] * r + c[4] * g + c[7] * b;
  o[2] = c[2] * r + c[5] * g + c[8] * b;
};
// column-major, exactly as the GLSL mat3 constructors list them
const SRGB_TO_2020 = [0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.0880, 0.0433, 0.0113, 0.8956];
const R2020_TO_SRGB = [1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187];
const AGX_IN = [0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859];
const AGX_OUT = [1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405];
const MIN_EV = -12.47393, MAX_EV = 4.026069;
const contrast = (x) => {
  const x2 = x * x, x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
};
const oetf = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
const _a = [0, 0, 0], _b = [0, 0, 0];
function display(r, g, b, sat, o, lift = 0) {
  mul(SRGB_TO_2020, Math.min(r, 24), Math.min(g, 24), Math.min(b, 24), _a);
  mul(AGX_IN, _a[0], _a[1], _a[2], _b);
  for (let i = 0; i < 3; i++) {
    const v = (Math.log2(Math.max(_b[i], 1e-10)) - MIN_EV) / (MAX_EV - MIN_EV);
    _b[i] = contrast(Math.min(1, Math.max(0, v)));
  }
  mul(AGX_OUT, _b[0], _b[1], _b[2], _a);
  for (let i = 0; i < 3; i++) _a[i] = Math.pow(Math.max(0, _a[i]), 2.2);
  mul(R2020_TO_SRGB, _a[0], _a[1], _a[2], _b);
  for (let i = 0; i < 3; i++) { const v = oetf(Math.min(1, Math.max(0, _b[i]))); _b[i] = v + lift * (1 - v); }
  const l = 0.2126 * _b[0] + 0.7152 * _b[1] + 0.0722 * _b[2];
  for (let i = 0; i < 3; i++) o[i] = Math.min(255, Math.max(0, Math.round(255 * (l + (_b[i] - l) * sat))));
}

export function applyExposureLaw(world, THREE, opts = {}) {
  const renderer = opts.renderer;
  const post = opts.post || null;
  const sat = opts.sat ?? 0.46;
  const lift = opts.lift ?? 0;
  if (!renderer) throw new Error('[exposure] renderer required');
  const scenes = world.scenes || {};
  const fills = {};   // sceneName -> { light, base }

  // Fill is a sky/ground hemisphere: it has no direction, so it cannot flatten the key's
  // modelling the way a second lamp would. It starts LOW and only rises if the meter says
  // the shadows are dead. The dark void gets none.
  //
  // The sky you light with and the sky you see are the same thing, so the background /
  // fog colour is tied to the fill: v1's market background was #040507 — one code above
  // the dead-black threshold before tone mapping and below it after — so a quarter of
  // the wide shot was a hole no lamp could reach (measured: S02 38.3 % dead with correct
  // tone mapping, vs 3 % in the clinic CU that has no sky in frame). The floor is the
  // plan's own base colour #0E1218, as it should DISPLAY at nominal exposure.
  const NOMINAL_EXP = 1.28, BG_SCALE_MAX = 3.0;
  const linearFor = (hex) => {
    const want = new THREE.Color(hex);                 // working space = linear
    const wantMax = Math.max((hex >> 16) & 255, (hex >> 8) & 255, hex & 255);
    const o = [0, 0, 0];
    let lo = 0, hi = 64;
    for (let i = 0; i < 40; i++) {
      const k = (lo + hi) / 2;
      display(want.r * k * NOMINAL_EXP, want.g * k * NOMINAL_EXP, want.b * k * NOMINAL_EXP, sat, o, lift);
      if (Math.max(o[0], o[1], o[2]) < wantMax) lo = k; else hi = k;
    }
    return want.clone().multiplyScalar((lo + hi) / 2);
  };
  const setFill = (name, intensity) => {
    const f = fills[name];
    if (!f) return;
    f.light.intensity = intensity;
    const k = Math.min(BG_SCALE_MAX, intensity / f.base);
    if (f.scene.background && f.scene.background.isColor) f.scene.background.copy(f.bg).multiplyScalar(k);
    if (f.scene.fog) f.scene.fog.color.copy(f.bg).multiplyScalar(k);
  };
  const addFill = (name, sky, ground, base, floorHex) => {
    const sc = scenes[name];
    if (!sc) return;
    const light = new THREE.HemisphereLight(sky, ground, base);
    light.name = 'L0_fill';
    sc.add(light);
    fills[name] = { light, base, scene: sc, bg: linearFor(floorHex) };
    setFill(name, base);
  };
  addFill('market', 0x33405a, 0x14120f, 0.18, 0x0e1218);   // cool night sky, warm earth bounce
  addFill('clinic', 0x3a4450, 0x15130f, 0.10, 0x0e1218);

  const MW = 108, MH = 192, N = MW * MH;
  const target = new THREE.WebGLRenderTarget(MW, MH, { type: THREE.FloatType, colorSpace: THREE.LinearSRGBColorSpace });
  const fbuf = new Float32Array(N * 4);

  function capture(scene, camera) {
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, MW, MH, fbuf);
    renderer.setRenderTarget(null);
    return Float32Array.from(fbuf);
  }

  // Centre-weighted metering, like a camera: the plan's cameras look AT the subject, so the
  // subject is in the middle. Frame-mean metering was tried first and measured wrong — in
  // the clinic CU the white shirt and wall dragged exposure down until the face went dark.
  const wgt = new Float32Array(N);
  for (let y = 0; y < MH; y++) {
    for (let x = 0; x < MW; x++) {
      const dx = (x + 0.5) / MW - 0.5, dy = ((y + 0.5) / MH - 0.5) * (MH / MW);
      wgt[y * MW + x] = Math.exp(-(dx * dx + dy * dy) / (2 * 0.3 * 0.3));
    }
  }

  const rgb = [0, 0, 0];
  const hist = new Uint32Array(256);
  function stats(samples, exposure) {
    let sum = 0, wsum = 0, wtot = 0, dead = 0, near = 0, clip = 0, n = 0;
    hist.fill(0);
    for (const buf of samples) {
      for (let i = 0; i < N; i++) {
        const o = i * 4;
        display(buf[o] * exposure, buf[o + 1] * exposure, buf[o + 2] * exposure, sat, rgb, lift);
        const mx = Math.max(rgb[0], rgb[1], rgb[2]), mn = Math.min(rgb[0], rgb[1], rgb[2]);
        const y = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
        sum += y; wsum += y * wgt[i]; wtot += wgt[i];
        hist[mx]++;
        if (mx <= 6) dead++;
        if (mx <= 14) near++;
        if (mx >= 250 && mn >= 240) clip++;
        n++;
      }
    }
    let acc = 0, p99 = 255;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= n * 0.99) { p99 = v; break; } }
    return { yavg: sum / n, subjectY: wsum / wtot, p99, deadPct: 100 * dead / n, nearPct: 100 * near / n, clipPct: 100 * clip / n };
  }

  // Every measure rises monotonically with exposure, so bisect in stops.
  const bisect = (samples, key, want) => {
    let lo = Math.log2(EXP_MIN), hi = Math.log2(EXP_MAX);
    for (let i = 0; i < 16; i++) {
      const mid = (lo + hi) / 2;
      if (stats(samples, 2 ** mid)[key] < want) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  };
  // 1) put the subject at SUBJECT_Y   2) keep the frame mean inside the plan band
  // 3) highlights win over both: back off until the clip budget holds
  function solveExposure(samples, allowClip) {
    let ev = bisect(samples, 'subjectY', SUBJECT_Y);
    let limitedBy = 'subject';
    const evLo = bisect(samples, 'yavg', BAND_SAFE_LO), evHi = bisect(samples, 'yavg', BAND_SAFE_HI);
    if (ev > evHi) { ev = evHi; limitedBy = 'band_hi'; }
    if (ev < evLo) { ev = evLo; limitedBy = 'band_lo'; }
    for (let i = 0; i < 30 && stats(samples, 2 ** ev).clipPct > allowClip; i++) { ev -= 1 / 6; limitedBy = 'clip'; }
    return { exposure: 2 ** ev, limitedBy };
  }

  const cache = {};
  const sceneNameOf = (scene) => Object.keys(scenes).find((k) => scenes[k] === scene) || null;
  const round = (m) => ({ yavg: +m.yavg.toFixed(1), subjectY: +m.subjectY.toFixed(1), p99: m.p99, deadPct: +m.deadPct.toFixed(2), nearPct: +m.nearPct.toFixed(2), clipPct: +m.clipPct.toFixed(2) });

  // poses: functions that pose the world+camera at a canonical instant of this shot.
  function meter(shotId, scene, camera, poses) {
    if (cache[shotId]) return cache[shotId];
    const t0 = performance.now();
    const name = sceneNameOf(scene);
    const ov = SHOT_OVERRIDES[shotId] || {};
    const fill = fills[name] || null;
    const grab = () => poses.map((pose) => { pose(); return capture(scene, camera); });
    let renders = 0;

    if (name === 'dark') {
      // A subject on black is exposed for its highlights, not for a mean: the brightest
      // 1 % of the frame lands at VOID_P99 and the black stays black. (At the old fixed
      // 1.28 the tone curve bleached the wooden cane to white — measured by eye, then here.)
      const samples = grab(); renders += poses.length;
      const exposure = 2 ** bisect(samples, 'p99', VOID_P99);
      cache[shotId] = { shotId, scene: name, exempt: 'designed void', limitedBy: 'highlight_p99', exposure: +exposure.toFixed(3), fill: 0, ...round(stats(samples, exposure)), renders, ms: Math.round(performance.now() - t0) };
      return cache[shotId];
    }

    const allowClip = ov.allowClipPct ?? CLIP_MAX_PCT;
    const fillMax = fill ? fill.base * FILL_MAX_X : 0;
    let fillI = fill ? fill.base : 0;
    let sol = null, m = null, step = 0;
    for (;;) {
      setFill(name, fillI);
      const samples = grab(); renders += poses.length;
      sol = solveExposure(samples, allowClip);
      m = stats(samples, sol.exposure);
      step++;
      const shadowsOk = m.deadPct <= DEAD_MAX_PCT && m.nearPct <= NEAR_MAX_PCT;
      const meanOk = m.yavg >= BAND_LO;
      if ((shadowsOk && meanOk) || !fill || step >= FILL_STEPS || fillI >= fillMax) break;
      // dead shadows, or a mean held down by the clip limit: both mean "not enough light
      // in the low end" — raise fill, never exposure. Whatever is set here is re-measured.
      fillI = Math.min(fillMax, fillI * FILL_GAIN);
    }
    const inBand = m.yavg >= BAND_LO && m.yavg <= BAND_HI && m.deadPct <= DEAD_MAX_PCT && m.clipPct <= allowClip;
    cache[shotId] = {
      shotId, scene: name, exposure: +sol.exposure.toFixed(3), fill: +fillI.toFixed(3),
      ...round(m), inBand, limitedBy: sol.limitedBy, fillSteps: step, renders,
      ...(ov.note ? { note: ov.note, allowClipPct: allowClip } : {}),
      ms: Math.round(performance.now() - t0),
    };
    return cache[shotId];
  }

  function apply(shotId) {
    const rec = cache[shotId];
    if (!rec) return null;
    renderer.toneMappingExposure = rec.exposure;   // the no-post path
    if (post) post.setExposure(rec.exposure);      // the HDR post path
    setFill(rec.scene, rec.fill);
    return rec;
  }

  return { meter, apply, has: (id) => !!cache[id], report: () => Object.values(cache) };
}
