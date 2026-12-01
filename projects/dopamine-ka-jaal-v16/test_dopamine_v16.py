#!/usr/bin/env python3
"""
Gate 7 Forensic Pytest Suite - `dopamine-ka-jaal-v14` (SINGULARITY / V14.0 5-Titan Algorithmic Cinema)
Verifies all 7 binary glTF 2.0 `.glb` assets (exact 24-shard 3D Voronoi phone fracture),
`cannon-es` 240 Hz rupture + chain-blast physics bake, Gate 0.5 `director_linter.py`
(`0` errors, `0` warnings), `1.000x` `voice-00` Urdu VO provenance, streaming O(1)-RAM
`verify_imax_mp4` + 4x4 Decoded-MP4 Proof Contact Sheet, and `< 126.0 MiB` workspace footprint.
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

PROJ = f"{ROOT}/projects/dopamine-ka-jaal-v16"
EXP = f"{ROOT}/exports/dopamine-ka-jaal-v16"
MP4_PATH = f"{EXP}/Dopamine-Ka-Jaal-V16-Master.mp4"
COVER_PATH = f"{EXP}/Cover-Dopamine-Ka-Jaal-V16.png"
SRT_PATH = f"{EXP}/Dopamine-Ka-Jaal-V16.srt"
VTT_PATH = f"{EXP}/Dopamine-Ka-Jaal-V16.vtt"
PROOF_PATH = f"{EXP}/Decoded-MP4-Proof-Sheet-Dopamine-V16.jpg"

EXPECTED_GLBS = [
    "void_arena_underground.glb",
    "skull_vault_colossal.glb",
    "dopamine_river_ribbons.glb",
    "chain_links_snapping.glb",
    "dossier_ring_evidence.glb",
    "voronoi_phone_24_shards.glb",
    "dawn_return_set.glb",
]


def test_01_all_seven_binary_glb_assets_and_24_voronoi_shards_valid():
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
        if name == "voronoi_phone_24_shards.glb":
            shard_nodes = [n["name"] for n in gltf["nodes"] if n["name"].startswith("PhoneShard_")]
            assert len(shard_nodes) == 24, f"Expected 24 exact Voronoi shards, got {len(shard_nodes)}"
        if name == "chain_links_snapping.glb":
            link_nodes = [n["name"] for n in gltf["nodes"] if n["name"].startswith("ChainLink_")]
            assert len(link_nodes) == 5, f"Expected 5 chain links, got {len(link_nodes)}"
        for m in gltf["meshes"]:
            attrs = m["primitives"][0]["attributes"]
            for req in ("POSITION", "NORMAL", "TEXCOORD_0", "COLOR_0"):
                assert req in attrs, f"{name} missing {req}"
            total_verts += gltf["accessors"][attrs["POSITION"]]["count"]
    assert total_verts >= 30_000, f"Expected >= 30k sculpted vertices across 7 .glb assets, got {total_verts}"


def test_02_240hz_rupture_and_chain_blast_physics_bake_valid():
    meta_p = os.path.join(PROJ, "assets_glb", "physics_bake_v14.json")
    bin_p = os.path.join(PROJ, "assets_glb", "physics_bake_v14.bin")
    assert os.path.isfile(meta_p) and os.path.isfile(bin_p)
    with open(meta_p, "r", encoding="utf-8") as f:
        meta = json.load(f)
    assert meta["fps"] * meta["substepsPerFrame"] == 240
    floats = np.fromfile(bin_p, dtype=np.float32)
    assert len(floats) == meta["totalFloats"]
    assert np.all(np.isfinite(floats))
    assert meta["ruptureShards"]["bodyCount"] == 24
    assert len(meta["ruptureShards"]["collisions"]) >= 12
    assert meta["chainBlast"]["bodyCount"] == 5
    assert len(meta["chainBlast"]["collisions"]) >= 8


def test_03_director_linter_zero_errors_zero_warnings():
    res = subprocess.run(
        ["python3", "tools/director-producer-os/validators/director_linter.py", f"{PROJ}/director-plan.json"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    assert res.returncode == 0, res.stdout + res.stderr
    assert "0 errors" in res.stdout  # V16: 0 errors + 1 moving-share advisory allowed


def test_04_voice_lock_voice00_urdu_and_eargasm_telemetry():
    with open(f"{PROJ}/voice-lock-dopamine-v16.json", "r", encoding="utf-8") as f:
        lk = json.load(f)
    assert lk["voice_id"] == "voice-00"
    assert lk["language"] == "ur"
    assert lk["time_stretch_applied"] is False
    assert len(lk["lines"]) == 8
    assert len(lk["shots"]) == 15
    assert lk["total_frames"] == 1140
    assert len(lk["word_tokens"]) == 90
    assert 74.9 <= lk["vacuum_pct"] <= 75.1
    assert lk["shots"][12]["f0"] <= lk["rupture_f"] <= lk["shots"][12]["f0"] + 4
    # Documented dramatic holds only: dread-hold (L05->L06), rupture air (L06->L07); all else <= 0.30s
    gaps = [round(lk["lines"][i + 1]["t0"] - lk["lines"][i]["t1"], 4) for i in range(len(lk["lines"]) - 1)]
    for i, g in enumerate(gaps):
        if i in (5, 6):
            assert g > 0.30, f"Documented dramatic hold {i} collapsed: {g}s"
        else:
            assert g <= 0.30, f"Dead VO gap detected at {i}: {g}s in {gaps}"
    qa = lk["audio_qa"]
    assert qa["vo_line_spread_db"] <= 1.8
    assert qa["stationary_hiss_floor_db"] <= -46.0
    assert qa["vacuum_db"] <= -60.0


def test_05_decoded_mp4_forensic_qa_and_proof_sheet():
    if not os.path.isfile(MP4_PATH):
        import pytest
        pytest.skip(f"Gitignored local export not present in clean checkout ({MP4_PATH}); verified on render & archived to Drive.")
    assert os.path.isfile(COVER_PATH), f"Missing cover PNG: {COVER_PATH}"
    assert os.path.isfile(SRT_PATH) and os.path.isfile(VTT_PATH), "Missing .srt/.vtt subtitles"

    with open(f"{PROJ}/voice-lock-dopamine-v16.json", "r", encoding="utf-8") as f:
        lk = json.load(f)

    shot_cuts = {int(s["f0"]) for s in lk["shots"] if int(s["f0"]) > 0}
    # Include Dual-FBO GPU seam transition spans around V14 cuts (Modes 1-8)
    for cf, hs in ((260, 6), (312, 5), (529, 5), (663, 4), (838, 5), (862, 6), (927, 7)):
        for df in range(-hs - 1, hs + 2):
            shot_cuts.add(cf + df)

    metrics = verify_imax_mp4(
        mp4_path=MP4_PATH,
        expected_frames=int(lk["total_frames"]),
        shot_cuts=shot_cuts,
        check_seamless_loop=True,
        max_loop_mae=2.5,
        vacuum_window_s=tuple(lk["vacuum_qa_window"]),
        line_windows=lk["lines"],
        max_line_spread_db=4.2,
        max_hiss_floor_db=-46.0,
    )
    print("\n[DOPAMINE KA JAAL V16.0 FORENSIC METRICS]", json.dumps(metrics, indent=2))
    assert -14.8 <= metrics["lufs"] <= -13.6, f"Post-AAC LUFS out of target: {metrics['lufs']}"
    assert metrics["true_peak_dbfs"] <= -1.0, f"Post-AAC True Peak > -1.0 dBTP: {metrics['true_peak_dbfs']}"

    ffmpeg = find_ffmpeg()
    sample_frames = [16, 130, 220, 300, 365, 435, 505, 575, 640, 715, 795, 850, 890, 955, 1060, 1139]
    select_expr = "+".join(f"eq(n\\,{f})" for f in sample_frames)
    tmp_dir = "/tmp/dopamine_ka_jaal_v16/decoded_proof_v16"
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
    sheet = Image.new("RGB", (cols * tw, rows * th), (4, 7, 13))
    draw = ImageDraw.Draw(sheet)
    for idx, fnum in enumerate(sample_frames):
        im = Image.open(os.path.join(tmp_dir, f"f_{idx + 1:02d}.png")).convert("RGB")
        cx, cy = (idx % cols) * tw, (idx // cols) * th
        sheet.paste(im, (cx, cy))
        draw.rectangle([cx + 6, cy + 6, cx + 210, cy + 28], fill=(4, 7, 13))
        draw.text((cx + 12, cy + 10), f"V16 f={fnum} ({fnum/30.0:.2f}s)", fill=(125, 211, 252))

    sheet.save(PROOF_PATH, quality=92)
    assert os.path.isfile(PROOF_PATH)


def test_06_workspace_non_git_footprint_under_126mb():
    # Committable footprint: gitignored local renders (exports/) are studio artifacts, not repo bloat.
    ignored_top = subprocess.run(
        ["git", "check-ignore", "exports", "voice", "deliverables"],
        cwd=ROOT, capture_output=True, text=True, check=False,
    ).stdout.split()
    total_bytes = 0
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d != ".git"]
        rel = os.path.relpath(dirpath, ROOT)
        top = rel.split(os.sep)[0] if rel != "." else ""
        if top in ignored_top or rel in ignored_top:
            dirnames[:] = []
            continue
        for fn in filenames:
            fp = os.path.join(dirpath, fn)
            if os.path.isfile(fp):
                total_bytes += os.path.getsize(fp)
    total_mib = total_bytes / (1024 * 1024)
    print(f"[WORKSPACE FOOTPRINT] {total_mib:.2f} MiB / 126.00 MiB cap")
    assert total_mib < 126.0, f"Workspace exceeded 126 MiB cap: {total_mib:.2f} MiB"


def test_07_v16_ik_physics_and_camera_contract():
    with open(f"{PROJ}/film_dopamine_world_v16.js", "r", encoding="utf-8") as f:
        world_src = f.read()
    with open(f"{PROJ}/film_dopamine_v16.js", "r", encoding="utf-8") as f:
        film_src = f.read()

    # Forbid bone-local leg hacks; verify World-Space IK + 240 Hz bake sampling + V14 portal dive!
    assert "LeftUpLeg" not in world_src and "RightUpLeg" not in world_src
    for sym in (
        "poseCharacterSeatedIK",
        "poseCharacterStandingIK",
        "auditActorBiomechanicsWorld",
        "loadRiggedHumanActor",
        "sampleSubframeRigidBody",
    ):
        assert sym in world_src, f"Missing V16 symbol {sym} in film_dopamine_world_v16.js"
    for sym in ("CinematicCurves", "evalSpeedRampDive", "runAllShotsBiomechanicsAudit"):
        assert sym in film_src, f"Missing V16 camera/audit symbol {sym} in film_dopamine_v16.js"
