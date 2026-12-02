# V15 Soul Engine — Disney 12 Principles & Zindagi Injection

**MANDATORY: Every human in V15 must pass 9/12 Soul Audit**

V14 had biomechanics (0 violations) but no soul. V15 injects soul via Disney's 12 Principles (144 skills).

## The 12 Principles as Soul Checklist

1. **Squash & Stretch:** Brief scale 0.98/1.02 on foot impact — weight.
2. **Anticipation:** 6-frame wind-up before any big move (hero leans back before "free?").
3. **Staging:** Clear silhouette — hero always on golden spiral, never cluttered.
4. **Pose-to-Pose:** Key poses on beats, in-betweens via `CinematicCurves`.
5. **Follow-Through:** Hair, tie, shawl continue after body stops (`evaluateFlutterDisplacement`).
6. **Slow In/Out:** `CinematicCurves.inOut` — natural, not linear.
7. **Arc:** All head/hand moves on arc, never straight line.
8. **Secondary Action:** Breathing (`evaluateBreathingWave` 14/min) + blink (`evaluateBlinkCurve` every 3-4s) + tie flutter — even when "doing nothing".
9. **Timing:** Heavy emotion = slow (24 frames), shock = fast (6 frames).
10. **Exaggeration:** Push hero's "Wi-Fi" fake smile 20% beyond real.
11. **Solid Drawing:** Volume preserved via `poseCharacterStandingIK` world-space, never stretch limbs.
12. **Appeal:** Charisma via micro-saccade eyes + `solveHeadGazeWorld` to camera.

## Implementation

- All characters MUST call `applyProceduralHumanLife` every frame.
- Clones: ONLY principles 3,4,6 (staging, pose, slow) — intentionally soulless.
- Hero: ALL 12, especially 2,5,8,10.

## Gate

`validators/soul_audit.py` — hero must score >=9/12, clones <=4/12. Fail = dead putla.
