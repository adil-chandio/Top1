# THE STICK — 42 s master, v1

**File:** `video_full/THE-STICK_42s_delivery_v1.mp4` · 1080×1920 · 30 fps · 42.00 s · H.264 High · 90.7 MB (17.3 Mb/s, CRF 19 on a CRF 16 master)
**Archive master:** `video_full/THE-STICK_42s_master_v1.mp4` · same frames, CRF 16, 278 MB (not uploaded — over the 100 MB transfer limit)
**Frames:** 1260/1260, `video_full/frames/f_00000.jpg … f_01259.jpg` (602 MB, gitignored)

## How it was made

One pipeline, no shortcuts, no post-production outside the engine:

    stick_world.js  →  engine_laws.js (6 laws)  →  CinemaPost (DoF · shutter blur · halation · CA · grain · grade)
                    →  type_compositor.js (21 beats)  →  JPEG frames  →  libx264

- camera from the **plan** (`?cam=plan`), not the world's own table
- set dressing on (`?dress=all`) — 56 objects, the depth corridor behind the subject
- render: 78 minutes for 1260 frames on 2 vCPU / swiftshader (≈ 2.7 s/frame)
- encode: CRF 16 master, then a delivery pass; measured SSIM (Y) between them **0.933**

## Measured QA on the delivered file (`validators/media_qa.py`)

    frames.exact        OK    1260 frames
    look.no_black       OK    0 black seconds
    cut.flicker         OK    0 A→B→A luma spikes
    look.yavg_band      FAIL  20 dark / 16 blown of 42 s (27.0 at the void, 68.7 at 5 s)
    look.sat_band       FAIL  peaks at 15.3 against a 13.9 cap
    loop.seam           FAIL  first vs last frame MAE 14.3 (limit 9.5)
    audio.present       FAIL  no audio stream — sound is parked by instruction

**VERDICT: 3/7 — this is a picture-lock master, not a shippable film.**

## What is honest about v1

1. The film exists end to end at full quality: 1260 real frames, type and camera and set in every one.
2. The **actor is frozen** for most of it (stage 5, animation, has not been built) — five pairs of
   seconds are the same picture, which the contact sheet shows plainly.
3. Six seconds are near-empty (t = 11.5, 14.5, 15.5, 35.5, 38.5, 39.5).
4. Exposure is not yet under a law: the L0 exposure gate was proposed and is still unbuilt.
5. No sound, by instruction.

Fixes, in order: L0 exposure/grade law → empty-shot staging → stage 5 animation → sound bed → re-render.
