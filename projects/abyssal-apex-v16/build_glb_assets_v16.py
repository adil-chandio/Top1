#!/usr/bin/env python3
"""
ABYSSAL APEX V16 ("LEVIATHAN PROTOCOL") — Pure-Python SDF / Loft GLB Compiler v16
=================================================================================
Upgrades over V15 (forensic geometry pass):
  1. Trilinear SDF-gradient normals (scipy.ndimage.map_coordinates on ∇F) instead of
     coarse area-weighted marching-cubes face normals -> glass-smooth dermal bone & chitin.
  2. `_RIGPOS` VEC3 attribute baked per vertex = pre-pivot anatomical rig coordinates,
     eliminating the V15 head/jaw pivot-space shader offset bug (flat pupil-less yellow eye).
  3. Engelman (2024) Dunkleosteus anatomy: stiff thunniform anterior trunk (_SWIM bend=0
     across armored thorax, caudal-only oscillation), extreme-anterior pectoral fins,
     small pelvic fins, deep tuna-like torso, flattened recurved bony fang-plates (NOT
     conical cartoon teeth) and healed battle-scar gouges across the left suborbital plate.
  4. Double-sided membranes/lobes/throat so no backface vanishes during whip/slow-mo angles.
  5. Near-lens parallax set dressing: Riftia giant tube-worm cluster (white chitin tubes +
     crimson branchial plumes), SDF-eroded basalt boulders, Kronos-7 cockpit console ring.
Zero Blender. Zero downloaded meshes.
"""
from __future__ import annotations

import copy
import json
import math
import os
import struct
import sys

sys.path.insert(0, "/tmp/py")
HERE = os.path.dirname(os.path.abspath(__file__))
V15_DIR = os.path.abspath(os.path.join(HERE, "../abyssal-apex-v15"))
KAIROS_DIR = os.path.abspath(os.path.join(HERE, "../kairos-singularity-v15"))
sys.path.insert(0, V15_DIR)
sys.path.insert(0, KAIROS_DIR)

import numpy as np
from scipy.ndimage import map_coordinates
from skimage.measure import marching_cubes

import build_glb_assets_kairos as kairos
import build_glb_assets_abyssal as v15

OUT_DIR = os.path.join(HERE, "assets_glb")
os.makedirs(OUT_DIR, exist_ok=True)

HEAD_PIVOT = v15.HEAD_PIVOT
JAW_PIVOT = v15.JAW_PIVOT


# =============================================================================
# 1. Smooth SDF-Gradient Normal Reconstruction (kills marching-cubes clay lumps)
# =============================================================================
def extract_sdf_v16(bounds_min, bounds_max, res_xyz, field_fn, smooth_iters=3, uv_scale=0.5):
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
        verts = kairos.taubin_smooth(verts, faces, iterations=smooth_iters)

    # Trilinear sample of the continuous SDF gradient at each vertex
    gx, gy, gz = np.gradient(vol, spacing[0], spacing[1], spacing[2])
    coords = np.vstack([
        (verts[:, 0] - bounds_min[0]) / spacing[0],
        (verts[:, 1] - bounds_min[1]) / spacing[1],
        (verts[:, 2] - bounds_min[2]) / spacing[2],
    ])
    g = np.stack([
        map_coordinates(gx, coords, order=1, mode="nearest"),
        map_coordinates(gy, coords, order=1, mode="nearest"),
        map_coordinates(gz, coords, order=1, mode="nearest"),
    ], axis=1).astype(np.float32)
    glen = np.linalg.norm(g, axis=1, keepdims=True)
    fn = kairos.compute_vertex_normals(verts, faces)
    # SDF is negative inside -> +∇F points outward. Use face normal only as fallback on degenerate grad.
    g = np.where(glen > 1e-6, g / np.maximum(glen, 1e-6), fn)
    norms = g.astype(np.float32)

    c = verts.mean(axis=0)
    if np.mean(np.sum((verts - c) * norms, axis=1)) < 0:
        faces = faces[:, [0, 2, 1]]
        norms = -norms
    uvs = kairos.triplanar_uvs(verts, norms, scale=uv_scale)
    return verts, faces, norms, uvs


# Patch BOTH modules so every helper in V15/Kairos inherits smooth gradient normals
v15.extract_sdf = extract_sdf_v16
kairos.extract_sdf = extract_sdf_v16


# =============================================================================
# 2. `_RIGPOS` attribute + double-sided membranes
# =============================================================================
_orig_make_node = v15.make_node

DOUBLE_SIDED_MATS = {"dunk_throat", "dunk_skin", "anom_lobe", "opab_lobe", "sponge_silica"}


def make_node_v16(name, part, mat_name, color, metallic=0.1, roughness=0.6,
                  pivot=(0.0, 0.0, 0.0), ao=0.38, emissive=None, ground_y=None):
    mesh = part["mesh"] if isinstance(part, dict) else part
    rig_v = mesh[0].astype(np.float32).copy()
    nd = _orig_make_node(name, part, mat_name, color, metallic=metallic, roughness=roughness,
                         pivot=pivot, ao=ao, emissive=emissive, ground_y=ground_y)
    nd["rig_verts"] = rig_v
    return nd


v15.make_node = make_node_v16


def write_glb_v16(filepath: str, nodes_spec: list) -> int:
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
        rig = ns.get("rig_verts", v + np.array(ns.get("pivot", (0, 0, 0)), dtype=np.float32))
        idx = np.ascontiguousarray(ns["faces"].reshape(-1), dtype=np.uint32)
        total_v += len(v)
        a_pos = add_accessor(v, "VEC3", minmax=True)
        a_nrm = add_accessor(nrm, "VEC3")
        a_uv = add_accessor(uv, "VEC2")
        a_col = add_accessor(col, "VEC3")
        a_swm = add_accessor(swm, "VEC4")
        a_rig = add_accessor(rig, "VEC3")
        bv_idx = append_bytes(idx.tobytes(), target=34963)
        accessors.append({"bufferView": bv_idx, "componentType": 5125, "count": len(idx), "type": "SCALAR"})
        a_idx = len(accessors) - 1

        m = ns["material"]
        mkey = m["name"]
        if mkey not in mat_cache:
            md = {
                "name": mkey,
                "doubleSided": mkey in DOUBLE_SIDED_MATS,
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
                    "COLOR_0": a_col, "_SWIM": a_swm, "_RIGPOS": a_rig,
                },
                "indices": a_idx, "material": mat_cache[mkey], "mode": 4,
            }],
        })
        nd = {"name": ns["name"], "mesh": len(meshes) - 1}
        if any(abs(x) > 1e-7 for x in ns.get("pivot", (0, 0, 0))):
            nd["translation"] = ns["pivot"]
        nodes.append(nd)

    gltf = {
        "asset": {"version": "2.0", "generator": "Top1-Abyssal-Apex-V16-Pure-Python-SDF-Gradient-Compiler"},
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
# 3. Engelman-2024 Dunkleosteus Upgrades (fang-plates, battle scars, thunniform)
# =============================================================================
def fang_plate_mesh(root_xyz, length=0.46, height=0.50, width=0.24, recurve=0.16, upward=False, rows=12, cols=10):
    """
    Mediolaterally flattened, recurved dermal gnathal fang-plate (NOT a round cone tooth).
    Broad bony root, sharp rostral & ventral shearing keel, slight backward (-X) hook.
    upward=False -> hangs down from upper jaw; upward=True -> rises from lower jaw.
    """
    rings = np.zeros((rows, cols, 3), dtype=np.float32)
    sgn = 1.0 if upward else -1.0
    for r in range(rows):
        u = r / (rows - 1)  # 0 root -> 1 tip
        # Taper to razor point at tip
        taper = (1.0 - u) ** 0.65
        w = max(0.006, width * (0.55 + 0.45 * math.sin(math.pi * min(1.0, u * 1.4))) * taper)
        h = max(0.006, length * 0.5 * taper)
        cx = root_xyz[0] - recurve * (u ** 1.7)
        cy = root_xyz[1] + sgn * height * (u ** 0.92)
        cz = root_xyz[2] - 0.03 * u
        for c in range(cols):
            th = 2.0 * math.pi * (c / cols)
            # Teardrop cross-section: sharp leading (+X) keel, rounded inner (-X) buttress
            ct, st = math.cos(th), math.sin(th)
            xoff = h * (ct ** 1.6 if ct > 0 else ct * 0.75)
            rings[r, c] = [cx + xoff, cy, cz + w * 0.5 * st]
    return kairos.loft_rings(rings)


def build_dunkleosteus_v16():
    specs = v15.build_dunkleosteus()
    by_name = {s["name"]: s for s in specs}

    # --- A. Rebuild Head_Upper with healed battle-scar gouges + higher-res SDF gradient normals
    sd_ellipsoid, sd_round_box, sd_capsule = kairos.sd_ellipsoid, kairos.sd_round_box, kairos.sd_capsule
    smin, smax = kairos.smin, kairos.smax

    def skull_sdf_v16(X, Y, Z):
        az = np.abs(Z)
        d = sd_ellipsoid(X, Y, Z, (2.55, 0.56, 0.0), (1.28, 0.82, 1.05))
        d = smin(d, sd_ellipsoid(X, Y, Z, (3.55, 0.36, 0.0), (0.92, 0.52, 0.80)), k=0.30)
        d = smin(d, sd_round_box(X, Y, Z, (1.82, 0.56, 0.0), (0.42, 0.58, 0.99), r=0.22), k=0.28)
        for s in (-1.0, 1.0):
            sp = sd_capsule(X, Y, Z, (1.95, 0.55, s * 0.85), (1.15, 0.52, s * 1.42), 0.26, 0.03)
            d = smin(d, sp, k=0.16)
            cheek = sd_capsule(X, Y, Z, (3.15, 0.35, s * 0.80), (2.00, 0.10, s * 0.88), 0.32, 0.36)
            d = smin(d, cheek, k=0.22)
        front_mask = np.clip((X - 1.85) / 0.25, 0.0, 1.0)
        roof = 0.02 + 0.10 * np.clip((X - 2.0) / 2.3, 0.0, 1.0) - 0.18 * np.clip(1.0 - az / 0.85, 0.0, 1.0) * np.clip((X - 2.4) / 1.8, 0.0, 1.0)
        d = smax(d, -(Y - roof) - (1.0 - front_mask) * 3.0, k=0.08)
        for s in (-1.0, 1.0):
            orb = sd_ellipsoid(X, Y, Z, (3.02, 0.62, s * 0.86), (0.36, 0.34, 0.30))
            d = smax(d, -orb, k=0.06)
            # Heavy armored supraorbital brow -> predatory scowl
            brow = sd_capsule(X, Y, Z, (2.68, 0.86, s * 0.94), (3.38, 0.76, s * 0.74), 0.15, 0.12)
            d = smin(d, brow, k=0.09)
            nostril = sd_ellipsoid(X, Y, Z, (3.95, 0.50, s * 0.42), (0.16, 0.10, 0.14))
            d = smax(d, -nostril, k=0.04)
        med_sut = sd_round_box(X, Y, Z, (1.95, 1.15, 0.0), (0.032, 0.45, 1.25), r=0.014)
        d = smax(d, -med_sut, k=0.022)
        ros_sut = sd_capsule(X, Y, Z, (3.28, 1.10, -0.95), (3.28, 1.10, 0.95), 0.032)
        ros_sut = np.maximum(ros_sut, np.abs(Y - (0.98 - 0.32 * az ** 1.6)) - 0.24)
        d = smax(d, -ros_sut, k=0.022)
        for s in (-1.0, 1.0):
            cheek_sut = sd_capsule(X, Y, Z, (2.35, 0.95, s * 0.98), (2.55, 0.08, s * 0.90), 0.028)
            d = smax(d, -cheek_sut, k=0.018)
            canal = sd_capsule(X, Y, Z, (2.55, 0.92, s * 0.78), (3.75, 0.62, s * 0.56), 0.028)
            d = smax(d, -canal, k=0.022)
            jug = sd_capsule(X, Y, Z, (1.80, 0.35, s * 0.96), (2.85, 0.22, s * 0.86), 0.026)
            d = smax(d, -jug, k=0.018)
        # Three healed parallel raking claw/bite gouges across starboard cheek (+Z)
        for k in range(3):
            x0 = 2.38 + 0.19 * k
            scar = sd_capsule(X, Y, Z, (x0, 0.22, 0.90), (x0 + 0.30, 0.76, 0.94), 0.022)
            d = smax(d, -scar, k=0.015)
        return d

    skull = extract_sdf_v16((0.95, -0.25, -1.55), (4.55, 1.48, 1.55), (112, 56, 88), skull_sdf_v16, smooth_iters=2, uv_scale=0.7)
    hu = make_node_v16("Head_Upper", v15.static_part(skull), "dunk_armor", (0.22, 0.23, 0.24, 1.0),
                       metallic=0.18, roughness=0.44, pivot=HEAD_PIVOT, ao=0.52)
    specs[specs.index(by_name["Head_Upper"])] = hu

    # --- B. Replace conical capsule fangs with flattened recurved gnathal fang-plates
    upper_blades = []
    lower_blades = []
    for s in (-1.0, 1.0):
        upper_blades.append(v15.static_part(v15.blade_strip_mesh(
            2.05, 3.38, s,
            y_top=lambda u: 0.16 + 0.02 * u,
            depth_fn=lambda u: 0.18 + 0.16 * math.sin(math.pi * u),
            z_fn=lambda u: 0.66 - 0.10 * u, thick=0.12,
        )))
        upper_blades.append(v15.static_part(fang_plate_mesh((3.96, 0.12, s * 0.40), length=0.34, height=0.44, width=0.23, recurve=0.13, upward=False)))
        upper_blades.append(v15.static_part(fang_plate_mesh((3.58, 0.13, s * 0.55), length=0.22, height=0.22, width=0.18, recurve=0.07, upward=False)))

        lower_blades.append(v15.static_part(v15.blade_strip_mesh(
            2.08, 3.30, s,
            y_top=lambda u: -0.06 - 0.05 * u,
            depth_fn=lambda u: -(0.20 + 0.18 * math.sin(math.pi * u)),
            z_fn=lambda u: 0.74 - 0.10 * u, thick=0.13,
        )))
        lower_blades.append(v15.static_part(fang_plate_mesh((3.82, -0.13, s * 0.45), length=0.32, height=0.38, width=0.22, recurve=0.11, upward=True)))

    specs[specs.index(by_name["Upper_Blades"])] = make_node_v16(
        "Upper_Blades", v15.combine_swim(upper_blades), "dunk_bone_blade", (0.68, 0.63, 0.52, 1.0),
        metallic=0.10, roughness=0.28, pivot=HEAD_PIVOT, ao=0.25)
    specs[specs.index(by_name["Lower_Blades"])] = make_node_v16(
        "Lower_Blades", v15.combine_swim(lower_blades), "dunk_bone_blade", (0.70, 0.65, 0.54, 1.0),
        metallic=0.10, roughness=0.26, pivot=JAW_PIVOT, ao=0.22)

    # Fine sclerotic ossicle ring (thin bronze rim instead of thick black donut)
    sr_parts = [v15.static_part(v15.transform_mesh(v15.torus_x_mesh((0, 0, 0), 0.255, 0.018, rows=22, cols=8),
                translate=(3.02, 0.62, sg * 0.90), rot_axis=(0, 1, 0), rot_deg=90.0)) for sg in (-1.0, 1.0)]
    specs[specs.index(by_name["Sclerotic_Rings"])] = make_node_v16(
        "Sclerotic_Rings", v15.combine_swim(sr_parts), "dunk_armor", (0.30, 0.24, 0.16, 1.0),
        metallic=0.35, roughness=0.38, pivot=HEAD_PIVOT, ao=0.25)
    for nm, pv in (("Head_Palate", HEAD_PIVOT), ("Jaw_Throat", JAW_PIVOT)):
        sp0 = by_name[nm]
        specs[specs.index(sp0)] = make_node_v16(
            nm, {"mesh": (sp0["rig_verts"], sp0["faces"], sp0["normals"], sp0["uvs"]), "swim": sp0["swim"]},
            "dunk_throat", (0.045, 0.006, 0.010, 1.0), metallic=0.0, roughness=0.50, pivot=pv, ao=0.45)

    # --- C. Non-lightbulb eyes: low base emissive; tapetum glint is shader-driven (uEyeGlow)
    for nm in ("Eye_Iris",):
        s = by_name[nm]
        specs[specs.index(s)] = make_node_v16(
            nm, {"mesh": (s["rig_verts"], s["faces"], s["normals"], s["uvs"]), "swim": s["swim"]},
            "dunk_eye_amber", (0.30, 0.14, 0.03, 1.0), metallic=0.15, roughness=0.10,
            pivot=HEAD_PIVOT, ao=0.08, emissive=(0.30, 0.11, 0.015))

    # --- D. Engelman 2024 thunniform stiffness + extreme-anterior pectorals + tiny pelvics
    bt = by_name["Body_Trunk"]
    rv = bt["rig_verts"]
    sw = bt["swim"].copy()
    # Armored thorax & deep trunk (x >= 0.3) is stiff; only posterior peduncle & tail oscillate
    post = np.clip((0.30 - rv[:, 0]) / 3.85, 0.0, 1.0)
    is_fin_membrane = (np.abs(rv[:, 2]) < 0.08) & (rv[:, 1] > 1.0)  # dorsal fin follows local spine
    bend = (post ** 1.85) * 0.95
    # Pectoral fins: shift forward by +0.22 m so base sits right behind gill collar; keep flap weight
    flap_mask = (np.abs(rv[:, 2]) > 0.80) & (rv[:, 0] > -0.3) & (rv[:, 0] < 1.6) & (rv[:, 1] < 0.35)
    rv_new = rv.copy()
    rv_new[flap_mask, 0] += 0.22
    # Add tiny pelvic fins at x = -1.35 (Engelman 2024: unusually small pelvic girdle)
    extra_parts = [{"mesh": (rv_new, bt["faces"], bt["normals"], bt["uvs"]),
                    "swim": np.column_stack([sw[:, 0], sw[:, 1], bend, sw[:, 3]]).astype(np.float32)}]
    for s in (-1.0, 1.0):
        pr = [[-1.15, -0.55, s * 0.48], [-1.55, -0.50, s * 0.40]]
        pt = [[-1.55, -0.68, s * 0.78], [-1.95, -0.62, s * 0.66]]
        pm = v15.fin_membrane_mesh(pr, pt, camber=0.03, cols=6)
        def pelv_swim(v):
            u = np.clip((0.30 - v[:, 0]) / 3.85, 0.0, 1.0)
            return np.column_stack([u, np.zeros_like(u), (u ** 1.85) * 0.95, np.sign(v[:, 2])])
        extra_parts.append(v15.attach_swim(pm, pelv_swim))
    comb = v15.combine_swim(extra_parts)
    specs[specs.index(bt)] = make_node_v16(
        "Body_Trunk", comb, "dunk_skin", (0.10, 0.14, 0.17, 1.0), metallic=0.06, roughness=0.32, ao=0.38)

    # Fin rays must follow thunniform tail bend too
    fr = by_name["Fin_Rays"]
    frv = fr["rig_verts"]
    fpost = np.clip((0.30 - frv[:, 0]) / 3.85, 0.0, 1.0)
    fsw = np.column_stack([fr["swim"][:, 0], fr["swim"][:, 1], (fpost ** 1.85) * 0.95, fr["swim"][:, 3]]).astype(np.float32)
    specs[specs.index(fr)] = make_node_v16(
        "Fin_Rays", {"mesh": (frv, fr["faces"], fr["normals"], fr["uvs"]), "swim": fsw},
        "dunk_fin_ray", (0.16, 0.20, 0.22, 1.0), metallic=0.08, roughness=0.40, ao=0.20)

    return specs



def catmull_rom_chain(ctrl: np.ndarray, samples_per_seg: int = 8) -> np.ndarray:
    ctrl = np.asarray(ctrl, dtype=np.float64)
    n = len(ctrl)
    pts = []
    for i in range(n - 1):
        p0 = ctrl[max(i - 1, 0)]
        p1 = ctrl[i]
        p2 = ctrl[i + 1]
        p3 = ctrl[min(i + 2, n - 1)]
        for j in range(samples_per_seg):
            t = j / samples_per_seg
            t2, t3 = t * t, t * t * t
            q = 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
            pts.append(q)
    pts.append(ctrl[-1])
    return np.array(pts, dtype=np.float64)


def build_opabinia_v16():
    specs = v15.build_opabinia()
    by_name = {sp["name"]: sp for sp in specs}

    # Smooth SDF cephalon + segmented trunk (eliminates low-poly bevel-box facets)
    def opab_sdf(X, Y, Z):
        d = kairos.sd_ellipsoid(X, Y, Z, (0.18, 0.012, 0.0), (0.105, 0.058, 0.082))
        u = np.clip((0.14 - X) / 0.74, 0.0, 1.0)
        w = 0.086 * (1.0 - 0.55 * u) + 0.017
        h = 0.053 * (1.0 - 0.40 * u) + 0.014
        rr = (np.sqrt((Y / h) ** 2 + (Z / w) ** 2 + 1e-9) - 1.0) * np.minimum(h, w)
        dx = np.maximum(np.maximum(-0.60 - X, X - 0.14), 0.0)
        trunk = np.sqrt(rr * rr + dx * dx + 1e-12) - 0.004
        d = kairos.smin(d, trunk, k=0.030)
        seg = 0.0016 * np.sin((0.14 - X) * 126.0) * (X < 0.135)
        return d + seg

    trunk_mesh = extract_sdf_v16((-0.65, -0.085, -0.13), (0.30, 0.085, 0.13), (128, 28, 40), opab_sdf, smooth_iters=2, uv_scale=4.0)
    def trunk_swim(v):
        u = np.clip((0.14 - v[:, 0]) / 0.74, 0.0, 1.0)
        return np.column_stack([u, np.zeros_like(u), np.zeros_like(u), np.ones_like(u)])
    specs[specs.index(by_name["Opab_Trunk"])] = make_node_v16(
        "Opab_Trunk", v15.attach_swim(trunk_mesh, trunk_swim), "opab_cuticle",
        (0.48, 0.24, 0.18, 1.0), metallic=0.05, roughness=0.46, ao=0.38)

    # 5 stalked compound eyes with smooth Catmull-Rom stalks & forward-canted glossy ommatidia bulbs
    stalks, eyeballs = [], []
    for k, deg in enumerate([-52.0, -24.0, 0.0, 24.0, 52.0]):
        th = math.radians(deg)
        base = np.array([0.20, 0.042, 0.028 * math.sin(th)])
        top = np.array([0.255 + 0.028 * math.cos(th), 0.155 + 0.024 * (1 - abs(k - 2) / 2.0), 0.135 * math.sin(th)])
        mid = base * 0.45 + top * 0.55 + np.array([0.012, 0.012, 0.0])
        pts = catmull_rom_chain(np.array([base, mid, top]), 8)
        radii = np.linspace(0.0105, 0.0072, len(pts))
        def stalk_swim(v, kk=k):
            w = np.clip((v[:, 1] - 0.042) / 0.13, 0.0, 1.0)
            return np.column_stack([np.full(len(v), kk * 0.17), w * 0.35, np.zeros(len(v)), np.full(len(v), 1.0 if kk >= 2 else -1.0)])
        stalks.append(v15.attach_swim(kairos.tube_along(pts, radii, cols=14), stalk_swim))
        eye_c = top + np.array([0.008, 0.006, 0.004 * math.sin(th)])
        eyeballs.append(v15.attach_swim(v15.ellipsoid_mesh(tuple(eye_c), (0.025, 0.021, 0.023), rows=16, cols=22), stalk_swim))
    specs[specs.index(by_name["Opab_EyeStalks"])] = make_node_v16(
        "Opab_EyeStalks", v15.combine_swim(stalks), "opab_cuticle", (0.48, 0.25, 0.20, 1.0), metallic=0.05, roughness=0.46, ao=0.15)
    specs[specs.index(by_name["Opab_Eyes"])] = make_node_v16(
        "Opab_Eyes", v15.combine_swim(eyeballs), "opab_eye", (0.05, 0.03, 0.10, 1.0), metallic=0.35, roughness=0.12, ao=0.08)

    # Silky smooth Catmull-Rom proboscis + opposing 5-spined terminal claws
    prob_ctrl = np.array([
        [0.22, -0.035, 0.0], [0.30, -0.095, 0.0], [0.39, -0.135, 0.0], [0.48, -0.130, 0.0], [0.55, -0.095, 0.0],
    ])
    ppts = catmull_rom_chain(prob_ctrl, 7)
    pr = np.linspace(0.023, 0.0135, len(ppts))
    prob_parts = [v15.static_part(kairos.tube_along(ppts, pr, cols=14))]
    for r_i in range(1, 11):
        u = r_i / 11.0
        idxf = u * (len(ppts) - 1)
        i0 = min(int(idxf), len(ppts) - 2)
        cp = ppts[i0]
        tang = ppts[i0 + 1] - ppts[max(i0 - 1, 0)]
        rr_ring = float(pr[i0]) + 0.0028
        m_ring = v15.sd_torus_mesh(rr_ring, 0.0026, 0.0)
        m_ring = v15.transform_mesh(m_ring, rot_axis=(1, 0, 0), rot_deg=90.0)
        pitch_r = math.degrees(math.atan2(tang[1], math.hypot(tang[0], tang[2])))
        m_ring = v15.transform_mesh(m_ring, rot_axis=(0, 0, 1), rot_deg=pitch_r)
        m_ring = v15.transform_mesh(m_ring, translate=tuple(cp))
        prob_parts.append(v15.static_part(m_ring))
    for sg in (-1.0, 1.0):
        claw_pts = catmull_rom_chain(np.array([[0.545, -0.095, sg * 0.014], [0.605, -0.072, sg * 0.030], [0.655, -0.050, sg * 0.010]]), 5)
        prob_parts.append(v15.static_part(kairos.tube_along(claw_pts, np.linspace(0.0135, 0.0025, len(claw_pts)), cols=10)))
        for kk in range(5):
            t = kk / 4.0
            pi = min(int(t * (len(claw_pts) - 1)), len(claw_pts) - 1)
            pp = claw_pts[pi]
            tip = pp + np.array([0.015 * (1 - 0.4 * t), 0.013, -sg * (0.032 - 0.008 * t)])
            sp_pts = catmull_rom_chain(np.array([pp, pp * 0.45 + tip * 0.55 + np.array([0.004, 0.003, 0.0]), tip]), 3)
            prob_parts.append(v15.static_part(kairos.tube_along(sp_pts, np.linspace(0.0052, 0.0008, len(sp_pts)), cols=8)))
    specs[specs.index(by_name["Opab_Proboscis"])] = make_node_v16(
        "Opab_Proboscis", v15.combine_swim(prob_parts), "opab_proboscis", (0.55, 0.28, 0.22, 1.0),
        metallic=0.06, roughness=0.44, pivot=v15.PROB_PIVOT, ao=0.25)
    return specs

# =============================================================================
# 4. Near-Lens Parallax Props: Riftia Tube Worms + SDF Basalt Boulders + Console
# =============================================================================
def make_tubeworm_cluster(seed: int = 5, count: int = 15):
    rng = np.random.default_rng(seed)
    tube_parts, plume_parts = [], []
    for k in range(count):
        ang = 2.0 * math.pi * (k / count) + rng.uniform(-0.2, 0.2)
        rad = rng.uniform(0.08, 0.62)
        bx, bz = rad * math.cos(ang), rad * math.sin(ang)
        h = rng.uniform(0.9, 2.15)
        lean_x, lean_z = rng.uniform(-0.35, 0.35), rng.uniform(-0.25, 0.25)
        r0 = rng.uniform(0.045, 0.085)
        pts = []
        radii = []
        for i in range(12):
            u = i / 11.0
            pts.append([bx + lean_x * (u ** 1.4), u * h, bz + lean_z * (u ** 1.4)])
            # Chitinous tube growth rings
            radii.append(r0 * (1.0 - 0.25 * u) * (1.0 + 0.08 * math.sin(u * 38.0)))
        tube_parts.append(v15.static_part(kairos.tube_along(np.array(pts), np.array(radii), cols=10)))
        top = np.array(pts[-1])
        # Crimson hemoglobin branchial plume: 9 feathery filaments curling out of tube mouth
        for j in range(9):
            ph = 2.0 * math.pi * (j / 9.0)
            ppts = []
            for i in range(7):
                u = i / 6.0
                rr = 0.06 + 0.16 * math.sin(u * math.pi * 0.75)
                ppts.append(top + np.array([rr * math.cos(ph) + lean_x * 0.1 * u, 0.02 + 0.28 * u, rr * math.sin(ph) + lean_z * 0.1 * u]))
            pr = np.linspace(0.016, 0.004, 7)
            plume_parts.append(v15.static_part(kairos.tube_along(np.array(ppts), pr, cols=5)))
    return v15.combine_swim(tube_parts), v15.combine_swim(plume_parts)


def make_basalt_boulder(seed: int = 17, scale=(1.6, 1.1, 1.3)):
    def rock_sdf(X, Y, Z):
        d = kairos.sd_round_box(X, Y, Z, (0, 0, 0), (scale[0] * 0.62, scale[1] * 0.55, scale[2] * 0.62), r=min(scale) * 0.35)
        disp = 0.22 * kairos.fbm2(X.ravel() * 1.4 + seed, Z.ravel() * 1.4 + Y.ravel() * 0.9, octaves=4, seed=seed).reshape(X.shape)
        return d + disp
    bmin = (-scale[0] * 1.1, -scale[1] * 1.1, -scale[2] * 1.1)
    bmax = (scale[0] * 1.1, scale[1] * 1.1, scale[2] * 1.1)
    return extract_sdf_v16(bmin, bmax, (48, 36, 44), rock_sdf, smooth_iters=2, uv_scale=0.6)


def build_abyss_props_v16():
    specs = v15.build_abyss_props()
    tubes, plumes = make_tubeworm_cluster()
    specs.append(make_node_v16("TubeWorm_Tubes", tubes, "tubeworm_chitin", (0.72, 0.70, 0.64, 1.0), metallic=0.02, roughness=0.48, ground_y=0.0, ao=0.50))
    specs.append(make_node_v16("TubeWorm_Plumes", plumes, "tubeworm_plume", (0.62, 0.04, 0.05, 1.0), metallic=0.0, roughness=0.35, ao=0.15, emissive=(0.18, 0.01, 0.02)))
    boulder = make_basalt_boulder()
    specs.append(make_node_v16("Basalt_Boulder_FG", v15.static_part(boulder), "abyss_rock", (0.11, 0.12, 0.14, 1.0), metallic=0.12, roughness=0.72, ao=0.50))
    return specs


def build_kronos7_v16():
    specs = v15.build_kronos7()
    # Holographic amber/cyan console arc inside the forward observation dome (local +X bow)
    rings = np.zeros((10, 14, 3), dtype=np.float32)
    for r in range(10):
        a = -0.6 + 1.2 * (r / 9.0)
        for c in range(14):
            b = -0.9 + 1.8 * (c / 13.0)
            rings[r, c] = [1.12 + 0.10 * math.cos(b), 0.22 + 0.09 * math.sin(a), 0.26 * math.sin(b)]
    console = kairos.loft_rings(rings, cap_ends=False)
    specs.append(make_node_v16("Sub_Cockpit_Console", v15.static_part(console), "sub_console", (0.15, 0.55, 0.75, 1.0),
                               metallic=0.0, roughness=0.30, ao=0.05, emissive=(0.20, 0.85, 1.0)))
    return specs


def main():
    print("[ABYSSAL-V16-PY] Compiling smooth SDF-gradient creatures, fang-plates, parallax props & cockpit...")
    v15.OUT_DIR = OUT_DIR
    stats = {}
    stats["dunkleosteus"] = write_glb_v16(os.path.join(OUT_DIR, "dunkleosteus.glb"), build_dunkleosteus_v16())
    stats["anomalocaris"] = write_glb_v16(os.path.join(OUT_DIR, "anomalocaris.glb"), v15.build_anomalocaris())
    stats["opabinia"] = write_glb_v16(os.path.join(OUT_DIR, "opabinia.glb"), build_opabinia_v16())
    stats["trilobite"] = write_glb_v16(os.path.join(OUT_DIR, "trilobite.glb"), v15.build_trilobite())
    stats["kronos7_sub"] = write_glb_v16(os.path.join(OUT_DIR, "kronos7_sub.glb"), build_kronos7_v16())
    stats["abyss_props"] = write_glb_v16(os.path.join(OUT_DIR, "abyss_props.glb"), build_abyss_props_v16())
    v15.build_terrain_and_textures()
    print("  [TERRAIN] 193x193 heightfield + 1024px silt/bacterial albedo + 512px detail normal baked.")

    manifest = {
        "project_id": "abyssal-apex-v16",
        "units": "metres",
        "forward_axis": "+X",
        "dunkleosteus": {"length_m": 8.8, "head_pivot": list(HEAD_PIVOT), "jaw_pivot": list(JAW_PIVOT), "max_gape_deg": 42.0, "body_plan": "Engelman2024_thunniform"},
        "anomalocaris": {"length_m": 1.35, "somites": 13},
        "opabinia": {"hero_scale": 8.0, "proboscis_pivot": list(v15.PROB_PIVOT), "eye_stalks": 5},
        "kronos7": {"length_m": 4.2, "headlamps_local": [[1.56, 0.42, 0.52], [1.56, 0.42, -0.52]]},
        "terrain": {"grid_n": 193, "x_range": [-90.0, 90.0], "z_range": [-110.0, 50.0], "file": "abyss_height.bin"},
        "vertex_counts": stats,
        "total_vertices": sum(stats.values()),
    }
    with open(os.path.join(OUT_DIR, "world_manifest.json"), "w") as f:
        json.dump(manifest, f, indent=2)
    print(f"[ABYSSAL-V16-PY] DONE — {manifest['total_vertices']:,d} sculpted vertices across {len(stats)} GLBs.")


if __name__ == "__main__":
    main()
