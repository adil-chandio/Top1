#!/usr/bin/env python3
"""
Monarch V6 shared GLB mesh kit (generic tooling, zero art).

Extracted from the V15 asset compiler so every production can emit bespoke binary glTF 2.0
`.glb` assets (`POSITION`, `NORMAL`, `TEXCOORD_0`, `COLOR_0`) from numpy mesh generators:
  - `make_beveled_box`, `make_lathe`, `make_arc_bench`, `make_tapered_tube`
  - `loft_rings_mesh`, `combine_meshes`, `compute_vertex_normals`, `bake_fast_cavity_ao`
  - `make_node`, `write_glb`

Contains no scene geometry: productions supply their own meshes and import this kit.
"""
from __future__ import annotations

import json
import math
import os
import struct
import sys

sys.path.insert(0, "/tmp/py")
import numpy as np

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets_glb")
os.makedirs(OUT_DIR, exist_ok=True)


def compute_vertex_normals(verts: np.ndarray, faces: np.ndarray) -> np.ndarray:
    v0 = verts[faces[:, 0]]
    v1 = verts[faces[:, 1]]
    v2 = verts[faces[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    vn = np.zeros_like(verts, dtype=np.float64)
    np.add.at(vn, faces[:, 0], fn)
    np.add.at(vn, faces[:, 1], fn)
    np.add.at(vn, faces[:, 2], fn)
    lens = np.linalg.norm(vn, axis=1, keepdims=True)
    vn = np.where(lens > 1e-12, vn / np.maximum(lens, 1e-12), np.array([[0.0, 1.0, 0.0]]))
    return vn.astype(np.float32)


def bake_fast_cavity_ao(verts: np.ndarray, normals: np.ndarray, ground_y: float | None = None, strength: float = 0.36) -> np.ndarray:
    n = len(verts)
    if n == 0:
        return np.ones((0, 3), dtype=np.float32)
    ao = np.ones(n, dtype=np.float32)
    ao *= 0.78 + 0.22 * np.clip(normals[:, 1] * 0.5 + 0.5, 0.0, 1.0)
    if ground_y is not None:
        h = np.clip((verts[:, 1] - ground_y) / 0.35, 0.0, 1.0)
        down = np.clip(-normals[:, 1], 0.0, 1.0)
        ao *= 1.0 - strength * (1.0 - h) * (0.42 + 0.58 * down)
    ao = np.clip(ao, 0.34, 1.0)
    return np.repeat(ao[:, None], 3, axis=1).astype(np.float32)


def loft_rings_mesh(rings: np.ndarray, closed_ring: bool = True, cap_ends: bool = True):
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


def make_beveled_box(wx, wy, wz, bevel=0.012, center=(0.0, 0.0, 0.0), rows=8, cols=16):
    rings = np.zeros((rows, cols, 3), dtype=np.float32)
    hx, hy, hz = wx * 0.5, wy * 0.5, wz * 0.5
    bx, by, bz = min(bevel, hx * 0.45), min(bevel, hy * 0.45), min(bevel, hz * 0.45)
    for r in range(rows):
        phi = -0.5 * math.pi + math.pi * (r / (rows - 1))
        sy, cy = math.sin(phi), max(1e-4, math.cos(phi))
        y = np.sign(sy) * (abs(sy) ** 0.38) * (hy - by) + sy * by
        for c in range(cols):
            th = 2.0 * math.pi * (c / cols)
            ct, st = math.cos(th), math.sin(th)
            x = cy * (np.sign(ct) * (abs(ct) ** 0.38) * (hx - bx) + ct * bx)
            z = cy * (np.sign(st) * (abs(st) ** 0.38) * (hz - bz) + st * bz)
            rings[r, c] = [x + center[0], y + center[1], z + center[2]]
    return loft_rings_mesh(rings, closed_ring=True, cap_ends=True)


def make_lathe(profile_ry: list[tuple[float, float]], cols: int = 36, center=(0.0, 0.0, 0.0), cap_ends: bool = True):
    rows = len(profile_ry)
    rings = np.zeros((rows, cols, 3), dtype=np.float32)
    for r, (rad, yy) in enumerate(profile_ry):
        for c in range(cols):
            th = 2.0 * math.pi * (c / cols)
            rings[r, c] = [
                center[0] + rad * math.cos(th),
                center[1] + yy,
                center[2] + rad * math.sin(th),
            ]
    return loft_rings_mesh(rings, closed_ring=True, cap_ends=cap_ends)


def make_arc_bench(r_inner: float, r_outer: float, y0: float, y1: float, theta0: float, theta1: float, segs: int = 44):
    """Curved amphitheater stepped tier block between [theta0, theta1]."""
    # Cross-section around rectangle: inner-bottom -> outer-bottom -> outer-top -> inner-top -> inner-bottom
    cs = [
        (r_inner, y0),
        (r_outer, y0),
        (r_outer, y1),
        (r_inner, y1),
        (r_inner, y0),
    ]
    rings = np.zeros((segs, len(cs), 3), dtype=np.float32)
    for i in range(segs):
        th = theta0 + (theta1 - theta0) * (i / (segs - 1))
        ct, st = math.cos(th), math.sin(th)
        for j, (rr, yy) in enumerate(cs):
            rings[i, j] = [rr * st, yy, rr * ct]
    return loft_rings_mesh(rings, closed_ring=False, cap_ends=False)


def make_tapered_tube(pts: np.ndarray, radii: np.ndarray, cols: int = 16, cap_ends: bool = True):
    rows = len(pts)
    rings = np.zeros((rows, cols, 3), dtype=np.float32)
    up_ref = np.array([0.0, 1.0, 0.0], dtype=np.float64)
    for r in range(rows):
        tang = (pts[1] - pts[0]) if r == 0 else ((pts[-1] - pts[-2]) if r == rows - 1 else (pts[r + 1] - pts[r - 1]))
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
    return loft_rings_mesh(rings, closed_ring=True, cap_ends=cap_ends)


def combine_meshes(parts):
    v_list, f_list, uv_list = [], [], []
    off = 0
    for item in parts:
        v, f = item[0], item[1]
        uv = item[2] if len(item) == 3 else item[3]
        v_list.append(v.astype(np.float32))
        f_list.append((f + off).astype(np.uint32))
        uv_list.append(uv.astype(np.float32))
        off += len(v)
    verts = np.vstack(v_list)
    faces = np.vstack(f_list)
    uvs = np.vstack(uv_list)
    norms = compute_vertex_normals(verts, faces)
    return verts, faces, norms, uvs


def make_node(name, verts, faces, norms, uvs, mat_name, base_color, metallic=0.05, roughness=0.55, ground_y=None, ao_strength=0.34, translation=None):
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

    def append_bytes(raw: bytes, target: int | None = None) -> int:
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
            "doubleSided": True,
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
        "asset": {"version": "2.0", "generator": "Top1-V15-Amphitheater-GLB-Compiler"},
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
