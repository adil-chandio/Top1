#!/usr/bin/env python3
"""发布助手：把「上传视频→上传封面→组装投稿参数→本地预演」做完，停在投稿前一步。

    python3 publish_prep.py VIDEO --title '标题 #话题' [--cover IMG | --cover-at 秒] [--private 0|1|2] OUT_DIR

真正投稿要用户看过 OUT_DIR/publish.json 后，自己或让 agent 执行：
    douyin-open-cli video publish --data @OUT_DIR/publish.json --yes
本脚本永远不发 publish。

坑：CLI 单次请求超时写死 120 秒。上行慢时大文件会超时（实测上行约180KB/s，40MB 失败、2MB 成功）。
脚本先按文件大小估时，估不过就停，提示压缩或换网络。
"""
import argparse, json, os, subprocess, sys, time

BIN = "douyin-open-cli"


def run(*a):
    p = subprocess.run([BIN, *a], capture_output=True, text=True, timeout=300)
    d = json.loads(p.stdout)
    if not d.get("ok"):
        e = d.get("error") or {}
        sys.exit(f"{a[:2]} 失败：{e.get('code')} {str(e.get('message'))[:200]}（上传结果不确定时先别重传）")
    return d.get("data") or {}


def probe_uplink():
    """用 1MB 随机数据测一下到抖音开放平台的上行速度（只是 HTTPS POST，不调业务接口）。"""
    import urllib.request
    data = os.urandom(1_000_000)
    t = time.time()
    try:
        urllib.request.urlopen(urllib.request.Request("https://open.douyin.com/", data=data, method="POST"), timeout=60)
    except Exception:
        pass
    return 1_000_000 / max(time.time() - t, 0.01)


def main():
    probe = subprocess.run([BIN, "video", "--help"], capture_output=True, text=True).stdout
    if "upload" not in probe:
        raise SystemExit("当前 douyin-open-cli 没有 video upload/publish（1.0.10 起删除）。发视频改走创作者中心网页，见 references/发布.md")
    ap = argparse.ArgumentParser()
    ap.add_argument("video"); ap.add_argument("out")
    ap.add_argument("--title", required=True)
    ap.add_argument("--cover"); ap.add_argument("--cover-at", type=float)
    ap.add_argument("--private", type=int, default=0, choices=[0, 1, 2], help="0全部 1仅自己 2好友")
    ap.add_argument("--no-download", action="store_true")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    size = os.path.getsize(a.video)
    speed = probe_uplink()
    est = size / speed
    print(f"文件 {size/1e6:.1f}MB，上行约 {speed/1e3:.0f}KB/s，估计 {est:.0f} 秒（CLI 上限 120 秒）")
    if est > 100:
        sys.exit("估计会超时。先压缩（ffmpeg -vf scale=1080:-2 -b:v 2500k）或换更快的网络再来。")

    up = run("video", "upload", "--file", os.path.abspath(a.video), "--yes")
    req = {"video_id": up["video_id"], "text": a.title, "private_status": a.private, "publish_way": 0}
    if a.no_download:
        req["download_type"] = 1
    if a.cover:
        img = run("video", "upload-image", "--file", os.path.abspath(a.cover), "--yes")
        req["custom_cover_image_url"] = img["image_id"]
    elif a.cover_at is not None:
        req["cover_tsp"] = a.cover_at
    path = os.path.join(a.out, "publish.json")
    json.dump(req, open(path, "w"), ensure_ascii=False, indent=1)
    dry = subprocess.run([BIN, "video", "publish", "--data", "@" + path, "--dry-run"], capture_output=True, text=True)
    ok = json.loads(dry.stdout).get("ok")
    print(json.dumps({"stage": "已上传，停在投稿前", "publish_json": path, "dry_run_ok": ok,
                      "title": a.title, "private_status": a.private,
                      "next": f"{BIN} video publish --data @{path} --yes"}, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
