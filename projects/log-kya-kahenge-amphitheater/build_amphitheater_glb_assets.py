#!/usr/bin/env python3
"""
V15.0 Prestige GLB Asset Compiler for:
'Log Kya Kahenge — The Amphitheater of 1,000 Eyes' (`projects/log-kya-kahenge-amphitheater`)

Generates bespoke binary glTF 2.0 `.glb` assets (`POSITION`, `NORMAL`, `TEXCOORD_0`, `COLOR_0`):
  1. `amphitheater_coliseum_v15.glb`
  2. `life_hourglass_v15.glb`
  3. `golden_shackles_altar_v15.glb`
  4. `anatomical_ribcage_clockwork_v15.glb`
  5. `tribunal_masks_36_v15.glb` (+ `masks_rest_poses.json`)
  6. `atelier_and_ward_props_v15.glb`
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


# ==============================================================================
# 1. `amphitheater_coliseum_v15.glb`
# ==============================================================================
def build_amphitheater():
    nodes = []
    # Arena floor disc
    v_fl, f_fl, n_fl, uv_fl = make_lathe([(0.02, -0.08), (9.8, -0.08), (9.8, 0.0), (0.02, 0.0)], cols=64)
    nodes.append(make_node("Amphitheater_Floor", v_fl, f_fl, n_fl, uv_fl, "ObsidianMarbleFloor", [0.055, 0.052, 0.058, 1.0], metallic=0.08, roughness=0.26, ground_y=0.0))

    # Central stepped spotlight judgment dais (r = 1.48m -> 1.24m, y = 0..0.16m)
    v_dm, f_dm, n_dm, uv_dm = make_lathe([
        (0.02, 0.0), (1.52, 0.0), (1.52, 0.075), (1.30, 0.082), (1.30, 0.155), (0.02, 0.155)
    ], cols=56)
    nodes.append(make_node("Tribunal_Dais_Marble", v_dm, f_dm, n_dm, uv_dm, "ObsidianDaisMarble", [0.09, 0.085, 0.092, 1.0], metallic=0.10, roughness=0.28, ground_y=0.0))

    # Concentric 24K brass inlay rings on the dais
    brass_parts = []
    for r_in, r_out, yy in [(1.27, 1.32, 0.158), (0.92, 0.955, 0.158), (1.49, 1.535, 0.078)]:
        brass_parts.append(make_arc_bench(r_in, r_out, yy - 0.012, yy, -math.pi, math.pi, segs=64))
    vb, fb, nb, uvb = combine_meshes(brass_parts)
    nodes.append(make_node("Tribunal_Dais_Brass", vb, fb, nb, uvb, "Burnished24KBrass", [0.83, 0.68, 0.24, 1.0], metallic=0.92, roughness=0.22, ground_y=0.0))

    # Three curved amphitheater gallery tiers wrapping behind the subject (-Z hemisphere: theta in [0.35*pi .. 1.65*pi] where z = r*cos(th) < 0!)
    th0, th1 = 0.36 * math.pi, 1.64 * math.pi
    tier_risers = []
    bench_tops = []
    tier_specs = [
        (4.15, 5.05, 0.0, 0.92),
        (5.05, 6.05, 0.85, 1.92),
        (6.05, 7.15, 1.84, 3.05),
    ]
    for r0, r1, y0, y1 in tier_specs:
        tier_risers.append(make_arc_bench(r0, r1, y0, y1, th0, th1, segs=56))
        # Carved warm-ivory marble bench slab lip on top of each tier so empty seats read razor-clear under floodlights!
        bench_tops.append(make_arc_bench(r0 - 0.06, r0 + 0.56, y1, y1 + 0.085, th0 + 0.02, th1 - 0.02, segs=56))
        # Aisle divider steps
        for k_aisle in range(7):
            ang = th0 + (th1 - th0) * ((k_aisle + 0.5) / 7.0)
            rm = 0.5 * (r0 + r1)
            cx, cz = rm * math.sin(ang), rm * math.cos(ang)
            tier_risers.append(make_beveled_box(0.22, 0.14, 0.52, center=(cx, y1 + 0.06, cz), rows=6, cols=12))

    vt, ft, nt, uvt = combine_meshes(tier_risers)
    nodes.append(make_node("Amphitheater_Tiers_Marble", vt, ft, nt, uvt, "DarkTribunalMarble", [0.095, 0.090, 0.098, 1.0], metallic=0.08, roughness=0.38, ground_y=0.0))

    vs, fs, ns, uvs = combine_meshes(bench_tops)
    nodes.append(make_node("Amphitheater_Benches_Ivory", vs, fs, ns, uvs, "WarmIvoryStoneBench", [0.78, 0.73, 0.64, 1.0], metallic=0.04, roughness=0.44, ground_y=0.5))

    # 12 Classical Corinthian columns along the upper peristyle + entablature + overhead oculus ring
    col_parts = []
    for ci in range(12):
        ang = th0 + (th1 - th0) * (ci / 11.0)
        rc = 7.55
        cx, cz = rc * math.sin(ang), rc * math.cos(ang)
        col_parts.append(make_lathe([
            (0.34, 2.95), (0.34, 3.12), (0.25, 3.20), (0.22, 5.65), (0.32, 5.78), (0.36, 5.92)
        ], cols=20, center=(cx, 0.0, cz)))
    # Upper entablature beam & cathedral oculus ring
    col_parts.append(make_arc_bench(7.20, 7.92, 5.90, 6.32, th0 - 0.05, th1 + 0.05, segs=48))
    col_parts.append(make_arc_bench(1.35, 1.85, 6.35, 6.62, -math.pi, math.pi, segs=48))
    vc, fc, nc, uvc = combine_meshes(col_parts)
    nodes.append(make_node("Amphitheater_Columns_Arches", vc, fc, nc, uvc, "ShadowedMarbleColumns", [0.12, 0.115, 0.125, 1.0], metallic=0.08, roughness=0.42, ground_y=2.9))

    path = os.path.join(OUT_DIR, "amphitheater_coliseum_v15.glb")
    nv = write_glb(path, nodes)
    print(f"[GLB 1/6] {path} ({nv:,} verts)")


# ==============================================================================
# 2. `life_hourglass_v15.glb` (2.2 m Sculpted Brass-and-Quartz Life-Hourglass)
# ==============================================================================
def build_life_hourglass():
    nodes = []
    frame_parts = []
    # Top and bottom sculpted brass plinths + center waist collar (total height 2.18m)
    frame_parts.append(make_lathe([
        (0.01, 0.0), (0.48, 0.0), (0.48, 0.07), (0.40, 0.11), (0.36, 0.16), (0.01, 0.16)
    ], cols=36))
    frame_parts.append(make_lathe([
        (0.01, 2.02), (0.36, 2.02), (0.40, 2.07), (0.48, 2.11), (0.48, 2.18), (0.01, 2.18)
    ], cols=36))
    frame_parts.append(make_lathe([
        (0.075, 1.03), (0.135, 1.07), (0.145, 1.09), (0.135, 1.11), (0.075, 1.15)
    ], cols=32, cap_ends=False))
    # 4 fluted brass vertical pillars
    for k in range(4):
        ang = (0.25 + 0.5 * k) * math.pi
        px, pz = 0.37 * math.cos(ang), 0.37 * math.sin(ang)
        frame_parts.append(make_lathe([
            (0.028, 0.14), (0.022, 0.35), (0.032, 1.09), (0.022, 1.83), (0.028, 2.04)
        ], cols=16, center=(px, 0.0, pz)))
    vf, ff, nf, uvf = combine_meshes(frame_parts)
    nodes.append(make_node("Hourglass_Brass_Frame", vf, ff, nf, uvf, "Burnished24KBrass", [0.85, 0.69, 0.25, 1.0], metallic=0.94, roughness=0.20, ground_y=0.0))

    # Sculpted twin quartz bulbs
    bulb_prof = [
        (0.02, 0.17), (0.29, 0.28), (0.31, 0.62), (0.22, 0.88), (0.055, 1.07),
        (0.055, 1.11), (0.22, 1.30), (0.31, 1.56), (0.29, 1.90), (0.02, 2.01),
    ]
    vq, fq, nq, uvq = make_lathe(bulb_prof, cols=40)
    nodes.append(make_node("Hourglass_Quartz_Shell", vq, fq, nq, uvq, "QuartzGlassShell", [0.92, 0.95, 0.98, 1.0], metallic=0.05, roughness=0.08))

    # Upper sand mass (local origin at waist y=1.12 so scaling Y shrinks downward cleanly!)
    vu, fu, nu, uvu = make_lathe([
        (0.01, 0.0), (0.19, 0.17), (0.275, 0.42), (0.26, 0.66), (0.01, 0.68)
    ], cols=32)
    nodes.append(make_node("Hourglass_Upper_Sand", vu, fu, nu, uvu, "GoldenHourglassSand", [0.92, 0.74, 0.28, 1.0], metallic=0.35, roughness=0.42, translation=[0.0, 1.12, 0.0]))

    # Lower sand cone (local origin at base y=0.18 so scaling Y grows upward cleanly!)
    vl, fl, nl, uvl = make_lathe([
        (0.01, 0.0), (0.275, 0.04), (0.25, 0.22), (0.12, 0.42), (0.01, 0.52)
    ], cols=32)
    nodes.append(make_node("Hourglass_Lower_Sand", vl, fl, nl, uvl, "GoldenHourglassSand", [0.92, 0.74, 0.28, 1.0], metallic=0.35, roughness=0.42, translation=[0.0, 0.18, 0.0]))

    # Falling sand stream thread
    vs, fs, ns, uvs = make_lathe([(0.008, 0.22), (0.011, 0.65), (0.009, 1.11)], cols=12)
    nodes.append(make_node("Hourglass_Stream", vs, fs, ns, uvs, "GoldenHourglassSand", [0.98, 0.82, 0.36, 1.0], metallic=0.25, roughness=0.35))

    path = os.path.join(OUT_DIR, "life_hourglass_v15.glb")
    nv = write_glb(path, nodes)
    print(f"[GLB 2/6] {path} ({nv:,} verts)")


# ==============================================================================
# 3. `golden_shackles_altar_v15.glb` (S03 Altar + Articulated 24K Wrist Shackles)
# ==============================================================================
def make_half_cuff(sign: float = 1.0):
    """Semicircular sculpted 24K gold wrist cuff half centered at local (0,0,0)."""
    pts = []
    rads = []
    for i in range(18):
        ang = (-0.5 * math.pi + math.pi * (i / 17.0)) * sign
        pts.append([0.072 * math.cos(ang), 0.0, 0.072 * math.sin(ang)])
        rads.append(0.019)
    v, f, _, uv = make_tapered_tube(np.array(pts, dtype=np.float64), np.array(rads), cols=14, cap_ends=True)
    flange = make_beveled_box(0.036, 0.034, 0.028, bevel=0.005, center=(0.0, 0.0, 0.078 * sign), rows=6, cols=10)
    return combine_meshes([(v, f, uv), flange])


def make_chain_strand(p0, p1, n_links=11):
    parts = []
    p0 = np.array(p0, dtype=np.float64)
    p1 = np.array(p1, dtype=np.float64)
    for k in range(n_links):
        u = k / max(1, n_links - 1)
        mid = p0 * (1.0 - u) + p1 * u
        mid[1] -= 0.06 * math.sin(math.pi * u)
        pts = []
        rads = []
        for j in range(17):
            th = 2.0 * math.pi * (j / 16.0)
            lx = 0.026 * math.cos(th)
            ly = 0.042 * math.sin(th)
            if k % 2 == 0:
                pts.append(mid + np.array([lx, ly, 0.0]))
            else:
                pts.append(mid + np.array([0.0, ly, lx]))
            rads.append(0.0085)
        v, f, _, uv = make_tapered_tube(np.array(pts), np.array(rads), cols=10, cap_ends=False)
        parts.append((v, f, uv))
    return combine_meshes(parts)


def build_golden_shackles_altar():
    nodes = []
    # Stepped obsidian wedding podium
    podium_parts = [
        make_beveled_box(2.85, 0.14, 1.95, bevel=0.02, center=(0.0, 0.07, 0.0), rows=8, cols=16),
        make_beveled_box(2.35, 0.12, 1.55, bevel=0.02, center=(0.0, 0.20, 0.0), rows=8, cols=16),
    ]
    vp, fp, np_, uvp = combine_meshes(podium_parts)
    nodes.append(make_node("Altar_Obsidian_Plinth", vp, fp, np_, uvp, "ObsidianDaisMarble", [0.07, 0.065, 0.075, 1.0], metallic=0.10, roughness=0.26, ground_y=0.0))

    # Crimson ceremonial runner inlay
    vr, fr, nr, uvr = make_beveled_box(1.55, 0.022, 1.58, bevel=0.006, center=(0.0, 0.268, 0.0), rows=6, cols=14)
    nodes.append(make_node("Altar_Crimson_Inlay", vr, fr, nr, uvr, "CrimsonVelvetRunner", [0.62, 0.08, 0.11, 1.0], metallic=0.04, roughness=0.68))

    # Articulated 24K golden cuffs (left & right, A & B halves)
    for side_label in ("Left", "Right"):
        for half_label, sgn in (("CuffA", 1.0), ("CuffB", -1.0)):
            vc, fc, nc, uvc = make_half_cuff(sgn)
            nodes.append(make_node(f"Shackle_{side_label}_{half_label}", vc, fc, nc, uvc, "Shackle24KGold", [0.92, 0.75, 0.24, 1.0], metallic=0.96, roughness=0.16))

    # Heavy 24K gold chains & floor anchor rings aligned to Groom's wrists on 0.268m altar!
    vcl, fcl, ncl, uvcl = make_chain_strand([-0.14, 1.38, 0.16], [-0.06, 0.28, 0.34], n_links=13)
    nodes.append(make_node("Shackle_Chain_Left", vcl, fcl, ncl, uvcl, "Shackle24KGold", [0.90, 0.72, 0.22, 1.0], metallic=0.95, roughness=0.19))

    vcr, fcr, ncr, uvcr = make_chain_strand([-0.50, 1.38, 0.16], [-0.64, 0.28, 0.34], n_links=13)
    nodes.append(make_node("Shackle_Chain_Right", vcr, fcr, ncr, uvcr, "Shackle24KGold", [0.90, 0.72, 0.22, 1.0], metallic=0.95, roughness=0.19))

    path = os.path.join(OUT_DIR, "golden_shackles_altar_v15.glb")
    nv = write_glb(path, nodes)
    print(f"[GLB 3/6] {path} ({nv:,} verts)")


# ==============================================================================
# 4. `anatomical_ribcage_clockwork_v15.glb` (S05 Live Surgical Cutaway Sculpture)
# ==============================================================================
def build_anatomical_ribcage():
    nodes = []
    # Museum obsidian plinth
    vpl, fpl, npl, uvpl = make_beveled_box(1.25, 0.78, 0.92, bevel=0.025, center=(0.0, 0.39, 0.0), rows=8, cols=16)
    nodes.append(make_node("Ribcage_Pedestal_Obsidian", vpl, fpl, npl, uvpl, "ObsidianDaisMarble", [0.075, 0.072, 0.082, 1.0], metallic=0.10, roughness=0.28, ground_y=0.0))

    # Outer classical alabaster thoracic torso shell (y = 0.80 .. 2.24m) — live-sliced in S05!
    rows, cols = 34, 44
    rings = np.zeros((rows, cols, 3), dtype=np.float32)
    for r in range(rows):
        u = r / (rows - 1)
        yy = 0.80 + u * 1.44
        # Classical athletic torso silhouette (waist -> chest -> shoulders -> neck)
        wx = 0.34 + 0.16 * math.sin(math.pi * min(1.0, u * 1.18)) - 0.18 * max(0.0, u - 0.82) * 4.2
        wz = 0.22 + 0.09 * math.sin(math.pi * min(1.0, u * 1.12)) - 0.08 * max(0.0, u - 0.82) * 3.5
        wx = max(0.13, wx)
        wz = max(0.12, wz)
        for c in range(cols):
            th = 2.0 * math.pi * (c / cols)
            ct, st = math.cos(th), math.sin(th)
            # Subtle pectoral / sternum relief
            pect = 1.0 + 0.06 * max(0.0, st) * math.exp(-((u - 0.64) / 0.16) ** 2) * (1.0 - math.exp(-(ct * 3.2) ** 2))
            rings[r, c] = [wx * ct * pect, yy, wz * st * pect]
    vs, fs, ns, uvs = loft_rings_mesh(rings, closed_ring=True, cap_ends=True)
    nodes.append(make_node("Outer_Alabaster_Torso_Shell", vs, fs, ns, uvs, "AlabasterSculptureShell", [0.88, 0.84, 0.76, 1.0], metallic=0.03, roughness=0.38, ground_y=0.80))

    # Inner anatomical ivory ribcage (spine + sternum + 9 pairs of curved ribs + clavicles)
    rib_parts = []
    # Spine column
    spine_pts = np.array([[0.0, 0.84 + 0.14 * k, -0.15 + 0.02 * math.sin(k * 0.5)] for k in range(10)], dtype=np.float64)
    rib_parts.append(make_tapered_tube(spine_pts, np.full(10, 0.036), cols=14))
    # Sternum plate (slender so inner clockwork gears gleam cleanly through the ribcage!)
    rib_parts.append(make_beveled_box(0.042, 0.52, 0.024, bevel=0.008, center=(0.0, 1.62, 0.195), rows=6, cols=12))
    # 9 pairs of curved anatomical ribs
    for ri in range(9):
        v_frac = ri / 8.0
        y_base = 1.18 + v_frac * 0.68
        rx = 0.25 + 0.14 * math.sin(math.pi * (0.18 + 0.72 * v_frac))
        rz = 0.185
        for side in (-1.0, 1.0):
            pts = []
            rads = []
            attach_front = ri >= 2
            ang_max = 0.94 * math.pi if attach_front else 0.74 * math.pi
            for s in range(18):
                su = s / 17.0
                ang = su * ang_max
                px = side * rx * math.sin(ang)
                pz = -rz * math.cos(ang) + 0.015
                py = y_base - 0.055 * math.sin(math.pi * su)
                pts.append([px, py, pz])
                rads.append(0.017 - 0.004 * su)
            rib_parts.append(make_tapered_tube(np.array(pts, dtype=np.float64), np.array(rads), cols=12))

    vr, fr, nr, uvr = combine_meshes(rib_parts)
    nodes.append(make_node("Inner_Ivory_Ribcage", vr, fr, nr, uvr, "AnatomicalIvoryBone", [0.91, 0.87, 0.78, 1.0], metallic=0.04, roughness=0.40, ground_y=0.84))

    path = os.path.join(OUT_DIR, "anatomical_ribcage_clockwork_v15.glb")
    nv = write_glb(path, nodes)
    print(f"[GLB 4/6] {path} ({nv:,} verts)")


# ==============================================================================
# 5. `tribunal_masks_36_v15.glb` + `masks_rest_poses.json` (S08-S09 36 Masks)
# ==============================================================================
def make_sculpted_judgment_mask(seed_idx: int):
    """Sculpted theatrical porcelain society mask centered at local (0,0,0) facing +Z."""
    rows, cols = 16, 18
    rings = np.zeros((rows, cols, 3), dtype=np.float32)
    w = 0.105 + 0.010 * ((seed_idx % 3) - 1)
    h = 0.145 + 0.010 * (((seed_idx // 3) % 3) - 1)
    for r in range(rows):
        v = -1.0 + 2.0 * (r / (rows - 1))  # -1 chin .. +1 forehead
        chin_taper = 0.62 + 0.38 * math.cos(0.42 * math.pi * min(0.0, v) * -1.0) if v < 0 else (1.0 - 0.14 * (v ** 2))
        for c in range(cols):
            th = 2.0 * math.pi * (c / cols)
            ct, st = math.cos(th), math.sin(th)
            front = max(0.0, st)
            # Nose bridge + brow ridge + hollow eye sockets
            nose = 0.034 * front * math.exp(-((ct * 4.5) ** 2)) * math.exp(-(((v - 0.02) * 3.0) ** 2))
            brow = 0.018 * front * math.exp(-(((v - 0.36) * 5.2) ** 2))
            eye_L = -0.026 * front * math.exp(-(((ct + 0.42) * 5.2) ** 2 + ((v - 0.22) * 5.8) ** 2))
            eye_R = -0.026 * front * math.exp(-(((ct - 0.42) * 5.2) ** 2 + ((v - 0.22) * 5.8) ** 2))
            mouth = 0.012 * front * math.exp(-((ct * 3.4) ** 2 + ((v + 0.42) * 7.5) ** 2))
            xx = w * chin_taper * ct
            yy = h * v
            zz = 0.038 * st + nose + brow + eye_L + eye_R + mouth
            rings[r, c] = [xx, yy, zz]
    return loft_rings_mesh(rings, closed_ring=True, cap_ends=True)


def build_tribunal_masks():
    nodes = []
    # Ornate brass tribunal frame (width 1.96m, height 2.58m at z = -0.35m)
    frame_parts = [
        make_beveled_box(2.16, 0.14, 0.38, bevel=0.02, center=(0.0, 0.07, -0.35), rows=6, cols=14),
        make_beveled_box(0.11, 2.52, 0.14, bevel=0.015, center=(-0.98, 1.36, -0.35), rows=6, cols=12),
        make_beveled_box(0.11, 2.52, 0.14, bevel=0.015, center=(0.98, 1.36, -0.35), rows=6, cols=12),
        make_beveled_box(2.12, 0.14, 0.18, bevel=0.018, center=(0.0, 2.62, -0.35), rows=6, cols=14),
    ]
    vf, ff, nf, uvf = combine_meshes(frame_parts)
    nodes.append(make_node("Tribunal_Brass_Arch_Frame", vf, ff, nf, uvf, "Burnished24KBrass", [0.83, 0.67, 0.23, 1.0], metallic=0.92, roughness=0.22, ground_y=0.0))

    # 36 suspended ivory-porcelain judgment masks arranged in 6 cols x 6 rows inside the brass frame
    rest_shards = []
    idx = 0
    for r in range(6):
        for c in range(6):
            cx = -0.74 + c * (1.48 / 5.0) + (0.025 if r % 2 == 1 else -0.025)
            cy = 0.46 + r * (1.96 / 5.0)
            cz = -0.35 + 0.045 * math.sin(r * 1.1 + c * 0.9)
            vm, fm, nm, uvm = make_sculpted_judgment_mask(idx)
            # Alternate warm bone-ivory and dark obsidian-trimmed porcelain so Bullet-Time shatter sparkles!
            col = [0.91, 0.87, 0.79, 1.0] if (idx % 4 != 0) else [0.16, 0.15, 0.17, 1.0]
            mname = "IvoryPorcelainMask" if (idx % 4 != 0) else "ObsidianPorcelainMask"
            nodes.append(make_node(
                f"Mask_{idx:02d}", vm, fm, nm, uvm, mname, col,
                metallic=0.06, roughness=0.20, translation=[cx, cy, cz]
            ))
            rest_shards.append({
                "index": idx,
                "name": f"Mask_{idx:02d}",
                "restPos": [round(cx, 4), round(cy, 4), round(cz, 4)],
                "halfExtents": [0.105, 0.145, 0.048],
                "volume": 0.012,
            })
            idx += 1

    rest_path = os.path.join(OUT_DIR, "masks_rest_poses.json")
    with open(rest_path, "w", encoding="utf-8") as fh:
        json.dump({"shards": rest_shards}, fh, indent=2)

    path = os.path.join(OUT_DIR, "tribunal_masks_36_v15.glb")
    nv = write_glb(path, nodes)
    print(f"[GLB 5/6] {path} ({nv:,} verts) + {rest_path}")


# ==============================================================================
# 6. `atelier_and_ward_props_v15.glb` (S04 Guitar/Telescope + S10 Hospital Ward)
# ==============================================================================
def build_atelier_and_ward_props():
    nodes = []
    # S04 Acoustic Guitar (figure-8 body + neck + headstock)
    g_parts = []
    rows, cols = 14, 36
    rings = np.zeros((rows, cols, 3), dtype=np.float32)
    for r in range(rows):
        zz = -0.055 + 0.11 * (r / (rows - 1))
        bev = 0.92 if r in (0, rows - 1) else 1.0
        for c in range(cols):
            th = 2.0 * math.pi * (c / cols)
            yy = 0.24 * math.sin(th)
            waist = 0.165 - 0.045 * math.exp(-((yy * 5.2) ** 2)) + (0.032 if yy < 0 else 0.0)
            xx = waist * math.cos(th)
            rings[r, c] = [xx * bev, yy * bev, zz]
    vgb, fgb, _, uvgb = loft_rings_mesh(rings, closed_ring=True, cap_ends=True)
    g_parts.append((vgb, fgb, uvgb))
    g_parts.append(make_beveled_box(0.048, 0.46, 0.026, bevel=0.006, center=(0.0, 0.42, 0.01), rows=6, cols=10))
    g_parts.append(make_beveled_box(0.068, 0.12, 0.022, bevel=0.005, center=(0.0, 0.68, 0.005), rows=6, cols=10))
    vg, fg, ng, uvg = combine_meshes(g_parts)
    nodes.append(make_node("Dream_Guitar", vg, fg, ng, uvg, "WarmCedarGuitar", [0.76, 0.46, 0.18, 1.0], metallic=0.08, roughness=0.34))

    # S04 Brass Refractor Telescope + Tripod
    tel_tube = make_tapered_tube(
        np.array([[0.0, 0.92, -0.22], [0.0, 1.16, 0.28]], dtype=np.float64),
        np.array([0.028, 0.052]), cols=20
    )
    vt, ft, nt, uvt = tel_tube
    nodes.append(make_node("Dream_Telescope_Tube", vt, ft, nt, uvt, "Burnished24KBrass", [0.85, 0.68, 0.24, 1.0], metallic=0.92, roughness=0.22))

    tripod_parts = []
    for k in range(3):
        ang = (2.0 * math.pi * k) / 3.0
        tripod_parts.append(make_tapered_tube(
            np.array([[0.0, 0.98, 0.0], [0.28 * math.cos(ang), 0.0, 0.28 * math.sin(ang)]], dtype=np.float64),
            np.array([0.016, 0.011]), cols=10
        ))
    vtr, ftr, ntr, uvtr = combine_meshes(tripod_parts)
    nodes.append(make_node("Dream_Telescope_Tripod", vtr, ftr, ntr, uvtr, "DarkWalnutWood", [0.24, 0.15, 0.09, 1.0], metallic=0.05, roughness=0.52, ground_y=0.0))

    # S10 2 AM Hospital Ward Props: Stainless IV Stand + IV Bag + Bedside Slate Table + ECG Monitor Chassis
    iv_parts = [
        make_lathe([(0.01, 0.0), (0.24, 0.0), (0.24, 0.04), (0.03, 0.08), (0.016, 1.82), (0.01, 1.84)], cols=18),
        make_beveled_box(0.32, 0.018, 0.018, bevel=0.004, center=(0.0, 1.82, 0.0), rows=6, cols=10),
    ]
    viv, fiv, niv, uviv = combine_meshes(iv_parts)
    nodes.append(make_node("Hospital_IV_Stand", viv, fiv, niv, uviv, "ClinicalChrome", [0.82, 0.85, 0.88, 1.0], metallic=0.92, roughness=0.18, ground_y=0.0))

    vbag, fbag, nbag, uvbag = make_beveled_box(0.11, 0.21, 0.048, bevel=0.016, center=(0.13, 1.64, 0.0), rows=8, cols=12)
    nodes.append(make_node("Hospital_IV_Bag", vbag, fbag, nbag, uvbag, "ClinicalSalineBag", [0.78, 0.88, 0.94, 1.0], metallic=0.05, roughness=0.16))

    # Bedside slate table (height 0.70m)
    tbl_parts = [
        make_beveled_box(0.86, 0.045, 0.56, bevel=0.010, center=(0.0, 0.68, 0.0), rows=8, cols=16),
        make_beveled_box(0.05, 0.66, 0.05, bevel=0.008, center=(-0.36, 0.33, -0.22), rows=6, cols=10),
        make_beveled_box(0.05, 0.66, 0.05, bevel=0.008, center=(0.36, 0.33, -0.22), rows=6, cols=10),
        make_beveled_box(0.05, 0.66, 0.05, bevel=0.008, center=(-0.36, 0.33, 0.22), rows=6, cols=10),
        make_beveled_box(0.05, 0.66, 0.05, bevel=0.008, center=(0.36, 0.33, 0.22), rows=6, cols=10),
    ]
    vtb, ftb, ntb, uvtb = combine_meshes(tbl_parts)
    nodes.append(make_node("Hospital_Bedside_Table", vtb, ftb, ntb, uvtb, "ObsidianDaisMarble", [0.09, 0.092, 0.105, 1.0], metallic=0.12, roughness=0.30, ground_y=0.0))

    # Clinical ECG Vital-Signs Monitor Chassis
    ecg_parts = [
        make_beveled_box(0.38, 0.28, 0.11, bevel=0.016, center=(0.0, 0.88, 0.0), rows=8, cols=14),
        make_beveled_box(0.16, 0.08, 0.14, bevel=0.010, center=(0.0, 0.72, -0.02), rows=6, cols=12),
    ]
    vecg, fecg, necg, uvecg = combine_meshes(ecg_parts)
    nodes.append(make_node("Hospital_ECG_Monitor_Body", vecg, fecg, necg, uvecg, "ClinicalMonitorBody", [0.14, 0.15, 0.17, 1.0], metallic=0.22, roughness=0.42))

    path = os.path.join(OUT_DIR, "atelier_and_ward_props_v15.glb")
    nv = write_glb(path, nodes)
    print(f"[GLB 6/6] {path} ({nv:,} verts)")


if __name__ == "__main__":
    build_amphitheater()
    build_life_hourglass()
    build_golden_shackles_altar()
    build_anatomical_ribcage()
    build_tribunal_masks()
    build_atelier_and_ward_props()
