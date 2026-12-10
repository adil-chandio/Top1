#!/usr/bin/env python3
"""作品复盘：拉当前账号全部可见作品，算互动结构，导出 CSV＋摘要，并存一份快照。

    python3 works.py OUT_DIR

产出：
  OUT_DIR/works-YYYYMMDD.csv     每个作品一行（可直接交给 huashu-excel 做透视/图表）
  OUT_DIR/summary-YYYYMMDD.json  中位数、头部、分型
  OUT_DIR/snapshots/YYYYMMDD.json 原始计数快照；跑多天后可算增长（diff_snapshots）

注意：接口只给点赞/评论/分享/收藏，没有播放、完播、涨粉；作品数可能少于主页显示。
播放量：创作者中心网页的作品列表有真实播放量（见 references/网页补位.md），CLI 没有。
"""
import csv, json, os, re, sys, statistics as st, datetime as dt
from collect import timeline, call

TAG = re.compile(r"#([^\s#@]{1,20})")


def ratio(a, b):
    return round(a / b, 3) if b else None


def kind(w):
    """按互动结构粗分：收藏多的是「资料型」，评论多的是「讨论型」，分享多的是「转发型」。"""
    d = w["digg"] or 0
    if not d:
        return "数据太少"
    if (w["collect"] or 0) / d >= 0.4:
        return "资料型"
    if (w["comment"] or 0) / d >= 0.06:
        return "讨论型"
    if (w["share"] or 0) / d >= 0.15:
        return "转发型"
    return "情绪型"


def main():
    out = sys.argv[1]
    os.makedirs(os.path.join(out, "snapshots"), exist_ok=True)
    today = dt.date.today().strftime("%Y%m%d")
    works = timeline(["video", "list"], "AwemeList", "__none__", 1, max_pages=60)
    try:  # 2026-12-05 起 CLI 删了 user profile，粉丝/获赞拿不到就留空
        profile = call("user", "profile").get("UserInfo", {})
    except RuntimeError:
        profile = {}
    if not works:
        raise SystemExit("video list 没返回作品：账号没有公开作品，或接口变了（先看 experience/经验.md）")
    rows = []
    for w in works:
        t = dt.datetime.fromtimestamp(w["create_time"]) if w.get("create_time") else None
        rows.append({
            "id": w["id"], "发布日期": t.strftime("%Y-%m-%d") if t else "", "发布时": t.hour if t else "",
            "星期": "一二三四五六日"[t.weekday()] if t else "",
            "标题": (w["title"] or w["desc"].split("#")[0]).strip().replace("\n", " ")[:60],
            "点赞": w["digg"], "评论": w["comment"], "分享": w["share"], "收藏": w["collect"],
            "收藏/点赞": ratio(w["collect"] or 0, w["digg"] or 0), "评论/点赞": ratio(w["comment"] or 0, w["digg"] or 0),
            "分享/点赞": ratio(w["share"] or 0, w["digg"] or 0), "类型": kind(w),
            "话题": " ".join(TAG.findall(w["desc"] or ""))[:80], "链接": w.get("url") or "",
        })
    rows.sort(key=lambda r: r["发布日期"], reverse=True)
    with open(os.path.join(out, f"works-{today}.csv"), "w", newline="", encoding="utf-8-sig") as f:
        wr = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        wr.writeheader(); wr.writerows(rows)

    digg = [r["点赞"] or 0 for r in rows]
    by_kind = {}
    for r in rows:
        by_kind.setdefault(r["类型"], []).append(r["点赞"] or 0)
    summary = {
        "作品数_接口": len(rows), "作品数_主页": profile.get("AwemeCount"), "粉丝": profile.get("FollowerCount"),
        "获赞总数_主页": profile.get("TotalFavorited"),
        "点赞中位数": st.median(digg) if digg else 0, "点赞均值": round(st.mean(digg)) if digg else 0,
        "头部3条占总赞": round(sum(sorted(digg)[-3:]) / max(sum(digg), 1), 3),
        "头部": [{k: r[k] for k in ("发布日期", "标题", "点赞", "收藏/点赞", "类型")} for r in sorted(rows, key=lambda r: -(r["点赞"] or 0))[:5]],
        "分型": {k: {"条数": len(v), "点赞中位数": st.median(v)} for k, v in by_kind.items()},
        "近10条中位数": st.median(digg[:10]) if len(digg) >= 10 else None,
        "近10条之前中位数": st.median(digg[10:]) if len(digg) > 10 else None,
        "口径": "只有点赞/评论/分享/收藏；类型按收藏≥40%点赞→资料型，评论≥6%→讨论型，分享≥15%→转发型，其余情绪型",
    }
    json.dump(summary, open(os.path.join(out, f"summary-{today}.json"), "w"), ensure_ascii=False, indent=1)
    json.dump({"date": today, "profile": {k: profile.get(k) for k in ("FollowerCount", "TotalFavorited", "AwemeCount")},
               "works": {r["id"]: [r["点赞"], r["评论"], r["分享"], r["收藏"]] for r in rows}},
              open(os.path.join(out, "snapshots", f"{today}.json"), "w"))
    print(json.dumps(summary, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
