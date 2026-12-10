#!/usr/bin/env python3
"""关键词热点：把网页补位搜到的结果合并、去重、按赞排序，给 agent 写热点简报用。只读。

    python3 hot.py SEARCH1.json [SEARCH2.json ...] [--top 20]

每个 SEARCH.json 是在已登录的 www.douyin.com 页面跑 `await __dyk.search('关键词', {count: 20, days: 7})` 的结果
（days：0 不限 / 1 一天内 / 7 一周内 / 180 半年内；见 references/网页补位.md）。
2026-12-05 起 CLI 的 search 命令已删除，别人视频的文稿 CLI 也拿不到：
要看口播内容，挑前几条用 download.py + understand.py --mode transcript（按条计费，先跟用户说清条数）。
"""
import json, sys


def main():
    a = sys.argv[1:]
    top = int(a[a.index("--top") + 1]) if "--top" in a else 20
    files = [x for i, x in enumerate(a) if x.endswith(".json") and (i == 0 or a[i - 1] != "--top")]
    if not files:
        raise SystemExit(__doc__)
    out, seen, blocked = [], set(), []
    for f in files:
        d = json.load(open(f, encoding="utf-8"))
        if d.get("blocked"):
            blocked.append(d.get("keyword") or f)
        for v in d.get("items") or []:
            if v["id"] in seen:
                continue
            seen.add(v["id"])
            st = v.get("stats") or {}
            out.append({"kw": d.get("keyword"), "id": v["id"], "desc": (v.get("desc") or "")[:120],
                        "author": (v.get("author") or {}).get("nickname"), "followers": (v.get("author") or {}).get("followers"),
                        "digg": st.get("digg"), "comment": st.get("comment"), "collect": st.get("collect"), "share": st.get("share"),
                        "duration_s": v.get("duration_s"), "create_time": v.get("create_time"), "is_image": v.get("is_image"),
                        "link": f"https://www.douyin.com/video/{v['id']}"})
    out.sort(key=lambda x: -(x["digg"] or 0))
    if blocked:
        print(f"[验证码] 这些词没搜全：{blocked}，让用户在浏览器里过一次验证再补", file=sys.stderr)
    print(json.dumps(out[:top], ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
