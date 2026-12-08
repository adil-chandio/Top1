#!/usr/bin/env python3
"""
clickmodel.py — thumbnail/title click model v0.5, trained on OUR OWN cohort.

    python3 sovereign/clickmodel.py train \
        --metrics sovereign/missions/<id>/s3-thumb-metrics.json \
        --ingest "sovereign/data/ingest-*.json" \
        --out sovereign/data/clickmodel.json
    python3 sovereign/clickmodel.py score --model sovereign/data/clickmodel.json \
        --image thumb.png --title "FISH?"

Two models, because the data comes in two shapes:
  title_model  every ingest row with a measured outlier — titles are cheap,
               so this one can reach n≈90 and gets stronger with every pull
  thumb_model  the rows that also have measured thumbnail metrics (n=8 today)
Score averages whatever is available and reports each part separately.

Method (the Cengineer00/thumbnail-scorer recipe, MIT, verified 2026-12-01):
label = log2(outlier = views / channel-median), ridge regression in closed
form — numpy only, runs anywhere sovereign runs. CLIP+LightGBM is the CI/Kaggle
v2 and is deliberately NOT here.

Honesty rules:
  * each model reports its own n and its own LOOCV. Tiny n means descriptive,
    not predictive, and the model file says so.
  * rows without a measured outlier are dropped and counted, never imputed.
  * a score is a packaging input, NOT a decision: it must still clear
    curiosity.py and the safety vetoes before it touches a live thumbnail.
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import sys
from datetime import datetime, timezone

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")
sys.path.insert(0, HERE)
from thumbs import measure  # noqa: E402  sibling instrument, same folder

TITLE_FEATURES = ["t_words", "t_chars", "t_question", "t_digit", "t_caps"]
THUMB_FEATURES = ["contrast", "bright", "saturation", "colour", "edges",
                  "near_white", "aspect"] + TITLE_FEATURES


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


def _row_xy(r, feats):
    m = {k: float(r[k]) for k in feats if r.get(k) is not None}
    m.update(title_feats(r.get("title")))
    try:
        x = [m[k] for k in feats]
    except KeyError as e:
        raise ValueError(f"row missing feature {e}")
    if r.get("outlier") is None or float(r["outlier"]) <= 0:
        raise ValueError("no usable outlier label")
    return x, float(np.log2(float(r["outlier"])))


def load_thumb_xy(path):
    with open(path) as fh:
        d = json.load(fh)
    rows = d.get("rows") if isinstance(d, dict) else d
    if not isinstance(rows, list):
        raise ValueError("expected {rows: [...]} or a bare list")
    X, y, used, dropped = [], [], 0, 0
    for r in rows:
        try:
            xi, yi = _row_xy(r, THUMB_FEATURES)
            X.append(xi)
            y.append(yi)
            used += 1
        except ValueError:
            dropped += 1
    return np.array(X, dtype=np.float64), np.array(y, dtype=np.float64), used, dropped


def load_title_xy(ingest_glob):
    X, y, seen, dropped = [], [], set(), 0
    for p in sorted(glob.glob(ingest_glob)):
        with open(p) as fh:
            d = json.load(fh)
        for r in d.get("videos", []):
            vid = r.get("video_id")
            if not vid or vid in seen:
                continue
            seen.add(vid)
            try:
                xi, yi = _row_xy(r, TITLE_FEATURES)
                X.append(xi)
                y.append(yi)
            except ValueError:
                dropped += 1
    return np.array(X, dtype=np.float64), np.array(y, dtype=np.float64), len(y), dropped


def fit_ridge(X, y, lam=1.0):
    mu, sd = X.mean(0), np.where(X.std(0) < 1e-9, 1.0, X.std(0))
    Z = (X - mu) / sd
    Zb = np.hstack([np.ones((len(Z), 1)), Z])
    # penalise feature weights only — never the intercept. (Zeroing A[0,0] after
    # adding lam*I leaves the intercept column near-singular: standardised Z has
    # ~zero column sums, so the intercept decouples from everything.)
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


def train_part(X, y, feats, lam, used, dropped, label):
    if used < 4:
        raise SystemExit(f"error: {label}: only {used} labelled row(s) — under 4 points is astrology")
    w, mu, sd = fit_ridge(X, y, lam)
    return {"features": feats, "label": label,
            "weights": [round(float(v), 5) for v in w],
            "mean": [round(float(v), 5) for v in mu],
            "std": [round(float(v), 5) for v in sd],
            "n_train": used, "n_dropped": dropped, "loocv": loocv(X, y, lam)}


def cmd_train(a):
    model = {
        "kind": "clickmodel-v0.5-ridge",
        "trained_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "label": "log2(outlier = views / channel_median)",
        "warning": "cohort models — descriptive rankings of OUR options, not general CTR predictors. "
                   "Every score must still clear curiosity.py + safety vetoes.",
    }
    try:
        X, y, used, dropped = load_thumb_xy(a.metrics)
        model["thumb_model"] = train_part(X, y, THUMB_FEATURES, a.lam, used, dropped, model["label"])
        print(f"thumb_model : {used} rows ({dropped} dropped) · "
              f"LOOCV {model['thumb_model']['loocv']}")
    except FileNotFoundError:
        print("thumb_model : skipped (no --metrics file)")
    if a.ingest:
        X, y, used, dropped = load_title_xy(a.ingest)
        model["title_model"] = train_part(X, y, TITLE_FEATURES, a.lam, used, dropped, model["label"])
        print(f"title_model : {used} rows ({dropped} dropped, all ingest files) · "
              f"LOOCV {model['title_model']['loocv']}")
    if "thumb_model" not in model and "title_model" not in model:
        print("error: nothing trained", file=sys.stderr)
        return 2
    out = a.out or os.path.join(DATA, "clickmodel.json")
    with open(out, "w") as fh:
        json.dump(model, fh, indent=1)
    print(f"model -> {out}")
    return 0


def _predict(part, x):
    z = (x - np.array(part["mean"])) / np.array(part["std"])
    w = np.array(part["weights"])
    return float(w[0] + w[1:] @ z)


def cmd_score(a):
    try:
        with open(a.model) as fh:
            m = json.load(fh)
    except Exception as e:
        print(f"error: cannot read model: {e}", file=sys.stderr)
        return 2
    tf = title_feats(a.title)
    preds = {}
    if "title_model" in m:
        p = m["title_model"]
        preds["title"] = round(_predict(p, np.array([tf[k] for k in p["features"]])), 3)
    if a.image:
        if not os.path.exists(a.image):
            print(f"error: no such image: {a.image}", file=sys.stderr)
            return 2
        if "thumb_model" in m:
            p = m["thumb_model"]
            met = measure(a.image)
            met.update(tf)
            preds["thumb"] = round(_predict(p, np.array([met[k] for k in p["features"]])), 3)
    if not preds:
        print("error: no model part can score this input", file=sys.stderr)
        return 2
    yhat = sum(preds.values()) / len(preds)
    out = {
        "image": a.image or None,
        "title": a.title,
        "parts": preds,
        "predicted_log2_outlier": round(yhat, 3),
        "predicted_outlier_x": round(2.0 ** yhat, 2),
        "gate": "INPUT ONLY — must still clear curiosity.py and the safety vetoes "
                "before it goes near a live thumbnail",
    }
    print(json.dumps(out, indent=1))
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="cohort click model (title + thumb ridge)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    t = sub.add_parser("train")
    t.add_argument("--metrics", default="", help="thumbs.py-style {rows:[...]} with outlier labels")
    t.add_argument("--ingest", default="", help="glob of ingest files — trains the title model")
    t.add_argument("--out", default="")
    t.add_argument("--lam", type=float, default=1.0)
    s = sub.add_parser("score")
    s.add_argument("--model", required=True)
    s.add_argument("--image", default="")
    s.add_argument("--title", default="")
    a = ap.parse_args(argv)
    return cmd_train(a) if a.cmd == "train" else cmd_score(a)


if __name__ == "__main__":
    sys.exit(main())
