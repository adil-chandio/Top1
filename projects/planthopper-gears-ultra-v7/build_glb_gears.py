#!/usr/bin/env python3
"""MONARCH ULTRA — PLANTHOPPER GEARS asset compiler.
5 bespoke glTF 2.0 .glb assets (SDF marching cubes + spline lofts + prism gears)
into projects/planthopper-gears-ultra-v7/assets_glb/:
  1. nymph_sdf.glb   — Issus coleoptratus NYMPH: SDF body, elytra pads, eyes, antennae,
                       6 legs, AMBER GEAR STRIPS (gear_stripL/R) at the hind coxae
  2. adult_sdf.glb   — adult: crossed wing cases, friction pads (frictionPadL/R), NO gears
  3. gear_hero.glb   — 12-tooth machined hero gear + 10-tooth micro gear (amber; JS sets color)
  4. leaf_garden.glb — curled monstera-ish leaf blade + stem (vein texture applied in JS)
  5. shell_moult.glb — cracked exuvia halves shell_L/shell_R + 4 dropped teeth (tooth0..3)
"""
import sys, os, json, math
sys.path.insert(0, '/home/user/Top1/projects/monarch-cam-hen-egg-ultra-v7')
import numpy as np
from skimage.measure import marching_cubes
import build_glb_assets_v8 as G

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'assets_glb')
os.makedirs(OUT, exist_ok=True)

MAT_BODY  = {'name': 'chitin',      'baseColor': [0.30, 0.285, 0.17, 1.0], 'metallic': 0.18, 'roughness': 0.46}
MAT_WING  = {'name': 'wingpad',     'baseColor': [0.145, 0.155, 0.10, 1.0],'metallic': 0.10, 'roughness': 0.34}
MAT_LEGH  = {'name': 'hindfemur',   'baseColor': [0.27, 0.23, 0.135, 1.0], 'metallic': 0.15, 'roughness': 0.42}
MAT_LEGW  = {'name': 'legchitin',   'baseColor': [0.21, 0.185, 0.115, 1.0],'metallic': 0.12, 'roughness': 0.48}
MAT_GEAR  = {'name': 'ambergear',   'baseColor': [0.83, 0.52, 0.16, 1.0],  'metallic': 0.88, 'roughness': 0.30}
MAT_STEEL = {'name': 'steel',       'baseColor': [0.62, 0.70, 0.80, 1.0],  'metallic': 0.97, 'roughness': 0.18}
MAT_EYE   = {'name': 'eye',         'baseColor': [0.045, 0.030, 0.018, 1.0],'metallic': 0.20, 'roughness': 0.06}
MAT_PAD   = {'name': 'frictionpad', 'baseColor': [0.075, 0.31, 0.295, 1.0],'metallic': 0.05, 'roughness': 0.62}
MAT_SHELL = {'name': 'exuvia',      'baseColor': [0.50, 0.465, 0.335, 1.0],'metallic': 0.05, 'roughness': 0.72}
MAT_LEAF  = {'name': 'leaf',        'baseColor': [0.17, 0.30, 0.135, 1.0], 'metallic': 0.0,  'roughness': 0.58}
MAT_VEIN  = {'name': 'leafvein',    'baseColor': [0.10, 0.17, 0.075, 1.0], 'metallic': 0.0,  'roughness': 0.66}
MAT_SHROUD= {'name': 'leafshroud',  'baseColor': [0.21, 0.35, 0.16, 1.0],  'metallic': 0.0,  'roughness': 0.6}

def sculpt_body(adult, bounds, grid_res, pads_k=0.10):
    x0, x1 = bounds[0]; y0, y1 = bounds[1]; z0, z1 = bounds[2]
    X, Y, Z = np.mgrid[x0:x1:complex(0, grid_res[0]), y0:y1:complex(0, grid_res[1]), z0:z1:complex(0, grid_res[2])]
    d = G.sdf_capsule(X, Y, Z, (-1.32, 0.02, 0), (0.18, 0.14, 0), 0.46, 0.34)          # abdomen
    d = G.smin(d, G.sdf_ellipsoid(X, Y, Z, (-1.50, -0.02, 0), (0.40, 0.30, 0.265)), 0.14)  # rounded rear tip
    d = G.smin(d, G.sdf_ellipsoid(X, Y, Z, (0.44, 0.16, 0), (0.58, 0.45, 0.40)), 0.16)      # pronotum/thorax dome
    d = G.smin(d, G.sdf_ellipsoid(X, Y, Z, (1.06, 0.08, 0), (0.40, 0.33, 0.30)), 0.13)      # head
    d = G.smin(d, G.sdf_ellipsoid(X, Y, Z, (1.38, -0.03, 0), (0.155, 0.135, 0.115)), 0.075) # clypeus beak-snout
    if adult:
        d = G.smin(d, G.sdf_capsule(X, Y, Z, (-1.58, 0.37, 0), (0.70, 0.47, 0), 0.155, 0.085), 0.085)  # wing-case ridge spine
    else:
        d = G.smin(d, G.sdf_ellipsoid(X, Y, Z, (-0.30, 0.30, 0), (0.72, 0.185, 0.315)), pads_k)        # wing-pad mound
    # subtle integument reticulation
    d += 0.006 * np.sin(X * 18.0) * np.cos(Z * 15.0 + Y * 6.0)
    return G.extract_sdf_mesh(d, bounds, smooth_iters=7)

def mesh_node(name, verts, faces, material, normals=None, uvs=None, ao_colors=None, translation=None, rotation=None, gy=None, ao_strength=0.42, uv_scale=None):
    v = np.ascontiguousarray(verts, dtype=np.float32); f = faces.astype(np.uint32)
    n_ = normals if normals is not None else G.compute_vertex_normals(v, f)
    u = uvs if uvs is not None else (G.box_triplanar_uvs(v, n_, scale=uv_scale) if uv_scale else G.spherical_uvs(v))
    a = ao_colors if ao_colors is not None else G.bake_fast_cavity_ao(v, n_, ground_y=gy, strength=ao_strength)
    nd = {'name': name, 'verts': v, 'faces': f, 'normals': n_, 'uvs': u, 'ao_colors': a, 'material': material}
    if translation is not None: nd['translation'] = translation
    if rotation is not None: nd['rotation'] = rotation
    return nd

def merge_vfl(parts):
    """Merge [(verts, faces, uvs_or_None), ...] preserving order; returns (verts, faces, uvs)."""
    offset = 0; vs, fs, us = [], [], []
    for v, f, uv in parts:
        v = v.astype(np.float32); f = f.astype(np.uint32)
        vs.append(v); fs.append(f + offset)
        us.append(uv.astype(np.float32) if uv is not None else G.spherical_uvs(v))
        offset += len(v)
    return np.vstack(vs), np.vstack(fs), np.vstack(us)

def tube(ctrl, r0, r1, n_tub=26, n_rad=10):
    return G.build_tube_spline(ctrl, lambda u: r0 * (1.0 - u) + r1 * u, n_rad, n_tub, True)

def sphere(cx, cy, cz, rx, ry, rz, nw=26, nh=16):
    rings = []
    for i in range(nh + 1):
        phi = math.pi * i / nh
        y = math.cos(phi) * ry
        rr_x = math.sin(phi) * rx; rr_z = math.sin(phi) * rz
        ring = [[cx + rr_x * math.cos(2 * math.pi * j / nw), cy + y, cz + rr_z * math.sin(2 * math.pi * j / nw)] for j in range(nw + 1)]
        rings.append(np.array(ring, dtype=np.float32))
    v, f, uv = G.build_loft(np.array(rings), closed_ring=True, cap_ends=False)
    return v, f, uv

def build_hindfemur():
    v, f, uv = tube([(0.0, 0.0, 0.0), (-0.14, -0.40, 0.02), (-0.42, -0.76, 0.03)], 0.145, 0.088, 30, 14)
    # bulge ring on femur (jumping muscle swell)
    v2, f2, uv2 = tube([(-0.05, -0.18, 0.015), (-0.30, -0.52, 0.025)], 0.175, 0.135, 16, 12)
    return merge_vfl([(v, f, uv), (v2, f2, uv2)])

def build_hindtibia():
    v, f, uv = tube([(-0.42, -0.76, 0.03), (-0.30, -1.10, 0.07), (0.12, -1.36, 0.14)], 0.062, 0.026, 30, 10)
    parts = [(v, f, uv)]
    for i, u in enumerate([0.18, 0.40, 0.62, 0.84]):
        px = np.interp(u, [0, 0.5, 1], [-0.42, -0.30, 0.12])
        py = np.interp(u, [0, 0.5, 1], [-0.76, -1.10, -1.36])
        pz = np.interp(u, [0, 0.5, 1], [0.03, 0.07, 0.14])
        spine, sf, suv = G.build_beveled_box(0.028, 0.075, 0.028, 0.008, center=(px, py, pz))
        parts.append((spine, sf, suv))
    # tarsus claw
    v3, f3, uv3 = tube([(0.12, -1.36, 0.14), (0.24, -1.47, 0.19), (0.27, -1.52, 0.27)], 0.020, 0.008, 14, 8)
    parts.append((v3, f3, uv3))
    return merge_vfl(parts)

def build_front(points, r):
    v, f, uv = tube(points, r, r * 0.55, 18, 8)
    return v, f, uv

def build_coxa():
    v, f, uv = sphere(0, 0, 0, 0.20, 0.185, 0.165)
    return v, f, uv

def build_gear_strip():
    """Arc band + 11 trapezoid teeth, origin at arc centre (coxa pivot), faces +Y/outward."""
    span = math.radians(104)
    R_in, R_out = 0.235, 0.375
    n_seg, rad = 26, 0.052
    rings = []
    for i in range(n_seg):
        th = -span / 2 + span * i / (n_seg - 1)
        c, s = math.cos(th), math.sin(th)
        rings.append(np.array([
            [R_in * c, R_in * s, -rad], [R_out * c, R_out * s, -rad],
            [R_out * c, R_out * s, rad], [R_in * c, R_in * s, rad]], dtype=np.float32))
    v, f, uv = G.build_loft(np.array(rings), closed_ring=True, cap_ends=True)
    parts = [(v, f, uv)]
    teeth = 11
    for i in range(teeth):
        th = -span / 2 + (i + 0.5) * span / teeth
        poly = [(-0.043, R_out - 0.005), (0.043, R_out - 0.005), (0.024, R_out + 0.145), (-0.024, R_out + 0.145)]
        tv, tf = prism_from_pts(poly, rad * 2)
        c, s = math.cos(th), math.sin(th)
        rot = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
        parts.append((tv @ rot.T, tf, None))
    return merge_vfl(parts)

def prism_from_pts(pts2d, depth):
    pts = np.array(pts2d, dtype=np.float64); n = len(pts); d2 = depth / 2.0
    c = pts.mean(axis=0)
    verts = []
    for z in (d2, -d2):
        for (x, y) in pts: verts.append([x, y, z])
    verts.append([c[0], c[1], d2]); verts.append([c[0], c[1], -d2])
    cf, cb = n * 2, n * 2 + 1
    faces = []
    for i in range(n):
        j = (i + 1) % n
        faces.append([cf, i, j])
        faces.append([cb, n + j, n + i])
        faces.append([i, n + i, n + j])
        faces.append([i, n + j, j])
    return np.array(verts, dtype=np.float32), np.array(faces, dtype=np.uint32)

def assemble_bug(adult=False):
    nodes = []
    bounds = ((-1.95, 1.62), (-0.88, 0.86), (-0.80, 0.80))
    vb, fb, nb, uvb = G.extract_sdf_mesh(
        None, bounds) if False else (None, None, None, None)  # placeholder never used
    # Body via SDF
    x0, x1 = bounds[0]; y0, y1 = bounds[1]; z0, z1 = bounds[2]
    X, Y, Z = np.mgrid[x0:x1:88j, y0:y1:44j, z0:z1:44j]
    d = G.sdf_capsule(X, Y, Z, (-1.32, 0.02, 0), (0.18, 0.14, 0), 0.46, 0.34)
    d = G.smin(d, G.sdf_ellipsoid(X, Y, Z, (-1.50, -0.02, 0), (0.40, 0.30, 0.265)), 0.14)
    d = G.smin(d, G.sdf_ellipsoid(X, Y, Z, (0.44, 0.16, 0), (0.58, 0.45, 0.40)), 0.16)
    d = G.smin(d, G.sdf_ellipsoid(X, Y, Z, (1.06, 0.08, 0), (0.40, 0.33, 0.30)), 0.13)
    d = G.smin(d, G.sdf_ellipsoid(X, Y, Z, (1.38, -0.03, 0), (0.155, 0.135, 0.115)), 0.075)
    if adult:
        d = G.smin(d, G.sdf_capsule(X, Y, Z, (-1.58, 0.37, 0), (0.70, 0.47, 0), 0.155, 0.085), 0.085)
    else:
        d = G.smin(d, G.sdf_ellipsoid(X, Y, Z, (-0.30, 0.30, 0), (0.72, 0.185, 0.315)), 0.10)
    d += 0.006 * np.sin(X * 18.0) * np.cos(Z * 15.0 + Y * 6.0)
    vb, fb, nb, uvb = G.extract_sdf_mesh(d, bounds, smooth_iters=7)
    nodes.append(mesh_node('body', vb, fb, MAT_BODY, normals=nb, uvs=G.box_triplanar_uvs(vb, nb, scale=1.1)))
    # Eyes
    for side, sz in (('L', 1), ('R', -1)):
        ev, ef, euv = sphere(1.22, 0.185, sz * 0.205, 0.155, 0.135, 0.125, nw=22, nh=14)
        nodes.append(mesh_node(f'eye_{side}', ev, ef, MAT_EYE, uvs=euv, translation=[0, 0, 0], ao_strength=0.2))
    # Antennae
    for side, sz in (('L', 1), ('R', -1)):
        av, af, auv = tube([(1.30, 0.24, sz * 0.10), (1.52, 0.42, sz * 0.16), (1.66, 0.50, sz * 0.24)], 0.028, 0.010, 12, 6)
        nodes.append(mesh_node(f'antenna_{side}', av, af, MAT_LEGW, uvs=auv))
    # Wing cases (adult) / pads (nymph) — adult: two big crossed elytra
    if adult:
        # left elytron sweeps over right at the tail
        for side, sz, roll in (('L', 1, 0.22), ('R', -1, -0.18)):
            rings = []
            n = 16
            for i in range(n + 1):
                u = i / n
                x = 0.72 - u * 2.28
                halfw = 0.30 * math.sin(math.pi * min(1.0, u * 1.04 + 0.02)) ** 0.8 + 0.018
                yc = 0.50 + math.sin(u * math.pi) * 0.20 - u * 0.34
                thick = 0.046 * (1 - u * 0.7) + 0.012
                ring = []
                for j in range(12):
                    th = 2 * math.pi * j / 12
                    ring.append([x, yc + math.sin(th) * thick, sz * (0.135 + math.cos(th) * halfw) + sz * u * side_overlap(u, sz)])
                rings.append(np.array(ring, dtype=np.float32))
            ev, ef, _ = G.build_loft(np.array(rings), closed_ring=True, cap_ends=True)
            rot = [0.0, 0.0, roll * 0.35]
            nodes.append(mesh_node(f'elytron_{side}', ev, ef, MAT_WING, translation=[0, 0, sz * 0.02]))
    else:
        # nymph: small rounded wing pads (two smooth domes)
        for side, sz in (('L', 1), ('R', -1)):
            pv, pf, puv = sphere(-0.32, 0.415, sz * 0.175, 0.66, 0.155, 0.205, nw=26, nh=14)
            nodes.append(mesh_node(f'wingpad_{side}', pv, pf, MAT_WING, uvs=puv))
    return nodes

def side_overlap(u, sz):
    # elytra cross: L rides over R near the tail tip
    if sz > 0:
        return 0.06 * max(0.0, u - 0.62) / 0.38
    return 0.0

def build_nymph_or_adult(adult):
    nodes = assemble_bug(adult)
    GEAR = not adult
    # Legs: front / mid / hind — mirrored L/R. Hind pair is articulated (coxa pivot at gear strip).
    for side, sz in (('L', 1), ('R', -1)):
        # front leg (coxa at (0.86, -0.18, ±0.34))
        fv, ff, fuv = build_front([(0.88, -0.16, sz * 0.33), (1.06, -0.42, sz * 0.47), (0.98, -0.72, sz * 0.46)], 0.075)
        nodes.append(mesh_node(f'frontfemur_{side}', fv, ff, MAT_LEGW, uvs=fuv))
        fv, ff, fuv = build_front([(0.98, -0.72, sz * 0.46), (0.90, -1.02, sz * 0.44), (0.99, -1.22, sz * 0.42)], 0.045)
        nodes.append(mesh_node(f'fronttibia_{side}', fv, ff, MAT_LEGW, uvs=fuv))
        # mid leg
        mv, mf, muv = build_front([(0.18, -0.22, sz * 0.345), (0.06, -0.52, sz * 0.52), (0.22, -0.86, sz * 0.55)], 0.085)
        nodes.append(mesh_node(f'midfemur_{side}', mv, mf, MAT_LEGW, uvs=muv))
        mv, mf, muv = build_front([(0.22, -0.86, sz * 0.55), (0.30, -1.14, sz * 0.52), (0.24, -1.28, sz * 0.50)], 0.045)
        nodes.append(mesh_node(f'midtibia_{side}', mv, mf, MAT_LEGW, uvs=muv))
        # hind coxa
        cv, cf, cuv = build_coxa()
        nodes.append(mesh_node(f'coxa_{side}', cv, cf, MAT_LEGH, uvs=cuv, translation=[-0.10, -0.16, sz * 0.315]))
        # hind femur (rotates about coxa Z axis in JS)
        hv, hf, huv = build_hindfemur()
        nodes.append(mesh_node(f'hindfemur_{side}', hv, hf, MAT_LEGH, uvs=huv, translation=[-0.10, -0.16, sz * 0.315]))
        hv, hf, huv = build_hindtibia()
        nodes.append(mesh_node(f'hindtibia_{side}', hv, hf, MAT_LEGH, uvs=huv, translation=[-0.10, -0.16, sz * 0.315]))
        # GEAR STRIP (nymph) or FRICTION PAD (adult)
        if GEAR:
            gv, gf, guv = build_gear_strip()
            # nymph: gear arc faces outward/back, mounted on coxa at body side
            nodes.append(mesh_node(f'gear_strip_{side}', gv, gf, MAT_GEAR, uvs=guv,
                                    translation=[-0.115, -0.13, sz * 0.385]))
        else:
            pv, pf, puv = sphere(0, 0, 0, 0.115, 0.055, 0.085, nw=18, nh=10)
            nodes.append(mesh_node(f'friction_pad_{side}', pv, pf, MAT_PAD, uvs=puv,
                                    translation=[-0.125, -0.145, sz * 0.385]))
    return nodes

def build_nymph():
    nodes = build_nymph_or_adult(False)
    sz = G.write_glb(os.path.join(OUT, 'nymph_sdf.glb'), nodes)
    tris = sum(len(n['faces']) for n in nodes)
    print(f"[GLB 1/5] nymph_sdf.glb -> {sz/1024:.1f} KB ({tris} tris)")

def build_adult():
    nodes = build_nymph_or_adult(True)
    sz = G.write_glb(os.path.join(OUT, 'adult_sdf.glb'), nodes)
    tris = sum(len(n['faces']) for n in nodes)
    print(f"[GLB 2/5] adult_sdf.glb -> {sz/1024:.1f} KB ({tris} tris)")

def build_gear_hero():
    nodes = []
    teeth, r_out, r_root = 12, 0.62, 0.45
    step = 2 * math.pi / teeth
    tip_half = step * 0.17      # half-width of tip land
    flank = step * 0.21         # angular width of straight flank zone
    root_half = step * 0.17     # half-width of root land
    pts = []
    for i in range(teeth):
        a = i * step
        # root land from previous flank-end to this flank-start
        a_rl0 = a - step / 2 + root_half
        a_rl1 = a - flank - root_half
        for s in np.linspace(0, 1, 3, endpoint=False):
            ang = a_rl0 + (a_rl1 - a_rl0) * s
            # decamber: root land near r_root
            rr = r_root
            pts.append((rr * math.cos(ang), rr * math.sin(ang)))
        # fillet rise: r_root -> r_out over angular flank zone
        for s in np.linspace(0, 1, 5, endpoint=False):
            t = s
            rr = r_root + (r_out - r_root) * (t * t * (3 - 2 * t))
            ang = a - flank - root_half + t * (flank + root_half - tip_half)
            pts.append((rr * math.cos(ang), rr * math.sin(ang)))
        # tip land
        for s in np.linspace(0, 1, 4, endpoint=False):
            ang = a - tip_half + (2 * tip_half) * s
            pts.append((r_out * math.cos(ang), r_out * math.sin(ang)))
        # fillet fall: r_out -> r_root
        for s in np.linspace(0, 1, 5, endpoint=False):
            t = s
            rr = r_out - (r_out - r_root) * (t * t * (3 - 2 * t))
            ang = a + tip_half + t * (flank + root_half - tip_half)
            pts.append((rr * math.cos(ang), rr * math.sin(ang)))
    # remove consecutive duplicates & ensure CCW order by angle
    clean = []
    for p in pts:
        if not clean or abs(p[0] - clean[-1][0]) + abs(p[1] - clean[-1][1]) > 1e-6:
            clean.append(p)
    v, f = prism_from_pts(clean, 0.24)
    nodes.append(mesh_node('gear12', v, f, MAT_GEAR, ao_strength=0.30))
    hv, hf, huv = sphere(0, 0, 0, 0.150, 0.150, 0.050, nw=26, nh=10)
    hv = hv.astype(np.float32)
    nodes.append(mesh_node('gear_hub', hv, hf, MAT_STEEL, uvs=huv, ao_strength=0.25))
    # decorative concentric timing ring (thin annulus disc)
    ring_r_in, ring_r_out = 0.235, 0.285
    ring_pts = []
    for i in range(64):
        th = 2 * math.pi * i / 64
        ring_pts.append((ring_r_out * math.cos(th), ring_r_out * math.sin(th)))
    # hollow ring approx via two nested discs would need boolean; instead: flat thin ring via lofted torus-ish band
    v2, f2, _ = G.build_loft(np.array([[[ring_r_in * math.cos(t), ring_r_in * math.sin(t), -0.004], [ring_r_out * math.cos(t), ring_r_out * math.sin(t), -0.004], [ring_r_out * math.cos(t), ring_r_out * math.sin(t), 0.004], [ring_r_in * math.cos(t), ring_r_in * math.sin(t), 0.004]] for t in np.linspace(0, 2 * math.pi, 64, endpoint=False)], dtype=np.float32), closed_ring=True, cap_ends=False)
    nodes.append(mesh_node('timing_ring', v2, f2, MAT_STEEL, ao_strength=0.2))
    # 6 lightening holes ring (small dark discs slightly inset, visual)
    for i in range(6):
        th = 2 * math.pi * i / 6 + math.pi / 6
        px, py = 0.36 * math.cos(th), 0.36 * math.sin(th)
        dv, df, duv = sphere(px, py, 0.118, 0.052, 0.052, 0.012, nw=18, nh=8)
        nodes.append(mesh_node(f'bolt_{i}', dv, df, MAT_STEEL, uvs=duv, ao_strength=0.15))
    sz = G.write_glb(os.path.join(OUT, 'gear_hero.glb'), nodes)
    tris = sum(len(n['faces']) for n in nodes)
    print(f"[GLB 3/5] gear_hero.glb -> {sz/1024:.1f} KB ({tris} tris) teeth={teeth} outline_pts={len(clean)}")

def build_leaf():
    nodes = []
    # big curled leaf blade — lofted along a sweeping arc, teardrop cross-section
    n = 22; rings = []
    sweep = 3.6
    for i in range(n + 1):
        u = i / n
        th = u * sweep - 0.4
        R = 1.35
        cx = math.cos(th) * R
        cy = math.sin(th) * R - 0.6
        hw = 0.62 * math.sin(math.pi * min(1.0, u * 1.18 + 0.02)) ** 0.75 + 0.02
        thick = 0.045 + 0.05 * math.sin(math.pi * u)
        # ring in plane perpendicular-ish to sweep, tilted
        ring = []
        for j in range(18):
            a2 = 2 * math.pi * j / 18
            ring.append([cx + math.sin(a2) * hw * 0.35, cy + math.cos(a2) * thick, math.sin(a2) * hw])
        rings.append(np.array(ring, dtype=np.float32))
    v, f, _ = G.build_loft(np.array(rings), closed_ring=True, cap_ends=True)
    nodes.append(mesh_node('leaf_blade', v, f, MAT_LEAF, ao_strength=0.35))
    # center midrib tube along same arc
    ctrl = []
    for i in range(8):
        u = i / 7
        th = u * sweep - 0.4
        R = 1.35
        ctrl.append([math.cos(th) * R, math.sin(th) * R - 0.6, 0.0])
    mv, mf, muv = tube(ctrl, 0.055, 0.028, 30, 10)
    nodes.append(mesh_node('leaf_midrib', mv, mf, MAT_VEIN, uvs=muv, ao_strength=0.3))
    # stem
    sv, sf, suv = tube([[1.32, 0.62, 0.0], [1.05, 1.35, -0.15], [0.55, 2.15, -0.35]], 0.075, 0.045, 18, 10)
    nodes.append(mesh_node('leaf_stem', sv, sf, MAT_SHROUD, uvs=suv, ao_strength=0.4))
    sz = G.write_glb(os.path.join(OUT, 'leaf_garden.glb'), nodes)
    tris = sum(len(nd['faces']) for nd in nodes)
    print(f"[GLB 4/5] leaf_garden.glb -> {sz/1024:.1f} KB ({tris} tris)")

def build_shell():
    nodes = []
    # two cracked exuvia halves — half-ellipsoid shells with jagged rim (visual only)
    for side, nm in ((1, 'shell_L'), (-1, 'shell_R')):
        rings = []
        n = 14
        for i in range(n + 1):
            u = i / n
            phi = math.pi * u * 0.62
            y = math.cos(phi) * 0.78
            rr = math.sin(phi)
            ring = []
            for j in range(26):
                th = math.pi * j / 25
                # cracked jagged rim: modulate near the opening edge (phi max)
                jag = 1.0 + (0.16 * math.sin(j * 2.7 + side * 1.3) + 0.07 * math.sin(j * 6.1 + 0.7)) * smoothstep(0.62, 1.0, u)
                if side > 0:
                    a3 = th
                else:
                    a3 = th + math.pi
                ring.append([rr * 1.15 * math.cos(a3) * jag, y, rr * 0.82 * math.sin(a3) * jag])
            rings.append(np.array(ring, dtype=np.float32))
        v, f, _ = G.build_loft(np.array(rings), closed_ring=True, cap_ends=False)
        nodes.append(mesh_node(nm, v, f, MAT_SHELL, ao_strength=0.5))
    # 4 dropped nymph teeth (amber) for cannon-es drop test
    tooth_pts = [(-0.05, 0.0), (0.05, 0.0), (0.028, 0.155), (-0.028, 0.155)]
    for i in range(4):
        tv, tf = prism_from_pts(tooth_pts, 0.085)
        nodes.append(mesh_node(f'tooth{i}', tv, tf, MAT_GEAR, translation=[0.4 - i * 0.27, 0.02, 0.35 - (i // 2) * 0.55], ao_strength=0.25))
    sz = G.write_glb(os.path.join(OUT, 'shell_moult.glb'), nodes)
    tris = sum(len(nd['faces']) for nd in nodes)
    print(f"[GLB 5/5] shell_moult.glb -> {sz/1024:.1f} KB ({tris} tris)")

def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)

if __name__ == '__main__':
    build_nymph(); build_adult(); build_gear_hero(); build_leaf(); build_shell()
    print('[GLB] all 5 assets compiled into', OUT)
