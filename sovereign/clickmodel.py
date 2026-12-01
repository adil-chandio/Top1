#!/usr/bin/env python3
"""
clickmodel.py — thumbnail click model v0, trained on OUR OWN cohort.

    python3 sovereign/clickmodel.py train \
        --metrics sovereign/missions/<id>/s3-thumb-metrics.json \
        --out sovereign/data/clickmodel.json
    python3 sovereign/clickmodel.py score --model sovereign/data/clickmodel.json \
        --image thumb.png --title "FISH?"

Method (the Cengineer00/thumbnail-scorer recipe, MIT, verified 2026-12-01):
label = log2(outlier) where outlier = views / channel-median (already measured
in our ingest files), features = measured thumbnail metrics + title features.
v0 is ridge regression in closed form — numpy only, no ML framework, runs
anywhere sovereign runs. v2 (CLIP embeddings + LightGBM) belongs in CI/Kaggle
and is deliberately NOT here.

Honesty rules:
  * n is tiny (our cohort is 8 thumbnails). The LOOCV number is descriptive,
    not predictive. The model says so in every report it writes.
  * rows without a measured outlier are dropped and counted, never imputed.
  * a score is a packaging input, NOT a decision: it must still clear
    curiosity.py and the safety vetoes before it touches a live thumbnail.

Exit: 0 ok · 1 too few rows · 2 bad input.
"""
from __future__ import annotations

import argparse
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from thumbs import measure  # noqa: E402  sibling instrument, same folder

FEATURES = ["contrast", "bright", "saturation", "colour", "edges", "near_white",
            "aspect", "t_words", "t_chars", "t_question", "t_digit", "t_caps"]

DATA = os.path.join(HERE, "data")


def title_feats(t):
    t = t or ""
    words = [w for w in t.split() if w]
    letters = [c for c in t if c.isalpha()]
    return {
        "t_words": float(len(words)),
        "t_chars": float(len(t)),
        "t_question": 1.0 if "?" in t else 0.0,
        "t_digit": 1.0 if any(c.isdigit() for c in t) else 0.0,
        "t_caps": round(sum(1 for c in letters if c.isupper()) / max(len(letters), 1), 3),
    }


def row_to_xy(r):
    m = {k: float(r[k]) for k in ("contrast", "bright", "saturation", "colour",
                                  "edges", "near_white", "aspect") if r.get(k) is not None}
    m.update(title_feats(r.get("title")))
    try:
        x = [m[k] for k in FEATURES]
    except KeyError as e:
        raise ValueError(f"row missing feature {e}")
    if r.get("outlier") is None or float(r["outlier"]) <= 0:
        raise ValueError("no usable outlier label")
    y = float(np.log2(float(r["outlier"])))
    return x, y


def load_xy(path):
    with open(path) as fh:
        d = json.load(fh)
    rows = d.get("rows") if isinstance(d, dict) else d
    if not isinstance(rows, list):
        raise ValueError("expected {rows: [...]} or a bare list")
    X, y, used, dropped = [], [], 0, 0
    for r in rows:
        try:
            xi, yi = row_to_xy(r)
            X.append(xi)
            y.append(yi)
            used += 1
        except ValueError:
            dropped += 1
    return np.array(X, dtype=np.float64), np.array(y, dtype=np.float64), used, dropped


def fit_ridge(X, y, lam=1.0):
    mu, sd = X.mean(0), np.where(X.std(0) < 1e-9, 1.0, X.std(0))
    Z = (X - mu) / sd
    Zb = np.hstack([np.ones((len(Z), 1)), Z])
    # penalise feature weights only — never the intercept. (Zeroing A[0,0] after
    # adding lam*I would leave the intercept column near-singular: standardised Z
    # has ~zero column sums, so the intercept decouples from everything.)
    pen = lam * np.eye(Zb.shape[1])
    pen[0, 0] = 0.0
    w = np.linalg.solve(Zb.T @ Zb + pen, Zb.T @ y)
    return w, mu, sd


def loocv(X, y, lam=1.0):
    preds = []
    for i in range(len(y)):
        mask = np.ones(len(y), bool)
        mask[i] = False
        w, mu, sd = fit_ridge(X[mask], y[mask], lam)
        z = (X[i] - mu) / sd
        preds.append(float(w[0] + w[1:] @ z))
    preds = np.array(preds)
    ss_res = float(((y - preds) ** 2).sum())
    ss_tot = float(((y - y.mean()) ** 2).sum()) or 1.0
    r = float(np.corrcoef(y, preds)[0, 1]) if len(y) > 2 else 0.0
    return {"r_loocv": round(r, 3), "rmse_loocv": round(float(np.sqrt(ss_res / len(y))), 3),
            "r2_loocv": round(1.0 - ss_res / ss_tot, 3)}


def cmd_train(a):
    try:
        X, y, used, dropped = load_xy(a.metrics)
    except Exception as e:
        print(f"error: {e}", file=sys.stderr)
        return 2
    if used < 4:
        print(f"error: only {used} labelled row(s) — a click model on <4 points is astrology",
              file=sys.stderr)
        return 1
    w, mu, sd = fit_ridge(X, y, lam=a.lam)
    cv = loocv(X, y, lam=a.lam)
    model = {
        "kind": "clickmodel-v0-ridge",
        "trained_at": __import__("datetime").datetime.now(__import__("datetime").timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "features": FEATURES,
        "label": "log2(outlier = views / channel_median)",
        "weights": [round(float(v), 5) for v in w],
        "mean": [round(float(v), 5) for v in mu],
        "std": [round(float(v), 5) for v in sd],
        "n_train": used,
        "n_dropped": dropped,
        "loocv": cv,
        "warning": f"n={used} — descriptive fit on our own cohort, not a general CTR model. "
                   "Every score must still clear curiosity.py + safety vetoes.",
    }
    out = a.out or os.path.join(DATA, "clickmodel.json")
    with open(out, "w") as fh:
        json.dump(model, fh, indent=1)
    print(f"trained on {used} row(s) ({dropped} dropped — no label)")
    print(f"  features: {', '.join(FEATURES)}")
    print(f"  LOOCV:    r={cv['r_loocv']}  rmse={cv['rmse_loocv']}  r2={cv['r2_loocv']}")
    print(f"  model ->  {out}")
    print("  remember: n is tiny. This ranks OUR options; it does not predict the world.")
    return 0


def cmd_score(a):
    try:
        with open(a.model) as fh:
            m = json.load(fh)
    except Exception as e:
        print(f"error: cannot read model: {e}", file=sys.stderr)
        return 2
    if not os.path.exists(a.image):
        print(f"error: no such image: {a.image}", file=sys.stderr)
        return 2
    met = measure(a.image)
    met.update(title_feats(a.title))
    x = np.array([met[k] for k in m["features"]], dtype=np.float64)
    z = (x - np.array(m["mean"])) / np.array(m["std"])
    yhat = float(np.array(m["weights"])[0] + np.array(m["weights"])[1:] @ z)
    out = {
        "image": a.image,
        "title": a.title,
        "predicted_log2_outlier": round(yhat, 3),
        "predicted_outlier_x": round(2.0 ** yhat, 2),
        "n_train": m.get("n_train"),
        "gate": "INPUT ONLY — must still clear curiosity.py and the safety vetoes "
                "before it goes near a live thumbnail",
    }
    print(json.dumps(out, indent=1))
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="thumbnail click model v0 (cohort ridge)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    t = sub.add_parser("train")
    t.add_argument("--metrics", required=True, help="thumbs.py-style {rows:[...]} JSON with outlier labels")
    t.add_argument("--out", default="")
    t.add_argument("--lam", type=float, default=1.0)
    s = sub.add_parser("score")
    s.add_argument("--model", required=True)
    s.add_argument("--image", required=True)
    s.add_argument("--title", default="")
    a = ap.parse_args(argv)
    return cmd_train(a) if a.cmd == "train" else cmd_score(a)


if __name__ == "__main__":
    sys.exit(main())
