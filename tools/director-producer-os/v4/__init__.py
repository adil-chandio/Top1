"""Monarch Director OS — V4 "INVINCIBLE" layer.

The V3 (TABAHI) gate asked three questions: will a human keep watching, will the frame
read as a photograph, and is this film recognisably *ours*.  The V4 layer asks the three
questions that were still slipping through, and asks them with numbers:

  realism_v4  — will the skin, eyes, hair, props, ground and light survive an 85 mm
                close-up?  (the "CG doll / plastic wax / toy prop" defect)
  feel_v4     — does the film have a *feeling* arc, a sensory anchor and a named visual
                metaphor in every beat, or is it a sequence of correct, cold shots?
  score_v4    — one number, 0–100, against a measured baseline (Amphitheater V15 = 86),
                so "next level" stops being an adjective.

Nothing here renders.  It is plan arithmetic, so it runs in milliseconds and can refuse a
film before any production spend.
"""

from .realism_v4 import audit_realism, REALISM_LAWS
from .feel_v4 import audit_feel, FEEL_LAWS
from .score_v4 import level_score, BASELINES

__all__ = ["audit_realism", "audit_feel", "level_score", "BASELINES", "REALISM_LAWS", "FEEL_LAWS"]
