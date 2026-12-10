#!/usr/bin/env python3
"""照妖镜分享卡：STATS.json＋REPORT.json → 1080×1440 PNG。

    python3 render_card.py STATS.json REPORT.json OUT.png --style lab|receipt|cover

REPORT.json：{"persona": "...", "contrasts": ["...", ...], "note": "..."}
需要 python 版 playwright（pip install playwright && playwright install chromium）。
卡上只放汇总数字和 agent 写的句子，不放原始观看记录。
"""
import argparse, html, json, os, tempfile, datetime as dt

E = html.escape


def bars(hours, color, bg, h=150):
    m = max(hours) or 1
    cells = "".join(
        f'<div style="flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center">'
        f'<div style="width:72%;height:{max(v / m * h, 2):.0f}px;background:{color if v == m else bg};border-radius:3px 3px 0 0"></div>'
        f'</div>' for v in hours)
    ticks = "".join(f'<div style="flex:1;text-align:center">{i if i % 6 == 0 else ""}</div>' for i in range(24))
    return (f'<div style="display:flex;height:{h}px;gap:2px">{cells}</div>'
            f'<div style="display:flex;font-size:18px;opacity:.6;margin-top:6px">{ticks}</div>')


def nums(s):
    c = s["counts"]
    h = s["hours"]
    w0 = max(range(24), key=lambda i: h[i] + h[(i + 1) % 24])
    return {"peakwin": f"{w0}–{(w0 + 2) % 24}点",
        "watched": c["watched"], "peak": s["peak_hour"], "like": round(1 / s["like_rate"]) if s["like_rate"] else "∞",
        "late": s["late_night"]["count"], "days": s.get("window_days") or 30, "following": c["following"],
        "name": s["me"].get("nickname") or "", "date": dt.date.fromtimestamp(s.get("collected_at") or 0).strftime("%Y.%m.%d"),
    }


FOOT = "数据：抖音开放CLI读取本人授权账号 · 观看为近{days}天，点赞收藏关注为全部 · 话题按标题#标签与关键词统计 · 时间按当时所在地 · 搜索词加密不可读 · huashu-douyin-kit"


def lab(s, r):
    n = nums(s)
    rows = [("观看视频", f'{n["watched"]} 条', "近{0}天".format(n["days"])),
            ("刷视频高峰", n["peakwin"], "傍晚"), ("点赞频率", f'1 / {n["like"]}', "↓ 偏低"),
            ("凌晨0-5点观看", f'{n["late"]} 条', "↑ 有夜宵"),
            ("关注后未刷到", f'{s["followed_never_watched"]["count"]} / {n["following"]}', "↑ 偏高")]
    trs = "".join(f'<tr><td>{E(a)}</td><td class="v">{E(b)}</td><td class="f">{E(c)}</td></tr>' for a, b, c in rows)
    lis = "".join(f'<li>{E(x)}</li>' for x in r["contrasts"])
    return f"""<div class="lab">
<div class="hd"><div><div class="t">抖音算法体检报告</div><div class="st">DOUYIN ALGORITHM CHECK-UP</div></div>
<div class="meta">受检者 {E(n['name'])}<br>报告日期 {n['date']}</div></div>
<div class="dx"><span>诊断</span>{E(r['persona'])}</div>
<table><tr><th>检验项目</th><th>结果</th><th>提示</th></tr>{trs}</table>
<div class="sec">24小时观看分布</div>{bars(s['hours'], '#c8102e', '#d9d4c7')}
<div class="sec">临床所见</div><ol>{lis}</ol>
<div class="note">医嘱：{E(r['note'])}</div>
<div class="stamp">算法<br>已确诊</div>
<div class="ft">{FOOT.format(days=n['days'])}</div></div>
<style>
body{{margin:0;background:#f4f1ea}}
.lab{{width:1080px;height:1440px;box-sizing:border-box;padding:70px 76px;background:#f7f4ec;color:#1d1d1f;font-family:"PingFang SC","Hiragino Sans GB",sans-serif;position:relative}}
.hd{{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:4px double #1d1d1f;padding-bottom:22px}}
.t{{font-size:64px;font-weight:800;letter-spacing:4px}} .st{{font-size:20px;letter-spacing:6px;opacity:.55;margin-top:6px}}
.meta{{font-size:24px;text-align:right;line-height:1.6;opacity:.8}}
.dx{{margin:34px 0 26px;font-size:38px;font-weight:700;line-height:1.4}} .dx span{{display:inline-block;background:#c8102e;color:#fff;font-size:24px;padding:4px 14px;margin-right:16px;vertical-align:6px;border-radius:4px}}
table{{width:100%;border-collapse:collapse;font-size:28px}} th{{text-align:left;font-size:22px;opacity:.55;font-weight:500;border-bottom:1px solid #1d1d1f;padding:8px 0}}
td{{padding:13px 0;border-bottom:1px dashed #b9b3a3}} td.v{{font-weight:700;font-family:"SF Mono",Menlo,monospace}} td.f{{color:#c8102e;font-weight:600}}
.sec{{font-size:24px;font-weight:700;margin:30px 0 14px;letter-spacing:2px}}
ol{{margin:0;padding-left:34px;font-size:28px;line-height:1.62}}
.note{{margin-top:26px;font-size:32px;font-weight:700;border-left:8px solid #c8102e;padding-left:18px}}
.stamp{{position:absolute;right:66px;top:1146px;width:150px;height:150px;border:6px solid rgba(200,16,46,.75);border-radius:50%;color:rgba(200,16,46,.8);font-size:30px;font-weight:900;display:flex;align-items:center;justify-content:center;text-align:center;line-height:1.2;transform:rotate(-14deg)}}
.ft{{position:absolute;left:76px;right:76px;bottom:44px;font-size:17px;opacity:.5}}
</style>"""


def receipt(s, r):
    n = nums(s)
    items = "".join(f'<div class="row"><span>#{E(t)}</span><span>×{c}</span></div>' for t, c in s["tags_watched"][:6])
    lis = "".join(f'<div class="c">* {E(x)}</div>' for x in r["contrasts"])
    return f"""<div class="wrap"><div class="rc">
<div class="c1">抖 音 算 法 超 市</div><div class="c2">本店只收你的时间</div>
<div class="dash"></div>
<div class="row"><span>顾客</span><span>{E(n['name'])}</span></div>
<div class="row"><span>账期</span><span>近{n['days']}天 · {n['date']}</span></div>
<div class="dash"></div><div class="h">购买明细（按话题）</div>{items}
<div class="dash"></div>
<div class="row b"><span>合计</span><span>{n['watched']} 条视频</span></div>
<div class="row"><span>点赞返现</span><span>每 {n['like']} 条 1 次</span></div>
<div class="row"><span>深夜加购(0-5点)</span><span>{n['late']} 条</span></div>
<div class="row"><span>营业高峰</span><span>{n['peakwin']}</span></div>
<div class="dash"></div><div class="h">收银员备注</div>{lis}
<div class="dash"></div><div class="who">{E(r['persona'])}</div>
<div class="nt">{E(r['note'])}</div>
<div class="bar"></div><div class="ft">{FOOT.format(days=n['days'])}</div>
</div></div>
<style>
body{{margin:0}}
.wrap{{width:1080px;height:1440px;background:#2b2b2b;display:flex;justify-content:center;align-items:center}}
.rc{{width:760px;height:1390px;box-sizing:border-box;background:#fbfaf6;padding:40px 56px;font-family:"SF Mono",Menlo,"PingFang SC",monospace;color:#222;font-size:26px;position:relative;
 -webkit-mask: radial-gradient(circle 12px at 50% 0,#0000 98%,#000) 50% 0/32px 100% repeat-x, linear-gradient(#000,#000);}}
.c1{{text-align:center;font-size:44px;font-weight:800;letter-spacing:4px}} .c2{{text-align:center;opacity:.6;margin-top:6px;font-size:22px}}
.dash{{border-top:3px dashed #999;margin:15px 0}} .row{{display:flex;justify-content:space-between;line-height:1.7}} .b{{font-weight:800;font-size:32px}}
.h{{font-weight:800;margin-bottom:6px}} .c{{font-size:23px;line-height:1.55;margin:2px 0}}
.who{{font-size:30px;font-weight:800;text-align:center;line-height:1.4}} .nt{{text-align:center;margin-top:10px;font-size:24px;opacity:.75}}
.bar{{height:56px;margin:18px 40px 8px;background:repeating-linear-gradient(90deg,#222 0 3px,transparent 3px 6px,#222 6px 7px,transparent 7px 11px,#222 11px 15px,transparent 15px 17px)}}
.ft{{font-size:14px;opacity:.5;text-align:center;line-height:1.4}}
</style>"""


def cover(s, r):
    n = nums(s)
    lines = "".join(f'<div class="ln"><b>{i + 1:02d}</b>{E(x)}</div>' for i, x in enumerate(r["contrasts"]))
    return f"""<div class="cv">
<div class="mast">ALGORITHM<span>抖音算法特刊</span></div>
<div class="iss">{n['date']} · 封面人物 {E(n['name'])}</div>
<div class="big">{n['watched']}</div><div class="bigl">条视频，近{n['days']}天，算法这样看你</div>
<div class="who">{E(r['persona']).replace('，', '，<br>')}</div>
<div class="lines">{lines}</div>
<div class="chart"><div class="cl">一天里你在什么时候刷</div>{bars(s['hours'], '#ff3b30', 'rgba(255,255,255,.28)', 120)}</div>
<div class="nt">「{E(r['note'])}」</div>
<div class="ft">{FOOT.format(days=n['days'])}</div></div>
<style>
body{{margin:0}}
.cv{{width:1080px;height:1440px;box-sizing:border-box;padding:64px 70px;background:linear-gradient(160deg,#141414 0%,#1f1d2b 60%,#2b1220 100%);color:#fff;font-family:"PingFang SC",sans-serif;position:relative;overflow:hidden}}
.mast{{font-family:"Songti SC","STSong",serif;font-size:150px;font-weight:900;letter-spacing:-4px;line-height:1;color:#ff3b30}} .mast span{{display:block;font-family:"PingFang SC";font-size:30px;letter-spacing:14px;color:#fff;margin-top:12px;font-weight:600}}
.iss{{font-size:22px;opacity:.6;margin-top:18px;letter-spacing:2px}}
.big{{font-family:"Songti SC",serif;font-size:230px;font-weight:900;line-height:.9;margin-top:40px}} .bigl{{font-size:30px;opacity:.85}}
.who{{font-family:"Songti SC",serif;font-size:52px;font-weight:900;line-height:1.25;margin:34px 0 26px;max-width:900px}}
.ln{{font-size:29px;line-height:1.5;margin:10px 0;display:flex;gap:18px}} .ln b{{color:#ff3b30;font-family:"SF Mono",Menlo;min-width:44px}}
.chart{{margin-top:26px}} .cl{{font-size:20px;opacity:.6;margin-bottom:10px}}
.nt{{font-family:"Songti SC",serif;font-size:40px;font-weight:900;margin-top:26px}}
.ft{{position:absolute;left:70px;right:70px;bottom:38px;font-size:16px;opacity:.45}}
</style>"""


STYLES = {"lab": lab, "receipt": receipt, "cover": cover}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("stats"); ap.add_argument("report"); ap.add_argument("out")
    ap.add_argument("--style", default="lab", choices=list(STYLES))
    a = ap.parse_args()
    s, r = json.load(open(a.stats)), json.load(open(a.report))
    page = f'<!doctype html><meta charset="utf-8">{STYLES[a.style](s, r)}'
    from playwright.sync_api import sync_playwright
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False, encoding="utf-8") as f:
        f.write(page); tmp = f.name
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 1080, "height": 1440})
        pg.goto("file://" + tmp); pg.wait_for_timeout(300)
        pg.screenshot(path=a.out); b.close()
    os.unlink(tmp)
    print(a.out)


if __name__ == "__main__":
    main()
