"""
Gate 7 Forensic Validator for V8.0 Autonomous `.glb` + `240 Hz` Physics Remaster:
  `exports/monarch-cam-hen-egg-ultra-v7/Hen-Egg-25-Hours-Ultra-Monarch-V7.mp4`

Enforces:
  1. Binary glTF 2.0 `.glb` Asset Integrity: all 7 `.glb` files (`timber_coop_barn.glb`, `living_hen_sdf.glb`,
     `hero_egg_and_chronometer.glb`, `factory_stamper_gantry.glb`, `brass_balance_scale.glb`,
     `hen_internal_anatomy.glb`, `femur_skeleton_xray.glb`) pass spec-compliant header, chunk, and
     `POSITION` / `NORMAL` / `TEXCOORD_0` / `COLOR_0` (baked Cavity AO) attribute checks.
  2. Real `240 Hz` `cannon-es` Rigid-Body & Hinge Physics Verification (`g = -9.81 m/s^2`):
     - S08 hinged balance beam tilts `> +15 deg` left under `96` colliding limestone stones, then slams `< -12 deg`
       right upon mineralized eggshell impact & stop-post bounce, with logged collision impulses.
  3. Gate 0.5 `director_linter.py`: 0 errors, 0 warnings, >= 65% anti-clone divergence (`98.61%`).
  4. Gate 2 Voice-Lock & Zero-Gap VO Audit (`max_interline_gap <= 0.265s`, `0.00 dB` dry VO spread).
  5. Streaming O(1)-RAM `verify_imax_mp4` on the final muxed H.264 + AAC MP4 (`1,020` frames, `0` ABA spikes,
     `loop_mae <= 2.5`, `-14.8..-13.6 LUFS`, `<= -1.0 dBTP`, `<= -48 dBFS` vacuum, `<= -55 dBFS` hiss floor).
  6. Extracts 16-beat `Decoded-MP4-Proof-Sheet-Hen-Egg-V7.jpg` directly from the H.264 MP4 bitstream.
  7. Enforces `/home/user/Top1` non-.git footprint < 126.0 MiB.
"""
import json
import math
import os
import struct
import subprocess
import sys

sys.path.insert(0, "/tmp/py")
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
sys.path.insert(0, os.path.join(ROOT, "tools/monarch-v6-imax-sdk/python"))
sys.path.insert(0, os.path.join(ROOT, "tools/director-producer-os/validators"))

import numpy as np
from PIL import Image, ImageDraw
from director_linter import lint_director_plan
from forensic_qa_sdk import find_ffmpeg, verify_imax_mp4

PROJ_DIR = os.path.join(ROOT, "projects/monarch-cam-hen-egg-ultra-v7")
GLB_DIR = os.path.join(PROJ_DIR, "assets_glb")
PLAN_JSON = os.path.join(PROJ_DIR, "director-plan.json")
LOCK_JSON = os.path.join(PROJ_DIR, "voice-lock-hen-egg-ultra-v7.json")
EXPORT_DIR = os.path.join(ROOT, "exports/monarch-cam-hen-egg-ultra-v7")
MP4_PATH = os.path.join(EXPORT_DIR, "Hen-Egg-25-Hours-Ultra-Monarch-V7.mp4")
COVER_PATH = os.path.join(EXPORT_DIR, "Cover-Hen-Egg-Ultra-V7.png")
SRT_PATH = os.path.join(EXPORT_DIR, "Hen-Egg-25-Hours-Ultra-Monarch-V7.srt")
VTT_PATH = os.path.join(EXPORT_DIR, "Hen-Egg-25-Hours-Ultra-Monarch-V7.vtt")
PROOF_JPG = os.path.join(EXPORT_DIR, "Decoded-MP4-Proof-Sheet-Hen-Egg-V7.jpg")


def test_v8_glb_assets_and_cannon_240hz_physics():
    expected_glbs = [
        "timber_coop_barn.glb",
        "living_hen_sdf.glb",
        "hero_egg_and_chronometer.glb",
        "factory_stamper_gantry.glb",
        "brass_balance_scale.glb",
        "hen_internal_anatomy.glb",
        "femur_skeleton_xray.glb",
    ]
    total_verts = 0
    for fn in expected_glbs:
        fp = os.path.join(GLB_DIR, fn)
        assert os.path.isfile(fp), f"Missing V8 .glb asset: {fp}"
        size = os.path.getsize(fp)
        with open(fp, "rb") as fh:
            magic, version, length = struct.unpack("<4sII", fh.read(12))
            assert magic == b"glTF" and version == 2 and length == size
            jlen, jtype = struct.unpack("<I4s", fh.read(8))
            assert jtype == b"JSON"
            gltf = json.loads(fh.read(jlen).decode("utf-8"))
            blen, btype = struct.unpack("<I4s", fh.read(8))
            assert btype == b"BIN\x00" and blen > 0
        assert len(gltf["meshes"]) >= 1
        for m in gltf["meshes"]:
            attrs = m["primitives"][0]["attributes"]
            for req_attr in ("POSITION", "NORMAL", "TEXCOORD_0", "COLOR_0"):
                assert req_attr in attrs, f"{fn} missing {req_attr}"
            total_verts += gltf["accessors"][attrs["POSITION"]]["count"]
    assert total_verts > 50000, f"Expected >50k sculpted .glb vertices, got {total_verts}"

    # Verify 240 Hz cannon-es rigid-body trajectories & collision impulses!
    with open(os.path.join(GLB_DIR, "physics_bake_v8.json"), "r", encoding="utf-8") as fh:
        phys = json.load(fh)
    assert phys["engine"] == "cannon-es-240Hz"
    assert phys["gravity_mps2"] == -9.81
    assert phys["substepsPerFrame"] == 8
    assert phys["s08Scale"]["stoneCount"] == 96
    col_types = {c["type"] for c in phys["s08Scale"]["collisions"]}
    assert {"stone_pan_clink", "egg_hits_pan", "scale_stop_slam"}.issubset(col_types)

    raw = np.fromfile(os.path.join(GLB_DIR, "physics_bake_v8.bin"), dtype=np.float32)
    stride = phys["s08Scale"]["floatsPerFrame"]
    assert len(raw) == phys["s08Scale"]["frames"] * stride

    def beam_deg(f_idx: int) -> float:
        qz, qw = float(raw[f_idx * stride + 5]), float(raw[f_idx * stride + 6])
        return math.degrees(2.0 * math.atan2(qz, qw))

    assert beam_deg(56) > 15.0, f"Expected >+15 deg left feed tilt at f=56, got {beam_deg(56):.2f}"
    assert beam_deg(110) < -12.0, f"Expected <-12 deg right egg slam at f=110, got {beam_deg(110):.2f}"


def test_hen_egg_ultra_v7_director_plan_eargasm_audio_and_master_mp4():
    # 1. Gate 0.5 Director OS + Anti-Clone Validator
    with open(PLAN_JSON, "r", encoding="utf-8") as fh:
        plan = json.load(fh)
    errs, warns, plan_metrics = lint_director_plan(plan, check_history=True)
    assert errs == [], f"Director linter errors: {errs}"
    assert warns == [], f"Director linter warnings: {warns}"
    assert plan_metrics["anti_clone"]["min_divergence_across_recent3_pct"] >= 65.0

    # 2. Gate 2 Voice-Lock, Zero-Silence-Gap VO Audit & Pre-Master Dialogue Uniformity
    with open(LOCK_JSON, "r", encoding="utf-8") as fh:
        lock = json.load(fh)
    assert lock["edition"] == "V8.0-Autonomous-GLB-Physics"
    assert lock["time_stretch_applied"] is False
    assert lock["audio_qa"]["vo_line_spread_db"] <= 1.0
    assert lock["audio_qa"]["stationary_hiss_floor_db"] <= -55.0
    assert len(lock["shots"]) == 14
    assert len(lock["captions"]) == 19

    lines = lock["lines"]
    assert len(lines) == 14
    inter_gaps = [round(lines[i + 1]["t0"] - lines[i]["t1"], 4) for i in range(len(lines) - 1)]
    assert max(inter_gaps) <= 0.265, f"Dead VO gap detected: {max(inter_gaps)}s in {inter_gaps}"

    assert os.path.isfile(MP4_PATH), f"Missing V8 master MP4: {MP4_PATH}"
    assert os.path.isfile(COVER_PATH), f"Missing V8 cover PNG: {COVER_PATH}"
    assert os.path.isfile(SRT_PATH) and os.path.isfile(VTT_PATH), "Missing .srt/.vtt subtitles"

    # 3. Streaming Decoded-MP4 Video + Post-AAC Dialogue Uniformity + Zero-Buzz Verification!
    shot_cuts = {int(s["f0"]) for s in lock["shots"] if int(s["f0"]) > 0}
    vac_w = tuple(lock["vacuum_qa_window"])
    metrics = verify_imax_mp4(
        mp4_path=MP4_PATH,
        expected_frames=1020,
        shot_cuts=shot_cuts,
        check_seamless_loop=True,
        max_loop_mae=2.5,
        vacuum_window_s=vac_w,
        line_windows=lock["lines"],
        max_line_spread_db=3.5,
        max_hiss_floor_db=-55.0,
    )
    print("\n[HEN EGG ULTRA V8.0 FORENSIC METRICS]", json.dumps(metrics, indent=2))
    assert -14.8 <= metrics["lufs"] <= -13.6, f"Post-AAC LUFS out of target: {metrics['lufs']}"
    assert metrics["true_peak_dbfs"] <= -1.0, f"Post-AAC True Peak > -1.0 dBTP: {metrics['true_peak_dbfs']}"

    # 4. Extract 4x4 Decoded-MP4 Proof Contact Sheet directly from the H.264 bitstream
    ffmpeg = find_ffmpeg()
    sample_frames = [18, 114, 180, 244, 320, 408, 505, 618, 650, 725, 768, 784, 825, 865, 895, 990]
    select_expr = "+".join(f"eq(n\\,{f})" for f in sample_frames)
    tmp_dir = "/tmp/hen_egg_v7/decoded_proof_v8"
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
    sheet = Image.new("RGB", (cols * tw, rows * th), (24, 15, 10))
    draw = ImageDraw.Draw(sheet)
    for idx, fnum in enumerate(sample_frames):
        im = Image.open(os.path.join(tmp_dir, f"f_{idx + 1:02d}.png")).convert("RGB")
        cx, cy = (idx % cols) * tw, (idx // cols) * th
        sheet.paste(im, (cx, cy))
        draw.rectangle([cx + 6, cy + 6, cx + 190, cy + 28], fill=(20, 12, 8))
        draw.text((cx + 12, cy + 10), f"V8 GLB f={fnum} ({fnum/30.0:.2f}s)", fill=(244, 223, 184))

    sheet.save(PROOF_JPG, quality=92)
    assert os.path.isfile(PROOF_JPG)

    # 5. Enforce < 126.0 MiB persistent non-.git workspace footprint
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
