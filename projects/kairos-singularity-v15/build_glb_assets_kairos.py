#!/usr/bin/env python3
"""
KAIROS SINGULARITY V15 — Pure-Python NumPy/SDF Geology & Hero-Asset `.glb` Compiler
===================================================================================
Zero Blender. Zero downloaded models. Every vertex, normal, UV and baked cavity-AO
channel is computed analytically in Python:
  1. `walker_chassis.glb`   — SDF smooth-union biomechanical thorax, dorsal heat-sink
                              fins, recessed sensor visor, belly reactor & 6 coxa sockets
  2. `walker_leg_parts.glb` — Lofted armoured femur (7.2 m), twin-piston bladed tibia
                              (8.0 m), chrome hydraulic rods & 3-toed talon foot
  3. `monolith_halo.glb`    — 24 m bevelled basalt monolith with SDF-carved recessed
                              glyph channels, emissive gold inlays & segmented halo rings
  4. `orbital_probe.glb`    — Octagonal Kapton bus, parabolic dish, dual PV solar wings,
                              finned RTG boom & antenna mast
  5. `canyon_mesas.glb`     — 3 domain-warped, horizontally terraced stratified mesa
                              towers + river boulders
  6. `canyon_height.bin` + tileable `rock_detail_normal.jpg` + `canyon_albedo.jpg`
"""
import json
import math
import os
import struct
import sys

sys.path.insert(0, "/tmp/py")
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from skimage.measure import marching_cubes

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "assets_glb")
os.makedirs(OUT_DIR, exist_ok=True)


# =============================================================================
# Core Mesh / Normal / AO / Binary glTF 2.0 Primitives
# =============================================================================
def compute_vertex_normals(verts: np.ndarray, faces: np.ndarray) -> np.ndarray:
    v0, v1, v2 = verts[faces[:, 0]], verts[faces[:, 1]], verts[faces[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    vn = np.zeros_like(verts, dtype=np.float64)
    np.add.at(vn, faces[:, 0], fn)
    np.add.at(vn, faces[:, 1], fn)
    np.add.at(vn, faces[:, 2], fn)
    lens = np.linalg.norm(vn, axis=1, keepdims=True)
    vn = np.where(lens > 1e-12, vn / np.maximum(lens, 1e-12), np.array([[0.0, 1.0, 0.0]]))
    return vn.astype(np.float32)


def taubin_smooth(verts: np.ndarray, faces: np.ndarray, iterations: int = 3, lam: float = 0.48, mu: float = -0.50) -> np.ndarray:
    n = len(verts)
    if n == 0 or len(faces) == 0:
        return verts.astype(np.float32)
    edges = np.vstack([
        faces[:, [0, 1]], faces[:, [1, 0]],
        faces[:, [1, 2]], faces[:, [2, 1]],
        faces[:, [2, 0]], faces[:, [0, 2]],
    ])
    deg = np.zeros(n, dtype=np.float64)
    np.add.at(deg, edges[:, 0], 1.0)
    deg = np.maximum(deg, 1.0)[:, None]
    p = verts.astype(np.float64).copy()
    for _ in range(iterations):
        for factor in (lam, mu):
            nb_sum = np.zeros_like(p)
            np.add.at(nb_sum, edges[:, 0], p[edges[:, 1]])
            p = p + factor * ((nb_sum / deg) - p)
    return p.astype(np.float32)


def triplanar_uvs(verts: np.ndarray, normals: np.ndarray, scale: float = 0.5) -> np.ndarray:
    an = np.abs(normals)
    dom = np.argmax(an, axis=1)
    uv = np.zeros((len(verts), 2), dtype=np.float32)
    m0, m1, m2 = (dom == 0), (dom == 1), (dom == 2)
    uv[m0] = verts[m0][:, [2, 1]] * scale
    uv[m1] = verts[m1][:, [0, 2]] * scale
    uv[m2] = verts[m2][:, [0, 1]] * scale
    return uv


def bake_cavity_ao(verts: np.ndarray, normals: np.ndarray, ground_y=None, strength: float = 0.42) -> np.ndarray:
    n = len(verts)
    if n == 0:
        return np.ones((0, 3), dtype=np.float32)
    ao = np.ones(n, dtype=np.float32)
    ao *= 0.78 + 0.22 * np.clip(normals[:, 1] * 0.5 + 0.5, 0.0, 1.0)
    if ground_y is not None:
        h = np.clip((verts[:, 1] - ground_y) / 1.4, 0.0, 1.0)
        down = np.clip(-normals[:, 1], 0.0, 1.0)
        ao *= 1.0 - strength * (1.0 - h) * (0.4 + 0.6 * down)
    rng = np.random.default_rng(4417)
    sample_idx = rng.choice(n, size=min(96, n), replace=False)
    anchors = verts[sample_idx]
    bbox_diag = max(0.25, float(np.linalg.norm(verts.max(axis=0) - verts.min(axis=0))))
    rad = bbox_diag * 0.11
    occ = np.zeros(n, dtype=np.float32)
    for s in range(0, n, 4096):
        e = min(n, s + 4096)
        diff = anchors[None, :, :] - verts[s:e, None, :]
        dist = np.linalg.norm(diff, axis=2) + 1e-5
        dirs = diff / dist[:, :, None]
        ndot = np.sum(dirs * normals[s:e, None, :], axis=2)
        w = np.clip(ndot, 0.0, 1.0) * np.exp(-dist / rad) * (dist > 1e-3)
        occ[s:e] = np.mean(w, axis=1)
    if occ.max() > 1e-6:
        occ_n = occ / (np.percentile(occ, 95) + 1e-6)
        ao *= np.clip(1.0 - strength * 0.70 * occ_n, 0.30, 1.0)
    return np.repeat(np.clip(ao, 0.28, 1.0)[:, None], 3, axis=1).astype(np.float32)


def smin(a, b, k=0.15):
    h = np.clip(0.5 + 0.5 * (b - a) / max(k, 1e-5), 0.0, 1.0)
    return b * (1.0 - h) + a * h - k * h * (1.0 - h)


def smax(a, b, k=0.08):
    return -smin(-a, -b, k)


def sd_ellipsoid(X, Y, Z, c, r):
    cx, cy, cz = c
    rx, ry, rz = r
    q = np.sqrt(((X - cx) / rx) ** 2 + ((Y - cy) / ry) ** 2 + ((Z - cz) / rz) ** 2 + 1e-8)
    return (q - 1.0) * min(rx, ry, rz)


def sd_round_box(X, Y, Z, c, b, r=0.08):
    qx = np.abs(X - c[0]) - b[0] + r
    qy = np.abs(Y - c[1]) - b[1] + r
    qz = np.abs(Z - c[2]) - b[2] + r
    outside = np.sqrt(np.maximum(qx, 0.0) ** 2 + np.maximum(qy, 0.0) ** 2 + np.maximum(qz, 0.0) ** 2)
    inside = np.minimum(np.maximum(qx, np.maximum(qy, qz)), 0.0)
    return outside + inside - r


def sd_capsule(X, Y, Z, a, b, ra, rb=None):
    if rb is None:
        rb = ra
    px, py, pz = X - a[0], Y - a[1], Z - a[2]
    vx, vy, vz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
    v2 = vx * vx + vy * vy + vz * vz + 1e-8
    h = np.clip((px * vx + py * vy + pz * vz) / v2, 0.0, 1.0)
    dx, dy, dz = px - vx * h, py - vy * h, pz - vz * h
    r = ra + (rb - ra) * h
    return np.sqrt(dx * dx + dy * dy + dz * dz + 1e-8) - r


def sd_torus_y(X, Y, Z, c, R, r):
    q = np.sqrt((X - c[0]) ** 2 + (Z - c[2]) ** 2) - R
    return np.sqrt(q * q + (Y - c[1]) ** 2) - r


def extract_sdf(bounds_min, bounds_max, res_xyz, field_fn, smooth_iters=3, uv_scale=0.5):
    nx, ny, nz = res_xyz
    xs = np.linspace(bounds_min[0], bounds_max[0], nx, dtype=np.float32)
    ys = np.linspace(bounds_min[1], bounds_max[1], ny, dtype=np.float32)
    zs = np.linspace(bounds_min[2], bounds_max[2], nz, dtype=np.float32)
    X, Y, Z = np.meshgrid(xs, ys, zs, indexing="ij")
    vol = field_fn(X, Y, Z).astype(np.float32)
    if vol.min() >= 0.0 or vol.max() <= 0.0:
        raise ValueError("SDF does not cross zero inside bounds!")
    spacing = (
        (bounds_max[0] - bounds_min[0]) / (nx - 1),
        (bounds_max[1] - bounds_min[1]) / (ny - 1),
        (bounds_max[2] - bounds_min[2]) / (nz - 1),
    )
    verts, faces, _, _ = marching_cubes(vol, level=0.0, spacing=spacing)
    verts = verts.astype(np.float32) + np.array(bounds_min, dtype=np.float32)
    faces = faces[:, [0, 2, 1]].astype(np.uint32)
    if smooth_iters > 0:
        verts = taubin_smooth(verts, faces, iterations=smooth_iters)
    norms = compute_vertex_normals(verts, faces)
    c = verts.mean(axis=0)
    if np.mean(np.sum((verts - c) * norms, axis=1)) < 0:
        faces = faces[:, [0, 2, 1]]
        norms = compute_vertex_normals(verts, faces)
    uvs = triplanar_uvs(verts, norms, scale=uv_scale)
    return verts, faces, norms, uvs


def loft_rings(rings: np.ndarray, closed_ring=True, cap_ends=True):
    rows, cols, _ = rings.shape
    v_list, uv_list, idx = [], [], []
    r_cols = cols + 1 if closed_ring else cols
    for r in range(rows):
        vv = r / max(1, rows - 1)
        for c in range(r_cols):
            v_list.append(rings[r, c % cols])
            uv_list.append([c / max(1, cols if closed_ring else cols - 1), vv])
    for r in range(rows - 1):
        for c in range(cols if closed_ring else cols - 1):
            a = r * r_cols + c
            b = a + 1
            d = (r + 1) * r_cols + c
            e = d + 1
            idx.extend([[a, d, b], [b, d, e]])
    if cap_ends and closed_ring:
        s_idx = len(v_list)
        v_list.append(rings[0].mean(axis=0))
        uv_list.append([0.5, 0.0])
        for c in range(cols):
            idx.append([s_idx, c, c + 1])
        e_idx = len(v_list)
        v_list.append(rings[-1].mean(axis=0))
        uv_list.append([0.5, 1.0])
        base = (rows - 1) * r_cols
        for c in range(cols):
            idx.append([e_idx, base + c + 1, base + c])
    verts = np.array(v_list, dtype=np.float32)
    faces = np.array(idx, dtype=np.uint32)
    uvs = np.array(uv_list, dtype=np.float32)
    norms = compute_vertex_normals(verts, faces)
    return verts, faces, norms, uvs


def make_superellipse_bevel_box(wx, wy, wz, bevel=0.05, center=(0, 0, 0), rows=18, cols=32, power=0.22):
    rings = np.zeros((rows, cols, 3), dtype=np.float32)
    hx, hy, hz = wx * 0.5, wy * 0.5, wz * 0.5
    bx, by, bz = min(bevel, hx * 0.45), min(bevel, hy * 0.45), min(bevel, hz * 0.45)
    for r in range(rows):
        phi = -0.5 * math.pi + math.pi * (r / (rows - 1))
        sy, cy = math.sin(phi), max(1e-4, math.cos(phi))
        y = np.sign(sy) * (abs(sy) ** power) * (hy - by) + sy * by
        for c in range(cols):
            th = 2.0 * math.pi * (c / cols)
            ct, st = math.cos(th), math.sin(th)
            x = cy * (np.sign(ct) * (abs(ct) ** power) * (hx - bx) + ct * bx)
            z = cy * (np.sign(st) * (abs(st) ** power) * (hz - bz) + st * bz)
            rings[r, c] = [x + center[0], y + center[1], z + center[2]]
    return loft_rings(rings)


def tube_along(pts: np.ndarray, radii: np.ndarray, cols: int = 16, cap_ends: bool = True):
    rows = len(pts)
    rings = np.zeros((rows, cols, 3), dtype=np.float32)
    up_ref = np.array([0.0, 1.0, 0.0])
    for r in range(rows):
        tang = pts[1] - pts[0] if r == 0 else (pts[-1] - pts[-2] if r == rows - 1 else pts[r + 1] - pts[r - 1])
        tn = np.linalg.norm(tang)
        tang = tang / tn if tn > 1e-8 else np.array([0.0, 1.0, 0.0])
        ref = up_ref if abs(np.dot(tang, up_ref)) < 0.92 else np.array([0.0, 0.0, 1.0])
        side = np.cross(tang, ref)
        side /= max(np.linalg.norm(side), 1e-8)
        up = np.cross(side, tang)
        up /= max(np.linalg.norm(up), 1e-8)
        rad = float(radii[r])
        for c in range(cols):
            th = 2.0 * math.pi * (c / cols)
            rings[r, c] = pts[r] + side * (math.cos(th) * rad) + up * (math.sin(th) * rad)
    return loft_rings(rings, closed_ring=True, cap_ends=cap_ends)


def combine(parts):
    v_l, f_l, n_l, uv_l = [], [], [], []
    off = 0
    for v, f, n, uv in parts:
        v_l.append(v.astype(np.float32))
        f_l.append((f + off).astype(np.uint32))
        n_l.append(n.astype(np.float32))
        uv_l.append(uv.astype(np.float32))
        off += len(v)
    return np.vstack(v_l), np.vstack(f_l), np.vstack(n_l), np.vstack(uv_l)


def transform_mesh(mesh, translate=(0, 0, 0), rot_axis=None, rot_deg=0.0, scale=(1, 1, 1)):
    v, f, n, uv = [x.copy() for x in mesh]
    v *= np.array(scale, dtype=np.float32)
    n /= np.array(scale, dtype=np.float32)
    if rot_axis is not None and abs(rot_deg) > 1e-6:
        ax = np.array(rot_axis, dtype=np.float64)
        ax /= np.linalg.norm(ax)
        th = math.radians(rot_deg)
        K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]])
        R = np.eye(3) + math.sin(th) * K + (1 - math.cos(th)) * (K @ K)
        v = v @ R.T
        n = n @ R.T
    v += np.array(translate, dtype=np.float32)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-8)
    return v.astype(np.float32), f, n.astype(np.float32), uv


def node(name, mesh, mat_name, color, metallic=0.1, roughness=0.6, ground_y=None, ao=0.40):
    v, f, n, uv = mesh
    return {
        "name": name, "verts": v.astype(np.float32), "faces": f.astype(np.uint32),
        "normals": n.astype(np.float32), "uvs": uv.astype(np.float32),
        "ao_colors": bake_cavity_ao(v, n, ground_y=ground_y, strength=ao),
        "material": {"name": mat_name, "baseColor": list(color), "metallic": float(metallic), "roughness": float(roughness)},
    }


def write_glb(filepath: str, nodes_spec: list) -> int:
    bin_chunks = bytearray()
    buffer_views, accessors, materials, meshes, nodes = [], [], [], [], []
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
        mat_idx = len(materials)
        materials.append({
            "name": m["name"], "doubleSided": False,
            "pbrMetallicRoughness": {
                "baseColorFactor": m["baseColor"], "metallicFactor": m["metallic"], "roughnessFactor": m["roughness"],
            },
        })
        mesh_idx = len(meshes)
        meshes.append({
            "name": ns["name"] + "_Mesh",
            "primitives": [{"attributes": {"POSITION": acc_pos, "NORMAL": acc_nrm, "TEXCOORD_0": acc_uv, "COLOR_0": acc_col}, "indices": acc_idx, "material": mat_idx, "mode": 4}],
        })
        nodes.append({"name": ns["name"], "mesh": mesh_idx})

    gltf = {
        "asset": {"version": "2.0", "generator": "Top1-Kairos-V15-Pure-Python-SDF-Compiler"},
        "scene": 0, "scenes": [{"name": "RootScene", "nodes": list(range(len(nodes)))}],
        "nodes": nodes, "meshes": meshes, "materials": materials,
        "accessors": accessors, "bufferViews": buffer_views, "buffers": [{"byteLength": len(bin_chunks)}],
    }
    jb = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(jb) % 4:
        jb += b" "
    total_len = 12 + 8 + len(jb) + 8 + len(bin_chunks)
    with open(filepath, "wb") as fh:
        fh.write(struct.pack("<III", 0x46546C67, 2, total_len))
        fh.write(struct.pack("<II", len(jb), 0x4E4F534A))
        fh.write(jb)
        fh.write(struct.pack("<II", len(bin_chunks), 0x004E4942))
        fh.write(bin_chunks)
    print(f"  [GLB] {os.path.basename(filepath):26s} -> {total_v:7,d} verts | {os.path.getsize(filepath)/1e6:.2f} MB")
    return total_v


# =============================================================================
# Walker Hip Layout (shared with JS via world_manifest.json)
# Body local: +X forward, +Y up, +Z starboard (walker's left on screen)
# =============================================================================
HIPS_LOCAL = [
    [2.6, -0.7, 1.9],   # 0 front-starboard
    [2.6, -0.7, -1.9],  # 1 front-port
    [0.0, -0.9, 2.15],  # 2 mid-starboard
    [0.0, -0.9, -2.15], # 3 mid-port
    [-2.6, -0.7, 1.9],  # 4 rear-starboard
    [-2.6, -0.7, -1.9], # 5 rear-port
]
UPPER_LEN = 7.2
LOWER_LEN = 8.0


# =============================================================================
# ASSET 1: Walker Chassis (SDF thorax + fins + visor + reactor + 6 coxa sockets)
# =============================================================================
def build_walker_chassis():
    def hull_sdf(X, Y, Z):
        # Smooth-union segmented insectoid carapace facing +X
        d = sd_ellipsoid(X, Y, Z, (0.0, 0.0, 0.0), (3.8, 1.55, 2.25))
        d = smin(d, sd_ellipsoid(X, Y, Z, (2.5, -0.15, 0.0), (2.0, 1.25, 1.95)), k=0.55)
        d = smin(d, sd_ellipsoid(X, Y, Z, (-2.4, 0.25, 0.0), (2.1, 1.45, 2.05)), k=0.55)
        # Flatten belly slightly & carve dorsal panel groove + visor slot
        d = smax(d, -(Y + 1.35), k=0.25)
        visor_cut = sd_round_box(X, Y, Z, (4.15, 0.12, 0.0), (0.55, 0.28, 1.45), r=0.12)
        d = smax(d, -visor_cut, k=0.06)
        # Side armour seam grooves
        for sx in (-1.3, 0.9):
            seam = sd_torus_y(X, Y, Z, (sx, 0.0, 0.0), 2.18, 0.07)
            d = smax(d, -seam, k=0.04)
        # Six coxa ball sockets smooth-unioned underneath
        for hp in HIPS_LOCAL:
            ball = sd_ellipsoid(X, Y, Z, hp, (0.85, 0.80, 0.85))
            neck = sd_capsule(X, Y, Z, (hp[0] * 0.82, hp[1] + 0.5, hp[2] * 0.72), hp, 0.65, 0.72)
            d = smin(d, smin(ball, neck, k=0.25), k=0.35)
        return d

    hull = extract_sdf((-4.8, -2.3, -3.2), (4.9, 2.1, 3.2), (112, 52, 72), hull_sdf, smooth_iters=3, uv_scale=0.35)

    # Dorsal heat-sink radiator fins (7 swept bevelled blades)
    fins = []
    for i in range(7):
        fx = -2.4 + i * 0.72
        fh = 0.85 + 0.35 * math.sin((i / 6.0) * math.pi)
        fin = make_superellipse_bevel_box(0.18, fh, 2.4 - abs(i - 3) * 0.18, bevel=0.05, center=(fx, 1.55 + fh * 0.35, 0.0), rows=8, cols=16)
        fin = transform_mesh(fin, rot_axis=(0, 0, 1), rot_deg=14.0)
        fins.append(fin)

    # Recessed gold sensor visor + 3 optical lenses inside the front slot
    visor = make_superellipse_bevel_box(0.22, 0.34, 2.65, bevel=0.06, center=(3.86, 0.12, 0.0), rows=8, cols=24)
    lenses = []
    for lz in (-0.82, 0.0, 0.82):
        pts = np.array([[3.92, 0.12, lz], [4.08, 0.12, lz], [4.16, 0.12, lz]])
        rad = np.array([0.26, 0.24, 0.05])
        lenses.append(tube_along(pts, rad, cols=20))

    # Ventral reactor torus (horizontal under belly)
    rows, cols = 12, 64
    rings = np.zeros((rows, cols, 3), dtype=np.float32)
    for r in range(rows):
        a = 2 * math.pi * r / rows
        for c in range(cols):
            b = 2 * math.pi * c / cols
            R = 1.15 + 0.16 * math.cos(a)
            rings[r, c] = [R * math.cos(b) + 0.2, -1.42 + 0.16 * math.sin(a), R * math.sin(b)]
    reactor = loft_rings(rings, closed_ring=True, cap_ends=False)

    return [
        node("Chassis_Hull", hull, "walker_titanium", (0.20, 0.21, 0.24, 1.0), metallic=0.78, roughness=0.32, ao=0.46),
        node("Chassis_Fins", combine(fins), "walker_dark_alloy", (0.10, 0.11, 0.13, 1.0), metallic=0.82, roughness=0.38),
        node("Sensor_Visor", visor, "walker_visor_glow", (1.0, 0.55, 0.16, 1.0), metallic=0.2, roughness=0.18),
        node("Sensor_Lenses", combine(lenses), "walker_lens", (0.95, 0.72, 0.32, 1.0), metallic=0.9, roughness=0.08),
        node("Reactor_Core", reactor, "walker_reactor_glow", (1.0, 0.62, 0.22, 1.0), metallic=0.1, roughness=0.25),
    ]


# =============================================================================
# ASSET 2: Walker Leg Parts (built along +Y from joint at y=0 to y=L)
# =============================================================================
def build_walker_legs():
    # Femur: curved armoured exoskeleton from hip (0,0,0) to knee (0, UPPER_LEN, 0)
    rows, cols = 30, 20
    rings = np.zeros((rows, cols, 3), dtype=np.float32)
    for r in range(rows):
        u = r / (rows - 1)
        y = u * UPPER_LEN
        bow = 0.42 * math.sin(u * math.pi)
        taper = 0.62 * (1.0 - u) + 0.42 * u + 0.22 * math.exp(-((u - 0.22) / 0.18) ** 2)
        for c in range(cols):
            th = 2 * math.pi * c / cols
            # Hexagonal-ish armoured cross section
            facet = 1.0 + 0.08 * math.cos(6 * th)
            rings[r, c] = [bow + math.cos(th) * taper * facet, y, math.sin(th) * taper * 0.82 * facet]
    femur_shell = loft_rings(rings)
    # Hip & knee condyle spheres + hydraulic outer cylinder
    hip_ball = make_superellipse_bevel_box(1.35, 1.35, 1.35, bevel=0.62, center=(0, 0, 0), rows=12, cols=20, power=1.0)
    knee_ball = make_superellipse_bevel_box(0.96, 0.96, 1.15, bevel=0.44, center=(0, UPPER_LEN, 0), rows=12, cols=20, power=1.0)
    cyl_pts = np.array([[0.72, 0.8, 0.0], [0.85, 2.2, 0.0], [0.55, 4.4, 0.0], [0.35, 5.6, 0.0]])
    cyl_rad = np.array([0.24, 0.24, 0.22, 0.22])
    femur_cyl = tube_along(cyl_pts, cyl_rad, cols=12)
    femur_dark = combine([hip_ball, knee_ball, femur_cyl])
    rod_pts = np.array([[0.35, 5.3, 0.0], [0.12, UPPER_LEN - 0.2, 0.0]])
    femur_rod = tube_along(rod_pts, np.array([0.12, 0.12]), cols=12)

    # Tibia: twin-bladed tapered lower strut from knee (0,0,0) down to ankle (0, LOWER_LEN, 0)
    rows_t = 30
    rings_t = np.zeros((rows_t, cols, 3), dtype=np.float32)
    for r in range(rows_t):
        u = r / (rows_t - 1)
        y = u * LOWER_LEN
        bow = -0.30 * math.sin(u * math.pi)
        taper = 0.44 * (1.0 - u) + 0.18 * u
        for c in range(cols):
            th = 2 * math.pi * c / cols
            # Diamond blade profile
            dx = math.cos(th) * taper * 0.72
            dz = math.sin(th) * taper * 1.25
            rings_t[r, c] = [bow + dx, y, dz]
    tibia_blade = loft_rings(rings_t)
    piston_l = tube_along(np.array([[0.0, 0.3, 0.52], [0.0, 3.4, 0.34], [0.0, 5.2, 0.22]]), np.array([0.15, 0.15, 0.12]), cols=10)
    piston_r = tube_along(np.array([[0.0, 0.3, -0.52], [0.0, 3.4, -0.34], [0.0, 5.2, -0.22]]), np.array([0.15, 0.15, 0.12]), cols=10)
    ankle_joint = make_superellipse_bevel_box(0.55, 0.55, 0.72, bevel=0.25, center=(0, LOWER_LEN, 0), rows=10, cols=16, power=1.0)
    tibia_dark = combine([piston_l, piston_r, ankle_joint])
    tibia_rods = combine([
        tube_along(np.array([[0.0, 5.0, 0.22], [0.0, LOWER_LEN - 0.25, 0.14]]), np.array([0.075, 0.075]), cols=8),
        tube_along(np.array([[0.0, 5.0, -0.22], [0.0, LOWER_LEN - 0.25, -0.14]]), np.array([0.075, 0.075]), cols=8),
    ])

    # Talon foot: 3 splayed claw toes at origin (ankle), tips touching y = -0.85
    toes = []
    for ang_deg in (-55, 0, 55):
        a = math.radians(ang_deg)
        pts = np.array([
            [0.0, 0.05, 0.0],
            [math.cos(a) * 0.55, -0.28, math.sin(a) * 0.55],
            [math.cos(a) * 1.05, -0.62, math.sin(a) * 1.05],
            [math.cos(a) * 1.35, -0.85, math.sin(a) * 1.35],
        ])
        rad = np.array([0.28, 0.24, 0.15, 0.02])
        toes.append(tube_along(pts, rad, cols=12))
    pad = make_superellipse_bevel_box(0.85, 0.42, 0.85, bevel=0.19, center=(0, -0.12, 0), rows=8, cols=16)
    talon = combine(toes + [pad])

    return [
        node("Femur_Shell", femur_shell, "walker_titanium", (0.22, 0.23, 0.26, 1.0), metallic=0.78, roughness=0.30),
        node("Femur_Joints", femur_dark, "walker_dark_alloy", (0.09, 0.10, 0.12, 1.0), metallic=0.85, roughness=0.34),
        node("Femur_PistonRod", femur_rod, "walker_chrome", (0.78, 0.80, 0.84, 1.0), metallic=0.98, roughness=0.12),
        node("Tibia_Blade", tibia_blade, "walker_titanium", (0.20, 0.21, 0.24, 1.0), metallic=0.78, roughness=0.30),
        node("Tibia_Joints", tibia_dark, "walker_dark_alloy", (0.09, 0.10, 0.12, 1.0), metallic=0.85, roughness=0.34),
        node("Tibia_PistonRods", tibia_rods, "walker_chrome", (0.80, 0.82, 0.86, 1.0), metallic=0.98, roughness=0.10),
        node("Foot_Talon", talon, "walker_dark_alloy", (0.12, 0.12, 0.14, 1.0), metallic=0.82, roughness=0.38, ground_y=-0.85),
    ]


# =============================================================================
# ASSET 3: 24 m Monolith with SDF-carved glyph channels + Emissive inlays + Halo
# Local origin at monolith base center (x=0, y=0, z=0); slab rises y=0..24
# =============================================================================
GLYPH_Y = [3.2, 5.6, 8.4, 11.2, 14.0, 16.8, 19.4, 21.6]


def build_monolith_halo():
    def slab_sdf(X, Y, Z):
        # Tapered ancient basalt slab: wider at foot, 24 m tall, 6.4 m wide, 2.2 m thick
        taper = 1.0 - 0.10 * np.clip(Y / 24.0, 0.0, 1.0)
        d = sd_round_box(X, Y, Z, (0.0, 11.8, 0.0), (3.2 * taper, 12.0, 1.1), r=0.16)
        # Fractured rocky skirt at the base (smooth union of angular lumps)
        skirt = sd_ellipsoid(X, Y, Z, (0.0, 0.2, 0.0), (4.6, 1.8, 2.5))
        skirt2 = sd_ellipsoid(X, Y, Z, (1.8, 0.4, 0.6), (2.6, 1.5, 1.8))
        d = smin(d, smin(skirt, skirt2, k=0.4), k=0.45)
        # Carve central vertical channels 0.22 m deep on BOTH +Z and -Z faces (slab stays monolithic!)
        for side in (-1.0, 1.0):
            chan = sd_round_box(X, Y, Z, (0.0, 12.4, side * 1.06), (0.24, 10.6, 0.24), r=0.04)
            d = smax(d, -chan, k=0.03)
        # Carve horizontal rune notches across both faces at staggered widths
        for idx, gy in enumerate(GLYPH_Y):
            w = 1.15 + 0.55 * ((idx * 7) % 3)
            for side in (-1.0, 1.0):
                notch = sd_round_box(X, Y, Z, (0.0, gy, side * 1.06), (w, 0.13, 0.24), r=0.04)
                d = smax(d, -notch, k=0.03)
                tick = sd_round_box(X, Y, Z, ((-1) ** idx * w * 0.55, gy + 0.52, side * 1.06), (0.11, 0.38, 0.23), r=0.03)
                d = smax(d, -tick, k=0.03)
        # Subtle eroded edge chips near base only
        chip = 0.06 * np.sin(X * 2.4 + Y * 1.3) * np.sin(Z * 3.1 - Y * 1.9) * np.clip(1.0 - Y / 6.0, 0.0, 1.0)
        return d + chip

    slab = extract_sdf((-5.2, -1.8, -2.6), (5.2, 24.2, 2.6), (80, 184, 56), slab_sdf, smooth_iters=1, uv_scale=0.25)

    # Emissive gold inlays recessed INSIDE front/back carved channels (floor at |z| ≈ 0.82 -> inlay centre ±0.84)
    inlays = []
    for side in (-1.0, 1.0):
        spine = make_superellipse_bevel_box(0.22, 20.4, 0.06, bevel=0.015, center=(0.0, 12.4, side * 0.85), rows=20, cols=10)
        inlays.append(spine)
        for idx, gy in enumerate(GLYPH_Y):
            w = 1.15 + 0.55 * ((idx * 7) % 3)
            bar = make_superellipse_bevel_box(w * 1.88, 0.11, 0.06, bevel=0.015, center=(0.0, gy, side * 0.85), rows=4, cols=12)
            inlays.append(bar)

    # Segmented gyroscopic outer halo ring (radius 6.4 m) in local XY plane (vertical ring!)
    # 24 machined arc segments with tiny expansion gaps
    seg_parts = []
    glow_parts = []
    for s in range(24):
        a0 = 2 * math.pi * (s + 0.035) / 24
        a1 = 2 * math.pi * (s + 0.965) / 24
        pts = np.array([[6.4 * math.cos(a0 + (a1 - a0) * k / 8), 6.4 * math.sin(a0 + (a1 - a0) * k / 8), 0.0] for k in range(9)])
        rad = np.full(9, 0.26 if s % 3 else 0.34)
        seg_parts.append(tube_along(pts, rad, cols=10, cap_ends=True))
        # Inner luminous band
        gpts = np.array([[6.02 * math.cos(a0 + (a1 - a0) * k / 8), 6.02 * math.sin(a0 + (a1 - a0) * k / 8), 0.0] for k in range(9)])
        glow_parts.append(tube_along(gpts, np.full(9, 0.07), cols=6, cap_ends=True))
    halo_outer = combine(seg_parts)
    halo_glow = combine(glow_parts)

    return [
        node("Monolith_Slab", slab, "monolith_basalt", (0.13, 0.11, 0.12, 1.0), metallic=0.22, roughness=0.58, ground_y=0.0, ao=0.48),
        node("Monolith_Glyphs", combine(inlays), "monolith_glyphs", (1.0, 0.62, 0.20, 1.0), metallic=0.3, roughness=0.25),
        node("Halo_Outer", halo_outer, "halo_alloy", (0.36, 0.30, 0.24, 1.0), metallic=0.88, roughness=0.24),
        node("Halo_Glow", halo_glow, "halo_glow", (1.0, 0.68, 0.26, 1.0), metallic=0.1, roughness=0.2),
    ]


# =============================================================================
# ASSET 4: Orbital Survey Probe (Kapton bus + parabolic dish + PV wings + RTG)
# Local origin at bus center, solar span along X = 3.2 m
# =============================================================================
def build_orbital_probe():
    bus = make_superellipse_bevel_box(0.72, 0.62, 0.72, bevel=0.09, center=(0, 0, 0), rows=14, cols=8, power=0.18)
    bus = transform_mesh(bus, rot_axis=(0, 1, 0), rot_deg=22.5)
    bus2 = make_superellipse_bevel_box(0.80, 0.14, 0.80, bevel=0.03, center=(0, 0.24, 0), rows=6, cols=8, power=0.18)
    bus3 = make_superellipse_bevel_box(0.80, 0.14, 0.80, bevel=0.03, center=(0, -0.24, 0), rows=6, cols=8, power=0.18)
    kapton = combine([bus, bus2, bus3])

    # Compact Cassegrain parabolic dish (lathe, radius 0.38 m) mounted obliquely so gold bus stays visible
    rows, cols = 14, 36
    rings = np.zeros((rows, cols, 3), dtype=np.float32)
    for r in range(rows):
        rad = 0.035 + 0.345 * (r / (rows - 1))
        z = 0.34 + 0.22 * (rad / 0.38) ** 2
        for c in range(cols):
            th = 2 * math.pi * c / cols
            rings[r, c] = [rad * math.cos(th), rad * math.sin(th), z]
    v1, f1, n1, uv1 = loft_rings(rings, closed_ring=True, cap_ends=False)
    dish_front = (v1, f1, n1, uv1)
    dish_back = (v1 + np.array([0, 0, -0.018], dtype=np.float32), f1[:, [0, 2, 1]], -n1, uv1)
    feed = tube_along(np.array([[0, 0, 0.36], [0, 0, 0.78]]), np.array([0.018, 0.014]), cols=8)
    feed_horn = make_superellipse_bevel_box(0.07, 0.07, 0.10, bevel=0.02, center=(0, 0, 0.78), rows=6, cols=12)
    # 3 slim tripod struts across dish face give crisp spacecraft scale detail
    struts = []
    for sa in (0, 120, 240):
        ar = math.radians(sa)
        struts.append(tube_along(np.array([[0.34 * math.cos(ar), 0.34 * math.sin(ar), 0.54], [0, 0, 0.77]]), np.array([0.010, 0.008]), cols=6))
    dish = combine([dish_front, dish_back, feed, feed_horn] + struts)
    dish = transform_mesh(dish, translate=(-0.18, 0.26, 0.0), rot_axis=(1, 0, 0), rot_deg=-58.0)
    dish = transform_mesh(dish, rot_axis=(0, 1, 0), rot_deg=28.0)

    # Solar wings (left/right) with physical cell grid ribs
    wing_parts = []
    for side in (-1.0, 1.0):
        boom = tube_along(np.array([[side * 0.35, 0, 0], [side * 0.72, 0, 0]]), np.array([0.035, 0.035]), cols=8)
        wing_parts.append(boom)
        panel = make_superellipse_bevel_box(0.96, 0.025, 0.56, bevel=0.008, center=(side * 1.18, 0, 0), rows=4, cols=12)
        wing_parts.append(panel)
        # Cell divider ribs (4 columns x 2 rows) give crisp specular grid detail
        for ci in range(1, 4):
            rx = side * (0.70 + ci * 0.24)
            rib = make_superellipse_bevel_box(0.012, 0.032, 0.55, bevel=0.003, center=(rx, 0, 0), rows=3, cols=8)
            wing_parts.append(rib)
        mid_rib = make_superellipse_bevel_box(0.95, 0.032, 0.012, bevel=0.003, center=(side * 1.18, 0, 0), rows=3, cols=8)
        wing_parts.append(mid_rib)

    # RTG finned cylinder boom extending -X/-Y (core rod connects every fin solidly)
    rtg_start = np.array([-0.84, -0.52, -0.22])
    rtg_end = np.array([-1.24, -0.72, -0.22])
    rtg_parts = [
        tube_along(np.array([[-0.3, -0.18, -0.1], rtg_start]), np.array([0.028, 0.028]), cols=8),
        tube_along(np.array([rtg_start, rtg_end]), np.array([0.065, 0.065]), cols=12),
    ]
    for k in range(8):
        cpos = rtg_start + (rtg_end - rtg_start) * (k / 7.0)
        fin = make_superellipse_bevel_box(0.28, 0.28, 0.018, bevel=0.006, center=(0, 0, 0), rows=4, cols=8, power=0.35)
        # Orient fin plane perpendicular to RTG axis
        fin = transform_mesh(fin, rot_axis=(1, 0, 0), rot_deg=90.0)
        fin = transform_mesh(fin, rot_axis=(0, 1, 0), rot_deg=-63.0)
        fin = transform_mesh(fin, translate=tuple(cpos))
        rtg_parts.append(fin)
    mast = tube_along(np.array([[0, 0.3, 0], [0.12, 1.05, -0.1]]), np.array([0.016, 0.008]), cols=6)

    return [
        node("Probe_Kapton", kapton, "probe_kapton", (0.85, 0.56, 0.14, 1.0), metallic=0.88, roughness=0.22),
        node("Probe_Dish", dish, "probe_dish", (0.88, 0.88, 0.86, 1.0), metallic=0.75, roughness=0.16),
        node("Probe_SolarWings", combine(wing_parts), "probe_solar", (0.05, 0.10, 0.26, 1.0), metallic=0.72, roughness=0.18),
        node("Probe_RTG_Mast", combine(rtg_parts + [mast]), "probe_alloy", (0.42, 0.44, 0.48, 1.0), metallic=0.85, roughness=0.30),
    ]


# =============================================================================
# ASSET 5: Domain-Warped Stratified Canyon Mesas + River Boulders
# =============================================================================
def fbm2(x, y, octaves=5, seed=0):
    rng = np.random.default_rng(seed)
    val = np.zeros_like(x, dtype=np.float64)
    amp, freq = 0.5, 1.0
    for _ in range(octaves):
        # Smooth value noise via random grid + gaussian blur / bilinear interp
        gsize = int(8 * freq) + 3
        grid = rng.random((gsize + 2, gsize + 2))
        grid = gaussian_filter(grid, sigma=0.65, mode="wrap")
        xi = (np.mod(x * freq, 1.0) * gsize)
        yi = (np.mod(y * freq, 1.0) * gsize)
        x0 = np.floor(xi).astype(int)
        y0 = np.floor(yi).astype(int)
        fx = xi - x0
        fy = yi - y0
        fx = fx * fx * (3 - 2 * fx)
        fy = fy * fy * (3 - 2 * fy)
        v = (grid[x0, y0] * (1 - fx) * (1 - fy) + grid[x0 + 1, y0] * fx * (1 - fy)
             + grid[x0, y0 + 1] * (1 - fx) * fy + grid[x0 + 1, y0 + 1] * fx * fy)
        val += amp * (v * 2.0 - 1.0)
        amp *= 0.5
        freq *= 2.03
    return val


def make_mesa(seed: int, radius: float = 18.0, height: float = 48.0):
    # Radial heightfield column with flat-ish top cap -> watertight polar mesh
    n_ang = 72
    n_rad = 22
    n_h = 42
    th = np.linspace(0, 2 * math.pi, n_ang, endpoint=False)
    verts_top = []
    # Build side wall rings from y=0 to top profile
    side_rings = []
    top_heights = height + 2.2 * fbm2(np.cos(th) * 0.7 + seed, np.sin(th) * 0.7, octaves=4, seed=seed)
    for j in range(n_h):
        v = j / (n_h - 1)
        ring = []
        for i, t in enumerate(th):
            h_top = top_heights[i]
            y = v * h_top
            # Horizontal sedimentary strata terraces (clean Monument-Valley cliff ledges)
            strata = 0.022 * np.tanh(4.0 * np.sin(y * 0.55 + seed))
            # Broad vertical erosion flutes (low angular frequency so silhouettes read as sheer cliffs)
            ct, st = math.cos(t), math.sin(t)
            flute = float(fbm2(np.array([ct * 0.9 + seed * 0.3]), np.array([st * 0.9 + y * 0.008]), octaves=3, seed=seed + 11)[0])
            talus = 0.34 * math.exp(-v * 6.5)  # wide debris apron at foot
            talus += 0.10 * (1.0 - v) ** 2
            crown = 0.045 * math.exp(-((1.0 - v) / 0.06) ** 2)  # resistant caprock overhang lip
            r = radius * (0.90 + talus + crown + 0.075 * flute + strata * (0.3 + 0.7 * v))
            ring.append([r * ct, y, r * st])
        side_rings.append(ring)
    # Add top cap rings converging to center
    for k in range(1, n_rad + 1):
        frac = 1.0 - k / (n_rad + 1)
        ring = []
        for i, t in enumerate(th):
            r_edge = side_rings[-1][i]
            x = r_edge[0] * frac
            z = r_edge[2] * frac
            # Blend edge height smoothly into a flat caprock plateau so no radial spikes appear
            edge_blend = smooth_cap = (1.0 - frac) ** 2
            y_top = top_heights[i] * frac + (height + 0.4) * (1.0 - frac)
            bump = (1.0 - frac ** 2) * 0.35 * fbm2(np.array([x * 0.04 + seed]), np.array([z * 0.04]), octaves=2, seed=seed + 5)[0]
            ring.append([x, y_top + bump, z])
        side_rings.append(ring)
    rings = np.array(side_rings, dtype=np.float32)
    mesh = loft_rings(rings, closed_ring=True, cap_ends=True)
    return mesh


def build_canyon_mesas():
    m1 = make_mesa(3, radius=16.0, height=52.0)
    m2 = make_mesa(17, radius=22.0, height=64.0)
    m3 = make_mesa(29, radius=12.0, height=38.0)
    boulders = []
    rng = np.random.default_rng(902)
    for k in range(5):
        b = make_superellipse_bevel_box(2.2, 1.4, 1.8, bevel=0.62, center=(0, 0.35, 0), rows=10, cols=18, power=0.85)
        v, f, n, uv = b
        v = v + rng.normal(0, 0.10, size=v.shape).astype(np.float32)
        n = compute_vertex_normals(v, f)
        uv = triplanar_uvs(v, n, scale=0.4)
        boulders.append((f"boulder_{k}", (v, f, n, uv)))
    specs = [
        node("Mesa_A", m1, "canyon_strata", (0.46, 0.30, 0.25, 1.0), metallic=0.02, roughness=0.86, ground_y=0.0, ao=0.52),
        node("Mesa_B", m2, "canyon_strata", (0.42, 0.28, 0.24, 1.0), metallic=0.02, roughness=0.88, ground_y=0.0, ao=0.52),
        node("Mesa_C", m3, "canyon_strata", (0.50, 0.34, 0.28, 1.0), metallic=0.02, roughness=0.85, ground_y=0.0, ao=0.50),
    ]
    for bname, bmesh in boulders:
        specs.append(node(bname, bmesh, "canyon_basalt_boulder", (0.20, 0.17, 0.17, 1.0), metallic=0.06, roughness=0.62, ao=0.45))
    return specs


# =============================================================================
# Canyon Terrain Heightfield + Geological Albedo / Normal Maps (NumPy + PIL)
# =============================================================================
def river_center_x(z):
    return 3.2 * np.sin(z * 0.024)


def canyon_height_fn(x, z):
    cx = river_center_x(z)
    dx = np.abs(x - cx)
    # Carved meandering river channel (bed at -1.1 m, water at y=0)
    channel = -1.15 * np.exp(-((dx / 10.5) ** 2))
    # Smooth banks rising to valley floor (~1.8 m) then steep canyon walls past |dx|>24
    bank = 2.1 * (1.0 - np.exp(-((dx / 15.0) ** 2)))
    wall_t = np.clip((dx - 24.0) / 30.0, 0.0, 1.0)
    walls = 34.0 * (wall_t ** 1.45)
    # Distant rising canyon rim toward -Z, leaving a central saddle notch at x~0
    far_t = np.clip((-z - 55.0) / 95.0, 0.0, 1.0)
    notch = 1.0 - 0.72 * np.exp(-((x / 18.0) ** 2))
    rim = 26.0 * (far_t ** 1.3) * notch
    # Domain-warped geological relief
    wx = x + 5.0 * fbm2(x * 0.015, z * 0.015, octaves=3, seed=71)
    wz = z + 5.0 * fbm2(x * 0.015 + 9.2, z * 0.015, octaves=3, seed=83)
    detail = (1.4 + 4.5 * wall_t) * fbm2(wx * 0.035, wz * 0.035, octaves=5, seed=19)
    micro = 0.18 * fbm2(x * 0.32, z * 0.32, octaves=3, seed=5) * np.clip((dx - 7.0) / 8.0, 0.0, 1.0)
    strata = 0.55 * np.sin((bank + walls + rim) * 0.9) * wall_t
    return channel + bank + walls + rim + detail + micro + strata


def build_terrain_and_textures():
    N = 257
    xs = np.linspace(-150.0, 150.0, N, dtype=np.float32)
    zs = np.linspace(-230.0, 90.0, N, dtype=np.float32)
    X, Z = np.meshgrid(xs, zs, indexing="xy")  # shape (N, N): row=z, col=x
    H = canyon_height_fn(X, Z).astype(np.float32)
    H.tofile(os.path.join(OUT_DIR, "canyon_height.bin"))

    # Tileable 512x512 rock micro-normal + roughness/grain albedo variation
    S = 512
    yy, xx = np.meshgrid(np.linspace(0, 1, S, endpoint=False), np.linspace(0, 1, S, endpoint=False), indexing="ij")
    h_micro = (
        0.55 * fbm2(xx * 4, yy * 4, octaves=6, seed=101)
        + 0.25 * fbm2(xx * 12, yy * 12, octaves=4, seed=202)
        + 0.12 * np.sin(yy * 2 * math.pi * 24 + 2.2 * fbm2(xx * 3, yy * 3, octaves=3, seed=303))
    )
    # Wrap edges smoothly for tileability
    h_micro = gaussian_filter(h_micro, sigma=0.6, mode="wrap")
    gy, gx = np.gradient(h_micro)
    strength = 5.5
    nx = -gx * strength
    ny = -gy * strength
    nz = np.ones_like(nx)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    nrm = np.stack([(nx / ln * 0.5 + 0.5), (ny / ln * 0.5 + 0.5), (nz / ln * 0.5 + 0.5)], axis=-1)
    Image.fromarray((np.clip(nrm, 0, 1) * 255).astype(np.uint8)).save(os.path.join(OUT_DIR, "rock_detail_normal.jpg"), quality=92)

    grain = np.clip(0.72 + 0.28 * (h_micro - h_micro.min()) / (h_micro.max() - h_micro.min() + 1e-6), 0, 1)
    grain_rgb = np.stack([grain, grain * 0.97, grain * 0.94], axis=-1)
    Image.fromarray((grain_rgb * 255).astype(np.uint8)).save(os.path.join(OUT_DIR, "rock_grain.jpg"), quality=90)

    # 1024x1024 stratified rose-sandstone canyon albedo matching world heightfield UVs
    A = 1024
    ax = np.linspace(-150.0, 150.0, A, dtype=np.float32)
    az = np.linspace(-230.0, 90.0, A, dtype=np.float32)
    AX, AZ = np.meshgrid(ax, az, indexing="xy")
    AH = canyon_height_fn(AX, AZ)
    gyH, gxH = np.gradient(AH, az[1] - az[0], ax[1] - ax[0])
    slope = np.sqrt(gxH ** 2 + gyH ** 2)
    band = 0.5 + 0.5 * np.sin(AH * 1.15 + 1.4 * fbm2(AX * 0.02, AZ * 0.02, octaves=4, seed=44))
    warp = fbm2(AX * 0.05, AZ * 0.05, octaves=5, seed=55)
    # Rose sandstone <-> dark basalt strata bands
    rose = np.array([0.56, 0.37, 0.30])
    pale = np.array([0.72, 0.56, 0.46])
    basalt = np.array([0.19, 0.16, 0.17])
    sand = np.array([0.48, 0.35, 0.28])
    col = rose[None, None, :] * (1 - band[..., None]) + pale[None, None, :] * band[..., None]
    steep = np.clip((slope - 0.45) / 1.2, 0.0, 1.0)
    col = col * (1 - 0.55 * steep[..., None]) + basalt[None, None, :] * (0.55 * steep[..., None])
    # Sandy flat riverbanks + dark wet pebbles near waterline (y in [-1.2, 0.5])
    flat = np.clip(1.0 - slope * 1.8, 0.0, 1.0) * np.clip(1.0 - (AH - 1.2) / 6.0, 0.0, 1.0)
    col = col * (1 - flat[..., None]) + sand[None, None, :] * flat[..., None]
    wet = np.clip(1.0 - (AH + 0.6) / 1.1, 0.0, 1.0)
    col = col * (1.0 - 0.52 * wet[..., None])
    col *= (0.90 + 0.18 * warp)[..., None]
    # Flip row order so v=0 maps to z=-230 or match PlaneGeometry UV convention in JS
    col_u8 = (np.clip(col, 0, 1) * 255).astype(np.uint8)
    Image.fromarray(col_u8).save(os.path.join(OUT_DIR, "canyon_albedo.jpg"), quality=90)
    print(f"  [TERRAIN] {N}x{N} heightfield + 1024px stratified albedo + 512px rock normal baked.")


def main():
    print("[KAIROS-PY] Compiling pure-Python SDF / loft hero assets...")
    stats = {}
    stats["walker_chassis"] = write_glb(os.path.join(OUT_DIR, "walker_chassis.glb"), build_walker_chassis())
    stats["walker_legs"] = write_glb(os.path.join(OUT_DIR, "walker_leg_parts.glb"), build_walker_legs())
    stats["monolith_halo"] = write_glb(os.path.join(OUT_DIR, "monolith_halo.glb"), build_monolith_halo())
    stats["orbital_probe"] = write_glb(os.path.join(OUT_DIR, "orbital_probe.glb"), build_orbital_probe())
    stats["canyon_mesas"] = write_glb(os.path.join(OUT_DIR, "canyon_mesas.glb"), build_canyon_mesas())
    build_terrain_and_textures()
    manifest = {
        "generator": "build_glb_assets_kairos.py (NumPy SDF + Marching Cubes + Taubin + Cavity AO)",
        "total_vertices": sum(stats.values()),
        "assets": stats,
        "walker": {
            "hips_local": HIPS_LOCAL,
            "upper_len": UPPER_LEN,
            "lower_len": LOWER_LEN,
            "body_height_m": 12.2,
        },
        "terrain": {
            "grid_n": 257,
            "x_min": -150.0, "x_max": 150.0,
            "z_min": -230.0, "z_max": 90.0,
            "water_y": 0.0,
        },
        "staging": {
            "monolith_pos": [-3.5, -0.6, -18.0],
            "halo_local_center": [0.0, 18.2, 0.0],
            "walker_base_pos": [7.8, 12.2, -2.5],
        },
    }
    with open(os.path.join(OUT_DIR, "world_manifest.json"), "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=2)
    print(f"[KAIROS-PY] DONE — {manifest['total_vertices']:,} sculpted vertices across 5 GLBs.")


if __name__ == "__main__":
    main()
