#!/usr/bin/env python3
"""
V15.0 Prestige PBR Cast & Prop Packager (`projects/log-kya-kahenge-godv2/build_v15_pbr_cast_and_props.py`)

Surgically builds compact, Substance-Painter normal-mapped glTF 2.0 `.glb` assets:
  1. `actor_desi_rig_v15.glb`:
     - Strips Western cowboy hat (`Mesh[5] parts 1..5`), handlebar moustache (`Wolf3D_Beard`),
       red rose boutonniere (`parts 0,1,39,40`), and tuxedo bow-tie (`parts 30..37`).
     - Splits `Wolf3D_Outfit_Top` into 4 clean, independent `SkinnedMesh` nodes sharing
       the untouched 67-bone humanoid rig & tangent normal maps:
         * `Actor_Shirt` (crisp collar, placket & cuffs)
         * `Actor_Waistcoat` (tailored South Asian Sadri waistcoat)
         * `Actor_Buttons` (7 sculpted 3D buttons)
         * `Actor_SherwaniCoat` (tailored knee-length Kameez / Sherwani coat & sleeves)
     - Replaces cartoon iris texture with a photorealistic deep dark-brown South Asian iris + limbal ring,
       and grades skin base map to natural warm South Asian olive-amber complexion.
  2. `velvet_sofa_v15.glb`: Compact PBR `GlamVelvetSofa` (`512x512` maps) in royal Mughal crimson velvet.
  3. `carved_chair_v15.glb`: Compact PBR `ChairDamaskPurplegold` (`512x512` maps) re-upholstered from purple
     to warm aged Sheesham walnut & dark olive-gold brocade.
  4. `rolex_movement_v15.glb`: 94,926-vertex Draco precision mechanical chronograph for `S05-S06`.
  5. `broken_glass_v15.glb`: Compact PBR radial fractured window glass (`GlassBrokenWindow`).
"""
import copy
import io
import json
import os
import shutil
import struct
import sys

sys.path.insert(0, "/tmp/py")
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components

ROOT = "/home/user/Top1"
SRC_DIR = "/tmp/inspect_glbs/public"
OUT_DIR = os.path.join(ROOT, "projects/log-kya-kahenge-godv2/assets_glb")


def load_glb(path):
    with open(path, "rb") as f:
        raw = f.read()
    magic, version, _ = struct.unpack("<III", raw[:12])
    assert magic == 0x46546C67 and version == 2
    jlen, jtype = struct.unpack("<II", raw[12:20])
    assert jtype == 0x4E4F534A
    gltf = json.loads(raw[20 : 20 + jlen].decode("utf-8"))
    blen, btype = struct.unpack("<II", raw[20 + jlen : 28 + jlen])
    assert btype == 0x004E4942
    blob = bytearray(raw[28 + jlen : 28 + jlen + blen])
    return gltf, blob


def save_glb(path, gltf, blob):
    while len(blob) % 4 != 0:
        blob.append(0)
    gltf["buffers"][0]["byteLength"] = len(blob)
    jbytes = bytearray(json.dumps(gltf, separators=(",", ":")).encode("utf-8"))
    while len(jbytes) % 4 != 0:
        jbytes.append(0x20)
    total = 12 + 8 + len(jbytes) + 8 + len(blob)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total))
        f.write(struct.pack("<II", len(jbytes), 0x4E4F534A))
        f.write(jbytes)
        f.write(struct.pack("<II", len(blob), 0x004E4942))
        f.write(blob)


def read_vec3_accessor(gltf, blob, acc_idx):
    acc = gltf["accessors"][acc_idx]
    bv = gltf["bufferViews"][acc["bufferView"]]
    stride = bv.get("byteStride", 12)
    off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    return np.array(
        [struct.unpack_from("<fff", blob, off + i * stride) for i in range(acc["count"])],
        dtype=np.float32,
    )


def read_indices(gltf, blob, acc_idx):
    acc = gltf["accessors"][acc_idx]
    bv = gltf["bufferViews"][acc["bufferView"]]
    off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    dt = np.uint16 if acc["componentType"] == 5123 else np.uint32
    return np.frombuffer(blob[off : off + acc["count"] * np.dtype(dt).itemsize], dtype=dt).reshape(-1, 3)


def append_u16_indices(gltf, blob, tris_u16):
    while len(blob) % 4 != 0:
        blob.append(0)
    flat = np.asarray(tris_u16, dtype=np.uint16).reshape(-1)
    raw_idx = flat.tobytes()
    bv_idx = len(gltf["bufferViews"])
    gltf["bufferViews"].append({
        "buffer": 0,
        "byteOffset": len(blob),
        "byteLength": len(raw_idx),
        "target": 34963,
    })
    blob.extend(raw_idx)
    while len(blob) % 4 != 0:
        blob.append(0)
    acc_idx = len(gltf["accessors"])
    gltf["accessors"].append({
        "bufferView": bv_idx,
        "componentType": 5123,
        "count": int(len(flat)),
        "type": "SCALAR",
        "min": [int(flat.min())],
        "max": [int(flat.max())],
    })
    return acc_idx


def make_photoreal_brown_iris_jpeg(size=256):
    """Synthesizes a photorealistic dark espresso-amber human iris + sclera (no glowing cartoon eyes)."""
    im = Image.new("RGB", (size, size), (218, 210, 202))
    draw = ImageDraw.Draw(im)
    cx, cy = size // 2, size // 2
    # Subtle warm scleral edge shading (ambient occlusion from eyelids!)
    yy, xx = np.mgrid[0:size, 0:size]
    rr = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) / (size * 0.5)
    arr = np.zeros((size, size, 3), dtype=np.float32)
    sclera = np.clip(1.0 - 0.24 * (rr ** 1.6), 0.68, 1.0)
    arr[:, :, 0] = 216 * sclera
    arr[:, :, 1] = 208 * sclera
    arr[:, :, 2] = 200 * sclera

    # Iris radius ~ 0.44 of UV half-extent (matches Wolf3D_Eye UV layout where iris sits at center)
    ang = np.arctan2(yy - cy, xx - cx)
    fibers = 0.5 + 0.5 * np.sin(ang * 38.0 + np.sin(rr * 18.0) * 1.4)
    iris_r = 0.46
    pupil_r = 0.18
    in_iris = rr <= iris_r
    u_iris = np.clip((rr - pupil_r) / max(1e-4, iris_r - pupil_r), 0.0, 1.0)
    # Deep espresso brown with subtle warm amber stroma fibers + dark limbal ring
    limbal = np.clip(1.0 - np.smoothstep if False else 1.0 - ((u_iris > 0.78) * ((u_iris - 0.78) / 0.22) * 0.65), 0.25, 1.0)
    ir_r = (48.0 + 36.0 * fibers * (1.0 - u_iris * 0.4)) * limbal
    ir_g = (28.0 + 20.0 * fibers * (1.0 - u_iris * 0.4)) * limbal
    ir_b = (16.0 + 10.0 * fibers * (1.0 - u_iris * 0.4)) * limbal

    arr[in_iris, 0] = ir_r[in_iris]
    arr[in_iris, 1] = ir_g[in_iris]
    arr[in_iris, 2] = ir_b[in_iris]

    in_pupil = rr <= pupil_r
    arr[in_pupil] = [8.0, 7.0, 9.0]

    pil = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius=0.8))
    buf = io.BytesIO()
    pil.save(buf, format="JPEG", quality=92)
    return buf.getvalue()


def repack_glb_images(gltf, blob, max_dim=512, transform_fn=None):
    """Rebuilds binary buffer cleanly while resizing/regrading embedded textures."""
    # Map every bufferView to its raw bytes first
    bv_bytes = []
    for bv in gltf["bufferViews"]:
        off = bv.get("byteOffset", 0)
        bv_bytes.append(bytes(blob[off : off + bv["byteLength"]]))

    img_bvs = {im["bufferView"]: idx for idx, im in enumerate(gltf.get("images", [])) if "bufferView" in im}

    for bv_i, im_i in img_bvs.items():
        im_meta = gltf["images"][im_i]
        raw_img = bv_bytes[bv_i]
        pil = Image.open(io.BytesIO(raw_img))
        has_alpha = pil.mode in ("RGBA", "LA") or ("transparency" in pil.info)
        pil = pil.convert("RGBA" if has_alpha else "RGB")
        if transform_fn is not None:
            res = transform_fn(im_i, im_meta, pil)
            if isinstance(res, bytes):
                bv_bytes[bv_i] = res
                im_meta["mimeType"] = "image/jpeg"
                continue
            pil = res
        w, h = pil.size
        if max(w, h) > max_dim:
            scale = max_dim / float(max(w, h))
            pil = pil.resize((max(4, int(round(w * scale))), max(4, int(round(h * scale)))), Image.Resampling.LANCZOS)
        out = io.BytesIO()
        if has_alpha:
            pil.save(out, format="PNG", optimize=True)
            im_meta["mimeType"] = "image/png"
        else:
            pil.convert("RGB").save(out, format="JPEG", quality=86)
            im_meta["mimeType"] = "image/jpeg"
        bv_bytes[bv_i] = out.getvalue()

    # Re-pack all bufferViews 4-byte aligned
    new_blob = bytearray()
    for i, bv in enumerate(gltf["bufferViews"]):
        while len(new_blob) % 4 != 0:
            new_blob.append(0)
        bv["byteOffset"] = len(new_blob)
        bv["byteLength"] = len(bv_bytes[i])
        new_blob.extend(bv_bytes[i])
    return gltf, new_blob


def build_actor_desi_rig():
    gltf, blob = load_glb(os.path.join(SRC_DIR, "readyplayer.glb"))

    # 1. Mesh[5] (`Headwear`): keep ONLY connected component 0 (natural sculpted hair), strip cowboy hat (parts 1..5)!
    m_hair = gltf["meshes"][5]
    p_hair = m_hair["primitives"][0]
    v_hair = read_vec3_accessor(gltf, blob, p_hair["attributes"]["POSITION"])
    t_hair = read_indices(gltf, blob, p_hair["indices"])
    rows = np.concatenate([t_hair[:, 0], t_hair[:, 1], t_hair[:, 2], t_hair[:, 1], t_hair[:, 2], t_hair[:, 0]])
    cols = np.concatenate([t_hair[:, 1], t_hair[:, 2], t_hair[:, 0], t_hair[:, 0], t_hair[:, 1], t_hair[:, 2]])
    _, labels_hair = connected_components(csr_matrix((np.ones(len(rows)), (rows, cols)), shape=(len(v_hair), len(v_hair))), directed=False)
    keep_hair_tris = t_hair[labels_hair[t_hair[:, 0]] == 0]
    p_hair["indices"] = append_u16_indices(gltf, blob, keep_hair_tris)
    m_hair["name"] = "Actor_Hair"

    # 2. Mesh[9] (`Wolf3D_Outfit_Top`): split into Shirt, Waistcoat, Buttons, SherwaniCoat; drop Rose & Bow-Tie!
    m_top = gltf["meshes"][9]
    p_top = m_top["primitives"][0]
    v_top = read_vec3_accessor(gltf, blob, p_top["attributes"]["POSITION"])
    t_top = read_indices(gltf, blob, p_top["indices"])
    rows = np.concatenate([t_top[:, 0], t_top[:, 1], t_top[:, 2], t_top[:, 1], t_top[:, 2], t_top[:, 0]])
    cols = np.concatenate([t_top[:, 1], t_top[:, 2], t_top[:, 0], t_top[:, 0], t_top[:, 1], t_top[:, 2]])
    _, labels_top = connected_components(csr_matrix((np.ones(len(rows)), (rows, cols)), shape=(len(v_top), len(v_top))), directed=False)

    shirt_parts = {2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12}
    waistcoat_parts = {13, 14}
    button_parts = {15, 16, 17, 27, 28, 29, 38}
    coat_parts = {18, 19, 20, 21, 22, 23, 24, 25, 26}
    # Rose = {0, 1, 39, 40}, Bow-Tie = {30..37} -> completely omitted!

    tri_part = labels_top[t_top[:, 0]]

    def make_sub_mesh(sub_name, part_set, mat_name):
        sub_tris = t_top[np.isin(tri_part, list(part_set))]
        idx_acc = append_u16_indices(gltf, blob, sub_tris)
        base_mat = copy.deepcopy(gltf["materials"][p_top["material"]])
        base_mat["name"] = mat_name
        mat_idx = len(gltf["materials"])
        gltf["materials"].append(base_mat)
        new_prim = copy.deepcopy(p_top)
        new_prim["indices"] = idx_acc
        new_prim["material"] = mat_idx
        mesh_idx = len(gltf["meshes"])
        gltf["meshes"].append({"name": sub_name, "primitives": [new_prim]})
        return mesh_idx

    # Replace Mesh[9] with Actor_SherwaniCoat (trimming Victorian penguin coattails below y=0.95!) and append Shirt, Waistcoat, Buttons!
    coat_mask = np.isin(tri_part, list(coat_parts))
    tri_min_y = np.minimum(np.minimum(v_top[t_top[:, 0], 1], v_top[t_top[:, 1], 1]), v_top[t_top[:, 2], 1])
    coat_tris = t_top[coat_mask & (tri_min_y >= 0.94)]
    p_top["indices"] = append_u16_indices(gltf, blob, coat_tris)
    m_top["name"] = "Actor_SherwaniCoat"
    gltf["materials"][p_top["material"]]["name"] = "Mat_SherwaniCoat"

    shirt_mesh_idx = make_sub_mesh("Actor_Shirt", shirt_parts, "Mat_Shirt")
    wc_mesh_idx = make_sub_mesh("Actor_Waistcoat", waistcoat_parts, "Mat_Waistcoat")
    btn_mesh_idx = make_sub_mesh("Actor_Buttons", button_parts, "Mat_Buttons")

    # Find Armature / root parent of mesh 9 node and attach sibling SkinnedMesh nodes + remove Wolf3D_Beard node!
    beard_mesh_idx = 4
    top_node_idx = None
    beard_node_idx = None
    for ni, nd in enumerate(gltf["nodes"]):
        if nd.get("mesh") == 9:
            top_node_idx = ni
            nd["name"] = "Actor_SherwaniCoat"
        elif nd.get("mesh") == 5:
            nd["name"] = "Actor_Hair"
        elif nd.get("mesh") == 2:
            nd["name"] = "Actor_Head"
        elif nd.get("mesh") == 6:
            nd["name"] = "Actor_Body"
        elif nd.get("mesh") == 7:
            nd["name"] = "Actor_Trousers"
        elif nd.get("mesh") == 8:
            nd["name"] = "Actor_Shoes"
        elif nd.get("mesh") == beard_mesh_idx:
            beard_node_idx = ni

    skin_idx = gltf["nodes"][top_node_idx]["skin"]
    new_node_indices = []
    for sub_name, m_idx in [
        ("Actor_Shirt", shirt_mesh_idx),
        ("Actor_Waistcoat", wc_mesh_idx),
        ("Actor_Buttons", btn_mesh_idx),
    ]:
        ni = len(gltf["nodes"])
        gltf["nodes"].append({"name": sub_name, "mesh": m_idx, "skin": skin_idx})
        new_node_indices.append(ni)

    for nd in gltf["nodes"]:
        if "children" in nd:
            if beard_node_idx in nd["children"]:
                nd["children"].remove(beard_node_idx)
            if top_node_idx in nd["children"]:
                nd["children"].extend(new_node_indices)

    iris_bytes = make_photoreal_brown_iris_jpeg(256)

    def grade_actor_tex(im_i, im_meta, pil):
        # Image 2 = Eye texture -> replace with photoreal dark espresso-brown iris!
        if im_i == 2:
            return iris_bytes
        # Image 1 = Wolf3D_Skin -> warm olive-amber South Asian skin tone & soften pink cartoon saturation
        if im_i == 1:
            arr = np.asarray(pil.convert("RGB"), dtype=np.float32)
            lum = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
            # Neutralize pink/magenta tint toward natural warm South Asian golden-olive
            arr[:, :, 0] = lum * 0.84 + arr[:, :, 0] * 0.18
            arr[:, :, 1] = lum * 0.65 + arr[:, :, 1] * 0.14
            arr[:, :, 2] = lum * 0.49 + arr[:, :, 2] * 0.10
            return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
        # Image 16 = Outfit Top diffuse -> neutral greyscale weave so runtime color tints cleanly without pink/purple bleed!
        if im_i == 16 or im_i == 10:
            arr = np.asarray(pil.convert("RGB"), dtype=np.float32)
            lum = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
            # Lift dark waistcoat island slightly so material color controls exact fabric shade while preserving seam shadows!
            norm_lum = np.clip(145.0 + (lum - lum.mean()) * 0.85, 65.0, 245.0)
            rgb = np.stack([norm_lum, norm_lum, norm_lum], axis=-1)
            return Image.fromarray(rgb.astype(np.uint8))
        return pil

    gltf, blob = repack_glb_images(gltf, blob, max_dim=512, transform_fn=grade_actor_tex)
    out_p = os.path.join(OUT_DIR, "actor_desi_rig_v15.glb")
    save_glb(out_p, gltf, blob)
    print(f"[OK] Built {out_p} ({os.path.getsize(out_p)//1024} KB)")


def build_velvet_sofa():
    gltf, blob = load_glb(os.path.join(SRC_DIR, "velvet_sofa.glb"))
    # Set GlamVelvetSofa fabric materials + KHR_materials_sheen to Deep Royal Burgundy-Crimson Velvet + Brushed Gold feet!
    for mat in gltf.get("materials", []):
        mname = mat.get("name", "")
        pbr = mat.setdefault("pbrMetallicRoughness", {})
        if "fabric" in mname:
            pbr["baseColorFactor"] = [0.14, 0.010, 0.022, 1.0]
            ext = mat.setdefault("extensions", {})
            if "KHR_materials_sheen" in ext:
                ext["KHR_materials_sheen"]["sheenColorFactor"] = [0.58, 0.06, 0.12]
                ext["KHR_materials_sheen"]["sheenRoughnessFactor"] = 0.42
        elif "feet" in mname:
            pbr["baseColorFactor"] = [0.85, 0.66, 0.28, 1.0]
            pbr["metallicFactor"] = 0.92
            pbr["roughnessFactor"] = 0.22
    gltf, blob = repack_glb_images(gltf, blob, max_dim=512)
    out_p = os.path.join(OUT_DIR, "velvet_sofa_v15.glb")
    save_glb(out_p, gltf, blob)
    print(f"[OK] Built {out_p} ({os.path.getsize(out_p)//1024} KB)")


def build_carved_chair():
    gltf, blob = load_glb(os.path.join(SRC_DIR, "damask_chair.glb"))
    fabric_img_indices = set()
    for mat in gltf.get("materials", []):
        pbr = mat.get("pbrMetallicRoughness", {})
        if "fabric" in mat.get("name", ""):
            bti = pbr.get("baseColorTexture", {}).get("index")
            if bti is not None:
                fabric_img_indices.add(gltf["textures"][bti]["source"])
            pbr["baseColorFactor"] = [0.78, 0.72, 0.60, 1.0]
            if "extensions" in mat and "KHR_materials_sheen" in mat["extensions"]:
                mat["extensions"]["KHR_materials_sheen"] = {
                    "sheenColorFactor": [0.32, 0.28, 0.20],
                    "sheenRoughnessFactor": 0.55,
                }
        elif "wood" in mat.get("name", ""):
            pbr["baseColorFactor"] = [0.22, 0.13, 0.07, 1.0]

    def reupholster_walnut_olive(im_i, im_meta, pil):
        if im_i in fabric_img_indices:
            arr = np.asarray(pil.convert("RGB"), dtype=np.float32)
            r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            # Convert bright purple/magenta damask into dignified Dark Olive-Taupe & Antique Gold Woven Brocade!
            gold_motif = (r > 135) & (g > 95)
            nr = np.where(gold_motif, 95.0 + lum * 0.48, 34.0 + lum * 0.28)
            ng = np.where(gold_motif, 78.0 + lum * 0.40, 36.0 + lum * 0.30)
            nb = np.where(gold_motif, 46.0 + lum * 0.22, 28.0 + lum * 0.22)
            rgb = np.stack([np.clip(nr, 0, 255), np.clip(ng, 0, 255), np.clip(nb, 0, 255)], axis=-1)
            return Image.fromarray(rgb.astype(np.uint8), "RGB")
        return pil

    gltf, blob = repack_glb_images(gltf, blob, max_dim=512, transform_fn=reupholster_walnut_olive)
    out_p = os.path.join(OUT_DIR, "carved_chair_v15.glb")
    save_glb(out_p, gltf, blob)
    print(f"[OK] Built {out_p} ({os.path.getsize(out_p)//1024} KB)")


def build_broken_glass_and_rolex():
    gltf, blob = load_glb(os.path.join(SRC_DIR, "broken_glass.glb"))
    gltf, blob = repack_glb_images(gltf, blob, max_dim=512)
    out_g = os.path.join(OUT_DIR, "broken_glass_v15.glb")
    save_glb(out_g, gltf, blob)
    print(f"[OK] Built {out_g} ({os.path.getsize(out_g)//1024} KB)")

    out_r = os.path.join(OUT_DIR, "rolex_movement_v15.glb")
    shutil.copyfile(os.path.join(SRC_DIR, "rolex.glb"), out_r)
    print(f"[OK] Copied {out_r} ({os.path.getsize(out_r)//1024} KB)")


if __name__ == "__main__":
    os.makedirs(OUT_DIR, exist_ok=True)
    build_actor_desi_rig()
    build_velvet_sofa()
    build_carved_chair()
    build_broken_glass_and_rolex()
