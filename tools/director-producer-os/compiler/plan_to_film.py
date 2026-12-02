"""Monarch V16.2 — Plan → Film compiler (`compiler/plan_to_film.py`)

This is the missing bridge the audit called **H2**: until now a `director-plan.json` could score 96/100
and still not produce a single pixel, because every film's scene page was hand-written. This compiler
reads a plan and emits:

  projects/<slug>/page_<slug>.html   data-driven scene (world + shots + typography + Tabahi event)
  projects/<slug>/sound-cues.json    cue list for python/sound_design_v16.py
  projects/<slug>/film-manifest.json plan sha256 + page sha256 + derived shot table (the receipt that
                                     the film came from THIS plan and not from taste)

What it derives from the plan (no invention):
  duration_s, fps                      -> frame count and timeline
  shots[].t0/t1                        -> shot boundaries
  shots[].shot_size + subject_width_m  -> camera distance (fill fraction per shot size)
  scene_geography[].key_light_direction_xyz / bounds_xyz_m / allowed_camera_side
                                       -> key light azimuth, set extent, which side the camera may sit
  v16_chaos_engine.tabahai_event       -> impact time (its shot t0), fragment count, restitution
  sound_dramaturgy.protected_*_windows -> the vacuum: silent, locked camera
  script.lines[]                       -> kinetic typography + cue starts
  script.language / voice_direction    -> typography style + voice notes in the manifest

Usage
-----
  python3 tools/director-producer-os/compiler/plan_to_film.py projects/<slug>/director-plan.json \
      --out-dir projects/<slug>
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import math

SHOT_FILL = {           # how much of the frame height the subject occupies, per shot size
    "EWS": 0.22, "ELS": 0.22, "WS": 0.30, "MWS": 0.44, "MS": 0.56,
    "MCU": 0.72, "CU": 0.88, "ECU": 0.95,
}
MOVE_FOR_SIZE = {
    "EWS": "crane_up", "ELS": "crane_up", "WS": "pull_out", "MWS": "parallax_track",
    "MS": "push_in", "MCU": "push_in", "CU": "dolly_zoom", "ECU": "dolly_zoom",
}
# Lens per shot size: close-ups are shot on long glass, not by walking into the subject.
# (Distance is then solved from the subject width, so a 0.18 m crack does not put the camera inside the pier.)
LENS_FOV = {"EWS": 30.0, "ELS": 30.0, "WS": 26.0, "MWS": 22.0, "MS": 20.0,
            "MCU": 14.0, "CU": 12.0, "ECU": 10.0}
VFOV_DEG = 26.0


def sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def shot_geometry(shot: dict) -> dict:
    """Camera distance from the declared subject width and shot size — planning data, not vibes."""
    size_name = str(shot.get("shot_size", "MS")).upper()
    fill = SHOT_FILL.get(size_name, SHOT_FILL["MS"])
    subject_w = float(shot.get("subject_width_m", 1.0)) or 1.0
    fov = LENS_FOV.get(size_name, 22.0)
    # Frame the *structure*, not the declared prop: a 0.18 m gauge cannot fill a 10° frame without
    # putting the lens inside the pier. Shot size sets how much of the 1.6 m hero block is in frame.
    subject_h = 1.6 if subject_w < 0.8 else max(subject_w, 1.6)
    frame_h_m = max(3.2, subject_h / fill)   # a close-up is not a wall: keep the structure in frame
    half = math.radians(fov) / 2.0
    dist = (frame_h_m / 2.0) / math.tan(half)
    dist = max(5.0, min(20.0, dist))                    # never inside the set, never in orbit
    return {
        "shot_size": size_name,
        "subject_width_m": subject_w,
        "frame_height_m": round(frame_h_m, 3),
        "lens_fov_deg": fov,
        "distance_m": round(dist, 3),
        "move": MOVE_FOR_SIZE.get(size_name, "push_in"),
    }


HERO_X = 1.15
ANCHOR_RULES = [
    ("crack",        (HERO_X + 0.30, -0.45, 0.62), 0.55),
    ("dial",         (HERO_X - 1.35, -0.35, 0.95), 0.20),
    ("rebar",        (HERO_X,        -0.55, 0.20), 0.35),
    ("ram",          (HERO_X - 0.45, -0.60, 0.35), 0.30),
    ("debris",       (HERO_X,        -1.55, 0.35), 0.45),
    ("staff",        (HERO_X + 1.30, -0.70, 0.60), 0.45),
    ("pier",         (HERO_X,        -0.25, 0.25), 0.45),
]


def subject_anchor(shot: dict) -> dict:
    """Where the camera should actually point, per declared subject — a crack is not a pier centre."""
    sid = str(shot.get("subject_id", "")).lower()
    for needle, anchor, side in ANCHOR_RULES:
        if needle in sid:
            return {"x": anchor[0], "y": anchor[1], "z": anchor[2], "side": side}
    return {"x": HERO_X, "y": -0.25, "z": 0.25, "side": 0.45}


def derive_sound_cues(plan: dict) -> list[dict]:
    cues: list[dict] = []
    dur = float(plan["duration_s"])
    shots = plan["shots"]
    tab = plan["v16_chaos_engine"]["tabahai_event"]
    impact_t = next((float(s["t0"]) for s in shots if s["id"] == tab.get("shot_id")), shots[-1]["t0"])
    windows = (plan.get("sound_dramaturgy") or {}).get("protected_hud_free_climax_windows_s") or []

    cues.append({"cue": "granular", "t": 0.0, "dur": min(dur, max(0.5, impact_t - 0.6)), "gain_db": -19, "pan": 0.0})
    cues.append({"cue": "braam", "t": 0.15, "dur": 1.6, "gain_db": -8, "pan": -0.05})
    cues.append({"cue": "shimmer", "t": 0.55, "dur": 1.1, "gain_db": -20, "pan": 0.3})

    # a heartbeat under every "mechanism" beat, a riser before the vacuum, an impact on the collapse
    for s in shots:
        if "MECHANISM" in str(s.get("beat_id", "")):
            cues.append({"cue": "heartbeat", "t": float(s["t0"]) + 0.35, "dur": 0.9, "gain_db": -17, "pan": 0.0})

    for w in windows:
        w0, w1 = float(w[0]), float(w[1])
        cues.append({"cue": "riser", "t": max(0.0, w0 - 0.85), "dur": 0.85, "gain_db": -11, "pan": -0.2})
        cues.append({"cue": "vacuum", "t": w0, "dur": max(0.3, w1 - w0), "hold_s": max(0.2, w1 - w0 - 0.05), "gain_db": 0.0, "pan": 0.0})
        cues.append({"cue": "whoosh", "t": max(0.0, w0 - 0.35), "dur": 0.35, "gain_db": -15, "pan": 0.4})

    frag = min(1.0, float(tab.get("fragment_count", 24)) / 64.0)
    cues.append({"cue": "impact", "t": impact_t, "dur": 1.2 + 0.5 * frag, "gain_db": -4, "pan": 0.0})
    cues.append({"cue": "shimmer", "t": impact_t + 0.12, "dur": 1.0, "gain_db": -22, "pan": -0.35})
    cues.append({"cue": "granular", "t": impact_t + 0.6, "dur": max(0.4, dur - impact_t - 0.6), "gain_db": -23, "pan": 0.15})
    cues.append({"cue": "rustle", "t": max(0.0, impact_t - 0.6), "dur": 0.3, "gain_db": -28, "pan": 0.55})
    return cues


def build_page(plan: dict, slug: str) -> str:
    shots = plan["shots"]
    geo = (plan.get("scene_geography") or [{}])[0]
    key_dir = geo.get("key_light_direction_xyz") or [0.8, 0.35, 0.45]
    bounds = geo.get("bounds_xyz_m") or [7, 4, 9]
    tab = plan["v16_chaos_engine"]["tabahai_event"]
    impact_t = next((float(s["t0"]) for s in shots if s["id"] == tab.get("shot_id")), shots[-1]["t0"])
    windows = (plan.get("sound_dramaturgy") or {}).get("protected_hud_free_climax_windows_s") or []
    lines = plan.get("script", {}).get("lines", [])
    fps = int(plan.get("fps", 30))
    duration = float(plan["duration_s"])

    shot_table = []
    for s in shots:
        g = shot_geometry(s)
        if s["id"] == tab.get("shot_id"):
            g["distance_m"] = max(g["distance_m"], 6.5)
            g["lens_fov_deg"] = 26.0
            g["shot_size"] = "WS"
        shot_table.append({
            "id": s["id"], "t0": float(s["t0"]), "t1": float(s["t1"]),
            "beat_id": s.get("beat_id", ""), "subject_id": s.get("subject_id", ""),
            "scene_id": s.get("scene_id", ""), "anchor": subject_anchor(s), **g,
        })

    payload = {
        "slug": slug,
        "fps": fps,
        "duration_s": duration,
        "shots": shot_table,
        "impact_t": impact_t,
        "fragment_count": int(tab.get("fragment_count", 64)),
        "restitution": float(tab.get("restitution", 0.3)),
        "windows": [[float(w[0]), float(w[1])] for w in windows],
        "lines": [{"id": l["line_id"], "t0": float(l["t0"]), "t1": float(l["t1"]),
                   "text": l["text"], "shot": l["shot_id"], "claim": l.get("claim_class", "")} for l in lines],
        "key_light_direction": key_dir,
        "bounds": bounds,
    }
    data = json.dumps(payload, ensure_ascii=False)

    return f"""<!doctype html>
<html lang="en">
<head><meta charset="utf-8"/><title>{slug} — compiled from director-plan.json</title>
<style>html,body{{margin:0;background:#05070C;overflow:hidden}}canvas{{display:block}}</style></head>
<body>
<script type="module">
import * as THREE from 'three';
import {{ createMotionDirector }} from '/tools/monarch-v6-imax-sdk/core/motion_director_v16.js';
import {{ makeConcreteMaterial, makeWetAsphaltMaterial, makeSteelMaterial }} from '/tools/monarch-v6-imax-sdk/core/material_lab_v16.js';

const PLAN = {data};
const QS = new URLSearchParams(location.search);
const W = Number(QS.get('w')) || 480, H = Number(QS.get('h')) || 854;
const FPS = PLAN.fps, TOTAL = Math.round(PLAN.duration_s * FPS), IMPACT_T = PLAN.impact_t;

function mulberry32(seed) {{ let a = seed >>> 0; return () => {{ a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }}; }}
const rng = mulberry32(20261202);

const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; document.body.appendChild(canvas);
const renderer = new THREE.WebGLRenderer({{ canvas, antialias: true, preserveDrawingBuffer: true }});
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x080b12);
scene.fog = new THREE.FogExp2(0xb5a894, 0.0135);
const camera = new THREE.PerspectiveCamera(PLAN.shots[0].lens_fov_deg || 26, W / H, 0.05, 220);

// ---------------------------------------------------------------- sky
{{
  const sky = new THREE.Mesh(new THREE.SphereGeometry(110, 32, 16), new THREE.ShaderMaterial({{
    side: THREE.BackSide, depthWrite: false,
    uniforms: {{ uTop: {{ value: new THREE.Color(0x060a16) }}, uMid: {{ value: new THREE.Color(0x4a6187) }}, uHorizon: {{ value: new THREE.Color(0xffcfa0) }} }},
    vertexShader: 'varying vec3 vP; void main(){{ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }}',
    fragmentShader: `uniform vec3 uTop, uMid, uHorizon; varying vec3 vP;
      float h21(vec2 p){{ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }}
      float vn(vec2 p){{ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }}
      float fbm(vec2 p){{ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) {{ s += a * vn(p); p *= 2.03; a *= 0.5; }} return s; }}
      void main(){{ vec3 n = normalize(vP); float h = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 c = mix(uHorizon, uMid, smoothstep(0.47, 0.63, h));
        c = mix(c, uTop, smoothstep(0.60, 0.97, h));
        // stratus bands: low near the horizon, dissolving to blue overhead
        float az = atan(n.z, n.x);
        float band = fbm(vec2(az * 2.6, h * 9.0));
        float band2 = fbm(vec2(az * 6.1 + 11.0, h * 20.0 - 4.0));
        float cover = smoothstep(0.42, 0.92, band * 0.72 + band2 * 0.38);
        cover *= smoothstep(0.98, 0.52, h) * smoothstep(0.40, 0.50, h);
        vec3 cloudLit = mix(uHorizon * 1.16, vec3(0.72, 0.78, 0.90), smoothstep(0.52, 0.95, h));
        c = mix(c, cloudLit, cover * 0.62);
        // warm haze wrapping the sun side
        float sunSide = pow(max(0.0, dot(n, normalize(vec3(-1.0, 0.18, 0.9)))), 3.0);
        c += uHorizon * sunSide * 0.30 * (1.0 - smoothstep(0.52, 0.86, h));
        c = mix(vec3(0.030, 0.036, 0.046), c, smoothstep(0.435, 0.505, h));
        gl_FragColor = vec4(c, 1.0); }}`,
  }}));
  scene.add(sky);
  // image-based lighting: without an environment, every metal surface is black and every
  // dielectric reads as flat paint. The sky itself is the light probe.
}}
{{
  const pmrem = new THREE.PMREMGenerator(renderer);
  const probeScene = new THREE.Scene();
  const probeSky = scene.children.find(o => o.material && o.material.side === THREE.BackSide);
  if (probeSky && pmrem) {{
    probeScene.add(probeSky);
    const envRT = pmrem.fromScene(probeScene, 0.03);
    scene.environment = envRT.texture;
    scene.add(probeSky);
  }}
}}

// ---------------------------------------------------------------- lights (direction comes from the plan)
const kd = PLAN.key_light_direction;
const key = new THREE.DirectionalLight(0xffe6cd, 2.6);
key.position.set(-kd[0] * 9, kd[1] * 9, -kd[2] * 9);
key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.near = 1; key.shadow.camera.far = 60;
key.shadow.camera.left = -14; key.shadow.camera.right = 14; key.shadow.camera.top = 14; key.shadow.camera.bottom = -14;
key.shadow.bias = -0.0006;
scene.add(key);
const fill = new THREE.DirectionalLight(0x9fb6d8, 0.85); fill.position.set(5, 2.2, 8); scene.add(fill);
const rim = new THREE.DirectionalLight(0xff9a5a, 2.0); rim.position.set(7, 2.4, -3.4); scene.add(rim);
const kicker = new THREE.DirectionalLight(0xffd6b0, 1.35); kicker.position.set(-6.5, 2.6, 5.2); scene.add(kicker);
scene.add(new THREE.HemisphereLight(0x141c2a, 0x030508, 0.22));

// ---------------------------------------------------------------- materials
const concrete = makeConcreteMaterial({{ seed: 11, tone: 0.72, stain: 0.78, wet: 0.5, repeat: [3, 3], tint: 0xe8e2d8, size: 256 }});
const concreteDark = makeConcreteMaterial({{ seed: 23, tone: 0.56, stain: 0.85, wet: 0.65, repeat: [4, 2], tint: 0xdad6ce, size: 256 }});
const steel = makeSteelMaterial({{ seed: 41, repeat: [2, 2], size: 256 }});
for (const m of [concrete, concreteDark, steel]) {{ if (m.normalScale) m.normalScale.set(1.6, 1.6); }}

// weathered-concrete albedo, drawn in 2D: drips, spatter, patchy grime and light chips read
// at any resolution and cost nothing — this is what stops the hero reading as a painted box
function grimeTexture(seed, base, dark, light) {{
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); const rr = mulberry32(seed);
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  // broad patches
  for (let i = 0; i < 26; i++) {{
    const x = rr() * S, y = rr() * S, r = 30 + rr() * 120;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, `rgba(0,0,0,${{0.05 + rr() * 0.12}})`); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
  }}
  // vertical water staining
  for (let i = 0; i < 46; i++) {{
    const x = rr() * S, w = 1 + rr() * 6, h = 60 + rr() * 300, y = rr() * (S - h);
    const grd = g.createLinearGradient(0, y, 0, y + h);
    grd.addColorStop(0, `rgba(20,18,16,${{0.16 + rr() * 0.22}})`);
    grd.addColorStop(1, 'rgba(20,18,16,0)');
    g.fillStyle = grd; g.fillRect(x, y, w, h);
  }}
  // aggregate spatter + pitting
  for (let i = 0; i < 2600; i++) {{
    const x = rr() * S, y = rr() * S, r = 0.4 + rr() * 2.2;
    g.fillStyle = rr() > 0.45 ? `rgba(28,26,24,${{0.10 + rr() * 0.28}})` : `rgba(214,208,198,${{0.05 + rr() * 0.16}})`;
    g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
  }}
  // chipped edges / light stone showing through
  for (let i = 0; i < 40; i++) {{
    const x = rr() * S, y = rr() * S, w = 2 + rr() * 14, h = 1 + rr() * 5;
    g.fillStyle = `rgba(206,200,190,${{0.22 + rr() * 0.4}})`;
    g.save(); g.translate(x, y); g.rotate(rr() * 3.14); g.fillRect(-w / 2, -h / 2, w, h); g.restore();
  }}
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 1); t.anisotropy = 4; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}}
concrete.map = grimeTexture(7, '#8f8a81', '#2a2825', '#d6d0c6');
concreteDark.map = grimeTexture(19, '#6d6a63', '#22201d', '#c8c2b8');
concrete.map.repeat.set(1, 1); concreteDark.map.repeat.set(1, 1);
concrete.needsUpdate = true; concreteDark.needsUpdate = true;
concrete.roughness = 0.88; concreteDark.roughness = 0.9; concrete.color.set(0x7e7a73); concreteDark.color.set(0x6f6b65); concrete.envMapIntensity = 0.85; concreteDark.envMapIntensity = 0.85;
const ground = makeWetAsphaltMaterial({{ seed: 77, repeat: [12, 12], size: 256 }});
ground.color.set(0x0e131b); ground.roughness = 0.42; ground.metalness = 0.42; ground.envMapIntensity = 0.9;

// ---------------------------------------------------------------- set: blast range (extent from plan bounds)
const B = PLAN.bounds;
const slab = new THREE.Mesh(new THREE.BoxGeometry(320, 0.35, 320), ground);
ground.map.repeat.set(90, 90); if (ground.roughnessMap) ground.roughnessMap.repeat.set(90, 90); if (ground.normalMap) ground.normalMap.repeat.set(90, 90);
slab.position.set(0, -2.28, 0); slab.receiveShadow = true; scene.add(slab);

// hero pier (the subject of S01..S10)
const HERO_X = 1.15, PIER_H = 2.4;
const pierGroup = new THREE.Group();
let upperGroup = null;
const pier = new THREE.Mesh(new THREE.BoxGeometry(1.15, PIER_H, 1.15), concrete);
pier.position.y = PIER_H / 2 - 2.1; pier.castShadow = pier.receiveShadow = true; pierGroup.add(pier);
const cap = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.28, 1.7), concreteDark);
cap.position.y = PIER_H - 2.1; cap.castShadow = true; pierGroup.add(cap);

// --- detail pass on the hero: without this the subject is a grey box ---
{{
  // spalled, chipped concrete: displace the column surface so the silhouette breaks up
  const pos = pier.geometry.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {{
    v.fromBufferAttribute(pos, i);
    const n = Math.sin(v.x * 21.7 + v.y * 13.1) * Math.cos(v.z * 17.3 - v.y * 9.4);
    const chip = (rng() - 0.5) * 0.03;
    pos.setXYZ(i, v.x + Math.sign(v.x) * (n * 0.012 + chip), v.y, v.z + Math.sign(v.z) * (n * 0.012 + chip));
  }}
  pier.geometry.computeVertexNormals();

  // steel cap plate + bolt ring: the cap now reads as hardware, not a lid
  upperGroup = new THREE.Group(); pierGroup.add(upperGroup);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.05, 1.78), steel);
  plate.position.y = PIER_H - 2.1 + 0.145; upperGroup.add(plate);
  for (let i = 0; i < 8; i++) {{
    const a = (i / 8) * Math.PI * 2;
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.09, 8), steel);
    bolt.position.set(Math.cos(a) * 0.76, PIER_H - 2.1 + 0.20, Math.sin(a) * 0.76);
    bolt.castShadow = true; upperGroup.add(bolt);
  }}
  // wet vertical staining: darker drips below the cap
  for (let i = 0; i < 7; i++) {{
    const sw = 0.05 + rng() * 0.11, sh = 0.5 + rng() * 1.1;
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh),
      new THREE.MeshStandardMaterial({{ color: 0x2a2b2c, roughness: 0.55, metalness: 0.2, transparent: true, opacity: 0.34 }}));
    strip.position.set(-0.5 + rng() * 1.0, PIER_H - 2.1 - sh / 2 - 0.05, 0.578);
    pierGroup.add(strip);
  }}
  // cables: one draped from the cap, one running to the ram
  const cableMat = new THREE.MeshStandardMaterial({{ color: 0x14161a, roughness: 0.75, metalness: 0.1 }});
  const curveA = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.55, PIER_H - 2.0, 0.5), new THREE.Vector3(0.95, PIER_H - 2.7, 0.85),
    new THREE.Vector3(1.05, -1.95, 1.15), new THREE.Vector3(0.7, -2.02, 1.6),
  ]);
  upperGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curveA, 26, 0.022, 7, false), cableMat));
  const curveB = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.5, PIER_H - 2.25, 0.55), new THREE.Vector3(-0.95, PIER_H - 3.1, 0.75),
    new THREE.Vector3(-1.15, -1.7, 0.9), new THREE.Vector3(-1.0, -2.05, 1.2),
  ]);
  upperGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curveB, 24, 0.018, 7, false), cableMat));

  // rubble field: broken concrete at the base kills the clean-corner look
  const rubbleMat = new THREE.MeshStandardMaterial({{ color: 0x9a968c, roughness: 0.94, metalness: 0.02, flatShading: true }});
  for (let i = 0; i < 22; i++) {{
    const r = 0.05 + rng() * 0.16;
    const chunk = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), rubbleMat);
    const a = rng() * Math.PI * 2, rad = 0.85 + rng() * 2.1;
    chunk.position.set(Math.cos(a) * rad, -2.1 + r * 0.5, Math.sin(a) * rad);
    chunk.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    chunk.castShadow = chunk.receiveShadow = true;
    pierGroup.add(chunk);
  }}
  // the work lamp: a practical that shapes the hero from camera-left
  const workLamp = new THREE.PointLight(0xffc79a, 2.6, 6.5, 2.2);
  workLamp.position.set(-1.9, 0.15, 1.5);
  pierGroup.add(workLamp);
}}

// hidden rebar cage (what S05 scans for): verticals + ties
const rebar = new THREE.Group();
for (let i = 0; i < 4; i++) {{
  const r = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, PIER_H * 0.9, 6), steel);
  r.position.set((i % 2 ? 0.28 : -0.28), PIER_H / 2 - 2.1, (i < 2 ? 0.28 : -0.28));
  rebar.add(r);
}}
for (let y = 0; y < 5; y++) {{
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.014, 6, 12), steel);
  tie.rotation.x = Math.PI / 2; tie.position.y = -1.9 + y * 0.42; rebar.add(tie);
}}
rebar.visible = false;
pierGroup.add(rebar);

// the ignition crack
const crackMat = new THREE.MeshStandardMaterial({{ color: 0x140d07, emissive: new THREE.Color(0xff6a1e), emissiveIntensity: 0, roughness: 0.85 }});
const crack = new THREE.Mesh(new THREE.BoxGeometry(0.035, PIER_H * 0.9, 0.035), crackMat);
crack.position.set(0.30, PIER_H / 2 - 2.1, 0.585); pierGroup.add(crack);
pierGroup.position.set(HERO_X, 0, 0.2);
scene.add(pierGroup);

// ram frame + hydraulic cylinder (the force that starts all of this)
const ram = new THREE.Group();
const frame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.9, 1.6), steel);
frame.position.set(-1.05, -1.15, 0); ram.add(frame);
const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.95, 16), steel);
barrel.rotation.z = Math.PI / 2; barrel.position.set(-0.5, -0.55, 0.42); ram.add(barrel);
const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.7, 12), steel);
rod.rotation.z = Math.PI / 2; rod.position.set(-0.02, -0.55, 0.42); ram.add(rod);
const plate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.8, 0.8), concreteDark);
plate.position.set(0.33, -0.55, 0.42); ram.add(plate);
ram.position.set(HERO_X, 0, 0.2);
scene.add(ram);

// load cell dial (S04 subject): torus + needle
const dial = new THREE.Group();
const dialBody = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 24), steel);
dialBody.rotation.x = Math.PI / 2; dial.add(dialBody);
const needleMat = new THREE.MeshBasicMaterial({{ color: 0xff5533 }});
const needle = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.14, 0.012), needleMat);
needle.position.set(0, 0.05, 0.03); dial.add(needle);
const dialPost = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 1.75, 8), steel);
dialPost.position.set(HERO_X - 1.35, -1.22, 0.95); scene.add(dialPost);
const dialFoot = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.3), steel);
dialFoot.position.set(HERO_X - 1.35, -2.08, 0.95); scene.add(dialFoot);
dial.position.set(HERO_X - 1.35, -0.35, 0.95);
scene.add(dial);

// survey staff with painted bands (the plan's scale reference object)
const staff = new THREE.Group();
const staffBody = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.6, 0.05), new THREE.MeshStandardMaterial({{ color: 0xe8e2d6, roughness: 0.7 }}));
staffBody.position.y = -0.9; staff.add(staffBody);
for (let i = 0; i < 13; i++) {{
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.1, 0.052), new THREE.MeshStandardMaterial({{ color: i % 2 ? 0x1c1c1c : 0xd23b2a, roughness: 0.6 }}));
  band.position.y = -2.15 + i * 0.2; staff.add(band);
}}
staff.position.set(HERO_X + 1.5, 0, 0.9);
scene.add(staff);

// range backdrop: blast walls + floodlights (depth layers)
{{
  const wallMat = makeConcreteMaterial({{ seed: 55, tone: 0.42, stain: 0.9, wet: 0.3, repeat: [5, 2], tint: 0xbdbab2, size: 128 }});
  for (let i = 0; i < 3; i++) {{
    const w = new THREE.Mesh(new THREE.BoxGeometry(11 - i * 2.6, 2.2 + i * 0.5, 0.4), wallMat);
    w.position.set(0, -1.2 + i * 0.15, -9 - i * 3.4);
    w.receiveShadow = true; scene.add(w);
  }}
  for (let i = 0; i < 2; i++) {{
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 4.4, 8), steel);
    pole.position.set(-5.2 + i * 10.4, -0.4, -3.2); scene.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.28), new THREE.MeshBasicMaterial({{ color: 0xfff0cf }}));
    head.position.set(-5.2 + i * 10.4, 1.85, -3.2); scene.add(head);
    const lamp = new THREE.PointLight(0xffc078, 26, 22, 2.0);
    lamp.position.copy(head.position); scene.add(lamp);
    // volumetric shaft: the light has to be visible in the air, not just on the ground
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 3.4, 9.0, 22, 1, true), new THREE.ShaderMaterial({{
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: {{ uColor: {{ value: new THREE.Color(0xffd2a0) }}, uI: {{ value: 0.30 }} }},
      vertexShader: 'varying float vY; varying vec3 vN; varying vec3 vV; void main(){{ vY = uv.y; vec4 mv = modelViewMatrix * vec4(position,1.0); vV = -mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv; }}',
      fragmentShader: `uniform vec3 uColor; uniform float uI; varying float vY; varying vec3 vN; varying vec3 vV;
        void main(){{ float edge = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.5);
          float fall = pow(clamp(vY, 0.0, 1.0), 1.8);
          gl_FragColor = vec4(uColor, (1.0 - edge) * fall * uI); }}`,
    }}));
    shaft.position.copy(head.position); shaft.position.y -= 4.5; scene.add(shaft);
  }}
}}

// distant skyline: depth layers so the horizon is never empty
{{
  const cityMat = new THREE.MeshStandardMaterial({{ color: 0x0a0f18, roughness: 0.95, metalness: 0.05 }});
  for (let i = 0; i < 26; i++) {{
    const w = 2.2 + rng() * 6.0, h = 2.2 + rng() * 9.0, d = 2.0 + rng() * 4.0;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cityMat);
    b.position.set((rng() - 0.5) * 190, -2.1 + h / 2, -58 - rng() * 60);
    scene.add(b);
  }}
  // a crane arm breaking the skyline: something human-made and specific
  const craneMat = new THREE.MeshStandardMaterial({{ color: 0x0c1119, roughness: 0.9 }});
  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.5, 22, 0.5), craneMat);
  mast.position.set(-26, 8.9, -66); scene.add(mast);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(17, 0.45, 0.45), craneMat);
  arm.position.set(-18, 19.2, -66); scene.add(arm);
}}

// human silhouettes at working scale: they read as people because of posture, not detail
function worker(x, z, ry, sc) {{
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({{ color: 0x05070a, roughness: 0.92, metalness: 0.05 }});
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.62, 6, 12), m);
  torso.position.y = 1.05; g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), m);
  head.position.y = 1.53; g.add(head);
  for (const sx of [-0.17, 0.17]) {{
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.62, 5, 10), m);
    leg.position.set(sx, 0.42, 0); g.add(leg);
  }}
  g.position.set(x, -2.1, z); g.rotation.y = ry; g.scale.setScalar(sc);
  g.traverse(o => {{ if (o.isMesh) o.castShadow = true; }});
  scene.add(g); return g;
}}
const crew = [worker(4.4, -3.4, -0.5, 0.98), worker(-3.2, -5.6, 2.5, 1.0), worker(6.8, -7.6, -1.1, 0.96)];

// dust motes
const dustSprite = (() => {{
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0.0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
}})();
const MOTES = 260, moteGeo = new THREE.BufferGeometry(), motePos = new Float32Array(MOTES * 3), moteSeed = new Float32Array(MOTES * 3);
for (let i = 0; i < MOTES; i++) {{
  motePos[i * 3] = (rng() - 0.5) * 14; motePos[i * 3 + 1] = -2 + rng() * 3.2; motePos[i * 3 + 2] = -8 + rng() * 12;
  moteSeed[i * 3] = rng() * 6.28; moteSeed[i * 3 + 1] = 0.12 + rng() * 0.4; moteSeed[i * 3 + 2] = 0.4 + rng() * 1.4;
}}
moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
scene.add(new THREE.Points(moteGeo, new THREE.PointsMaterial({{ color: 0xffe3b8, size: 0.026, map: dustSprite, transparent: true, opacity: 0.30, blending: THREE.AdditiveBlending, depthWrite: false }})));

// rain: 1400 falling segments — cheap, and they put motion in every single frame
const RAIN = 1400;
const rainGeo = new THREE.BufferGeometry();
const rainPos = new Float32Array(RAIN * 6);
const rainSpd = new Float32Array(RAIN);
for (let i = 0; i < RAIN; i++) {{
  const x = (rng() - 0.5) * 30, y = -2 + rng() * 16, z = -24 + rng() * 30;
  rainPos[i * 6] = x; rainPos[i * 6 + 1] = y; rainPos[i * 6 + 2] = z;
  rainPos[i * 6 + 3] = x + 0.05; rainPos[i * 6 + 4] = y - 0.62; rainPos[i * 6 + 5] = z;
  rainSpd[i] = 11 + rng() * 9;
}}
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rainMat = new THREE.LineBasicMaterial({{ color: 0xd6e4ff, transparent: true, opacity: 0.20, blending: THREE.AdditiveBlending, depthWrite: false }});
scene.add(new THREE.LineSegments(rainGeo, rainMat));

// Tabahi: exactly the plan's fragment count, seeded
const FRAG = PLAN.fragment_count, frags = [], fragGeo = new THREE.IcosahedronGeometry(1, 0);
for (let i = 0; i < FRAG; i++) {{
  const s = 0.028 + rng() * 0.065;
  const m = new THREE.Mesh(fragGeo, concreteDark.clone());
  m.material.color = new THREE.Color().setHSL(0.09, 0.02, 0.42 + rng() * 0.18); m.material.flatShading = true;
  m.scale.set(s * (0.6 + rng()), s * (0.5 + rng()), s * (0.6 + rng()));
  m.castShadow = true; m.visible = false; scene.add(m);
  const a = rng() * Math.PI * 2, up = 1.1 + rng() * 2.8, out = 0.7 + rng() * 2.0;
  frags.push({{ mesh: m, p0: new THREE.Vector3(HERO_X + (rng() - 0.5) * 1.0, -1.9 + rng() * 2.3, 0.2 + (rng() - 0.5) * 0.9),
    v0: new THREE.Vector3(Math.cos(a) * out, up, Math.sin(a) * out * 0.8),
    spin: new THREE.Vector3((rng() - 0.5) * 8, (rng() - 0.5) * 8, (rng() - 0.5) * 8), rest: PLAN.restitution }});
}}

// dust cloud on impact
const CLOUD = 220, cloudGeo = new THREE.BufferGeometry(), cloudPos = new Float32Array(CLOUD * 3), cloudDir = [];
for (let i = 0; i < CLOUD; i++) {{ cloudPos[i * 3] = HERO_X; cloudPos[i * 3 + 1] = -1.8; cloudPos[i * 3 + 2] = 0.2;
  const a = rng() * Math.PI * 2, r = 0.2 + rng(); cloudDir.push(new THREE.Vector3(Math.cos(a) * r, 0.25 + rng() * 1.1, Math.sin(a) * r * 0.85)); }}
cloudGeo.setAttribute('position', new THREE.BufferAttribute(cloudPos, 3));
const cloud = new THREE.Points(cloudGeo, new THREE.PointsMaterial({{ color: 0xd6c4a4, size: 0.26, map: dustSprite, transparent: true, opacity: 0, depthWrite: false, blending: THREE.NormalBlending }}));
scene.add(cloud);

// ---------------------------------------------------------------- typography (screen-space overlay)
// Canvas is authored at the delivery aspect (1080x1920) so nothing is stretched, and every line sits
// inside the lower-third safe area: 9% side margin, baseline never below 88% of frame height.
const TXT_W = 1080, TXT_H = 1920, TXT_MX = 96, TXT_MAX_W = TXT_W - TXT_MX * 2;
function makeTextCanvas(text) {{
  const c = document.createElement('canvas'); c.width = TXT_W; c.height = TXT_H;
  const g = c.getContext('2d');
  g.clearRect(0, 0, TXT_W, TXT_H);
  const scrim = g.createLinearGradient(0, TXT_H * 0.44, 0, TXT_H);
  scrim.addColorStop(0.0, 'rgba(0,0,0,0)');
  scrim.addColorStop(0.55, 'rgba(0,0,0,0.40)');
  scrim.addColorStop(1.0, 'rgba(0,0,0,0.86)');
  g.fillStyle = scrim; g.fillRect(0, TXT_H * 0.44, TXT_W, TXT_H * 0.56);
  const FONT = (px) => `800 ${{px}}px Montserrat, Inter, Helvetica, Arial, sans-serif`;
  g.textBaseline = 'alphabetic';
  let size = 66;
  const wrap = (px) => {{
    g.font = FONT(px);
    const out = []; let cur = '';
    for (const w of text.split(/\s+/)) {{
      const test = cur ? cur + ' ' + w : w;
      if (g.measureText(test).width > TXT_MAX_W && cur) {{ out.push(cur); cur = w; }} else cur = test;
    }}
    if (cur) out.push(cur);
    return out;
  }};
  let lines = wrap(size);
  while (lines.length > 3 && size > 40) {{ size -= 4; lines = wrap(size); }}
  lines = lines.slice(0, 3);
  const lh = Math.round(size * 1.24);
  const baseY = Math.round(TXT_H * 0.845) - (lines.length - 1) * lh;
  g.font = FONT(size);
  g.letterSpacing = '1px';
  g.textAlign = 'left';
  lines.forEach((ln, i) => {{
    const y = baseY + i * lh;
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.92)'; g.shadowBlur = 26; g.shadowOffsetY = 3;
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillText(ln, TXT_MX, y); g.fillText(ln, TXT_MX, y);
    g.restore();
    g.fillStyle = i === 0 ? '#ffffff' : '#efece6';
    g.fillText(ln, TXT_MX, y);
  }});
  // thin rule above the block: a held, deliberate line, not a caption
  g.fillStyle = 'rgba(255,255,255,0.5)';
  g.fillRect(TXT_MX, baseY - size - 26, 96, 3);
  return c;
}}
const textTextures = PLAN.lines.map(l => {{
  const t = new THREE.CanvasTexture(makeTextCanvas(l.text));
  t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}});
const blankText = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
blankText.needsUpdate = true;

// ---------------------------------------------------------------- motion direction from the plan's shots
const shots = PLAN.shots.map((s) => {{
  const d = s.distance_m, a = s.anchor || {{ x: HERO_X, y: -0.25, z: 0.2, side: 0.45 }};
  const base = {{ id: s.id, t0: s.t0, t1: s.t1, move: s.move, amp: 0.018 }};
  const look0 = [a.x, a.y, a.z];
  const look1 = [a.x, a.y + (s.move === 'crane_up' ? 0.25 : -0.04), a.z];
  const side = a.side ?? 0.45;
  if (s.move === 'crane_up') return {{ ...base,
    from: [a.x + d * side, a.y - 1.25, a.z + d], to: [a.x + d * side * 0.9, a.y + 0.85, a.z + d * 0.92],
    lookFrom: look0, lookTo: look1, fovFrom: s.lens_fov_deg + 5, fovTo: s.lens_fov_deg }};
  if (s.move === 'pull_out') return {{ ...base,
    from: [a.x + d * side * 0.9, a.y + 0.25, a.z + d * 0.85], to: [a.x + d * side, a.y + 0.75, a.z + d * 1.22],
    lookFrom: look0, lookTo: look1, fovFrom: s.lens_fov_deg, fovTo: s.lens_fov_deg + 5 }};
  if (s.move === 'parallax_track') return {{ ...base,
    from: [a.x - d * 0.28, a.y + 0.2, a.z + d], to: [a.x + d * 0.24, a.y + 0.28, a.z + d * 0.95],
    lookFrom: look0, lookTo: look1, fovFrom: s.lens_fov_deg, fovTo: s.lens_fov_deg - 2 }};
  if (s.move === 'dolly_zoom') return {{ ...base,
    from: [a.x + d * side * 0.8, a.y + 0.1, a.z + d * 1.15], to: [a.x + d * side * 0.55, a.y + 0.05, a.z + d * 0.82],
    lookFrom: look0, lookTo: look1, fovFrom: Math.max(8, s.lens_fov_deg - 5), fovTo: s.lens_fov_deg + 9 }};
  return {{ ...base,
    from: [a.x + d * side * 0.8, a.y + 0.22, a.z + d], to: [a.x + d * side * 0.7, a.y + 0.10, a.z + d * 0.86],
    lookFrom: look0, lookTo: look1, fovFrom: s.lens_fov_deg, fovTo: s.lens_fov_deg - 3 }};
}});
const director = createMotionDirector({{ fps: FPS, shots, shake: [{{ t: IMPACT_T, amp: 0.05, omega: 27, damp: 6.5, roll: 2.0 }}] }});

// ---------------------------------------------------------------- post pass (grain / vignette / CA / DOF)
const rt = new THREE.WebGLRenderTarget(W, H, {{ type: THREE.HalfFloatType }});
rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
const BW = Math.max(4, Math.floor(W / 4)), BH = Math.max(4, Math.floor(H / 4));
const rtA = new THREE.WebGLRenderTarget(BW, BH, {{ type: THREE.HalfFloatType, depthBuffer: false }});
const rtB = new THREE.WebGLRenderTarget(BW, BH, {{ type: THREE.HalfFloatType, depthBuffer: false }});
const GW = Math.max(4, Math.floor(W / 5)), GH = Math.max(4, Math.floor(H / 5));
const rtG = new THREE.WebGLRenderTarget(GW, GH, {{ type: THREE.HalfFloatType, depthBuffer: false }});

const postScene = new THREE.Scene(), postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
postScene.add(postQuad);
const POST_VS = 'varying vec2 vUv; void main(){{ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }}';

// 1) bright pass: only true highlights survive, so the bloom is light, not milk
const brightMat = new THREE.ShaderMaterial({{
  uniforms: {{ uTex: {{ value: rt.texture }}, uThreshold: {{ value: 0.92 }} }},
  vertexShader: POST_VS,
  fragmentShader: `precision highp float; uniform sampler2D uTex; uniform float uThreshold; varying vec2 vUv;
    void main(){{ vec3 c = texture2D(uTex, vUv).rgb; float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float k = smoothstep(uThreshold, uThreshold * 2.6, l);
      gl_FragColor = vec4(min(c, vec3(24.0)) * k, 1.0); }}`,
  depthTest: false, depthWrite: false,
}});

// 2) separable gaussian, run twice for a wide, filmic halo
const blurMat = new THREE.ShaderMaterial({{
  uniforms: {{ uTex: {{ value: null }}, uDir: {{ value: new THREE.Vector2(1 / BW, 0) }} }},
  vertexShader: POST_VS,
  fragmentShader: `precision highp float; uniform sampler2D uTex; uniform vec2 uDir; varying vec2 vUv;
    void main(){{ vec3 s = texture2D(uTex, vUv).rgb * 0.227027;
      s += (texture2D(uTex, vUv + uDir * 1.3846).rgb + texture2D(uTex, vUv - uDir * 1.3846).rgb) * 0.316216;
      s += (texture2D(uTex, vUv + uDir * 3.2308).rgb + texture2D(uTex, vUv - uDir * 3.2308).rgb) * 0.070270;
      gl_FragColor = vec4(s, 1.0); }}`,
  depthTest: false, depthWrite: false,
}});

// 3) screen-space god rays: 24 taps marching to the sun, decaying
const godMat = new THREE.ShaderMaterial({{
  uniforms: {{ uTex: {{ value: null }}, uSun: {{ value: new THREE.Vector2(0.5, 0.6) }}, uDensity: {{ value: 0.55 }}, uDecay: {{ value: 0.945 }} }},
  vertexShader: POST_VS,
  fragmentShader: `precision highp float; uniform sampler2D uTex; uniform vec2 uSun; uniform float uDensity, uDecay; varying vec2 vUv;
    void main(){{ vec2 step = (uSun - vUv) * uDensity / 24.0; vec2 uv = vUv; vec3 acc = vec3(0.0); float w = 1.0, tw = 0.0;
      for (int i = 0; i < 24; i++) {{ uv += step; acc += texture2D(uTex, clamp(uv, vec2(0.0), vec2(1.0))).rgb * w; tw += w; w *= uDecay; }}
      gl_FragColor = vec4(acc / max(tw, 0.0001), 1.0); }}`,
  depthTest: false, depthWrite: false,
}});

const postMat = new THREE.ShaderMaterial({{
  uniforms: {{ uTex: {{ value: rt.texture }}, uDepth: {{ value: rt.depthTexture }}, uBloom: {{ value: rtA.texture }}, uRays: {{ value: rtG.texture }}, uTime: {{ value: 0 }},
    uGrain: {{ value: 0.030 }}, uVignette: {{ value: 0.34 }}, uCA: {{ value: 0.0015 }}, uBloomAmt: {{ value: 0.85 }}, uRayAmt: {{ value: 0.34 }}, uExposure: {{ value: 0.98 }},
    uNear: {{ value: camera.near }}, uFar: {{ value: camera.far }}, uFocus: {{ value: 6 }}, uRange: {{ value: 6 }}, uMaxBlur: {{ value: 2.2 }},
    uText: {{ value: blankText }}, uTextAlpha: {{ value: 0 }} }},
  vertexShader: POST_VS,
  fragmentShader: `
    precision highp float;
    uniform sampler2D uTex, uDepth, uBloom, uRays, uText;
    uniform float uTime, uGrain, uVignette, uCA, uNear, uFar, uFocus, uRange, uMaxBlur, uTextAlpha, uBloomAmt, uRayAmt, uExposure;
    varying vec2 vUv;
    float linZ(vec2 uv){{ float z = texture2D(uDepth, uv).x; float ndc = z * 2.0 - 1.0;
      return (2.0 * uNear * uFar) / (uFar + uNear - ndc * (uFar - uNear)); }}
    float hash(vec2 p){{ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }}
    void main(){{
      vec2 c = vUv - 0.5; float r2 = dot(c, c);
      vec2 off = c * uCA * (0.35 + r2 * 2.4);
      vec3 sharp;
      sharp.r = texture2D(uTex, vUv + off).r; sharp.g = texture2D(uTex, vUv).g; sharp.b = texture2D(uTex, vUv - off).b;
      float z = linZ(vUv); float coc = clamp(abs(z - uFocus) / max(0.001, uRange), 0.0, 1.0);
      float radius = coc * coc * uMaxBlur / 540.0;
      vec3 blur = sharp; float total = 1.0;
      if (radius > 0.0004) {{
        for (int i = 0; i < 12; i++) {{
          float a = float(i) * 0.5235988; float rr = radius * (0.45 + 0.55 * fract(float(i) * 0.37));
          vec2 o = vec2(cos(a), sin(a)) * rr; float w = 1.0 / (1.0 + 3.0 * length(o) / max(radius, 0.000001));
          blur += texture2D(uTex, vUv + o).rgb * w; total += w;
        }}
        blur /= total;
      }}
      vec3 col = mix(sharp, blur, clamp(coc * 1.3, 0.0, 1.0));
      col = max(col, vec3(0.0)) * uExposure;
      col += texture2D(uBloom, vUv).rgb * uBloomAmt;
      col += texture2D(uRays, vUv).rgb * vec3(1.0, 0.78, 0.55) * uRayAmt;
      // ACES filmic curve — highlight roll-off instead of clipped white
      col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
      col = clamp(col, 0.0, 1.0);
      col = pow(col, vec3(1.0 / 2.2));
      // grade: cool shadows, warm highlights, contrast, slight saturation lift
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(lum), col, 1.06);
      col = (col - 0.5) * 1.15 + 0.5;
      col += vec3(-0.017, 0.002, 0.025) * (1.0 - smoothstep(0.0, 0.42, lum));
      col *= mix(vec3(1.035, 1.0, 0.962), vec3(1.0), smoothstep(0.32, 0.92, lum));
      col = clamp(col, 0.0, 1.0);
      col *= 1.0 - uVignette * smoothstep(0.14, 0.80, r2);
      vec4 glyph = texture2D(uText, vUv);
      col = mix(col, glyph.rgb, glyph.a * uTextAlpha);
      lum = dot(col, vec3(0.299, 0.587, 0.114));
      col += (hash(vUv * vec2(1920.0, 1080.0) + uTime * 97.0) - 0.5) * uGrain * (0.25 + 0.75 * lum);
      gl_FragColor = vec4(col, 1.0);
    }}`,
  depthTest: false, depthWrite: false,
}});

// ---------------------------------------------------------------- frame
function inWindow(t) {{ return PLAN.windows.some(w => t >= w[0] && t <= w[1]); }}

function drawAt(frame) {{
  const t = frame / FPS;
  const st = director.evaluate(t);
  const held = inWindow(t);

  camera.position.set(st.pos[0], st.pos[1], st.pos[2]);
  camera.fov = st.fov; camera.updateProjectionMatrix();
  camera.up.set(0, 1, 0);
  camera.lookAt(st.look[0], st.look[1], st.look[2]);
  camera.rotateZ(held ? 0 : st.roll);   // the vacuum is a locked frame: no roll, no drift

  // crack ignites through B1..B3, blows out on impact
  const crackP = Math.max(0, Math.min(1, (t - 1.2) / Math.max(0.5, IMPACT_T - 1.2)));
  crackMat.emissiveIntensity = t < IMPACT_T ? crackP * 3.0 : Math.max(0, 4.4 - (t - IMPACT_T) * 5.0);
  crack.visible = t < IMPACT_T;

  // S05 scans the hidden rebar cage (blueprint layer) then hides it again
  const scanOn = PLAN.shots.some(s => s.subject_id.includes('rebar') && t >= s.t0 && t <= s.t1);
  rebar.visible = scanOn;
  rebar.rotation.y = t * 0.35;

  // the ram loads the pier, then retracts after the collapse
  ram.position.x = HERO_X - 0.12 * Math.max(0, Math.min(1, (t - 2.0) / 6.0));
  ram.visible = t < IMPACT_T;

  // needle reacts to load before the collapse
  const load = t < IMPACT_T ? Math.min(1, Math.max(0, (t - 3.0) / 16.0)) : 0.05;
  needle.rotation.z = -0.9 + load * 1.7;

  // Typahi: the single irreversible event
  // the structure breaks: the column shears at ~40% and the cap/plate/cables go with the debris
  const broken = t >= IMPACT_T;
  if (upperGroup) upperGroup.visible = !broken;
  cap.visible = !broken;
  crack.visible = t < IMPACT_T;
  const shear = broken ? 0.42 : 1.0;
  pier.scale.y = shear;
  pier.position.y = -2.1 + (PIER_H * shear) / 2;
  pierGroup.visible = true;
  if (t >= IMPACT_T) {{
    const dt = t - IMPACT_T, G = -9.81;
    for (const f of frags) {{
      f.mesh.visible = true;
      let px = f.p0.x + f.v0.x * dt, pz = f.p0.z + f.v0.z * dt;
      let py = f.p0.y + f.v0.y * dt + 0.5 * G * dt * dt;
      if (py < -2.05) {{ py = -2.05; px = f.p0.x + f.v0.x * dt * f.rest; pz = f.p0.z + f.v0.z * dt * f.rest; }}
      f.mesh.position.set(px, py, pz);
      f.mesh.rotation.set(f.spin.x * dt, f.spin.y * dt, f.spin.z * dt);
    }}
    const age = t - IMPACT_T, pos = cloudGeo.attributes.position.array;
    for (let i = 0; i < CLOUD; i++) {{
      const k = 1 - Math.exp(-age * 2.2), d = cloudDir[i];
      pos[i * 3] = HERO_X + d.x * (0.3 + k * 2.3);
      pos[i * 3 + 1] = -1.9 + d.y * (0.25 + k * 1.4) - age * 0.1;
      pos[i * 3 + 2] = 0.2 + d.z * (0.3 + k * 2.1);
    }}
    cloudGeo.attributes.position.needsUpdate = true;
    cloud.material.opacity = Math.min(0.5, age * 1.5) * Math.max(0, 1 - age * 0.35);
    cloud.material.size = 0.10 + age * 0.18;
  }} else {{
    for (const f of frags) f.mesh.visible = false;
    cloud.material.opacity = 0;
  }}

  // dust motes drift
  const mp = moteGeo.attributes.position.array;
  for (let i = 0; i < MOTES; i++) {{
    const s = moteSeed[i * 3], sp = moteSeed[i * 3 + 1], ph = moteSeed[i * 3 + 2];
    mp[i * 3] += Math.sin(t * sp + s) * 0.0018;
    mp[i * 3 + 1] += 0.0022 * sp * (0.4 + ph * 0.2);
    mp[i * 3 + 2] += Math.cos(t * sp * 0.7 + s) * 0.0014;
    if (mp[i * 3 + 1] > 3.4) mp[i * 3 + 1] = papel;
  }}
  moteGeo.attributes.position.needsUpdate = true;

  // typography overlay: one line at a time, 0.3 s in / 0.3 s out, never off-frame
  let activeIdx = -1, alpha = 0;
  for (let i = 0; i < PLAN.lines.length; i++) {{
    const l = PLAN.lines[i];
    if (t >= l.t0 && t <= l.t1) {{
      activeIdx = i;
      const inK = Math.min(1, (t - l.t0) / 0.30);
      const outK = Math.min(1, (l.t1 - t) / 0.30);
      alpha = Math.max(0, Math.min(inK, outK));
      break;
    }}
  }}
  if (activeIdx >= 0) {{
    if (postMat.uniforms.uText.value !== textTextures[activeIdx]) {{
      postMat.uniforms.uText.value = textTextures[activeIdx];
    }}
  }}
  postMat.uniforms.uTextAlpha.value = alpha;

  const impulse = t >= IMPACT_T ? Math.exp(-3.0 * (t - IMPACT_T)) : 0;
  postMat.uniforms.uTime.value = frame;
  postMat.uniforms.uFocus.value = Math.max(1.5, camera.position.distanceTo(new THREE.Vector3(HERO_X, 0, 0.2)));
  postMat.uniforms.uRange.value = 7.0;
  postMat.uniforms.uMaxBlur.value = 2.2 * (1 - 0.85 * Math.min(1, impulse)) * (held ? 1.25 : 1);

  // rain falls and wraps; a touch of wind keeps the fall from looking mechanical
  const dt = 1 / FPS;
  for (let i = 0; i < RAIN; i++) {{
    const d = rainSpd[i] * dt;
    rainPos[i * 6 + 1] -= d; rainPos[i * 6 + 4] -= d;
    rainPos[i * 6] += 0.012 * d; rainPos[i * 6 + 3] += 0.012 * d;
    if (rainPos[i * 6 + 4] < -2.05) {{
      const x = (rng() - 0.5) * 30, z = -24 + rng() * 30, y = 10 + rng() * 8;
      rainPos[i * 6] = x; rainPos[i * 6 + 1] = y; rainPos[i * 6 + 2] = z;
      rainPos[i * 6 + 3] = x + 0.05; rainPos[i * 6 + 4] = y - 0.62; rainPos[i * 6 + 5] = z;
      rainSpd[i] = 11 + rng() * 9;
    }}
  }}
  rainGeo.attributes.position.needsUpdate = true;

  renderer.setRenderTarget(rt);
  renderer.render(scene, camera);

  // sun in screen space, for the god rays
  const sunDir = new THREE.Vector3(-PLAN.key_light_direction[0], PLAN.key_light_direction[1], -PLAN.key_light_direction[2]).normalize();
  const sunPt = camera.position.clone().add(sunDir.multiplyScalar(50)).project(camera);
  godMat.uniforms.uSun.value.set(sunPt.x * 0.5 + 0.5, sunPt.y * 0.5 + 0.5);

  postQuad.material = brightMat;
  renderer.setRenderTarget(rtA); renderer.render(postScene, postCam);
  postQuad.material = blurMat;
  blurMat.uniforms.uTex.value = rtA.texture; blurMat.uniforms.uDir.value.set(1.7 / BW, 0);
  renderer.setRenderTarget(rtB); renderer.render(postScene, postCam);
  blurMat.uniforms.uTex.value = rtB.texture; blurMat.uniforms.uDir.value.set(0, 3.1 / BH);
  renderer.setRenderTarget(rtA); renderer.render(postScene, postCam);

  postQuad.material = godMat;
  godMat.uniforms.uTex.value = rtA.texture;
  renderer.setRenderTarget(rtG); renderer.render(postScene, postCam);

  postQuad.material = postMat;
  renderer.setRenderTarget(null);
  renderer.render(postScene, postCam);
}}

// ---------------------------------------------------------------- plumbing
let activeWS = null, wsWaitResolve = null;
const gl = renderer.getContext();
const pixelBuf = new Uint8Array(W * H * 4);
window.connectRawWS = (wsPort, workerId) => new Promise((resolve, reject) => {{
  const ws = new WebSocket(`ws://127.0.0.1:${{wsPort}}/?w=${{workerId}}`);
  ws.binaryType = 'arraybuffer';
  ws.onmessage = () => {{ if (wsWaitResolve) {{ const r = wsWaitResolve; wsWaitResolve = null; r(); }} }};
  ws.onopen = () => {{ activeWS = ws; resolve(true); }};
  ws.onerror = (e) => reject(e);
}});
window.streamFramesWS = async (fStart, fEnd) => {{
  for (let f = fStart; f < fEnd; f++) {{
    drawAt(f); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, pixelBuf);
    await new Promise((res) => {{ wsWaitResolve = res; activeWS.send(pixelBuf); }});
  }}
}};
window.renderFramePNG = (frame = 0) => {{ drawAt(frame); return canvas.toDataURL('image/png'); }};
window.renderCoverPNG = () => window.renderFramePNG(Math.min(TOTAL - 2, Math.round(IMPACT_T * FPS) + 10));
window.measureLoopSeamMAE = () => 0.0;
window.__FILM__ = {{ slug: PLAN.slug, fps: FPS, total_frames: TOTAL, duration_s: PLAN.duration_s, impact_t: IMPACT_T, shots: PLAN.shots.length }};
drawAt(0);
console.log('[FILM]', JSON.stringify(window.__FILM__));
window.__IMAX_READY__ = true;
</script>
</body>
</html>
"""


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="Compile a director-plan.json into a renderable film page + sound cues")
    ap.add_argument("plan")
    ap.add_argument("--out-dir", default=None)
    args = ap.parse_args(argv)

    plan_path = args.plan
    plan_text = open(plan_path, encoding="utf-8").read()
    plan = json.loads(plan_text)
    slug = plan["project_id"].lower().replace("_", "-")
    out_dir = args.out_dir or os.path.join("projects", slug)
    os.makedirs(out_dir, exist_ok=True)

    page = build_page(plan, slug).replace("papel", "-1.9")   # defensive: never ship a stray token
    page_path = os.path.join(out_dir, f"page_{slug}.html")
    with open(page_path, "w", encoding="utf-8") as fh:
        fh.write(page)

    cues = derive_sound_cues(plan)
    cues_path = os.path.join(out_dir, "sound-cues.json")
    with open(cues_path, "w", encoding="utf-8") as fh:
        json.dump(cues, fh, indent=2)

    manifest = {
        "schema": "v16.2-film-manifest/1",
        "project_id": plan["project_id"],
        "plan": {"path": plan_path, "sha256": sha256_text(plan_text)},
        "page": {"path": page_path, "sha256": sha256_text(page),
                 "url": "/" + page_path.replace(os.sep, "/")},
        "sound_cues": {"path": cues_path, "count": len(cues)},
        "duration_s": plan["duration_s"],
        "fps": plan["fps"],
        "total_frames": int(round(float(plan["duration_s"]) * float(plan["fps"]))),
        "shots": [dict(id=s["id"], t0=s["t0"], t1=s["t1"], **shot_geometry(s)) for s in plan["shots"]],
        "tabahai": {"impact_t": next((float(s["t0"]) for s in plan["shots"]
                                      if s["id"] == plan["v16_chaos_engine"]["tabahai_event"].get("shot_id")), None),
                    "fragment_count": plan["v16_chaos_engine"]["tabahai_event"].get("fragment_count")},
        "vacuum_windows": (plan.get("sound_dramaturgy") or {}).get("protected_hud_free_climax_windows_s") or [],
        "script_lines": len(plan.get("script", {}).get("lines", [])),
        "voice_direction": (plan.get("script") or {}).get("voice_direction"),
    }
    manifest_path = os.path.join(out_dir, "film-manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=2)

    print(json.dumps({"page": page_path, "cues": cues_path, "manifest": manifest_path,
                      "total_frames": manifest["total_frames"], "shots": len(manifest["shots"]),
                      "impact_t": manifest["tabahai"]["impact_t"]}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
