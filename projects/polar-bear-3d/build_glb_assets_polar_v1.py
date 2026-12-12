#!/usr/bin/env python3
"""
MONARCH CAM — "Could a Polar Bear Beat Every Ice Age Predator?" (TABAHI NEXT pilot)
Python SDF -> Binary .GLB asset compiler (V6 IMAX toolkit reuse).
Assets:
  1. polar_bear_champion.glb  — Ursus maritimus champion (SDF sculpted, facing +X)
  2. dire_wolf_challenger.glb — Aenocyon dirus challenger (lean, facing +X)
  3. ice_age_ridge.glb        — glacier ridge + ice shards + 3 predator silhouettes
"""
import os
import sys
import math
import numpy as np

sys.path.insert(0, os.path.join("projects", "extinct-yukon-wolf-pup-v8"))
import build_glb_assets_v8 as kit  # noqa: E402  (SDF toolkit: extract_sdf_mesh, sdf_*, make_node, write_glb...)

OUT_DIR = os.path.join("projects", "polar-bear-3d", "assets_glb")
os.makedirs(OUT_DIR, exist_ok=True)

sdf_ellipsoid = kit.sdf_ellipsoid
sdf_capsule = kit.sdf_capsule
smin = kit.smin
smax = kit.smax


# =============================================================================
# ASSET 1: POLAR BEAR CHAMPION (true scale ~2.7m long, 1.5m shoulder height)
# =============================================================================
def build_polar_bear():
    # ---- Torso: massive barrel + signature shoulder hump (fat/muscle store) ----
    def torso_field(X, Y, Z):
        d = sdf_capsule(X, Y, Z, -0.82, 1.30, 0.0, 0.58, 1.42, 0.0, 0.48, 0.56)
        d = smin(d, sdf_ellipsoid(X, Y, Z, 0.28, 1.82, 0.0, 0.50, 0.34, 0.42), 0.15)   # shoulder hump
        d = smin(d, sdf_ellipsoid(X, Y, Z, -0.52, 1.16, 0.0, 0.50, 0.40, 0.44), 0.13)  # haunches
        d = smin(d, sdf_ellipsoid(X, Y, Z, -0.10, 1.12, 0.0, 0.58, 0.30, 0.40), 0.11)  # belly
        d = smin(d, sdf_capsule(X, Y, Z, 0.52, 1.44, 0.0, 0.92, 1.54, 0.0, 0.40, 0.33), 0.11)  # neck
        # fur-lock micro relief
        d += 0.014 * np.sin(X * 19.0 + Y * 13.0) * np.cos(Z * 17.0)
        return d

    vt, ft, nt, uvt = kit.extract_sdf_mesh(
        [-1.55, 0.62, -0.82], [1.35, 2.32, 0.82], (112, 74, 66), torso_field, smooth_iters=5
    )

    # ---- Head (pivot at [1.02, 1.62, 0.0]) ----
    def head_field(X, Y, Z):
        d = sdf_ellipsoid(X, Y, Z, 0.05, 0.02, 0.0, 0.25, 0.225, 0.205)          # cranium
        d = smin(d, sdf_ellipsoid(X, Y, Z, 0.03, -0.02, 0.0, 0.21, 0.185, 0.225), 0.06)  # cheeks
        d = smin(d, sdf_capsule(X, Y, Z, 0.14, -0.03, 0.0, 0.42, -0.075, 0.0, 0.135, 0.10), 0.05)  # muzzle
        d = smin(d, sdf_ellipsoid(X, Y, Z, 0.30, -0.10, 0.0, 0.11, 0.075, 0.095), 0.035)  # chin
        # small rounded polar ears
        d = smin(d, sdf_ellipsoid(X, Y, Z, -0.06, 0.21, 0.135, 0.062, 0.058, 0.036), 0.028)
        d = smin(d, sdf_ellipsoid(X, Y, Z, -0.06, 0.21, -0.135, 0.062, 0.058, 0.036), 0.028)
        d += 0.0032 * np.sin(X * 52.0) * np.cos(Z * 48.0 + Y * 30.0)
        return d

    vh, fh, nh, uvh = kit.extract_sdf_mesh(
        [-0.28, -0.24, -0.26], [0.58, 0.30, 0.26], (86, 60, 56), head_field, smooth_iters=4
    )

    # ---- Lower jaw (pivot [0.30, -0.115, 0]) ----
    def jaw_field(X, Y, Z):
        return sdf_capsule(X, Y, Z, -0.02, 0.0, 0.0, 0.30, -0.028, 0.0, 0.075, 0.052)

    vj, fj, nj, uvj = kit.extract_sdf_mesh(
        [-0.12, -0.10, -0.09], [0.42, 0.05, 0.09], (44, 26, 26), jaw_field, smooth_iters=4
    )

    # ---- Eyes + nose (wet black) ----
    eye_parts = []
    for sz in (-0.148, 0.148):
        ve, fe, _, uve = kit.make_beveled_box(0.052, 0.046, 0.042, bevel=0.018, center=(0.185, 0.055, sz))
        eye_parts.append((ve, fe, uve))
    vn2, fn2, _, uvn2 = kit.make_beveled_box(0.085, 0.062, 0.105, bevel=0.026, center=(0.465, -0.055, 0.0))
    eye_parts.append((vn2, fn2, uvn2))
    v_eye, f_eye, n_eye, uv_eye = kit.combine_meshes(eye_parts)

    # ---- Legs (pivot at shoulder/hip; paw pad at y=-1.26) ----
    def build_bear_leg(is_hind=False):
        def leg_f(X, Y, Z):
            knee_x = -0.10 if is_hind else 0.02
            ankle_x = -0.16 if is_hind else 0.05
            d = sdf_capsule(X, Y, Z, 0.0, 0.0, 0.0, knee_x, -0.52, 0.0, 0.21 if is_hind else 0.185, 0.155)
            d = smin(d, sdf_capsule(X, Y, Z, knee_x, -0.52, 0.0, ankle_x, -1.02, 0.015, 0.145, 0.125), 0.075)
            d = smin(d, sdf_ellipsoid(X, Y, Z, ankle_x + 0.10, -1.17, 0.015, 0.205, 0.115, 0.165), 0.055)  # big paw
            d += 0.004 * np.sin(X * 40.0 + Y * 30.0)
            return d
        return kit.extract_sdf_mesh([-0.42, -1.34, -0.30], [0.42, 0.16, 0.30], (52, 70, 42), leg_f, smooth_iters=4)

    vfl, ffl, nfl, uvfl = build_bear_leg(is_hind=False)
    vhl, fhl, nhl, uvhl = build_bear_leg(is_hind=True)

    # ---- Tiny tail ----
    t_pts = np.array([[0.0, 0.0, 0.0], [-0.10, -0.035, 0.0], [-0.17, -0.075, 0.008]], dtype=np.float32)
    vtl, ftl, ntl, uvtl = kit.make_tapered_tube(t_pts, np.array([0.062, 0.052, 0.022]), cols=12)

    FUR = [0.86, 0.85, 0.80, 1.0]
    FUR2 = [0.82, 0.81, 0.76, 1.0]
    kit.write_glb(os.path.join(OUT_DIR, "polar_bear_champion.glb"), [
        kit.make_node("BearTorsoSDF", vt, ft, nt, uvt, "PolarFurMat", FUR, metallic=0.02, roughness=0.84, ao_strength=0.42),
        kit.make_node("BearHeadSDF", vh, fh, nh, uvh, "PolarHeadMat", FUR, metallic=0.02, roughness=0.82, ao_strength=0.38, translation=[1.02, 1.62, 0.0]),
        kit.make_node("BearJawSDF", vj, fj, nj, uvj, "PolarJawMat", FUR2, metallic=0.02, roughness=0.82, ao_strength=0.34, translation=[1.32, 1.505, 0.0]),
        kit.make_node("BearEyesNose", v_eye, f_eye, n_eye, uv_eye, "WetBlackMat", [0.055, 0.055, 0.06, 1.0], metallic=0.14, roughness=0.12, ao_strength=0.16, translation=[1.02, 1.62, 0.0]),
        kit.make_node("BearForeLegL", vfl, ffl, nfl, uvfl, "PolarLimbMat", FUR2, metallic=0.02, roughness=0.84, translation=[0.52, 1.34, 0.335]),
        kit.make_node("BearForeLegR", vfl.copy(), ffl.copy(), nfl.copy(), uvfl.copy(), "PolarLimbMatR", FUR2, metallic=0.02, roughness=0.84, translation=[0.52, 1.34, -0.335]),
        kit.make_node("BearHindLegL", vhl, fhl, nhl, uvhl, "PolarHindMat", FUR2, metallic=0.02, roughness=0.84, translation=[-0.60, 1.30, 0.35]),
        kit.make_node("BearHindLegR", vhl.copy(), fhl.copy(), nhl.copy(), uvhl.copy(), "PolarHindMatR", FUR2, metallic=0.02, roughness=0.84, translation=[-0.60, 1.30, -0.35]),
        kit.make_node("BearTail", vtl, ftl, ntl, uvtl, "PolarTailMat", FUR2, metallic=0.02, roughness=0.86, translation=[-1.32, 1.32, 0.0]),
    ])


# =============================================================================
# ASSET 2: DIRE WOLF CHALLENGER (~0.95m shoulder, lean pack hunter)
# =============================================================================
def build_dire_wolf():
    def torso_field(X, Y, Z):
        d = sdf_capsule(X, Y, Z, -0.52, 0.80, 0.0, 0.34, 0.88, 0.0, 0.225, 0.265)
        d = smin(d, sdf_ellipsoid(X, Y, Z, 0.18, 0.96, 0.0, 0.26, 0.16, 0.195), 0.075)   # shoulders
        d = smin(d, sdf_ellipsoid(X, Y, Z, -0.38, 0.76, 0.0, 0.24, 0.19, 0.20), 0.065)   # haunches
        d = smin(d, sdf_capsule(X, Y, Z, 0.30, 0.90, 0.0, 0.52, 1.02, 0.0, 0.185, 0.15), 0.055)  # neck
        d += 0.008 * np.sin(X * 34.0 + Y * 26.0) * np.cos(Z * 30.0)
        return d

    vt, ft, nt, uvt = kit.extract_sdf_mesh(
        [-0.92, 0.46, -0.38], [0.78, 1.22, 0.38], (92, 58, 50), torso_field, smooth_iters=4
    )

    def head_field(X, Y, Z):
        d = sdf_ellipsoid(X, Y, Z, 0.035, 0.015, 0.0, 0.135, 0.115, 0.105)                 # cranium
        d = smin(d, sdf_capsule(X, Y, Z, 0.09, -0.01, 0.0, 0.30, -0.045, 0.0, 0.075, 0.052), 0.032)  # long muzzle
        d = smin(d, sdf_ellipsoid(X, Y, Z, 0.245, -0.065, 0.0, 0.065, 0.045, 0.052), 0.02)  # chin
        # tall alert ears
        d = smin(d, sdf_capsule(X, Y, Z, -0.015, 0.095, 0.062, -0.045, 0.185, 0.082, 0.052, 0.016), 0.018)
        d = smin(d, sdf_capsule(X, Y, Z, -0.015, 0.095, -0.062, -0.045, 0.185, -0.082, 0.052, 0.016), 0.018)
        d += 0.0026 * np.sin(X * 62.0) * np.cos(Z * 58.0 + Y * 38.0)
        return d

    vh, fh, nh, uvh = kit.extract_sdf_mesh(
        [-0.14, -0.12, -0.14], [0.38, 0.22, 0.14], (72, 52, 46), head_field, smooth_iters=4
    )

    def jaw_field(X, Y, Z):
        return sdf_capsule(X, Y, Z, 0.0, 0.0, 0.0, 0.22, -0.018, 0.0, 0.042, 0.028)

    vj, fj, nj, uvj = kit.extract_sdf_mesh(
        [-0.05, -0.055, -0.05], [0.30, 0.03, 0.05], (36, 22, 22), jaw_field, smooth_iters=3
    )

    eye_parts = []
    for sz in (-0.082, 0.082):
        ve, fe, _, uve = kit.make_beveled_box(0.032, 0.030, 0.028, bevel=0.011, center=(0.105, 0.038, sz))
        eye_parts.append((ve, fe, uve))
    vn2, fn2, _, uvn2 = kit.make_beveled_box(0.048, 0.038, 0.056, bevel=0.015, center=(0.322, -0.038, 0.0))
    eye_parts.append((vn2, fn2, uvn2))
    v_eye, f_eye, n_eye, uv_eye = kit.combine_meshes(eye_parts)

    def build_wolf_leg(is_hind=False):
        def leg_f(X, Y, Z):
            knee_x = -0.055 if is_hind else 0.012
            ankle_x = -0.085 if is_hind else 0.032
            d = sdf_capsule(X, Y, Z, 0.0, 0.0, 0.0, knee_x, -0.30, 0.0, 0.095, 0.062)
            d = smin(d, sdf_capsule(X, Y, Z, knee_x, -0.30, 0.0, ankle_x, -0.585, 0.008, 0.058, 0.042), 0.032)
            d = smin(d, sdf_ellipsoid(X, Y, Z, ankle_x + 0.048, -0.645, 0.008, 0.105, 0.052, 0.082), 0.026)
            return d
        return kit.extract_sdf_mesh([-0.22, -0.735, -0.16], [0.22, 0.10, 0.16], (42, 60, 34), leg_f, smooth_iters=4)

    vfl, ffl, nfl, uvfl = build_wolf_leg(is_hind=False)
    vhl, fhl, nhl, uvhl = build_wolf_leg(is_hind=True)

    t_pts = np.array([
        [0.0, 0.0, 0.0], [-0.14, -0.06, 0.01], [-0.30, -0.155, 0.03], [-0.42, -0.26, 0.05],
    ], dtype=np.float32)
    vtl, ftl, ntl, uvtl = kit.make_tapered_tube(t_pts, np.array([0.052, 0.062, 0.05, 0.02]), cols=12)

    COAT = [0.38, 0.355, 0.325, 1.0]
    COAT2 = [0.33, 0.31, 0.285, 1.0]
    kit.write_glb(os.path.join(OUT_DIR, "dire_wolf_challenger.glb"), [
        kit.make_node("WolfTorsoSDF", vt, ft, nt, uvt, "DireCoatMat", COAT, metallic=0.03, roughness=0.82, ao_strength=0.42),
        kit.make_node("WolfHeadSDF", vh, fh, nh, uvh, "DireHeadMat", COAT, metallic=0.03, roughness=0.80, ao_strength=0.38, translation=[0.60, 1.02, 0.0]),
        kit.make_node("WolfJawSDF", vj, fj, nj, uvj, "DireJawMat", COAT2, metallic=0.03, roughness=0.80, translation=[0.72, 0.965, 0.0]),
        kit.make_node("WolfEyesNose", v_eye, f_eye, n_eye, uv_eye, "WetBlackMat", [0.055, 0.055, 0.06, 1.0], metallic=0.14, roughness=0.12, ao_strength=0.16, translation=[0.60, 1.02, 0.0]),
        kit.make_node("WolfForeLegL", vfl, ffl, nfl, uvfl, "DireLimbMat", COAT2, metallic=0.03, roughness=0.82, translation=[0.30, 0.865, 0.135]),
        kit.make_node("WolfForeLegR", vfl.copy(), ffl.copy(), nfl.copy(), uvfl.copy(), "DireLimbMatR", COAT2, metallic=0.03, roughness=0.82, translation=[0.30, 0.865, -0.135]),
        kit.make_node("WolfHindLegL", vhl, fhl, nhl, uvhl, "DireHindMat", COAT2, metallic=0.03, roughness=0.82, translation=[-0.42, 0.845, 0.145]),
        kit.make_node("WolfHindLegR", vhl.copy(), fhl.copy(), nhl.copy(), uvhl.copy(), "DireHindMatR", COAT2, metallic=0.03, roughness=0.82, translation=[-0.42, 0.845, -0.145]),
        kit.make_node("WolfTail", vtl, ftl, ntl, uvtl, "DireTailMat", COAT2, metallic=0.03, roughness=0.84, translation=[-0.72, 0.82, 0.0]),
    ])


# =============================================================================
# ASSET 3: ICE AGE RIDGE (glacier ridge + shards + 3 predator silhouettes)
# =============================================================================
def build_ice_age_ridge():
    # Glacier ridge wall
    def ridge_field(X, Y, Z):
        base = smax(-(Z + 6.2 + 1.4 * np.sin(X * 0.24) + 0.8 * np.sin(X * 0.63 + 1.7)), -(Y - (2.6 + 1.15 * np.sin(X * 0.16 + 0.8) + 0.55 * np.sin(X * 0.42 + 2.2))), 0.9)
        base = smin(base, sdf_ellipsoid(X, Y, Z, -9.0, 2.2, -7.2, 6.5, 3.4, 2.6), 1.2)
        base = smin(base, sdf_ellipsoid(X, Y, Z, 8.5, 2.6, -7.6, 7.2, 3.8, 2.8), 1.2)
        base += 0.16 * np.sin(X * 1.35 + Y * 0.9) * np.cos(Z * 1.1)  # rock/ice strata
        return base

    vr, fr, nr, uvr = kit.extract_sdf_mesh(
        [-17.0, -0.4, -11.5], [17.0, 7.6, -3.2], (128, 44, 34), ridge_field, smooth_iters=4
    )

    # Sharp ice shards (hero foreground set dressing)
    sh_parts = []
    for px, pz, rad_p, h_p, rot0 in [(-6.2, -2.2, 0.36, 2.6, 0.3), (7.4, -1.6, 0.42, 3.1, 1.1),
                                     (-3.1, -3.4, 0.26, 1.9, 2.2), (4.3, -3.8, 0.30, 2.2, 0.7),
                                     (-9.6, -0.8, 0.32, 1.7, 1.8), (10.2, -2.9, 0.38, 2.4, 2.8)]:
        hex_rings = np.zeros((5, 6, 3), dtype=np.float32)
        y_vals = [0.0, 0.12, h_p * 0.72, h_p * 0.94, h_p]
        r_vals = [rad_p * 0.55, rad_p, rad_p * 0.82, rad_p * 0.30, 0.006]
        for rr in range(5):
            for cc in range(6):
                th = rot0 + 2.0 * math.pi * (cc / 6.0)
                hex_rings[rr, cc] = [px + math.cos(th) * r_vals[rr], y_vals[rr], pz + math.sin(th) * r_vals[rr] * 0.72]
        vp, fp, _, uvp = kit.loft_rings_mesh(hex_rings, closed_ring=True, cap_ends=True)
        sh_parts.append((vp, fp, uvp))
    v_sh, f_sh, n_sh, uv_sh = kit.combine_meshes(sh_parts)

    # ---- Silhouette 1: SABER-TOOTH CAT (Smilodon) on ridge left ----
    def saber_field(X, Y, Z):
        d = sdf_capsule(X, Y, Z, -0.62, 0.92, 0.0, 0.30, 1.02, 0.0, 0.24, 0.28)
        d = smin(d, sdf_ellipsoid(X, Y, Z, 0.12, 1.22, 0.0, 0.30, 0.24, 0.22), 0.09)   # heavy shoulders
        d = smin(d, sdf_capsule(X, Y, Z, 0.30, 1.05, 0.0, 0.52, 1.28, 0.0, 0.16, 0.13), 0.07)  # neck
        d = smin(d, sdf_ellipsoid(X, Y, Z, 0.62, 1.36, 0.0, 0.17, 0.15, 0.145), 0.05)  # head
        for sx in (-0.42, 0.10):
            for sz in (-0.16, 0.16):
                d = smin(d, sdf_capsule(X, Y, Z, sx, 0.95, sz, sx + 0.03, 0.42, sz, 0.085, 0.06), 0.05)
        return d
    vs, fs, ns, uvs = kit.extract_sdf_mesh([-1.0, 0.28, -0.42], [0.95, 1.62, 0.42], (56, 42, 34), saber_field, smooth_iters=3)
    # saber tusks
    tk_parts = []
    for sz in (-0.075, 0.075):
        pts = np.array([[0.66, 1.26, sz], [0.72, 1.06, sz * 1.12], [0.74, 0.86, sz * 1.2]], dtype=np.float32)
        vt_, ft_, _, uvt_ = kit.make_tapered_tube(pts, np.array([0.030, 0.024, 0.004]), cols=8)
        tk_parts.append((vt_, ft_, uvt_))
    v_tk, f_tk, n_tk, uv_tk = kit.combine_meshes(tk_parts)

    # ---- Silhouette 2: CAVE BEAR (massive hump) center ----
    def cavebear_field(X, Y, Z):
        d = sdf_capsule(X, Y, Z, -0.55, 1.02, 0.0, 0.35, 1.10, 0.0, 0.34, 0.40)
        d = smin(d, sdf_ellipsoid(X, Y, Z, 0.12, 1.55, 0.0, 0.42, 0.36, 0.32), 0.13)  # giant hump
        d = smin(d, sdf_capsule(X, Y, Z, 0.38, 1.18, 0.0, 0.62, 1.30, 0.0, 0.20, 0.17), 0.08)
        d = smin(d, sdf_ellipsoid(X, Y, Z, 0.76, 1.34, 0.0, 0.20, 0.18, 0.18), 0.06)
        for sx in (-0.38, 0.22):
            for sz in (-0.22, 0.22):
                d = smin(d, sdf_capsule(X, Y, Z, sx, 1.05, sz, sx, 0.38, sz, 0.13, 0.10), 0.07)
        return d
    vcb, fcb, ncb, uvcb = kit.extract_sdf_mesh([-1.1, 0.26, -0.55], [1.15, 2.05, 0.55], (60, 46, 36), cavebear_field, smooth_iters=3)

    # ---- Silhouette 3: GIANT SLOTH (Megatherium) ridge right — long claws ----
    def megatherium_field(X, Y, Z):
        d = sdf_capsule(X, Y, Z, -0.52, 1.28, 0.0, 0.28, 1.38, 0.0, 0.32, 0.36)
        d = smin(d, sdf_ellipsoid(X, Y, Z, -0.28, 1.80, 0.0, 0.38, 0.34, 0.30), 0.12)  # back mass
        d = smin(d, sdf_capsule(X, Y, Z, 0.30, 1.42, 0.0, 0.52, 1.72, 0.0, 0.17, 0.14), 0.08)  # thick neck
        d = smin(d, sdf_ellipsoid(X, Y, Z, 0.64, 1.82, 0.0, 0.16, 0.14, 0.13), 0.05)
        for sz in (-0.24, 0.24):  # arms
            d = smin(d, sdf_capsule(X, Y, Z, 0.18, 1.55, sz, 0.42, 0.85, sz * 1.25, 0.11, 0.085), 0.06)
        for sz in (-0.20, 0.20):  # legs
            d = smin(d, sdf_capsule(X, Y, Z, -0.35, 1.30, sz, -0.30, 0.42, sz, 0.15, 0.12), 0.08)
        return d
    vm, fm, nm, uvm = kit.extract_sdf_mesh([-1.05, 0.28, -0.52], [0.95, 2.10, 0.52], (58, 46, 36), megatherium_field, smooth_iters=3)
    cl_parts = []
    for sz in (-0.30, 0.30):
        for k in range(3):
            pts = np.array([
                [0.44, 0.82, sz + (k - 1) * 0.07],
                [0.58, 0.62, sz + (k - 1) * 0.11],
                [0.66, 0.44, sz + (k - 1) * 0.14],
            ], dtype=np.float32)
            vt_, ft_, _, uvt_ = kit.make_tapered_tube(pts, np.array([0.028, 0.020, 0.003]), cols=8)
            cl_parts.append((vt_, ft_, uvt_))
    v_cl, f_cl, n_cl, uv_cl = kit.combine_meshes(cl_parts)

    STONE = [0.135, 0.155, 0.185, 1.0]
    kit.write_glb(os.path.join(OUT_DIR, "ice_age_ridge.glb"), [
        kit.make_node("GlacierRidge", vr, fr, nr, uvr, "GlacierWallMat", [0.52, 0.63, 0.74, 1.0], metallic=0.06, roughness=0.62, ao_strength=0.40),
        kit.make_node("BlueIceShards", v_sh, f_sh, n_sh, uv_sh, "CrystallineIceMat", [0.62, 0.82, 0.95, 1.0], metallic=0.10, roughness=0.16, ao_strength=0.24),
        kit.make_node("SaberCatSilhouette", vs, fs, ns, uvs, "PredatorStoneMat", STONE, metallic=0.05, roughness=0.86, ao_strength=0.34),
        kit.make_node("SaberCatTusks", v_tk, f_tk, n_tk, uv_tk, "PredatorTuskMat", [0.72, 0.68, 0.60, 1.0], metallic=0.04, roughness=0.55, ao_strength=0.22),
        kit.make_node("CaveBearSilhouette", vcb, fcb, ncb, uvcb, "PredatorStoneMat2", STONE, metallic=0.05, roughness=0.86, ao_strength=0.34),
        kit.make_node("MegatheriumSilhouette", vm, fm, nm, uvm, "PredatorStoneMat3", STONE, metallic=0.05, roughness=0.86, ao_strength=0.34),
        kit.make_node("MegatheriumClaws", v_cl, f_cl, n_cl, uv_cl, "PredatorClawMat", [0.55, 0.50, 0.42, 1.0], metallic=0.06, roughness=0.5, ao_strength=0.2),
    ])


if __name__ == "__main__":
    print("=== COMPILING TABAHI NEXT POLAR-BEAR PILOT .GLB ASSETS ===")
    build_polar_bear()
    build_dire_wolf()
    build_ice_age_ridge()
    print("=== ALL 3 .GLB ASSETS COMPILED ===")
