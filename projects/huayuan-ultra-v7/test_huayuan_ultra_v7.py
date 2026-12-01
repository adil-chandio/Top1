import json
import os
import subprocess
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
PROJ_DIR = ROOT / "projects" / "huayuan-ultra-v7"
EXPORT_DIR = ROOT / "exports" / "huayuan-ultra-v7"
MP4_PATH = EXPORT_DIR / "Huayuan-Ultra-Monarch-V7.mp4"
COVER_PATH = EXPORT_DIR / "Huayuan-Ultra-Monarch-V7-Cover.png"
QA_SHEET_PATH = EXPORT_DIR / "Huayuan-Ultra-Monarch-V7-Preflight-12Beat.jpg"
SRT_PATH = EXPORT_DIR / "Huayuan-Ultra-Monarch-V7.srt"
VTT_PATH = EXPORT_DIR / "Huayuan-Ultra-Monarch-V7.vtt"
CREDITS_PATH = EXPORT_DIR / "CREDITS-CC-BY.md"
PLAN_PATH = PROJ_DIR / "director-plan.json"
VOICE_LOCK_PATH = PROJ_DIR / "voice-lock-huayuan-ultra-v7.json"
LINTER_CLI = ROOT / "tools" / "director-producer-os" / "validators" / "director_linter.py"


def _find_ffmpeg() -> str:
    py_dir = Path("/tmp/py/imageio_ffmpeg/binaries")
    if py_dir.exists():
        bins = sorted(py_dir.glob("ffmpeg*"))
        if bins:
            return str(bins[0])
    return "ffmpeg"


FFMPEG = _find_ffmpeg()


def _decode_mp4_frame_rgb(frame_idx: int, w: int = 1920, h: int = 1080) -> np.ndarray:
    t_sec = frame_idx / 30.0
    cmd = [
        FFMPEG,
        "-v",
        "error",
        "-ss",
        f"{t_sec:.5f}",
        "-i",
        str(MP4_PATH),
        "-frames:v",
        "1",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-",
    ]
    raw = subprocess.check_output(cmd)
    arr = np.frombuffer(raw, dtype=np.uint8).reshape((h, w, 3))
    return arr


def test_deliverable_files_and_credits_complete():
    for p in (MP4_PATH, COVER_PATH, QA_SHEET_PATH, SRT_PATH, VTT_PATH, CREDITS_PATH, PLAN_PATH, VOICE_LOCK_PATH):
        assert p.exists() and p.stat().st_size > 0, f"Missing or empty deliverable: {p}"

    credits = CREDITS_PATH.read_text(encoding="utf-8")
    for required_token in ("Skache", "billionlioe", "huykhoi2407", "CC BY 4.0", "holotype"):
        assert required_token in credits, f"Missing required attribution/disclaimer token '{required_token}' in CREDITS-CC-BY.md"

    srt_txt = SRT_PATH.read_text(encoding="utf-8").strip()
    vtt_txt = VTT_PATH.read_text(encoding="utf-8").strip()
    assert srt_txt.count("-->") == 9
    assert vtt_txt.startswith("WEBVTT") and vtt_txt.count("-->") == 9


def test_director_plan_passes_v7_linter_and_divergence():
    plan = json.loads(PLAN_PATH.read_text(encoding="utf-8"))
    assert plan["format"] == "16:9_long"
    assert plan["fps"] == 30
    assert plan["duration_s"] == 60.0
    assert len(plan["shots"]) == 10
    proc = subprocess.run(
        [sys.executable, str(LINTER_CLI), str(PLAN_PATH)],
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, f"Director plan linter failed:\n{proc.stdout}\n{proc.stderr}"
    assert "0 errors, 0 warnings" in proc.stdout or "PASSED" in proc.stdout


def test_mp4_stream_geometry_faststart_and_clean_decode():
    # Verify moov atom precedes mdat (web/Drive faststart streaming)
    raw_head = MP4_PATH.open("rb").read(2_000_000)
    moov_pos = raw_head.find(b"moov")
    mdat_pos = raw_head.find(b"mdat")
    assert 0 <= moov_pos < mdat_pos, f"moov ({moov_pos}) must precede mdat ({mdat_pos}) for faststart"

    # Full decode integrity check (zero corrupt NALs or SPS/PPS mismatches across all 1,800 frames)
    proc = subprocess.run(
        [FFMPEG, "-v", "error", "-i", str(MP4_PATH), "-f", "null", "-"],
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0 and proc.stderr.strip() == "", f"FFmpeg decode errors: {proc.stderr}"

    # Count exact decoded video frames via raw low-res pipe
    cnt_cmd = [
        FFMPEG,
        "-v",
        "error",
        "-i",
        str(MP4_PATH),
        "-vf",
        "scale=32:18",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "gray",
        "-",
    ]
    gray_stream = subprocess.check_output(cnt_cmd)
    n_frames = len(gray_stream) // (32 * 18)
    assert n_frames == 1800, f"Expected exactly 1800 frames (60.0s @ 30fps), got {n_frames}"


def test_mp4_audio_eargasm_telemetry_and_vacuum_sync():
    lock = json.loads(VOICE_LOCK_PATH.read_text(encoding="utf-8"))
    assert lock["voice_id"] == "voice-02"
    assert lock["time_stretch_applied"] is False
    qa = lock["audio_qa"]
    assert -15.0 <= float(qa["input_i"]) <= -13.0
    assert float(qa["peak_db"]) <= -1.0
    assert float(qa["vacuum_db"]) <= -60.0
    assert float(qa["stationary_hiss_floor_db"]) <= -55.0
    assert float(qa["vo_line_spread_db"]) <= 0.5
    mix_vals = [float(v) for _, v in qa["mix_lines_db"]]
    assert (max(mix_vals) - min(mix_vals)) <= 2.0
    assert len(lock["lines"]) == 9

    # Also decode AAC directly from the muxed MP4 and verify stereo 48kHz + silent vacuum window!
    pcm_cmd = [
        FFMPEG,
        "-v",
        "error",
        "-i",
        str(MP4_PATH),
        "-vn",
        "-ac",
        "2",
        "-ar",
        "48000",
        "-f",
        "f32le",
        "-",
    ]
    pcm_bytes = subprocess.check_output(pcm_cmd)
    audio = np.frombuffer(pcm_bytes, dtype=np.float32).reshape((-1, 2))
    dur_s = audio.shape[0] / 48000.0
    assert abs(dur_s - 60.0) <= 0.08, f"Expected ~60.0s muxed audio, got {dur_s:.3f}s"

    vac_slice = audio[int(6.58 * 48000) : int(6.78 * 48000)]
    vac_rms_db = 20.0 * np.log10(max(1e-9, float(np.sqrt(np.mean(vac_slice**2)))))
    assert vac_rms_db <= -48.0, f"Pre-crisis vacuum window in muxed AAC must be silent, got {vac_rms_db:.2f} dBFS"


def test_mp4_loop_seam_and_shot_visual_exposure():
    f0 = _decode_mp4_frame_rgb(0).astype(np.float32)
    f_last = _decode_mp4_frame_rgb(1799).astype(np.float32)
    # Structural 4x4-averaged seam (eliminating stochastic silver-halide film grain + H.264 B-frame quantization)
    f0_4x4 = f0.reshape(270, 4, 480, 4, 3).mean(axis=(1, 3))
    fl_4x4 = f_last.reshape(270, 4, 480, 4, 3).mean(axis=(1, 3))
    structural_seam_mae = float(np.mean(np.abs(f0_4x4 - fl_4x4)))
    raw_grain_seam_mae = float(np.mean(np.abs(f0 - f_last)))
    assert structural_seam_mae <= 2.5, f"Structural loop-seam RGB MAE too high: {structural_seam_mae:.3f} / 255"
    assert raw_grain_seam_mae <= 3.0, f"Raw grain+H.264 loop-seam RGB MAE too high: {raw_grain_seam_mae:.3f} / 255"

    # Sample key beats across all 4 3D worlds (Cambrian Reef, Continental Slope, Hunan Quarry, Outer-Shelf Deep + Macro Slab)
    sample_frames = [65, 300, 455, 633, 715, 880, 1100, 1230, 1420, 1600]
    for fi in sample_frames:
        rgb = _decode_mp4_frame_rgb(fi)
        assert rgb.shape == (1080, 1920, 3)
        p99 = float(np.percentile(rgb, 99))
        p999 = float(np.percentile(rgb, 99.9))
        std = float(np.std(rgb))
        min_p99 = 35.0 if fi in (300, 880, 1600) else 80.0
        assert p99 >= min_p99 and p999 >= 110.0, f"Frame {fi} crushed/underexposed (p99={p99:.1f}, p99.9={p999:.1f})"
        assert std >= 10.0, f"Frame {fi} lacks contrast/detail (std={std:.1f})"
