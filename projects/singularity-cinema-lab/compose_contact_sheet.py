#!/usr/bin/env python3
"""
SINGULARITY HORIZON — Editorial IMAX Director's Bento Contact Sheet Compositor (Python + Pillow).
Assembles the 8 pure-GLSL WebGL2 rendered shots from `/tmp/singularity_cinema_stills/` into a
dark cinema bento contact sheet with crisp technical metadata, rounded cinema cards, and optical polish.
"""
import json
import os
import sys

sys.path.insert(0, '/tmp/py')
from PIL import Image, ImageDraw, ImageFilter, ImageFont

RAW_DIR = '/tmp/singularity_cinema_stills'
EXPORT_DIR = os.path.abspath('exports/singularity-cinema-lab')
os.makedirs(EXPORT_DIR, exist_ok=True)


def load_font(paths, size):
    for p in paths:
        if os.path.isfile(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


FONT_BOLD = [
    '/tmp/sparticuz_libs/fonts/fonts/Open_Sans/OpenSans-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
]
FONT_REG = [
    '/tmp/sparticuz_libs/fonts/fonts/Open_Sans/OpenSans-Regular.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
]
FONT_MONO = [
    '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf',
]


def rounded_mask(size, radius):
    w, h = size
    scale = 2
    mask = Image.new('L', (w * scale, h * scale), 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle([0, 0, w * scale - 1, h * scale - 1], radius=radius * scale, fill=255)
    return mask.resize((w, h), Image.Resampling.LANCZOS)


def paste_cinema_tile(canvas, img_path, box, code_text, title_text, right_tag='', radius=18):
    x, y, w, h = box
    im = Image.open(img_path).convert('RGBA')
    if im.size != (w, h):
        im = im.resize((w, h), Image.Resampling.LANCZOS)

    # Bottom optical gradient scrim for clean cinema telemetry legibility
    scrim = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    sd = ImageDraw.Draw(scrim)
    scrim_h = min(115, int(h * 0.28))
    for sy in range(scrim_h):
        t = sy / max(1, scrim_h - 1)
        alpha = int(185 * (t ** 1.75))
        sd.line([(0, h - scrim_h + sy), (w, h - scrim_h + sy)], fill=(4, 6, 10, alpha))

    im = Image.alpha_composite(im, scrim)

    # Crisp subtle cinema labels inside bottom-left of tile
    td = ImageDraw.Draw(im)
    f_code = load_font(FONT_MONO, 16)
    f_title = load_font(FONT_BOLD, 21)
    f_tag = load_font(FONT_MONO, 15)

    pad_x = 22
    code_y = h - 58
    title_y = h - 35

    td.text((pad_x, code_y), code_text, font=f_code, fill=(244, 186, 98, 230))
    td.text((pad_x, title_y), title_text, font=f_title, fill=(242, 246, 252, 245))
    if right_tag:
        bbox = td.textbbox((0, 0), right_tag, font=f_tag)
        tw = bbox[2] - bbox[0]
        td.text((w - tw - pad_x, title_y + 3), right_tag, font=f_tag, fill=(175, 190, 212, 205))

    # Subtle 1px inner glass rim border
    border_layer = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    bd = ImageDraw.Draw(border_layer)
    bd.rounded_rectangle([0, 0, w - 1, h - 1], radius=radius, outline=(255, 224, 172, 42), width=2)
    im = Image.alpha_composite(im, border_layer)

    mask = rounded_mask((w, h), radius)

    # Soft drop shadow on dark studio board
    shadow = Image.new('RGBA', (w + 40, h + 40), (0, 0, 0, 0))
    sh_draw = ImageDraw.Draw(shadow)
    sh_draw.rounded_rectangle([20, 24, 20 + w, 24 + h], radius=radius, fill=(0, 0, 0, 175))
    shadow = shadow.filter(ImageFilter.GaussianBlur(12))
    canvas.alpha_composite(shadow, (x - 20, y - 20))

    canvas.paste(im, (x, y), mask)


def main():
    W = 2400
    H = 3190
    sheet = Image.new('RGBA', (W, H), (8, 10, 14, 255))
    draw = ImageDraw.Draw(sheet)

    # Subtle ambient top glow on studio board
    glow = Image.new('RGBA', (W, 500), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([400, -260, 2000, 280], fill=(245, 165, 65, 24))
    glow = glow.filter(ImageFilter.GaussianBlur(90))
    sheet.alpha_composite(glow, (0, 0))

    draw = ImageDraw.Draw(sheet)
    margin = 82
    gap = 16
    inner_w = W - 2 * margin  # 2236 px

    # Header bar
    f_hdr_tag = load_font(FONT_MONO, 19)
    f_hdr_main = load_font(FONT_BOLD, 38)
    f_hdr_sub = load_font(FONT_MONO, 18)

    draw.text(
        (margin, 46),
        'PURE PROCEDURAL HTML5 + WEBGL2 GLSL RAYMARCHING  //  ZERO BLENDER  //  ZERO AI IMAGES',
        font=f_hdr_tag,
        fill=(245, 185, 95, 240),
    )
    draw.text(
        (margin, 78),
        'SINGULARITY HORIZON — ALGORITHMIC 3D CINEMA CONTACT SHEET',
        font=f_hdr_main,
        fill=(244, 247, 252, 255),
    )
    right_spec = 'ENGINE: THREE.JS + CUSTOM GLSL SHADERS  |  ACES FILMIC  |  PYTHON COMPOSITOR'
    rb = draw.textbbox((0, 0), right_spec, font=f_hdr_sub)
    draw.text((W - margin - (rb[2] - rb[0]), 92), right_spec, font=f_hdr_sub, fill=(148, 162, 184, 225))
    draw.line([(margin, 138), (W - margin, 138)], fill=(255, 210, 140, 48), width=2)

    # =========================================================================
    # UPPER BENTO BOARD (Matches exact architectural bento layout from reference)
    # =========================================================================
    y_top = 166
    hero_w = 1472
    hero_h = 836
    right_w = inner_w - hero_w - gap  # 748
    small_h = (hero_h - gap) // 2     # 410

    # Tile 1: Gargantua Black Hole Hero (Top-Left 2x2 Bento Span)
    paste_cinema_tile(
        sheet,
        os.path.join(RAW_DIR, 'shot_00_gargantua_hero.png'),
        (margin, y_top, hero_w, hero_h),
        'SCENE I · SHOT 01 · IMAX 65MM',
        'GARGANTUA — EVENT HORIZON & PHOTON RING',
        '50MM ANAMORPHIC · KERR GEODESIC',
        radius=18,
    )

    # Tile 2: Eclipse Monoliths Wide (Top-Right Upper)
    rx = margin + hero_w + gap
    paste_cinema_tile(
        sheet,
        os.path.join(RAW_DIR, 'shot_01_monoliths_wide.png'),
        (rx, y_top, right_w, small_h),
        'SCENE II · SHOT 02',
        'ECLIPSE MONOLITHS — WIDE PLAN',
        '35MM',
        radius=16,
    )

    # Tile 3: Golden Halo & Split Obsidian (Top-Right Lower)
    paste_cinema_tile(
        sheet,
        os.path.join(RAW_DIR, 'shot_02_golden_halo.png'),
        (rx, y_top + small_h + gap, right_w, small_h),
        'SCENE II · SHOT 03',
        'GOLDEN HALO & FRACTURED OBSIDIAN',
        '85MM',
        radius=16,
    )

    # Middle 3-Up Row
    y_mid = y_top + hero_h + gap
    col3_w1 = 734
    col3_w2 = 734
    col3_w3 = inner_w - col3_w1 - col3_w2 - 2 * gap  # 736
    row_mid_h = 430

    paste_cinema_tile(
        sheet,
        os.path.join(RAW_DIR, 'shot_03_stormy_ocean.png'),
        (margin, y_mid, col3_w1, row_mid_h),
        'SCENE II · SHOT 04',
        'STORMY OCEAN — FRESNEL SPECULAR GLINT',
        '28MM DUTCH',
        radius=16,
    )

    paste_cinema_tile(
        sheet,
        os.path.join(RAW_DIR, 'shot_04_accretion_closeup.png'),
        (margin + col3_w1 + gap, y_mid, col3_w2, row_mid_h),
        'SCENE I · SHOT 05',
        'RELATIVISTIC ACCRETION DISK — DOPPLER',
        '100MM MACRO',
        radius=16,
    )

    paste_cinema_tile(
        sheet,
        os.path.join(RAW_DIR, 'shot_05_mirror_fjord.png'),
        (margin + col3_w1 + col3_w2 + 2 * gap, y_mid, col3_w3, row_mid_h),
        'SCENE III · SHOT 06',
        'MIRROR CALM OF NORTHERN BASALT FJORD',
        '32MM PRIME',
        radius=16,
    )

    # Ultra-Wide 24:9 Panoramic Strip
    y_pano = y_mid + row_mid_h + gap
    pano_h = 520
    paste_cinema_tile(
        sheet,
        os.path.join(RAW_DIR, 'shot_06_valley_panorama.png'),
        (margin, y_pano, inner_w, pano_h),
        'SCENE III · PANORAMA 24:9',
        'BASALT FJORD — VOLUMETRIC VALLEY MIST & RIM BACKLIGHT',
        'ULTRA-PANAVISION 70 · RAYMARCHED FOG',
        radius=18,
    )

    # Mid-board technical divider bar (like the contact sheet footer in reference)
    y_div = y_pano + pano_h + 18
    f_div = load_font(FONT_MONO, 16)
    draw = ImageDraw.Draw(sheet)
    draw.text(
        (margin + 6, y_div),
        'SCENE I: GARGANTUA GEODESICS      SCENE II: ECLIPSE MONOLITHS      SCENE III: BASALT FJORD      SCENE IV: APEX COLOSSUS',
        font=f_div,
        fill=(145, 156, 175, 200),
    )
    r_div = '100% CODE-GENERATED IN HTML5 / GLSL  ·  NO BLENDER  ·  NO AI'
    rdb = draw.textbbox((0, 0), r_div, font=f_div)
    draw.text((W - margin - (rdb[2] - rdb[0]), y_div), r_div, font=f_div, fill=(245, 185, 95, 215))

    # =========================================================================
    # LOWER FEATURE FRAME: THE 400M BIOMECHANICAL COLOSSUS STRIDER IN FJORD MIST
    # =========================================================================
    y_colossus = y_div + 42
    colossus_h = 960
    paste_cinema_tile(
        sheet,
        os.path.join(RAW_DIR, 'shot_07_colossus_strider.png'),
        (margin, y_colossus, inner_w, colossus_h),
        'SCENE IV · HERO FEATURE FRAME · 400M SCALE',
        'THE FJORD STRIDER — ARTICULATED SDF TITAN IN VOLUMETRIC CANYON MIST',
        '40MM ANAMORPHIC · ZERO AI / ZERO BLENDER',
        radius=22,
    )

    # Save full-resolution PNG + crisp high-bitrate JPG
    out_png = os.path.join(EXPORT_DIR, 'Singularity-Horizon-3D-HTML-Contact-Sheet.png')
    out_jpg = os.path.join(EXPORT_DIR, 'Singularity-Horizon-3D-HTML-Contact-Sheet.jpg')
    rgb = sheet.convert('RGB')
    rgb.save(out_png, optimize=True)
    rgb.save(out_jpg, quality=95, subsampling=0)
    print(f'[Compositor] Saved PNG -> {out_png}')
    print(f'[Compositor] Saved JPG -> {out_jpg}')


if __name__ == '__main__':
    main()
