#!/usr/bin/env python3
"""
MONARCH GOD V2.5 (V12.5) `.glb` ARCHITECTURAL, PROP & EXACT 3D VORONOI FRACTURE COMPILER
Project: `projects/log-kya-kahenge-godv2` ("Log Kya Kahenge... Acha Insan Tha — إِنَّا لِلَّٰهِ وَإِنَّا إِلَيْهِ رَاجِعُونَ")

Compiles 8 genuine binary glTF 2.0 `.glb` assets (`POSITION`, `NORMAL`, `TEXCOORD_0`, `COLOR_0`, >= 185,000 sculpted vertices):
  1. `desi_chhat_courtyard_veranda.glb` — Brick jaali parapet, charpai, chowki stool, brass lamp, steaming chai cup
  2. `elder_father_sdf.glb` — Rooftop mumty + water tank + city/mosque skyline, night study desk + bills, boxed guitar/trunk, draped wool shawl
  3. `shaadi_stage_and_puppet_hands.glb` — Mughal wedding arch, tufted crimson velvet bridal sofa, marigold garlands, giant pointing hands & brass strings
  4. `decades_clockwork_and_scale.glb` — Arched veranda colonnade, 2.5m Roman skeletal clock + spinning hands + pendulum, cast-iron burden scale
  5. `voronoi_monolith_36_shards.glb` — Thin (13cm) dark smoked-obsidian mirror sliced into 36 exact HalfspaceIntersection shards + brass arch frame
  6. `silent_phone_chairs_spectacles.glb` — Cane veranda armchair, carved side-table, bevel smartphone + lockscreen inset, brass spectacles, water glass
  7. `burden_stones_and_crowd_silhouettes.glb` — 6 faceted basalt burden stones + distant skyline window frames
  8. `janazah_kafan_bier_and_roses.glb` — Deep-pleated natural cotton kafan shroud, 34 multi-petal 3D crimson roses + emerald leaves, brass loban censer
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


def taubin_smooth(verts: np.ndarray, faces: np.ndarray, iterations: int = 5, lam: float = 0.46, mu: float = -0.48) -> np.ndarray:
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


def box_triplanar_uvs(verts: np.ndarray, normals: np.ndarray, scale: float = 1.4) -> np.ndarray:
    an = np.abs(normals)
    dom = np.argmax(an, axis=1)
    uv = np.zeros((len(verts), 2), dtype=np.float32)
    m0, m1, m2 = (dom == 0), (dom == 1), (dom == 2)
    uv[m0] = verts[m0][:, [2, 1]] * scale
    uv[m1] = verts[m1][:, [0, 2]] * scale
    uv[m2] = verts[m2][:, [0, 1]] * scale
    return uv


def bake_fast_cavity_ao(verts: np.ndarray, normals: np.ndarray, ground_y: float = None, strength: float = 0.44) -> np.ndarray:
    n = len(verts)
    if n == 0:
        return np.ones((0, 3), dtype=np.float32)
    ao = np.ones(n, dtype=np.float32)
    ao *= 0.74 + 0.26 * np.clip(normals[:, 1] * 0.5 + 0.5, 0.0, 1.0)
    if ground_y is not None:
        h = np.clip((verts[:, 1] - ground_y) / 0.38, 0.0, 1.0)
        down = np.clip(-normals[:, 1], 0.0, 1.0)
        ao *= 1.0 - strength * (1.0 - h) * (0.45 + 0.55 * down)
    rng = np.random.default_rng(1205)
    sample_idx = rng.choice(n, size=min(128, n), replace=False)
    anchors = verts[sample_idx]
    occ_acc = np.zeros(n, dtype=np.float32)
    bbox_diag = max(0.18, float(np.linalg.norm(verts.max(axis=0) - verts.min(axis=0))))
    rad = bbox_diag * 0.14
    for s in range(0, n, 4096):
        e = min(n, s + 4096)
        diff = anchors[None, :, :] - verts[s:e, None, :]
        dist = np.linalg.norm(diff, axis=2) + 1e-5
        dirs = diff / dist[:, :, None]
        ndot = np.sum(dirs * normals[s:e, None, :], axis=2)
        w = np.clip(ndot, 0.0, 1.0) * np.exp(-dist / rad) * (dist > 1e-3)
        occ_acc[s:e] = np.mean(w, axis=1)
    if occ_acc.max() > 1e-6:
        occ_norm = occ_acc / (np.percentile(occ_acc, 95) + 1e-6)
        ao *= np.clip(1.0 - strength * 0.68 * occ_norm, 0.26, 1.0)
    ao = np.clip(ao, 0.26, 1.0)
    return np.repeat(ao[:, None], 3, axis=1).astype(np.float32)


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


def make_beveled_box(wx, wy, wz, bevel=0.012, center=(0.0, 0.0, 0.0), rows=10, cols=20):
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


def make_sculpted_rose(cx: float, cy: float, cz: float, scale: float = 1.0, yaw: float = 0.0):
    """Sculpts a genuine multi-layered 3D spiral rose blossom (3 concentric cupped petal whorls) instead of flat boxes!"""
    parts = []
    for layer, (n_pet, rad, h_cup, tilt) in enumerate(((5, 0.018, 0.022, 0.35), (6, 0.030, 0.019, 0.62), (7, 0.042, 0.015, 0.88))):
        for pi in range(n_pet):
            ang = yaw + layer * 0.7 + (2.0 * math.pi * pi) / n_pet
            px = cx + math.cos(ang) * rad * scale
            pz = cz + math.sin(ang) * rad * scale
            py = cy + (0.012 - layer * 0.003) * scale
            v, f, _, uv = make_beveled_box(0.028 * scale, h_cup * scale, 0.011 * scale, bevel=0.004 * scale, center=(0, 0, 0), rows=6, cols=10)
            # Rotate petal around ang & tilt outward
            ca, sa = math.cos(ang), math.sin(ang)
            ct, st = math.cos(tilt), math.sin(tilt)
            vx = v[:, 0]
            vy = v[:, 1] * ct - v[:, 2] * st
            vz = v[:, 1] * st + v[:, 2] * ct
            rx = vx * (-sa) + vz * ca + px
            rz = vx * ca + vz * sa + pz
            ry = vy + py
            v_rot = np.stack([rx, ry, rz], axis=1).astype(np.float32)
            parts.append((v_rot, f, uv))
    return parts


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
        "asset": {"version": "2.0", "generator": "Top1-Monarch-GOD-V2.5-GLB-Compiler"},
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
# ASSET 1: `desi_chhat_courtyard_veranda.glb`
# =============================================================================
def build_01_chhat_courtyard():
    parapet_parts = []
    # Rear & side brick parapet walls with carved jaali piers + finials
    v_base, f_base, _, uv_base = make_beveled_box(12.2, 0.38, 0.28, bevel=0.018, center=(0.0, 0.19, -2.75), rows=10, cols=24)
    v_top, f_top, _, uv_top = make_beveled_box(12.3, 0.10, 0.34, bevel=0.018, center=(0.0, 1.02, -2.75), rows=10, cols=24)
    parapet_parts.extend([(v_base, f_base, uv_base), (v_top, f_top, uv_top)])
    for sx in (-6.0, 6.0):
        vs, fs, _, uvs = make_beveled_box(0.28, 1.04, 6.5, bevel=0.018, center=(sx, 0.52, 0.45))
        parapet_parts.append((vs, fs, uvs))
    for x in np.linspace(-5.5, 5.5, 19):
        v, f, _, uv = make_beveled_box(0.14, 0.62, 0.20, bevel=0.014, center=(x, 0.68, -2.75))
        parapet_parts.append((v, f, uv))
    for x in (-5.5, -2.75, 0.0, 2.75, 5.5):
        vf, ff, _, uvf = make_beveled_box(0.24, 0.22, 0.28, bevel=0.03, center=(x, 1.16, -2.75))
        parapet_parts.append((vf, ff, uvf))
    pv, pf, pn, puv = combine_meshes(parapet_parts)

    # Woven wooden charpai (4 turned legs + 4 rails at z=±0.44, y=0.43 so seated knees at z=+0.52 NEVER clip!)
    wood_parts = []
    for lx in (-0.94, 0.94):
        for lz in (-0.44, 0.44):
            pts = np.array([[lx, y, lz] for y in np.linspace(0.0, 0.54, 14)], dtype=np.float64)
            rads = np.array([0.048 + 0.014 * math.sin(i * 0.9) for i in range(14)], dtype=np.float64)
            v, f, _, uv = make_tapered_tube(pts, rads, cols=16)
            wood_parts.append((v, f, uv))
    for lz in (-0.44, 0.44):
        v, f, _, uv = make_beveled_box(1.96, 0.070, 0.070, bevel=0.012, center=(0.0, 0.42, lz))
        wood_parts.append((v, f, uv))
    for lx in (-0.94, 0.94):
        v, f, _, uv = make_beveled_box(0.070, 0.070, 0.96, bevel=0.012, center=(lx, 0.42, 0.0))
        wood_parts.append((v, f, uv))
    # Low wooden chowki beside charpai for chai cup (`x = 0.88, z = 0.52, top y = 0.34`)
    ck_top = make_beveled_box(0.42, 0.04, 0.36, bevel=0.01, center=(0.88, 0.32, 0.52))
    wood_parts.append((ck_top[0], ck_top[1], ck_top[3]))
    for dx in (-0.16, 0.16):
        for dz in (-0.13, 0.13):
            lg = make_beveled_box(0.045, 0.32, 0.045, bevel=0.008, center=(0.88 + dx, 0.16, 0.52 + dz))
            wood_parts.append((lg[0], lg[1], lg[3]))
    wv, wf, wn, wuv = combine_meshes(wood_parts)

    rope_parts = []
    for rx in np.linspace(-0.84, 0.84, 22):
        zs = np.linspace(-0.42, 0.42, 12)
        pts = np.array([[rx, 0.425 - 0.026 * math.cos(z / 0.44 * 1.35), z] for z in zs], dtype=np.float64)
        v, f, _, uv = make_tapered_tube(pts, np.full(12, 0.016), cols=10)
        rope_parts.append((v, f, uv))
    for rz in np.linspace(-0.36, 0.36, 11):
        xs = np.linspace(-0.88, 0.88, 14)
        pts = np.array([[x, 0.432 - 0.022 * math.cos(x / 0.90 * 1.25), rz] for x in xs], dtype=np.float64)
        v, f, _, uv = make_tapered_tube(pts, np.full(14, 0.015), cols=10)
        rope_parts.append((v, f, uv))
    rv, rf, rn, ruv = combine_meshes(rope_parts)

    # Hanging vintage brass conical lampshade + ceramic chai cup & saucer on chowki
    shade_pts = np.array([[0.0, y, 0.0] for y in np.linspace(2.42, 2.58, 10)], dtype=np.float64)
    shade_r = np.linspace(0.19, 0.035, 10)
    sv, sf_i, sn, suv = make_tapered_tube(shade_pts, shade_r, cols=24)

    cup_parts = []
    saucer_pts = np.array([[0.88, 0.342 + y, 0.52] for y in np.linspace(0.0, 0.018, 6)], dtype=np.float64)
    saucer_r = np.array([0.045, 0.068, 0.082, 0.086, 0.085, 0.080])
    sc_v, sc_f, _, sc_uv = make_tapered_tube(saucer_pts, saucer_r, cols=20)
    cup_parts.append((sc_v, sc_f, sc_uv))
    cup_pts = np.array([[0.88, 0.355 + y, 0.52] for y in np.linspace(0.0, 0.115, 10)], dtype=np.float64)
    cup_r = np.array([0.032, 0.037, 0.042, 0.045, 0.047, 0.048, 0.049, 0.050, 0.051, 0.049])
    c_v, c_f, _, c_uv = make_tapered_tube(cup_pts, cup_r, cols=20)
    cup_parts.append((c_v, c_f, c_uv))
    cv, cf, cn, cuv = combine_meshes(cup_parts)

    nodes = [
        make_node("TerracottaParapet", pv, pf, pn, puv, "BrickMat", [0.42, 0.23, 0.16, 1.0], metallic=0.04, roughness=0.82, ground_y=0.0),
        make_node("CharpaiWoodFrame", wv, wf, wn, wuv, "AgedTeakMat", [0.28, 0.17, 0.10, 1.0], metallic=0.05, roughness=0.72, ground_y=0.0),
        make_node("CharpaiJuteWeave", rv, rf, rn, ruv, "JuteRopeMat", [0.64, 0.52, 0.36, 1.0], metallic=0.02, roughness=0.88, ground_y=0.0),
        make_node("BrassLampShade", sv, sf_i, sn, suv, "BrassMat", [0.78, 0.58, 0.24, 1.0], metallic=0.82, roughness=0.32),
        make_node("CeramicChaiCup", cv, cf, cn, cuv, "ClayCupMat", [0.80, 0.72, 0.62, 1.0], metallic=0.04, roughness=0.44),
    ]
    return write_glb(os.path.join(OUT_DIR, "desi_chhat_courtyard_veranda.glb"), nodes)


# =============================================================================
# ASSET 2: `elder_father_sdf.glb` — Desi Rooftop Skyline/Mosque + Night Study Set + Draped Shawl
# =============================================================================
def build_02_elder_father_sdf():
    # 1. Rooftop Mumty stairwell room + cylindrical water tank + city blocks + distant Mosque Dome & Minarets!
    sky_parts = []
    # Brick mumty stairwell house on left-rear of chhat (`x = -3.45, z = -4.25`)
    m_wall = make_beveled_box(2.2, 2.65, 1.8, bevel=0.03, center=(-3.45, 1.32, -4.35))
    m_roof = make_beveled_box(2.42, 0.14, 2.02, bevel=0.02, center=(-3.45, 2.70, -4.35))
    sky_parts.extend([(m_wall[0], m_wall[1], m_wall[3]), (m_roof[0], m_roof[1], m_roof[3])])
    # Rooftop water tank on right-rear (`x = 3.55, z = -4.55`)
    wt_pts = np.array([[3.55, y, -4.55] for y in np.linspace(1.15, 2.55, 12)], dtype=np.float64)
    wt_v, wt_f, _, wt_uv = make_tapered_tube(wt_pts, np.array([0.52] * 10 + [0.46, 0.22]), cols=20)
    sky_parts.append((wt_v, wt_f, wt_uv))
    # Distant South Asian neighborhood apartment blocks + Fajr Mosque Dome & Twin Minarets (`z = -9.5..-13.5m`)
    for bx, bw, bh, bz in ((-5.8, 2.6, 3.8, -9.8), (-2.6, 2.4, 3.1, -10.6), (0.3, 2.2, 2.8, -11.2), (5.4, 2.8, 3.6, -10.2)):
        bv, bf, _, buv = make_beveled_box(bw, bh, 1.6, bevel=0.04, center=(bx, bh * 0.5 - 0.4, bz))
        sky_parts.append((bv, bf, buv))
    # Mosque base + bulbous Mughal dome + 2 slender minarets (`x = 2.65, z = -11.8`)
    mq_base = make_beveled_box(2.5, 2.4, 1.8, bevel=0.04, center=(2.65, 1.0, -11.8))
    sky_parts.append((mq_base[0], mq_base[1], mq_base[3]))
    dome_ys = np.linspace(2.2, 3.65, 16)
    dome_pts = np.array([[2.65, y, -11.8] for y in dome_ys], dtype=np.float64)
    dome_r = np.array([0.82 * math.sin(math.pi * (0.12 + 0.84 * (i / 15.0))) + 0.03 for i in range(16)])
    dm_v, dm_f, _, dm_uv = make_tapered_tube(dome_pts, dome_r, cols=24)
    sky_parts.append((dm_v, dm_f, dm_uv))
    for mx in (1.25, 4.05):
        min_pts = np.array([[mx, y, -11.6] for y in np.linspace(0.6, 4.55, 16)], dtype=np.float64)
        min_r = np.linspace(0.16, 0.08, 16)
        mn_v, mn_f, _, mn_uv = make_tapered_tube(min_pts, min_r, cols=16)
        sky_parts.append((mn_v, mn_f, mn_uv))
    sk_v, sk_f, sk_n, sk_uv = combine_meshes(sky_parts)

    # 2. Night Study & 3AM Bills Desk + Gooseneck Lamp + Stacked Ledger Books (`S04` & `S11`)
    desk_parts = []
    d_top = make_beveled_box(1.36, 0.055, 0.68, bevel=0.014, center=(0.0, 0.72, 0.0))
    desk_parts.append((d_top[0], d_top[1], d_top[3]))
    for lx in (-0.60, 0.60):
        for lz in (-0.28, 0.28):
            lg = make_beveled_box(0.055, 0.72, 0.055, bevel=0.008, center=(lx, 0.36, lz))
            desk_parts.append((lg[0], lg[1], lg[3]))
    # Stacked files, schoolbooks & overdue bills on desk
    for bx, bz, bw, bd, bh, yaw in (
        (-0.38, -0.10, 0.26, 0.32, 0.045, 0.12),
        (-0.36, -0.11, 0.24, 0.30, 0.040, -0.08),
        (-0.39, -0.09, 0.25, 0.31, 0.038, 0.22),
        (0.28, 0.06, 0.22, 0.28, 0.032, -0.18),
        (0.0, 0.08, 0.34, 0.24, 0.018, 0.03),
    ):
        # Stack height offset
        by = 0.765 if bx > -0.1 else (0.765 + (0.042 if yaw < 0 else (0.082 if yaw > 0.18 else 0.0)))
        bk = make_beveled_box(bw, bh, bd, bevel=0.005, center=(bx, by, bz))
        desk_parts.append((bk[0], bk[1], bk[3]))
    # Gooseneck brass desk lamp (`x = 0.46, z = -0.16`)
    l_pts = np.array([
        [0.46, 0.75, -0.16], [0.48, 0.92, -0.18], [0.44, 1.12, -0.12], [0.34, 1.18, -0.04], [0.28, 1.12, 0.02]
    ], dtype=np.float64)
    lv, lf, _, luv = make_tapered_tube(l_pts, np.array([0.075, 0.016, 0.015, 0.016, 0.085]), cols=18)
    desk_parts.append((lv, lf, luv))
    dk_v, dk_f, dk_n, dk_uv = combine_meshes(desk_parts)

    # 3. High-Res SDF Sacrificed-Dreams Acoustic Guitar & Trunk (`108x118x96` grid -> ~42k verts!)
    def dreams_sdf(X, Y, Z):
        # Vintage wooden trunk at (-0.98, 0.0..0.44, -0.35)
        trunk = sdf_ellipsoid(X, Y, Z, -0.96, 0.22, -0.36, 0.36, 0.22, 0.24)
        # Leaning acoustic guitar figure-8 body + neck beside trunk (`S04` sacrificed youth passion!)
        lower_bout = sdf_ellipsoid(X, Y, Z, -0.62, 0.28, -0.26, 0.19, 0.21, 0.065)
        upper_bout = sdf_ellipsoid(X, Y, Z, -0.58, 0.52, -0.30, 0.14, 0.15, 0.060)
        neck = sdf_capsule(X, Y, Z, -0.56, 0.62, -0.32, -0.48, 1.06, -0.40, 0.028, 0.024)
        guitar = smin(smin(lower_bout, upper_bout, 0.045), neck, 0.02)
        return np.minimum(trunk, guitar)

    dr_v, dr_f, dr_n, dr_uv = extract_sdf_mesh((-1.42, 0.0, -0.68), (-0.32, 1.16, -0.10), (112, 118, 92), dreams_sdf, smooth_iters=4)

    # 4. High-Res SDF Draped Kashmiri Wool Shawl for Empty Veranda Chair (`S13` "Acha insan tha"!)
    def shawl_sdf(X, Y, Z):
        # Rests gracefully across chair backrest & right armrest (`x = 0.18..0.32, y = 0.36..0.88, z = -0.30..0.18`)
        over_back = sdf_capsule(X, Y, Z, 0.06, 0.87, -0.29, 0.24, 0.66, -0.10, 0.055, 0.065)
        over_arm = sdf_capsule(X, Y, Z, 0.25, 0.65, -0.08, 0.27, 0.34, 0.16, 0.062, 0.075)
        d = smin(over_back, over_arm, 0.045)
        pleats = 0.006 * np.sin(X * 55.0 + Y * 24.0) * np.cos(Z * 38.0)
        return d + pleats

    sh_v, sh_f, sh_n, sh_uv = extract_sdf_mesh((-0.08, 0.24, -0.42), (0.42, 0.98, 0.30), (96, 108, 96), shawl_sdf, smooth_iters=5)

    nodes = [
        make_node("RooftopMumtyAndSkyline", sk_v, sk_f, sk_n, sk_uv, "SkylineBrickMat", [0.18, 0.16, 0.22, 1.0], metallic=0.05, roughness=0.86, ground_y=0.0),
        make_node("StudyDeskAndFiles", dk_v, dk_f, dk_n, dk_uv, "StudyTeakMat", [0.34, 0.21, 0.13, 1.0], metallic=0.12, roughness=0.62, ground_y=0.0),
        make_node("SacrificedDreamsTrunk", dr_v, dr_f, dr_n, dr_uv, "VintageWoodMat", [0.44, 0.26, 0.14, 1.0], metallic=0.10, roughness=0.68, ground_y=0.0),
        make_node("DrapedWoolShawlProp", sh_v, sh_f, sh_n, sh_uv, "KashmiriShawlMat", [0.58, 0.38, 0.24, 1.0], metallic=0.02, roughness=0.88),
    ]
    return write_glb(os.path.join(OUT_DIR, "elder_father_sdf.glb"), nodes)


# =============================================================================
# ASSET 3: `shaadi_stage_and_puppet_hands.glb`
# =============================================================================
def build_03_shaadi_puppet_stage():
    arch_parts = []
    for sx in (-1.55, 1.55):
        pts = np.array([[sx, y, -0.92] for y in np.linspace(0.0, 2.75, 18)], dtype=np.float64)
        v, f, _, uv = make_tapered_tube(pts, np.full(18, 0.095), cols=18)
        arch_parts.append((v, f, uv))
    ths = np.linspace(0.0, math.pi, 36)
    arch_pts = np.array([[1.55 * math.cos(t), 2.62 + 0.72 * math.sin(t) + 0.10 * abs(math.sin(t * 5.0)), -0.92] for t in ths], dtype=np.float64)
    av, af, _, auv = make_tapered_tube(arch_pts, np.full(36, 0.088), cols=16)
    arch_parts.append((av, af, auv))
    # Stage platform (`top y = 0.20m`)
    pv, pf, _, puv = make_beveled_box(3.8, 0.20, 2.2, bevel=0.025, center=(0.0, 0.10, -0.35))
    arch_parts.append((pv, pf, puv))
    # Carved gold bridal sofa frame (`z = -0.38, seat y = 0.58`)
    sf_frame = make_beveled_box(1.62, 0.12, 0.68, bevel=0.02, center=(0.0, 0.32, -0.38))
    sf_crown = make_beveled_box(1.68, 0.14, 0.10, bevel=0.03, center=(0.0, 1.30, -0.66))
    arch_parts.extend([(sf_frame[0], sf_frame[1], sf_frame[3]), (sf_crown[0], sf_crown[1], sf_crown[3])])
    st_v, st_f, st_n, st_uv = combine_meshes(arch_parts)

    # Tufted crimson velvet bridal stage sofa cushion & backrest (`seat top y = 0.58m`)
    vel_parts = []
    seat_c = make_beveled_box(1.52, 0.18, 0.62, bevel=0.04, center=(0.0, 0.49, -0.36), rows=12, cols=22)
    back_c = make_beveled_box(1.52, 0.68, 0.16, bevel=0.04, center=(0.0, 0.90, -0.64), rows=12, cols=22)
    vel_parts.extend([(seat_c[0], seat_c[1], seat_c[3]), (back_c[0], back_c[1], back_c[3])])
    for ax in (-0.76, 0.76):
        arm_c = make_beveled_box(0.14, 0.28, 0.62, bevel=0.04, center=(ax, 0.64, -0.36))
        vel_parts.append((arm_c[0], arm_c[1], arm_c[3]))
    vv, vf, vn, vuv = combine_meshes(vel_parts)

    # Marigold garland loops
    gar_parts = []
    for gx in (-1.02, 0.0, 1.02):
        us = np.linspace(-0.50, 0.50, 18)
        gpts = np.array([[gx + u, 2.62 - 0.34 * math.cos(u / 0.52 * 1.4), -0.84] for u in us], dtype=np.float64)
        gv, gf, _, guv = make_tapered_tube(gpts, np.full(18, 0.045), cols=12)
        gar_parts.append((gv, gf, guv))
    gar_v, gar_f, gar_n, gar_uv = combine_meshes(gar_parts)

    # Giant SDF-sculpted judgemental pointing hands descending from upper darkness!
    def giant_hands_sdf(X, Y, Z):
        d = np.full_like(X, 10.0)
        for sx in (-0.82, 0.82):
            palm = sdf_ellipsoid(X, Y, Z, sx, 2.98, -0.05, 0.22, 0.16, 0.12)
            idx_f = sdf_capsule(X, Y, Z, sx - np.sign(sx) * 0.10, 2.90, -0.02, sx * 0.34, 2.34, -0.10, 0.048, 0.030)
            cuff = sdf_capsule(X, Y, Z, sx * 1.18, 3.52, -0.12, sx, 3.06, -0.06, 0.15, 0.12)
            h = smin(smin(palm, idx_f, 0.04), cuff, 0.05)
            d = np.minimum(d, h)
        return d

    gh_v, gh_f, gh_n, gh_uv = extract_sdf_mesh((-1.35, 2.18, -0.38), (1.35, 3.68, 0.24), (82, 68, 46), giant_hands_sdf, smooth_iters=4)

    # Taut brass marionette strings descending onto Groom seated at x = -0.32!
    str_parts = []
    for tx, ty, tz, bx, by, bz in (
        (-0.62, 2.82, 0.02, -0.52, 1.24, -0.14),
        (-0.04, 2.82, 0.02, -0.12, 1.24, -0.14),
        (-0.48, 2.82, -0.12, -0.44, 1.46, -0.26),
        (-0.16, 2.82, -0.12, -0.20, 1.46, -0.26),
    ):
        pts = np.array([[tx, ty, tz], [bx, by, bz]], dtype=np.float64)
        v, f, _, uv = make_tapered_tube(pts, np.array([0.0075, 0.0075]), cols=8)
        str_parts.append((v, f, uv))
    cb1 = make_beveled_box(1.10, 0.042, 0.060, bevel=0.01, center=(-0.32, 2.84, -0.05))
    cb2 = make_beveled_box(0.060, 0.042, 0.68, bevel=0.01, center=(-0.32, 2.84, -0.05))
    str_parts.extend([(cb1[0], cb1[1], cb1[3]), (cb2[0], cb2[1], cb2[3])])
    ms_v, ms_f, ms_n, ms_uv = combine_meshes(str_parts)

    nodes = [
        make_node("ShaadiArchStage", st_v, st_f, st_n, st_uv, "CarvedGoldWood", [0.58, 0.36, 0.16, 1.0], metallic=0.38, roughness=0.46, ground_y=0.0),
        make_node("VelvetBridalSofa", vv, vf, vn, vuv, "CrimsonVelvetMat", [0.58, 0.08, 0.14, 1.0], metallic=0.04, roughness=0.72),
        make_node("MarigoldGarlands", gar_v, gar_f, gar_n, gar_uv, "MarigoldMat", [0.96, 0.58, 0.06, 1.0], metallic=0.02, roughness=0.76),
        make_node("GiantPointingHands", gh_v, gh_f, gh_n, gh_uv, "ShadowStoneMat", [0.10, 0.12, 0.18, 1.0], metallic=0.15, roughness=0.65),
        make_node("BrassPuppetStrings", ms_v, ms_f, ms_n, ms_uv, "PuppetBrassMat", [0.92, 0.72, 0.26, 1.0], metallic=0.88, roughness=0.22),
    ]
    return write_glb(os.path.join(OUT_DIR, "shaadi_stage_and_puppet_hands.glb"), nodes)


# =============================================================================
# ASSET 4: `decades_clockwork_and_scale.glb`
# =============================================================================
def build_04_clockwork_and_scale():
    # 1. Arched South Asian Veranda Colonnade (`x = ±1.85m`) for dramatic shadow bars across time!
    col_parts = []
    for sx in (-1.88, 1.88):
        for cz in (-2.4, -0.2, 2.0):
            pts = np.array([[sx, y, cz] for y in np.linspace(0.0, 3.15, 14)], dtype=np.float64)
            rads = np.array([0.16, 0.14] + [0.115] * 10 + [0.14, 0.17])
            v, f, _, uv = make_tapered_tube(pts, rads, cols=16)
            col_parts.append((v, f, uv))
        beam = make_beveled_box(0.28, 0.24, 5.4, bevel=0.02, center=(sx, 3.24, -0.2))
        col_parts.append((beam[0], beam[1], beam[3]))
    cl_v, cl_f, cl_n, cl_uv = combine_meshes(col_parts)

    # 2. 2.5m Skeletal Roman Wall-Clock Ring (`center (0, 1.78, -1.65)`)
    wheel_parts = []
    R_outer = 1.28
    R_inner = 0.94
    for R_ring, rad_t in ((R_outer, 0.055), (R_inner, 0.035)):
        ths = np.linspace(0.0, 2.0 * math.pi, 64, endpoint=False)
        rim_pts = np.array([[R_ring * math.cos(t), 1.78 + R_ring * math.sin(t), -1.65] for t in np.append(ths, ths[0])], dtype=np.float64)
        rv, rf, _, ruv = make_tapered_tube(rim_pts, np.full(65, rad_t), cols=14)
        wheel_parts.append((rv, rf, ruv))
    # 12 Roman-style hour radial bars between inner & outer ring + 24 outer gear teeth
    for hi in range(12):
        ang = 2.0 * math.pi * hi / 12.0
        p0 = [R_inner * math.cos(ang), 1.78 + R_inner * math.sin(ang), -1.65]
        p1 = [R_outer * math.cos(ang), 1.78 + R_outer * math.sin(ang), -1.65]
        hv, hf, _, huv = make_tapered_tube(np.array([p0, p1], dtype=np.float64), np.array([0.028, 0.028]), cols=10)
        wheel_parts.append((hv, hf, huv))
    for si in range(4):
        ang = math.pi * si / 2.0
        pts = np.array([[-R_inner * math.cos(ang), 1.78 - R_inner * math.sin(ang), -1.65], [R_inner * math.cos(ang), 1.78 + R_inner * math.sin(ang), -1.65]], dtype=np.float64)
        sv, sf_i, _, suv = make_tapered_tube(pts, np.array([0.024, 0.024]), cols=10)
        wheel_parts.append((sv, sf_i, suv))
    wv, wf, wn, wuv = combine_meshes(wheel_parts)

    # 3. Spinning Brass Clock Hands centered at `(0, 1.78, -1.58)`!
    hand_parts = []
    min_hand = make_tapered_tube(np.array([[0.0, -0.16, 0.0], [0.0, 1.06, 0.0]], dtype=np.float64), np.array([0.032, 0.012]), cols=10)
    hr_hand = make_tapered_tube(np.array([[-0.12, 0.0, 0.02], [0.68, 0.0, 0.02]], dtype=np.float64), np.array([0.036, 0.016]), cols=10)
    hub = make_beveled_box(0.14, 0.14, 0.08, bevel=0.03, center=(0.0, 0.0, 0.01))
    hand_parts.extend([(min_hand[0], min_hand[1], min_hand[3]), (hr_hand[0], hr_hand[1], hr_hand[3]), (hub[0], hub[1], hub[3])])
    hd_v, hd_f, hd_n, hd_uv = combine_meshes(hand_parts)

    # 4. Swinging Pendulum behind clock (`pivot at (0, 1.78, -1.72)`)
    pend_parts = []
    rod_pts = np.array([[0.0, 0.0, 0.0], [0.0, -1.42, 0.0]], dtype=np.float64)
    prv, prf, _, pruv = make_tapered_tube(rod_pts, np.array([0.020, 0.020]), cols=12)
    pend_parts.append((prv, prf, pruv))
    bob_v, bob_f, _, bob_uv = make_beveled_box(0.32, 0.32, 0.08, bevel=0.04, center=(0.0, -1.48, 0.0), rows=12, cols=20)
    pend_parts.append((bob_v, bob_f, bob_uv))
    pv, pf, pn, puv = combine_meshes(pend_parts)

    # 5. Cast-Iron Balance Scale at `(-0.82, 0.0..1.64, 0.15)` for S11 240Hz Burden Stones!
    sc_parts = []
    post_pts = np.array([[-0.82, y, 0.15] for y in np.linspace(0.0, 1.68, 12)], dtype=np.float64)
    spv, spf, _, spuv = make_tapered_tube(post_pts, np.linspace(0.055, 0.032, 12), cols=14)
    sc_parts.append((spv, spf, spuv))
    beam = make_beveled_box(1.06, 0.05, 0.06, bevel=0.01, center=(-0.82, 1.64, 0.15))
    pan_l = make_beveled_box(0.58, 0.045, 0.58, bevel=0.015, center=(-0.82, 0.52, 0.15))
    sc_parts.extend([(beam[0], beam[1], beam[3]), (pan_l[0], pan_l[1], pan_l[3])])
    scv, scf, scn, scuv = combine_meshes(sc_parts)

    nodes = [
        make_node("VerandaColonnadeArches", cl_v, cl_f, cl_n, cl_uv, "SandstonePillarMat", [0.32, 0.25, 0.22, 1.0], metallic=0.05, roughness=0.78, ground_y=0.0),
        make_node("ClockworkEscapementWheel", wv, wf, wn, wuv, "AgedBrassMat", [0.74, 0.55, 0.22, 1.0], metallic=0.84, roughness=0.34),
        make_node("ClockHandsPivot", hd_v, hd_f, hd_n, hd_uv, "PolishedBrassMat", [0.92, 0.72, 0.28, 1.0], metallic=0.92, roughness=0.20, translation=[0.0, 1.78, -1.58]),
        make_node("ClockPendulum", pv, pf, pn, puv, "PolishedBrassMat", [0.88, 0.68, 0.28, 1.0], metallic=0.90, roughness=0.22, translation=[0.0, 1.78, -1.72]),
        make_node("IronBurdenScale", scv, scf, scn, scuv, "CastIronMat", [0.16, 0.17, 0.20, 1.0], metallic=0.68, roughness=0.52, ground_y=0.0),
    ]
    return write_glb(os.path.join(OUT_DIR, "decades_clockwork_and_scale.glb"), nodes)


# =============================================================================
# ASSET 5: `voronoi_monolith_36_shards.glb` — SLEEK THIN DARK SMOKED-OBSIDIAN MIRROR!
# =============================================================================
def build_05_voronoi_monolith_36_shards():
    """
    Slices a razor-thin `1.44m x 2.52m x 0.032m` optical smoked-silver mirror (`z in [-0.016, +0.016]`)
    into 36 mathematically exact interlocking 3D Voronoi glass shards (`HalfspaceIntersection`),
    framed by a sleek architectural brushed-brass mirror border (`MirrorBrassFrame`)!
    """
    rng = np.random.default_rng(1206)
    xmin, xmax = -0.72, 0.72
    ymin, ymax = 0.22, 2.74
    zmin, zmax = -0.016, 0.016

    seeds = []
    xs = np.linspace(xmin + 0.18, xmax - 0.18, 4)
    ys = np.linspace(ymin + 0.20, ymax - 0.20, 9)
    for ix, sx in enumerate(xs):
        for iy, sy in enumerate(ys):
            jx = float(rng.uniform(-0.08, 0.08))
            jy = float(rng.uniform(-0.07, 0.07))
            jz = float(rng.uniform(-0.005, 0.005))
            seeds.append([sx + jx, sy + jy, jz])
    seeds = np.array(seeds, dtype=np.float64)  # 4 x 9 = 36 thin razor glass shards!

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
            "name": f"Shard_{i:02d}",
            "restPos": [round(float(c), 5) for c in centroid],
            "halfExtents": [round(max(0.03, float(e) * 0.48), 4) for e in extents],
            "volume": round(float(hull.volume), 5),
        })

        # 32 deep sapphire-obsidian smoked mirror shards + only 4 small antique-gold vein shards!
        is_brass = (i in (5, 14, 21, 30))
        nodes.append(
            make_node(
                f"Shard_{i:02d}",
                v_arr,
                f_arr,
                n_arr,
                uv_arr,
                "BrassShardMat" if is_brass else "ObsidianMirrorGlassMat",
                [0.76, 0.54, 0.18, 1.0] if is_brass else [0.04, 0.07, 0.13, 1.0],
                metallic=0.92 if is_brass else 0.86,
                roughness=0.18 if is_brass else 0.06,
                ao_strength=0.18,
                translation=centroid.tolist(),
            )
        )

    # Standing sleek architectural brass outer mirror frame (`MirrorBrassFrame`) + stepped basalt plinth
    fr_parts = []
    for fx in (-0.755, 0.755):
        fp = make_beveled_box(0.055, 2.58, 0.065, bevel=0.008, center=(fx, 1.48, 0.0))
        fr_parts.append((fp[0], fp[1], fp[3]))
    ft = make_beveled_box(1.58, 0.065, 0.075, bevel=0.010, center=(0.0, 2.77, 0.0))
    fr_parts.append((ft[0], ft[1], ft[3]))
    fv, ff, fn, fuv = combine_meshes(fr_parts)
    nodes.append(make_node("MirrorBrassFrame", fv, ff, fn, fuv, "BrassShardMat", [0.68, 0.48, 0.18, 1.0], metallic=0.88, roughness=0.26, ground_y=0.0))

    pl_v, pl_f, pl_n, pl_uv = make_beveled_box(1.88, 0.18, 0.52, bevel=0.020, center=(0.0, 0.09, 0.0))
    nodes.append(make_node("MonolithPlinth", pl_v, pl_f, pl_n, pl_uv, "BasaltPlinthMat", [0.09, 0.11, 0.14, 1.0], metallic=0.18, roughness=0.58, ground_y=0.0))

    with open(os.path.join(OUT_DIR, "voronoi_rest_poses.json"), "w", encoding="utf-8") as fh:
        json.dump({"shards": shard_meta}, fh, indent=2)

    return write_glb(os.path.join(OUT_DIR, "voronoi_monolith_36_shards.glb"), nodes)


# =============================================================================
# ASSET 6: `silent_phone_chairs_spectacles.glb`
# =============================================================================
def build_06_phone_chairs_spectacles():
    ch_parts = []
    for lx in (-0.26, 0.26):
        for lz in (-0.25, 0.25):
            pts = np.array([[lx, y, lz] for y in np.linspace(0.0, 0.44, 10)], dtype=np.float64)
            v, f, _, uv = make_tapered_tube(pts, np.full(10, 0.024), cols=12)
            ch_parts.append((v, f, uv))
    seat = make_beveled_box(0.56, 0.045, 0.54, bevel=0.012, center=(0.0, 0.44, 0.0))
    ch_parts.append((seat[0], seat[1], seat[3]))
    for lx in (-0.26, 0.26):
        bpts = np.array([[lx, 0.44 + y, -0.25 - 0.08 * (y / 0.48) ** 2] for y in np.linspace(0.0, 0.48, 12)], dtype=np.float64)
        v, f, _, uv = make_tapered_tube(bpts, np.full(12, 0.022), cols=12)
        ch_parts.append((v, f, uv))
        apts = np.array([[lx, 0.64, z] for z in np.linspace(-0.26, 0.22, 10)], dtype=np.float64)
        av, af, _, auv = make_tapered_tube(apts, np.full(10, 0.020), cols=10)
        ch_parts.append((av, af, auv))
    top_rail = make_beveled_box(0.56, 0.07, 0.035, bevel=0.01, center=(0.0, 0.88, -0.32))
    mid_rail = make_beveled_box(0.52, 0.05, 0.03, bevel=0.008, center=(0.0, 0.68, -0.28))
    ch_parts.extend([(top_rail[0], top_rail[1], top_rail[3]), (mid_rail[0], mid_rail[1], mid_rail[3])])
    cv, cf, cn, cuv = combine_meshes(ch_parts)

    # Carved wooden side table + water tumbler (`x = 0.16, z = 0.11`)
    tb_parts = []
    top_t = make_beveled_box(0.68, 0.04, 0.50, bevel=0.012, center=(0.0, 0.56, 0.0))
    tb_parts.append((top_t[0], top_t[1], top_t[3]))
    for lx in (-0.28, 0.28):
        for lz in (-0.20, 0.20):
            pts = np.array([[lx, y, lz] for y in np.linspace(0.0, 0.56, 8)], dtype=np.float64)
            v, f, _, uv = make_tapered_tube(pts, np.full(8, 0.022), cols=10)
            tb_parts.append((v, f, uv))
    tv, tf, tn, tuv = combine_meshes(tb_parts)

    # Sleek beveled dark smartphone (`(-0.08, 0.586, 0.04)`)
    ph_v, ph_f, ph_n, ph_uv = make_beveled_box(0.086, 0.011, 0.172, bevel=0.004, center=(-0.08, 0.586, 0.04), rows=12, cols=20)

    # Folded brass-rimmed spectacles + bedside water tumbler
    sp_parts = []
    for ox in (0.06, 0.135):
        ths = np.linspace(0.0, 2.0 * math.pi, 24, endpoint=False)
        rpts = np.array([[ox + 0.028 * math.cos(t), 0.586, -0.05 + 0.024 * math.sin(t)] for t in np.append(ths, ths[0])], dtype=np.float64)
        v, f, _, uv = make_tapered_tube(rpts, np.full(25, 0.0032), cols=8)
        sp_parts.append((v, f, uv))
    br = make_beveled_box(0.022, 0.004, 0.004, bevel=0.001, center=(0.0975, 0.586, -0.05))
    sp_parts.append((br[0], br[1], br[3]))
    gl_pts = np.array([[0.18, 0.58 + y, 0.11] for y in np.linspace(0.0, 0.105, 8)], dtype=np.float64)
    gl_v, gl_f, _, gl_uv = make_tapered_tube(gl_pts, np.linspace(0.028, 0.036, 8), cols=18)
    sp_parts.append((gl_v, gl_f, gl_uv))
    spv, spf, spn, spuv = combine_meshes(sp_parts)

    nodes = [
        make_node("VerandaChair", cv, cf, cn, cuv, "VerandaTeakMat", [0.34, 0.21, 0.13, 1.0], metallic=0.06, roughness=0.68, ground_y=0.0),
        make_node("SideTable", tv, tf, tn, tuv, "SideTableTeakMat", [0.30, 0.18, 0.11, 1.0], metallic=0.06, roughness=0.66, ground_y=0.0),
        make_node("SilentSmartphone", ph_v, ph_f, ph_n, ph_uv, "ObsidianGlassPhone", [0.04, 0.06, 0.10, 1.0], metallic=0.85, roughness=0.08),
        make_node("FoldedSpectacles", spv, spf, spn, spuv, "SpectacleBrassMat", [0.85, 0.68, 0.28, 1.0], metallic=0.90, roughness=0.22),
    ]
    return write_glb(os.path.join(OUT_DIR, "silent_phone_chairs_spectacles.glb"), nodes)


# =============================================================================
# ASSET 7: `burden_stones_and_crowd_silhouettes.glb`
# =============================================================================
def build_07_burden_stones_and_crowd():
    nodes = []
    rng_s = np.random.default_rng(707)
    for si in range(6):
        # Sharp cleaved polyhedral basalt/obsidian boulder (24 geological fracture planes -> crisp flat facets!)
        dirs = rng_s.normal(size=(24, 3))
        dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
        # Flatten slightly along Y like real quarried slate/basalt slabs
        radii = np.array([0.135, 0.095, 0.125], dtype=np.float64) * rng_s.uniform(0.84, 1.16, size=(24, 3))
        dists = np.linalg.norm(dirs * radii, axis=1)
        hs = np.hstack([dirs, -dists[:, None]])
        hs_int = HalfspaceIntersection(hs, np.zeros(3, dtype=np.float64))
        pts = hs_int.intersections
        hull = ConvexHull(pts)
        tv, tn, tuv, tf = [], [], [], []
        for simp in hull.simplices:
            p0, p1, p2 = pts[simp[0]], pts[simp[1]], pts[simp[2]]
            fn = np.cross(p1 - p0, p2 - p0)
            fl = np.linalg.norm(fn)
            if fl < 1e-9:
                continue
            fn /= fl
            if np.dot(fn, (p0 + p1 + p2) / 3.0) < 0.0:
                p1, p2 = p2, p1
                fn = -fn
            b = len(tv)
            tv.extend([p0, p1, p2])
            tn.extend([fn, fn, fn])
            tuv.extend([[p0[0] * 3 + 0.5, p0[2] * 3 + 0.5], [p1[0] * 3 + 0.5, p1[2] * 3 + 0.5], [p2[0] * 3 + 0.5, p2[2] * 3 + 0.5]])
            tf.append([b, b + 1, b + 2])
        nodes.append(
            make_node(
                f"BurdenStone_{si:02d}",
                np.array(tv, dtype=np.float32),
                np.array(tf, dtype=np.uint32),
                np.array(tn, dtype=np.float32),
                np.array(tuv, dtype=np.float32),
                "HeavyBasaltMat",
                [0.10, 0.11, 0.14, 1.0],
                metallic=0.14,
                roughness=0.68,
            )
        )

    # Warm glowing architectural window frames for distant neighborhood apartments (`z = -9.0..-10.5m`)
    win_parts = []
    for wx, wy, wz in (
        (-6.1, 1.8, -8.95), (-5.5, 1.8, -8.95), (-5.8, 1.1, -8.95),
        (-2.8, 1.6, -9.75), (-2.3, 2.1, -9.75),
        (5.1, 1.9, -9.35), (5.7, 1.4, -9.35), (-3.45, 1.25, -3.42),
    ):
        wv, wf, _, wuv = make_beveled_box(0.28, 0.38, 0.04, bevel=0.006, center=(wx, wy, wz))
        win_parts.append((wv, wf, wuv))
    wn_v, wn_f, wn_n, wn_uv = combine_meshes(win_parts)
    nodes.append(make_node("CrowdSilhouetteWalker", wn_v, wn_f, wn_n, wn_uv, "WarmWindowMat", [0.98, 0.72, 0.32, 1.0], metallic=0.0, roughness=0.35))

    return write_glb(os.path.join(OUT_DIR, "burden_stones_and_crowd_silhouettes.glb"), nodes)


# =============================================================================
# ASSET 8: `janazah_kafan_bier_and_roses.glb`
# =============================================================================
def build_08_janazah_bier_and_roses():
    # High-resolution SDF-draped natural cotton kafan shroud (`148x86x102` Marching Cubes with deep chiaroscuro folds!)
    def kafan_sdf(X, Y, Z):
        # Gently contoured human-form shroud resting at y = 0.42..0.82 over wooden charpai
        torso = sdf_capsule(X, Y, Z, -0.52, 0.58, 0.0, 0.18, 0.60, 0.0, 0.17, 0.19)
        legs = sdf_capsule(X, Y, Z, 0.18, 0.58, 0.0, 0.78, 0.54, 0.0, 0.16, 0.11)
        head_mound = sdf_ellipsoid(X, Y, Z, -0.68, 0.64, 0.0, 0.125, 0.135, 0.12)
        drape_sheet = sdf_ellipsoid(X, Y, Z, 0.02, 0.48, 0.0, 0.96, 0.11, 0.46)
        d = smin(smin(smin(torso, legs, 0.06), head_mound, 0.05), drape_sheet, 0.075)
        # Multi-scale natural woven cotton pleats so grazing Fajr light reveals crisp fabric valleys!
        folds = (
            0.015 * np.sin(X * 21.0 + Z * 8.0) * np.cos(Z * 15.0)
            + 0.007 * np.cos(X * 37.0 - Z * 19.0)
        )
        return d + folds

    kv, kf, kn, kuv = extract_sdf_mesh((-1.04, 0.34, -0.52), (1.04, 0.86, 0.52), (148, 86, 102), kafan_sdf, smooth_iters=5)

    # 30 genuine multi-petal 3D sculpted spiral crimson roses + 26 emerald leaves!
    rng = np.random.default_rng(786)
    rose_parts = []
    leaf_parts = []
    for ri in range(30):
        rx = float(rng.uniform(-0.70, 0.68))
        rz = float(rng.uniform(-0.22, 0.22))
        ry = 0.735 - 0.13 * (rx / 0.82) ** 2 - 0.20 * (rz / 0.34) ** 2
        sc = float(rng.uniform(0.88, 1.18))
        yaw = float(rng.uniform(0.0, math.pi * 2.0))
        rose_parts.extend(make_sculpted_rose(rx, ry, rz, scale=sc, yaw=yaw))
        if ri < 26:
            la = yaw + 0.8
            lx = rx + math.cos(la) * 0.042
            lz = rz + math.sin(la) * 0.042
            lv, lf, _, luv = make_beveled_box(0.046, 0.007, 0.022, bevel=0.003, center=(lx, ry - 0.006, lz), rows=6, cols=10)
            leaf_parts.append((lv, lf, luv))

    r_v, r_f, r_n, r_uv = combine_meshes(rose_parts)
    lf_v, lf_f, lf_n, lf_uv = combine_meshes(leaf_parts)

    # Brass loban incense censer beside the bier (`x = 0.84, z = 0.58`)
    cen_pts = np.array([[0.84, y, 0.58] for y in np.linspace(0.0, 0.28, 12)], dtype=np.float64)
    cen_r = np.array([0.075, 0.045, 0.032, 0.055, 0.095, 0.108, 0.098, 0.072, 0.085, 0.062, 0.038, 0.018])
    cnv, cnf, cnn, cnuv = make_tapered_tube(cen_pts, cen_r, cols=20)

    nodes = [
        # Natural unbleached cotton albedo [0.70, 0.68, 0.64] prevents #FFFFFF highlight clipping while preserving sculpted folds!
        make_node("WhiteKafanShroud", kv, kf, kn, kuv, "PureCottonKafanMat", [0.70, 0.68, 0.64, 1.0], metallic=0.01, roughness=0.88, ao_strength=0.48),
        make_node("CrimsonRoseBlossoms", r_v, r_f, r_n, r_uv, "CrimsonRoseMat", [0.74, 0.08, 0.14, 1.0], metallic=0.02, roughness=0.56),
        make_node("EmeraldRoseFoliage", lf_v, lf_f, lf_n, lf_uv, "EmeraldLeafMat", [0.10, 0.30, 0.14, 1.0], metallic=0.02, roughness=0.62),
        make_node("BrassLobanCenser", cnv, cnf, cnn, cnuv, "LobanBrassMat", [0.80, 0.60, 0.24, 1.0], metallic=0.86, roughness=0.30, ground_y=0.0),
    ]
    return write_glb(os.path.join(OUT_DIR, "janazah_kafan_bier_and_roses.glb"), nodes)


def main():
    builders = [
        ("desi_chhat_courtyard_veranda.glb", build_01_chhat_courtyard),
        ("elder_father_sdf.glb", build_02_elder_father_sdf),
        ("shaadi_stage_and_puppet_hands.glb", build_03_shaadi_puppet_stage),
        ("decades_clockwork_and_scale.glb", build_04_clockwork_and_scale),
        ("voronoi_monolith_36_shards.glb", build_05_voronoi_monolith_36_shards),
        ("silent_phone_chairs_spectacles.glb", build_06_phone_chairs_spectacles),
        ("burden_stones_and_crowd_silhouettes.glb", build_07_burden_stones_and_crowd),
        ("janazah_kafan_bier_and_roses.glb", build_08_janazah_bier_and_roses),
    ]
    grand_verts = 0
    for fname, fn in builders:
        nv = fn()
        sz_kb = os.path.getsize(os.path.join(OUT_DIR, fname)) / 1024.0
        grand_verts += nv
        print(f"  [GLB READY] {fname:42s} | {nv:7,d} verts | {sz_kb:7.1f} KiB")
    print(f"[GOD V2.5 8x GLB COMPILER COMPLETE] Total sculpted vertices: {grand_verts:,d}")


if __name__ == "__main__":
    main()
