#!/usr/bin/env python3
"""把当前授权抖音账号的「自我数据」一次拉全，存成一个本地 JSON。

只读，不写任何东西到抖音。用法：
    python3 collect.py OUT.json [--days 30]
"""
import json, os, subprocess, sys, time, shutil

BIN = shutil.which("douyin-open-cli") or os.path.expanduser("~/.local/bin/douyin-open-cli")


def call(*args):
    p = subprocess.run([BIN, *args], capture_output=True, text=True, timeout=180)
    try:
        d = json.loads(p.stdout)
    except Exception:
        raise RuntimeError(f"{args[:2]} 输出不是 JSON：{p.stdout[:200]} {p.stderr[-200:]}")
    if not d.get("ok"):
        err = d.get("error") or {}
        raise RuntimeError(f"{args[:2]} 失败：{err.get('code')} {str(err.get('message'))[:200]}")
    data = d.get("data") or {}
    # 网关包装 {"err_no":0,"data":{...}} 时业务字段在 data.data
    return data.get("data", data) if isinstance(data.get("data"), dict) else data


def item(it, when=None):
    """把 AwemeList 里的一项压成分析要用的字段。"""
    info = it.get("ItemInfo", it)
    b = info.get("BaseInfo", {})
    st = info.get("StatisticsInfo", {})
    author = {}
    for u in (it.get("RelatedUserInfo") or {}).values():
        ub = u.get("BaseInfo", u)
        author = {"nickname": ub.get("Nickname"), "open_id": ub.get("OpenUserId") or ub.get("OpenUid")}
        break
    return {
        "id": str(b.get("Id")), "title": b.get("ItemTitle") or "", "desc": b.get("Desc") or "",
        "create_time": b.get("CreateTime"), "author": author,
        "digg": st.get("DiggCountI64"), "comment": st.get("CommentCountI64"),
        "share": st.get("ShareCountI64"), "collect": st.get("CollectCount"),
        "i_liked": (info.get("StatusInfo") or {}).get("IsUserDigged"),
        "i_collected": (info.get("MarkerInfo") or {}).get("IsCollected"),
        "url": (info.get("ShareInfo") or {}).get("Url"),
        "when": when,
    }


def timeline(cmd, list_key, time_key, unit, max_pages=40):
    """按 Cursor→--max-time 串行翻页。unit 是该接口时间单位换算到秒的除数。"""
    out, cur = [], None
    for _ in range(max_pages):
        args = [*cmd, "--count", "30"] + (["--max-time", str(cur)] if cur else [])
        d = call(*args)
        tmap = d.get(time_key) or {}
        for it in d.get(list_key) or []:
            iid = str((it.get("ItemInfo") or {}).get("BaseInfo", {}).get("Id"))
            t = tmap.get(iid)
            out.append(item(it, t / unit if t else None))
        cur = d.get("Cursor")
        if not d.get("HasMore") or not cur:
            break
    return out


def main():
    out_path = sys.argv[1]
    days = int(sys.argv[sys.argv.index("--days") + 1]) if "--days" in sys.argv else 30
    now = int(time.time())
    data = {"collected_at": now, "days": days, "notes": []}

    # 2026-12-05 起 CLI 1.0.11 删了 user profile / history / likes / following，只剩 favorites。
    # 每一路单独 try：删掉的接口记进 unavailable，不让整个照妖镜崩掉。
    data["unavailable"] = []

    def section(name, fn, default):
        try:
            return fn()
        except RuntimeError as e:
            data["unavailable"].append(f"{name}：{str(e)[:120]}")
            return default

    p = section("资料 user profile", lambda: call("user", "profile").get("UserInfo", {}), {})
    data["me"] = {k: p.get(k) for k in ["Nickname", "Signature", "FollowerCount", "FollowingCount",
                                        "AwemeCount", "TotalFavorited", "Province", "City"]}
    data["watched"] = section("观看历史 history video", lambda: timeline(["history", "video"], "AwemeList", "ItemDateMap", 1000), [])
    data["liked"] = section("点赞 user likes", lambda: timeline(["user", "likes"], "AwemeList", "ItemTimeMap", 1000), [])
    data["collected"] = section("收藏 user favorites", lambda: timeline(["user", "favorites"], "Items", "ItemTimeMap", 1_000_000), [])

    def comments():
        c = call("history", "comment", "--start-time", str(now - days * 86400), "--end-time", str(now))
        return [{"text": x.get("text"), "time": x.get("create_time"), "aweme_id": str(x.get("aweme_id")),
                 "digg": x.get("digg_count")} for x in c.get("comments") or []]
    data["comments"] = section("评论历史 history comment", comments, [])

    def searches():  # 服务端返回的是加密词，只能拿到次数和时间
        s = call("history", "search", "--start-time", str(now - days * 86400), "--end-time", str(now))
        words = [w for u in s.get("user_history_words") or [] for w in u.get("history_words") or []]
        return [{"time": w.get("search_time_sec"), "source": w.get("source")} for w in words]
    data["searches"] = section("搜索历史 history search", searches, [])

    def following():
        fol, cur = [], 0
        for _ in range(30):
            d = call("user", "following", "--count", "30", *(["--max-time", str(cur)] if cur else []))
            for u, ct in zip(d.get("Users") or [], d.get("CreateTimeList") or []):
                ub = (u.get("UserInfo") or u).get("BaseInfo", u.get("UserInfo") or u)
                fol.append({"nickname": ub.get("Nickname"), "open_id": ub.get("OpenId") or ub.get("OpenUserId") or ub.get("OpenUid"),
                            "followed_at": ct})
            cur = d.get("Cursor")
            if not d.get("HasMore") or not cur:
                break
        return fol
    data["following"] = section("关注 user following", following, [])
    if not data["watched"]:
        data["notes"].append("没有观看历史：照妖镜的核心数据缺失，只能做「收藏夹画像」，结论要降级并说明")

    with open(out_path, "w") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    print(json.dumps({k: len(v) for k, v in data.items() if isinstance(v, list) and k != "unavailable"}, ensure_ascii=False))
    for u in data["unavailable"]:
        print("[不可用] " + u, file=sys.stderr)


if __name__ == "__main__":
    main()
