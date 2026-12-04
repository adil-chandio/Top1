#!/usr/bin/env python3
"""
ONE PERCENT — sound design.

Everything here is synthesised sample-accurately from the same locked timeline the
picture uses (voice-lock.json), so every foley hit lands on the frame that motivates it.

Design principle: the film is a horror film about a phone. The room is the antagonist.
So the bed is almost silent, and every event is dry, close and physically detailed —
a connector, a switch, a tick, a breath — with the reverb telling you how dead the room is.

Buses
  VO      narration, de-essed, high-passed, compressed, sitting at the front
  AMB     room tone + distant traffic + the building's hum
  FOLEY   physical events (cable, charger, ticks, fabric, switch, phone drop)
  SCORE   the cue: a D-minor bed for piano/pad/sub + accents on the three beat turns

Master  two-pass EBU R128 to -14.59 LUFS integrated, true peak <= -1.0 dBTP.

Run: PYTHONPATH=/tmp/py python3 projects/one-percent/build_sound.py
Out: /tmp/op_audio/master.wav  (+ stems in /tmp/op_audio/stems)
"""
from __future__ import annotations

import json
import os
import subprocess
import sys

import numpy as np
import soundfile as sf
from scipy import signal

HERE = os.path.dirname(os.path.abspath(__file__))
SR = 48000
OUT_DIR = "/tmp/op_audio"
STEM_DIR = os.path.join(OUT_DIR, "stems")

# ----------------------------------------------------------------------------
# utilities
# ----------------------------------------------------------------------------
rng = np.random.default_rng(20261203)


def fft_bandpass(x, lo, hi, order_softness=4.0):
    """Zero-phase FFT band shaping — cheap, and it cannot ring like an IIR can."""
    n = len(x)
    if n < 16:
        return x
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1.0 / SR)
    if lo > 0:
        X *= 1.0 / (1.0 + (lo / np.maximum(f, 1e-6)) ** order_softness)
    if hi > 0:
        X *= 1.0 / (1.0 + (f / hi) ** order_softness)
    return np.fft.irfft(X, n)


def hp(x, f, order=2):
    b, a = signal.butter(order, f / (SR / 2), "high")
    return signal.lfilter(b, a, x)


def lp(x, f, order=2):
    b, a = signal.butter(order, min(0.999, f / (SR / 2)), "low")
    return signal.lfilter(b, a, x)


def bp(x, lo, hi, order=2):
    lo_n = max(1e-4, lo / (SR / 2))
    hi_n = min(0.999, hi / (SR / 2))
    b, a = signal.butter(order, [lo_n, hi_n], "band")
    return signal.lfilter(b, a, x)


def peak_normalise(x, target=0.9):
    p = np.max(np.abs(x)) if len(x) else 0.0
    return x * (target / p) if p > 1e-9 else x


def env_adsr(n, a, d, s_level, r, sr=SR):
    """Classic ADSR over n samples. Release is clipped to the buffer."""
    a_n = max(1, int(a * sr))
    d_n = max(1, int(d * sr))
    r_n = max(1, int(r * sr))
    out = np.zeros(n)
    i = 0
    seg = min(a_n, n - i)
    if seg > 0:
        out[i:i + seg] = np.linspace(0, 1, seg, endpoint=False)
        i += seg
    seg = min(d_n, n - i)
    if seg > 0:
        out[i:i + seg] = np.linspace(1, s_level, seg, endpoint=False)
        i += seg
    s_n = max(0, n - i - r_n)
    if s_n > 0:
        out[i:i + s_n] = s_level
        i += s_n
    seg = n - i
    if seg > 0:
        start = s_level if i >= a_n + d_n else out[i - 1] if i else s_level
        out[i:i + seg] = np.linspace(start, 0, seg, endpoint=False)
    return out


def exp_decay(n, tau, attack=0.002, sr=SR):
    t = np.arange(n) / sr
    e = np.exp(-t / max(1e-5, tau))
    atk = np.clip(t / max(1e-5, attack), 0, 1)
    return e * atk


def pan(mono, p):
    """Constant-power pan, p in [-1, 1]."""
    p = np.clip(p, -1, 1)
    ang = (p + 1) * np.pi / 4
    return np.stack([mono * np.cos(ang), mono * np.sin(ang)], axis=1)


class Bus:
    def __init__(self, name, seconds):
        self.name = name
        self.n = int(round(seconds * SR))
        self.buf = np.zeros((self.n, 2))

    def add(self, sig, at, gain=1.0):
        """sig: mono (n,) or stereo (n,2). at: seconds."""
        i0 = int(round(at * SR))
        if i0 >= self.n:
            return
        if sig.ndim == 1:
            sig = np.stack([sig, sig], axis=1)
        # keep some stereo life: tiny decorrelation, so mono sources do not sit dead centre
        n = min(len(sig), self.n - i0)
        if i0 < 0:
            sig = sig[-i0:]
            i0 = 0
            n = min(len(sig), self.n - i0)
        self.buf[i0:i0 + n] += sig[:n] * gain

    def out(self):
        return np.clip(self.buf, -8.0, 8.0)


# ----------------------------------------------------------------------------
# reverb: synthesised impulse response (true stereo, decorrelated L/R)
# ----------------------------------------------------------------------------
def make_ir(seconds=1.7, rt60=1.35, predelay=0.011, size=1.0, brightness=5200.0, seed=7):
    r = np.random.default_rng(seed)
    n = int(seconds * SR)
    t = np.arange(n) / SR
    ir = np.zeros((n, 2))
    for ch in range(2):
        noise = r.standard_normal(n)
        # early reflections: a handful of discrete taps from the room's surfaces
        for k in range(9):
            tap = predelay + (0.006 + 0.017 * (k + 1)) * size * (1 + 0.10 * ch)
            i = int(tap * SR)
            if i < n:
                ir[i, ch] += (0.72 ** k) * (0.7 + 0.3 * r.random())
        late = noise * np.exp(-6.9078 * t / rt60)          # -60 dB at rt60
        # darker as it decays, like a real room
        late = lp(late, brightness)
        late *= np.clip(t / 0.004, 0, 1)
        ir[:, ch] += late * 0.6
    ir /= np.max(np.abs(ir)) + 1e-9
    return ir


IR_ROOM = make_ir(1.6, 1.15, 0.009, size=1.0, brightness=4200, seed=11)   # the bedroom: dead, close
IR_HALL = make_ir(3.4, 2.9, 0.028, size=1.9, brightness=2600, seed=23)    # for the end card only


def reverb(sig, ir, wet=0.25, dry=0.85):
    if sig.ndim == 1:
        sig = np.stack([sig, sig], axis=1)
    outs = []
    for ch in range(2):
        w = signal.fftconvolve(sig[:, ch], ir[:, ch])[:len(sig)]
        outs.append(w)
    w = np.stack(outs, axis=1)
    return dry * sig + wet * w


# ----------------------------------------------------------------------------
# sound sources
# ----------------------------------------------------------------------------
def s_click(freq=2400, tau=0.010, body=0.4, seed=0):
    """A hard plastic click: a sharp noise transient plus a resonant body thump."""
    r = np.random.default_rng(seed)
    n = int(0.09 * SR)
    noise = r.standard_normal(n) * exp_decay(n, tau, attack=0.0002)
    noise = hp(noise, 900)
    tone = np.sin(2 * np.pi * freq * np.arange(n) / SR) * exp_decay(n, 0.006, attack=0.0003)
    thump = np.sin(2 * np.pi * 132 * np.arange(n) / SR) * exp_decay(n, 0.028, attack=0.0006) * body
    x = noise * 0.8 + tone * 0.35 + thump * 0.5
    return x


def s_connector(seed=3):
    """USB-C into a phone: metallic scrape, then the detent snap, then the shell's ring."""
    r = np.random.default_rng(seed)
    n = int(0.20 * SR)
    t = np.arange(n) / SR
    scrape = bp(r.standard_normal(n), 2400, 7800) * env_adsr(n, 0.004, 0.030, 0.30, 0.05)
    snap = r.standard_normal(n) * exp_decay(n, 0.0018, attack=0.0001) * 1.6
    ring = (np.sin(2 * np.pi * 3105 * t) * 0.5 + np.sin(2 * np.pi * 4680 * t) * 0.32) * exp_decay(n, 0.020, attack=0.0002)
    thock = np.sin(2 * np.pi * 186 * t) * exp_decay(n, 0.045, attack=0.0007) * 0.9
    return scrape * 0.7 + snap + ring * 0.5 + thock


def s_cable_flick(seed=5):
    """A coiled cable being picked up: cloth-and-rubber drag with a whip at the end."""
    r = np.random.default_rng(seed)
    n = int(0.34 * SR)
    drag = bp(r.standard_normal(n), 700, 4200)
    drag *= env_adsr(n, 0.05, 0.10, 0.55, 0.16)
    # whip: pitch-gliding resonance
    t = np.arange(n) / SR
    f = 380 + 520 * np.clip((t - 0.16) / 0.10, 0, 1)
    whip = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-np.maximum(0, t - 0.16) / 0.05) * (t > 0.16)
    return drag * 0.8 + whip * 0.5


def s_fabric(seconds=0.55, seed=9, weight=1.0):
    """Cotton hoodie moving: filtered noise with a slow, breathy amplitude contour."""
    r = np.random.default_rng(seed)
    n = int(seconds * SR)
    x = bp(r.standard_normal(n), 380, 2600)
    contour = env_adsr(n, 0.06, 0.15, 0.55, 0.22) * (0.7 + 0.3 * np.sin(np.linspace(0, 9 * np.pi, n)) ** 2)
    return x * contour * weight


def s_switch(seed=13):
    """A bedside lamp rocker: two-stage snap, springy after-tick, and the housing's plastic ring."""
    r = np.random.default_rng(seed)
    n = int(0.26 * SR)
    t = np.arange(n) / SR
    a = r.standard_normal(n) * exp_decay(n, 0.0012, attack=0.00005)
    b = np.roll(a, int(0.026 * SR)) * 0.55
    ring = (np.sin(2 * np.pi * 1870 * t) * 0.5 + np.sin(2 * np.pi * 2930 * t) * 0.3) * exp_decay(n, 0.014, attack=0.0003)
    body = np.sin(2 * np.pi * 240 * t) * exp_decay(n, 0.030, attack=0.0005) * 0.5
    return hp(a, 700) * 1.2 + b + ring * 0.45 + body


def s_tick(seed=17, bright=1.0):
    """A clock tick: wood, not glass. Band-limited so a hundred of them cannot turn the mix to hiss."""
    r = np.random.default_rng(seed)
    n = int(0.06 * SR)
    t = np.arange(n) / SR
    nz = bp(r.standard_normal(n), 900 * bright, 3400 * bright) * exp_decay(n, 0.0018, attack=0.00008)
    tone = np.sin(2 * np.pi * 620 * bright * t) * exp_decay(n, 0.011, attack=0.0002)
    return hp(nz * 0.75 + tone * 0.6, 240)


def s_phone_drop(seed=19):
    """Phone placed face-down on wood: a slap, a woody body, and the screen's glassy ring."""
    r = np.random.default_rng(seed)
    n = int(0.55 * SR)
    t = np.arange(n) / SR
    slap = r.standard_normal(n) * exp_decay(n, 0.0030, attack=0.0002)
    slap = bp(slap, 300, 5200)
    body = (np.sin(2 * np.pi * 168 * t) * 0.8 + np.sin(2 * np.pi * 262 * t) * 0.45) * exp_decay(n, 0.070, attack=0.0006)
    glass = np.sin(2 * np.pi * 3720 * t) * exp_decay(n, 0.035, attack=0.0004) * 0.22
    return slap * 1.1 + body + glass


def s_charge_whine(seconds, f0=1180, f1=2600, seed=29):
    """The rising 'charging' tone: a stack of harmonics gliding up, with mains rasp."""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    f = f0 * (f1 / f0) ** (t / max(1e-6, seconds))
    phase = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(phase) * 0.5 + np.sin(phase * 2.002) * 0.22 + np.sin(phase * 3.01) * 0.10
    r = np.random.default_rng(seed)
    x += bp(r.standard_normal(n), 3000, 9000) * 0.05
    env = env_adsr(n, 0.12, 0.30, 0.55, 0.45)
    return x * env


def s_beep(freq=880, dur=0.09, seed=31, soft=1.0):
    """The low-battery double beep — the only sound the phone ever makes at you."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(2 * np.pi * freq * 2 * t)
    env = env_adsr(n, 0.004, 0.02, 0.7, min(0.05, dur * 0.5))
    return x * env * soft


def s_chime(seed=37):
    """100%: a clean glassy chord. The phone is happy. Nobody else is."""
    n = int(1.5 * SR)
    t = np.arange(n) / SR
    x = np.zeros(n)
    for f, a in ((1046.5, 0.5), (1568.0, 0.34), (2093.0, 0.24), (3136.0, 0.12)):
        x += np.sin(2 * np.pi * f * t) * np.exp(-t / (0.55 / (f / 1046.5))) * a
    return x * np.clip(t / 0.004, 0, 1)


def s_sub_drop(seconds=2.2, f0=64, f1=27, seed=41):
    n = int(seconds * SR)
    t = np.arange(n) / SR
    f = f0 * (f1 / f0) ** (t / seconds)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR)
    r = np.random.default_rng(seed)
    x += lp(r.standard_normal(n), 90) * 0.18
    return x * env_adsr(n, 0.05, 0.5, 0.75, seconds * 0.55)


def s_braam(seconds=2.6, root=73.42, seed=43):
    """The beat-turn accent: detuned saw stack + a sub, brass-ish swell. D2 root."""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    x = np.zeros(n)
    for mult, det, a in ((1.0, -0.006, 0.9), (1.0, 0.0055, 0.9), (2.0, -0.004, 0.55),
                         (3.0, 0.003, 0.30), (4.0, -0.002, 0.18)):
        f = root * mult * (1 + det)
        saw = 2 * ((t * f) % 1.0) - 1.0
        x += saw * a
    x = lp(x, 900 + 1800 * np.clip(t / 0.35, 0, 1))
    x += np.sin(2 * np.pi * root * 0.5 * t) * 0.6
    env = env_adsr(n, 0.18, 0.55, 0.62, seconds * 0.45)
    r = np.random.default_rng(seed)
    x += bp(r.standard_normal(n), 200, 1800) * 0.05
    return x * env


def s_riser(seconds=3.0, seed=47):
    """Noise riser into a beat turn: band sweeps up, amplitude swells, then cuts."""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    r = np.random.default_rng(seed)
    noise = r.standard_normal(n)
    # swept band by crossfading three fixed bands
    k = t / seconds
    lo_band = bp(noise, 200, 900)
    mid_band = bp(noise, 900, 3200)
    hi_band = bp(noise, 3200, 9000)
    w_lo = np.clip(1 - k * 2.0, 0, 1)
    w_hi = np.clip(k * 2.0 - 1.0, 0, 1)
    w_mid = 1 - np.abs(k * 2.0 - 1.0)
    x = lo_band * w_lo + mid_band * w_mid + hi_band * w_hi
    tone_f = 180 * (2 ** (k * 2.2))
    x += np.sin(2 * np.pi * np.cumsum(tone_f) / SR) * 0.18 * k
    return x * (k ** 2.2) * np.clip((1 - k) * 12 + 0.0, 0, 1)


def s_heartbeat(seed=53):
    """One lub-dub. Low, close, felt more than heard."""
    n = int(0.42 * SR)
    t = np.arange(n) / SR
    lub = np.sin(2 * np.pi * 54 * t) * exp_decay(n, 0.045, attack=0.008)
    dub = np.sin(2 * np.pi * 46 * t) * exp_decay(n, 0.070, attack=0.010)
    dub = np.roll(dub, int(0.17 * SR)) * 0.62
    r = np.random.default_rng(seed)
    thud = lp(r.standard_normal(n), 130) * exp_decay(n, 0.020, attack=0.004) * 0.35
    return lub * 0.8 + dub + thud


def s_piano(freq, seconds=2.6, seed=59, vel=0.6):
    """Additive piano-ish: stretched partials, per-partial decay, tiny hammer noise."""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    x = np.zeros(n)
    B = 0.00042                                     # inharmonicity
    for k in range(1, 11):
        fk = freq * k * np.sqrt(1 + B * k * k)
        if fk > 12000:
            break
        amp = (1.0 / k ** 1.35) * (1 if k % 2 else 0.72)
        decay = seconds * 0.55 / (k ** 0.55)
        x += np.sin(2 * np.pi * fk * t + rng.random() * 0.4) * np.exp(-t / decay) * amp
    r = np.random.default_rng(seed)
    hammer = bp(r.standard_normal(n), 1400, 6000) * exp_decay(n, 0.006, attack=0.0002) * 0.06
    x = x * np.clip(t / 0.003, 0, 1) + hammer
    return x * vel


def s_pad(seconds, freqs, seed=61, cutoff=1500.0, detune=0.006):
    """A slow string pad: 2 detuned saws per note, gentle drift, low-passed."""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    x = np.zeros(n)
    for f in freqs:
        for d in (-detune, detune):
            ff = f * (1 + d)
            vib = 1 + 0.0016 * np.sin(2 * np.pi * 0.19 * t + rng.random() * 6)
            ph = 2 * np.pi * np.cumsum(ff * vib) / SR
            saw = 2 * ((ph / (2 * np.pi)) % 1.0) - 1.0
            x += saw / len(freqs)
    x = lp(x, cutoff, order=2)
    env = np.clip(t / 1.4, 0, 1) * np.clip((seconds - t) / 1.8, 0, 1)
    return x * env * 0.5


def s_kick(seed=67):
    n = int(0.5 * SR)
    t = np.arange(n) / SR
    f = 46 + 82 * np.exp(-t / 0.030)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * exp_decay(n, 0.14, attack=0.0015)
    r = np.random.default_rng(seed)
    x += lp(r.standard_normal(n), 200) * exp_decay(n, 0.010, attack=0.0004) * 0.25
    return x


def s_room_tone(seconds, seed=71):
    """The bedroom's own noise floor: brown-ish noise, a 50 Hz mains hum, and air."""
    n = int(seconds * SR)
    r = np.random.default_rng(seed)
    brown = np.cumsum(r.standard_normal(n))
    brown = hp(brown, 18)
    brown = lp(brown, 380)
    brown /= np.max(np.abs(brown)) + 1e-9
    air = bp(r.standard_normal(n), 2600, 9000) * 0.06
    t = np.arange(n) / SR
    hum = (np.sin(2 * np.pi * 50 * t) * 0.012 + np.sin(2 * np.pi * 100 * t) * 0.006)
    slow = 0.85 + 0.15 * np.sin(2 * np.pi * 0.045 * t + 1.1)
    return (brown * 0.5 + air + hum) * slow


def s_traffic(seconds, seed=73):
    """Distant road, three in the morning: a filtered rumble with slow swells."""
    n = int(seconds * SR)
    r = np.random.default_rng(seed)
    x = lp(r.standard_normal(n), 260, order=3)
    t = np.arange(n) / SR
    sw = 0.55 + 0.45 * np.sin(2 * np.pi * 0.031 * t) * np.sin(2 * np.pi * 0.017 * t + 2.0)
    x *= sw
    x /= np.max(np.abs(x)) + 1e-9
    return x


# ----------------------------------------------------------------------------
# score: D minor, 60 bpm. Four bars of 4 s, cues aligned to the shot turns.
# ----------------------------------------------------------------------------
NOTE = {n: f for n, f in {
    "C1": 32.70, "D1": 36.71, "F1": 43.65, "G1": 49.00, "A1": 55.00, "Bb1": 58.27, "C2": 65.41, "D2": 73.42, "E2": 82.41,
    "F2": 87.31, "G2": 98.00, "A2": 110.00, "Bb2": 116.54, "C3": 130.81,
    "D3": 146.83, "E3": 164.81, "F3": 174.61, "G3": 196.00, "A3": 220.00, "Bb3": 233.08,
    "C4": 261.63, "D4": 293.66, "E4": 329.63, "F4": 349.23, "G4": 392.00, "A4": 440.00,
    "Bb4": 466.16, "C5": 523.25, "D5": 587.33, "E5": 659.26, "F5": 698.46, "A5": 880.00,
}.items()}


def build_score(total_s):
    b = Bus("score", total_s)
    # --- pad bed: one chord per shot-group, crossfaded by overlapping tails
    chords = [
        (0.0, 9.0, ["D3", "A3", "F4"], 1250),          # S01-S02: alone with the phone
        (9.0, 13.4, ["Bb2", "F3", "D4"], 1400),        # S03: relief (relative major colour)
        (13.4, 19.6, ["F2", "C3", "A3"], 1300),        # S04: the ritual
        (19.6, 24.3, ["G2", "D3", "Bb3"], 1100),       # S05: the question
        (24.3, 27.9, ["A2", "E3", "C4"], 1000),        # S06: the eye
        (27.9, 35.7, ["D3", "A3", "E4"], 1200),        # S07: three percent
        (35.7, 42.5, ["Bb2", "F3", "D4"], 900),        # S08: no warning light
        (42.5, 46.2, ["F2", "C3", "A3"], 1500),        # S09: the phone outlives
        (46.2, 50.4, ["D3", "A3", "F4"], 1800),        # S10: plug yourself in
        (50.4, 55.07, ["D3", "A3", "D4"], 1100),       # S11-S12: resolve, unresolved
    ]
    for t0, t1, notes, cut in chords:
        dur = (t1 - t0) + 1.6
        freqs = [NOTE[n] for n in notes]
        p = s_pad(dur, freqs, seed=int(t0 * 13) + 5, cutoff=cut)
        b.add(pan(p, -0.12), t0, 0.30)
        q = s_pad(dur, [f * 1.003 for f in freqs], seed=int(t0 * 7) + 9, cutoff=cut * 0.85)
        b.add(pan(q, 0.16), t0, 0.22)
    # --- sub: the room's weight. Swells under each beat turn.
    for t0, dur, f, g in [
        (0.4, 8.4, "D1", 0.30), (9.0, 4.2, "Bb1", 0.22), (13.6, 5.8, "F1", 0.24),
        (19.7, 4.4, "G1", 0.26), (24.3, 3.4, "A1", 0.30), (27.9, 7.6, "D2", 0.34),
        (35.8, 6.6, "Bb1", 0.30), (42.5, 3.7, "F1", 0.28), (46.2, 4.2, "D1", 0.40),
        (50.4, 4.6, "D2", 0.30),
    ]:
        n = int(dur * SR)
        t = np.arange(n) / SR
        sub = np.sin(2 * np.pi * NOTE[f] * t) * np.clip(t / 0.9, 0, 1) * np.clip((dur - t) / 0.8, 0, 1)
        b.add(sub, t0, g)
    # --- piano: sparse single notes, always on a word we care about
    for when, note, vel in [
        (0.86, "D4", 0.55), (2.72, "A3", 0.40), (5.72, "F4", 0.42), (9.67, "D4", 0.50),
        (13.60, "A3", 0.36), (16.20, "D4", 0.30), (19.95, "Bb3", 0.44), (22.10, "A3", 0.34),
        (24.80, "C4", 0.46), (27.90, "D4", 0.50), (30.30, "F4", 0.34), (32.50, "A4", 0.30),
        (35.80, "Bb3", 0.46), (38.90, "A3", 0.40), (41.10, "G3", 0.34), (43.25, "F4", 0.44),
        (44.50, "A4", 0.36), (46.25, "D4", 0.52), (47.95, "F4", 0.40), (50.80, "D4", 0.46),
        (52.60, "A3", 0.42), (54.10, "D3", 0.50),
    ]:
        b.add(pan(s_piano(NOTE[note], 3.0, seed=int(when * 31), vel=vel), -0.05), when, 0.42)
    # --- heartbeat, only where the film is about the body
    for t0 in np.arange(24.4, 27.8, 0.86):
        b.add(s_heartbeat(), t0, 0.22)
    return b


# ----------------------------------------------------------------------------
# foley + ambience cue sheet
# ----------------------------------------------------------------------------
def build_foley(total_s):
    b = Bus("foley", total_s)

    # ---- S01 (0-4.6): the phone alone. One tick, one screen wake, the room.
    b.add(reverb(s_click(2600, 0.008, 0.25, seed=2), IR_ROOM, wet=0.30), 0.62, 0.16)
    b.add(reverb(s_tick(seed=3, bright=0.82), IR_ROOM, wet=0.22), 1.94, 0.10)
    b.add(reverb(s_fabric(0.42, seed=4, weight=0.5), IR_ROOM, wet=0.25), 3.55, 0.10)   # he shifts in bed

    # ---- S02 (4.6-9.0): the reach. Fabric, then the cable, then the grab.
    b.add(reverb(s_fabric(0.62, seed=6), IR_ROOM, wet=0.22), 4.72, 0.20)
    b.add(reverb(s_cable_flick(seed=7), IR_ROOM, wet=0.26), 6.86, 0.34)
    b.add(reverb(s_click(1700, 0.010, 0.35, seed=8), IR_ROOM, wet=0.24), 7.62, 0.22)  # fingers close
    b.add(reverb(s_fabric(0.38, seed=9, weight=0.7), IR_ROOM, wet=0.20), 8.30, 0.16)

    # ---- S03 (9.0-13.4): plugged in. THE connector, then the charge tone, then relief.
    b.add(reverb(s_connector(seed=10), IR_ROOM, wet=0.34), 9.06, 0.62)
    b.add(reverb(s_charge_whine(3.4, 940, 2380, seed=11), IR_ROOM, wet=0.30), 9.30, 0.13)
    b.add(reverb(s_fabric(0.55, seed=12, weight=0.85), IR_ROOM, wet=0.24), 10.52, 0.18)  # exhale/settle
    b.add(reverb(s_click(900, 0.016, 0.30, seed=13), IR_ROOM, wet=0.30), 12.02, 0.09)   # phone set down

    # ---- S04 (13.4-19.6): the shrine. Object handling, one at a time.
    b.add(reverb(s_click(3100, 0.006, 0.22, seed=14), IR_ROOM, wet=0.30), 14.42, 0.18)  # case snap
    b.add(reverb(s_click(1450, 0.012, 0.55, seed=15), IR_ROOM, wet=0.30), 15.55, 0.24)  # battery down
    b.add(reverb(s_click(2100, 0.007, 0.30, seed=16), IR_ROOM, wet=0.28), 16.40, 0.20)  # brick in tray
    b.add(reverb(s_cable_flick(seed=17), IR_ROOM, wet=0.30), 17.36, 0.26)               # coiled cable
    b.add(reverb(s_click(1200, 0.014, 0.44, seed=18), IR_ROOM, wet=0.32), 18.58, 0.14)  # drawer shut

    # ---- S05 (19.6-24.3): the question. The clock starts here and never stops.
    for i, t0 in enumerate(np.arange(20.10, 24.20, 0.50)):
        b.add(reverb(s_tick(seed=100 + i, bright=1.0), IR_ROOM, wet=0.16), t0, 0.075)
    b.add(reverb(s_beep(880, 0.085, seed=20), IR_ROOM, wet=0.28), 21.96, 0.16)
    b.add(reverb(s_beep(880, 0.085, seed=21), IR_ROOM, wet=0.28), 22.16, 0.16)
    b.add(reverb(s_fabric(0.5, seed=22, weight=0.7), IR_ROOM, wet=0.22), 23.10, 0.13)

    # ---- S06 (24.3-27.9): the eye. One beep, then the room closes in.
    b.add(reverb(s_tick(seed=23, bright=1.3), IR_ROOM, wet=0.12), 24.36, 0.09)
    b.add(reverb(s_beep(1046, 0.070, seed=24, soft=0.8), IR_ROOM, wet=0.30), 25.90, 0.10)
    b.add(reverb(s_tick(seed=25, bright=1.3), IR_ROOM, wet=0.12), 26.60, 0.07)

    # ---- S07 (27.9-35.7): the ghosts. Three presences, each with a breath and a step.
    for i, (t0, p) in enumerate([(28.62, -0.55), (30.05, 0.35), (31.42, 0.72)]):
        b.add(reverb(s_fabric(0.7, seed=200 + i, weight=0.9), IR_HALL, wet=0.42), t0, 0.16)
        br = bp(rng.standard_normal(int(0.9 * SR)), 300, 2200) * env_adsr(int(0.9 * SR), 0.25, 0.3, 0.4, 0.4)
        b.add(reverb(pan(br, p), IR_HALL, wet=0.55), t0 + 0.12, 0.055)
    for i, t0 in enumerate(np.arange(28.2, 35.4, 0.50)):
        b.add(s_tick(seed=300 + i, bright=0.9), t0, 0.05)

    # ---- S08 (35.7-42.5): the silence. The clock stretches out.
    gap = 0.50
    t0 = 36.30
    while t0 < 42.20:
        b.add(reverb(s_tick(seed=int(t0 * 100) % 9999, bright=0.88), IR_ROOM, wet=0.20), t0, 0.070)
        gap *= 1.085                                   # the whole point: it is getting slower
        t0 += gap
    b.add(s_sub_drop(2.0, 62, 30, seed=26), 38.86, 0.30)          # on "slower"
    b.add(reverb(s_fabric(0.8, seed=27, weight=0.6), IR_ROOM, wet=0.26), 40.30, 0.12)

    # ---- S09 (42.5-46.2): 3% -> 100%. Ticks accelerate as the number climbs.
    b.add(reverb(s_click(2200, 0.006, 0.2, seed=28), IR_ROOM, wet=0.26), 42.52, 0.16)  # screen wakes
    pct = 3
    tt = 42.62
    step = 0.115
    while pct < 100 and tt < 45.95:
        pct += 3
        b.add(s_tick(seed=pct, bright=1.5), tt, 0.045)
        tt += step
        step *= 0.985
    b.add(reverb(s_chime(seed=29), IR_HALL, wet=0.48), 46.06, 0.30)
    b.add(reverb(s_charge_whine(2.6, 1200, 3100, seed=30), IR_ROOM, wet=0.30), 43.20, 0.10)

    # ---- S10 (46.2-50.4): the switch. He plugs himself in.
    b.add(reverb(s_fabric(0.7, seed=31, weight=0.9), IR_ROOM, wet=0.22), 46.30, 0.16)
    b.add(reverb(s_switch(seed=32), IR_ROOM, wet=0.34), 47.95, 0.55)
    # lamp filament: a soft electrical hum that blooms
    n = int(2.4 * SR)
    tt2 = np.arange(n) / SR
    hum = (np.sin(2 * np.pi * 100 * tt2) * 0.5 + np.sin(2 * np.pi * 200 * tt2) * 0.22 +
           bp(rng.standard_normal(n), 300, 3000) * 0.10)
    hum *= np.clip(tt2 / 0.55, 0, 1) * np.clip((2.4 - tt2) / 1.2, 0, 1)
    b.add(reverb(pan(hum, -0.35), IR_ROOM, wet=0.36), 48.02, 0.20)

    # ---- S11 (50.4-52.4): phone face down. The last physical event in the film.
    b.add(reverb(s_phone_drop(seed=33), IR_ROOM, wet=0.40), 50.62, 0.62)
    b.add(reverb(s_fabric(0.6, seed=34, weight=0.8), IR_ROOM, wet=0.24), 51.30, 0.16)
    b.add(reverb(s_tick(seed=35, bright=0.7), IR_ROOM, wet=0.30), 52.10, 0.08)
    return b


def build_ambience(total_s):
    b = Bus("amb", total_s)
    tone = s_room_tone(total_s, seed=77)
    b.add(pan(tone, 0.0), 0.0, 0.30)
    tr = s_traffic(total_s, seed=78)
    b.add(pan(lp(tr, 420), -0.25), 0.0, 0.13)
    # the room is DEAD SILENT from 36.3 to 42.3 — that is the horror of "no warning light"
    gate = np.ones(b.n)
    i0, i1 = int(36.3 * SR), int(42.30 * SR)
    ramp = int(0.35 * SR)
    gate[i0:i0 + ramp] = np.linspace(1, 0.06, ramp)
    gate[i0 + ramp:i1] = 0.06
    gate[i1:i1 + ramp] = np.linspace(0.06, 1, ramp)
    # and it lifts, warm, once he turns the lamp on
    i2 = int(47.95 * SR)
    gate[i2:] *= 1.35
    b.buf *= gate[:, None]
    return b


# ----------------------------------------------------------------------------
# VO bus: load the locked narration and polish it
# ----------------------------------------------------------------------------
def build_vo(total_s, lock):
    b = Bus("vo", total_s)
    src = os.path.join(HERE, lock["voice_bus"])
    x, sr = sf.read(src, dtype="float32", always_2d=False)
    assert sr == SR, sr
    if x.ndim > 1:
        x = x.mean(axis=1)
    x = hp(x, 78)                       # clear the sub for the music
    x = lp(x, 15500)
    # gentle de-ess: static high shelf cut above 6.5 k on the sibilant band only
    sib = bp(x, 6200, 11000)
    x = x - 0.32 * sib
    # fader riding: compress with a smooth envelope follower
    env = np.abs(signal.hilbert(x)) if len(x) > 4096 else np.abs(x)
    k = int(0.020 * SR)
    env = np.convolve(env, np.ones(k) / k, mode="same")
    thr = np.percentile(env[env > 1e-4], 62) if np.any(env > 1e-4) else 0.1
    gain = np.ones_like(env)
    over = env > thr
    gain[over] = (thr / env[over]) ** 0.55
    gain = np.convolve(gain, np.ones(int(0.010 * SR)) / int(0.010 * SR), mode="same")
    x = x * (0.55 + 0.45 * gain)
    # a little room so it is not a dry VO sitting on top of a wet film
    x = reverb(x, make_ir(0.9, 0.55, 0.006, 1.0, 6000, seed=91), wet=0.10, dry=0.96)
    b.add(x, 0.0, 1.0)
    return b


# ----------------------------------------------------------------------------
# mix + master
# ----------------------------------------------------------------------------
def db(x):
    return 20 * np.log10(max(1e-9, x))


def rms(x):
    return float(np.sqrt(np.mean(np.square(x)) + 1e-12))


def sidechain_duck(score, vo_mono, depth_db=3.4, attack=0.055, release=0.42):
    """Pull the score back under narration — the VO must always win."""
    env = np.abs(vo_mono)
    k = int(0.030 * SR)
    env = np.convolve(env, np.ones(k) / k, mode="same")
    peak = np.percentile(env, 99.5) + 1e-9
    norm = np.clip(env / peak, 0, 1) ** 0.8
    # one-pole smoothing, different time constants for opening and closing
    a_att = np.exp(-1.0 / (attack * SR))
    a_rel = np.exp(-1.0 / (release * SR))
    sm = np.zeros_like(norm)
    prev = 0.0
    for i in range(0, len(norm), 1):
        a = a_att if norm[i] > prev else a_rel
        prev = a * prev + (1 - a) * norm[i]
        sm[i] = prev
    duck = 10 ** ((-depth_db * sm) / 20.0)
    return score * duck[:, None]


def main():
    os.makedirs(STEM_DIR, exist_ok=True)
    lock = json.load(open(os.path.join(HERE, "voice-lock.json")))
    total = float(lock["duration_s"])
    n = int(round(total * SR))
    print(f"[sound] timeline {total:.3f}s / {n} samples @ {SR}")

    vo = build_vo(total, lock)
    amb = build_ambience(total)
    fx = build_foley(total)
    sc = build_score(total)

    stems = {"vo": vo.out(), "amb": amb.out(), "foley": fx.out(), "score": sc.out()}

    # ---- balance by measurement: every stem is driven to an explicit target RMS.
    # These ratios are the design: the voice is 17 dB over the room and 13 dB over the score.
    TARGET_RMS = {"vo": -20.0, "amb": -37.5, "score": -33.0, "foley": -30.5}

    def drive(sig, target_db, ceiling=0.92):
        cur = db(rms(sig))
        sig = sig * (10 ** ((target_db - cur) / 20.0))
        p = np.max(np.abs(sig))
        if p > ceiling:
            sig = sig * (ceiling / p)
        return sig

    for name, target in TARGET_RMS.items():
        stems[name] = drive(stems[name], target)
        print(f"[stem] {name:6s} rms {db(rms(stems[name])):6.1f} dBFS  peak {db(np.max(np.abs(stems[name]))):6.1f}")

    # foley: keep the transients, tame the body (soft knee)
    f = stems["foley"]
    stems["foley"] = np.sign(f) * (np.abs(f) ** 0.86) * (10 ** (db(rms(f)) / 20.0)) ** 0.14

    # ---- the score drops away in the "no warning light" silence, on purpose
    g = np.ones(sc.n)
    i0, i1, ramp = int(36.35 * SR), int(42.15 * SR), int(0.9 * SR)
    g[i0:i0 + ramp] = np.linspace(1, 0.10, ramp)
    g[i0 + ramp:i1] = 0.10
    g[i1:i1 + ramp] = np.linspace(0.10, 1, ramp)
    stems["score"] *= g[:, None]

    # duck the score under the narration
    before = db(rms(stems["score"]))
    stems["score"] = sidechain_duck(stems["score"], stems["vo"].mean(axis=1), depth_db=4.5)
    stems["score"] *= 10 ** ((before - db(rms(stems["score"]))) / 20.0)

    mix = sum(stems.values())
    # ---- bus glue: gentle saturation, subtractive top end, sub cleanup
    mix = np.tanh(mix * 1.10) / 1.10
    mix = hp(hp(mix.T, 30, 2).T, 30, 2).T
    b, a = signal.butter(2, 9000 / (SR / 2), "low")
    mix = signal.lfilter(b, a, mix.T).T * 0.30 + mix * 0.70      # tame tick sizzle above 9 k
    # presence dip so the narration's consonants own 2-4 kHz
    bb, ab = signal.butter(2, [2200 / (SR / 2), 4200 / (SR / 2)], "band")
    presence = signal.lfilter(bb, ab, mix, axis=0)
    mix = mix - 0.22 * presence
    mix = peak_normalise(mix, 0.95)
    for name, s_ in stems.items():
        sf.write(os.path.join(STEM_DIR, f"{name}.wav"), s_.astype(np.float32), SR)

    raw = os.path.join(OUT_DIR, "mix_raw.wav")
    mix = np.ascontiguousarray(mix if mix.shape[0] > mix.shape[1] else mix.T, dtype=np.float32)
    sf.write(raw, mix, SR)

    # ---- two-pass EBU R128 to -14.59 LUFS / -1.0 dBTP
    ffmpeg = None
    for root, _d, files in os.walk("/tmp/py"):
        for f in files:
            if f.startswith("ffmpeg-linux") and os.access(os.path.join(root, f), os.X_OK):
                ffmpeg = os.path.join(root, f)
                break
        if ffmpeg:
            break
    assert ffmpeg, "ffmpeg missing"
    target_i, target_tp, target_lra = -14.59, -1.0, 9.0

    p1 = subprocess.run([ffmpeg, "-hide_banner", "-nostats", "-i", raw,
                         "-af", f"loudnorm=I={target_i}:TP={target_tp}:LRA={target_lra}:print_format=json",
                         "-f", "null", "-"], capture_output=True, text=True)
    js = p1.stderr[p1.stderr.rindex("{"):p1.stderr.rindex("}") + 1]
    m = json.loads(js)
    print(f"[loudnorm pass1] I={m['input_i']} TP={m['input_tp']} LRA={m['input_lra']}")

    filt = (f"loudnorm=I={target_i}:TP={target_tp}:LRA={target_lra}"
            f":measured_I={m['input_i']}:measured_TP={m['input_tp']}"
            f":measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}"
            f":offset={m['target_offset']}:linear=true")
    master = os.path.join(OUT_DIR, "master.wav")
    subprocess.run([ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-i", raw,
                    "-af", filt, "-ar", str(SR), "-ac", "2", "-c:a", "pcm_f32le", master], check=True)

    p2 = subprocess.run([ffmpeg, "-hide_banner", "-nostats", "-i", master,
                         "-af", f"loudnorm=I={target_i}:TP={target_tp}:LRA={target_lra}:print_format=json",
                         "-f", "null", "-"], capture_output=True, text=True)
    j2 = p2.stderr[p2.stderr.rindex("{"):p2.stderr.rindex("}") + 1]
    m2 = json.loads(j2)
    print(f"[master] I={m2['input_i']} LUFS  TP={m2['input_tp']} dBTP  LRA={m2['input_lra']}  -> {master}")

    # verification report
    y, _ = sf.read(master, dtype="float32")
    rep = {
        "duration_s": round(len(y) / SR, 3),
        "lufs_i": float(m2["input_i"]),
        "true_peak_dbtp": float(m2["input_tp"]),
        "lra": float(m2["input_lra"]),
        "rms_dbfs": round(db(rms(y)), 2),
        "max_abs": round(float(np.max(np.abs(y))), 4),
        "dc_offset": round(float(np.mean(y)), 6),
        "stems": {k: {"rms_dbfs": round(db(rms(v)), 2)} for k, v in stems.items()},
    }
    json.dump(rep, open(os.path.join(OUT_DIR, "sound_report.json"), "w"), indent=1)
    print(json.dumps(rep, indent=1))


if __name__ == "__main__":
    main()
