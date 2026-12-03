"""FRAME CRITIC acceptance tests — law A11: *plant the truth, then demand detection.*

A verdict engine is exactly the kind of tool that passes its own smoke test while being dead: it
always prints 16 rows, so "it ran" says nothing. So every test here either plants a defect in real
pixels and requires the critic to name it, or plants a gap in the artifacts and requires the critic
to refuse to skip it.

Run with the look-forums interpreter (numpy + Pillow are needed to score pixels):

    /home/user/Top1/.venv-look/bin/python -m pytest tools/director-producer-os/tests/test_frame_critic.py -q
    python3 -m pytest tools/director-producer-os/tests/test_frame_critic.py -q   # skips, honestly

The planted-pixel fixtures are 640x360 luma PNGs built from known statistics: a fractal texture
(photographic mid-tones), a smooth gradient (a wide shot with an empty wall), and the same gradient
with a 260x140 patch pinned to 255 (a highlight with no shoulder). Nothing here depends on the
film having been rendered, so the suite is hermetic; `test_measured_truth_ranks_empty_wides_last`
is the one test that reads a committed artifact, and it is the acceptance criterion from
tools/director-producer-os/references/16 §2.
"""

from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
TOOLS_DIR = ROOT / "tools"
VALIDATORS_DIR = TOOLS_DIR / "director-producer-os" / "validators"

for p in (str(TOOLS_DIR), str(VALIDATORS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

try:
    import numpy as np
    from PIL import Image
    import look_forensics as lf
    import frame_critic as fc
    HAVE = True
    WHY = "frame_critic scores pixels; needs numpy + Pillow (see .venv-look)"
except Exception as exc:  # pragma: no cover - environment, not logic
    HAVE = False
    WHY = f"needs numpy + Pillow: {type(exc).__name__}: {exc}"


@unittest.skipUnless(HAVE, WHY)
class PlantedPixels(unittest.TestCase):
    """The scorer must detect defects that were planted by construction, not by opinion."""

    @classmethod
    def setUpClass(cls):
        import tempfile
        cls.tmp = tempfile.TemporaryDirectory()
        cls.anchor = lf.load_anchor()
        cls.catalog = fc.action_catalog()
        cls.rows = {}
        for name, arr in (("textured.png", cls._texture()), ("empty_wide.png", cls._gradient()),
                          ("blown.png", cls._clipped()), ("blown_on_texture.png", cls._clipped_texture())):
            path = Path(cls.tmp.name) / name
            Image.fromarray(arr, "L").convert("RGB").save(path)
            cls.rows[name] = lf.measure(str(path), cls.anchor)

    # ---- fixtures -------------------------------------------------------------
    @staticmethod
    def _gradient(n=640, m=360):
        yy, xx = np.mgrid[0:m, 0:n]
        v = 60 + 120 * (yy / m) ** 0.8 + 25 * np.clip(1 - np.abs(xx / n - 0.55) * 3, 0, 1)
        return np.clip(v, 0, 255).astype(np.uint8)

    @staticmethod
    def _blow_patch(a):
        a = a.copy()
        a[60:200, 200:460] = 255          # 15.8 % of the frame pinned to the ceiling
        return a

    @staticmethod
    def _clipped():
        return PlantedPixels._blow_patch(PlantedPixels._gradient())

    @staticmethod
    def _clipped_texture():
        return PlantedPixels._blow_patch(PlantedPixels._texture())

    @staticmethod
    def _octaves(n=640, m=360, octaves=6, base=8.0, seed=7):
        rng = np.random.default_rng(seed)
        img = np.zeros((m, n))
        amp = 1.0
        for o in range(octaves):
            f = base * (2 ** o)
            small = rng.random((max(2, int(m / f * 2)), max(2, int(n / f * 2))))
            y = np.linspace(0, small.shape[0] - 1, m)
            x = np.linspace(0, small.shape[1] - 1, n)
            yi, xi = y.astype(int), x.astype(int)
            yi2 = np.minimum(yi + 1, small.shape[0] - 1)
            xi2 = np.minimum(xi + 1, small.shape[1] - 1)
            fy, fx = (y - yi)[:, None], (x - xi)[None, :]
            top = small[np.ix_(yi, xi)] * (1 - fx) + small[np.ix_(yi, xi2)] * fx
            bot = small[np.ix_(yi2, xi)] * (1 - fx) + small[np.ix_(yi2, xi2)] * fx
            img += amp * (top * (1 - fy) + bot * fy)
            amp *= 0.5
        return img

    @staticmethod
    def _texture(n=640, m=360):
        img = PlantedPixels._octaves(n, m)
        img = (img - img.min()) / max(img.max() - img.min(), 1e-6)
        yy, xx = np.mgrid[0:m, 0:n]
        light = 0.35 + 0.5 * np.exp(-(((yy - m * 0.35) ** 2 + (xx - n * 0.55) ** 2) / (m * n * 0.09)))
        return np.clip((0.25 + 0.75 * img) * light * 255, 0, 255).astype(np.uint8)

    def _score(self, name, **ctx):
        base = {"catalog": self.catalog, "seam_unmeasured": False, "no_motion_track": False}
        base.update(ctx)
        return fc.score_shot(self.rows[name], self.anchor, base)

    # ---- assertions -----------------------------------------------------------
    def test_planted_empty_wide_is_named_as_flatness_not_as_something_else(self):
        flat, tex = self.rows["empty_wide.png"], self.rows["textured.png"]
        self.assertEqual(flat["flatness_lit"], 1.0)
        self.assertLess(tex["flatness_lit"], 0.5)
        sev_f = lf.defect_severities(flat, self.anchor)["FLAT_MIDGROUND"]
        sev_t = lf.defect_severities(tex, self.anchor)["FLAT_MIDGROUND"]
        self.assertGreater(sev_f, 0.9, "a frame that is 100 % textureless must saturate the defect")
        self.assertEqual(sev_t, 0.0, "a textured frame must not be punished for its lighting")
        self.assertEqual(self._score("empty_wide.png")["top_defect"], "FLAT_MIDGROUND")
        self.assertNotIn("FLAT_MIDGROUND", self._score("textured.png")["defects"])

    def test_planted_blown_highlight_is_priced_as_a_colour_action_not_a_texture_one(self):
        """The patch is blown *on a textured plate*, so clip is the only thing wrong with it.

        Ordering by defect severity would otherwise always answer "texture", and the test would
        pass while the routing from defect to action stayed unproven.
        """
        row = self.rows["blown_on_texture.png"]
        self.assertGreater(row["clip_ratio"], 0.01)
        self.assertLess(row["flatness_lit"], 0.5)
        v = self._score("blown_on_texture.png")
        self.assertEqual(v["top_defect"], "HIGHLIGHT_CLIP", f"defects/scores: {v['severity']}")
        self.assertEqual(v["actions"][0], "A-CLIP-ROLLOFF",
                         "a clipped highlight is a colour-constants fix, not a re-render of materials")
        # the gradient version must still report BOTH: a blown wall is a flat wall too
        both = self._score("blown.png")
        self.assertIn("HIGHLIGHT_CLIP", both["defects"])
        self.assertIn("FLAT_MIDGROUND", both["defects"])
        self.assertEqual(both["top_defect"], "FLAT_MIDGROUND")

    def test_plastic_surface_and_flatness_are_two_rulers_not_one(self):
        """beta (MSCN tail) and flatness_lit (textureless area) must move independently.

        Planted numerically rather than in pixels: blurring a synthetic field moves beta the *wrong*
        way (measured: beta rises 1.49 -> 2.36), so no cheap texture generation separates the two
        reliably. The claim under test is about the ruler, so the ruler gets the numbers directly.
        If beta and flatness were ever computed from one statistic, this test fails immediately.
        """
        anchor = self.anchor
        in_band_alpha = (anchor["alpha_p10"] + anchor["alpha_p90"]) / 2.0
        plastic = lf.defect_severities({"alpha": in_band_alpha,
                                        "beta": anchor["beta_p10"] * 0.5,
                                        "flatness_lit": 0.05, "clip_ratio": 0.0}, anchor)
        flat = lf.defect_severities({"alpha": in_band_alpha, "beta": anchor["beta_p50"],
                                     "flatness_lit": 0.99,
                                     "clip_ratio": 0.0}, anchor)
        self.assertGreater(plastic["PLASTIC_SURFACE"], 0.5)
        self.assertEqual(plastic["FLAT_MIDGROUND"], 0.0)
        self.assertGreater(flat["FLAT_MIDGROUND"], 0.9)
        self.assertEqual(flat["PLASTIC_SURFACE"], 0.0)

    def test_a_synthetic_control_is_not_a_photograph(self):
        """Guard for the fixtures themselves: fractal noise is NOT 'in band'.

        Our texture plate fails SPECTRUM_OFF_BAND because it has microstructure but no edges, and
        the band is fitted on photographs, which have both. If this ever starts passing, the anchors
        file changed and every look verdict in the repo needs re-reading.
        """
        self.assertIn("SPECTRUM_OFF_BAND", self._score("textured.png")["defects"])

    def test_score_is_graded_not_binary(self):
        """Two plates with the same defect name must be able to score differently.

        This is the bug the first draft shipped with: every defect was a flag, so 15 of 16 plates
        tied at 74.0 and the "fix this one first" ordering was dictionary order.
        """
        scores = [self._score(n)["score"] for n in
                  ("textured.png", "empty_wide.png", "blown.png", "blown_on_texture.png")]
        self.assertGreater(len(set(scores)), 2, f"scores collapsed to {scores}")
        self.assertTrue(all(0.0 <= s <= 100.0 for s in scores))


@unittest.skipUnless(HAVE, WHY)
class ContractAndGates(unittest.TestCase):
    """Verdict -> action integrity, and the refusal to skip missing data."""

    def setUp(self):
        import tempfile
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        self.catalog = fc.action_catalog()
        self.anchor = lf.load_anchor()
        self.created = []      # exports/<slug> dirs this test had to fake; never left behind

    def tearDown(self):
        for d in self.created:
            for f in d.glob("*"):
                f.unlink(missing_ok=True)
            d.rmdir()
        self.tmp.cleanup()

    def _project(self, *, tracks=None, loop=None, subject="object_macro"):
        (self.dir / "look-baseline.json").write_text(json.dumps({"frames": [{
            "file": "S01.png", "size": [640, 360], "alpha": 3.1, "beta": 1.8,
            "flatness": 0.4, "flatness_lit": 0.4, "clip_ratio": 0.0, "cgi_risk": 5.0}]}))
        (self.dir / "director-plan.json").write_text(json.dumps({
            "fps": 30, "duration_s": 46.0,
            "shots": [{"id": "S01", "t0": 0.0, "t1": 11.2, "subject_id": subject,
                       "shot_size": "WS", "move": "push_in"}]}))
        (self.dir / "caption-timings.json").write_text(json.dumps({
            "fps": 30, "lines": [{"id": "CH1", "t0": 0.6, "t1": 11.0, "display": "..."}]}))
        if tracks is not None:
            (self.dir / "face-tracks.json").write_text(json.dumps({"lines": tracks}))
        if loop is not None:
            exp = ROOT / "exports" / self.dir.name
            if not exp.exists():
                exp.mkdir(parents=True)
                self.created.append(exp)
            (exp / "loop-seek.json").write_text(json.dumps(loop))
            (exp / "master.mp4").write_bytes(b"\x00" * 8)   # existence is all the critic reads
            self._exports = exp
        return self.dir

    def _run(self, proj):
        out = Path(proj) / "critic.json"
        code = fc.main([str(proj), "--stills", str(self.dir / "nope"), "--out", str(out)])
        doc = json.loads(out.read_text()) if out.exists() else {}
        return code, doc

    # ---- assertions -----------------------------------------------------------
    def test_speech_without_a_face_track_is_a_finding_not_a_skip(self):
        proj = self._project()
        code, doc = self._run(proj)
        self.assertEqual(code, 0)
        shot = doc["shots"][0]
        self.assertIn("SEALED_MOUTH", shot["defects"])
        self.assertEqual(shot["actions"][0], "A-FACE-TRACK-BUILD",
                         "the free measurement must be the first thing offered, not a render")
        self.assertEqual(doc["summary"]["face_track"], "ABSENT")
        self.assertEqual(self.catalog["A-FACE-TRACK-BUILD"]["cost_stills"], 0)

    def test_a_track_that_exists_replaces_the_orphan_with_a_coverage_verdict(self):
        proj = self._project(tracks=[{"id": "CH1", "coverage": 0.97}])
        _, doc = self._run(proj)
        shot = doc["shots"][0]
        self.assertNotIn("SEALED_MOUTH", shot["defects"])
        self.assertNotIn("THIN_FACE_TRACK", shot["defects"])
        _, doc2 = self._run(self._project(tracks=[{"id": "CH1", "coverage": 0.55}]))
        self.assertIn("THIN_FACE_TRACK", doc2["shots"][0]["defects"])
        self.assertIn("A-JAW-DEFORM", doc2["shots"][0]["actions"])

    def test_a_rule_must_offer_the_cheapest_action_first(self):
        """Catalog cost ordering is enforced, because an agent with time for one move must pick free."""
        proj = self._project()
        saved = dict(fc.RULES)
        try:
            w, acts, sent = fc.RULES["FLAT_MIDGROUND"]
            fc.RULES["FLAT_MIDGROUND"] = (w, ["A-JAW-DEFORM", "A-FACE-TRACK-BUILD"], sent)
            self.assertEqual(self._run(proj)[0], 4)
        finally:
            fc.RULES.clear()
            fc.RULES.update(saved)
        self.assertEqual(self._run(proj)[0], 0)

    def test_orphan_action_id_is_a_hard_error(self):
        """A rule pointing at an uncatalogued action must fail the run, not warn.

        Without this, a rename in fix_actions.json silently turns advice into decoration.
        """
        proj = self._project()
        saved = dict(fc.RULES)
        try:
            w, acts, sent = fc.RULES["FLAT_MIDGROUND"]
            fc.RULES["FLAT_MIDGROUND"] = (w, ["A-TEXTURE-PLEASE"], sent)
            code, _ = self._run(proj)
            self.assertEqual(code, 3)
        finally:
            fc.RULES.clear()
            fc.RULES.update(saved)
        code, _ = self._run(proj)
        self.assertEqual(code, 0, "the catalog must be intact after the test")

    def test_contract_action_is_billed_separately_from_the_cheap_fix(self):
        """A-RE-MASTER must be reported, never suggested as the next thing to do on a still."""
        ctx = {"catalog": self.catalog, "loop_mae": 7.2, "seam_broken": True}
        v = fc.score_shot({"alpha": 3.1, "beta": 1.8, "flatness_lit": 0.4, "clip_ratio": 0.0,
                           "file": "S01.png"}, self.anchor, ctx)
        self.assertIn("SEAM_OVER_CEILING", v["defects"])
        self.assertIn("A-RE-MASTER", v["contract_actions"])
        self.assertNotIn("A-RE-MASTER", v["actions"],
                         "a 72-minute render must never appear in the 'cheapest fix' column")
        self.assertLess(v["score"], 100.0, "a broken seam has to cost the shot something")

    def test_grade_headroom_note_costs_no_points_but_is_still_shown(self):
        """GRADE_HEADROOM_SPENT is information, not a defect: it must never move the ranking."""
        row = {"alpha": 3.1, "beta": 1.8, "flatness_lit": 0.95, "clip_ratio": 0.0, "file": "S01.png"}
        plain = fc.score_shot(row, self.anchor, {"catalog": self.catalog})
        frozen = fc.score_shot(row, self.anchor, {"catalog": self.catalog, "grade_blocked": True,
                                                  "loop_mae": 5.9})
        self.assertIn("GRADE_HEADROOM_SPENT", frozen["defects"])
        self.assertEqual(plain["score"], frozen["score"],
                         "an informational finding must not masquerade as a penalty")
        self.assertTrue(any("A-GRADE-RELAX" in n for n in frozen["notes"]))

    def test_no_master_means_no_seam_complaint(self):
        """A project that has not rendered yet is not a project with a broken loop."""
        proj = self._project()
        _, doc = self._run(proj)
        self.assertNotIn("NO_SEAM_MEASUREMENT", doc["shots"][0]["defects"])
        self.assertIsNone(doc["summary"]["loop_mae"])

    def test_unmeasured_seam_on_a_rendered_master_is_a_finding(self):
        proj = self._project()
        exp = ROOT / "exports" / Path(proj).name
        exp.mkdir(parents=True, exist_ok=True)
        self.created.append(exp)
        (exp / "master.mp4").write_bytes(b"\x00" * 8)
        try:
            _, doc = self._run(proj)
            self.assertIn("NO_SEAM_MEASUREMENT", doc["shots"][0]["defects"])
            self.assertIn("A-SEAM-MEASURE", doc["shots"][0]["actions"])
        finally:
            pass

    def test_empty_project_refuses_and_names_the_first_action(self):
        import tempfile
        empty = Path(tempfile.mkdtemp()) / "no-such-film"
        empty.mkdir()
        code = fc.main([str(empty), "--out", str(empty / "critic.json")])
        self.assertEqual(code, 2)

    def test_camera_monotony_flags_the_middle_of_a_run_only(self):
        plan = {"shots": [
            {"id": "S01", "shot_size": "MS", "move": "static"},
            {"id": "S02", "shot_size": "MS", "move": "static"},
            {"id": "S03", "shot_size": "MS", "move": "static"},
            {"id": "S04", "shot_size": "WS", "move": "push_in"}]}
        self.assertEqual(fc.monotony_flags(plan), ["S02"])
        self.assertEqual(fc.monotony_flags({"shots": [{"id": "S01", "shot_size": "MS", "move": "a"},
                                                      {"id": "S02", "shot_size": "MS", "move": "b"}]}), [])


@unittest.skipUnless(HAVE, WHY)
class MeasuredTruth(unittest.TestCase):
    """references/16 §2 acceptance: the critic must agree with what a human can see.

    Truth was planted by hand on the 16 stick-paradox plates (recorded in references/13): S08 - the
    lit close-up with aggregate, cloth and a door behind it - is the plate that reads photographic;
    S11/S12/S13/S16 are the wides whose mid-ground is an empty wall. The critic gets the same rows,
    no labels, and must reproduce that order from the numbers alone.
    """

    BASELINE = ROOT / "projects" / "the-stick-paradox" / "look-baseline.json"

    def test_measured_truth_ranks_empty_wides_last(self):
        if not self.BASELINE.exists():
            self.skipTest("no committed look baseline for the-stick-paradox")
        rows = {r["file"]: r for r in json.loads(self.BASELINE.read_text())["frames"]}
        anchor = lf.load_anchor()
        catalog = fc.action_catalog()
        score = {}
        top = {}
        for name, row in rows.items():
            v = fc.score_shot(row, anchor, {"catalog": catalog,
                                           "no_motion_track": False, "seam_unmeasured": False})
            sid = Path(name).stem.upper()
            score[sid] = v["score"]
            top[sid] = v["top_defect"]
        self.assertEqual(len(score), 16, f"expected 16 plates, got {sorted(score)}")
        best = max(score, key=lambda s: score[s])
        self.assertEqual(best, "S08", f"hand-verified cleanest plate must rank first; got {best}")
        for sid in ("S11", "S12", "S13", "S16"):
            self.assertLess(score[sid], score[best],
                            f"{sid} (empty-wall wide) must score below S08: "
                            f"{score[sid]} vs {score[best]}")
            self.assertEqual(top[sid], "FLAT_MIDGROUND",
                             f"{sid} must be blamed on flatness, the one defect a human also names")
        self.assertIn("A-MIDGROUND-TEXTURE",
                      fc.score_shot(rows["S13.png"], anchor,
                                    {"catalog": catalog})["actions"])


if __name__ == "__main__":  # pragma: no cover
    unittest.main(verbosity=2)
