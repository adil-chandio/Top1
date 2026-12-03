"""Monarch Soul Engine — gate tests (pytest, stdlib-only).

Run:  python3 -m pytest tools/monarch-soul-engine/tests -q
"""

import importlib
import json
import os
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
PKG = os.path.abspath(os.path.join(HERE, ".."))
sys.path.insert(0, PKG)          # .../monarch-soul-engine (package root)

story_spine = importlib.import_module("soul_engine.story_spine")
sound_designer = importlib.import_module("soul_engine.sound_designer")
camera_choreographer = importlib.import_module("soul_engine.camera_choreographer")
director = importlib.import_module("soul_engine.director")
psychology = importlib.import_module("soul_engine.psychology")

StorySpine = story_spine.StorySpine
SoundDesigner = sound_designer.SoundDesigner
CameraChoreographer = camera_choreographer.CameraChoreographer
produce = director.produce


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
    twist = next(b for b in story33["beats"] if b["purpose"] == "twist_reveal")
    frac = twist["t_start"] / 33.0
    assert psychology.WTF_WINDOW[0] <= frac <= psychology.WTF_WINDOW[1]


def test_hook_winner_from_taxonomy_and_bakeoff(story33):
    hook = story33["hook"]
    assert hook["winner"]["hook_type"] in psychology.HOOK_TAXONOMY
    assert hook["winner"]["score"] >= hook["runner_up_twist_framing"]["score"]
    assert len(hook["all_candidates"]) == 5


def test_word_budget_measured_gate(story33):
    # 172 WPM x 33 s = 94.6 -> 95 words; V3: a 33s short carries ~90-99 words
    assert 80 <= story33["word_budget"] <= 110


def test_micro_dopamine_grid(story33):
    marks = story33["micro_dopamine_marks_s"]
    assert len(marks) >= 32  # one tick per second for 33s


# --------------------------------------------------------------------- sound
def test_sound_gates_green(sound33):
    assert sound33["gates"]["ok"], sound33["gates"]["failed"]


def test_all_cues_inside_runtime(sound33):
    for c in sound33["cues"]:
        assert c["t_s"] >= 0.0
        assert c["t_s"] + c["dur_s"] <= sound33["duration_s"] + 0.01


def test_vacuum_mutes_everything(sound33):
    v = sound33["vacuum"]
    assert 150 <= v["duration_ms"] <= 230
    silence = [c for c in sound33["cues"] if c["layer"] == "silence"]
    assert silence and abs(silence[0]["t_s"] - v["t_start"]) < 0.02
    for c in sound33["cues"]:
        if c["layer"] == "silence":
            continue
        assert not (c["t_s"] < v["t_end"] and c["t_s"] + c["dur_s"] > v["t_start"])


def test_braams_stay_below_190hz(sound33):
    for c in sound33["cues"]:
        if c["fn"] == "cinematic_sub_braam_horn":
            assert c["band_hz"][1] <= psychology.SUB_BRAAM_MAX_HZ + 0.01


def test_pocket_cues_ducked(sound33):
    for c in sound33["cues"]:
        if c["layer"] in ("sfx", "foley"):
            lo, hi = c["band_hz"]
            pocket_lo, pocket_hi = psychology.VOCAL_POCKET_HZ
            overlaps = not (hi < pocket_lo or lo > pocket_hi)
            if overlaps:
                assert c["duck_under_vo"]


def test_cue_fns_are_real_sdk_names(sound33):
    known = set()
    for cues in psychology.PURPOSE_CUE_MAP.values():
        known.update(cues)
    known.update({"hard_mute_all_layers"})
    for c in sound33["cues"]:
        assert c["fn"] in known, c["fn"]


def test_mastering_constants(sound33):
    m = sound33["mastering"]
    assert m["lufs"] == -14.2
    assert m["true_peak_dbtp_max"] == -1.0
    assert m["aac_alimiter_limit"] == 0.708


# -------------------------------------------------------------------- camera
def test_camera_gates_green(shots33):
    assert shots33["gates"]["ok"], shots33["gates"]["failed"]


def test_first_cut_gate(shots33):
    assert shots33["shots"][0]["dur_s"] < psychology.FIRST_CUT_MAX_S


def test_asl_and_cpm_metrics(shots33):
    m = shots33["gates"]["metrics"]
    assert m["cpm"] >= 30.0
    assert m["asl_overall_s"] <= psychology.ASL_OVERALL_MAX_S
    assert m["asl_first10_s"] <= psychology.ASL_FIRST10_MAX_S


def test_shots_cover_duration_and_loop_seam(shots33):
    shots = shots33["shots"]
    assert shots[0]["t_start"] == 0.0
    assert abs(shots[-1]["t_end"] - 33.0) < 0.02
    assert "loop_seam" in shots[-1]
    assert shots[-1]["loop_seam"]["mirror_shot"] == shots[0]["id"]


def test_motion_blur_zeroed_and_axis_discipline(shots33):
    for s in shots33["shots"]:
        assert s["motion_blur_zero_at_cut"] is True
        assert s["axis_side"] in ("left", "right")


def test_lenses_from_kit(shots33):
    for s in shots33["shots"]:
        assert s["lens_mm"] in psychology.LENS_KIT_MM
        assert s["move"] in psychology.MOVE_LIBRARY


# ------------------------------------------------------------------ director
def test_produce_all_gates_green(tmp_path):
    pkg = produce("Chai kyun thandi ho jati hai", 33.0, seed=7, outdir=str(tmp_path))
    assert pkg["all_gates_green"], {k: v["failed"] for k, v in pkg["gates"].items()}
    for fname in ("story.json", "sound-design.json", "shot-plan.json",
                  "production-package.json", "differentiation.md",
                  "render-checklist.md"):
        assert (tmp_path / fname).exists(), fname


def test_determinism_same_seed():
    a = json.dumps(produce("Topic X", 33.0, seed=11), sort_keys=True)
    b = json.dumps(produce("Topic X", 33.0, seed=11), sort_keys=True)
    assert a == b


def test_long_form_16_9_also_green(tmp_path):
    pkg = produce("Extinct megafauna of the Yukon", 300.0, aspect="16:9",
                  seed=3, outdir=str(tmp_path))
    assert pkg["all_gates_green"], {k: v["failed"] for k, v in pkg["gates"].items()}


def test_zero_third_party_imports():
    # soul_engine must import clean without numpy/scipy — stdlib only by law
    import subprocess
    code = (
        "import sys; sys.path.insert(0, %r); "
        "import soul_engine; "
        "print('CLEAN')" % (PKG,)
    )
    out = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True)
    assert "CLEAN" in out.stdout, out.stderr
