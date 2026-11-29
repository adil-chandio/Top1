"""
Automated Hardware GPU + DSP + Narrative Verification Suite for Monarch V8.0 Autonomous Ultra & Chaos SDK.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys

sys.path.insert(0, "/tmp/py")
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
sys.path.insert(0, os.path.join(ROOT, "tools/monarch-v6-imax-sdk/python"))
sys.path.insert(0, os.path.join(ROOT, "tools/director-producer-os/validators"))

import numpy as np
from PIL import Image

from audio_imax_dsp import SR, place_clip
from audio_chaos_eargasm_v8 import (
    analyze_audio_telemetry_v8,
    synth_crisp_chisel_or_hammer_strike_v8,
    synth_shale_split_reveal_v8,
    synth_chaos_avalanche_or_eruption_v8,
    synth_underwater_hydrophone_bed_v8,
    build_and_verify_chaos_eargasm_v8,
)
from script_retention_linter_v8 import lint_viral_script_v8, format_bilingual_script_preview_v8
from visual_physics_gatekeeper_v8 import audit_rgb_frame_physics_v8, audit_shot_motion_liveness_v8


def test_v8_webgl2_four_biomes_and_palm_ik():
    """Runs live headless WebGL2 across all 4 V8 biomes and verifies optics, motion, and < 1mm Palm IK!"""
    res = subprocess.run(
        ["node", "tools/monarch-v6-imax-sdk/tests/run_v8_gpu_selftest.mjs"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        timeout=120,
    )
    assert res.returncode == 0, f"WebGL2 selftest failed:\nSTDOUT:{res.stdout}\nSTDERR:{res.stderr}"

    with open("/tmp/v8_proof/v8_gpu_report.json", "r", encoding="utf-8") as fh:
        report = json.load(fh)

    assert report["consoleErrors"] == [], f"Unexpected WebGL2 errors: {report['consoleErrors']}"
    ik = report["ikTelemetry"]
    assert ik["rightReachClamped"] is False
    assert ik["leftReachClamped"] is False
    assert ik["rightPalmResidualMm"] <= 1.0, f"Right palm IK residual too high: {ik['rightPalmResidualMm']} mm"
    assert ik["leftPalmResidualMm"] <= 1.0, f"Left palm IK residual too high: {ik['leftPalmResidualMm']} mm"

    # Verify optical physics on rendered PNG frames!
    uw_f1 = np.array(Image.open("/tmp/v8_proof/01_underwater_t1.png"))[:, :, :3]
    uw_f2 = np.array(Image.open("/tmp/v8_proof/01_underwater_t2.png"))[:, :, :3]
    mud_f = np.array(Image.open("/tmp/v8_proof/02_chaos_mudslide.png"))[:, :, :3]
    pyr_f = np.array(Image.open("/tmp/v8_proof/03_chaos_pyroclastic.png"))[:, :, :3]
    qry_f = np.array(Image.open("/tmp/v8_proof/04_quarry_ik.png"))[:, :, :3]

    ok_uw, errs_uw, m_uw = audit_rgb_frame_physics_v8(uw_f1, biome="underwater")
    assert ok_uw, f"Underwater frame failed V8 physics gatekeeper: {errs_uw} ({m_uw})"
    assert m_uw["top_third_mean"] >= 45.0, f"Expected luminous overhead Snell's Window, got {m_uw}"

    ok_mot, mot_err, mae_rate = audit_shot_motion_liveness_v8(uw_f1, uw_f2, dt_sec=0.6)
    assert ok_mot, f"Underwater shot lacked motion liveness: {mot_err} (rate={mae_rate})"

    for label, frame, biome in [
        ("chaos_mudslide", mud_f, "underwater"),
        ("chaos_pyroclastic", pyr_f, "chaos_plume"),
        ("quarry_ik", qry_f, "surface_daylight"),
    ]:
        ok, errs, metrics = audit_rgb_frame_physics_v8(frame, biome=biome)
        assert ok, f"{label} failed V8 physics gatekeeper: {errs} ({metrics})"


def test_visual_gatekeeper_rejects_broken_v7_anti_patterns():
    """Proves broken V7 defects (black space above water, blackout frames, frozen CCTV camera) are blocked."""
    broken_uw = np.zeros((360, 640, 3), dtype=np.uint8)
    broken_uw[:120, :, :] = 5     # Pitch-black top sky (V7 bug!)
    broken_uw[240:, :, :] = 65    # Bright bottom floor
    ok, errs, _ = audit_rgb_frame_physics_v8(broken_uw, biome="underwater")
    assert not ok
    assert any("BLACK_UNDERWATER_CEILING" in e for e in errs)
    assert any("INVERTED_UNDERWATER_GRADIENT" in e for e in errs)

    frozen_a = np.full((180, 320, 3), 90, dtype=np.uint8)
    ok_m, err_m, _ = audit_shot_motion_liveness_v8(frozen_a, frozen_a.copy(), dt_sec=0.5)
    assert not ok_m and "STATIC_CCTV_SHOT" in err_m


def test_v8_multiband_foley_and_gap_swell_printmaster(tmp_path):
    """Verifies crisp >450Hz hammer/chisel transient snap, avalanche roar, zero hiss, and zero inter-VO dropouts!"""
    strike = synth_crisp_chisel_or_hammer_strike_v8()
    tel = analyze_audio_telemetry_v8(strike)
    assert tel["attack_ms"] <= 12.0, f"Strike attack too slow: {tel}"
    assert tel["hi_450hz_peak_db"] >= -10.0, f"Strike >450Hz transient muffled: {tel}"
    assert (tel["mid_pct"] + tel["high_pct"]) >= 20.0, f"Strike lacks mid/high modal chisel snap: {tel}"

    split = synth_shale_split_reveal_v8()
    assert analyze_audio_telemetry_v8(split)["peak_db"] >= -3.0

    avalanche = synth_chaos_avalanche_or_eruption_v8(dur_s=3.2, anchor_impact_s=0.9)
    av_tel = analyze_audio_telemetry_v8(avalanche)
    assert av_tel["sub_pct"] + av_tel["low_pct"] >= 35.0
    assert av_tel["lowmid_pct"] + av_tel["mid_pct"] >= 10.0  # Real boulder clatter, not muffled sub-only!

    # Build a 10.0s master mix with 3 VO phrases separated by 0.85s pauses + a 0.35s Villeneuve vacuum!
    dur_s = 10.0
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR
    vo_bus = np.zeros((n, 2), dtype=np.float32)
    line_timings = [
        {"id": "L01", "t0": 0.30, "t1": 2.10},
        {"id": "L02", "t0": 3.05, "t1": 5.10},  # 0.95s gap between L01 and L02!
        {"id": "L03", "t0": 6.80, "t1": 9.20},  # vacuum at 6.15..6.55 before L03!
    ]
    for ln in line_timings:
        i0, i1 = int(ln["t0"] * SR), int(ln["t1"] * SR)
        tl = t[: i1 - i0]
        # Synthetic warm voiced harmonic phrase
        v = (0.22 * np.sin(2 * np.pi * 145 * tl) + 0.14 * np.sin(2 * np.pi * 290 * tl) + 0.08 * np.sin(2 * np.pi * 580 * tl))
        vo_bus[i0:i1, 0] = v.astype(np.float32)
        vo_bus[i0:i1, 1] = v.astype(np.float32)

    world_bed = synth_underwater_hydrophone_bed_v8(dur_s=dur_s)
    score_bus = np.column_stack([
        0.16 * np.sin(2 * np.pi * 110.0 * t),
        0.16 * np.sin(2 * np.pi * 165.0 * t),
    ]).astype(np.float32)
    foley_bus = np.zeros((n, 2), dtype=np.float32)
    place_clip(foley_bus, strike, 2.45, gain=0.85)
    impact_bus = np.zeros((n, 2), dtype=np.float32)
    place_clip(impact_bus, avalanche, 3.20, gain=0.65)

    out_wav = str(tmp_path / "v8_master_test.wav")
    stats = build_and_verify_chaos_eargasm_v8(
        vo_bus=vo_bus,
        score_bus=score_bus,
        world_bed_bus=world_bed,
        foley_bus=foley_bus,
        impact_bus=impact_bus,
        line_timings=line_timings,
        vacuum_window_s=(6.15, 6.55),
        out_wav=out_wav,
    )
    assert -14.8 <= stats["output_i"] <= -13.6
    assert stats["stationary_hiss_floor_db"] <= -45.0
    assert stats["vacuum_db"] <= -90.0
    assert len(stats["inter_vo_gap_dbs"]) >= 1
    for gap_name, gap_db in stats["inter_vo_gap_dbs"]:
        assert gap_db >= -31.5, f"Gap {gap_name} dropped too quiet: {gap_db} dB"


def test_v8_viral_abt_script_retention_linter():
    """Proves textbook openings & flat fact lists fail, while punchy ABT + Roman Urdu scripts pass!"""
    bad_beats = [
        {"id": "S01", "en": "More than 518 million years ago, a catastrophic mudslide buried an ecosystem that provides a remarkable window into history.", "roman_urdu": "..."},
        {"id": "S02", "en": "Researchers collected thousands of specimens in the quarry and then cataloged approximately 100 species.", "roman_urdu": "..."},
        {"id": "S03", "en": "Many radiodonts swam in the water and ate smaller creatures.", "roman_urdu": "..."},
        {"id": "S04", "en": "This discovery sheds new light on early marine evolution.", "roman_urdu": ""},
    ]
    ok_bad, errs_bad, _ = lint_viral_script_v8(bad_beats)
    assert not ok_bad
    joined = " | ".join(errs_bad)
    assert "TEXTBOOK_COLD_OPEN" in joined
    assert "HOOK_TOO_LONG" in joined
    assert "DRY_CLICHE" in joined
    assert "Missing easy Roman Urdu" in joined

    good_beats = [
        {
            "id": "S01",
            "en": "Brains are supposed to rot in hours—never turn to solid stone.",
            "roman_urdu": "Dimagh toh chand ghanton mein gal jata hai—wo kabhi pathar nahi banta.",
        },
        {
            "id": "S02",
            "en": "Yet inside this black slab, an ancient predator's nerves are still wired intact.",
            "roman_urdu": "Magar is kaale pathar ke andar ek qadeem shikari ki nasein aaj bhi juri hui hain.",
        },
        {
            "id": "S03",
            "en": "A sudden canyon collapse sealed the sea floor before oxygen could touch a single cell.",
            "roman_urdu": "Achanak pahari dhalan girne se samandar ki teh oxygen pahunchne se pehle hi seal ho gayi.",
        },
        {
            "id": "S04",
            "en": "So every strike of the chisel now wakes up an ocean the planet was meant to forget.",
            "roman_urdu": "Isi liye chheni ki har chot aaj us samandar ko jaga rahi hai jise duniya bhool chuki thi.",
        },
    ]
    ok_good, errs_good, metrics = lint_viral_script_v8(good_beats)
    assert ok_good, f"Expected viral ABT script to pass, got: {errs_good}"
    assert metrics["abt_pivot_count"] >= 2
    preview = format_bilingual_script_preview_v8(good_beats)
    assert "Dimagh toh chand ghanton mein" in preview
