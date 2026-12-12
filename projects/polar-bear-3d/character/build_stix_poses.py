#!/usr/bin/env python3
# STIX — the channel stickman! Pose kit (y4 storytime law: 6 poses + reaction closeups!)
# Drawn in CODE = identical proportions every pose (consistent identity!)
from PIL import Image, ImageDraw
import math, os

OUT = '/home/user/Top1/exports/character/poses'
os.makedirs(OUT, exist_ok=True)
S = 2  # supersample
W, H = 900 * S, 1200 * S
INK = (17, 24, 39, 255)      # obsidian ink line
FACE = (255, 255, 255, 255)  # white face fill
CAP = (217, 138, 50, 255)    # chitin amber cap!
CYAN = (58, 212, 190, 255)   # arthrodial cyan accent
GOLD = (247, 195, 95, 255)   # spine gold accent

def new():
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)

def line(d, pts, w=14):
    d.line(pts, fill=INK, width=w, joint='curve')
    for p in (pts[0], pts[-1]):
        d.ellipse([p[0]-w//2, p[1]-w//2, p[0]+w//2, p[1]+w//2], fill=INK)

def head(d, cx, cy, r, mouth='smile', eyes='open', brows='calm'):
    d.ellipse([cx-r, cy-r, cx+r, cy+r], fill=FACE, outline=INK, width=12)
    # eyes
    er = r * 0.14
    for sd in (-1, 1):
        ex = cx + sd * r * 0.38
        ey = cy - r * 0.12
        if eyes == 'closed':
            d.arc([ex-er*1.6, ey-er*1.2, ex+er*1.6, ey+er*1.6], 200, 340, fill=INK, width=10)
        else:
            eR = er * (1.9 if eyes == 'wide' else 1.4)
            d.ellipse([ex-eR, ey-eR, ex+eR, ey+eR], fill=INK)
            if eyes == 'wide':
                d.ellipse([ex-eR*2.6, ey-eR*2.6, ex+eR*2.6, ey+eR*2.6], outline=INK, width=8)
    # brows
    by = cy - r * 0.42
    for sd in (-1, 1):
        bx = cx + sd * r * 0.38
        tilt = 0
        if brows == 'up': tilt = -sd * r * 0.22
        if brows == 'angry': tilt = sd * r * 0.22
        d.line([bx - r*0.22, by + tilt*0.6, bx + r*0.22, by - tilt*0.6], fill=INK, width=10)
    # mouth
    my = cy + r * 0.38
    mw = r * 0.42
    if mouth == 'smile':
        d.arc([cx-mw, my-mw*0.8, cx+mw, my+mw*0.9], 15, 165, fill=INK, width=10)
    elif mouth == 'talk':
        d.ellipse([cx-mw*0.5, my-mw*0.45, cx+mw*0.5, my+mw*0.55], fill=INK)
    elif mouth == 'o':
        d.ellipse([cx-mw*0.55, my-mw*0.7, cx+mw*0.55, my+mw*0.9], fill=INK)
    elif mouth == 'grin':
        d.pieslice([cx-mw, my-mw*0.9, cx+mw, my+mw*1.0], 10, 170, fill=INK)
        d.pieslice([cx-mw*0.86, my-mw*0.72, cx+mw*0.86, my+mw*0.72], 10, 170, fill=(255,255,255,255))
    elif mouth == 'flat':
        d.line([cx-mw*0.6, my, cx+mw*0.6, my], fill=INK, width=10)

def cap(d, cx, cy, r):
    # tiny explorer cap (amber!)
    d.pieslice([cx-r*0.95, cy-r*1.32, cx+r*0.95, cy-r*0.28], 180, 360, fill=CAP, outline=INK, width=10)
    d.rectangle([cx-r*1.05, cy-r*0.42, cx+r*0.35, cy-r*0.24], fill=CAP, outline=INK, width=10)

def body(d, lean=0, arm='rest', leg='stand', mouth='smile', eyes='open', brows='calm'):
    hx, hy = 450 * S, 330 * S          # head center
    r = 150 * S
    head(d, hx, hy, r, mouth=mouth, eyes=eyes, brows=brows)
    cap(d, hx, hy, r)
    nx, ny = hx, hy + r + 20 * S
    kx, ky = nx + lean * 60 * S, ny + 300 * S
    line(d, [(nx, ny), (kx, ky)], 16)  # torso
    # legs
    if leg == 'stand':
        line(d, [(kx, ky), (kx - 130 * S, ky + 280 * S)], 14)
        line(d, [(kx, ky), (kx + 130 * S, ky + 280 * S)], 14)
    elif leg == 'walk':
        line(d, [(kx, ky), (kx - 190 * S, ky + 250 * S)], 14)
        line(d, [(kx, ky), (kx + 120 * S, ky + 290 * S)], 14)
    # arms
    sy = ny + 60 * S
    if arm == 'rest':
        line(d, [(nx, sy), (nx - 170 * S, sy + 200 * S)], 14)
        line(d, [(nx, sy), (nx + 170 * S, sy + 200 * S)], 14)
    elif arm == 'point':
        line(d, [(nx, sy), (nx - 150 * S, sy + 180 * S)], 14)
        line(d, [(nx, sy), (nx + 330 * S, sy - 30 * S)], 14)  # pointing arm!
        d.ellipse([nx + 320 * S, sy - 60 * S, nx + 380 * S, sy], fill=INK)  # hand
    elif arm == 'up':
        line(d, [(nx, sy), (nx - 180 * S, sy - 160 * S)], 14)
        line(d, [(nx, sy), (nx + 180 * S, sy - 160 * S)], 14)
    elif arm == 'teach':
        line(d, [(nx, sy), (nx - 160 * S, sy + 170 * S)], 14)
        line(d, [(nx, sy), (nx + 210 * S, sy - 130 * S)], 14)
    elif arm == 'talk':
        line(d, [(nx, sy), (nx - 200 * S, sy + 60 * S)], 14)
        line(d, [(nx, sy), (nx + 190 * S, sy + 110 * S)], 14)

def draw_pose(name, **kw):
    im, d = new()
    body(d, **kw)
    im = im.resize((900, 1200), Image.LANCZOS)
    p = f'{OUT}/{name}.png'
    im.save(p)
    print('pose ->', p)

def closeup(name, mouth, eyes, brows):
    im, d = new()
    hx, hy = 450 * S, 520 * S
    r = 330 * S
    head(d, hx, hy, r, mouth=mouth, eyes=eyes, brows=brows)
    cap(d, hx, hy, r)
    im = im.resize((900, 1200), Image.LANCZOS)
    p = f'{OUT}/{name}.png'
    im.save(p)
    print('closeup ->', p)

# ---- THE POSE KIT (y4 law: 6 poses + 3 mouths + reaction closeups!) ----
draw_pose('rest',   mouth='smile', eyes='open',  brows='calm',  arm='rest',  leg='stand')
draw_pose('talk',   mouth='talk',  eyes='open',  brows='calm',  arm='talk',  leg='stand')
draw_pose('point',  mouth='talk',  eyes='open',  brows='calm',  arm='point', leg='stand')
draw_pose('shock',  mouth='o',     eyes='wide',  brows='up',    arm='up',    leg='stand')
draw_pose('teach',  mouth='talk',  eyes='open',  brows='calm',  arm='teach', leg='stand')
draw_pose('grin',   mouth='grin',  eyes='closed',brows='calm',  arm='rest',  leg='walk')
closeup('react_shock', 'o', 'wide', 'up')
closeup('react_grin', 'grin', 'closed', 'calm')
closeup('react_flat', 'flat', 'open', 'angry')
print('STIX POSE KIT DONE!')
