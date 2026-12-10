#!/usr/bin/env python3
# Green-screen keyer for STIX AI frames (skill method C: green #00B140 → transparent + spill kill!)
from PIL import Image, ImageChops, ImageFilter
import os

SRC = '/home/user/Top1/exports/character/drstone/frames_ai'
DST = '/home/user/Top1/exports/character/drstone/frames_keyed'
os.makedirs(DST, exist_ok=True)

def key(fn):
    im = Image.open(f'{SRC}/{fn}').convert('RGBA')
    r, g, b, _ = im.split()
    rb = ImageChops.lighter(r, b)              # max(r,b)
    green = ImageChops.subtract(g, rb)          # green dominance!
    mask = green.point(lambda v: 255 if v > 38 else 0)
    mask = mask.filter(ImageFilter.MaxFilter(7))    # eat green halo!
    alpha = mask.point(lambda v: 255 - v)
    # spill kill: reduce green where still visible
    g2 = ImageChops.subtract(g, green.point(lambda v: int(v * 0.75)))
    out = Image.merge('RGBA', (r, g2, b, alpha))
    out.save(f'{DST}/{fn}')
    print('keyed ->', fn)

for f in sorted(os.listdir(SRC)):
    if f.endswith('.png'):
        key(f)

# montage: checkerboard + dark to PROVE the cutouts!
names = sorted(os.listdir(SRC))
CW, CH, cols = 520, 700, 7
sheet = Image.new('RGB', (cols * CW, CH), (240, 240, 240))
from PIL import ImageDraw, ImageFont
d = ImageDraw.Draw(sheet)
try:
    fnt = ImageFont.truetype('/tmp/fonts/DejaVuSans-Bold.ttf', 30)
except Exception:
    fnt = ImageFont.load_default()
for i, n in enumerate(names):
    im = Image.open(f'{DST}/{n}')
    # half white / half dark bg to show the alpha edge!
    bg = Image.new('RGB', (CW - 16, CH - 70), (255, 255, 255))
    dd = ImageDraw.Draw(bg)
    dd.rectangle([0, bg.height // 2, bg.width, bg.height], fill=(20, 26, 36))
    im2 = im.copy()
    im2.thumbnail((CW - 30, CH - 100))
    bg.paste(im2, ((bg.width - im2.width) // 2, (bg.height - im2.height) // 2), im2)
    sheet.paste(bg, (i * CW + 8, 56))
    d.rectangle([i * CW + 3, 3, i * CW + CW - 6, CH - 6], outline=(25, 25, 25), width=6)
    d.text((i * CW + 18, 14), n.replace('.png', '').upper(), fill=(5, 5, 5), font=fnt)
sheet.save(f'{DST}/AI-FRAMES-KEYED.jpg', quality=88)
print('montage ok')
