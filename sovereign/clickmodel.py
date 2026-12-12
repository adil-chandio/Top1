#!/usr/bin/env python3
"""
clickmodel.py — thumbnail/title click model (v0.6 calibrated ridge + ranker).

    python3 sovereign/clickmodel.py train \
        --metrics sovereign/missions/<id>/s3-thumb-metrics.json \
        --ingest "sovereign/data/ingest-*.json" \
        --tune-lam --out sovereign/data/clickmodel.json
    python3 sovereign/clickmodel.py score --model sovereign/data/clickmodel.json \
        --image thumb.png --title "FISH?"
    python3 sovereign/clickmodel.py rank --model sovereign/data/clickmodel.json \
        --titles "57,000-Year-Old Meal Inside Her|Her Last Meal Stayed Frozen" \
        --images thumb-B-final.png,thumb-B-clean.png

Two calibrated ridge models trained on OUR OWN cohort:
  title_model  every ingest row with measured outlier (title shape + curiosity concreteness/gap)
  thumb_model  rows with measured thumbnail forensics (full-res + 168x94 mobile saliency)

Exit: 0 ok · 2 bad input.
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
from curiosity import concreteness as cur_concreteness, gap_present as cur_gap  # noqa: E402
from thumbs import measure  # noqa: E402

TITLE_FEATURES = ["t_words", "t_chars", "t_question", "t_digit", "t_caps"]
TITLE_FEATURES_V2 = TITLE_FEATURES + ["t_conc", "t_gap"]

THUMB_BASE_FEATURES = [
    "contrast", "bright", "saturation", "colour", "edges", "near_white", "aspect",
]
THUMB_V2_EXTRAS = [
    "contrast_168x94", "focal_isolation", "hue_contrast_bg_fg", "legibility_ratio",
]
THUMB_FEATURES = THUMB_BASE_FEATURES + TITLE_FEATURES
THUMB_FEATURES_V2 = THUMB_BASE_FEATURES + THUMB_V2_EXTRAS + TITLE_FEATURES_V2

LAM_GRID = (0.3, 1.0, 3.0, 10.0, 30.0)


def title_feats(t):
    t = t or ""
    words = [w for w in t.split() if w]
    letters = [c for c in t if c.isalpha()]
    conc, _hits, _raw = cur_concreteness(t)
    return {
        "t_words": float(len(words)),
        "t_chars": float(len(t)),
        "t_question": 1.0 if "?" in t else 0.0,
        "t_digit": 1.0 if any(c.isdigit() for c in t) else 0.0,
        "t_caps": round(sum(1 for c in letters if c.isupper()) / max(len(letters), 1), 3),
        "t_conc": float(conc),
        "t_gap": 1.0 if cur_gap(t) else 0.0,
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
    with open(path, encoding="utf-8") as fh:
        d = json.load(fh)
    rows = d.get("rows") if isinstance(d, dict) else d
    if not isinstance(rows, list):
        raise ValueError("expected {rows: [...]} or a bare list")

    # Use enriched V2 features if all valid outlier rows carry them
    labelled = [r for r in rows if r.get("outlier") and float(r["outlier"]) > 0]
    use_v2 = bool(labelled) and all(all(r.get(k) is not None for k in THUMB_V2_EXTRAS) for r in labelled)
    feats = THUMB_FEATURES_V2 if use_v2 else THUMB_FEATURES

    X, y, used, dropped = [], [], 0, 0
    for r in rows:
        try:
            xi, yi = _row_xy(r, feats)
            X.append(xi)
            y.append(yi)
            used += 1
        except ValueError:
            dropped += 1
    return np.array(X, dtype=np.float64), np.array(y, dtype=np.float64), used, dropped, feats


def load_title_xy(ingest_glob, use_v2=True):
    feats = TITLE_FEATURES_V2 if use_v2 else TITLE_FEATURES
    X, y, seen, dropped = [], [], set(), 0
    for p in sorted(glob.glob(ingest_glob)):
        with open(p, encoding="utf-8") as fh:
            d = json.load(fh)
        for r in d.get("videos", []):
            vid = r.get("video_id")
            if not vid or vid in seen:
                continue
            seen.add(vid)
            try:
                xi, yi = _row_xy(r, feats)
                X.append(xi)
                y.append(yi)
            except ValueError:
                dropped += 1
    return np.array(X, dtype=np.float64), np.array(y, dtype=np.float64), len(y), dropped, feats


def fit_ridge(X, y, lam=1.0):
    mu, sd = X.mean(0), np.where(X.std(0) < 1e-9, 1.0, X.std(0))
    Z = (X - mu) / sd
    Zb = np.hstack([np.ones((len(Z), 1)), Z])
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
    if len(y) > 2 and preds.std() > 1e-9 and y.std() > 1e-9:
        r = float(np.corrcoef(y, preds)[0, 1])
    else:
        r = 0.0
    return {
        "r_loocv": round(r, 3),
        "rmse_loocv": round(float(np.sqrt(ss_res / len(y))), 3),
        "r2_loocv": round(1.0 - ss_res / ss_tot, 3),
    }


def tune_lambda(X, y, grid=LAM_GRID):
    best_lam = 1.0
    best_cv = None
    for lam in grid:
        cv = loocv(X, y, lam=lam)
        if best_cv is None or cv["rmse_loocv"] < best_cv["rmse_loocv"]:
            best_cv = cv
            best_lam = lam
    return best_lam, best_cv


def train_part(X, y, feats, lam, used, dropped, label, tune=False):
    if used < 4:
        raise SystemExit(f"error: {label}: only {used} labelled row(s) — under 4 points is astrology")
    if tune:
        lam, cv = tune_lambda(X, y)
    else:
        cv = loocv(X, y, lam)
    w, mu, sd = fit_ridge(X, y, lam)
    return {
        "features": feats,
        "label": label,
        "lam": lam,
        "weights": [round(float(v), 5) for v in w],
        "mean": [round(float(v), 5) for v in mu],
        "std": [round(float(v), 5) for v in sd],
        "n_train": used,
        "n_dropped": dropped,
        "loocv": cv,
    }


def cmd_train(a):
    model = {
        "kind": "clickmodel-v0.6-ridge",
        "trained_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "label": "log2(outlier = views / channel_median)",
        "warning": "cohort models — descriptive rankings of OUR options, not general CTR predictors. "
                   "Every score must still clear curiosity.py + 168x94 mobile checks + safety vetoes.",
    }
    if a.metrics:
        try:
            X, y, used, dropped, tfeats = load_thumb_xy(a.metrics)
            model["thumb_model"] = train_part(
                X, y, tfeats, a.lam, used, dropped, model["label"], tune=a.tune_lam
            )
            print(
                f"thumb_model : {used} rows ({dropped} dropped, lam={model['thumb_model']['lam']}) · "
                f"LOOCV {model['thumb_model']['loocv']}"
            )
        except FileNotFoundError:
            print("thumb_model : skipped (no --metrics file)")
    if a.ingest:
        X, y, used, dropped, qfeats = load_title_xy(a.ingest, use_v2=True)
        model["title_model"] = train_part(
            X, y, qfeats, a.lam, used, dropped, model["label"], tune=a.tune_lam
        )
        print(
            f"title_model : {used} rows ({dropped} dropped, lam={model['title_model']['lam']}) · "
            f"LOOCV {model['title_model']['loocv']}"
        )
    if "thumb_model" not in model and "title_model" not in model:
        print("error: nothing trained", file=sys.stderr)
        return 2
    out = a.out or os.path.join(DATA, "clickmodel.json")
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(model, fh, indent=1)
    print(f"model -> {out}")
    return 0


def _predict(part, x):
    z = (x - np.array(part["mean"])) / np.array(part["std"])
    w = np.array(part["weights"])
    return float(w[0] + w[1:] @ z)


def score_pair(model, title="", image_path=""):
    tf = title_feats(title)
    preds = {}
    if "title_model" in model and title:
        p = model["title_model"]
        preds["title"] = round(_predict(p, np.array([tf[k] for k in p["features"]])), 3)
    thumb_info = None
    if image_path:
        if not os.path.exists(image_path):
            raise FileNotFoundError(image_path)
        thumb_info = measure(image_path)
        if "thumb_model" in model:
            p = model["thumb_model"]
            met = dict(thumb_info)
            met.update(tf)
            preds["thumb"] = round(_predict(p, np.array([met[k] for k in p["features"]])), 3)
    if not preds:
        raise ValueError("no model part can score this input")
    yhat = sum(preds.values()) / len(preds)
    return {
        "image": image_path or None,
        "title": title,
        "parts": preds,
        "predicted_log2_outlier": round(yhat, 3),
        "predicted_outlier_x": round(2.0 ** yhat, 2),
        "curiosity": {"concreteness": tf["t_conc"], "gap_present": bool(tf["t_gap"])},
        "mobile_168x94": (
            {
                "pass": thumb_info["mobile_pass"],
                "contrast_168": thumb_info["contrast_168x94"],
                "issues": thumb_info["issues"],
            }
            if thumb_info
            else None
        ),
        "gate": "INPUT ONLY — must clear curiosity.py, mobile 168x94, and safety vetoes",
    }


def cmd_score(a):
    try:
        with open(a.model, encoding="utf-8") as fh:
            m = json.load(fh)
        out = score_pair(m, title=a.title, image_path=a.image)
    except Exception as e:  # noqa: BLE001
        print(f"error: {e}", file=sys.stderr)
        return 2
    print(json.dumps(out, indent=1))
    return 0


def cmd_rank(a):
    try:
        with open(a.model, encoding="utf-8") as fh:
            m = json.load(fh)
    except Exception as e:  # noqa: BLE001
        print(f"error: cannot read model: {e}", file=sys.stderr)
        return 2
    titles = [t.strip() for t in (a.titles or "").split("|") if t.strip()] or [""]
    images = [i.strip() for i in (a.images or "").split(",") if i.strip()] or [""]
    ranked = []
    for title in titles:
        for img in images:
            try:
                res = score_pair(m, title=title, image_path=img)
                ranked.append(res)
            except Exception as e:  # noqa: BLE001
                print(f"error scoring ({title}, {img}): {e}", file=sys.stderr)
                return 2
    ranked.sort(key=lambda r: (
        1 if (r.get("mobile_168x94") is None or r["mobile_168x94"]["pass"]) else 0,
        r["predicted_log2_outlier"],
    ), reverse=True)
    if a.json:
        print(json.dumps({"ranked": ranked}, indent=1))
    else:
        print("\nCLICKMODEL RANKING\n")
        for i, r in enumerate(ranked, 1):
            mob = "pass" if not r["mobile_168x94"] else ("PASS" if r["mobile_168x94"]["pass"] else "FAIL")
            print(
                f"  #{i}  {r['predicted_outlier_x']:>6.2f}x (log2={r['predicted_log2_outlier']:+.2f})  "
                f"mob={mob}  conc={r['curiosity']['concreteness']:.2f}  "
                f"| {r['title'][:42]}  {os.path.basename(r['image'] or '')}"
            )
        print()
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="cohort click model (title + thumb ridge)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    t = sub.add_parser("train")
    t.add_argument("--metrics", default="", help="thumbs.py-style {rows:[...]} with outlier labels")
    t.add_argument("--ingest", default="", help="glob of ingest files — trains the title model")
    t.add_argument("--out", default="")
    t.add_argument("--lam", type=float, default=1.0)
    t.add_argument("--tune-lam", action="store_true", help="auto-tune ridge lambda by LOOCV")

    s = sub.add_parser("score")
    s.add_argument("--model", required=True)
    s.add_argument("--image", default="")
    s.add_argument("--title", default="")

    r = sub.add_parser("rank")
    r.add_argument("--model", required=True)
    r.add_argument("--titles", default="", help="pipe-separated candidate titles")
    r.add_argument("--images", default="", help="comma-separated image paths")
    r.add_argument("--json", action="store_true")

    a = ap.parse_args(argv)
    if a.cmd == "train":
        return cmd_train(a)
    if a.cmd == "rank":
        return cmd_rank(a)
    return cmd_score(a)


if __name__ == "__main__":
    sys.exit(main())
