#!/usr/bin/env python3
# Normalize keyed AI frames: alpha-bbox crop -> fixed height -> bottom-center (skill law: same size every frame!)
from PIL import Image, ImageDraw, ImageFont
import os

SRC = '/home/user/Top1/exports/character/drstone/frames_keyed'
DST = '/home/user/Top1/exports/character/drstone/frames_final'
os.makedirs(DST, exist_ok=True)
CW, CH = 900, 1200

def norm(fn):
    im = Image.open(f'{SRC}/{fn}').convert('RGBA')
    bb = im.getbbox()
    if not bb:
        print('EMPTY', fn); return
    im = im.crop(bb)
    h = 1000
    w = int(im.width * h / im.height)
    im = im.resize((w, h), Image.LANCZOS)
    canvas = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
    canvas.paste(im, ((CW - w) // 2, CH - h), im)   # bottom-center anchored (engine law!)
    canvas.save(f'{DST}/{fn}')
    print('norm ->', fn, f'({w}x{h})')

for f in sorted(os.listdir(SRC)):
    if f.endswith('.png') and f != 'grin.png':   # grin = double character = regenerate first!
        norm(f)

names = [f for f in sorted(os.listdir(DST)) if f.endswith('.png')]
CW2, CH2 = 560, 760
sheet = Image.new('RGB', (len(names) * CW2, CH2), (255, 255, 255))
d = ImageDraw.Draw(sheet)
try:
    fnt = ImageFont.truetype('/tmp/fonts/DejaVuSans-Bold.ttf', 32)
except Exception:
    fnt = ImageFont.load_default()
for i, n in enumerate(names):
    im = Image.open(f'{DST}/{n}')
    bg = Image.new('RGB', (CW2 - 12, CH2 - 76), (255, 255, 255))
    dd = ImageDraw.Draw(bg)
    dd.rectangle([0, bg.height // 2, bg.width, bg.height], fill=(20, 26, 36))
    im2 = im.copy(); im2.thumbnail((CW2 - 40, CH2 - 110))
    bg.paste(im2, ((bg.width - im2.width) // 2, bg.height - im2.height), im2)
    sheet.paste(bg, (i * CW2 + 6, 62))
    d.rectangle([i * CW2 + 3, 3, i * CW2 + CW2 - 6, CH2 - 6], outline=(25, 25, 25), width=6)
    d.text((i * CW2 + 18, 16), n.replace('.png', '').upper(), fill=(5, 5, 5), font=fnt)
sheet.save(f'{DST}/FRAMES-FINAL.jpg', quality=88)
print('final montage ok')
