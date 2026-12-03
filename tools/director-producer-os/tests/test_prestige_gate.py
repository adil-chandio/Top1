"""V15.0 PRESTIGE Gate tests (references/12 & references/13).

Additive to test_director_producer_os.py: the prestige_gate block is validated
whenever present, and becomes mandatory only under require_prestige=True or
--require-prestige. Legacy plans without the block keep passing by default.
"""

from __future__ import annotations

import copy
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
OS_DIR = ROOT / "tools" / "director-producer-os"
VALIDATORS_DIR = OS_DIR / "validators"
EXAMPLES_DIR = OS_DIR / "examples"

if str(VALIDATORS_DIR) not in sys.path:
    sys.path.insert(0, str(VALIDATORS_DIR))

from anti_clone_validator import load_fingerprints  # noqa: E402
from director_linter import lint_director_plan  # noqa: E402


def _load_example(name: str) -> dict:
    with open(EXAMPLES_DIR / name, "r", encoding="utf-8") as fh:
        return json.load(fh)


def _clean_plan(name: str) -> dict:
    plan = _load_example(name)
    plan["project_id"] = "prestige-gate-test-fixture"
    return plan


class TestPrestigeGate(unittest.TestCase):
    BASELINE_HISTORY = load_fingerprints()[:3]

    def _lint(self, plan: dict, require_prestige: bool = False):
        return lint_director_plan(
            plan,
            check_history=True,
            history_override=self.BASELINE_HISTORY,
            require_prestige=require_prestige,
        )

    def test_exemplars_ship_valid_prestige_gate(self):
        for example in (
            "01-sunlit-kitchen-pressure-cooker-plan.json",
            "02-rainforest-cordyceps-canopy-plan.json",
            "03-cretaceous-antarctic-polar-forest-plan.json",
        ):
            with self.subTest(example=example):
                errors, warnings, summary = self._lint(_clean_plan(example), require_prestige=True)
                self.assertEqual(errors, [], f"Unexpected errors in {example}: {errors}")
                self.assertEqual(warnings, [], f"Unexpected warnings in {example}: {warnings}")
                self.assertEqual(summary["prestige_gate"], "present")

    def test_missing_block_fails_only_when_required(self):
        plan = _clean_plan("01-sunlit-kitchen-pressure-cooker-plan.json")
        del plan["prestige_gate"]
        errors_opt, _, summary_opt = self._lint(plan, require_prestige=False)
        self.assertNotIn("prestige_gate", " ".join(errors_opt))
        self.assertEqual(summary_opt["prestige_gate"], "absent")
        errors_req, _, _ = self._lint(plan, require_prestige=True)
        self.assertTrue(any("prestige_gate block missing" in e for e in errors_req))

    def test_low_research_source_count_rejected(self):
        plan = _clean_plan("01-sunlit-kitchen-pressure-cooker-plan.json")
        plan["prestige_gate"]["research_source_count"] = 2
        errors, _, _ = self._lint(plan, require_prestige=True)
        self.assertTrue(any("research_source_count" in e for e in errors))

    def test_unnamed_sources_rejected(self):
        plan = _clean_plan("01-sunlit-kitchen-pressure-cooker-plan.json")
        plan["prestige_gate"]["named_sources_on_screen"] = False
        errors, _, _ = self._lint(plan, require_prestige=True)
        self.assertTrue(any("named_sources_on_screen" in e for e in errors))

    def test_single_wtf_moment_rejected(self):
        plan = _clean_plan("01-sunlit-kitchen-pressure-cooker-plan.json")
        plan["prestige_gate"]["wtf_moments"] = plan["prestige_gate"]["wtf_moments"][:1]
        errors, _, _ = self._lint(plan, require_prestige=True)
        self.assertTrue(any("wtf_moments" in e for e in errors))

    def test_hook_shock_after_3_2s_rejected(self):
        plan = _clean_plan("01-sunlit-kitchen-pressure-cooker-plan.json")
        plan["prestige_gate"]["wtf_moments"][0]["t_s"] = 5.0
        errors, _, _ = self._lint(plan, require_prestige=True)
        self.assertTrue(any("hook_shock wtf moment must land" in e for e in errors))

    def test_climax_too_early_rejected(self):
        plan = _clean_plan("01-sunlit-kitchen-pressure-cooker-plan.json")
        # duration is 34s; 60% floor is 20.4s — put the catharsis at 10s
        plan["prestige_gate"]["wtf_moments"][1]["t_s"] = 10.0
        errors, _, _ = self._lint(plan, require_prestige=True)
        self.assertTrue(any("climax_catharsis wtf moment must land" in e for e in errors))

    def test_micro_pulse_gap_ceiling_enforced(self):
        plan = _clean_plan("01-sunlit-kitchen-pressure-cooker-plan.json")
        plan["prestige_gate"]["micro_pulse_max_gap_s"] = 2.5
        errors, _, _ = self._lint(plan, require_prestige=True)
        self.assertTrue(any("micro_pulse_max_gap_s" in e for e in errors))

    def test_meso_beat_gap_ceiling_enforced(self):
        plan = _clean_plan("01-sunlit-kitchen-pressure-cooker-plan.json")
        plan["prestige_gate"]["meso_beat_max_gap_s"] = 5.0
        errors, _, _ = self._lint(plan, require_prestige=True)
        self.assertTrue(any("meso_beat_max_gap_s" in e for e in errors))

    def test_too_few_engine_weapons_rejected(self):
        plan = _clean_plan("01-sunlit-kitchen-pressure-cooker-plan.json")
        plan["prestige_gate"]["v15_engine_weapons"] = ["createGodV2CinemaComposer"]
        errors, _, _ = self._lint(plan, require_prestige=True)
        self.assertTrue(any("v15_engine_weapons" in e for e in errors))

    def test_frame_autopsy_attestation_required(self):
        plan = _clean_plan("01-sunlit-kitchen-pressure-cooker-plan.json")
        plan["prestige_gate"]["fidelity_frame_autopsy"] = False
        errors, _, _ = self._lint(plan, require_prestige=True)
        self.assertTrue(any("fidelity_frame_autopsy" in e for e in errors))

    def test_wtf_moment_description_minimum_length(self):
        plan = _clean_plan("01-sunlit-kitchen-pressure-cooker-plan.json")
        plan["prestige_gate"]["wtf_moments"][0]["description"] = "too short"
        errors, _, _ = self._lint(plan, require_prestige=True)
        self.assertTrue(any("description must be >= 20" in e for e in errors))


if __name__ == "__main__":
    unittest.main()
