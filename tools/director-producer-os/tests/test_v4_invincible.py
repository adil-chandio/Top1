"""Tests for the V4 (INVINCIBLE) layer: realism, feel, implementation, level score.

    python3 -m unittest discover -s tools/director-producer-os/tests -p test_v4_invincible.py -v
"""

from __future__ import annotations

import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "tools" / "director-producer-os"))

from v4 import audit_feel, audit_realism, level_score  # noqa: E402
from v4.score_v4 import FLOOR, TARGET  # noqa: E402
from v4.world_impl_v4 import audit_world_impl  # noqa: E402


def toy_actor() -> dict:
    return {"name": "a", "rigged": True, "blendshapes": 0,
            "hair": {"type": "cards"}}


def toy_plan() -> dict:
    return {
        "project_id": "toy",
        "duration_s": 12.0,
        "actors": [toy_actor()],
        "props": [{"name": "stick", "maps": ["albedo"]}],
        "shots": [{"id": "S01", "t0": 0.0, "t1": 12.0, "shot_size": "CU"}],
        "event_ledger": [{"t": 0.0, "kind": "visual", "what": "nothing happens"}],
        "dramaturgy": {"beats": [{"beat_id": "B1", "t0": 0.0, "t1": 12.0}]},
    }


def good_actor() -> dict:
    return {
        "name": "a", "blendshapes": 52,
        "body": {"topology": "scan_retopo"},
        "skin": {"subsurface": True, "sss_varies": True, "specular_layers": 2,
                 "pore_displacement": True, "albedo_variation": True, "asymmetry": True},
        "eyes": {"model": "cornea", "refraction": True, "wetness": True,
                 "catchlight": True, "gaze_axis_asymmetry": True},
        "hair": {"type": "cards", "cards_per_head": 120, "flyaways": True},
        "involuntary_motion": ["blink", "swallow"],
    }


class RealismTests(unittest.TestCase):
    def test_toy_actor_is_blocked(self):
        rep = audit_realism({**toy_plan(), "actors": [toy_actor()]})
        self.assertFalse(rep.ok)
        failed = {c.id for c in rep.checks if not c.passed}
        self.assertIn("realism.actor.body_topology", failed)
        self.assertIn("realism.eyes.wet_refractive", failed)
        self.assertIn("realism.skin.two_specular_layers", failed)

    def test_good_actor_passes_core_laws(self):
        plan = {**toy_plan(), "actors": [good_actor()]}
        rep = audit_realism(plan)
        core = {"realism.actor.body_topology", "realism.skin.subsurface_varies",
                "realism.skin.two_specular_layers", "realism.eyes.wet_refractive",
                "realism.hair.groomed_not_carded", "realism.face.involuntary_motion"}
        for cid in core:
            self.assertTrue(next(c for c in rep.checks if c.id == cid).passed, cid)


class FeelTests(unittest.TestCase):
    def test_missing_contract_fails(self):
        rep = audit_feel(toy_plan())
        failed = {c.id for c in rep.checks if not c.passed}
        self.assertIn("feel.contract_present", failed)
        self.assertIn("feel.affect_curve", failed)

    def test_flat_affect_curve_fails(self):
        plan = toy_plan()
        plan["feel_contract"] = {"affect_curve": [
            {"beat_id": "B1", "tension": 50, "awe": 50, "dread": 50, "intimacy": 50}]}
        rep = audit_feel(plan)
        self.assertFalse(next(c for c in rep.checks if c.id == "feel.affect_curve").passed)

    def test_dead_second_fails(self):
        plan = toy_plan()
        plan["event_ledger"] = [{"t": 0.0, "kind": "visual", "what": "one event"}]
        rep = audit_feel(plan)
        self.assertFalse(next(c for c in rep.checks if c.id == "feel.attention_floor").passed)


class ImplementationTests(unittest.TestCase):
    def test_unimplemented_world_blocks(self):
        rep = audit_world_impl(toy_plan(), {"world": "const m = new THREE.MeshStandardMaterial();"})
        self.assertFalse(rep.ok)
        self.assertTrue(next(c for c in rep.checks
                             if c.id == "impl.skin.subsurface_scattering").passed is False)

    def test_implemented_world_passes_law(self):
        src = "new THREE.MeshPhysicalMaterial({clearcoat:1, thicknessMap:t})"
        rep = audit_world_impl(toy_plan(), {"world": src})
        self.assertTrue(next(c for c in rep.checks
                             if c.id == "impl.skin.subsurface_scattering").passed)


class ScoreTests(unittest.TestCase):
    def test_blocked_cannot_beat_floor(self):
        s = level_score(toy_plan(), director_errors=["x"], tabahi_passed=10, tabahi_total=54,
                        realism_passed=13, realism_total=24, feel_passed=0, feel_total=9,
                        divergence_pct=97.0, blocked=True)
        self.assertEqual(s["band"], "BLOCKED")
        self.assertLessEqual(s["score"], FLOOR - 5.0)

    def test_perfect_projection_reaches_target(self):
        s = level_score(toy_plan(), tabahi_passed=54, tabahi_total=54,
                        realism_passed=24, realism_total=24, feel_passed=9, feel_total=9,
                        divergence_pct=97.0)
        self.assertGreaterEqual(s["score"], TARGET)
        self.assertEqual(s["band"], "INVINCIBLE")
        self.assertFalse(s["qa_included"])


if __name__ == "__main__":
    unittest.main()
