#!/usr/bin/env python3
"""
ABYSSAL APEX V15 — Pure-Python NumPy/SDF Extinct-Creature, Submersible & Reef `.glb` Compiler
============================================================================================
Zero Blender. Zero downloaded meshes. Every extinct animal, bone blade, eye stalk,
thruster duct, hydrothermal chimney and PBR texture is generated analytically in Python.
Custom glTF extensions used by `abyssal_world.js`:
  - `_SWIM` VEC4 per-vertex attribute = (u_along_body [0=snout..1=tail], flap_weight,
    curl_weight, side [-1 port .. +1 starboard]) driving GPU metachronal lobe waves,
    axial fish undulation, pectoral fin flex and eye-stalk sway in GLSL.
  - Articulated pivot nodes (`translation`) for Dunkleosteus four-bar cranial elevation
    (`Head_Pivot` -> nuchal joint) and lower jaw shear (`Jaw_Pivot` -> jaw hinge), plus
    Opabinia's grasping proboscis (`Proboscis_Pivot`).
"""
from __future__ import annotations

import json
import math
import os
import struct
import sys

sys.path.insert(0, "/tmp/py")
KAIROS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "../kairos-singularity-v15"))
sys.path.insert(0, KAIROS_DIR)

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

from build_glb_assets_kairos import (
    smin, smax, sd_ellipsoid, sd_round_box, sd_capsule, sd_torus_y,
    extract_sdf, loft_rings, tube_along, make_superellipse_bevel_box,
    combine, transform_mesh, compute_vertex_normals, triplanar_uvs,
    bake_cavity_ao, fbm2,
)

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "assets_glb")
os.makedirs(OUT_DIR, exist_ok=True)


# =============================================================================
# Extended Mesh Helpers (swim weights + pivot nodes + emissive glTF)
# =============================================================================
def empty_swim(v: np.ndarray) -> np.ndarray:
    return np.zeros((len(v), 4), dtype=np.float32)


def attach_swim(mesh, swim_fn):
    v, f, n, uv = mesh
    return {"mesh": mesh, "swim": swim_fn(v).astype(np.float32)}


def static_part(mesh):
    return {"mesh": mesh, "swim": empty_swim(mesh[0])}


def combine_swim(parts):
    off = 0
    v_l, f_l, n_l, uv_l, s_l = [], [], [], [], []
    for p in parts:
        v, f, n, uv = p["mesh"]
        v_l.append(v)
        f_l.append((f + off).astype(np.uint32))
        n_l.append(n)
        uv_l.append(uv)
        s_l.append(p["swim"])
        off += len(v)
    return (
        {"mesh": (np.vstack(v_l), np.vstack(f_l), np.vstack(n_l), np.vstack(uv_l)),
         "swim": np.vstack(s_l).astype(np.float32)}
    )


def ellipsoid_mesh(center, radii, rows=18, cols=28):
    rings = np.zeros((rows, cols, 3), dtype=np.float32)
    for r in range(rows):
        phi = -0.5 * math.pi + math.pi * (r / (rows - 1))
        cy, sy = max(1e-5, math.cos(phi)), math.sin(phi)
        for c in range(cols):
            th = 2.0 * math.pi * (c / cols)
            rings[r, c] = [
                center[0] + radii[0] * cy * math.cos(th),
                center[1] + radii[1] * sy,
                center[2] + radii[2] * cy * math.sin(th),
            ]
    return loft_rings(rings)


def torus_x_mesh(center, R, r, rows=24, cols=10, scale_y=1.0):
    """Torus whose hole axis is +X (thruster ducts, sclerotic eye rings, oral cone)."""
    rings = np.zeros((rows, cols, 3), dtype=np.float32)
    for i in range(rows):
        th = 2.0 * math.pi * (i / rows)
        ct, st = math.cos(th), math.sin(th)
        for j in range(cols):
            ph = 2.0 * math.pi * (j / cols)
            rr = R + r * math.cos(ph)
            rings[i, j] = [center[0] + r * math.sin(ph), center[1] + rr * ct * scale_y, center[2] + rr * st]
    return loft_rings(rings)


def blade_strip_mesh(x0, x1, z_side, y_top, depth_fn, z_fn, thick=0.11, steps=18):
    """Razor-edged dermal bone blade along +X: triangular cross-section tapering to a sharp ventral edge."""
    # 6 vertices per station: top-inner, top-outer, mid-inner, mid-outer, edge pair (sharp!)
    verts, faces = [], []
    for i in range(steps):
        u = i / (steps - 1)
        x = x0 + (x1 - x0) * u
        yt = y_top(u)
        d = max(0.02, depth_fn(u))
        zc = z_side * z_fn(u)
        w = thick * (0.65 + 0.35 * math.sin(math.pi * min(1.0, u * 1.15 + 0.08)))
        # cross-section: flat dorsal root -> convex outer face -> razor ventral edge
        verts.extend([
            [x, yt, zc - w * 0.5],
            [x, yt, zc + w * 0.5],
            [x, yt - d * 0.55, zc - w * 0.22],
            [x, yt - d * 0.55, zc + w * 0.62],
            [x, yt - d, zc + w * 0.10],
        ])
    for i in range(steps - 1):
        a = i * 5
        b = (i + 1) * 5
        # 4 quads around the blade cross-section
        for k, (p, q) in enumerate([(0, 1), (1, 3), (3, 4), (4, 2), (2, 0)]):
            faces.extend([[a + p, b + p, a + q], [a + q, b + p, b + q]])
    # cap ends
    faces.extend([[0, 1, 4], [1, 3, 4], [0, 4, 2]])
    e = (steps - 1) * 5
    faces.extend([[e + 0, e + 4, e + 1], [e + 1, e + 4, e + 3], [e + 0, e + 2, e + 4]])
    v = np.array(verts, dtype=np.float32)
    f = np.array(faces, dtype=np.uint32)
    # Orient normals outward from blade centreline
    n = compute_vertex_normals(v, f)
    c = np.array([(x0 + x1) * 0.5, y_top(0.5) - depth_fn(0.5) * 0.4, z_side * z_fn(0.5)])
    if np.mean(np.sum((v - c) * n, axis=1)) < 0:
        f = f[:, [0, 2, 1]]
        n = compute_vertex_normals(v, f)
    uv = triplanar_uvs(v, n, scale=1.4)
    return v, f, n, uv


def fin_membrane_mesh(root_pts, tip_pts, camber=0.08, cols=9):
    """Double-cambered aquatic fin membrane between root & tip polylines (Nx3)."""
    rows = len(root_pts)
    rings = np.zeros((rows, cols * 2, 3), dtype=np.float32)
    for r in range(rows):
        p0, p1 = np.array(root_pts[r]), np.array(tip_pts[r])
        span = np.linalg.norm(p1 - p0)
        tang = (p1 - p0) / max(1e-6, span)
        # thickness axis roughly Y for lateral flaps, Z for vertical fins (pick smallest component)
        axes = np.eye(3)
        thick_ax = axes[np.argmin(np.abs(tang @ axes.T))]
        for j in range(cols):
            s = j / (cols - 1)
            base = p0 * (1 - s) + p1 * s
            th = 0.018 + 0.022 * math.sin(math.pi * s) * (1.0 - 0.55 * r / max(1, rows - 1))
            bulge = math.sin(math.pi * s) * camber * min(1.0, span)
            rings[r, j] = base + thick_ax * (bulge + th)
            rings[r, cols + (cols - 1 - j)] = base + thick_ax * (bulge - th) * 0.35
    return loft_rings(rings, closed_ring=True, cap_ends=True)


def make_node(name, part, mat_name, color, metallic=0.1, roughness=0.6,
              pivot=(0.0, 0.0, 0.0), ao=0.38, emissive=None, ground_y=None):
    mesh = part["mesh"] if isinstance(part, dict) else part
    swim = part["swim"] if isinstance(part, dict) else empty_swim(mesh[0])
    v, f, n, uv = mesh
    px = np.array(pivot, dtype=np.float32)
    # Store vertices relative to pivot; glTF node.translation restores world placement!
    v_rel = (v - px).astype(np.float32)
    mat = {"name": mat_name, "baseColor": list(color), "metallic": float(metallic), "roughness": float(roughness)}
    if emissive is not None:
        mat["emissive"] = list(emissive)
    return {
        "name": name, "verts": v_rel, "faces": f.astype(np.uint32),
        "normals": n.astype(np.float32), "uvs": uv.astype(np.float32),
        "swim": swim.astype(np.float32),
        "ao_colors": bake_cavity_ao(v_rel, n, ground_y=ground_y, strength=ao),
        "pivot": [float(x) for x in pivot],
        "material": mat,
    }


def write_glb(filepath: str, nodes_spec: list) -> int:
    bin_chunks = bytearray()
    buffer_views, accessors, materials, meshes, nodes = [], [], [], [], []
    total_v = 0

    def append_bytes(raw: bytes, target: int = 34962) -> int:
        while len(bin_chunks) % 4:
            bin_chunks.append(0)
        offset = len(bin_chunks)
        bin_chunks.extend(raw)
        while len(bin_chunks) % 4:
            bin_chunks.append(0)
        buffer_views.append({"buffer": 0, "byteOffset": offset, "byteLength": len(raw), "target": target})
        return len(buffer_views) - 1

    def add_accessor(arr: np.ndarray, typ: str, minmax=False) -> int:
        bv = append_bytes(np.ascontiguousarray(arr, dtype=np.float32).tobytes())
        acc = {"bufferView": bv, "componentType": 5126, "count": len(arr), "type": typ}
        if minmax:
            acc["min"] = arr.min(axis=0).tolist()
            acc["max"] = arr.max(axis=0).tolist()
        accessors.append(acc)
        return len(accessors) - 1

    mat_cache = {}
    for ns in nodes_spec:
        v, nrm, uv = ns["verts"], ns["normals"], ns["uvs"]
        col, swm = ns["ao_colors"], ns["swim"]
        idx = np.ascontiguousarray(ns["faces"].reshape(-1), dtype=np.uint32)
        total_v += len(v)
        a_pos = add_accessor(v, "VEC3", minmax=True)
        a_nrm = add_accessor(nrm, "VEC3")
        a_uv = add_accessor(uv, "VEC2")
        a_col = add_accessor(col, "VEC3")
        a_swm = add_accessor(swm, "VEC4")
        bv_idx = append_bytes(idx.tobytes(), target=34963)
        accessors.append({"bufferView": bv_idx, "componentType": 5125, "count": len(idx), "type": "SCALAR"})
        a_idx = len(accessors) - 1

        m = ns["material"]
        mkey = m["name"]
        if mkey not in mat_cache:
            md = {
                "name": mkey, "doubleSided": False,
                "pbrMetallicRoughness": {
                    "baseColorFactor": m["baseColor"],
                    "metallicFactor": m["metallic"],
                    "roughnessFactor": m["roughness"],
                },
            }
            if "emissive" in m:
                md["emissiveFactor"] = m["emissive"][:3]
            mat_cache[mkey] = len(materials)
            materials.append(md)
        meshes.append({
            "name": ns["name"] + "_Mesh",
            "primitives": [{
                "attributes": {
                    "POSITION": a_pos, "NORMAL": a_nrm, "TEXCOORD_0": a_uv,
                    "COLOR_0": a_col, "_SWIM": a_swm,
                },
                "indices": a_idx, "material": mat_cache[mkey], "mode": 4,
            }],
        })
        nd = {"name": ns["name"], "mesh": len(meshes) - 1}
        if any(abs(x) > 1e-7 for x in ns.get("pivot", (0, 0, 0))):
            nd["translation"] = ns["pivot"]
        nodes.append(nd)

    gltf = {
        "asset": {"version": "2.0", "generator": "Top1-Abyssal-Apex-V15-Pure-Python-SDF-Compiler"},
        "scene": 0, "scenes": [{"name": "RootScene", "nodes": list(range(len(nodes)))}],
        "nodes": nodes, "meshes": meshes, "materials": materials,
        "accessors": accessors, "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(bin_chunks)}],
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
# 1. DUNKLEOSTEUS TERRELLI — 8.8 m armored arthrodire placoderm (+X snout)
#    Four-bar cranial linkage: Head_Pivot [1.60, 0.48, 0] + Jaw_Pivot [1.85, 0.02, 0]
# =============================================================================
HEAD_PIVOT = (1.60, 0.48, 0.0)
JAW_PIVOT = (1.85, 0.02, 0.0)


def build_dunkleosteus():
    # --- Upper armored skull (dermal plates with carved sutures, orbits & sensory canals)
    def skull_sdf(X, Y, Z):
        az = np.abs(Z)
        # Main cranial shield + blunt armored rostrum
        d = sd_ellipsoid(X, Y, Z, (2.55, 0.56, 0.0), (1.28, 0.80, 1.04))
        d = smin(d, sd_ellipsoid(X, Y, Z, (3.55, 0.36, 0.0), (0.92, 0.52, 0.80)), k=0.30)
        # Nuchal & paranuchal plates flaring back into posterolateral spines
        d = smin(d, sd_round_box(X, Y, Z, (1.82, 0.56, 0.0), (0.42, 0.56, 0.98), r=0.22), k=0.28)
        for s in (-1.0, 1.0):
            sp = sd_capsule(X, Y, Z, (1.95, 0.55, s * 0.85), (1.15, 0.52, s * 1.42), 0.26, 0.03)
            d = smin(d, sp, k=0.16)
            # Suborbital cheek plate descending toward jaw joint
            cheek = sd_capsule(X, Y, Z, (3.15, 0.35, s * 0.80), (2.00, 0.10, s * 0.88), 0.32, 0.36)
            d = smin(d, cheek, k=0.22)
        # Open the gape: cut away ventral front of skull above the palatal roof
        roof = 0.02 + 0.10 * np.clip((X - 2.0) / 2.3, 0.0, 1.0) - 0.18 * np.clip(1.0 - az / 0.85, 0.0, 1.0) * np.clip((X - 2.4) / 1.8, 0.0, 1.0)
        mouth_cut = smax(-(Y - roof), X - 4.35, k=0.05)
        # Only remove below roof for X > 1.95, keeping posterior braincase solid
        front_mask = np.clip((X - 1.85) / 0.25, 0.0, 1.0)
        d = smax(d, -(Y - roof) - (1.0 - front_mask) * 3.0, k=0.08)
        # Orbital sockets (left/right) + sclerotic ring ledge
        for s in (-1.0, 1.0):
            orb = sd_ellipsoid(X, Y, Z, (3.02, 0.62, s * 0.86), (0.36, 0.34, 0.30))
            d = smax(d, -orb, k=0.06)
            # Supraorbital brow ridge (gives that murderous placoderm scowl!)
            brow = sd_capsule(X, Y, Z, (2.70, 0.88, s * 0.92), (3.40, 0.78, s * 0.72), 0.14, 0.12)
            d = smin(d, brow, k=0.10)
            nostril = sd_ellipsoid(X, Y, Z, (3.95, 0.50, s * 0.42), (0.16, 0.10, 0.14))
            d = smax(d, -nostril, k=0.04)
        # Carved interlocking plate sutures (median nuchal, rostral rim, cheek suture)
        med_sut = sd_round_box(X, Y, Z, (1.95, 1.15, 0.0), (0.035, 0.45, 1.25), r=0.015)
        d = smax(d, -med_sut, k=0.025)
        ros_sut = sd_capsule(X, Y, Z, (3.28, 1.10, -0.95), (3.28, 1.10, 0.95), 0.035)
        ros_sut = np.maximum(ros_sut, np.abs(Y - (0.98 - 0.32 * az ** 1.6)) - 0.24)
        d = smax(d, -ros_sut, k=0.025)
        for s in (-1.0, 1.0):
            cheek_sut = sd_capsule(X, Y, Z, (2.35, 0.95, s * 0.98), (2.55, 0.08, s * 0.90), 0.030)
            d = smax(d, -cheek_sut, k=0.02)
        # Smooth polished dermal bone + carved supraorbital/infraorbital lateral-line sensory canals
        # (Real Dunkleosteus armor is smooth bone with deep sensory grooves, NOT bumpy rock!)
        for s in (-1.0, 1.0):
            canal = sd_capsule(X, Y, Z, (2.55, 0.92, s * 0.78), (3.75, 0.62, s * 0.56), 0.030)
            d = smax(d, -canal, k=0.025)
            jug_canal = sd_capsule(X, Y, Z, (1.80, 0.35, s * 0.96), (2.85, 0.22, s * 0.86), 0.028)
            d = smax(d, -jug_canal, k=0.02)
        return d + mouth_cut * 0.0

    skull = extract_sdf((0.95, -0.25, -1.55), (4.55, 1.48, 1.55), (96, 48, 76), skull_sdf, smooth_iters=3, uv_scale=0.7)

    # Dark crimson palatal roof membrane lining the upper mouth (smooth 9-row curve, kills see-through sky)
    palate_root, palate_tip = [], []
    for i in range(9):
        q = i / 8.0
        px = 1.95 + 2.10 * q
        py = 0.03 + 0.09 * math.sin(q * math.pi * 0.6)
        pz = 0.78 - 0.56 * (q ** 1.3)
        palate_root.append([px, py, -pz])
        palate_tip.append([px, py, pz])
    palate = fin_membrane_mesh(palate_root, palate_tip, camber=-0.04, cols=15)

    # Upper supragnathal self-sharpening bone blades (paired anterior fangs + posterior shear strips)
    upper_blades = []
    for s in (-1.0, 1.0):
        # Posterior shearing blade strip
        upper_blades.append(static_part(blade_strip_mesh(
            2.05, 3.38, s,
            y_top=lambda u: 0.16 + 0.02 * u,
            depth_fn=lambda u: 0.18 + 0.16 * math.sin(math.pi * u),
            z_fn=lambda u: 0.66 - 0.10 * u,
            thick=0.13,
        )))
        # Iconic anterior fang-like supragnathal tusk
        fang = extract_sdf(
            (3.35, -0.45, s * 0.52 - 0.24), (4.22, 0.24, s * 0.52 + 0.24), (24, 22, 16),
            lambda X, Y, Z, ss=s: smin(
                sd_capsule(X, Y, Z, (4.02, 0.12, ss * 0.42), (3.98, -0.34, ss * 0.36), 0.16, 0.02),
                sd_capsule(X, Y, Z, (3.62, 0.10, ss * 0.56), (3.55, -0.16, ss * 0.52), 0.12, 0.02),
                k=0.08,
            ),
            smooth_iters=1, uv_scale=1.5,
        )
        upper_blades.append(static_part(fang))

    # Sclerotic ring + amber eye globes recessed into orbital sockets
    eyes_sclera, eyes_iris = [], []
    for s in (-1.0, 1.0):
        globe = ellipsoid_mesh((3.02, 0.62, s * 0.80), (0.25, 0.25, 0.22), rows=14, cols=20)
        eyes_sclera.append(static_part(globe))
        iris = ellipsoid_mesh((3.10, 0.63, s * 0.97), (0.14, 0.14, 0.06), rows=12, cols=18)
        if s < 0:
            iris = transform_mesh(iris, rot_axis=(0, 1, 0), rot_deg=0.0)
        eyes_iris.append(static_part(iris))
        ring = torus_x_mesh((3.02, 0.62, s * 0.85), 0.28, 0.045, rows=20, cols=8)
        ring = transform_mesh(ring, rot_axis=(0, 1, 0), rot_deg=90.0 * s)
        # Place ring in YX plane facing ±Z: torus_x has hole along X -> rotate 90° about Y maps X->Z
        ring = transform_mesh(torus_x_mesh((0, 0, 0), 0.28, 0.05, rows=20, cols=8), translate=(3.02, 0.62, s * 0.86), rot_axis=(0, 1, 0), rot_deg=90.0)

    # --- Lower jaw (Meckelian U-trough + inferognathal blades + throat membrane)
    jaw_parts = []
    for s in (-1.0, 1.0):
        pts = np.array([
            [1.85, 0.02, s * 0.84],
            [2.35, -0.10, s * 0.78],
            [3.00, -0.18, s * 0.64],
            [3.62, -0.20, s * 0.42],
            [3.92, -0.16, s * 0.14],
        ])
        rad = np.array([0.20, 0.18, 0.15, 0.13, 0.11])
        jaw_parts.append(static_part(tube_along(pts, rad, cols=12)))
    chin = make_superellipse_bevel_box(0.30, 0.22, 0.42, bevel=0.08, center=(3.92, -0.16, 0.0), rows=8, cols=16, power=0.6)
    jaw_parts.append(static_part(chin))

    lower_blades = []
    for s in (-1.0, 1.0):
        # Inferognathal posterior blade sits slightly OUTBOARD of upper blade -> true guillotine shear!
        lb = blade_strip_mesh(
            2.08, 3.30, s,
            y_top=lambda u: -0.06 - 0.05 * u,
            depth_fn=lambda u: -(0.20 + 0.18 * math.sin(math.pi * u)),  # negative depth = cutting edge UP!
            z_fn=lambda u: 0.74 - 0.10 * u,
            thick=0.14,
        )
        lower_blades.append(static_part(lb))
        fang = extract_sdf(
            (3.30, -0.25, s * 0.50 - 0.22), (4.15, 0.32, s * 0.50 + 0.22), (22, 20, 16),
            lambda X, Y, Z, ss=s: sd_capsule(X, Y, Z, (3.84, -0.14, ss * 0.46), (3.80, 0.24, ss * 0.40), 0.15, 0.02),
            smooth_iters=1, uv_scale=1.5,
        )
        lower_blades.append(static_part(fang))

    # Outer mandibular dermal plates cladding each lower-jaw ramus (hides thin-bar look)
    for s in (-1.0, 1.0):
        mp_root = [[1.95, 0.10, s * 0.88], [2.60, -0.04, s * 0.78], [3.25, -0.12, s * 0.58]]
        mp_tip = [[1.95, -0.28, s * 0.86], [2.60, -0.34, s * 0.76], [3.25, -0.30, s * 0.56]]
        jaw_parts.append(static_part(fin_membrane_mesh(mp_root, mp_tip, camber=0.08 * s, cols=7)))
    jaw_bone = combine_swim(jaw_parts)

    # Smooth gular/throat floor tucked INSIDE/BEHIND the rami (9 rows, gentle curve, zero faceting)
    throat_root, throat_tip = [], []
    for i in range(9):
        q = i / 8.0
        tx = 2.00 + 1.40 * q
        ty = -0.05 - 0.09 * q
        tz = 0.66 - 0.38 * (q ** 1.2)
        throat_root.append([tx, ty, -tz])
        throat_tip.append([tx, ty, tz])
    throat = fin_membrane_mesh(throat_root, throat_tip, camber=0.05, cols=15)

    # --- Posterior muscular trunk + fins (GPU lateral undulation via _SWIM)
    xs = np.linspace(1.85, -3.45, 44)
    cols = 28
    rings = np.zeros((len(xs), cols, 3), dtype=np.float32)
    for i, x in enumerate(xs):
        u = i / (len(xs) - 1)  # 0 at shoulder -> 1 at caudal peduncle
        ry = 0.84 * (1.0 - u) ** 0.72 + 0.16
        rz = 0.92 * (1.0 - u) ** 0.85 + 0.13
        # Hide front cap inside armored skull; slight ventral belly curve
        yc = 0.34 - 0.10 * math.sin(math.pi * u * 0.85) + 0.12 * u * u
        for c in range(cols):
            th = 2.0 * math.pi * (c / cols)
            ct, st = math.cos(th), math.sin(th)
            # Dorsal keel sharper than belly (power < 1 on top)
            sy = st if st < 0 else math.copysign(abs(st) ** 0.78, st)
            rings[i, c] = [x, yc + ry * sy, rz * ct]

    def body_swim(v):
        u = np.clip((1.85 - v[:, 0]) / 5.3, 0.0, 1.0)
        bend = (u ** 1.55) * 0.85
        return np.column_stack([u, np.zeros_like(u), bend, np.sign(v[:, 2])])

    body_parts = [attach_swim(loft_rings(rings), body_swim)]
    # Flexible nuchal gill-fold collar bridging armored skull & muscular trunk (no floating head gap)
    collar = ellipsoid_mesh((1.55, 0.34, 0.0), (0.58, 0.79, 0.86), rows=14, cols=24)
    body_parts.append(attach_swim(collar, lambda v: np.zeros((len(v), 4), dtype=np.float32)))
    # Swept falcate dorsal fin: convex leading edge rising to raked apex, concave trailing edge
    dorsal_root, dorsal_tip = [], []
    for i in range(9):
        t = i / 8.0
        xr = -0.20 - 1.85 * t
        yr = 1.10 - 0.40 * (t ** 0.9)
        span = 0.95 * math.sin(math.pi * (0.12 + 0.72 * (1.0 - t ** 1.6))) * (1.0 - 0.35 * t) if t < 0.98 else 0.02
        # rake tip backward (-X) proportional to height
        xt = xr - 0.55 * span - 0.15 * t
        dorsal_root.append([xr, yr, 0.0])
        dorsal_tip.append([xt, yr + span, 0.0])
    body_parts.append(attach_swim(fin_membrane_mesh(dorsal_root, dorsal_tip, camber=0.05), body_swim))
    # Paired swept falcate pectoral fins (smooth curved leading margin, raked tip)
    for s in (-1.0, 1.0):
        pr, pt = [], []
        for i in range(8):
            t = i / 7.0
            xr = 1.25 - 1.15 * t
            yr = 0.02 - 0.10 * t
            zr = s * (0.80 + 0.06 * math.sin(math.pi * t))
            span = 1.25 * math.sin(math.pi * (0.10 + 0.75 * (1.0 - t ** 1.5))) + 0.02
            pr.append([xr, yr, zr])
            pt.append([xr - 0.65 * span, yr - 0.16 * span, zr + s * span])
        def pec_swim(v, ss=s):
            u = np.clip((1.3 - v[:, 0]) / 2.1, 0.0, 1.0)
            flap = np.clip((np.abs(v[:, 2]) - 0.82) / 1.2, 0.0, 1.0)
            return np.column_stack([u, flap, np.zeros_like(u), np.full_like(u, ss)])
        body_parts.append(attach_swim(fin_membrane_mesh(pr, pt, camber=0.07), pec_swim))
    # Crescent heterocercal caudal fin: long scythe upper lobe, deep trailing notch, shorter lower lobe
    tail_root, tail_tip = [], []
    for i in range(13):
        t = i / 12.0
        # t=0 top peduncle -> t=0.5 trailing notch -> t=1 bottom peduncle
        yr = 0.48 - 0.42 * t
        xr = -3.30 - 0.15 * math.sin(math.pi * t)
        if t <= 0.5:
            q = t / 0.5
            span = 1.55 * math.sin(q * math.pi * 0.5) * (1.0 - 0.55 * (q ** 3))
            yt = yr + 1.25 * (q ** 0.85)
        else:
            q = (t - 0.5) / 0.5
            span = 0.70 * (1.0 - q ** 0.8) + 0.62 * math.sin(q * math.pi) * 0.5
            yt = yr - 0.80 * (q ** 1.1)
        if 0.44 < t < 0.56:
            span *= 0.45  # caudal fork notch
        tail_root.append([xr, yr, 0.0])
        tail_tip.append([xr - span, yt, 0.0])
    body_parts.append(attach_swim(fin_membrane_mesh(tail_root, tail_tip, camber=0.05), body_swim))
    body_combined = combine_swim(body_parts)

    # Recessed tail fin-ray struts kept strictly INSIDE membrane (80% span, following camber)
    ray_parts = []
    for k in (1, 3, 9, 11):
        a = np.array(tail_root[k])
        b = np.array(tail_tip[k])
        pts = np.linspace(a, a + (b - a) * 0.78, 6)
        ray_parts.append(attach_swim(tube_along(pts, np.linspace(0.022, 0.008, 6), cols=6), body_swim))

    specs = [
        make_node("Head_Upper", static_part(skull), "dunk_armor", (0.36, 0.34, 0.30, 1.0), metallic=0.22, roughness=0.46, pivot=HEAD_PIVOT, ao=0.50),
        make_node("Upper_Blades", combine_swim(upper_blades), "dunk_bone_blade", (0.84, 0.79, 0.68, 1.0), metallic=0.12, roughness=0.24, pivot=HEAD_PIVOT, ao=0.25),
        make_node("Eye_Sclera", combine_swim(eyes_sclera), "dunk_eye_dark", (0.05, 0.045, 0.04, 1.0), metallic=0.35, roughness=0.12, pivot=HEAD_PIVOT, ao=0.15),
        make_node("Eye_Iris", combine_swim(eyes_iris), "dunk_eye_amber", (0.55, 0.26, 0.06, 1.0), metallic=0.25, roughness=0.18, pivot=HEAD_PIVOT, ao=0.10, emissive=(0.85, 0.36, 0.06)),
        make_node("Sclerotic_Rings", combine_swim([static_part(transform_mesh(torus_x_mesh((0, 0, 0), 0.29, 0.045, rows=18, cols=8), translate=(3.02, 0.62, s * 0.86), rot_axis=(0, 1, 0), rot_deg=90.0)) for s in (-1.0, 1.0)]), "dunk_armor", (0.42, 0.39, 0.34, 1.0), metallic=0.22, roughness=0.40, pivot=HEAD_PIVOT, ao=0.25),
        make_node("Jaw_Lower", jaw_bone, "dunk_armor", (0.34, 0.31, 0.27, 1.0), metallic=0.20, roughness=0.48, pivot=JAW_PIVOT, ao=0.45),
        make_node("Lower_Blades", combine_swim(lower_blades), "dunk_bone_blade", (0.88, 0.83, 0.72, 1.0), metallic=0.12, roughness=0.22, pivot=JAW_PIVOT, ao=0.22),
        make_node("Head_Palate", static_part(palate), "dunk_throat", (0.14, 0.04, 0.05, 1.0), metallic=0.0, roughness=0.48, pivot=HEAD_PIVOT, ao=0.40),
        make_node("Jaw_Throat", static_part(throat), "dunk_throat", (0.14, 0.04, 0.05, 1.0), metallic=0.0, roughness=0.48, pivot=JAW_PIVOT, ao=0.40),
        make_node("Body_Trunk", body_combined, "dunk_skin", (0.16, 0.22, 0.26, 1.0), metallic=0.08, roughness=0.34, ao=0.38),
        make_node("Fin_Rays", combine_swim(ray_parts), "dunk_fin_ray", (0.28, 0.33, 0.34, 1.0), metallic=0.10, roughness=0.38, ao=0.20),
    ]
    return specs


# =============================================================================
# 2. ANOMALOCARIS CANADENSIS — 1.35 m Cambrian apex (+X snout)
#    13 somites + 13 lobe pairs (metachronal GPU wave), 14-podomere spiny appendages,
#    stalked compound eyes & 32-plate pineapple-ring oral cone.
# =============================================================================
def build_anomalocaris():
    # Segmented trunk: 13 overlapping tergite arches from x=+0.30 to x=-0.82
    tergites = []
    for i in range(13):
        u = i / 12.0
        xc = 0.28 - u * 1.08
        w = 0.16 * (1.0 - 0.55 * u) + 0.03
        h = 0.10 * (1.0 - 0.45 * u) + 0.02
        seg = make_superellipse_bevel_box(0.105, h * 2.0, w * 2.0, bevel=0.025, center=(xc, 0.0, 0.0), rows=8, cols=18, power=0.45)
        tergites.append(static_part(seg))
    # Bilobed dorsal head carapace
    for s in (-1.0, 1.0):
        shield = ellipsoid_mesh((0.42, 0.05, s * 0.11), (0.20, 0.055, 0.15), rows=10, cols=18)
        tergites.append(static_part(shield))
    carapace = combine_swim(tergites)

    # 13 pairs of lateral swimming lobes + ventral setal gill blades
    lobe_parts = []
    for i in range(13):
        u = i / 12.0
        xc = 0.28 - u * 1.08
        attach_z = 0.13 * (1.0 - 0.50 * u) + 0.03
        span = 0.22 * math.sin(math.pi * (0.18 + 0.72 * (1.0 - u * 0.75))) + 0.05
        for s in (-1.0, 1.0):
            root = [[xc + 0.045, -0.01, s * attach_z], [xc - 0.045, -0.01, s * attach_z]]
            tip = [[xc - 0.06, -0.02, s * (attach_z + span)], [xc - 0.17, -0.03, s * (attach_z + span * 0.85)]]
            def lobe_swim(v, uu=u, ss=s, az=attach_z):
                tip_w = np.clip((np.abs(v[:, 2]) - az) / 0.22, 0.0, 1.0)
                return np.column_stack([np.full(len(v), uu), tip_w, np.zeros(len(v)), np.full(len(v), ss)])
            lobe_parts.append(attach_swim(fin_membrane_mesh(root, tip, camber=0.015, cols=7), lobe_swim))
            # Gill/setal blade hanging underneath each lobe
            groot = [[xc + 0.02, -0.04, s * (attach_z + 0.03)], [xc - 0.06, -0.04, s * (attach_z + 0.03)]]
            gtip = [[xc - 0.10, -0.12, s * (attach_z + span * 0.75)], [xc - 0.20, -0.12, s * (attach_z + span * 0.65)]]
            lobe_parts.append(attach_swim(fin_membrane_mesh(groot, gtip, camber=0.01, cols=5), lobe_swim))
    # 3 pairs of tail fan blades + dorsal tail blades
    for k, s in enumerate((-1.0, 1.0)):
        for j in range(3):
            xc = -0.78 - j * 0.05
            root = [[xc + 0.03, 0.0, s * 0.03], [xc - 0.03, 0.0, s * 0.03]]
            tip = [[xc - 0.22 - 0.06 * j, 0.02 * (j - 1), s * (0.16 + 0.07 * j)], [xc - 0.30 - 0.06 * j, 0.0, s * (0.20 + 0.07 * j)]]
            def tail_swim(v, ss=s, jj=j):
                return np.column_stack([np.full(len(v), 1.0 + 0.1 * jj), np.ones(len(v)), np.full(len(v), 0.25), np.full(len(v), ss)])
            lobe_parts.append(attach_swim(fin_membrane_mesh(root, tip, camber=0.015, cols=7), tail_swim))
    lobes = combine_swim(lobe_parts)

    # Stalked compound eyes
    stalk_parts, eye_parts = [], []
    for s in (-1.0, 1.0):
        pts = np.array([[0.42, 0.08, s * 0.10], [0.46, 0.16, s * 0.18], [0.50, 0.22, s * 0.26]])
        stalk_parts.append(static_part(tube_along(pts, np.array([0.032, 0.028, 0.025]), cols=10)))
        # Build at ORIGIN first, rotate around its own centre, THEN translate onto stalk tip!
        eye = ellipsoid_mesh((0.0, 0.0, 0.0), (0.090, 0.058, 0.058), rows=12, cols=18)
        eye = transform_mesh(eye, rot_axis=(0, 1, 0), rot_deg=-s * 28.0)
        eye = transform_mesh(eye, translate=(0.50, 0.22, s * 0.26))
        eye_parts.append(static_part(eye))

    # Paired 14-podomere spiny frontal appendages
    app_parts = []
    for s in (-1.0, 1.0):
        pod_pts = []
        for k in range(15):
            t = k / 14.0
            # Strongly arched raptorial curl: rises forward then hooks inward & down like a mantis claw
            x = 0.48 + 0.52 * math.sin(t * math.pi * 0.78)
            z = s * (0.14 * (1.0 - t) - 0.01 * t + 0.04 * math.sin(t * math.pi))
            y = -0.04 + 0.10 * math.sin(t * math.pi * 0.9) - 0.16 * (t ** 2.2)
            pod_pts.append([x, y, z])
        pod_pts = np.array(pod_pts)
        for k in range(14):
            seg = tube_along(pod_pts[k:k + 2], np.array([0.036 - 0.018 * k / 14.0, 0.034 - 0.018 * k / 14.0]), cols=8)
            app_parts.append(static_part(seg))
            if 1 <= k <= 12:
                p = pod_pts[k]
                # Long paired ventral-inward grasping spines on each podomere
                for sub in (-0.5, 0.5):
                    tip = p + np.array([0.03 * sub + 0.02, -0.075, -s * (0.115 - 0.035 * k / 14.0)])
                    mid = p * 0.5 + tip * 0.5 + np.array([0.012, 0.0, 0.0])
                    spine = tube_along(np.array([p, mid, tip]), np.array([0.012, 0.007, 0.0012]), cols=6)
                    app_parts.append(static_part(spine))
    appendages = combine_swim(app_parts)

    # 32-plate pineapple-ring oral cone on underside of head (x=+0.46, y=-0.09)
    mouth_ring = [static_part(torus_x_mesh((0.46, -0.095, 0.0), 0.075, 0.022, rows=24, cols=8))]
    tooth_parts = []
    for k in range(32):
        th = 2.0 * math.pi * (k / 32.0)
        big = (k % 8 == 0)
        r0 = 0.068 if not big else 0.076
        y0, z0 = -0.095 + r0 * math.cos(th), r0 * math.sin(th)
        tip = np.array([0.50, -0.095 + 0.018 * math.cos(th), 0.018 * math.sin(th)])
        base = np.array([0.45, y0, z0])
        tooth_parts.append(static_part(tube_along(np.linspace(base, tip, 3), np.array([0.014 if big else 0.008, 0.008, 0.002]), cols=6)))

    return [
        make_node("Anom_Carapace", carapace, "anom_shell", (0.42, 0.22, 0.13, 1.0), metallic=0.15, roughness=0.32, ao=0.40),
        make_node("Anom_Lobes", lobes, "anom_lobe", (0.62, 0.34, 0.20, 1.0), metallic=0.05, roughness=0.38, ao=0.25),
        make_node("Anom_EyeStalks", combine_swim(stalk_parts), "anom_shell", (0.40, 0.22, 0.14, 1.0), metallic=0.15, roughness=0.34, ao=0.20),
        make_node("Anom_Eyes", combine_swim(eye_parts), "anom_eye", (0.06, 0.14, 0.16, 1.0), metallic=0.55, roughness=0.14, ao=0.10),
        make_node("Anom_Appendages", appendages, "anom_appendage", (0.55, 0.28, 0.15, 1.0), metallic=0.18, roughness=0.30, ao=0.30),
        make_node("Anom_OralCone", combine_swim(mouth_ring + tooth_parts), "anom_oral", (0.28, 0.16, 0.12, 1.0), metallic=0.12, roughness=0.38, ao=0.40),
    ]


# =============================================================================
# 3. OPABINIA REGALIS — 8x macro hero scale (~0.70 m long, 0.56 m width)
#    5 eye stalks + articulated clawed proboscis (Proboscis_Pivot at [0.22,-0.03,0])
# =============================================================================
PROB_PIVOT = (0.22, -0.035, 0.0)


def build_opabinia():
    body_parts = []
    for i in range(15):
        u = i / 14.0
        xc = 0.14 - u * 0.72
        w = 0.085 * (1.0 - 0.55 * u) + 0.015
        h = 0.055 * (1.0 - 0.40 * u) + 0.012
        body_parts.append(static_part(make_superellipse_bevel_box(0.058, h * 2, w * 2, bevel=0.015, center=(xc, 0.0, 0.0), rows=6, cols=14, power=0.5)))
    body_parts.append(static_part(ellipsoid_mesh((0.19, 0.01, 0.0), (0.085, 0.055, 0.075), rows=10, cols=16)))
    trunk = combine_swim(body_parts)

    lobe_parts = []
    for i in range(15):
        u = i / 14.0
        xc = 0.14 - u * 0.72
        az = 0.075 * (1.0 - 0.5 * u) + 0.012
        span = 0.11 * (1.0 - 0.45 * u) + 0.025
        for s in (-1.0, 1.0):
            root = [[xc + 0.022, -0.005, s * az], [xc - 0.022, -0.005, s * az]]
            tip = [[xc - 0.03, -0.015, s * (az + span)], [xc - 0.085, -0.02, s * (az + span * 0.85)]]
            def oswim(v, uu=u, ss=s, a=az):
                tw = np.clip((np.abs(v[:, 2]) - a) / 0.12, 0.0, 1.0)
                return np.column_stack([np.full(len(v), uu), tw, np.zeros(len(v)), np.full(len(v), ss)])
            lobe_parts.append(attach_swim(fin_membrane_mesh(root, tip, camber=0.008, cols=6), oswim))
    # Tail fan blades
    for s in (-1.0, 1.0):
        for j in range(3):
            root = [[-0.56, 0.0, s * 0.015], [-0.60, 0.0, s * 0.015]]
            tip = [[-0.78 - 0.03 * j, 0.02 * (j - 1), s * (0.10 + 0.05 * j)], [-0.84 - 0.03 * j, 0.0, s * (0.13 + 0.05 * j)]]
            lobe_parts.append(attach_swim(fin_membrane_mesh(root, tip, camber=0.008, cols=6), lambda v, ss=s: np.column_stack([np.ones(len(v)), np.ones(len(v)), np.full(len(v), 0.2), np.full(len(v), ss)])))

    # FIVE stalked eyes fanning across the head!
    stalks, eyeballs = [], []
    eye_angles = [-52.0, -24.0, 0.0, 24.0, 52.0]
    for k, deg in enumerate(eye_angles):
        th = math.radians(deg)
        base = np.array([0.20, 0.045, 0.03 * math.sin(th)])
        top = np.array([0.24 + 0.03 * math.cos(th), 0.16 + 0.025 * (1 - abs(k - 2) / 2.0), 0.15 * math.sin(th)])
        mid = base * 0.5 + top * 0.5 + np.array([0.015, 0.01, 0.0])
        pts = np.array([base, mid, top])
        def stalk_swim(v, kk=k):
            w = np.clip((v[:, 1] - 0.045) / 0.13, 0.0, 1.0)
            return np.column_stack([np.full(len(v), kk * 0.17), w * 0.35, np.zeros(len(v)), np.full(len(v), 1.0 if kk >= 2 else -1.0)])
        stalks.append(attach_swim(tube_along(pts, np.array([0.011, 0.009, 0.008]), cols=8), stalk_swim))
        eyeballs.append(attach_swim(ellipsoid_mesh(tuple(top), (0.026, 0.020, 0.024), rows=10, cols=14), stalk_swim))

    # Articulated proboscis curving down & forward, ending in 5-spined opposing claws
    prob_pts = np.array([
        [0.22, -0.035, 0.0],
        [0.30, -0.095, 0.0],
        [0.39, -0.135, 0.0],
        [0.48, -0.130, 0.0],
        [0.55, -0.095, 0.0],
    ])
    prob_parts = [static_part(tube_along(prob_pts, np.array([0.024, 0.021, 0.018, 0.016, 0.014]), cols=10))]
    # Annulated cuticle rings along proboscis (visible macro segmentation)
    for r_i in range(9):
        u = r_i / 8.0
        seg_f = u * (len(prob_pts) - 1)
        i0 = min(int(seg_f), len(prob_pts) - 2)
        fp = seg_f - i0
        cp = prob_pts[i0] * (1 - fp) + prob_pts[i0 + 1] * fp
        rr = float(0.024 * (1 - u) + 0.015 * u) + 0.0035
        prob_parts.append(static_part(sd_torus_mesh(rr, 0.0032, 0.0)))
        # orient ring perpendicular to proboscis tangent
        tang = prob_pts[i0 + 1] - prob_pts[i0]
        yaw_r = math.degrees(math.atan2(-tang[2], tang[0]))
        pitch_r = math.degrees(math.atan2(tang[1], math.hypot(tang[0], tang[2])))
        m_ring = prob_parts[-1]["mesh"]
        m_ring = transform_mesh(m_ring, rot_axis=(1, 0, 0), rot_deg=90.0)
        m_ring = transform_mesh(m_ring, rot_axis=(0, 0, 1), rot_deg=pitch_r)
        m_ring = transform_mesh(m_ring, rot_axis=(0, 1, 0), rot_deg=yaw_r)
        m_ring = transform_mesh(m_ring, translate=tuple(cp))
        prob_parts[-1] = static_part(m_ring)
    # Large opposing terminal grasping claws with 5 prominent inward spines each
    for s in (-1.0, 1.0):
        claw = np.array([[0.545, -0.095, s * 0.016], [0.605, -0.072, s * 0.032], [0.655, -0.050, s * 0.012]])
        prob_parts.append(static_part(tube_along(claw, np.array([0.015, 0.011, 0.003]), cols=8)))
        for k in range(5):
            t = k / 4.0
            p = claw[0] * (1 - t) * (1 - t) + claw[1] * 2 * (1 - t) * t + claw[2] * t * t
            tip = p + np.array([0.016 * (1 - 0.4 * t), 0.012, -s * (0.034 - 0.008 * t)])
            mid = p * 0.45 + tip * 0.55 + np.array([0.004, 0.003, 0.0])
            prob_parts.append(static_part(tube_along(np.array([p, mid, tip]), np.array([0.0055, 0.0032, 0.0008]), cols=6)))

    return [
        make_node("Opab_Trunk", trunk, "opab_cuticle", (0.55, 0.28, 0.24, 1.0), metallic=0.08, roughness=0.28, ao=0.38),
        make_node("Opab_Lobes", combine_swim(lobe_parts), "opab_lobe", (0.70, 0.40, 0.34, 1.0), metallic=0.04, roughness=0.34, ao=0.22),
        make_node("Opab_EyeStalks", combine_swim(stalks), "opab_cuticle", (0.55, 0.30, 0.26, 1.0), metallic=0.08, roughness=0.28, ao=0.15),
        make_node("Opab_Eyes", combine_swim(eyeballs), "opab_eye", (0.10, 0.06, 0.22, 1.0), metallic=0.55, roughness=0.10, ao=0.08),
        make_node("Opab_Proboscis", combine_swim(prob_parts), "opab_proboscis", (0.62, 0.34, 0.28, 1.0), metallic=0.10, roughness=0.26, pivot=PROB_PIVOT, ao=0.25),
    ]


# =============================================================================
# 4. TRILOBITE — 0.38 m armored seafloor detritivore (instanced in JS)
# =============================================================================
def build_trilobite():
    def tril_sdf(X, Y, Z):
        # Cephalon semicircular shield + raised glabella
        d = sd_ellipsoid(X, Y, Z, (0.11, 0.02, 0.0), (0.09, 0.045, 0.11))
        d = smin(d, sd_ellipsoid(X, Y, Z, (0.12, 0.05, 0.0), (0.065, 0.045, 0.04)), k=0.025)
        # 9 thoracic segments tapering to pygidium
        for i in range(9):
            u = i / 8.0
            xc = 0.02 - u * 0.15
            w = 0.095 * (1.0 - 0.45 * u)
            seg = sd_round_box(X, Y, Z, (xc, 0.005, 0.0), (0.011, 0.026, w), r=0.010)
            d = smin(d, seg, k=0.008)
        pyg = sd_ellipsoid(X, Y, Z, (-0.165, 0.005, 0.0), (0.055, 0.025, 0.058))
        d = smin(d, pyg, k=0.015)
        # Flatten ventral side
        d = smax(d, -(Y + 0.022), k=0.006)
        return d

    shell = extract_sdf((-0.24, -0.04, -0.14), (0.22, 0.11, 0.14), (40, 18, 32), tril_sdf, smooth_iters=1, uv_scale=2.5)
    eyes = []
    spines = []
    for s in (-1.0, 1.0):
        eyes.append(static_part(ellipsoid_mesh((0.13, 0.055, s * 0.068), (0.030, 0.026, 0.018), rows=8, cols=12)))
        spines.append(static_part(tube_along(np.array([[0.06, 0.01, s * 0.09], [-0.04, 0.0, s * 0.13], [-0.10, -0.005, s * 0.14]]), np.array([0.014, 0.008, 0.002]), cols=6)))
    return [
        make_node("Trilobite_Shell", static_part(shell), "trilobite_calcite", (0.26, 0.30, 0.28, 1.0), metallic=0.22, roughness=0.36, ao=0.45),
        make_node("Trilobite_Eyes", combine_swim(eyes), "trilobite_eye", (0.05, 0.08, 0.08, 1.0), metallic=0.55, roughness=0.14, ao=0.10),
        make_node("Trilobite_Spines", combine_swim(spines), "trilobite_calcite", (0.28, 0.31, 0.29, 1.0), metallic=0.20, roughness=0.38, ao=0.25),
    ]


# =============================================================================
# 5. KRONOS-7 CHRONO-SUBMERSIBLE — 4.2 m titanium-ceramic ROV (+X bow)
# =============================================================================
def build_kronos7():
    def hull_sdf(X, Y, Z):
        d = sd_ellipsoid(X, Y, Z, (0.10, 0.0, 0.0), (1.85, 0.74, 0.78))
        d = smin(d, sd_ellipsoid(X, Y, Z, (-1.35, 0.06, 0.0), (0.85, 0.52, 0.56)), k=0.35)
        # Acrylic bow recess cut for viewport dome
        dome_cut = sd_ellipsoid(X, Y, Z, (1.92, 0.05, 0.0), (0.62, 0.52, 0.54))
        d = smax(d, -dome_cut, k=0.06)
        # Titanium bow bumper ring around viewport
        ring = sd_torus_y(X, Y, Z, (0, 0, 0), 1.0, 1.0)  # placeholder overwritten below
        # Panel seams
        for sx in (-0.75, 0.45):
            seam = sd_torus_y(X, Y, Z, (0, 0, 0), 0.74, 0.018)
            seam = np.maximum(seam, np.abs(X - sx) - 0.02)
            d = smax(d, -seam, k=0.012)
        # Dorsal chrono-core saddle
        saddle = sd_round_box(X, Y, Z, (-0.25, 0.68, 0.0), (0.72, 0.16, 0.30), r=0.10)
        d = smin(d, saddle, k=0.12)
        # Belly sonar bay recess
        bay = sd_round_box(X, Y, Z, (-0.10, -0.74, 0.0), (0.42, 0.12, 0.30), r=0.04)
        d = smax(d, -bay, k=0.03)
        return d

    hull = extract_sdf((-2.25, -0.95, -0.95), (2.15, 1.0, 0.95), (72, 38, 38), hull_sdf, smooth_iters=2, uv_scale=0.8)
    dome = ellipsoid_mesh((1.86, 0.05, 0.0), (0.58, 0.50, 0.52), rows=18, cols=26)
    bow_ring = transform_mesh(torus_x_mesh((0, 0, 0), 0.53, 0.065, rows=28, cols=10), translate=(1.62, 0.05, 0.0), rot_axis=(0, 0, 1), rot_deg=0.0)
    # torus_x has YZ ring already -> hole along +X, perfect at bow!

    carbon_parts, glow_parts, lamp_parts = [], [], []
    # Side ducted thrusters
    for s in (-1.0, 1.0):
        c = (-0.85, -0.08, s * 1.08)
        carbon_parts.append(static_part(torus_x_mesh(c, 0.34, 0.085, rows=24, cols=10)))
        # Stator cross vanes + hub
        carbon_parts.append(static_part(make_superellipse_bevel_box(0.16, 0.64, 0.035, bevel=0.012, center=c, rows=4, cols=10)))
        carbon_parts.append(static_part(make_superellipse_bevel_box(0.16, 0.035, 0.64, bevel=0.012, center=c, rows=4, cols=10)))
        carbon_parts.append(static_part(transform_mesh(ellipsoid_mesh((0, 0, 0), (0.16, 0.075, 0.075), rows=10, cols=14), translate=c)))
        # Pylon to hull
        carbon_parts.append(static_part(tube_along(np.array([[-0.85, -0.05, s * 0.65], [-0.85, -0.08, s * 1.02]]), np.array([0.09, 0.08]), cols=10)))
        # 5 impeller blades (cyan-lit ring inside duct)
        glow_parts.append(static_part(torus_x_mesh((c[0] - 0.07, c[1], c[2]), 0.27, 0.016, rows=22, cols=6)))
        # Navigation strobe tip
        lamp_parts.append(static_part(ellipsoid_mesh((c[0] + 0.12, c[1] + 0.22, c[2] + s * 0.28), (0.045, 0.045, 0.045), rows=8, cols=10)))
        # Forward headlamp pods on bow shoulders
        lc = (1.38, 0.42, s * 0.52)
        carbon_parts.append(static_part(transform_mesh(ellipsoid_mesh((0, 0, 0), (0.20, 0.11, 0.11), rows=10, cols=14), translate=lc)))
        lamp_parts.append(static_part(transform_mesh(ellipsoid_mesh((0, 0, 0), (0.03, 0.085, 0.085), rows=8, cols=12), translate=(lc[0] + 0.185, lc[1], lc[2]))))
    # Tail stabilizer fins
    carbon_parts.append(static_part(fin_membrane_mesh([[-1.65, 0.35, 0], [-2.05, 0.28, 0]], [[-2.25, 0.95, 0], [-2.35, 0.45, 0]], camber=0.02, cols=6)))
    for s in (-1.0, 1.0):
        carbon_parts.append(static_part(fin_membrane_mesh([[-1.65, 0.05, s * 0.40], [-2.05, 0.02, s * 0.30]], [[-2.35, 0.05, s * 0.95], [-2.40, 0.0, s * 0.55]], camber=0.02, cols=6)))
    # Dorsal chrono-core 3 violet emitter rings
    for k in range(3):
        glow_parts.append(static_part(torus_x_mesh((-0.65 + k * 0.40, 0.76, 0.0), 0.22, 0.028, rows=20, cols=8)))
    # Folded starboard manipulator arm
    arm_pts = np.array([[0.65, -0.55, 0.62], [0.95, -0.78, 0.68], [1.35, -0.62, 0.55]])
    carbon_parts.append(static_part(tube_along(arm_pts, np.array([0.06, 0.05, 0.04]), cols=8)))
    console = ellipsoid_mesh((1.45, -0.05, 0.0), (0.18, 0.10, 0.26), rows=8, cols=12)

    return [
        make_node("Sub_Hull", static_part(hull), "sub_titanium", (0.58, 0.62, 0.66, 1.0), metallic=0.82, roughness=0.30, ao=0.42),
        make_node("Sub_Viewport", static_part(dome), "sub_glass", (0.04, 0.14, 0.18, 1.0), metallic=0.65, roughness=0.08, ao=0.10),
        make_node("Sub_BowRing", static_part(bow_ring), "sub_trim", (0.86, 0.58, 0.22, 1.0), metallic=0.85, roughness=0.26, ao=0.20),
        make_node("Sub_Carbon", combine_swim(carbon_parts), "sub_carbon", (0.10, 0.12, 0.14, 1.0), metallic=0.55, roughness=0.38, ao=0.35),
        make_node("Sub_RiftGlow", combine_swim(glow_parts), "sub_rift_glow", (0.20, 0.10, 0.50, 1.0), metallic=0.1, roughness=0.3, ao=0.05, emissive=(0.48, 0.36, 1.0)),
        make_node("Sub_Lamps", combine_swim(lamp_parts), "sub_headlamp", (0.80, 0.95, 1.0, 1.0), metallic=0.0, roughness=0.2, ao=0.05, emissive=(0.85, 0.96, 1.0)),
        make_node("Sub_Console", static_part(console), "sub_console", (0.05, 0.30, 0.35, 1.0), metallic=0.1, roughness=0.3, ao=0.05, emissive=(0.10, 0.65, 0.75)),
    ]


# =============================================================================
# 6. ABYSSAL PROPS — black-smoker chimneys + glass sponges + sulfide boulders
# =============================================================================
def make_chimney(seed: int, radius: float, height: float):
    rows, cols = 44, 26
    rings = np.zeros((rows, cols, 3), dtype=np.float32)
    throat = np.zeros((8, cols, 3), dtype=np.float32)
    for r in range(rows):
        u = r / (rows - 1)
        y = u * height
        # Flanged sulfide spire: stepped accretion collars + tapering throat
        flange = 0.22 * radius * (0.5 + 0.5 * math.sin(u * 42.0 + seed)) * (1.0 - 0.65 * u)
        # Narrow jagged smoker spire at summit (wide accretion base -> thin mineral throat)
        rad = radius * (1.0 - 0.88 * (u ** 0.62)) + flange + 0.06
        cx = 0.9 * math.sin(u * 2.6 + seed) * u
        cz = 0.7 * math.cos(u * 2.1 + seed * 0.7) * u
        for c in range(cols):
            th = 2.0 * math.pi * (c / cols)
            n = float(fbm2(np.array([math.cos(th) * 0.8 + u * 3.0 + seed]), np.array([math.sin(th) * 0.8 + u * 2.0]), octaves=3, seed=seed)[0])
            rr = rad * (1.0 + 0.30 * n)
            rings[r, c] = [cx + rr * math.cos(th), y, cz + rr * math.sin(th)]
    top_c = rings[-1].mean(axis=0)
    top_r = float(np.mean(np.linalg.norm(rings[-1][:, [0, 2]] - top_c[[0, 2]], axis=1))) * 0.55
    for r in range(8):
        u = r / 7.0
        for c in range(cols):
            th = 2.0 * math.pi * (c / cols)
            rr = top_r * (1.0 - 0.35 * u)
            throat[r, c] = [top_c[0] + rr * math.cos(th), height - 0.15 - u * 1.2, top_c[2] + rr * math.sin(th)]
    return loft_rings(rings), loft_rings(throat)


def make_glass_sponge(seed: int, height: float = 2.6, radius: float = 0.42):
    parts = []
    # Hollow lattice basket: 12 vertical silica spicules + 9 helical cross hoops + glowing violet osculum rim
    for k in range(12):
        th = 2.0 * math.pi * (k / 12.0)
        pts = []
        for r in range(10):
            u = r / 9.0
            rr = radius * (0.45 + 0.55 * math.sin(u * math.pi * 0.72))
            pts.append([rr * math.cos(th + 0.3 * u), u * height, rr * math.sin(th + 0.3 * u)])
        parts.append(static_part(tube_along(np.array(pts), np.full(10, 0.022), cols=5)))
    for j in range(9):
        u = (j + 1) / 10.0
        rr = radius * (0.45 + 0.55 * math.sin(u * math.pi * 0.72))
        parts.append(static_part(sd_torus_mesh(rr, 0.016, u * height)))
    rim = sd_torus_mesh(radius * (0.45 + 0.55 * math.sin(math.pi * 0.72)), 0.032, height)
    return combine_swim(parts), rim


def sd_torus_mesh(R, r, y):
    rows, cols = 28, 6
    rings = np.zeros((rows, cols, 3), dtype=np.float32)
    for i in range(rows):
        th = 2.0 * math.pi * (i / rows)
        for j in range(cols):
            ph = 2.0 * math.pi * (j / cols)
            rr = R + r * math.cos(ph)
            rings[i, j] = [rr * math.cos(th), y + r * math.sin(ph), rr * math.sin(th)]
    return loft_rings(rings)


def build_abyss_props():
    specs = []
    for name, seed, rad, h in [("Vent_A", 11, 2.2, 15.0), ("Vent_B", 23, 1.6, 10.5), ("Vent_C", 37, 2.8, 19.0)]:
        ch, th = make_chimney(seed, rad, h)
        specs.append(make_node(name, static_part(ch), "vent_sulfide", (0.16, 0.15, 0.16, 1.0), metallic=0.18, roughness=0.78, ground_y=0.0, ao=0.55))
        specs.append(make_node(name + "_Throat", static_part(th), "vent_throat", (0.60, 0.16, 0.05, 1.0), metallic=0.0, roughness=0.6, ao=0.10, emissive=(1.0, 0.28, 0.08)))
    for name, h, r in [("Sponge_A", 2.8, 0.45), ("Sponge_B", 1.9, 0.34)]:
        lat, rim = make_glass_sponge(5, h, r)
        specs.append(make_node(name, lat, "sponge_silica", (0.45, 0.55, 0.62, 1.0), metallic=0.15, roughness=0.42, ao=0.30))
        specs.append(make_node(name + "_Rim", static_part(rim), "sponge_glow", (0.30, 0.15, 0.60, 1.0), metallic=0.05, roughness=0.4, ao=0.10, emissive=(0.42, 0.28, 0.95)))
    rng = np.random.default_rng(77)
    for k in range(4):
        b = make_superellipse_bevel_box(2.4, 1.4, 1.9, bevel=0.60, center=(0, 0.3, 0), rows=10, cols=18, power=0.82)
        v, f, n, uv = b
        v = v + rng.normal(0, 0.12, size=v.shape).astype(np.float32)
        n = compute_vertex_normals(v, f)
        specs.append(make_node(f"Sulfide_Rock_{k}", static_part((v, f, n, triplanar_uvs(v, n, 0.5))), "abyss_rock", (0.14, 0.15, 0.17, 1.0), metallic=0.10, roughness=0.76, ao=0.48))
    return specs


# =============================================================================
# 7. ABYSSAL SEAFLOOR HEIGHTFIELD + SILT / BACTERIAL-MAT ALBEDO + NORMALS
# =============================================================================
def seafloor_height_fn(x, z):
    # Broad gently sloping abyssal plain (y ≈ -6.0 near trench centre), raised reef shelves on sides,
    # central rift basin at (0, -4), and Opabinia sponge ledge near (0, 0) elevated in JS via props.
    basin = -6.2 - 1.8 * np.exp(-((x / 22.0) ** 2 + ((z + 8.0) / 26.0) ** 2))
    side_t = np.clip((np.abs(x) - 18.0) / 35.0, 0.0, 1.0)
    shelf = 7.5 * (side_t ** 1.35)
    far_t = np.clip((-z - 32.0) / 48.0, 0.0, 1.0)
    far_ridge = 6.0 * (far_t ** 1.2) * (1.0 - 0.55 * np.exp(-((x / 14.0) ** 2)))
    wx = x + 3.5 * fbm2(x * 0.02, z * 0.02, octaves=3, seed=91)
    wz = z + 3.5 * fbm2(x * 0.02 + 7.1, z * 0.02, octaves=3, seed=93)
    dunes = 0.55 * fbm2(wx * 0.06, wz * 0.06, octaves=4, seed=17) + 1.8 * side_t * fbm2(wx * 0.04, wz * 0.04, octaves=4, seed=29)
    ripples = 0.08 * np.sin(x * 1.4 + z * 0.5 + 2.0 * fbm2(x * 0.08, z * 0.08, octaves=2, seed=5))
    # Roll distant boundaries down into bottomless hadal gloom (no hard terrain horizon ribbon)
    ex = np.clip((np.abs(x) - 48.0) / 42.0, 0.0, 1.0)
    ez_far = np.clip((-z - 55.0) / 55.0, 0.0, 1.0)
    ez_near = np.clip((z - 26.0) / 24.0, 0.0, 1.0)
    edge_drop = -22.0 * (ex ** 1.4) - 24.0 * (ez_far ** 1.3) - 14.0 * (ez_near ** 1.5)
    return basin + shelf + far_ridge + dunes + ripples + edge_drop


def build_terrain_and_textures():
    N = 193
    xs = np.linspace(-90.0, 90.0, N, dtype=np.float32)
    zs = np.linspace(-110.0, 50.0, N, dtype=np.float32)
    X, Z = np.meshgrid(xs, zs, indexing="xy")
    H = seafloor_height_fn(X, Z).astype(np.float32)
    H.tofile(os.path.join(OUT_DIR, "abyss_height.bin"))

    S = 512
    yy, xx = np.meshgrid(np.linspace(0, 1, S, endpoint=False), np.linspace(0, 1, S, endpoint=False), indexing="ij")
    h_micro = 0.6 * fbm2(xx * 5, yy * 5, octaves=6, seed=311) + 0.3 * fbm2(xx * 16, yy * 16, octaves=4, seed=313)
    h_micro = gaussian_filter(h_micro, sigma=0.6, mode="wrap")
    gy, gx = np.gradient(h_micro)
    nx, ny, nz = -gx * 6.0, -gy * 6.0, np.ones_like(gx)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    nrm = np.stack([nx / ln * 0.5 + 0.5, ny / ln * 0.5 + 0.5, nz / ln * 0.5 + 0.5], axis=-1)
    Image.fromarray((np.clip(nrm, 0, 1) * 255).astype(np.uint8)).save(os.path.join(OUT_DIR, "abyss_detail_normal.jpg"), quality=92)

    A = 1024
    ax = np.linspace(-90.0, 90.0, A, dtype=np.float32)
    az = np.linspace(-110.0, 50.0, A, dtype=np.float32)
    AX, AZ = np.meshgrid(ax, az, indexing="xy")
    AH = seafloor_height_fn(AX, AZ)
    warp = fbm2(AX * 0.06, AZ * 0.06, octaves=5, seed=401)
    fine = fbm2(AX * 0.4, AZ * 0.4, octaves=3, seed=403)
    silt = np.array([0.17, 0.20, 0.23])
    sulfide = np.array([0.08, 0.09, 0.11])
    col = silt[None, None, :] * (0.75 + 0.35 * warp[..., None]) + sulfide[None, None, :] * np.clip(-warp * 0.8, 0, 1)[..., None]
    # Pale bacterial mat veining near the central vent basin
    mat_mask = np.clip(1.0 - np.sqrt((AX / 26.0) ** 2 + ((AZ + 10.0) / 28.0) ** 2), 0.0, 1.0) * np.clip(fine * 1.8 - 0.25, 0.0, 1.0)
    col = col * (1 - 0.45 * mat_mask[..., None]) + np.array([0.42, 0.34, 0.26])[None, None, :] * (0.45 * mat_mask[..., None])
    Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)).save(os.path.join(OUT_DIR, "abyss_albedo.jpg"), quality=90)


def main():
    print("[ABYSSAL-PY] Compiling pure-Python extinct creatures, submersible & trench props...")
    stats = {}
    stats["dunkleosteus"] = write_glb(os.path.join(OUT_DIR, "dunkleosteus.glb"), build_dunkleosteus())
    stats["anomalocaris"] = write_glb(os.path.join(OUT_DIR, "anomalocaris.glb"), build_anomalocaris())
    stats["opabinia"] = write_glb(os.path.join(OUT_DIR, "opabinia.glb"), build_opabinia())
    stats["trilobite"] = write_glb(os.path.join(OUT_DIR, "trilobite.glb"), build_trilobite())
    stats["kronos7_sub"] = write_glb(os.path.join(OUT_DIR, "kronos7_sub.glb"), build_kronos7())
    stats["abyss_props"] = write_glb(os.path.join(OUT_DIR, "abyss_props.glb"), build_abyss_props())
    build_terrain_and_textures()
    print("  [TERRAIN] 193x193 heightfield + 1024px silt/bacterial albedo + 512px detail normal baked.")

    manifest = {
        "project_id": "abyssal-apex-v15",
        "units": "metres",
        "forward_axis": "+X",
        "dunkleosteus": {"length_m": 8.8, "head_pivot": list(HEAD_PIVOT), "jaw_pivot": list(JAW_PIVOT), "max_gape_deg": 42.0},
        "anomalocaris": {"length_m": 1.35, "somites": 13},
        "opabinia": {"hero_scale": 8.0, "proboscis_pivot": list(PROB_PIVOT), "eye_stalks": 5},
        "kronos7": {"length_m": 4.2, "headlamps_local": [[1.56, 0.42, 0.52], [1.56, 0.42, -0.52]]},
        "terrain": {"grid_n": 193, "x_range": [-90.0, 90.0], "z_range": [-110.0, 50.0], "file": "abyss_height.bin"},
        "vertex_counts": stats,
        "total_vertices": sum(stats.values()),
    }
    with open(os.path.join(OUT_DIR, "world_manifest.json"), "w") as f:
        json.dump(manifest, f, indent=2)
    print(f"[ABYSSAL-PY] DONE — {manifest['total_vertices']:,d} sculpted vertices across {len(stats)} GLBs.")


if __name__ == "__main__":
    main()
