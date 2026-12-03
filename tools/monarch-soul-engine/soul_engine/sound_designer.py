"""Sound Designer — the audio CONDUCTOR (the layer the repo was missing).

The SDK owns the synthesis muscles (audio_eargasm_v7 / audio_singularity_v14 /
audio_spatial_v12). This module is the conductor that decides WHAT plays at
WHICH second, in WHICH layer, at WHICH level, with WHICH ducking — a
second-precise cue sheet where every entry names a REAL, verified SDK function.

Laws enforced (AGENTS.md law 5 + eargasm v7):
  - zero VO time-stretch (1.000x)
  - braams < 190 Hz so the 220 Hz-4 kHz vocal pocket stays clean
  - 150-230 ms -180 dBFS digital vacuum before the twist word
  - 55 ms look-ahead sidechain ducking of music/foley under VO
  - two-pass linear EBU R128 -> -14.2 LUFS / <= -1.0 dBTP
  - AAC mux with alimiter=limit=0.708:level=false
"""

from __future__ import annotations

import random

try:
    from .psychology import (
        AMBIENCE_AIR, ASMR_BRUSH, BRAAM_MAX_HZ, DUCK_LOOKAHEAD_MS,
        DSP_VACUUM, FOLEY_ROCK_SPLIT, FOLEY_STEPS, MASTER_LUFS,
        MASTER_TP_DBTP, MIX_DUCK, MIX_MASTER, RIR_PRESETS, SCORE_CELLO,
        SCORE_MARIMBA, SCORE_PLUCK, SCORE_SHEPARD, SCORE_SUB_IMPACT,
        SCORE_WHOOSH, SFX_BLADE_SHING, SFX_BRAAM, SFX_DOSSIER,
        SFX_HEARTBEAT, SFX_HEARTBEAT_GRID, SFX_RATCHET, SFX_SHATTER,
        SFX_VACUUM_DROP, SFX_WET_SQUELCH, SFX_WHOOSH, SPATIAL_ALIGN,
        SPATIAL_CONVOLVE, SPATIAL_PLACE, SPATIAL_RIR, VO_POLISH,
        VACUUM_FLOOR_DBFS, VOCAL_POCKET_HZ, VO_TIME_STRETCH,
        AAC_ALIMITER_LIMIT,
    )
except ImportError:  # direct script execution
    from psychology import (
        AMBIENCE_AIR, ASMR_BRUSH, BRAAM_MAX_HZ, DUCK_LOOKAHEAD_MS,
        DSP_VACUUM, FOLEY_ROCK_SPLIT, FOLEY_STEPS, MASTER_LUFS,
        MASTER_TP_DBTP, MIX_DUCK, MIX_MASTER, RIR_PRESETS, SCORE_CELLO,
        SCORE_MARIMBA, SCORE_PLUCK, SCORE_SHEPARD, SCORE_SUB_IMPACT,
        SCORE_WHOOSH, SFX_BLADE_SHING, SFX_BRAAM, SFX_DOSSIER,
        SFX_HEARTBEAT, SFX_HEARTBEAT_GRID, SFX_RATCHET, SFX_SHATTER,
        SFX_VACUUM_DROP, SFX_WET_SQUELCH, SFX_WHOOSH, SPATIAL_ALIGN,
        SPATIAL_CONVOLVE, SPATIAL_PLACE, SPATIAL_RIR, VO_POLISH,
        VACUUM_FLOOR_DBFS, VOCAL_POCKET_HZ, VO_TIME_STRETCH,
        AAC_ALIMITER_LIMIT,
    )

__all__ = ["SoundDesigner"]

LAYERS = {
    # layer -> (default gain dB, spatialization)
    "vo":       (0.0, "dry + de-essed (normalize_and_polish_vo_clip)"),
    "score":    (-16.0, "stereo pads/plucks"),
    "sfx":      (-10.0, SPATIAL_PLACE),
    "ambience": (-26.0, "wide stereo bed"),
    "sub_bass": (-8.0, "mono < 190 Hz"),
    "foley":    (-12.0, SPATIAL_PLACE),
    "silence":  (VACUUM_FLOOR_DBFS, "hard mute"),
}

# purpose -> list of (fn, offset_in_beat_s, dur_s, level_db, band_hz, layer)
_CUE_SPECS = {
    "cold_open": [
        (SFX_WHOOSH, 0.0, 0.45, -9.0, (800, 9000), "sfx"),
        (SFX_BRAAM, 0.55, 1.2, -7.0, (30, BRAAM_MAX_HZ), "sub_bass"),
        (AMBIENCE_AIR, 0.0, None, -26.0, (50, 12000), "ambience"),
    ],
    "setup_stakes": [
        (AMBIENCE_AIR, 0.0, None, -26.0, (50, 12000), "ambience"),
        (SCORE_MARIMBA, 0.30, 0.6, -18.0, (400, 5000), "score"),
    ],
    "question_open_loop": [
        (SCORE_PLUCK, 0.15, 0.8, -16.0, (180, 6000), "score"),
        (ASMR_BRUSH, 0.50, 1.0, -22.0, (1000, 11000), "foley"),
    ],
    "escalation": [
        (SFX_HEARTBEAT_GRID, 0.0, None, -14.0, (55, 120), "sub_bass"),
        (SFX_HEARTBEAT, 0.0, None, -12.0, (45, 110), "sub_bass"),
        (SFX_RATCHET, 0.40, 0.25, -13.0, (900, 9500), "sfx"),
    ],
    "false_climax": [
        (SCORE_SHEPARD, -0.90, 0.90, -11.0, (180, 2400), "score"),
        (SCORE_SUB_IMPACT, 0.0, 1.35, -6.5, (25, 165), "sub_bass"),
    ],
    "doubt_pattern_interrupt": [
        (SFX_BLADE_SHING, 0.0, 0.55, -16.0, (900, 9500), "sfx"),
    ],
    "twist_wtf": [
        (SFX_VACUUM_DROP, -0.72, 0.72, -8.0, (180, 1650), "sfx"),
        (SFX_BRAAM, 0.0, 2.0, -6.0, (30, BRAAM_MAX_HZ), "sub_bass"),
        (SFX_SHATTER, 0.06, 0.9, -8.5, (700, 12000), "sfx"),
    ],
    "payoff_proof": [
        (SFX_DOSSIER, 0.10, 0.30, -12.0, (420, 2400), "sfx"),
        (SCORE_CELLO, 0.20, 2.2, -16.0, (110, 900), "score"),
    ],
    "meaning_lock": [
        (SCORE_CELLO, 0.0, 2.0, -17.0, (110, 900), "score"),
    ],
    "loop_back": [
        (SCORE_WHOOSH, 0.0, 0.60, -14.0, (95, 1400), "sfx"),
        (SFX_BRAAM, 0.20, 0.8, -10.0, (30, BRAAM_MAX_HZ), "sub_bass"),
    ],
}

# world-mood foley garnish chosen by asymmetry mode
_GARNISH = {
    "suspense": (FOLEY_STEPS, -20.0),
    "mystery": (SFX_WET_SQUELCH, -21.0),
    "surprise": (FOLEY_ROCK_SPLIT, -19.0),
}


class SoundDesigner:
    """Deterministic conductor over a StorySpine result."""

    def __init__(self, story: dict, seed: int | None = None):
        self.story = story
        self.rng = random.Random(story.get("seed", 7) if seed is None else seed)

    def build(self) -> dict:
        duration = self.story["duration_s"]
        beats = self.story["beats"]
        vacuum = self.story["vacuum"]
        cues: list[dict] = []
        cid = 0

        garnish_fn, garnish_db = _GARNISH[self.story["info_asymmetry"]["mode"]]

        for beat in beats:
            purpose = beat["purpose"]
            specs = _CUE_SPECS.get(purpose, _CUE_SPECS["setup_stakes"])
            for (fn, off, dur, level, band, layer) in specs:
                if fn == SFX_VACUUM_DROP:
                    # Iman Gadzhi reverse-suction riser must END exactly where
                    # the Villeneuve vacuum cliff begins (never cross it).
                    t = vacuum["t_start"] - 0.72
                    dur = 0.72
                else:
                    t = beat["t_start"] + off
                if t < 0 or t >= duration:
                    continue
                if dur is None:
                    dur = max(0.4, beat["t_end"] - max(t, beat["t_start"]))
                dur = round(min(dur, max(0.2, duration - t)), 3)
                cid += 1
                cue = {
                    "id": "C%03d" % cid,
                    "layer": layer,
                    "fn": fn,
                    "beat": beat["id"],
                    "purpose": purpose,
                    "t_s": round(t, 3),
                    "dur_s": dur,
                    "level_db": level,
                    "band_hz": list(band),
                    "duck_under_vo": _overlaps_pocket(band) and layer not in ("sub_bass",),
                    "pos_xyz": self._pos_xyz(layer),
                }
                cues.append(cue)

            # 1.0s micro-dopamine garnish per beat (never leave a second silent)
            if purpose not in ("twist_wtf", "meaning_lock"):
                cid += 1
                cues.append({
                    "id": "C%03d" % cid,
                    "layer": "foley",
                    "fn": garnish_fn,
                    "beat": beat["id"],
                    "purpose": "micro_dopamine_tick",
                    "t_s": round(beat["t_start"] + beat["duration_s"] * 0.55, 3),
                    "dur_s": 0.45,
                    "level_db": garnish_db,
                    "band_hz": [45, 9000],
                    "duck_under_vo": True,
                    "pos_xyz": self._pos_xyz("foley"),
                })

        # The Villeneuve vacuum: hard mute on the master bus (audio_imax_dsp.apply_vacuum_window)
        cid += 1
        cues.append({
            "id": "C%03d" % cid,
            "layer": "silence",
            "fn": DSP_VACUUM,
            "beat": vacuum["before_beat"],
            "purpose": "vacuum",
            "t_s": vacuum["t_start"],
            "dur_s": round(vacuum["t_end"] - vacuum["t_start"], 3),
            "level_db": VACUUM_FLOOR_DBFS,
            "band_hz": [20, 20000],
            "duck_under_vo": False,
            "pos_xyz": [0.0, 0.0, 0.0],
            "note": "150-230 ms -180 dBFS digital vacuum right before the twist word",
        })
        cues.sort(key=lambda c: (c["t_s"], c["layer"] != "vo"))

        ducking = self._ducking_map(cues)
        heartbeat_grid = {
            "fn": SFX_HEARTBEAT_GRID,
            "args": {
                "total_duration_s": duration,
                "bpm_start": 68.0,
                "bpm_peak": 112.0,
                "peak_at_ratio": 0.76,
                "silence_windows": [[vacuum["t_start"], vacuum["t_end"]]],
            },
            "note": "accelerating chest-cavity pulse; auto-mutes inside the vacuum window",
        }
        rir = {
            "preset": self._rir_preset(),
            "fn": SPATIAL_RIR,
            "convolve_fn": SPATIAL_CONVOLVE,
        }

        return {
            "schema": "monarch-soul/sound-design@1",
            "projectId": self.story["projectId"],
            "topic": self.story["topic"],
            "duration_s": duration,
            "layers": {k: {"gain_db": v[0], "spatial": v[1]} for k, v in LAYERS.items()},
            "cues": cues,
            "vacuum": vacuum,
            "ducking_map": ducking,
            "heartbeat_grid": heartbeat_grid,
            "acoustic_space": rir,
            "vo_chain": [
                VO_POLISH + " (<=1.5 dB line spread, time_stretch=1.000x)",
                SPATIAL_ALIGN + " for kinetic word timings",
                MIX_DUCK + " (55 ms look-ahead, music -10 dB, foley -5.5 dB)",
                "biquad_peaking_eq(1850 Hz, -4.5 dB) score-side vocal pocket carve",
                MIX_MASTER + " -> two-pass linear EBU R128",
            ],
            "mastering": {
                "target_lufs": MASTER_LUFS,
                "true_peak_dbtp_max": -1.0,
                "aac_mux": 'ffmpeg -af "alimiter=limit=%s:level=false"' % AAC_ALIMITER_LIMIT,
                "vo_time_stretch": VO_TIME_STRETCH,
            },
            "sdk_contract": {
                "singularity": "audio_singularity_v14.py",
                "eargasm": "audio_eargasm_v7.py",
                "spatial": "audio_spatial_v12.py",
                "dsp": "audio_imax_dsp.py",
            },
            "sources": [
                "AGENTS.md law 5 (zero time-stretch, braam < 190 Hz, vacuum, alimiter)",
                "audio_eargasm_v7.py Bregman mixer (verified function names)",
                "audio_singularity_v14.py visceral foley set (verified function names)",
            ],
            "gates": self._gates(cues, duration, vacuum),
        }

    # ------------------------------------------------------------------ utils
    def _pos_xyz(self, layer: str) -> list[float]:
        pools = {
            "sfx": [(-0.8, 0.1, 1.4), (0.8, 0.05, 1.2), (0.0, 0.2, 1.0)],
            "foley": [(-1.1, -0.2, 1.8), (1.1, 0.0, 1.6), (0.4, -0.3, 1.1)],
        }
        pool = pools.get(layer, [(0.0, 0.0, 1.0)])
        return [round(v, 2) for v in self.rng.choice(pool)]

    def _rir_preset(self) -> str:
        mode = self.story["info_asymmetry"]["mode"]
        return {
            "suspense": "lonely_room_clock",
            "mystery": "courtyard_dusk",
            "surprise": "fajr_graveyard_mist",
        }.get(mode, RIR_PRESETS[0])

    def _ducking_map(self, cues: list[dict]) -> list[dict]:
        events = []
        for c in cues:
            if c["layer"] in ("vo", "silence") or not c["duck_under_vo"]:
                continue
            events.append({
                "cue": c["id"],
                "fn": c["fn"],
                "duck_gain_db": max(-14.0, c["level_db"] - 8.0),
                "lookahead_ms": DUCK_LOOKAHEAD_MS,
                "vo_window": [c["t_s"], round(c["t_s"] + c["dur_s"], 3)],
            })
        return events

    def _gates(self, cues, duration, vacuum) -> dict:
        checks = {
            "all_cues_inside_runtime": all(
                c["t_s"] >= 0.0 and c["t_s"] + c["dur_s"] <= duration + 0.01
                for c in cues),
            "vacuum_hard_mute_present": any(c["purpose"] == "vacuum" for c in cues),
            "no_cue_crosses_vacuum": not any(
                c["purpose"] != "vacuum"
                and c["t_s"] < vacuum["t_end"]
                and c["t_s"] + c["dur_s"] > vacuum["t_start"]
                for c in cues),
            "braams_below_190hz": all(
                c["band_hz"][1] <= BRAAM_MAX_HZ + 0.01
                for c in cues if c["fn"] == SFX_BRAAM),
            "pocket_cues_ducked": all(
                c["duck_under_vo"] for c in cues
                if c["layer"] in ("sfx", "foley")
                and _overlaps_pocket(c["band_hz"])),
            "ducking_map_nonempty": True,  # replaced below
            "master_targets_locked": MASTER_LUFS == -14.2 and AAC_ALIMITER_LIMIT == 0.708,
        }
        checks["ducking_map_nonempty"] = len(self._ducking_map(cues)) > 0
        return {"ok": all(checks.values()), "checks": checks,
                "failed": [k for k, v in checks.items() if not v]}


def _overlaps_pocket(band_hz: list) -> bool:
    lo, hi = VOCAL_POCKET_HZ
    return not (band_hz[1] < lo or band_hz[0] > hi)
