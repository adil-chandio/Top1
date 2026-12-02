"""Monarch Director OS — V3 "TABAHI" layer.

Three audits that a director plan must survive before a single frame is rendered:

  psychology_v3  — will a human keep watching? (hook, cadence, open loops, payoff, loop)
  physical_v3    — will the frame read as a photograph? (render contract, assets, layout)
  creative_dna   — is this film recognisably *ours* and not the last one? (genome divergence)

Each audit returns a Report of named checks with pass/fail and the evidence it used.
Nothing here renders; it is pure plan arithmetic, so it runs in milliseconds and can
gate every film before production spend.
"""

from .psychology_v3 import audit_retention, Report, Check
from .cinema_density import audit_density
from .physical_v3 import audit_render_contract, audit_assets, audit_layout
from .creative_dna import audit_dna, genome_from_plan, divergence

__all__ = [
    "audit_retention", "audit_render_contract", "audit_assets", "audit_layout",
    "audit_density", "audit_dna", "genome_from_plan", "divergence", "Report", "Check",
]
