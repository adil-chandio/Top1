#!/usr/bin/env python3
"""
test_phase4.py — offline unit & integration tests for Phase 4:
  social (RSS/Atom parsing + cross-platform radar_summary + offline graceful handling),
  signals (autocomplete intent classification + comment question/request mining),
  eyes (frame visual cut detection, static holds, quarter motion curve),
  ears (WAV RMS/peak dBFS, dead-air detection, hook delta, onset cadence),
  activate (current_branch, local_report integrating curiosity + novelty).
"""

import json
import os
import sys
import tempfile
import unittest
import wave

import numpy as np
from PIL import Image

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
SOV_DIR = os.path.dirname(TESTS_DIR)
DATA_DIR = os.path.join(SOV_DIR, "data")
sys.path.insert(0, SOV_DIR)

import activate  # noqa: E402
import ears  # noqa: E402
import eyes  # noqa: E402
import signals  # noqa: E402
import social  # noqa: E402


class TestSocialPhase4(unittest.TestCase):
    def test_parse_rss_and_radar_summary(self):
        xml_doc = b"""<?xml version="1.0" encoding="UTF-8"?>
        <rss version="2.0"><channel><title>Science Feed</title>
          <item><title>57,000-Year-Old Wolf Found</title><link>https://example.org/1</link><pubDate>Mon, 01 Dec 2026</pubDate></item>
        </channel></rss>"""
        rows = social.parse_rss_xml(xml_doc, "permafrost wolf", "https://example.org/feed.xml")
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["source"], "rss")

        rows.append({
            "topic": "permafrost wolf",
            "source": "wikipedia",
            "url": "https://en.wikipedia.org/wiki/Permafrost",
            "title": "Permafrost",
            "engagement": {"views_30d": 120000, "velocity_x": 2.4},
        })
        rows.append({
            "topic": "permafrost wolf",
            "source": "bluesky",
            "url": "https://bsky.app/x",
            "title": "Amazing discovery",
            "engagement": {"likes": 450, "reposts": 80, "replies": 22},
        })
        sm = social.radar_summary(rows)
        self.assertEqual(sm["row_count"], 3)
        self.assertEqual(sm["wikipedia_30d_views"], 120000)
        self.assertEqual(sm["max_wikipedia_velocity_x"], 2.4)
        self.assertEqual(sm["social_engagement_sum"], 552)


class TestSignalsPhase4(unittest.TestCase):
    def test_suggest_intent_classification(self):
        buckets = signals.classify_suggest_intents([
            "how permafrost preserves dna",
            "permafrost wolf secret revealed",
            "roman concrete vs modern cement",
            "mammoth discovered 2026",
        ])
        self.assertIn("mechanism_how_why", buckets)
        self.assertIn("mystery_secret", buckets)
        self.assertIn("comparison_vs", buckets)
        self.assertIn("discovery_news", buckets)

    def test_mine_comments_extracts_questions_requests_and_timestamps(self):
        docs = [
            {
                "video_id": "demo123",
                "comments": [
                    {"text": "Why did her fur survive 57,000 years?", "likes": 412},
                    {"text": "Please make part 2 about the Beringia wolves!", "likes": 190},
                    {"text": "At 1:42 that x-ray cross section was wild", "likes": 85},
                    {"text": "First", "likes": 1},
                ],
            }
        ]
        mined = signals.mine_comments_data(docs)
        self.assertEqual(mined["comments_scanned"], 4)
        self.assertEqual(mined["question_count"], 1)
        self.assertEqual(mined["request_count"], 1)
        self.assertEqual(mined["cited_timestamps"][0]["timestamp"], "1:42")


class TestEyesAndEarsPhase4(unittest.TestCase):
    def test_eyes_detects_cuts_and_static_holds(self):
        with tempfile.TemporaryDirectory() as tmp:
            frames = []
            for i in range(12):
                p = os.path.join(tmp, f"f_{i:02d}.png")
                # Scene 0..5 dark, abrupt visual cut at frame 6 to bright scene
                val = 20 if i < 6 else 230
                arr = np.full((54, 96, 3), val, dtype=np.uint8)
                Image.fromarray(arr).save(p)
                frames.append(p)
            res = eyes.analyse_frames(frames, fps=2.0, cut_thresh=0.16)
            self.assertEqual(res["cut_count"], 1)
            self.assertEqual(res["first_cut_s"], 3.0)
            self.assertEqual(len(res["motion_quarters"]), 4)

    def test_ears_measures_loudness_hook_delta_and_silence(self):
        sr = 16000
        # 6 seconds total: 0-3s strong tone, 3-4.2s silence (>0.75s), 4.2-6s medium pulsed tone
        t1 = np.linspace(0, 3.0, sr * 3, endpoint=False)
        seg1 = 0.25 * np.sin(2 * np.pi * 220 * t1)
        seg_sil = np.zeros(int(sr * 1.2), dtype=np.float32)
        t3 = np.linspace(0, 1.8, int(sr * 1.8), endpoint=False)
        env = 0.5 * (1.0 + np.sin(2 * np.pi * 4.5 * t3))
        seg3 = 0.14 * env * np.sin(2 * np.pi * 330 * t3)
        samples = np.concatenate([seg1, seg_sil, seg3]).astype(np.float32)

        with tempfile.TemporaryDirectory() as tmp:
            wav_p = os.path.join(tmp, "test.wav")
            pcm = np.clip(samples * 32767.0, -32767, 32767).astype(np.int16)
            with wave.open(wav_p, "wb") as wf:
                wf.setnchannels(1)
                wf.setsampwidth(2)
                wf.setframerate(sr)
                wf.writeframes(pcm.tobytes())

            s_loaded, sr_loaded = ears._read_wav(wav_p)
            res = ears.analyse_audio(s_loaded, sr_loaded)
            self.assertEqual(res["silence_gaps"], 1)
            self.assertGreater(res["max_silence_s"], 0.9)
            self.assertGreater(res["hook_delta_db"], 1.0)
            self.assertGreater(res["onset_rate_per_s"], 0.5)


class TestActivatePhase4(unittest.TestCase):
    def test_activate_local_report_wires_curiosity_and_novelty(self):
        rep = activate.local_report(
            "extinct-life",
            "Why Roman Concrete Heals Its Own Cracks",
            "short",
        )
        self.assertEqual(rep["curiosity"]["verdict"], "OPTIMAL")
        self.assertIn("novelty", rep)
        self.assertIn(rep["novelty"]["verdict"], ("DISTINCT", "CLOSE", "CLONE"))
        self.assertGreater(rep["videos_in_data"], 10)

    def test_monarch_research_agent_prompt_and_skills_exist(self):
        skills_dir = os.path.join(SOV_DIR, "skills")
        for fname in (
            "README.md",
            "monarch-research-agent.md",
            "script-longform-7min.md",
            "live-proof-ledger.md",
            "demand-scan.md",
            "overnight-forensics.md",
            "memory-journal.md",
        ):
            self.assertTrue(os.path.exists(os.path.join(skills_dir, fname)), fname)
        prompt = activate.agent_prompt_text()
        self.assertIn("Monarch Research Agent", prompt)
        self.assertIn("sovereign-radar.yml", prompt)
        self.assertIn("supported=N/N", prompt)


if __name__ == "__main__":
    unittest.main()
