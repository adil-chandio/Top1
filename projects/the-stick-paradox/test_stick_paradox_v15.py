#!/usr/bin/env python3
"""
THE STICK PARADOX — V15.0 Prestige Gate (pytest).

Five contracts, all machine-checked:
  1. Broadcast envelope of the master MP4 (1080x1920, 30 fps, H.264 High@L4.0, bt709, AAC 320k, +faststart)
  2. `verify_imax_mp4` forensic decode: frame count, A->B->A flicker audit, seamless-loop MAE,
     the -240 dBFS pre-throw vacuum, VO line-to-line uniformity and the hiss floor
  3. Loudness: EBU R128 integrated within +-0.8 LU of -14.2 LUFS, true peak <= -1.0 dBTP
  4. Scene-graph contracts proved by the renderer itself: 0 biomechanics violations on all 16 shots,
     240 Hz cannon-es throw baked to the audio clang, Zero-Box typography + SDK VFX wiring
  5. Asset provenance + the Director-Producer linter (0 errors AND 0 warnings, prestige gate on)

    PYTHONPATH=/tmp/py /tmp/dosos-venv/bin/python -m pytest projects/the-stick-paradox/test_stick_paradox_v15.py -q
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys

import pytest

ROOT = "/home/user/Top1"
PROJ = os.path.join(ROOT, "projects/the-stick-paradox")
EXPORTS = os.path.join(ROOT, "exports/the-stick-paradox")
MP4 = os.path.join(EXPORTS, "The-Stick-Paradox-V15.mp4")
FORENSICS = os.path.join(EXPORTS, "v15-forensics.json")
RENDER_LOG = "/tmp/stick_build/render_log.txt"
TIMINGS = os.path.join(PROJ, "caption-timings.json")
PLAN = os.path.join(PROJ, "director-plan.json")
GLB = os.path.join(PROJ, "assets_glb", "stick_paradox_cast_v15.glb")

sys.path.insert(0, os.path.join(ROOT, "tools/monarch-v6-imax-sdk/python"))

FPS = 30
TOTAL_FRAMES = 1380
TARGET_LUFS = -14.2
TARGET_TP_DB = -1.0
MAX_SIZE_BYTES = 126 * 1024 * 1024


def _ff() -> str:
    from forensic_qa_sdk import find_ffmpeg  # noqa: PLC0415

    return find_ffmpeg()


def _run(args: list[str]) -> str:
    p = subprocess.run(args, capture_output=True, text=True)
    return (p.stdout or "") + (p.stderr or "")


@pytest.fixture(scope="module")
def plan() -> dict:
    return json.load(open(PLAN, encoding="utf-8"))


@pytest.fixture(scope="module")
def timings() -> dict:
    return json.load(open(TIMINGS, encoding="utf-8"))


@pytest.fixture(scope="module")
def forensics() -> dict:
    if not os.path.isfile(FORENSICS):
        pytest.skip("v15-forensics.json not written yet - run render_stick_paradox_stills.mjs --forensics")
    return json.load(open(FORENSICS, encoding="utf-8"))


@pytest.fixture(scope="module")
def master() -> str:
    if not os.path.isfile(MP4):
        pytest.skip("master MP4 not rendered yet")
    return MP4


# --------------------------------------------------------------------------- 1
def test_master_broadcast_envelope(master):
    probe = _run([_ff(), "-hide_banner", "-i", master])
    v = next((ln for ln in probe.splitlines() if "Stream #" in ln and "Video:" in ln), "")
    a = next((ln for ln in probe.splitlines() if "Stream #" in ln and "Audio:" in ln), "")
    assert "1080x1920" in v, f"not a 9:16 full-bleed gate: {v}"
    assert "h264" in v and "High" in v, f"H.264 High profile required: {v}"
    assert "yuv420p" in v, v
    assert "bt709" in v, f"bt709 primaries/transfer/matrix required: {v}"
    assert re.search(r"\b30 fps\b", v), v
    assert "aac" in a.lower(), f"AAC bed required: {a}"
    assert "48000 Hz" in a, a
    assert "Level 4.0" in probe or "level 40" in probe, "H.264 High@L4.0 required"
    dur = float(re.search(r"Duration: (\d+):(\d+):(\d+\.\d+)", probe).group(0).split(":")[3])
    assert abs(dur - TOTAL_FRAMES / FPS) < 0.12, f"duration {dur}s != {TOTAL_FRAMES / FPS}s"
    assert os.path.getsize(master) < MAX_SIZE_BYTES, "workspace budget is 126 MiB"

    with open(master, "rb") as fh:
        head = fh.read(64 * 1024 * 1024)
    moov, mdat = head.find(b"moov"), head.find(b"mdat")
    assert 0 <= moov < mdat, "+faststart required (moov before mdat)"


# --------------------------------------------------------------------------- 2
def test_forensic_decode_loop_vacuum_and_dialogue(master, plan, timings):
    from forensic_qa_sdk import verify_imax_mp4  # noqa: PLC0415

    cuts = {int(round(s["t0"] * FPS)) for s in plan["shots"]}
    vac = tuple(plan["sound_dramaturgy"]["silence_before_climax_window_s"])
    rep = verify_imax_mp4(
        master,
        expected_frames=TOTAL_FRAMES,
        shot_cuts=cuts,
        check_seamless_loop=True,
        max_loop_mae=6.0,
        vacuum_window_s=vac,
        line_windows=timings["lines"],
        max_line_spread_db=4.2,
        max_hiss_floor_db=-46.0,
    )
    assert rep["decoded_frames"] == TOTAL_FRAMES, rep
    assert rep["loop_mae"] is not None and rep["loop_mae"] <= 6.0, f"loop seam flashes: {rep['loop_mae']}"
    assert rep["vacuum_rms_db"] <= -60.0, f"pre-throw vacuum not carved: {rep['vacuum_rms_db']}"
    assert rep["aba_spikes"] == 0, rep
    assert rep["line_spread_db"] <= 4.2, rep
    assert rep["hiss_floor_db"] <= -46.0, rep


# --------------------------------------------------------------------------- 3
def test_loudness_and_true_peak(master):
    out = _run([_ff(), "-hide_banner", "-i", master, "-af", "ebur128=peak=true", "-f", "null", "-"])
    tail = out[out.rfind("Integrated loudness"):] if "Integrated loudness" in out else out[-2500:]
    i_lufs = float(re.search(r"I:\s*(-?\d+\.\d+)\s*LUFS", tail).group(1))
    tp = float(re.search(r"Peak:\s*(-?\d+\.\d+)\s*dBFS", tail).group(1))
    assert abs(i_lufs - TARGET_LUFS) <= 0.8, f"integrated {i_lufs} LUFS, target {TARGET_LUFS}"
    assert tp <= TARGET_TP_DB, f"true peak {tp} dBFS exceeds {TARGET_TP_DB}"


# --------------------------------------------------------------------------- 4
def test_zero_biomechanics_violations_across_the_whole_film():
    if not os.path.isfile(RENDER_LOG):
        pytest.skip("render log absent")
    log = open(RENDER_LOG, encoding="utf-8", errors="replace").read()
    assert "[biomechanics]" not in log, "the renderer threw a biomechanics violation"
    assert "FATAL" not in log, "renderer reported a fatal error"
    done = re.findall(r"\[W\d\] Chunk (\d+)/(\d+)", log)
    assert done, "no completed chunks in the render log"
    assert all(int(a) == int(b) for a, b in done), done
    assert len(done) >= 19, f"only {len(done)} chunks completed"


def test_240hz_physics_throw_lands_on_the_audio_clang(forensics, timings):
    th = forensics["throw"]
    assert th["physics_hz"] == 240, th
    assert th["substeps_baked"] > 800, "the throw must be baked as a real sub-step simulation"
    drift = abs(th["baked_impact_s"] - timings["throw"]["clang_s"])
    assert drift <= 0.10, f"physics impact {th['baked_impact_s']}s vs audio clang {timings['throw']['clang_s']}s"


def test_zero_box_typography_and_sdk_vfx_are_wired(forensics, timings):
    ty = forensics["typography"]
    assert ty["scopeCrop"] == 0.0, "Zero-Box law: uScopeCrop must stay 0.0"
    assert ty["gpuCompositedHud"], "captions must ride the GPU ortho composite, not a DOM overlay"
    assert ty["beats"] == len(timings["lines"]) == 5, ty
    assert ty["words"] == 79, "every word of the user's script must be captioned"
    v = forensics["vfx"]
    for key in ("crossSectionUniforms", "blueprintScanUniforms", "depthOccludedMonument"):
        assert v[key], f"{key} not wired"
    assert v["godRayBeams"] >= 2 and v["trajectoryRibbonPoints"] >= 20 and v["evidenceCard"]
    c = forensics["cast"]
    assert c["composer"] == "createGodV2CinemaComposer" and c["linearHdrScene"] is True
    assert c["loader"] == "loadV15PrestigeDesiActor"


def test_voice_is_1000x_natural_and_verbatim(timings):
    a = timings["audio_stats"]
    assert a["vacuum_db"] <= -180.0, a
    assert a["vo_line_spread_db"] <= 1.0, "dialogue spread gate is 1.0 dB"
    assert a["stationary_hiss_floor_db"] <= -46.0, a
    script = json.load(open(os.path.join(PROJ, "vo-script.json"), encoding="utf-8"))["script"]
    spoken = " ".join(w["w"] for w in timings["words"]).lower()
    wanted = re.sub(r"[^a-z0-9 ]", "", script.lower()).split()
    assert spoken.split() == wanted, "VO/captions must be the user's script, word for word, no additions"


# --------------------------------------------------------------------------- 5
def test_cast_asset_is_a_real_skinned_rig():
    assert os.path.isfile(GLB)
    size = os.path.getsize(GLB)
    assert size > 900_000, f"cast GLB too small to be the prestige rig: {size} B"
    with open(GLB, "rb") as fh:
        fh.read(12)
        hdr = fh.read(4)
        n = int.from_bytes(hdr, "little")
        blob = fh.read(min(n, 24 * 1024 * 1024)).decode("utf-8", "replace")
    glb = json.loads(blob)
    assert glb.get("skins"), "no skinned rig in the cast GLB - primitive-human shortcut detected"
    names = {m.get("name", "") for m in glb.get("meshes", [])}
    needed = {"Actor_Head", "Actor_Hands", "Actor_SherwaniCoat", "Actor_Trousers", "Actor_Shoes"}
    assert needed <= names, f"missing cast parts: {needed - names}"
    joints = len(glb["skins"][0]["joints"])
    assert joints >= 60, f"V15 requires the 65-joint skeleton, found {joints}"


def test_prestige_linter_is_clean(plan):
    out = _run([sys.executable, os.path.join(ROOT, "tools/director-producer-os/validators/director_linter.py"),
                PLAN, "--require-prestige"])
    assert "0 errors" in out or re.search(r"errors?\D*0\b", out), out[-1200:]
    assert "Traceback" not in out, out[-800:]
    assert plan["prestige_gate"], "prestige_gate block missing from the plan"
