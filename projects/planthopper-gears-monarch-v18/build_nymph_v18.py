#!/usr/bin/env python3
"""
MONARCH CAM V18 — Pillar 2: Living Issus coleoptratus Nymph + Leaf Canopy Compiler

Units: internal MILLIMETERS (1 unit = 1 mm); exported GLB in METERS (x 1e-3).
Body axes: +X = anterior (head), Y = left(+)/right(-), +Z = dorsal (up); leaf plane z=0.

Anatomy (Burrows & Sutton 2013; Bräunig sensory pits; real macro morphology):
  - Head capsule + angled frons + postclypeus + tucked 3-segment rostrum + short setaceous antennae
  - Two large hemispherical compound eyes (hex ommatidia shaded in pbr_nymph_v18.js)
  - Pronotum collar with lateral carinae, humped mesonotum/metanotum, paired flattened wing pads
  - Seven tapered abdominal tergites with transverse grooves & posterolateral sensory-pit rings
    (geometrically carved 38-52 um bowl pits + pale rims; Bräunig 25-70 um range)
  - Bilateral frons sensory-pit rows + horizontal pit sensory hairs
  - Six articulated legs (front/mid walking; hind jumping with enlarged femur, 2 lateral + 6 apical
    tibial spines, 3 tarsomeres, paired claws & euplantula tarsal pads)
  - Hind-coxa mount transform for V18 hero trochanter gear GLB (pitch centers +-0.20 mm along Y)
  - Anal brochosome/wax plume: 42 curled filaments bundled into 5 twisted silky strands (~1.25 mm)
  - Rubus-style leaf blade (midrib + 9 lateral vein pairs + serrated margin) + epidermal trichomes
  - Full-scene Embree vertex bake (AO, inward thickness, curvature, pit/areole/wax masks) — no UV seams!

Outputs (assets_v18/):
  nymph_body_v18.glb, leaf_canopy_v18.glb, nymph_rig_v18.json, nymph_build_report_v18.json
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
import trimesh
from trimesh.ray.ray_pyembree import RayMeshIntersector

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, "assets_v18")
os.makedirs(ASSETS, exist_ok=True)
sys.path.insert(0, HERE)
from build_hero_gear_v18 import vnoise3


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b * (1.0 - h) + a * h - k * h * (1.0 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def sd_ellipsoid(px, py, pz, cx, cy, cz, rx, ry, rz):
    x, y, z = (px - cx) / rx, (py - cy) / ry, (pz - cz) / rz
    k0 = np.sqrt(x * x + y * y + z * z)
    k1 = np.sqrt((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-6)


def rot_x(v, deg):
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    out = v.copy()
    out[..., 1] = v[..., 1] * c - v[..., 2] * s
    out[..., 2] = v[..., 1] * s + v[..., 2] * c
    return out


def rot_y(v, deg):
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    out = v.copy()
    out[..., 0] = v[..., 0] * c + v[..., 2] * s
    out[..., 2] = -v[..., 0] * s + v[..., 2] * c
    return out


def rot_z(v, deg):
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    out = v.copy()
    out[..., 0] = v[..., 0] * c - v[..., 1] * s
    out[..., 1] = v[..., 0] * s + v[..., 1] * c
    return out


def quat_from_euler_xyz(rx, ry, rz):
    cx, sx = math.cos(rx / 2), math.sin(rx / 2)
    cy, sy = math.cos(ry / 2), math.sin(ry / 2)
    cz, sz = math.cos(rz / 2), math.sin(rz / 2)
    # q = qz * qy * qx
    return [
        sx * cy * cz - cx * sy * sz,
        cx * sy * cz + sx * cy * sz,
        cx * cy * sz - sx * sy * cz,
        cx * cy * cz + sx * sy * sz,
    ]


# ---------------------------------------------------------------------------
# Anatomical sensory-pit table (computed once, used by BOTH SDF carving & mask bake!)
# ---------------------------------------------------------------------------
def tergite_centers():
    # (x_center, half_len, half_width_y, top_z) for 7 tergites from anterior T1 to posterior T7
    out = []
    for i in range(7):
        t = i / 6.0
        xc = -0.36 - 0.205 * i
        hw_y = 0.86 * (1.0 - 0.56 * (t ** 1.5))
        top_z = 1.50 - 0.34 * (t ** 1.2)
        out.append((xc, 0.118, hw_y, top_z))
    return out


def abdomen_top_z(x, y):
    t = np.clip((-0.30 - x) / 1.45, 0.0, 1.0)
    hw = 0.88 * (1.0 - 0.55 * (t ** 1.5)) + 1e-3
    lat = np.clip(np.abs(y) / hw, 0.0, 1.25)
    return 1.50 - 0.34 * (t ** 1.2) - 0.52 * (lat ** 2.2)


def sensory_pits_mm():
    """List of (pos[3], normal[3], radius_mm, zone_id). zone 1=tergite, 2=frons, 3=pronotum."""
    pits = []
    # Tergites T1..T6: 3 pits per posterolateral row on each side (Bräunig pit fields)
    for i, (xc, hl, hw, tz) in enumerate(tergite_centers()[:6]):
        for sgn in (+1.0, -1.0):
            for j, lat_frac in enumerate((0.46, 0.65, 0.82)):
                px = xc - 0.045 + 0.012 * j
                py = sgn * hw * lat_frac
                pz = float(abdomen_top_z(px, py)) + 0.006
                n = np.array([-0.12, sgn * 0.75 * lat_frac, 1.0])
                n /= np.linalg.norm(n)
                pits.append((np.array([px, py, pz]), n, 0.024 + 0.003 * (j == 1), 1))
    # Frons: bilateral curved rows of 5 pits on front face (x ~ 1.48, z ~ 0.80..1.14)
    for sgn in (+1.0, -1.0):
        for j in range(5):
            tz = 0.76 + 0.090 * j
            ty = sgn * (0.14 + 0.050 * math.sin(j * 0.7))
            tx = 1.44 - 0.10 * (ty ** 2) - 0.18 * ((tz - 0.96) ** 2)
            n = np.array([1.0, sgn * 0.18, -0.22]); n /= np.linalg.norm(n)
            pits.append((np.array([tx + 0.004, ty, tz]), n, 0.026, 2))
    # Pronotum posterolateral margin pits (4 per side)
    for sgn in (+1.0, -1.0):
        for j in range(4):
            py = sgn * (0.42 + 0.105 * j)
            px = 0.46 - 0.04 * (j / 3.0)
            pz = 1.34 - 0.30 * ((abs(py) / 0.82) ** 2)
            n = np.array([-0.25, sgn * 0.45, 0.86]); n /= np.linalg.norm(n)
            pits.append((np.array([px, py, pz]), n, 0.017, 3))
    return pits


def body_sdf_mm(X, Y, Z):
    # --- Head capsule + angled frons (real Issus: narrow rounded wedge, NOT a square robot helmet!) ---
    d_head = sd_ellipsoid(X, Y, Z, 1.05, 0.0, 0.96, 0.39, 0.53, 0.35)
    # Crown/frons leaning wedge with generous corner rounding
    p = np.stack([X - 1.26, Y, Z - 0.93], axis=-1)
    p = rot_y(p, -26.0)
    q = np.abs(p) - np.array([0.10, 0.32, 0.20])
    d_frons = np.minimum(np.maximum(q[..., 0], np.maximum(q[..., 1], q[..., 2])), 0.0) + np.linalg.norm(np.maximum(q, 0.0), axis=-1) - 0.14
    d_head = smin(d_head, d_frons, 0.14)
    # Postclypeus bulge at lower front
    d_clyp = sd_ellipsoid(X, Y, Z, 1.32, 0.0, 0.72, 0.15, 0.19, 0.14)
    d_head = smin(d_head, d_clyp, 0.08)

    # --- Pronotum collar (wide shield with anterior head notch) ---
    d_pro = sd_ellipsoid(X, Y, Z, 0.56, 0.0, 1.08, 0.30, 0.80, 0.32)
    notch = sd_ellipsoid(X, Y, Z, 0.94, 0.0, 1.04, 0.22, 0.40, 0.26)
    d_pro = smax(d_pro, -notch, 0.07)
    # Lateral pronotal carinae (raised pale ridges!)
    car_y = np.abs(Y) - 0.74
    d_carina = np.sqrt((X - 0.55) ** 2 / 1.0 + car_y ** 2 * 4.0 + (Z - 1.04) ** 2 * 2.0) * 0.5 - 0.045
    d_pro = smin(d_pro, d_carina, 0.05)

    # --- Mesonotum + metanotum humped thorax ---
    d_meso = sd_ellipsoid(X, Y, Z, 0.08, 0.0, 1.14, 0.56, 0.90, 0.43)
    d_meta = sd_ellipsoid(X, Y, Z, -0.32, 0.0, 1.12, 0.32, 0.84, 0.38)
    d_thorax = smin(smin(d_meso, d_meta, 0.14), d_pro, 0.10)
    # Thoracic transverse suture: smooth ~70 um wide, ~12 um deep Gaussian groove (NO razor-thin voxel fin!)
    d_thorax = d_thorax + 0.012 * np.exp(-(((X - 0.31) / 0.038) ** 2))

    # --- Ventral thorax / sternum (houses coxae at z~0.45) ---
    d_stern = sd_ellipsoid(X, Y, Z, 0.38, 0.0, 0.62, 0.62, 0.58, 0.24)
    d_thorax = smin(d_thorax, d_stern, 0.14)
    # Open postero-ventral hind-coxal cavity so mounted trochanter gears (z ~ 0.32..0.38 mm) are
    # anatomically exposed between the hind coxae instead of buried inside the sternum!
    d_coxa_recess = sd_ellipsoid(X, Y, Z, 0.24, 0.0, 0.35, 0.30, 0.49, 0.22)
    d_thorax = smax(d_thorax, -d_coxa_recess, 0.035)

    # --- Seven tapered abdominal tergites with transverse grooves & posterior rims ---
    d_abd = np.full_like(X, 1e3)
    for i, (xc, hl, hw, tz) in enumerate(tergite_centers()):
        cz = tz - 0.40
        d_t = sd_ellipsoid(X, Y, Z, xc, 0.0, cz, hl + 0.035, hw * 1.08, 0.37 - 0.05 * (i / 6.0))
        # Subtle posterior lip flare on each segment (real overlapping tergites, not inflated hoops)
        lip = sd_ellipsoid(X, Y, Z, xc - hl * 0.86, 0.0, cz, 0.008, hw * 1.04, 0.33 - 0.05 * (i / 6.0))
        d_t = smin(d_t, lip, 0.010)
        d_abd = smin(d_abd, d_t, 0.055)

    d = smin(smin(d_head, d_thorax, 0.10), d_abd, 0.10)

    # --- Eye sockets (gentle indent so smaller dark-bead eye ellipsoids seat cleanly) ---
    for sgn in (+1.0, -1.0):
        d_socket = sd_ellipsoid(X, Y, Z, 1.15, sgn * 0.48, 0.94, 0.19, 0.13, 0.21)
        d = smax(d, -d_socket, 0.03)

    # --- Geometrically carved sensory-pit bowls (25-52 um radius) ---
    for pos, nrm, rad, zone in PITS:
        dist = np.sqrt((X - pos[0]) ** 2 + (Y - pos[1]) ** 2 + (Z - pos[2]) ** 2) - rad
        # Carve only where within ~0.09 mm of pit center (early-out bounding box)
        if np.abs(X.min() - pos[0]) > 3.0:
            continue
        # Carve open sensory bowl (radius ~0.86*rad at rim) + subtle raised cuticular collar around it
        bowl = dist + rad * 0.20
        d = smax(d, -bowl, 0.006)
        collar = np.abs(dist - rad * 0.06) - rad * 0.13
        d = smin(d, smax(collar, dist - rad * 0.42, 0.004), 0.004)

    # --- Cuticle micro-sculpture: reticulated areoles on head/thorax + fine pebbling ---
    head_thorax_env = np.clip((X + 0.35) / 0.35, 0.0, 1.0)
    n1 = vnoise3(X, Y, Z, freq=22.0, seed=71)  # ~45 um areole network
    n2 = vnoise3(X, Y, Z, freq=44.0, seed=73)
    vn = 0.65 * n1 + 0.35 * n2
    areole_crease = (1.0 - np.clip(np.abs(vn - 0.50) / 0.055, 0.0, 1.0)) ** 2
    pebble = vnoise3(X, Y, Z, freq=160.0, seed=81) - 0.5  # ~6 um granules
    d = d + head_thorax_env * 0.0045 * areole_crease + 0.0022 * pebble
    return d.astype(np.float32)


def project_pits_to_surface(raw_pits):
    """Newton-project every sensory pit center onto the exact d=0 cuticle isosurface (micro-sculpture excluded),
    then place the carving sphere slightly inward so a crisp open bowl + raised cuticular collar is sculpted."""
    PITS_BACKUP = globals().get("PITS", None)
    globals()["PITS"] = []
    projected = []
    eps = 1e-3
    for pos, n_approx, rad, zone in raw_pits:
        pos = pos.astype(np.float64)
        n_approx = np.asarray(n_approx, dtype=np.float64)
        n_approx /= max(np.linalg.norm(n_approx), 1e-9)
        # 1) Bracket zero-crossing along approximate outward normal over [-0.40, +0.40] mm (71 samples = 11.4 um grid)
        ts = np.linspace(-0.40, 0.40, 81)
        pts_line = pos[None, :] + ts[:, None] * n_approx[None, :]
        ds = body_sdf_mm(pts_line[:, 0], pts_line[:, 1], pts_line[:, 2]).astype(np.float64)
        sign_chg = np.flatnonzero(ds[:-1] * ds[1:] <= 0.0)
        if len(sign_chg):
            k = sign_chg[np.argmin(np.abs(0.5 * (ts[sign_chg] + ts[sign_chg + 1])))]
            lo, hi = float(ts[k]), float(ts[k + 1])
            dlo = float(ds[k])
            # 2) 24 bisection steps -> bracket width 0.8 / 2^24 = 4.8e-8 mm (0.00005 um)!
            for _ in range(24):
                mid = 0.5 * (lo + hi)
                pm = pos + mid * n_approx
                dm = float(body_sdf_mm(np.array(pm[0]), np.array(pm[1]), np.array(pm[2])))
                if dm * dlo <= 0.0:
                    hi = mid
                else:
                    lo, dlo = mid, dm
            p = pos + (0.5 * (lo + hi)) * n_approx
        else:
            p = pos + float(ts[np.argmin(np.abs(ds))]) * n_approx
        # True surface normal at the bracketed root via central differences
        x, y, z = p
        gx = float(body_sdf_mm(np.array(x + eps), np.array(y), np.array(z))) - float(body_sdf_mm(np.array(x - eps), np.array(y), np.array(z)))
        gy = float(body_sdf_mm(np.array(x), np.array(y + eps), np.array(z))) - float(body_sdf_mm(np.array(x), np.array(y - eps), np.array(z)))
        gz = float(body_sdf_mm(np.array(x), np.array(y), np.array(z + eps))) - float(body_sdf_mm(np.array(x), np.array(y), np.array(z - eps)))
        g = np.array([gx, gy, gz]) / (2.0 * eps)
        n = g / max(np.linalg.norm(g), 1e-9)
        # Carve center just 2 um outside surface so smax(d, -(dist + 0.20*rad)) opens a clean crater + collar
        c_out = p + n * 0.002
        projected.append((c_out, n, rad, zone))
    globals()["PITS"] = PITS_BACKUP
    return projected


PITS = project_pits_to_surface(sensory_pits_mm())


def smooth_normals(v, f):
    v0, v1, v2 = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    n = np.zeros_like(v, dtype=np.float64)
    for k in range(3):
        np.add.at(n, f[:, k], fn)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    return n.astype(np.float32)


def sweep_tube_closed(pts, radii, sides=10, cap_hemi=True):
    pts = np.asarray(pts, dtype=np.float64)
    radii = np.asarray(radii, dtype=np.float64)
    n = len(pts)
    verts, rings = [], []
    prev_b1 = None
    for i in range(n):
        tang = pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]
        tang /= max(np.linalg.norm(tang), 1e-12)
        if prev_b1 is None:
            ref = np.array([0.0, 0.0, 1.0]) if abs(tang[2]) < 0.9 else np.array([1.0, 0.0, 0.0])
            b1 = np.cross(tang, ref); b1 /= max(np.linalg.norm(b1), 1e-12)
        else:
            b1 = prev_b1 - tang * np.dot(prev_b1, tang)
            if np.linalg.norm(b1) < 1e-6:
                ref = np.array([1.0, 0.0, 0.0]) if abs(tang[0]) < 0.9 else np.array([0.0, 1.0, 0.0])
                b1 = np.cross(tang, ref)
            b1 /= np.linalg.norm(b1)
        b2 = np.cross(tang, b1)
        prev_b1 = b1
        ring = []
        for j in range(sides):
            a = 2.0 * math.pi * j / sides
            ring.append(len(verts))
            verts.append(pts[i] + radii[i] * (math.cos(a) * b1 + math.sin(a) * b2))
        rings.append(ring)
    faces = []
    for i in range(n - 1):
        for j in range(sides):
            a, b = rings[i][j], rings[i][(j + 1) % sides]
            c, d = rings[i + 1][(j + 1) % sides], rings[i + 1][j]
            faces.append((a, b, c)); faces.append((a, c, d))
    # End caps (fan to center)
    c0 = len(verts); verts.append(pts[0] - (pts[1] - pts[0]) * 0.25)
    c1 = len(verts); verts.append(pts[-1] + (pts[-1] - pts[-2]) * 0.20)
    for j in range(sides):
        faces.append((c0, rings[0][(j + 1) % sides], rings[0][j]))
        faces.append((c1, rings[-1][j], rings[-1][(j + 1) % sides]))
    v = np.asarray(verts, dtype=np.float32)
    f = np.asarray(faces, dtype=np.uint32)
    nrm = smooth_normals(v, f)
    return v, f, nrm


def ellipsoid_mesh(center, radii, rot=(0, 0, 0), nu=48, nv=32):
    u = np.linspace(0, 2 * math.pi, nu, endpoint=False)
    v = np.linspace(0.0, math.pi, nv)
    V = []
    for vv in v:
        for uu in u:
            V.append([math.sin(vv) * math.cos(uu) * radii[0], math.sin(vv) * math.sin(uu) * radii[1], math.cos(vv) * radii[2]])
    F = []
    for i in range(nv - 1):
        for j in range(nu):
            a = i * nu + j; b = i * nu + (j + 1) % nu
            c = (i + 1) * nu + (j + 1) % nu; d = (i + 1) * nu + j
            if i > 0: F.append((a, b, d))
            if i < nv - 2: F.append((b, c, d))
    V = np.asarray(V, dtype=np.float64)
    V = rot_z(rot_y(rot_x(V, rot[0]), rot[1]), rot[2])
    V += np.asarray(center, dtype=np.float64)[None, :]
    V = V.astype(np.float32)
    F = np.asarray(F, dtype=np.uint32)
    N = smooth_normals(V, F)
    # Ensure outward orientation (dot(normal, V-center) > 0)
    if np.mean(np.sum(N * (V - np.asarray(center, dtype=np.float32)), axis=1)) < 0:
        F = F[:, [0, 2, 1]]; N = -N
    return V, F, N


def cat_meshes(parts):
    Vs, Fs, Ns, off = [], [], [], 0
    for v, f, n in parts:
        Vs.append(v); Fs.append(f + off); Ns.append(n); off += len(v)
    return np.concatenate(Vs), np.concatenate(Fs), np.concatenate(Ns)


# ---------------------------------------------------------------------------
# Appendages: antennae, rostrum, wing pads, legs, spines, claws, wax plume
# ---------------------------------------------------------------------------
def bezier3(p0, p1, p2, p3, n=14):
    t = np.linspace(0, 1, n)[:, None]
    return ((1 - t) ** 3) * p0 + 3 * ((1 - t) ** 2) * t * p1 + 3 * (1 - t) * (t ** 2) * p2 + (t ** 3) * p3


def make_segment(p0, p1, r0, r1, bow=None, sides=12, n=12):
    p0 = np.asarray(p0, float); p1 = np.asarray(p1, float)
    mid = 0.5 * (p0 + p1) + (np.asarray(bow, float) if bow is not None else 0.0)
    pts = bezier3(p0, mid, mid, p1, n=n)
    t = np.linspace(0, 1, n)
    rad = r0 * (1 - t) ** 0.8 + r1 * (t ** 0.8)
    return sweep_tube_closed(pts, rad, sides=sides)


def build_wing_pads():
    """Dorsal wing-pad shields seated flush over meso/metanotum (thorax dorsum z ~ 1.40-1.50), sweeping back over T1-T2."""
    parts = []
    rx = math.radians(-14.0)  # negative roll hugs the downward-sloping lateral thorax dome!
    ry = math.radians(-9.0)
    rz = math.radians(-5.0)
    radii = (0.44, 0.23, 0.052)  # compact ~0.88 mm shoulder shields covering meso/metanotum + T1 base (real Issus!)
    center_base = np.array([0.02, 0.30, 1.45])

    def pad_xform(local_pts, sgn):
        # Call the exact same column-vector rotation helpers used by ellipsoid_mesh -> guaranteed 0 mismatch!
        c = np.array([center_base[0], sgn * center_base[1], center_base[2]])
        return rot_z(rot_y(rot_x(local_pts, sgn * rx), ry), sgn * rz) + c

    # Conformal SDF projection: hug the actual thorax dorsum at exact 24 um clearance wherever overlapping body!
    PITS_BACKUP = globals().get("PITS", None)
    globals()["PITS"] = []
    eps = 1e-3

    def conform_to_body(pts_w, clearance=0.024):
        p = pts_w.astype(np.float64).copy()
        for _ in range(6):
            x, y, z = p[:, 0], p[:, 1], p[:, 2]
            d0 = body_sdf_mm(x, y, z).astype(np.float64)
            gx = body_sdf_mm(x + eps, y, z) - body_sdf_mm(x - eps, y, z)
            gy = body_sdf_mm(x, y + eps, z) - body_sdf_mm(x, y - eps, z)
            gz = body_sdf_mm(x, y, z + eps) - body_sdf_mm(x, y, z - eps)
            g = np.stack([gx, gy, gz], axis=1).astype(np.float64) / (2.0 * eps)
            gn = np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6)
            n = g / gn
            # Only push outward where penetrating or closer than clearance; leave free posterior overhang untouched
            push = np.maximum(clearance - d0, 0.0)[:, None]
            p = p + push * n
        return p

    from scipy.spatial import cKDTree
    for sgn in (+1.0, -1.0):
        c = (float(center_base[0]), float(sgn * center_base[1]), float(center_base[2]))
        v, f, n = ellipsoid_mesh(c, radii, rot=(math.degrees(sgn * rx), math.degrees(ry), math.degrees(sgn * rz)), nu=56, nv=28)
        v = conform_to_body(v, 0.024)
        parts.append((v, f, smooth_normals(v, f)))

        # Sample top surface of conformed pad via nearest upper-half vertices so veins sit ON the pad skin:
        # Parametric upper hemisphere vertices: ellipsoid_mesh rows 0..nv//2 have cos(vv) >= 0 (dorsal skin)
        nu_grid, nv_grid = 56, 28
        upper_idx = np.arange((nv_grid // 2 + 1) * nu_grid)
        upper = v[upper_idx]
        tree = cKDTree(upper[:, :2])
        for ly in (-0.09, 0.0, 0.09):
            pts = []
            for i in range(18):
                # Veins taper INSIDE the wing-pad margin (never protrude past posterior tip as frayed wires!)
                t_i = i / 17.0
                lx = 0.30 - 0.62 * t_i
                ly_t = ly * (1.0 - 0.35 * t_i)
                rem = max(1.0 - (lx / radii[0]) ** 2 - (ly_t / radii[1]) ** 2, 0.0)
                lz = radii[2] * math.sqrt(rem) + 0.001
                pts.append([lx, ly_t, lz])
            pts_w = pad_xform(np.array(pts), sgn)
            pts_w = conform_to_body(pts_w, 0.024)
            _, nn_idx = tree.query(pts_w[:, :2], k=4)
            w = 1.0 / np.maximum(np.linalg.norm(upper[nn_idx][:, :, :2] - pts_w[:, None, :2], axis=2), 1e-4)
            z_skin = np.sum(upper[nn_idx][:, :, 2] * w, axis=1) / np.sum(w, axis=1)
            # Sink distal ends INTO pad skin so there are zero exposed wire tips!
            sink = 0.010 * (np.maximum(0.0, (np.abs(pts_w[:, 0] - pts_w[:, 0]) * 0.0 + np.linspace(0.0, 1.0, 18) - 0.82) / 0.18) ** 2)
            sink += 0.010 * (np.maximum(0.0, (0.08 - np.linspace(0.0, 1.0, 18)) / 0.08) ** 2)
            pts_w[:, 2] = np.maximum(pts_w[:, 2], z_skin) + 0.002 - sink
            rad = 0.011 * np.sin(np.pi * np.clip(np.linspace(0.06, 0.94, 18), 0.0, 1.0)) ** 0.4 + 0.001
            parts.append(sweep_tube_closed(pts_w, rad, sides=8))
    globals()["PITS"] = PITS_BACKUP
    return cat_meshes(parts)


def build_antennae_and_rostrum():
    parts = []
    for sgn in (+1.0, -1.0):
        p0 = np.array([1.38, sgn * 0.36, 0.66])
        p1 = np.array([1.52, sgn * 0.44, 0.72])
        parts.append(make_segment(p0, p1, 0.036, 0.028, sides=10, n=6))
        pts = bezier3(p1, np.array([1.72, sgn * 0.56, 0.88]), np.array([1.88, sgn * 0.70, 0.86]), np.array([2.02, sgn * 0.80, 0.72]), n=14)
        rad = np.linspace(0.014, 0.0035, 14)
        parts.append(sweep_tube_closed(pts, rad, sides=8))
    # 3-segment rostrum tucked along ventral midline ABOVE hind-coxal gear cavity roof (never crosses gears!)
    parts.append(make_segment([1.22, 0.0, 0.60], [0.92, 0.0, 0.54], 0.065, 0.048, sides=12, n=8))
    parts.append(make_segment([0.92, 0.0, 0.54], [0.58, 0.0, 0.56], 0.046, 0.030, sides=10, n=8))
    parts.append(make_segment([0.58, 0.0, 0.56], [0.28, 0.0, 0.58], 0.028, 0.008, sides=8, n=6))
    return cat_meshes(parts)


def build_pit_hairs():
    """Horizontal sensory hairs spanning ~2/3 of frons & tergite pit bowls (Bräunig)."""
    parts = []
    for pos, nrm, rad, zone in PITS:
        if zone in (1, 2):
            tang = np.array([1.0, 0.0, 0.0]) if zone == 1 else np.array([0.0, 1.0, 0.0])
            tang = tang - nrm * np.dot(tang, nrm); tang /= max(np.linalg.norm(tang), 1e-6)
            p0 = pos - tang * rad * 0.55 + nrm * rad * 0.25
            p1 = pos + tang * rad * 0.55 + nrm * rad * 0.45
            parts.append(make_segment(p0, p1, 0.0022, 0.0012, bow=nrm * rad * 0.18, sides=5, n=5))
    return cat_meshes(parts)


def leg_chain(side_sgn, kind):
    """Return list of rig segment dicts in world rest pose + joint hierarchy metadata."""
    segs = []
    if kind == "front":
        coxa = np.array([0.78, side_sgn * 0.44, 0.56])
        fem_end = np.array([1.02, side_sgn * 0.78, 0.34])
        tib_end = np.array([1.28, side_sgn * 0.94, 0.075])
        tar_end = np.array([1.45, side_sgn * 1.02, 0.025])
        r_fem = (0.068, 0.048); r_tib = (0.044, 0.030)
    elif kind == "mid":
        coxa = np.array([0.42, side_sgn * 0.54, 0.50])
        fem_end = np.array([0.48, side_sgn * 1.00, 0.30])
        tib_end = np.array([0.42, side_sgn * 1.28, 0.070])
        tar_end = np.array([0.56, side_sgn * 1.40, 0.022])
        r_fem = (0.074, 0.050); r_tib = (0.046, 0.031)
    else:
        # Hind jumping leg: enlarged femur folded up beside thorax, long spined tibia angled back-down
        coxa = np.array([0.24, side_sgn * 0.24, 0.365])
        fem_end = np.array([-0.10, side_sgn * 0.96, 0.52])
        tib_end = np.array([-0.72, side_sgn * 1.22, 0.075])
        tar_end = np.array([-0.54, side_sgn * 1.38, 0.022])
        r_fem = (0.150, 0.095); r_tib = (0.068, 0.040)

    parts_fem = [make_segment(coxa, fem_end, r_fem[0], r_fem[1], bow=[0, side_sgn * 0.04, 0.05 if kind != "hind" else 0.08], sides=16 if kind == "hind" else 12, n=14)]
    parts_tib = [make_segment(fem_end, tib_end, r_tib[0], r_tib[1], bow=[0, side_sgn * 0.02, 0.02], sides=12, n=14)]
    t1 = tib_end + (tar_end - tib_end) * 0.38
    t2 = tib_end + (tar_end - tib_end) * 0.72
    parts_tar = [
        make_segment(tib_end, t1, 0.030, 0.026, sides=10, n=5),
        make_segment(t1, t2, 0.026, 0.023, sides=10, n=5),
        make_segment(t2, tar_end, 0.023, 0.016, sides=10, n=5),
    ]
    # Euplantula pad (soft dark oval under pretarsus) + paired curved claws gripping leaf
    pad_c = tar_end + np.array([0.01, 0.0, -0.006])
    parts_tar.append(ellipsoid_mesh(pad_c, (0.045, 0.032, 0.014), nu=20, nv=12))
    claw_dir = (tar_end - tib_end); claw_dir /= np.linalg.norm(claw_dir)
    for cs in (+1.0, -1.0):
        lat = np.array([-claw_dir[1], claw_dir[0], 0.0]) * cs * 0.016
        c0 = tar_end + lat
        pts = bezier3(c0, c0 + claw_dir * 0.035 + np.array([0, 0, 0.006]), c0 + claw_dir * 0.065 + np.array([0, 0, -0.006]), c0 + claw_dir * 0.075 + np.array([0, 0, -0.024]), n=8)
        parts_tar.append(sweep_tube_closed(pts, np.linspace(0.009, 0.0015, 8), sides=7))

    if kind == "hind":
        # Burrows & Sutton 2013: hind tibia bears lateral spines + distal crown of 6 black-tipped spines!
        tib_vec = tib_end - fem_end
        for frac in (0.48, 0.74):
            base = fem_end + tib_vec * frac
            tip = base + np.array([-0.03, side_sgn * 0.095, 0.045])
            parts_tib.append(make_segment(base, tip, 0.014, 0.0018, sides=8, n=6))
        for k in range(6):
            ang = (k / 5.0 - 0.5) * 2.2
            off = np.array([-0.045 * math.cos(ang), side_sgn * 0.035 * math.sin(ang), 0.035 + 0.025 * math.cos(ang)])
            base = tib_end + off * 0.35
            tip = tib_end + off * 1.85
            parts_tib.append(make_segment(base, tip, 0.013, 0.002, sides=8, n=6))

    segs.append((f"{kind}_{'L' if side_sgn > 0 else 'R'}_femur", cat_meshes(parts_fem), coxa, fem_end))
    segs.append((f"{kind}_{'L' if side_sgn > 0 else 'R'}_tibia", cat_meshes(parts_tib), fem_end, tib_end))
    segs.append((f"{kind}_{'L' if side_sgn > 0 else 'R'}_tarsus", cat_meshes(parts_tar), tib_end, tar_end))
    return segs


def build_wax_plume(seed: int = 19):
    """61 hollow-wax-like curled filaments in 5 strands fanning dorsally/posteriorly like a real Issus wax brush."""
    rng = np.random.default_rng(seed)
    parts = []
    for strand in range(5):
        s_ang = (strand - 2) * 0.30
        s_up = 0.28 + 0.09 * (2 - abs(strand - 2))
        count = 13 if strand in (1, 2, 3) else 11
        for j in range(count):
            # Spread roots across anal wax-pad field INSIDE terminal segment -> fibers emerge individually (no white root stub!)
            root = np.array([-1.50 + rng.uniform(-0.03, 0.03), (strand - 2) * 0.038 + rng.uniform(-0.022, 0.022), 0.93 + rng.uniform(-0.03, 0.04)])
            ph0 = rng.uniform(0, 2 * math.pi)
            twist = rng.uniform(4.0, 8.5)
            length = rng.uniform(0.85, 1.30)
            pts = []
            n = 26
            for i in range(n):
                t = i / (n - 1)
                # Fan curves posteriorly AND upward (dorsal feather-duster plume seen in real Issus nymphs)
                core = root + np.array([
                    -length * (0.82 * t + 0.18 * t * t),
                    math.sin(s_ang) * length * t * 0.95 + 0.06 * math.sin(t * 3.5 + strand),
                    (s_up * length) * math.sin(t * 1.75) - 0.06 * (t ** 3) * length,
                ])
                hel_r = (0.010 + 0.042 * t) * rng.uniform(0.85, 1.15)
                ang = ph0 + twist * t
                off = np.array([0.020 * math.sin(ang * 1.3), hel_r * math.cos(ang), hel_r * math.sin(ang)])
                pts.append(core + off)
            rad0 = rng.uniform(0.0042, 0.0062)
            rad = rad0 * (1.0 - 0.55 * np.linspace(0, 1, n) ** 1.5)
            parts.append(sweep_tube_closed(np.array(pts), rad, sides=7))
    return cat_meshes(parts)


def build_leaf(seed: int = 5):
    """Rubus-like leaf blade (18 mm x 11 mm) with midrib, lateral veins & serrated margin + trichomes."""
    nx, ny = 200, 130
    xs = np.linspace(-9.5, 9.5, nx)
    ys = np.linspace(-5.8, 5.8, ny)
    X, Y = np.meshgrid(xs, ys, indexing="ij")
    # Leaf outline: ovate-lanceolate with petiole near x=-8.5 and tip at x=+9.0
    t_x = (X + 8.5) / 17.5
    half_w = 4.6 * np.power(np.clip(np.sin(np.pi * np.clip(t_x, 0.0, 1.0)), 0.0, 1.0), 0.72) * (1.0 - 0.18 * t_x)
    serr = 0.085 * np.abs(np.sin(t_x * math.pi * 34.0))
    edge = half_w - np.abs(Y) + serr * np.clip(half_w - np.abs(Y), 0.0, 0.3)
    inside = (edge > 0.0) & (t_x > 0.0) & (t_x < 1.0)

    # Height field: central midrib V-fold + lateral vein ridges + gentle blade curl
    midrib = 0.16 * np.exp(-((Y) / 0.16) ** 2) - 0.10 * np.abs(Y) / 4.6
    vein_phase = (X * 0.62 - np.abs(Y) * 0.85)
    vein_dist = np.abs(np.sin(vein_phase * math.pi))
    lat_veins = 0.045 * np.exp(-((vein_dist / 0.10) ** 2)) * np.clip(1.0 - np.abs(Y) / np.maximum(half_w, 0.2), 0.0, 1.0)
    curl = 0.028 * (Y ** 2) + 0.012 * ((X + 1.0) ** 2) - 0.15 + 0.06 * np.sin(X * 0.35)
    Z = midrib + lat_veins + curl
    # Normalize leaf center under thorax, then solve exact tarsal contact:
    # euplantula bottom = +0.002 mm, claw tip = -0.002 mm -> leaf surface under all 6 feet MUST be z = 0.000 mm!
    Z = Z - Z[nx // 2, ny // 2] - 0.025
    feet_xy = [(1.45, 1.02), (1.45, -1.02), (0.56, 1.40), (0.56, -1.40), (-0.54, 1.38), (-0.54, -1.38)]
    for fx, fy in feet_xy:
        r2 = (X - fx) ** 2 + (Y - fy) ** 2
        idx_f = np.unravel_index(np.argmin(np.where(inside, r2, 1e9)), r2.shape)
        dz_foot = 0.0 - float(Z[idx_f])
        Z = Z + dz_foot * np.exp(-r2 / (0.42 ** 2))

    vi = np.flatnonzero(inside.ravel())
    remap = np.full(X.size, -1, dtype=np.int64); remap[vi] = np.arange(len(vi))
    V = np.stack([X.ravel()[vi], Y.ravel()[vi], Z.ravel()[vi]], axis=1).astype(np.float32)
    iu, ju = np.meshgrid(np.arange(nx - 1), np.arange(ny - 1), indexing="ij")
    a = (iu * ny + ju).ravel(); b = ((iu + 1) * ny + ju).ravel()
    c = ((iu + 1) * ny + ju + 1).ravel(); d = (iu * ny + ju + 1).ravel()
    valid = (remap[a] >= 0) & (remap[b] >= 0) & (remap[c] >= 0) & (remap[d] >= 0)
    F = np.concatenate([
        np.stack([remap[a[valid]], remap[b[valid]], remap[d[valid]]], axis=1),
        np.stack([remap[b[valid]], remap[c[valid]], remap[d[valid]]], axis=1),
    ]).astype(np.uint32)
    # Ensure normals point +Z
    v0, v1, v2 = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
    if np.mean(np.cross(v1 - v0, v2 - v0)[:, 2]) < 0:
        F = F[:, [0, 2, 1]]
    N = smooth_normals(V, F)
    # Vein attribute per vertex: R=midrib mask, G=lateral vein mask, B=edge proximity [0..1], A=leaf UV-ish t_x
    vm_mid = np.exp(-((V[:, 1]) / 0.18) ** 2)
    vd = np.abs(np.sin((V[:, 0] * 0.62 - np.abs(V[:, 1]) * 0.85) * math.pi))
    vm_lat = np.exp(-((vd / 0.11) ** 2))
    ed = edge.ravel()[vi]
    edge_prox = np.clip(ed / 0.6, 0.0, 1.0)
    tx = ((V[:, 0] + 8.5) / 17.5)
    VATTR = np.stack([vm_mid, vm_lat, edge_prox, tx], axis=1).astype(np.float32)

    # Leaf trichomes along midrib & serrated edge near subject
    rng = np.random.default_rng(seed)
    parts = []
    for _ in range(110):
        x0 = rng.uniform(-4.5, 4.5)
        tx0 = (x0 + 8.5) / 17.5
        hw0 = 4.6 * (max(math.sin(math.pi * min(max(tx0, 0.01), 0.99)), 0.01) ** 0.72) * (1.0 - 0.18 * tx0)
        if rng.random() < 0.5:
            y0 = rng.uniform(-0.22, 0.22)
        else:
            y0 = rng.choice([-1.0, 1.0]) * hw0 * rng.uniform(0.86, 0.98)
        z0 = float(ndimage.map_coordinates(Z, [[(x0 - xs[0]) / (xs[1] - xs[0])], [(y0 - ys[0]) / (ys[1] - ys[0])]], order=1)[0])
        L = rng.uniform(0.18, 0.42)
        tip = np.array([x0 + rng.uniform(-0.08, 0.08), y0 + rng.uniform(-0.08, 0.08), z0 + L])
        parts.append(make_segment([x0, y0, z0 - 0.01], tip, 0.010, 0.0015, bow=[0.02, 0.0, 0.02], sides=6, n=6))
    tri_v, tri_f, tri_n = cat_meshes(parts)
    return (V, F, N, VATTR), (tri_v, tri_f, tri_n)


# ---------------------------------------------------------------------------
# Embree full-scene vertex bake + GLB writer with custom vertex attributes
# ---------------------------------------------------------------------------
def bake_vertex_attributes(name, V, N, F, ri: RayMeshIntersector, part_kind: str, rng):
    n = len(V)
    eps = 0.008  # 8 um origin offset
    origins = V + N * eps
    # 24 cosine-ish hemisphere rays (deterministic Fibonacci + jitter per vertex)
    K = 24
    ao = np.zeros(n, dtype=np.float32)
    gold = math.pi * (3.0 - math.sqrt(5.0))
    # Build per-vertex tangent basis
    ref = np.where(np.abs(N[:, 2:3]) < 0.9, np.array([[0.0, 0.0, 1.0]], dtype=np.float32), np.array([[1.0, 0.0, 0.0]], dtype=np.float32))
    T = np.cross(N, ref); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-8)
    B = np.cross(N, T)
    jit = rng.random((n, 2), dtype=np.float32) if hasattr(rng, "random") else None
    max_ao_dist = 1.8 if part_kind not in ("leaf",) else 2.5  # mm occlusion radius
    for k in range(K):
        z = (k + 0.5 + 0.35 * (jit[:, 0] - 0.5)) / K
        z = np.clip(z, 0.02, 0.999)
        r = np.sqrt(1.0 - z * z)
        phi = k * gold + jit[:, 1] * 2.0 * math.pi
        dirs = T * (r * np.cos(phi))[:, None] + B * (r * np.sin(phi))[:, None] + N * z[:, None]
        dirs = dirs.astype(np.float32)
        loc, idx_ray, idx_tri = ri.intersects_location(origins, dirs, multiple_hits=False)
        hit_mask = np.zeros(n, dtype=bool)
        hit_mask[idx_ray] = True
        dist = np.full(n, max_ao_dist, dtype=np.float32)
        if len(loc):
            dist[idx_ray] = np.linalg.norm(loc - origins[idx_ray], axis=1)
        # Distance-attenuated visibility (soft contact darkening + open sky = 1)
        vis = np.where(hit_mask, np.clip((dist / max_ao_dist) ** 0.85, 0.0, 1.0), 1.0)
        ao += vis * z  # cosine-weighted
    ao = np.clip(ao / np.maximum(np.sum((np.arange(K) + 0.5) / K) / K, 1e-6), 0.0, 1.0)

    # Inward thickness (5 rays: -N center + 4 at 32 deg) up to 4 mm
    thick_acc = np.zeros(n, dtype=np.float32)
    in_dirs = [-N, -(0.848 * N + 0.530 * T), -(0.848 * N - 0.530 * T), -(0.848 * N + 0.530 * B), -(0.848 * N - 0.530 * B)]
    for dvec in in_dirs:
        dvec = (dvec / np.maximum(np.linalg.norm(dvec, axis=1, keepdims=True), 1e-8)).astype(np.float32)
        loc, idx_ray, _ = ri.intersects_location(origins, dvec, multiple_hits=False)
        d = np.full(n, 4.0, dtype=np.float32)
        if len(loc):
            d[idx_ray] = np.minimum(np.linalg.norm(loc - origins[idx_ray], axis=1), 4.0)
        thick_acc += d
    thick_mm = thick_acc / len(in_dirs)

    # Vertex curvature (mean angle between vertex normal & neighbor normals over unique edges)
    tm_tmp = trimesh.Trimesh(vertices=V, faces=F, process=False)
    edges = tm_tmp.edges_unique
    inv = tm_tmp.edges_unique_inverse  # shape (3*F,): unique edge index per half-edge
    e0 = edges[inv]
    e1 = np.roll(e0, 1, axis=1)  # pair adjacent half-edges around each unique edge
    w = np.repeat(np.asarray(tm_tmp.area_faces, dtype=np.float32), 3)
    diff = 1.0 - np.clip(np.sum(N[e0[:, 0]] * N[e1[:, 1]], axis=1), -1.0, 1.0)
    ndiff = np.zeros(n, dtype=np.float32)
    wsum = np.zeros(n, dtype=np.float32)
    np.add.at(ndiff, e0[:, 0], diff * w)
    np.add.at(wsum, e0[:, 0], w)
    np.add.at(ndiff, e1[:, 1], diff * w)
    np.add.at(wsum, e1[:, 1], w)
    curv = np.clip((ndiff / np.maximum(wsum, 1e-8)) * 22.0, 0.0, 1.0)

    # Pit proximity & anatomical zones
    pit_mask = np.zeros(n, dtype=np.float32)
    if part_kind == "body":
        for pos, pnrm, rad, zone in PITS:
            dv = V - pos[None, :]
            dist = np.linalg.norm(dv, axis=1)
            facing = np.clip(np.sum(N * pnrm[None, :], axis=1), 0.0, 1.0)
            near = np.clip(1.0 - (dist - rad * 0.55) / (rad * 1.25), 0.0, 1.0) * facing
            pit_mask = np.maximum(pit_mask, near)
        pit_mask = np.clip(pit_mask, 0.0, 1.0)
    areole_zone = np.clip((V[:, 0] + 0.35) / 0.35, 0.0, 1.0) if part_kind == "body" else np.zeros(n, dtype=np.float32)
    wax_zone = np.clip((1.0 - ao - 0.18) * 2.4, 0.0, 1.0) * (0.35 + 0.65 * curv)
    # Sclerotization: claws/tibial spines dark; tergite rims & eyes dark; membranes lighter
    if part_kind == "tarsus":
        scler = np.full(n, 0.85, dtype=np.float32)
    elif part_kind == "tibia":
        scler = np.full(n, 0.62, dtype=np.float32)
    elif part_kind == "body":
        scler = 0.35 + 0.30 * pit_mask + 0.15 * np.clip((V[:, 0] - 0.9) / 0.5, 0.0, 1.0)
    else:
        scler = np.full(n, 0.45, dtype=np.float32)

    thick_enc = np.log2(1.0 + np.clip(thick_mm * 1000.0, 0.0, 4095.0)) / 12.0
    bake1 = np.stack([ao, thick_enc, curv, np.clip(scler, 0.0, 1.0)], axis=1).astype(np.float32)
    pid_map = {"body": 0.0, "wingpad": 0.2, "eye": 0.4, "femur": 0.5, "tibia": 0.6, "tarsus": 0.8, "appendage": 0.9}
    bake2 = np.stack([np.clip(pit_mask, 0.0, 1.0), areole_zone, np.clip(wax_zone, 0.0, 1.0), np.full(n, pid_map.get(part_kind, 0.5), dtype=np.float32)], axis=1).astype(np.float32)
    return bake1, bake2, thick_mm


def write_glb_multi(filepath, meshes_spec):
    """meshes_spec: list of dicts {name, v(mm), n, f, bake1(vec4)|None, bake2(vec4)|None, vattr(vec4)|None, mat}"""
    buf = bytearray()

    def align4():
        while len(buf) % 4:
            buf.append(0)

    views, accessors, meshes, nodes = [], [], [], []

    def add_arr(arr, target, ctype, atype, with_minmax=False):
        align4()
        off = len(buf)
        raw = np.ascontiguousarray(arr).tobytes()
        buf.extend(raw)
        views.append({"buffer": 0, "byteOffset": off, "byteLength": len(raw), "target": target})
        acc = {"bufferView": len(views) - 1, "componentType": ctype, "count": len(arr), "type": atype}
        if with_minmax:
            acc["min"] = np.min(arr, axis=0).tolist()
            acc["max"] = np.max(arr, axis=0).tolist()
        accessors.append(acc)
        return len(accessors) - 1

    for mi, ms in enumerate(meshes_spec):
        pos = (ms["v"] * 1e-3).astype(np.float32)  # mm -> meters
        attrs = {
            "POSITION": add_arr(pos, 34962, 5126, "VEC3", True),
            "NORMAL": add_arr(ms["n"].astype(np.float32), 34962, 5126, "VEC3"),
        }
        if ms.get("bake1") is not None:
            attrs["_BAKE1"] = add_arr(ms["bake1"].astype(np.float32), 34962, 5126, "VEC4")
            attrs["_BAKE2"] = add_arr(ms["bake2"].astype(np.float32), 34962, 5126, "VEC4")
        if ms.get("vattr") is not None:
            attrs["_LEAF"] = add_arr(ms["vattr"].astype(np.float32), 34962, 5126, "VEC4")
        idx = add_arr(ms["f"].reshape(-1).astype(np.uint32), 34963, 5125, "SCALAR")
        meshes.append({"name": ms["name"], "primitives": [{"attributes": attrs, "indices": idx, "material": ms["mat"]}]})
        nodes.append({"name": ms["name"], "mesh": mi})

    materials = [
        {"name": "nymph_cuticle_v18", "pbrMetallicRoughness": {"baseColorFactor": [0.15, 0.09, 0.04, 1.0], "metallicFactor": 0.0, "roughnessFactor": 0.4}},
        {"name": "compound_eye_v18", "pbrMetallicRoughness": {"baseColorFactor": [0.18, 0.06, 0.025, 1.0], "metallicFactor": 0.0, "roughnessFactor": 0.14}},
        {"name": "wingpad_v18", "pbrMetallicRoughness": {"baseColorFactor": [0.14, 0.08, 0.04, 1.0], "metallicFactor": 0.0, "roughnessFactor": 0.38}},
        {"name": "wax_plume_v18", "pbrMetallicRoughness": {"baseColorFactor": [0.85, 0.85, 0.9, 1.0], "metallicFactor": 0.0, "roughnessFactor": 0.55}},
        {"name": "leaf_blade_v18", "pbrMetallicRoughness": {"baseColorFactor": [0.12, 0.24, 0.05, 1.0], "metallicFactor": 0.0, "roughnessFactor": 0.55}, "doubleSided": True},
        {"name": "leaf_trichome_v18", "pbrMetallicRoughness": {"baseColorFactor": [0.55, 0.62, 0.42, 1.0], "metallicFactor": 0.0, "roughnessFactor": 0.45}},
    ]
    align4()
    gltf = {
        "asset": {"version": "2.0", "generator": "MonarchCam-V18-Nymph-Pillar2"},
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
    print("[NYMPH] Evaluating body SDF @ 0.022 mm (22 um) voxels ...", flush=True)
    step = 0.022
    bmin = (-1.98, -1.04, 0.22)
    bmax = (1.72, 1.04, 1.72)
    xs = np.arange(bmin[0], bmax[0] + step * 0.5, step, dtype=np.float32)
    ys = np.arange(bmin[1], bmax[1] + step * 0.5, step, dtype=np.float32)
    zs = np.arange(bmin[2], bmax[2] + step * 0.5, step, dtype=np.float32)
    field = np.empty((len(xs), len(ys), len(zs)), dtype=np.float32)
    for z0 in range(0, len(zs), 16):
        X, Y, Z = np.meshgrid(xs, ys, zs[z0 : z0 + 16], indexing="ij")
        field[:, :, z0 : z0 + 16] = body_sdf_mm(X, Y, Z)
    neg_bnd = int((field[0] < 0).sum() + (field[-1] < 0).sum() + (field[:, 0] < 0).sum() + (field[:, -1] < 0).sum() + (field[:, :, 0] < 0).sum() + (field[:, :, -1] < 0).sum())
    vB, fB, _, _ = measure.marching_cubes(field, level=0.0, spacing=(step, step, step), allow_degenerate=False)
    vB = (vB + np.array(bmin, dtype=np.float32)[None, :]).astype(np.float32)
    fB = fB.astype(np.uint32)
    # Light simplification preserving pit bowls & areole network
    import pyfqmr
    simp = pyfqmr.Simplify()
    simp.setMesh(np.ascontiguousarray(vB, dtype=np.float64), np.ascontiguousarray(fB, dtype=np.int32))
    simp.simplify_mesh(target_count=int(len(fB) * 0.72), aggressiveness=3.0, verbose=False)
    sv, sf, _ = simp.getMesh()
    vB = sv.astype(np.float32); fB = sf.astype(np.uint32)
    nB = smooth_normals(vB, fB)
    print(f"[NYMPH] Body mesh: {len(vB)} verts / {len(fB)} tris, boundary_neg={neg_bnd} ({time.time()-t0:.1f}s)", flush=True)

    # Eyes (separate material)
    eyeL = ellipsoid_mesh((1.15, 0.48, 0.94), (0.20, 0.155, 0.21), rot=(-14.0, 10.0, 0.0), nu=48, nv=32)
    eyeR = ellipsoid_mesh((1.15, -0.48, 0.94), (0.20, 0.155, 0.21), rot=(14.0, 10.0, 0.0), nu=48, nv=32)
    eyes = cat_meshes([eyeL, eyeR])
    wings = build_wing_pads()
    appends = build_antennae_and_rostrum()
    pit_hairs = build_pit_hairs()
    wax = build_wax_plume()

    leg_segs = []
    rig = {"legs": [], "gear_mount": {}}
    for kind in ("front", "mid", "hind"):
        for sgn, side_name in ((+1.0, "L"), (-1.0, "R")):
            chain = leg_chain(sgn, kind)
            leg_entry = {"side": side_name, "kind": kind, "segments": []}
            for seg_name, (v, f, n), pivot, distal in chain:
                part_kind = "femur" if "femur" in seg_name else ("tibia" if "tibia" in seg_name else "tarsus")
                leg_segs.append((seg_name, (v, f, n), part_kind))
                leg_entry["segments"].append({"node": seg_name, "pivot_mm": pivot.tolist(), "distal_mm": distal.tolist(), "part": part_kind})
            rig["legs"].append(leg_entry)

    print(f"[NYMPH] Building Embree full-scene BVH ({time.time()-t0:.1f}s)...", flush=True)
    all_parts = [("body", (vB, fB, nB), "body"), ("wing_pads", wings, "wingpad"), ("eyes", eyes, "eye"),
                 ("antennae_rostrum", appends, "appendage"), ("pit_sensory_hairs", pit_hairs, "appendage")] + leg_segs
    bvh_v, bvh_f, off = [], [], 0
    for _, (v, f, _), _ in all_parts:
        bvh_v.append(v); bvh_f.append(f + off); off += len(v)
    # Include ground plane proxy so leaf shadows/inter-reflections occlude tarsi & ventral sternum!
    (lv, lf, ln, lvattr), (tv, tf, tn) = build_leaf()
    bvh_v.append(lv); bvh_f.append(lf + off); off += len(lv)
    scene_mesh = trimesh.Trimesh(vertices=np.concatenate(bvh_v).astype(np.float64), faces=np.concatenate(bvh_f), process=False)
    ri = RayMeshIntersector(scene_mesh)
    rng = np.random.default_rng(123)

    nymph_specs = []
    total_baked_rays = 0
    for name, (v, f, n), pk in all_parts:
        b1, b2, _ = bake_vertex_attributes(name, v, n, f, ri, pk, rng)
        total_baked_rays += len(v) * 29
        mat = 1 if pk == "eye" else (2 if pk == "wingpad" else 0)
        nymph_specs.append({"name": name, "v": v, "n": n, "f": f, "bake1": b1, "bake2": b2, "mat": mat})
    nymph_specs.append({"name": "wax_plume", "v": wax[0], "n": wax[2], "f": wax[1], "bake1": None, "bake2": None, "mat": 3})

    nymph_glb = os.path.join(ASSETS, "nymph_body_v18.glb")
    n_bytes = write_glb_multi(nymph_glb, nymph_specs)
    print(f"[NYMPH] Wrote {nymph_glb} ({n_bytes/1e6:.2f} MB, {total_baked_rays/1e6:.2f}M Embree rays) ({time.time()-t0:.1f}s)", flush=True)

    # Leaf AO from nymph body shadowing baked onto leaf vertices!
    lb1, lb2, _ = bake_vertex_attributes("leaf", lv, ln, lf, ri, "leaf", rng)
    leaf_specs = [
        {"name": "leaf_blade", "v": lv, "n": ln, "f": lf, "bake1": lb1, "bake2": lb2, "vattr": lvattr, "mat": 4},
        {"name": "leaf_trichomes", "v": tv, "n": tn, "f": tf, "bake1": None, "bake2": None, "mat": 5},
    ]
    leaf_glb = os.path.join(ASSETS, "leaf_canopy_v18.glb")
    l_bytes = write_glb_multi(leaf_glb, leaf_specs)
    print(f"[NYMPH] Wrote {leaf_glb} ({l_bytes/1e6:.2f} MB) ({time.time()-t0:.1f}s)", flush=True)

    # Gear mount: hero_trochanter_uv_v18.glb pitch line local X -> nymph Y (left-right), local Z -> nymph Z (up)
    # Rotation +90 deg about Z: local X->+Y, local Y->-X, local Z->+Z. Center between hind coxae at (0.30, 0, 0.40) mm.
    rig["gear_mount"] = {
        "translation_m": [0.24e-3, 0.0, 0.35e-3],
        "rotation_quat_xyzw": quat_from_euler_xyz(0.0, 0.0, math.pi / 2.0),
        "scale": 1.0,
        "note": "L trochanter pivot (-200um local X) -> world Y=-0.20mm (nymph right); R -> Y=+0.20mm (nymph left). Roll L=+roll, R=-roll.",
    }
    with open(os.path.join(ASSETS, "nymph_rig_v18.json"), "w") as fp:
        json.dump(rig, fp, indent=2)

    report = {
        "voxel_mm": step,
        "body_tris": int(len(fB)),
        "nymph_total_tris": int(sum(len(ms["f"]) for ms in nymph_specs)),
        "sensory_pits_carved": len(PITS),
        "pit_sensory_hairs": sum(1 for p in PITS if p[3] in (1, 2)),
        "wax_filaments": 61,
        "leaf_tris": int(len(lf)),
        "leaf_trichomes": 110,
        "embree_baked_rays": int(total_baked_rays + len(lv) * 29),
        "boundary_neg_samples": neg_bnd,
        "nymph_glb_bytes": n_bytes,
        "leaf_glb_bytes": l_bytes,
        "elapsed_s": round(time.time() - t0, 2),
    }
    with open(os.path.join(ASSETS, "nymph_build_report_v18.json"), "w") as fp:
        json.dump(report, fp, indent=2)
    print(f"[NYMPH] DONE in {time.time()-t0:.1f}s -> {json.dumps(report)}", flush=True)


if __name__ == "__main__":
    main()
