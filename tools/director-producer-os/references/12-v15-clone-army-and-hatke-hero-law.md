# V15 Clone Army & Hatke Hero Law — Fern Putle System

**Status: MANDATORY for every new chat (V15.0 Autonomous Ultra Monarch — God Level Invincible)**

This law did not exist in V14. It is the core visual metaphor for Prettier Cage and ALL future social-pressure stories.

## The Fern Formula (Pattern vs Break)

Fern's viral thesis: **Human brain loves pattern, but remembers the break.**

- **Pattern = Clones:** 15-25 putle human-like clones, identical dull uniform (beige/grey desaturated), blank plastic face, 2.0s robotic sync loop (all type together, all look up together). Built via `THREE.InstancedMesh` (single draw call) + slight random offset in position (±0.08m) + synchronized `CinematicCurves` loop.
- **Break = Hatke Hero:** ONE main character, graphite premium suit, warm skin SSS, gold rim light, fluid Disney 12-principles motion, shallow DOF isolation (hero sharp, clones blurred @ f/1.8), eye contact to camera.

**Psychology:** When 20 clones do the same, viewer's reticular activating system flags the ONE different as `danger/important` — hypnotic stuck effect. This is not decoration, it is **cognitive trap**.

## Technical Spec

- `clone_count: 15-25` (9:16 safe margin, 9:16 fovX ~22°)
- `clone_material: MeshStandardMaterial roughness 0.85, metalness 0.02, color #a8a5a0 (dull)`
- `clone_animation: loop_2s_robotic (poseCharacterStandingIK with identical keyframes + 0.0 anticipation)`
- `hero_material: makeGodV2Material transmission 0 + SSS + sheen, color #2c2f3a graphite, shirt #fafaf7`
- `hero_light: key 5600K + rim gold 3200K intensity 2.4 + volumetric god ray`
- `divergence_check: validators/clone_divergence_check.py` — hero vs clones must be >=98% in palette, wardrobe, motion, lighting

## When to Deploy

- Any script with: `bills, judgment, society, office, gallery, stairs, pressure, log kya kahenge, prettier cage`
- If script is NOT social-pressure (e.g., science), this law sleeps — but anti-clone divergence 65% still enforced.

## Gate

Fail if: clones <15, hero not visually isolated, or clones share hero's premium material.
