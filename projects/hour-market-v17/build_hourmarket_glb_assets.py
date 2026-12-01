#!/usr/bin/env python3
"""
V17.0 GLB Asset Compiler — 'THE HOUR MARKET' (`projects/hour-market-v17`)

A brand-new 3:12 AM fluorescent hypermarket where human hours are shelved in glass jars.
Every mesh below is generated from scratch for this production (no V15/V16 geometry, no
re-used .glb files). Only the generic numpy mesh kit (`tools/monarch-v6-imax-sdk/python/glb_kit.py`)
is shared tooling.

Emits:
  1. `hour_market_aisle_v17.glb`      — 26 m linoleum aisle, 2 shelving runs, 860 hour-jars, price rail
  2. `phone_monolith_v17.glb`         — 4.2 m standing phone whose screen is a void
  3. `hour_scale_counter_v17.glb`     — checkout counter + brass balance weighing a jar against $1
  4. `receipt_hall_v17.glb`           — corridor built from curling thermal receipt ribbons
  5. `ceiling_clock_v17.glb`          — inverted 3.4 m clock + gears + articulated hands
  6. `shopper_silhouettes_v17.glb`    — three frozen shoppers clutching jars
"""
from __future__ import annotations

import json
import math
import os
import sys

sys.path.insert(0, "/tmp/py")
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "../../tools/monarch-v6-imax-sdk/python")))
import numpy as np

from glb_kit import (  # noqa: E402
    combine_meshes,
    make_beveled_box,
    make_lathe,
    make_node,
    make_tapered_tube,
    write_glb,
)

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets_glb")
os.makedirs(OUT_DIR, exist_ok=True)

# ------------------------------------------------------------------------------
# MATERIAL PALETTE (V17 ice-retail)
# ------------------------------------------------------------------------------
MAT = {
    "RetailLinoleum":     ([0.60, 0.63, 0.58, 1.0], 0.02, 0.46),
    "RetailCeilingTile":  ([0.13, 0.14, 0.15, 1.0], 0.00, 0.86),
    "FluoroTubeEmit":     ([0.96, 1.00, 0.97, 1.0], 0.00, 0.12),
    "SteelShelving":      ([0.42, 0.45, 0.46, 1.0], 0.75, 0.38),
    "GlassHourJar":       ([0.82, 0.86, 0.88, 1.0], 0.25, 0.08),
    "AmberHourLiquid":    ([1.00, 0.62, 0.18, 1.0], 0.00, 0.24),
    "LimePriceTag":       ([0.86, 1.00, 0.10, 1.0], 0.00, 0.40),
    "PhoneBezelGraphite": ([0.05, 0.055, 0.060, 1.0], 0.85, 0.30),
    "PhoneVoidGlass":     ([0.01, 0.012, 0.020, 1.0], 0.30, 0.05),
    "BrushedCounterSteel":([0.62, 0.64, 0.62, 1.0], 0.90, 0.28),
    "CounterBodyPaint":   ([0.50, 0.53, 0.50, 1.0], 0.15, 0.55),
    "BrassScaleBeam":     ([0.78, 0.62, 0.28, 1.0], 0.95, 0.25),
    "ReceiptThermalPaper":([0.94, 0.93, 0.89, 1.0], 0.00, 0.62),
    "ClockIvoryDial":     ([0.90, 0.89, 0.84, 1.0], 0.05, 0.50),
    "ClockBrassHand":     ([0.80, 0.64, 0.30, 1.0], 0.95, 0.22),
    "NickelChain":        ([0.55, 0.57, 0.60, 1.0], 0.90, 0.35),
    "CoatWoolIvory":      ([0.86, 0.85, 0.80, 1.0], 0.02, 0.72),
    "HoodieSlate":        ([0.16, 0.18, 0.22, 1.0], 0.02, 0.68),
    "SignFaceGraphite":   ([0.045, 0.050, 0.052, 1.0], 0.35, 0.52),
}


def node(name, mesh, mat, ground_y=None, ao=0.34, translation=None):
    color, metallic, roughness = MAT[mat]
    verts, faces, norms, uvs = mesh
    return make_node(
        name, verts, faces, norms, uvs, mat, color,
        metallic=metallic, roughness=roughness,
        ground_y=ground_y, ao_strength=ao, translation=translation,
    )


def box(w, h, d, center, bevel=0.012, rows=8, cols=16):
    return make_beveled_box(w, h, d, bevel=bevel, center=center, rows=rows, cols=cols)


def lathe(profile, cols=14, center=(0.0, 0.0, 0.0), cap_ends=True):
    return make_lathe(profile, cols=cols, center=center, cap_ends=cap_ends)


# ------------------------------------------------------------------------------
# REUSABLE HOUR-JAR MICRO-MESH
# ------------------------------------------------------------------------------
JAR_PROFILE = [
    (0.001, 0.000), (0.070, 0.003), (0.086, 0.016), (0.086, 0.104),
    (0.080, 0.122), (0.046, 0.133), (0.042, 0.170), (0.053, 0.181),
    (0.053, 0.192), (0.034, 0.198), (0.001, 0.200),
]


def jar_mesh(scale=1.0, center=(0.0, 0.0, 0.0)):
    prof = [(r * scale, y * scale) for (r, y) in JAR_PROFILE]
    return lathe(prof, cols=12, center=center)


def jar_lid_mesh(scale=1.0, center=(0.0, 0.0, 0.0)):
    prof = [(0.001, 0.194), (0.058, 0.196), (0.058, 0.226), (0.034, 0.234), (0.001, 0.236)]
    return lathe([(r * scale, y * scale) for (r, y) in prof], cols=12, center=center)


# ==============================================================================
# 1. `hour_market_aisle_v17.glb`
# ==============================================================================
def build_aisle():
    """Store architecture + shelving only — the 700 hour-jars are GPU-instanced in JS."""
    nodes = []
    Z0, Z1 = 4.0, -22.0
    LEN = Z0 - Z1
    MIDZ = (Z0 + Z1) * 0.5

    # floor + skirting
    nodes.append(node("AisleFloor", box(6.4, 0.12, LEN, (0.0, -0.06, MIDZ), bevel=0.02), "RetailLinoleum", ground_y=0.0, ao=0.44))
    for side in (-1.0, 1.0):
        nodes.append(node(f"Skirting_{'L' if side < 0 else 'R'}",
                          box(0.10, 0.16, LEN, (side * 3.12, 0.08, MIDZ), bevel=0.012),
                          "SteelShelving", ground_y=0.0, ao=0.34))

    # ceiling: slab + suspended light housings with recessed emissive tubes
    nodes.append(node("AisleCeiling", box(6.4, 0.20, LEN, (0.0, 3.16, MIDZ), bevel=0.02), "RetailCeilingTile", ao=0.16))
    housings, tubes = [], []
    for side in (-1.0, 1.0):
        x = side * 0.98
        for i in range(11):
            z = 1.1 - i * 2.25
            housings.append(box(0.40, 0.10, 1.78, (x, 3.04, z), bevel=0.015, rows=5, cols=9))
            tubes.append(box(0.22, 0.035, 1.60, (x, 2.98, z), bevel=0.006, rows=4, cols=8))
    nodes.append(node("LightHousings", combine_meshes(housings), "SteelShelving", ao=0.18))
    nodes.append(node("AisleFluoroTubes", combine_meshes(tubes), "FluoroTubeEmit", ao=0.08))

    # far end: roller-shutter wall with ribbed slats
    nodes.append(node("ShutterWall", box(6.4, 3.10, 0.16, (0.0, 1.55, Z1 - 0.4), bevel=0.02), "RetailCeilingTile", ground_y=0.0, ao=0.30))
    ribs = []
    for i in range(22):
        ribs.append(box(6.0, 0.09, 0.10, (0.0, 0.10 + i * 0.135, Z1 - 0.30), bevel=0.008, rows=4, cols=8))
    nodes.append(node("ShutterRibs", combine_meshes(ribs), "SteelShelving", ground_y=0.0, ao=0.26))

    # structural pillars
    pillars = []
    for side in (-1.0, 1.0):
        for z in (-3.0, -9.0, -15.0):
            pillars.append(box(0.30, 3.10, 0.30, (side * 3.02, 1.55, z), bevel=0.02, rows=6, cols=12))
    nodes.append(node("Pillars", combine_meshes(pillars), "SteelShelving", ground_y=0.0, ao=0.32))

    # shelving runs (structure + lime shelf lips; no baked product)
    for side in (-1.0, 1.0):
        tag = "L" if side < 0 else "R"
        bx = side * 2.05
        panels, decks, posts, lips = [], [], [], []
        panels.append(box(0.05, 2.35, LEN - 0.7, (bx + side * 0.36, 1.20, MIDZ), bevel=0.01))
        for i in range(12):
            z = 2.2 - i * 2.15
            for dx in (0.0, 0.66):
                posts.append(box(0.06, 2.35, 0.06, (bx + side * dx - (0.0 if dx == 0.0 else 0.0), 1.18, z), bevel=0.008, rows=6, cols=8))
        for ty in (0.34, 0.79, 1.24, 1.69, 2.14):
            decks.append(box(0.74, 0.05, LEN - 0.9, (bx + side * 0.33, ty, MIDZ), bevel=0.008, rows=5, cols=10))
            lips.append(box(0.045, 0.075, LEN - 0.9, (bx + side * 0.70, ty + 0.055, MIDZ), bevel=0.006, rows=4, cols=8))
        nodes.append(node(f"ShelfBack_{tag}", combine_meshes(panels), "SteelShelving", ground_y=0.0, ao=0.30))
        nodes.append(node(f"ShelfPosts_{tag}", combine_meshes(posts), "SteelShelving", ground_y=0.0, ao=0.28))
        nodes.append(node(f"ShelfDecks_{tag}", combine_meshes(decks), "SteelShelving", ground_y=0.0, ao=0.32))
        nodes.append(node(f"PriceRail_{tag}", combine_meshes(lips), "LimePriceTag", ao=0.22))

    # ceiling-hung aisle signs — slim graphite blades with a lime edge, high up
    signs, signTrim = [], []
    for z in (-2.6, -10.4, -18.2):
        signs.append(box(1.46, 0.28, 0.045, (0.0, 3.02, z), bevel=0.010, rows=5, cols=10))
        signTrim.append(box(1.50, 0.31, 0.020, (0.0, 3.02, z - 0.036), bevel=0.008, rows=4, cols=8))
        for dx in (-0.56, 0.56):
            signTrim.append(box(0.018, 0.52, 0.018, (dx, 3.34, z), bevel=0.004, rows=3, cols=4))
    nodes.append(node("AisleSigns", combine_meshes(signs), "SignFaceGraphite", ao=0.20))
    nodes.append(node("AisleSignTrim", combine_meshes(signTrim), "LimePriceTag", ao=0.18))

    # pallet + crates + a trolley so the aisle is a working store, not a corridor
    clutter = []
    clutter.append(box(1.10, 0.14, 0.90, (-2.30, 0.07, 1.30), bevel=0.01, rows=4, cols=8))
    clutter.append(box(0.62, 0.44, 0.52, (-2.34, 0.36, 1.24), bevel=0.014))
    clutter.append(box(0.48, 0.32, 0.42, (-2.22, 0.72, 1.30), bevel=0.012))
    nodes.append(node("PalletCrates", combine_meshes(clutter), "CounterBodyPaint", ground_y=0.0, ao=0.34))

    trolley = []
    trolley.append(box(0.52, 0.34, 0.72, (2.28, 0.62, -0.60), bevel=0.02, rows=5, cols=10))
    trolley.append(box(0.52, 0.03, 0.72, (2.28, 0.42, -0.60), bevel=0.01))
    for dx in (-0.22, 0.22):
        for dz in (-0.28, 0.28):
            trolley.append(box(0.04, 0.40, 0.04, (2.28 + dx, 0.20, -0.60 + dz), bevel=0.006, rows=4, cols=6))
    trolley.append(box(0.05, 0.05, 0.66, (2.28, 0.92, -0.92), bevel=0.008, rows=4, cols=6))
    nodes.append(node("ShoppingTrolley", combine_meshes(trolley), "BrushedCounterSteel", ground_y=0.0, ao=0.30))

    v = write_glb(os.path.join(OUT_DIR, "hour_market_aisle_v17.glb"), nodes)
    print(f"[aisle]      {len(nodes):2d} nodes  {v:7d} verts")
    return v


# ==============================================================================
# 2. `phone_monolith_v17.glb`
# ==============================================================================
def build_phone_monolith():
    nodes = []
    nodes.append(node("PhoneBody", box(2.24, 4.22, 0.24, (0.0, 2.16, 0.0), bevel=0.055, rows=12, cols=24), "PhoneBezelGraphite", ground_y=0.0, ao=0.34))
    nodes.append(node("PhoneScreen", box(2.02, 3.92, 0.03, (0.0, 2.18, 0.128), bevel=0.02, rows=10, cols=20), "PhoneVoidGlass", ao=0.12))
    nodes.append(node("PhoneNotch", box(0.42, 0.10, 0.05, (0.0, 4.08, 0.15), bevel=0.012), "PhoneBezelGraphite", ao=0.16))
    nodes.append(node("PhoneChin", box(1.9, 0.06, 0.05, (0.0, 0.16, 0.15), bevel=0.01), "SteelShelving", ao=0.18))

    sides = []
    for sx in (-1.0, 1.0):
        sides.append(box(0.03, 0.55, 0.09, (sx * 1.13, 3.02, 0.0), bevel=0.008, rows=5, cols=8))
        sides.append(box(0.03, 0.30, 0.09, (sx * 1.13, 2.38, 0.0), bevel=0.008, rows=5, cols=8))
    nodes.append(node("PhoneSideButtons", combine_meshes(sides), "SteelShelving", ao=0.20))

    nodes.append(node("PhoneStand", box(1.70, 0.12, 0.86, (0.0, 0.06, 0.10), bevel=0.03), "PhoneBezelGraphite", ground_y=0.0, ao=0.40))
    nodes.append(node("PhoneStandRiser", box(0.52, 0.30, 0.42, (0.0, 0.20, -0.06), bevel=0.02), "SteelShelving", ground_y=0.0, ao=0.36))

    v = write_glb(os.path.join(OUT_DIR, "phone_monolith_v17.glb"), nodes)
    print(f"[phone]      {len(nodes):2d} nodes  {v:7d} verts")
    return v


# ==============================================================================
# 3. `hour_scale_counter_v17.glb`
# ==============================================================================
def build_scale_counter():
    nodes = []
    nodes.append(node("CounterBody", box(2.80, 0.92, 0.86, (0.0, 0.46, 0.0), bevel=0.02), "CounterBodyPaint", ground_y=0.0, ao=0.40))
    nodes.append(node("CounterTop", box(2.92, 0.09, 0.94, (0.0, 0.965, 0.0), bevel=0.018), "BrushedCounterSteel", ground_y=0.0, ao=0.30))
    nodes.append(node("CounterKick", box(2.72, 0.12, 0.78, (0.0, 0.06, 0.0), bevel=0.014), "SteelShelving", ground_y=0.0, ao=0.42))
    nodes.append(node("CounterPriceRail", box(2.86, 0.055, 0.03, (0.0, 0.845, 0.452), bevel=0.006), "LimePriceTag", ao=0.22))

    # brass balance scale
    nodes.append(node("ScalePlinth", lathe([(0.001, 0.0), (0.20, 0.01), (0.20, 0.05), (0.12, 0.08), (0.001, 0.09)], cols=20, center=(0.0, 1.01, -0.05)), "BrassScaleBeam", ao=0.24))
    nodes.append(node("ScaleColumn", lathe([(0.052, 0.09), (0.046, 0.36), (0.036, 0.40), (0.026, 0.46), (0.020, 0.52)], cols=16, center=(0.0, 1.01, -0.05)), "BrassScaleBeam", ao=0.26))
    nodes.append(node("ScaleBeam", box(1.10, 0.035, 0.05, (0.0, 1.54, -0.05), bevel=0.008, rows=6, cols=10), "BrassScaleBeam", ao=0.22))
    nodes.append(node("ScaleNeedle", box(0.03, 0.16, 0.02, (0.0, 1.45, 0.02), bevel=0.004, rows=5, cols=6), "NickelChain", ao=0.18))

    pans, chains = [], []
    for sx in (-0.50, 0.50):
        pans.append(lathe([(0.001, -0.02), (0.16, -0.01), (0.20, 0.02), (0.21, 0.04), (0.19, 0.045)], cols=20, center=(sx, 1.41, -0.05)))
        for dx, dz in ((-0.13, -0.10), (0.13, -0.10), (0.0, 0.14)):
            pts = np.array([[sx + dx, 1.40, -0.05 + dz], [sx + dx * 0.55, 1.52, -0.05 + dz * 0.55], [sx + dx * 0.12, 1.535, -0.05 + dz * 0.12]], dtype=np.float64)
            chains.append(make_tapered_tube(pts, np.array([0.006, 0.005, 0.004]), cols=6, cap_ends=False))
    nodes.append(node("ScalePans", combine_meshes(pans), "BrassScaleBeam", ao=0.26))
    nodes.append(node("ScaleChains", combine_meshes(chains), "NickelChain", ao=0.18))

    # the one-dollar bill and the one-hour jar on opposite pans
    nodes.append(node("DollarBill", box(0.17, 0.0022, 0.075, (0.50, 1.462, -0.05), bevel=0.001, rows=4, cols=6), "LimePriceTag", ao=0.10))
    nodes.append(node("HourJarOnPan", jar_mesh(scale=1.15, center=(-0.50, 1.462, -0.05)), "GlassHourJar", ao=0.20))
    nodes.append(node("HourJarLiquid", lathe([(0.001, 0.012), (0.079, 0.022), (0.079, 0.112), (0.001, 0.120)], cols=10, center=(-0.50, 1.462, -0.05)), "AmberHourLiquid", ao=0.18))

    # register + printer
    nodes.append(node("RegisterBox", box(0.44, 0.26, 0.34, (0.96, 1.13, 0.06), bevel=0.02), "PhoneBezelGraphite", ground_y=0.0, ao=0.32))
    nodes.append(node("RegisterScreen", box(0.30, 0.16, 0.02, (0.96, 1.17, 0.245), bevel=0.012, rows=5, cols=8), "PhoneVoidGlass", ao=0.14))
    nodes.append(node("ReceiptPrinter", box(0.34, 0.20, 0.28, (-0.96, 1.10, 0.05), bevel=0.016), "RetailCeilingTile", ao=0.28))

    curl_pts = np.array([
        [-0.96, 1.20, 0.19], [-0.96, 1.34, 0.21], [-0.94, 1.44, 0.28],
        [-0.90, 1.50, 0.38], [-0.84, 1.48, 0.46], [-0.80, 1.40, 0.50],
    ], dtype=np.float64)
    nodes.append(node("ReceiptCurl", make_tapered_tube(curl_pts, np.array([0.052, 0.055, 0.055, 0.052, 0.050, 0.046]), cols=10), "ReceiptThermalPaper", ao=0.20))

    v = write_glb(os.path.join(OUT_DIR, "hour_scale_counter_v17.glb"), nodes)
    print(f"[counter]    {len(nodes):2d} nodes  {v:7d} verts")
    return v


# ==============================================================================
# 4. `receipt_hall_v17.glb`
# ==============================================================================
def build_receipt_hall():
    nodes = []
    HALL_Z0, HALL_Z1 = 3.0, -16.0
    MIDZ = (HALL_Z0 + HALL_Z1) * 0.5
    LEN = HALL_Z0 - HALL_Z1

    nodes.append(node("ReceiptFloor", box(3.0, 0.08, LEN, (0.0, -0.04, MIDZ), bevel=0.016), "ReceiptThermalPaper", ground_y=0.0, ao=0.46))
    nodes.append(node("ReceiptCeiling", box(3.0, 0.10, LEN, (0.0, 2.70, MIDZ), bevel=0.014), "RetailCeilingTile", ao=0.18))

    for side in (-1.0, 1.0):
        tag = "L" if side < 0 else "R"
        strips = []
        for i in range(11):
            base_z = HALL_Z0 - 0.4 - i * (LEN / 11.0)
            x = side * (1.22 + 0.05 * math.sin(i * 1.9))
            pts, radii = [], []
            for k in range(9):
                u = k / 8.0
                zz = base_z - u * 1.55
                yy = 0.12 + 2.35 * u + 0.16 * math.sin(u * 3.4 + i)
                xx = x + 0.10 * math.sin(u * 5.2 + i * 2.1) * (0.5 + 0.5 * u)
                pts.append([xx, yy, zz])
                radii.append(0.075 - 0.035 * u)
            strips.append(make_tapered_tube(np.array(pts, dtype=np.float64), np.array(radii), cols=8, cap_ends=True))
        nodes.append(node(f"ReceiptRibbons_{tag}", combine_meshes(strips), "ReceiptThermalPaper", ground_y=0.0, ao=0.30))

    # paper spill across the floor + a toppled printer tower at the vanishing point
    spill = []
    for i in range(9):
        z = 1.2 - i * 1.7
        pts = np.array([
            [-0.7 + 0.2 * math.sin(i), 0.02, z],
            [0.0, 0.05, z - 0.55],
            [0.6 + 0.15 * math.cos(i), 0.02, z - 1.0],
        ], dtype=np.float64)
        spill.append(make_tapered_tube(pts, np.array([0.10, 0.09, 0.07]), cols=8, cap_ends=False))
    nodes.append(node("ReceiptSpill", combine_meshes(spill), "ReceiptThermalPaper", ground_y=0.0, ao=0.34))

    nodes.append(node("PrinterTower", box(1.05, 0.62, 0.66, (0.0, 0.31, -14.4), bevel=0.03), "RetailCeilingTile", ground_y=0.0, ao=0.38))
    nodes.append(node("PrinterMouth", box(0.86, 0.06, 0.10, (0.0, 0.60, -14.06), bevel=0.01), "PhoneVoidGlass", ao=0.16))

    v = write_glb(os.path.join(OUT_DIR, "receipt_hall_v17.glb"), nodes)
    print(f"[receipt]    {len(nodes):2d} nodes  {v:7d} verts")
    return v


# ==============================================================================
# 5. `ceiling_clock_v17.glb`
# ==============================================================================
def build_ceiling_clock():
    nodes = []
    # dial hangs *down* from y=0 in local space; the world module places this root at ceiling height
    nodes.append(node("ClockDial", lathe([(0.001, 0.03), (1.55, 0.02), (1.68, -0.02), (1.70, -0.08), (0.001, -0.10)], cols=64), "ClockIvoryDial", ao=0.28))
    nodes.append(node("ClockRim", lathe([(1.60, -0.02), (1.80, -0.06), (1.80, -0.14), (1.60, -0.18), (1.60, -0.02)], cols=64, cap_ends=False), "ClockBrassHand", ao=0.24))

    markers = []
    for i in range(12):
        th = 2.0 * math.pi * (i / 12.0)
        r = 1.34
        markers.append(box(0.10, 0.05, 0.24, (r * math.sin(th), -0.06, r * math.cos(th)), bevel=0.012, rows=5, cols=8))
    nodes.append(node("ClockMarkers", combine_meshes(markers), "ClockBrassHand", ao=0.20))

    # gear stack (turning above the dial)
    gears = []
    for gi, (gr, gt) in enumerate([(0.62, 0.10), (0.40, 0.14), (0.24, 0.18)]):
        gears.append(lathe([(0.001, 0.06 + gt), (gr, 0.05 + gt), (gr, 0.02 + gt), (0.001, 0.01 + gt)], cols=28))
        for t in range(16):
            th = 2.0 * math.pi * (t / 16.0)
            gears.append(box(0.09, 0.05, 0.09, (gr * math.sin(th), 0.05 + gt, gr * math.cos(th)), bevel=0.008, rows=4, cols=6))
    nodes.append(node("ClockGears", combine_meshes(gears), "NickelChain", ao=0.26))

    # articulated hands: pivot at local origin, extending toward +Z
    nodes.append(node("HandHour", box(0.16, 0.035, 0.86, (0.0, -0.115, 0.40), bevel=0.008, rows=5, cols=8), "ClockBrassHand", ao=0.20))
    nodes.append(node("HandMinute", box(0.10, 0.030, 1.28, (0.0, -0.150, 0.58), bevel=0.007, rows=5, cols=8), "ClockBrassHand", ao=0.20))
    nodes.append(node("HandCap", lathe([(0.001, -0.08), (0.075, -0.09), (0.075, -0.16), (0.001, -0.17)], cols=16), "ClockBrassHand", ao=0.20))

    # suspension chains up from the dial to the ceiling anchor
    chains = []
    for sx in (-1.05, 0.0, 1.05):
        for l in range(7):
            y = 0.06 + l * 0.20
            chains.append(lathe([(0.001, y), (0.026, y + 0.01), (0.026, y + 0.16), (0.001, y + 0.17)], cols=8, center=(sx, 0.0, 0.0)))
    nodes.append(node("ClockChains", combine_meshes(chains), "NickelChain", ao=0.16))

    v = write_glb(os.path.join(OUT_DIR, "ceiling_clock_v17.glb"), nodes)
    print(f"[clock]      {len(nodes):2d} nodes  {v:7d} verts")
    return v


# ==============================================================================
# 6. `shopper_silhouettes_v17.glb`
# ==============================================================================
def build_shoppers():
    nodes = []

    def shopper(cx, cz, yaw, height=1.78):
        s = height / 1.78
        torso = lathe([
            (0.001, 1.00 * s), (0.20 * s, 1.06 * s), (0.24 * s, 1.22 * s),
            (0.26 * s, 1.44 * s), (0.22 * s, 1.56 * s), (0.12 * s, 1.62 * s), (0.001, 1.64 * s),
        ], cols=18, center=(cx, 0.0, cz))
        legs = []
        for dx in (-0.10, 0.10):
            legs.append(lathe([(0.075 * s, 0.0), (0.082 * s, 0.30 * s), (0.088 * s, 0.72 * s), (0.080 * s, 1.00 * s), (0.001, 1.01 * s)], cols=12, center=(cx + dx * s * math.cos(yaw), 0.0, cz + dx * s * math.sin(yaw))))
        head = lathe([(0.001, 1.64 * s), (0.10 * s, 1.68 * s), (0.115 * s, 1.76 * s), (0.08 * s, 1.83 * s), (0.001, 1.85 * s)], cols=16, center=(cx, 0.0, cz))
        arms = []
        for dx in (-0.26, 0.26):
            px = cx + dx * s * math.cos(yaw)
            pz = cz + dx * s * math.sin(yaw)
            arms.append(make_tapered_tube(np.array([
                [px, 1.50 * s, pz], [px * 1.02, 1.24 * s, pz - 0.02], [px * 0.92, 1.02 * s, pz + 0.10],
            ], dtype=np.float64), np.array([0.072 * s, 0.062 * s, 0.052 * s]), cols=10))
        return torso, legs, head, arms

    torsos, legs_all, heads, arms_all = [], [], [], []
    for i, (cx, cz, yaw, hh) in enumerate([
        (-0.95, -9.20, 0.42, 1.80), (0.90, -12.40, -0.65, 1.68), (-0.72, -15.60, 2.85, 1.74),
    ]):
        t, l, h, a = shopper(cx, cz, yaw, hh)
        torsos.append(t); legs_all.extend(l); heads.append(h); arms_all.extend(a)

    nodes.append(node("ShopperCoats", combine_meshes(torsos), "CoatWoolIvory", ground_y=0.0, ao=0.36))
    nodes.append(node("ShopperLegs", combine_meshes(legs_all), "HoodieSlate", ground_y=0.0, ao=0.38))
    nodes.append(node("ShopperHeads", combine_meshes(heads), "HoodieSlate", ao=0.26))
    nodes.append(node("ShopperArms", combine_meshes(arms_all), "HoodieSlate", ao=0.24))

    # each frozen shopper clutches a jar at chest height
    jars = []
    for (cx, cz) in ((-0.95, -9.20), (0.90, -12.40), (-0.72, -15.60)):
        jars.append(jar_mesh(scale=1.0, center=(cx, 0.98, cz)))
    nodes.append(node("ShopperJars", combine_meshes(jars), "GlassHourJar", ao=0.22))

    v = write_glb(os.path.join(OUT_DIR, "shopper_silhouettes_v17.glb"), nodes)
    print(f"[shoppers]   {len(nodes):2d} nodes  {v:7d} verts")
    return v


def main():
    total = 0
    total += build_aisle()
    total += build_phone_monolith()
    total += build_scale_counter()
    total += build_receipt_hall()
    total += build_ceiling_clock()
    manifest = {
        "project": "hour-market-v17",
        "generated_by": "build_hourmarket_glb_assets.py",
        "total_verts": total,
        "assets": sorted(f for f in os.listdir(OUT_DIR) if f.endswith(".glb")),
    }
    with open(os.path.join(OUT_DIR, "asset_manifest_v17.json"), "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=2)
    print(f"[TOTAL] {total} vertices -> {OUT_DIR}")


if __name__ == "__main__":
    main()
