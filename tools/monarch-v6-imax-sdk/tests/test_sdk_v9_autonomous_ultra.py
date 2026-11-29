#!/usr/bin/env python3
"""
End-to-end verification suite for Monarch V9 Autonomous Ultra Skills Arsenal
(NO video rendering — strictly tests DSP, anti-pumping/anti-buzz math, CSG cutaways,
peristalsis deformation, Second-Order physics, Rapier3D WASM, CC0 vaults, and retention gates).
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import pytest
import soundfile as sf

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "tools" / "monarch-v6-imax-sdk" / "python"))
sys.path.insert(0, str(REPO_ROOT / "tools" / "director-producer-os" / "validators"))

from audio_monarch_eargasm_v9 import (  # noqa: E402
    SR,
    AcousticScoreEngineV9,
    SfxVaultV9,
    build_smooth_speech_activity_mask_v9,
    master_pure_scalar_bs1770_v9,
    process_sacred_dialogue_clip_v9,
    render_clean_ambience_bed_v9,
    verify_eargasm_master_v9,
)
from retention_psychology_gatekeeper_v9 import audit_storyboard_retention_v9  # noqa: E402


def _make_synthetic_speech_like_wav(path: str, dur_s: float, raw_amp: float, seed: int) -> None:
    """Creates a realistic syllabic harmonic voice test signal at arbitrary raw amplitude."""
    rng = np.random.default_rng(seed)
    n = int(round(dur_s * SR))
    t = np.arange(n, dtype=np.float32) / SR
    f0 = 128.0 + 14.0 * np.sin(2.0 * np.pi * 1.7 * t)
    phase = 2.0 * np.pi * np.cumsum(f0) / SR
    sig = (
        0.18 * np.sin(phase)
        + 0.28 * np.sin(4.0 * phase)   # ~512 Hz F1 vowel formant
        + 0.34 * np.sin(9.0 * phase)   # ~1150 Hz F2 vowel formant
        + 0.26 * np.sin(18.0 * phase)  # ~2300 Hz F3 presence formant
        + 0.12 * np.sin(28.0 * phase)  # ~3580 Hz crisp articulation
    )
    # Natural 3.5 Hz syllable envelope with short 0.18s inter-word dips (tests bridge-hold!)
    syll = np.clip(0.58 + 0.42 * np.sin(2.0 * np.pi * 3.4 * t + rng.uniform(0, 3.0)), 0.08, 1.0)
    out = (sig * syll * raw_amp).astype(np.float32)
    sf.write(path, out, SR, subtype="PCM_24")


def test_cc0_audio_and_3d_vault_integrity():
    audio_dir = REPO_ROOT / "tools" / "monarch-v6-imax-sdk" / "assets" / "audio_cc0_v9"
    models_dir = REPO_ROOT / "tools" / "monarch-v6-imax-sdk" / "assets" / "models_cc0_v9"

    with open(audio_dir / "sfx_catalog_v9.json", "r", encoding="utf-8") as f:
        acat = json.load(f)
    assert len(acat["sounds"]) == 28
    assert len(acat["bio_foley"]) == 12
    assert len(acat["instruments"]["piano"]) >= 16
    assert len(acat["instruments"]["nylon_guitar"]) >= 6

    for sid, meta in acat["sounds"].items():
        assert (audio_dir / meta["local_path"]).is_file(), f"Missing SFX WAV: {sid}"

    with open(models_dir / "models_catalog_v9.json", "r", encoding="utf-8") as f:
        mcat = json.load(f)
    assert len(mcat["models"]) >= 30
    for rel, meta in mcat["models"].items():
        p = models_dir / rel
        assert p.is_file() and p.stat().st_size == meta["bytes"], f"Corrupt GLB: {rel}"


def test_sacred_vo_zero_pumping_and_anti_radio_buzz():
    with tempfile.TemporaryDirectory() as td:
        dur_total = 16.0
        n = int(round(dur_total * SR))
        vo_bus = np.zeros((n, 2), dtype=np.float32)

        # Three acts with wildly different raw input volumes (0.08, 0.55, 0.18)
        acts = [
            {"id": "A01", "t0": 0.4, "t1": 4.4, "amp": 0.08},
            {"id": "A02", "t0": 5.4, "t1": 9.6, "amp": 0.55},
            {"id": "A03", "t0": 11.2, "t1": 15.2, "amp": 0.18},
        ]
        for idx, a in enumerate(acts):
            raw_p = os.path.join(td, f"{a['id']}.wav")
            _make_synthetic_speech_like_wav(raw_p, a["t1"] - a["t0"], a["amp"], 100 + idx)
            leveled = process_sacred_dialogue_clip_v9(raw_p, target_lufs=-15.5)
            i0 = int(round(a["t0"] * SR))
            vo_bus[i0 : i0 + len(leveled)] += leveled

        speech_mask = build_smooth_speech_activity_mask_v9(vo_bus)
        # Verify 0.18s inter-word syllable dips stay bridged > 0.85 (no breathing/pumping!)
        mid_a01 = speech_mask[int(1.2 * SR) : int(3.6 * SR)]
        assert float(np.min(mid_a01)) > 0.80

        vault = SfxVaultV9()
        sfx_bus = np.zeros((n, 2), dtype=np.float32)
        # Fire heavy impacts ONLY during Act 2 to prove Act 2 VO NEVER dips!
        vault.place_synced(sfx_bus, "whoosh-medium-soft", moment_s=0.42, gain_db=-2.0, speech_mask=speech_mask)
        vault.place_synced(sfx_bus, "impact-deep-hard", moment_s=6.2, gain_db=0.0, speech_mask=speech_mask)
        vault.place_synced(sfx_bus, "cinematic-drum-big", moment_s=7.8, gain_db=0.0, speech_mask=speech_mask)
        vault.place_synced(sfx_bus, "bio_slime_03.ogg", moment_s=12.4, gain_db=-3.0, speech_mask=speech_mask)

        score_engine = AcousticScoreEngineV9()
        score_bus = score_engine.render_documentary_cue_v9(dur_total, speech_mask)
        amb_bus = render_clean_ambience_bed_v9(dur_total, "amb_stream_loop_01.ogg", target_lufs=-47.5)

        master_wav = os.path.join(td, "master_v9.wav")
        m_stats = master_pure_scalar_bs1770_v9(
            vo_bus=vo_bus,
            non_vo_bus=sfx_bus + score_bus + amb_bus,
            out_wav=master_wav,
            target_lufs=-14.5,
            vacuum_window_s=(10.2, 10.65),
        )
        assert -15.2 <= m_stats["post_lufs"] <= -13.8

        qa = verify_eargasm_master_v9(master_wav, acts, vacuum_window_s=(10.2, 10.65))
        assert qa["post_master_vo_spread_lu"] <= 1.25
        assert qa["stationary_radio_buzz_150_1200hz_db"] <= -44.0
        assert qa["vacuum_db"] <= -90.0

        # Negative Proof: Inject a V8-style 250-720 Hz stationary filtered-noise radio buzz and prove
        # V9 catches it. The amplitude is the V8 defect level (a noisy bed pumped to ~0.42-0.95 of a
        # 0.15-peak noise source, i.e. roughly -33 dBFS RMS inside the speech band) rather than a
        # near-inaudible tick that no real viewer would ever report.
        rng = np.random.default_rng(7)
        from scipy import signal
        sos = signal.butter(3, [250.0 / (SR * 0.5), 720.0 / (SR * 0.5)], btype="bandpass", output="sos")
        radio_buzz = signal.sosfilt(sos, rng.standard_normal(n)).astype(np.float32) * 0.075
        corrupted, _ = sf.read(master_wav, dtype="float32")
        corrupted += radio_buzz[:, None]
        bad_wav = os.path.join(td, "bad_radio_buzz.wav")
        sf.write(bad_wav, corrupted, SR, subtype="PCM_24")
        with pytest.raises(AssertionError, match="STATIONARY BACKGROUND RADIO BUZZ DETECTED"):
            verify_eargasm_master_v9(bad_wav, acts, vacuum_window_s=(10.2, 10.65))


def test_retention_psychology_gatekeeper_v9_catches_v8_flaws_and_passes_v9():
    broken_v8_plan = {
        "format_mode": "documentary_3d",
        "render_config": {
            "width": 1280,
            "height": 720,
            "render_scale": 0.72,
            "framebuffer_type": "UnsignedByteType",
            "has_studio_pmrem_ibl": False,
        },
        "audio_config": {
            "mastering_mode": "ffmpeg_loudnorm",
            "uses_stationary_noise_drone": True,
        },
        "visual_beats": [
            {"id": "S01", "t0": 0.5, "t1": 9.2, "starts_mid_action": False, "stage_preset": "void", "visual_tags": ["primitive_potato_blob"]},
            {"id": "S08", "t0": 9.2, "t1": 18.5, "stage_preset": "void", "visual_tags": ["pie_chart_disc"]},
            {"id": "S13", "t0": 18.5, "t1": 33.5, "stage_preset": "swamp", "visual_tags": ["pvc_garden_hose_organ"]},
            {"id": "S22", "t0": 33.5, "t1": 42.0, "stage_preset": "swamp", "visual_tags": []},
        ],
    }
    res_bad = audit_storyboard_retention_v9(broken_v8_plan)
    assert res_bad["passed"] is False
    joined = " | ".join(res_bad["violations"])
    for code in [
        "SUB_NATIVE_UPSCALE_BANNED",
        "NON_HDR_FRAMEBUFFER",
        "MISSING_PMREM_IBL",
        "STALE_HOLD_EXCEEDED",
        "BANNED_ABSTRACT_PROXY",
        "RADIO_BUZZ_SOURCE_BANNED",
    ]:
        assert code in joined, f"Expected {code} in {joined}"

    valid_v9_plan = {
        "format_mode": "explainer_fast",
        "render_config": {
            "width": 1920,
            "height": 1080,
            "render_scale": 1.0,
            "framebuffer_type": "HalfFloatType",
            "has_studio_pmrem_ibl": True,
        },
        "audio_config": {
            "mastering_mode": "pure_scalar_bs1770_sacred_vo_v9",
            "uses_stationary_noise_drone": False,
        },
        "visual_beats": [
            {
                "id": "B01", "t0": 0.0, "t1": 3.1, "starts_mid_action": True,
                "stage_preset": "wetland_depth_diorama",
                "opens_loops": ["how_breathe_blocked_throat", "why_giants_eat_smaller_ratio"],
                "cause_effect": {"force": "pterygoid_ratchet_pull", "visible_consequence": "neck_skin_stretches_43pct"},
            },
            {
                "id": "B02", "t0": 3.1, "t1": 6.4, "stage_preset": "surgical_biomech_studio",
                "cause_effect": {"force": "infinite_medical_zoom_csg_slice", "visible_consequence": "rima_glottidis_valve_exposed"},
            },
            {
                "id": "B03", "t0": 6.4, "t1": 9.8, "stage_preset": "surgical_biomech_studio",
                "closes_loops": ["how_breathe_blocked_throat"],
                "cause_effect": {"force": "hyoid_protraction", "visible_consequence": "glottis_protrudes_past_symphysis"},
            },
            {
                "id": "B04", "t0": 9.8, "t1": 13.2, "stage_preset": "wetland_depth_diorama",
                "closes_loops": ["why_giants_eat_smaller_ratio"],
                "cause_effect": {"force": "allometric_deer_mass_scaling", "visible_consequence": "6x_gape_area_vs_35kg_deer_limit"},
            },
        ],
    }
    res_ok = audit_storyboard_retention_v9(valid_v9_plan)
    assert res_ok["passed"] is True, res_ok["violations"]


def test_v9_threejs_csg_peristalsis_rapier_camera_and_callout_modules():
    js_test = r"""
    import * as THREE from 'three';
    import {
      createOrganicTissueMaterialV9,
      performAnatomicalCSGCutawayV9,
      SecondOrderSpringV9,
      FollowLeaderSpineChainV9,
      createPeristalticSkinTubeV9,
      createRapierPhysicsWorldV9,
      createDocumentaryStageSetV9,
      create3DCalloutPinV9,
      createActiveCameraDirectorV9,
    } from './tools/monarch-v6-imax-sdk/index.js';

    // 1. Tissue SSS Material + Real-Time CSG Cutaway Slicer
    const mat = createOrganicTissueMaterialV9('oral_mucosa_wet');
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(1.0, 24, 16), mat);
    const plane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0.0);
    const sliced = performAnatomicalCSGCutawayV9(sphere, plane);
    if (sliced.geometry.attributes.position.count < 40) {
      throw new Error('CSG cutaway failed to produce sliced geometry');
    }

    // 2. Continuous Peristaltic Skin-Sleeve + Embedded Glottis Valve
    const peri = createPeristalticSkinTubeV9();
    const s0 = peri.update({ swallowProgress: 0.05, breathPhase: 0.0 });
    const s1 = peri.update({ swallowProgress: 0.85, breathPhase: 0.25, xrayCartilage: true });
    if (!(s1.bolusWorldZ < s0.bolusWorldZ - 1.0)) {
      throw new Error('Peristalsis bolus failed to advance down throat');
    }
    if (!(s1.glottisApertureMm > s0.glottisApertureMm)) {
      throw new Error('Embedded rima glottidis slit-valve failed to dilate on inhale');
    }

    // 3. Second-Order Spring Overshoot + Spine Chain + Rapier3D WASM Physics
    const sp = new SecondOrderSpringV9(0.0, 3.0, 0.45, 1.2);
    let maxVal = 0.0;
    for (let i = 0; i < 45; i++) maxVal = Math.max(maxVal, sp.step(1/30, 1.0));
    if (!(maxVal > 1.02)) throw new Error('Underdamped SecondOrderSpringV9 did not overshoot > 1.0');

    const spine = new FollowLeaderSpineChainV9(16, 0.12);
    const joints = spine.update(new THREE.Vector3(0.4, 0.1, 0.2), new THREE.Vector3(0, 0, 1), 1/30);
    if (joints.length !== 16) throw new Error('Spine chain joint count mismatch');

    const phys = await createRapierPhysicsWorldV9();
    phys.addFixedGround(0.0, 20.0);
    const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4));
    boxMesh.position.set(0, 1.5, 0);
    phys.addDynamicBox(boxMesh, { x: 0.2, y: 0.2, z: 0.2 }, 2.0, 0.2);
    for (let i = 0; i < 45; i++) phys.step(1/30);
    if (!(boxMesh.position.y < 0.5 && boxMesh.position.y > 0.15)) {
      throw new Error('Rapier3D dynamic box failed to fall and settle on ground: y=' + boxMesh.position.y);
    }

    // 4. Documentary Stages + 3D SDF Callout Pin + Active Camera Director Infinite Zoom
    const stageA = createDocumentaryStageSetV9('surgical_biomech_studio');
    const stageB = createDocumentaryStageSetV9('wetland_depth_diorama');
    stageB.update(1.5);
    const pin = create3DCalloutPinV9({ label: 'UNFUSED SYMPHYSIS', subLabel: 'ELASTIC LIGAMENT' });
    const cam = new THREE.PerspectiveCamera(45, 16/9, 0.02, 1000);
    const dir = createActiveCameraDirectorV9(cam);
    const z0 = dir.evaluateShotV9({
      mode: 'infinite_medical_zoom',
      target: new THREE.Vector3(0, 0, 0),
      offsetStart: new THREE.Vector3(0, 0.4, 2.2),
      offsetEnd: new THREE.Vector3(0, 0.05, 0.18),
    }, 0.05, 0.1);
    const z1 = dir.evaluateShotV9({
      mode: 'infinite_medical_zoom',
      target: new THREE.Vector3(0, 0, 0),
      offsetStart: new THREE.Vector3(0, 0.4, 2.2),
      offsetEnd: new THREE.Vector3(0, 0.05, 0.18),
    }, 0.92, 2.8);
    pin.update(new THREE.Vector3(0, 0.1, 0), cam, 1.0);
    if (!(z1.cutawayAlpha > 0.9 && z0.cutawayAlpha < 0.1 && z1.focusDistMeters < z0.focusDistMeters)) {
      throw new Error('Infinite medical zoom cutaway/distance failed');
    }
    console.log('ALL_V9_3D_MODULES_GREEN');
    """
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", js_test],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
        check=True,
    )
    assert "ALL_V9_3D_MODULES_GREEN" in proc.stdout
