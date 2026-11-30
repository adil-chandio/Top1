#!/usr/bin/env python3
"""
THE QUIET FIX — Original Score Builder (V1)
=============================================
Composes the complete 19.8667s (596 frames @ 30 fps) original instrumental score
for the rebuilt film. Strictly original: NO reference-track material, no samples,
all voices are synthesized physically (Karplus-Strong, Fletcher-Rossing marimba
modal model, bowed cello, sub drops, modal stone-fracture, Shepard riser).

Layout (48 kHz stereo):
  0.00-19.87  pink sub-air bed (<230 Hz) + D2 drone pad
  1.02        hook kick (sub thump)
  2.87        leap-off sub boom
  3.53        rung-1 wedge (modal crack)
  4.40        WORK slam (kick + sparks)   [frame 132]
  5.07        balance plant (soft kick)   [frame 152]
  6.10        LEARN slam (kick + crack)   [frame 183]
  7.70        BUILD slam (kick)           [frame 231]
  8.70        GROW gather (pluck leap)    [frame 261]
  9.20        GROW slam (kick)            [frame 276]
  10.00       handstand invert (tick cluster) [frame 300]
  10.50      plateau landing (soft thud)  [frame 315]
  11.50      beckon extend (marimba breath)   [frame 345]
  12.05-12.60 shepard rise into rhyme cut     [frames 362-378]
  12.60      HARD CUT (rhyme to crowd wide)
  13.68-14.50 beam verdict: shepard peak -> modal_stone_fracture + 36.71 Hz sub [frame 411/418]
  15.50      bed stops dead
  15.66-16.07 DIGITAL VACUUM (-180 dBFS)     [frames 470-482]
  16.20      IGNITION STINGER (braam + bell + crack) [frame 486]
  16.40-18.00 decay tail
  18.00-19.87 silence

Master: two-pass EBU R128 linear loudnorm to -14.2 LUFS / -1.5 dBTP (PCM_24),
plus a post-encode AAC guard applied at final mux (`alimiter=limit=0.708`).
"""
import json
import math
import os
import sys

sys.path.insert(0, "/tmp/py")
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "../../tools/monarch-v6-imax-sdk/python"))

import numpy as np
import soundfile as sf

from audio_imax_dsp import (
    SR,
    FPS,
    fade_io,
    place_clip,
    apply_vacuum_window,
    master_ebu_r128_linear,
    synth_imax_braam,
    synth_modal_impact,
)
from audio_eargasm_v7 import (
    kellet_pink_noise,
    synth_karplus_strong_pluck,
    synth_marimba_bar,
    synth_bowed_warm_cello_pad,
    synth_shepard_suction_into_vacuum,
    synth_clean_sub_impact,
    synth_geological_rock_split,
    synth_osteological_rib_click,
)

DUR_S = 596 / 30.0
N = int(round(DUR_S * SR))
OUT_DIR = "/tmp/quiet_fix"
os.makedirs(OUT_DIR, exist_ok=True)
MASTER = os.path.join(OUT_DIR, "master_mix.wav")
RAW = os.path.join(OUT_DIR, "master_mix_raw.wav")
BEAT_MAP = os.path.join(OUT_DIR, "beat_map.json")

bus = np.zeros((N, 2), dtype=np.float32)

# ---------------------------------------------------------------- sub-air bed
bed = kellet_pink_noise(N * 2, np.random.default_rng(9307))[:N, None].astype(np.float32)
from scipy import signal as _signal
sos = _signal.butter(4, 230.0 / (SR * 0.5), btype="lowpass", output="sos")
bed = np.stack([_signal.sosfilt(sos, bed[:, 0]), _signal.sosfilt(sos, bed[:, 0])], axis=1)
t_bed = np.arange(N, dtype=np.float32) / SR
bed *= (0.030 + 0.012 * np.sin(2 * np.pi * t_bed * 0.11))[:, None]
bus += bed.astype(np.float32) * 0.9

# ------------------------------------------------------------------ D2 drone
drone = synth_bowed_warm_cello_pad(73.42, DUR_S, swell_pow=0.9)  # D2
place_clip(bus, drone, 0.0, gain=0.34, pan=0.0)

# rising 5th color from 6.0s (F2) and resolution to D2 at 12.6s
fifth = synth_bowed_warm_cello_pad(87.31, 6.6, swell_pow=1.1)  # F2
place_clip(bus, fifth, 6.0, gain=0.20, pan=0.0)
restore = synth_bowed_warm_cello_pad(73.42, 3.0, swell_pow=1.0)  # D2 home
place_clip(bus, restore, 12.6, gain=0.24, pan=0.0)

# --------------------------------------------------------------- kick voice
def kick(t_s: float, gain: float = 0.9, root_hz: float = 41.2):
    place_clip(bus, synth_clean_sub_impact(1.15, root_hz), t_s, gain=gain, pan=0.0)

def crack(t_s: float, gain: float = 0.55, seed: int = 303):
    place_clip(bus, synth_geological_rock_split(0.9, reverse=False, seed=seed), t_s, gain=gain, pan=0.14)

def tick(t_s: float, freq_hz: float = 880.0, gain: float = 0.25, pan: float = 0.3):
    place_clip(bus, synth_osteological_rib_click(freq_hz, pan=pan, seed=51), t_s, gain=gain, pan=pan)

def marimba(t_s: float, freq_hz: float, dur_s: float = 0.65, gain: float = 0.5, pan: float = 0.0):
    place_clip(bus, synth_marimba_bar(freq_hz, dur_s, pan=pan), t_s, gain=gain, pan=pan)

def pluck(t_s: float, freq_hz: float, dur_s: float = 1.2, gain: float = 0.45, pan: float = -0.18):
    place_clip(bus, synth_karplus_strong_pluck(freq_hz, dur_s, pan=pan, seed=101), t_s, gain=gain, pan=pan)

# ---------------- blade / jeer SFX kit (sintetizado, original) -----------------
def whoosh(t_s: float, pan: float = 0.3, seed: int = 777):
    dur = 0.26
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    noise = kellet_pink_noise(n * 2, np.random.default_rng(seed))[:n].astype(np.float32)
    sos_hi = _signal.butter(2, [1400.0 / (SR * 0.5), 2400.0 / (SR * 0.5)], btype="bandpass", output="sos")
    sos_lo = _signal.butter(2, [550.0 / (SR * 0.5), 950.0 / (SR * 0.5)], btype="bandpass", output="sos")
    hi = _signal.sosfilt(sos_hi, noise)
    lo = _signal.sosfilt(sos_lo, noise)
    mix = hi * (1.0 - t / dur) + lo * (t / dur)          # descending sweep
    env = np.sin(np.pi * (t / dur)) ** 1.6
    clip = (mix * env * 0.9).astype(np.float32)
    place_clip(bus, np.stack([clip, clip], axis=1), t_s, gain=0.5, pan=pan)

def thwack(t_s: float, pan: float = 0.15, seed: int = 991):
    place_clip(bus, synth_karplus_strong_pluck(520.0, 0.32, pan=pan, seed=seed), t_s, gain=0.5, pan=pan)
    n = int(0.012 * SR)
    click = (kellet_pink_noise(n * 2, np.random.default_rng(555))[:n]
             * np.linspace(1, 0, n, dtype=np.float32)).astype(np.float32)
    sos = _signal.butter(2, 2500.0 / (SR * 0.5), btype="highpass", output="sos")
    click = _signal.sosfilt(sos, click)
    place_clip(bus, np.stack([click, click], axis=1), t_s, gain=0.5, pan=pan)

def jeer(t_s: float, dur_s: float, gain: float = 0.10, seed: int = 41):
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float32) / SR
    noise = kellet_pink_noise(n * 2, np.random.default_rng(seed))[:n].astype(np.float32)
    sos = _signal.butter(2, [280.0 / (SR * 0.5), 900.0 / (SR * 0.5)], btype="bandpass", output="sos")
    voice = _signal.sosfilt(sos, noise)
    trem = 1.0 + 0.55 * np.sin(2 * np.pi * 11.3 * t + seed)
    swell = np.sin(np.pi * np.clip(t / dur_s, 0, 1)) ** 0.8
    clip = (voice * trem * swell).astype(np.float32)
    place_clip(bus, np.stack([clip, clip], axis=1), t_s, gain=gain, pan=0.0)

def chuckle(t_s: float, pan: float = 0.05):
    for k, f0 in enumerate([392.0, 311.1, 233.1]):
        off = 0.145 * k
        place_clip(bus, synth_karplus_strong_pluck(f0, 0.22, pan=pan + 0.1 * (k - 1), seed=301 + k),
                   t_s + off, gain=0.34, pan=pan + 0.1 * (k - 1))

# Hook + departure
kick(1.02, gain=0.85)                    # hook hit
kick(2.867, gain=0.78, root_hz=43.65)    # leap-off (F1)
crack(3.533, gain=0.42, seed=311)        # rung-1 wedge bite
kick(3.533, gain=0.5, root_hz=55.0)

# Ascent ladder — WORK, LEARN, BUILD, GROW
kick(4.40, gain=0.92)                    # WORK slam
crack(4.40, gain=0.55, seed=322)
marimba(4.40, 293.66, 0.7, gain=0.42, pan=-0.1)   # D4
kick(5.07, gain=0.6, root_hz=55.0)       # balance plant

kick(6.10, gain=0.92)                    # LEARN slam
crack(6.10, gain=0.58, seed=333)
marimba(6.10, 349.23, 0.7, gain=0.44, pan=0.12)   # F4
pluck(6.30, 220.0, 1.1, gain=0.35, pan=-0.22)     # A3 answer

kick(7.70, gain=0.9)                     # BUILD slam
crack(7.70, gain=0.55, seed=344)
marimba(7.70, 392.00, 0.7, gain=0.44, pan=-0.05)  # G4

pluck(8.70, 293.66, 1.0, gain=0.4, pan=-0.2)      # GROW gather D4
marimba(8.70, 440.00, 0.6, gain=0.4, pan=0.18)    # A4
kick(9.20, gain=0.88)                    # GROW slam
crack(9.20, gain=0.52, seed=355)
marimba(9.20, 523.25, 0.8, gain=0.46, pan=0.05)   # C5

# --- thrown-blade volley (releases f116/146/196/245/268; embeds +19f) ----------
whoosh(3.867, pan=-0.25, seed=778); thwack(4.500, pan=0.10, seed=992)   # f116 -> f135
whoosh(4.867, pan=-0.10, seed=779); thwack(5.500, pan=0.15, seed=993)   # f146 -> f165
whoosh(6.533, pan=0.15,  seed=780); thwack(7.167, pan=0.20, seed=994)   # f196 -> f215
whoosh(8.167, pan=-0.20, seed=781); thwack(8.800, pan=0.10, seed=995)   # f245 -> f264
whoosh(8.933, pan=0.25,  seed=782); thwack(9.567, pan=0.18, seed=996)   # f268 -> f287

# --- crowd jeer murmur swells + pre-verdict chuckle
jeer(4.35, 1.05, gain=0.10, seed=41)
jeer(6.15, 1.05, gain=0.10, seed=42)
jeer(8.05, 1.00, gain=0.09, seed=43)
jeer(12.55, 1.35, gain=0.09, seed=44)
chuckle(13.58, pan=0.05)
dread = synth_shepard_suction_into_vacuum(0.55, seed=7702)
place_clip(bus, dread, 12.75, gain=0.26, pan=0.0)

# Handstand invert ticks (frames ~300)
for k, f in enumerate([660.0, 990.0, 1320.0, 1760.0]):
    tick(10.00 + k * 0.055, freq_hz=f, gain=0.22, pan=(-0.3 + 0.2 * k))

# Plateau landing — soft
kick(10.50, gain=0.62, root_hz=49.0)     # B1 soft thud
marimba(10.50, 587.33, 1.1, gain=0.4, pan=0.0)    # D5 breath

# Beckon extend at 11.50
marimba(11.50, 440.00, 0.9, gain=0.36, pan=-0.15)
pluck(11.62, 293.66, 1.3, gain=0.33, pan=0.2)

# Shepard rise into the hard cut (12.05 -> 12.60)
rise = synth_shepard_suction_into_vacuum(0.55, seed=7701)
place_clip(bus, rise, 12.05, gain=0.5, pan=0.0)
pluck(12.46, 146.83, 1.4, gain=0.42, pan=-0.1)    # D3 anchor

# Crowd rhyme cut @ 12.60 — music simply continues (no accent on the cut itself)
kick(13.02, gain=0.7, root_hz=41.2)
marimba(13.30, 293.66, 0.6, gain=0.3, pan=0.1)

# Beam verdict 13.68 -> 14.50
kick(13.927, gain=1.0, root_hz=36.71)    # beam impact (frame 418)
place_clip(bus, synth_modal_impact(0.9, modes=((1140.0, 26.0), (2490.0, 44.0), (3870.0, 60.0)), sub_hz=84.0),
           13.927, gain=0.78, pan=0.0)
crack(13.927, gain=0.6, seed=366)
marimba(13.927, 98.00, 1.6, gain=0.55, pan=0.0)   # G2 deep bell
kick(14.35, gain=0.55, root_hz=36.71)             # aftershock

# Aftermath low pulse
marimba(15.10, 130.81, 1.3, gain=0.3, pan=0.0)    # C3

# ------------------------------------------------------ vacuum + ignition
apply_vacuum_window(bus, 15.66, 16.07, taper_s=0.012)

ignition = synth_imax_braam(1.5, root_hz=41.2)
place_clip(bus, ignition, 16.20, gain=0.85, pan=0.0)
place_clip(bus, synth_modal_impact(1.1, modes=((720.0, 30.0), (1568.0, 52.0), (3136.0, 78.0)), sub_hz=73.4),
           16.20, gain=0.7, pan=0.0)
marimba(16.20, 130.81, 2.4, gain=0.6, pan=0.0)    # C3 bell bloom
marimba(16.26, 261.63, 2.6, gain=0.4, pan=0.12)   # C4 octave shimmer
kick(17.05, gain=0.4, root_hz=49.0)               # heartbeat tail

# Soft tail: let the braam decay naturally, then hard silence
fade_start = int(18.0 * SR)
tail_end = N
bus[fade_start:tail_end] *= np.linspace(1.0, 0.0, tail_end - fade_start, dtype=np.float32)[:, None] ** 2.0

# Normalize pre-master to -8 dBFS peak so loudnorm has headroom
peak = float(np.max(np.abs(bus)) + 1e-9)
bus *= min(1.0, 10 ** (-8.0 / 20.0) / peak)

# ------------------------------------------------- two-pass EBU R128 master
# Fixed-gain approach: measure once, apply ONE time-invariant gain + brickwall,
# so the 15.66-16.07s digital vacuum stays bit-exact zero (linear law).
import subprocess, re
FFMPEG = None
try:
    import glob as _glob
    _m = _glob.glob("/tmp/py/imageio_ffmpeg/binaries/ffmpeg*")
    FFMPEG = _m[0] if _m else None
except Exception:
    FFMPEG = None
FFMPEG = FFMPEG or "ffmpeg"

sf.write(RAW, bus, SR, subtype="PCM_24")
p1 = subprocess.run(
    [FFMPEG, "-y", "-i", RAW, "-af", "loudnorm=I=-14.2:TP=-1.5:LRA=9:print_format=json", "-f", "null", "-"],
    capture_output=True, text=True, check=True,
)
m = re.search(r"\{\s*\"input_i\".*?\}", p1.stderr, flags=re.DOTALL)
stats = json.loads(m.group(0))
gain_db = -14.2 - float(stats["input_i"])
gain_lin = 10 ** (gain_db / 20.0)
bus *= gain_lin
L_tp = 10 ** (-1.2 / 20.0)          # TP ceiling 0.871 (-1.2 dBFS); vacuum stays exactly 0
bus = (L_tp * np.tanh(bus / L_tp)).astype(np.float32)
sf.write(MASTER, bus, SR, subtype="PCM_24")
print(f"[loudnorm pass1] input_i={stats['input_i']} input_tp={stats['input_tp']} -> fixed gain {gain_db:+.2f} dB + tanh TP shaper @ -1.2 dBFS")
print(f"[master] {MASTER}  peak={20*math.log10(np.abs(bus).max()+1e-12):.2f} dBFS  vacuum={np.abs(bus[int(15.66*SR):int(16.07*SR)]).max():.1e}")

beat_map = {
    "fps": FPS,
    "frames": 596,
    "duration_s": DUR_S,
    "hits": [
        {"frame": 31,  "t": 1.033, "name": "hook_kick",        "gain": 0.85},
        {"frame": 86,  "t": 2.867, "name": "leap_off",         "gain": 0.78},
        {"frame": 106, "t": 3.533, "name": "rung1_wedge",      "gain": 0.50},
        {"frame": 132, "t": 4.400, "name": "WORK_slam",        "gain": 0.92},
        {"frame": 152, "t": 5.067, "name": "balance_plant",    "gain": 0.60},
        {"frame": 183, "t": 6.100, "name": "LEARN_slam",       "gain": 0.92},
        {"frame": 231, "t": 7.700, "name": "BUILD_slam",       "gain": 0.90},
        {"frame": 261, "t": 8.700, "name": "GROW_gather",      "gain": 0.40},
        {"frame": 276, "t": 9.200, "name": "GROW_slam",        "gain": 0.88},
        {"frame": 300, "t": 10.00, "name": "handstand_ticks",  "gain": 0.22},
        {"frame": 315, "t": 10.50, "name": "plateau_landing",  "gain": 0.62},
        {"frame": 345, "t": 11.50, "name": "beckon_breath",    "gain": 0.36},
        {"frame": 362, "t": 12.07, "name": "shepard_rise",     "gain": 0.50},
        {"frame": 378, "t": 12.60, "name": "HARD_CUT_rhyme",   "gain": 0.0},
        {"frame": 116, "t": 3.87,  "name": "blade_1_whoosh",    "gain": 0.50},
        {"frame": 135, "t": 4.50,  "name": "blade_1_thwack",    "gain": 0.50},
        {"frame": 146, "t": 4.87,  "name": "blade_2_whoosh",    "gain": 0.50},
        {"frame": 165, "t": 5.50,  "name": "blade_2_thwack",    "gain": 0.50},
        {"frame": 196, "t": 6.53,  "name": "blade_3_whoosh",    "gain": 0.50},
        {"frame": 215, "t": 7.17,  "name": "blade_3_thwack",    "gain": 0.50},
        {"frame": 245, "t": 8.17,  "name": "blade_4_whoosh",    "gain": 0.50},
        {"frame": 264, "t": 8.80,  "name": "blade_4_thwack",    "gain": 0.50},
        {"frame": 268, "t": 8.93,  "name": "blade_5_whoosh",    "gain": 0.50},
        {"frame": 287, "t": 9.57,  "name": "blade_5_thwack",    "gain": 0.50},
        {"frame": 384, "t": 12.80, "name": "jeer_swell_pre_verdict", "gain": 0.09},
        {"frame": 407, "t": 13.58, "name": "chuckle_sting",     "gain": 0.34},
        {"frame": 391, "t": 13.03, "name": "post_cut_pulse",   "gain": 0.70},
        {"frame": 418, "t": 13.93, "name": "BEAM_verdict",     "gain": 1.00},
        {"frame": 470, "t": 15.67, "name": "VACUUM_start",     "gain": 0.0},
        {"frame": 486, "t": 16.20, "name": "IGNITION_stinger", "gain": 0.85},
    ],
}
with open(BEAT_MAP, "w", encoding="utf-8") as f:
    json.dump(beat_map, f, indent=2)
print(f"[beatmap] {BEAT_MAP}")
