#!/usr/bin/env python3
"""
MONARCH CAM — Issus coleoptratus Pure-Code SDF + Conjugate-Gear GLB Compiler (V17 / plant-v1)

100% procedural geometry in meters (real micrometer/millimeter anatomy from Burrows & Sutton 2013):
  - gear_pair.glb      : Left & Right 1:1 curved trochanter strips, 12 asymmetric ratchet teeth
                         (80->30 µm width, 9 µm thickness, ~200 µm pitch radius, filleted roots,
                          beveled edges), plus 12 individually addressable tooth nodes for moult shed.
  - issus_nymph.glb    : Articulated SDF nymph (body, eyes, frons, pronotum, wing pads, fore/mid legs,
                          separate hind femora & tibiae pivot nodes at real coxa/trochanter centers).
  - issus_adult.glb    : Adult body (5.8 mm, developed tegmina) + smooth gearless coxae + coxal friction pads.
  - canopy_set.glb     : Serrated veined nettle leaf, trichomes, dew droplets, 5 mm & 1 m gold metric rails.
  - history_props.glb  : 1957 brass monocular microscope + mahogany drawer + 2013 carbon micro-CT pin & ring.
  - steel_gear.glb     : Matched-scale involute human micro-gear (16 teeth) for B7 morph payoff.
"""
from __future__ import annotations

import json
import math
import os
import struct
import sys

sys.path.insert(0, "/tmp/py")
import numpy as np
from skimage import measure

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets_glb")
os.makedirs(OUT_DIR, exist_ok=True)

UM = 1e-6
MM = 1e-3


# ---------------------------------------------------------------------------
# Core mesh utilities
# ---------------------------------------------------------------------------
def compute_vertex_normals(verts: np.ndarray, faces: np.ndarray) -> np.ndarray:
    v0, v1, v2 = verts[faces[:, 0]], verts[faces[:, 1]], verts[faces[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    n = np.zeros_like(verts, dtype=np.float64)
    for k in range(3):
        np.add.at(n, faces[:, k], fn)
    ln = np.linalg.norm(n, axis=1, keepdims=True)
    return (n / np.maximum(ln, 1e-20)).astype(np.float32)


def taubin_smooth(verts: np.ndarray, faces: np.ndarray, iterations: int = 3, lam: float = 0.50, mu: float = -0.53) -> np.ndarray:
    v = verts.astype(np.float64).copy()
    nv = len(v)
    idx_i = np.concatenate([faces[:, 0], faces[:, 1], faces[:, 2]])
    idx_j = np.concatenate([faces[:, 1], faces[:, 2], faces[:, 0]])
    W = np.ones(len(idx_i), dtype=np.float64)
    from scipy.sparse import coo_matrix
    adj = coo_matrix((W, (idx_i, idx_j)), shape=(nv, nv)).tocsr()
    deg = np.asarray(adj.sum(axis=1)).ravel()
    inv_deg = 1.0 / np.maximum(deg, 1.0)
    for _ in range(iterations):
        nb = adj @ v
        v = v + lam * inv_deg[:, None] * (nb - deg[:, None] * v)
        nb = adj @ v
        v = v + mu * inv_deg[:, None] * (nb - deg[:, None] * v)
    return v.astype(np.float32)


def planar_uvs(verts: np.ndarray, normals: np.ndarray, scale: float = 600.0) -> np.ndarray:
    ax = np.argmax(np.abs(normals), axis=1)
    uv = np.zeros((len(verts), 2), dtype=np.float32)
    m0 = ax == 0
    m1 = ax == 1
    m2 = ax == 2
    uv[m0] = verts[m0][:, [2, 1]] * scale
    uv[m1] = verts[m1][:, [0, 2]] * scale
    uv[m2] = verts[m2][:, [0, 1]] * scale
    return uv


def bake_cavity_ao(verts: np.ndarray, normals: np.ndarray, strength: float = 0.40, ground_y=None) -> np.ndarray:
    c = verts.mean(axis=0)
    r = np.linalg.norm(verts - c, axis=1, keepdims=True) + 1e-12
    radial = (verts - c) / r
    convex = np.clip(np.sum(normals * radial, axis=1) * 0.5 + 0.5, 0.0, 1.0)
    ao = 1.0 - strength * (1.0 - convex) ** 1.4
    if ground_y is not None:
        span = max(1e-9, float(verts[:, 1].max() - ground_y))
        ao *= 0.72 + 0.28 * np.clip((verts[:, 1] - ground_y) / span, 0.0, 1.0)
    col = np.repeat(ao[:, None].astype(np.float32), 3, axis=1)
    return np.clip(col, 0.18, 1.0)


def combine_meshes(parts: list) -> tuple:
    vs, fs, ns, us = [], [], [], []
    off = 0
    for v, f, n, u in parts:
        vs.append(v)
        fs.append(f + off)
        ns.append(n)
        us.append(u)
        off += len(v)
    return (
        np.concatenate(vs, axis=0).astype(np.float32),
        np.concatenate(fs, axis=0).astype(np.uint32),
        np.concatenate(ns, axis=0).astype(np.float32),
        np.concatenate(us, axis=0).astype(np.float32),
    )


def transform_mesh(mesh, translate=(0.0, 0.0, 0.0), rot_axis=None, rot_deg=0.0, scale=(1.0, 1.0, 1.0)):
    v, f, n, u = mesh
    v = v.astype(np.float64) * np.asarray(scale, dtype=np.float64)[None, :]
    n = n.astype(np.float64) / np.asarray(scale, dtype=np.float64)[None, :]
    if rot_axis is not None and abs(rot_deg) > 1e-9:
        ax = np.asarray(rot_axis, dtype=np.float64)
        ax /= np.linalg.norm(ax)
        th = math.radians(rot_deg)
        K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]])
        R = np.eye(3) + math.sin(th) * K + (1.0 - math.cos(th)) * (K @ K)
        v = v @ R.T
        n = n @ R.T
    v = v + np.asarray(translate, dtype=np.float64)[None, :]
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    return v.astype(np.float32), f.copy(), n.astype(np.float32), u.copy()


# ---------------------------------------------------------------------------
# SDF primitives & marching cubes
# ---------------------------------------------------------------------------
def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b * (1.0 - h) + a * h - k * h * (1.0 - h)


def sd_ellipsoid(X, Y, Z, c, r):
    x, y, z = (X - c[0]) / r[0], (Y - c[1]) / r[1], (Z - c[2]) / r[2]
    k0 = np.sqrt(x * x + y * y + z * z)
    rmin = min(r)
    return (k0 - 1.0) * rmin


def sd_capsule(X, Y, Z, a, b, ra, rb=None):
    rb = ra if rb is None else rb
    pax, pay, paz = X - a[0], Y - a[1], Z - a[2]
    bax, bay, baz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
    ba2 = max(1e-20, bax * bax + bay * bay + baz * baz)
    h = np.clip((pax * bax + pay * bay + paz * baz) / ba2, 0.0, 1.0)
    dx, dy, dz = pax - bax * h, pay - bay * h, paz - baz * h
    return np.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * h)


def extract_sdf(bounds_min, bounds_max, res_xyz, field_fn, smooth_iters=3, uv_scale=600.0):
    xs = np.linspace(bounds_min[0], bounds_max[0], res_xyz[0])
    ys = np.linspace(bounds_min[1], bounds_max[1], res_xyz[1])
    zs = np.linspace(bounds_min[2], bounds_max[2], res_xyz[2])
    spacing = (xs[1] - xs[0], ys[1] - ys[0], zs[1] - zs[0])
    field = np.empty((len(xs), len(ys), len(zs)), dtype=np.float32)
    for i, x in enumerate(xs):
        X, Y, Z = np.meshgrid(np.full(1, x), ys, zs, indexing="ij")
        field[i] = field_fn(X, Y, Z).astype(np.float32)
    verts, faces, norms, _ = measure.marching_cubes(field, level=0.0, spacing=spacing)
    verts = verts + np.array(bounds_min, dtype=np.float32)[None, :]
    # Ensure outward winding consistent with normals
    v0, v1, v2 = verts[faces[:, 0]], verts[faces[:, 1]], verts[faces[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    fc = (v0 + v1 + v2) / 3.0 - verts.mean(axis=0, keepdims=True)
    if np.mean(np.sum(fn * fc, axis=1)) < 0:
        faces = faces[:, [0, 2, 1]]
    if smooth_iters > 0:
        verts = taubin_smooth(verts, faces, iterations=smooth_iters)
    norms = compute_vertex_normals(verts, faces)
    uvs = planar_uvs(verts, norms, scale=uv_scale)
    return verts.astype(np.float32), faces.astype(np.uint32), norms, uvs


# Analytic primitives
def ellipsoid_mesh(center, radii, rot_axis=None, rot_deg=0.0, rows=16, cols=24, uv_scale=600.0):
    us = np.linspace(0.0, 2.0 * math.pi, cols, endpoint=False)
    vs = np.linspace(0.0, math.pi, rows)
    V, U = np.meshgrid(vs, us, indexing="ij")
    x = np.sin(V) * np.cos(U) * radii[0]
    y = np.cos(V) * radii[1]
    z = np.sin(V) * np.sin(U) * radii[2]
    verts = np.stack([x.ravel(), y.ravel(), z.ravel()], axis=1).astype(np.float32)
    faces = []
    for r in range(rows - 1):
        for c in range(cols):
            a = r * cols + c
            b = r * cols + (c + 1) % cols
            d = (r + 1) * cols + c
            e = (r + 1) * cols + (c + 1) % cols
            if r > 0:
                faces.append([a, d, b])
            if r < rows - 2:
                faces.append([b, d, e])
    faces = np.asarray(faces, dtype=np.uint32)
    m = (verts, faces, compute_vertex_normals(verts, faces), planar_uvs(verts, compute_vertex_normals(verts, faces), uv_scale))
    return transform_mesh(m, translate=center, rot_axis=rot_axis, rot_deg=rot_deg)


def tube_along(pts: np.ndarray, radii: np.ndarray, cols: int = 10, cap_ends: bool = True, uv_scale: float = 600.0):
    pts = np.asarray(pts, dtype=np.float64)
    radii = np.asarray(radii, dtype=np.float64)
    n_pts = len(pts)
    tangents = np.gradient(pts, axis=0)
    tangents /= np.maximum(np.linalg.norm(tangents, axis=1, keepdims=True), 1e-12)
    verts = []
    for i in range(n_pts):
        t = tangents[i]
        ref = np.array([0.0, 1.0, 0.0]) if abs(t[1]) < 0.9 else np.array([1.0, 0.0, 0.0])
        b = np.cross(t, ref)
        b /= max(1e-12, np.linalg.norm(b))
        nn = np.cross(b, t)
        for j in range(cols):
            ang = 2.0 * math.pi * j / cols
            off = radii[i] * (math.cos(ang) * b + math.sin(ang) * nn)
            verts.append(pts[i] + off)
    verts = np.asarray(verts, dtype=np.float32)
    faces = []
    for i in range(n_pts - 1):
        for j in range(cols):
            a = i * cols + j
            b = i * cols + (j + 1) % cols
            c = (i + 1) * cols + j
            d = (i + 1) * cols + (j + 1) % cols
            faces.extend([[a, c, b], [b, c, d]])
    if cap_ends:
        c0 = len(verts)
        verts = np.vstack([verts, pts[0][None, :], pts[-1][None, :]])
        for j in range(cols):
            faces.append([c0, (j + 1) % cols, j])
            faces.append([c0 + 1, (n_pts - 1) * cols + j, (n_pts - 1) * cols + (j + 1) % cols])
    faces = np.asarray(faces, dtype=np.uint32)
    # weld normal smoothing via slight vertex averaging on seam: just compute smooth normals per unique pos
    norms = compute_vertex_normals(verts, faces)
    uvs = planar_uvs(verts, norms, uv_scale)
    return verts, faces, norms, uvs


def capsule_mesh(a, b, ra, rb=None, cols=10):
    rb = ra if rb is None else rb
    a, b = np.asarray(a, dtype=np.float64), np.asarray(b, dtype=np.float64)
    pts = np.linspace(0.0, 1.0, 6)[:, None] * (b - a)[None, :] + a[None, :]
    radii = np.linspace(ra, rb, 6)
    radii[0] *= 0.88
    radii[-1] *= 0.88
    return tube_along(pts, radii, cols=cols)


# ---------------------------------------------------------------------------
# Exact Burrows & Sutton (2013) Trochanter Gear Geometry
# ---------------------------------------------------------------------------
PITCH_R = 200.0 * UM       # pitch radius ~200 µm
N_TEETH = 12               # 10–12 teeth (12 modeled)
ARC_LEN = 380.0 * UM       # 350–400 µm strip
TOOTH_H = 24.0 * UM        # radial tooth height above root arc
THICK_Z = 9.0 * UM         # 9 µm tooth/strip thickness


def asymmetric_tooth_profile(n_teeth=N_TEETH):
    """Angular profile of curved 1:1 asymmetric ratchet gear strip centered at origin in XY plane.
    Pitch circle radius = 200 µm; teeth point radially outward (+R).
    Tooth width tapers from ~80 µm at root to ~30 µm at tip, with filleted root corners.
    Returns list of (x, y) CCW polygon vertices and per-tooth polygons.
    """
    pitch_ang = ARC_LEN / PITCH_R / n_teeth
    half_arc = 0.5 * ARC_LEN / PITCH_R
    r_root = PITCH_R - 9.0 * UM
    r_back = PITCH_R - 22.0 * UM  # backing strip thickness
    r_tip = PITCH_R + 15.0 * UM

    # Build a single tooth in angular coords (u in [-0.5, 0.5] of pitch):
    # Asymmetric: gentle long pressure flank on drive side (-u), steep short stop flank (+u)
    tooth_local = [
        (-0.46, r_root), (-0.38, r_root + 1.5 * UM), (-0.33, r_root + 4.0 * UM),
        (-0.12, r_tip - 1.5 * UM), (-0.05, r_tip), (0.06, r_tip),
        (0.11, r_tip - 1.2 * UM), (0.22, r_root + 3.0 * UM), (0.28, r_root),
    ]
    poly = []
    tooth_polys = []
    for k in range(n_teeth):
        th0 = -half_arc + (k + 0.5) * pitch_ang
        tp = []
        for u, r in tooth_local:
            th = th0 + u * pitch_ang
            p = (r * math.cos(th), r * math.sin(th))
            poly.append(p)
            tp.append(p)
        tooth_polys.append(tp)
    # Close along backing arc (clockwise back to start)
    for j in range(24, -1, -1):
        th = -half_arc + (2.0 * half_arc) * (j / 24.0)
        poly.append((r_back * math.cos(th), r_back * math.sin(th)))
    return poly, tooth_polys


def extrude_beveled_polygon(poly_xy: list, z_half: float, bevel: float = 0.8 * UM):
    """Pure-code beveled extrusion of a simple CCW 2D polygon along Z (catches rim speculars!)."""
    pts = np.asarray(poly_xy, dtype=np.float64)
    n = len(pts)
    centroid = pts.mean(axis=0)
    # inward offset approximation toward local normal bisector
    prev_p = np.roll(pts, 1, axis=0)
    next_p = np.roll(pts, -1, axis=0)
    e1 = pts - prev_p
    e2 = next_p - pts
    n1 = np.stack([-e1[:, 1], e1[:, 0]], axis=1)
    n2 = np.stack([-e2[:, 1], e2[:, 0]], axis=1)
    n1 /= np.maximum(np.linalg.norm(n1, axis=1, keepdims=True), 1e-12)
    n2 /= np.maximum(np.linalg.norm(n2, axis=1, keepdims=True), 1e-12)
    bis = n1 + n2
    bis /= np.maximum(np.linalg.norm(bis, axis=1, keepdims=True), 1e-12)
    scale_b = 1.0 / np.maximum(0.35, np.sum(bis * n1, axis=1))
    inset = pts - bis * (bevel * scale_b)[:, None]

    # Rings: (front_face_inset at +z_half), (front_bevel_outer at +z_half - bevel),
    #        (back_bevel_outer at -z_half + bevel), (back_face_inset at -z_half)
    rings = [
        np.column_stack([inset, np.full(n, z_half)]),
        np.column_stack([pts, np.full(n, z_half - bevel)]),
        np.column_stack([pts, np.full(n, -z_half + bevel)]),
        np.column_stack([inset, np.full(n, -z_half)]),
    ]
    verts = np.vstack(rings)
    cf = len(verts)
    cb = len(verts) + 1
    verts = np.vstack([verts, [centroid[0], centroid[1], z_half], [centroid[0], centroid[1], -z_half]])
    faces = []
    for i in range(n):
        j = (i + 1) % n
        # front cap fan (CCW when viewed from +Z)
        faces.append([cf, i, j])
        # back cap fan (CW when viewed from +Z)
        faces.append([cb, 3 * n + j, 3 * n + i])
        # 3 bevel/side bands
        for r in range(3):
            a, b = r * n + i, r * n + j
            c, d = (r + 1) * n + i, (r + 1) * n + j
            faces.append([a, c, b])
            faces.append([b, c, d])
    faces = np.asarray(faces, dtype=np.uint32)
    # Check signed volume; flip if negative
    v0, v1, v2 = verts[faces[:, 0]], verts[faces[:, 1]], verts[faces[:, 2]]
    vol = np.sum(np.einsum("ij,ij->i", v0, np.cross(v1, v2))) / 6.0
    if vol < 0:
        faces = faces[:, [0, 2, 1]]
    verts = verts.astype(np.float32)
    norms = compute_vertex_normals(verts, faces)
    uvs = planar_uvs(verts, norms, scale=18000.0)
    return verts, faces, norms, uvs


def make_node(name, mesh, mat_name, color, metallic=0.0, roughness=0.42, ao=0.42, extras=None, translation=None):
    v, f, n, u = mesh
    nd = {
        "name": name, "verts": v.astype(np.float32), "faces": f.astype(np.uint32),
        "normals": n.astype(np.float32), "uvs": u.astype(np.float32),
        "ao_colors": bake_cavity_ao(v, n, strength=ao),
        "material": {"name": mat_name, "baseColor": list(color), "metallic": float(metallic), "roughness": float(roughness)},
    }
    if translation is not None:
        nd["translation"] = list(translation)
    if extras:
        nd["extras"] = extras
    return nd


def write_glb(filepath: str, nodes_spec: list) -> int:
    bin_chunks = bytearray()
    buffer_views, accessors, materials, meshes, nodes = [], [], [], [], []
    mat_cache = {}
    total_v = 0

    def append_bytes(raw: bytes, target: int = None) -> int:
        while len(bin_chunks) % 4:
            bin_chunks.append(0)
        offset = len(bin_chunks)
        bin_chunks.extend(raw)
        while len(bin_chunks) % 4:
            bin_chunks.append(0)
        bv = {"buffer": 0, "byteOffset": offset, "byteLength": len(raw)}
        if target is not None:
            bv["target"] = target
        buffer_views.append(bv)
        return len(buffer_views) - 1

    for ns in nodes_spec:
        verts = np.ascontiguousarray(ns["verts"], dtype=np.float32)
        norms = np.ascontiguousarray(ns["normals"], dtype=np.float32)
        uvs = np.ascontiguousarray(ns["uvs"], dtype=np.float32)
        cols = np.ascontiguousarray(ns["ao_colors"], dtype=np.float32)
        faces = np.ascontiguousarray(ns["faces"].reshape(-1), dtype=np.uint32)
        total_v += len(verts)
        bv_pos = append_bytes(verts.tobytes(), 34962)
        bv_nrm = append_bytes(norms.tobytes(), 34962)
        bv_uv = append_bytes(uvs.tobytes(), 34962)
        bv_col = append_bytes(cols.tobytes(), 34962)
        bv_idx = append_bytes(faces.tobytes(), 34963)
        acc_pos = len(accessors)
        accessors.append({
            "bufferView": bv_pos, "componentType": 5126, "count": len(verts), "type": "VEC3",
            "min": verts.min(axis=0).tolist(), "max": verts.max(axis=0).tolist(),
        })
        acc_nrm = len(accessors)
        accessors.append({"bufferView": bv_nrm, "componentType": 5126, "count": len(norms), "type": "VEC3"})
        acc_uv = len(accessors)
        accessors.append({"bufferView": bv_uv, "componentType": 5126, "count": len(uvs), "type": "VEC2"})
        acc_col = len(accessors)
        accessors.append({"bufferView": bv_col, "componentType": 5126, "count": len(cols), "type": "VEC3"})
        acc_idx = len(accessors)
        accessors.append({"bufferView": bv_idx, "componentType": 5125, "count": len(faces), "type": "SCALAR"})
        m = ns["material"]
        mkey = (m["name"], tuple(m["baseColor"]), m["metallic"], m["roughness"])
        if mkey not in mat_cache:
            mat_cache[mkey] = len(materials)
            materials.append({
                "name": m["name"], "doubleSided": False,
                "pbrMetallicRoughness": {
                    "baseColorFactor": list(m["baseColor"]) + [1.0],
                    "metallicFactor": m["metallic"], "roughnessFactor": m["roughness"],
                },
            })
        mat_idx = mat_cache[mkey]
        mesh_idx = len(meshes)
        meshes.append({
            "name": ns["name"] + "_Mesh",
            "primitives": [{"attributes": {"POSITION": acc_pos, "NORMAL": acc_nrm, "TEXCOORD_0": acc_uv, "COLOR_0": acc_col},
                            "indices": acc_idx, "material": mat_idx, "mode": 4}],
        })
        node = {"name": ns["name"], "mesh": mesh_idx}
        if "translation" in ns:
            node["translation"] = ns["translation"]
        if "extras" in ns:
            node["extras"] = ns["extras"]
        nodes.append(node)

    gltf = {
        "asset": {"version": "2.0", "generator": "MonarchCam-PlantV1-Pure-Code-SDF-and-ConjugateGear-Compiler"},
        "scene": 0, "scenes": [{"name": "RootScene", "nodes": list(range(len(nodes)))}],
        "nodes": nodes, "meshes": meshes, "materials": materials,
        "bufferViews": buffer_views, "accessors": accessors,
        "buffers": [{"byteLength": len(bin_chunks)}],
    }
    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4:
        json_bytes += b" "
    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_chunks)
    with open(filepath, "wb") as fh:
        fh.write(struct.pack("<III", 0x46546C67, 2, total_len))
        fh.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        fh.write(json_bytes)
        fh.write(struct.pack("<II", len(bin_chunks), 0x004E4942))
        fh.write(bin_chunks)
    print(f"  [GLB] {os.path.basename(filepath):22s} {len(nodes_spec):2d} nodes, {total_v:7d} verts, {os.path.getsize(filepath)/1024:8.1f} KB")
    return total_v


def build_gear_pair():
    poly, tooth_polys = asymmetric_tooth_profile()
    # Left strip centered so its arc midpoint sits at origin (shift by -PITCH_R in Y)
    def recenter(mesh, sign=1.0, rot_z=0.0):
        m = transform_mesh(mesh, translate=(0.0, -PITCH_R, 0.0))
        if sign < 0:
            m = transform_mesh(m, scale=(-1.0, 1.0, 1.0))
            # flipping X reverses winding -> restore outward faces
            m = (m[0], m[1][:, [0, 2, 1]], m[2], m[3])
        return transform_mesh(m, rot_axis=(0, 0, 1), rot_deg=rot_z)

    strip_mesh = extrude_beveled_polygon(poly, THICK_Z * 0.5, bevel=0.75 * UM)
    # Keep each strip's center of curvature at its LOCAL ORIGIN (0,0,0), arc pointing +X (native poly coords).
    # Placing pivotL at (-PITCH_R,0,0) and pivotR at (+PITCH_R,0,0) then meshes both pitch circles at world (0,0,0)!
    # L has a gap at theta=0 (tooth centers at ±0.5*pitch); mirror R and pre-rotate by +0.5*pitch so R has a tooth
    # centered at world (0,0,0) interlocking into L's gap at rest.
    half_pitch_deg = math.degrees(0.5 * ARC_LEN / PITCH_R / N_TEETH)
    mR = transform_mesh(strip_mesh, scale=(-1.0, 1.0, 1.0))
    mR = (mR[0], mR[1][:, [0, 2, 1]], mR[2], mR[3])
    mR = transform_mesh(mR, rot_axis=(0, 0, 1), rot_deg=half_pitch_deg)
    nodes = [
        make_node("gear_strip_L", strip_mesh, "chitin_sclerotized", [0.62, 0.34, 0.11], metallic=0.08, roughness=0.28, ao=0.50),
        make_node("gear_strip_R", mR, "chitin_sclerotized", [0.62, 0.34, 0.11], metallic=0.08, roughness=0.28, ao=0.50),
    ]
    # Individual teeth for 240 Hz shed simulation (12 detached teeth + worn backing root)
    # Build closed backing arc polygon properly
    ths = np.linspace(-0.5 * ARC_LEN / PITCH_R, 0.5 * ARC_LEN / PITCH_R, 33)
    outer_r = PITCH_R - 8.5 * UM
    inner_r = PITCH_R - 22.0 * UM
    backing_poly = [(outer_r * math.cos(t), outer_r * math.sin(t)) for t in ths] + \
                   [(inner_r * math.cos(t), inner_r * math.sin(t)) for t in ths[::-1]]
    backing_mesh = extrude_beveled_polygon(backing_poly, THICK_Z * 0.5, bevel=0.75 * UM)
    nodes.append(make_node("moult_backing_root", recenter(backing_mesh), "chitin_exuvia", [0.48, 0.26, 0.09], metallic=0.04, roughness=0.45, ao=0.45))

    # A single ratchet tooth profile spanning one pitch
    single_tooth_poly = tooth_polys[3] + [
        ((PITCH_R - 12.0 * UM) * math.cos(-0.5 * ARC_LEN / PITCH_R + 3.95 * (ARC_LEN / PITCH_R / N_TEETH)),
         (PITCH_R - 12.0 * UM) * math.sin(-0.5 * ARC_LEN / PITCH_R + 3.95 * (ARC_LEN / PITCH_R / N_TEETH))),
        ((PITCH_R - 12.0 * UM) * math.cos(-0.5 * ARC_LEN / PITCH_R + 3.05 * (ARC_LEN / PITCH_R / N_TEETH)),
         (PITCH_R - 12.0 * UM) * math.sin(-0.5 * ARC_LEN / PITCH_R + 3.05 * (ARC_LEN / PITCH_R / N_TEETH))),
    ]
    tooth_m = transform_mesh(extrude_beveled_polygon(single_tooth_poly, THICK_Z * 0.5, bevel=0.75 * UM), translate=(0.0, -PITCH_R, 0.0))
    # Center single tooth at its own centroid for rigid-body physics!
    ctr = tooth_m[0].mean(axis=0)
    tooth_centered = transform_mesh(tooth_m, translate=tuple(-ctr))
    nodes.append(make_node("shed_tooth_proto", tooth_centered, "chitin_sclerotized", [0.68, 0.38, 0.13], metallic=0.08, roughness=0.26, ao=0.40,
                           extras={"home_offset_xyz": ctr.tolist()}))
    # Place 12 home tooth nodes across the arc for physics initial conditions
    pitch_ang = ARC_LEN / PITCH_R / N_TEETH
    th3 = -0.5 * ARC_LEN / PITCH_R + 3.5 * pitch_ang
    for k in range(N_TEETH):
        th = -0.5 * ARC_LEN / PITCH_R + (k + 0.5) * pitch_ang
        dth = th - th3
        c, s = math.cos(dth), math.sin(dth)
        px = c * ctr[0] - s * ctr[1]
        py = s * ctr[0] + c * ctr[1]
        nodes.append(make_node(f"shed_tooth_{k:02d}", transform_mesh(tooth_centered, translate=(px, py, 0.0), rot_axis=(0, 0, 1), rot_deg=math.degrees(dth)),
                               "chitin_sclerotized", [0.68, 0.38, 0.13], metallic=0.08, roughness=0.26, ao=0.40,
                               extras={"tooth_index": k, "home_angle_rad": dth}))
    return write_glb(os.path.join(OUT_DIR, "gear_pair.glb"), nodes)


def build_issus_body(is_adult: bool):
    """SDF smooth-union body + articulated hind legs. All dimensions in meters.
    Body length: nymph ~3.2 mm, adult ~5.8 mm. Facing -Z? Let's face +X (jump direction = +X).
    """
    S = 1.55 if is_adult else 1.0  # 3.2 mm -> 5.0 mm body + tegmina
    L = 1.6 * MM * S  # half body length

    def body_field(X, Y, Z):
        # Abdomen + thorax tapered barrel along X (head at +X)
        abd = sd_ellipsoid(X, Y, Z, (-0.25 * L, 0.0, 0.0), (0.82 * L, 0.56 * L, 0.62 * L))
        tho = sd_ellipsoid(X, Y, Z, (0.42 * L, 0.05 * L, 0.0), (0.48 * L, 0.52 * L, 0.58 * L))
        # Pronotum saddle ridge behind head
        pro = sd_ellipsoid(X, Y, Z, (0.66 * L, 0.18 * L, 0.0), (0.26 * L, 0.36 * L, 0.50 * L))
        d = smin(abd, tho, 0.22 * L)
        d = smin(d, pro, 0.14 * L)
        if is_adult:
            # Developed roof-like tegmina (forewings) folded steeply over back
            wing = sd_ellipsoid(X, Y, Z, (-0.30 * L, 0.22 * L, 0.0), (0.88 * L, 0.34 * L, 0.60 * L))
            d = smin(d, wing, 0.08 * L)
        else:
            # Nymphal wing pads flared laterally
            wl = sd_ellipsoid(X, Y, Z, (-0.18 * L, 0.12 * L, 0.34 * L), (0.55 * L, 0.22 * L, 0.24 * L))
            wr = sd_ellipsoid(X, Y, Z, (-0.18 * L, 0.12 * L, -0.34 * L), (0.55 * L, 0.22 * L, 0.24 * L))
            d = smin(d, smin(wl, wr, 0.05 * L), 0.06 * L)
        # Head crown + bulbous frons characteristic of Issus
        hd = sd_ellipsoid(X, Y, Z, (0.92 * L, -0.02 * L, 0.0), (0.30 * L, 0.34 * L, 0.36 * L))
        crown = sd_ellipsoid(X, Y, Z, (0.96 * L, 0.22 * L, 0.0), (0.24 * L, 0.16 * L, 0.26 * L))
        d = smin(d, smin(hd, crown, 0.08 * L), 0.12 * L)
        # Hind coxa / trochanter bosses
        for sgn in (-1.0, 1.0):
            cox = sd_ellipsoid(X, Y, Z, (-0.42 * L, -0.26 * L, sgn * 0.50 * L), (0.28 * L, 0.26 * L, 0.22 * L))
            d = smin(d, cox, 0.10 * L)
        # Subtle abdominal segmentation grooves
        seg = 0.012 * L * np.sin(np.clip((X + 0.9 * L) / (1.2 * L), 0.0, 1.0) * math.pi * 7.0) * np.clip(-X / L, 0.0, 1.0)
        return d + seg

    bmin = (-1.25 * L, -0.75 * L, -0.85 * L)
    bmax = (1.35 * L, 0.85 * L, 0.85 * L)
    res = (76, 48, 50)
    body_mesh = extract_sdf(bmin, bmax, res, body_field, smooth_iters=3, uv_scale=420.0)

    eye_r = 0.16 * L
    eye_L = ellipsoid_mesh((1.00 * L, 0.02 * L, 0.32 * L), (eye_r * 1.05, eye_r * 1.15, eye_r), rows=12, cols=18, uv_scale=900.0)
    eye_R = ellipsoid_mesh((1.00 * L, 0.02 * L, -0.32 * L), (eye_r * 1.05, eye_r * 1.15, eye_r), rows=12, cols=18, uv_scale=900.0)

    # Fore & mid legs (planted on leaf at y = -0.82*L)
    ground_y = -0.92 * L
    leg_parts = []
    for sgn in (-1.0, 1.0):
        # Foreleg (x = +0.55 L)
        hip_f = (0.55 * L, -0.35 * L, sgn * 0.38 * L)
        knee_f = (0.78 * L, -0.66 * L, sgn * 0.58 * L)
        foot_f = (1.02 * L, ground_y, sgn * 0.64 * L)
        leg_parts.append(capsule_mesh(hip_f, knee_f, 0.065 * L, 0.045 * L, cols=8))
        leg_parts.append(capsule_mesh(knee_f, foot_f, 0.042 * L, 0.022 * L, cols=8))
        # Midleg (x = 0.0)
        hip_m = (0.02 * L, -0.38 * L, sgn * 0.48 * L)
        knee_m = (0.10 * L, -0.72 * L, sgn * 0.72 * L)
        foot_m = (0.34 * L, ground_y, sgn * 0.84 * L)
        leg_parts.append(capsule_mesh(hip_m, knee_m, 0.070 * L, 0.048 * L, cols=8))
        leg_parts.append(capsule_mesh(knee_m, foot_m, 0.044 * L, 0.022 * L, cols=8))
        # Tarsal claws
        for fx in (foot_f, foot_m):
            leg_parts.append(ellipsoid_mesh((fx[0] + 0.04 * L, fx[1] - 0.01 * L, fx[2]), (0.07 * L, 0.02 * L, 0.035 * L), rows=6, cols=8))
    fore_mid = combine_meshes(leg_parts)

    # Articulated hind legs: pivot at trochanter (-0.42 L, -0.26 L, ±0.58 L)
    hind_femora = {}
    hind_tibiae = {}
    for side, sgn in (("L", 1.0), ("R", -1.0)):
        hip = np.array([-0.42 * L, -0.26 * L, sgn * 0.58 * L])
        # Cocked pose: femur sweeps forward-up (+X, +Y), tibia folds back-down under femur
        fem_len = 0.98 * L
        cock_deg = 32.0  # cocked femur angle above horizontal
        th = math.radians(cock_deg)
        knee = hip + np.array([math.cos(th) * fem_len * 0.82, math.sin(th) * fem_len * 0.58, sgn * 0.16 * L])

        def femur_field(X, Y, Z):
            base = sd_capsule(X, Y, Z, (0, 0, 0), tuple(knee - hip), 0.20 * L, 0.13 * L)
            bulge = sd_ellipsoid(X, Y, Z, ((knee[0] - hip[0]) * 0.42, (knee[1] - hip[1]) * 0.42, 0.0),
                                 (0.42 * L, 0.24 * L, 0.14 * L))
            return smin(base, bulge, 0.10 * L)

        fmin = np.minimum([0, 0, 0], knee - hip) - 0.30 * L
        fmax = np.maximum([0, 0, 0], knee - hip) + 0.30 * L
        fm = extract_sdf(tuple(fmin), tuple(fmax), (34, 22, 18), femur_field, smooth_iters=2, uv_scale=650.0)
        hind_femora[side] = (fm, hip)

        # Tibia folded underneath femur (cocked angle ~ -72 deg relative to +X), with 2 lateral spines
        tib_len = 1.12 * L
        tib_th = math.radians(-68.0)
        tib_end_local = np.array([math.cos(tib_th) * tib_len, math.sin(tib_th) * tib_len, sgn * 0.06 * L])
        tib_parts = [capsule_mesh((0, 0, 0), tuple(tib_end_local), 0.085 * L, 0.042 * L, cols=10)]
        for sp in (0.45, 0.72):
            base_sp = tib_end_local * sp
            tip_sp = base_sp + np.array([-0.06 * L, -0.04 * L, sgn * 0.11 * L])
            tib_parts.append(capsule_mesh(base_sp, tip_sp, 0.025 * L, 0.006 * L, cols=6))
        # Tarsus 3 segments resting on leaf
        t1 = tib_end_local + np.array([0.16 * L, -0.04 * L, sgn * 0.03 * L])
        tib_parts.append(capsule_mesh(tib_end_local, t1, 0.032 * L, 0.022 * L, cols=8))
        tib_parts.append(ellipsoid_mesh(tuple(t1 + [0.04 * L, -0.01 * L, 0.0]), (0.06 * L, 0.018 * L, 0.03 * L), rows=6, cols=8))
        tm = combine_meshes(tib_parts)
        hind_tibiae[side] = (tm, knee)

    base_col = [0.28, 0.22, 0.11] if not is_adult else [0.24, 0.20, 0.13]
    nodes = [
        make_node("body", body_mesh, "chitin_mottled_body", base_col, metallic=0.04, roughness=0.46, ao=0.42),
        make_node("eye_L", eye_L, "compound_eye", [0.10, 0.12, 0.09], metallic=0.22, roughness=0.18, ao=0.30),
        make_node("eye_R", eye_R, "compound_eye", [0.10, 0.12, 0.09], metallic=0.22, roughness=0.18, ao=0.30),
        make_node("fore_mid_legs", fore_mid, "chitin_leg", [0.32, 0.24, 0.12], metallic=0.05, roughness=0.40, ao=0.38),
    ]
    for side in ("L", "R"):
        fm, hip = hind_femora[side]
        tm, knee = hind_tibiae[side]
        nodes.append(make_node(f"hind_femur_{side}", fm, "chitin_hind_femur", [0.36, 0.27, 0.13], metallic=0.06, roughness=0.36, ao=0.40,
                               extras={"pivot_xyz": hip.tolist(), "knee_offset_xyz": (knee - hip).tolist(), "cocked_deg": 32.0}))
        nodes.append(make_node(f"hind_tibia_{side}", tm, "chitin_hind_tibia", [0.30, 0.22, 0.10], metallic=0.05, roughness=0.38, ao=0.40,
                               extras={"pivot_xyz": knee.tolist(), "tibia_cocked_deg": -68.0}))
    # Adult smooth coxa friction protrusions (cyan-taggable geometry)
    if is_adult:
        for side, sgn in (("L", 1.0), ("R", -1.0)):
            pad_parts = []
            for k in range(5):
                off = (k - 2) * 0.05 * L
                pad_parts.append(capsule_mesh((-0.55 * L + off, -0.30 * L, sgn * 0.54 * L),
                                              (-0.35 * L + off, -0.28 * L, sgn * 0.60 * L), 0.028 * L, 0.020 * L, cols=6))
            nodes.append(make_node(f"friction_pad_{side}", combine_meshes(pad_parts), "coxal_friction_ridges",
                                   [0.18, 0.55, 0.48], metallic=0.10, roughness=0.30, ao=0.30))
    fname = "issus_adult.glb" if is_adult else "issus_nymph.glb"
    return write_glb(os.path.join(OUT_DIR, fname), nodes)


def build_canopy_set():
    # Nettle leaf: 60 mm x 34 mm serrated ovate leaf lying near y = -1.5 mm, with midrib & lateral veins
    nx, nz = 46, 24
    xs = np.linspace(-34 * MM, 30 * MM, nx)
    zs = np.linspace(-18 * MM, 18 * MM, nz)
    X, Z = np.meshgrid(xs, zs, indexing="ij")
    u = (X + 34 * MM) / (64.0 * MM)  # 0..1 along length
    half_w = 16.5 * MM * (np.sin(math.pi * np.clip(u, 0.0, 1.0)) ** 0.78) * (1.12 - 0.35 * u)
    serr = (0.9 * MM) * np.abs(np.sin(u * math.pi * 18.0))
    inside = np.abs(Z) <= np.maximum(0.0, half_w - serr * (np.abs(Z) / (half_w + 1e-6)) ** 2.2)
    y_surf = -1.5 * MM + 1.1 * MM * (Z / (half_w + 1e-6)) ** 2 + 0.8 * MM * np.sin(u * math.pi * 1.3)
    verts = []
    idx_map = -np.ones((nx, nz), dtype=int)
    for i in range(nx):
        for j in range(nz):
            if inside[i, j]:
                idx_map[i, j] = len(verts)
                verts.append([X[i, j], y_surf[i, j], Z[i, j]])
    faces = []
    for i in range(nx - 1):
        for j in range(nz - 1):
            a, b, c, d = idx_map[i, j], idx_map[i + 1, j], idx_map[i, j + 1], idx_map[i + 1, j + 1]
            if min(a, b, c, d) >= 0:
                faces.extend([[a, b, c], [b, d, c]])
    verts = np.asarray(verts, dtype=np.float32)
    faces = np.asarray(faces, dtype=np.uint32)
    leaf_base = (verts, faces, compute_vertex_normals(verts, faces), verts[:, [0, 2]] * 90.0)

    # Midrib + lateral veins tubes
    vein_parts = []
    mid_pts = np.column_stack([np.linspace(-33 * MM, 28 * MM, 20), np.full(20, -1.42 * MM), np.zeros(20)])
    mid_pts[:, 1] += 0.8 * MM * np.sin(((mid_pts[:, 0] + 34 * MM) / (64 * MM)) * math.pi * 1.3)
    vein_parts.append(tube_along(mid_pts, np.linspace(0.32 * MM, 0.06 * MM, 20), cols=6))
    for k in range(1, 9):
        uu = k / 10.0
        x0 = -34 * MM + uu * 64 * MM
        hw = 16.5 * MM * (math.sin(math.pi * uu) ** 0.78) * (1.12 - 0.35 * uu)
        for sgn in (-1.0, 1.0):
            p0 = np.array([x0, -1.36 * MM + 0.8 * MM * math.sin(uu * math.pi * 1.3), 0.0])
            p1 = np.array([x0 + 4.5 * MM, -0.3 * MM, sgn * hw * 0.88])
            vein_parts.append(capsule_mesh(p0, p1, 0.10 * MM, 0.03 * MM, cols=5))
    veins = combine_meshes(vein_parts)

    # Trichome hairs along margin (40 tiny cones)
    rng = np.random.default_rng(42)
    hair_parts = []
    for k in range(36):
        uu = rng.uniform(0.08, 0.95)
        x0 = -34 * MM + uu * 64 * MM
        hw = 16.5 * MM * (math.sin(math.pi * uu) ** 0.78) * (1.12 - 0.35 * uu)
        sgn = 1.0 if k % 2 == 0 else -1.0
        p0 = np.array([x0, -0.55 * MM, sgn * hw * 0.92])
        p1 = p0 + np.array([rng.uniform(-0.2, 0.2) * MM, 1.1 * MM, sgn * 0.45 * MM])
        hair_parts.append(capsule_mesh(p0, p1, 0.045 * MM, 0.006 * MM, cols=5))
    hairs = combine_meshes(hair_parts)

    # Dew droplets (refractive-looking clearcoat ellipsoids)
    dews = combine_meshes([
        ellipsoid_mesh((-8 * MM, -0.6 * MM, 5.5 * MM), (1.6 * MM, 1.3 * MM, 1.6 * MM), rows=12, cols=16),
        ellipsoid_mesh((10 * MM, -0.4 * MM, -6.0 * MM), (1.0 * MM, 0.85 * MM, 1.0 * MM), rows=10, cols=14),
        ellipsoid_mesh((-18 * MM, -0.5 * MM, -3.0 * MM), (0.8 * MM, 0.68 * MM, 0.8 * MM), rows=10, cols=12),
    ])

    # 5 mm gold metric scale bar (placed near leaf, 6 ticks 0..5 mm)
    ruler_parts = []
    ruler_parts.append(transform_mesh(extrude_beveled_polygon([(-2.5 * MM, -0.12 * MM), (2.5 * MM, -0.12 * MM), (2.5 * MM, 0.12 * MM), (-2.5 * MM, 0.12 * MM)], 0.08 * MM, bevel=0.02 * MM),
                                      translate=(0.0, -1.15 * MM, 9.5 * MM), rot_axis=(1, 0, 0), rot_deg=90.0))
    for k in range(6):
        xk = (-2.5 + k) * MM
        h = 0.55 * MM if k in (0, 5) else 0.30 * MM
        tick = extrude_beveled_polygon([(-0.04 * MM, 0.0), (0.04 * MM, 0.0), (0.04 * MM, h), (-0.04 * MM, h)], 0.09 * MM, bevel=0.01 * MM)
        ruler_parts.append(transform_mesh(tick, translate=(xk, -1.10 * MM, 9.5 * MM)))
    ruler5 = combine_meshes(ruler_parts)

    # 1 m ballistic gold arc & metric fiducial posts (separate scene scale)
    arc_pts = []
    for k in range(41):
        s = k / 40.0
        # 1 m horizontal range, ~0.36 m apex (approx 50 deg launch)
        arc_pts.append([s * 1.0 - 0.5, 4.0 * 0.36 * s * (1.0 - s), 0.0])
    arc_pts = np.asarray(arc_pts)
    arc_dash_parts = []
    for k in range(0, 40, 2):
        arc_dash_parts.append(tube_along(arc_pts[k : k + 2], [0.0028, 0.0028], cols=6))
    arc_mesh = combine_meshes(arc_dash_parts)

    fid_parts = []
    for m_i in range(0, 11):
        xm = -0.5 + m_i * 0.1
        h = 0.025 if m_i % 5 == 0 else 0.012
        bar = extrude_beveled_polygon([(-0.0012, 0.0), (0.0012, 0.0), (0.0012, h), (-0.0012, h)], 0.0012, bevel=0.0003)
        fid_parts.append(transform_mesh(bar, translate=(xm, -0.012, 0.0)))
    fid_parts.append(capsule_mesh((-0.5, -0.012, 0.0), (0.5, -0.012, 0.0), 0.0008, 0.0008, cols=5))
    fid_mesh = combine_meshes(fid_parts)

    nodes = [
        make_node("nettle_leaf", leaf_base, "leaf_cuticle", [0.10, 0.24, 0.09], metallic=0.0, roughness=0.55, ao=0.25),
        make_node("leaf_veins", veins, "leaf_vein", [0.22, 0.38, 0.14], metallic=0.0, roughness=0.48, ao=0.25),
        make_node("leaf_trichomes", hairs, "plant_trichome", [0.55, 0.68, 0.42], metallic=0.0, roughness=0.35, ao=0.20),
        make_node("dew_droplets", dews, "dew_water", [0.75, 0.92, 0.95], metallic=0.0, roughness=0.04, ao=0.10),
        make_node("gold_ruler_5mm", ruler5, "spine_gold_metal", [0.97, 0.76, 0.37], metallic=0.85, roughness=0.26, ao=0.25),
        make_node("ballistic_arc_1m", arc_mesh, "spine_gold_emissive", [0.97, 0.76, 0.37], metallic=0.30, roughness=0.30, ao=0.15),
        make_node("metric_fiducials_1m", fid_mesh, "spine_gold_metal", [0.90, 0.70, 0.34], metallic=0.75, roughness=0.30, ao=0.20),
    ]
    return write_glb(os.path.join(OUT_DIR, "canopy_set.glb"), nodes)


def build_steel_and_history():
    # 16-tooth involute-ish micro gear (4 mm diameter) for B7 morph comparison
    poly = []
    n_t = 16
    for k in range(n_t):
        a0 = 2.0 * math.pi * k / n_t
        for frac, r in [(-0.48, 1.70), (-0.30, 1.70), (-0.22, 2.00), (-0.08, 2.00), (0.08, 2.00), (0.22, 2.00), (0.30, 1.70)]:
            th = a0 + frac * (2.0 * math.pi / n_t)
            poly.append((r * MM * math.cos(th), r * MM * math.sin(th)))
    steel = extrude_beveled_polygon(poly, 0.45 * MM, bevel=0.06 * MM)
    # 1957 brass microscope barrel + objective + mahogany base
    barrel = capsule_mesh((-0.022, 0.012, 0.0), (0.012, 0.052, 0.0), 0.009, 0.0075, cols=20)
    eyepiece = capsule_mesh((0.012, 0.052, 0.0), (0.022, 0.066, 0.0), 0.006, 0.0055, cols=16)
    objective = capsule_mesh((-0.022, 0.012, 0.0), (-0.030, -0.002, 0.0), 0.0045, 0.0032, cols=16)
    brass_parts = [barrel, eyepiece, objective]
    brass = combine_meshes(brass_parts)
    base_poly = [(-0.045, -0.025), (0.045, -0.025), (0.045, 0.025), (-0.045, 0.025)]
    mahogany = extrude_beveled_polygon(base_poly, 0.006, bevel=0.0012)
    mahogany = transform_mesh(mahogany, translate=(0.0, -0.016, 0.0))
    # 2013 micro-CT carbon pin + synchrotron torus ring
    pin = combine_meshes([
        capsule_mesh((0.0, -0.022, 0.0), (0.0, 0.012, 0.0), 0.0012, 0.0009, cols=12),
        ellipsoid_mesh((0.0, -0.024, 0.0), (0.008, 0.003, 0.008), rows=8, cols=16),
    ])
    # Torus in XY plane (R=0.035 m, r=0.0018 m)
    tor_v, tor_f = [], []
    nu, nv = 48, 10
    for i in range(nu):
        u = 2 * math.pi * i / nu
        for j in range(nv):
            v = 2 * math.pi * j / nv
            R, r = 0.035, 0.0018
            tor_v.append([(R + r * math.cos(v)) * math.cos(u), (R + r * math.cos(v)) * math.sin(u), r * math.sin(v)])
    for i in range(nu):
        for j in range(nv):
            a = i * nv + j
            b = ((i + 1) % nu) * nv + j
            c = i * nv + (j + 1) % nv
            d = ((i + 1) % nu) * nv + (j + 1) % nv
            tor_f.extend([[a, b, c], [b, d, c]])
    tor_v = np.asarray(tor_v, dtype=np.float32)
    tor_f = np.asarray(tor_f, dtype=np.uint32)
    tor_n = compute_vertex_normals(tor_v, tor_f)
    ring = (tor_v, tor_f, tor_n, planar_uvs(tor_v, tor_n, 20.0))

    nodes = [
        make_node("steel_micro_gear", steel, "hardened_steel", [0.68, 0.72, 0.78], metallic=0.92, roughness=0.22, ao=0.45),
        make_node("microscope_1957_brass", brass, "aged_brass", [0.62, 0.44, 0.18], metallic=0.85, roughness=0.32, ao=0.35),
        make_node("mahogany_base_1957", mahogany, "mahogany_wood", [0.20, 0.08, 0.04], metallic=0.0, roughness=0.48, ao=0.30),
        make_node("microct_pin_2013", pin, "carbon_fiber_pin", [0.12, 0.14, 0.16], metallic=0.20, roughness=0.40, ao=0.30),
        make_node("synchrotron_ring_2013", ring, "cyan_scan_emissive", [0.23, 0.83, 0.75], metallic=0.40, roughness=0.25, ao=0.15),
    ]
    return write_glb(os.path.join(OUT_DIR, "history_props.glb"), nodes)


def main():
    print("[GLB V1] Compiling pure-code micrometer & millimeter assets...")
    build_gear_pair()
    build_issus_body(is_adult=False)
    build_issus_body(is_adult=True)
    build_canopy_set()
    build_steel_and_history()
    print("[GLB V1] Done ->", OUT_DIR)


if __name__ == "__main__":
    main()
