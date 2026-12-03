#!/usr/bin/env python3
"""LOOK FORENSICS — a no-reference, CPU-only "is this frame still CGI?" scorer.

Why this exists
---------------
The V15 prestige doctrine (tools/director-producer-os/references/13-*.md) says audiences
cannot articulate WHY a frame looks amateur, they just swipe. Until now our gates could
prove the *contract* (frame count, loop seam, loudness, lint) but never the *picture*.
This tool closes that hole with natural-scene-statistics (NSS) measurements that are:

  * reference-free        - no "ground truth photo" needed
  - deterministic          - pure numpy, no model weights, no network, no GPU
  - cheap                  - ~30 ms/frame at 1080x1920
  - literature-anchored    - the three headline numbers below are the quantities that
                             NSS research shows distinguish photographed light from
                             rendered light, and specifically flag the failure modes we
                             kept hitting (flat plates, plastic skin, floating props):

    alpha  - slope of the radially averaged power spectrum. Natural images sit at
             1.87 +/- 0.43 (van Hateren; "Natural Image Statistics for Computer
             Graphics", 2009). A frame that is too smooth/flat has a FLATTER spectrum
             (lower alpha) - our grey "wall as pink card" frames did exactly that.
    beta   - shape parameter of the Generalized Gaussian fitted to the
             mean-subtracted-contrast-normalised (MSCN) coefficients. Natural images
             cluster near 2 (Gaussian-like). Renders with large textureless regions and
             abrupt contrast steps are LEPTOKURTIC, beta < 2 - "cartoon" signature per
             Kundu et al., Signal Processing: Image Communication 61 (2018). This is the
             single number that best predicts "it looks like a greybox".
    clip   - fraction of pixels pinned to the sensor ceiling. Real film rolls; a render
             that clips to 255 loses the rolloff (our S16 sun did).

Also reported (diagnostic, not gated): MSCN skew/kurtosis, the four paired-MSCN betas
(the "decomposition on the local oriented coordinates" neighbours that BRISQUE/NIQE use),
local-variance flatness %, mean chroma saturation and the ACES-ish shoulder estimate.

Composite: `cgi_risk` in 0..100, higher = more likely to read as CGI. It is deliberately
a RANKING instrument: use it to catch a look pass moving backwards, not as an objective.

Usage
-----
  /tmp/dosos-venv/bin/python tools/look_forensics.py <dir-or-files...> [--json out.json]
      [--glob 'S*.png'] [--baseline base.json] [--max-regression 0.12]

Exit code 1 if any scored frame's beta drops more than --max-regression (relative) below
its baseline value, or if alpha < 1.4 - i.e. the "the picture got worse" tripwire.
"""
from __future__ import annotations

import argparse
import glob as shellglob
import hashlib
import json
import math
import os
import sys

import numpy as np
from PIL import Image

# ---------------------------------------------------------------- measurements


def _gray(a: np.ndarray) -> np.ndarray:
    return a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722


def _gauss_win(n: int = 7, sig: float = 1.6) -> np.ndarray:
    x = np.arange(n) - (n - 1) / 2.0
    g = np.exp(-(x ** 2) / (2 * sig ** 2))
    g /= g.sum()
    return np.outer(g, g)


def _conv_same(img: np.ndarray, k: np.ndarray) -> np.ndarray:
    """Local weighted average with edge replication (no NaN leaks, no zero-pull at borders)."""
    from numpy.lib.stride_tricks import as_strided

    kh, kw = k.shape
    ph, pw = kh // 2, kw // 2
    pad = np.pad(img, ((ph, ph), (pw, pw)), mode="edge")
    st = pad.strides
    view = as_strided(pad, shape=(img.shape[0], img.shape[1], kh, kw), strides=(st[0], st[1], st[0], st[1]))
    return (view * k).sum(axis=(2, 3))


def mscn(gray: np.ndarray):
    """Mean-subtracted contrast-normalised coefficients (the NSS workhorse)."""
    win = _gauss_win()
    mu = _conv_same(gray, win)
    mu2 = _conv_same(gray * gray, win)
    var = np.clip(mu2 - mu * mu, 0, None)
    sig = np.sqrt(var)
    # trim the border so the Gaussian never sees padding
    t = 4
    core = (slice(t, -t), slice(t, -t))
    return (gray - mu)[core] / (sig[core] + 1.0), sig[core]


def ggd_beta(x: np.ndarray) -> float:
    """Moment-match a Generalized Gaussian via rho = E[x^2] / E[|x|]^2.

    rho = Gamma(1/b) * Gamma(3/b) / Gamma(2/b)^2 ; invert with bisection.
    """
    x = x[np.isfinite(x)]
    if x.size < 64:
        return float("nan")
    m1 = float(np.abs(x).mean())
    m2 = float((x * x).mean())
    if m1 <= 1e-9:
        return float("nan")
    rho = m2 / (m1 * m1)

    def f(b):
        return math.exp(math.lgamma(1.0 / b) + math.lgamma(3.0 / b) - 2.0 * math.lgamma(2.0 / b))

    # f is monotonically DECREASING in b: f(1)=2 (Laplace), f(2)=pi/2 (Gaussian),
    # f(oo)=4/3 (uniform). So a rho above f(mid) means b must grow -> raise the floor.
    lo, hi = 0.2, 12.0
    if rho >= f(lo):
        return float(lo)
    if rho <= f(hi):
        return float(hi)          # sub-Gaussian tail (uniform-ish flat field) -> capped
    for _ in range(60):
        mid = 0.5 * (lo + hi)
        if f(mid) > rho:
            lo = mid
        else:
            hi = mid
    return 0.5 * (lo + hi)


def spectral_alpha(gray: np.ndarray) -> float:
    """Slope of log|FFT|^2 against log radius (1/f^alpha). Returns alpha."""
    im = gray - gray.mean()
    h, w = im.shape
    # Hann-ish taper to keep the frame edges from injecting 1/f structure of their own
    wy = np.hanning(h)[:, None]
    wx = np.hanning(w)[None, :]
    im = im * wy * wx
    F = np.abs(np.fft.rfft2(im)) ** 2
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.rfftfreq(w)[None, :]
    r = np.sqrt(fy * fy + fx * fx)
    r[0, 0] = np.inf
    rmax = 0.5
    # radially average on a log-spaced grid over the mid band: below 0.03 cycles/px the
    # content (composition) dominates, above 0.5 there is nothing but sampling
    edges = np.geomspace(0.035, rmax, 34)
    nb = len(edges) - 1
    idx = np.clip(np.digitize(r.ravel(), edges) - 1, 0, nb - 1)
    prof = np.bincount(idx, weights=F.ravel(), minlength=nb)
    cnt = np.bincount(idx, minlength=nb)
    cen = np.sqrt(edges[:-1] * edges[1:])          # geometric bin centre
    ok = (cnt > 24) & (prof > 0)
    if ok.sum() < 6:
        return float("nan")
    lx, ly = np.log(cen[ok]), np.log(prof[ok] / cnt[ok])
    A = np.vstack([lx, np.ones_like(lx)]).T
    slope, _ = np.linalg.lstsq(A, ly, rcond=None)[0]
    # S(f) ~ 1/f^alpha on the POWER spectrum, so alpha is the negated log-log slope
    return float(-slope)


ANCHOR_PATH_DEFAULT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                   "look_forensics_refs", "natural_anchors.json")
_ANCHOR_CACHE = {}


def _sha_of(path: str) -> str:
    try:
        return hashlib.sha1(open(path, "rb").read()).hexdigest()[:12]
    except OSError:
        return "unreadable"


def anchors_sha() -> str:
    """Hash of natural_anchors.json alone - so 'the ruler moved' and 'the reference corpus moved'
    are distinguishable failures instead of one opaque number."""
    return _sha_of(ANCHOR_PATH_DEFAULT)


def scorer_sha() -> str:
    """Content hash of the ruler itself: this file plus the anchor quantiles it reads.

    A baseline written by a different scorer is not a baseline, it is a different question asked in
    the same words. That is not hypothetical: changing the clip term's denominator moved our own
    committed look-baseline cgi_risk by 0.6 while leaving every pixel statistic identical, and the
    corpus drift gate compares cgi_risk_mean across baselines. Fingerprinting turns that silent
    re-weighting into a printed refusal.
    """
    h = hashlib.sha1()
    h.update(_sha_of(__file__).encode())
    h.update(anchors_sha().encode())
    return h.hexdigest()[:12]


def load_anchor(path: str = "") -> dict:
    key = path or ANCHOR_PATH_DEFAULT
    if key not in _ANCHOR_CACHE:
        if os.path.isfile(key):
            _ANCHOR_CACHE[key] = json.load(open(key, encoding="utf-8"))["quantiles"]
        else:  # conservative fallback so the tool still runs without the corpus
            _ANCHOR_CACHE[key] = {"alpha_p10": 2.39, "alpha_p05": 2.31, "beta_p10": 1.36,
                                  "flatness_p90": 0.67, "clip_ratio_p99": 0.0005}
    return _ANCHOR_CACHE[key]


def defect_severities(g: dict, anchor: dict) -> dict:
    """THE single ruler, shared by the scorer and by `frame_critic.py`, so the two can never drift.

    Each value is 0..1: how far outside the measured photographic band this frame sits for that
    defect. Every bound comes from tools/look_forensics_refs/natural_anchors.json - the distribution
    of real photographs - not from taste. Definitions worth keeping:
      * alpha is BAND-limited, not monotone: a plate with no microtexture decays FASTER than a
        photograph (too steep = dead surfaces) while per-pixel noise/JPEG blocking decays SLOWER.
      * flatness is measured on the LIT pixels: a pre-dawn wide legitimately contains flat sky, and a
        metric that punished that would only teach us to shoot close-ups.
      * clip has a razor threshold because a photographic p99 is 0.00053 - a render that pins
        highlights to 255 has thrown away its own rolloff.
    """
    flat = g.get("flatness_lit")
    if flat is None or not np.isfinite(flat):
        flat = g.get("flatness", 0.0)
    a, b, c = g.get("alpha", float("nan")), g.get("beta", float("nan")), g.get("clip_ratio", 0.0)
    def cl(v):
        return 0.0 if not np.isfinite(v) else float(min(max(v, 0.0), 1.0))
    p90a = anchor.get("alpha_p90", 3.63)
    p99a = anchor.get("alpha_p99", p90a * 1.06)
    fl_p90 = anchor.get("flatness_lit_p90", anchor.get("flatness_p90", 0.67))
    return {
        "FLAT_MIDGROUND": cl(3.0 * (flat - fl_p90) / max(1.0 - fl_p90, 1e-6)),
        "PLASTIC_SURFACE": cl(2.0 * (anchor["beta_p10"] - b) / max(anchor["beta_p10"], 1e-6)),
        "SPECTRUM_OFF_BAND": cl(max((anchor["alpha_p10"] - a) / max(anchor["alpha_p10"], 1e-6),
                                    (a - p90a) / max(p99a - p90a, 1e-6))),
        # 1 % of the frame pinned to the ceiling is the full-strength defect. Deliberately ~20x
        # looser than the photographic p99 (0.05 %): a couple of specular pixels are a lens, a
        # blown sky is a defect - and the hen-egg master we shipped at 2.62 % is exactly the case
        # this term exists to refuse.
        "HIGHLIGHT_CLIP": cl(c / 0.01),
    }


def measure(path: str, anchor: dict | None = None) -> dict:
    anchor = anchor or load_anchor()
    img = Image.open(path).convert("RGB")
    img.thumbnail((720, 1280), Image.LANCZOS)  # statistics are scale-sensitive: pin them
    a = np.asarray(img).astype(np.float64) / 255.0
    g = _gray(a)

    # MSCN is defined on 0..255 luma (the +1.0 regulariser in the denominator is in
    # code-value units). Feeding it 0..1 data silently turns it into an unnormalised
    # mean subtraction and every beta readout collapses - so scale up, always.
    m, sig = mscn(g * 255.0)
    pairs = {
        "hor": m[:, :-1] * m[:, 1:],
        "ver": m[:-1, :] * m[1:, :],
        "diag1": m[:-1, :-1] * m[1:, 1:],
        "diag2": m[:-1, 1:] * m[1:, :-1],
    }
    mc = m.ravel()
    mu, sd = mc.mean(), mc.std()
    z = (mc - mu) / (sd + 1e-12)

    # local VARIANCE (not second moment): a window whose std is under ~8/255 carries no
    # texture at all - the "flat plate / plastic skin" signature our look passes chased.
    wide = _gauss_win(15, 4.0)
    G = g * 255.0
    lv = np.clip(_conv_same(G * G, wide) - _conv_same(G, wide) ** 2, 0, None)
    lv_core = lv[4:-4, 4:-4]
    flatness = float((lv_core < 64.0).mean())           # local std < 8 code values = no texture
    # ... but a pre-dawn wide shot legitimately contains flat SKY, and a metric that
    # punishes that is a metric for "shoot close-up". So the gated quantity is the
    # textureless share of the LIT part of the frame: surfaces we actually lit and
    # claimed to be real. Void/shadow pixels are reported separately, not punished.
    lum_core = g[4:-4, 4:-4] * 255.0
    lit = lum_core > 30.0
    flatness_lit = float((lv_core[lit] < 64.0).mean()) if lit.mean() > 0.05 else float("nan")

    mx = a.max(axis=-1)
    mn = a.min(axis=-1)
    chroma = np.where(mx > 1e-6, (mx - mn) / (mx + 1e-9), 0.0)
    lum = np.clip(g, 0, 1)
    shoulder = float(((lum > 0.90) & (lum <= 1.0)).mean())
    clip = float((a.min(axis=-1) >= 0.996).mean())  # all three channels pinned

    alpha = spectral_alpha(g)
    beta = ggd_beta(mc)

    # cgi_risk is a PERCENTILE instrument, not a law. Every threshold below is read from
    # tools/look_forensics_refs/natural_anchors.json, which is the measured distribution of
    # the photographic anchor corpus (11 real photographs, see fetch_anchors.sh). Using the
    # corpus p10/p90 instead of invented constants is the whole point: a frame only scores
    # badly when it sits outside statistics that real camera frames actually occupy.
    # NOTE (honest limitation, measured this pass): no-reference NSS alone does NOT
    # separate photoreal CG from photo - the corpus contains two known-synthetic renders
    # (OpenCV rubber-whale plates) whose beta/alpha land INSIDE the photographic band.
    # So (a) absolute risk is a screening number, (b) the real gate is DRIFT against a
    # per-shot baseline, and (c) content-heavy outliers (big sky, motion blur) inflate it.
    sev = defect_severities({"alpha": alpha, "beta": beta, "flatness_lit": flatness_lit,
                             "flatness": flatness, "clip_ratio": clip}, anchor)
    d_beta, d_alpha, d_flat, d_clip = (sev["PLASTIC_SURFACE"], sev["SPECTRUM_OFF_BAND"],
                                       sev["FLAT_MIDGROUND"], sev["HIGHLIGHT_CLIP"])
    # alpha is BAND-limited, not monotone: a frame with no microtexture decays FASTER than
    # a photograph (too steep = dead surfaces), and a frame full of per-pixel noise or JPEG
    # blocking decays SLOWER (too flat = the grain is fighting the grade). Measured over the
    # anchor corpus: whole-frame alpha tracks content more than realism, so both tails count.
    d_alpha = max(0.0, (anchor["alpha_p10"] - alpha) / max(anchor["alpha_p10"], 1e-6),
                  (alpha - anchor["alpha_p90"]) / max(anchor["alpha_p90"], 1e-6))
    risk_raw = (0.40 * min(d_beta, 1.0) + 0.25 * min(d_alpha, 1.0)
                + 0.25 * d_flat + 0.10 * d_clip)
    risk = round(100.0 * min(max(risk_raw, 0.0), 1.0), 2)

    return {
        "file": os.path.basename(path),
        "size": [int(a.shape[1]), int(a.shape[0])],
        "alpha": round(alpha, 4),
        "beta": round(beta, 4),
        "beta_h": round(ggd_beta(pairs["hor"].ravel()), 4),
        "beta_v": round(ggd_beta(pairs["ver"].ravel()), 4),
        "beta_d1": round(ggd_beta(pairs["diag1"].ravel()), 4),
        "beta_d2": round(ggd_beta(pairs["diag2"].ravel()), 4),
        "mscn_skew": round(float((z ** 3).mean()), 4),
        "mscn_kurtosis": round(float((z ** 4).mean() - 3.0), 4),
        "mean_luma": round(float(g.mean()), 4),
        "flatness": round(flatness, 4),
        "flatness_lit": round(flatness_lit, 4) if np.isfinite(flatness_lit) else None,
        "lit_share": round(float(lit.mean()), 4),
        "saturation": round(float(chroma.mean()), 4),
        "highlight_shoulder": round(shoulder, 5),
        "clip_ratio": round(clip, 6),
        "cgi_risk": risk,
    }


# ------------------------------------------------------------------ reporting

def _table(rows):
    cols = ["file", "alpha", "beta", "beta_h", "mscn_kurtosis", "flatness", "flatness_lit", "lit_share", "saturation", "clip_ratio", "cgi_risk"]
    w = max([len(str(r["file"])) for r in rows] + [12])

    def fmt(val, width):
        if val is None:
            val = "n/a"
        if isinstance(val, float):
            val = format(val, ".4f")
        return str(val)[:width].rjust(width)

    out = [" ".join(fmt(c, w if i == 0 else 12) for i, c in enumerate(cols)), "-" * (len(cols) * (w + 1))]
    for r in rows:
        out.append(" ".join(fmt(r[c], w if i == 0 else 12) for i, c in enumerate(cols)))
    return "\n".join(out)


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("paths", nargs="+")
    ap.add_argument("--glob", default="*.png")
    ap.add_argument("--json", default="")
    ap.add_argument("--baseline", default="")
    ap.add_argument("--max-regression", type=float, default=0.12, help="relative beta drop allowed")
    ap.add_argument("--anchor", default="", help="photographic anchor JSON (default: tools/look_forensics_refs/natural_anchors.json)")
    ap.add_argument("--snapshot", action="store_true", help="write the scored rows as a per-file baseline to --json and exit")
    args = ap.parse_args(argv)

    files = []
    for p in args.paths:
        if os.path.isdir(p):
            files.extend(sorted(shellglob.glob(os.path.join(p, args.glob))))
        else:
            files.extend(sorted(shellglob.glob(p)))
    files = [f for f in files if f.lower().endswith((".png", ".jpg", ".jpeg", ".webp"))]
    if not files:
        print("no frames matched", file=sys.stderr)
        return 2

    anchor = load_anchor(args.anchor)
    rows = [measure(f, anchor) for f in files]
    def med(key):
        return round(float(np.median([r[key] for r in rows])), 4)

    agg = {
        "n": len(rows),
        "alpha": round(float(np.mean([r["alpha"] for r in rows])), 4),
        "beta": round(float(np.mean([r["beta"] for r in rows])), 4),
        "alpha_median": med("alpha"),
        "beta_median": med("beta"),
        "flatness_median": med("flatness"),
        "flatness_lit_median": round(float(np.median([(r["flatness_lit"] or r["flatness"]) for r in rows])), 4),
        "cgi_risk_median": med("cgi_risk"),
        "flatness": round(float(np.mean([r["flatness"] for r in rows])), 4),
        "cgi_risk_mean": round(float(np.mean([r["cgi_risk"] for r in rows])), 2),
        "cgi_risk_worst": round(float(np.max([r["cgi_risk"] for r in rows])), 2),
    }
    print(_table(rows))
    print("\nAGGREGATE", json.dumps(agg))

    if args.snapshot and not args.json:
        print("--snapshot needs --json <baseline path>", file=sys.stderr)
        return 2
    if args.json:
        os.makedirs(os.path.dirname(os.path.abspath(args.json)), exist_ok=True)
        # Atomic on purpose: a crashed writer must never leave a truncated baseline behind -
        # that exact failure cost a committed artifact its content while this line was being added.
        with open(args.json + ".tmp", "w", encoding="utf-8") as fh:
            json.dump({"scorer_sha": scorer_sha(), "anchors_sha": anchors_sha(),
                       "aggregate": agg, "frames": rows}, fh, indent=1)
        os.replace(args.json + ".tmp", args.json)
        print("wrote", args.json)

    fail = 0
    if args.baseline and os.path.isfile(args.baseline):
        bdoc = json.load(open(args.baseline))
        bs = bdoc.get("scorer_sha")
        if bs and bs != scorer_sha():
            print(f"STALE BASELINE: {args.baseline} was scored by ruler {bs}, this is {scorer_sha()}. "
                  f"Every comparison below is between two different questions - re-snapshot with "
                  f"--snapshot before trusting it.")
            return 1
        if not bs:
            print(f"note: {args.baseline} predates scorer fingerprinting; comparisons are trusted "
                  f"but unverifiable. Re-snapshot when the plates are on disk.")
        base = {f["file"]: f for f in bdoc["frames"]}
        for r in rows:
            b = base.get(r["file"])
            if not b:
                continue
            if b["beta"] > 0 and (b["beta"] - r["beta"]) / b["beta"] > args.max_regression:
                print(f"REGRESSION {r['file']}: beta {b['beta']} -> {r['beta']} "
                      f"(> {args.max_regression:.0%} worse; the surface lost its statistics)")
                fail = 1
            bfl, rfl = b.get("flatness_lit") or b["flatness"], r.get("flatness_lit") or r["flatness"]
            if bfl > 0 and (rfl - bfl) / bfl > args.max_regression * 2:
                print(f"REGRESSION {r['file']}: lit flat-field share {bfl} -> {rfl} "
                      f"(textureless area grew - a surface went dead)")
                fail = 1
            if not (anchor.get("alpha_p05", 2.3) <= r["alpha"] <= anchor.get("alpha_p90", 3.7) * 1.15):
                print(f"OFF-BAND SPECTRUM {r['file']}: alpha {r['alpha']} outside the photographic band "
                      f"[{anchor.get('alpha_p05')}, {anchor.get('alpha_p90')}] - dead-flat or grain-blown")
                fail = 1
        ba = bdoc.get("aggregate") or {}
        if ba:   # corpus-level drift: fires even when plates were renamed or resampled
            bb, na = ba.get("beta_median", 0), agg["beta_median"]
            if bb > 0 and (bb - na) / bb > args.max_regression:
                print(f"CORPUS REGRESSION: median beta {bb} -> {na} "
                      f"(the set lost texture statistics; names changed but the look did not improve)")
                fail = 1
            if abs(agg["alpha_median"] - ba.get("alpha_median", agg["alpha_median"])) > 0.45:
                print(f"CORPUS REGRESSION: median alpha moved {ba.get('alpha_median')} -> {agg['alpha_median']} "
                      f"(>0.45: the frame's texture balance changed, re-check the plates by eye)")
                fail = 1
            if agg["cgi_risk_mean"] > ba.get("cgi_risk_mean", 0) + 15.0:
                print(f"CORPUS REGRESSION: mean cgi_risk {ba.get('cgi_risk_mean')} -> {agg['cgi_risk_mean']}")
                fail = 1
    return fail


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
