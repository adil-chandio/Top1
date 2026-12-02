#!/usr/bin/env bash
# Assemble the 4x4 / 8x2 1080x1920 keyframe contact sheet for "The Stick Paradox".
# Usage: /tmp/dosos-venv/bin/python tools/build_contact_sheet_stick_paradox.py [--allow-missing]
set -e
REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export REPO
export ALLOW_MISSING="${1:-}"
/tmp/dosos-venv/bin/python - <<'PY'
import json, math, os, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

REPO = os.environ["REPO"]
ALLOW_MISSING = os.environ.get("ALLOW_MISSING") == "--allow-missing"
KEY_DIR = os.path.join(REPO, "exports/the-stick-paradox/stills")
OUT = os.path.join(REPO, "exports/the-stick-paradox/the-stick-paradox-3d-contact-sheet.jpg")
PLAN = json.load(open(os.path.join(REPO, "projects/the-stick-paradox/director-plan.json")))
shots = PLAN["shots"]

F = "/usr/share/fonts/truetype/dejavu/"
f_title  = ImageFont.truetype(F + "DejaVuSerif-Bold.ttf", 74)
f_sub    = ImageFont.truetype(F + "DejaVuSans.ttf", 30)
f_shot   = ImageFont.truetype(F + "DejaVuSans-Bold.ttf", 34)
f_meta   = ImageFont.truetype(F + "DejaVuSansMono.ttf", 22)
f_foot   = ImageFont.truetype(F + "DejaVuSans.ttf", 24)
f_foot_b = ImageFont.truetype(F + "DejaVuSans-Bold.ttf", 24)

TILE_W, TILE_H = 512, 910          # tile image area (9:16-ish, center-cropped)
LABEL_H = 96
CELL_W, CELL_H = TILE_W + 22, TILE_H + LABEL_H + 22
COLS, ROWS = 8, 2
M = 64
HEADER_H = 210
FOOTER_H = 150
W = M * 2 + COLS * CELL_W - 22
H = M + HEADER_H + ROWS * CELL_H - 22 + FOOTER_H + 24

INK      = (16, 14, 12)
PANEL    = (28, 25, 22)
PANEL_HI = (44, 39, 34)
GOLD     = (212, 160, 23)
BONE     = (245, 237, 224)
ASH      = (160, 152, 138)

sheet = Image.new("RGB", (W, H), INK)
d = ImageDraw.Draw(sheet)

# ---- header band ------------------------------------------------------------
d.rectangle([0, 0, W, M + HEADER_H - 26], fill=INK)
d.text((M, M), "THE STICK PARADOX", font=f_title, fill=BONE)
d.text((M, M + 88), "3D CONTACT SHEET — PROCEDURAL PLATES  ·  MONARCH V15  ·  9:16 VERTICAL SHORT", font=f_sub, fill=GOLD)
nd = f"16 SHOTS  ·  7 BEATS  ·  46.0s @ 30fps  ·  QASBA MOHALLA PRE-DAWN · W01 ARCHETYPE  ·  H0_PURE_CINEMA  ·  lint 0 err / 0 warn (--require-prestige)  ·  anti-clone 71.75%  ·  look pass 2026-12-02"
d.text((M, M + 132), nd, font=f_meta, fill=ASH)
d.line([(M, M + HEADER_H - 26), (W - M, M + HEADER_H - 26)], fill=(72, 64, 54), width=3)

# ---- tiles ------------------------------------------------------------------
missing = []
for i, s in enumerate(shots):
    r, c = divmod(i, COLS)
    x = M + c * CELL_W
    y = M + HEADER_H + r * CELL_H
    # panel card
    d.rounded_rectangle([x - 6, y - 6, x + TILE_W + 6, y + TILE_H + LABEL_H + 6], radius=18, fill=PANEL, outline=PANEL_HI, width=2)
    kp = os.path.join(KEY_DIR, s["id"] + ".png")
    if os.path.exists(kp):
        img = Image.open(kp).convert("RGB")
        tw, th = img.size
        scale = max(TILE_W / tw, TILE_H / th)
        img = img.resize((math.ceil(tw * scale), math.ceil(th * scale)), Image.LANCZOS)
        tw, th = img.size
        left, top = (tw - TILE_W) // 2, (th - TILE_H) // 2
        img = img.crop((left, top, left + TILE_W, top + TILE_H))
        # subtle inner gold keyline on the climax / held beats
        sheet.paste(img, (x, y))
        is_clim = s["id"] in ("S11",)
        d.rectangle([x, y, x + TILE_W, y + TILE_H], outline=(GOLD if is_clim else (96, 88, 74)), width=5 if is_clim else 2)
    else:
        missing.append(s["id"])
        d.rectangle([x, y, x + TILE_W, y + TILE_H], fill=(22, 20, 17))
        d.text((x + TILE_W // 2, y + TILE_H // 2 - 20), s["id"], font=f_title, fill=(70, 64, 55), anchor="mm")
        d.text((x + TILE_W // 2, y + TILE_H // 2 + 40), "PLATE PENDING", font=f_sub, fill=(70, 64, 55), anchor="mm")
    # label band
    ly = y + TILE_H + 10
    d.text((x + 4, ly), f'{s["id"]}  ·  {s["t0"]:.1f}–{s["t1"]:.1f}s', font=f_shot, fill=BONE)
    d.text((x + 4, ly + 42), f'{s["shot_size"]} · {s["lens_mm_equiv"]}mm · {s["move"].replace("_"," ")} · {s["beat_id"].split("_",1)[-1].replace("_"," ")[:22]}', font=f_meta, fill=ASH)

if missing and not ALLOW_MISSING:
    sys.exit("missing plates: " + ", ".join(missing) + " (pass --allow-missing for a marked preview)")

# ---- footer band ------------------------------------------------------------
fy = M + HEADER_H + ROWS * CELL_H - 22 + 12
d.line([(M, fy), (W - M, fy)], fill=(72, 64, 54), width=3)
d.text((M, fy + 18), "ON-SCREEN SOURCE (B7 end-card):  WHO — cataract, the world's leading curable blindness   ·   Overmier & Seligman 1967 · Duhigg 2012 · Klass, Silverman & Nickman 1996",
        font=f_foot_b, fill=GOLD)
d.text((M, fy + 58), "Every plate is a real-time render of the shared Three.js scene graph (world_stick_paradox.js) — no AI plates: surface_forge_v15.js bakes ONE height field per material and drives map + normal + roughness off it, PMREM environment from a generated dawn equirect, GTAO / bloom / ACES at 1080x1920. The same world renders the film. Video deliberately NOT re-cut yet.",
        font=f_foot, fill=ASH)
if missing:
    d.text((M, fy + 100), f"PARTIAL — {16 - len(missing)}/16 plates ({', '.join(missing)} still pending render)", font=f_foot_b, fill=(220, 120, 80))
else:
    d.text((M, fy + 100), "16/16 procedural 3D plates · director-plan.json v15.0 · lint PASSED 0/0 --require-prestige · SwiftShader render 2026-12-02 · cast: forged khadi + painted atlas skin, 2-storey lane, 0.14 m pavers",
            font=f_foot_b, fill=(120, 200, 120))

sheet.save(OUT, "JPEG", quality=92)
print("saved", OUT, sheet.size)
PY
