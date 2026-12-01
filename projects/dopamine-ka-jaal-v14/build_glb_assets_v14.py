#!/usr/bin/env python3
"""
GATE 3 V14.0 SINGULARITY BESPOKE 3D CINEMA SET + PROP + CHARACTER GLB COMPILER
(`projects/dopamine-ka-jaal-v14/build_glb_assets_v14.py`).

8X scratch-built assets for "DOPAMINE KA JAAL" (0% flagship reuse):
  1. `void_arena_underground.glb`      - W20 chiaroscuro void: obsidian disc, abyss ring, god-ray cone guides
  2. `youth_figure_articulated.glb`    - SDF torso+head + 8 IK limb segments (joint-origin pivots) + phone slab
  3. `skull_vault_colossal.glb`        - Colossal witness skull: cranium vault, eye-socket portal rims, teeth ridge
  4. `dopamine_river_ribbons.glb`      - 5 flowing ribbon meshes (vertex-alpha flow via UV.y) + drip stalactites
  5. `chain_links_snapping.glb`        - 5 snapping torus chain links (alternating yaw) + wrist totem cuff
  6. `dossier_ring_evidence.glb`       - 8 evidence cards ring + master-total card + brass verdict stamp
  7. `voronoi_phone_24_shards.glb`     - Phone slab sliced into 24 exact HalfspaceIntersection glass shards
  8. `dawn_return_set.glb`             - Dawn disc, horizon steps, return-loop stair arc, free-standing plinth

Also writes `phone_rest_poses.json` (rupture bake input) + `chain_rest_poses.json`.
"""
import json
import math
import os
import struct
import sys

sys.path.insert(0, "/tmp/py")

import numpy as np
from scipy.spatial import ConvexHull, HalfspaceIntersection
from skimage.measure import marching_cubes

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets_glb")
os.makedirs(OUT_DIR, exist_ok=True)


def compute_vertex_normals(verts: np.ndarray, faces: np.ndarray) -> np.ndarray:
    norms = np.zeros_like(verts, dtype=np.float64)
    v0 = verts[faces[:, 0]]
    v1 = verts[faces[:, 1]]
    v2 = verts[faces[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    for k in range(3):
        np.add.at(norms, faces[:, k], fn)
    n = np.linalg.norm(norms, axis=1, keepdims=True) + 1e-12
    return (norms / n).astype(np.float32)


def taubin_smooth(verts: np.ndarray, faces: np.ndarray, iterations: int = 5, lam: float = 0.46, mu: float = -0.48) -> np.ndarray:
    v = verts.astype(np.float64).copy()
    adj = [set() for _ in range(len(v))]
    for a, b, c in faces:
        adj[a].update((b, c))
        adj[b].update((a, c))
        adj[c].update((a, b))
    for it in range(iterations * 2):
        f = lam if it % 2 == 0 else mu
        nv = v.copy()
        for i in range(len(v)):
            if adj[i]:
                nb = np.array(list(adj[i]), dtype=np.int64)
                nv[i] += f * (v[nb].mean(axis=0) - v[i])
        v = nv
    return v.astype(np.float32)


def box_triplanar_uvs(verts: np.ndarray, normals: np.ndarray, scale: float = 1.4) -> np.ndarray:
    ax = np.abs(normals).argmax(axis=1)
    uv = np.zeros((len(verts), 2), dtype=np.float32)
    for i in range(len(verts)):
        if ax[i] == 0:
            uv[i] = [verts[i, 2] * scale, verts[i, 1] * scale]
        elif ax[i] == 1:
            uv[i] = [verts[i, 0] * scale, verts[i, 2] * scale]
        else:
            uv[i] = [verts[i, 0] * scale, verts[i, 1] * scale]
    return uv % 1.0


def bake_fast_cavity_ao(verts: np.ndarray, normals: np.ndarray, ground_y: float = None, strength: float = 0.44) -> np.ndarray:
    up = np.clip(normals[:, 1] * 0.5 + 0.5, 0.0, 1.0)
    ao = 1.0 - strength * (1.0 - up) * 0.9
    if ground_y is not None:
        h = np.clip((verts[:, 1] - ground_y) / 2.2, 0.0, 1.0)
        ao *= (0.62 + 0.38 * h)
    hi = np.clip((verts[:, 1] - verts[:, 1].min()) / max(1e-5, np.ptp(verts[:, 1])), 0.0, 1.0)
    ao *= (0.80 + 0.20 * hi)
    return np.stack([ao, ao, ao], axis=1).astype(np.float32)


def smin(a: np.ndarray, b: np.ndarray, k: float = 0.035) -> np.ndarray:
    h = np.clip(0.5 + 0.5 * (b - a) / max(k, 1e-5), 0.0, 1.0)
    return b * (1.0 - h) + a * h - k * h * (1.0 - h)


def sdf_ellipsoid(X, Y, Z, cx, cy, cz, rx, ry, rz):
    q = np.sqrt(((X - cx) / rx) ** 2 + ((Y - cy) / ry) ** 2 + ((Z - cz) / rz) ** 2 + 1e-8)
    return (q - 1.0) * min(rx, ry, rz)


def sdf_capsule(X, Y, Z, ax, ay, az, bx, by, bz, ra, rb=None):
    if rb is None:
        rb = ra
    px, py, pz = X - ax, Y - ay, Z - az
    vx, vy, vz = bx - ax, by - ay, bz - az
    v2 = vx * vx + vy * vy + vz * vz + 1e-8
    h = np.clip((px * vx + py * vy + pz * vz) / v2, 0.0, 1.0)
    dx, dy, dz = px - vx * h, py - vy * h, pz - vz * h
    r = ra + (rb - ra) * h
    return np.sqrt(dx * dx + dy * dy + dz * dz + 1e-8) - r


def extract_sdf_mesh(bounds_min, bounds_max, res_xyz, field_fn, smooth_iters: int = 4):
    nx, ny, nz = res_xyz
    xs = np.linspace(bounds_min[0], bounds_max[0], nx, dtype=np.float32)
    ys = np.linspace(bounds_min[1], bounds_max[1], ny, dtype=np.float32)
    zs = np.linspace(bounds_min[2], bounds_max[2], nz, dtype=np.float32)
    X, Y, Z = np.meshgrid(xs, ys, zs, indexing="ij")
    vol = field_fn(X, Y, Z).astype(np.float32)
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
    uvs = box_triplanar_uvs(verts, norms, scale=2.0)
    return verts, faces, norms, uvs


def make_beveled_box(wx, wy, wz, bevel=0.012, center=(0.0, 0.0, 0.0), rows=10, cols=20):
    e = float(np.clip(bevel / min(wx, wy, wz), 0.02, 0.45))
    us = np.linspace(-math.pi / 2, math.pi / 2, rows)
    vs = np.linspace(-math.pi, math.pi, cols + 1)
    verts, uvs = [], []
    for u in us:
        cu, su = math.cos(u), math.sin(u)
        for v in vs:
            cv, sv = math.cos(v), math.sin(v)
            x = (wx / 2) * math.copysign(abs(cu) ** e, cu) * math.copysign(abs(cv) ** e, cv)
            y = (wy / 2) * math.copysign(abs(su) ** e, su)
            z = (wz / 2) * math.copysign(abs(cu) ** e, cu) * math.copysign(abs(sv) ** e, sv)
            verts.append([center[0] + x, center[1] + y, center[2] + z])
            uvs.append([(v + math.pi) / (2 * math.pi), (u + math.pi / 2) / math.pi])
    verts = np.array(verts, dtype=np.float32)
    uvs = np.array(uvs, dtype=np.float32)
    faces = []
    for r in range(rows - 1):
        for c in range(cols):
            a = r * (cols + 1) + c
            b = a + 1
            d = (r + 1) * (cols + 1) + c
            ee = d + 1
            faces.extend([[a, d, b], [b, d, ee]])
    faces = np.array(faces, dtype=np.uint32)
    norms = compute_vertex_normals(verts, faces)
    return verts, faces, norms, uvs


def make_tapered_tube(pts: np.ndarray, radii: np.ndarray, cols: int = 16, cap_ends: bool = True):
    pts = np.asarray(pts, dtype=np.float64)
    radii = np.asarray(radii, dtype=np.float64)
    n = len(pts)
    up = np.array([0.0, 1.0, 0.0])
    rings = np.zeros((n, cols, 3), dtype=np.float64)
    for i in range(n):
        tang = pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]
        tang /= (np.linalg.norm(tang) + 1e-9)
        side = np.cross(tang, up)
        if np.linalg.norm(side) < 1e-4:
            side = np.array([1.0, 0.0, 0.0])
        side /= np.linalg.norm(side)
        upv = np.cross(side, tang)
        for c in range(cols):
            a = 2 * math.pi * c / cols
            rings[i, c] = pts[i] + radii[i] * (math.cos(a) * side + math.sin(a) * upv)
    v_list, uv_list, idx = [], [], []
    for r in range(n):
        for c in range(cols + 1):
            v_list.append(rings[r, c % cols])
            uv_list.append([c / cols, r / max(1, n - 1)])
    stride = cols + 1
    for r in range(n - 1):
        for c in range(cols):
            a = r * stride + c
            b = a + 1
            d = (r + 1) * stride + c
            ee = d + 1
            idx.extend([[a, d, b], [b, d, ee]])
    if cap_ends:
        s_idx = len(v_list)
        v_list.append(pts[0])
        uv_list.append([0.5, 0.0])
        for c in range(cols):
            idx.append([s_idx, c, c + 1])
        e_idx = len(v_list)
        v_list.append(pts[-1])
        uv_list.append([0.5, 1.0])
        base = (n - 1) * stride
        for c in range(cols):
            idx.append([e_idx, base + c + 1, base + c])
    verts = np.array(v_list, dtype=np.float32)
    faces = np.array(idx, dtype=np.uint32)
    uvs = np.array(uv_list, dtype=np.float32)
    norms = compute_vertex_normals(verts, faces)
    return verts, faces, norms, uvs


def make_torus_link(R: float, r: float, center, yaw: float = 0.0, pitch: float = 0.0, segs=28, sides=12):
    verts, uvs = [], []
    cy, sy = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)
    for i in range(segs + 1):
        u = 2 * math.pi * i / segs
        cu, su = math.cos(u), math.sin(u)
        for j in range(sides + 1):
            v = 2 * math.pi * j / sides
            cv, sv = math.cos(v), math.sin(v)
            x0, y0, z0 = (R + r * cv) * cu, r * sv, (R + r * cv) * su
            x1 = x0 * cp + y0 * sp
            y1 = -x0 * sp + y0 * cp
            z1 = z0
            x2 = x1 * cy + z1 * sy
            z2 = -x1 * sy + z1 * cy
            verts.append([center[0] + x2, center[1] + y1, center[2] + z2])
            uvs.append([i / segs, j / sides])
    verts = np.array(verts, dtype=np.float32)
    uvs = np.array(uvs, dtype=np.float32)
    faces = []
    stride = sides + 1
    for i in range(segs):
        for j in range(sides):
            a = i * stride + j
            b = a + 1
            d = (i + 1) * stride + j
            ee = d + 1
            faces.extend([[a, b, d], [b, ee, d]])
    faces = np.array(faces, dtype=np.uint32)
    norms = compute_vertex_normals(verts, faces)
    return verts, faces, norms, uvs


def combine_meshes(parts):
    v_list, f_list, uv_list = [], [], []
    off = 0
    for v, f, uv in parts:
        v_list.append(v.astype(np.float32))
        f_list.append((f + off).astype(np.uint32))
        uv_list.append(uv.astype(np.float32))
        off += len(v)
    verts = np.vstack(v_list)
    faces = np.vstack(f_list)
    uvs = np.vstack(uv_list)
    norms = compute_vertex_normals(verts, faces)
    return verts, faces, norms, uvs


def make_node(name, verts, faces, norms, uvs, mat_name, base_color, metallic=0.05, roughness=0.68, ground_y=None, ao_strength=0.44, translation=None):
    ao = bake_fast_cavity_ao(verts, norms, ground_y=ground_y, strength=ao_strength)
    d = {
        "name": name,
        "verts": verts.astype(np.float32),
        "faces": faces.astype(np.uint32),
        "normals": norms.astype(np.float32),
        "uvs": uvs.astype(np.float32),
        "ao_colors": ao,
        "material": {
            "name": mat_name,
            "baseColor": list(base_color),
            "metallic": float(metallic),
            "roughness": float(roughness),
        },
    }
    if translation is not None:
        d["translation"] = [float(x) for x in translation]
    return d


def write_glb(filepath: str, nodes_spec: list) -> int:
    bin_chunks = bytearray()
    buffer_views, accessors, materials, meshes, nodes = [], [], [], [], []
    total_v = 0

    def append_bytes(raw: bytes, target: int = None) -> int:
        while len(bin_chunks) % 4 != 0:
            bin_chunks.append(0)
        offset = len(bin_chunks)
        bin_chunks.extend(raw)
        while len(bin_chunks) % 4 != 0:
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
            "name": m["name"],
            "doubleSided": False,
            "pbrMetallicRoughness": {
                "baseColorFactor": m["baseColor"],
                "metallicFactor": m["metallic"],
                "roughnessFactor": m["roughness"],
            },
        })
        mesh_idx = len(meshes)
        meshes.append({
            "name": ns["name"] + "_Mesh",
            "primitives": [{
                "attributes": {
                    "POSITION": acc_pos,
                    "NORMAL": acc_nrm,
                    "TEXCOORD_0": acc_uv,
                    "COLOR_0": acc_col,
                },
                "indices": acc_idx,
                "material": mat_idx,
                "mode": 4,
            }],
        })
        nd = {"name": ns["name"], "mesh": mesh_idx}
        if "translation" in ns:
            nd["translation"] = ns["translation"]
        nodes.append(nd)

    gltf = {
        "asset": {"version": "2.0", "generator": "Top1-Monarch-SINGULARITY-V14-GLB-Compiler"},
        "scene": 0,
        "scenes": [{"name": "RootScene", "nodes": list(range(len(nodes)))}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": materials,
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(bin_chunks)}],
    }
    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "
    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_chunks)
    with open(filepath, "wb") as fh:
        fh.write(struct.pack("<III", 0x46546C67, 2, total_len))
        fh.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        fh.write(json_bytes)
        fh.write(struct.pack("<II", len(bin_chunks), 0x004E4942))
        fh.write(bin_chunks)
    return total_v


# =============================================================================
# ASSET 1: `void_arena_underground.glb` - W20 chiaroscuro void arena
# =============================================================================
def build_01_void_arena():
    parts_disc = []
    disc_pts = np.array([[0.0, y, 0.0] for y in np.linspace(-0.30, 0.0, 6)], dtype=np.float64)
    dv, df, _, duv = make_tapered_tube(disc_pts, np.array([4.6, 4.6, 4.55, 4.5, 4.5, 4.5]), cols=56)
    parts_disc.append((dv, df, duv))
    for i in range(12):
        a = 2 * math.pi * i / 12.0
        r = 4.1
        h = 0.55 + 0.35 * ((i * 7) % 5) / 4.0
        tooth = make_beveled_box(0.34, h, 0.34, bevel=0.05,
                                 center=(r * math.cos(a), h * 0.5 - 0.05, r * math.sin(a)),
                                 rows=6, cols=10)
        parts_disc.append((tooth[0], tooth[1], tooth[3]))
    ring_v, ring_f, _, ring_uv = make_torus_link(4.62, 0.16, (0.0, -0.22, 0.0), segs=64, sides=10)
    parts_disc.append((ring_v, ring_f, ring_uv))
    plinth = make_beveled_box(1.15, 0.22, 1.15, bevel=0.03, center=(0.0, 0.11, 0.0), rows=8, cols=14)
    parts_disc.append((plinth[0], plinth[1], plinth[3]))
    d_v, d_f, d_n, d_uv = combine_meshes(parts_disc)

    cone_pts = np.array([[0.0, y, 0.0] for y in np.linspace(0.0, 7.5, 10)], dtype=np.float64)
    c_v, c_f, _, c_uv = make_tapered_tube(cone_pts, np.linspace(0.85, 2.6, 10), cols=24, cap_ends=False)
    c_n = compute_vertex_normals(c_v, c_f)

    # Faint concentric ripple rings etched on the disc (phone-glow catchlights)
    ripple_parts = []
    for ri, rr in enumerate((1.35, 2.05, 2.80, 3.55)):
        rv, rf, _, ruv = make_torus_link(rr, 0.022, (0.0, 0.012, 0.0), segs=72, sides=6)
        ripple_parts.append((rv, rf, ruv))
    r_v, r_f, r_n, r_uv = combine_meshes(ripple_parts)

    nodes = [
        make_node("ObsidianDiscAndTeeth", d_v, d_f, d_n, d_uv, "VoidObsidianMat",
                  [0.028, 0.032, 0.048, 1.0], metallic=0.55, roughness=0.42, ground_y=0.0),
        make_node("GodRayConeGuide", c_v, c_f, c_n, c_uv, "GodRayGuideMat",
                  [0.55, 0.75, 0.95, 1.0], metallic=0.0, roughness=0.9, ao_strength=0.0),
        make_node("RippleCatchlights", r_v, r_f, r_n, r_uv, "RippleGlowMat",
                  [0.10, 0.35, 0.55, 1.0], metallic=0.1, roughness=0.35, ground_y=0.0),
    ]
    return write_glb(os.path.join(OUT_DIR, "void_arena_underground.glb"), nodes)


# =============================================================================
# ASSET 2: `skull_vault_colossal.glb` - the witness skull (portal-dive target)
# =============================================================================
def build_02_skull_vault():
    def cranium_sdf(X, Y, Z):
        dome = sdf_ellipsoid(X, Y, Z, 0.0, 3.35, -6.0, 2.45, 1.95, 2.05)
        brow = sdf_capsule(X, Y, Z, -1.15, 3.62, -4.35, 1.15, 3.62, -4.35, 0.30, 0.30)
        cheek_l = sdf_ellipsoid(X, Y, Z, -1.35, 2.72, -4.55, 0.55, 0.42, 0.50)
        cheek_r = sdf_ellipsoid(X, Y, Z, 1.35, 2.72, -4.55, 0.55, 0.42, 0.50)
        jaw_l = sdf_capsule(X, Y, Z, -1.55, 2.55, -4.75, -0.95, 1.72, -4.35, 0.24, 0.20)
        jaw_r = sdf_capsule(X, Y, Z, 1.55, 2.55, -4.75, 0.95, 1.72, -4.35, 0.24, 0.20)
        chin = sdf_ellipsoid(X, Y, Z, 0.0, 1.66, -4.30, 0.55, 0.30, 0.42)
        d = smin(dome, brow, 0.22)
        d = smin(d, cheek_l, 0.20)
        d = smin(d, cheek_r, 0.20)
        d = smin(d, jaw_l, 0.12)
        d = smin(d, jaw_r, 0.12)
        return smin(d, chin, 0.14)

    cr_v, cr_f, cr_n, cr_uv = extract_sdf_mesh(
        (-2.6, 1.2, -8.2), (2.6, 5.5, -3.8), (84, 76, 72), cranium_sdf, smooth_iters=4)

    # Eye-socket abyss discs (near-black, sunk into the cranium face) + glowing portal rims
    socket_parts, rim_parts = [], []
    for sx in (-0.88, 0.88):
        disc_pts = np.array([[sx, y, -4.02] for y in np.linspace(3.10, 3.95, 4)], dtype=np.float64)
        sv, sf, _, suv = make_tapered_tube(disc_pts, np.array([0.46, 0.50, 0.50, 0.44]), cols=28)
        socket_parts.append((sv, sf, suv))
        rv, rf, _, ruv = make_torus_link(0.52, 0.075, (sx, 3.52, -3.98), yaw=math.pi / 2, pitch=math.pi / 2, segs=36, sides=12)
        rim_parts.append((rv, rf, ruv))
    s_v, s_f, s_n, s_uv = combine_meshes(socket_parts)
    m_v, m_f, m_n, m_uv = combine_meshes(rim_parts)

    # Nasal wedge + upper teeth ridge (10 worn teeth)
    teeth_parts = []
    nose = make_beveled_box(0.26, 0.52, 0.30, bevel=0.05, center=(0.0, 2.62, -4.02), rows=6, cols=10)
    teeth_parts.append((nose[0], nose[1], nose[3]))
    for ti in range(10):
        tx = -0.45 + ti * 0.10
        th = 0.20 - 0.03 * abs(ti - 4.5) / 4.5
        tooth = make_beveled_box(0.085, th, 0.10, bevel=0.02, center=(tx, 2.02 - th * 0.5, -4.18), rows=4, cols=6)
        teeth_parts.append((tooth[0], tooth[1], tooth[3]))
    t_v, t_f, t_n, t_uv = combine_meshes(teeth_parts)

    nodes = [
        make_node("CraniumVault", cr_v, cr_f, cr_n, cr_uv, "BoneVaultMat",
                  [0.62, 0.58, 0.52, 1.0], metallic=0.04, roughness=0.74, ground_y=1.2),
        make_node("SocketAbyssDiscs", s_v, s_f, s_n, s_uv, "SocketAbyssMat",
                  [0.004, 0.006, 0.012, 1.0], metallic=0.0, roughness=1.0, ao_strength=0.0),
        make_node("SocketPortalRims", m_v, m_f, m_n, m_uv, "PortalRimGlowMat",
                  [0.12, 0.55, 0.85, 1.0], metallic=0.2, roughness=0.3, ao_strength=0.1),
        make_node("NasalAndTeeth", t_v, t_f, t_n, t_uv, "BoneVaultMat",
                  [0.55, 0.51, 0.45, 1.0], metallic=0.04, roughness=0.78, ground_y=1.2),
    ]
    return write_glb(os.path.join(OUT_DIR, "skull_vault_colossal.glb"), nodes)


# =============================================================================
# ASSET 3: `dopamine_river_ribbons.glb` - 5 flowing vault-river ribbons + drips
# =============================================================================
def build_03_dopamine_river():
    nodes = []
    for ri in range(5):
        # Each ribbon pours from the right socket rim down across the vault face
        x0 = 0.88 + (ri - 2) * 0.17
        pts = []
        for k in range(22):
            u = k / 21.0
            sway = 0.16 * math.sin(u * 5.2 + ri * 1.7) * u
            pts.append([x0 + sway + u * u * (0.35 if ri % 2 == 0 else -0.30),
                        3.45 - u * 2.9,
                        -3.95 + u * 1.15 + 0.10 * math.sin(u * 7.0 + ri)])
        pts = np.array(pts, dtype=np.float64)
        width = 0.13 - ri * 0.012
        v_list, uv_list, idx = [], [], []
        for k, p in enumerate(pts):
            tang = pts[min(len(pts) - 1, k + 1)] - pts[max(0, k - 1)]
            tang = tang / (np.linalg.norm(tang) + 1e-9)
            side = np.cross(tang, np.array([0.0, 0.0, 1.0]))
            if np.linalg.norm(side) < 1e-4:
                side = np.array([1.0, 0.0, 0.0])
            side = side / np.linalg.norm(side) * width * (1.0 - 0.35 * k / (len(pts) - 1))
            v_list.extend([p - side, p + side])
            u = k / (len(pts) - 1)
            uv_list.extend([[0.0, u], [1.0, u]])
        for k in range(len(pts) - 1):
            a, b = 2 * k, 2 * k + 1
            d, e = 2 * k + 2, 2 * k + 3
            idx.extend([[a, d, b], [b, d, e]])
        verts = np.array(v_list, dtype=np.float32)
        faces = np.array(idx, dtype=np.uint32)
        uvs = np.array(uv_list, dtype=np.float32)
        norms = compute_vertex_normals(verts, faces)
        glow = 0.75 + 0.25 * math.sin(ri * 2.1)
        nodes.append(make_node(f"RiverRibbon_{ri}", verts, faces, norms, uvs, "DopamineFlowMat",
                               [0.05 * glow, 0.45 * glow, 0.75 * glow, 1.0],
                               metallic=0.15, roughness=0.25, ao_strength=0.05))

    # Stalactite drips under the vault brow (frozen dopamine drops, Zack D. macro targets)
    drip_parts = []
    for di in range(9):
        dx = -1.3 + di * 0.325
        dy = 3.30 - 0.06 * ((di * 3) % 4)
        dl = 0.22 + 0.13 * ((di * 5) % 3)
        dpts = np.array([[dx, dy - t * dl, -4.30 + 0.03 * di] for t in np.linspace(0, 1, 6)], dtype=np.float64)
        dv, df, _, duv = make_tapered_tube(dpts, np.array([0.055, 0.048, 0.038, 0.026, 0.014, 0.004]), cols=10)
        drip_parts.append((dv, df, duv))
    p_v, p_f, p_n, p_uv = combine_meshes(drip_parts)
    nodes.append(make_node("VaultDrips", p_v, p_f, p_n, p_uv, "DopamineFlowMat",
                           [0.06, 0.50, 0.80, 1.0], metallic=0.15, roughness=0.22, ao_strength=0.05))
    return write_glb(os.path.join(OUT_DIR, "dopamine_river_ribbons.glb"), nodes)


# =============================================================================
# ASSET 4: `chain_links_snapping.glb` - 5 snapping links + wrist totem cuff
# =============================================================================
def build_04_chain_links():
    nodes = []
    rest = []
    # The chain hangs beside the youth's scrolling wrist; link i snaps shut on KARIs (S06/S07)
    for i in range(5):
        cx = 0.62 + (i % 2) * 0.05
        cy = 1.62 - i * 0.155
        cz = 0.55 - i * 0.02
        yaw = (math.pi / 2.0) * (i % 2)
        lv, lf, ln, luv = make_torus_link(0.085, 0.026, (0.0, 0.0, 0.0), yaw=yaw, pitch=math.pi / 2, segs=26, sides=12)
        nodes.append(make_node(f"ChainLink_{i}", lv, lf, ln, luv, "IronLinkMat",
                               [0.30, 0.33, 0.38, 1.0], metallic=0.90, roughness=0.34,
                               ao_strength=0.2, translation=[cx, cy, cz]))
        rest.append({"index": i, "name": f"ChainLink_{i}", "restPos": [cx, cy, cz],
                     "halfExtents": [0.10, 0.10, 0.05], "yaw": yaw})
    # Wrist totem cuff (the chain's anchor; blasted clean at rupture)
    cuff_pts = np.array([[0.60 + 0.02 * math.sin(a), 1.78, 0.55 + 0.02 * math.cos(a)]
                         for a in np.linspace(0, math.pi * 2, 18)], dtype=np.float64)
    cv, cf, _, cuv = make_tapered_tube(cuff_pts, np.full(18, 0.035), cols=10)
    cn = compute_vertex_normals(cv, cf)
    nodes.append(make_node("WristTotemCuff", cv, cf, cn, cuv, "IronLinkMat",
                           [0.42, 0.30, 0.16, 1.0], metallic=0.85, roughness=0.38, ao_strength=0.2))
    with open(os.path.join(OUT_DIR, "chain_rest_poses.json"), "w", encoding="utf-8") as fh:
        json.dump({"links": rest}, fh, indent=2)
    return write_glb(os.path.join(OUT_DIR, "chain_links_snapping.glb"), nodes)


# =============================================================================
# ASSET 5: `dossier_ring_evidence.glb` - 8 evidence cards + master total + stamp
# =============================================================================
def build_05_dossier_ring():
    nodes = []
    for i in range(8):
        a = 2 * math.pi * i / 8.0 + 0.19
        r = 1.55
        cx, cz = r * math.cos(a), r * math.sin(a) - 0.4
        cy = 1.45 + 0.10 * math.sin(i * 2.4)
        # Cards face the ring center (billboard-ish yaw baked as translation + corner skew)
        w, h = 0.52, 0.68
        yaw = -a + math.pi / 2.0
        cyaw, syaw = math.cos(yaw), math.sin(yaw)
        corners = []
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            lx, ly = sx * w / 2, sy * h / 2
            corners.append([cx + lx * cyaw, cy + ly, cz - lx * syaw])
        # Thin card = front face + back face (double quad, slight thickness via 2nd offset quad)
        verts = np.array(corners + [[c[0], c[1], c[2] - 0.012] for c in corners], dtype=np.float32)
        faces = np.array([[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6]], dtype=np.uint32)
        uvs = np.array([[0, 0], [1, 0], [1, 1], [0, 1]] * 2, dtype=np.float32)
        norms = compute_vertex_normals(verts, faces)
        warm = 0.86 + 0.06 * ((i * 3) % 3)
        nodes.append(make_node(f"EvidenceCard_{i}", verts, faces, norms, uvs, "DossierPaperMat",
                               [warm, warm * 0.94, warm * 0.82, 1.0],
                               metallic=0.0, roughness=0.85, ao_strength=0.15))
    # Master-total card (larger, center-back, the QEEMAT verdict surface)
    mv, mf, mn, muv = make_beveled_box(0.86, 1.06, 0.03, bevel=0.008, center=(0.0, 1.72, -1.85), rows=6, cols=10)
    nodes.append(make_node("MasterTotalCard", mv, mf, mn, muv, "DossierPaperMat",
                           [0.93, 0.90, 0.80, 1.0], metallic=0.0, roughness=0.82, ao_strength=0.12))
    # Brass verdict stamp disc floating above the master card
    stamp_pts = np.array([[0.0, y, -1.80] for y in np.linspace(2.42, 2.62, 4)], dtype=np.float64)
    tv, tf, _, tuv = make_tapered_tube(stamp_pts, np.array([0.16, 0.17, 0.17, 0.10]), cols=20)
    tn = compute_vertex_normals(tv, tf)
    nodes.append(make_node("VerdictStamp", tv, tf, tn, tuv, "BrassStampMat",
                           [0.72, 0.52, 0.20, 1.0], metallic=0.9, roughness=0.3, ao_strength=0.15))
    return write_glb(os.path.join(OUT_DIR, "dossier_ring_evidence.glb"), nodes)


# =============================================================================
# ASSET 6: `voronoi_phone_24_shards.glb` - hero phone sliced into 24 exact shards
# =============================================================================
def build_06_voronoi_phone():
    rng = np.random.default_rng(1407)
    # Phone slab held above the youth's lap: 0.78 x 1.62 x 0.09 dm-ish units in meters*0.1
    # (Authored at 10x scale, film.js scales 0.1: keeps voronoi solver numerically happy)
    xmin, xmax = -0.39, 0.39
    ymin, ymax = 0.0, 1.62
    zmin, zmax = -0.045, 0.045

    seeds = []
    xs = np.linspace(xmin + 0.09, xmax - 0.09, 4)
    ys = np.linspace(ymin + 0.12, ymax - 0.12, 6)
    for ix, sx in enumerate(xs):
        for iy, sy in enumerate(ys):
            seeds.append([sx + float(rng.uniform(-0.045, 0.045)),
                          sy + float(rng.uniform(-0.05, 0.05)),
                          float(rng.uniform(-0.012, 0.012))])
    seeds = np.array(seeds, dtype=np.float64)  # 4 x 6 = 24 razor glass shards

    box_hs = np.array([
        [-1.0, 0.0, 0.0, xmin],
        [1.0, 0.0, 0.0, -xmax],
        [0.0, -1.0, 0.0, ymin],
        [0.0, 1.0, 0.0, -ymax],
        [0.0, 0.0, -1.0, zmin],
        [0.0, 0.0, 1.0, -zmax],
    ], dtype=np.float64)

    nodes = []
    shard_meta = []
    for i in range(len(seeds)):
        pi = seeds[i]
        hs_list = [box_hs]
        for j in range(len(seeds)):
            if i == j:
                continue
            pj = seeds[j]
            n_vec = pj - pi
            mid = 0.5 * (pi + pj)
            hs_list.append(np.array([[n_vec[0], n_vec[1], n_vec[2], -float(np.dot(n_vec, mid))]], dtype=np.float64))
        hs = np.vstack(hs_list)
        hs_int = HalfspaceIntersection(hs, pi)
        pts = hs_int.intersections
        hull = ConvexHull(pts)
        centroid = pts.mean(axis=0)
        local_pts = pts - centroid
        tri_verts, tri_norms, tri_uvs, tri_faces = [], [], [], []
        for simplex in hull.simplices:
            p0, p1, p2 = local_pts[simplex[0]], local_pts[simplex[1]], local_pts[simplex[2]]
            fn = np.cross(p1 - p0, p2 - p0)
            fn_len = np.linalg.norm(fn)
            if fn_len < 1e-9:
                continue
            fn /= fn_len
            if np.dot(fn, (p0 + p1 + p2) / 3.0) < 0.0:
                p1, p2 = p2, p1
                fn = -fn
            base = len(tri_verts)
            tri_verts.extend([p0, p1, p2])
            tri_norms.extend([fn, fn, fn])
            tri_uvs.extend([[p0[0] + 0.5, p0[1] + 0.5], [p1[0] + 0.5, p1[1] + 0.5], [p2[0] + 0.5, p2[1] + 0.5]])
            tri_faces.append([base, base + 1, base + 2])
        v_arr = np.array(tri_verts, dtype=np.float32)
        n_arr = np.array(tri_norms, dtype=np.float32)
        uv_arr = np.array(tri_uvs, dtype=np.float32)
        f_arr = np.array(tri_faces, dtype=np.uint32)
        extents = (pts.max(axis=0) - pts.min(axis=0)).tolist()
        shard_meta.append({
            "index": i,
            "name": f"PhoneShard_{i:02d}",
            "restPos": [round(float(c), 5) for c in centroid],
            "halfExtents": [round(max(0.02, float(e) * 0.48), 4) for e in extents],
            "volume": round(float(hull.volume), 5),
        })
        is_screen = (pts[:, 2].mean() > 0.0)
        nodes.append(make_node(
            f"PhoneShard_{i:02d}", v_arr, f_arr, n_arr, uv_arr,
            "PhoneScreenGlassMat" if is_screen else "PhoneBodyGlassMat",
            [0.10, 0.42, 0.72, 1.0] if is_screen else [0.05, 0.06, 0.09, 1.0],
            metallic=0.35 if is_screen else 0.75,
            roughness=0.12 if is_screen else 0.28,
            ao_strength=0.10,
            translation=centroid.tolist(),
        ))

    # Intact hero phone (pre-rupture closeups): slab + glowing screen + wrist strap anchor
    slab = make_beveled_box(0.78, 1.62, 0.075, bevel=0.02, center=(0.0, 0.81, -0.008), rows=8, cols=14)
    nodes.append(make_node("HeroPhoneSlab", slab[0], slab[1], slab[2], slab[3], "PhoneBodyGlassMat",
                           [0.04, 0.05, 0.08, 1.0], metallic=0.8, roughness=0.3, ao_strength=0.1))
    scr = make_beveled_box(0.70, 1.50, 0.012, bevel=0.006, center=(0.0, 0.81, 0.036), rows=6, cols=10)
    nodes.append(make_node("HeroPhoneScreen", scr[0], scr[1], scr[2], scr[3], "PhoneScreenGlassMat",
                           [0.12, 0.48, 0.80, 1.0], metallic=0.2, roughness=0.15, ao_strength=0.0))

    with open(os.path.join(OUT_DIR, "phone_rest_poses.json"), "w", encoding="utf-8") as fh:
        json.dump({"shards": shard_meta, "authorScale": 10.0, "filmScale": 0.1}, fh, indent=2)
    return write_glb(os.path.join(OUT_DIR, "voronoi_phone_24_shards.glb"), nodes)


# =============================================================================
# ASSET 7: `dawn_return_set.glb` - dawn disc + horizon steps + return-loop stair
# =============================================================================
def build_07_dawn_set():
    nodes = []
    # Dawn disc (low arc sun, S14/S15)
    sun_pts = np.array([[0.0, 2.30, -9.5] for _ in range(2)], dtype=np.float64)
    sun_pts = np.array([[0.0, y, -9.5] for y in np.linspace(2.28, 2.32, 2)], dtype=np.float64)
    sv, sf, _, suv = make_tapered_tube(sun_pts, np.array([1.35, 1.35]), cols=40)
    sn = compute_vertex_normals(sv, sf)
    nodes.append(make_node("DawnDisc", sv, sf, sn, suv, "DawnGlowMat",
                           [1.0, 0.62, 0.28, 1.0], metallic=0.0, roughness=0.9, ao_strength=0.0))
    # Horizon steps (3 ascending sandstone slabs)
    for si, (sw, sy, sz) in enumerate(((6.0, 0.10, -7.6), (4.6, 0.34, -8.3), (3.2, 0.58, -9.0))):
        st = make_beveled_box(sw, 0.22, 1.1, bevel=0.03, center=(0.0, sy, sz), rows=6, cols=16)
        nodes.append(make_node(f"HorizonStep_{si}", st[0], st[1], st[2], st[3], "DawnSandstoneMat",
                               [0.52, 0.38, 0.26, 1.0], metallic=0.05, roughness=0.8, ground_y=0.0))
    # Return-loop stair arc (9 steps spiraling toward the void center = the loop seam made physical)
    for ti in range(9):
        a = math.pi * 0.15 + ti * 0.115
        r = 3.4 - ti * 0.22
        tx, tz = r * math.cos(a), r * math.sin(a) - 0.6
        ty = 0.14 + ti * 0.055
        step = make_beveled_box(0.62, 0.11, 0.44, bevel=0.02, center=(tx, ty, tz), rows=5, cols=8)
        nodes.append(make_node(f"LoopStep_{ti}", step[0], step[1], step[2], step[3], "DawnSandstoneMat",
                               [0.46, 0.34, 0.24, 1.0], metallic=0.05, roughness=0.82, ground_y=0.0))
    # Free-standing plinth (the youth stands here, phone lowered, S14)
    pl = make_beveled_box(1.0, 0.30, 1.0, bevel=0.03, center=(0.0, 0.15, 1.6), rows=8, cols=12)
    nodes.append(make_node("FreedomPlinth", pl[0], pl[1], pl[2], pl[3], "DawnSandstoneMat",
                           [0.60, 0.47, 0.33, 1.0], metallic=0.05, roughness=0.72, ground_y=0.0))
    return write_glb(os.path.join(OUT_DIR, "dawn_return_set.glb"), nodes)


def main():
    builders = [
        ("void_arena_underground.glb", build_01_void_arena),
        ("skull_vault_colossal.glb", build_02_skull_vault),
        ("dopamine_river_ribbons.glb", build_03_dopamine_river),
        ("chain_links_snapping.glb", build_04_chain_links),
        ("dossier_ring_evidence.glb", build_05_dossier_ring),
        ("voronoi_phone_24_shards.glb", build_06_voronoi_phone),
        ("dawn_return_set.glb", build_07_dawn_set),
    ]
    grand_verts = 0
    for fname, fn in builders:
        nv = fn()
        sz_kb = os.path.getsize(os.path.join(OUT_DIR, fname)) / 1024.0
        grand_verts += nv
        print(f"  [GLB READY] {fname:34s} | {nv:7,d} verts | {sz_kb:7.1f} KiB")
    print(f"[SINGULARITY V14 7x GLB COMPILER COMPLETE] Total sculpted vertices: {grand_verts:,d}")


if __name__ == "__main__":
    main()
