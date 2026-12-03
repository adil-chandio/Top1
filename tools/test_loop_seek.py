#!/usr/bin/env python3
"""
LOOP SEEK GATE — the seam search must actually find a planted loop point, classify a content step
correctly, and improve the file it is asked to fix. Synthetic clips only: no master, no network.

    /home/user/Top1/.venv-look/bin/python -m pytest tools/test_loop_seek.py -q
"""
from __future__ import annotations

import json
import os
import subprocess
import sys

import numpy as np
import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import loop_seek as ls  # noqa: E402

W, H, FPS = 160, 160, 30
PERIOD = 60


def _frames(n, period=PERIOD, drift=0.0, phase=0.0):
    ys, xs = np.mgrid[0:W, 0:H]
    out = np.zeros((n, W, H), np.uint8)
    for k in range(n):
        a = 2 * np.pi * (k + phase) / period
        cx, cy = 80 + 45 * np.cos(a), 80 + 45 * np.sin(a)
        disk = (((xs - cx) ** 2 + (ys - cy) ** 2) < 18 ** 2)
        img = np.full((W, H), 40, np.float32)
        img[disk] = 210
        if drift:  # a slow exposure ramp: the classic "colour has drifted" seam
            img = np.clip(img + drift * k, 0, 255)
        out[k] = img.astype(np.uint8)
    return out


def _encode(frames, path, fps=FPS):
    subprocess.run([ls.FFMPEG, "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "gray",
                    "-s", f"{H}x{W}", "-r", str(fps), "-i", "-", "-pix_fmt", "yuv420p", path],
                   input=frames.tobytes(), check=True, capture_output=True)
    return path


@pytest.fixture(scope="module")
def clips(tmp_path_factory):
    d = tmp_path_factory.mktemp("loops")
    # a true 60-frame cycle rendered for 90 frames: the last frame is NOT the loop point
    perfect = _encode(_frames(90), str(d / "cycle.mp4"))
    drifting = _encode(_frames(90, drift=0.9), str(d / "drift.mp4"))
    other = _encode(_frames(30, period=13, phase=3), str(d / "other.mp4"))
    cut = _encode(np.concatenate([_frames(30), _frames(30, period=13, phase=3)]), str(d / "content.mp4"))
    return {"perfect": perfect, "drift": drifting, "other": other, "content": cut, "dir": str(d)}


def test_search_finds_the_planted_loop_point(clips):
    rep = ls.analyse(clips["perfect"], width=W, search_s=4.0)
    assert rep["frames"] == 90
    assert rep["loop_mae_best_tail"]["frame"] == PERIOD, rep["loop_mae_best_tail"]
    assert rep["loop_mae_best_tail"]["mae"] < 0.5, "the planted cycle must score ~0 at frame 60"
    assert rep["loop_mae_current"] > 3.0, "the naive last-frame seam should be visibly bad"
    assert rep["gain_vs_current"] > 3.0
    assert "searchable" in rep["verdict"], rep["verdict"]


def test_drift_is_classified_as_drift_not_content(clips):
    rep = ls.analyse(clips["drift"], width=W, search_s=4.0)
    # exposure ramp makes every tail frame differ, so the cut cannot save it
    assert rep["loop_mae_current"] > rep["loop_mae_best_tail"]["mae"]
    assert ("drift" in rep["verdict"] or "searchable" in rep["verdict"]), rep["verdict"]


def test_a_content_step_is_never_blamed_on_the_cut():
    """The classification matters more than the search: a reel cut between two different shots
    scores a big seam no cut can fix, and an agent that 'optimises' it starts trimming content."""
    assert "content step" in ls.verdict(6.0, 5.6, 14.0)
    assert "invisible" in ls.verdict(1.4, 1.4, 20.0)
    assert "searchable" in ls.verdict(9.0, 2.1, 3.0)
    assert "drift" in ls.verdict(8.0, 7.6, 9.0)


def test_fix_actually_reduces_the_seam(clips, tmp_path):
    before = ls.analyse(clips["perfect"], width=W, search_s=4.0)
    out = str(tmp_path / "cycle_loop.mp4")
    res = ls.fix(clips["perfect"], out, blend=0, width=W, search_s=4.0)
    assert res and res["kept_frames"] == PERIOD, res
    assert os.path.getsize(out) > 0
    after = ls.analyse(out, width=W, search_s=1.0)
    # after a correct cut the seam is exactly one frame-step of the cycle - what is proved here is
    # (a) it dropped hard versus the naive tail, and (b) nothing is left to win by cutting further
    assert after["loop_mae_current"] < before["loop_mae_current"] * 0.5, (before, after)
    assert after["gain_vs_current"] < 0.4, f"--fix left a better cut on the table: {after}"
    # the audio-free default is deliberate: a re-cut preview must not inherit a desynced mix
    probe = subprocess.run([ls.FFMPEG, "-hide_banner", "-i", out], capture_output=True, text=True)
    assert "Audio" not in probe.stderr, "loop previews must not smuggle a half-length mix"


def test_cli_json_and_gate_mode(clips, tmp_path):
    j = str(tmp_path / "loop.json")
    r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "loop_seek.py"),
                        clips["perfect"], "--json", j], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    doc = json.load(open(j))
    assert doc["loop_mae_best_tail"]["frame"] == PERIOD
    bad = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "loop_seek.py"),
                          clips["other"], "--max-mae", "0.05"], capture_output=True, text=True)
    assert bad.returncode == 1 and "SEAM TOO STRONG" in bad.stderr, bad.stdout
