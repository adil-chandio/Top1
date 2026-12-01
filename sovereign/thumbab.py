#!/usr/bin/env python3
"""
thumbab.py — the S4→S7 loop closer. DIY thumbnail/title rotation tests.

    python3 sovereign/thumbab.py plan --video dQw4w9WgXcQ \
        --variants thumb-A.png,thumb-B.png,thumb-C.png --window-hours 24
    python3 sovereign/thumbab.py report --plan plan.json --fixture windows.json
    python3 sovereign/thumbab.py rotate --plan plan.json     # live; needs OAuth

The decision rule is YouTube's own Test & Compare rule (grade-B platform
behaviour, verified 2026-12-01): the winner is picked on WATCH-TIME SHARE,
not CTR. CTR is reported as a secondary signal only.

Honesty rules this tool obeys:
  * sequential rotation is a WEAKER test than native Test & Compare (day-of-week
    and trend confounds). With <=3 variants prefer YouTube Studio's own
    Test & Compare. Say so out loud — this tool does not pretend otherwise.
  * a winner is declared only when the watch-time-share leader has a clear
    margin AND enough impressions. Otherwise the verdict is "inconclusive".
  * no numbers are ever invented: report reads measured rows or refuses.

Exit: 0 ok/declared · 1 inconclusive · 2 bad input or missing credentials.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")

MIN_IMPRESSIONS = 1000       # below this, "winner" is noise
WIN_MARGIN_PP = 5.0          # watch-time-share lead, percentage points


def now():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def cmd_plan(a):
    variants = [v.strip() for v in (a.variants or "").split(",") if v.strip()]
    if len(variants) < 2:
        print("error: need at least 2 variants", file=sys.stderr)
        return 2
    plan = {
        "kind": "thumbab-plan",
        "created_at": now(),
        "video": a.video,
        "window_hours": a.window_hours,
        "variants": [{"id": f"v{i+1}", "file": v} for i, v in enumerate(variants)],
        "decision_rule": f"watch-time share leader with >={WIN_MARGIN_PP}pp margin "
                         f"and >= {MIN_IMPRESSIONS} impressions; CTR secondary",
        "warning": "sequential rotation is weaker than native Test & Compare "
                   "(<=3 variants: prefer YouTube Studio Test & Compare)",
    }
    path = a.out or os.path.join(DATA, "thumbab-plan.json")
    with open(path, "w") as fh:
        json.dump(plan, fh, indent=1)
    print(f"plan: {len(variants)} variant(s) x {a.window_hours}h windows -> {path}")
    if len(variants) > 3:
        print("note: >3 variants is exactly where this tool earns its keep "
              "(native Test & Compare caps at 3) — but windows are sequential, so "
              "run at least 2 full rotations before trusting the ranking.")
    return 0


def _load_rows(path):
    with open(path) as fh:
        d = json.load(fh)
    rows = d.get("windows") or d.get("rows") or d
    if not isinstance(rows, list) or not rows:
        raise ValueError("no measurement rows found")
    for r in rows:
        for k in ("variant", "impressions", "views", "watch_time_min"):
            if k not in r:
                raise ValueError(f"row missing {k}: {r}")
    return rows


def decide(rows):
    """Aggregate per variant, apply the watch-time-share rule."""
    agg = {}
    for r in rows:
        v = r["variant"]
        s = agg.setdefault(v, {"variant": v, "impressions": 0, "views": 0,
                               "watch_time_min": 0.0, "windows": 0})
        s["impressions"] += int(r["impressions"])
        s["views"] += int(r["views"])
        s["watch_time_min"] += float(r["watch_time_min"])
        s["windows"] += 1
    total_wt = sum(s["watch_time_min"] for s in agg.values()) or 1.0
    total_imp = sum(s["impressions"] for s in agg.values())
    for s in agg.values():
        s["watch_share_pct"] = round(100.0 * s["watch_time_min"] / total_wt, 2)
        s["ctr_pct"] = round(100.0 * s["views"] / max(s["impressions"], 1), 2)
    ranked = sorted(agg.values(), key=lambda s: -s["watch_share_pct"])
    verdict, winner, margin = "inconclusive", None, None
    if total_imp >= MIN_IMPRESSIONS and len(ranked) >= 2:
        margin = round(ranked[0]["watch_share_pct"] - ranked[1]["watch_share_pct"], 2)
        if margin >= WIN_MARGIN_PP:
            verdict, winner = "winner", ranked[0]["variant"]
    return {
        "verdict": verdict,
        "winner": winner,
        "margin_pp": margin,
        "total_impressions": total_imp,
        "decision_rule": f"watch-time share; margin >= {WIN_MARGIN_PP}pp; "
                         f"impressions >= {MIN_IMPRESSIONS}; CTR secondary",
        "variants": ranked,
    }


def cmd_report(a):
    try:
        rows = _load_rows(a.fixture)
    except Exception as e:
        print(f"error: cannot read measurements: {e}", file=sys.stderr)
        return 2
    d = decide(rows)
    if a.json:
        print(json.dumps(d, indent=1))
    else:
        print(f"\nTHUMBAB report · {a.fixture} · {now()}")
        print(f"  rule: {d['decision_rule']}")
        print(f"\n  {'variant':<8}{'watch%':>8}{'ctr%':>8}{'impr':>10}{'views':>8}{'windows':>9}")
        for s in d["variants"]:
            print(f"  {s['variant']:<8}{s['watch_share_pct']:>8}{s['ctr_pct']:>8}"
                  f"{s['impressions']:>10}{s['views']:>8}{s['windows']:>9}")
        print()
        if d["verdict"] == "winner":
            print(f"  WINNER {d['winner']} — watch-time share lead {d['margin_pp']}pp")
        else:
            print("  INCONCLUSIVE — keep testing. A non-verdict is a real answer.")
        print()
    return 0 if d["verdict"] == "winner" else 1


def get_access_token():
    """OAuth owner token for thumbnails.set. Three routes, in order:

    1. YT_ACCESS_TOKEN                    — already have a bearer token
    2. YT_REFRESH_TOKEN + YT_CLIENT_ID    — exchange a refresh token for a fresh
       + YT_CLIENT_SECRET                    bearer (the CI-friendly route)
    3. nothing                            — refuse; never fake a rotation
    """
    tok = (os.environ.get("YT_ACCESS_TOKEN") or "").strip()
    if tok:
        return tok
    rid = (os.environ.get("YT_CLIENT_ID") or "").strip()
    rsec = (os.environ.get("YT_CLIENT_SECRET") or "").strip()
    ref = (os.environ.get("YT_REFRESH_TOKEN") or "").strip()
    if rid and rsec and ref:
        data = urllib.parse.urlencode({
            "client_id": rid, "client_secret": rsec,
            "refresh_token": ref, "grant_type": "refresh_token",
        }).encode()
        req = urllib.request.Request("https://oauth2.googleapis.com/token", data=data)
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r).get("access_token", "")
        except Exception:
            return ""
    return ""


def cmd_rotate(a):
    """Live rotation: thumbnails.set needs an OAuth owner token, never an API key."""
    try:
        with open(a.plan) as fh:
            plan = json.load(fh)
    except Exception as e:
        print(f"error: cannot read plan: {e}", file=sys.stderr)
        return 2
    token = get_access_token()
    if not token:
        print("rotate needs OAuth owner credentials. Either export YT_ACCESS_TOKEN, "
              "or set YT_REFRESH_TOKEN + YT_CLIENT_ID + YT_CLIENT_SECRET (a refresh "
              "token from the channel's OAuth client — CI-friendly). thumbnails.set "
              "refuses plain API keys.", file=sys.stderr)
        return 2
    step = a.step
    variants = plan.get("variants") or []
    if not 0 <= step < len(variants):
        print(f"error: --step must be 0..{len(variants)-1}", file=sys.stderr)
        return 2
    vid = plan["video"]
    img = variants[step]["file"]
    boundary = "sovereignthumbab"
    with open(img, "rb") as fh:
        body = fh.read()
    payload = (f"--{boundary}\r\nContent-Disposition: form-data; "
               f"name=\"thumbnail\"; filename=\"{os.path.basename(img)}\"\r\n"
               f"Content-Type: image/jpeg\r\n\r\n").encode() + body + f"\r\n--{boundary}--\r\n".encode()
    url = ("https://www.googleapis.com/upload/youtube/v3/thumbnails/set"
           f"?videoId={urllib.parse.quote(vid)}")
    req = urllib.request.Request(url, data=payload, method="POST", headers={
        "Authorization": "Bearer " + token,
        "Content-Type": f"multipart/related; boundary={boundary}",
    })
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            resp = json.load(r)
        print(f"rotate: step {step} ({img}) -> {resp.get('items', [{}])[0].get('default', {}).get('url', 'set')}")
        return 0
    except urllib.error.HTTPError as e:
        print(f"error: thumbnails.set failed HTTP {e.code}: {e.read()[:200]}", file=sys.stderr)
        return 2


def main(argv=None):
    ap = argparse.ArgumentParser(description="DIY thumbnail/title rotation tests")
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("plan")
    p.add_argument("--video", required=True)
    p.add_argument("--variants", required=True, help="comma-separated image paths")
    p.add_argument("--window-hours", type=int, default=24)
    p.add_argument("--out", default="")
    r = sub.add_parser("report")
    r.add_argument("--plan", default="")
    r.add_argument("--fixture", required=True, help="measured windows JSON")
    r.add_argument("--json", action="store_true")
    t = sub.add_parser("rotate")
    t.add_argument("--plan", required=True)
    t.add_argument("--step", type=int, required=True)
    a = ap.parse_args(argv)
    return {"plan": cmd_plan, "report": cmd_report, "rotate": cmd_rotate}[a.cmd](a)


if __name__ == "__main__":
    sys.exit(main())
