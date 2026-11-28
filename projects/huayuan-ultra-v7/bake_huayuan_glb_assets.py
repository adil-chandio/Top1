#!/usr/bin/env python3
"""
Bake 5 Custom Binary glTF 2.0 (.glb) PBR Assets for Huayuan V7.0 Autonomous Ultra Monarch.
Every generated asset is a standards-compliant binary glTF 2.0 (.glb) with:
  - Indexed triangle meshes (POSITION, NORMAL, TEXCOORD_0)
  - Embedded PNG baseColorTexture + normalTexture (via Pillow / NumPy)
  - Metallic-Roughness PBR materials + named hierarchical nodes for physical animation!

Output directory (gitignored):
  exports/huayuan-ultra-v7/assets/
    1. huayuan_shale_quarry_pavilion.glb
    2. huayuan_fossil_slab_split.glb
    3. field_stereomicroscope_rig.glb
    4. cambrian_sponge_reef_cluster.glb
    5. cambrian_trilobite_arthropod.glb
"""
from __future__ import annotations

import io
import json
import math
import os
import struct
from typing import Any

import numpy as np
from PIL import Image, ImageDraw

OUT_DIR = "/home/user/Top1/exports/huayuan-ultra-v7/assets"


# =============================================================================
# 1. PROCEDURAL PBR TEXTURE & NORMAL MAP GENERATORS (EMBEDDED PNG BYTES)
# =============================================================================
def _height_to_normal_png(height: np.ndarray, strength: float = 2.5) -> bytes:
    """Convert [0..1] float heightmap into tangent-space normal map PNG bytes."""
    gy, gx = np.gradient(height.astype(np.float32))
    nx = -gx * strength
    ny = -gy * strength
    nz = np.ones_like(nx)
    inv = 1.0 / np.maximum(1e-6, np.sqrt(nx * nx + ny * ny + nz * nz))
    rgb = np.stack(
        [
            np.clip((nx * inv * 0.5 + 0.5) * 255.0, 0, 255),
            np.clip((ny * inv * 0.5 + 0.5) * 255.0, 0, 255),
            np.clip((nz * inv * 0.5 + 0.5) * 255.0, 0, 255),
        ],
        axis=-1,
    ).astype(np.uint8)
    buf = io.BytesIO()
    Image.fromarray(rgb, mode="RGB").save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def _rgb_to_png(rgb: np.ndarray) -> bytes:
    buf = io.BytesIO()
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), mode="RGB").save(
        buf, format="PNG", optimize=True
    )
    return buf.getvalue()


def make_shale_textures(size: int = 512, seed: int = 51201) -> tuple[bytes, bytes]:
    """Laminated Huayuan carbonaceous black-slate shale albedo + bedding normal map."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:size, 0:size].astype(np.float32) / float(size)
    # Fine horizontal sedimentary laminae + subtle diagonal cleavage + mineral mica flecks
    lam = (
        0.45 * np.sin(y * math.pi * 46.0 + 1.8 * np.sin(x * math.pi * 4.0))
        + 0.25 * np.sin(y * math.pi * 112.0 + 0.9 * np.cos(x * math.pi * 8.0))
        + 0.20 * np.sin((x * 3.0 + y * 9.0) * math.pi * 6.0)
    )
    grain = rng.normal(0.0, 0.16, (size, size)).astype(np.float32)
    h = 0.5 + 0.28 * lam + grain
    h = np.clip(h, 0.0, 1.0)

    # Dark wet-graphite Huayuan black shale (base ~ #24292E .. #3A4046 + subtle ochre weathering)
    base = np.zeros((size, size, 3), dtype=np.float32)
    base[..., 0] = 38.0 + 26.0 * h + 8.0 * np.maximum(0.0, np.sin(x * 19.0 + y * 7.0))
    base[..., 1] = 42.0 + 28.0 * h + 5.0 * np.maximum(0.0, np.sin(x * 19.0 + y * 7.0))
    base[..., 2] = 47.0 + 30.0 * h
    # Fine pyrite/quartz micro-specks
    specks = rng.random((size, size)) > 0.9965
    base[specks] = np.array([158.0, 142.0, 108.0], dtype=np.float32)
    return _rgb_to_png(base), _height_to_normal_png(h, strength=3.4)


def make_wood_textures(size: int = 256, seed: int = 4402) -> tuple[bytes, bytes]:
    """Weathered oak/cedar quarry timber & examination bench grain."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:size, 0:size].astype(np.float32) / float(size)
    rings = np.sin((x * 18.0 + 0.35 * np.sin(y * 12.0)) * math.pi * 2.0)
    fibers = rng.normal(0.0, 0.08, (size, size)).astype(np.float32)
    h = np.clip(0.5 + 0.28 * rings + fibers, 0.0, 1.0)
    rgb = np.zeros((size, size, 3), dtype=np.float32)
    rgb[..., 0] = 88.0 + 42.0 * h
    rgb[..., 1] = 63.0 + 31.0 * h
    rgb[..., 2] = 43.0 + 21.0 * h
    return _rgb_to_png(rgb), _height_to_normal_png(h, strength=2.0)


def make_sponge_textures(size: int = 256, seed: int = 7719) -> tuple[bytes, bytes]:
    """Organic porous Cambrian sponge (*Vauxia* / *Hazelia*) spicule lattice."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:size, 0:size].astype(np.float32) / float(size)
    lattice = (
        np.sin(x * math.pi * 28.0) * np.sin(y * math.pi * 34.0)
        + 0.45 * np.cos((x + y) * math.pi * 20.0)
    )
    pores = rng.normal(0.0, 0.14, (size, size)).astype(np.float32)
    h = np.clip(0.52 + 0.30 * lattice + pores, 0.0, 1.0)
    rgb = np.zeros((size, size, 3), dtype=np.float32)
    # Warm reef ochre-coral-amber porous tissue that reads richly under aquamarine/indigo water
    rgb[..., 0] = 152.0 + 58.0 * h - 22.0 * y
    rgb[..., 1] = 118.0 + 48.0 * h - 10.0 * y
    rgb[..., 2] = 86.0 + 36.0 * h + 14.0 * y
    return _rgb_to_png(rgb), _height_to_normal_png(h, strength=3.0)


def make_chitin_textures(size: int = 256, seed: int = 8821) -> tuple[bytes, bytes]:
    """Cambrian trilobite mineralized dorsal carapace & fossilized carbon-film texture."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:size, 0:size].astype(np.float32) / float(size)
    bands = 0.5 + 0.32 * np.sin(y * math.pi * 24.0) + rng.normal(0.0, 0.07, (size, size))
    h = np.clip(bands, 0.0, 1.0).astype(np.float32)
    rgb = np.zeros((size, size, 3), dtype=np.float32)
    rgb[..., 0] = 96.0 + 48.0 * h
    rgb[..., 1] = 84.0 + 42.0 * h
    rgb[..., 2] = 62.0 + 28.0 * h
    return _rgb_to_png(rgb), _height_to_normal_png(h, strength=2.2)


def make_scale_bar_png() -> bytes:
    """Crisp paleontological 10mm black-and-ivory metric scale bar texture."""
    img = Image.new("RGB", (512, 128), (24, 26, 28))
    dr = ImageDraw.Draw(img)
    # Alternating 1mm black/ivory checkerboard ticks across top half
    for i in range(10):
        col = (234, 228, 212) if i % 2 == 0 else (30, 32, 35)
        dr.rectangle([36 + i * 44, 18, 36 + (i + 1) * 44, 62], fill=col)
    dr.rectangle([36, 18, 476, 62], outline=(198, 164, 92), width=3)
    # Brass calibration bar across bottom
    dr.rectangle([36, 78, 476, 94], fill=(196, 158, 78))
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


# =============================================================================
# 2. PARAMETRIC GEOMETRY PRIMITIVES (INDEXED TRIANGLES WITH SMOOTH/FLAT NORMALS)
# =============================================================================
class MeshData:
    def __init__(self) -> None:
        self.pos: list[np.ndarray] = []
        self.nrm: list[np.ndarray] = []
        self.uv: list[np.ndarray] = []
        self.idx: list[np.ndarray] = []
        self.v_offset = 0

    def append(self, pos: np.ndarray, nrm: np.ndarray, uv: np.ndarray, idx: np.ndarray) -> None:
        pos = np.asarray(pos, dtype=np.float32)
        nrm = np.asarray(nrm, dtype=np.float32)
        uv = np.asarray(uv, dtype=np.float32)
        idx = np.asarray(idx, dtype=np.uint32) + self.v_offset
        self.pos.append(pos)
        self.nrm.append(nrm)
        self.uv.append(uv)
        self.idx.append(idx)
        self.v_offset += pos.shape[0]

    def finalize(self) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
        return (
            np.vstack(self.pos).astype(np.float32),
            np.vstack(self.nrm).astype(np.float32),
            np.vstack(self.uv).astype(np.float32),
            np.concatenate(self.idx).astype(np.uint32),
        )


def add_box(
    md: MeshData,
    center: tuple[float, float, float],
    size: tuple[float, float, float],
    uv_scale: float = 1.0,
    rot_y: float = 0.0,
    rot_z: float = 0.0,
) -> None:
    cx, cy, cz = center
    hx, hy, hz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
    faces = [
        # normal, 4 corners
        ((0, 0, 1), [(-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)]),
        ((0, 0, -1), [(hx, -hy, -hz), (-hx, -hy, -hz), (-hx, hy, -hz), (hx, hy, -hz)]),
        ((0, 1, 0), [(-hx, hy, hz), (hx, hy, hz), (hx, hy, -hz), (-hx, hy, -hz)]),
        ((0, -1, 0), [(-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (-hx, -hy, hz)]),
        ((1, 0, 0), [(hx, -hy, hz), (hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz)]),
        ((-1, 0, 0), [(-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz), (-hx, hy, -hz)]),
    ]
    cy_r, sy_r = math.cos(rot_y), math.sin(rot_y)
    cz_r, sz_r = math.cos(rot_z), math.sin(rot_z)

    def _rot(vx: float, vy: float, vz: float) -> tuple[float, float, float]:
        x1, y1 = vx * cz_r - vy * sz_r, vx * sz_r + vy * cz_r
        x2, z2 = x1 * cy_r + vz * sy_r, -x1 * sy_r + vz * cy_r
        return x2, y1, z2

    pos, nrm, uv, idx = [], [], [], []
    for fi, (fn, corners) in enumerate(faces):
        rn = _rot(*fn)
        for c in corners:
            rx, ry, rz = _rot(*c)
            pos.append([cx + rx, cy + ry, cz + rz])
            nrm.append(list(rn))
        uv.extend([[0, 0], [uv_scale, 0], [uv_scale, uv_scale], [0, uv_scale]])
        b = fi * 4
        idx.extend([b, b + 1, b + 2, b, b + 2, b + 3])
    md.append(np.array(pos), np.array(nrm), np.array(uv), np.array(idx))


def add_loft_tube(
    md: MeshData,
    spine: list[tuple[float, float, float]],
    radii: list[tuple[float, float]],
    radial_segs: int = 16,
    cap_ends: bool = True,
    flute_amp: float = 0.0,
    flute_freq: int = 6,
    uv_tile: tuple[float, float] = (1.0, 1.0),
) -> None:
    """Smooth parametric tube/loft along arbitrary 3D spine with elliptical/fluted radii."""
    pts = np.asarray(spine, dtype=np.float32)
    n_rings = len(pts)
    tangents = np.zeros_like(pts)
    tangents[0] = pts[1] - pts[0]
    tangents[-1] = pts[-1] - pts[-2]
    if n_rings > 2:
        tangents[1:-1] = pts[2:] - pts[:-2]
    tangents /= np.maximum(1e-6, np.linalg.norm(tangents, axis=1, keepdims=True))

    pos, uv = [], []
    up_ref = np.array([0.0, 1.0, 0.0], dtype=np.float32)
    if abs(float(np.dot(tangents[0], up_ref))) > 0.92:
        up_ref = np.array([0.0, 0.0, 1.0], dtype=np.float32)

    for i in range(n_rings):
        t = tangents[i]
        if abs(float(np.dot(t, up_ref))) > 0.95:
            up_ref = np.array([1.0, 0.0, 0.0], dtype=np.float32)
        b1 = np.cross(t, up_ref)
        b1 /= max(1e-6, float(np.linalg.norm(b1)))
        b2 = np.cross(b1, t)
        rx, rz = radii[i]
        v_coord = (i / max(1, n_rings - 1)) * uv_tile[1]
        for j in range(radial_segs + 1):
            ang = (j / radial_segs) * math.pi * 2.0
            flute = 1.0 + flute_amp * math.sin(ang * flute_freq + i * 0.35)
            p = pts[i] + b1 * (math.cos(ang) * rx * flute) + b2 * (math.sin(ang) * rz * flute)
            pos.append(p)
            uv.append([(j / radial_segs) * uv_tile[0], v_coord])

    pos_arr = np.asarray(pos, dtype=np.float32)
    uv_arr = np.asarray(uv, dtype=np.float32)
    idx = []
    stride = radial_segs + 1
    for i in range(n_rings - 1):
        for j in range(radial_segs):
            a = i * stride + j
            b = a + 1
            c = (i + 1) * stride + j
            d = c + 1
            idx.extend([a, c, b, b, c, d])

    # Compute smooth vertex normals
    nrm_arr = np.zeros_like(pos_arr)
    idx_arr = np.asarray(idx, dtype=np.uint32)
    tris = idx_arr.reshape(-1, 3)
    v0, v1, v2 = pos_arr[tris[:, 0]], pos_arr[tris[:, 1]], pos_arr[tris[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    for k in range(3):
        np.add.at(nrm_arr, tris[:, k], fn)
    nrm_arr /= np.maximum(1e-6, np.linalg.norm(nrm_arr, axis=1, keepdims=True))
    md.append(pos_arr, nrm_arr, uv_arr, idx_arr)

    if cap_ends:
        for end_i, flip in ((0, True), (n_rings - 1, False)):
            c_pt = pts[end_i]
            n_vec = -tangents[end_i] if flip else tangents[end_i]
            ring_start = end_i * stride
            cap_pos = [c_pt] + [pos_arr[ring_start + j] for j in range(radial_segs)]
            cap_nrm = [n_vec] * (radial_segs + 1)
            cap_uv = [[0.5, 0.5]] + [
                [0.5 + 0.5 * math.cos(2 * math.pi * j / radial_segs),
                 0.5 + 0.5 * math.sin(2 * math.pi * j / radial_segs)]
                for j in range(radial_segs)
            ]
            cap_idx = []
            for j in range(radial_segs):
                jn = (j + 1) % radial_segs
                if flip:
                    cap_idx.extend([0, 1 + jn, 1 + j])
                else:
                    cap_idx.extend([0, 1 + j, 1 + jn])
            md.append(np.array(cap_pos), np.array(cap_nrm), np.array(cap_uv), np.array(cap_idx))


def add_shale_slab_mesh(
    md: MeshData,
    width: float,
    depth: float,
    thickness: float,
    y_base: float,
    is_upper: bool = False,
    seed: int = 101,
) -> None:
    """Sculpted 3D laminated black-shale rock block with organic polygonal edge & fracture relief."""
    nx, nz = 44, 34
    xs = np.linspace(-width * 0.5, width * 0.5, nx)
    zs = np.linspace(-depth * 0.5, depth * 0.5, nz)

    def cleavage_h(x: float, z: float) -> float:
        # Realistic stepped bedding ripple matched identically between lower bed & upper counterpart!
        step = 0.0022 * math.tanh(4.5 * math.sin(x * 11.0 + z * 5.0))
        ripple = 0.0014 * math.sin(x * 26.0 + 0.7 * math.cos(z * 19.0))
        return step + ripple

    def edge_mask(x: float, z: float) -> tuple[float, float]:
        ang = math.atan2(z, x)
        irr = 1.0 + 0.08 * math.sin(ang * 5.0 + 0.7) + 0.05 * math.cos(ang * 9.0 - 0.4)
        return x * irr, z * irr

    top_grid = np.zeros((nz, nx, 3), dtype=np.float32)
    bot_grid = np.zeros((nz, nx, 3), dtype=np.float32)
    uv_grid = np.zeros((nz, nx, 2), dtype=np.float32)

    for iz, zv in enumerate(zs):
        for ix, xv in enumerate(xs):
            ex, ez = edge_mask(float(xv), float(zv))
            ch = cleavage_h(ex, ez)
            if not is_upper:
                # Lower bed: flat quarry bottom, sculpted cleavage top
                by = y_base
                ty = y_base + thickness + ch
            else:
                # Upper counterpart: bottom matches lower cleavage face seamlessly, rugged weathered top!
                by = y_base + ch
                ty = y_base + thickness + 0.0035 * math.sin(ex * 15.0 - ez * 11.0)
            top_grid[iz, ix] = [ex, ty, ez]
            bot_grid[iz, ix] = [ex, by, ez]
            uv_grid[iz, ix] = [(ix / (nx - 1)) * 2.0, (iz / (nz - 1)) * 1.6]

    def _emit_surface(grid: np.ndarray, flip: bool) -> None:
        p = grid.reshape(-1, 3)
        u = uv_grid.reshape(-1, 2)
        idx = []
        for iz in range(nz - 1):
            for ix in range(nx - 1):
                a = iz * nx + ix
                b = a + 1
                c = (iz + 1) * nx + ix
                d = c + 1
                if not flip:
                    idx.extend([a, c, b, b, c, d])
                else:
                    idx.extend([a, b, c, b, d, c])
        idx_arr = np.asarray(idx, dtype=np.uint32)
        nrm = np.zeros_like(p)
        tris = idx_arr.reshape(-1, 3)
        fn = np.cross(p[tris[:, 1]] - p[tris[:, 0]], p[tris[:, 2]] - p[tris[:, 0]])
        for k in range(3):
            np.add.at(nrm, tris[:, k], fn)
        nrm /= np.maximum(1e-6, np.linalg.norm(nrm, axis=1, keepdims=True))
        md.append(p, nrm, u, idx_arr)

    _emit_surface(top_grid, flip=False)
    _emit_surface(bot_grid, flip=True)

    # Stitch perimeter rock walls with stepped sedimentary laminae
    perim = (
        [(0, ix) for ix in range(nx)]
        + [(iz, nx - 1) for iz in range(1, nz)]
        + [(nz - 1, ix) for ix in range(nx - 2, -1, -1)]
        + [(iz, 0) for iz in range(nz - 2, 0, -1)]
    )
    perim.append(perim[0])
    w_pos, w_uv, w_idx = [], [], []
    for k, (iz, ix) in enumerate(perim):
        tp = top_grid[iz, ix]
        bp = bot_grid[iz, ix]
        w_pos.extend([tp, bp])
        u_c = (k / len(perim)) * 6.0
        w_uv.extend([[u_c, 1.0], [u_c, 0.0]])
        if k < len(perim) - 1:
            b = k * 2
            w_idx.extend([b, b + 1, b + 2, b + 2, b + 1, b + 3])
    wp = np.asarray(w_pos, dtype=np.float32)
    wi = np.asarray(w_idx, dtype=np.uint32)
    wn = np.zeros_like(wp)
    tris = wi.reshape(-1, 3)
    fn = np.cross(wp[tris[:, 1]] - wp[tris[:, 0]], wp[tris[:, 2]] - wp[tris[:, 0]])
    for k in range(3):
        np.add.at(wn, tris[:, k], fn)
    wn /= np.maximum(1e-6, np.linalg.norm(wn, axis=1, keepdims=True))
    md.append(wp, wn, np.asarray(w_uv, dtype=np.float32), wi)


# =============================================================================
# 3. BINARY glTF 2.0 (.glb) SERIALIZER
# =============================================================================
class GlbBuilder:
    def __init__(self) -> None:
        self.bin = bytearray()
        self.buffer_views: list[dict[str, Any]] = []
        self.accessors: list[dict[str, Any]] = []
        self.images: list[dict[str, Any]] = []
        self.textures: list[dict[str, Any]] = []
        self.materials: list[dict[str, Any]] = []
        self.meshes: list[dict[str, Any]] = []
        self.nodes: list[dict[str, Any]] = []

    def _append_bytes(self, data: bytes, target: int | None = None) -> int:
        while len(self.bin) % 4 != 0:
            self.bin.append(0)
        offset = len(self.bin)
        self.bin.extend(data)
        bv: dict[str, Any] = {"buffer": 0, "byteOffset": offset, "byteLength": len(data)}
        if target is not None:
            bv["target"] = target
        idx = len(self.buffer_views)
        self.buffer_views.append(bv)
        return idx

    def add_png_texture(self, png_bytes: bytes) -> int:
        bv_idx = self._append_bytes(png_bytes)
        img_idx = len(self.images)
        self.images.append({"bufferView": bv_idx, "mimeType": "image/png"})
        tex_idx = len(self.textures)
        self.textures.append({"sampler": 0, "source": img_idx})
        return tex_idx

    def add_material(
        self,
        name: str,
        base_color: tuple[float, float, float, float] = (1.0, 1.0, 1.0, 1.0),
        metallic: float = 0.0,
        roughness: float = 0.85,
        base_tex: int | None = None,
        normal_tex: int | None = None,
        normal_scale: float = 1.0,
        emissive: tuple[float, float, float] | None = None,
        double_sided: bool = False,
    ) -> int:
        pbr: dict[str, Any] = {
            "baseColorFactor": list(base_color),
            "metallicFactor": metallic,
            "roughnessFactor": roughness,
        }
        if base_tex is not None:
            pbr["baseColorTexture"] = {"index": base_tex}
        mat: dict[str, Any] = {
            "name": name,
            "pbrMetallicRoughness": pbr,
            "doubleSided": double_sided,
        }
        if normal_tex is not None:
            mat["normalTexture"] = {"index": normal_tex, "scale": normal_scale}
        if emissive is not None:
            mat["emissiveFactor"] = list(emissive)
        idx = len(self.materials)
        self.materials.append(mat)
        return idx

    def add_mesh_node(
        self,
        name: str,
        md: MeshData,
        material_idx: int,
        translation: tuple[float, float, float] = (0.0, 0.0, 0.0),
    ) -> int:
        pos, nrm, uv, idx = md.finalize()
        bv_pos = self._append_bytes(pos.tobytes(), target=34962)
        bv_nrm = self._append_bytes(nrm.tobytes(), target=34962)
        bv_uv = self._append_bytes(uv.tobytes(), target=34962)
        bv_idx = self._append_bytes(idx.tobytes(), target=34963)

        acc_pos = len(self.accessors)
        self.accessors.append(
            {
                "bufferView": bv_pos,
                "componentType": 5126,
                "count": int(pos.shape[0]),
                "type": "VEC3",
                "min": pos.min(axis=0).tolist(),
                "max": pos.max(axis=0).tolist(),
            }
        )
        acc_nrm = len(self.accessors)
        self.accessors.append(
            {
                "bufferView": bv_nrm,
                "componentType": 5126,
                "count": int(nrm.shape[0]),
                "type": "VEC3",
            }
        )
        acc_uv = len(self.accessors)
        self.accessors.append(
            {
                "bufferView": bv_uv,
                "componentType": 5126,
                "count": int(uv.shape[0]),
                "type": "VEC2",
            }
        )
        acc_idx = len(self.accessors)
        self.accessors.append(
            {
                "bufferView": bv_idx,
                "componentType": 5125,
                "count": int(idx.shape[0]),
                "type": "SCALAR",
            }
        )

        mesh_idx = len(self.meshes)
        self.meshes.append(
            {
                "name": f"{name}_Mesh",
                "primitives": [
                    {
                        "attributes": {
                            "POSITION": acc_pos,
                            "NORMAL": acc_nrm,
                            "TEXCOORD_0": acc_uv,
                        },
                        "indices": acc_idx,
                        "material": material_idx,
                    }
                ],
            }
        )
        node_idx = len(self.nodes)
        node_obj: dict[str, Any] = {"name": name, "mesh": mesh_idx}
        if any(abs(v) > 1e-7 for v in translation):
            node_obj["translation"] = list(translation)
        self.nodes.append(node_obj)
        return node_idx

    def save(self, path: str, root_nodes: list[int]) -> int:
        while len(self.bin) % 4 != 0:
            self.bin.append(0)
        gltf: dict[str, Any] = {
            "asset": {"version": "2.0", "generator": "Monarch-Ultra-V7-GLB-Baker"},
            "scene": 0,
            "scenes": [{"name": "Scene", "nodes": root_nodes}],
            "nodes": self.nodes,
            "meshes": self.meshes,
            "materials": self.materials,
            "accessors": self.accessors,
            "bufferViews": self.buffer_views,
            "buffers": [{"byteLength": len(self.bin)}],
        }
        if self.textures:
            gltf["samplers"] = [
                {"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}
            ]
            gltf["images"] = self.images
            gltf["textures"] = self.textures

        json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
        while len(json_bytes) % 4 != 0:
            json_bytes += b" "

        total_len = 12 + 8 + len(json_bytes) + 8 + len(self.bin)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as f:
            f.write(struct.pack("<III", 0x46546C67, 2, total_len))
            f.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
            f.write(json_bytes)
            f.write(struct.pack("<II", len(self.bin), 0x004E4942))
            f.write(self.bin)
        return total_len


# =============================================================================
# 4. BUILD ALL 5 CUSTOM HUAYUAN V7 BINARY .GLB ASSETS
# =============================================================================
def bake_quarry_pavilion(shale_alb: bytes, shale_nrm: bytes, wood_alb: bytes, wood_nrm: bytes) -> str:
    b = GlbBuilder()
    t_shale_a = b.add_png_texture(shale_alb)
    t_shale_n = b.add_png_texture(shale_nrm)
    t_wood_a = b.add_png_texture(wood_alb)
    t_wood_n = b.add_png_texture(wood_nrm)

    m_wood = b.add_material("WeatheredTimber", (0.95, 0.90, 0.84, 1.0), 0.02, 0.84, t_wood_a, t_wood_n, 1.1)
    m_canvas = b.add_material("FieldCanvasTarpaulin", (0.76, 0.73, 0.65, 1.0), 0.0, 0.92, double_sided=True)
    m_shale = b.add_material("HuayuanQuarryShale", (0.86, 0.88, 0.90, 1.0), 0.06, 0.78, t_shale_a, t_shale_n, 1.4)
    m_iron = b.add_material("ForgedBracketIron", (0.22, 0.23, 0.25, 1.0), 0.82, 0.42)

    # 1. Heavy Oak Field Examination Table (top at y = 0.86m) + Shelter Timber Frame + Specimen Crates
    md_wood = MeshData()
    add_box(md_wood, (0.0, 0.84, 0.0), (1.75, 0.055, 0.96), uv_scale=2.2)  # tabletop
    for lx in (-0.76, 0.76):
        for lz in (-0.38, 0.38):
            add_box(md_wood, (lx, 0.41, lz), (0.075, 0.82, 0.075), uv_scale=1.5)
    add_box(md_wood, (0.0, 0.22, -0.38), (1.48, 0.05, 0.05), uv_scale=1.6)
    add_box(md_wood, (0.0, 0.22, 0.38), (1.48, 0.05, 0.05), uv_scale=1.6)
    #Specimen sample crates beside table
    add_box(md_wood, (1.28, 0.22, -0.35), (0.58, 0.44, 0.46), uv_scale=1.2, rot_y=0.18)
    add_box(md_wood, (-1.32, 0.18, -0.45), (0.52, 0.36, 0.42), uv_scale=1.2, rot_y=-0.22)
    # Timber quarry canopy posts & rafters behind scientist
    for px in (-2.15, 2.15):
        for pz in (-1.65, 1.15):
            add_box(md_wood, (px, 1.38, pz), (0.11, 2.76, 0.11), uv_scale=2.4)
    add_box(md_wood, (0.0, 2.68, -1.65), (4.55, 0.10, 0.11), uv_scale=3.0)
    add_box(md_wood, (0.0, 2.86, 1.15), (4.55, 0.10, 0.11), uv_scale=3.0)
    for rx in np.linspace(-2.05, 2.05, 6):
        add_box(md_wood, (float(rx), 2.82, -0.25), (0.07, 0.08, 3.15), uv_scale=2.0)

    # 2. Pitched expedition canvas canopy
    md_canvas = MeshData()
    add_box(md_canvas, (0.0, 2.90, -0.25), (4.68, 0.025, 3.28), uv_scale=1.0)

    # 3. Terraced Hunan Black-Shale Quarry Cliff Steps behind shelter
    md_shale = MeshData()
    terraces = [
        ((0.0, 0.35, -3.55), (8.6, 0.75, 1.45)),
        ((-0.3, 1.05, -4.35), (9.4, 0.85, 1.65)),
        ((0.2, 1.88, -5.20), (10.5, 1.05, 1.85)),
        ((-0.2, 2.85, -6.10), (11.6, 1.25, 2.10)),
        ((1.35, 0.16, 0.45), (0.64, 0.32, 0.52)),  # spare shale block near bench
    ]
    for c_xyz, sz_xyz in terraces:
        add_shale_slab_mesh(
            md_shale, sz_xyz[0], sz_xyz[2], sz_xyz[1], c_xyz[1] - sz_xyz[1] * 0.5
        )
        # Offset X/Z on last added vertices
        md_shale.pos[-3][:, 0] += c_xyz[0]
        md_shale.pos[-3][:, 2] += c_xyz[2]
        md_shale.pos[-2][:, 0] += c_xyz[0]
        md_shale.pos[-2][:, 2] += c_xyz[2]
        md_shale.pos[-1][:, 0] += c_xyz[0]
        md_shale.pos[-1][:, 2] += c_xyz[2]

    # 4. Iron corner braces on table
    md_iron = MeshData()
    for lx in (-0.76, 0.76):
        for lz in (-0.38, 0.38):
            add_box(md_iron, (lx, 0.80, lz), (0.095, 0.06, 0.095))

    roots = [
        b.add_mesh_node("Quarry_Timber_And_Table", md_wood, m_wood),
        b.add_mesh_node("Quarry_Canvas_Canopy", md_canvas, m_canvas),
        b.add_mesh_node("Quarry_Shale_Terraces", md_shale, m_shale),
        b.add_mesh_node("Quarry_Iron_Hardware", md_iron, m_iron),
    ]
    out_p = os.path.join(OUT_DIR, "huayuan_shale_quarry_pavilion.glb")
    b.save(out_p, roots)
    return out_p


def bake_fossil_slab_split(
    shale_alb: bytes, shale_nrm: bytes, chitin_alb: bytes, chitin_nrm: bytes
) -> str:
    """
    Splitting Huayuan Black-Shale Fossil Slab with true 3D relief Cambrian arthropod
    AND separate 3D carbonized Optic Neuropils + Ventral Ganglionic Nerve Cord!
    """
    b = GlbBuilder()
    t_shale_a = b.add_png_texture(shale_alb)
    t_shale_n = b.add_png_texture(shale_nrm)
    t_chit_a = b.add_png_texture(chitin_alb)
    t_chit_n = b.add_png_texture(chitin_nrm)

    m_shale = b.add_material(
        "HuayuanBlackShaleMatrix", (0.76, 0.79, 0.83, 1.0), 0.08, 0.72, t_shale_a, t_shale_n, 1.5
    )
    m_fossil = b.add_material(
        "CarbonizedFossilCuticle", (0.58, 0.54, 0.48, 1.0), 0.32, 0.44, t_chit_a, t_chit_n, 1.2
    )
    m_nerve = b.add_material(
        "CarbonizedNervousTissue",
        (0.96, 0.73, 0.26, 1.0),
        0.38,
        0.32,
        emissive=(0.18, 0.11, 0.02),
    )

    # 1. Lower Shale Bed (0.42m x 0.30m x 0.036m, top cleavage plane at y ~ 0.036m)
    md_lower = MeshData()
    add_shale_slab_mesh(md_lower, 0.42, 0.30, 0.036, 0.0, is_upper=False)

    # 2. Upper Counterpart Plate (sits flush at y = 0.036m before chisel split!)
    md_upper = MeshData()
    add_shale_slab_mesh(md_upper, 0.415, 0.295, 0.022, 0.0362, is_upper=True)

    # 3. 3D Relief Fossilized Cambrian Arthropod embedded in Lower Cleavage Surface (y ~ 0.037m)
    md_fossil = MeshData()
    fy = 0.0372
    # Sculpted 13-segment body axis along X (-0.115m head -> +0.115m tail fan)
    body_spine = [(float(x), fy + 0.0022 * math.cos(x * 9.0), 0.006 * math.sin(x * 12.0)) for x in np.linspace(-0.105, 0.110, 26)]
    body_radii = []
    for i in range(26):
        u = i / 25.0
        w = 0.026 * math.sin(math.pi * (0.16 + 0.78 * u)) * (1.0 - 0.38 * u)
        body_radii.append((max(0.004, w), 0.0032))
    add_loft_tube(md_fossil, body_spine, body_radii, radial_segs=18, flute_amp=0.08, flute_freq=8)

    # Cephalic shield crescent + paired stalked compound eyes + frontal appendages
    shield_pts = [
        (-0.088 + 0.028 * math.cos(a), fy + 0.0025, 0.044 * math.sin(a))
        for a in np.linspace(-1.35, 1.35, 15)
    ]
    add_loft_tube(md_fossil, shield_pts, [(0.009, 0.0026)] * 15, radial_segs=12)
    for side in (-1.0, 1.0):
        # Stalked compound eye
        eye_pts = [
            (-0.096, fy + 0.0026, side * 0.014),
            (-0.108, fy + 0.0034, side * 0.028),
            (-0.115, fy + 0.0038, side * 0.036),
        ]
        add_loft_tube(md_fossil, eye_pts, [(0.003, 0.002), (0.0045, 0.0026), (0.0075, 0.0038)], radial_segs=12)
        #Segmented frontal raptorial/antenniform appendage
        ant_pts = [
            (-0.104 - 0.014 * k, fy + 0.0022, side * (0.010 + 0.006 * k + 0.003 * k * k))
            for k in range(6)
        ]
        add_loft_tube(
            md_fossil,
            ant_pts,
            [(0.0032 * (1.0 - 0.13 * k), 0.0016) for k in range(6)],
            radial_segs=10,
        )
        # 11 Thoracic tergite pleurae & feathered gill blades on both sides
        for seg in range(11):
            sx = -0.072 + seg * 0.0155
            z0 = 0.006 * math.sin(sx * 12.0)
            span = (0.048 - 0.022 * (seg / 10.0)) * side
            pleura = [
                (sx, fy + 0.0028, z0 + side * 0.006),
                (sx + 0.004, fy + 0.0022, z0 + span * 0.62),
                (sx + 0.012, fy + 0.0014, z0 + span),
            ]
            add_loft_tube(md_fossil, pleura, [(0.0042, 0.0018), (0.0032, 0.0014), (0.0012, 0.0008)], radial_segs=10)

    # 4. Separate Named 3D Optic Neuropils & Brain Ganglion Trace (for 105mm S08 macro!)
    md_optic = MeshData()
    ny = fy + 0.0046
    # Cerebral protocerebral ganglion bridge
    brain_arc = [
        (-0.098 + 0.005 * math.cos(a), ny, 0.018 * math.sin(a))
        for a in np.linspace(-1.4, 1.4, 11)
    ]
    add_loft_tube(md_optic, brain_arc, [(0.0022, 0.0012)] * 11, radial_segs=10)
    for side in (-1.0, 1.0):
        optic_tract = [
            (-0.097, ny, side * 0.012),
            (-0.107, ny + 0.0004, side * 0.025),
            (-0.114, ny + 0.0006, side * 0.034),
        ]
        add_loft_tube(md_optic, optic_tract, [(0.0018, 0.0011), (0.0024, 0.0013), (0.0042, 0.0018)], radial_segs=10)

    # 5. Separate Named 3D Ventral Nerve Cord & Segmental Ganglia Trace
    md_vnc = MeshData()
    for strand in (-0.0026, 0.0026):
        cord_pts = [
            (float(x), ny - 0.0003, strand + 0.006 * math.sin(x * 12.0))
            for x in np.linspace(-0.094, 0.088, 28)
        ]
        radii = [
            (0.0014 + 0.0008 * abs(math.sin(i * 1.15)), 0.0010) for i in range(28)
        ]
        add_loft_tube(md_vnc, cord_pts, radii, radial_segs=8)
    # Ladder-like commissures & delicate lateral peripheral nerve rootlets
    for seg in range(11):
        sx = -0.074 + seg * 0.0148
        z0 = 0.006 * math.sin(sx * 12.0)
        for side in (-1.0, 1.0):
            rootlet = [
                (sx, ny - 0.0002, z0 + side * 0.0022),
                (sx + 0.003, ny - 0.0005, z0 + side * 0.014),
                (sx + 0.007, ny - 0.0008, z0 + side * 0.024),
            ]
            add_loft_tube(md_vnc, rootlet, [(0.0011, 0.0008), (0.0008, 0.0006), (0.0004, 0.0004)], radial_segs=8)

    roots = [
        b.add_mesh_node("Slab_Lower_Bed", md_lower, m_shale),
        b.add_mesh_node("Slab_Upper_Counterpart", md_upper, m_shale),
        b.add_mesh_node("Fossil_Body_Relief", md_fossil, m_fossil),
        b.add_mesh_node("Fossil_Optic_Neuropils", md_optic, m_nerve),
        b.add_mesh_node("Fossil_Ventral_Nerve_Cord", md_vnc, m_nerve),
    ]
    out_p = os.path.join(OUT_DIR, "huayuan_fossil_slab_split.glb")
    b.save(out_p, roots)
    return out_p


def bake_stereomicroscope_and_tools(wood_alb: bytes, wood_nrm: bytes, scale_png: bytes) -> str:
    """Binocular Stereomicroscope + Steel Cold Chisel + Geologist Hammer + Sable Brush + 10mm Scale Bar."""
    b = GlbBuilder()
    t_wood_a = b.add_png_texture(wood_alb)
    t_wood_n = b.add_png_texture(wood_nrm)
    t_scale = b.add_png_texture(scale_png)

    m_enamel = b.add_material("MicroscopeEnamelBody", (0.84, 0.85, 0.82, 1.0), 0.25, 0.36)
    m_steel = b.add_material("MachinedSteel", (0.68, 0.71, 0.75, 1.0), 0.88, 0.26)
    m_dark_metal = b.add_material("AnodizedOpticsBlack", (0.14, 0.15, 0.17, 1.0), 0.65, 0.34)
    m_brass = b.add_material("PrecisionBrass", (0.82, 0.66, 0.34, 1.0), 0.86, 0.28)
    m_wood = b.add_material("ToolHandleWood", (0.92, 0.84, 0.74, 1.0), 0.04, 0.72, t_wood_a, t_wood_n, 1.0)
    m_bristle = b.add_material("SableBristles", (0.28, 0.20, 0.13, 1.0), 0.05, 0.88)
    m_scale = b.add_material("MetricScaleBar10mm", (1.0, 1.0, 1.0, 1.0), 0.18, 0.42, base_tex=t_scale)

    # 1. Stereomicroscope Body & Optics
    md_scope_body = MeshData()
    add_box(md_scope_body, (0.0, 0.014, 0.0), (0.24, 0.028, 0.28))  # heavy base plate
    add_loft_tube(md_scope_body, [(0.0, 0.028, -0.09), (0.0, 0.36, -0.09)], [(0.016, 0.016), (0.016, 0.016)], radial_segs=16)
    add_box(md_scope_body, (0.0, 0.25, -0.03), (0.075, 0.095, 0.13))  # zoom pod
    md_scope_dark = MeshData()
    # Stage plate + objective turret + inclined binocular eyepieces + ring light
    add_loft_tube(md_scope_dark, [(0.0, 0.028, 0.02), (0.0, 0.033, 0.02)], [(0.075, 0.075), (0.075, 0.075)], radial_segs=24)
    add_loft_tube(md_scope_dark, [(0.0, 0.155, 0.01), (0.0, 0.205, 0.01)], [(0.028, 0.028), (0.034, 0.034)], radial_segs=18)
    # Ring LED housing around objective
    ring_pts = [(0.038 * math.cos(a), 0.158, 0.01 + 0.038 * math.sin(a)) for a in np.linspace(0, math.pi * 2, 25)]
    add_loft_tube(md_scope_dark, ring_pts, [(0.006, 0.006)] * 25, radial_segs=10, cap_ends=False)
    for side in (-0.028, 0.028):
        add_loft_tube(
            md_scope_dark,
            [(side, 0.285, 0.01), (side * 1.15, 0.365, 0.085)],
            [(0.015, 0.015), (0.017, 0.017)],
            radial_segs=14,
        )
    # Focus knobs
    for side in (-0.052, 0.052):
        add_loft_tube(
            md_scope_dark,
            [(side, 0.235, -0.05), (side * 1.35, 0.235, -0.05)],
            [(0.022, 0.022), (0.022, 0.022)],
            radial_segs=16,
        )

    # 2. Forged Steel Cold Chisel (`Chisel_Node`, tip at origin (0,0,0), shaft rising along +Y)
    md_chisel = MeshData()
    chisel_spine = [(0.0, 0.0, 0.0), (0.0, 0.024, 0.0), (0.0, 0.165, 0.0), (0.0, 0.178, 0.0)]
    chisel_rad = [(0.011, 0.0012), (0.009, 0.0075), (0.009, 0.009), (0.012, 0.012)]
    add_loft_tube(md_chisel, chisel_spine, chisel_rad, radial_segs=8)

    # 3. Geologist Rock Hammer (`Hammer_Node`)
    md_hammer_steel = MeshData()
    add_loft_tube(
        md_hammer_steel,
        [(-0.085, 0.26, 0.0), (0.0, 0.26, 0.0), (0.075, 0.26, 0.0)],
        [(0.003, 0.003), (0.018, 0.016), (0.016, 0.016)],
        radial_segs=12,
    )
    md_hammer_grip = MeshData()
    add_loft_tube(
        md_hammer_grip,
        [(0.0, 0.0, 0.0), (0.0, 0.14, 0.0), (0.0, 0.255, 0.0)],
        [(0.016, 0.012), (0.014, 0.010), (0.011, 0.009)],
        radial_segs=12,
    )

    # 4. Fine Sable Preparation Brush (`Brush_Node`, bristle tip at (0,0,0), handle extending +Y)
    md_brush_bristle = MeshData()
    add_loft_tube(
        md_brush_bristle,
        [(0.0, 0.0, 0.0), (0.0, 0.016, 0.0), (0.0, 0.032, 0.0)],
        [(0.011, 0.0018), (0.010, 0.0035), (0.0075, 0.0045)],
        radial_segs=12,
    )
    md_brush_ferrule = MeshData()
    add_loft_tube(
        md_brush_ferrule,
        [(0.0, 0.032, 0.0), (0.0, 0.062, 0.0)],
        [(0.0076, 0.0048), (0.0062, 0.0055)],
        radial_segs=12,
    )
    md_brush_handle = MeshData()
    add_loft_tube(
        md_brush_handle,
        [(0.0, 0.062, 0.0), (0.0, 0.145, 0.0), (0.0, 0.225, 0.0)],
        [(0.0062, 0.0055), (0.0072, 0.0068), (0.0028, 0.0028)],
        radial_segs=12,
    )

    # 5. Engraved 10mm Paleontological Scale Bar (`Metric_Scale_Bar_10mm`)
    md_scale = MeshData()
    add_box(md_scale, (0.0, 0.0025, 0.0), (0.068, 0.005, 0.017), uv_scale=1.0)

    n_scope_a = b.add_mesh_node("Stereomicroscope_Housing", md_scope_body, m_enamel)
    n_scope_b = b.add_mesh_node("Stereomicroscope_Optics", md_scope_dark, m_dark_metal)
    n_chisel = b.add_mesh_node("Chisel_Node", md_chisel, m_steel)
    n_ham_a = b.add_mesh_node("Hammer_Head_Node", md_hammer_steel, m_steel)
    n_ham_b = b.add_mesh_node("Hammer_Grip_Node", md_hammer_grip, m_wood)
    n_br_a = b.add_mesh_node("Brush_Bristles_Node", md_brush_bristle, m_bristle)
    n_br_b = b.add_mesh_node("Brush_Ferrule_Node", md_brush_ferrule, m_brass)
    n_br_c = b.add_mesh_node("Brush_Handle_Node", md_brush_handle, m_wood)
    n_scale = b.add_mesh_node("Metric_Scale_Bar_10mm", md_scale, m_scale)

    # Group child nodes cleanly under parent tool nodes
    scope_parent = len(b.nodes)
    b.nodes.append({"name": "Stereomicroscope", "children": [n_scope_a, n_scope_b]})
    hammer_parent = len(b.nodes)
    b.nodes.append({"name": "Hammer_Node", "children": [n_ham_a, n_ham_b]})
    brush_parent = len(b.nodes)
    b.nodes.append({"name": "Brush_Node", "children": [n_br_a, n_br_b, n_br_c]})

    out_p = os.path.join(OUT_DIR, "field_stereomicroscope_rig.glb")
    b.save(out_p, [scope_parent, n_chisel, hammer_parent, brush_parent, n_scale])
    return out_p


def bake_cambrian_sponge_cluster(sponge_alb: bytes, sponge_nrm: bytes) -> str:
    """Multi-species Cambrian Porifera & Chancelloriid 3D Reef Guild (.glb)."""
    b = GlbBuilder()
    t_sp_a = b.add_png_texture(sponge_alb)
    t_sp_n = b.add_png_texture(sponge_nrm)

    m_hazelia = b.add_material(
        "HazeliaTubularSponge", (0.94, 0.80, 0.62, 1.0), 0.02, 0.86, t_sp_a, t_sp_n, 1.35
    )
    m_vauxia = b.add_material(
        "VauxiaBranchingSponge", (0.82, 0.56, 0.44, 1.0), 0.02, 0.82, t_sp_a, t_sp_n, 1.25
    )
    m_chanc = b.add_material(
        "ChancelloriaSpinedColony", (0.76, 0.84, 0.68, 1.0), 0.05, 0.78, t_sp_a, t_sp_n, 1.20
    )

    # 1. Tall Fluted Hazelia / Leptomitus Chimney Cluster (`Hazelia_Chimney_Cluster`)
    md_haz = MeshData()
    chimneys = [
        (0.0, 0.0, 0.68, 0.068, 0.06),
        (-0.14, 0.08, 0.52, 0.052, -0.10),
        (0.15, -0.06, 0.46, 0.048, 0.12),
        (0.05, 0.14, 0.36, 0.042, -0.07),
    ]
    for x0, z0, h_top, rad_max, lean in chimneys:
        spine = [
            (x0 + lean * (u * u), h_top * u, z0 + 0.03 * math.sin(u * 4.0))
            for u in np.linspace(0.0, 1.0, 16)
        ]
        radii = [
            (rad_max * (0.52 + 0.48 * math.sin(u * math.pi * 0.78)),
             rad_max * (0.50 + 0.46 * math.sin(u * math.pi * 0.78)))
            for u in np.linspace(0.0, 1.0, 16)
        ]
        add_loft_tube(md_haz, spine, radii, radial_segs=18, flute_amp=0.14, flute_freq=9, uv_tile=(2.0, 3.0))

    # 2. Branching Dichotomous Vauxia Bush (`Vauxia_Branching_Bush`)
    md_vaux = MeshData()
    for b_idx in range(7):
        ang = (b_idx / 7.0) * math.pi * 2.0
        h_b = 0.44 + 0.14 * (b_idx % 3)
        main_sp = [
            (
                math.cos(ang) * (0.02 + 0.16 * (u ** 1.35)),
                h_b * u,
                math.sin(ang) * (0.02 + 0.16 * (u ** 1.35)),
            )
            for u in np.linspace(0.0, 1.0, 14)
        ]
        main_rad = [(0.022 * (1.0 - 0.42 * u), 0.015 * (1.0 - 0.42 * u)) for u in np.linspace(0.0, 1.0, 14)]
        add_loft_tube(md_vaux, main_sp, main_rad, radial_segs=12, flute_amp=0.09, flute_freq=5, uv_tile=(1.0, 2.5))
        # Secondary fork
        fork_sp = [
            (
                main_sp[7][0] + math.cos(ang + 0.55) * 0.11 * u,
                main_sp[7][1] + 0.21 * u,
                main_sp[7][2] + math.sin(ang + 0.55) * 0.11 * u,
            )
            for u in np.linspace(0.0, 1.0, 9)
        ]
        fork_rad = [(0.014 * (1.0 - 0.55 * u), 0.011 * (1.0 - 0.55 * u)) for u in np.linspace(0.0, 1.0, 9)]
        add_loft_tube(md_vaux, fork_sp, fork_rad, radial_segs=10)

    # 3. Spined Club-Shaped Chancelloria Colony (`Chancelloria_Rosette_Colony`)
    md_chanc = MeshData()
    for c_i, (cx, cz, ch) in enumerate([(-0.08, -0.10, 0.34), (0.09, 0.06, 0.29)]):
        sp = [(cx + 0.02 * math.sin(u * 3.0), ch * u, cz) for u in np.linspace(0.0, 1.0, 12)]
        rd = [(0.022 + 0.026 * math.sin(u * math.pi * 0.82), 0.022 + 0.026 * math.sin(u * math.pi * 0.82)) for u in np.linspace(0.0, 1.0, 12)]
        add_loft_tube(md_chanc, sp, rd, radial_segs=14, flute_amp=0.08, flute_freq=7)
        # Star-rosette sclerite spines
        for ring_u in (0.35, 0.58, 0.80):
            ry = ch * ring_u
            rr = 0.022 + 0.026 * math.sin(ring_u * math.pi * 0.82)
            for s_k in range(6):
                sa = s_k * math.pi / 3.0 + ring_u * 2.0
                s_pts = [
                    (cx + math.cos(sa) * rr * 0.85, ry, cz + math.sin(sa) * rr * 0.85),
                    (cx + math.cos(sa) * (rr + 0.032), ry + 0.018, cz + math.sin(sa) * (rr + 0.032)),
                ]
                add_loft_tube(md_chanc, s_pts, [(0.0038, 0.0038), (0.0008, 0.0008)], radial_segs=7)

    roots = [
        b.add_mesh_node("Hazelia_Chimney_Cluster", md_haz, m_hazelia),
        b.add_mesh_node("Vauxia_Branching_Bush", md_vaux, m_vauxia),
        b.add_mesh_node("Chancelloria_Rosette_Colony", md_chanc, m_chanc),
    ]
    out_p = os.path.join(OUT_DIR, "cambrian_sponge_reef_cluster.glb")
    b.save(out_p, roots)
    return out_p


def bake_cambrian_trilobite(chitin_alb: bytes, chitin_nrm: bytes) -> str:
    """Articulated 3D Cambrian Redlichiid Trilobite (.glb, facing +Z, length ~0.24m normalized)."""
    b = GlbBuilder()
    t_ch_a = b.add_png_texture(chitin_alb)
    t_ch_n = b.add_png_texture(chitin_nrm)

    m_carapace = b.add_material(
        "TrilobiteDorsalCarapace", (0.86, 0.76, 0.58, 1.0), 0.16, 0.52, t_ch_a, t_ch_n, 1.25
    )
    m_limbs = b.add_material("TrilobiteAppendages", (0.58, 0.48, 0.36, 1.0), 0.08, 0.68)

    md_dorsal = MeshData()
    # Axial lobe + left/right pleural lobes along Z (-0.11m tail -> +0.11m head)
    ax_pts = [(0.0, 0.020 + 0.008 * math.sin((u + 0.2) * math.pi * 0.85), -0.105 + 0.205 * u) for u in np.linspace(0.0, 1.0, 22)]
    ax_rad = [(0.018 * (0.45 + 0.65 * u), 0.012 * (0.45 + 0.65 * u)) for u in np.linspace(0.0, 1.0, 22)]
    add_loft_tube(md_dorsal, ax_pts, ax_rad, radial_segs=14, flute_amp=0.10, flute_freq=10)

    # Semicircular cephalon + long backward-sweeping genal spines
    ceph_arc = [
        (0.068 * math.sin(a), 0.016 + 0.008 * math.cos(a), 0.062 + 0.048 * math.cos(a))
        for a in np.linspace(-1.75, 1.75, 19)
    ]
    add_loft_tube(md_dorsal, ceph_arc, [(0.016, 0.008)] * 19, radial_segs=12)
    for side in (-1.0, 1.0):
        # Crescentic compound eye ridge
        eye_arc = [
            (side * (0.028 + 0.006 * math.sin(u * math.pi)), 0.028, 0.056 + 0.026 * (u - 0.5))
            for u in np.linspace(0.0, 1.0, 8)
        ]
        add_loft_tube(md_dorsal, eye_arc, [(0.0055, 0.0045)] * 8, radial_segs=10)
        # Genal spine
        genal = [
            (side * 0.065, 0.012, 0.045),
            (side * 0.074, 0.009, -0.005),
            (side * 0.068, 0.006, -0.062),
        ]
        add_loft_tube(md_dorsal, genal, [(0.008, 0.004), (0.005, 0.003), (0.0015, 0.0012)], radial_segs=8)
        # 12 articulated thoracic pleurae
        for seg in range(12):
            u = seg / 11.0
            sz = 0.045 - u * 0.138
            w_p = 0.062 * (1.0 - 0.52 * u)
            pl = [
                (side * 0.012, 0.020, sz),
                (side * w_p * 0.68, 0.015, sz - 0.004),
                (side * w_p, 0.007, sz - 0.016),
            ]
            add_loft_tube(md_dorsal, pl, [(0.0075, 0.004), (0.006, 0.003), (0.0018, 0.0012)], radial_segs=9)

    md_limbs = MeshData()
    for side in (-1.0, 1.0):
        # Forward S-curved antennae
        ant = [
            (side * (0.016 + 0.028 * u + 0.012 * math.sin(u * 3.2)), 0.008 + 0.004 * u, 0.095 + 0.075 * u)
            for u in np.linspace(0.0, 1.0, 10)
        ]
        add_loft_tube(md_limbs, ant, [(0.0028 * (1.0 - 0.65 * u), 0.0028 * (1.0 - 0.65 * u)) for u in np.linspace(0.0, 1.0, 10)], radial_segs=8)
        # Ventral walking legs touching y = 0.0
        for leg_i in range(9):
            lz = 0.042 - leg_i * 0.015
            lw = 0.048 * (1.0 - 0.42 * (leg_i / 8.0))
            leg_pts = [
                (side * 0.010, 0.012, lz),
                (side * lw * 0.65, 0.008, lz + 0.003),
                (side * lw, 0.0, lz - 0.003),
            ]
            add_loft_tube(md_limbs, leg_pts, [(0.0032, 0.0025), (0.0024, 0.0020), (0.0012, 0.0012)], radial_segs=7)

    roots = [
        b.add_mesh_node("Trilobite_Carapace", md_dorsal, m_carapace),
        b.add_mesh_node("Trilobite_Appendages", md_limbs, m_limbs),
    ]
    out_p = os.path.join(OUT_DIR, "cambrian_trilobite_arthropod.glb")
    b.save(out_p, roots)
    return out_p


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    shale_alb, shale_nrm = make_shale_textures(512)
    wood_alb, wood_nrm = make_wood_textures(256)
    sponge_alb, sponge_nrm = make_sponge_textures(256)
    chitin_alb, chitin_nrm = make_chitin_textures(256)
    scale_png = make_scale_bar_png()

    built = [
        bake_quarry_pavilion(shale_alb, shale_nrm, wood_alb, wood_nrm),
        bake_fossil_slab_split(shale_alb, shale_nrm, chitin_alb, chitin_nrm),
        bake_stereomicroscope_and_tools(wood_alb, wood_nrm, scale_png),
        bake_cambrian_sponge_cluster(sponge_alb, sponge_nrm),
        bake_cambrian_trilobite(chitin_alb, chitin_nrm),
    ]
    for p in built:
        sz_kb = os.path.getsize(p) / 1024.0
        print(f"[GLB BAKED] {os.path.basename(p):38s} -> {sz_kb:7.1f} KB")


if __name__ == "__main__":
    main()
