#!/usr/bin/env python3
"""
FACE-TRACK GATE — the baked dialogue face performance must exist, cover the speech, respect the
silence, and be re-derivable from the shipped caption timings.

This is the artifact side of law A10 (reference 14): the SDK solves the mouth, the project bakes it
into `face-tracks.json`, and this gate refuses the film if the two drift apart. No GPU, no network.

    /home/user/Top1/.venv-look/bin/python -m pytest tools/test_face_tracks.py -q
"""
from __future__ import annotations

import json
import os
import subprocess

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROJ = os.path.join(ROOT, "projects", "the-stick-paradox")
TRACKS = os.path.join(PROJ, "face-tracks.json")
TIMINGS = os.path.join(PROJ, "caption-timings.json")
BUILDER = os.path.join(PROJ, "build_face_tracks.mjs")


def _tracks() -> dict:
    if not os.path.isfile(TRACKS):
        pytest.skip(f"face-tracks.json absent — build it: node {BUILDER}")
    return json.load(open(TRACKS))


def test_bake_covers_every_spoken_line():
    d = _tracks()
    t = json.load(open(TIMINGS))
    voiced = [l for l in t["lines"] if (l.get("display") or "").strip()]
    assert len(d["lines"]) == len(voiced), "a voiced caption beat is missing a face track"
    for ln in d["lines"]:
        assert ln["coverage"] >= 0.90, f"{ln['id']}: only {ln['coverage']:.0%} of speech frames move the mouth"
        assert ln["peakJawOpen"] >= 0.4, f"{ln['id']}: peak jawOpen {ln['peakJawOpen']} — the lips are decorative"
        assert ln["visemeEvents"] >= 8, f"{ln['id']}: {ln['visemeEvents']} visemes for a whole line is a still mouth"


def test_lids_actually_blink_and_timeline_is_the_master_length():
    d = _tracks()
    t = json.load(open(TIMINGS))
    assert d["frames"] == t["total_frames"], "track length must equal the film's frame count"
    closed = [r for r in d["rows"] if r[5] >= 0.95]
    assert len(closed) >= 12, f"only {len(closed)} fully-closed lid frames across the film"
    onsets, prev = [], -10
    for r in closed:
        if r[0] - prev > 5:
            onsets.append(r[0])
        prev = r[0]
    gaps = [round((onsets[i + 1] - onsets[i]) / d["fps"], 2) for i in range(len(onsets) - 1)]
    assert max(gaps) - min(gaps) > 0.5, f"blink rhythm is metronomic: {gaps[:8]}"


def test_silence_stays_silent():
    """The 21-frame pre-throw vacuum is a contract on the AUDIO; the face must not chew scenery in it."""
    d = _tracks()
    t = json.load(open(TIMINGS))
    win = t.get("vacuum_frames")
    if not (isinstance(win, list) and len(win) == 2):
        pytest.fail("caption-timings.json lost its vacuum_frames contract")
    inside = [r for r in d["rows"] if win[0] <= r[0] <= win[1] and r[1] >= 0.05]
    assert not inside, f"{len(inside)} mouth-open frames inside the vacuum window {win}"


def test_bake_is_deterministic(tmp_path):
    """Same inputs => same bytes. A re-render of the master has to reproduce this file exactly."""
    _tracks()
    before = open(TRACKS, "rb").read()
    try:
        subprocess.run(["node", BUILDER], check=True, capture_output=True)
    except FileNotFoundError:  # pragma: no cover
        pytest.skip("node unavailable in this sandbox")
    assert open(TRACKS, "rb").read() == before, "face-tracks.json is not re-derivable from caption timings"
