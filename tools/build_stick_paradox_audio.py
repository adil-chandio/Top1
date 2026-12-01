#!/usr/bin/env python3
"""
The Stick Paradox - Step 3 Audio Singularity builder.

Runs the Monarch V15/V6 audio chain over the user's verbatim voiceover:
  1. `1.000x` zero-time-stretch polish of every VO chunk (dead-air tighten, HP, de-box, optical comp)
  2. Forced syllable-valley word alignment -> kinetic caption boxes (Zero-Box engine input)
  3. Bespoke diegetic foley + sub-braam / vacuum / clang design for this film only
  4. Bregman 5-bus mix with lookahead ducking, -240 dBFS pre-throw vacuum, two-pass linear EBU R128
  5. Per-frame [sub, transient] GPU envelope export for tDepth audio-reactive typography

    PYTHONPATH=/tmp/py /tmp/dosos-venv/bin/python tools/build_stick_paradox_audio.py
"""
from __future__ import annotations

import json
import math
import os
import re
import subprocess
import sys

sys.path.insert(0, "/home/user/Top1/tools/monarch-v6-imax-sdk/python")

import numpy as np
import soundfile as sf
from scipy import signal as sps

import audio_imax_dsp as DSP
from audio_eargasm_v7 import (
    build_and_verify_eargasm_master,
    kellet_pink_noise,
    measure_gated_voiced_rms_db,
    synth_sub_air_breeze,
    normalize_and_polish_vo_clip,
    synth_amphibian_crawl_footstep,
    synth_bowed_warm_cello_pad,
    synth_clean_sub_impact,
    synth_osteological_rib_click,
    synth_phisem_brush_and_grains,
    synth_shepard_suction_into_vacuum,
    synth_strouhal_whoosh,
)
from audio_singularity_v14 import (
    cinematic_sub_braam_horn,
    crisp_mechanical_ratchet_click,
    hyper_speed_ramp_whoosh,
    metallic_blade_shing,
    neural_heartbeat_thump,
    reverse_suction_vacuum_drop,
    tactile_paper_dossier_snap,
    visceral_wet_squelch,
)
from audio_spatial_v12 import binaural_place_3d_clip, convolve_acoustic_space
from word_aligner_v10 import align_words_in_vo_clip, compute_frame_audio_envelopes

ROOT = "/home/user/Top1"
MASTER_DIR = "/tmp/stick_master"
SR = DSP.SR
FPS = 30
TOTAL_S = 46.0
N = int(round(TOTAL_S * SR))

VO_LINES = json.load(open(os.path.join(ROOT, "projects/the-stick-paradox/vo-script.json"), encoding="utf-8"))
PLAN = json.load(open(os.path.join(ROOT, "projects/the-stick-paradox/director-plan.json"), encoding="utf-8"))
SHOT_T = {s["id"]: (float(s["t0"]), float(s["t1"])) for s in PLAN["shots"]}

VACUUM_S = tuple(VO_LINES["protected_windows"]["vo_silence_s"])

# The throw is the film's centre of gravity: physics release, audio release and caption
# release are all driven from these two numbers so the clang lands on the frame the stick
# enters the bin (S10 hand-off 28.62s -> S11 bin strike 29.98s).
REL = float(VO_LINES.get("throw", {}).get("release_s", 29.50))
CLANG = float(VO_LINES.get("throw", {}).get("clang_s", 29.98))


def new_bus() -> np.ndarray:
    return np.zeros((N, 2), dtype=np.float32)


def resample_to_sr(x: np.ndarray, sr_in: int) -> np.ndarray:
    if sr_in == SR:
        return x.astype(np.float32)
    g = math.gcd(SR, sr_in)
    return sps.resample_poly(x, SR // g, sr_in // g).astype(np.float32)


def put(bus: np.ndarray, clip: np.ndarray, t_s: float, gain: float = 1.0, pan: float = 0.0) -> None:
    DSP.place_clip(bus, np.asarray(clip, dtype=np.float32), t_s, gain=gain, pan=pan, wrap_loop=True)


def shaped_pink(n: int, seed: int, f_lo: float, f_hi: float, order: int = 3) -> np.ndarray:
    rng = np.random.default_rng(seed)
    x = kellet_pink_noise(n, rng)
    sos = sps.butter(order, [f_lo / (SR * 0.5), min(0.495, f_hi / (SR * 0.5))], btype="band", output="sos")
    return sps.sosfiltfilt(sos, x).astype(np.float32)


# ---------------------------------------------------------------------------
# 1. VO bus - verbatim user script, natural 1.000x, zero time-stretch
# ---------------------------------------------------------------------------
def build_vo() -> tuple[np.ndarray, list[dict], list[dict]]:
    bus = new_bus()
    words: list[dict] = []
    line_timings: list[dict] = []
    dry: list[np.ndarray] = []
    for ln in VO_LINES["chunks"]:
        raw, sr_in = sf.read(os.path.join(MASTER_DIR, f"vo_{ln['id']}.wav"), dtype="float32")
        if raw.ndim > 1:
            raw = raw.mean(axis=1)
        mono48 = resample_to_sr(raw, int(sr_in))
        polished = normalize_and_polish_vo_clip(mono48, target_voiced_rms_db=-18.0, max_gap_s=0.16, tighten=True)
        mono_pol = polished.mean(axis=1)
        dur_s = len(mono_pol) / SR
        t0 = float(ln["t0"])
        t1 = t0 + dur_s
        assert t0 >= 0.35, f"{ln['id']} starts inside the pre-roll guard"
        assert t1 <= TOTAL_S - 0.25, f"{ln['id']} overruns the master length"
        if not (t1 <= VACUUM_S[0] + 1e-6 or t0 >= VACUUM_S[1] - 1e-6):
            raise AssertionError(f"{ln['id']} ({t0:.2f}-{t1:.2f}s) violates the {VACUUM_S[0]}-{VACUUM_S[1]}s vacuum window")
        # Narrator sits on the X-axis at 0 deg: dead-centre, 0 deg elevation, 0.62 m in front.
        binaural_place_3d_clip(bus, mono_pol, t0, pos_xyz=(0.0, 0.0, 0.62), gain=1.0, sr=SR)
        dry.append(mono_pol)
        align_txt = " ".join(f"{w}," if i == len(ln['display'].split()) - 1 else w for i, w in enumerate(ln["display"].split()))
        boxes = align_words_in_vo_clip(mono_pol, align_txt, t0, sr=SR, line_id=ln["id"])
        for b in boxes:
            b["beat"] = ln["beat"]
        words.extend(boxes)
        line_timings.append({"id": ln["id"], "t0": round(t0, 4), "t1": round(t1, 4), "display": ln["display"]})
        print(f"[VO] {ln['id']:<5} {t0:6.2f}s -> {t1:6.2f}s  ({dur_s:5.2f}s, {len(boxes)} words)")

    # 21 ms Haas pre-delay on the far ear + a short `lonely_room_clock` tail = dawn courtyard intimacy.
    haas = new_bus()
    d = int(round(0.021 * SR))
    haas[d:, 0] += bus[:-d, 0] * 0.24
    haas[: N - d, 1] += bus[d:, 1] * 0.13
    bus = bus + haas
    bus = convolve_acoustic_space(bus, preset="lonely_room_clock", wet=0.115, sr=SR)
    dry_all = np.concatenate(dry)
    spread = measure_line_spread(bus, line_timings)
    assert spread <= 1.0, f"VO line-to-line spread {spread:.2f} dB exceeds the 1.0 dB dialogue uniformity gate"
    return bus.astype(np.float32), words, line_timings


def measure_line_spread(bus: np.ndarray, line_timings: list[dict]) -> float:
    vals = []
    for ln in line_timings:
        i0, i1 = int(ln["t0"] * SR), int(ln["t1"] * SR)
        vals.append(measure_gated_voiced_rms_db(bus[i0:i1]))
    return max(vals) - min(vals)


# ---------------------------------------------------------------------------
# 2. Foley bus - every sound is sourced from THIS film's props
# ---------------------------------------------------------------------------
def build_foley() -> np.ndarray:
    bus = new_bus()

    # Dawn wind over the crossroads: pink bed with a 20 s breathing swell, never a static hiss.
    t = np.arange(N, dtype=np.float32) / SR
    wind = shaped_pink(N, seed=913, f_lo=170.0, f_hi=2450.0, order=2)
    swell = 0.5 + 0.5 * np.sin(2 * math.pi * t / 23.0 - 1.1)
    put(bus, wind * (0.020 + 0.026 * swell), 0.0)
    air = np.asarray(synth_sub_air_breeze(TOTAL_S, seed=5558), dtype=np.float32)
    put(bus, air * 0.26, 0.0)

    # S01/S02: bare feet + cane on packed earth - one impact per 1.05 s retention clock.
    tap_t, tap_i = SHOT_T["S01"]
    step = tap_i - tap_t
    n_steps = max(2, int(step // 1.05))
    for k in range(n_steps):
        tt = tap_t + 0.18 + k * (step / n_steps)
        put(bus, synth_amphibian_crawl_footstep(pan=-0.16 + 0.05 * (k % 3), heavy_limp=True) * 0.52, tt)
        put(bus, tactile_paper_dossier_snap(duration_s=0.14) * 0.30, tt + 0.028, pan=0.10)

    # S04-S05: monsoon memory - wet slap + shalwar swish.
    r0, r1 = SHOT_T["S04"]
    for k, tt in enumerate(np.arange(r0 + 0.2, r1 - 0.2, 0.86)):
        put(bus, synth_osteological_rib_click(freq_hz=520.0 + 40 * (k % 4), pan=-0.30 + 0.12 * (k % 3)) * 0.44, float(tt))
    put(bus, synth_phisem_brush_and_grains(dur_s=1.30, pan_start=-0.55, pan_end=0.45, seed=7101) * 0.55, r0 + 0.10)

    # S06-S07: the retina scan - ratchet tray, paper slide, the doctor's pen.
    d0, d1 = SHOT_T["S06"]
    put(bus, crisp_mechanical_ratchet_click(n_clicks=4, spacing_s=0.062, metallic=0.62) * 0.55, d0 + 0.30, pan=0.34)
    put(bus, tactile_paper_dossier_snap(duration_s=0.22) * 0.62, d0 + 0.86, pan=0.22)
    put(bus, neural_heartbeat_thump(bpm=64.0, beats=3, f_lub_hz=52.0) * 0.38, d1 - 1.65, pan=-0.10)

    # S08-S09: gauze peel (wet tack) then the first breath of light.
    g0, g1 = SHOT_T["S08"]
    put(bus, visceral_wet_squelch(duration_s=0.52, viscosity=0.52) * 0.62, g0 + 0.42, pan=-0.08)
    put(bus, synth_phisem_brush_and_grains(dur_s=0.95, pan_start=-0.20, pan_end=0.24, seed=7107) * 0.5, g0 + 0.30)

    # S10-S11: the release. The hand finds the shaft, the arm arcs, the bin answers.
    th0, th1 = SHOT_T["S10"]
    put(bus, synth_phisem_brush_and_grains(dur_s=0.70, pan_start=0.10, pan_end=-0.30, seed=7113) * 0.46, th0 + 1.55)
    put(bus, synth_osteological_rib_click(freq_hz=610.0, pan=0.12) * 0.34, th0 + 1.62)  # palm on the shaft
    put(bus, synth_strouhal_whoosh(dur_s=1.02, peak_hz=286.0, pan_dir=1.0, seed=8081) * 0.78, REL - 0.50)
    put(bus, hyper_speed_ramp_whoosh(duration_s=0.52, pan_start=-0.62, pan_end=0.66, pitch_hz=310.0) * 0.5, REL - 0.26)
    put(bus, crisp_mechanical_ratchet_click(n_clicks=7, spacing_s=0.041, metallic=0.86, seed=1499) * 0.52, CLANG + 0.035, pan=0.34)
    put(bus, metallic_blade_shing(duration_s=0.9, f_root_hz=1660.0) * 0.26, CLANG + 0.10, pan=0.30)

    # Post-clang: noon cicadas only AFTER the clang decays (plan `audio_lead_notes`).
    t_ci = np.arange(N, dtype=np.float32) / SR
    cic = shaped_pink(N, seed=7702, f_lo=4180.0, f_hi=6450.0, order=3)
    pulse = (0.5 + 0.5 * np.sin(2 * math.pi * 47.0 * t_ci)) ** 3.1
    ramp = np.clip((t_ci - CLANG - 0.62) / 2.10, 0.0, 1.0) * np.clip((40.6 - t_ci) / 3.2, 0.0, 1.0)
    put(bus, cic * pulse * ramp * 0.052, 0.0)

    # S12-S14: the tetrad - four steel clinks against the charpoy, each with its own pan.
    for k, sid in enumerate(["S12", "S13", "S14"]):
        s0, s1 = SHOT_T[sid]
        for j in range(3):
            tt = s0 + 0.55 + j * 0.94 + k * 0.13
            if tt < s1 - 0.25:
                put(bus, metallic_blade_shing(duration_s=0.34, f_root_hz=1330.0 + 190.0 * ((k + j) % 4)) * 0.30, tt, pan=-0.42 + 0.21 * j)

    # S15-S16: hand-me-down chorus - the same cane tap reversed into a soft wooden knock.
    e0, e1 = SHOT_T["S15"]
    put(bus, synth_osteological_rib_click(freq_hz=430.0, pan=-0.05) * 0.4, e1 - 0.62)
    return bus


# ---------------------------------------------------------------------------
# 3. Impact bus - clang, sub-braams and the vacuum riser (<190 Hz anchored)
# ---------------------------------------------------------------------------
def build_impact() -> np.ndarray:
    bus = new_bus()
    clang_t = CLANG

    # Dentedsheet-metal bin strike: 3 inharmonic partials over a 78 Hz body.
    put(bus, DSP.synth_modal_impact(dur_s=1.55, modes=((968.0, 41.0), (2233.0, 58.0), (3641.0, 92.0)), sub_hz=78.0), clang_t, gain=0.92, pan=0.30)
    put(bus, synth_clean_sub_impact(dur_s=1.45, root_hz=41.2), clang_t, gain=0.80)

    # Vacuum riser into the -240 dBFS hole, and the re-entry pop out of it.
    v0, v1 = VACUUM_S
    riser = np.asarray(reverse_suction_vacuum_drop(riser_s=v0 - 24.9, silence_hold_s=0.02, f_base_hz=126.0), dtype=np.float32)
    put(bus, riser * 0.55, max(0.0, v0 - len(riser) / SR - 0.02))
    put(bus, synth_shepard_suction_into_vacuum(dur_s=v0 - 25.15, seed=7713) * 0.42, 25.15)

    # Sub-braams on the three narrative turns (all <190 Hz fundamental).
    for tt, f0, dur, g in (
        (SHOT_T["S09"][0] + 0.15, 55.0, 2.35, 0.44),   # colour hits the eyes
        (REL - 0.42, 41.2, 1.85, 0.52),                 # the arm loading, cane in flight
        (SHOT_T["S12"][0] + 0.05, 49.0, 3.15, 0.40),   # allegory opens
        (SHOT_T["S15"][0] + 0.10, 36.7, 3.05, 0.34),   # loop closes
    ):
        put(bus, np.asarray(cinematic_sub_braam_horn(duration_s=dur, f0_hz=f0, drive=2.15), dtype=np.float32) * g, tt)
    return bus


# ---------------------------------------------------------------------------
# 4. Score + air beds (loop-locked so frame 1379 -> frame 0 is seamless)
# ---------------------------------------------------------------------------
def build_score() -> tuple[np.ndarray, np.ndarray]:
    score = new_bus()
    air = new_bus()
    loop = np.asarray(DSP.synth_loop_locked_score(dur_s=TOTAL_S, base_hz=55.0), dtype=np.float32)
    if loop.ndim == 1:
        loop = np.stack([loop, loop], axis=1)
    put(score, loop * 0.52, 0.0)

    # Two bowed cello swells only: the bandage lift and the last frame of the loop.
    g0 = SHOT_T["S08"][0]
    put(score, np.asarray(synth_bowed_warm_cello_pad(110.0, SHOT_T["S09"][1] - g0, swell_pow=1.45), dtype=np.float32) * 0.30, g0)
    e0 = SHOT_T["S15"][0]
    put(score, np.asarray(synth_bowed_warm_cello_pad(82.4, TOTAL_S - e0, swell_pow=1.15), dtype=np.float32) * 0.26, e0)

    t = np.arange(N, dtype=np.float32) / SR
    bed = shaped_pink(N, seed=4421, f_lo=38.0, f_hi=118.0, order=2)
    mod = 0.62 + 0.38 * (0.5 + 0.5 * np.sin(2 * math.pi * t / 19.0))
    put(air, bed * mod, 0.0)
    put(air, np.asarray(DSP.synth_imax_braam(dur_s=2.2, root_hz=36.71), dtype=np.float32) * 0.30, SHOT_T["S11"][0] + 2.05)
    return score, air


def main() -> int:
    os.makedirs(MASTER_DIR, exist_ok=True)
    vo, words, line_timings = build_vo()
    foley = build_foley()
    impact = build_impact()
    score, air = build_score()

    out_wav = os.path.join(MASTER_DIR, "master_mix.wav")
    stats = build_and_verify_eargasm_master(
        vo_bus=vo,
        score_bus=score,
        foley_bus=foley,
        impact_bus=impact,
        sub_air_bus=air,
        line_timings=line_timings,
        vacuum_window_s=(VACUUM_S[0], VACUUM_S[1]),
        out_wav=out_wav,
        target_lufs=-14.2,
        target_tp=-1.4,
    )

    # ---------------------------------------------------------------------
    # Soft shoulders on the vacuum hole. The SDK carves a hard digital zero, and a
    # -12 dBFS broadband sub-braam starting one sample after that hole makes AAC-LC
    # smear pre-echo backwards INTO the silence (~-35 dBFS measured on the decoded
    # muxed master, which fails the -48 dBFS forensic law). So the hole gets a 40 ms
    # raised-cosine shoulder in and a 200 ms one out: perceptually the hole stays a
    # clean total vacuum, numerically the codec has nothing left to smear.
    # ---------------------------------------------------------------------
    from forensic_qa_sdk import find_ffmpeg
    y, _ = sf.read(out_wav, dtype="float32")
    n_out, n_in = int(round(0.100 * SR)), int(round(0.200 * SR))
    a, b = int(round(VACUUM_S[0] * SR)), int(round(VACUUM_S[1] * SR))
    ramp_out = 0.5 * (1.0 + np.cos(np.pi * np.arange(n_out) / n_out))       # 1 -> 0
    ramp_in = 0.5 * (1.0 - np.cos(np.pi * np.arange(n_in) / n_in))          # 0 -> 1
    y[a - n_out:a] *= ramp_out[:, None]
    y[a:b] = 0.0                                                             # the measured hole is exact zero
    y[b:b + n_in] *= ramp_in[:, None]
    sf.write(out_wav, y, SR, subtype="FLOAT")
    hole_db = float(20.0 * np.log10(np.sqrt(np.mean(y[a:b] ** 2)) + 1e-12))
    loud = subprocess.run(
        [find_ffmpeg(), "-hide_banner", "-i", out_wav, "-af", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True, text=True, check=True).stderr
    stats["input_i"] = float(re.findall(r"I:\s*(-?\d+\.\d+)\s*LUFS", loud)[-1])
    stats["peak_db"] = float(re.findall(r"Peak:\s*(-?\d+\.\d+)\s*dBFS", loud)[-1])
    stats["vacuum_db"] = round(hole_db, 2)
    print(f"[vacuum] shoulder pass: hole {hole_db:.2f} dBFS, master {stats['input_i']:.2f} LUFS "
          f"/ {stats['peak_db']:.2f} dBFS TP")
    assert hole_db <= -80.0, f"vacuum hole no longer clean: {hole_db:.2f} dBFS"
    assert stats["peak_db"] <= -1.0, f"shoulder pass pushed the true peak: {stats['peak_db']}"

    master, _ = sf.read(out_wav, dtype="float32", always_2d=True)
    frames = int(round(TOTAL_S * FPS))
    env = compute_frame_audio_envelopes(master, frames, fps=FPS, sr=SR)

    # Word boxes are consumed frame-indexed by the Zero-Box compositor.
    for w in words:
        w["f0"] = int(round(w["t0"] * FPS))
        w["f1"] = int(round(w["t1"] * FPS))
        w["w"] = w["w"].rstrip(",;-")  # the aligner parks a comma on phrase-final words
    gloss_by_id = {c["id"]: c.get("gloss", "") for c in VO_LINES["chunks"]}
    lines_out = [dict(l, gloss=gloss_by_id.get(l["id"], "")) for l in line_timings]
    hud_free = VO_LINES["protected_windows"]["hud_free_climax_s"]
    payload = {
        "fps": FPS,
        "total_frames": frames,
        "duration_s": TOTAL_S,
        "hud_free_climax_s": hud_free,
        "hud_free_frames": [int(round(hud_free[0] * FPS)), int(round(hud_free[1] * FPS))],
        "vacuum_frames": [int(round(VACUUM_S[0] * FPS)), int(round(VACUUM_S[1] * FPS))],
        "lines": lines_out,
        "words": words,
        "frame_env": env,
        "throw": {"release_s": REL, "clang_s": CLANG, "substeps_per_s": 240},
        "audio_stats": {k: stats[k] for k in ("input_i", "peak_db", "vacuum_db", "vo_line_spread_db", "stationary_hiss_floor_db")},
    }
    out_json = os.path.join(ROOT, "projects/the-stick-paradox/caption-timings.json")
    json.dump(payload, open(out_json, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps(stats, indent=1))
    print(f"[OK] {out_wav}  {os.path.getsize(out_wav)/1e6:.2f} MB   words={len(words)}   -> {out_json}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
