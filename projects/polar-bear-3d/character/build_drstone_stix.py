#!/usr/bin/env python3
# DR.STONE-STYLE GENIUS STICKMAN (C-COOL look!) — CODE-DRAWN permanent channel character!
# Locked by user 2026-12-10: two-tone spiky hair (gold+teal) + popped-collar lab coat + crossed arms!
from PIL import Image, ImageDraw
import math, os

OUT = '/home/user/Top1/exports/character/drstone/poses'
os.makedirs(OUT, exist_ok=True)
S = 2
W, H = 900 * S, 1200 * S
INK = (20, 20, 20, 255)
SKIN = (255, 255, 255, 255)
GOLD = (245, 210, 100, 255)
GOLD_D = (212, 168, 62, 255)
TEAL = (56, 168, 143, 255)
COAT = (255, 255, 255, 255)
COAT_SH = (228, 231, 236, 255)
TANK = (38, 38, 38, 255)
IRIS = (166, 107, 47, 255)
BOOT = (255, 255, 255, 255)
AMBER = (217, 138, 50, 255)

def new():
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)

def star(d, cx, cy, r_in, r_out, n, phase, fill):
    pts = []
    for i in range(2 * n):
        a = phase + i * math.pi / n
        r = r_out if i % 2 == 0 else r_in
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    d.polygon(pts, fill=fill, outline=INK)

def head(d, cx, cy, r, mouth='smirk', eyes='sharp', brows='confident'):
    # hair: gold outer star + teal inner star (two-tone spikes!)
    star(d, cx, cy - r * 0.18, r * 1.02, r * 1.72, 11, 0.25, GOLD)
    star(d, cx, cy - r * 0.12, r * 0.94, r * 1.38, 9, 0.55, TEAL)
    # face
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=SKIN, outline=INK, width=11)
    # teal fringe over forehead (3 triangles!)
    for i, (dx, w2, ln) in enumerate([(-0.52, 0.30, 0.42), (0.02, 0.34, 0.30), (0.55, 0.28, 0.46)]):
        fx = cx + dx * r
        d.polygon([(fx - w2 * r, cy - r * 0.92), (fx + w2 * r, cy - r * 0.92), (fx + w2 * r * 0.15, cy - r * 0.92 + ln * r)],
                  fill=TEAL, outline=INK)
    # eyes (sharp anime!)
    for sd in (-1, 1):
        ex = cx + sd * r * 0.40
        ey = cy + r * 0.04
        ew, eh = r * 0.30, r * 0.26
        if eyes == 'closed':
            d.arc([ex - ew, ey - eh, ex + ew, ey + eh], 200, 340, fill=INK, width=11)
            continue
        eH = eh * (1.5 if eyes == 'wide' else 1.0)
        d.ellipse([ex - ew, ey - eH, ex + ew, ey + eH], fill=(255, 255, 255, 255), outline=INK, width=9)
        ir = ew * (0.72 if eyes == 'wide' else 0.58)
        d.ellipse([ex - ir, ey - ir, ex + ir, ey + ir], fill=IRIS, outline=INK, width=6)
        d.ellipse([ex - ir * 0.38, ey - ir * 0.38, ex + ir * 0.38, ey + ir * 0.38], fill=INK)
        d.ellipse([ex - ir * 0.9, ey - ir * 1.05, ex - ir * 0.1, ey - ir * 0.25], fill=(255, 255, 255, 255))
        # sharp upper lid
        d.line([ex - ew * 1.08, ey - eH * 0.75, ex + ew * 1.08, ey - eH * (1.12 if eyes != 'wide' else 0.9)], fill=INK, width=13)
    # brows
    by = cy - r * 0.42
    for sd in (-1, 1):
        bx = cx + sd * r * 0.42
        tilt = r * 0.16 if brows == 'confident' else (-r * 0.18 if brows == 'up' else 0)
        d.line([bx - r * 0.26, by + sd * tilt, bx + r * 0.26, by - sd * tilt * 0.6], fill=INK, width=11)
    # mouth
    my = cy + r * 0.52
    mw = r * 0.34
    if mouth == 'smirk':
        d.arc([cx - mw * 1.2, my - mw * 1.15, cx + mw * 1.5, my + mw * 0.9], 20, 130, fill=INK, width=11)
    elif mouth == 'open':
        d.ellipse([cx - mw * 0.72, my - mw * 0.5, cx + mw * 0.72, my + mw * 0.85], fill=INK)
        d.pieslice([cx - mw * 0.55, my + mw * 0.05, cx + mw * 0.55, my + mw * 0.7], 0, 180, fill=(255, 120, 120, 255))
    elif mouth == 'o':
        d.ellipse([cx - mw * 0.6, my - mw * 0.75, cx + mw * 0.6, my + mw * 0.95], fill=INK)
    elif mouth == 'grin':
        d.pieslice([cx - mw * 1.1, my - mw * 0.8, cx + mw * 1.1, my + mw * 1.1], 10, 170, fill=INK)
        d.pieslice([cx - mw * 0.95, my - mw * 0.62, cx + mw * 0.95, my + mw * 0.72], 10, 170, fill=(255, 255, 255, 255))

def body(d, arm='cross', mouth='smirk', eyes='sharp', brows='confident', lean=0):
    hx, hy, r = 450 * S, 320 * S, 178 * S
    # torso base
    nx, ny = hx + lean * 40 * S, hy + r + 26 * S
    kx, ky = nx + lean * 30 * S, ny + 300 * S
    # COAT: back panel + tails
    d.polygon([(nx - 138 * S, ny - 20 * S), (nx + 138 * S, ny - 20 * S), (kx + 168 * S, ky + 70 * S), (kx - 168 * S, ky + 70 * S)],
              fill=COAT, outline=INK)
    # coat front shadow panels (open V!)
    d.polygon([(nx - 138 * S, ny - 20 * S), (nx - 42 * S, ny - 20 * S), (kx - 58 * S, ky + 70 * S), (kx - 168 * S, ky + 70 * S)],
              fill=COAT_SH, outline=INK)
    d.polygon([(nx + 138 * S, ny - 20 * S), (nx + 42 * S, ny - 20 * S), (kx + 58 * S, ky + 70 * S), (kx + 168 * S, ky + 70 * S)],
              fill=COAT_SH, outline=INK)
    # black tank (V opening!)
    d.polygon([(nx - 42 * S, ny - 10 * S), (nx + 42 * S, ny - 10 * S), (nx + 32 * S, ky + 35 * S), (nx - 32 * S, ky + 35 * S)],
              fill=TANK, outline=INK)
    # medallion + chain
    d.line([nx - 42 * S, ny + 8 * S, nx, ny + 118 * S], fill=GOLD_D, width=9)
    d.line([nx + 42 * S, ny + 8 * S, nx, ny + 118 * S], fill=GOLD_D, width=9)
    d.ellipse([nx - 26 * S, ny + 100 * S, nx + 26 * S, ny + 152 * S], fill=GOLD, outline=INK, width=8)
    # popped collar (two triangles!)
    d.polygon([(nx - 52 * S, ny - 14 * S), (nx - 118 * S, ny - 135 * S), (nx - 14 * S, ny - 36 * S)], fill=COAT, outline=INK)
    d.polygon([(nx + 52 * S, ny - 14 * S), (nx + 118 * S, ny - 135 * S), (nx + 14 * S, ny - 36 * S)], fill=COAT, outline=INK)
    # head on top!
    head(d, hx, hy, r, mouth=mouth, eyes=eyes, brows=brows)
    # legs + boots
    for sd in (-1, 1):
        lx = nx + sd * 85 * S
        d.line([lx, ky + 40 * S, lx + sd * 30 * S, ky + 235 * S], fill=INK, width=15)
        bx0, by0 = lx + sd * 30 * S - 46 * S, ky + 220 * S
        d.rounded_rectangle([bx0, by0, bx0 + 105 * S, by0 + 78 * S], radius=26 * S, fill=BOOT, outline=INK, width=9)
        d.rectangle([bx0 + 6 * S, by0 + 52 * S, bx0 + 99 * S, by0 + 72 * S], fill=AMBER)
    # arms
    sy = ny + 30 * S
    def arm_line(p0, p1, p2):
        d.line([p0, p1], fill=INK, width=17)
        d.line([p1, p2], fill=INK, width=17)
        d.ellipse([p2[0] - 30 * S, p2[1] - 30 * S, p2[0] + 30 * S, p2[1] + 30 * S], fill=INK)
    if arm == 'cross':
        arm_line((nx - 150 * S, sy - 10 * S), (nx - 60 * S, sy + 130 * S), (nx + 105 * S, sy + 168 * S))
        arm_line((nx + 150 * S, sy - 10 * S), (nx + 60 * S, sy + 165 * S), (nx - 95 * S, sy + 205 * S))
    elif arm == 'rest':
        arm_line((nx - 150 * S, sy - 10 * S), (nx - 215 * S, sy + 150 * S), (nx - 185 * S, sy + 265 * S))
        arm_line((nx + 150 * S, sy - 10 * S), (nx + 215 * S, sy + 150 * S), (nx + 185 * S, sy + 265 * S))
    elif arm == 'point':
        arm_line((nx - 150 * S, sy - 10 * S), (nx - 215 * S, sy + 150 * S), (nx - 185 * S, sy + 265 * S))
        arm_line((nx + 150 * S, sy - 10 * S), (nx + 330 * S, sy + 40 * S), (nx + 475 * S, sy - 10 * S))
    elif arm == 'talk':
        arm_line((nx - 150 * S, sy - 10 * S), (nx - 235 * S, sy + 120 * S), (nx - 320 * S, sy + 60 * S))
        arm_line((nx + 150 * S, sy - 10 * S), (nx + 245 * S, sy + 140 * S), (nx + 200 * S, sy + 250 * S))
    elif arm == 'eureka':
        arm_line((nx - 150 * S, sy - 10 * S), (nx - 215 * S, sy + 150 * S), (nx - 185 * S, sy + 265 * S))
        arm_line((nx + 150 * S, sy - 10 * S), (nx + 250 * S, sy - 60 * S), (nx + 285 * S, sy - 240 * S))
    elif arm == 'up':
        arm_line((nx - 150 * S, sy - 10 * S), (nx - 285 * S, sy - 80 * S), (nx - 315 * S, sy - 235 * S))
        arm_line((nx + 150 * S, sy - 10 * S), (nx + 285 * S, sy - 80 * S), (nx + 315 * S, sy - 235 * S))

def draw_pose(name, **kw):
    im, d = new()
    body(d, **kw)
    im.resize((900, 1200), Image.LANCZOS).save(f'{OUT}/{name}.png')
    print('pose ->', name)

# ---- POSE KIT (y4 documented names + extras!) ----
draw_pose('shrug',  arm='cross',   mouth='smirk', eyes='sharp',  brows='confident')  # SIGNATURE C-COOL!
draw_pose('rest',   arm='rest',    mouth='smirk', eyes='sharp',  brows='confident')
draw_pose('talk',   arm='talk',    mouth='open',  eyes='sharp',  brows='confident')
draw_pose('point',  arm='point',   mouth='open',  eyes='sharp',  brows='confident')
draw_pose('eureka', arm='eureka',  mouth='grin',  eyes='sharp',  brows='confident')
draw_pose('shock',  arm='up',      mouth='o',     eyes='wide',   brows='up')
draw_pose('grin',   arm='rest',    mouth='grin',  eyes='closed', brows='confident')
print('DR.STONE-STIX POSE KIT DONE!')
