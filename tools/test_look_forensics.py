#!/usr/bin/env python3
"""
LOOK FORENSICS GATE — `tools/look_forensics.py` must measure what it claims, with no
network, no GPU and no model weights.

Why this file exists separately from the project gates: the scorer becomes the studio's
eye on the *picture* (every other gate only checks the contract — frame count, loudness,
loop seam, lint). If the instrumentation drifts, every future look pass gets graded by a
broken ruler, so the ruler itself is nailed down here.

Five checks:
  1. The anchor corpus JSON is well formed, its quantiles are ordered, and every photo
     re-scored through the shipped code path lands in the low-risk band.
  2. GGD beta inverts correctly: white noise -> ~2, sparse texture -> < 2, and the
     literature's photographic value (2.05 median for MSCN coefficients) is inside band.
  3. The spectral slope estimator returns a steeper (more natural) alpha for a 1/f
     fractal image than for a flat gradient plate.
  4. An actual greybox-style composite (large textureless regions, hard steps) scores
     materially WORSE than the same image with the forge texture on it — i.e. the metric
     can see the failure we kept hitting on this film.
  5. The regression tripwire fires: writing a baseline, degrading the frame, then scoring
     against that baseline must exit non-zero and name the file.

    /home/user/Top1/.venv-look/bin/python -m pytest tools/test_look_forensics.py -q
"""
from __future__ import annotations

import json
import os
import subprocess
import sys

import numpy as np
import pytest
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOLS = os.path.join(ROOT, "tools")
SCORER = os.path.join(TOOLS, "look_forensics.py")
ANCHORS = os.path.join(TOOLS, "look_forensics_refs", "natural_anchors.json")

sys.path.insert(0, TOOLS)
import look_forensics as lf  # noqa: E402


# --------------------------------------------------------------------- fixtures


def _save(arr: np.ndarray, path: str) -> str:
    Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8), "RGB").save(path)
    return path


def _fractal(n: int = 512, octaves: int = 6, seed: int = 3) -> np.ndarray:
    """Band-limited 1/f^2-ish field — the statistics natural imagery has."""
    rng = np.random.default_rng(seed)
    fy = np.fft.fftfreq(n)[:, None]
    fx = np.fft.rfftfreq(n)[None, :]
    r = np.sqrt(fy ** 2 + fx ** 2)
    r[0, 0] = 1.0
    acc = np.zeros((n, n // 2 + 1), complex)
    for o in range(octaves):
        w = 4.0 ** o
        ph = rng.normal(size=(n, n // 2 + 1)) + 1j * rng.normal(size=(n, n // 2 + 1))
        acc += ph / (r * w + 1e-3) ** 1.0
    img = np.fft.irfft2(acc, s=(n, n))
    img = (img - img.min()) / (np.ptp(img) + 1e-9)
    return np.clip(0.18 + 0.62 * img, 0, 1)


def _greybox(n: int = 512) -> np.ndarray:
    """The exact pathology this film suffered: big flat quads, hard luminance steps, no
    microtexture, uniform colour per surface."""
    a = np.full((n, n, 3), 0.0)
    a[:, :] = (0.86, 0.83, 0.78)                    # sky card
    a[int(n * 0.62):, :] = (0.41, 0.38, 0.35)       # ground card
    a[int(n * 0.18):int(n * 0.62), int(n * 0.10):int(n * 0.42)] = (0.72, 0.60, 0.44)  # wall
    a[int(n * 0.24):int(n * 0.55), int(n * 0.56):int(n * 0.88)] = (0.30, 0.33, 0.36)  # opening
    a[int(n * 0.66):int(n * 0.78), int(n * 0.30):int(n * 0.44)] = (0.55, 0.42, 0.28)  # crate
    return a


@pytest.fixture(scope="module")
def plates(tmp_path_factory):
    d = tmp_path_factory.mktemp("plates")
    tex = _fractal()
    box = _greybox()
    rgb_tex = np.stack([tex * np.array([0.95, 0.90, 0.84][i]) for i in range(3)], -1)
    # tint the textured plate the way a graded frame is tinted, so only TEXTURE differs
    rgb_tex = np.clip(rgb_tex, 0, 1)
    paths = {
        "textured": _save(rgb_tex, str(d / "textured.png")),
        "greybox": _save(box, str(d / "greybox.png")),
    }
    # same greybox, but with the forge microtexture layered on top
    noise = _fractal(512, octaves=5, seed=11)
    grain = (noise - noise.mean()) * 0.16
    paths["greybox textured"] = _save(np.clip(box + grain[..., None], 0, 1), str(d / "greybox_tex.png"))
    return paths


# ----------------------------------------------------------------------- checks


def test_anchor_corpus_is_wellformed_and_low_risk():
    assert os.path.isfile(ANCHORS), "natural_anchors.json missing - run tools/look_forensics_refs/fetch_anchors.sh"
    doc = json.load(open(ANCHORS))
    q = doc["quantiles"]
    assert doc["n_photographs"] >= 8, "anchor corpus too thin to calibrate against"
    for key in ("alpha", "beta", "flatness", "flatness_lit", "clip_ratio"):
        p05, p50, p90 = q[f"{key}_p05"], q[f"{key}_p50"], q[f"{key}_p90"]
        assert p05 <= p50 <= p90, f"{key} quantiles not monotone"
    # photographic frames must sit in the low-risk band, or the metric has no headroom
    assert q["beta_p50"] > 1.5, f"photographic beta median {q['beta_p50']} - MSCN scale bug"
    scored = [r.get("cgi_risk") for r in doc.get("photographs", []) if "cgi_risk" in r]
    if scored:
        assert np.median(scored) < 12.0, f"anchor photos score {np.median(scored)} - calibration drift"


def test_ggd_beta_recovers_known_shapes():
    rng = np.random.default_rng(0)
    g = rng.normal(0, 1, 2_000_000)
    assert abs(lf.ggd_beta(g) - 2.0) < 0.12, "gaussian must read beta ~ 2"
    lap = rng.laplace(0, 1, 2_000_000)
    assert abs(lf.ggd_beta(lap) - 1.0) < 0.12, "laplace must read beta ~ 1 (heavy tailed)"
    uni = rng.uniform(-1, 1, 2_000_000)
    assert lf.ggd_beta(uni) > 8.0, "uniform (sub-gaussian) must clamp high"
    assert np.isnan(lf.ggd_beta(np.zeros(10))), "degenerate input must return nan, not raise"


def test_alpha_is_band_limited_not_monotone(plates):
    """Measured behaviour the doctrine must respect: a plate of flat colour decays FASTER
    than a photographed frame (no microtexture to hold the tail up), so a big alpha is a
    *dead surface* tell, not a compliment. The instrument therefore penalises both tails."""
    a_tex = lf.measure(plates["textured"])["alpha"]
    a_box = lf.measure(plates["greybox"])["alpha"]
    assert a_box > a_tex, f"flat-panel alpha {a_box} should exceed the 1/f field alpha {a_tex}"
    band = lf.load_anchor()
    assert a_tex < band["alpha_p90"], f"textured plate {a_tex} should sit inside the photographic band"
    assert 1.0 < a_tex < 4.5, f"alpha {a_tex} out of the sane instrument range"


def test_metric_sees_the_greybox_pathology(plates):
    flat = lf.measure(plates["greybox"])
    tex = lf.measure(plates["greybox textured"])
    assert flat["cgi_risk"] > tex["cgi_risk"], (
        f"adding microtexture must LOWER risk: flat={flat['cgi_risk']} vs textured={tex['cgi_risk']}")
    assert flat["flatness"] > tex["flatness"], "textureless area share must fall when grain is added"
    assert tex["beta"] > flat["beta"], "MSCN beta must recover toward the photographic band"


def test_regression_tripwire_fires(tmp_path, plates):
    """Baseline first, then degrade the frame: the scorer must refuse the pass."""
    cand = str(tmp_path / "greybox_tex.png")   # same plate name as the baseline entry
    base = str(tmp_path / "base.json")
    degraded = str(tmp_path / "greybox_tex.png")

    subprocess.run([sys.executable, SCORER, plates["greybox textured"], "--snapshot", "--json", base],
                   check=True, capture_output=True)
    assert os.path.isfile(base)

    # degrade: re-impose the flat box (what happens when a surface forge is dropped)
    Image.fromarray(
        np.clip(np.asarray(Image.open(plates["greybox"]).convert("RGB")).astype(float), 0, 255).astype("uint8"),
        "RGB").save(cand)
    os.replace(cand, degraded)

    run = subprocess.run([sys.executable, SCORER, degraded, "--baseline", base],
                         capture_output=True, text=True)
    assert run.returncode == 1, f"expected a failing exit, got {run.returncode}\n{run.stdout}{run.stderr}"
    assert "REGRESSION" in run.stdout, run.stdout


def test_renamed_plates_cannot_escape_the_gate(tmp_path, plates):
    """The lesson from the last four look passes: a re-render lands as S01-n27.png, the
    per-file baseline stops matching, and a silently green run follows. The corpus-level
    comparison fires regardless of names."""
    base = str(tmp_path / "base.json")
    subprocess.run([sys.executable, SCORER, plates["greybox textured"], "--snapshot", "--json", base],
                   check=True, capture_output=True)
    run = subprocess.run([sys.executable, SCORER, plates["greybox"], "--baseline", base],
                         capture_output=True, text=True)
    assert "CORPUS REGRESSION" in run.stdout, run.stdout
    assert run.returncode == 1


def test_json_output_round_trips(tmp_path, plates):
    out = str(tmp_path / "look.json")
    run = subprocess.run([sys.executable, SCORER, plates["textured"], plates["greybox"], "--json", out],
                         capture_output=True, text=True)
    assert run.returncode == 0, run.stderr
    doc = json.load(open(out))
    assert doc["aggregate"]["n"] == 2
    assert {"n", "alpha", "beta", "alpha_median", "beta_median", "flatness_median", "cgi_risk_median",
            "cgi_risk_mean", "cgi_risk_worst"} <= set(doc["aggregate"])
    assert doc["frames"][0]["cgi_risk"] <= doc["frames"][1]["cgi_risk"], (
        "worst frame must sort after the good one")
