#!/usr/bin/env python3
"""
Gate 7 Forensic Pytest Suite — `extinct-yukon-wolf-pup-v8` (V8.0 Autonomous `.glb` + `240 Hz` Physics + Eargasm V7)
Verifies all 8 binary glTF 2.0 `.glb` assets, `cannon-es` 240 Hz physics bake, Gate 0.5 `director_linter.py`,
`1.000x` `voice-00` provenance, streaming O(1)-RAM `verify_imax_mp4`, 4x4 Decoded-MP4 Proof Contact Sheet,
and `< 126.0 MiB` non-`.git` workspace footprint.
"""
import json
import os
import struct
import subprocess
import sys

sys.path.insert(0, "/tmp/py")
ROOT = "/home/user/Top1"
sys.path.insert(0, os.path.join(ROOT, "tools/monarch-v6-imax-sdk/python"))
sys.path.insert(0, os.path.join(ROOT, "tools/director-producer-os/validators"))

import numpy as np
from PIL import Image, ImageDraw
from forensic_qa_sdk import find_ffmpeg, verify_imax_mp4

PROJ = f"{ROOT}/projects/extinct-yukon-wolf-pup-v8"
EXP = f"{ROOT}/exports/extinct-yukon-wolf-pup-v8"
MP4_PATH = f"{EXP}/Zhur-57000-Year-Wolf-Pup-V8.mp4"
COVER_PATH = f"{EXP}/Cover-Zhur-Wolf-Pup-V8.png"
SRT_PATH = f"{EXP}/Zhur-57000-Year-Wolf-Pup-V8.srt"
VTT_PATH = f"{EXP}/Zhur-57000-Year-Wolf-Pup-V8.vtt"
PROOF_PATH = f"{EXP}/Decoded-MP4-Proof-Sheet-Zhur-V8.jpg"

EXPECTED_GLBS = [
    "zhur_mummified_pup_sdf.glb",
    "zhur_muzzle_macro_sdf.glb",
    "klondike_hydraulic_monitor.glb",
    "permafrost_cliff_and_den.glb",
    "living_wolf_pup_sdf.glb",
    "keratin_hair_isotope_rig.glb",
    "chinook_salmon_and_bison_foil.glb",
    "klondike_river_and_modern_wolf.glb",
]


def test_01_all_eight_binary_glb_assets_valid():
    total_verts = 0
    for name in EXPECTED_GLBS:
        p = os.path.join(PROJ, "assets_glb", name)
        assert os.path.isfile(p), f"Missing .glb asset: {p}"
        with open(p, "rb") as f:
            magic, version, length = struct.unpack("<III", f.read(12))
            assert magic == 0x46546C67 and version == 2
            assert length == os.path.getsize(p)
            j_len, j_type = struct.unpack("<II", f.read(8))
            assert j_type == 0x4E4F534A
            gltf = json.loads(f.read(j_len).decode("utf-8"))
        assert len(gltf["meshes"]) >= 1
        for m in gltf["meshes"]:
            attrs = m["primitives"][0]["attributes"]
            for req in ("POSITION", "NORMAL", "TEXCOORD_0", "COLOR_0"):
                assert req in attrs, f"{name} missing {req}"
            total_verts += gltf["accessors"][attrs["POSITION"]]["count"]
    assert total_verts >= 200_000, f"Expected >= 200k sculpted vertices across 8 .glb assets, got {total_verts}"


def test_02_240hz_cannon_es_physics_bake_valid():
    meta_p = os.path.join(PROJ, "assets_glb", "physics_bake_v8.json")
    bin_p = os.path.join(PROJ, "assets_glb", "physics_bake_v8.bin")
    assert os.path.isfile(meta_p) and os.path.isfile(bin_p)
    with open(meta_p, "r", encoding="utf-8") as f:
        meta = json.load(f)
    assert meta["engine"] == "cannon-es-240Hz"
    assert meta["fps"] * meta["substepsPerFrame"] == 240
    assert meta["gravity_mps2"] == -9.81
    floats = np.fromfile(bin_p, dtype=np.float32)
    assert len(floats) == meta["totalFloats"]
    assert np.all(np.isfinite(floats))
    for sys_key in ("s02HydraulicThaw", "s05DenCollapse", "s08SalmonRiver", "s11IceCladeCleave"):
        assert len(meta[sys_key]["collisions"]) >= 4, f"Missing physical collisions in {sys_key}"


def test_03_director_linter_zero_errors_zero_warnings():
    res = subprocess.run(
        ["python3", "tools/director-producer-os/validators/director_linter.py", f"{PROJ}/director-plan.json"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    assert res.returncode == 0, res.stdout + res.stderr
    assert "PASSED: 0 errors, 0 warning(s)" in res.stdout


def test_04_voice_lock_and_eargasm_telemetry():
    with open(f"{PROJ}/voice-lock-zhur-wolf-v8.json", "r", encoding="utf-8") as f:
        lk = json.load(f)
    assert lk["voice_id"] == "voice-00"
    assert lk["time_stretch_applied"] is False
    assert len(lk["lines"]) == 13
    inter_gaps = [round(lk["lines"][i + 1]["t0"] - lk["lines"][i]["t1"], 4) for i in range(len(lk["lines"]) - 1)]
    assert max(inter_gaps) <= 0.30, f"Dead VO gap detected: {max(inter_gaps)}s in {inter_gaps}"
    qa = lk["audio_qa"]
    assert qa["vo_line_spread_db"] <= 1.0
    assert qa["stationary_hiss_floor_db"] <= -55.0
    assert qa["vacuum_db"] <= -60.0


def test_05_decoded_mp4_forensic_qa_and_proof_sheet():
    if not os.path.isfile(MP4_PATH):
        import pytest
        pytest.skip(f"Gitignored local export not present in clean checkout ({MP4_PATH}); verified on render & archived to Drive.")
    assert os.path.isfile(COVER_PATH), f"Missing cover PNG: {COVER_PATH}"
    assert os.path.isfile(SRT_PATH) and os.path.isfile(VTT_PATH), "Missing .srt/.vtt subtitles"

    with open(f"{PROJ}/voice-lock-zhur-wolf-v8.json", "r", encoding="utf-8") as f:
        lk = json.load(f)

    shot_cuts = {int(s["f0"]) for s in lk["shots"] if int(s["f0"]) > 0}
    metrics = verify_imax_mp4(
        mp4_path=MP4_PATH,
        expected_frames=int(lk["total_frames"]),
        shot_cuts=shot_cuts,
        check_seamless_loop=True,
        max_loop_mae=2.5,
        vacuum_window_s=tuple(lk["vacuum_qa_window"]),
        line_windows=lk["lines"],
        max_line_spread_db=3.5,
        max_hiss_floor_db=-55.0,
    )
    print("\n[ZHUR WOLF PUP V8.0 FORENSIC METRICS]", json.dumps(metrics, indent=2))
    assert -14.8 <= metrics["lufs"] <= -13.6, f"Post-AAC LUFS out of target: {metrics['lufs']}"
    assert metrics["true_peak_dbfs"] <= -1.0, f"Post-AAC True Peak > -1.0 dBTP: {metrics['true_peak_dbfs']}"

    # Extract 4x4 Decoded-MP4 Proof Contact Sheet directly from the final H.264 bitstream!
    ffmpeg = find_ffmpeg()
    shots = lk["shots"]
    sample_frames = sorted({
        16,
        min(shots[0]["f1"] - 10, 92),
        shots[1]["f0"] + 25,
        shots[1]["f1"] - 18,
        shots[2]["f0"] + 15,
        shots[2]["f1"] - 10,
        shots[3]["f0"] + 16,
        shots[4]["f0"] + 10,
        shots[4]["f0"] + 60,
        shots[5]["f0"] + 22,
        shots[6]["f0"] + 45,
        shots[7]["f0"] + 24,
        shots[8]["f0"] + 35,
        shots[9]["f0"] + 30,
        shots[10]["f0"] + 35,
        shots[11]["f0"] + 35,
    })
    while len(sample_frames) < 16:
        sample_frames.append(int(lk["total_frames"]) - 20 - len(sample_frames))
    sample_frames = sample_frames[:16]

    select_expr = "+".join(f"eq(n\\,{f})" for f in sample_frames)
    tmp_dir = "/tmp/zhur_wolf_v8/decoded_proof_v8"
    os.makedirs(tmp_dir, exist_ok=True)
    subprocess.run(
        [
            ffmpeg, "-y", "-v", "error", "-i", MP4_PATH,
            "-vf", f"select='{select_expr}',scale=270:480",
            "-fps_mode", "passthrough", os.path.join(tmp_dir, "f_%02d.png"),
        ],
        check=True,
    )

    cols, rows, tw, th = 4, 4, 270, 480
    sheet = Image.new("RGB", (cols * tw, rows * th), (10, 18, 28))
    draw = ImageDraw.Draw(sheet)
    for idx, fnum in enumerate(sample_frames):
        im = Image.open(os.path.join(tmp_dir, f"f_{idx + 1:02d}.png")).convert("RGB")
        cx, cy = (idx % cols) * tw, (idx // cols) * th
        sheet.paste(im, (cx, cy))
        draw.rectangle([cx + 6, cy + 6, cx + 196, cy + 28], fill=(9, 18, 28))
        draw.text((cx + 12, cy + 10), f"V8 GLB f={fnum} ({fnum/30.0:.2f}s)", fill=(220, 234, 242))

    sheet.save(PROOF_PATH, quality=92)
    assert os.path.isfile(PROOF_PATH)


def test_06_workspace_non_git_footprint_under_126mb():
    total_bytes = 0
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d != ".git"]
        for fn in filenames:
            fp = os.path.join(dirpath, fn)
            if os.path.isfile(fp):
                total_bytes += os.path.getsize(fp)
    total_mib = total_bytes / (1024 * 1024)
    print(f"[WORKSPACE FOOTPRINT] {total_mib:.2f} MiB / 126.00 MiB cap")
    assert total_mib < 126.0, f"Workspace exceeded 126 MiB cap: {total_mib:.2f} MiB"
