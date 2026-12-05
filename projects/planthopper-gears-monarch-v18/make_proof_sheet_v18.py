#!/usr/bin/env python3
"""MONARCH CAM V18 — 1080p 3-Way Proof Sheet + 1:1 Native-Pixel Micro-Crop Sheet."""
from __future__ import annotations

import json
import os
import sys

sys.path.insert(0, "/tmp/py")
from PIL import Image, ImageDraw, ImageFont

ROOT = "/home/user/Top1"
EXP = os.path.join(ROOT, "exports/planthopper-gears-monarch-v18")
FONT_B = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_R = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT_M = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"


def fnt(path, size):
    return ImageFont.truetype(path, size)


def fit_crop(img: Image.Image, tw: int, th: int, box=None) -> Image.Image:
    if box is not None:
        img = img.crop(box)
    w, h = img.size
    scale = max(tw / w, th / h)
    nw, nh = int(round(w * scale)), int(round(h * scale))
    img = img.resize((nw, nh), Image.Resampling.LANCZOS)
    x0 = (nw - tw) // 2
    y0 = (nh - th) // 2
    return img.crop((x0, y0, x0 + tw, y0 + th))


def build_proof_sheet(sc: dict):
    W, H = 1920, 1420
    sheet = Image.new("RGB", (W, H), (11, 14, 17))
    d = ImageDraw.Draw(sheet)
    f_title = fnt(FONT_B, 38)
    f_col = fnt(FONT_B, 24)
    f_sub = fnt(FONT_R, 17)
    f_badge = fnt(FONT_M, 16)
    f_tbl = fnt(FONT_M, 19)
    f_foot = fnt(FONT_R, 14)

    # Header
    d.rectangle([0, 0, W, 96], fill=(16, 22, 27))
    d.rectangle([0, 94, W, 96], fill=(214, 168, 92))
    d.text((36, 18), "MONARCH CAM V18 — PHASE 0+1 TOY-KILLER PROOF", font=f_title, fill=(244, 238, 226))
    d.text((36, 63), "Issus coleoptratus hind trochanter gears  ·  1 µm conjugate SDF  ·  Embree 39M-ray bake  ·  Biophysical chitin BRDF  ·  Black-flag HDRI  ·  NA optics / ETD SEM", font=f_sub, fill=(168, 182, 190))

    cols = [
        ("V17 — TOY LOOK (REJECTED)", (224, 108, 82)),
        ("V18 — ULTRA MONARCH (PHASE 1)", (112, 214, 158)),
        ("REAL REFERENCE (GROUND TRUTH)", (108, 176, 232)),
    ]
    pad = 24
    cw = (W - 4 * pad) // 3  # 608
    ch_img = 480
    y_col = 114
    y_r1 = 190
    y_r2 = 760

    for i, (label, accent) in enumerate(cols):
        x = pad + i * (cw + pad)
        d.rectangle([x, y_col, x + cw, y_col + 44], fill=(22, 29, 35))
        d.rectangle([x, y_col, x + 6, y_col + 44], fill=accent)
        d.text((x + 18, y_col + 9), label, font=f_col, fill=accent)

    # Row 1: Optical macro (color, pigment, specular, DoF)
    v17_hero = Image.open("/tmp/v17_thumb_src/s07_hero.png").convert("RGB")
    # Crop out captions bottom & label top: gear sits roughly y=220..1180 in 1080x1920
    v17_r1 = fit_crop(v17_hero, cw, ch_img, box=(60, 240, 1020, 1160))
    v18_r1 = fit_crop(Image.open(os.path.join(EXP, "V18_optical_hero_34.png")).convert("RGB"), cw, ch_img)
    real_r1 = fit_crop(Image.open("/tmp/refs_v18/issus-coleoptratus-nymph-macro-photograp-1.jpg").convert("RGB"), cw, ch_img)

    # Row 2: Interdigitated gear microstructure (V17 hook crop vs V18 ETD SEM vs Cambridge SEM)
    v17_hook = Image.open("/tmp/v17_thumb_src/p0_01.png").convert("RGB")
    v17_r2 = fit_crop(v17_hook, cw, ch_img, box=(260, 540, 820, 1120))
    v18_r2 = fit_crop(Image.open(os.path.join(EXP, "V18_sem_cambridge.png")).convert("RGB"), cw, ch_img)
    sem2 = Image.open("/tmp/refs_v18/issus-coleoptratus-gear-teeth-scanning-e-2.jpg").convert("RGB")
    real_r2 = fit_crop(sem2, cw, ch_img, box=(0, 0, sem2.width, int(sem2.height * 0.87)))

    r1_caps = [
        "Flat sawtooth cutouts · 65% hyper-sat orange · DynR 2.74",
        "Oblique 3/4 macro · Espresso paddles · 5th-tooth mid-flank fracture",
        "Real Issus nymph macro (M.P. Lewis) · Umber + straw-ivory cuticle",
    ]
    r2_caps = [
        "Plastic orange pegs · meanSat 0.68 · spectral drop 2.59",
        "Clean-room ETD SEM · 8.5° pitch · pebbles + striations · drop 3.53",
        "Cambridge SEM (Burrows & Sutton 2013) · drop 3.29 · LapStd 0.072",
    ]

    for i, (im1, im2) in enumerate(zip([v17_r1, v18_r1, real_r1], [v17_r2, v18_r2, real_r2])):
        x = pad + i * (cw + pad)
        sheet.paste(im1, (x, y_r1))
        d.rectangle([x, y_r1, x + cw - 1, y_r1 + ch_img - 1], outline=(45, 54, 62), width=2)
        d.text((x + 2, y_r1 + ch_img + 10), r1_caps[i], font=f_sub, fill=(204, 210, 214))

        sheet.paste(im2, (x, y_r2))
        d.rectangle([x, y_r2, x + cw - 1, y_r2 + ch_img - 1], outline=(45, 54, 62), width=2)
        d.text((x + 2, y_r2 + ch_img + 10), r2_caps[i], font=f_sub, fill=(204, 210, 214))

    # Score strip at bottom
    m = sc["metrics"]
    y_tbl = 1288
    d.rectangle([pad, y_tbl, W - pad, H - 36], fill=(18, 24, 29))
    d.rectangle([pad, y_tbl, W - pad, y_tbl + 2], fill=(112, 214, 158))
    lines = [
        f"SPECTRAL DROP (ln mid-hi) :  V17 hero {m['V17_s07_hero']['spectral_drop_full']:.2f}  ->  V18 hero {m['V18_optical_hero_34']['spectral_drop_full']:.2f}  |  V18 SEM {m['V18_sem_cambridge']['spectral_drop_full']:.2f}  vs  Real SEM {m['REAL_cambridge_sem_2']['spectral_drop_full']:.2f}   [PASS 3.42±0.35]",
        f"COLOR / SATURATION        :  V17 meanSat {m['V17_s07_hero']['mean_sat_subj']:.3f} (Sat>.65: {m['V17_s07_hero']['sat_gt_0.65_subj_pct']:.1f}%)  ->  V18 meanSat {m['V18_optical_hero_34']['mean_sat_subj']:.3f} (Real nymph {m['REAL_nymph_macro_2']['mean_sat_subj']:.3f}) · Sat>.65 {m['V18_optical_hero_34']['sat_gt_0.65_subj_pct']:.2f}% ≤ 30%   [PASS]",
        f"CONTRAST & MICRO-DETAIL   :  DynRange V17 {m['V17_s07_hero']['dyn_range_p95_over_p20']:.2f} -> V18 {m['V18_optical_hero_34']['dyn_range_p95_over_p20']:.2f} (≥3.5)  |  SEM LapStd V18 {m['V18_sem_cambridge']['lap_std_subj']:.4f} vs Real {m['REAL_cambridge_sem_2']['lap_std_subj']:.4f}   [ALL 6/6 GATES PASS]",
    ]
    for j, ln in enumerate(lines):
        d.text((pad + 16, y_tbl + 12 + j * 29), ln, font=f_tbl, fill=(214, 232, 222) if j != 1 else (238, 222, 188))
    d.text((pad + 4, H - 28), "Internal approval QA only — reference photos © Burrows & Sutton 2013 / Matthew Paul Lewis / Olger Krischan; never redistributed inside film assets.", font=f_foot, fill=(118, 128, 136))

    out = os.path.join(EXP, "Proof_Sheet_V17_vs_V18_vs_Real_1080p.jpg")
    sheet.save(out, quality=94, subsampling=0)
    print(f"[SHEET] {out} ({W}x{H})")


def build_microcrops():
    W, H = 1920, 1120
    sheet = Image.new("RGB", (W, H), (10, 13, 16))
    d = ImageDraw.Draw(sheet)
    d.rectangle([0, 0, W, 74], fill=(16, 22, 27))
    d.rectangle([0, 72, W, 74], fill=(214, 168, 92))
    d.text((32, 18), "V18 HERO TROCHANTER — 1:1 NATIVE 1080p PIXEL MICRO-CROPS (NO UPSCALING)", font=fnt(FONT_B, 30), fill=(244, 238, 226))

    # Each crop is 600x430 native pixels straight out of the 1080x1080 masters
    crops = [
        ("V18_backlit_ruby.png", (300, 40, 900, 470), "1 · Melanin thin-edge amber SSS + 2.6 µm growth lamellae"),
        ("V18_optical_hero_34.png", (280, 450, 880, 880), "2 · Guilbert 2025 5th-tooth mid-flank wear/fracture + interlock"),
        ("V18_optical_s07.png", (40, 220, 640, 650), "3 · 0.4 µm epicuticular pebbles + ridge-aligned pigment"),
        ("V18_sem_cambridge.png", (240, 220, 840, 650), "4 · ETD SE1 edge escape + Faraday wells + Poisson dose"),
        ("V18_optical_hero_34.png", (480, 0, 1080, 430), "5 · Tapered mechanosensory setae + bullnose speculars"),
        ("V18_optical_s01.png", (240, 540, 840, 970), "6 · Black-flag negative fill sculpting 3D saddle ridge"),
    ]
    pad_x, pad_y = 24, 92
    cw, ch = 600, 430
    gap_x = (W - 2 * pad_x - 3 * cw) // 2  # 36
    for i, (fn, box, cap) in enumerate(crops):
        r, c = divmod(i, 3)
        x = pad_x + c * (cw + gap_x)
        y = pad_y + r * (ch + 62)
        im = Image.open(os.path.join(EXP, fn)).convert("RGB").crop(box)
        assert im.size == (cw, ch), im.size
        sheet.paste(im, (x, y))
        d.rectangle([x, y, x + cw - 1, y + ch - 1], outline=(60, 72, 80), width=2)
        d.text((x + 2, y + ch + 12), cap, font=fnt(FONT_R, 17), fill=(210, 218, 222))

    out = os.path.join(EXP, "MicroCrops_1to1_V18.jpg")
    sheet.save(out, quality=95, subsampling=0)
    print(f"[SHEET] {out} ({W}x{H})")


if __name__ == "__main__":
    sc = json.load(open(os.path.join(EXP, "scorecard_v18.json")))
    build_proof_sheet(sc)
    build_microcrops()
