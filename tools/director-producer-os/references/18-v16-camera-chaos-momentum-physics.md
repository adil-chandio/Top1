# V16 CAMERA CHAOS — Ultra Smooth Momentum / Physics / Inertia (Hollywood Glide)

> **CAMERA SAANS LETA HAI.** Robotic cut khatam. Har shot me momentum, inertia, parallax, velocity-continuity.

## 1. yomotsu/camera-controls — Hollywood Dolly Code
- **Why orbit controls fail:** Native OrbitControls linear, no inertia. `yomotsu/camera-controls` = `THREE.Camera` + smoothTime physics [yomotsu/camera-controls].
- **Config:** `smoothTime=0.25s, draggingSmoothTime=0.05s, dollyToCursor=true, infinityDolly=true, minDistance=0.8, maxDistance=25, colliderMeshes=[roomWalls]`.
- **Moves:** `dollyIn(2.0, true) + truck(0.5,0,true) + rotate(15deg,0,true)` — dolly + truck + pan ek saath, momentum se glide.
- **Boundary + collision:** `boundaryFriction=0.05, colliderMeshes` se camera wall me ghuse nahi — real operator jaisa.

## 2. Orbit-X Controls — 3-Mode Chaos
- **3 modes:** `orbit / isotropic / grounded` — har mode ka alag physics. Mode switch pe `smoothTime 0.3s` seamless blend, no jump [orbit-x-controls].
- **Isotropic:** Camera target ke saath move, world-fixed nahi — character follow me perfect.
- **Grounded:** Camera hamesha ground normal pe — building fly-through me horizon stable.

## 3. Natural Panoramic + Spin — Living Camera
- **natural-panoramic-controls:** World follows pointer — mouse drag pe world rotate, camera static illusion — Google Street View immersion [charlespwd].
- **spin-controls arcball:** Unlimited 360° spin, no gimbal lock, `trackball` damping 0.92 — building ke chaaron taraf orbit.
- **Momentum carry:** Cut pe velocity preserve — ShotA ka end velocity = ShotB ka start velocity * 0.85 — audience ko jhatka nahi, flow.

## 4. Cinematic Curves + Physical Rig (Preserved + Chaos Boost)
- **CinematicCurves:** `easeInOutCubic, spring(mass=1, stiffness=120, damping=14)` — 2nd-order spring physics (Iman Gadzhi) — camera mass feel.
- **evaluatePhysicalCameraRig:** `mass=2.5kg, focalLength=85mm, aperture=f1.8, shutter=1/48` — real Alexa physics + bokeh DOF.
- **30° rule + 180° axis:** Har cut >=30° separation, axis never cross — geography lock.

## 5. Parallax & Micro-Movement — Mind-Blowing Depth
- **FG/MG/BG layers:** FG leaves 0.5m, MG character 3m, BG tower 15m — dolly pe parallax 3× speed diff — WebGPU depth-of-field blur.
- **Micro-jitter:** Handheld mode me `0.02m sin(8Hz) + 0.01m sin(13Hz)` — breathing operator, not static tripod.
- **FOV breathing:** Emotional hit pe `fovX 22°→18°` in 0.6s (push-in) + DOF focus pull to eyes — brain ko kheench lo.

**Benchmark:** `smoothTime <=0.3s, infinityDolly ON, velocity-continuity >=0.85, FG/MG/BG parallax present, 30° separation pass`.

**Sources:** yomotsu/camera-controls 10k★ smoothTime/infinityDolly; rubenhussong/orbit-x-controls 3 modes; charlespwd/natural-panoramic-controls; PaulHax/spin-controls arcball.
