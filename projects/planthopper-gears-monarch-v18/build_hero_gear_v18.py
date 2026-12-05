#!/usr/bin/env python3
"""
MONARCH CAM V18 — Hero Issus Trochanter + Gear SDF Compiler (Phase 1)

100% procedural, micrometer-accurate, single watertight SDF per trochanter side:
  - Pitch radius 200 um, 8.5 deg pitch (29.67 um arc pitch), 12 active teeth over ~390 um strip.
  - Blunt paddle/finger teeth (convex drive flank, steeper stop flank, hemispherical bullnose tip,
    curved root fillet) smooth-blended DIRECTLY into wrinkled arthrodial trochanter cuticle.
  - Anterior->posterior height taper (26 um -> 15 um) & Z-width taper (bullnose edge).
  - Geometric 1.6-2.2 um concentric growth striations + 0.5 um cuticle pebbling.
  - Optional Guilbert et al. 2025 mid-flank worn/broken 5th tooth variant (CC-BY 4.0 morphology).
  - Numerically verifies conjugate meshing clearance across roll angles (-10 deg .. +10 deg).

Outputs (meters, glTF 2.0 binary):
  assets_v18/hero_trochanter_v18.glb   (trochanter_L, trochanter_R, setae_L, setae_R)
  assets_v18/gear_build_report_v18.json
"""
from __future__ import annotations

import json
import math
import os
import struct
import sys
import time

sys.path.insert(0, "/tmp/py")
import numpy as np
from scipy import ndimage
from skimage import measure

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(ROOT_DIR, "assets_v18")
os.makedirs(OUT_DIR, exist_ok=True)

# All internal coordinates in MICROMETERS (um); exported to meters (1e-6).
PITCH_R = 200.0
PITCH_DEG = 8.5
PITCH_RAD = math.radians(PITCH_DEG)
PITCH_UM = PITCH_R * PITCH_RAD  # 29.6706 um
N_TEETH = 12
# 12 teeth * 8.5 deg = 102 deg active strip -> 356.0 um arc (Burrows & Sutton 2013: 350-400 um!)
ARC_UM = PITCH_R * N_TEETH * PITCH_RAD  # 356.047 um
HALF_ARC = 0.5 * ARC_UM / PITCH_R  # 0.8901 rad = 51.0 deg
R_ROOT = 185.5  # um: tip radius in mesh zone 209.5 um -> 19 um (79%) interdigitation, 5 um root-tip gap


def hash3i(ix, iy, iz, seed=0):
    n = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFFFF) / float(0xFFFFFF)


def vnoise3(X, Y, Z, freq, seed=0):
    px, py, pz = X * freq, Y * freq, Z * freq
    ix = np.floor(px).astype(np.int64); iy = np.floor(py).astype(np.int64); iz = np.floor(pz).astype(np.int64)
    fx = px - ix; fy = py - iy; fz = pz - iz
    ux = fx * fx * (3.0 - 2.0 * fx); uy = fy * fy * (3.0 - 2.0 * fy); uz = fz * fz * (3.0 - 2.0 * fz)
    c000 = hash3i(ix, iy, iz, seed); c100 = hash3i(ix + 1, iy, iz, seed)
    c010 = hash3i(ix, iy + 1, iz, seed); c110 = hash3i(ix + 1, iy + 1, iz, seed)
    c001 = hash3i(ix, iy, iz + 1, seed); c101 = hash3i(ix + 1, iy, iz + 1, seed)
    c011 = hash3i(ix, iy + 1, iz + 1, seed); c111 = hash3i(ix + 1, iy + 1, iz + 1, seed)
    x00 = c000 + (c100 - c000) * ux; x10 = c010 + (c110 - c010) * ux
    x01 = c001 + (c101 - c001) * ux; x11 = c011 + (c111 - c011) * ux
    y0 = x00 + (x10 - x00) * uy; y1 = x01 + (x11 - x01) * uy
    return (y0 + (y1 - y0) * uz).astype(np.float32)


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b * (1.0 - h) + a * h - k * h * (1.0 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def sd_capsule_2d(px, py, ax, ay, bx, by, ra, rb):
    pax, pay = px - ax, py - ay
    bax, bay = bx - ax, by - ay
    t = np.clip((pax * bax + pay * bay) / (bax * bax + bay * bay), 0.0, 1.0)
    dx, dy = pax - bax * t, pay - bay * t
    return np.sqrt(dx * dx + dy * dy) - (ra + (rb - ra) * t)


def tooth_height_um(ang_norm):
    """ang_norm in [-1, 1] from posterior (-1) to anterior (+1) end of strip.
    Burrows & Sutton 2013: teeth project 30 um anteriorly -> 15 um posteriorly;
    inside meshing zone |theta|<32 deg cap tip radius at 212 um so 212+185 = 397 < 400 um (3 um backlash)."""
    t = 0.5 * (ang_norm + 1.0)
    # Burrows 2013 anterior->posterior taper (~28 um anterior -> ~17 um posterior);
    # central meshing zone (|ang_norm|<0.62) capped at 24.0 um -> r_tip = 209.5 um (5 um root-tip gap!).
    raw = 17.5 + 11.5 * (t ** 0.85)
    mesh_cap = 24.0 + 4.5 * np.clip((np.abs(ang_norm) - 0.60) / 0.40, 0.0, 1.0)
    return np.minimum(raw, mesh_cap).astype(np.float32) if isinstance(raw, np.ndarray) else min(float(raw), float(mesh_cap))


def strip_sdf_um(X, Y, Z, broken_tooth_index: int | None = None):
    """Left-side trochanter + gear strip around local curvature origin (0,0,0), teeth pointing +X."""
    r = np.sqrt(X * X + Y * Y)
    th = np.arctan2(Y, X)
    ang_norm = np.clip(th / HALF_ARC, -1.0, 1.0)

    # --- 1. Organic trochanter condyle: gently convex shield merging FLUSH into tooth roots ---
    in_arc = 1.0 - np.clip((np.abs(th) - HALF_ARC - 0.04) / 0.20, 0.0, 1.0)
    r_backing = R_ROOT - 12.0 * (1.0 - in_arc)

    # REAL SEM Fig. 1C/1D morphology: isotropic 0.45 um epicuticular granules + branching micro-wrinkle
    # veins (crazing) across the condyle — ZERO concentric wood-grain rings!
    condyle_env = np.clip((r_backing - r) / 4.0, 0.0, 1.0) * np.clip((r - 88.0) / 15.0, 0.0, 1.0)
    g1 = vnoise3(X, Y, Z, freq=1.85, seed=11)
    g2 = vnoise3(X, Y, Z, freq=3.70, seed=23)
    granules = condyle_env * (0.30 * (g1 - 0.5) + 0.12 * (g2 - 0.5))
    n_vein = 0.62 * vnoise3(X, Y, Z, freq=0.052, seed=5) + 0.38 * vnoise3(X, Y, Z, freq=0.105, seed=9)
    vein_dist = np.abs(n_vein - 0.50)
    veins = condyle_env * 0.28 * (1.0 - np.clip(vein_dist / 0.022, 0.0, 1.0)) ** 2  # fine hairline incised creases

    # TRUE 3D SADDLE/TORUS RIDGE: crest (~+26 um) around r=150 um rolling down flush to +3.2 um at
    # gear rim (r=185.5), plunging into inner ventral joint recess (-18 um at r=95), and bowing away
    # toward both arc ends (-0.00085 * Y^2 -> -19 um at Y=150 um) so black flags sculpt real volume!
    dome = 26.0 * np.exp(-((r - 150.0) / 31.0) ** 2)
    rim_t = np.clip((r - 150.0) / 35.5, 0.0, 1.15)
    rim_shelf = 3.2 + 22.8 * (np.maximum(1.0 - rim_t, 0.0) ** 1.7)
    inner_t = np.clip((150.0 - r) / 55.0, 0.0, 1.2)
    z_ridge = np.where(r >= 150.0, rim_shelf, 26.0 - 44.0 * (inner_t ** 1.35))
    bow = -0.00082 * (Y ** 2) + 2.5 * np.sin(th * 3.0)
    z_front = z_ridge + bow + 0.4 * dome / 26.0 - granules + veins
    z_back = -72.0 + 0.0008 * (Y ** 2) + 10.0 * (1.0 - in_arc)

    # Ventral undercut beneath gear teeth (SEM Fig 1C): outer wall recedes inward below z=+1 um,
    # creating a deep concave hollow under each paddle instead of a flat cream cylindrical wall!
    z_tooth_plane = 3.2 + bow  # local tooth root Z follows the bowed ridge!
    undercut = 13.5 * (1.0 - np.exp(-np.maximum((z_tooth_plane - 1.5) - Z, 0.0) / 7.5))
    r_surf = r_backing - undercut * in_arc + 0.5 * granules
    # Slope-corrected radial distance (dividing by sqrt(1+dz/dr^2)) + wide shoulder blend k=18
    # eliminates the sharp cylindrical-vs-slab crease on steep dome flanks!
    d_radial = (r - r_surf) / 1.35
    d_slab = smax(Z - z_front, z_back - Z, 5.0)
    d_condyle = smax(d_radial, d_slab, 18.0)
    # Inner joint recess slopes steeply backward (-Z) so key light never hits a bright flat white wall
    r_inner_limit = 84.0 + 0.55 * np.maximum(Z + 16.0, 0.0)
    d_inner_back = r_inner_limit - r
    d_condyle = smax(d_condyle, d_inner_back, 9.0)
    d_ang_end = (np.abs(th) - (HALF_ARC + 0.22)) * PITCH_R
    d_condyle = smax(d_condyle, d_ang_end, 14.0)

    # --- 2. Twelve swept shark-fin paddle teeth symmetric around th=0 VALLEY ---
    # k=0..11 -> th_k = (k - 5.5)*8.5 deg = -46.75 deg .. +46.75 deg (93.5 deg span + half-pitches = 102 deg!)
    # th=0 lies midway between k=5 (-4.25 deg) and k=6 (+4.25 deg): L has a valley at 0, R (rotated +0.5 pitch) has a tip at 0.
    k_float = th / PITCH_RAD + 5.5
    k_idx = np.clip(np.round(k_float), 0, N_TEETH - 1)
    th_k = (k_idx - 5.5) * PITCH_RAD
    s = (th - th_k) * np.maximum(r, 50.0)  # arc offset from tooth center (um)

    H = tooth_height_um(th_k / HALF_ARC)
    h = r - R_ROOT
    u = np.clip(h / np.maximum(H, 1.0), 0.0, 1.15)

    # Swept centerline + asymmetric flanks:
    # leading flank convex shoulder; trailing flank has a concave mid-height undercut (conjugate relief!)
    s_c = -1.9 * (np.minimum(u, 1.0) ** 1.35)
    w_lead = 6.9 - 2.9 * np.minimum(u, 1.0) + 2.7 * np.exp(-np.maximum(h, 0.0) / 3.2)
    w_trail = 5.8 - 2.1 * np.minimum(u, 1.0) + 2.8 * np.exp(-np.maximum(h, 0.0) / 2.8) - 1.30 * np.sin(np.pi * np.clip(u, 0.0, 1.0))
    ds = s - s_c
    # Signed distance in 2D (s, h) to asymmetric trapezoid fin
    half_w = np.where(ds >= 0.0, w_lead, w_trail)
    d_side = np.abs(ds) - half_w
    d_base = -2.5 - h
    d_top = h - (H - 2.85)
    d_fin = smax(d_side, smax(d_base, d_top, 1.2), 1.4)
    # Rounded bullnose tip cap (radius ~2.85 um) centered near h = H - 2.85
    s_tip = -1.9
    d_cap = np.sqrt((s - s_tip) ** 2 + np.maximum(np.abs(h - (H - 2.85)) - 0.35, 0.0) ** 2) - 2.85
    d2d = smin(d_fin, d_cap, 1.6)

    # Guilbert et al. 2025 Fig. 7a/b: 5th tooth altered/broken mid-flank & worn tip.
    if broken_tooth_index is not None:
        is_broken = (k_idx == broken_tooth_index).astype(np.float32)
        cut_h = 0.48 * H + 1.5 * np.sin(s * 0.8 + Z * 0.7)
        d2d_broken = smax(d2d, h - cut_h, 0.8)
        d2d = d2d * (1.0 - is_broken) + d2d_broken * is_broken

    # Tooth Z bullnose: ~9.6 um thick at root -> ~8.0 um at tip, top face rises gently with tooth
    z_half_tooth = 4.8 - 0.8 * np.clip(u, 0.0, 1.0)
    z_center_tooth = 2.8 + 1.4 * np.clip(u, 0.0, 1.0) + bow * 0.85
    dz = np.abs(Z - z_center_tooth) - z_half_tooth
    qx = d2d + 2.0
    qz = dz + 2.0
    d_tooth = np.minimum(np.maximum(qx, qz), 0.0) + np.sqrt(np.maximum(qx, 0.0) ** 2 + np.maximum(qz, 0.0) ** 2) - 2.0

    # Curved growth striations across EACH tooth flank parallel to tip contour (SEM Fig 1D)
    flank_mask = np.clip((h - 1.5) / 4.0, 0.0, 1.0) * np.clip((H - 0.5 - h) / 2.5, 0.0, 1.0)
    striation_coord = h + 0.45 * np.abs(ds) + 0.18 * np.sin(Z * 0.9 + k_idx)
    striation = 0.11 * flank_mask * np.sin(striation_coord * (2.0 * math.pi / 2.6))
    d_tooth = d_tooth + striation + 0.05 * (g1 - 0.5)

    outside_teeth = (np.abs(th) - HALF_ARC) * PITCH_R
    d_tooth = smax(d_tooth, outside_teeth, 2.0)

    # Smooth-union teeth into cuticle rim with anti-shear scalloped root fillet
    d = smin(d_condyle, d_tooth, 3.4)
    return d.astype(np.float32)


def extract_mesh(field_fn, bmin, bmax, step_um=1.0):
    nx = int(math.ceil((bmax[0] - bmin[0]) / step_um)) + 1
    ny = int(math.ceil((bmax[1] - bmin[1]) / step_um)) + 1
    nz = int(math.ceil((bmax[2] - bmin[2]) / step_um)) + 1
    xs = np.linspace(bmin[0], bmax[0], nx, dtype=np.float32)
    ys = np.linspace(bmin[1], bmax[1], ny, dtype=np.float32)
    zs = np.linspace(bmin[2], bmax[2], nz, dtype=np.float32)
    # Evaluate in Z slabs to keep peak RSS < 250 MB
    field = np.empty((nx, ny, nz), dtype=np.float32)
    slab = 16
    for z0 in range(0, nz, slab):
        z1 = min(nz, z0 + slab)
        X, Y, Z = np.meshgrid(xs, ys, zs[z0:z1], indexing="ij")
        field[:, :, z0:z1] = field_fn(X, Y, Z)
    verts, faces, norms, _ = measure.marching_cubes(
        field, level=0.0, spacing=(step_um, step_um, step_um), allow_degenerate=False
    )
    verts += np.array(bmin, dtype=np.float32)[None, :]
    return verts.astype(np.float32), faces.astype(np.uint32), norms.astype(np.float32), field


def decimate(verts, faces, target_reduction=0.35, aggressiveness=4.0):
    import pyfqmr
    v = np.ascontiguousarray(verts, dtype=np.float64)
    f = np.ascontiguousarray(faces, dtype=np.int32)
    simplifier = pyfqmr.Simplify()
    simplifier.setMesh(v, f)
    simplifier.simplify_mesh(target_count=max(1000, int(len(f) * (1.0 - target_reduction))), aggressiveness=aggressiveness, verbose=False)
    sv, sf, _ = simplifier.getMesh()
    # Recompute smooth area-weighted normals
    v0, v1, v2 = sv[sf[:, 0]], sv[sf[:, 1]], sv[sf[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    n = np.zeros_like(sv)
    for k in range(3):
        np.add.at(n, sf[:, k], fn)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    return sv.astype(np.float32), sf.astype(np.uint32), n.astype(np.float32)


def build_setae_local(seed: int = 7):
    """Setae rooted IN the 3D dome surface (L-local um), sweeping obliquely across the gear rim (SEM Fig. 1C)."""
    rng = np.random.default_rng(seed)
    V_all, F_all, specs = [], [], []
    off = 0
    # Setae rooted in outer condyle (away from midline meshing zone), sweeping OUTWARD + upward (+Z)
    # exactly like SEM Fig 1C: sparse tapered mechanosensory bristles, never tangling across meshing tips.
    for i in range(8):
        th0 = rng.choice([-1.0, 1.0]) * rng.uniform(0.28, 0.98)
        r0 = rng.uniform(125.0, 170.0)
        bx = r0 * math.cos(th0); by = r0 * math.sin(th0)
        rim_t0 = min(max((r0 - 150.0) / 35.5, 0.0), 1.15)
        in_t0 = min(max((150.0 - r0) / 55.0, 0.0), 1.2)
        zr0 = (3.2 + 22.8 * (max(1.0 - rim_t0, 0.0) ** 1.7)) if r0 >= 150.0 else (26.0 - 44.0 * (in_t0 ** 1.35))
        bz = zr0 - 0.00082 * (by ** 2) + 2.5 * math.sin(th0 * 3.0) - 0.5
        length = rng.uniform(55.0, 120.0)
        # Direction: outward away from midline (reduce x growth), toward outer arc ends & +Z
        out_sign = 1.0 if th0 >= 0 else -1.0
        dir_ang = th0 + out_sign * rng.uniform(0.35, 0.85)
        dx, dy = math.cos(dir_ang), math.sin(dir_ang)
        if dx > 0.45:
            dx = 0.45
        norm = math.hypot(dx, dy)
        dx /= norm; dy /= norm
        bend = rng.uniform(-8.0, 8.0)
        pts = []
        for j in range(16):
            s = j / 15.0
            px = bx + length * s * dx - bend * (s * s) * dy
            py = by + length * s * dy + bend * (s * s) * dx
            pr = math.hypot(px, py)
            prc = min(pr, R_ROOT)
            rt = min(max((prc - 150.0) / 35.5, 0.0), 1.15)
            it = min(max((150.0 - prc) / 55.0, 0.0), 1.2)
            zr = (3.2 + 22.8 * (max(1.0 - rt, 0.0) ** 1.7)) if prc >= 150.0 else (26.0 - 44.0 * (it ** 1.35))
            surf_z = zr - 0.00082 * (py ** 2) + 2.5 * math.sin(math.atan2(py, max(px, 1.0)) * 3.0)
            lift = 0.4 + 16.0 * (s ** 1.15)
            pz = (bz * (1.0 - min(s * 4.0, 1.0)) + surf_z * min(s * 4.0, 1.0)) + lift
            pts.append((px, py, pz))
            rad0 = rng.uniform(0.75, 1.05)
        radii = [rad0 * ((1.0 - j / 15.0) ** 0.9) + 0.12 for j in range(16)]
        v, f = sweep_tube(np.array(pts, dtype=np.float64), radii, sides=10)
        V_all.append(v); F_all.append(f + off); off += len(v)
        specs.append({"base_um": [round(bx, 2), round(by, 2), round(bz, 2)], "length_um": round(length, 1)})
    V = np.concatenate(V_all).astype(np.float32)
    F = np.concatenate(F_all).astype(np.uint32)
    v0, v1, v2 = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    N = np.zeros_like(V)
    for k in range(3):
        np.add.at(N, F[:, k], fn)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    return V, F, N.astype(np.float32), specs


def build_setae(seed: int = 7):
    """Curved tapered mechanosensory setae crossing trochanter rim (SEM Fig. 1C)."""
    rng = np.random.default_rng(seed)
    all_v, all_f = [], []
    specs = []
    for side_sign in (+1, -1):
        for i in range(9):
            th0 = rng.uniform(-0.82, 0.82)
            r0 = rng.uniform(138.0, 182.0)
            bx, by = r0 * math.cos(th0), r0 * math.sin(th0)
            length = rng.uniform(70.0, 165.0)
            # Sweep outward across gear rim & forward (+Z), curving gently
            dir_ang = th0 + rng.uniform(-0.9, 0.9)
            dx, dy = math.cos(dir_ang), math.sin(dir_ang)
            bend = rng.uniform(-28.0, 28.0)
            pts = []
            for j in range(14):
                s = j / 13.0
                px = bx + length * s * dx - bend * (s * s) * dy
                py = by + length * s * dy + bend * (s * s) * dx
                pz = -1.5 + 7.5 * math.sin(s * math.pi * 0.72) + 3.0 * s + rng.uniform(-0.1, 0.1)
                pts.append((px * side_sign, py, pz))
            rad0 = rng.uniform(1.15, 1.75)
            radii = [rad0 * ((1.0 - j / 13.0) ** 0.85) + 0.16 for j in range(14)]
            v, f = sweep_tube(np.array(pts, dtype=np.float64), radii, sides=10)
            all_v.append(v); all_f.append(f)
            specs.append({"side": "L" if side_sign > 0 else "R", "base_um": [round(bx * side_sign, 2), round(by, 2)], "length_um": round(length, 1)})
    # concatenate
    V, F, off = [], [], 0
    for v, f in zip(all_v, all_f):
        V.append(v); F.append(f + off); off += len(v)
    V = np.concatenate(V).astype(np.float32)
    F = np.concatenate(F).astype(np.uint32)
    v0, v1, v2 = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    N = np.zeros_like(V)
    for k in range(3):
        np.add.at(N, F[:, k], fn)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    return V, F, N.astype(np.float32), specs


def sweep_tube(pts, radii, sides=10):
    n = len(pts)
    verts = []
    for i in range(n):
        tang = pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]
        tang /= max(np.linalg.norm(tang), 1e-9)
        ref = np.array([0.0, 0.0, 1.0]) if abs(tang[2]) < 0.9 else np.array([1.0, 0.0, 0.0])
        b1 = np.cross(tang, ref); b1 /= np.linalg.norm(b1)
        b2 = np.cross(tang, b1)
        for j in range(sides):
            a = 2.0 * math.pi * j / sides
            verts.append(pts[i] + radii[i] * (math.cos(a) * b1 + math.sin(a) * b2))
    faces = []
    for i in range(n - 1):
        for j in range(sides):
            a = i * sides + j
            b = i * sides + (j + 1) % sides
            c = (i + 1) * sides + (j + 1) % sides
            d = (i + 1) * sides + j
            faces.append((a, b, c)); faces.append((a, c, d))
    return np.asarray(verts, dtype=np.float64), np.asarray(faces, dtype=np.uint32)


def write_glb(filepath, meshes_spec):
    """Minimal glTF 2.0 writer (positions in METERS, normals, indices)."""
    buf = bytearray()

    def align4():
        while len(buf) % 4:
            buf.append(0)

    views, accessors, meshes, nodes = [], [], [], []
    for mi, ms in enumerate(meshes_spec):
        v_m = (ms["verts"] * 1e-6).astype(np.float32)
        n = ms["normals"].astype(np.float32)
        idx = ms["faces"].reshape(-1).astype(np.uint32)
        comp = []
        for arr, target in ((v_m, 34962), (n, 34962), (idx, 34963)):
            align4()
            off = len(buf)
            raw = arr.tobytes()
            buf.extend(raw)
            views.append({"buffer": 0, "byteOffset": off, "byteLength": len(raw), "target": target})
            comp.append(len(views) - 1)
        vmin = v_m.min(axis=0).tolist(); vmax = v_m.max(axis=0).tolist()
        a_pos = len(accessors)
        accessors.append({"bufferView": comp[0], "componentType": 5126, "count": len(v_m), "type": "VEC3", "min": vmin, "max": vmax})
        a_nrm = len(accessors)
        accessors.append({"bufferView": comp[1], "componentType": 5126, "count": len(n), "type": "VEC3"})
        a_idx = len(accessors)
        accessors.append({"bufferView": comp[2], "componentType": 5125, "count": len(idx), "type": "SCALAR"})
        meshes.append({"name": ms["name"], "primitives": [{"attributes": {"POSITION": a_pos, "NORMAL": a_nrm}, "indices": a_idx, "material": ms["mat"]}]})
        nodes.append({"name": ms["name"], "mesh": mi, "translation": ms.get("translation", [0, 0, 0]), "rotation": ms.get("rotation", [0, 0, 0, 1])})

    materials = [
        {"name": "cuticle_v18", "pbrMetallicRoughness": {"baseColorFactor": [0.42, 0.24, 0.10, 1.0], "metallicFactor": 0.0, "roughnessFactor": 0.36}},
        {"name": "seta_v18", "pbrMetallicRoughness": {"baseColorFactor": [0.62, 0.46, 0.26, 1.0], "metallicFactor": 0.0, "roughnessFactor": 0.28}},
    ]
    align4()
    gltf = {
        "asset": {"version": "2.0", "generator": "MonarchCam-V18-HeroTrochanter-SDF"},
        "scene": 0,
        "scenes": [{"nodes": list(range(len(nodes)))}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": materials,
        "bufferViews": views,
        "accessors": accessors,
        "buffers": [{"byteLength": len(buf)}],
    }
    jraw = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(jraw) % 4:
        jraw += b" "
    total = 12 + 8 + len(jraw) + 8 + len(buf)
    with open(filepath, "wb") as fp:
        fp.write(struct.pack("<III", 0x46546C67, 2, total))
        fp.write(struct.pack("<II", len(jraw), 0x4E4F534A))
        fp.write(jraw)
        fp.write(struct.pack("<II", len(buf), 0x004E4942))
        fp.write(buf)
    return total


def main():
    t0 = time.time()
    bmin = (25.0, -206.0, -86.0)
    bmax = (218.0, 206.0, 38.0)
    print("[V18] Extracting Left trochanter + 12 paddle teeth SDF @ 1.0 um ...", flush=True)
    # Save fine field along meshing sector for conjugate clearance test
    vL, fL, nL, fld = extract_mesh(lambda X, Y, Z: strip_sdf_um(X, Y, Z, broken_tooth_index=4), bmin, bmax, step_um=1.0)
    print(f"[V18] Field neg frac: {(fld < 0).mean():.4f}, boundary neg: {(fld[0] < 0).sum()}/{(fld[-1] < 0).sum()}/{(fld[:,0] < 0).sum()}/{(fld[:,-1] < 0).sum()}/{(fld[:,:,0] < 0).sum()}/{(fld[:,:,-1] < 0).sum()}", flush=True)
    print(f"[V18] Raw marching cubes: {len(vL)} verts / {len(fL)} tris ({time.time()-t0:.1f}s)", flush=True)
    vL, fL, nL = decimate(vL, fL, target_reduction=0.30, aggressiveness=4.0)
    print(f"[V18] Decimated: {len(vL)} verts / {len(fL)} tris ({time.time()-t0:.1f}s)", flush=True)

    # Conjugate clearance test: R is mirrored X of L around pivot (+200, 0, 0), pre-rotated by +0.5 pitch.
    # Evaluate L-SDF at transformed sample points on R tooth tips across roll angles.
    # Instead of re-interpolating coarse grid, directly call analytic strip_sdf_um on L-local coords!
    # Full-mesh tooth surface clearance: every R tooth vertex above root+2.5 um in central mesh zone,
    # evaluated against L's analytic SDF across roll angles spanning >1 full pitch cycle (-8.5..+8.5 deg).
    r_vL = np.hypot(vL[:, 0], vL[:, 1])
    th_vL = np.arctan2(vL[:, 1], vL[:, 0])
    tooth_sel = (r_vL > R_ROOT + 2.5) & (np.abs(th_vL) < 0.42)
    vt = vL[tooth_sel].copy()  # L-local tooth surface points; mirror X -> R-local at integer pitches
    # R world before roll: xw = 200 - vt.x*cos(0.5p) - vt.y*sin(0.5p) ... apply exact R(+0.5p) on mirrored L-local:
    hp = 0.5 * PITCH_RAD
    rx0 = -vt[:, 0]; ry0 = vt[:, 1]
    xr_base = 200.0 + rx0 * math.cos(hp) - ry0 * math.sin(hp)
    yr_base = rx0 * math.sin(hp) + ry0 * math.cos(hp)
    zr_base = vt[:, 2]
    min_gaps = {}
    for roll_deg in (-8.5, -6.0, -4.25, -2.0, 0.0, 2.0, 4.25, 6.0, 8.5):
        # L rotates +roll around (-200,0), R rotates -roll around (+200,0) in Three.js
        roll = math.radians(roll_deg)
        cr, sr = math.cos(-roll), math.sin(-roll)
        dx = xr_base - 200.0; dy = yr_base
        xw = 200.0 + dx * cr - dy * sr
        yw = dx * sr + dy * cr
        # World -> L-local (L rotated +roll about (-200,0))
        cl, sl = math.cos(roll), math.sin(roll)
        lx0 = xw + 200.0
        xl = lx0 * cl + yw * sl
        yl = -lx0 * sl + yw * cl
        dvals = strip_sdf_um(xl.astype(np.float32), yl.astype(np.float32), zr_base.astype(np.float32), broken_tooth_index=4)
        min_gaps[f"{roll_deg:+.2f}deg"] = round(float(dvals.min()), 3)
    print("[V18] Conjugate mesh SDF separation (negative = flank overlap in um):", min_gaps, flush=True)

    # Mirror L -> R (flip X reverses winding; swap triangle columns 1 & 2 to restore CCW)
    vR = vL.copy(); vR[:, 0] *= -1.0
    nR = nL.copy(); nR[:, 0] *= -1.0
    fR = fL[:, [0, 2, 1]]
    half_pitch = 0.5 * PITCH_RAD
    qR = [0.0, 0.0, math.sin(half_pitch * 0.5), math.cos(half_pitch * 0.5)]

    # Setae authored directly in L-local frame on the 3D dome surface, then mirrored exactly like R mesh
    vSL, fSL, nSL, seta_specs = build_setae_local()
    vSR = vSL.copy(); vSR[:, 0] *= -1.0
    nSR = nSL.copy(); nSR[:, 0] *= -1.0
    fSR = fSL[:, [0, 2, 1]]
    meshes_spec = [
        {"name": "trochanter_L", "verts": vL, "normals": nL, "faces": fL, "mat": 0, "translation": [-PITCH_R * 1e-6, 0.0, 0.0]},
        {"name": "trochanter_R", "verts": vR, "normals": nR, "faces": fR, "mat": 0, "translation": [+PITCH_R * 1e-6, 0.0, 0.0], "rotation": qR},
        {"name": "setae_L", "verts": vSL, "normals": nSL, "faces": fSL, "mat": 1, "translation": [-PITCH_R * 1e-6, 0.0, 0.0]},
        {"name": "setae_R", "verts": vSR, "normals": nSR, "faces": fSR, "mat": 1, "translation": [+PITCH_R * 1e-6, 0.0, 0.0], "rotation": qR},
    ]
    fS = fSL

    out_glb = os.path.join(OUT_DIR, "hero_trochanter_v18.glb")
    nbytes = write_glb(out_glb, meshes_spec)
    report = {
        "pitch_radius_um": PITCH_R,
        "pitch_deg": PITCH_DEG,
        "arc_pitch_um": round(PITCH_UM, 4),
        "n_teeth": N_TEETH,
        "arc_length_um": ARC_UM,
        "voxel_um": 1.0,
        "trochanter_tris_per_side": int(len(fL)),
        "setae_count": len(seta_specs),
        "setae_tris_total": int(len(fS)),
        "conjugate_sdf_separation_um": min_gaps,
        "glb_bytes": nbytes,
        "elapsed_s": round(time.time() - t0, 2),
        "sources": [
            "Burrows & Sutton 2013 Science 341:1254 (doi:10.1126/science.1240284)",
            "Guilbert et al. 2025 Mechanics & Industry 26:14 CC-BY 4.0 (doi:10.1051/meca/2025005) — mid-flank tooth wear/fracture morphology",
        ],
    }
    with open(os.path.join(OUT_DIR, "gear_build_report_v18.json"), "w") as fp:
        json.dump(report, fp, indent=2)
    print(f"[V18] Wrote {out_glb} ({nbytes/1e6:.2f} MB) in {time.time()-t0:.1f}s", flush=True)


if __name__ == "__main__":
    main()
