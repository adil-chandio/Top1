# Resource verdict — what the 7 GitHub links are actually good for

Asked after the v2 (audio) delivery, because the picture still does not read as high-end.
Bottom line: **none of these raises picture quality. Not one.** Six of the seven cannot even be
run in this environment; the seventh is a link list whose links are all blocked here.

The reason is structural, not a matter of picking better repos:

| Constraint | State | Consequence |
| --- | --- | --- |
| GPU | **none** (`nvidia-smi` absent, Chromium runs SwiftShader on CPU) | every AI image→3D model is out |
| `huggingface.co` | **blocked** (TLS reset); only github / npm / pypi reachable | model weights cannot be downloaded |
| Sketchfab / Poly Haven / Quaternius / itch.io | blocked | no ready-made insect mesh |

## The seven

| # | Repo | What it is | Usable here? | Verdict |
| --- | --- | --- | --- | --- |
| 1 | `devanshutak25/3d-resources` ★1k | curated **link directory**: 4,800+ tools, assets, HDRIs across 12 sections | links point to blocked sites | **Reading list only.** Zero direct value. Its one useful lesson is negative: the good asset world is not reachable from this box. |
| 2 | `VAST-AI-Research/TripoSR` ★7.6k | single-image → 3D mesh, <0.5 s on an A100 | needs CUDA ≥8 GB **and** weights from HuggingFace | **No.** Two hard blocks. |
| 3 | `VAST-AI-Research/TripoSG` ★2k | better image→3D (rectified-flow), 2025 | same blocks, heavier | **No.** |
| 4 | `ErfanMo77/gltf-research-scenes` ★217 | PBRT research scenes converted to glTF 2.0 (Cornell box, classroom, Stanford dragon, car…) | **reachable, real glTF** | **Marginal but the only live one.** Value = a known-correct PBR scene to test our post chain against, not content for the film. No insect in it. |
| 5 | `LingyiChen-AI/AIComicBuilder` ★2k | Next.js comic→video app on top of paid LLM/image APIs | needs API keys, is a web product | **No.** Different product category. |
| 6 | `gdquest-demos/godot-3d-mannequin` ★1.2k | Godot third-person controller | Godot engine, humanoid | **No.** Nothing in it applies to a Blender-free three.js film. |
| 7 | Quaternius universal animation library (itch.io) | 120+ humanoid mocap clips, retargeted | blocked site, humanoid only | **No.** We hand-animate an insect; no retarget path. |

Also checked, because it was the honest hope behind the question — *is there a real insect mesh
anywhere on GitHub?* Repo search for `planthopper` / `leafhopper 3d model` / `insect glb` and code
search for `insect extension:glb`, `leafhopper in:path`, plus the Khronos `glTF-Sample-Assets`
model list: **no insect, no arthropod, nothing close.** `leafhopper` only matches a statistics
dataset, a game mob script and a fluid-dynamics test case.

So: the creature stays hand-built. That is not a compromise we can route around with a repo.

## Why the picture looks cheap — measured, not vibes

Pulled frames at 24 s and 44 s from the current master (`540×960`). Three defects, all in our own
code, none of which any of the seven repos would touch:

1. **The colour pipeline is open at both ends.** `page_planthopper.html:47` sets
   `renderer.outputColorSpace = THREE.LinearSRGBColorSpace` and no tone mapping is set, so linear
   light is written straight out as if it were display-referred. Result: muddy mid-browns, blown
   amber strips with hard clipping (the gear teeth at 44 s go flat orange), no highlight rolloff.
   *Fix: `AgXToneMapping` + exposure + sRGB output, one line of consequence each.*
2. **Organic surfaces are shaded as metal.** `chitinMaterial()` uses `metalness: 0.82`;
   `bodyMat` 0.32, `shellMat` 0.55. Metalness on an insect cuticle with no HDRI to reflect means
   the surface is lit almost entirely by the environment and reads as moulded plastic. Real
   chitin is a dielectric with a thin specular layer — metalness 0.0–0.1, low roughness, clearcoat.
   *This single value is most of the "toy" look.*
3. **No depth, no micro-detail.** The silhouette is smooth primitives; there is no bevel, no
   segment overlap, no setae, no texture with normals. At macro scale, empty smooth surface is the
   tell. Screenshot 24 s is four brown blobs precisely because nothing on them breaks up light.

Type is the fourth: the caption sits *on top of* the image at display size, so the frame reads as a
slide with a picture behind it instead of a picture with type inside it.

## What actually closes the gap (in this environment)

Ordered by measured effect per hour of work:

1. **Colour pipeline** — AgX + exposure + sRGB output. ~30 min, changes every frame of the film.
2. **Dielectric chitin + clearcoat + procedural normal/roughness maps** (canvas-generated noise,
   no external textures needed). ~2 h, kills the plastic look.
3. **Silhouette detail** — bevels, overlapping segment plates, setae instances, tapered femur
   spines. ~4 h, biggest single jump in "is this an insect".
4. **Lighting rig** — soft area key, cool rim, bounce, contact shadow, procedural HDRI for
   reflections. ~2 h.
5. **Macro optics** — depth of field with two focus pulls, subtle bloom threshold, grain, CA,
   vignette. ~1.5 h.
6. **Type inside the scene** — extruded 3D text anchored to geometry, one caption per beat, never
   over the subject's face. ~3 h.

Realistic honest ceiling: a **well-crafted stylised 3D illustration** — think museum-grade technical
cinema, not a photograph of a real insect. Photoreal macro is not reachable without a GPU, Cycles
and a scanned mesh, and pretending otherwise would waste a week.

## Rule going forward

No 2,580-frame render until **one hero frame** passes. Every step above is judged on stills at
full 1080×1920 first; the film is only re-rendered once a still cannot be improved further.
