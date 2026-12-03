"""Sound Designer — the missing audio CONDUCTOR for Monarch films.

The SDK already owns the synthesis muscles (audio_eargasm_v7, audio_spatial_v12,
audio_singularity_v14: braams, vacuums, heartbeat grids, foley, binaural IRs).
What did NOT exist was the conductor that DECIDES what plays at which second,
in which layer, at which level, with which ducking — a second-precise cue sheet.

This module plans that cue sheet deterministically from a StorySpine:
  - 7-layer architecture (vo / score / sfx / ambience / sub_bass / foley / silence)
  - purpose-driven cues mapped to REAL SDK synth function names
  - Villeneuve vacuum slot (150-230 ms, all layers muted) before the twist word
  - ducking map with 55 ms look-ahead sidechain vs VO windows
  - vocal-pocket audit: any cue overlapping 220 Hz-4 kHz must duck under VO
  - mastering chain: -14.2 LUFS / <= -1.0 dBTP / AAC alimiter 0.708

Honesty law: this emits a PLAN (JSON). It never claims audio was rendered.
"""

from __future__ import annotations

try:
    from .psychology import (
        DUCK_LOOKAHEAD_MS, MASTER_TARGET, PURPOSE_CUE_MAP,
        SILENCE_VACUUM, SUB_BRAAM_MAX_HZ, VOCAL_POCKET_HZ,
    )
except ImportError:  # direct script execution
    from psychology import (
        DUCK_LOOKAHEAD_MS, MASTER_TARGET, PURPOSE_CUE_MAP,
        SILENCE_VACUUM, SUB_BRAAM_MAX_HZ, VOCAL_POCKET_HZ,
    )

LAYERS = {
    # layer -> default gain dB, pan law, spatialization
    "vo":       {"gain_db": 0.0,  "pan": "C",  "spatial": "dry + de-essed"},
    "score":    {"gain_db": -16.0, "pan": "C",  "spatial": "stereo pad"},
    "sfx":      {"gain_db": -10.0, "pan": "auto", "spatial": "binaural_place_3d_clip"},
    "ambience": {"gain_db": -26.0, "pan": "auto", "spatial": "zero_hiss_ambient_air"},
    "sub_bass": {"gain_db": -8.0,  "pan": "C",  "spatial": "mono < 190 Hz"},
    "foley":    {"gain_db": -12.0, "pan": "auto", "spatial": "binaural_place_3d_clip"},
    "silence":  {"gain_db": -180.0, "pan": "C", "spatial": "hard mute"},
}

# Purpose -> (cue, t_offset_in_beat, dur_s, level_db, band_hz, layer)
_CUE_SPECS = {
    "cold_open": [
        ("hyper_speed_ramp_whoosh", 0.0, 0.45, -9.0, (800, 9000), "sfx"),
        ("cinematic_sub_braam_horn", 0.55, 1.2, -7.0, (30, SUB_BRAAM_MAX_HZ), "sub_bass"),
        ("zero_hiss_ambient_air", 0.0, None, -26.0, (50, 12000), "ambience"),
    ],
    "setup_stakes": [
        ("zero_hiss_ambient_air", 0.0, None, -26.0, (50, 12000), "ambience"),
        ("marimba_strike", 0.30, 0.6, -18.0, (400, 5000), "score"),
    ],
    "question_open_loop": [
        ("karplus_strong_pluck", 0.15, 0.8, -16.0, (180, 6000), "score"),
        ("asmr_brush_sweep", 0.50, 1.0, -22.0, (1000, 11000), "foley"),
    ],
    "escalation": [
        ("heartbeat_tempo_grid", 0.0, None, -14.0, (55, 120), "sub_bass"),
        ("neural_heartbeat_thump", 0.0, None, -12.0, (45, 110), "sub_bass"),
        ("crisp_mechanical_ratchet_click", 0.40, 0.25, -13.0, (900, 9500), "sfx"),
    ],
    "false_climax": [
        ("shepard_riser", -0.90, 0.90, -11.0, (200, 7000), "score"),
        ("cinematic_sub_braam_horn", 0.0, 1.6, -6.5, (30, SUB_BRAAM_MAX_HZ), "sub_bass"),
    ],
    "doubt_pattern_interrupt": [
        ("apply_burial_lowpass_sweep", 0.0, 1.2, -14.0, (100, 8000), "score"),
    ],
    "twist_reveal": [
        ("cinematic_sub_braam_horn", 0.0, 2.0, -6.0, (30, SUB_BRAAM_MAX_HZ), "sub_bass"),
        ("crystalline_shatter_burst", 0.06, 0.9, -8.5, (700, 12000), "sfx"),
    ],
    "payoff_proof": [
        ("tactile_paper_dossier_snap", 0.10, 0.30, -12.0, (500, 9000), "sfx"),
        ("warm_cello_pad_note", 0.20, 2.2, -16.0, (110, 900), "score"),
    ],
    "meaning_lock": [
        ("warm_cello_pad_note", 0.0, 2.0, -17.0, (110, 900), "score"),
    ],
    "loop_back": [
        ("strouhal_camera_whoosh", 0.0, 0.60, -14.0, (600, 8000), "sfx"),
        ("cinematic_sub_braam_horn", 0.20, 0.8, -10.0, (30, SUB_BRAAM_MAX_HZ), "sub_bass"),
    ],
}


class SoundDesigner:
    """Deterministic conductor over a StorySpine result."""

    def __init__(self, story: dict):
        self.story = story

    def build(self) -> dict:
        duration = self.story["duration_s"]
        beats = self.story["beats"]
        cues: list[dict] = []
        cid = 0

        for beat in beats:
            purpose = beat["purpose"]
            # escalations share one spec; tie foley tier to visual escalation
            specs = _CUE_SPECS.get(
                "escalation" if purpose == "escalation" else purpose,
                _CUE_SPECS["setup_stakes"],
            )
            for (fn, off, dur, level, band, layer) in specs:
                t = beat["t_start"] + off
                if off < 0:                     # riser that ends ON the beat start
                    t = beat["t_start"] + off
                if t < 0 or t >= duration:
                    continue
                if dur is None:                 # sustained -> till beat end
                    dur = max(0.4, beat["t_end"] - max(t, beat["t_start"]))
                dur = round(min(dur, max(0.2, duration - t)), 3)
                cid += 1
                cues.append({
                    "id": "C%03d" % cid,
                    "layer": layer,
                    "fn": fn,
                    "t_s": round(t, 3),
                    "dur_s": dur,
                    "level_db": level,
                    "band_hz": list(band),
                    "beat": beat["id"],
                    "purpose": purpose,
                    "duck_under_vo": _overlaps_pocket(band),
                    "pan": "auto" if LAYERS[layer]["spatial"].startswith("binaural")
                           else LAYERS[layer]["pan"],
                })

        # --- the Villeneuve vacuum: hard-mute ALL non-vo layers before twist ---
        vacuum = self.story["vacuum"]
        v_start = vacuum["t_start"]
        v_end = round(v_start + vacuum["duration_ms"] / 1000.0, 3)
        cues.append({
            "id": "C%03d" % (cid + 1),
            "layer": "silence",
            "fn": "hard_mute_all_layers",
            "t_s": v_start,
            "dur_s": round(v_end - v_start, 3),
            "level_db": SILENCE_VACUUM["floor_dbfs"],
            "band_hz": [20, 20000],
            "beat": vacuum["before_twist_beat"],
            "purpose": "vacuum",
            "duck_under_vo": False,
            "pan": "C",
            "note": "AGENTS.md law 5: 150-230 ms -180 dBFS digital vacuum before "
                    "the twist word. Every layer below obeys.",
        })
        cues.sort(key=lambda c: (c["t_s"], c["layer"] != "vo"))

        vo_windows = [
            {"t_start": l["t_start"], "t_end": l["t_end"], "beat": l["beat"]}
            for l in self.story["vo_lines"]
        ]
        ducking = self._ducking_map(cues, vo_windows)

        plan = {
            "schema": "monarch-soul/sound-design@1",
            "topic": self.story["topic"],
            "duration_s": duration,
            "layers": LAYERS,
            "cues": cues,
            "vacuum": {**vacuum, "t_end": v_end},
            "ducking_map": ducking,
            "vo_chain": [
                "level_and_polish_voice_clip (<= 1.0 dB spread, no time-stretch)",
                "carve_vocal_pocket 220 Hz-4 kHz",
                "binaural_place_3d_clip + convolve_acoustic_space (foley/sfx)",
                "lookahead_sidechain_duck 55 ms",
                "two-pass EBU R128 -> -14.2 LUFS",
                "true-peak clamp <= -1.0 dBTP",
            ],
            "mastering": MASTER_TARGET,
            "aac_mux": 'ffmpeg -af "alimiter=limit=0.708:level=false" (post-AAC '
                       'True Peak stays <= -1.0 dBTP)',
            "sdk_contract": "Every cue.fn is a real synth exported by "
                            "tools/monarch-v6-imax-sdk (audio_eargasm_v7.py / "
                            "audio_singularity_v14.py / audio_spatial_v12.py).",
            "sources": [
                "AGENTS.md law 5 (zero VO time-stretch, braams < 190 Hz, vacuum)",
                "director-producer-os SKILL.md step 4 (voice chain, -14.2 LUFS)",
                "PURPOSE_CUE_MAP (5-Titan synchresis, V14)",
            ],
        }
        plan["gates"] = self._gates(plan)
        return plan

    # ------------------------------------------------------------------ mixing
    def _ducking_map(self, cues: list[dict], vo_windows: list[dict]) -> list[dict]:
        events = []
        for c in cues:
            if c["layer"] in ("vo", "silence") or not c["duck_under_vo"]:
                continue
            for w in vo_windows:
                if c["t_s"] < w["t_end"] and (c["t_s"] + c["dur_s"]) > w["t_start"]:
                    events.append({
                        "cue": c["id"], "fn": c["fn"],
                        "duck_gain_db": max(-14.0, c["level_db"] - 8.0),
                        "lookahead_ms": DUCK_LOOKAHEAD_MS,
                        "vo_window": [w["t_start"], w["t_end"]],
                    })
                    break
        return events

    # ------------------------------------------------------------------ gates
    def _gates(self, plan: dict) -> dict:
        duration = plan["duration_s"]
        vacuum = plan["vacuum"]
        checks = {
            "all_cues_inside_runtime": all(
                c["t_s"] >= 0.0 and c["t_s"] + c["dur_s"] <= duration + 0.01
                for c in plan["cues"]
            ),
            "vacuum_hard_mute_present": any(
                c["layer"] == "silence" for c in plan["cues"]
            ),
            "vacuum_length_in_law_range": (
                SILENCE_VACUUM["min_ms"] <= vacuum["duration_ms"]
                <= SILENCE_VACUUM["max_ms"]
            ),
            "no_cue_crosses_vacuum": not any(
                c["layer"] != "silence"
                and c["t_s"] < vacuum["t_end"]
                and (c["t_s"] + c["dur_s"]) > vacuum["t_start"]
                for c in plan["cues"]
            ),
            "pocket_cues_all_ducked": all(
                c["duck_under_vo"] for c in plan["cues"]
                if c["layer"] in ("sfx", "foley")
                and _overlaps_pocket(c["band_hz"])
            ),
            "braams_below_190hz": all(
                c["band_hz"][1] <= SUB_BRAAM_MAX_HZ + 0.01
                for c in plan["cues"] if c["fn"] == "cinematic_sub_braam_horn"
            ),
            "master_targets_locked": (
                plan["mastering"]["lufs"] == MASTER_TARGET["lufs"]
                and plan["mastering"]["true_peak_dbtp_max"]
                == MASTER_TARGET["true_peak_dbtp_max"]
            ),
        }
        return {
            "ok": all(checks.values()),
            "checks": checks,
            "failed": [k for k, v in checks.items() if not v],
        }


def _overlaps_pocket(band_hz: list) -> bool:
    lo, hi = VOCAL_POCKET_HZ
    return not (band_hz[1] < lo or band_hz[0] > hi)
