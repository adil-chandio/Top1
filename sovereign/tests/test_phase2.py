#!/usr/bin/env python3
"""
test_phase2.py — offline unit & integration tests for Phase 2 modules:
  curiosity, novelty, proof (OA full-text escalation + excerpt selector),
  teardown (quarters + heatmap + format-aware), memory (migration + Newton bias),
  and mission (hooklab + clickmodel + memory wiring).
"""

import json
import os
import sqlite3
import sys
import tempfile
import unittest

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
SOV_DIR = os.path.dirname(TESTS_DIR)
DATA_DIR = os.path.join(SOV_DIR, "data")
sys.path.insert(0, SOV_DIR)

import curiosity  # noqa: E402
import memory  # noqa: E402
import novelty  # noqa: E402
import proof  # noqa: E402
import teardown  # noqa: E402


class TestCuriosityPhase2(unittest.TestCase):
    def test_all_caps_viral_hook_does_not_false_trigger_tech_token(self):
        r = curiosity.judge("THEY FOUND THIS IN THE MUD")
        self.assertEqual(r["verdict"], "OPTIMAL")
        self.assertLessEqual(r["concreteness"], 0.25)

    def test_multi_niche_concrete_vocabulary(self):
        r1 = curiosity.judge("Why Roman Concrete Heals Its Own Cracks")
        r2 = curiosity.judge("How Apple Hid a Microscope Inside Every iPhone")
        r3 = curiosity.judge("What Happens to Your Brain Without Sleep")
        self.assertGreater(r1["signals"]["concrete"], 0)
        self.assertGreater(r2["signals"]["concrete"] + r2["signals"]["tech_token"], 0)
        self.assertGreater(r3["signals"]["concrete"], 0)
        self.assertEqual(r1["verdict"], "OPTIMAL")
        self.assertEqual(r2["verdict"], "OPTIMAL")

    def test_cohort_calibration_runs_on_demo_ingest(self):
        ingest = os.path.join(DATA_DIR, "ingest-*.json")
        with tempfile.TemporaryDirectory() as tmp:
            out_band = os.path.join(tmp, "curiosity-band.json")
            rc = curiosity.cmd_calibrate(ingest, out_path=out_band)
            self.assertEqual(rc, 0)
            with open(out_band, encoding="utf-8") as fh:
                cal = json.load(fh)
            self.assertGreater(cal["n_winners"], 5)
            self.assertLess(cal["band_lo"], cal["band_hi"])


class TestNoveltyPhase2(unittest.TestCase):
    def test_concept_canonicalization_catches_paraphrase(self):
        a = novelty.feats("Cutting open an organism to show x-ray stomach layers", chars=False)
        b = novelty.feats("CT scan cross-section inside body anatomy", chars=False)
        # Concept layer canonicalizes 'x-ray'/'cross-section' into shared k:cutaway token
        self.assertIn("k:cutaway", a)
        self.assertIn("k:cutaway", b)
        self.assertTrue(len(set(a) & set(b)) >= 1)

    def test_auto_mode_offline_produces_valid_verdict(self):
        corpus_path = os.path.join(DATA_DIR, "novelty-corpus-demo.json")
        with open(corpus_path, encoding="utf-8") as fh:
            corpus = json.load(fh)
        sem_d, method, _ = novelty.semantic_distance_for_candidate(
            "The object you touched ten times today has a mechanism you have never seen",
            corpus[:3],
            mode="tfidf",
        )
        self.assertIsNone(sem_d)
        self.assertEqual(method, "tfidf+concept")


class TestProofPhase2(unittest.TestCase):
    def test_extract_relevant_passages_selects_matching_sentence(self):
        filler = " ".join(["Sediment layers date back to the late Pleistocene epoch."] * 80)
        target = "Remarkably, the mummy preserves fur, lips, tongue, and internal organs in near-complete condition."
        full_text = f"{filler} {target} {filler}"
        excerpt = proof.extract_relevant_passages(
            "Almost her entire body including fur, lips and internal organs survived",
            full_text,
            max_chars=500,
        )
        self.assertIn("fur, lips", excerpt)

    def test_oa_fulltext_escalation_on_not_mention(self):
        with tempfile.TemporaryDirectory() as tmp:
            # Pre-seed OpenAlex + EuropePMC abstract + EuropePMC fullTextXML
            oa_path = proof._cache_path(tmp, "openalex_doi_10.1000_testoa")
            with open(oa_path, "w", encoding="utf-8") as fh:
                json.dump({
                    "title": "Preserved soft tissue in permafrost wolf",
                    "publication_year": 2020,
                    "doi": "https://doi.org/10.1000/testoa",
                    "is_retracted": False,
                    "ids": {"pmcid": "PMC9999999"},
                    "abstract_inverted_index": {"Short": [0], "abstract": [1], "summary.": [2]},
                }, fh)
            xml_path = proof._cache_path(tmp, "epmc_full_PMC9999999", ext="xml")
            with open(xml_path, "w", encoding="utf-8") as fh:
                fh.write("<article><body><p>Her fur, lips, and internal organs survived intact.</p></body></article>")

            calls = []

            def fake_llm(prompt, **_kw):
                calls.append(prompt)
                if "Short abstract summary." in prompt:
                    return {"verdict": "NOT_MENTION", "quote": "", "reason": "not in short abstract"}
                if "fur, lips, and internal organs survived" in prompt:
                    return {"verdict": "SUPPORT", "quote": "fur, lips, and internal organs survived", "reason": "confirmed in OA full text"}
                return {"verdict": "NOT_MENTION", "quote": "", "reason": "missing"}

            res = proof.check_claim(
                {"id": "c5", "text": "Her fur, lips and internal organs survived",
                 "doi": "10.1000/testoa", "year": 2020},
                tmp, offline=True, use_nli=True, llm_fn=fake_llm,
            )
            self.assertEqual(res["verdict"], "supported")
            self.assertEqual(res["evidence_source"], "europepmc_fulltext:PMC9999999")
            self.assertEqual(len(calls), 2)

    def test_openalex_numeric_pmc_url_normalizes_to_pmc_prefix(self):
        pmid, pmcid = proof._extract_oa_ids(
            {"ids": {
                "pmid": "https://pubmed.ncbi.nlm.nih.gov/37498820",
                "pmcid": "https://www.ncbi.nlm.nih.gov/pmc/articles/10374039",
            }},
            None,
        )
        self.assertEqual(pmid, "37498820")
        self.assertEqual(pmcid, "PMC10374039")


class TestTeardownPhase2(unittest.TestCase):
    def test_quarters_and_heatmap_alignment(self):
        example = os.path.join(DATA_DIR, "example-teardown-wolf.json")
        d = teardown.load(example)
        hm = {"peaks": [{"start_s": 14.0, "end_s": 18.0, "value": 0.94}]}
        r = teardown.analyse(d, heatmap_data=hm)
        self.assertEqual(r["format"], "short")
        self.assertEqual(len(r["quarters"]), 4)
        self.assertEqual(len(r["heatmap_aligned"]), 1)
        self.assertGreater(r["heatmap_aligned"][0]["replay_score"], 0.9)
        self.assertTrue(len(r["heatmap_aligned"][0]["spoken"]) > 5)

    def test_long_format_does_not_require_short_loop_fix(self):
        d = {
            "id": "long-demo",
            "title": "Why Roman Concrete Heals Its Own Cracks",
            "duration_s": 240.0,
            "lines": [
                {"t": 0.0, "text": "2,000 years ago Roman harbors were built without steel."},
                {"t": 8.0, "text": "Yet you can still walk on them today without cracks."},
                {"t": 20.0, "text": "Modern concrete fails because salt water never stops rusting rebar."},
                {"t": 120.0, "text": "But hot-mixed lime clasts actually heal every new crack automatically."},
                {"t": 230.0, "text": "And MIT engineers just recreated that exact self-healing recipe."},
            ],
        }
        r = teardown.analyse(d, fmt_override="long")
        self.assertEqual(r["format"], "long")
        self.assertFalse(any("loop" in fx for fx in r["fixes"]))


class TestMemoryPhase2(unittest.TestCase):
    def test_schema_migration_and_newton_calibration(self):
        with tempfile.TemporaryDirectory() as tmp:
            db_path = os.path.join(tmp, "legacy.db")
            con = sqlite3.connect(db_path)
            con.executescript(
                """
                CREATE TABLE missions (
                  id INTEGER PRIMARY KEY AUTOINCREMENT,
                  created_at TEXT NOT NULL,
                  niche TEXT NOT NULL,
                  question TEXT,
                  format TEXT,
                  p_success REAL,
                  predicted_outlier REAL,
                  notes TEXT
                );
                CREATE TABLE outcomes (
                  mission_id INTEGER PRIMARY KEY,
                  recorded_at TEXT NOT NULL,
                  video_url TEXT,
                  views_7d INTEGER,
                  baseline INTEGER,
                  multiple REAL,
                  hit INTEGER
                );
                """
            )
            con.execute(
                "INSERT INTO missions(created_at,niche,question,format,p_success) VALUES(?,?,?,?,?)",
                ("2026-12-01T00:00:00Z", "extinct-life", "Legacy question", "short", 0.70),
            )
            con.commit()
            con.close()

            con2 = memory.connect(db_path)
            cols = {row[1] for row in con2.execute("PRAGMA table_info(missions)").fetchall()}
            self.assertIn("mission_id", cols)
            self.assertIn("claim_confidence", cols)

            # Seed 10 overconfident outcomes (predicted 0.80, actual 30% hit rate)
            for i in range(10):
                cur = con2.execute(
                    "INSERT INTO missions(created_at,niche,p_success) VALUES(?,?,?)",
                    ("2026-12-01T00:00:00Z", "test", 0.80),
                )
                mid = cur.lastrowid
                hit = 1 if i < 3 else 0
                con2.execute(
                    "INSERT INTO outcomes(mission_id,recorded_at,views_7d,baseline,multiple,hit) VALUES(?,?,?,?,?,?)",
                    (mid, "2026-12-08T00:00:00Z", 350000 if hit else 50000, 100000, 3.5 if hit else 0.5, hit),
                )
            con2.commit()
            cal = memory.compute_calibration(con2)
            con2.close()
            self.assertTrue(cal["sufficient_n"])
            self.assertGreater(cal["bias"], 0.4)
            self.assertLess(cal["newton_delta"], -0.15)


if __name__ == "__main__":
    unittest.main()
