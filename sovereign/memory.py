#!/usr/bin/env python3
"""
memory.py — closed-loop learning & calibration for SOVEREIGN.

Records every mission brief, the predicted probability & outlier multiple,
curiosity/novelty/claim scores, and real 7-day outcomes. Then scores itself
with Brier score, calibration reliability bins, signed overconfidence bias,
and a suggested Newton threshold adjustment.

Stdlib only (sqlite3).

    python3 sovereign/memory.py record --niche extinct-life --question "..." --p-success 0.62
    python3 sovereign/memory.py sync                          # ingest briefs + s4-audits
    python3 sovereign/memory.py outcome --id 3 --views-7d 840000 --baseline 90000
    python3 sovereign/memory.py calibrate [--json]
    python3 sovereign/memory.py list [--json]

Hit definition (fixed): views_7d >= 3 * channel baseline.
Exit: 0 ok · 2 bad input.
"""

import argparse
import datetime as dt
import glob
import json
import os
import sqlite3
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DB = os.path.join(HERE, "data", "sovereign.db")
MISSIONS_DIR = os.path.join(HERE, "missions")
OUT_DIR = os.path.join(HERE, "out")
HIT_MULTIPLE = 3.0
MIN_N = 10

SCHEMA = """
CREATE TABLE IF NOT EXISTS missions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  niche TEXT NOT NULL,
  question TEXT,
  format TEXT,
  p_success REAL,
  predicted_outlier REAL,
  notes TEXT,
  mission_id TEXT,
  brief_path TEXT,
  claim_confidence REAL,
  curiosity_score REAL,
  novelty_distance REAL
);
CREATE TABLE IF NOT EXISTS outcomes (
  mission_id INTEGER PRIMARY KEY REFERENCES missions(id),
  recorded_at TEXT NOT NULL,
  video_url TEXT,
  views_7d INTEGER,
  baseline INTEGER,
  multiple REAL,
  hit INTEGER
);
"""

MIGRATIONS = [
    ("mission_id", "TEXT"),
    ("brief_path", "TEXT"),
    ("claim_confidence", "REAL"),
    ("curiosity_score", "REAL"),
    ("novelty_distance", "REAL"),
]


def _utc_now():
    return dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def connect(db_path=None):
    target = db_path or DB
    os.makedirs(os.path.dirname(target), exist_ok=True)
    con = sqlite3.connect(target)
    con.executescript(SCHEMA)
    existing = {row[1] for row in con.execute("PRAGMA table_info(missions)").fetchall()}
    for col, col_type in MIGRATIONS:
        if col not in existing:
            con.execute(f"ALTER TABLE missions ADD COLUMN {col} {col_type}")
    con.commit()
    return con


def _estimate_p_success(claim_conf, curiosity_band, novelty_dist):
    """Conservative baseline estimate from structural gates if user didn't pass p_success."""
    p = 0.45
    if claim_conf is not None:
        p += 0.15 * (claim_conf - 0.5)
    if curiosity_band == "OPTIMAL":
        p += 0.08
    elif curiosity_band in ("TOO_CONCRETE", "TOO_VAGUE"):
        p -= 0.06
    if novelty_dist is not None and novelty_dist >= 0.45:
        p += 0.05
    return round(max(0.05, min(0.95, p)), 3)


def sync_from_disk(con, missions_dir=None, out_dir=None):
    """Idempotently sync missions/*/s4-audit.json and out/*.brief.json into SQLite."""
    mdir_root = missions_dir or MISSIONS_DIR
    odir_root = out_dir or OUT_DIR
    briefs_by_mid = {}
    for bp in sorted(glob.glob(os.path.join(odir_root, "*.brief.json"))):
        try:
            with open(bp, encoding="utf-8") as fh:
                bd = json.load(fh)
            if bd.get("mission_id"):
                briefs_by_mid[bd["mission_id"]] = (bp, bd)
        except Exception:  # noqa: BLE001
            continue

    known = {
        r[0] for r in con.execute("SELECT mission_id FROM missions WHERE mission_id IS NOT NULL").fetchall()
    }
    added = 0
    for st_path in sorted(glob.glob(os.path.join(mdir_root, "*", "state.json"))):
        try:
            with open(st_path, encoding="utf-8") as fh:
                st = json.load(fh)
        except Exception:  # noqa: BLE001
            continue
        mid = st.get("id") or os.path.basename(os.path.dirname(st_path))
        if mid in known:
            continue
        mdir = os.path.dirname(st_path)
        audit = {}
        ap_path = os.path.join(mdir, "s4-audit.json")
        if os.path.exists(ap_path):
            try:
                with open(ap_path, encoding="utf-8") as fh:
                    audit = json.load(fh)
            except Exception:  # noqa: BLE001
                audit = {}
        bp, bd = briefs_by_mid.get(mid, (None, {}))
        if not audit and not bd:
            continue

        claim_conf = bd.get("claim_confidence")
        if claim_conf is None and audit.get("claims"):
            verdicts = (audit["claims"].get("verdicts") or {})
            if verdicts:
                claim_conf = round(sum(1 for v in verdicts.values() if v == "supported") / len(verdicts), 2)

        nov_dist = audit.get("novelty_distance")
        cur_score = audit.get("curiosity_score")
        question = bd.get("title") or ((audit.get("teardown") or {}).get("title") or "")
        p_est = _estimate_p_success(claim_conf, audit.get("curiosity_band"), nov_dist)

        con.execute(
            "INSERT INTO missions(created_at,niche,question,format,p_success,predicted_outlier,"
            "notes,mission_id,brief_path,claim_confidence,curiosity_score,novelty_distance)"
            " VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                st.get("created_at") or _utc_now(),
                st.get("niche") or "unknown",
                question,
                st.get("format") or audit.get("format") or "short",
                p_est,
                None,
                "synced from disk",
                mid,
                bp,
                claim_conf,
                cur_score,
                nov_dist,
            ),
        )
        known.add(mid)
        added += 1
    con.commit()
    return added


def cmd_record(con, a):
    if a.p_success is not None and not (0.0 <= a.p_success <= 1.0):
        print("error: --p-success must be between 0 and 1", file=sys.stderr)
        return 2
    cur = con.execute(
        "INSERT INTO missions(created_at,niche,question,format,p_success,predicted_outlier,"
        "notes,mission_id,brief_path,claim_confidence,curiosity_score,novelty_distance)"
        " VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
        (
            _utc_now(), a.niche, a.question, a.format, a.p_success, a.predicted_outlier,
            a.notes, a.mission_id, a.brief_path, a.claim_confidence,
            a.curiosity_score, a.novelty_distance,
        ),
    )
    con.commit()
    print(f"recorded mission #{cur.lastrowid} · p_success {a.p_success}")
    return 0


def cmd_sync(con, a):
    added = sync_from_disk(con)
    if getattr(a, "json", False):
        print(json.dumps({"synced_added": added}, indent=1))
    else:
        print(f"synced {added} new mission(s) into {DB}")
    return 0


def cmd_outcome(con, a):
    row = con.execute("SELECT id FROM missions WHERE id=?", (a.id,)).fetchone()
    if not row:
        print(f"error: mission #{a.id} does not exist", file=sys.stderr)
        return 2
    if a.baseline <= 0:
        print("error: --baseline must be > 0", file=sys.stderr)
        return 2
    multiple = a.views_7d / a.baseline
    hit = 1 if multiple >= HIT_MULTIPLE else 0
    con.execute(
        "INSERT OR REPLACE INTO outcomes(mission_id,recorded_at,video_url,views_7d,baseline,multiple,hit)"
        " VALUES(?,?,?,?,?,?,?)",
        (a.id, _utc_now(), a.video_url, a.views_7d, a.baseline, round(multiple, 2), hit),
    )
    con.commit()
    print(f"mission #{a.id}: {multiple:.2f}x baseline -> {'HIT' if hit else 'miss'}")
    return 0


def compute_calibration(con):
    rows = con.execute(
        "SELECT m.id, m.p_success, o.hit, o.multiple FROM missions m "
        "JOIN outcomes o ON o.mission_id=m.id WHERE m.p_success IS NOT NULL"
    ).fetchall()
    n = len(rows)
    if n == 0:
        return {"n": 0, "hits": 0, "base_rate": None, "brier": None, "bias": None,
                "newton_delta": 0.0, "bins": [], "sufficient_n": False}
    brier = sum((p - y) ** 2 for _, p, y, _ in rows) / n
    hits = sum(y for _, _, y, _ in rows)
    mean_p = sum(p for _, p, _, _ in rows) / n
    base_rate = hits / n
    bias = mean_p - base_rate  # positive = overconfident

    bins_map = {}
    for _, p, y, _ in rows:
        b = min(int(p * 5), 4)
        bins_map.setdefault(b, []).append((p, y))
    bins = []
    for b in sorted(bins_map):
        ps = bins_map[b]
        said = sum(p for p, _ in ps) / len(ps)
        got = sum(y for _, y in ps) / len(ps)
        bins.append({
            "bin": b, "n": len(ps), "said": round(said, 3),
            "got": round(got, 3), "gap": round(got - said, 3),
        })

    # Damped Newton-style adjustment to predicted outlier / confidence threshold when n >= MIN_N
    newton_delta = 0.0
    if n >= MIN_N and abs(bias) >= 0.08:
        newton_delta = round(-0.5 * bias, 3)

    return {
        "n": n,
        "hits": hits,
        "base_rate": round(base_rate, 3),
        "brier": round(brier, 4),
        "mean_predicted": round(mean_p, 3),
        "bias": round(bias, 3),
        "newton_delta": newton_delta,
        "bins": bins,
        "sufficient_n": n >= MIN_N,
    }


def cmd_calibrate(con, a):
    cal = compute_calibration(con)
    if getattr(a, "json", False):
        print(json.dumps(cal, indent=1))
        return 0
    if cal["n"] == 0:
        print("no scored missions yet — calibration needs outcomes, not intentions")
        return 0
    print()
    print(f"CALIBRATION  n={cal['n']}  hits={cal['hits']}  base rate {cal['base_rate']:.0%}")
    print(f"  Brier score {cal['brier']:.3f}   (0.25 = coin flip; lower is better)")
    print(f"  bias        {cal['bias']:+.3f}   (positive = overconfident)")
    if cal["newton_delta"]:
        print(f"  newton_adj  {cal['newton_delta']:+.3f}   (recommended probability shift)")
    print()
    print("  said        n   actually hit   gap")
    for b in cal["bins"]:
        print(f"  {b['said']:>5.0%}    {b['n']:>2}   {b['got']:>10.0%}   {b['gap']:+5.0%}")
    print()
    if not cal["sufficient_n"]:
        print(f"  ! n={cal['n']} < {MIN_N}: this is a hint, not a verdict. Keep recording.")
    print()
    return 0


def cmd_list(con, a):
    rows = con.execute(
        "SELECT m.id,m.created_at,m.niche,m.format,m.p_success,m.question,"
        "m.mission_id,m.claim_confidence,o.multiple,o.hit "
        "FROM missions m LEFT JOIN outcomes o ON o.mission_id=m.id ORDER BY m.id"
    ).fetchall()
    if getattr(a, "json", False):
        items = [
            {
                "id": r[0], "created_at": r[1], "niche": r[2], "format": r[3],
                "p_success": r[4], "question": r[5], "mission_id": r[6],
                "claim_confidence": r[7], "multiple": r[8], "hit": r[9],
            }
            for r in rows
        ]
        print(json.dumps({"count": len(items), "missions": items}, indent=1))
        return 0
    if not rows:
        print("no missions. SOVEREIGN has not been activated yet.")
        return 0
    print(f"{'#':<4}{'created':<22}{'niche':<16}{'p':>5}  {'x':>6}  question")
    for r in rows:
        pid, created, niche, _fmt, p, q, _mid, _cc, mult, _hit = r
        print(
            f"{pid:<4}{created:<22}{niche[:15]:<16}"
            f"{(f'{p:.2f}' if p is not None else '—'):>5}  "
            f"{(f'{mult:.1f}' if mult else '—'):>6}  {(q or '')[:44]}"
        )
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="SOVEREIGN memory + calibration")
    sub = ap.add_subparsers(dest="cmd", required=True)

    r = sub.add_parser("record")
    r.add_argument("--niche", required=True)
    r.add_argument("--question", default="")
    r.add_argument("--format", default="short")
    r.add_argument("--p-success", type=float, default=None,
                   help="our predicted probability of hitting 3x baseline")
    r.add_argument("--predicted-outlier", type=float, default=None)
    r.add_argument("--notes", default=None)
    r.add_argument("--mission-id", default=None)
    r.add_argument("--brief-path", default=None)
    r.add_argument("--claim-confidence", type=float, default=None)
    r.add_argument("--curiosity-score", type=float, default=None)
    r.add_argument("--novelty-distance", type=float, default=None)

    sy = sub.add_parser("sync")
    sy.add_argument("--json", action="store_true")

    o = sub.add_parser("outcome")
    o.add_argument("--id", type=int, required=True)
    o.add_argument("--video-url", default=None)
    o.add_argument("--views-7d", type=int, required=True)
    o.add_argument("--baseline", type=int, required=True)

    c = sub.add_parser("calibrate")
    c.add_argument("--json", action="store_true")

    ls = sub.add_parser("list")
    ls.add_argument("--json", action="store_true")

    a = ap.parse_args(argv)
    con = connect()
    try:
        return {
            "record": cmd_record,
            "sync": cmd_sync,
            "outcome": cmd_outcome,
            "calibrate": cmd_calibrate,
            "list": cmd_list,
        }[a.cmd](con, a)
    finally:
        con.close()


if __name__ == "__main__":
    sys.exit(main())
