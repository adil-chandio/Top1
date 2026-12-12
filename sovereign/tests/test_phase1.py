#!/usr/bin/env python3
"""Offline unit tests for Sovereign Phase 1 upgrades (no network calls)."""

import io
import json
import os
import shutil
import sys
import tempfile
import types
import unittest
from contextlib import redirect_stdout
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
SOV_DIR = os.path.dirname(HERE)
if SOV_DIR not in sys.path:
    sys.path.insert(0, SOV_DIR)

import fetch  # noqa: E402
import ingest  # noqa: E402
import llm  # noqa: E402
import mission  # noqa: E402
import proof  # noqa: E402
import transcript  # noqa: E402


class TestLLMRouter(unittest.TestCase):
    def test_github_token_never_hijacks(self):
        with mock.patch.dict(
            os.environ,
            {"GITHUB_TOKEN": "ghp_should_not_be_used"},
            clear=True,
        ):
            self.assertEqual(llm.available_providers(), [])
            self.assertFalse(llm.available())

    def test_provider_priority_gemini_then_groq(self):
        with mock.patch.dict(
            os.environ,
            {
                "GEMINI_API_KEY": "gem-test",
                "GROQ_API_KEY": "groq-test",
                "OPENROUTER_API_KEY": "or-test",
            },
            clear=True,
        ):
            self.assertEqual(
                llm.available_providers(),
                ["gemini", "groq", "openrouter"],
            )

    def test_parse_json_reply_strips_fences(self):
        raw = '<think>checking {braces} inside thought</think>\n```json\n{"verdict": "SUPPORT", "reason": "ok"}\n```'
        parsed, err = llm.parse_json_reply(raw)
        self.assertIsNone(err)
        self.assertEqual(parsed["verdict"], "SUPPORT")

    def test_complete_and_chat_json_routing(self):
        llm._DEAD_MODELS.clear()
        llm._GOOD_MODEL.clear()
        calls = []

        def fake_post(prov, model, _msgs, **_kw):
            calls.append((prov["name"], model))
            if model == "gemini-3.5-flash-lite":
                return '{"verdict": "SUPPORT", "reason": "ok"}', {}, None
            return None, None, "HTTP 404: missing"

        with mock.patch.dict(os.environ, {"GEMINI_API_KEY": "g-test"}, clear=True):
            with mock.patch.object(llm, "_post_chat", side_effect=fake_post):
                ans = llm.chat_json("check")
        self.assertEqual(ans["verdict"], "SUPPORT")
        self.assertEqual(calls, [("gemini", "gemini-3.5-flash-lite")])
        self.assertEqual(llm._GOOD_MODEL.get("gemini"), "gemini-3.5-flash-lite")


class TestIngest(unittest.TestCase):
    def test_format_matched_baselines_and_epochs(self):
        self.assertEqual(ingest.format_bucket(45), "short")
        self.assertEqual(ingest.format_bucket(180), "short")
        self.assertEqual(ingest.format_bucket(181), "long")
        self.assertEqual(ingest.view_epoch("2025-02-01T00:00:00Z", 45), "pre_2025_03_shorts_engaged")
        self.assertEqual(ingest.view_epoch("2025-05-01T00:00:00Z", 45), "post_2025_03_shorts_start")
        self.assertEqual(ingest.view_epoch("2026-09-01T00:00:00Z", 600), "post_2026_08_long_start")

        vids = [
            {
                "video_id": "s1",
                "channel_id": "ch1",
                "format_bucket": "short",
                "views": 100000,
                "duration_s": 40,
            },
            {
                "video_id": "l1",
                "channel_id": "ch1",
                "format_bucket": "long",
                "views": 10000,
                "duration_s": 600,
            },
        ]
        ch_stats = {
            "ch1": {
                "subs": 12000,
                "median_views": 5000,
                "median_views_short": 50000,
                "median_views_long": 5000,
            }
        }
        enriched = ingest.score_outliers(vids, ch_stats, "2026-12-01T00:00:00Z")
        by_id = {v["video_id"]: v for v in enriched}
        self.assertEqual(by_id["s1"]["outlier"], 2.0)
        self.assertEqual(by_id["s1"]["outlier_overall"], 20.0)
        self.assertEqual(by_id["s1"]["baseline_scope"], "format_matched_short")
        self.assertEqual(by_id["l1"]["outlier"], 2.0)
        self.assertEqual(by_id["l1"]["baseline_scope"], "format_matched_long")

    def test_manifest_deduplication(self):
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as tf:
            json.dump(
                {
                    "queries": [
                        {"tier": "our_niche", "query": "ice age wolf"},
                        {"tier": "our_niche", "query": "ice age wolf"},
                        {"tier": "adjacent", "query": "deep sea fossil"},
                    ]
                },
                tf,
            )
            path = tf.name
        try:
            args = types.SimpleNamespace(manifest=path, keywords="", langs="en,es")
            specs = ingest.load_query_specs(args)
            self.assertEqual(len(specs), 4)  # 2 unique queries x 2 languages
            self.assertEqual(specs[0]["tier"], "our_niche")
        finally:
            os.remove(path)


class TestTranscriptAndFetch(unittest.TestCase):
    def test_json3_tstartms_decoding(self):
        payload = {
            "events": [
                {"tStartMs": 1250, "segs": [{"utf8": "You are &amp; looking"}]},
                {"tStartMs": 5500, "segs": [{"utf8": "at 57,000 years"}]},
            ]
        }
        lines = transcript.parse_json3_events(payload)
        self.assertEqual(lines[0], {"t": 1.25, "text": "You are & looking"})
        self.assertEqual(lines[1], {"t": 5.5, "text": "at 57,000 years"})

    def test_bridge_url_both_key_modes(self):
        u1 = transcript.build_bridge_request_url(
            "abc123",
            "https://script.google.com/macros/s/XYZ/exec",
            "sec99",
            lang="hi",
        )
        self.assertIn("key=sec99", u1)
        self.assertIn("lang=hi", u1)
        u2 = transcript.build_bridge_request_url(
            "abc123",
            "https://x.supabase.co/functions/v1/sovereign-bridge?key=already",
            "sec99",
        )
        self.assertEqual(u2.count("key="), 1)

    def test_heatmap_peaks(self):
        hm = [
            {"start_time": 0, "end_time": 10, "value": 0.2},
            {"start_time": 30, "end_time": 40, "value": 0.98},
            {"start_time": 80, "end_time": 90, "value": 0.71},
        ]
        peaks = fetch.extract_heatmap_peaks(hm, top_n=2)
        self.assertEqual(len(peaks), 2)
        self.assertEqual(peaks[0]["start_s"], 30.0)


class TestProof(unittest.TestCase):
    def test_openalex_inverted_index(self):
        inv = {"Permafrost": [0], "preserved": [1], "salmon": [2, 4], "and": [3], "tissue.": [5]}
        self.assertEqual(
            proof.reconstruct_openalex_abstract(inv),
            "Permafrost preserved salmon and salmon tissue.",
        )

    def test_offline_fixtures_verdicts(self):
        claims_path = os.path.join(SOV_DIR, "data", "claims-wolf-demo.json")
        cache_dir = os.path.join(SOV_DIR, "data", "proof-fixtures")
        with open(claims_path, encoding="utf-8") as fh:
            claims = json.load(fh)
        res = {c["id"]: proof.check_claim(c, cache_dir, offline=True, use_nli=False) for c in claims}
        self.assertEqual(res["c1"]["verdict"], "supported")
        self.assertEqual(res["c1"]["reason"], "metadata_only_no_abstract")
        self.assertEqual(res["c3"]["verdict"], "retracted")
        self.assertEqual(res["c4"]["verdict"], "not_found")
        self.assertEqual(res["c5"]["verdict"], "unknown")
        self.assertEqual(res["c6"]["verdict"], "contradicted")

    def test_nli_contradiction_catches_misrepresented_claim(self):
        fake_llm = lambda *_a, **_kw: {
            "verdict": "CONTRADICT",
            "quote": "wolf pup ate salmon",
            "reason": "Paper shows aquatic diet, not desert cactus.",
        }
        work = {
            "title": "A mummified Pleistocene gray wolf pup",
            "publication_year": 2020,
            "doi": "https://doi.org/10.1016/j.cub.2020.11.011",
            "is_retracted": False,
            "abstract_inverted_index": {"The": [0], "wolf": [1], "pup": [2], "ate": [3], "salmon.": [4]},
        }
        with mock.patch("proof.openalex_by_doi", return_value=(work, {"from": "mock"})):
            with mock.patch("proof.crossref_retraction", return_value=({"retracted": False}, {"from": "mock"})):
                res = proof.check_claim(
                    {
                        "id": "cx",
                        "text": "The pup only ate desert cactus.",
                        "doi": "10.1016/j.cub.2020.11.011",
                        "year": 2020,
                    },
                    cache=tempfile.gettempdir(),
                    offline=False,
                    use_nli=True,
                    llm_fn=fake_llm,
                )
        self.assertEqual(res["verdict"], "contradicted")
        self.assertEqual(res["reason"], "nli_contradicted")


class TestMission(unittest.TestCase):
    def test_short_vs_long_gates_defined(self):
        self.assertIn("short", mission.SCRIPT_GATES)
        self.assertIn("long", mission.SCRIPT_GATES)
        self.assertEqual(mission.SCRIPT_GATES["short"]["words"], [70, 85])
        self.assertEqual(mission.SCRIPT_GATES["long"]["duration_s"], [120, 1200])

    def test_doctor_runs(self):
        buf = io.StringIO()
        with redirect_stdout(buf):
            rc = mission.main(["doctor"])
        self.assertEqual(rc, 0)
        self.assertIn("SOVEREIGN DOCTOR", buf.getvalue())

    def test_stage5_dynamic_brief_generation(self):
        tmp_mdir = tempfile.mkdtemp(prefix="sov-s5-")
        tmp_out = tempfile.mkdtemp(prefix="sov-out-")
        try:
            for fname, content in [
                ("s1-market.md", "# S1\n| outlier |\n| 12.0x |\n"),
                ("s2-evergreen.md", "# S2\n3 videos qualify.\n"),
                ("s3-directions.md", "# S3\nDirection X\n"),
            ]:
                p = os.path.join(tmp_mdir, fname)
                with open(p, "w", encoding="utf-8") as fh:
                    fh.write(content)
            draft_path = os.path.join(tmp_mdir, "script-draft.json")
            with open(draft_path, "w", encoding="utf-8") as fh:
                json.dump(
                    {
                        "id": "demo-topic",
                        "title": "Demo Title",
                        "duration_s": 30.0,
                        "lines": [{"t": 0.0, "text": "You are looking at 57,000 years."}],
                    },
                    fh,
                )
            audit_path = os.path.join(tmp_mdir, "s4-audit.json")
            with open(audit_path, "w", encoding="utf-8") as fh:
                json.dump(
                    {
                        "format": "short",
                        "pass": True,
                        "checks": {"duration 25-35s": True},
                        "teardown": {
                            "duration_s": 30.0,
                            "words": 75,
                            "wpm": 160.0,
                            "asl": 7.5,
                            "twist": {"at_ratio": 0.72},
                            "loop_overlap": 1.0,
                            "superlatives": 0,
                        },
                    },
                    fh,
                )
            with mock.patch.object(mission, "OUT_DIR", tmp_out):
                rc, blockers, arts = mission.stage5({"niche": "test-niche", "channel": "monarch-cam"}, tmp_mdir)
            self.assertEqual(rc, 0)
            self.assertEqual(blockers, [])
            self.assertTrue(os.path.exists(os.path.join(tmp_mdir, "plan.md")))
            briefs = [f for f in os.listdir(tmp_out) if f.endswith(".brief.json")]
            self.assertEqual(len(briefs), 1)
        finally:
            shutil.rmtree(tmp_mdir, ignore_errors=True)
            shutil.rmtree(tmp_out, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
