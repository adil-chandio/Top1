# V10C: RE-TIME THE 4-MIN BUILD TO SCRIPT PACING (0-240s = TRUE first 4 minutes!)
import sys

def rep(s, old, new, label):
    assert s.count(old) == 1, f'MISMATCH[{label}]: {old[:50]} count={s.count(old)}'
    return s.replace(old, new)

# ================= FILM MODULE =================
p = 'projects/polar-bear-3d/film_polar_v10.js'
s = open(p).read()

blocks = [
    ('t0: 0.6, t1: 4.2',   't0: 0.8, t1: 6.4'),
    ('t0: 4.8, t1: 9.2',   't0: 7.4, t1: 13.8'),
    ('t0: 9.8, t1: 13.4',  't0: 14.8, t1: 20.2'),
    ('t0: 13.8, t1: 16.2', 't0: 21.2, t1: 26.2'),
    ('t0: 17.5, t1: 21.5', 't0: 31, t1: 37.4'),
    ('t0: 22.5, t1: 27.5', 't0: 38.4, t1: 45.6'),
    ('t0: 28.5, t1: 33.5', 't0: 46.6, t1: 53.8'),
    ('t0: 34.0, t1: 36.5', 't0: 55, t1: 60.4'),
    ('t0: 38.0, t1: 42.5', 't0: 66, t1: 73'),
    ('t0: 43.5, t1: 48.0', 't0: 74, t1: 81.6'),
    ('t0: 49.0, t1: 53.5', 't0: 83, t1: 92'),
    ('t0: 54.5, t1: 57.8', 't0: 105, t1: 111'),
    ('t0: 60.0, t1: 64.0', 't0: 116, t1: 121.6'),
    ('t0: 65.0, t1: 69.5', 't0: 122.6, t1: 129.6'),
    ('t0: 70.5, t1: 75.5', 't0: 131, t1: 139'),
    ('t0: 76.5, t1: 81.0', 't0: 140.5, t1: 149'),
    ('t0: 82.5, t1: 87.5', 't0: 158, t1: 166.5'),
    ('t0: 90.0, t1: 94.5', 't0: 171, t1: 178'),
    ('t0: 95.5, t1: 100.5','t0: 179.5, t1: 187'),
    ('t0: 101.5, t1: 105.5','t0: 188.5, t1: 195'),
    ('t0: 106.5, t1: 111.5','t0: 197, t1: 205'),
    ('t0: 112.5, t1: 117.5','t0: 210, t1: 218'),
    ('t0: 119.0, t1: 123.8','t0: 221, t1: 228.5'),
]
for i, (old, new) in enumerate(blocks):
    s = rep(s, old, new, f'block{i+1}')

# NEW block 24 = R4 Megalania opening tease (235-240s cliffhanger!)
s = rep(s, "    { t0: 221, t1: 228.5, lines: ['THE STREAK-ENDER IS COMING', \"HE'S NOT EVEN A MONSTER.\"], accent: '#7FE7FF' },",
           "    { t0: 221, t1: 228.5, lines: ['THE STREAK-ENDER IS COMING', \"HE'S NOT EVEN A MONSTER.\"], accent: '#7FE7FF' },\n    { t0: 234.5, t1: 239.5, lines: ['ROUND FOUR', 'MEGALANIA'], accent: '#FF5A3C', hi: 'THE STREAK CONTINUES... OR DOES IT?' },", 'block24')

# title slam 8-16.5
s = rep(s, "if (t < 4.6 || t > 12.5) return;", "if (t < 8 || t > 16.5) return;", 'title-win')
s = rep(s, "const k = EASE(clamp01((t - 4.6) / 0.5));", "const k = EASE(clamp01((t - 8) / 0.5));", 'title-k')
s = rep(s, "const a = clamp01((12.5 - t) / 0.5);", "const a = clamp01((16.5 - t) / 0.5);", 'title-a')
s = rep(s, "const uk = EASE(clamp01((t - 5.1) / 0.5));", "const uk = EASE(clamp01((t - 8.5) / 0.5));", 'title-uk')

# stat slams 30-62 window
s = rep(s, "if (t < 17 || t > 37) return;", "if (t < 30 || t > 62) return;", 'stat-win')
s = rep(s, "{ t0: 18.5, num: '1,100'", "{ t0: 32.5, num: '1,100'", 'slam1')
s = rep(s, "{ t0: 20.5, num: '10'", "{ t0: 35, num: '10'", 'slam2')
s = rep(s, "{ t0: 24.0, num: '400'", "{ t0: 40, num: '400'", 'slam3')
s = rep(s, "{ t0: 30.0, num: '500'", "{ t0: 48, num: '500'", 'slam4')
s = rep(s, "{ t0: 34.5, num: '1,200'", "{ t0: 57, num: '1,200'", 'slam5')

# verdicts 107 / 161 / 212
s = rep(s, "{ t0: 54.8, text:", "{ t0: 107, text:", 'verdict1')
s = rep(s, "{ t0: 83.0, text:", "{ t0: 161, text:", 'verdict2')
s = rep(s, "{ t0: 113.0, text:", "{ t0: 212, text:", 'verdict3')

# tease fx 220-229.5
s = rep(s, "if (t < 118 || t > 124.5) return;", "if (t < 220 || t > 229.5) return;", 'tease-win')
s = rep(s, "const a = clamp01((t - 118) / 0.5) * clamp01((124.5 - t) / 0.5);",
           "const a = clamp01((t - 220) / 0.5) * clamp01((229.5 - t) / 0.5);", 'tease-a')

# cut fx = all shot cuts!
s = rep(s, "const cuts = [4.6, 16.8, 37.2, 59.0, 88.8, 118.2];", "const cuts = [8, 30, 65, 115, 170, 220, 235];", 'cutfx')

# director SH re-time + NEW P shot (R4 opening)!
old_sh = s[s.index("    { id: 'A', f0: 0, f1: 192,"):s.index("  ];", s.index("{ id: 'O', f0: 2837"))]
new_sh = """    { id: 'A', f0: 0, f1: 360, from: { pos: [8.5, 3.2, 9.5], look: [1.2, 1.5, 0.5], fov: 42 }, to: { pos: [7.2, 2.8, 8.2], look: [1.2, 1.5, 0.5], fov: 42 } },
    { id: 'B', f0: 360, f1: 720, from: { pos: [6.2, 2.4, 7.2], look: [1.16, 1.5, 0.3], fov: 44 }, to: { pos: [5.0, 2.1, 6.0], look: [1.16, 1.56, 0.05], fov: 46 } },
    { id: 'C', f0: 720, f1: 1020, from: { pos: [3.2, 1.2, 3.6], look: [1.16, 1.56, 0.05], fov: 46 }, to: { pos: [2.7, 1.35, 3.1], look: [1.16, 1.56, 0.05], fov: 44 } },
    { id: 'D', f0: 1020, f1: 1320, from: { pos: [0.2, 1.7, 4.4], look: [1.16, 1.56, 0.05], fov: 44 }, to: { pos: [-1.2, 1.9, 3.9], look: [1.16, 1.56, 0.05], fov: 44 } },
    { id: 'E', f0: 1320, f1: 1560, from: { pos: [2.2, 1.15, 5.2], look: [1.2, 1.4, 0.4], fov: 42 }, to: { pos: [3.1, 1.25, 4.8], look: [1.2, 1.4, 0.4], fov: 42 } },
    { id: 'F', f0: 1560, f1: 1980, from: { pos: [7.6, 2.3, 8.8], look: [3.8, 1.3, 1.8], fov: 44 }, to: { pos: [8.2, 2.1, 8.0], look: [3.8, 1.3, 1.8], fov: 44 } },
    { id: 'G', f0: 1980, f1: 2340, from: { pos: [8.8, 1.8, 5.8], look: [3.6, 1.3, 1.6], fov: 46 }, to: { pos: [8.0, 2.0, 5.2], look: [3.6, 1.3, 1.6], fov: 46 } },
    { id: 'H', f0: 2340, f1: 2760, from: { pos: [3.4, 1.1, 4.8], look: [1.4, 1.4, 1.0], fov: 44 }, to: { pos: [4.0, 1.35, 4.4], look: [1.4, 1.4, 1.0], fov: 44 } },
    { id: 'I', f0: 2760, f1: 3240, from: { pos: [10.5, 7.5, 10.5], look: [1.0, 0.6, 0.8], fov: 46 }, to: { pos: [9.2, 6.8, 9.2], look: [1.0, 0.6, 0.8], fov: 46 } },
    { id: 'J', f0: 3240, f1: 3660, from: { pos: [5.8, 1.5, 6.2], look: [1.2, 1.0, 1.0], fov: 46 }, to: { pos: [5.0, 1.7, 5.6], look: [1.2, 1.0, 1.0], fov: 46 } },
    { id: 'K', f0: 3660, f1: 4080, from: { pos: [2.4, 1.6, 3.2], look: [1.16, 1.56, 0.05], fov: 46 }, to: { pos: [2.9, 1.45, 3.8], look: [1.16, 1.56, 0.05], fov: 46 } },
    { id: 'L', f0: 4080, f1: 4680, from: { pos: [4.2, 2.2, 9.8], look: [7.5, 2.2, 4.5], fov: 50 }, to: { pos: [3.4, 2.0, 8.8], look: [7.5, 2.2, 4.5], fov: 50 } },
    { id: 'M', f0: 4680, f1: 5160, from: { pos: [1.8, 1.2, 3.6], look: [8.5, 3.0, 5.6], fov: 52 }, to: { pos: [2.4, 1.4, 4.2], look: [8.5, 3.0, 5.6], fov: 52 } },
    { id: 'N', f0: 5160, f1: 5280, from: { pos: [8.2, 3.0, 9.0], look: [4, 1.5, 3], fov: 44 }, to: { pos: [7.0, 2.7, 8.0], look: [4, 1.5, 3], fov: 44 } },
    { id: 'O', f0: 5280, f1: 5640, from: { pos: [4.2, 1.6, 3.2], look: [5.4, 1.5, -1.5], fov: 46 }, to: { pos: [3.6, 1.75, 2.8], look: [5.4, 1.5, -1.5], fov: 46 } },
    { id: 'P', f0: 5640, f1: 5760, from: { pos: [2.2, 1.15, 2.6], look: [5.2, 0.8, -1.4], fov: 48 }, to: { pos: [3.2, 1.05, 1.6], look: [5.2, 0.75, -1.4], fov: 50 } },
"""
s = s.replace(old_sh, new_sh)
open(p, 'w').write(s)
print('film_polar_v10.js RE-TIMED to 0-240s!')

# ================= PAGE =================
p2 = 'projects/polar-bear-3d/page_v10.html'
s = open(p2).read()

# megalania group BEFORE updateCastVis!
s = rep(s, "function updateCastVis(t) {",
"""// ---- MEGALANIA (R4 opening tease - dark lizard + RED EYES!) ----
const megalania = new THREE.Group();
{
  const silM = new THREE.MeshStandardMaterial({ color: 0x131a12, roughness: 0.9, flatShading: true, emissive: 0x060a04 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 3.6, 6, 12), silM);
  body.rotation.z = Math.PI / 2; body.position.set(0, 0.62, 0);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.12, 3.0, 10), silM);
  tail.position.set(-3.0, 0.5, 0.1); tail.rotation.z = Math.PI / 2.25;
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.62, 0.78), silM);
  head.position.set(2.55, 0.82, 0);
  megalania.add(body, tail, head);
  const eyeM = new THREE.MeshBasicMaterial({ color: 0xff2211 });
  for (const sd of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), eyeM);
    eye.position.set(3.12, 1.0, sd * 0.26);
    megalania.add(eye);
  }
  for (const lx of [-1.6, 1.6]) for (const sd of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.62, 8), silM);
    leg.position.set(lx, 0.31, sd * 0.72);
    megalania.add(leg);
  }
  megalania.position.set(5.2, 0, -1.4);
  megalania.rotation.y = -0.55;
  world.scene.add(megalania);
}

function updateCastVis(t) {""", 'megalania-add')

# visibility windows re-time (script pacing!)
s = rep(s, "  smilodon.visible = t > 35.5 && t < 60.5;\n  for (const h of hyenas) h.visible = t > 57.5 && t < 91;\n  mega.visible = t > 87.5 && t < 120.5;\n  mystery.visible = t > 116.5;",
"""  smilodon.visible = t > 63 && t < 117;
  for (const h of hyenas) h.visible = t > 113.5 && t < 171.5;
  mega.visible = t > 168.5 && t < 221;
  mystery.visible = t > 218;
  megalania.visible = t > 232.5 && t < 241;""", 'vis-windows')

# x-ray 40-52
s = rep(s, "if (state.t > 21.5 && state.t < 28 && xrayImg.complete", "if (state.t > 40 && state.t < 52 && xrayImg.complete", 'xray-win')
s = rep(s, "const a = clamp01((state.t - 21.5) / 0.4) * clamp01((28 - state.t) / 0.5) * 0.62;",
           "const a = clamp01((state.t - 40) / 0.4) * clamp01((52 - state.t) / 0.5) * 0.62;", 'xray-a')
s = rep(s, "const s = ((state.t - 21.5) * 0.55) % 1;", "const s = ((state.t - 40) * 0.55) % 1;", 'xray-s')

# bear walk bursts at transitions!
s = rep(s, "(state.t < 15 || (state.t > 36.5 && state.t < 38.5) || (state.t > 57.5 && state.t < 59.5) || (state.t > 87.5 && state.t < 89.5))",
           "(state.t < 28 || (state.t > 63 && state.t < 66) || (state.t > 112 && state.t < 115) || (state.t > 167 && state.t < 170) || (state.t > 216 && state.t < 219))", 'walk')

open(p2, 'w').write(s)
print('page_v10.html RE-TIMED + megalania added!')
print('PATCH V10C OK!')
