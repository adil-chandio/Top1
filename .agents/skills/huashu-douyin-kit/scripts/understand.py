#!/usr/bin/env python3
"""用豆包 Seed 2.1 lite（火山方舟）看懂一条本地视频：逐字口播稿，或画面＋口播一起拆。

    python3 understand.py VIDEO.mp4 --mode transcript          # 逐字口播稿（只送音频，便宜）
    python3 understand.py VIDEO.mp4 --mode breakdown           # 拆解：前3秒、结构、画面手法、字幕花字、配乐
    python3 understand.py VIDEO.mp4 --prompt "这条视频里出现了哪些产品界面？"

需要：
  - 环境变量 ARK_API_KEY（火山方舟控制台创建，并在「开通管理」里开通 Seed 2.1 lite 模型）
  - ffmpeg / ffprobe
可选：DOUYIN_KIT_MODEL 换模型（默认 doubao-seed-2-1-lite-260915）。

只用标准库。视频会以 base64 发到火山方舟，属于把内容交给第三方模型服务，涉及隐私的视频先问用户。
"""
import argparse, base64, json, os, subprocess, sys, tempfile, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

API = "https://ark.cn-beijing.volces.com/api/v3/chat/completions"
MODEL = os.getenv("DOUYIN_KIT_MODEL", "doubao-seed-2-1-lite-260915")
CHUNK = 300          # 音频按 5 分钟切段并行转写
MAX_VIDEO_MB = 40    # 超过就先压到 480p 再送（保守值，不是接口实测上限）

BREAKDOWN = """你在拆解一条抖音视频，只写你在画面和声音里真实看到、听到的，没有的写「没有」，不要猜。
1. 前3秒：画面是什么、第一句口播原话、屏幕上的字。
2. 结构：按时间分段（mm:ss–mm:ss），每段一句话说在干什么。
3. 画面手法：真人出镜/录屏/素材/动画/字幕花字的用法，镜头切换节奏大概几秒一切。
4. 声音：口播语速和情绪、有没有配乐和音效、配乐什么风格。
5. 结尾：怎么收、有没有引导互动（评论/关注/购物车）。
6. 口播大意：两三句话。"""

TRANSCRIPT = "逐字转写这段音频里的中文口播，保留口语原话，不润色、不总结、不加标点以外的内容。听不清的地方写[听不清]。没有人声就只回答：无人声。"


def key():
    k = os.getenv("ARK_API_KEY")
    if not k:
        raise SystemExit("没有 ARK_API_KEY。到火山方舟控制台创建 API Key 并开通 Seed 2.1 lite，然后 export ARK_API_KEY=...（详见 references/视频理解.md）")
    return k


def call(content, timeout=600):
    body = {"model": MODEL, "messages": [{"role": "user", "content": content}]}
    req = urllib.request.Request(API, data=json.dumps(body).encode(), method="POST",
                                 headers={"Authorization": "Bearer " + key(), "Content-Type": "application/json"})
    for attempt in range(3):
        try:
            r = json.loads(urllib.request.urlopen(req, timeout=timeout).read())
            return r["choices"][0]["message"]["content"], r.get("usage", {})
        except urllib.error.HTTPError as e:
            msg = e.read()[:300].decode("utf-8", "ignore")
            if e.code in (429, 500, 502, 503, 504) and attempt < 2:
                time.sleep(5 * (attempt + 1)); continue
            raise SystemExit(f"方舟接口报错 {e.code}：{msg}")
        except (urllib.error.URLError, TimeoutError) as e:
            if attempt < 2:
                time.sleep(5); continue
            raise SystemExit(f"连不上方舟接口：{e}（开了代理的话先关掉再试）")


def duration(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                         capture_output=True, text=True).stdout.strip()
    return float(out or 0)


def b64(path):
    return base64.b64encode(open(path, "rb").read()).decode()


def transcript(path, tmp):
    total = duration(path)
    parts = []
    for i, start in enumerate(range(0, max(int(total), 1), CHUNK)):
        p = os.path.join(tmp, f"a{i:03d}.mp3")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(start), "-t", str(CHUNK), "-i", path,
                        "-vn", "-ac", "1", "-ar", "16000", "-b:a", "48k", p], check=True)
        parts.append(p)

    def one(p):
        return call([{"type": "input_audio", "input_audio": {"data": b64(p), "format": "mp3"}},
                     {"type": "text", "text": TRANSCRIPT}])[0].strip()

    with ThreadPoolExecutor(4) as ex:
        texts = list(ex.map(one, parts))
    return "\n".join(t for t in texts if t and t != "无人声"), {"segments": len(parts), "seconds": round(total)}


def look(path, prompt, tmp):
    total = duration(path)
    send = path
    if os.path.getsize(path) / 1e6 > MAX_VIDEO_MB:
        send = os.path.join(tmp, "small.mp4")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", path, "-vf", "scale=-2:480", "-c:v", "libx264",
                        "-crf", "30", "-preset", "veryfast", "-c:a", "aac", "-b:a", "64k", send], check=True)
    fps = 1 if total <= 300 else 0.5 if total <= 900 else 0.2
    text, usage = call([{"type": "video_url", "video_url": {"url": "data:video/mp4;base64," + b64(send), "fps": fps}},
                        {"type": "text", "text": prompt}])
    return text.strip(), {"seconds": round(total), "fps": fps, "sent_mb": round(os.path.getsize(send) / 1e6, 1),
                          "tokens": usage.get("total_tokens")}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("--mode", choices=["transcript", "breakdown"], default="breakdown")
    ap.add_argument("--prompt")
    a = ap.parse_args()
    for k in ("http_proxy", "https_proxy", "HTTP_PROXY", "HTTPS_PROXY", "all_proxy", "ALL_PROXY"):
        os.environ.pop(k, None)
    t0 = time.time()
    with tempfile.TemporaryDirectory() as tmp:
        if a.mode == "transcript" and not a.prompt:
            text, meta = transcript(a.video, tmp)
        else:
            text, meta = look(a.video, a.prompt or BREAKDOWN, tmp)
    meta.update({"model": MODEL, "mode": "custom" if a.prompt else a.mode, "elapsed_s": round(time.time() - t0)})
    print(json.dumps({"meta": meta, "text": text}, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
