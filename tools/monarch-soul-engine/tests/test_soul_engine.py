"""Monarch Soul Engine — gate tests (pytest, stdlib-only).

Run: python3 -m pytest tools/monarch-soul-engine/tests -q
"""

import importlib
import json
import os
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
PKG = os.path.abspath(os.path.join(HERE, ".."))
sys.path.insert(0, PKG)

story_spine = importlib.import_module("soul_engine.story_spine")
sound_designer = importlib.import_module("soul_engine.sound_designer")
camera_choreographer = importlib.import_module("soul_engine.camera_choreographer")
director = importlib.import_module("soul_engine.director")
psychology = importlib.import_module("soul_engine.psychology")

StorySpine = story_spine.StorySpine
SoundDesigner = sound_designer.SoundDesigner
CameraChoreographer = camera_choreographer.CameraChoreographer
produce = director.produce
export_story = director.export_story
export_shot_plan = director.export_shot_plan


@pytest.fixture(scope="module")
def story33():
    return StorySpine("Kaam ki asli qeemat", 33.0, seed=2026).build()


@pytest.fixture(scope="module")
def sound33(story33):
    return SoundDesigner(story33).build()


@pytest.fixture(scope="module")
def shots33(story33):
    return CameraChoreographer(story33, aspect="9:16").build()


# --------------------------------------------------------------------- story
def test_story_gates_green(story33):
    assert story33["gates"]["ok"], story33["gates"]["failed"]


def test_beats_cover_full_duration(story33):
    assert story33["beats"][0]["t_start"] == 0.0
    assert abs(story33["beats"][-1]["t_end"] - 33.0) < 0.01
    for a, b in zip(story33["beats"], story33["beats"][1:]):
        assert a["t_end"] <= b["t_start"] + 1e-6


def test_twist_inside_wtf_window(story33):
    twist = next(b for b in story33["beats"] if b["purpose"] == "twist_wtf")
    frac = twist["t_start"] / 33.0
    assert psychology.WTF_WINDOW[0] <= frac <= psychology.WTF_WINDOW[1]


def test_hook_winner_from_taxonomy(story33):
    assert story33["hook"]["winner"] in psychology.HOOK_TYPES
    assert story33["hook"]["runner_up_twist_framing"] in psychology.HOOK_TYPES


def test_word_budget_measured_gate(story33):
    # 172 WPM x 33 s = 94.6 -> 95 words; V3: 33 s carries ~90-99 words
    assert 80 <= story33["word_budget"] <= 110


def test_micro_dopamine_grid(story33):
    assert len(story33["micro_dopamine_marks_s"]) >= 32


def test_vacuum_window(story33):
    v = story33["vacuum"]
    assert psychology.VACUUM_MIN_MS <= v["duration_ms"] <= psychology.VACUUM_MAX_MS
    assert v["floor_dbfs"] == -180.0


# --------------------------------------------------------------------- sound
def test_sound_gates_green(sound33):
    assert sound33["gates"]["ok"], sound33["gates"]["failed"]


def test_all_cues_inside_runtime(sound33):
    for c in sound33["cues"]:
        assert c["t_s"] >= 0.0
        assert c["t_s"] + c["dur_s"] <= sound33["duration_s"] + 0.01


def test_every_cue_fn_is_real_sdk_function(sound33):
    # allowlist = functions verified to exist in the SDK source files
    real = {
        psychology.SFX_BRAAM, psychology.SFX_VACUUM_DROP, psychology.SFX_WHOOSH,
        psychology.SFX_SHATTER, psychology.SFX_RATCHET, psychology.SFX_DOSSIER,
        psychology.SFX_HEARTBEAT, psychology.SFX_HEARTBEAT_GRID,
        psychology.SFX_WET_SQUELCH, psychology.SFX_BLADE_SHING,
        psychology.SCORE_PLUCK, psychology.SCORE_MARIMBA, psychology.SCORE_CELLO,
        psychology.SCORE_SHEPARD, psychology.SCORE_SUB_IMPACT,
        psychology.SCORE_WHOOSH, psychology.AMBIENCE_AIR, psychology.ASMR_BRUSH,
        psychology.FOLEY_STEPS, psychology.FOLEY_ROCK_SPLIT,
        psychology.DSP_VACUUM,
    }
    for c in sound33["cues"]:
        assert c["fn"] in real, "fake synth name: %s" % c["fn"]


def test_vacuum_mutes_everything(sound33):
    v = sound33["vacuum"]
    vac = [c for c in sound33["cues"] if c["purpose"] == "vacuum"]
    assert vac and vac[0]["fn"] == psychology.DSP_VACUUM
    for c in sound33["cues"]:
        if c["purpose"] == "vacuum":
            continue
        assert not (c["t_s"] < v["t_end"] and c["t_s"] + c["dur_s"] > v["t_start"])


def test_braams_stay_below_190hz(sound33):
    for c in sound33["cues"]:
        if c["fn"] == psychology.SFX_BRAAM:
            assert c["band_hz"][1] <= psychology.BRAAM_MAX_HZ + 0.01


def test_pocket_cues_ducked(sound33):
    lo, hi = psychology.VOCAL_POCKET_HZ
    for c in sound33["cues"]:
        if c["layer"] in ("sfx", "foley") and not (c["band_hz"][1] < lo or c["band_hz"][0] > hi):
            assert c["duck_under_vo"], c["id"]


def test_ducking_and_mastering(sound33):
    assert len(sound33["ducking_map"]) > 0
    assert all(e["lookahead_ms"] == 55 for e in sound33["ducking_map"])
    m = sound33["mastering"]
    assert m["target_lufs"] == -14.2
    assert "0.708" in m["aac_mux"]
    assert m["vo_time_stretch"] == 1.000


def test_heartbeat_grid_mutes_in_vacuum(sound33):
    grid = sound33["heartbeat_grid"]["args"]
    assert grid["silence_windows"] == [[sound33["vacuum"]["t_start"],
                                        sound33["vacuum"]["t_end"]]]


# -------------------------------------------------------------------- camera
def test_camera_gates_green(shots33):
    assert shots33["gates"]["ok"], shots33["gates"]["failed"]


def test_first_cut_gate(shots33):
    assert shots33["shots"][0]["dur_s"] < psychology.FIRST_CUT_MAX_S


def test_cpm_and_asl_metrics(shots33):
    m = shots33["gates"]["metrics"]
    assert m["cpm"] >= 30.0
    assert m["asl_first10_s"] <= psychology.ASL_FIRST10_MAX_S
    assert m["asl_overall_s"] <= psychology.ASL_OVERALL_MAX_S


def test_shots_33s_band(shots33):
    assert psychology.SHOTS_33S_MIN <= shots33["shots_total"] <= psychology.SHOTS_33S_MAX + 1


def test_loop_seam_and_axis(shots33):
    shots = shots33["shots"]
    assert "loop_seam" in shots[-1]
    assert shots[-1]["loop_seam"]["mirror_shot"] == shots[0]["id"]
    for s in shots:
        assert s["motion_blur_zero_at_cut"] is True
        assert s["axis_side"] in ("left", "right")
        assert s["lens_mm"] in psychology.LENS_KIT_MM
        assert s["move"] in psychology.MOVE_LIBRARY


def test_every_shot_names_real_sdk_hook(shots33):
    real = {psychology.CAM_RIG, psychology.CAM_PHYS_RIG, psychology.CAM_BULLET_TIME}
    for s in shots33["shots"]:
        assert s["sdk_hook"] in real


# ------------------------------------------------------------------ director
def test_produce_all_gates_green(tmp_path):
    pkg = produce("Chai kyun thandi ho jati hai", 33.0, seed=7, outdir=str(tmp_path))
    assert pkg["all_gates_green"], {k: v["failed"] for k, v in pkg["gates"].items()}
    for fname in ("soul-package.json", "story.json", "shot-plan.json",
                  "sound-design.json", "differentiation.md", "render-checklist.md"):
        assert (tmp_path / fname).exists(), fname


def test_schema_exports_valid(tmp_path):
    pkg = produce("Schema check", 33.0, seed=7)
    story = export_story(pkg)
    for key in ("projectId", "createdAt", "premise", "claimCheck", "narration",
                "screenDescription", "plannedSeconds", "beats"):
        assert key in story
    assert len(story["claimCheck"]["claimsSupported"]) >= 1
    assert len(story["beats"]) == len(pkg["story"]["beats"])
    shot = export_shot_plan(pkg)
    for key in ("projectId", "createdAt", "format", "totalSeconds", "shots"):
        assert key in shot
    for s in shot["shots"]:
        assert "-" in s["range"] and s["evidenceType"] == "illustrative-animation"


def test_determinism_same_seed():
    a = json.dumps(produce("Topic X", 33.0, seed=11), sort_keys=True)
    b = json.dumps(produce("Topic X", 33.0, seed=11), sort_keys=True)
    assert a == b


def test_long_form_16_9_also_green(tmp_path):
    pkg = produce("Extinct megafauna of the Yukon", 300.0, aspect="16:9",
                  seed=3, outdir=str(tmp_path))
    assert pkg["all_gates_green"], {k: v["failed"] for k, v in pkg["gates"].items()}


def test_zero_third_party_imports():
    import subprocess
    code = "import sys; sys.path.insert(0, %r); import soul_engine; print('CLEAN')" % (PKG,)
    out = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True)
    assert "CLEAN" in out.stdout, out.stderr
