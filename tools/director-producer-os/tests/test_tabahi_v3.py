"""Tests for the V3 (TABAHI) director gate.

Runs under `python3 -m unittest` with no third-party deps, and under pytest if present:

    python3 -m unittest discover -s tools/director-producer-os/tests -p test_tabahi_v3.py -v
"""

from __future__ import annotations

import json
import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "tools" / "director-producer-os"))
sys.path.insert(0, str(ROOT / "tools" / "director-producer-os" / "validators"))

from v3 import (  # noqa: E402
    audit_assets, audit_density, audit_dna, audit_layout, audit_render_contract, audit_retention,
    divergence, genome_from_plan,
)


def _shots(n=12, length=3.0, lens=45):
    return [
        {"id": f"S{i+1:02d}", "t0": i * length, "t1": (i + 1) * length,
         "lens_mm_equiv": lens, "move": "push_in" if i % 2 else "lock_off"}
        for i in range(n)
    ]


def toy_plan() -> dict:
    """Everything the studio actually shipped: no AA, hard shadows, no contact,
    no maps, a mannequin, no hook, no payoff, no loop."""
    return {
        "project_id": "toy",
        "duration_s": 36.0,
        "shots": _shots(),
        "producer_brief": {"premise": "a mood"},
        "render": {"antialiasing": "none", "shadow_map": "basic",
                   "contact_shadows": False, "tone_curve": "aces_narkowicz",
                   "encode": "gamma2.2", "environment": {}},
        "actors": [{"name": "hero", "rigged": False, "textures": [],
                    "hair": {"type": "helmet"}, "eyes": {"model": "painted"}}],
        "props": [{"name": "jar", "maps": [], "variants": 1, "rests_on": "floor"}],
    }


def cinema_plan() -> dict:
    """The standard: every decision explicit and defensible."""
    return {
        "project_id": "cinema",
        "duration_s": 36.0,
        "hook": {"archetype": "curiosity_gap", "t_end": 2.4, "opens_on_title_card": False,
                 "first_frame_action": "a brass hourglass tips and the sand refuses to fall"},
        "shots": _shots(),
        "micro_hooks": [{"t": 10.0}, {"t": 20.0}, {"t": 30.0}],
        "open_loops": [{"opened_t": 2.0, "closed_t": 31.0}],
        "payoff": {"t": 28.0},
        "loop_resolves_to_opening": True,
        "signature_frame": {"description": "the last jar alone under a dawn beam, half its sand gone"},
        "creative_dna": {
            "palette": ["#05070a", "#c9a227", "#eaf2ea"],
            "light": {"key": "warm_area", "ratio": "8:1", "kelvin": 3200},
            "texture": ["brass", "lino", "glass", "cotton"],
            "motion": ["push_in", "whip_dive"],
            "sound": {"foley": ["clock", "glass"], "vacuum": "designed"},
            "type": ["bebas", "playfair"],
            "metaphor": "time sold by the hour",
        },
        "text_beats": [{"t": i * 1.1} for i in range(30)],
        "silence_windows": [{"t0": 33.8, "t1": 34.04, "designed": True}],
        "render": {"antialiasing": "fxaa", "shadow_map": "pcfsoft", "contact_shadows": True,
                   "tone_curve": "agx", "encode": "srgb_piecewise",
                   "environment": {"intensity": 1.0}, "resolution": "1080x1920"},
        "actors": [{
            "name": "hero", "rigged": True,
            "textures": ["albedo", "normal", "roughness"],
            "skin": {"subsurface": True},
            "eyes": {"model": "cornea", "refraction": True},
            "hair": {"type": "cards"},
            "blendshapes": 52,
        }],
        "props": [{
            "name": "jar", "maps": ["normal", "roughness"], "variants": 6,
            "rests_on": "shelf", "contact_with": ["shelf"],
            "aabb": {"min": [-0.1, 0.0, -0.1], "max": [0.1, 0.2, 0.1]},
        }],
    }


class TestPsychology(unittest.TestCase):
    def test_toy_plan_fails_the_attention_audit(self):
        rep = audit_retention(toy_plan())
        ids = {c.id for c in rep.failures}
        self.assertFalse(rep.ok)
        for expected in ("hook.archetype_declared", "payoff.declared",
                         "loop.resolves_to_opening", "text.velocity"):
            self.assertIn(expected, ids)

    def test_cinema_plan_passes(self):
        rep = audit_retention(cinema_plan())
        self.assertTrue(rep.ok, [c.id + ": " + c.detail for c in rep.failures])

    def test_slow_cadence_is_caught(self):
        plan = cinema_plan()
        plan["shots"] = _shots(n=5, length=7.0)
        rep = audit_retention(plan)
        self.assertIn("cadence.mean_shot_length", {c.id for c in rep.failures})

    def test_payoff_outside_window_is_caught(self):
        plan = cinema_plan()
        plan["payoff"] = {"t": 35.5}          # 98 % — after the audience is gone
        rep = audit_retention(plan)
        self.assertIn("payoff.in_window", {c.id for c in rep.failures})


class TestPhysical(unittest.TestCase):
    def test_toy_render_contract_fails(self):
        rep = audit_render_contract(toy_plan())
        ids = {c.id for c in rep.failures}
        self.assertFalse(rep.ok)
        for expected in ("render.antialiasing", "render.soft_shadows", "render.contact_shadows",
                         "render.tone_curve", "render.environment_reflects"):
            self.assertIn(expected, ids)

    def test_cinema_render_contract_passes(self):
        self.assertTrue(audit_render_contract(cinema_plan()).ok)

    def test_mannequin_fails_the_asset_contract(self):
        rep = audit_assets(toy_plan())
        ids = {c.id for c in rep.failures}
        self.assertIn("assets.actor[hero].textured", ids)
        self.assertIn("assets.actor[hero].rigged", ids)
        self.assertIn("assets.actor[hero].hair", ids)
        self.assertIn("assets.actor[hero].eyes", ids)

    def test_cinema_assets_pass(self):
        self.assertTrue(audit_assets(cinema_plan()).ok)

    def test_interpenetration_is_caught(self):
        plan = cinema_plan()
        plan["props"].append({
            "name": "receipt", "maps": ["normal", "roughness"], "variants": 3,
            "aabb": {"min": [0.0, 0.05, 0.0], "max": [0.2, 0.25, 0.2]},
        })
        rep = audit_layout(plan)
        self.assertIn("layout.no_interpenetration", {c.id for c in rep.failures})

    def test_declared_contact_is_not_a_violation(self):
        plan = cinema_plan()
        plan["props"][0]["contact_with"] = ["shelf", "receipt"]
        plan["props"].append({
            "name": "receipt", "maps": ["normal", "roughness"], "variants": 3,
            "aabb": {"min": [0.0, 0.05, 0.0], "max": [0.2, 0.25, 0.2]},
        })
        self.assertTrue(audit_layout(plan).ok)


class TestCreativeDNA(unittest.TestCase):
    def test_identical_genomes_diverge_zero(self):
        g = genome_from_plan(cinema_plan())
        self.assertAlmostEqual(divergence(g, g), 0.0, places=6)

    def test_unrelated_films_diverge_above_floor(self):
        a = genome_from_plan(cinema_plan())
        other = cinema_plan()
        other["creative_dna"] = {
            "palette": ["#2b0b3a", "#00ffd0"], "light": {"key": "cold_moon", "kelvin": 9000},
            "texture": ["chrome", "sand"], "motion": ["crane"], "sound": {"foley": ["wind"]},
            "type": ["inter"], "metaphor": "a debt that follows you",
        }
        other["shots"] = _shots(lens=85)
        b = genome_from_plan(other)
        self.assertGreater(divergence(a, b), 0.65)

    def test_clone_fails_the_audit(self):
        plan = cinema_plan()
        fp = [{"project_id": "previous", "genome": {k: list(v) for k, v in genome_from_plan(plan).items()}}]
        rep = audit_dna(plan, fp, floor=0.65)
        self.assertIn("dna.anti_clone_floor", {c.id for c in rep.failures})

    def test_missing_signature_frame_fails(self):
        plan = cinema_plan()
        plan.pop("signature_frame")
        rep = audit_dna(plan, [], floor=0.65)
        self.assertIn("dna.signature_frame", {c.id for c in rep.failures})


class TestCinemaDensity(unittest.TestCase):
    def test_dead_seconds_are_caught(self):
        plan = cinema_plan()
        plan["hero_prop"] = {"name": "jar"}
        plan["event_ledger"] = [{"t": 0.5, "kind": "visual", "what": "jar catches the key light"},
                                {"t": 2.0, "kind": "sonic", "what": "glass tick"}]
        rep = audit_density(plan)
        ids = {c.id for c in rep.failures}
        self.assertIn("density.no_dead_seconds", ids)

    def test_text_only_seconds_are_caught(self):
        plan = cinema_plan()
        plan["hero_prop"] = {"name": "jar"}
        plan["duration_s"] = 4.0
        plan["event_ledger"] = [
            {"t": 0.2 + i * 0.9, "kind": "text", "what": "a caption lands"} for i in range(4)
        ] + [{"t": 0.0, "kind": "physical", "what": "jar rocks on the shelf"}]
        rep = audit_density(plan)
        self.assertIn("density.no_text_only_seconds", {c.id for c in rep.failures})

    def test_hero_that_never_changes_is_caught(self):
        plan = cinema_plan()
        plan["hero_prop"] = {"name": "jar"}
        plan["duration_s"] = 12.0
        plan["event_ledger"] = [{"t": i * 0.5, "kind": "sonic", "what": "room tone tick"}
                                for i in range(24)] + \
                               [{"t": 0.0, "kind": "physical", "what": "jar sits still"}]
        rep = audit_density(plan)
        self.assertIn("density.hero_state_changes", {c.id for c in rep.failures})

    def test_clean_ledger_passes(self):
        plan = cinema_plan()
        plan["hero_prop"] = {"name": "jar"}
        plan["duration_s"] = 6.0
        plan["event_ledger"] = []
        for i in range(12):
            t = round(i * 0.5, 2)
            kind = "physical" if i % 2 == 0 else "sonic"
            what = "jar turns on the shelf" if kind == "physical" else "glass tick under the voice"
            plan["event_ledger"].append({"t": t, "kind": kind, "what": what})
        self.assertTrue(audit_density(plan).ok, [c.id for c in audit_density(plan).failures])


class TestShippedPlan(unittest.TestCase):
    """The gate must be able to indict our own shipped work."""

    plan_path = ROOT / "projects" / "log-kya-kahenge-amphitheater" / "director-plan.json"

    def setUp(self):
        if not self.plan_path.exists():
            self.skipTest("amphitheater plan not present")
        self.plan = json.loads(self.plan_path.read_text())

    def test_amphitheater_plan_is_blocked(self):
        reports = [
            audit_retention(self.plan), audit_render_contract(self.plan),
            audit_assets(self.plan), audit_layout(self.plan), audit_dna(self.plan, []),
        ]
        self.assertFalse(all(r.ok for r in reports))

    def test_amphitheater_render_contract_is_undeclared(self):
        rep = audit_render_contract(self.plan)
        ids = {c.id for c in rep.failures}
        self.assertIn("render.antialiasing", ids)
        self.assertIn("render.soft_shadows", ids)


if __name__ == "__main__":
    unittest.main(verbosity=2)
