"""Monarch Director OS — V5 "PHYSICS & CRAFT" layer.

V4 asked whether the frame would survive a close-up and whether the film had a feeling.
V5 asks the three questions a *craftsperson* asks, and this layer answers them with the
actual equations, not adjectives:

  kinematics_v5 — can a real camera, a real body and a real cane do what the plan says,
                  inside the shutter and the depth of field the plan declared?
                  (180° shutter, motion-blur in pixels, gait cadence, cane sweep frequency,
                  fall time under gravity, hyperfocal DoF per lens and stop)
  spatial_v5    — does anything pass through anything else along the *whole* camera path,
                  with a real clearance envelope, instead of one lucky keyframe?
  craft_v5      — which reference's craft kernel is this film aiming at, and is it inside
                  that kernel's measured bands (average shot length, text cadence, lens set,
                  motion ratio) or is it drifting in the middle of nowhere?
"""

from .kinematics_v5 import audit_kinematics, KINEMATIC_LAWS
from .spatial_v5 import audit_spatial, SPATIAL_LAWS
from .craft_v5 import audit_craft, KERNELS, CRAFT_LAWS

__all__ = ["audit_kinematics", "audit_spatial", "audit_craft", "KERNELS",
           "KINEMATIC_LAWS", "SPATIAL_LAWS", "CRAFT_LAWS"]
