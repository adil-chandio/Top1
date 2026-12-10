#!/usr/bin/env python3
"""今日抖音：把几个兴趣词「最近一天」的网页搜索结果挑成一份速览清单。只读。

    python3 digest.py SEARCH1.json [SEARCH2.json ...] [--per 4]

SEARCH.json 用 `await __dyk.search('兴趣词', {count: 10, days: 1})` 取（见 references/网页补位.md）。
兴趣词要用户给：2026-12-05 起 CLI 读不到观看历史了，不能再从照妖镜自动推。
输出每个词最多 per 条、按赞排序，以及「这些视频原本要刷多少分钟」。要读内容，再对选中的几条跑
download.py + understand.py --mode transcript。
"""
import json, sys


def main():
    a = sys.argv[1:]
    per = int(a[a.index("--per") + 1]) if "--per" in a else 4
    files = [x for i, x in enumerate(a) if x.endswith(".json") and (i == 0 or a[i - 1] != "--per")]
    if not files:
        raise SystemExit(__doc__)
    picked, seen = [], set()
    for f in files:
        d = json.load(open(f, encoding="utf-8"))
        items = sorted(d.get("items") or [], key=lambda v: -((v.get("stats") or {}).get("digg") or 0))
        n = 0
        for v in items:
            if v["id"] in seen or n >= per:
                continue
            seen.add(v["id"]); n += 1
            picked.append({"kw": d.get("keyword"), "id": v["id"], "desc": (v.get("desc") or "")[:120],
                           "author": (v.get("author") or {}).get("nickname"), "digg": (v.get("stats") or {}).get("digg"),
                           "duration_s": v.get("duration_s"), "link": f"https://www.douyin.com/video/{v['id']}"})
    minutes = round(sum(x["duration_s"] or 0 for x in picked) / 60, 1)
    print(json.dumps({"videos": len(picked), "raw_minutes": minutes, "items": picked}, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
