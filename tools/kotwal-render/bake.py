#!/usr/bin/env python3
"""Bake the sparse kinetic-type overlays onto the 3D frames, once each."""
import os, sys, glob
sys.path.insert(0, "/tmp/py")
from PIL import Image

FR = "/tmp/kotwal_v14/frames"
OV = "/tmp/kotwal_v14/overlays"
BAKED = "/tmp/kotwal_v14/baked"
os.makedirs(BAKED, exist_ok=True)

ovs = sorted(glob.glob(os.path.join(OV, "o*.png")))
print(f"[bake] {len(ovs)} overlays")

done = 0
for o in ovs:
    n = os.path.basename(o)[1:6]
    fr = os.path.join(FR, f"f{n}.png")
    if not os.path.exists(fr):
        continue
    base = Image.open(fr).convert("RGBA")
    ov = Image.open(o).convert("RGBA")
    if ov.size != base.size:
        ov = ov.resize(base.size, Image.LANCZOS)
    out = Image.alpha_composite(base, ov).convert("RGB")
    out.save(os.path.join(BAKED, f"b{n}.png"))
    done += 1
    if done % 200 == 0:
        print(f"[bake] {done}/{len(ovs)}")
print(f"[bake] baked {done}")
