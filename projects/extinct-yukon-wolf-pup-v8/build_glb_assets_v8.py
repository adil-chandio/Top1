#!/usr/bin/env python3
"""
MONARCH V8.0 AUTONOMOUS `.glb` 3D ASSET COMPILER — ZHUR (57,000-YEAR-OLD YUKON WOLF PUP)
Compiles 8 genuine binary glTF 2.0 `.glb` 3D assets in `projects/extinct-yukon-wolf-pup-v8/assets_glb/`
using SDF Marching Cubes (`smin` smooth-union + shrinkage-free Taubin smoothing), chamfered/beveled
hard-surface lofting, directional fur/scale relief, and baked RGB `COLOR_0` Cavity & Ground Ambient Occlusion:

  1. `zhur_mummified_pup_sdf.glb`      — Curled 41cm permafrost mummy pup Zhur + milk teeth/claws + slate slab + 10cm scale bar
  2. `zhur_muzzle_macro_sdf.glb`       — S03 65mm ECU macro snout, preserved retracted lips, juvenile milk dentition & guard-fur locks
  3. `klondike_hydraulic_monitor.glb`  — S02 Tripod-mounted cast-iron & brass Klondike hydraulic water cannon + timber sluice crib
  4. `permafrost_cliff_and_den.glb`    — Blue-ice wedge grotto, Klondike muck wall, subterranean burrow den & fractured collapse blocks
  5. `living_wolf_pup_sdf.glb`         — Articulated living 7-week-old Beringian wolf pup (torso, head, jaw, eyes, ears, 4 legs, tail)
  6. `keratin_hair_isotope_rig.glb`    — S06/S07 Stainless micro-forceps + 3D imbricated-cuticle Pleistocene hair shaft + prism stage
  7. `chinook_salmon_and_bison_foil.glb` — Spawning Yukon Chinook salmon (kype jaw, adipose fin, crimson fillet) + Steppe Bison skull foil
  8. `klondike_river_and_modern_wolf.glb` — Adult Modern Gray Wolf SDF + glaciated Yukon mountain massif + gravel bar & crevasse spurs
"""
import json
import math
import os
import struct
import sys

sys.path.insert(0, "/tmp/py")
import numpy as np
from skimage.measure import marching_cubes

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets_glb")
os.makedirs(OUT_DIR, exist_ok=True)


# =============================================================================
# 1. VECTORIZED MESH, TAUBIN SMOOTHING, SDF PRIMITIVES, CAVITY AO & GLB WRITER
# =============================================================================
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


def taubin_smooth(verts: np.ndarray, faces: np.ndarray, iterations: int = 6, lam: float = 0.47, mu: float = -0.49) -> np.ndarray:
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


def box_triplanar_uvs(verts: np.ndarray, normals: np.ndarray, scale: float = 1.2) -> np.ndarray:
    an = np.abs(normals)
    dom = np.argmax(an, axis=1)
    uv = np.zeros((len(verts), 2), dtype=np.float32)
    m0, m1, m2 = (dom == 0), (dom == 1), (dom == 2)
    uv[m0] = verts[m0][:, [2, 1]] * scale
    uv[m1] = verts[m1][:, [0, 2]] * scale
    uv[m2] = verts[m2][:, [0, 1]] * scale
    return uv


def bake_fast_cavity_ao(verts: np.ndarray, normals: np.ndarray, ground_y: float = None, strength: float = 0.42) -> np.ndarray:
    n = len(verts)
    if n == 0:
        return np.ones((0, 3), dtype=np.float32)
    ao = np.ones(n, dtype=np.float32)
    ao *= (0.76 + 0.24 * np.clip(normals[:, 1] * 0.5 + 0.5, 0.0, 1.0))
    if ground_y is not None:
        h = np.clip((verts[:, 1] - ground_y) / 0.36, 0.0, 1.0)
        down = np.clip(-normals[:, 1], 0.0, 1.0)
        ao *= (1.0 - strength * (1.0 - h) * (0.45 + 0.55 * down))
    rng = np.random.default_rng(57000)
    sample_idx = rng.choice(n, size=min(160, n), replace=False)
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
        ao *= np.clip(1.0 - strength * 0.65 * occ_norm, 0.30, 1.0)
    ao = np.clip(ao, 0.28, 1.0)
    return np.repeat(ao[:, None], 3, axis=1).astype(np.float32)


def smin(a: np.ndarray, b: np.ndarray, k: float = 0.03) -> np.ndarray:
    h = np.clip(0.5 + 0.5 * (b - a) / max(k, 1e-5), 0.0, 1.0)
    return b * (1.0 - h) + a * h - k * h * (1.0 - h)


def smax(a: np.ndarray, b: np.ndarray, k: float = 0.02) -> np.ndarray:
    return -smin(-a, -b, k)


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
    dx = px - vx * h
    dy = py - vy * h
    dz = pz - vz * h
    r = ra + (rb - ra) * h
    return np.sqrt(dx * dx + dy * dy + dz * dz + 1e-8) - r


def extract_sdf_mesh(bounds_min, bounds_max, res_xyz, field_fn, smooth_iters: int = 5):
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
    faces = faces[:, [0, 2, 1]].astype(np.uint32)  # outward CCW winding for negative-inside SDF!
    if smooth_iters > 0:
        verts = taubin_smooth(verts, faces, iterations=smooth_iters)
    norms = compute_vertex_normals(verts, faces)
    # Verify outward normals from centroid
    c = verts.mean(axis=0)
    if np.mean(np.sum((verts - c) * norms, axis=1)) < 0:
        faces = faces[:, [0, 2, 1]]
        norms = compute_vertex_normals(verts, faces)
    uvs = box_triplanar_uvs(verts, norms, scale=2.2)
    return verts, faces, norms, uvs


def loft_rings_mesh(rings: np.ndarray, closed_ring: bool = True, cap_ends: bool = True):
    """rings: (R, C, 3) float32"""
    rows, cols, _ = rings.shape
    v_list, uv_list, idx = [], [], []
    r_cols = cols + 1 if closed_ring else cols
    for r in range(rows):
        vv = r / max(1, rows - 1)
        for c in range(r_cols):
            p = rings[r, c % cols]
            v_list.append(p)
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


def make_beveled_box(wx, wy, wz, bevel=0.012, segs=3, center=(0.0, 0.0, 0.0)):
    """Chamfered/beveled box via superellipsoid/clamped-grid lofting (zero sharp 90-deg CG edges)."""
    rows = 12
    cols = 24
    rings = np.zeros((rows, cols, 3), dtype=np.float32)
    hx, hy, hz = wx * 0.5, wy * 0.5, wz * 0.5
    bx = min(bevel, hx * 0.45)
    by = min(bevel, hy * 0.45)
    bz = min(bevel, hz * 0.45)
    for r in range(rows):
        phi = -0.5 * math.pi + math.pi * (r / (rows - 1))
        sy = math.sin(phi)
        cy = max(1e-4, math.cos(phi))
        y = np.sign(sy) * (abs(sy) ** 0.38) * (hy - by) + sy * by
        for c in range(cols):
            th = 2.0 * math.pi * (c / cols)
            ct, st = math.cos(th), math.sin(th)
            x = cy * (np.sign(ct) * (abs(ct) ** 0.38) * (hx - bx) + ct * bx)
            z = cy * (np.sign(st) * (abs(st) ** 0.38) * (hz - bz) + st * bz)
            rings[r, c] = [x + center[0], y + center[1], z + center[2]]
    return loft_rings_mesh(rings, closed_ring=True, cap_ends=True)


def make_tapered_tube(pts: np.ndarray, radii: np.ndarray, cols: int = 16, cap_ends: bool = True):
    """Sweep circular cross-sections along 3D polyline `pts` (R, 3) with `radii` (R,) or (R, 2)."""
    rows = len(pts)
    rings = np.zeros((rows, cols, 3), dtype=np.float32)
    up_ref = np.array([0.0, 1.0, 0.0], dtype=np.float64)
    for r in range(rows):
        if r == 0:
            tang = pts[1] - pts[0]
        elif r == rows - 1:
            tang = pts[-1] - pts[-2]
        else:
            tang = pts[r + 1] - pts[r - 1]
        tn = np.linalg.norm(tang)
        tang = tang / tn if tn > 1e-8 else np.array([0.0, 1.0, 0.0])
        ref = up_ref if abs(np.dot(tang, up_ref)) < 0.92 else np.array([0.0, 0.0, 1.0])
        side = np.cross(tang, ref)
        side /= max(np.linalg.norm(side), 1e-8)
        up = np.cross(side, tang)
        up /= max(np.linalg.norm(up), 1e-8)
        rad = radii[r]
        rx = float(rad[0]) if np.ndim(rad) > 0 else float(rad)
        ry = float(rad[1]) if np.ndim(rad) > 0 else float(rad)
        for c in range(cols):
            th = 2.0 * math.pi * (c / cols)
            rings[r, c] = pts[r] + side * (math.cos(th) * rx) + up * (math.sin(th) * ry)
    return loft_rings_mesh(rings, closed_ring=True, cap_ends=cap_ends)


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


def make_node(name, verts, faces, norms, uvs, mat_name, base_color, metallic=0.05, roughness=0.68, ground_y=None, ao_strength=0.42, translation=None):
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


def write_glb(filepath: str, nodes_spec: list):
    bin_chunks = bytearray()
    buffer_views, accessors, materials, meshes, nodes = [], [], [], [], []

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

    for idx, ns in enumerate(nodes_spec):
        verts = np.ascontiguousarray(ns["verts"], dtype=np.float32)
        norms = np.ascontiguousarray(ns["normals"], dtype=np.float32)
        uvs = np.ascontiguousarray(ns["uvs"], dtype=np.float32)
        cols = np.ascontiguousarray(ns["ao_colors"], dtype=np.float32)
        faces = np.ascontiguousarray(ns["faces"].reshape(-1), dtype=np.uint32)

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
        "asset": {"version": "2.0", "generator": "Top1-Monarch-V8-GLB-Compiler"},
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
        fh.write(struct.pack("<4sII", b"glTF", 2, total_len))
        fh.write(struct.pack("<I4s", len(json_bytes), b"JSON"))
        fh.write(json_bytes)
        fh.write(struct.pack("<I4s", len(bin_chunks), b"BIN\x00"))
        fh.write(bin_chunks)
    v_tot = sum(len(n["verts"]) for n in nodes_spec)
    t_tot = sum(len(n["faces"]) for n in nodes_spec)
    sz_kb = os.path.getsize(filepath) / 1024.0
    print(f"[GLB OK] {os.path.basename(filepath):36s} | {len(nodes_spec)} nodes | {v_tot:6d} verts | {t_tot:6d} tris | {sz_kb:6.1f} KB")


# =============================================================================
# ASSET 1: `zhur_mummified_pup_sdf.glb` (Curled 41cm Permafrost Mummy Pup + Slate + Scale Bar)
# =============================================================================
def build_zhur_mummified_pup():
    def zhur_field(X, Y, Z):
        # Curled C-posture on her right flank (head at x=-0.15, z=+0.05; ribcage at x=+0.01, z=-0.04; pelvis at x=+0.15, z=+0.03)
        d = sdf_capsule(X, Y, Z, -0.10, 0.072, -0.015, 0.04, 0.082, -0.045, 0.056, 0.068)  # neck -> ribcage
        d = smin(d, sdf_capsule(X, Y, Z, 0.04, 0.082, -0.045, 0.155, 0.066, 0.030, 0.066, 0.052), 0.032)  # lumbar -> pelvis
        # Scapular shoulder & hip haunch contours
        d = smin(d, sdf_ellipsoid(X, Y, Z, -0.055, 0.076, -0.015, 0.058, 0.052, 0.052), 0.025)
        d = smin(d, sdf_ellipsoid(X, Y, Z, 0.145, 0.064, 0.042, 0.056, 0.046, 0.050), 0.025)
        # Juvenile wolf cranium + tapered snout + lower jaw
        d = smin(d, sdf_ellipsoid(X, Y, Z, -0.152, 0.078, 0.032, 0.050, 0.044, 0.045), 0.022)
        d = smin(d, sdf_capsule(X, Y, Z, -0.175, 0.068, 0.052, -0.225, 0.052, 0.092, 0.031, 0.019), 0.018)
        d = smin(d, sdf_capsule(X, Y, Z, -0.175, 0.052, 0.054, -0.218, 0.040, 0.088, 0.021, 0.013), 0.012)
        # Folded triangular pup ear pressed back against cranium
        d = smin(d, sdf_capsule(X, Y, Z, -0.138, 0.108, 0.012, -0.098, 0.114, -0.022, 0.020, 0.008), 0.012)
        d = smin(d, sdf_capsule(X, Y, Z, -0.155, 0.054, 0.002, -0.118, 0.048, -0.028, 0.018, 0.008), 0.012)
        # Tucked left (upper) & right (lower) forelimbs + paws
        d = smin(d, sdf_capsule(X, Y, Z, -0.065, 0.066, 0.015, -0.112, 0.042, 0.086, 0.024, 0.017), 0.016)
        d = smin(d, sdf_capsule(X, Y, Z, -0.112, 0.042, 0.086, -0.152, 0.032, 0.116, 0.017, 0.015), 0.012)
        d = smin(d, sdf_capsule(X, Y, Z, -0.082, 0.034, 0.005, -0.135, 0.024, 0.068, 0.021, 0.015), 0.014)
        # Tucked hindlimbs + curled furry pup tail
        d = smin(d, sdf_capsule(X, Y, Z, 0.135, 0.058, 0.052, 0.072, 0.038, 0.108, 0.027, 0.018), 0.016)
        d = smin(d, sdf_capsule(X, Y, Z, 0.072, 0.038, 0.108, 0.028, 0.028, 0.125, 0.017, 0.015), 0.012)
        d = smin(d, sdf_capsule(X, Y, Z, 0.175, 0.055, 0.038, 0.198, 0.038, 0.095, 0.022, 0.017), 0.015)
        d = smin(d, sdf_capsule(X, Y, Z, 0.198, 0.038, 0.095, 0.145, 0.030, 0.132, 0.017, 0.011), 0.012)
        # Closed eye socket crease & retracted lip mouth recess
        eye_groove = sdf_ellipsoid(X, Y, Z, -0.172, 0.084, 0.066, 0.014, 0.005, 0.010)
        d = smax(d, -eye_groove, 0.005)
        lip_recess = sdf_capsule(X, Y, Z, -0.192, 0.050, 0.078, -0.218, 0.046, 0.096, 0.008, 0.007)
        d = smax(d, -lip_recess, 0.004)
        # Subtle ribcage desiccation undulations + anisotropic pelage fur-lock micro-ridges!
        rib_mask = np.exp(-((X - 0.015) ** 2) / 0.0065) * np.clip((Y - 0.05) * 14.0, 0.0, 1.0)
        d -= 0.0024 * rib_mask * np.sin(X * 145.0 + Z * 28.0)
        fur_ridges = 0.0022 * np.sin(X * 95.0 + Y * 160.0) * np.cos(Z * 110.0 - X * 55.0)
        d += fur_ridges
        # Flatten underside gently against frozen slate at y=0.012
        d = smax(d, -(Y - 0.012), 0.008)
        return d

    v_body, f_body, n_body, uv_body = extract_sdf_mesh(
        [-0.27, 0.0, -0.14], [0.25, 0.16, 0.18], (132, 64, 92), zhur_field, smooth_iters=4
    )

    # Deciduous milk teeth + claws + nose pad
    detail_parts = []
    # Milk canine & premolars peeking at [-0.205, 0.048, 0.088]
    for k, tx in enumerate([-0.214, -0.206, -0.197, -0.189]):
        h_t = 0.009 if k == 1 else 0.0055
        r_t = 0.0024 if k == 1 else 0.0018
        pts = np.array([
            [tx, 0.053, 0.086 + (0.214 + tx) * 0.42],
            [tx - 0.001, 0.053 - h_t * 0.6, 0.088 + (0.214 + tx) * 0.42],
            [tx - 0.0015, 0.053 - h_t, 0.0885 + (0.214 + tx) * 0.42],
        ], dtype=np.float32)
        vt, ft, _, uvt = make_tapered_tube(pts, np.array([r_t, r_t * 0.65, 0.0004]), cols=10)
        detail_parts.append((vt, ft, uvt))
    # Tiny keratin claws on forepaw & hindpaw
    for base_p in [(-0.156, 0.028, 0.118), (-0.138, 0.020, 0.072), (0.024, 0.024, 0.126)]:
        for ci in range(-1, 2):
            off_z = ci * 0.0065
            pts = np.array([
                [base_p[0], base_p[1], base_p[2] + off_z],
                [base_p[0] - 0.008, base_p[1] - 0.003, base_p[2] + off_z + 0.004],
                [base_p[0] - 0.014, base_p[1] - 0.007, base_p[2] + off_z + 0.006],
            ], dtype=np.float32)
            vc, fc, _, uvc = make_tapered_tube(pts, np.array([0.0022, 0.0015, 0.0004]), cols=8)
            detail_parts.append((vc, fc, uvc))
    v_det, f_det, n_det, uv_det = combine_meshes(detail_parts)

    # Cleaved frozen Yukon peat-silt slate slab under Zhur (`y = -0.034 .. +0.013`) via SDF (zero polar cap starburst!)
    def slate_slab_field(X, Y, Z):
        th = np.arctan2(Z - 0.02, X)
        irreg = 1.0 + 0.08 * np.sin(th * 3.0 + 0.6) + 0.05 * np.cos(th * 5.0 - 0.4)
        rad_xy = np.sqrt((X / (0.44 * irreg)) ** 2 + ((Z - 0.02) / (0.31 * irreg)) ** 2 + 1e-8) - 1.0
        d_cyl = rad_xy * 0.34
        # Stratified cleaved top at y ~ 0.0125 with subtle natural rock bedding undulation, base at y = -0.034
        y_top = 0.0125 + 0.0018 * np.sin(X * 16.0 + Z * 12.0) + 0.0010 * np.cos(X * 29.0 - Z * 21.0)
        d_top = Y - y_top
        d_bot = -0.034 - Y
        return smax(d_cyl, np.maximum(d_top, d_bot), 0.008)

    v_sl, f_sl, n_sl, uv_sl = extract_sdf_mesh([-0.52, -0.045, -0.36], [0.52, 0.025, 0.40], (96, 28, 76), slate_slab_field, smooth_iters=3)

    # Engraved 10 cm paleontological stainless metric scale bar in foreground (`z = +0.21`)
    scale_parts = []
    vb, fb, _, uvb = make_beveled_box(0.12, 0.005, 0.018, bevel=0.0012, center=(-0.03, 0.014, 0.215))
    scale_parts.append((vb, fb, uvb))
    for cm in range(10):
        if cm % 2 == 0:
            xc = -0.080 + cm * 0.010 + 0.005
            vt, ft, _, uvt = make_beveled_box(0.0095, 0.0014, 0.009, bevel=0.0004, center=(xc, 0.017, 0.217))
            scale_parts.append((vt, ft, uvt))
    v_sc, f_sc, n_sc, uv_sc = combine_meshes(scale_parts)

    write_glb(os.path.join(OUT_DIR, "zhur_mummified_pup_sdf.glb"), [
        make_node("ZhurMummyBodySDF", v_body, f_body, n_body, uv_body, "PermafrostPelageMat", [0.27, 0.21, 0.17, 1.0], metallic=0.04, roughness=0.74, ground_y=0.012, ao_strength=0.48),
        make_node("ZhurMummyTeethAndClaws", v_det, f_det, n_det, uv_det, "IvoryEnamelMat", [0.88, 0.83, 0.72, 1.0], metallic=0.05, roughness=0.28, ground_y=0.012, ao_strength=0.30),
        make_node("PermafrostSlateSlab", v_sl, f_sl, n_sl, uv_sl, "FrozenSlateMat", [0.13, 0.15, 0.18, 1.0], metallic=0.08, roughness=0.62, ground_y=-0.03, ao_strength=0.40),
        make_node("MetricScaleBar10cm", v_sc, f_sc, n_sc, uv_sc, "BrushedSteelMat", [0.78, 0.82, 0.86, 1.0], metallic=0.86, roughness=0.26, ground_y=0.012, ao_strength=0.25),
    ])


# =============================================================================
# ASSET 2: `zhur_muzzle_macro_sdf.glb` (S03 65mm ECU Macro Snout, Lips, Milk Teeth & Fur Locks)
# =============================================================================
def build_zhur_muzzle_macro():
    def snout_field(X, Y, Z):
        # Detailed juvenile canine muzzle centered around [-0.14, 0.16, 0.04]
        d = sdf_capsule(X, Y, Z, -0.04, 0.18, -0.01, -0.19, 0.155, 0.045, 0.058, 0.034)
        # Nasal bridge & leathery rhinarium nose tip
        d = smin(d, sdf_ellipsoid(X, Y, Z, -0.212, 0.166, 0.052, 0.022, 0.018, 0.020), 0.010)
        # Lower mandible & chin
        d = smin(d, sdf_capsule(X, Y, Z, -0.06, 0.132, 0.00, -0.195, 0.122, 0.048, 0.036, 0.020), 0.012)
        # Carve nostril openings
        n1 = sdf_ellipsoid(X, Y, Z, -0.226, 0.168, 0.062, 0.006, 0.008, 0.006)
        n2 = sdf_ellipsoid(X, Y, Z, -0.224, 0.168, 0.042, 0.006, 0.008, 0.006)
        d = smax(d, -smin(n1, n2, 0.002), 0.003)
        # Retracted preserved upper lip pocket exposing gum & milk dentition on camera-facing (+Z) side
        mouth_cav = sdf_capsule(X, Y, Z, -0.115, 0.140, 0.052, -0.195, 0.138, 0.062, 0.016, 0.013)
        d = smax(d, -mouth_cav, 0.005)
        # Raised scalloped lip ridge framing the teeth
        lip_roll = sdf_capsule(X, Y, Z, -0.110, 0.154, 0.054, -0.198, 0.150, 0.064, 0.0065, 0.0055)
        d = smin(d, lip_roll, 0.005)
        return d

    v_sn, f_sn, n_sn, uv_sn = extract_sdf_mesh(
        [-0.25, 0.08, -0.08], [0.04, 0.26, 0.11], (110, 74, 74), snout_field, smooth_iters=5
    )

    # Sculpted juvenile deciduous milk teeth (`dC1` sharp curved milk canine + `dP2, dP3, dP4` cusped premolars + lower canine)
    teeth_parts = []
    # Upper milk canine dC1
    pts_c1 = np.array([
        [-0.182, 0.152, 0.057],
        [-0.185, 0.141, 0.060],
        [-0.188, 0.130, 0.059],
    ], dtype=np.float32)
    vt, ft, _, uvt = make_tapered_tube(pts_c1, np.array([[0.0052, 0.0040], [0.0038, 0.0030], [0.0006, 0.0006]]), cols=14)
    teeth_parts.append((vt, ft, uvt))
    # Lower milk canine interlocking ahead of upper canine
    pts_lc = np.array([
        [-0.192, 0.125, 0.056],
        [-0.191, 0.136, 0.059],
        [-0.190, 0.144, 0.058],
    ], dtype=np.float32)
    vt, ft, _, uvt = make_tapered_tube(pts_lc, np.array([[0.0044, 0.0035], [0.0030, 0.0024], [0.0005, 0.0005]]), cols=12)
    teeth_parts.append((vt, ft, uvt))
    # Upper milk premolars dP2, dP3, dP4 (multi-cusped carnassial crowns!)
    for px, h_cusp in [(-0.165, 0.011), (-0.148, 0.014), (-0.130, 0.012)]:
        for sub_off, sub_s in [(-0.004, 0.65), (0.0, 1.0), (0.0045, 0.72)]:
            pts_p = np.array([
                [px + sub_off, 0.151, 0.054],
                [px + sub_off, 0.151 - h_cusp * sub_s * 0.6, 0.056],
                [px + sub_off, 0.151 - h_cusp * sub_s, 0.055],
            ], dtype=np.float32)
            vp, fp, _, uvp = make_tapered_tube(pts_p, np.array([0.0036, 0.0024, 0.0006]), cols=10)
            teeth_parts.append((vp, fp, uvp))
    v_th, f_th, n_th, uv_th = combine_meshes(teeth_parts)

    # Layered 3D guard-fur tuft locks & vibrissae sweeping back across cheek & snout bridge (`260` sculpted hair locks!)
    fur_parts = []
    rng = np.random.default_rng(2016)
    for i in range(250):
        ux = rng.uniform(-0.195, 0.015)
        ang = rng.uniform(-0.42, 1.48)
        t_snout = max(0.0, min(1.0, (-0.01 - ux) / 0.19))
        rad_y = (0.056 * (1.0 - 0.36 * t_snout))
        rad_z = (0.049 * (1.0 - 0.36 * t_snout))
        by = 0.160 + math.sin(ang) * rad_y
        bz = 0.022 + math.cos(ang) * rad_z
        # Skip mouth & lip-line opening zone
        if ux < -0.100 and by < 0.162 and bz > 0.036:
            continue
        ln = rng.uniform(0.022, 0.038) * (1.0 - 0.35 * t_snout)
        droop = rng.uniform(-0.006, 0.002)
        p0 = np.array([ux, by - 0.002, bz - 0.002], dtype=np.float32)
        p1 = p0 + np.array([ln * 0.52, 0.003 * math.sin(ang) + droop * 0.4, 0.004 * math.cos(ang)], dtype=np.float32)
        p2 = p0 + np.array([ln, droop, 0.005 * math.cos(ang)], dtype=np.float32)
        vf, ff, _, uvf = make_tapered_tube(np.stack([p0, p1, p2]), np.array([[0.0055, 0.0024], [0.0038, 0.0016], [0.0005, 0.0004]]), cols=8)
        fur_parts.append((vf, ff, uvf))
    # Stiff preserved muzzle vibrissae (whiskers)
    for wi in range(14):
        wx = -0.205 + (wi % 5) * 0.006
        wy = 0.156 + (wi // 5) * 0.006
        wz = 0.056
        p0 = np.array([wx, wy, wz], dtype=np.float32)
        p1 = p0 + np.array([0.022, -0.005, 0.016], dtype=np.float32)
        p2 = p0 + np.array([0.046, -0.014, 0.026], dtype=np.float32)
        vw, fw, _, uvw = make_tapered_tube(np.stack([p0, p1, p2]), np.array([0.0008, 0.0005, 0.0002]), cols=6)
        fur_parts.append((vw, fw, uvw))
    v_fr, f_fr, n_fr, uv_fr = combine_meshes(fur_parts)

    write_glb(os.path.join(OUT_DIR, "zhur_muzzle_macro_sdf.glb"), [
        make_node("MacroSnoutAndLipsSDF", v_sn, f_sn, n_sn, uv_sn, "PreservedLipSkinMat", [0.19, 0.15, 0.13, 1.0], metallic=0.06, roughness=0.46, ao_strength=0.46),
        make_node("MacroDeciduousTeeth", v_th, f_th, n_th, uv_th, "MilkToothEnamelMat", [0.92, 0.88, 0.78, 1.0], metallic=0.06, roughness=0.18, ao_strength=0.26),
        make_node("MacroFurLocks", v_fr, f_fr, n_fr, uv_fr, "FrostedGuardFurMat", [0.33, 0.26, 0.21, 1.0], metallic=0.04, roughness=0.72, ao_strength=0.42),
    ])


# =============================================================================
# ASSET 3: `klondike_hydraulic_monitor.glb` (S02 Brass & Iron Hydraulic Water Cannon + Timber Sluice)
# =============================================================================
def build_klondike_hydraulic_monitor():
    # 1. Heavy timber crib + cast-iron tripod & flanged high-pressure supply pipe
    iron_parts = []
    # Tripod legs anchored to gravel bench (`y = 0`) meeting swivel hub at `[0, 0.86, 0]`
    for ang in (0.35, 2.35, 4.35):
        foot = np.array([math.cos(ang) * 0.62, 0.02, math.sin(ang) * 0.62], dtype=np.float32)
        hub = np.array([math.cos(ang) * 0.08, 0.84, math.sin(ang) * 0.08], dtype=np.float32)
        mid = 0.5 * (foot + hub)
        vl, fl, _, uvl = make_tapered_tube(np.stack([foot, mid, hub]), np.array([0.042, 0.038, 0.036]), cols=12)
        iron_parts.append((vl, fl, uvl))
        vp, fp, _, uvp = make_beveled_box(0.16, 0.04, 0.16, bevel=0.008, center=tuple(foot))
        iron_parts.append((vp, fp, uvp))
    # Curved 160mm cast-iron supply pipe rising from [-0.75, 0.12, 0.35] into swivel gooseneck [0, 0.90, 0]
    pipe_pts = np.array([
        [-0.85, 0.12, 0.42],
        [-0.52, 0.16, 0.30],
        [-0.22, 0.38, 0.14],
        [-0.04, 0.68, 0.03],
        [0.0, 0.92, 0.0],
    ], dtype=np.float32)
    vp, fp, _, uvp = make_tapered_tube(pipe_pts, np.array([0.088, 0.086, 0.084, 0.082, 0.080]), cols=18)
    iron_parts.append((vp, fp, uvp))
    # Bolted flange collars
    for p_fl in (pipe_pts[1], pipe_pts[3], pipe_pts[4]):
        vc, fc, _, uvc = make_beveled_box(0.21, 0.05, 0.21, bevel=0.010, center=tuple(p_fl))
        iron_parts.append((vc, fc, uvc))
    v_ir, f_ir, n_ir, uv_ir = combine_meshes(iron_parts)

    # 2. Solid-brass "Giant" hydraulic monitor barrel + counterweight steering arm (`pivot` at `[0, 0.96, 0]`)
    brass_parts = []
    # Barrel pointing forward-right toward the permafrost mud wall (`+X, +Y, -Z` local = `+Z` forward, rotated in scene)
    b_pts = np.array([
        [0.0, 0.0, -0.18],
        [0.0, 0.0, 0.0],
        [0.0, 0.0, 0.55],
        [0.0, 0.0, 1.15],
        [0.0, 0.0, 1.52],
        [0.0, 0.0, 1.62],
    ], dtype=np.float32)
    b_rad = np.array([0.075, 0.092, 0.072, 0.048, 0.030, 0.026], dtype=np.float32)
    vb, fb, _, uvb = make_tapered_tube(b_pts, b_rad, cols=20)
    brass_parts.append((vb, fb, uvb))
    # Machined nozzle ring & pressure gauge housing
    vn, fn, _, uvn = make_beveled_box(0.085, 0.085, 0.06, bevel=0.012, center=(0.0, 0.0, 1.50))
    brass_parts.append((vn, fn, uvn))
    vg, fg, _, uvg = make_beveled_box(0.09, 0.09, 0.04, bevel=0.010, center=(0.0, 0.13, 0.16))
    brass_parts.append((vg, fg, uvg))
    # Rear steering handle & counterweight box for the miner's hands
    h_pts = np.array([[0.0, 0.02, -0.15], [0.0, 0.06, -0.58], [0.0, 0.08, -0.82]], dtype=np.float32)
    vh, fh, _, uvh = make_tapered_tube(h_pts, np.array([0.026, 0.022, 0.020]), cols=12)
    brass_parts.append((vh, fh, uvh))
    v_grip, f_grip, _, uv_grip = make_beveled_box(0.46, 0.035, 0.035, bevel=0.008, center=(0.0, 0.08, -0.80))
    brass_parts.append((v_grip, f_grip, uv_grip))
    v_br, f_br, n_br, uv_br = combine_meshes(brass_parts)

    # 3. Weathered Klondike timber sluice box crib
    wood_parts = []
    for side_x in (-0.42, 0.42):
        vw, fw, _, uvw = make_beveled_box(0.07, 0.34, 2.8, bevel=0.010, center=(side_x, 0.22, 0.0))
        wood_parts.append((vw, fw, uvw))
    vfl, ffl, _, uvfl = make_beveled_box(0.84, 0.06, 2.8, bevel=0.010, center=(0.0, 0.07, 0.0))
    wood_parts.append((vfl, ffl, uvfl))
    for rz in np.linspace(-1.1, 1.1, 7):
        vr, fr, _, uvr = make_beveled_box(0.76, 0.045, 0.05, bevel=0.006, center=(0.0, 0.12, float(rz)))
        wood_parts.append((vr, fr, uvr))
    v_wd, f_wd, n_wd, uv_wd = combine_meshes(wood_parts)

    write_glb(os.path.join(OUT_DIR, "klondike_hydraulic_monitor.glb"), [
        make_node("MonitorTripodAndPipe", v_ir, f_ir, n_ir, uv_ir, "CastIronMat", [0.16, 0.18, 0.20, 1.0], metallic=0.84, roughness=0.38, ground_y=0.0),
        make_node("BrassMonitorBarrel", v_br, f_br, n_br, uv_br, "TurnedBrassMat", [0.76, 0.58, 0.26, 1.0], metallic=0.88, roughness=0.24, translation=[0.0, 0.96, 0.0]),
        make_node("TimberSluiceRiffleBox", v_wd, f_wd, n_wd, uv_wd, "WetSpruceTimberMat", [0.28, 0.21, 0.15, 1.0], metallic=0.04, roughness=0.78, ground_y=0.0),
    ])


# =============================================================================
# ASSET 4: `permafrost_cliff_and_den.glb` (Blue-Ice Wedge Grotto, Muck Wall, Burrow Den & Collapse Blocks)
# =============================================================================
def build_permafrost_cliff_and_den():
    # 1. Faceted Blue-Ice Wedge Grotto Wall (`SET_PERMAFROST_ICE_ALCOVE` backdrop, rooted below floor `y = -0.35 .. +2.65`)
    rows, cols = 28, 48
    rings = np.zeros((rows, cols, 3), dtype=np.float32)
    for r in range(rows):
        v = r / (rows - 1)
        y = -0.35 + v * 3.00
        arch_in = 0.28 * (v ** 1.55)
        for c in range(cols):
            u = c / (cols - 1)
            th = math.pi * (0.08 + 0.84 * u)  # concave amphitheater behind Zhur, u=0 right -> u=1 left
            # Jagged vertical glacial ice columns & conchoidal fracture steps
            col_facet = 0.14 * abs(math.sin(u * 13.0)) + 0.07 * math.cos(u * 29.0 + v * 3.5)
            ledge_step = 0.05 * math.sin(v * 14.0 + u * 6.0)
            rad = 1.18 - arch_in + col_facet + ledge_step
            x = math.cos(th) * rad * 1.55
            z = -0.25 - math.sin(th) * rad
            rings[r, c] = [x, y, z]
    v_ice, f_ice, n_ice, uv_ice = loft_rings_mesh(rings, closed_ring=False, cap_ends=False)
    if n_ice[:, 2].mean() < 0.0:
        f_ice = f_ice[:, [0, 2, 1]]
        n_ice = compute_vertex_normals(v_ice, f_ice)

    # 2. Klondike Frozen Muck Cliff Face (`SET_KLONDIKE_HYDRAULIC_MUCK_WALL`) with recessed thaw pocket (`+Z` camera-facing normals!)
    m_rows, m_cols = 28, 44
    m_rings = np.zeros((m_rows, m_cols, 3), dtype=np.float32)
    for r in range(m_rows):
        v = r / (m_rows - 1)
        y = -0.20 + v * 4.50
        slope_z = -0.52 - v * 0.45
        for c in range(m_cols):
            u = (c / (m_cols - 1)) * 2.0 - 1.0
            x = u * 4.8
            # Thawing alcove pocket around (x=0.35, y=1.05) where Zhur melts out!
            d_pkt = math.hypot((x - 0.35) / 0.68, (y - 1.05) / 0.50)
            pocket = -0.36 * math.exp(-d_pkt * d_pkt * 1.8)
            strata = 0.10 * math.sin(y * 7.5 + x * 1.4) + 0.06 * math.cos(x * 5.8 - y * 3.1)
            m_rings[r, c] = [x, y, slope_z + pocket + strata]
    v_mk, f_mk, n_mk, uv_mk = loft_rings_mesh(m_rings, closed_ring=False, cap_ends=False)
    if n_mk[:, 2].mean() < 0.0:
        f_mk = f_mk[:, [0, 2, 1]]
        n_mk = compute_vertex_normals(v_mk, f_mk)

    # 3. Subterranean Pleistocene Wolf Burrow Chamber (`SET_PLEISTOCENE_SUBTERRANEAN_DEN`)
    # Vaulted earthen dome with a circular entrance tunnel at `[ -0.45, 0.58, -2.6 ]`
    d_rows, d_cols = 24, 36
    d_rings = np.zeros((d_rows, d_cols, 3), dtype=np.float32)
    for r in range(d_rows):
        v = r / (d_rows - 1)
        z = 2.6 - v * 5.4  # from camera +2.6 back to tunnel mouth -2.8
        taper = 1.0 - 0.58 * (v ** 1.8)
        cx = -0.38 * (v ** 1.5)
        for c in range(d_cols):
            th = 2.0 * math.pi * (c / d_cols)
            rx = (1.55 * taper) * (1.0 + 0.06 * math.sin(th * 5.0 + z * 3.0))
            ry = (1.02 * taper) * (1.0 + 0.05 * math.cos(th * 4.0 - z * 2.5))
            py = 0.46 + math.sin(th) * ry
            if py < 0.0:
                py = py * 0.12  # flat packed dirt floor!
            px = cx + math.cos(th) * rx
            d_rings[r, c] = [px, py, z]
    v_dn, f_dn, n_dn, uv_dn = loft_rings_mesh(d_rings, closed_ring=True, cap_ends=False)
    # Flip normals inward so interior burrow walls face the camera inside the den!
    f_dn = f_dn[:, [0, 2, 1]]
    n_dn = compute_vertex_normals(v_dn, f_dn)

    # Overhanging frozen spruce/tundra root tendrils inside burrow roof
    root_parts = []
    rng = np.random.default_rng(771)
    for ri in range(22):
        rx0 = rng.uniform(-1.05, 1.05)
        rz0 = rng.uniform(-1.6, 1.2)
        ln = rng.uniform(0.22, 0.48)
        p0 = np.array([rx0, 1.18, rz0], dtype=np.float32)
        p1 = p0 + np.array([rng.uniform(-0.08, 0.08), -ln * 0.55, rng.uniform(-0.06, 0.06)], dtype=np.float32)
        p2 = p0 + np.array([rng.uniform(-0.14, 0.14), -ln, rng.uniform(-0.10, 0.10)], dtype=np.float32)
        vr, fr, _, uvr = make_tapered_tube(np.stack([p0, p1, p2]), np.array([0.014, 0.008, 0.002]), cols=7)
        root_parts.append((vr, fr, uvr))
    v_rt, f_rt, n_rt, uv_rt = combine_meshes(root_parts)

    # 4. Fractured Permafrost/Loess & Ice Collapse Block Prototypes (for 240Hz cannon-es instancing!)
    def make_rock_clod(seed_val, sx, sy, sz):
        rg = np.random.default_rng(seed_val)
        rr, rc = 12, 20
        rgs = np.zeros((rr, rc, 3), dtype=np.float32)
        phases = rg.uniform(0, 6.28, size=(4, 2))
        for r in range(rr):
            phi = -0.5 * math.pi + math.pi * (r / (rr - 1))
            for c in range(rc):
                th = 2.0 * math.pi * (c / rc)
                nx = math.cos(phi) * math.cos(th)
                ny = math.sin(phi)
                nz = math.cos(phi) * math.sin(th)
                disp = 1.0 + 0.16 * math.sin(nx * 3.5 + phases[0, 0]) * math.cos(nz * 3.5 + phases[0, 1])
                disp += 0.10 * math.cos(ny * 4.8 + phases[1, 0])
                rgs[r, c] = [nx * sx * disp, ny * sy * disp, nz * sz * disp]
        return loft_rings_mesh(rgs, closed_ring=True, cap_ends=True)

    va, fa, na, uva = make_rock_clod(101, 0.18, 0.13, 0.16)
    vb, fb, nb, uvb = make_rock_clod(202, 0.14, 0.16, 0.13)
    vc, fc, nc, uvc = make_rock_clod(303, 0.20, 0.10, 0.15)

    write_glb(os.path.join(OUT_DIR, "permafrost_cliff_and_den.glb"), [
        make_node("BlueIceWedgeWalls", v_ice, f_ice, n_ice, uv_ice, "GlacialBlueIceMat", [0.62, 0.80, 0.90, 1.0], metallic=0.08, roughness=0.18, ao_strength=0.36),
        make_node("KlondikeMuckCliff", v_mk, f_mk, n_mk, uv_mk, "FrozenPeatMuckMat", [0.22, 0.18, 0.15, 1.0], metallic=0.04, roughness=0.82, ground_y=0.0, ao_strength=0.46),
        make_node("SubterraneanDenChamber", v_dn, f_dn, n_dn, uv_dn, "BurrowLoessEarthMat", [0.24, 0.19, 0.15, 1.0], metallic=0.02, roughness=0.88, ground_y=0.0, ao_strength=0.52),
        make_node("BurrowCeilingRoots", v_rt, f_rt, n_rt, uv_rt, "FrozenRootMat", [0.34, 0.26, 0.18, 1.0], metallic=0.02, roughness=0.76, ao_strength=0.35),
        make_node("PermafrostCollapseBlockA", va, fa, na, uva, "LoessBoulderMatA", [0.26, 0.21, 0.17, 1.0], metallic=0.03, roughness=0.84, ao_strength=0.44),
        make_node("PermafrostCollapseBlockB", vb, fb, nb, uvb, "LoessBoulderMatB", [0.20, 0.16, 0.13, 1.0], metallic=0.03, roughness=0.86, ao_strength=0.44),
        make_node("IceWedgeSlabBlockC", vc, fc, nc, uvc, "DirtyGlacialIceMat", [0.58, 0.74, 0.84, 1.0], metallic=0.08, roughness=0.22, ao_strength=0.34),
    ])


# =============================================================================
# ASSET 5: `living_wolf_pup_sdf.glb` (Articulated Living 7-Week-Old Beringian Gray Wolf Pup)
# =============================================================================
def build_living_wolf_pup():
    # Facing +X in local space: pelvis at x=-0.16, chest at x=+0.12, shoulder height ~0.26m (true 7-week-old 41cm pup!)
    def pup_torso_field(X, Y, Z):
        d = sdf_capsule(X, Y, Z, -0.15, 0.01, 0.0, 0.11, 0.025, 0.0, 0.062, 0.074)
        # Fluffy puppy neck & chest ruff
        d = smin(d, sdf_capsule(X, Y, Z, 0.09, 0.03, 0.0, 0.17, 0.085, 0.0, 0.066, 0.052), 0.028)
        # Soft juvenile belly & haunches
        d = smin(d, sdf_ellipsoid(X, Y, Z, -0.02, -0.012, 0.0, 0.11, 0.062, 0.064), 0.024)
        d = smin(d, sdf_ellipsoid(X, Y, Z, -0.13, 0.012, 0.0, 0.064, 0.064, 0.060), 0.022)
        # Fur-lock surface texture
        d += 0.0020 * np.sin(X * 115.0 + Y * 85.0) * np.cos(Z * 125.0)
        return d

    vt, ft, nt, uvt = extract_sdf_mesh([-0.24, -0.10, -0.11], [0.25, 0.17, 0.11], (96, 62, 54), pup_torso_field, smooth_iters=4)

    # Sculpted juvenile wolf head (`pivot` at `[0.17, 0.095, 0.0]`)
    def pup_head_field(X, Y, Z):
        d = sdf_ellipsoid(X, Y, Z, 0.035, 0.022, 0.0, 0.058, 0.052, 0.054)  # rounded puppy cranium & cheek ruff
        d = smin(d, sdf_ellipsoid(X, Y, Z, 0.025, 0.012, 0.0, 0.048, 0.045, 0.064), 0.018)  # furry cheeks
        d = smin(d, sdf_capsule(X, Y, Z, 0.055, 0.008, 0.0, 0.118, -0.006, 0.0, 0.032, 0.020), 0.016)  # upper muzzle
        # Perked soft triangular puppy ears!
        d = smin(d, sdf_capsule(X, Y, Z, 0.012, 0.056, 0.034, -0.002, 0.108, 0.046, 0.022, 0.007), 0.010)
        d = smin(d, sdf_capsule(X, Y, Z, 0.012, 0.056, -0.034, -0.002, 0.108, -0.046, 0.022, 0.007), 0.010)
        # Shallow ear concha hollows
        ec1 = sdf_ellipsoid(X, Y, Z, 0.012, 0.082, 0.039, 0.008, 0.018, 0.008)
        ec2 = sdf_ellipsoid(X, Y, Z, 0.012, 0.082, -0.039, 0.008, 0.018, 0.008)
        d = smax(d, -smin(ec1, ec2, 0.002), 0.004)
        d += 0.0014 * np.sin(X * 140.0) * np.cos(Z * 140.0 + Y * 90.0)
        return d

    vh, fh, nh, uvh = extract_sdf_mesh([-0.06, -0.06, -0.09], [0.16, 0.14, 0.09], (84, 72, 64), pup_head_field, smooth_iters=4)

    # Hinged lower jaw (`pivot` relative to head at `[0.045, -0.012, 0.0]`)
    def pup_jaw_field(X, Y, Z):
        return sdf_capsule(X, Y, Z, 0.0, 0.0, 0.0, 0.066, -0.004, 0.0, 0.022, 0.013)

    vj, fj, nj, uvj = extract_sdf_mesh([-0.03, -0.03, -0.035], [0.09, 0.025, 0.035], (40, 28, 28), pup_jaw_field, smooth_iters=4)

    # Glossy dark eyes + wet black nose pad (attached to head)
    eye_parts = []
    for sz in (-0.028, 0.028):
        ve, fe, _, uve = make_beveled_box(0.018, 0.016, 0.016, bevel=0.0075, center=(0.068, 0.024, sz))
        eye_parts.append((ve, fe, uve))
    vn, fn, _, uvn = make_beveled_box(0.020, 0.016, 0.022, bevel=0.008, center=(0.126, -0.002, 0.0))
    eye_parts.append((vn, fn, uvn))
    ve_all, fe_all, ne_all, uve_all = combine_meshes(eye_parts)

    # Sculpted juvenile limb helper (`pivot` at shoulder/hip `[0,0,0]`, paw pad at `y = -0.185`)
    def build_pup_limb(is_hind=False):
        def limb_f(X, Y, Z):
            knee_x = -0.022 if is_hind else -0.008
            ankle_x = -0.032 if is_hind else 0.006
            d = sdf_capsule(X, Y, Z, 0.0, 0.0, 0.0, knee_x, -0.088, 0.0, 0.034 if is_hind else 0.029, 0.022)
            d = smin(d, sdf_capsule(X, Y, Z, knee_x, -0.088, 0.0, ankle_x, -0.162, 0.0, 0.021, 0.016), 0.012)
            d = smin(d, sdf_ellipsoid(X, Y, Z, ankle_x + 0.016, -0.174, 0.0, 0.026, 0.014, 0.021), 0.010)
            return d
        return extract_sdf_mesh([-0.08, -0.20, -0.05], [0.07, 0.05, 0.05], (46, 68, 36), limb_f, smooth_iters=4)

    vfl, ffl, nfl, uvfl = build_pup_limb(is_hind=False)
    vhl, fhl, nhl, uvhl = build_pup_limb(is_hind=True)

    # Fluffy puppy tail (`pivot` at `[-0.165, 0.032, 0.0]`)
    t_pts = np.array([[0.0, 0.0, 0.0], [-0.065, -0.025, 0.0], [-0.135, -0.058, 0.008], [-0.185, -0.072, 0.014]], dtype=np.float32)
    vtl, ftl, ntl, uvtl = make_tapered_tube(t_pts, np.array([0.024, 0.030, 0.025, 0.010]), cols=14)

    write_glb(os.path.join(OUT_DIR, "living_wolf_pup_sdf.glb"), [
        make_node("PupTorsoSDF", vt, ft, nt, uvt, "LivingPupCoatMat", [0.44, 0.37, 0.30, 1.0], metallic=0.03, roughness=0.78, ao_strength=0.42),
        make_node("PupHeadSDF", vh, fh, nh, uvh, "LivingPupHeadMat", [0.46, 0.39, 0.32, 1.0], metallic=0.03, roughness=0.76, ao_strength=0.40, translation=[0.17, 0.095, 0.0]),
        make_node("PupJawLowerSDF", vj, fj, nj, uvj, "LivingPupJawMat", [0.38, 0.32, 0.27, 1.0], metallic=0.03, roughness=0.76, ao_strength=0.36, translation=[0.215, 0.083, 0.0]),
        make_node("PupEyesAndNose", ve_all, fe_all, ne_all, uve_all, "WetEyeNoseMat", [0.06, 0.06, 0.07, 1.0], metallic=0.12, roughness=0.12, ao_strength=0.18, translation=[0.17, 0.095, 0.0]),
        make_node("PupForeLegL", vfl, ffl, nfl, uvfl, "LivingPupLimbMat", [0.48, 0.41, 0.33, 1.0], metallic=0.03, roughness=0.76, translation=[0.095, -0.010, 0.048]),
        make_node("PupForeLegR", vfl.copy(), ffl.copy(), nfl.copy(), uvfl.copy(), "LivingPupLimbMatR", [0.48, 0.41, 0.33, 1.0], metallic=0.03, roughness=0.76, translation=[0.095, -0.010, -0.048]),
        make_node("PupHindLegL", vhl, fhl, nhl, uvhl, "LivingPupHindMat", [0.45, 0.38, 0.31, 1.0], metallic=0.03, roughness=0.76, translation=[-0.125, -0.008, 0.050]),
        make_node("PupHindLegR", vhl.copy(), fhl.copy(), nhl.copy(), uvhl.copy(), "LivingPupHindMatR", [0.45, 0.38, 0.31, 1.0], metallic=0.03, roughness=0.76, translation=[-0.125, -0.008, -0.050]),
        make_node("PupTailSDF", vtl, ftl, ntl, uvtl, "LivingPupTailMat", [0.38, 0.31, 0.25, 1.0], metallic=0.03, roughness=0.80, translation=[-0.165, 0.032, 0.0]),
    ])


# =============================================================================
# ASSET 6: `keratin_hair_isotope_rig.glb` (S06/S07 Micro-Forceps + Imbricated Pleistocene Hair + Stage)
# =============================================================================
def build_keratin_hair_isotope_rig():
    # 1. Precision cross-locking stainless micro-forceps gripping hair base at `[0.0, 0.06, 0.0]`
    fc_parts = []
    for side in (-1.0, 1.0):
        pts = np.array([
            [side * 0.048, -0.32, 0.01],
            [side * 0.042, -0.14, 0.006],
            [side * 0.016, -0.02, 0.002],
            [side * 0.0045, 0.065, 0.0],
        ], dtype=np.float32)
        vf, ff, _, uvf = make_tapered_tube(pts, np.array([[0.010, 0.018], [0.009, 0.016], [0.006, 0.011], [0.0025, 0.005]]), cols=12)
        fc_parts.append((vf, ff, uvf))
    v_fc, f_fc, n_fc, uv_fc = combine_meshes(fc_parts)

    # 2. Sculpted 3D Imbricated-Cuticle Pleistocene Wolf Guard Hair (`y = 0.05 .. 0.48`)
    # Real mammalian guard hair has overlapping coronal/chevron keratin cuticle scales!
    rows, cols = 150, 24
    rings = np.zeros((rows, cols, 3), dtype=np.float32)
    for r in range(rows):
        v = r / (rows - 1)
        y = 0.05 + v * 0.44
        cx = 0.012 * math.sin(v * 3.6)
        cz = 0.006 * math.cos(v * 2.8)
        taper = 1.0 - 0.52 * (v ** 2.2)
        # Sawtooth imbricated keratin scale lip every ~1/28th of shaft!
        for c in range(cols):
            th = 2.0 * math.pi * (c / cols)
            chevron = 0.18 * math.sin(th * 2.0)
            scale_phase = ((v * 28.0 + chevron) % 1.0)
            # Sawtooth step: flared lip at top of each cuticle scale!
            scale_flare = 1.0 + 0.16 * (scale_phase ** 2.2)
            rad = 0.0135 * taper * scale_flare
            rings[r, c] = [cx + math.cos(th) * rad, y, cz + math.sin(th) * rad]
    v_hr, f_hr, n_hr, uv_hr = loft_rings_mesh(rings, closed_ring=True, cap_ends=True)

    # 3. Inner Marine-Nitrogen `#D95D39` Isotope Band Segment (`y = 0.18 .. 0.33`)
    b_rows = 36
    b_rings = np.zeros((b_rows, cols, 3), dtype=np.float32)
    for r in range(b_rows):
        v = 0.30 + (r / (b_rows - 1)) * 0.34
        y = 0.05 + v * 0.44
        cx = 0.012 * math.sin(v * 3.6)
        cz = 0.006 * math.cos(v * 2.8)
        env = math.sin(math.pi * (r / (b_rows - 1)))
        rad = 0.0152 * (1.0 - 0.52 * (v ** 2.2)) * (0.94 + 0.14 * env)
        for c in range(cols):
            th = 2.0 * math.pi * (c / cols)
            b_rings[r, c] = [cx + math.cos(th) * rad, y, cz + math.sin(th) * rad]
    v_bd, f_bd, n_bd, uv_bd = loft_rings_mesh(b_rings, closed_ring=True, cap_ends=True)

    # 4. Faceted Hexagonal Quartz/Ice Crystal Columns (for S06 Vertigo dolly-zoom background compression!)
    pr_parts = []
    for px, py, pz, rad_p, h_p, rot0 in [
        (-0.56, 0.24, -0.88, 0.058, 1.15, 0.25),
        (0.58, 0.28, -0.94, 0.064, 1.22, 0.72),
        (-0.28, 0.34, -1.32, 0.072, 1.42, 0.12),
        (0.30, 0.30, -1.38, 0.072, 1.36, 0.54),
    ]:
        # True 6-sided sharp crystalline column with pointed hexagonal crystal terminations!
        hex_rings = np.zeros((5, 6, 3), dtype=np.float32)
        y_vals = [py - h_p * 0.55, py - h_p * 0.45, py + h_p * 0.42, py + h_p * 0.54, py + h_p * 0.58]
        r_vals = [rad_p * 0.35, rad_p, rad_p * 0.96, rad_p * 0.32, 0.004]
        for rr in range(5):
            for cc in range(6):
                th = rot0 + 2.0 * math.pi * (cc / 6.0)
                hex_rings[rr, cc] = [px + math.cos(th) * r_vals[rr], y_vals[rr], pz + math.sin(th) * r_vals[rr]]
        vp, fp, _, uvp = loft_rings_mesh(hex_rings, closed_ring=True, cap_ends=True)
        pr_parts.append((vp, fp, uvp))
    v_pr, f_pr, n_pr, uv_pr = combine_meshes(pr_parts)

    write_glb(os.path.join(OUT_DIR, "keratin_hair_isotope_rig.glb"), [
        make_node("MicroForcepsSteel", v_fc, f_fc, n_fc, uv_fc, "SurgicalForcepsMat", [0.80, 0.84, 0.88, 1.0], metallic=0.90, roughness=0.20, ao_strength=0.28),
        make_node("KeratinGuardHairShaft", v_hr, f_hr, n_hr, uv_hr, "KeratinCuticleMat", [0.38, 0.31, 0.24, 1.0], metallic=0.08, roughness=0.38, ao_strength=0.44),
        make_node("IsotopeGlowingCortexBand", v_bd, f_bd, n_bd, uv_bd, "SalmonIsotopeBandMat", [0.85, 0.36, 0.22, 1.0], metallic=0.05, roughness=0.24, ao_strength=0.18),
        make_node("GlacialPrismBackdrop", v_pr, f_pr, n_pr, uv_pr, "DarkQuartzPrismMat", [0.14, 0.22, 0.28, 1.0], metallic=0.18, roughness=0.22, ao_strength=0.35),
    ])


# =============================================================================
# ASSET 7: `chinook_salmon_and_bison_foil.glb` (Spawning Yukon Chinook Salmon + Steppe Bison Skull Foil)
# =============================================================================
def build_chinook_salmon_and_bison_foil():
    # 1. Spawning Yukon Chinook Salmon (`Oncorhynchus tshawytscha`, length ~0.56m along X)
    def salmon_field(X, Y, Z):
        # Fusiform laterally-compressed salmonid body (`x = -0.26 .. +0.26`)
        d = sdf_ellipsoid(X, Y, Z, 0.02, 0.0, 0.0, 0.24, 0.072, 0.036)
        # Caudal peduncle + forked tail fin
        d = smin(d, sdf_capsule(X, Y, Z, -0.16, 0.0, 0.0, -0.26, 0.0, 0.0, 0.032, 0.020), 0.018)
        d = smin(d, sdf_capsule(X, Y, Z, -0.25, 0.0, 0.0, -0.33, 0.058, 0.0, 0.014, 0.006), 0.012)
        d = smin(d, sdf_capsule(X, Y, Z, -0.25, 0.0, 0.0, -0.33, -0.058, 0.0, 0.014, 0.006), 0.012)
        # Spawning male hooked kype upper & lower jaws!
        d = smin(d, sdf_capsule(X, Y, Z, 0.18, 0.010, 0.0, 0.285, -0.008, 0.0, 0.034, 0.012), 0.014)
        d = smin(d, sdf_capsule(X, Y, Z, 0.18, -0.020, 0.0, 0.278, -0.004, 0.0, 0.022, 0.009), 0.010)
        # Dorsal fin, salmonid adipose fin, pectoral & pelvic fins
        d = smin(d, sdf_capsule(X, Y, Z, 0.02, 0.062, 0.0, -0.035, 0.118, 0.0, 0.018, 0.005), 0.010)
        d = smin(d, sdf_capsule(X, Y, Z, -0.145, 0.042, 0.0, -0.168, 0.068, 0.0, 0.010, 0.005), 0.008)  # adipose fin!
        d = smin(d, sdf_capsule(X, Y, Z, 0.12, -0.042, 0.024, 0.065, -0.082, 0.052, 0.012, 0.004), 0.008)
        d = smin(d, sdf_capsule(X, Y, Z, 0.12, -0.042, -0.024, 0.065, -0.082, -0.052, 0.012, 0.004), 0.008)
        # Subtle lateral scale-mesh & myomere chevron relief
        d += 0.0011 * np.sin(X * 165.0 + np.abs(Y) * 90.0) * np.cos(Y * 140.0)
        return d

    vs, fs, ns, uvs = extract_sdf_mesh([-0.36, -0.11, -0.08], [0.32, 0.14, 0.08], (116, 56, 42), salmon_field, smooth_iters=4)

    # Exposed rich `#D95D39` salmon fillet bite patch on dorsal flank (for S08 pup feeding!)
    vf, ff, nf, uvf = make_beveled_box(0.095, 0.045, 0.036, bevel=0.014, center=(0.04, 0.032, 0.022))

    # 2. Pleistocene Steppe Bison (`Bison priscus`) Cranium & Sweeping Horn Cores Foil (for S07 "not bison")
    def bison_skull_field(X, Y, Z):
        # Broad frontal forehead boss + tapering nasal rostrum
        d = sdf_ellipsoid(X, Y, Z, 0.0, 0.06, 0.0, 0.13, 0.12, 0.10)
        d = smin(d, sdf_capsule(X, Y, Z, 0.0, 0.02, 0.04, 0.0, -0.18, 0.08, 0.095, 0.048), 0.024)
        # Prominent tubular bony orbits!
        orb_l = sdf_ellipsoid(X, Y, Z, -0.115, 0.03, 0.055, 0.038, 0.038, 0.036)
        orb_r = sdf_ellipsoid(X, Y, Z, 0.115, 0.03, 0.055, 0.038, 0.038, 0.036)
        d = smin(d, smin(orb_l, orb_r, 0.01), 0.015)
        eye_h1 = sdf_ellipsoid(X, Y, Z, -0.125, 0.03, 0.065, 0.024, 0.024, 0.028)
        eye_h2 = sdf_ellipsoid(X, Y, Z, 0.125, 0.03, 0.065, 0.024, 0.024, 0.028)
        d = smax(d, -smin(eye_h1, eye_h2, 0.005), 0.006)
        # Nasal cavity hollow
        nasal = sdf_capsule(X, Y, Z, 0.0, -0.08, 0.09, 0.0, -0.19, 0.10, 0.024, 0.020)
        d = smax(d, -nasal, 0.008)
        # Wide sweeping Steppe Bison (`Bison priscus`) horn cores!
        for sgn in (-1.0, 1.0):
            d = smin(d, sdf_capsule(X, Y, Z, sgn * 0.10, 0.11, -0.01, sgn * 0.28, 0.14, 0.02, 0.042, 0.028), 0.016)
            d = smin(d, sdf_capsule(X, Y, Z, sgn * 0.28, 0.14, 0.02, sgn * 0.38, 0.25, 0.06, 0.028, 0.010), 0.012)
        return d

    vb, fb, nb, uvb = extract_sdf_mesh([-0.44, -0.25, -0.14], [0.44, 0.30, 0.18], (104, 72, 48), bison_skull_field, smooth_iters=4)

    write_glb(os.path.join(OUT_DIR, "chinook_salmon_and_bison_foil.glb"), [
        make_node("ChinookSalmonBodySDF", vs, fs, ns, uvs, "SpawningChinookMat", [0.76, 0.31, 0.22, 1.0], metallic=0.22, roughness=0.26, ao_strength=0.36),
        make_node("ChinookSalmonFilletMeat", vf, ff, nf, uvf, "SalmonMyomereMat", [0.88, 0.36, 0.22, 1.0], metallic=0.06, roughness=0.34, ao_strength=0.25),
        make_node("SteppeBisonSkullFoilSDF", vb, fb, nb, uvb, "WeatheredBisonBoneMat", [0.58, 0.55, 0.50, 1.0], metallic=0.04, roughness=0.68, ao_strength=0.48),
    ])


# =============================================================================
# ASSET 8: `klondike_river_and_modern_wolf.glb` (Adult Modern Gray Wolf + Yukon Peaks + Gravel/Crevasse)
# =============================================================================
def build_klondike_river_and_modern_wolf():
    # 1. Tall, Noble Adult North American Gray Wolf (`Canis lupus`, ~0.82m shoulder height, facing -X/+Z)
    def adult_wolf_field(X, Y, Z):
        # Deep winter chest (`x=+0.26, y=0.62`) -> lean tuck-up abdomen (`x=-0.18, y=0.60`) -> pelvis (`x=-0.34, y=0.62`)
        d = sdf_capsule(X, Y, Z, -0.32, 0.62, 0.0, 0.24, 0.64, 0.0, 0.115, 0.155)
        d = smin(d, sdf_ellipsoid(X, Y, Z, 0.20, 0.60, 0.0, 0.17, 0.175, 0.140), 0.035)  # deep winter chest ruff
        # Thick arched wolf neck -> adult cranium -> long adult wolf muzzle -> alert erect ears!
        d = smin(d, sdf_capsule(X, Y, Z, 0.22, 0.68, 0.0, 0.40, 0.86, 0.0, 0.135, 0.100), 0.035)
        d = smin(d, sdf_ellipsoid(X, Y, Z, 0.45, 0.90, 0.0, 0.105, 0.092, 0.098), 0.025)
        d = smin(d, sdf_capsule(X, Y, Z, 0.50, 0.88, 0.0, 0.65, 0.85, 0.0, 0.056, 0.034), 0.020)
        d = smin(d, sdf_capsule(X, Y, Z, 0.42, 0.97, 0.058, 0.40, 1.09, 0.072, 0.036, 0.010), 0.014)
        d = smin(d, sdf_capsule(X, Y, Z, 0.42, 0.97, -0.058, 0.40, 1.09, -0.072, 0.036, 0.010), 0.014)
        # 4 long, athletic adult cursorial wolf legs reaching y=0.0!
        for sx in (-1.0, 1.0):
            z_f = sx * 0.088
            d = smin(d, sdf_capsule(X, Y, Z, 0.22, 0.56, z_f, 0.20, 0.28, z_f, 0.058, 0.036), 0.022)
            d = smin(d, sdf_capsule(X, Y, Z, 0.20, 0.28, z_f, 0.23, 0.03, z_f, 0.034, 0.026), 0.016)
            d = smin(d, sdf_ellipsoid(X, Y, Z, 0.26, 0.025, z_f, 0.046, 0.024, 0.036), 0.014)
            z_h = sx * 0.095
            d = smin(d, sdf_capsule(X, Y, Z, -0.28, 0.58, z_h, -0.35, 0.30, z_h, 0.068, 0.038), 0.024)
            d = smin(d, sdf_capsule(X, Y, Z, -0.35, 0.30, z_h, -0.31, 0.03, z_h, 0.034, 0.026), 0.016)
            d = smin(d, sdf_ellipsoid(X, Y, Z, -0.27, 0.025, z_h, 0.046, 0.024, 0.036), 0.014)
        # Bushy winter wolf tail hanging behind haunches
        d = smin(d, sdf_capsule(X, Y, Z, -0.36, 0.62, 0.0, -0.56, 0.38, 0.02, 0.052, 0.068), 0.024)
        d = smin(d, sdf_capsule(X, Y, Z, -0.56, 0.38, 0.02, -0.66, 0.20, 0.03, 0.064, 0.024), 0.020)
        d += 0.0032 * np.sin(X * 72.0 + Y * 55.0) * np.cos(Z * 80.0)
        d = smax(d, -Y, 0.008)
        return d

    vw, fw, nw, uvw = extract_sdf_mesh([-0.74, 0.0, -0.22], [0.72, 1.15, 0.22], (118, 92, 44), adult_wolf_field, smooth_iters=4)

    # 2. Glaciated Pleistocene Yukon Mountain Range (`S09`-`S11` panoramic massif)
    m_rows, m_cols = 24, 52
    m_rings = np.zeros((m_rows, m_cols, 3), dtype=np.float32)
    for r in range(m_rows):
        v = r / (m_rows - 1)
        for c in range(m_cols):
            u = (c / (m_cols - 1)) * 2.0 - 1.0
            x = u * 26.0
            z = -18.0 - (1.0 - v) * 9.0
            # Multi-peak arête skyline
            skyline = (
                4.8 * math.exp(-((u + 0.58) / 0.26) ** 2)
                + 6.4 * math.exp(-((u + 0.06) / 0.28) ** 2)
                + 5.6 * math.exp(-((u - 0.52) / 0.25) ** 2)
                + 0.65 * math.sin(u * 17.0) + 0.35 * math.cos(u * 31.0)
            )
            ridge = abs(math.sin(u * 14.0 + v * 3.2)) * 0.42
            y = -0.4 + v * max(0.4, skyline) + ridge * v
            m_rings[r, c] = [x, y, z]
    vm, fm, nm, uvm = loft_rings_mesh(m_rings, closed_ring=False, cap_ends=False)
    if nm[:, 2].mean() < 0.0:
        fm = fm[:, [0, 2, 1]]
        nm = compute_vertex_normals(vm, fm)

    # 3. Braided Gravel Bar + Weathered Spruce Deadfall Log (`S08`-`S09`)
    bank_parts = []
    b_rows, b_cols = 22, 36
    b_rings = np.zeros((b_rows, b_cols, 3), dtype=np.float32)
    for r in range(b_rows):
        v = r / (b_rows - 1)
        z = 3.2 - v * 6.4
        for c in range(b_cols):
            u = (c / (b_cols - 1)) * 2.0 - 1.0
            x = u * 6.4
            # Gentle gravel bar crowning at z ~ 0.1, sloping into river channel at z < -0.55!
            y = 0.05 * math.exp(-((z - 0.25) / 1.4) ** 2) - 0.28 * max(0.0, -z - 0.55) + 0.022 * math.sin(x * 4.5 + z * 5.2)
            b_rings[r, c] = [x, y, z]
    vbk, fbk, nbk, uvbk = loft_rings_mesh(b_rings, closed_ring=False, cap_ends=False)
    if nbk[:, 1].mean() < 0.0:
        fbk = fbk[:, [0, 2, 1]]
    bank_parts.append((vbk, fbk, uvbk))
    # Weathered driftwood spruce log in foreground left/right
    log_pts = np.array([[-2.4, 0.12, 1.85], [-1.35, 0.15, 1.55], [-0.45, 0.10, 1.72]], dtype=np.float32)
    vl, fl, _, uvl = make_tapered_tube(log_pts, np.array([0.11, 0.095, 0.075]), cols=14)
    bank_parts.append((vl, fl, uvl))
    v_gr, f_gr, n_gr, uv_gr = combine_meshes(bank_parts)

    # 4. Twin Craggy Glacial Cliff Spurs (`LeftBeringianSpur` & `RightModernWolfRidge`) via SDF + `BlueIceShard`
    def left_spur_field(X, Y, Z):
        # Craggy Pleistocene blue-ice spur widening downward from y=0.86 ledge (`[-0.88, 0.855, -0.10]`) to y=-1.35
        widen = 1.0 + 0.38 * np.maximum(0.0, 0.86 - Y)
        dx = (X + 0.96) / (0.68 * widen)
        dz = (Z + 0.12) / (0.78 * widen)
        crag = 0.09 * np.sin(X * 8.5 + Y * 5.2) + 0.06 * np.cos(Z * 9.0 - Y * 7.5) + 0.05 * np.abs(np.sin(X * 14.0))
        d_side = (np.sqrt(dx * dx + dz * dz + 1e-8) - 1.0) * 0.55 + crag
        # Flat wind-scoured snow/ice ledge around (-0.88, 0.855, -0.10) for pup's paws!
        ledge_rough = 0.018 * np.sin(X * 7.0) * np.cos(Z * 6.0) * np.clip(np.hypot(X + 0.88, Z + 0.10) / 0.35, 0.0, 1.0)
        d_top = Y - (0.858 + ledge_rough)
        d_bot = -1.35 - Y
        return smax(d_side, np.maximum(d_top, d_bot), 0.04)

    def right_spur_field(X, Y, Z):
        # Towering craggy Yukon granite/ice promontory with flat summit ledge at y=1.26 (`[0.85, 1.26, -0.38]`)
        widen = 1.0 + 0.34 * np.maximum(0.0, 1.26 - Y)
        dx = (X - 0.96) / (0.86 * widen)
        dz = (Z + 0.42) / (0.92 * widen)
        crag = 0.11 * np.sin(X * 7.2 - Y * 4.8) + 0.07 * np.cos(Z * 8.4 + Y * 6.2) + 0.06 * np.abs(np.cos(Y * 9.5 + X * 5.0))
        d_side = (np.sqrt(dx * dx + dz * dz + 1e-8) - 1.0) * 0.65 + crag
        ledge_rough = 0.022 * np.sin(X * 6.0) * np.cos(Z * 6.5) * np.clip(np.hypot(X - 0.85, Z + 0.38) / 0.52, 0.0, 1.0)
        d_top = Y - (1.262 + ledge_rough)
        d_bot = -1.35 - Y
        return smax(d_side, np.maximum(d_top, d_bot), 0.045)

    v_sp_l, f_sp_l, n_sp_l, uv_sp_l = extract_sdf_mesh([-2.35, -1.40, -1.55], [0.05, 0.96, 1.25], (68, 68, 68), left_spur_field, smooth_iters=2)
    v_sp_r, f_sp_r, n_sp_r, uv_sp_r = extract_sdf_mesh([-0.25, -1.40, -1.95], [2.45, 1.38, 1.15], (72, 74, 72), right_spur_field, smooth_iters=2)

    # Sharp faceted glacial ice shard (for S11 240Hz cleave debris!)
    sh_rings = np.zeros((4, 5, 3), dtype=np.float32)
    for rr, (yv, rv) in enumerate([(-0.14, 0.02), (-0.05, 0.09), (0.06, 0.075), (0.15, 0.012)]):
        for cc in range(5):
            th = 2.0 * math.pi * (cc / 5.0) + rr * 0.25
            sh_rings[rr, cc] = [math.cos(th) * rv, yv, math.sin(th) * rv * 0.72]
    v_sh, f_sh, n_sh, uv_sh = loft_rings_mesh(sh_rings, closed_ring=True, cap_ends=True)

    write_glb(os.path.join(OUT_DIR, "klondike_river_and_modern_wolf.glb"), [
        make_node("ModernGrayWolfSDF", vw, fw, nw, uvw, "TimberWolfPelageMat", [0.58, 0.56, 0.53, 1.0], metallic=0.04, roughness=0.76, ground_y=0.0, ao_strength=0.44),
        make_node("YukonMountainRange", vm, fm, nm, uvm, "GlaciatedMountainMat", [0.68, 0.77, 0.85, 1.0], metallic=0.06, roughness=0.58, ao_strength=0.38),
        make_node("BraidedGravelAndDriftwood", v_gr, f_gr, n_gr, uv_gr, "WetRiverGravelMat", [0.30, 0.29, 0.27, 1.0], metallic=0.08, roughness=0.54, ao_strength=0.40),
        make_node("LeftBeringianSpur", v_sp_l, f_sp_l, n_sp_l, uv_sp_l, "BeringianGlacierSpurMat", [0.54, 0.74, 0.86, 1.0], metallic=0.08, roughness=0.22, ao_strength=0.38),
        make_node("RightModernWolfRidge", v_sp_r, f_sp_r, n_sp_r, uv_sp_r, "EnduringGraniteIceMat", [0.36, 0.42, 0.48, 1.0], metallic=0.10, roughness=0.52, ao_strength=0.42),
        make_node("BlueIceShard", v_sh, f_sh, n_sh, uv_sh, "CrystallineIceShardMat", [0.68, 0.85, 0.95, 1.0], metallic=0.10, roughness=0.14, ao_strength=0.26),
    ])


if __name__ == "__main__":
    print("=== COMPILING V8.0 AUTONOMOUS .GLB ASSETS FOR ZHUR (57,000-YEAR-OLD WOLF PUP) ===")
    build_zhur_mummified_pup()
    build_zhur_muzzle_macro()
    build_klondike_hydraulic_monitor()
    build_permafrost_cliff_and_den()
    build_living_wolf_pup()
    build_keratin_hair_isotope_rig()
    build_chinook_salmon_and_bison_foil()
    build_klondike_river_and_modern_wolf()
    print("=== ALL 8 BINARY .GLB 3D ASSETS COMPILED SUCCESSFULLY ===")
