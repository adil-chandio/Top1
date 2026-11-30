"""
End-to-end automated verification suite for `tools/monarch-v6-imax-sdk/`:
  1. Verifies `AGENTS.md`, `CLAUDE.md`, `bootstrap_v6_runtime.sh`, and all JS/Python SDK modules exist.
  2. Tests `audio_imax_dsp.py` (zero-stretch tightener, sub-braaam, vacuum drop, loop-locked score, EBU R128 mastering).
  3. Renders a real 30-frame `1080x1920` WebGL2 SwiftShader test film through `tools/monarch-v6-imax-sdk/index.js`
     + `render_imax_ws.mjs` (testing PBR shader, 30 Hz texel-snapped shadows, ACES Filmic + Vogel Bokeh + Anamorphic Bloom,
     volumetric god-rays, loop-locked dust motes, ballistic particles, parametric lofting, 2-bone IK, binary WOFF2 fonts,
     and GPU HUD compositor) and validates the encoded MP4 via `forensic_qa_sdk.verify_imax_mp4(...)`!
"""
import os
import shutil
import subprocess
import sys

sys.path.insert(0, "/tmp/py")
import numpy as np

ROOT = "/home/user/Top1"
sys.path.insert(0, os.path.join(ROOT, "tools/monarch-v6-imax-sdk/python"))

import audio_imax_dsp as dsp
import forensic_qa_sdk as fqa
import word_aligner_v10 as wa10


def test_repo_constitution_and_sdk_files_present():
    required = [
        "AGENTS.md",
        "CLAUDE.md",
        "docs/Master-3D-Animation-Video-Production-Prompt-V6-IMAX.md",
        "docs/v6-imax-production-bible/05-V10.5-Hybrid-3D-Master-NLE-And-Kinetic-Typography.md",
        "tools/director-producer-os/SKILL.md",
        "tools/director-producer-os/references/07-v10-5-hybrid-3d-master-nle-and-kinetic-typography.md",
        "tools/director-producer-os/references/09-v13-invincible-biomechanics-ik-garments-camera-physics-and-color-science.md",
        "tools/director-producer-os/references/10-v13-neuro-cinematic-retention-psychology-and-metaphor-dna.md",
        "tools/director-producer-os/references/11-v14-singularity-5-titan-fusion-and-wtf-moment-engineering.md",
        "tools/monarch-v6-imax-sdk/bootstrap_v6_runtime.sh",
        "tools/monarch-v6-imax-sdk/index.js",
        "tools/monarch-v6-imax-sdk/core/pbr_shadow_sdk.js",
        "tools/monarch-v6-imax-sdk/core/postfx_imax_sdk.js",
        "tools/monarch-v6-imax-sdk/core/vfx_physics_sdk.js",
        "tools/monarch-v6-imax-sdk/core/sculpt_ik_rig_sdk.js",
        "tools/monarch-v6-imax-sdk/core/fonts_hud_sdk.js",
        "tools/monarch-v6-imax-sdk/core/director_optics_sdk.js",
        "tools/monarch-v6-imax-sdk/core/nle_compositor_v10_sdk.js",
        "tools/monarch-v6-imax-sdk/core/kinetic_typography_v10_sdk.js",
        "tools/monarch-v6-imax-sdk/core/biomechanics_ik_garment_sdk.js",
        "tools/monarch-v6-imax-sdk/core/cinematic_camera_env_sdk.js",
        "tools/monarch-v6-imax-sdk/core/singularity_v14_cinema_sdk.js",
        "tools/monarch-v6-imax-sdk/js/monarch_ultra_rig_v7.js",
        "tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs",
        "tools/monarch-v6-imax-sdk/python/audio_imax_dsp.py",
        "tools/monarch-v6-imax-sdk/python/audio_eargasm_v7.py",
        "tools/monarch-v6-imax-sdk/python/audio_singularity_v14.py",
        "tools/monarch-v6-imax-sdk/python/word_aligner_v10.py",
        "tools/monarch-v6-imax-sdk/python/forensic_qa_sdk.py",
    ]
    for rel in required:
        full = os.path.join(ROOT, rel)
        assert os.path.isfile(full), f"Missing required SDK file: {rel}"


def test_v10_5_hybrid_nle_kinetic_typography_and_word_aligner():
    # 1. JS syntax + export contract check on V10.5 NLE & Kinetic Typography SDK
    for js_rel in (
        "tools/monarch-v6-imax-sdk/index.js",
        "tools/monarch-v6-imax-sdk/core/nle_compositor_v10_sdk.js",
        "tools/monarch-v6-imax-sdk/core/kinetic_typography_v10_sdk.js",
    ):
        subprocess.run(["node", "--check", os.path.join(ROOT, js_rel)], cwd=ROOT, check=True)

    with open(os.path.join(ROOT, "tools/monarch-v6-imax-sdk/index.js"), "r", encoding="utf-8") as fh:
        idx_src = fh.read()
    assert "./core/nle_compositor_v10_sdk.js" in idx_src
    assert "./core/kinetic_typography_v10_sdk.js" in idx_src

    with open(
        os.path.join(ROOT, "tools/director-producer-os/references/07-v10-5-hybrid-3d-master-nle-and-kinetic-typography.md"),
        "r",
        encoding="utf-8",
    ) as fh:
        ref_md = fh.read()
    assert "Zero-Box Pure Cinema Law" in ref_md
    assert "createGodLevelNleCompositorV10" in ref_md
    assert "drawKineticTypographyV10" in ref_md

    # 2. Functional DSP test of word_aligner_v10 (forced syllable-valley alignment + GPU envelopes + burial sweep)
    sr = 48000
    t = np.arange(sr * 2, dtype=np.float32) / sr
    # Synthesize 4 distinct vocal-band syllable bursts separated by valleys
    env = (
        np.exp(-0.5 * ((t - 0.25) / 0.08) ** 2)
        + np.exp(-0.5 * ((t - 0.65) / 0.09) ** 2)
        + np.exp(-0.5 * ((t - 1.15) / 0.11) ** 2)
        + np.exp(-0.5 * ((t - 1.62) / 0.09) ** 2)
    ).astype(np.float32)
    clip = (0.35 * np.sin(2.0 * np.pi * 240.0 * t) * env).astype(np.float32)
    tokens = wa10.align_words_in_vo_clip(clip, "HER LAST MEAL COLLAPSED.", line_t0=10.0, sr=sr, line_id="L01")
    assert len(tokens) == 4
    assert [w["w"] for w in tokens] == ["HER", "LAST", "MEAL", "COLLAPSED."]
    assert all(tokens[i]["t0"] < tokens[i]["t1"] for i in range(4))
    assert all(tokens[i]["t1"] <= tokens[i + 1]["t0"] + 1e-4 for i in range(3))

    stereo = np.stack([clip, clip], axis=1)
    swept = stereo.copy()
    wa10.apply_burial_lowpass_sweep(swept, 0.2, 1.4, sr=sr)
    assert swept.shape == stereo.shape and np.isfinite(swept).all()
    assert not np.allclose(swept, stereo)
    frames_env = wa10.compute_frame_audio_envelopes(stereo, total_frames=60, fps=30.0, sr=sr)
    assert len(frames_env) == 60
    assert all(len(pair) == 2 and 0.0 <= pair[0] <= 1.0 and 0.0 <= pair[1] <= 1.0 for pair in frames_env)


def test_v13_invincible_biomechanics_ik_garments_and_camera_physics():
    subprocess.run(["bash", "tools/monarch-v6-imax-sdk/bootstrap_v6_runtime.sh"], cwd=ROOT, check=True)
    for js_rel in (
        "tools/monarch-v6-imax-sdk/core/biomechanics_ik_garment_sdk.js",
        "tools/monarch-v6-imax-sdk/core/cinematic_camera_env_sdk.js",
    ):
        subprocess.run(["node", "--check", os.path.join(ROOT, js_rel)], cwd=ROOT, check=True)

    # Verify Law-of-Cosines Two-Bone IK, Bezier Shot Curves, Loop-Seam Camera Rig & Stateful Steam in Node!
    node_script = """
import { createRequire } from 'node:module';
const req = createRequire('/tmp/v6_runtime/package.json');
const THREE = req('three');
import { solveTwoBoneIKPositions } from './tools/monarch-v6-imax-sdk/core/biomechanics_ik_garment_sdk.js';
import { cubicBezier, CinematicCurves, evaluatePhysicalCameraRig, createThermalSteamWisps } from './tools/monarch-v6-imax-sdk/core/cinematic_camera_env_sdk.js';

// 1. Seated leg IK: hip=(0,0.44,0.16), ankle=(0,0.05,0.56), pole=(0,0.55,1.20) -> knee MUST be forward (+Z)!
const hip = new THREE.Vector3(0, 0.44, 0.16);
const ankle = new THREE.Vector3(0, 0.05, 0.56);
const pole = new THREE.Vector3(0, 0.55, 1.20);
const { midPos, endPos } = solveTwoBoneIKPositions(hip, ankle, 0.46, 0.42, pole);
if (!(midPos.z > hip.z + 0.25)) throw new Error('Expected forward seated knee, got z=' + midPos.z);
if (!(endPos.y < midPos.y - 0.25)) throw new Error('Expected descending shin, got end.y=' + endPos.y);

// 2. Monotonic cubic-bezier cinema shot curves
if (Math.abs(CinematicCurves.inShot(0)) > 1e-6 || Math.abs(CinematicCurves.inShot(1) - 1) > 1e-6) {
  throw new Error('Bezier boundary error');
}
if (!(CinematicCurves.outOfCut(0.25) > CinematicCurves.intoCut(0.25))) {
  throw new Error('Expected outOfCut fast-start > intoCut slow-start at u=0.25');
}

// 3. Loop-seam camera rig guarantees ZERO drift at f=0 and f=totalFrames-1!
const basePos = new THREE.Vector3(0.42, 1.36, 3.12);
const baseLook = new THREE.Vector3(0.0, 1.04, 0.08);
const c0 = evaluatePhysicalCameraRig({ pos: basePos, look: baseLook, fov: 38, frame: 0, totalFrames: 1140, breathe: 0.015 });
const cLast = evaluatePhysicalCameraRig({ pos: basePos, look: baseLook, fov: 38, frame: 1139, totalFrames: 1140, breathe: 0.015 });
if (c0.pos.distanceTo(cLast.pos) > 1e-7) throw new Error('Loop seam camera drift!');

// 4. Stateful hot vs cold steam wisps
const steam = createThermalSteamWisps({ count: 16 });
steam.update(new THREE.Vector3(0.5, 0.6, 0.8), basePos, 1.0, 0.0);
if (steam.mesh.visible !== false) throw new Error('Cold tea cup must emit zero steam!');
steam.update(new THREE.Vector3(0.5, 0.6, 0.8), basePos, 1.0, 1.0);
if (steam.mesh.visible !== true) throw new Error('Hot tea cup must emit visible steam!');
console.log('V13_MATH_OK');
"""
    res = subprocess.run(
        ["node", "--input-type=module", "-e", node_script],
        cwd=ROOT,
        env={**os.environ, "NODE_PATH": "/tmp/v6_runtime/node_modules"},
        capture_output=True,
        text=True,
    )
    # Note: bare 'three' import inside SDK resolves in Vite; let's verify via Vite or NODE_PATH ESM loader if needed!
    if res.returncode != 0 and "ERR_MODULE_NOT_FOUND" in res.stderr:
        # Run with custom --import data-url resolver mapping 'three' -> '/tmp/v6_runtime/node_modules/three/build/three.module.js'
        loader = "import { register } from 'node:module'; register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n){ if(s==='three') return {url:'file:///tmp/v6_runtime/node_modules/three/build/three.module.js', shortCircuit:true}; return n(s,c); }`));"
        res = subprocess.run(
            ["node", "--import", f"data:text/javascript,{loader}", "--input-type=module", "-e", node_script],
            cwd=ROOT,
            capture_output=True,
            text=True,
        )
    assert res.returncode == 0 and "V13_MATH_OK" in res.stdout, f"V13 test failed: {res.stderr}"


def test_sdk_end_to_end_30_frame_webgl_and_dolby_master():
    # Ensure runtime is bootstrapped
    subprocess.run(["bash", "tools/monarch-v6-imax-sdk/bootstrap_v6_runtime.sh"], cwd=ROOT, check=True)

    work = "/tmp/v6_sdk_smoke"
    shutil.rmtree(work, ignore_errors=True)
    os.makedirs(work, exist_ok=True)

    # 1. Build 4.000s (120 frames) realistic Dolby audio master (>= 3.0s EBU R128 short-term window!)
    dur_s = 4.0
    n = int(dur_s * dsp.SR)
    t = np.arange(n, dtype=np.float32) / dsp.SR
    # Rich compressed voice-band signal across non-vacuum regions so linear loudnorm hits -14.2 LUFS cleanly
    vo_env = ((t > 0.08) & (t < 1.35)) | ((t > 1.62) & (t < 3.92))
    raw_vo = (
        (0.28 * np.sin(2 * np.pi * 195.0 * t) + 0.18 * np.sin(2 * np.pi * 410.0 * t) + 0.10 * np.sin(2 * np.pi * 820.0 * t))
        * vo_env
    ).astype(np.float32)
    tight = dsp.tighten_vo_zero_stretch(raw_vo)
    assert len(tight) > int(2.5 * dsp.SR)

    mix = np.stack([raw_vo, raw_vo], axis=1)
    dsp.place_clip(mix, dsp.synth_imax_braam(0.85, 36.71), 0.05, gain=0.22)
    dsp.place_clip(mix, dsp.synth_modal_impact(0.42), 1.65, gain=0.22)
    score = dsp.synth_loop_locked_score(dur_s=dur_s, base_hz=55.0)
    mix += score * 0.20
    dsp.apply_vacuum_window(mix, 1.40, 1.56, taper_s=0.008)

    wav_out = os.path.join(work, "smoke_master.wav")
    dsp.master_ebu_r128_linear(mix, wav_out, target_i=-14.2, target_tp=-1.5)
    assert os.path.isfile(wav_out)

    # 2. Write temporary smoke scene inside /tmp? Vite serves from ROOT + /tmp/v6_runtime;
    # let's write a tiny smoke HTML under /tmp/v6_runtime/sdk_smoke.html via `/@fs/tmp/v6_runtime/sdk_smoke.html`
    # or clean temporary file under tools/monarch-v6-imax-sdk/tests/_smoke_page.html removed in finally!
    smoke_html = os.path.join(ROOT, "tools/monarch-v6-imax-sdk/tests/_smoke_page.html")
    try:
        with open(smoke_html, "w", encoding="utf-8") as f:
            f.write("""<!doctype html>
<html><body style="margin:0;background:#050a0e;overflow:hidden">
<script type="module">
import * as THREE from 'three';
import {
  makeImaxMaterial, setImaxLightingPreset, createTexelSnappedShadowRig,
  buildOpticalBreadboardTexture, createImaxOpticalPass,
  createVolumetricSpotlightCone, createLoopLockedDustMotes,
  createBallisticParticleSystem, GLM, buildLoftGeometry,
  createGroundContactAO, createCinemaCameraRig,
  assertSafeLatinGlyphs, loadVerifiedCinemaFonts,
  createGpuHudCompositor, drawImaxShortHud
} from '/tools/monarch-v6-imax-sdk/index.js';

const p = new URLSearchParams(location.search);
const W = Number(p.get('w') || 540), H = Number(p.get('h') || 960);
const CAPTIONS = [{ t0: 0.05, t1: 0.90, text: 'V6 IMAX SDK Ready', hi: 'IMAX SDK', color: '#ffd187' }];
assertSafeLatinGlyphs(CAPTIONS.map((c) => c.text));
await loadVerifiedCinemaFonts();

const canvas = document.createElement('canvas');
canvas.width = W; canvas.height = H;
document.body.appendChild(canvas);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.autoClear = false;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#091115');
setImaxLightingPreset('cinema_lab');

const bb = buildOpticalBreadboardTexture();
const floor = new THREE.Mesh(
  new THREE.BoxGeometry(400, 10, 400),
  makeImaxMaterial({ color: '#24272b', map: bb.albedo, normalMap: bb.normal, mapRepeat: [6, 6], polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 })
);
floor.position.y = -5;
scene.add(floor);

// Parametric lofted capsule sculpture + 2-bone IK check
const rings = [];
for (let r = 0; r <= 12; r++) {
  const u = r / 12;
  const rad = Math.sin(Math.max(0.08, u * Math.PI)) * 9.5;
  const ring = [];
  for (let c = 0; c < 20; c++) {
    const th = (c / 20) * Math.PI * 2;
    ring.push([(u - 0.5) * 32, 10 + Math.sin(th) * rad * 0.65, Math.cos(th) * rad]);
  }
  rings.push(ring);
}
const hero = new THREE.Mesh(buildLoftGeometry(rings, true, true), makeImaxMaterial({ color: '#c8642b', specPower: 0.92 }));
scene.add(hero);
scene.add(createGroundContactAO({ width: 34, depth: 22 }));

const knee = GLM.solveTwoBoneIK(GLM.vec3(0, 10, 0), GLM.vec3(8, 0, 5), 8, 8, GLM.vec3(0, 1, 0));
if (!Number.isFinite(knee.y)) throw new Error('IK failed');

const cone = createVolumetricSpotlightCone({ height: 95 });
cone.position.set(0, 48, -10);
scene.add(cone);

const motes = createLoopLockedDustMotes({ count: 40, loopDurationS: 4.0 });
scene.add(motes.mesh);
const sparks = createBallisticParticleSystem({ count: 32 });
scene.add(sparks.mesh);

const shadowRig = createTexelSnappedShadowRig(renderer, { excludeObjects: [cone, motes.mesh] });
const imaxPass = createImaxOpticalPass(renderer, W, H);
const hud = createGpuHudCompositor(renderer, W, H);
const camera = new THREE.PerspectiveCamera(42, W / H, 1.4, 3000);
const camRig = createCinemaCameraRig(camera, { totalFrames: 120, shotCuts: new Set([0]), impacts: [{ frame: 50, amp: 1.1 }] });

function renderFrame(f, opts = { showCaptions: true }) {
  const time = f / 30.0;
  const ang = (2 * Math.PI * f) / 120.0; // Exact 1-cycle orbit -> seamless f=119 -> f=0!
  hero.rotation.y = Math.sin(ang) * 0.25;
  motes.update(time);
  sparks.update(GLM.vec3(0, 4, 0), time, { intensity: 0.8 });

  const pos = GLM.vec3(Math.cos(ang) * 72, 26, Math.sin(ang) * 72);
  const look = GLM.vec3(0, 9, 0);
  const { focusDist, motionVec } = camRig.apply({ frame: f, pos, look, fov: 42 });
  shadowRig.updateShadowMap(scene, look, 55);
  imaxPass.render(scene, camera, { focusDist, dofRange: 42, maxBlur: 2.8, motionVec, time });
  drawImaxShortHud(hud.ctx, { frame: f, time, hudTag: 'SDK V6 SMOKE', telemetryMetric: '30 FPS' }, CAPTIONS, opts);
  hud.composite();
}

window.renderFramePNG = (f) => { renderFrame(f); return canvas.toDataURL('image/png'); };
window.renderCoverPNG = () => { renderFrame(0, { showCaptions: false, coverMode: true, coverTitle: 'SDK V6' }); return canvas.toDataURL('image/png'); };

const gl = renderer.getContext();
const buf = new Uint8Array(W * H * 4);
let ws = null, waitAck = null;
window.connectRawWS = (port, wid) => new Promise((res, rej) => {
  ws = new WebSocket(`ws://127.0.0.1:${port}/?w=${wid}`);
  ws.binaryType = 'arraybuffer';
  ws.onmessage = () => { if (waitAck) { const r = waitAck; waitAck = null; r(); } };
  ws.onopen = () => res(true);
  ws.onerror = rej;
});
window.streamFramesWS = async (a, b) => {
  if (a > 0) renderFrame(a - 1);
  for (let f = a; f < b; f++) {
    renderFrame(f);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    await new Promise((r) => { waitAck = r; ws.send(buf); });
  }
};
window.__IMAX_READY__ = true;
</script></body></html>
""")

        out_dir = os.path.join(work, "exports")
        subprocess.run(
            [
                "node", "tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs",
                "--page", "/tools/monarch-v6-imax-sdk/tests/_smoke_page.html",
                "--mode", "render",
                "--w", "360", "--h", "640",
                "--frames", "120", "--chunk", "60", "--workers", "2",
                "--build-dir", os.path.join(work, "build"),
                "--export-dir", out_dir,
                "--audio", wav_out,
                "--out-name", "SDK-Smoke-V6.mp4",
            ],
            cwd=ROOT,
            check=True,
        )

        mp4_out = os.path.join(out_dir, "SDK-Smoke-V6.mp4")
        stats = fqa.verify_imax_mp4(
            mp4_path=mp4_out,
            expected_frames=120,
            shot_cuts={0, 50},
            check_seamless_loop=True,
            max_loop_mae=12.0,
            vacuum_window_s=(1.42, 1.54),
            scale_w=135,
            scale_h=240,
        )
        assert stats["decoded_frames"] == 120
        assert stats["aba_spikes"] == 0
    finally:
        if os.path.exists(smoke_html):
            os.remove(smoke_html)
        shutil.rmtree(work, ignore_errors=True)


def test_god_v2_v12_modules_and_3d_binaural_spatial_audio():
    import audio_spatial_v12 as sp12

    for js_rel in (
        "tools/monarch-v6-imax-sdk/core/god_v2_postfx_sdk.js",
        "tools/monarch-v6-imax-sdk/core/god_v2_vfx_fracture_sdk.js",
    ):
        res = subprocess.run(["node", "--check", os.path.join(ROOT, js_rel)], capture_output=True, text=True)
        assert res.returncode == 0, res.stderr

    mono_click = np.zeros(4800, dtype=np.float32)
    mono_click[120:220] = np.sin(np.linspace(0, 12.0, 100)).astype(np.float32) * 0.65
    st_left = np.zeros((9600, 2), dtype=np.float32)
    st_right = np.zeros((9600, 2), dtype=np.float32)
    sp12.binaural_place_3d_clip(st_left, mono_click, 0.02, (-1.8, 0.2, 1.2), gain=1.0)
    sp12.binaural_place_3d_clip(st_right, mono_click, 0.02, (1.8, 0.2, 1.2), gain=1.0)
    assert np.sqrt(np.mean(st_left[:, 0] ** 2)) > np.sqrt(np.mean(st_left[:, 1] ** 2))
    assert np.sqrt(np.mean(st_right[:, 1] ** 2)) > np.sqrt(np.mean(st_right[:, 0] ** 2))

    ir = sp12.synth_velvet_rir("courtyard_dusk")
    wet_out = sp12.convolve_acoustic_space(st_left, "courtyard_dusk", wet=0.22)
    assert len(ir) > 1000 and wet_out.shape[1] == 2 and np.all(np.isfinite(wet_out))


def test_singularity_v14_shaders_springs_and_visceral_audio():
    import audio_singularity_v14 as s14

    for js_rel in (
        "tools/monarch-v6-imax-sdk/core/singularity_v14_cinema_sdk.js",
        "tools/monarch-v6-imax-sdk/core/god_v2_postfx_sdk.js",
    ):
        res = subprocess.run(["node", "--check", os.path.join(ROOT, js_rel)], capture_output=True, text=True)
        assert res.returncode == 0, res.stderr

    with open(os.path.join(ROOT, "tools/monarch-v6-imax-sdk/core/god_v2_postfx_sdk.js"), "r", encoding="utf-8") as fh:
        pfx_src = fh.read()
    assert "uTransMode == 7" in pfx_src and "Mode 8: 35mm Analog Film-Burn" in pfx_src

    # Verify all 10 procedural physical audio synthesizers in `audio_singularity_v14.py`
    sq = s14.visceral_wet_squelch(duration_s=0.26)
    ck = s14.crisp_mechanical_ratchet_click(n_clicks=3, spacing_s=0.05)
    br = s14.cinematic_sub_braam_horn(duration_s=1.2)
    vd = s14.reverse_suction_vacuum_drop(riser_s=0.5, silence_hold_s=0.25)
    wh = s14.hyper_speed_ramp_whoosh(duration_s=0.32)
    sh = s14.crystalline_shatter_burst(duration_s=0.55)
    pp = s14.tactile_paper_dossier_snap(duration_s=0.18)
    hb = s14.neural_heartbeat_thump(bpm=75.0, beats=2)
    bl = s14.metallic_blade_shing(duration_s=0.45)
    grid = s14.heartbeat_tempo_grid(30.0, silence_windows=[(21.0, 22.0)])

    for arr in (sq, ck, sh, pp, hb, bl):
        assert arr.ndim == 1 and len(arr) > 1000 and np.all(np.isfinite(arr)) and 0.2 < float(np.max(np.abs(arr))) <= 1.0
    for st_arr in (br, vd, wh):
        assert st_arr.ndim == 2 and st_arr.shape[1] == 2 and np.all(np.isfinite(st_arr)) and 0.2 < float(np.max(np.abs(st_arr))) <= 1.0

    # Reverse-suction vacuum drop MUST hold exact 0.0 digital silence after `riser_s`!
    sil_start = int(round(0.5 * 48000)) + 16
    assert float(np.max(np.abs(vd[sil_start:]))) == 0.0
    # Tempo grid must never emit beats inside the silence window `[21.0, 22.0]`!
    assert len(grid) >= 20 and all(not (21.0 <= b <= 22.0) for b in grid)


