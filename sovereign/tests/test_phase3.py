#!/usr/bin/env python3
"""
test_phase3.py — offline unit & integration tests for Phase 3 packaging calibration:
  thumbs (mobile 168x94, spectral saliency, ts_badge_conflict, figure-ground contrast),
  clickmodel (V2 features, LOOCV lambda tuning, ranker),
  thumbab (two-proportion Z-test significance, pre-flight inspect),
  recon_score (safe clamped Newton calibration).
"""

import json
import os
import sys
import tempfile
import unittest

import numpy as np
from PIL import Image

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
SOV_DIR = os.path.dirname(TESTS_DIR)
DATA_DIR = os.path.join(SOV_DIR, "data")
MISSION_DEMO = os.path.join(SOV_DIR, "missions", "20261201-1024-extinct-life")
sys.path.insert(0, SOV_DIR)

import clickmodel  # noqa: E402
import recon_score  # noqa: E402
import thumbab  # noqa: E402
import thumbs  # noqa: E402


class TestThumbsPhase3(unittest.TestCase):
    def test_real_final_passes_while_raw_clean_fails_168x94(self):
        final_p = os.path.join(MISSION_DEMO, "thumb-B-final.png")
        clean_p = os.path.join(MISSION_DEMO, "thumb-B-clean.png")
        m_fin = thumbs.measure(final_p)
        m_cln = thumbs.measure(clean_p)
        self.assertTrue(m_fin["mobile_pass"])
        self.assertGreater(m_fin["contrast_168x94"], 32.0)
        self.assertGreater(m_fin["focal_isolation"], 2.2)
        self.assertFalse(m_cln["mobile_pass"])
        self.assertLess(m_cln["contrast_168x94"], 32.0)

    def test_bottom_right_timestamp_collision_flagged(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = os.path.join(tmp, "badge_clash.png")
            # Dark frame with pure bright white rectangle under bottom-right timestamp pill
            arr = np.full((180, 320, 3), 24, dtype=np.uint8)
            arr[140:178, 240:318] = 250
            Image.fromarray(arr).save(p)
            m = thumbs.measure(p)
            self.assertGreater(m["ts_badge_conflict"], 0.35)
            self.assertFalse(m["mobile_pass"])
            self.assertTrue(any("bottom-right" in iss for iss in m["issues"]))


class TestClickmodelPhase3(unittest.TestCase):
    def test_train_v2_and_rank_on_real_cohort(self):
        with tempfile.TemporaryDirectory() as tmp:
            metrics_p = os.path.join(tmp, "metrics.json")
            model_p = os.path.join(tmp, "model.json")
            rows = thumbs.collect(
                os.path.join(DATA_DIR, "thumbs"),
                os.path.join(DATA_DIR, "ingest-*.json"),
            )
            with open(metrics_p, "w", encoding="utf-8") as fh:
                json.dump({"rows": rows}, fh)

            rc = clickmodel.main([
                "train",
                "--metrics", metrics_p,
                "--ingest", os.path.join(DATA_DIR, "ingest-*.json"),
                "--tune-lam",
                "--out", model_p,
            ])
            self.assertEqual(rc, 0)
            with open(model_p, encoding="utf-8") as fh:
                m = json.load(fh)
            self.assertIn("contrast_168x94", m["thumb_model"]["features"])
            self.assertIn("t_conc", m["title_model"]["features"])
            self.assertIn("lam", m["title_model"])

            fin = os.path.join(MISSION_DEMO, "thumb-B-final.png")
            cln = os.path.join(MISSION_DEMO, "thumb-B-clean.png")
            scored = clickmodel.score_pair(m, title="Her Last Meal Stayed Frozen 57,000 Years", image_path=fin)
            self.assertIn("title", scored["parts"])
            self.assertIn("thumb", scored["parts"])
            self.assertTrue(scored["mobile_168x94"]["pass"])

            rc_rank = clickmodel.main([
                "rank",
                "--model", model_p,
                "--titles", "Her Last Meal Stayed Frozen|What Happened Next",
                "--images", f"{fin},{cln}",
            ])
            self.assertEqual(rc_rank, 0)


class TestThumbabPhase3(unittest.TestCase):
    def test_decide_computes_z_stat_and_significance(self):
        rows = [
            {"variant": "A", "impressions": 4000, "views": 320, "watch_time_min": 640.0},
            {"variant": "B", "impressions": 4000, "views": 180, "watch_time_min": 310.0},
        ]
        res = thumbab.decide(rows)
        self.assertEqual(res["verdict"], "winner")
        self.assertEqual(res["winner"], "A")
        self.assertLess(res["p_value"], 0.01)
        self.assertGreater(res["confidence_pct"], 99.0)

    def test_decide_inconclusive_when_impressions_small(self):
        rows = [
            {"variant": "A", "impressions": 200, "views": 20, "watch_time_min": 40.0},
            {"variant": "B", "impressions": 200, "views": 10, "watch_time_min": 18.0},
        ]
        res = thumbab.decide(rows)
        self.assertEqual(res["verdict"], "inconclusive")

    def test_preflight_inspect_filters_muddy_variant(self):
        fin = os.path.join(MISSION_DEMO, "thumb-B-final.png")
        cln = os.path.join(MISSION_DEMO, "thumb-B-clean.png")
        rc_ok = thumbab.main(["inspect", "--variants", fin, "--titles", "THEY FOUND THIS IN THE MUD"])
        rc_bad = thumbab.main(["inspect", "--variants", cln])
        self.assertEqual(rc_ok, 0)
        self.assertEqual(rc_bad, 1)


class TestReconCalibrationPhase3(unittest.TestCase):
    def test_effective_newton_clamped_safely(self):
        with tempfile.TemporaryDirectory() as tmp:
            cal_hi = os.path.join(tmp, "cal_hi.json")
            cal_lo = os.path.join(tmp, "cal_lo.json")
            with open(cal_hi, "w", encoding="utf-8") as fh:
                json.dump({"newton": 9.9}, fh)
            with open(cal_lo, "w", encoding="utf-8") as fh:
                json.dump({"newton": 0.2}, fh)
            self.assertEqual(recon_score.effective_newton(cal_hi), recon_score.NEWTON_MAX)
            self.assertEqual(recon_score.effective_newton(cal_lo), recon_score.NEWTON_MIN)


if __name__ == "__main__":
    unittest.main()
