#!/usr/bin/env python3
"""
MONARCH CAM V18 — Offline Embree Cuticle Baker (Pillar 2)

Bakes path-traced ground-truth micro-maps once at build time (zero runtime cost):
  - Proxy-cage xatlas unwrap (24k tris, ~78% utilization) -> barycentric UV transfer to 244k hero mesh.
  - Mikk-style per-vertex TANGENT (w=+-1 handles mirrored right trochanter automatically).
  - 1024^2 Embree ray bakes (chunked, AVX2):
      * Short + mid + far cosine AO (64 rays/texel)
      * Bent normal (object-space, RGB)
      * Interior wall thickness in um (inward -N + 4-cone rays -> log2 encoded)
      * Everhart-Thornley ETD detector visibility (for clean-room SEM shadowing!)
  - 2048^2 seam-free object-space micro-relief -> tangent-space normal map:
      * 1.85 um concentric tooth growth striations
      * 0.45 um epicuticle pebbled granulation + fibril micro-wrinkles
  - Anatomical albedo / melanin / roughness / convex-edge curvature:
      * DARK heavily sclerotized teeth on LIGHTER underlying cuticle (Burrows & Sutton 2013 Fig. 1B)
      * Pale epicuticular wax bloom pooled in concave root fillets & arthrodial folds
      * Wear-polished convex edges vs matte waxy cavities

Outputs in assets_v18/:
  hero_trochanter_uv_v18.glb
  tex_cuticle_albedo_2k.png     (sRGB)
  tex_cuticle_normal_2k.png     (tangent-space linear RGB)
  tex_cuticle_ormt_1k.png       (R=AO, G=Roughness, B=logThickness, A=Melanin)
  tex_cuticle_bentsem_1k.png    (RGB=BentNormal_obj, A=ETD_visibility)
  tex_cuticle_curv_1k.png       (R=signed curvature, G=cavity/wax mask, B=tooth mask, A=1)
  bake_report_v18.json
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
from PIL import Image
from scipy import ndimage
import trimesh
import xatlas
from trimesh.ray.ray_pyembree import RayMeshIntersector

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, "assets_v18")
sys.path.insert(0, HERE)
from build_hero_gear_v18 import PITCH_R, PITCH_RAD, HALF_ARC, R_ROOT, tooth_height_um, vnoise3

UM = 1e-6


def compute_tangents(pos: np.ndarray, uv: np.ndarray, faces: np.ndarray, normals: np.ndarray):
    p0, p1, p2 = pos[faces[:, 0]], pos[faces[:, 1]], pos[faces[:, 2]]
    uv0, uv1, uv2 = uv[faces[:, 0]], uv[faces[:, 1]], uv[faces[:, 2]]
    e1, e2 = p1 - p0, p2 - p0
    du1, dv1 = (uv1 - uv0)[:, 0], (uv1 - uv0)[:, 1]
    du2, dv2 = (uv2 - uv0)[:, 0], (uv2 - uv0)[:, 1]
    det = du1 * dv2 - du2 * dv1
    valid = np.abs(det) > 1e-14
    r = np.where(valid, 1.0 / np.where(valid, det, 1.0), 0.0)
    t_face = ((e1 * dv2[:, None] - e2 * dv1[:, None]) * r[:, None])
    b_face = ((e2 * du1[:, None] - e1 * du2[:, None]) * r[:, None])
    tang = np.zeros_like(pos)
    bitan = np.zeros_like(pos)
    for k in range(3):
        np.add.at(tang, faces[:, k], t_face)
        np.add.at(bitan, faces[:, k], b_face)
    # Fallback for degenerate UV tris: any orthogonal vector
    dot_nt = np.sum(normals * tang, axis=1, keepdims=True)
    t = tang - normals * dot_nt
    tn = np.linalg.norm(t, axis=1, keepdims=True)
    bad = (tn[:, 0] < 1e-14)
    if bad.any():
        ref = np.where(np.abs(normals[bad, 2:3]) < 0.9, np.array([0.0, 0.0, 1.0]), np.array([1.0, 0.0, 0.0]))
        t[bad] = np.cross(normals[bad], ref)
        tn = np.linalg.norm(t, axis=1, keepdims=True)
    t /= np.maximum(tn, 1e-12)
    handed = np.where(np.sum(np.cross(normals, t) * bitan, axis=1) < 0.0, -1.0, 1.0).astype(np.float32)
    t4 = np.concatenate([t.astype(np.float32), handed[:, None]], axis=1)
    return t4


def rasterize_gbuffer(uv: np.ndarray, faces: np.ndarray, attrs: list[np.ndarray], res: int, pad_scale: float = 1.0):
    """Barycentric rasterizer over UV triangles -> list of attribute buffers (H,W,C) + mask (H,W)."""
    H = W = res
    depths = np.full((H, W), -1.0, dtype=np.float32)  # tie-break by larger triangle area (avoid cracks)
    outs = [np.zeros((H, W, a.shape[1]), dtype=np.float32) for a in attrs]
    mask = np.zeros((H, W), dtype=bool)
    pts = uv * (res - 1)
    t_ras = time.time()
    for ti, tri in enumerate(faces):
        if ti % 60000 == 0 and ti > 0:
            print(f"  [RAS {res}] {ti}/{len(faces)} tris cov={mask.mean()*100:.1f}% ({time.time()-t_ras:.1f}s)", flush=True)
        p = pts[tri]
        x0 = max(0, int(math.floor(p[:, 0].min())))
        x1 = min(W - 1, int(math.ceil(p[:, 0].max())))
        y0 = max(0, int(math.floor(p[:, 1].min())))
        y1 = min(H - 1, int(math.ceil(p[:, 1].max())))
        if x1 < x0 or y1 < y0:
            continue
        ax, ay = p[0]; bx, by = p[1]; cx, cy = p[2]
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-9:
            continue
        yy, xx = np.mgrid[y0 : y1 + 1, x0 : x1 + 1]
        w0 = ((by - cy) * (xx - cx) + (cx - bx) * (yy - cy)) / den
        w1 = ((cy - ay) * (xx - cx) + (ax - cx) * (yy - cy)) / den
        w2 = 1.0 - w0 - w1
        inside = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
        if not inside.any():
            continue
        area = abs(den)
        sub_d = depths[y0 : y1 + 1, x0 : x1 + 1]
        win = inside & (area > sub_d)
        if not win.any():
            continue
        sub_d[win] = area
        mask[y0 : y1 + 1, x0 : x1 + 1][win] = True
        bw0 = w0[win]; bw1 = w1[win]; bw2 = w2[win]
        for oi, a in enumerate(attrs):
            a0, a1, a2 = a[tri[0]], a[tri[1]], a[tri[2]]
            interp = bw0[:, None] * a0 + bw1[:, None] * a1 + bw2[:, None] * a2
            outs[oi][y0 : y1 + 1, x0 : x1 + 1][win] = interp
    return outs, mask


def dilate(img: np.ndarray, mask: np.ndarray, iterations: int = 6) -> np.ndarray:
    out = img.copy()
    m = mask.copy()
    structure = ndimage.generate_binary_structure(2, 1)
    for _ in range(iterations):
        grow = ndimage.binary_dilation(m, structure=structure) & (~m)
        if not grow.any():
            break
        for c in range(out.shape[2]):
            ch = out[:, :, c]
            sm = ndimage.uniform_filter(ch * m, size=3, mode="nearest")
            wt = ndimage.uniform_filter(m.astype(np.float32), size=3, mode="nearest")
            ch[grow] = (sm[grow] / np.maximum(wt[grow], 1e-6))
        m |= grow
    return out


def cosine_hemisphere_samples(n: int, rng: np.random.Generator):
    u1 = rng.random((n, 1), dtype=np.float32)
    u2 = rng.random((n, 1), dtype=np.float32)
    r = np.sqrt(u1)
    phi = 2.0 * np.pi * u2
    return np.concatenate([r * np.cos(phi), r * np.sin(phi), np.sqrt(np.maximum(0.0, 1.0 - u1))], axis=1)


def to_local(v: np.ndarray, N: np.ndarray):
    # Build orthonormal basis around N
    ref = np.where(np.abs(N[:, 2:3]) < 0.9, np.array([[0.0, 0.0, 1.0]]), np.array([[1.0, 0.0, 0.0]]))
    T = np.cross(ref, N)
    T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-8)
    B = np.cross(N, T)
    return v[:, 0:1] * T + v[:, 1:2] * B + v[:, 2:3] * N


def fbm3(P: np.ndarray, freq: float, octaves: int = 3) -> np.ndarray:
    """Smooth trigonometric multi-octave noise in um space (deterministic, seam-free)."""
    total = np.zeros(len(P), dtype=np.float32)
    amp = 1.0
    norm = 0.0
    f = freq
    for o in range(octaves):
        ph = 1.7 * o
        n = (
            np.sin(P[:, 0] * f * 1.13 + ph + 0.6 * np.sin(P[:, 1] * f * 0.71))
            * np.sin(P[:, 1] * f * 0.97 - ph + 0.6 * np.sin(P[:, 2] * f * 1.31))
            * np.cos(P[:, 2] * f * 1.07 + 0.5 * np.sin(P[:, 0] * f * 0.83))
        )
        total += amp * n
        norm += amp
        amp *= 0.5
        f *= 2.07
    return total / norm


def height_field_um(P_um: np.ndarray):
    """Anatomical micro-relief height in um + masks at 3D object positions (um)."""
    X, Y, Z = P_um[:, 0], P_um[:, 1], P_um[:, 2]
    r = np.hypot(X, Y)
    th = np.arctan2(Y, X)
    k_idx = np.clip(np.round(th / PITCH_RAD + 5.5), 0, 11)
    th_k = (k_idx - 5.5) * PITCH_RAD
    rr = np.maximum(r, 50.0)
    s = (th - th_k) * rr
    H = np.asarray(tooth_height_um(th_k / HALF_ARC), dtype=np.float32)
    h = r - R_ROOT
    u_n = np.clip(h / np.maximum(H, 1.0), 0.0, 1.0)
    s_c = -1.9 * (u_n ** 1.35)
    ds = s - s_c

    tooth_mask = np.clip((h - 0.8) / 2.8, 0.0, 1.0) * np.clip((H + 1.0 - h) / 2.5, 0.0, 1.0) * (np.abs(th) <= HALF_ARC + 0.02)
    # Curved growth lamellae ONLY on tooth flanks (2.6 um pitch, parallel to tip contour — SEM Fig 1D)
    sc = h + 0.45 * np.abs(ds) + 0.18 * np.sin(Z * 0.9 + k_idx)
    lamella = 0.085 * tooth_mask * np.sin(sc * (2.0 * np.pi / 2.6))
    lamella2 = 0.022 * tooth_mask * np.sin(sc * (2.0 * np.pi / 0.72) + 0.7)
    # Isotropic 0.4 um epicuticular pebbling on condyle (SEM Fig 1C upper corners) — NO wood-grain rings!
    pebble = (0.025 + 0.095 * (1.0 - tooth_mask)) * (vnoise3(X, Y, Z, 1.85, 11) + 0.5 * vnoise3(X, Y, Z, 3.7, 23) - 0.75)
    # Branching micro-crazing veins in condyle normal map (complement to SDF veins)
    vein_n = 0.62 * vnoise3(X, Y, Z, 0.052, 5) + 0.38 * vnoise3(X, Y, Z, 0.105, 9)
    vein_env = np.clip((R_ROOT - r) / 5.0, 0.0, 1.0) * np.clip((r - 90.0) / 15.0, 0.0, 1.0)
    pleat = -0.085 * vein_env * np.exp(-(((vein_n - 0.50) / 0.022) ** 2))
    height = lamella + lamella2 + pebble + pleat
    return height.astype(np.float32), tooth_mask.astype(np.float32), h.astype(np.float32), H.astype(np.float32)


def main():
    t0 = time.time()
    glb_in = os.path.join(ASSETS, "hero_trochanter_v18.glb")
    sc = trimesh.load(glb_in, force="scene")
    # Extract local-space geometry for L & R (ignore node transforms; we bake in local pivot space)
    mL = sc.geometry["trochanter_L"].copy()
    mR = sc.geometry["trochanter_R"].copy()
    V = np.asarray(mL.vertices, dtype=np.float32)
    F = np.asarray(mL.faces, dtype=np.uint32)
    N = np.asarray(mL.vertex_normals, dtype=np.float32)
    print(f"[BAKE] Loaded hero L: {len(V)} verts / {len(F)} tris ({time.time()-t0:.1f}s)", flush=True)

    # 1. Proxy-cage xatlas unwrap
    import pyfqmr
    simp = pyfqmr.Simplify()
    simp.setMesh(np.ascontiguousarray(V, dtype=np.float64), np.ascontiguousarray(F, dtype=np.int32))
    simp.simplify_mesh(target_count=24000, aggressiveness=8.0, verbose=False)
    pv, pf, _ = simp.getMesh()
    pf = pf.astype(np.uint32)
    atlas = xatlas.Atlas()
    atlas.add_mesh(np.ascontiguousarray(pv * 1e6, dtype=np.float32), np.ascontiguousarray(pf))
    co = xatlas.ChartOptions(); co.max_iterations = 1; co.normal_deviation_weight = 0.5; co.roundness_weight = 0.01; co.straightness_weight = 0.0
    po = xatlas.PackOptions(); po.resolution = 2048; po.padding = 4; po.bilinear = True; po.rotate_charts = False
    atlas.generate(chart_options=co, pack_options=po)
    vmap, pfi, puv = atlas.get_mesh(0)
    util = float(atlas.utilization)
    # xatlas splits vertices at chart seams: pfi indexes into xv=pv[vmap] & puv (NOT original pf!)
    xv = np.asarray(pv, dtype=np.float32)[vmap]
    pfi = np.asarray(pfi, dtype=np.uint32)
    puv = np.asarray(puv, dtype=np.float32)
    print(f"[BAKE] xatlas proxy ({len(pfi)} tris, {len(puv)} split verts): charts={atlas.chart_count} util={util:.3f} ({time.time()-t0:.1f}s)", flush=True)

    # Transfer proxy UVs PER FACE (all 3 corners of a full-res triangle project onto the SAME proxy chart
    # triangle -> zero cross-atlas seam stretches!).
    xv_um = xv * 1e6  # work in micrometers so barycentric denominators never underflow float32!
    V_full_um = V * 1e6
    proxy_mesh = trimesh.Trimesh(vertices=xv_um, faces=pfi, process=False)
    f_centers = V_full_um[F].mean(axis=1)
    closest, dist, tri_id = trimesh.proximity.closest_point(proxy_mesh, f_centers)
    print(f"[BAKE] puv range=[{puv.min():.4f}, {puv.max():.4f}]", flush=True)
    corner_uv = np.zeros((len(F), 3, 2), dtype=np.float64)
    p_a = xv_um[pfi[tri_id, 0]]; p_b = xv_um[pfi[tri_id, 1]]; p_c = xv_um[pfi[tri_id, 2]]
    uv_a = puv[pfi[tri_id, 0]]; uv_b = puv[pfi[tri_id, 1]]; uv_c = puv[pfi[tri_id, 2]]
    e0 = p_b - p_a; e1 = p_c - p_a
    d00 = np.einsum("ij,ij->i", e0, e0); d01 = np.einsum("ij,ij->i", e0, e1); d11 = np.einsum("ij,ij->i", e1, e1)
    denom = np.where(np.abs(d00 * d11 - d01 * d01) > 1e-8, d00 * d11 - d01 * d01, 1e-8)
    for corner in range(3):
        q = V_full_um[F[:, corner]] - p_a
        d20 = np.einsum("ij,ij->i", q, e0); d21 = np.einsum("ij,ij->i", q, e1)
        w1 = (d11 * d20 - d01 * d21) / denom
        w2 = (d00 * d21 - d01 * d20) / denom
        w0 = 1.0 - w1 - w2
        corner_uv[:, corner] = w0[:, None] * uv_a + w1[:, None] * uv_b + w2[:, None] * uv_c

    # Exact seam vertex split: sort corners by original vertex; start a new vertex whenever chart UV jumps > 0.03
    order = np.argsort(F.ravel(), kind="stable")
    flat_v = F.ravel()[order]
    flat_uv = corner_uv.reshape(-1, 2)[order]
    starts = np.ones(len(flat_v), dtype=bool)
    starts[1:] = (np.diff(flat_v) != 0) | (np.linalg.norm(np.diff(flat_uv, axis=0), axis=1) > 0.03)
    run_id = np.cumsum(starts) - 1
    first_idx = np.nonzero(starts)[0]
    V_src = flat_v[first_idx]
    V = V[V_src].copy()
    N = N[V_src].copy()
    # xatlas python returns normalized [0,1] UVs when atlas.width>0? Normalize if >1.5 (pixel coords)
    scale_uv = np.array([float(atlas.width), float(atlas.height)], dtype=np.float64) if puv.max() > 1.5 else np.ones(2, dtype=np.float64)
    UV = np.clip(flat_uv[first_idx] / scale_uv[None, :], 0.0, 1.0).astype(np.float32)
    F_sorted = np.empty(len(flat_v), dtype=np.uint32)
    F_sorted[order] = run_id.astype(np.uint32)
    F = F_sorted.reshape(-1, 3)
    # Drop degenerate faces if any (same vertex twice)
    good_f = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])
    F = F[good_f]
    # R mesh mirrors the exact same split topology!
    VR0 = np.asarray(mR.vertices, dtype=np.float32)
    NR0 = np.asarray(mR.vertex_normals, dtype=np.float32)
    VR = VR0[V_src].copy()
    NR = NR0[V_src].copy()
    FR = F[:, [0, 2, 1]].copy()
    tri_uv_span = np.ptp(UV[F], axis=1).max(axis=1)
    print(f"[BAKE] Split verts={len(V)} tris={len(F)} | UV span p50={np.median(tri_uv_span):.5f} p99.9={np.percentile(tri_uv_span, 99.9):.5f} max={tri_uv_span.max():.4f}", flush=True)
    TAN_L = compute_tangents(V, UV, F, N)
    TAN_R = compute_tangents(VR, UV, FR, NR)
    print(f"[BAKE] UV transfer max face-center dist={dist.max():.3f} um; tangents computed ({time.time()-t0:.1f}s)", flush=True)

    # 2. Rasterize 1024^2 G-buffer for Embree ray bakes (object-space um)
    RES_BAKE = 1024
    V_um = V * 1e6
    # Signed dihedral curvature per vertex (convex > 0)
    f_cross = np.cross(V_um[F[:, 1]] - V_um[F[:, 0]], V_um[F[:, 2]] - V_um[F[:, 0]])
    fv_area = 0.5 * np.linalg.norm(f_cross, axis=1).astype(np.float32)
    f_cent = V_um[F].mean(axis=1)
    acc_c = np.zeros_like(V_um)
    acc_w = np.zeros(len(V), dtype=np.float32)
    for k in range(3):
        np.add.at(acc_c, F[:, k], f_cent * fv_area[:, None])
        np.add.at(acc_w, F[:, k], fv_area)
    mean_nb = acc_c / np.maximum(acc_w[:, None], 1e-12)
    lap = V_um - mean_nb  # points along +N for convex surfaces
    v_curv = np.sum(lap * N, axis=1) / 4.0  # in um units

    (pos_buf, nrm_buf, curv_buf, tan_buf), mask1k = rasterize_gbuffer(UV, F, [V_um, N, v_curv[:, None], TAN_L], RES_BAKE)
    pos_buf = dilate(pos_buf, mask1k, 6)
    nrm_buf = dilate(nrm_buf, mask1k, 6)
    curv_buf = dilate(curv_buf, mask1k, 6)
    tan_buf = dilate(tan_buf, mask1k, 6)
    del tan_buf
    ys, xs = np.nonzero(mask1k)
    P = pos_buf[ys, xs].astype(np.float32)  # in um
    Nrm = nrm_buf[ys, xs].astype(np.float32)
    Nrm /= np.maximum(np.linalg.norm(Nrm, axis=1, keepdims=True), 1e-8)
    Curv = curv_buf[ys, xs, 0].astype(np.float32)
    del pos_buf, nrm_buf, curv_buf
    n_tex = len(P)
    print(f"[BAKE] 1k G-buffer: {n_tex} texels ({time.time()-t0:.1f}s). Starting Embree rays...", flush=True)

    # Build Embree intersector over BOTH L & R so opposite gear teeth occlude each other physically!
    # World transforms: L at (-200,0,0); R at (+200,0,0) mirrored X & rotated +half_pitch
    hp = 0.5 * PITCH_RAD
    cR, sR = math.cos(hp), math.sin(hp)
    VR_um = VR * 1e6
    VR_world = np.stack([200.0 + VR_um[:, 0] * cR - VR_um[:, 1] * sR, VR_um[:, 0] * sR + VR_um[:, 1] * cR, VR_um[:, 2]], axis=1)
    VL_world = V_um.copy(); VL_world[:, 0] -= 200.0
    both_v = np.concatenate([VL_world, VR_world], axis=0)
    both_f = np.concatenate([F, FR + len(VL_world)], axis=0)
    both_mesh = trimesh.Trimesh(vertices=both_v * 1e-6, faces=both_f, process=False)
    ri = RayMeshIntersector(both_mesh)
    print(f"[BAKE] Dual-trochanter Embree BVH built ({len(both_f)} tris) ({time.time()-t0:.1f}s)", flush=True)

    Pw = P.copy(); Pw[:, 0] -= 200.0  # texel world pos in um
    rng = np.random.default_rng(42)
    N_RAYS_AO = 56
    ao_acc = np.zeros(n_tex, dtype=np.float32)
    bent_acc = np.zeros((n_tex, 3), dtype=np.float32)
    thick_samples = np.zeros((n_tex, 5), dtype=np.float32)

    # Inward thickness rays (1 center + 4 cone at 28 deg)
    cone_dirs = np.array([[0, 0, -1], [0.47, 0, -0.88], [-0.47, 0, -0.88], [0, 0.47, -0.88], [0, -0.47, -0.88]], dtype=np.float32)
    cone_dirs /= np.linalg.norm(cone_dirs, axis=1, keepdims=True)
    CHUNK = 16384
    t_ray = time.time()
    for s0 in range(0, n_tex, CHUNK):
        s1 = min(n_tex, s0 + CHUNK)
        o_world = (Pw[s0:s1] + Nrm[s0:s1] * 0.18) * 1e-6
        # Thickness
        for ci, cd in enumerate(cone_dirs):
            d_world = to_local(np.broadcast_to(cd, (s1 - s0, 3)), Nrm[s0:s1])
            org_in = (Pw[s0:s1] - Nrm[s0:s1] * 0.22) * 1e-6
            loc, idx_ray, _ = ri.intersects_location(org_in, d_world.astype(np.float32), multiple_hits=False)
            dists = np.full(s1 - s0, 140.0, dtype=np.float32)
            if len(idx_ray):
                dd = np.linalg.norm((loc - org_in[idx_ray]) * 1e6, axis=1)
                dists[idx_ray] = dd
            thick_samples[s0:s1, ci] = dists
        # AO + Bent normal (multi-distance: weight short 45um & far 140um)
        dirs_local = cosine_hemisphere_samples(N_RAYS_AO, rng)
        for ri_i in range(N_RAYS_AO):
            d_world = to_local(np.broadcast_to(dirs_local[ri_i], (s1 - s0, 3)), Nrm[s0:s1]).astype(np.float32)
            loc, idx_ray, _ = ri.intersects_location(o_world, d_world, multiple_hits=False)
            occ = np.zeros(s1 - s0, dtype=np.float32)
            if len(idx_ray):
                dd = np.linalg.norm((loc - o_world[idx_ray]) * 1e6, axis=1)
                # Short-range cavity AO (r<=22um) + mid-range (r<=90um)
                occ[idx_ray] = 0.68 * np.exp(-dd / 16.0) + 0.32 * np.exp(-dd / 65.0)
            vis = 1.0 - occ
            ao_acc[s0:s1] += vis
            bent_acc[s0:s1] += d_world * vis[:, None]
    ao_tex = ao_acc / N_RAYS_AO
    bn_len = np.linalg.norm(bent_acc, axis=1, keepdims=True)
    bent_n = np.where(bn_len > 1e-5, bent_acc / np.maximum(bn_len, 1e-5), Nrm)
    thick_um = np.percentile(thick_samples, 35, axis=1).astype(np.float32)  # robust thin-wall estimate
    print(f"[BAKE] AO/Bent/Thickness done in {time.time()-t_ray:.1f}s ({time.time()-t0:.1f}s total)", flush=True)

    # ETD detector visibility (Everhart-Thornley sits upper-right-front in chamber)
    etd_dir = np.array([0.76, 0.28, 0.59], dtype=np.float32)
    etd_dir /= np.linalg.norm(etd_dir)
    etd_vis = np.zeros(n_tex, dtype=np.float32)
    o_etd = (Pw + Nrm * 0.25) * 1e-6
    for s0 in range(0, n_tex, 32768):
        s1 = min(n_tex, s0 + 32768)
        dirs = np.broadcast_to(etd_dir, (s1 - s0, 3)).copy()
        hit = ri.intersects_any(o_etd[s0:s1], dirs)
        etd_vis[s0:s1] = (~hit).astype(np.float32)

    # Anatomical masks at 1k
    _, tooth_m1, h1, H1 = height_field_um(P)
    # Convex edge factor from geometric curvature + tooth tips
    convex1 = np.clip(Curv / 1.6, -1.0, 1.0)
    concave1 = np.clip(-Curv / 1.2, 0.0, 1.0)
    wax_pool1 = np.clip(0.55 * concave1 + 0.45 * np.clip((1.0 - ao_tex - 0.25) * 2.2, 0.0, 1.0), 0.0, 1.0) * (0.4 + 0.6 * (1.0 - tooth_m1))

    # Melanin: teeth heavily sclerotized (0.80 anterior -> 0.62 posterior), cuticle lighter (0.22-0.36)
    ant_t = np.clip((np.arctan2(P[:, 1], P[:, 0]) / HALF_ARC + 1.0) * 0.5, 0.0, 1.0)
    melanin_tooth = 0.60 + 0.22 * ant_t
    melanin_cuticle = 0.22 + 0.14 * (fbm3(P, 0.035, 3) * 0.5 + 0.5)
    melanin1 = np.clip(melanin_tooth * tooth_m1 + melanin_cuticle * (1.0 - tooth_m1) + 0.10 * concave1 - 0.16 * wax_pool1, 0.05, 0.95)

    # Roughness: polished sclerotized flanks 0.25-0.31, convex wear polish -0.05, waxy cavities 0.52-0.64
    rough1 = (0.29 * tooth_m1 + 0.42 * (1.0 - tooth_m1)) - 0.05 * np.clip(convex1, 0.0, 1.0) + 0.20 * wax_pool1 + 0.035 * fbm3(P, 0.09, 2)
    rough1 = np.clip(rough1, 0.18, 0.68)

    thick_enc = np.log2(1.0 + np.clip(thick_um, 0.0, 127.0)) / 7.0
    ormt = np.ones((RES_BAKE, RES_BAKE, 4), dtype=np.float32)
    ormt[ys, xs, 0] = ao_tex
    ormt[ys, xs, 1] = rough1
    ormt[ys, xs, 2] = thick_enc
    ormt[ys, xs, 3] = melanin1
    ormt = dilate(ormt, mask1k, 6)
    Image.fromarray((np.clip(ormt, 0, 1) * 255.0 + 0.5).astype(np.uint8), "RGBA").save(os.path.join(ASSETS, "tex_cuticle_ormt_1k.png"))

    bentsem = np.ones((RES_BAKE, RES_BAKE, 4), dtype=np.float32)
    bentsem[ys, xs, :3] = bent_n * 0.5 + 0.5
    bentsem[ys, xs, 3] = etd_vis
    bentsem = dilate(bentsem, mask1k, 6)
    Image.fromarray((np.clip(bentsem, 0, 1) * 255.0 + 0.5).astype(np.uint8), "RGBA").save(os.path.join(ASSETS, "tex_cuticle_bentsem_1k.png"))

    curv_img = np.ones((RES_BAKE, RES_BAKE, 4), dtype=np.float32)
    curv_img[ys, xs, 0] = convex1 * 0.5 + 0.5
    curv_img[ys, xs, 1] = wax_pool1
    curv_img[ys, xs, 2] = tooth_m1
    curv_img[ys, xs, 3] = np.clip(convex1, 0.0, 1.0)
    curv_img = dilate(curv_img, mask1k, 6)
    Image.fromarray((np.clip(curv_img, 0, 1) * 255.0 + 0.5).astype(np.uint8), "RGBA").save(os.path.join(ASSETS, "tex_cuticle_curv_1k.png"))
    del ormt, bentsem, curv_img, Pw, thick_samples

    # 3. 2048^2 Seam-free object-space Normal + Albedo (rasterize pos/nrm/tan + upsampled 1k masks)
    RES_HI = 2048
    print(f"[BAKE] Rasterizing 2k G-buffer for normal & albedo ({time.time()-t0:.1f}s)...", flush=True)
    (pos2, nrm2, tan2), mask2k = rasterize_gbuffer(UV, F, [V_um, N, TAN_L], RES_HI)
    pos2 = dilate(pos2, mask2k, 5)
    nrm2 = dilate(nrm2, mask2k, 5)
    tan2 = dilate(tan2, mask2k, 5)
    y2, x2 = np.nonzero(mask2k)
    n2 = len(y2)
    nrm_hi = np.zeros((RES_HI, RES_HI, 3), dtype=np.float32)
    nrm_hi[:, :, 2] = 1.0
    alb_hi = np.zeros((RES_HI, RES_HI, 3), dtype=np.float32)
    eps = 0.09  # um finite-difference step

    ormt_np = np.asarray(Image.open(os.path.join(ASSETS, "tex_cuticle_ormt_1k.png")), dtype=np.float32) / 255.0
    curv_np = np.asarray(Image.open(os.path.join(ASSETS, "tex_cuticle_curv_1k.png")), dtype=np.float32) / 255.0
    for c0 in range(0, n2, 65536):
        c1 = min(n2, c0 + 65536)
        yy, xx = y2[c0:c1], x2[c0:c1]
        Pc = pos2[yy, xx]
        Nc = nrm2[yy, xx]; Nc /= np.maximum(np.linalg.norm(Nc, axis=1, keepdims=True), 1e-8)
        Tc = tan2[yy, xx, :3]
        Tc = Tc - Nc * np.sum(Nc * Tc, axis=1, keepdims=True)
        Tc /= np.maximum(np.linalg.norm(Tc, axis=1, keepdims=True), 1e-8)
        Bc = np.cross(Nc, Tc) * tan2[yy, xx, 3:4]
        # Object-space height gradient on tangent plane (2 taps per tangent axis -> 5 evals)
        h0, tm, hh, HH = height_field_um(Pc)
        ht_p, _, _, _ = height_field_um(Pc + Tc * eps)
        ht_m, _, _, _ = height_field_um(Pc - Tc * eps)
        hb_p, _, _, _ = height_field_um(Pc + Bc * eps)
        hb_m, _, _, _ = height_field_um(Pc - Bc * eps)
        dh_dt = (ht_p - ht_m) / (2.0 * eps)
        dh_db = (hb_p - hb_m) / (2.0 * eps)
        n_ts = np.stack([-dh_dt, -dh_db, np.ones_like(dh_dt)], axis=1)
        n_ts /= np.maximum(np.linalg.norm(n_ts, axis=1, keepdims=True), 1e-8)
        nrm_hi[yy, xx] = n_ts * 0.5 + 0.5

        # Anatomical linear albedo: DARK sclerotized teeth vs LIGHTER ivory-umber trochanter cuticle
        uy = np.clip((yy * 0.5).astype(np.int32), 0, RES_BAKE - 1)
        ux = np.clip((xx * 0.5).astype(np.int32), 0, RES_BAKE - 1)
        wax = curv_np[uy, ux, 1]
        mel = ormt_np[uy, ux, 3]
        conv = curv_np[uy, ux, 3]
        mott = fbm3(Pc, 0.045, 3) * 0.5 + 0.5
        # Real Issus nymph palette: mottled ash-taupe / grey-umber cuticle + pale ivory marbling patches
        # + dark chocolate-umber sclerotized teeth (dark-on-light biology!)
        # Ridge-aligned elongated markings: pigment deposits follow circumferential cuticle growth lines!
        rc = np.hypot(Pc[:, 0], Pc[:, 1])
        thc = np.arctan2(Pc[:, 1], Pc[:, 0])
        s_arc = thc * 200.0
        mn = (0.62 * vnoise3(rc * 1.9, s_arc * 0.55, Pc[:, 2] * 0.8, 0.045, 41)
              + 0.38 * vnoise3(rc * 1.6, s_arc * 0.6, Pc[:, 2], 0.15, 47))
        mt = np.clip((mn - 0.555) / 0.075, 0.0, 1.0)
        marble = mt * mt * (3.0 - 2.0 * mt)
        taupe_base = np.stack([
            0.092 + 0.024 * mott,
            0.056 + 0.015 * mott,
            0.024 + 0.007 * mott,
        ], axis=1)
        ivory_patch = np.stack([
            0.285 + 0.035 * mott,
            0.230 + 0.028 * mott,
            0.132 + 0.018 * mott,
        ], axis=1)
        cuticle_base = taupe_base * (1.0 - 0.52 * marble[:, None]) + ivory_patch * (0.52 * marble[:, None])
        # Deep chestnut-espresso sclerotized teeth (~5x darker linear albedo than condyle!)
        tooth_base = np.stack([
            0.034 + 0.008 * mott,
            0.0125 + 0.003 * mott,
            0.0042 + 0.0015 * mott,
        ], axis=1)
        col = cuticle_base * (1.0 - tm[:, None]) + tooth_base * tm[:, None]
        # Wax bloom (localized pale dust in deep concavities only)
        wax_col = np.array([0.36, 0.34, 0.30], dtype=np.float32)
        col = col * (1.0 - 0.28 * wax[:, None]) + wax_col * (0.28 * wax[:, None])
        col *= (1.0 + 0.08 * conv[:, None])
        col = np.clip(col * (1.0 - 0.14 * mel[:, None]), 0.0, 1.0)
        alb_hi[yy, xx] = col

    del pos2, nrm2, tan2
    nrm_hi = dilate(nrm_hi, mask2k, 6)
    alb_hi = dilate(alb_hi, mask2k, 6)
    Image.fromarray((np.clip(nrm_hi, 0, 1) * 255.0 + 0.5).astype(np.uint8), "RGB").save(os.path.join(ASSETS, "tex_cuticle_normal_2k.png"))
    # Linear -> sRGB for albedo PNG
    alb_srgb = np.where(alb_hi <= 0.0031308, alb_hi * 12.92, 1.055 * np.power(np.maximum(alb_hi, 0.0), 1.0 / 2.4) - 0.055)
    Image.fromarray((np.clip(alb_srgb, 0, 1) * 255.0 + 0.5).astype(np.uint8), "RGB").save(os.path.join(ASSETS, "tex_cuticle_albedo_2k.png"))
    del nrm_hi, alb_hi, alb_srgb

    # 4. Write GLB with TEXCOORD_0 + TANGENT for all 4 meshes (L, R, setae_L, setae_R)
    split_geo = {"trochanter_L": (V, N, F, UV, TAN_L), "trochanter_R": (VR, NR, FR, UV, TAN_R)}
    write_glb_with_uv(os.path.join(ASSETS, "hero_trochanter_uv_v18.glb"), sc, split_geo)

    report = {
        "atlas_utilization": round(util, 4),
        "atlas_charts": int(atlas.chart_count),
        "proxy_tris": int(len(pf)),
        "hero_tris_per_side": int(len(F)),
        "uv_transfer_max_err_um": round(float(dist.max()), 4),
        "ao_rays_per_texel": N_RAYS_AO,
        "thickness_um": {
            "min": round(float(thick_um.min()), 3),
            "p10": round(float(np.percentile(thick_um, 10)), 3),
            "median": round(float(np.median(thick_um)), 3),
            "p90": round(float(np.percentile(thick_um, 90)), 3),
        },
        "ao_mean": round(float(ao_tex.mean()), 4),
        "etd_unshadowed_frac": round(float(etd_vis.mean()), 4),
        "roughness_range": [round(float(rough1.min()), 3), round(float(rough1.max()), 3)],
        "melanin_tooth_vs_cuticle": [
            round(float(melanin1[tooth_m1 > 0.6].mean()), 3),
            round(float(melanin1[tooth_m1 < 0.1].mean()), 3),
        ],
        "elapsed_s": round(time.time() - t0, 2),
    }
    with open(os.path.join(ASSETS, "bake_report_v18.json"), "w") as fp:
        json.dump(report, fp, indent=2)
    print(f"[BAKE] DONE in {time.time()-t0:.1f}s -> {json.dumps(report)}", flush=True)


def write_glb_with_uv(filepath, sc, split_geo):
    buf = bytearray()

    def align4():
        while len(buf) % 4:
            buf.append(0)

    views, accessors, meshes, nodes = [], [], [], []

    def add_arr(arr, target, ctype, atype, vmin=None, vmax=None):
        align4()
        off = len(buf)
        raw = np.ascontiguousarray(arr).tobytes()
        buf.extend(raw)
        views.append({"buffer": 0, "byteOffset": off, "byteLength": len(raw), "target": target})
        acc = {"bufferView": len(views) - 1, "componentType": ctype, "count": int(len(arr)), "type": atype}
        if vmin is not None:
            acc["min"] = vmin; acc["max"] = vmax
        accessors.append(acc)
        return len(accessors) - 1

    # Map mesh names to UV/Tangent
    for ni, node in enumerate(sc.graph.nodes_geometry):
        T, geom_name = sc.graph[node]
        if geom_name in split_geo:
            pos, nrm, f_tri, uv_a, t4 = split_geo[geom_name]
            fac = f_tri.reshape(-1).astype(np.uint32)
        else:
            g = sc.geometry[geom_name]
            pos = np.asarray(g.vertices, dtype=np.float32)
            nrm = np.asarray(g.vertex_normals, dtype=np.float32)
            fac = np.asarray(g.faces, dtype=np.uint32).reshape(-1)
        vmin = pos.min(axis=0).tolist(); vmax = pos.max(axis=0).tolist()
        a_pos = add_arr(pos, 34962, 5126, "VEC3", vmin, vmax)
        a_nrm = add_arr(nrm, 34962, 5126, "VEC3")
        attrs = {"POSITION": a_pos, "NORMAL": a_nrm}
        if geom_name in split_geo:
            attrs["TEXCOORD_0"] = add_arr(uv_a, 34962, 5126, "VEC2")
            attrs["TANGENT"] = add_arr(t4, 34962, 5126, "VEC4")
        a_idx = add_arr(fac, 34963, 5125, "SCALAR")
        mat_idx = 0 if "trochanter" in geom_name else 1
        meshes.append({"name": geom_name, "primitives": [{"attributes": attrs, "indices": a_idx, "material": mat_idx}]})
        # Decompose node transform (translation + quaternion, scale=1)
        tr = T[:3, 3].tolist()
        rot_m = T[:3, :3]
        # Convert 3x3 rotation to quaternion (x,y,z,w)
        tr_m = np.trace(rot_m)
        if tr_m > 0:
            S = math.sqrt(tr_m + 1.0) * 2
            qw = 0.25 * S; qx = (rot_m[2, 1] - rot_m[1, 2]) / S; qy = (rot_m[0, 2] - rot_m[2, 0]) / S; qz = (rot_m[1, 0] - rot_m[0, 1]) / S
        else:
            qw, qx, qy, qz = 1.0, 0.0, 0.0, 0.0
        nodes.append({"name": geom_name, "mesh": len(meshes) - 1, "translation": tr, "rotation": [float(qx), float(qy), float(qz), float(qw)]})

    materials = [
        {
            "name": "cuticle_v18",
            "pbrMetallicRoughness": {
                "baseColorTexture": {"index": 0},
                "metallicFactor": 0.0,
                "roughnessFactor": 1.0,
            },
            "normalTexture": {"index": 1},
        },
        {"name": "seta_v18", "pbrMetallicRoughness": {"baseColorFactor": [0.62, 0.46, 0.26, 1.0], "metallicFactor": 0.0, "roughnessFactor": 0.28}},
    ]
    gltf = {
        "asset": {"version": "2.0", "generator": "MonarchCam-V18-Embree-Baker"},
        "scene": 0,
        "scenes": [{"nodes": list(range(len(nodes)))}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": materials,
        "textures": [{"source": 0}, {"source": 1}],
        "images": [
            {"uri": "tex_cuticle_albedo_2k.png", "mimeType": "image/png"},
            {"uri": "tex_cuticle_normal_2k.png", "mimeType": "image/png"},
        ],
        "bufferViews": views,
        "accessors": accessors,
        "buffers": [{"byteLength": len(buf)}],
    }
    align4()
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
    print(f"[BAKE] Wrote {filepath} ({total/1e6:.2f} MB)", flush=True)


if __name__ == "__main__":
    main()
