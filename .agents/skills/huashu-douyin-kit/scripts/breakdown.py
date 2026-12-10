#!/usr/bin/env python3
"""丢一个抖音链接/分享口令/作品ID，拉齐拆解原料：元数据+互动+口播稿+画面分析+高赞评论。

    python3 breakdown.py '<链接或分享文案或ID>' [--web WEB.json] [--transcript T.json] [--analysis A.json]
输出 JSON 到 stdout，给 agent 写拆解用。只读。各路原料怎么拿见 references/拆解.md。
"""
import json, re, sys, urllib.request
from collect import call


def resolve(s):
    s = s.strip()
    if re.fullmatch(r"\d{15,20}", s):
        return s
    m = re.search(r"https?://[^\s，。]+", s)
    url = m.group(0) if m else s
    for pat in (r"/(?:video|note|share/video|share/note)/(\d{15,20})", r"modal_id=(\d{15,20})", r"item_ids?=(\d{15,20})"):
        if (mm := re.search(pat, url)):
            return mm.group(1)
    # v.douyin.com 短链：只取跳转地址，不下载页面
    req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "Mozilla/5.0"})
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *a, **k):
            return None
    opener = urllib.request.build_opener(NoRedirect)
    try:
        opener.open(req, timeout=15)
    except urllib.error.HTTPError as e:
        loc = e.headers.get("Location", "")
        for pat in (r"/(?:video|note)/(\d{15,20})", r"modal_id=(\d{15,20})"):
            if (mm := re.search(pat, loc)):
                return mm.group(1)
    raise SystemExit(f"认不出作品ID：{s[:80]}")


def load(path):
    if not path:
        return None
    return json.load(open(path, encoding="utf-8"))


def main():
    """把三路原料合成一份：
    - CLI：只能取自己作品的文稿（2026-12-05 起 video text 对别人作品报「只能查自己的视频」）
    - 网页补位 --web：{"detail": __dyk.detail(ID), "comments": __dyk.comments(ID, 60)}，见 references/网页补位.md
    - 视频理解 --transcript / --analysis：understand.py 的输出 JSON，见 references/视频理解.md
    """
    vid = resolve(sys.argv[1])
    opt = lambda k: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else None
    web, tr, an = load(opt("--web")) or {}, load(opt("--transcript")), load(opt("--analysis"))
    det, com = web.get("detail") or {}, web.get("comments") or {}
    notes = []

    text, source = "", ""
    try:
        text = call("video", "text", "--video-id", vid).get("high_quality_text", "") or ""
        source = "cli"
    except RuntimeError as e:
        msg = str(e)
        notes.append("CLI 文稿：" + ("只能查自己的视频（2026-12-05 起）" if "只能查自己" in msg else msg[:120]))
    if not text.strip() and tr:
        text, source = tr.get("text", ""), "seed:" + (tr.get("meta") or {}).get("model", "")
    if not text.strip():
        notes.append("没有口播稿：别人的作品要先下载（download.py）再用 understand.py --mode transcript 转写")
    if not det:
        notes.append("没有网页详情：点赞/评论/收藏/分享和高赞评论都要靠网页补位（__dyk.detail / __dyk.comments）")
    if det.get("blocked") or com.get("blocked"):
        notes.append("网页补位遇到验证码，数据不全；让用户在浏览器里手动过一次验证再取")

    print(json.dumps({
        "id": vid, "desc": det.get("desc"), "create_time": det.get("create_time"), "duration_s": det.get("duration_s"),
        "author": det.get("author"), "stats": det.get("stats"),
        "transcript": text, "transcript_source": source or "missing",
        "analysis": (an or {}).get("text"),
        "comments_sampled": com.get("sampled", 0), "top_comments": (com.get("comments") or [])[:30],
        "notes": notes,
    }, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
