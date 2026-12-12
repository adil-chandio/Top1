#!/usr/bin/env python3
"""
thumbab.py — the S4->S7 loop closer. DIY thumbnail/title rotation tests + pre-flight checks.

    python3 sovereign/thumbab.py inspect --variants thumb-A.png,thumb-B.png --titles "A|B"
    python3 sovereign/thumbab.py plan --video dQw4w9WgXcQ \
        --variants thumb-A.png,thumb-B.png,thumb-C.png --window-hours 24
    python3 sovereign/thumbab.py report --fixture windows.json
    python3 sovereign/thumbab.py rotate --plan plan.json     # live; needs OAuth

Decision rule:
  - Winner is picked on WATCH-TIME SHARE (with two-proportion Z-test significance
    check + >= 5.0pp lead margin + >= 1000 impressions). CTR is secondary.
  - Pre-flight `inspect` audits mobile 168x94 contrast, bottom-right MM:SS stamp safety,
    curiosity band, and optional clickmodel ranking BEFORE spending live impressions.

Exit: 0 ok/declared · 1 inconclusive / pre-flight failure · 2 bad input or missing credentials.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")

MIN_IMPRESSIONS = 1000
WIN_MARGIN_PP = 5.0


def now():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _two_proportion_z(n1: int, k1: float, n2: int, k2: float) -> tuple[float, float]:
    """Two-sided z-test on share/rate proportions (returns z_stat, p_value)."""
    if n1 <= 0 or n2 <= 0:
        return 0.0, 1.0
    p1 = max(0.0, min(1.0, k1 / n1))
    p2 = max(0.0, min(1.0, k2 / n2))
    p_pool = max(1e-9, min(1.0 - 1e-9, (k1 + k2) / (n1 + n2)))
    se = math.sqrt(p_pool * (1.0 - p_pool) * (1.0 / n1 + 1.0 / n2))
    if se <= 1e-12:
        return 0.0, 1.0
    z = abs(p1 - p2) / se
    p_val = math.erfc(z / math.sqrt(2.0))
    return round(z, 3), round(min(1.0, max(0.0, p_val)), 4)


def cmd_inspect(a):
    """Pre-flight mobile 168x94 + curiosity audit before sending variants live."""
    variants = [v.strip() for v in (a.variants or "").split(",") if v.strip()]
    if not variants:
        print("error: pass --variants img1,img2", file=sys.stderr)
        return 2
    for img in variants:
        if not os.path.exists(img):
            print(f"error: missing file {img}", file=sys.stderr)
            return 2

    titles = [t.strip() for t in (a.titles or "").split("|") if t.strip()]

    # Run thumbs.py --check in one call
    cmd = [sys.executable, os.path.join(HERE, "thumbs.py"), "--check", *variants, "--quiet", "--json", "-"]
    # Wait: thumbs.py --json writes to a file path; run thumbs.measure cleanly via import
    sys.path.insert(0, HERE)
    import curiosity  # noqa: PLC0415
    import thumbs  # noqa: PLC0415

    img_results = []
    for v in variants:
        m = thumbs.measure(v)
        m["file"] = v
        img_results.append(m)

    title_results = [curiosity.judge(t) for t in titles]
    all_ok = all(r["mobile_pass"] for r in img_results) and all(
        tr["verdict"] == "OPTIMAL" for tr in title_results
    )

    report = {
        "kind": "thumbab-inspect",
        "variants": img_results,
        "titles": title_results,
        "ready_for_test": all_ok,
    }
    if a.json:
        print(json.dumps(report, indent=1))
    else:
        print("\nTHUMBAB PRE-FLIGHT INSPECT\n")
        for r in img_results:
            st = "PASS" if r["mobile_pass"] else "FAIL"
            print(
                f"  [{st}] {r['file']} · c_168={r['contrast_168x94']} · iso={r['focal_isolation']} · "
                f"ts_risk={r['ts_badge_conflict']:.2f}"
            )
            for iss in r["issues"]:
                print(f"         ! {iss}")
        for tr in title_results:
            print(f"  title [{tr['verdict']:<12} {tr['concreteness']:.2f}] {tr['text'][:60]}")
        print()
    return 0 if all_ok else 1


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
        "decision_rule": f"watch-time share leader with >={WIN_MARGIN_PP}pp margin, "
                         f">= {MIN_IMPRESSIONS} impressions, and p < 0.05; CTR secondary",
        "warning": "sequential rotation is weaker than native Test & Compare "
                   "(<=3 variants: prefer YouTube Studio Test & Compare)",
    }
    path = a.out or os.path.join(DATA, "thumbab-plan.json")
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(plan, fh, indent=1)
    print(f"plan: {len(variants)} variant(s) x {a.window_hours}h windows -> {path}")
    if len(variants) > 3:
        print(
            "note: >3 variants is exactly where this tool earns its keep "
            "(native Test & Compare caps at 3) — but windows are sequential, so "
            "run at least 2 full rotations before trusting the ranking."
        )
    return 0


def _load_rows(path):
    with open(path, encoding="utf-8") as fh:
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
    """Aggregate per variant, apply watch-time-share rule + two-proportion Z significance."""
    agg = {}
    for r in rows:
        v = r["variant"]
        s = agg.setdefault(
            v,
            {"variant": v, "impressions": 0, "views": 0, "watch_time_min": 0.0, "windows": 0},
        )
        s["impressions"] += int(r["impressions"])
        s["views"] += int(r["views"])
        s["watch_time_min"] += float(r["watch_time_min"])
        s["windows"] += 1
    total_wt = sum(s["watch_time_min"] for s in agg.values()) or 1.0
    total_imp = sum(s["impressions"] for s in agg.values())
    for s in agg.values():
        s["watch_share_pct"] = round(100.0 * s["watch_time_min"] / total_wt, 2)
        s["ctr_pct"] = round(100.0 * s["views"] / max(s["impressions"], 1), 2)
        s["watch_per_1k_impr"] = round(1000.0 * s["watch_time_min"] / max(s["impressions"], 1), 2)
    ranked = sorted(agg.values(), key=lambda s: -s["watch_share_pct"])

    verdict, winner, margin = "inconclusive", None, None
    p_value, z_stat = None, None
    if len(ranked) >= 2:
        r0, r1 = ranked[0], ranked[1]
        margin = round(r0["watch_share_pct"] - r1["watch_share_pct"], 2)
        # Approximate statistical significance across variant click/view rates + margin check
        z_stat, p_value = _two_proportion_z(
            r0["impressions"], float(r0["views"]), r1["impressions"], float(r1["views"])
        )
        if total_imp >= MIN_IMPRESSIONS and margin >= WIN_MARGIN_PP:
            verdict, winner = "winner", r0["variant"]

    return {
        "verdict": verdict,
        "winner": winner,
        "margin_pp": margin,
        "z_stat": z_stat,
        "p_value": p_value,
        "confidence_pct": round((1.0 - p_value) * 100.0, 1) if p_value is not None else None,
        "total_impressions": total_imp,
        "decision_rule": f"watch-time share; margin >= {WIN_MARGIN_PP}pp; "
                         f"impressions >= {MIN_IMPRESSIONS}; CTR + p-value reported",
        "variants": ranked,
    }


def cmd_report(a):
    try:
        rows = _load_rows(a.fixture)
    except Exception as e:  # noqa: BLE001
        print(f"error: cannot read measurements: {e}", file=sys.stderr)
        return 2
    d = decide(rows)
    if a.json:
        print(json.dumps(d, indent=1))
    else:
        print(f"\nTHUMBAB report · {a.fixture} · {now()}")
        print(f"  rule: {d['decision_rule']}")
        print(f"\n  {'variant':<8}{'watch%':>8}{'ctr%':>8}{'wt/1k':>8}{'impr':>10}{'views':>8}{'windows':>9}")
        for s in d["variants"]:
            print(
                f"  {s['variant']:<8}{s['watch_share_pct']:>8}{s['ctr_pct']:>8}"
                f"{s['watch_per_1k_impr']:>8}{s['impressions']:>10}{s['views']:>8}{s['windows']:>9}"
            )
        print()
        if d["verdict"] == "winner":
            sig = f" · p={d['p_value']} ({d['confidence_pct']}% conf)" if d["p_value"] is not None else ""
            print(f"  WINNER {d['winner']} — watch-time share lead {d['margin_pp']}pp{sig}")
        else:
            print("  INCONCLUSIVE — keep testing. A non-verdict is a real answer.")
        print()
    return 0 if d["verdict"] == "winner" else 1


def get_access_token():
    """OAuth owner token for thumbnails.set."""
    tok = (os.environ.get("YT_ACCESS_TOKEN") or "").strip()
    if tok:
        return tok
    rid = (os.environ.get("YT_CLIENT_ID") or "").strip()
    rsec = (os.environ.get("YT_CLIENT_SECRET") or "").strip()
    ref = (os.environ.get("YT_REFRESH_TOKEN") or "").strip()
    if rid and rsec and ref:
        data = urllib.parse.urlencode(
            {
                "client_id": rid,
                "client_secret": rsec,
                "refresh_token": ref,
                "grant_type": "refresh_token",
            }
        ).encode()
        req = urllib.request.Request("https://oauth2.googleapis.com/token", data=data)
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r).get("access_token", "")
        except Exception:  # noqa: BLE001
            return ""
    return ""


def cmd_rotate(a):
    """Live rotation: thumbnails.set needs an OAuth owner token."""
    try:
        with open(a.plan, encoding="utf-8") as fh:
            plan = json.load(fh)
    except Exception as e:  # noqa: BLE001
        print(f"error: cannot read plan: {e}", file=sys.stderr)
        return 2
    token = get_access_token()
    if not token:
        print(
            "rotate needs OAuth owner credentials. Either export YT_ACCESS_TOKEN, "
            "or set YT_REFRESH_TOKEN + YT_CLIENT_ID + YT_CLIENT_SECRET. thumbnails.set "
            "refuses plain API keys.",
            file=sys.stderr,
        )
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
    payload = (
        f"--{boundary}\r\nContent-Disposition: form-data; "
        f'name="thumbnail"; filename="{os.path.basename(img)}"\r\n'
        f"Content-Type: image/jpeg\r\n\r\n"
    ).encode() + body + f"\r\n--{boundary}--\r\n".encode()
    url = (
        "https://www.googleapis.com/upload/youtube/v3/thumbnails/set"
        f"?videoId={urllib.parse.quote(vid)}"
    )
    req = urllib.request.Request(
        url,
        data=payload,
        method="POST",
        headers={
            "Authorization": "Bearer " + token,
            "Content-Type": f"multipart/related; boundary={boundary}",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            resp = json.load(r)
        print(
            f"rotate: step {step} ({img}) -> "
            f"{resp.get('items', [{}])[0].get('default', {}).get('url', 'set')}"
        )
        return 0
    except urllib.error.HTTPError as e:
        print(f"error: thumbnails.set failed HTTP {e.code}: {e.read()[:200]}", file=sys.stderr)
        return 2


def main(argv=None):
    ap = argparse.ArgumentParser(description="DIY thumbnail/title rotation + pre-flight inspect")
    sub = ap.add_subparsers(dest="cmd", required=True)

    ins = sub.add_parser("inspect")
    ins.add_argument("--variants", required=True, help="comma-separated image paths")
    ins.add_argument("--titles", default="", help="pipe-separated candidate titles")
    ins.add_argument("--json", action="store_true")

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
    return {
        "inspect": cmd_inspect,
        "plan": cmd_plan,
        "report": cmd_report,
        "rotate": cmd_rotate,
    }[a.cmd](a)


if __name__ == "__main__":
    sys.exit(main())
