#!/usr/bin/env python3
"""把网页补位拿到的作品详情（含 play_url）下载成本地 mp4。只用标准库＋系统 curl。

    python3 download.py DETAIL.json OUT_DIR

DETAIL.json 是在已登录的 www.douyin.com 页面里跑 `await __dyk.detail(ID)` 的结果（见 references/网页补位.md）。
play_url 带时效（几十分钟到几小时），拿到就下；过期了回页面重新取一次 detail。
图文作品没有视频，会把 images 里的图片逐张下载。
只下载用户要分析的那几条：不批量搬运，不二次发布别人的作品。
"""
import json, os, subprocess, sys

UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"


def fetch(url, path):
    r = subprocess.run(["curl", "-sL", "-m", "600", "--retry", "2", "-e", "https://www.douyin.com/", "-A", UA,
                        "-o", path, "-w", "%{http_code}", url], capture_output=True, text=True)
    code = r.stdout.strip()
    size = os.path.getsize(path) if os.path.exists(path) else 0
    if code != "200" or size < 10_000:
        raise SystemExit(f"下载失败 HTTP {code}，{size} 字节。多半是 play_url 过期：回页面重新跑 __dyk.detail 再下")
    return size


def main():
    if len(sys.argv) < 3:
        raise SystemExit(__doc__)
    d = json.load(open(sys.argv[1], encoding="utf-8"))
    if d.get("blocked") or d.get("error"):
        raise SystemExit(f"详情没拿到：{d}")
    out = sys.argv[2]
    os.makedirs(out, exist_ok=True)
    vid = d.get("id") or "video"
    if d.get("is_image") and d.get("images"):
        paths = []
        for i, u in enumerate(d["images"], 1):
            p = os.path.join(out, f"{vid}-{i:02d}.jpg")
            fetch(u, p); paths.append(p)
        print(json.dumps({"id": vid, "images": paths}, ensure_ascii=False))
        return
    if not d.get("play_url"):
        raise SystemExit("详情里没有 play_url（可能是图文、直播回放或受限作品）")
    path = os.path.join(out, f"{vid}.mp4")
    size = fetch(d["play_url"], path)
    probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type", "-of", "csv=p=0", path],
                           capture_output=True, text=True).stdout.split()
    print(json.dumps({"id": vid, "file": path, "mb": round(size / 1e6, 1),
                      "streams": probe or "ffprobe 未安装，未校验", "has_audio": "audio" in probe if probe else None},
                     ensure_ascii=False))


if __name__ == "__main__":
    main()
