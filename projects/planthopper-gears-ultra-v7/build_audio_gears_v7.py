#!/usr/bin/env python3
"""MONARCH ULTRA — PLANTHOPPER GEARS Gate-2 "Eargasm" master audio build.
V7.0 Tabahi Ultra Edition. 99.000s @ 48kHz/24-bit master WAV from the locked voice-01 VO
(`planthopper-gears/audio/vo.wav`, 44.1k/mono, 98.18s) + bespoke synthetic beds:
  - obsidian sub-air breeze (-12 dB ducked under VO)
  - A1 cello drone + E2 pad swells (score)
  - kalimba insight motif, 1957/2013 payoff pings
  - shepard suction into the 42.60..43.45s pre-twist vacuum (-240 dBFS carve)
  - chion foley synchresis: mesh ticks, launch snap, exuvia crack, 4 dropped teeth plinks,
    projector ticks, strouhal whooshes, final loop whoosh
"""
import json, math, os, sys
sys.path.insert(0, "/tmp/py")
sys.path.insert(0, "/home/user/Top1/tools/monarch-v6-imax-sdk/python")
import numpy as np
from scipy import signal
import soundfile as sf

from audio_imax_dsp import (
    SR, FPS, fade_io, place_clip, load_wav_48k_stereo,
    apply_vacuum_window, master_ebu_r128_linear,
)
from audio_eargasm_v7 import (
    biquad_peaking_eq, biquad_high_shelf, kellet_pink_noise,
    normalize_and_polish_vo_clip,
    synth_sub_air_breeze, synth_karplus_strong_pluck, synth_marimba_bar,
    synth_bowed_warm_cello_pad, synth_phisem_brush_and_grains,
    synth_geological_rock_split, synth_strouhal_whoosh,
    synth_shepard_suction_into_vacuum, synth_clean_sub_impact,
    synth_osteological_rib_click, compute_smooth_sidechain_duck_db,
)

DURATION_S = 99.000
TOTAL_FRAMES = int(round(DURATION_S * FPS))  # 2970
N = int(round(DURATION_S * SR))
VAC_T0, VAC_T1 = 42.60, 43.45

OUT_DIR = "/tmp/gears_ultra_v7"
EXPORT_DIR = "/home/user/Top1/exports/planthopper-gears-ultra-v7"
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(EXPORT_DIR, exist_ok=True)
MASTER_WAV = os.path.join(OUT_DIR, "master_mix_gears_ultra_v7.wav")

def fresh_bus(): return np.zeros((N, 2), dtype=np.float32)

# ---------------------------------------------------------------- VO bus (voice-01, dry, untouched 1.000x)
vo_raw, sr_in = sf.read("/home/user/Top1/planthopper-gears/audio/vo.wav", dtype="float32")
if vo_raw.ndim > 1: vo_raw = vo_raw.mean(axis=1)
vo_48k = signal.resample_poly(vo_raw, 48000, sr_in).astype(np.float32)
# lock to film length; pad tail with silence
if len(vo_48k) < N: vo_48k = np.concatenate([vo_48k, np.zeros(N - len(vo_48k), dtype=np.float32)])
vo_48k = vo_48k[:N]
# gently high-shelf de-ess & mouth de-rumble, then target -18 dBFS gated-ish RMS
vo_48k = biquad_high_shelf(vo_48k, 9200.0, -1.6, slope=0.8)
vo_48k = biquad_peaking_eq(vo_48k, 140.0, -2.0, q=0.9)
monorms = np.sqrt(np.mean(vo_48k ** 2) + 1e-12)
vo_48k *= np.float32(10 ** (-18.0 / 20.0) / monorms)
vo_bus = np.stack([vo_48k, vo_48k], axis=1).astype(np.float32)

# ---------------------------------------------------------------- Sub-air bus (full-film obsidian silence-room bed)
sub_air = fresh_bus()
place_clip(sub_air, synth_sub_air_breeze(DURATION_S, seed=5558), 0.0, gain=0.85, pan=0.0)
place_clip(sub_air, synth_sub_air_breeze(40.0, seed=9091), 52.5, gain=0.45, pan=-0.12)

# ---------------------------------------------------------------- Score bus (A1 cello drone core + intentional motifs)
score = fresh_bus()
place_clip(score, synth_bowed_warm_cello_pad(55.00, 30.0, swell_pow=1.5), 0.0,  gain=0.50, pan=0.0)   # A1 act 1
place_clip(score, synth_bowed_warm_cello_pad(82.41, 26.0, swell_pow=1.6), 13.9, gain=0.34, pan=0.06)  # E2 mechanism
place_clip(score, synth_bowed_warm_cello_pad(55.00, 22.0, swell_pow=1.8), 52.6, gain=0.42, pan=-0.05) # A1 insight
place_clip(score, synth_bowed_warm_cello_pad(36.71, 13.5, swell_pow=2.0), 85.7, gain=0.55, pan=0.0)   # D1 loop resolve
# kalimba motif through the hypothesis/insight section (A4 C5 E5 A5 — enough "designed" to feel scored)
for t, f, p in [(55.0, 440.0, -0.28), (58.6, 523.25, 0.22), (62.1, 659.25, -0.18), (65.6, 523.25, 0.28), (69.1, 880.0, 0.0)]:
    place_clip(score, synth_marimba_bar(f, dur_s=0.9, pan=p), t, gain=0.34, pan=p)
# payoff: two "projector" pings — 1957, then 2013 resolve an octave up
place_clip(score, synth_marimba_bar(783.99, dur_s=1.3, pan=-0.2), 76.55, gain=0.30, pan=-0.2)  # G5
place_clip(score, synth_marimba_bar(1567.98, dur_s=1.6, pan=0.12), 83.30, gain=0.34, pan=0.12) # G6 2013 resolve

# ---------------------------------------------------------------- Foley bus (synchresis, frame-locked)
foley = fresh_bus()
# S01 hook glint ticks
place_clip(foley, synth_osteological_rib_click(1350.0, pan=-0.3, seed=61), 1.16, gain=0.16, pan=-0.3)
place_clip(foley, synth_osteological_rib_click(1980.0, pan=0.32, seed=62), 3.32, gain=0.14, pan=0.32)
# S02 leaf flutter
place_clip(foley, synth_phisem_brush_and_grains(0.52, pan_start=-0.3, pan_end=0.3, seed=71), 5.35, gain=0.20, pan=0.0)
place_clip(foley, synth_phisem_brush_and_grains(0.38, pan_start=0.28, pan_end=-0.28, seed=73), 10.85, gain=0.14, pan=0.0)
# S03 mechanism: mesh glint + 30-microsecond zipper sync clack (9 teeth, accelerating)
place_clip(foley, synth_osteological_rib_click(1760.0, pan=-0.18, seed=81), 22.10, gain=0.26, pan=-0.18)
place_clip(foley, synth_osteological_rib_click(1760.0, pan=0.22, seed=82), 22.135, gain=0.26, pan=0.22)
for i in range(9):
    t_i = 22.30 + i * 0.055 * (1.0 - i * 0.035)
    place_clip(foley, synth_osteological_rib_click(1240.0 + i * 210.0, pan=(-0.25 if i % 2 == 0 else 0.25), seed=90 + i), t_i, gain=0.12 + 0.012 * i, pan=(-0.25 if i % 2 == 0 else 0.25))
# S04 proof room: sensor pin press, tendon pull, DEAD-SNAP both legs fire
place_clip(foley, synth_osteological_rib_click(980.0, pan=0.0, seed=101), 30.42, gain=0.30, pan=0.0)
place_clip(foley, synth_geological_rock_split(0.42, seed=303), 33.38, gain=0.55, pan=0.0)
place_clip(foley, synth_strouhal_whoosh(0.58, peak_hz=340.0, pan_dir=1.0, seed=808), 37.85, gain=0.42, pan=1.0)
# S05 twist: the final moult splits; 4 gear teeth thunk onto the bench (descending marimba plinks)
place_clip(foley, synth_geological_rock_split(1.6, seed=404), 44.72, gain=0.62, pan=0.0)
for t, f, p in [(45.55, 1567.98, -0.34), (46.10, 1318.51, 0.28), (46.75, 1046.50, -0.16), (47.35, 783.99, 0.30)]:
    place_clip(foley, synth_marimba_bar(f, dur_s=0.5, pan=p), t, gain=0.34, pan=p)
# S06 insight: frictions engage — low whoosh, then the 700g braam lands on "5.5 m/s"
place_clip(foley, synth_strouhal_whoosh(0.66, peak_hz=240.0, pan_dir=-1.0, seed=818), 65.42, gain=0.36, pan=-1.0)
# S07 payoff: projector reel ticks at the 1957 / 2013 stamps
for t in (71.78, 79.85):
    for k in range(8):
        place_clip(foley, synth_osteological_rib_click(2400.0, pan=0.0, seed=200 + k), t + k * 0.078, gain=0.075, pan=0.0)
place_clip(foley, synth_phisem_brush_and_grains(0.35, pan_start=0.2, pan_end=-0.2, seed=117), 77.95, gain=0.12, pan=0.0)  # film grain of 1957 footage
# S08 loop: soft flutter in, last breath out, servo-seam click on the loop frame
place_clip(foley, synth_phisem_brush_and_grains(0.40, pan_start=-0.25, pan_end=0.25, seed=141), 87.90, gain=0.12, pan=0.0)
place_clip(foley, synth_strouhal_whoosh(0.52, peak_hz=430.0, pan_dir=1.0, seed=909), 95.55, gain=0.34, pan=1.0)
place_clip(foley, synth_osteological_rib_click(2200.0, pan=0.0, seed=151), 97.55, gain=0.22, pan=0.0)

# ---------------------------------------------------------------- Impact bus (sub slam anchors)
impact = fresh_bus()
place_clip(impact, synth_clean_sub_impact(1.15, root_hz=43.65), 0.02, gain=0.42, pan=0.0)   # hook jolt
place_clip(impact, synth_clean_sub_impact(1.30, root_hz=41.20), 33.40, gain=0.85, pan=0.0)  # BOTH FIRED
place_clip(impact, synth_clean_sub_impact(1.45, root_hz=48.99), 43.60, gain=0.72, pan=0.0)  # vacuum release / GONE
place_clip(impact, synth_clean_sub_impact(1.15, root_hz=55.00), 52.66, gain=0.55, pan=0.0)  # insight open
place_clip(impact, synth_clean_sub_impact(1.05, root_hz=65.41), 65.45, gain=0.50, pan=0.0)  # friction reveal
place_clip(impact, synth_clean_sub_impact(1.20, root_hz=36.71), 71.70, gain=0.55, pan=0.0)  # payoff open
place_clip(impact, synth_clean_sub_impact(1.30, root_hz=36.71), 85.72, gain=0.42, pan=0.0)  # loop open

# ---------------------------------------------------------------- Shepard suction into vacuum (arrives at 42.60)
place_clip(foley, synth_shepard_suction_into_vacuum(VAC_T0 - 41.62, seed=7701), 41.62, gain=0.95, pan=0.0)

# ---------------------------------------------------------------- Bregman 5-bus composite with lookahead ducking
vo_st = vo_bus
duck_music = compute_smooth_sidechain_duck_db(vo_st, max_duck_db=-10.0, release_s=0.40)
duck_foley = compute_smooth_sidechain_duck_db(vo_st, max_duck_db=-5.5, release_s=0.26)
duck_air   = compute_smooth_sidechain_duck_db(vo_st, max_duck_db=-12.0, release_s=0.45)
duck_climax= compute_smooth_sidechain_duck_db(impact, max_duck_db=-6.5, lookahead_s=0.02, release_s=0.35)

pre = (
    vo_st * 1.18
    + score * (0.30 * duck_music * duck_climax)[:, None]
    + foley * (1.00 * duck_foley)[:, None]
    + impact * 0.85
    + sub_air * (0.065 * duck_air)[:, None]
)
pre = np.clip(pre, -1.0, 1.0).astype(np.float32)

apply_vacuum_window(pre, VAC_T0, VAC_T1, taper_s=0.008)
stats = master_ebu_r128_linear(pre, MASTER_WAV, target_i=-14.2, target_tp=-1.5)

# re-carve vacuum on the master (post-limiter silence integrity) then write back
m, srm = sf.read(MASTER_WAV, dtype="float32", always_2d=True)
apply_vacuum_window(m, VAC_T0 + 0.012, VAC_T1 - 0.012, taper_s=0.006)
sf.write(MASTER_WAV, m, srm, subtype="PCM_24")

# QA report (non-fatal)
seg = m[int((VAC_T0 + 0.03) * SR):int((VAC_T1 - 0.03) * SR)]
vac_db = 20.0 * math.log10(max(1e-12, float(np.sqrt(np.mean(seg ** 2)))))
peak_db = 20.0 * math.log10(max(1e-12, float(np.max(np.abs(m)))))
print(json.dumps({"input_i": stats.get("input_i"), "master_peak_db": round(peak_db, 2), "vacuum_db": round(vac_db, 1), "duration_s": DURATION_S, "frames": TOTAL_FRAMES}, indent=2))
print(f"[AUDIO] master -> {MASTER_WAV}")
