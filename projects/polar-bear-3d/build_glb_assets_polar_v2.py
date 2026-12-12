#!/usr/bin/env python3
"""
MONARCH CAM — CREATURE V3 (benchmark pass): smooth anatomy, NO rib noise, bigger smin,
better proportions. Node names + translations IDENTICAL to v1 (world/anim contract!).
Rebuilds: polar_bear_champion.glb + dire_wolf_challenger.glb (ice_age_ridge.glb stays).
"""
import os
import sys
import numpy as np

sys.path.insert(0, os.path.join("projects", "extinct-yukon-wolf-pup-v8"))
import build_glb_assets_v8 as kit  # noqa: E402

OUT_DIR = os.path.join("projects", "polar-bear-3d", "assets_glb")
os.makedirs(OUT_DIR, exist_ok=True)

sdf_ellipsoid = kit.sdf_ellipsoid
sdf_capsule = kit.sdf_capsule
smin = kit.smin


def build_polar_bear():
    # ---- Torso: massive barrel + shoulder hump — SMOOTH (no rib noise!) ----
    def torso_field(X, Y, Z):
        d = sdf_capsule(X, Y, Z, -0.86, 1.32, 0.0, 0.60, 1.46, 0.0, 0.50, 0.58)
        d = smin(d, sdf_ellipsoid(X, Y, Z, 0.30, 1.88, 0.0, 0.52, 0.36, 0.44), 0.28)   # shoulder hump
        d = smin(d, sdf_ellipsoid(X, Y, Z, -0.56, 1.18, 0.0, 0.52, 0.42, 0.46), 0.26)  # haunches
        d = smin(d, sdf_ellipsoid(X, Y, Z, -0.10, 1.10, 0.0, 0.62, 0.32, 0.42), 0.24)  # belly
        d = smin(d, sdf_capsule(X, Y, Z, 0.54, 1.50, 0.0, 0.94, 1.60, 0.0, 0.42, 0.35), 0.24)  # neck
        return d

    vt, ft, nt, uvt = kit.extract_sdf_mesh(
        [-1.62, 0.58, -0.86], [1.42, 2.42, 0.86], (112, 74, 66), torso_field, smooth_iters=9
    )

    # ---- Head: bigger, longer muzzle, brow ridge, rounder ears ----
    def head_field(X, Y, Z):
        d = sdf_ellipsoid(X, Y, Z, 0.05, 0.02, 0.0, 0.27, 0.235, 0.215)                     # cranium
        d = smin(d, sdf_ellipsoid(X, Y, Z, 0.03, -0.02, 0.0, 0.23, 0.195, 0.235), 0.13)     # cheeks
        d = smin(d, sdf_capsule(X, Y, Z, 0.16, -0.03, 0.0, 0.48, -0.085, 0.0, 0.145, 0.11), 0.11)  # muzzle
        d = smin(d, sdf_ellipsoid(X, Y, Z, 0.34, -0.115, 0.0, 0.12, 0.08, 0.10), 0.08)      # chin
        d = smin(d, sdf_ellipsoid(X, Y, Z, 0.13, 0.115, 0.0, 0.16, 0.075, 0.20), 0.09)      # brow ridge
        d = smin(d, sdf_ellipsoid(X, Y, Z, -0.07, 0.235, 0.155, 0.072, 0.068, 0.042), 0.055)  # ear L
        d = smin(d, sdf_ellipsoid(X, Y, Z, -0.07, 0.235, -0.155, 0.072, 0.068, 0.042), 0.055)  # ear R
        return d

    vh, fh, nh, uvh = kit.extract_sdf_mesh(
        [-0.30, -0.26, -0.28], [0.62, 0.34, 0.28], (112, 74, 66), head_field, smooth_iters=7
    )

    def jaw_field(X, Y, Z):
        d = sdf_capsule(X, Y, Z, -0.02, 0.0, 0.0, 0.34, -0.032, 0.0, 0.085, 0.058)
        return d

    vj, fj, nj, uvj = kit.extract_sdf_mesh(
        [-0.14, -0.115, -0.10], [0.48, 0.055, 0.10], (112, 74, 66), jaw_field, smooth_iters=5
    )

    # ---- Eyes + nose (wet black) ----
    eye_parts = []
    for sz in (-0.152, 0.152):
        ve, fe, _, uve = kit.make_beveled_box(0.056, 0.050, 0.046, bevel=0.020, center=(0.20, 0.062, sz))
        eye_parts.append((ve, fe, uve))
    vn2, fn2, _, uvn2 = kit.make_beveled_box(0.092, 0.068, 0.112, bevel=0.030, center=(0.525, -0.062, 0.0))
    eye_parts.append((vn2, fn2, uvn2))
    v_eye, f_eye, n_eye, uv_eye = kit.combine_meshes(eye_parts)

    # ---- Legs (pivot at shoulder/hip — SMOOTH) ----
    def build_bear_leg(is_hind=False):
        def leg_f(X, Y, Z):
            knee_x = -0.11 if is_hind else 0.03
            ankle_x = -0.17 if is_hind else 0.06
            d = sdf_capsule(X, Y, Z, 0.0, 0.0, 0.0, knee_x, -0.56, 0.0, 0.215 if is_hind else 0.19, 0.16)
            d = smin(d, sdf_capsule(X, Y, Z, knee_x, -0.56, 0.0, ankle_x, -1.08, 0.015, 0.15, 0.13), 0.12)
            d = smin(d, sdf_ellipsoid(X, Y, Z, ankle_x + 0.11, -1.22, 0.015, 0.215, 0.12, 0.17), 0.10)  # big paw
            return d
        return kit.extract_sdf_mesh([-0.44, -1.40, -0.32], [0.44, 0.18, 0.32], (52, 70, 42), leg_f, smooth_iters=7)

    vfl, ffl, nfl, uvfl = build_bear_leg(is_hind=False)
    vhl, fhl, nhl, uvhl = build_bear_leg(is_hind=True)

    t_pts = np.array([[0.0, 0.0, 0.0], [-0.11, -0.04, 0.0], [-0.19, -0.085, 0.010]], dtype=np.float32)
    vtl, ftl, ntl, uvtl = kit.make_tapered_tube(t_pts, np.array([0.068, 0.056, 0.024]), cols=12)

    FUR = [0.90, 0.92, 0.95, 1.0]
    FUR2 = [0.86, 0.88, 0.92, 1.0]
    kit.write_glb(os.path.join(OUT_DIR, "polar_bear_champion.glb"), [
        kit.make_node("BearTorsoSDF", vt, ft, nt, uvt, "PolarFurMat", FUR, metallic=0.02, roughness=0.72, ao_strength=0.34),
        kit.make_node("BearHeadSDF", vh, fh, nh, uvh, "PolarHeadMat", FUR, metallic=0.02, roughness=0.70, ao_strength=0.30, translation=[1.02, 1.62, 0.0]),
        kit.make_node("BearJawSDF", vj, fj, nj, uvj, "PolarJawMat", FUR2, metallic=0.02, roughness=0.70, ao_strength=0.28, translation=[1.32, 1.505, 0.0]),
        kit.make_node("BearEyesNose", v_eye, f_eye, n_eye, uv_eye, "WetBlackMat", [0.055, 0.055, 0.06, 1.0], metallic=0.14, roughness=0.12, ao_strength=0.16, translation=[1.02, 1.62, 0.0]),
        kit.make_node("BearForeLegL", vfl, ffl, nfl, uvfl, "PolarLimbMat", FUR2, metallic=0.02, roughness=0.72, translation=[0.52, 1.34, 0.335]),
        kit.make_node("BearForeLegR", vfl.copy(), ffl.copy(), nfl.copy(), uvfl.copy(), "PolarLimbMatR", FUR2, metallic=0.02, roughness=0.72, translation=[0.52, 1.34, -0.335]),
        kit.make_node("BearHindLegL", vhl, fhl, nhl, uvhl, "PolarHindMat", FUR2, metallic=0.02, roughness=0.72, translation=[-0.60, 1.30, 0.35]),
        kit.make_node("BearHindLegR", vhl.copy(), fhl.copy(), nhl.copy(), uvhl.copy(), "PolarHindMatR", FUR2, metallic=0.02, roughness=0.72, translation=[-0.60, 1.30, -0.35]),
        kit.make_node("BearTail", vtl, ftl, ntl, uvtl, "PolarTailMat", FUR2, metallic=0.02, roughness=0.76, translation=[-1.32, 1.32, 0.0]),
    ])


def build_dire_wolf():
    def torso_field(X, Y, Z):
        d = sdf_capsule(X, Y, Z, -0.54, 0.82, 0.0, 0.36, 0.90, 0.0, 0.235, 0.275)
        d = smin(d, sdf_ellipsoid(X, Y, Z, 0.19, 0.99, 0.0, 0.27, 0.17, 0.205), 0.15)   # shoulders
        d = smin(d, sdf_ellipsoid(X, Y, Z, -0.40, 0.78, 0.0, 0.25, 0.20, 0.21), 0.14)   # haunches
        d = smin(d, sdf_capsule(X, Y, Z, 0.31, 0.93, 0.0, 0.54, 1.05, 0.0, 0.19, 0.155), 0.13)  # neck
        return d

    vt, ft, nt, uvt = kit.extract_sdf_mesh(
        [-0.95, 0.44, -0.40], [0.80, 1.25, 0.40], (92, 58, 50), torso_field, smooth_iters=8
    )

    def head_field(X, Y, Z):
        d = sdf_ellipsoid(X, Y, Z, 0.035, 0.015, 0.0, 0.14, 0.12, 0.11)
        d = smin(d, sdf_capsule(X, Y, Z, 0.09, -0.01, 0.0, 0.32, -0.05, 0.0, 0.08, 0.055), 0.07)
        d = smin(d, sdf_ellipsoid(X, Y, Z, 0.255, -0.07, 0.0, 0.07, 0.048, 0.055), 0.05)
        d = smin(d, sdf_capsule(X, Y, Z, -0.015, 0.10, 0.065, -0.05, 0.195, 0.086, 0.055, 0.017), 0.045)
        d = smin(d, sdf_capsule(X, Y, Z, -0.015, 0.10, -0.065, -0.05, 0.195, -0.086, 0.055, 0.017), 0.045)
        return d

    vh, fh, nh, uvh = kit.extract_sdf_mesh(
        [-0.22, -0.17, -0.17], [0.42, 0.24, 0.17], (92, 58, 50), head_field, smooth_iters=6
    )

    def jaw_field(X, Y, Z):
        return sdf_capsule(X, Y, Z, -0.01, 0.0, 0.0, 0.245, -0.038, 0.0, 0.052, 0.034)

    vj, fj, nj, uvj = kit.extract_sdf_mesh(
        [-0.10, -0.09, -0.07], [0.33, 0.035, 0.07], (92, 58, 50), jaw_field, smooth_iters=4
    )

    eye_parts = []
    for sz in (-0.088, 0.088):
        ve, fe, _, uve = kit.make_beveled_box(0.034, 0.030, 0.028, bevel=0.012, center=(0.115, 0.038, sz))
        eye_parts.append((ve, fe, uve))
    vn2, fn2, _, uvn2 = kit.make_beveled_box(0.052, 0.038, 0.062, bevel=0.018, center=(0.315, -0.048, 0.0))
    eye_parts.append((vn2, fn2, uvn2))
    v_eye, f_eye, n_eye, uv_eye = kit.combine_meshes(eye_parts)

    def build_wolf_leg(is_hind=False):
        def leg_f(X, Y, Z):
            knee_x = -0.06 if is_hind else 0.02
            ankle_x = -0.10 if is_hind else 0.03
            d = sdf_capsule(X, Y, Z, 0.0, 0.0, 0.0, knee_x, -0.34, 0.0, 0.10 if is_hind else 0.085, 0.075)
            d = smin(d, sdf_capsule(X, Y, Z, knee_x, -0.34, 0.0, ankle_x, -0.64, 0.01, 0.068, 0.058), 0.055)
            d = smin(d, sdf_ellipsoid(X, Y, Z, ankle_x + 0.055, -0.71, 0.01, 0.10, 0.055, 0.078), 0.045)
            return d
        return kit.extract_sdf_mesh([-0.22, -0.80, -0.16], [0.22, 0.10, 0.16], (62, 66, 58), leg_f, smooth_iters=5)

    vfl, ffl, nfl, uvfl = build_wolf_leg(is_hind=False)
    vhl, fhl, nhl, uvhl = build_wolf_leg(is_hind=True)

    t_pts = np.array([[0.0, 0.0, 0.0], [-0.16, -0.06, 0.0], [-0.30, -0.16, 0.02], [-0.38, -0.27, 0.035]], dtype=np.float32)
    vtl, ftl, ntl, uvtl = kit.make_tapered_tube(t_pts, np.array([0.075, 0.068, 0.052, 0.020]), cols=10)

    FUR = [0.72, 0.73, 0.75, 1.0]
    FUR2 = [0.66, 0.67, 0.70, 1.0]
    kit.write_glb(os.path.join(OUT_DIR, "dire_wolf_challenger.glb"), [
        kit.make_node("WolfTorsoSDF", vt, ft, nt, uvt, "WolfFurMat", FUR, metallic=0.02, roughness=0.78, ao_strength=0.36),
        kit.make_node("WolfHeadSDF", vh, fh, nh, uvh, "WolfHeadMat", FUR, metallic=0.02, roughness=0.76, ao_strength=0.32, translation=[0.60, 1.02, 0.0]),
        kit.make_node("WolfJawSDF", vj, fj, nj, uvj, "WolfJawMat", FUR2, metallic=0.02, roughness=0.76, ao_strength=0.28, translation=[0.72, 0.965, 0.0]),
        kit.make_node("WolfEyesNose", v_eye, f_eye, n_eye, uv_eye, "WetBlackMatW", [0.05, 0.05, 0.055, 1.0], metallic=0.14, roughness=0.12, ao_strength=0.16, translation=[0.60, 1.02, 0.0]),
        kit.make_node("WolfForeLegL", vfl, ffl, nfl, uvfl, "WolfLimbMat", FUR2, metallic=0.02, roughness=0.78, translation=[0.30, 0.865, 0.135]),
        kit.make_node("WolfForeLegR", vfl.copy(), ffl.copy(), nfl.copy(), uvfl.copy(), "WolfLimbMatR", FUR2, metallic=0.02, roughness=0.78, translation=[0.30, 0.865, -0.135]),
        kit.make_node("WolfHindLegL", vhl, fhl, nhl, uvhl, "WolfHindMat", FUR2, metallic=0.02, roughness=0.78, translation=[-0.42, 0.845, 0.145]),
        kit.make_node("WolfHindLegR", vhl.copy(), fhl.copy(), nhl.copy(), uvhl.copy(), "WolfHindMatR", FUR2, metallic=0.02, roughness=0.78, translation=[-0.42, 0.845, -0.145]),
        kit.make_node("WolfTail", vtl, ftl, ntl, uvtl, "WolfTailMat", FUR2, metallic=0.02, roughness=0.80, translation=[-0.72, 0.82, 0.0]),
    ])


if __name__ == "__main__":
    build_polar_bear()
    build_dire_wolf()
    print("CREATURE V3 GLBs written ->", OUT_DIR)
