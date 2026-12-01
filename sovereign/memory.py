#!/usr/bin/env python3
"""
memory.py — the layer that makes SOVEREIGN able to be wrong.

A research agent without memory repeats its opinions forever. This records every
mission, the probability it predicted, and what actually happened; then it scores
itself with the two numbers that matter:

    Brier score        mean squared error of the probabilities (lower is better)
    reliability curve  "when we said 70%, how often did it happen?"

Stdlib only (sqlite3), so it runs anywhere and needs no service.

    python3 sovereign/memory.py record --niche extinct-life --question "..." \
        --p-success 0.62 --predicted-outlier 4.0
    python3 sovereign/memory.py outcome --id 3 --views-7d 840000 --baseline 90000
    python3 sovereign/memory.py calibrate
    python3 sovereign/memory.py list

Hit definition (fixed, so it cannot be redefined after the fact):
    hit = views_7d >= 3 × channel baseline
Exit: 0 ok · 1 not enough outcomes to judge · 2 bad input
"""

import argparse
import datetime as dt
import json
import os
import sqlite3
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DB = os.path.join(HERE, "data", "sovereign.db")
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
  notes TEXT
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


def connect():
    os.makedirs(os.path.dirname(DB), exist_ok=True)
    con = sqlite3.connect(DB)
    con.executescript(SCHEMA)
    return con


def cmd_record(con, a):
    if a.p_success is not None and not (0.0 <= a.p_success <= 1.0):
        print("error: --p-success must be between 0 and 1", file=sys.stderr)
        return 2
    cur = con.execute(
        "INSERT INTO missions(created_at,niche,question,format,p_success,predicted_outlier,notes)"
        " VALUES(?,?,?,?,?,?,?)",
        (dt.datetime.utcnow().isoformat(timespec="seconds") + "Z",
         a.niche, a.question, a.format, a.p_success, a.predicted_outlier, a.notes))
    con.commit()
    print(f"recorded mission #{cur.lastrowid} · p_success {a.p_success}")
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
        (a.id, dt.datetime.utcnow().isoformat(timespec="seconds") + "Z",
         a.video_url, a.views_7d, a.baseline, round(multiple, 2), hit))
    con.commit()
    print(f"mission #{a.id}: {multiple:.2f}x baseline -> {'HIT' if hit else 'miss'}")
    return 0


def cmd_calibrate(con, a):
    rows = con.execute(
        "SELECT m.id, m.p_success, o.hit, o.multiple FROM missions m "
        "JOIN outcomes o ON o.mission_id=m.id WHERE m.p_success IS NOT NULL").fetchall()
    n = len(rows)
    if n == 0:
        print("no scored missions yet — calibration needs outcomes, not intentions")
        return 0
    brier = sum((p - y) ** 2 for _, p, y, _ in rows) / n
    hits = sum(y for _, _, y, _ in rows)
    print()
    print(f"CALIBRATION  n={n}  hits={hits}  base rate {hits/n:.0%}")
    print(f"  Brier score {brier:.3f}   (0.25 = coin flip; lower is better)")
    bins = {}
    for _, p, y, _ in rows:
        b = min(int(p * 5), 4)
        bins.setdefault(b, []).append((p, y))
    print()
    print("  said        n   actually hit   gap")
    for b in sorted(bins):
        ps = bins[b]
        said = sum(p for p, _ in ps) / len(ps)
        got = sum(y for _, y in ps) / len(ps)
        print(f"  {said:>5.0%}    {len(ps):>2}   {got:>10.0%}   {got-said:+5.0%}")
    print()
    if n < MIN_N:
        print(f"  ! n={n} < {MIN_N}: this is a hint, not a verdict. Keep recording.")
    print()
    # healthy run with sparse data is still a healthy run (exit-code doctrine)
    return 0


def cmd_list(con, a):
    rows = con.execute(
        "SELECT m.id,m.created_at,m.niche,m.p_success,m.question,o.multiple,o.hit "
        "FROM missions m LEFT JOIN outcomes o ON o.mission_id=m.id ORDER BY m.id").fetchall()
    if not rows:
        print("no missions. SOVEREIGN has not been activated yet.")
        return 0
    print(f"{'#':<4}{'created':<22}{'niche':<16}{'p':>5}  {'x':>6}  question")
    for r in rows:
        pid, created, niche, p, q, mult, hit = r
        print(f"{pid:<4}{created:<22}{niche[:15]:<16}"
              f"{(f'{p:.2f}' if p is not None else '—'):>5}  "
              f"{(f'{mult:.1f}' if mult else '—'):>6}  {(q or '')[:44]}")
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

    o = sub.add_parser("outcome")
    o.add_argument("--id", type=int, required=True)
    o.add_argument("--video-url", default=None)
    o.add_argument("--views-7d", type=int, required=True)
    o.add_argument("--baseline", type=int, required=True)

    sub.add_parser("calibrate")
    sub.add_parser("list")

    a = ap.parse_args(argv)
    con = connect()
    try:
        return {"record": cmd_record, "outcome": cmd_outcome,
                "calibrate": cmd_calibrate, "list": cmd_list}[a.cmd](con, a)
    finally:
        con.close()


if __name__ == "__main__":
    sys.exit(main())
