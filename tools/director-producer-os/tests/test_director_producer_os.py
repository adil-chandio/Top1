from __future__ import annotations

import copy
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
OS_DIR = ROOT / "tools" / "director-producer-os"
VALIDATORS_DIR = OS_DIR / "validators"
EXAMPLES_DIR = OS_DIR / "examples"

if str(VALIDATORS_DIR) not in sys.path:
    sys.path.insert(0, str(VALIDATORS_DIR))

from anti_clone_validator import (
    compute_divergence_score,
    extract_fingerprint,
    load_fingerprints,
    validate_anti_clone,
)
from director_linter import compute_visible_dimensions_m, lint_director_plan
from gate_receipts import (
    build_plan_receipts,
    compute_plan_metrics,
    probe_media,
    verify_gate_receipts,
)
from dpos_score import score_plan
from plan_contract import normalize_plan, validate_plan_contract
from script_coverage import validate_script
from v16_chaos_engine import (
    V16_ENGINE_ID,
    audit_v16_chaos_engine,
    compute_negx_composition,
    compute_negx_screen_x,
)
from register_fingerprint import register_plan_fingerprint

CANONICAL_TOPOLOGIES = {
    "in_situ_natural_biome",
    "lived_in_human_interior",
    "field_expedition_site",
    "industrial_test_bay",
    "minimalist_sculptural_stage",
    "microscopic_or_cosmic_diegetic",
    "split_reality_dual_timeline",
}


def _load_example(name: str) -> dict:
    with open(EXAMPLES_DIR / name, "r", encoding="utf-8") as fh:
        return json.load(fh)


class TestDirectorProducerOS(unittest.TestCase):
    def test_catalog_has_28_valid_world_archetypes_and_6_huds(self):
        raw = json.loads((OS_DIR / "catalog" / "world_archetypes.json").read_text(encoding="utf-8"))
        archetypes = raw["archetypes"]
        huds = raw["hud_philosophies"]
        self.assertEqual(len(archetypes), 28)
        self.assertEqual(len(huds), 6)
        v16_ids = {a["id"] for a in archetypes if a["id"].startswith(("W25", "W26", "W27", "W28"))}
        self.assertEqual(len(v16_ids), 4, "V16 must register exactly 4 new world archetypes")

        seen_ids = set()
        for arch in archetypes:
            aid = arch["id"]
            self.assertNotIn(aid, seen_ids)
            seen_ids.add(aid)
            self.assertIn(arch["topology"], CANONICAL_TOPOLOGIES, f"{aid} has non-canonical topology")
            cs = arch["color_script"]
            self.assertNotIn(cs["accent_hex"].upper(), {h.upper() for h in cs["base_hex"]})
            self.assertGreaterEqual(len(arch["lens_package_mm"]), 2)

    def test_schema_and_fingerprint_ledger_valid_json(self):
        schema = json.loads((OS_DIR / "schemas" / "director-plan.schema.json").read_text(encoding="utf-8"))
        self.assertEqual(schema["title"], "Top1DirectorProducerPlanV1")
        hist = load_fingerprints()
        self.assertGreaterEqual(len(hist), 3)

    def test_all_three_contrasting_exemplars_pass_zero_errors_zero_warnings(self):
        baseline_v6_history = load_fingerprints()[:3]
        for example_file in (
            "01-sunlit-kitchen-pressure-cooker-plan.json",
            "02-rainforest-cordyceps-canopy-plan.json",
            "03-cretaceous-antarctic-polar-forest-plan.json",
        ):
            with self.subTest(example=example_file):
                plan = _load_example(example_file)
                errors, warnings, summary = lint_director_plan(
                    plan, check_history=True, history_override=baseline_v6_history
                )
                self.assertEqual(errors, [], f"Unexpected errors in {example_file}: {errors}")
                self.assertEqual(warnings, [], f"Unexpected warnings in {example_file}: {warnings}")
                self.assertGreaterEqual(summary["anti_clone"]["divergence_vs_latest_pct"], 85.0)

    def test_three_exemplars_mutually_diverge_strongly_from_each_other(self):
        p1 = _load_example("01-sunlit-kitchen-pressure-cooker-plan.json")
        p2 = _load_example("02-rainforest-cordyceps-canopy-plan.json")
        p3 = _load_example("03-cretaceous-antarctic-polar-forest-plan.json")
        f1, f2, f3 = extract_fingerprint(p1), extract_fingerprint(p2), extract_fingerprint(p3)
        self.assertGreaterEqual(compute_divergence_score(f1, f2), 85.0)
        self.assertGreaterEqual(compute_divergence_score(f2, f3), 80.0)
        self.assertGreaterEqual(compute_divergence_score(f1, f3), 85.0)

    def test_anti_clone_blocks_repeating_dark_pedestal_obsidian_teal_amber_template(self):
        clone = _load_example("03-cretaceous-antarctic-polar-forest-plan.json")
        clone["project_id"] = "bad-clone-attempt"
        clone["channel"] = "extinct-channel"
        clone["producer_brief"]["opening_hook_grammar"] = "FORENSIC_CRIME_SCENE_RESULT"
        clone["anti_clone_declaration"] = {
            "selected_archetype_id": "W19_SYNCHROTRON_TOMOGRAPHY_CHAMBER",
            "staging_topology": "minimalist_sculptural_stage",
            "primary_prop_anchor": "sandstone_block_specimen_pedestal",
            "palette_family": "obsidian_teal_cyan_amber_sandstone",
            "dominant_sequence_pattern": "forensic_peel_layer_by_layer",
            "hud_philosophy": "H3_FORENSIC_BLUEPRINT",
            "why_not_previous_template": "Trying to sneak the same dark pedestal template through again.",
            "user_explicit_template_override": False,
        }
        errors, _, report = validate_anti_clone(clone, history=load_fingerprints()[:3])
        joined = "\n".join(errors)
        self.assertIn("Archetype 'W19_SYNCHROTRON_TOMOGRAPHY_CHAMBER' was just used", joined)
        self.assertIn("ANTI-CLONE SATURATION BLOCK", joined)
        self.assertIn("ANTI-CLONE PALETTE BLOCK", joined)
        self.assertIn("ANTI-CLONE DIVERGENCE TOO LOW", joined)
        self.assertLess(report["divergence_vs_latest_pct"], 45.0)

    def test_linter_catches_vague_buzzwords_clipping_180_axis_30_deg_and_eye_trace(self):
        plan = _load_example("01-sunlit-kitchen-pressure-cooker-plan.json")

        bad_buzz = copy.deepcopy(plan)
        bad_buzz["shots"][0]["dramatic_purpose"] = "Make a super cinematic epic shot of the stove."
        errs, _, _ = lint_director_plan(bad_buzz, check_history=False)
        self.assertTrue(any("forbidden vague buzzword" in e for e in errs))

        bad_clip = copy.deepcopy(plan)
        bad_clip["shots"][0]["subject_width_m"] = 0.65
        errs, _, _ = lint_director_plan(bad_clip, check_history=False)
        self.assertTrue(any("HORIZONTAL CLIPPING RISK" in e for e in errs))

        bad_axis = copy.deepcopy(plan)
        bad_axis["shots"][1]["camera_pos_xyz"] = [0.24, 0.48, -0.35]
        errs, _, _ = lint_director_plan(bad_axis, check_history=False)
        self.assertTrue(any("180-DEGREE AXIS VIOLATION" in e for e in errs))

        bad_jump = copy.deepcopy(plan)
        bad_jump["shots"][1]["subject_id"] = bad_jump["shots"][0]["subject_id"]
        bad_jump["shots"][1]["shot_size"] = bad_jump["shots"][0]["shot_size"]
        bad_jump["shots"][1]["camera_pos_xyz"] = [0.03, 0.34, 0.68]
        bad_jump["shots"][1]["look_at_xyz"] = bad_jump["shots"][0]["look_at_xyz"]
        errs, _, _ = lint_director_plan(bad_jump, check_history=False)
        self.assertTrue(any("30-DEGREE JUMP-CUT VIOLATION" in e for e in errs))

        bad_eye = copy.deepcopy(plan)
        bad_eye["shots"][1]["eye_trace_start_xy"] = [0.95, 0.92]
        errs, _, _ = lint_director_plan(bad_eye, check_history=False)
        self.assertTrue(any("EYE-TRACE WHIPLASH" in e for e in errs))

    def test_linter_catches_bruce_block_color_accent_hold_for_text_see_hide_and_loop(self):
        plan = _load_example("01-sunlit-kitchen-pressure-cooker-plan.json")

        bad_col = copy.deepcopy(plan)
        bad_col["production_design"]["color_script"]["base_hex"].append("#C83E2B")
        errs, _, _ = lint_director_plan(bad_col, check_history=False)
        self.assertTrue(any("reserved_accent_hex" in e for e in errs))

        bad_bb = copy.deepcopy(plan)
        bad_bb["production_design"]["bruce_block_visual_arc"]["climax_beat_id"] = "B5_SAFE_KITCHEN_LOOP"
        errs, _, _ = lint_director_plan(bad_bb, check_history=False)
        self.assertTrue(any("Bruce Block mismatch" in e for e in errs))

        bad_txt = copy.deepcopy(plan)
        bad_txt["shots"][3]["move"] = "orbit_arc"
        bad_txt["shots"][3]["motivation"] = "RELATE"
        bad_txt["shots"][3]["ease"] = "easeInOutCubic"
        bad_txt["shots"][3]["end_frame_desc"] = "Orbited 90 degrees while viewer tries to read text."
        errs, _, _ = lint_director_plan(bad_txt, check_history=False)
        self.assertTrue(any("hold_for_text" in e for e in errs))

        bad_sh = copy.deepcopy(plan)
        bad_sh["dramaturgy"]["see_hide_pairs"][0]["hide_shot_id"] = "S06"
        bad_sh["dramaturgy"]["see_hide_pairs"][0]["reveal_shot_id"] = "S02"
        errs, _, _ = lint_director_plan(bad_sh, check_history=False)
        self.assertTrue(any("must precede reveal_shot" in e for e in errs))

        bad_loop = copy.deepcopy(plan)
        bad_loop["shots"][-1]["eye_trace_end_xy"] = [0.88, 0.85]
        errs, _, _ = lint_director_plan(bad_loop, check_history=False)
        self.assertTrue(any("seamless_loop=true eye-trace seam mismatch" in e for e in errs))

    def test_python_and_threejs_director_optics_sdk_exact_math_parity(self):
        node_bin = shutil.which("node")
        self.assertIsNotNone(node_bin)
        sdk_path = (ROOT / "tools" / "monarch-v6-imax-sdk" / "core" / "director_optics_sdk.js").as_posix()
        js_code = f"""
          import {{
            computeCinemaFraming,
            check180AxisSide,
            compute30DegreeSeparation,
            parseContrastRatio,
          }} from 'file://{sdk_path}';
          const f916 = computeCinemaFraming(35, 0.68, '9:16_short');
          const f169 = computeCinemaFraming(50, 2.40, '16:9_long');
          const side = check180AxisSide([-1, 0, 1, 0], [0.2, 0.4, 0.7]);
          const sep = compute30DegreeSeparation([0, 0, 1], [0, 0, 0], [1, 0, 0], [0, 0, 0]);
          const cr = parseContrastRatio('8:1', 3.2);
          console.log(JSON.stringify({{ f916, f169, side, sep, cr }}));
        """
        proc = subprocess.run(
            [node_bin, "--input-type=module", "-e", js_code],
            capture_output=True,
            text=True,
            check=True,
        )
        out = json.loads(proc.stdout.strip())

        py_w916, py_h916, py_fov916 = compute_visible_dimensions_m(35, 0.68, "9:16_short")
        py_w169, py_h169, py_fov169 = compute_visible_dimensions_m(50, 2.40, "16:9_long")

        self.assertAlmostEqual(out["f916"]["visibleWidthM"], py_w916, places=9)
        self.assertAlmostEqual(out["f916"]["visibleHeightM"], py_h916, places=9)
        self.assertAlmostEqual(out["f916"]["fovYDeg"], py_fov916, places=9)
        self.assertAlmostEqual(out["f169"]["visibleWidthM"], py_w169, places=9)
        self.assertAlmostEqual(out["f169"]["fovYDeg"], py_fov169, places=9)
        self.assertEqual(out["side"], 1)
        self.assertAlmostEqual(out["sep"], 90.0, places=9)
        self.assertAlmostEqual(out["cr"]["stopsDifference"], 3.0, places=9)
        self.assertAlmostEqual(out["cr"]["fillIntensity"], 0.4, places=9)

    # ------------------------------------------------------------------ V16.0 engine gates

    def test_v16_exemplar_passes_zero_errors_zero_warnings_with_all_eight_gates(self):
        plan = _load_example("04-v16-tabahi-pier-collapse-plan.json")
        errors, warnings, summary = lint_director_plan(
            plan, check_history=True, history_override=load_fingerprints()[:3], require_v16=True
        )
        self.assertEqual(errors, [], f"Unexpected V16 errors: {errors}")
        self.assertEqual(warnings, [], f"Unexpected V16 warnings: {warnings}")
        v16 = summary["v16_chaos_engine"]
        self.assertTrue(v16["active"])
        self.assertEqual(v16["engine"], V16_ENGINE_ID)
        self.assertEqual(v16["chaos_seed"], 20261202)
        self.assertEqual(v16["entropy_peak_beat"], "B5_TABAHI_COLLAPSE")
        self.assertGreaterEqual(v16["entropy_peak"], 0.8)
        self.assertEqual(v16["negx"]["violations"], 0)
        self.assertGreaterEqual(v16["negx"]["worst"]["restChannelPct"], 26.0)
        self.assertEqual(v16["invincible_gates_passed"], 8)
        self.assertGreater(v16["tabahai"]["kineticEnergyJ"], 0.0)
        self.assertGreaterEqual(summary["anti_clone"]["divergence_vs_latest_pct"], 85.0)

    def test_legacy_plans_stay_clean_but_require_v16_flag_fails_them(self):
        legacy = _load_example("01-sunlit-kitchen-pressure-cooker-plan.json")
        errs, warns, summary = lint_director_plan(
            legacy, check_history=True, history_override=load_fingerprints()[:3]
        )
        self.assertEqual(errs, [])
        self.assertEqual(warns, [])
        self.assertFalse(summary["v16_chaos_engine"]["active"])

        strict_errs, _, _ = lint_director_plan(
            legacy, check_history=False, require_v16=True
        )
        self.assertTrue(any(e.startswith("V16-00") for e in strict_errs))

    def test_v16_gates_catch_unseeded_chaos_wrong_peak_and_chaos_in_the_vacuum(self):
        plan = _load_example("04-v16-tabahi-pier-collapse-plan.json")

        bad_seed = copy.deepcopy(plan)
        bad_seed["v16_chaos_engine"]["chaos_law"] = "pure_random_unseeded"
        errs, _, _ = audit_v16_chaos_engine(bad_seed)
        self.assertTrue(any(e.startswith("V16-01") for e in errs))

        wrong_peak = copy.deepcopy(plan)
        for entry in wrong_peak["v16_chaos_engine"]["entropy_curve"]:
            if entry["beat_id"] == "B5_TABAHI_COLLAPSE":
                entry["entropy_0_to_1"] = 0.6
            if entry["beat_id"] == "B3_HIDDEN_REBAR_WEAKNESS":
                entry["entropy_0_to_1"] = 0.9
        errs, _, _ = audit_v16_chaos_engine(wrong_peak)
        self.assertTrue(any("chaos must peak at the climax" in e for e in errs))

        loud_vacuum = copy.deepcopy(plan)
        for entry in loud_vacuum["v16_chaos_engine"]["entropy_curve"]:
            if entry["beat_id"] == "B4_VACUUM_HELD_FRAME":
                entry["entropy_0_to_1"] = 0.6
        errs, _, _ = audit_v16_chaos_engine(loud_vacuum)
        self.assertTrue(any(e.startswith("V16-03") for e in errs))

        low_peak = copy.deepcopy(plan)
        for entry in low_peak["v16_chaos_engine"]["entropy_curve"]:
            entry["entropy_0_to_1"] = min(0.5, entry["entropy_0_to_1"])
        errs, _, _ = audit_v16_chaos_engine(low_peak)
        self.assertTrue(any("peak chaos entropy" in e for e in errs))

    def test_v16_tabahai_rules_block_second_destruction_and_gratuitous_harm(self):
        plan = _load_example("04-v16-tabahi-pier-collapse-plan.json")

        twice = copy.deepcopy(plan)
        twice["v16_chaos_engine"]["tabahai_events"] = [twice["v16_chaos_engine"]["tabahai_event"]]
        errs, _, _ = audit_v16_chaos_engine(twice)
        self.assertTrue(any("exactly ONE tabahai_event" in e for e in errs))

        weightless = copy.deepcopy(plan)
        weightless["v16_chaos_engine"]["tabahai_event"]["mass_kg"] = 0
        errs, _, _ = audit_v16_chaos_engine(weightless)
        self.assertTrue(any("mass_kg" in e for e in errs))

        bouncy = copy.deepcopy(plan)
        bouncy["v16_chaos_engine"]["tabahai_event"]["restitution"] = 0.82
        errs, _, _ = audit_v16_chaos_engine(bouncy)
        self.assertTrue(any("restitution" in e for e in errs))

        cruel = copy.deepcopy(plan)
        cruel["v16_chaos_engine"]["tabahai_event"]["living_creature_harmed"] = True
        errs, _, _ = audit_v16_chaos_engine(cruel)
        self.assertTrue(any("living_creature_harmed" in e for e in errs))

        wrong_beat = copy.deepcopy(plan)
        wrong_beat["v16_chaos_engine"]["tabahai_event"]["beat_id"] = "B2_LOAD_PATH_MECHANISM"
        errs, _, _ = audit_v16_chaos_engine(wrong_beat)
        self.assertTrue(any("must sit in the climax beat" in e for e in errs))

    def test_v16_negx_blocks_centered_hero_and_crowded_rest_channel(self):
        plan = _load_example("04-v16-tabahi-pier-collapse-plan.json")

        centered = copy.deepcopy(plan)
        centered["shots"][2]["subject_anchor_xyz"] = centered["shots"][2]["look_at_xyz"]
        errs, _, _ = audit_v16_chaos_engine(centered)
        self.assertTrue(any("NegX violation" in e and "outside the +X band" in e for e in errs))

        crowded = copy.deepcopy(plan)
        crowded["v16_chaos_engine"]["negx"]["min_rest_channel_pct"] = 55
        errs, _, _ = audit_v16_chaos_engine(crowded)
        self.assertTrue(any("rest channel is only" in e for e in errs))

        escaped_anchor = copy.deepcopy(plan)
        escaped_anchor["shots"][2]["subject_anchor_xyz"] = [3.5, 1.2, 0.0]
        errs, _, _ = audit_v16_chaos_engine(escaped_anchor)
        self.assertTrue(any("inside the subject footprint" in e for e in errs))

        wrong_side = copy.deepcopy(plan)
        wrong_side["v16_chaos_engine"]["negx"]["rest_channel_side"] = "plus_x"
        errs, _, _ = audit_v16_chaos_engine(wrong_side)
        self.assertTrue(any("rest_channel_side" in e for e in errs))

    def test_v16_invincible_gates_and_autonomy_are_unforgiving(self):
        plan = _load_example("04-v16-tabahi-pier-collapse-plan.json")

        missing = copy.deepcopy(plan)
        missing["v16_chaos_engine"]["invincible_gates"] = [
            g for g in missing["v16_chaos_engine"]["invincible_gates"] if g["gate_class"] != "decoded_mp4"
        ]
        errs, _, _ = audit_v16_chaos_engine(missing)
        self.assertTrue(any("missing gate_class 'decoded_mp4'" in e for e in errs))

        unverified = copy.deepcopy(plan)
        unverified["v16_chaos_engine"]["invincible_gates"][0]["status"] = "unverified"
        errs, _, _ = audit_v16_chaos_engine(unverified)
        self.assertTrue(any("forbids unverified gates" in e for e in errs))

        empty_evidence = copy.deepcopy(plan)
        empty_evidence["v16_chaos_engine"]["invincible_gates"][1]["evidence"] = "ok"
        errs, _, _ = audit_v16_chaos_engine(empty_evidence)
        self.assertTrue(any("concrete evidence" in e for e in errs))

        hand_held = copy.deepcopy(plan)
        hand_held["v16_chaos_engine"]["autonomy"]["user_input_required"] = True
        errs, _, _ = audit_v16_chaos_engine(hand_held)
        self.assertTrue(any(e.startswith("V16-07") for e in errs))

        no_gain = copy.deepcopy(plan)
        no_gain["v16_chaos_engine"]["rewatch_gain"] = ["nice"]
        errs, _, _ = audit_v16_chaos_engine(no_gain)
        self.assertTrue(any(e.startswith("V16-08") for e in errs))

    def test_python_and_js_v16_negx_math_and_plan_audit_parity(self):
        node_bin = shutil.which("node")
        self.assertIsNotNone(node_bin)
        sdk_path = (ROOT / "tools" / "monarch-v6-imax-sdk" / "core" / "chaos_negx_v16_cinema_sdk.js").as_posix()
        plan_path = (EXAMPLES_DIR / "04-v16-tabahi-pier-collapse-plan.json").as_posix()
        js_code = f"""
          import {{ readFileSync }} from 'node:fs';
          import {{
            auditV16ChaosEngine,
            computeNegxComposition,
            computeNegxScreenX,
            tabahaiImpulse,
            mulberry32,
          }} from 'file://{sdk_path}';
          const plan = JSON.parse(readFileSync('{plan_path}', 'utf8'));
          const audit = auditV16ChaosEngine(plan);
          const comp = computeNegxComposition({{
            cameraPos: [0, 1.5, 4.2], lookAt: [0, 1.2, 0], subjectPos: [0.34, 1.2, 0],
            subjectWidthM: 1.1, lensMm: 35, format: '9:16_short', band: [0.58, 0.74], minRestChannelPct: 26,
          }});
          const impulse = tabahaiImpulse({{ massKg: 380, impactSpeedMps: 5.8, restitution: 0.31, fragmentCount: 64, seed: 20261202 }});
          const rng = mulberry32(20261202);
          const stream = [rng(), rng(), rng()];
          console.log(JSON.stringify({{
            screenX: computeNegxScreenX({{ cameraPos: [0, 1.5, 4.2], lookAt: [0, 1.2, 0], subjectPos: [0.34, 1.2, 0], lensMm: 35, format: '9:16_short' }}),
            comp,
            errors: audit.errors,
            energy: impulse.kineticEnergyJ,
            impulse: impulse.impulseNs,
            stream,
          }}));
        """
        proc = subprocess.run(
            [node_bin, "--input-type=module", "-e", js_code],
            capture_output=True, text=True, check=True,
        )
        out = json.loads(proc.stdout.strip())

        py_screen_x = compute_negx_screen_x([0, 1.5, 4.2], [0, 1.2, 0], [0.34, 1.2, 0], 35, "9:16_short")
        self.assertAlmostEqual(out["screenX"], py_screen_x, places=9)

        py_comp = compute_negx_composition(
            [0, 1.5, 4.2], [0, 1.2, 0], [0.34, 1.2, 0], 1.1, 35, "9:16_short", (0.58, 0.74), 26
        )
        self.assertAlmostEqual(out["comp"]["screenX"], py_comp["screenX"], places=3)
        self.assertAlmostEqual(out["comp"]["restChannelPct"], py_comp["restChannelPct"], places=2)
        self.assertEqual(out["comp"]["ok"], py_comp["ok"])

        plan = _load_example("04-v16-tabahi-pier-collapse-plan.json")
        py_errs, _, py_report = audit_v16_chaos_engine(plan)
        self.assertEqual(out["errors"], py_errs)
        self.assertAlmostEqual(out["energy"], py_report["tabahai"]["kineticEnergyJ"], places=3)
        self.assertAlmostEqual(out["impulse"], py_report["tabahai"]["impulseNs"], places=3)

        # Seeded stream must be deterministic across engines.
        self.assertEqual(len(set(out["stream"])), 3)
        proc2 = subprocess.run(
            [node_bin, "--input-type=module", "-e", js_code],
            capture_output=True, text=True, check=True,
        )
        self.assertEqual(json.loads(proc2.stdout.strip())["stream"], out["stream"])

    # ------------------------------------------------- V16.1 contract + machine receipts

    def test_plan_contract_rejects_invented_vocabulary_and_shapes(self):
        plan = _load_example("04-v16-tabahi-pier-collapse-plan.json")

        bad_size = copy.deepcopy(plan)
        bad_size["shots"][0]["shot_size"] = "ULTRA_WIDE_MEGA"
        errs = validate_plan_contract(normalize_plan(bad_size)[0])
        self.assertTrue(any("CONTRACT-03" in e and "shot_size" in e for e in errs), errs)

        bad_lens = copy.deepcopy(plan)
        bad_lens["shots"][1]["lens_mm_equiv"] = 900
        errs = validate_plan_contract(normalize_plan(bad_lens)[0])
        self.assertTrue(any("lens_mm_equiv" in e for e in errs))

        bad_eye = copy.deepcopy(plan)
        bad_eye["shots"][1]["eye_trace_start_xy"] = [1.6, 0.4]
        errs = validate_plan_contract(normalize_plan(bad_eye)[0])
        self.assertTrue(any("screen space" in e for e in errs))

        missing = copy.deepcopy(plan)
        del missing["shots"][2]["pov_mode"]
        errs = validate_plan_contract(normalize_plan(missing)[0])
        self.assertTrue(any("pov_mode" in e for e in errs))

        both = lint_director_plan(bad_size, check_history=False)
        self.assertTrue(any(e.startswith("CONTRACT-03") for e in both[0]))

    def test_legacy_spellings_are_normalized_not_silently_accepted(self):
        plan = _load_example("01-sunlit-kitchen-pressure-cooker-plan.json")
        normalized, hits = normalize_plan(plan)
        self.assertGreater(hits, 0, "the flagship legacy plan is expected to need normalization")
        self.assertEqual(validate_plan_contract(normalized), [])
        errors, warnings, summary = lint_director_plan(
            plan, check_history=True, history_override=load_fingerprints()[:3]
        )
        self.assertEqual(errors, [])
        self.assertEqual(warnings, [])
        self.assertGreater(summary["normalized_aliases"], 0)

    def test_v16_receipts_verify_cleanly_and_bind_to_recomputed_metrics(self):
        plan = _load_example("04-v16-tabahi-pier-collapse-plan.json")
        metrics = compute_plan_metrics(plan)
        self.assertGreaterEqual(metrics["negx_worst_rest_pct"], 26.0)
        self.assertGreaterEqual(metrics["optical_min_margin_ratio"], 1.0)
        self.assertGreaterEqual(metrics["entropy_peak"], 0.8)
        self.assertLessEqual(metrics["vacuum_max_entropy"], 0.2)
        self.assertGreaterEqual(metrics["tabahi_fragments"], 24)

        errors, report = verify_gate_receipts(plan, metrics)
        self.assertEqual(errors, [])
        self.assertGreaterEqual(report["machine_gates"], 4)
        self.assertEqual(report["receipts"], len(build_plan_receipts(plan, metrics)))

    def test_receipts_catch_tampering_stale_numbers_and_attested_lies(self):
        plan = _load_example("04-v16-tabahi-pier-collapse-plan.json")
        metrics = compute_plan_metrics(plan)

        tampered = copy.deepcopy(plan)
        tampered["v16_chaos_engine"]["receipts"][0]["value"] = 99.0
        errs, _ = verify_gate_receipts(tampered, metrics)
        self.assertTrue(any("digest mismatch" in e for e in errs), errs)

        stale = copy.deepcopy(plan)
        stale["shots"][2]["subject_anchor_xyz"] = stale["shots"][2]["look_at_xyz"]
        errs, _ = verify_gate_receipts(stale)
        self.assertTrue(any("stale" in e or "fails its own gate" in e for e in errs), errs)

        lie = copy.deepcopy(plan)
        for gate in lie["v16_chaos_engine"]["invincible_gates"]:
            if gate["gate_class"] == "negx_composition":
                gate["verification"] = "attested"
        errs, _ = verify_gate_receipts(lie, metrics)
        self.assertTrue(any("'attested' is not allowed" in e for e in errs), errs)

        silent = copy.deepcopy(plan)
        for gate in silent["v16_chaos_engine"]["invincible_gates"]:
            gate.pop("verification", None)
        errs, _ = verify_gate_receipts(silent, metrics)
        self.assertTrue(any("must declare verification" in e for e in errs), errs)

        invented = copy.deepcopy(plan)
        for gate in invented["v16_chaos_engine"]["invincible_gates"]:
            if gate["gate_class"] == "negx_composition":
                gate["receipt_id"] = "rcpt-does-not-exist"
        errs, _ = verify_gate_receipts(invented, metrics)
        self.assertTrue(any("missing receipt" in e for e in errs), errs)

    def test_media_probe_is_honest_when_tools_are_missing(self):
        receipt = probe_media("does-not-exist.mp4")
        self.assertIn(receipt["status"], ("unavailable", "measured"))
        if receipt["status"] == "unavailable":
            self.assertTrue(receipt["reason"])

    # ------------------------------------------- V16.2 script layer + creative score

    def test_v16_plan_must_carry_the_script_it_was_commissioned_with(self):
        plan = _load_example("04-v16-tabahi-pier-collapse-plan.json")
        errors, warnings, report = validate_script(plan, require=True)
        self.assertEqual(errors, [])
        self.assertEqual(warnings, [])
        self.assertTrue(report["active"])
        self.assertGreaterEqual(report["coverage_pct"], 70.0)
        self.assertEqual(report["lines"], 10)
        self.assertGreaterEqual(report["words_per_second_avg"], 1.8)
        self.assertLessEqual(report["words_per_second_avg"], 4.2)

        stripped = copy.deepcopy(plan)
        del stripped["script"]
        errs, _, _ = validate_script(stripped, require=True)
        self.assertTrue(any(e.startswith("SCRIPT-00") for e in errs), errs)
        # Legacy (non-V16) plans may omit the script without becoming illegal.
        self.assertEqual(validate_script(stripped, require=False)[0], [])

    def test_script_layer_catches_orphan_lines_bad_pace_and_vacuum_speech(self):
        plan = _load_example("04-v16-tabahi-pier-collapse-plan.json")

        orphan = copy.deepcopy(plan)
        orphan["script"]["lines"][0]["shot_id"] = "S99"
        self.assertTrue(any(e.startswith("SCRIPT-02") for e in validate_script(orphan, True)[0]))

        outside = copy.deepcopy(plan)
        outside["script"]["lines"][0]["t1"] = 6.0  # runs past shot S01 (ends 3.6s)
        self.assertTrue(any("not covered by shot" in e for e in validate_script(outside, True)[0]))

        rushed = copy.deepcopy(plan)
        rushed["script"]["lines"][3]["t1"] = rushed["script"]["lines"][3]["t0"] + 0.9
        self.assertTrue(any(e.startswith("SCRIPT-05") for e in validate_script(rushed, True)[0]))

        vacuum = copy.deepcopy(plan)
        vacuum["script"]["lines"][5]["t0"] = 19.6
        vacuum["script"]["lines"][5]["t1"] = 20.9
        vacuum["script"]["lines"][5]["shot_id"] = "S07"
        self.assertTrue(any(e.startswith("SCRIPT-07") for e in validate_script(vacuum, True)[0]))

        unclaimed = copy.deepcopy(plan)
        del unclaimed["script"]["lines"][4]["claim_note"]
        self.assertTrue(any(e.startswith("SCRIPT-04") for e in validate_script(unclaimed, True)[0]))

        late = copy.deepcopy(plan)
        late["producer_brief"]["hook_lands_within_s"] = 0.1  # first line speaks at 0.4s
        self.assertTrue(any(e.startswith("SCRIPT-06") for e in validate_script(late, True)[0]))

    def test_creative_score_ranks_monarch_above_a_stripped_plan(self):
        plan = _load_example("04-v16-tabahi-pier-collapse-plan.json")
        good = score_plan(plan, {"divergence_vs_latest_pct": 99.41})
        self.assertGreaterEqual(good["total"], 88.0)
        self.assertEqual(good["verdict"], "MONARCH")

        stripped = copy.deepcopy(plan)
        del stripped["script"]
        del stripped["packaging"]
        weak = score_plan(stripped, {"divergence_vs_latest_pct": 66.0})
        self.assertLess(weak["total"], good["total"])
        self.assertNotEqual(weak["verdict"], "MONARCH")
        self.assertTrue(weak["notes"])
        self.assertTrue(weak["repair_order"])

        errors, _, summary = lint_director_plan(
            plan, check_history=True, history_override=load_fingerprints()[:3], min_score=78
        )
        self.assertEqual(errors, [])
        self.assertEqual(summary["creative_score"]["verdict"], "MONARCH")

        too_strict = lint_director_plan(plan, check_history=False, min_score=99.5)
        self.assertTrue(any(e.startswith("SCORE-01") for e in too_strict[0]))

    def test_register_fingerprint_idempotent_round_trip(self):
        with tempfile.TemporaryDirectory() as td:
            temp_ledger = Path(td) / "production_fingerprints.json"
            shutil.copyfile(OS_DIR / "catalog" / "production_fingerprints.json", temp_ledger)
            plan_path = EXAMPLES_DIR / "01-sunlit-kitchen-pressure-cooker-plan.json"

            fp1 = register_plan_fingerprint(str(plan_path), str(temp_ledger), completed_date="2026-11-27")
            fp2 = register_plan_fingerprint(str(plan_path), str(temp_ledger), completed_date="2026-11-27")
            self.assertEqual(fp1, fp2)

            saved = json.loads(temp_ledger.read_text(encoding="utf-8"))["productions"]
            matches = [p for p in saved if p["project_id"] == "ref-01-sunlit-kitchen-pressure-cooker"]
            self.assertEqual(len(matches), 1)
            self.assertEqual(matches[0]["archetype_id"], "W01_SUNLIT_DOMESTIC_MORNING")


if __name__ == "__main__":
    unittest.main()
