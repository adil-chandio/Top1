#!/usr/bin/env python3
"""
MONARCH CAM V18 — Procedural Macro Studio HDRI (Pillar 4)

Physical studio softbox / negative-fill rig written as binary RGBE (.hdr Radiance) equirect:
  - Key: large diffused polypropylene card 45 deg upper-left-front (soft gaussian falloff, CCT ~5200K)
  - Fill: 1:4.2 bounce card lower-right-front (neutral-warm ~5600K)
  - Rim: narrow fiber-optic strip behind-left & behind-right (rakes 1.85 um striations & setae!)
  - TWO BLACK NEGATIVE-FILL FLAGS flanking left/right (radiance ~0.0004): carve dark specular bands
    across curved sclerotized paddle teeth so 3D volume reads instead of flat orange plastic.
  - Single clean oval catchlight upper-front (for wet/waxy specular & future compound eyes).
  - Warm olive leaf/trochanter bounce from below + very dim neutral-teal chamber dome (no milky wrap!).

Writes:
  assets_v18/studio_macro_v18.hdr       (1024x512 Radiance RGBE, float HDR up to ~28.0)
  assets_v18/studio_macro_v18.json      (card angles, intensities, contrast ratio)
"""
from __future__ import annotations

import json
import math
import os
import sys

sys.path.insert(0, "/tmp/py")
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, "assets_v18")
os.makedirs(ASSETS, exist_ok=True)


def smooth_rect(u, v, cu, cv, hw, hh, soft=0.06, oval=False):
    du = (u - cu + math.pi) % (2.0 * math.pi) - math.pi
    if oval:
        d = (du / hw) ** 2 + ((v - cv) / hh) ** 2
        return np.exp(-np.clip(d - 1.0, 0.0, 50.0) / max(soft, 1e-3)) * (d < 1.0 + 4.0 * soft)
    mx = 1.0 / (1.0 + np.exp(np.clip((np.abs(du) - hw) / soft, -40.0, 40.0)))
    my = 1.0 / (1.0 + np.exp(np.clip((np.abs(v - cv) - hh) / soft, -40.0, 40.0)))
    return mx * my


def write_hdr_rgbe(path: str, rgb: np.ndarray):
    """rgb: (H, W, 3) float32 linear radiance, row 0 = top (+Y)."""
    H, W, _ = rgb.shape
    maxc = np.max(rgb, axis=2)
    mant = np.zeros((H, W, 3), dtype=np.uint8)
    expo = np.zeros((H, W), dtype=np.uint8)
    nz = maxc > 1e-32
    m, e = np.frexp(maxc[nz])
    scale = m * 256.0 / maxc[nz]
    mant[nz] = np.clip(rgb[nz] * scale[:, None], 0, 255).astype(np.uint8)
    expo[nz] = (e + 128).astype(np.uint8)
    rgbe = np.dstack([mant, expo])
    with open(path, "wb") as f:
        f.write(b"#?RADIANCE\n# MonarchCam V18 Black-Flag Macro Studio\nFORMAT=32-bit_rle_rgbe\n\n")
        f.write(f"-Y {H} +X {W}\n".encode("ascii"))
        # Flat uncompressed RGBE scanlines (width < 8 uses flat; we can write flat for any width - valid Radiance)
        f.write(rgbe.astype(">u4" if False else np.uint8).tobytes())


def main():
    W, H = 1024, 512
    xs = (np.arange(W, dtype=np.float32) + 0.5) / W
    ys = (np.arange(H, dtype=np.float32) + 0.5) / H
    # Equirect: theta (azimuth around Y) in [-pi, pi], phi (elevation) in [+pi/2 .. -pi/2]
    # Three.js equirect convention: u=0.5 -> -Z (front when camera looks -Z); our camera looks toward -Z from +Z,
    # so camera-facing "front" is +Z => theta=0 maps to +Z here (we sample with our own mapping or standard).
    theta = xs[None, :] * 2.0 * math.pi - math.pi  # [-pi, pi]
    elev = (0.5 - ys[:, None]) * math.pi            # [+pi/2, -pi/2]
    U = np.broadcast_to(theta, (H, W))
    V = np.broadcast_to(elev, (H, W))

    # Base chamber: dark slate-teal upper dome (0.014) -> warm dark olive floor (0.022)
    up = np.clip(np.sin(V), -1.0, 1.0)
    dome_col = np.array([0.011, 0.017, 0.020], dtype=np.float32)
    floor_col = np.array([0.028, 0.024, 0.013], dtype=np.float32)
    t_floor = np.clip(-up * 1.4, 0.0, 1.0)[..., None]
    env = dome_col[None, None, :] * (1.0 - t_floor) + floor_col[None, None, :] * t_floor
    env = np.broadcast_to(env, (H, W, 3)).copy()

    cards = []

    def add_card(name, u_deg, v_deg, hw_deg, hh_deg, power, color, soft=0.05, oval=False):
        nonlocal env
        m = smooth_rect(U, V, math.radians(u_deg), math.radians(v_deg), math.radians(hw_deg), math.radians(hh_deg), soft=soft, oval=oval)
        env += m[..., None] * (power * np.asarray(color, dtype=np.float32))[None, None, :]
        cards.append({"name": name, "az_deg": u_deg, "el_deg": v_deg, "half_deg": [hw_deg, hh_deg], "power": power, "color": color})

    # KEY: diffused card 52 deg off-axis upper-left-front (Three.js front +Z = 90 deg)
    add_card("key_diffused_52L", u_deg=142.0, v_deg=38.0, hw_deg=18.0, hh_deg=16.0, power=6.4, color=[1.00, 0.94, 0.85], soft=0.07)
    # FILL: ~6.4:1 low bounce card lower-right-front (deep cinematic macro shadows, no milky wrap!)
    add_card("fill_bounce_6to1", u_deg=32.0, v_deg=-24.0, hw_deg=24.0, hh_deg=18.0, power=1.35, color=[0.90, 0.95, 1.00], soft=0.10)
    # RIM STRIPS: thin raking fiber strips behind subject for setae + ruby thin-edge transmission
    add_card("rim_fiber_backL", u_deg=-135.0, v_deg=22.0, hw_deg=8.0, hh_deg=38.0, power=14.0, color=[1.00, 0.80, 0.56], soft=0.04)
    add_card("rim_fiber_backR", u_deg=-52.0, v_deg=14.0, hw_deg=7.0, hh_deg=34.0, power=9.5, color=[0.82, 0.93, 1.00], soft=0.04)
    # SINGLE INTENTIONAL OVAL CATCHLIGHT high-left (only curved slopes catch it!)
    add_card("catchlight_oval", u_deg=118.0, v_deg=58.0, hw_deg=8.0, hh_deg=4.5, power=11.0, color=[1.00, 0.99, 0.96], soft=0.15, oval=True)
    # LEAF / SUBSTRATE BOUNCE CARD from below
    add_card("leaf_bounce_below", u_deg=90.0, v_deg=-58.0, hw_deg=65.0, hh_deg=18.0, power=1.15, color=[0.72, 0.70, 0.52], soft=0.22)

    # NEGATIVE FILL BLACK FLAGS:
    #  - Front flag right across camera-axis reflection zone (az=82 deg, el=+2 deg): front-facing flat normals
    #    reflect a DARK studio flag instead of a white softbox -> deep glossy chitin, not milky plastic!
    #  - Side flags at +-84 deg from front carve flank separation.
    flags = []
    for fname, u_deg, v_deg, hw, hh in (
        ("black_flag_front", 78.0, 0.0, 16.0, 18.0),
        ("black_flag_L", 174.0, 4.0, 15.0, 62.0),
        ("black_flag_R", 2.0, 4.0, 15.0, 62.0),
    ):
        m = smooth_rect(U, V, math.radians(u_deg), math.radians(v_deg), math.radians(hw), math.radians(hh), soft=0.035)
        env *= (1.0 - 0.92 * m[..., None])
        flags.append({"name": fname, "az_deg": u_deg, "el_deg": v_deg, "half_deg": [hw, hh], "attenuation": 0.92})

    env = np.maximum(env, 0.0004).astype(np.float32)
    out_hdr = os.path.join(ASSETS, "studio_macro_v18.hdr")
    write_hdr_rgbe(out_hdr, env)
    meta = {
        "width": W, "height": H,
        "key_to_fill_ratio": round(6.4 / 1.35, 2),
        "cards": cards,
        "negative_fill_flags": flags,
        "max_radiance": float(env.max()),
        "mean_radiance": float(env.mean()),
        "mapping_note": "Three.js equirectUv: theta=atan2(z,x); camera front +Z is theta=+90 deg; row 0 = +Y up",
    }
    with open(os.path.join(ASSETS, "studio_macro_v18.json"), "w") as f:
        json.dump(meta, f, indent=2)
    print(f"[HDRI] Wrote {out_hdr} max={env.max():.2f} mean={env.mean():.4f} key:fill={6.4/1.35:.2f}:1")


if __name__ == "__main__":
    main()
