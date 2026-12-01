# 13 — V5 "Physics & Craft": the part that cannot be faked with taste

V4 gated the frame and the feeling. V5 gates the two things a director with ten years on
set has and a prompt does not: **what the glass and the body can physically do**, and
**whose craft this film is actually aiming at**.

## 1. Kinematics — the optics cannot be argued with

`v5/kinematics_v5.py` runs seven laws on every shot:

| law | the physics | what it kills |
|---|---|---|
| `shutter_180` | shutter = 1/(2·fps) → 180° of frame time | staccato or smeared motion |
| `motion_blur_budget` | blur_px = v · t_shutter · f_px / d, cap 0.5 % of frame height | camera smear on a "slow" move |
| `achievable_speed` | push 10–25 cm/s, follow ≤ 2.5 m/s | a dolly that is jogging |
| `gait_cadence` | stride ≈ 0.415 · height, 90–130 steps/min | walking at 2.9 m/s — a puppet on a rail |
| `cane_sync` | one cane sweep per two steps, ±25 % | a stick moving to its own rhythm |
| `gravity_fall_time` | t = √(2h/g), ±20 % | a lid that falls like it is underwater |
| `depth_of_field` | hyperfocal DoF, c = 0.0169 mm on the 20.25 mm portrait gate | "deep" shots that are 4 cm deep |

The DoF law is the one that hurts, and it is why the stick plan now carries per-shot
`aperture_T`: a 85 mm at 1.06 m and T2 is a **1.4 cm** plane — that is an eyelash, not a
face. If the plan says "deep", the stop must move.

180° shutter reference: shutter = 1/(fps × angle/360); at 30 fps the cinematic number is
1/60 s. ([camerabutter](https://camerabutter.com/blogs/the-camera-butter-reel/frame-rate-motion-blur-and-the-cinematic-look))

## 2. Spatial — the whole path, not one keyframe

`v5/spatial_v5.py` samples **48 points** along every camera move and measures the true
point-to-AABB distance to every prop **in that shot's scene**. Floor: 0.12 m of clearance
(camera body + matte box). It also enforces that props overlap only where a contact was
declared, and that anything resting on the floor actually touches it.

Props are scene-scoped now (`scene_id`, or `null` for the hero object that exists in every
set), because a chair that is 40 cm behind the lens in the void is not an error in the
world — it is an error in the plan.

## 3. Craft kernels — "vibe" as a measurement

`v5/craft_v5.py` holds seven kernels, each with measured bands for average shot length,
text cadence, lens language and moving-shot ratio:

| kernel | ASL | text/min | lenses | moving |
|---|---|---|---|---|
| amphitheater_v15 | 2.3–2.9 s | 25–36 | 35/50/85 | 0.35–0.65 |
| hour_market_v17 | 2.0–2.8 s | 20–34 | 24/35/50 | 0.40–0.70 |
| magnates_doc | 3.0–5.0 s | 16–30 | 24/35/50 | 0.45–0.75 |
| zack_d_films | 1.2–2.0 s | 14–28 | 50/85/100 | 0.30–0.70 |
| fern_science | 2.5–6.0 s | 6–20 | 35/50/85 | 0.35–0.70 |
| ali_abdaal | 2.4–4.0 s | 18–34 | 35/50/85 | 0.25–0.60 |
| iman_gadzhi | 1.8–3.0 s | 22–40 | 24/35/50 | 0.30–0.65 |

A film that hits no kernel is not "original", it is **unaimed** — and that is exactly the
sensation of watching something that feels like nobody's. The plan must name a kernel and
land inside it; one stray focal length is enough to fail the lens law.

## The stick after V5

| layer | before V5 | after |
|---|---|---|
| kinematics | not gated | 7/7 |
| spatial | one keyframe | 4/4 |
| craft | no kernel | 5/5 |
| level | 73.0 BLOCKED | 73.0 BLOCKED |

The seven remaining reds are still the same seven engine laws from V4 — no subsurface
scattering, dry eyes, carded hair, no involuntary motion, no prop wear, no ground breakup,
no lens character. Adding more gates will not move them. **The machine has to be built.**
