#!/usr/bin/env python3
"""对标账号：把网页补位拿到的主页作品算成可写结论的数。只读。

    python3 account.py POSTS.json [--name 昵称] > ACCOUNT.json

POSTS.json 用 `await __dyk.posts('<sec_uid>', 5)` 取（每页约18条；见 references/网页补位.md）。
sec_uid：主页分享口令里的 v.douyin.com 短链 `curl -sI` 看 Location 里的 /share/user/<sec_uid>。
粉丝、获赞在主页 innerText 里「粉丝 … 获赞」那一段，或任一作品 detail 的 author.followers。
置顶作品（is_top=1）单列，不进中位数。
"""
import json, re, sys, statistics as st, collections

TAG = re.compile(r"#([^\s#@]{1,20})")


def main():
    a = sys.argv[1:]
    if not a:
        raise SystemExit(__doc__)
    d = json.load(open(a[0], encoding="utf-8"))
    items = d.get("items") or []
    pinned = [v for v in items if v.get("is_top")]
    works = [v for v in items if not v.get("is_top")]
    g = lambda v, k: ((v.get("stats") or {}).get(k) or 0)
    digg = [g(v, "digg") for v in works]
    tags = collections.Counter(t for v in works for t in TAG.findall(v.get("desc") or ""))
    row = lambda v: {"id": v["id"], "desc": (v.get("desc") or "").split("#")[0].strip()[:60], "digg": g(v, "digg"),
                     "collect/digg": round(g(v, "collect") / g(v, "digg"), 2) if g(v, "digg") else None,
                     "share/digg": round(g(v, "share") / g(v, "digg"), 2) if g(v, "digg") else None,
                     "duration_s": v.get("duration_s"), "create_time": v.get("create_time"), "is_image": v.get("is_image")}
    med = st.median(digg) if digg else 0
    out = {
        "author": (works or items or [{}])[0].get("author"),
        "sample": f"主页最近 {len(works)} 条（另有置顶 {len(pinned)} 条单列）" + ("；遇到验证码，样本不全" if d.get("blocked") else ""),
        "digg_median": med, "digg_mean": round(st.mean(digg)) if digg else 0,
        "hits": [row(v) for v in sorted(works, key=lambda v: -g(v, "digg")) if g(v, "digg") >= 3 * max(med, 1)][:10],
        "top_tags": tags.most_common(12),
        "pinned": [row(v) for v in pinned],
        "recent": [row(v) for v in sorted(works, key=lambda v: -(v.get("create_time") or 0))[:10]],
        "note": "hits = 点赞≥3倍中位数的爆款；要拆其中某条，按 references/拆解.md 走",
    }
    print(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
