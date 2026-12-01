#!/usr/bin/env python3
"""
Hour Market V18 — Sound Design Compiler
=======================================
The missing module. V17.1's "master audio" was a single flat voice WAV muxed under
picture: no room tone, no bed, no ducking, no cue sheet, no level automation, 7.70 s
of true digital silence at the tail, a boxy 180-320 Hz resonance that reads as
"radio buzzing", and a presence band 7.7 dB below the low band.

This compiler builds a real mix from four layers, all frame-locked to the picture:

  1. VOICE   — repaired (high-pass, low-mid cut, presence lift, denoise, 3:1 comp)
  2. ROOM    — constant room tone, so the mix never drops to true nothing
  3. BED     — hypnotic drone that shifts root per act, sidechain-ducked under VO
  4. CUE     — whoosh on every cut, riser into the two hits, transient+body+sub
               impacts, sub drop, sparkle chimes on the key words

Everything is synthesised in pure Python stdlib (no numpy anywhere on this box) and
mastered through ffmpeg loudnorm to -14 LUFS / -1.5 dBTP.

Usage:
  python3 projects/hour-market-v17/build_audio_hourmarket.py \
      --voice /tmp/hourmarket_audio_master.wav \
      --out /tmp/hourmarket_v18_master.wav
"""
import argparse
import json
import math
import os
import struct
import subprocess
import sys

SR = 48000
FPS = 30.0

# ------------------------------------------------------------------------------
# WAV I/O (stdlib only, float32 out)
# ------------------------------------------------------------------------------
def read_wav(path):
    with open(path, 'rb') as f:
        data = f.read()
    if data[:4] != b'RIFF' or data[8:12] != b'WAVE':
        raise ValueError(f'not a RIFF/WAVE file: {path}')
    pos = 12
    fmt = None
    payload = None
    while pos + 8 <= len(data):
        cid = data[pos:pos + 4]
        size = struct.unpack('<I', data[pos + 4:pos + 8])[0]
        body = data[pos + 8:pos + 8 + size]
        if cid == b'fmt ':
            fmt = body
        elif cid == b'data':
            payload = body
            break
        pos += 8 + size + (size & 1)
    if fmt is None or payload is None:
        raise ValueError('missing fmt/data chunk')
    tag, channels, rate, _brate, _align, bits = struct.unpack('<HHIIHH', fmt[:16])
    if tag == 0xFFFE and len(fmt) >= 40:
        tag = struct.unpack('<H', fmt[24:26])[0]
    if rate != SR:
        raise ValueError(f'expected {SR} Hz, got {rate} Hz')
    n = len(payload) // (channels * (bits // 8))
    left = [0.0] * n
    right = [0.0] * n
    if tag == 3 and bits == 32:
        vals = struct.unpack('<%df' % (n * channels), payload[:n * channels * 4])
        for i in range(n):
            left[i] = vals[i * channels]
            right[i] = vals[i * channels + 1] if channels > 1 else vals[i * channels]
    elif tag == 1 and bits == 24:
        step = channels * 3
        for i in range(n):
            b = i * step
            l = payload[b] | (payload[b + 1] << 8) | (payload[b + 2] << 16)
            if l & 0x800000:
                l -= 0x1000000
            left[i] = l / 8388607.0
            if channels > 1:
                b2 = b + 3
                r = payload[b2] | (payload[b2 + 1] << 8) | (payload[b2 + 2] << 16)
                if r & 0x800000:
                    r -= 0x1000000
                right[i] = r / 8388607.0
            else:
                right[i] = left[i]
    elif tag == 1 and bits == 16:
        vals = struct.unpack('<%dh' % (n * channels), payload[:n * channels * 2])
        for i in range(n):
            left[i] = vals[i * channels] / 32768.0
            right[i] = (vals[i * channels + 1] if channels > 1 else vals[i * channels]) / 32768.0
    else:
        raise ValueError(f'unsupported wav tag={tag} bits={bits}')
    return left, right


def write_wav_float(path, left, right):
    n = len(left)
    frames = bytearray()
    pack = struct.pack
    for i in range(n):
        frames += pack('<ff', left[i], right[i])
    byte_rate = SR * 2 * 4
    header = b'RIFF' + struct.pack('<I', 36 + len(frames)) + b'WAVE'
    header += b'fmt ' + struct.pack('<IHHIIHH', 16, 3, 2, SR, byte_rate, 2 * 4, 32)
    header += b'data' + struct.pack('<I', len(frames))
    with open(path, 'wb') as f:
        f.write(header + bytes(frames))


def write_wav_pcm24(path, left, right):
    n = len(left)
    frames = bytearray(n * 6)
    o = 0
    for i in range(n):
        for v in (left[i], right[i]):
            x = int(max(-8388608.0, min(8388607.0, round(v * 8388607.0))))
            if x < 0:
                x += 0x1000000
            frames[o] = x & 0xFF
            frames[o + 1] = (x >> 8) & 0xFF
            frames[o + 2] = (x >> 16) & 0xFF
            o += 3
    header = b'RIFF' + struct.pack('<I', 36 + len(frames)) + b'WAVE'
    header += b'fmt ' + struct.pack('<IHHIIHH', 16, 1, 2, SR, SR * 2 * 3, 2 * 3, 24)
    header += b'data' + struct.pack('<I', len(frames))
    with open(path, 'wb') as f:
        f.write(header + bytes(frames))


# ------------------------------------------------------------------------------
# DSP primitives
# ------------------------------------------------------------------------------
class Rand:
    """xorshift32 white noise — ~40x faster than random.uniform per sample."""
    __slots__ = ('s',)

    def __init__(self, seed=0x9E3779B9):
        self.s = seed & 0xFFFFFFFF or 1

    def nextf(self):
        s = self.s
        s ^= (s << 13) & 0xFFFFFFFF
        s ^= s >> 17
        s ^= (s << 5) & 0xFFFFFFFF
        self.s = s & 0xFFFFFFFF
        return (self.s / 2147483648.0) - 1.0


class Biquad:
    __slots__ = ('b0', 'b1', 'b2', 'a1', 'a2', 'z1', 'z2')

    def __init__(self):
        self.b0 = 1.0
        self.b1 = self.b2 = self.a1 = self.a2 = 0.0
        self.z1 = self.z2 = 0.0

    def lowpass(self, fc, q=0.7071):
        w = 2.0 * math.pi * fc / SR
        alpha = math.sin(w) / (2.0 * q)
        cw = math.cos(w)
        a0 = 1.0 + alpha
        self.b0 = ((1.0 - cw) / 2.0) / a0
        self.b1 = (1.0 - cw) / a0
        self.b2 = self.b0
        self.a1 = (-2.0 * cw) / a0
        self.a2 = (1.0 - alpha) / a0

    def highpass(self, fc, q=0.7071):
        w = 2.0 * math.pi * fc / SR
        alpha = math.sin(w) / (2.0 * q)
        cw = math.cos(w)
        a0 = 1.0 + alpha
        self.b0 = ((1.0 + cw) / 2.0) / a0
        self.b1 = (-(1.0 + cw)) / a0
        self.b2 = self.b0
        self.a1 = (-2.0 * cw) / a0
        self.a2 = (1.0 - alpha) / a0

    def bandpass(self, fc, q=1.2):
        w = 2.0 * math.pi * fc / SR
        alpha = math.sin(w) / (2.0 * q)
        cw = math.cos(w)
        a0 = 1.0 + alpha
        self.b0 = alpha / a0
        self.b1 = 0.0
        self.b2 = -alpha / a0
        self.a1 = (-2.0 * cw) / a0
        self.a2 = (1.0 - alpha) / a0

    def process(self, x):
        y = self.b0 * x + self.z1
        self.z1 = self.b1 * x - self.a1 * y + self.z2
        self.z2 = self.b2 * x - self.a2 * y
        return y


def buf(n):
    return [0.0] * n


def add_into(dest, src, at, gain=1.0):
    n = len(src)
    end = min(len(dest), at + n)
    if at < 0:
        src = src[-at:]
        at = 0
        end = min(len(dest), at + len(src))
    for i in range(at, end):
        dest[i] += src[i - at] * gain


def normalise_peak(buf_, target=1.0):
    peak = 0.0
    for v in buf_:
        a = v if v >= 0.0 else -v
        if a > peak:
            peak = a
    if peak <= 1e-9:
        return 0.0
    g = target / peak
    for i in range(len(buf_)):
        buf_[i] *= g
    return peak


def fade(buf_, in_ms=6.0, out_ms=40.0):
    ni = int(SR * in_ms / 1000.0)
    no = int(SR * out_ms / 1000.0)
    n = len(buf_)
    for i in range(min(ni, n)):
        buf_[i] *= i / ni
    for i in range(min(no, n)):
        buf_[n - 1 - i] *= i / no


# ------------------------------------------------------------------------------
# SFX generators
# ------------------------------------------------------------------------------
def whoosh(dur=0.46, f0=320.0, f1=2400.0, q=1.1, seed=1):
    """Noise through a swept band-pass, peak-landing envelope. Cuts sound 'cut'."""
    n = int(SR * dur)
    out = buf(n)
    rnd = Rand(seed)
    bp = Biquad()
    bp.bandpass(f0, q)
    peak_at = int(n * 0.62)
    for i in range(n):
        if i % 64 == 0:
            t = i / n
            fc = f0 * ((f1 / f0) ** t)
            bp.bandpass(fc, q)
        x = rnd.nextf()
        y = bp.process(x)
        if i < peak_at:
            env = (i / peak_at) ** 1.7
        else:
            env = math.exp(-(i - peak_at) / (n * 0.16))
        out[i] = y * env
    fade(out, 3.0, 25.0)
    normalise_peak(out, 1.0)
    return out


def impact(big=True, seed=7):
    """Transient click + body thump + deep sub. Size comes from contrast, not level."""
    dur = 1.5 if big else 0.9
    n = int(SR * dur)
    out = buf(n)
    rnd = Rand(seed)
    click_n = int(SR * 0.012)
    hp = Biquad()
    hp.highpass(1500.0, 0.8)
    for i in range(click_n):
        out[i] += hp.process(rnd.nextf()) * (1.0 - i / click_n) ** 2 * 0.55
    body_f0 = 210.0 if big else 260.0
    body_f1 = 96.0 if big else 140.0
    ph = 0.0
    for i in range(n):
        t = i / n
        f = body_f1 + (body_f0 - body_f1) * math.exp(-t * 9.0)
        ph += 2.0 * math.pi * f / SR
        env = math.exp(-t * (4.2 if big else 6.5))
        out[i] += math.sin(ph) * env * 0.75
    sub_f = 44.0 if big else 58.0
    ph2 = 0.0
    for i in range(n):
        t = i / n
        ph2 += 2.0 * math.pi * sub_f / SR
        env = math.exp(-t * (2.6 if big else 3.8)) * min(1.0, t * 60.0)
        out[i] += math.sin(ph2) * env * (0.95 if big else 0.6)
    for i in range(n):
        v = out[i]
        out[i] = math.tanh(v * 1.35) * 0.92
    fade(out, 0.5, 90.0)
    normalise_peak(out, 1.0)
    return out


def riser(dur=1.35, f0=180.0, f1=3200.0, seed=11):
    """Ends exactly on the hit — the peak must land frame-exact."""
    n = int(SR * dur)
    out = buf(n)
    rnd = Rand(seed)
    bp = Biquad()
    ph = 0.0
    for i in range(n):
        t = i / n
        if i % 32 == 0:
            bp.bandpass(f0 * ((f1 / f0) ** (t ** 0.8)), 2.4)
        noise = bp.process(rnd.nextf())
        f = 90.0 * ((14.0) ** (t ** 1.25))
        ph += 2.0 * math.pi * f / SR
        tone = math.sin(ph) * 0.35 + math.sin(ph * 2.0) * 0.12
        env = (t ** 2.4)
        out[i] = (noise * 0.9 + tone) * env
    fade(out, 30.0, 2.0)
    normalise_peak(out, 1.0)
    return out


def sub_drop(dur=1.1):
    n = int(SR * dur)
    out = buf(n)
    ph = 0.0
    for i in range(n):
        t = i / n
        f = 26.0 + 60.0 * math.exp(-t * 5.0)
        ph += 2.0 * math.pi * f / SR
        env = min(1.0, t * 24.0) * math.exp(-t * 3.0)
        out[i] = math.sin(ph) * env
    fade(out, 1.0, 60.0)
    normalise_peak(out, 1.0)
    return out


def chime(freq=1046.5, dur=1.2, seed=3):
    n = int(SR * dur)
    out = buf(n)
    partials = ((1.0, 1.0), (2.01, 0.45), (3.02, 0.22), (4.98, 0.09))
    for mult, amp in partials:
        ph = (seed * 0.37) % (2.0 * math.pi)
        inc = 2.0 * math.pi * freq * mult / SR
        decay = 3.2 + mult * 0.8
        for i in range(n):
            t = i / n
            out[i] += math.sin(ph) * math.exp(-t * decay) * amp
            ph += inc
    fade(out, 2.0, 120.0)
    normalise_peak(out, 1.0)
    return out


def drone(total_n, roots, chord_s=5.4):
    """Hypnotic sustained bed: root/fifth/octave voices, phase-continuous glides
    between roots so a chord change never clicks."""
    out = buf(total_n)
    voices = []
    for _ in range(3):
        voices.append([0.0, 0.0])  # phase, target inc
    rnd = Rand(21)
    # precompute per-sample frequency for each voice
    seg = int(SR * chord_s)
    ratios = (1.0, 1.5, 2.0)
    amps = (0.55, 0.28, 0.16)
    inc_now = [2.0 * math.pi * roots[0] * r / SR for r in ratios]
    for i in range(total_n):
        idx = min(len(roots) - 1, i // seg)
        tgt = [2.0 * math.pi * roots[idx] * r / SR for r in ratios]
        for v in range(3):
            inc_now[v] += (tgt[v] - inc_now[v]) * 0.0025
            voices[v][0] += inc_now[v]
        # slow tremolo keeps it breathing without a beat
        trem = 0.82 + 0.18 * math.sin(2.0 * math.pi * 0.11 * i / SR)
        s = 0.0
        for v in range(3):
            s += math.sin(voices[v][0]) * amps[v]
        s += rnd.nextf() * 0.006  # air
        out[i] = s * trem
    fade(out, 900.0, 1400.0)
    return out


def clink(freq=2400.0, dur=0.22, seed=5, brightness=1.0):
    """Thin glass on glass - the 700 jars on the shelving."""
    n = int(SR * dur)
    out = buf(n)
    rnd = Rand(seed)
    hp = Biquad()
    hp.highpass(1200.0, 0.7)
    for k, mult in enumerate((1.0, 2.31, 3.87, 5.42)):
        ph = (seed * 0.61 + k) % (2.0 * math.pi)
        inc = 2.0 * math.pi * freq * mult / SR
        amp = (0.55 / (k + 1)) * brightness
        for i in range(n):
            t = i / n
            out[i] += math.sin(ph) * math.exp(-t * (11.0 + k * 5.0)) * amp
            ph += inc
    for i in range(n):
        out[i] += hp.process(rnd.nextf()) * 0.10 * math.exp(-i / (SR * 0.006))
    fade(out, 0.6, 25.0)
    normalise_peak(out, 1.0)
    return out


def tick(freq=3100.0, dur=0.055, seed=9):
    """Escapement tick for the ceiling clock - the hero prop of the film."""
    n = int(SR * dur)
    out = buf(n)
    for k, mult in enumerate((1.0, 1.63, 2.94)):
        ph = (seed + k) * 1.7
        inc = 2.0 * math.pi * freq * mult / SR
        for i in range(n):
            t = i / n
            out[i] += math.sin(ph) * math.exp(-t * (70.0 + k * 40.0)) * (0.6 / (k + 1))
            ph += inc
    fade(out, 0.4, 12.0)
    normalise_peak(out, 1.0)
    return out


def paper(dur=0.42, seed=13):
    """Receipt / till-roll paper rustle."""
    n = int(SR * dur)
    out = buf(n)
    rnd = Rand(seed)
    bp = Biquad()
    hp = Biquad()
    hp.highpass(1800.0, 0.8)
    for i in range(n):
        if i % 40 == 0:
            bp.bandpass(3200.0 + 2600.0 * abs(rnd.nextf()), 2.6)
        t = i / n
        env = math.sin(math.pi * min(1.0, t * 1.15)) ** 1.3
        out[i] = hp.process(bp.process(rnd.nextf())) * env
    fade(out, 8.0, 40.0)
    normalise_peak(out, 1.0)
    return out


def scuff(dur=0.30, seed=17, weight=1.0):
    """Shoe on lino: low thud + fabric shuffle."""
    n = int(SR * dur)
    out = buf(n)
    rnd = Rand(seed)
    lp = Biquad()
    lp.lowpass(320.0 * weight, 0.8)
    bp = Biquad()
    bp.bandpass(900.0, 1.1)
    for i in range(n):
        t = i / n
        e_low = math.exp(-t * 26.0)
        e_his = math.exp(-t * 11.0) * 0.35
        out[i] = lp.process(rnd.nextf()) * e_low + bp.process(rnd.nextf()) * e_his
    fade(out, 3.0, 60.0)
    normalise_peak(out, 1.0)
    return out


def squeak(dur=0.34, seed=19):
    """Trolley wheel squeal - thin, off-centre, dies quickly."""
    n = int(SR * dur)
    out = buf(n)
    ph = 0.0
    ph2 = 0.0
    for i in range(n):
        t = i / n
        f = 1750.0 + 420.0 * math.sin(t * 7.0)
        ph += 2.0 * math.pi * f / SR
        ph2 += 2.0 * math.pi * f * 2.41 / SR
        env = math.sin(math.pi * t) ** 1.4
        out[i] = (math.sin(ph) * 0.7 + math.sin(ph2) * 0.25) * env
    fade(out, 6.0, 45.0)
    normalise_peak(out, 1.0)
    return out


def suction_pop(seed=23):
    """Jar lid releasing vacuum - the film's title object."""
    n = int(SR * 0.20)
    out = buf(n)
    rnd = Rand(seed)
    bp = Biquad()
    ph = 0.0
    for i in range(n):
        t = i / n
        if i % 32 == 0:
            bp.bandpass(420.0 * (1.0 - t * 0.7), 1.6)
        ph += 2.0 * math.pi * (150.0 * (1.0 - t * 0.55)) / SR
        out[i] = bp.process(rnd.nextf()) * math.exp(-t * 12.0) * 0.8 + math.sin(ph) * math.exp(-t * 20.0) * 0.5
    fade(out, 1.0, 30.0)
    normalise_peak(out, 1.0)
    return out


def shard_sparkle(dur=0.85, seed=29, count=14):
    """Shatter tail: tiny glass splinters scattering in 3D."""
    n = int(SR * dur)
    out = buf(n)
    rnd = Rand(seed)
    for c in range(count):
        f0 = 2600.0 + 5200.0 * abs(rnd.nextf())
        at = int(n * min(0.92, abs(rnd.nextf()) * 0.85))
        amp = 0.18 + 0.5 * abs(rnd.nextf())
        ln = int(SR * (0.05 + 0.12 * abs(rnd.nextf())))
        ph = rnd.nextf() * 6.28
        for i in range(ln):
            if at + i >= n:
                break
            t = i / ln
            out[at + i] += math.sin(ph) * math.exp(-t * 9.0) * amp
            ph += 2.0 * math.pi * f0 * (1.0 + 0.02 * math.sin(i * 0.01)) / SR
    normalise_peak(out, 1.0)
    return out


def coin_cluster(seed=31, count=5):
    """Coins on a formica counter - the one-dollar beat."""
    n = int(SR * 0.55)
    out = buf(n)
    rnd = Rand(seed)
    for c in range(count):
        f0 = 3100.0 + 3400.0 * abs(rnd.nextf())
        at = int(SR * 0.055 * c + SR * 0.01 * abs(rnd.nextf()))
        ln = int(SR * 0.16)
        ph = rnd.nextf() * 6.28
        for i in range(ln):
            if at + i >= n:
                break
            t = i / ln
            out[at + i] += math.sin(ph) * math.exp(-t * 22.0) * (0.5 + 0.5 * abs(rnd.nextf())) * 0.5
            ph += 2.0 * math.pi * f0 / SR
    normalise_peak(out, 1.0)
    return out


def gate_vacuum(channel, t0, t1, fade_ms=4.5):
    """Force mathematical silence inside [t0, t1] with click-free raised-cosine
    ramps. Borrowed from the Amphitheater V15 master: silence is a weapon, and it
    has to be exact — a band hovering at -40 dB is not silence, it is mud."""
    i0 = int(round(t0 * SR))
    i1 = int(round(t1 * SR))
    nf = max(8, int(round((fade_ms / 1000.0) * SR)))
    n = len(channel)
    for k in range(nf):
        if i0 - nf + k >= 0:
            g = 0.5 * (1.0 + math.cos(math.pi * k / nf))
            channel[i0 - nf + k] *= g
    for i in range(max(0, i0), min(n, i1)):
        channel[i] = 0.0
    for k in range(nf):
        if i1 + k < n:
            g = 0.5 * (1.0 - math.cos(math.pi * k / nf))
            channel[i1 + k] *= g


def room_tone(total_n, level=0.010):
    rnd = Rand(4242)
    lp = Biquad()
    lp.lowpass(2600.0, 0.6)
    hp = Biquad()
    hp.highpass(70.0, 0.7)
    out = buf(total_n)
    for i in range(total_n):
        out[i] = hp.process(lp.process(rnd.nextf())) * level
    return out


# ------------------------------------------------------------------------------
# Voice repair
# ------------------------------------------------------------------------------
VOICE_CHAIN = (
    'highpass=f=95:poles=2,'                       # kill rumble under the fundamental
    'equalizer=f=245:width_type=q:w=1.05:g=-5.4,'  # the 180-320 Hz boxy peak = "buzz"
    'equalizer=f=520:width_type=q:w=1.6:g=-2.6,'   # cardboard mid
    'equalizer=f=3100:width_type=q:w=1.35:g=+5.4,' # presence / intelligibility
    'equalizer=f=6200:width_type=q:w=2.2:g=+1.6,'  # air
    'equalizer=f=8800:width_type=q:w=2.0:g=-2.4,'  # de-harsh
    'afftdn=nf=-30:tn=1,'                          # broadband hiss / radio hash
    'acompressor=threshold=-21dB:ratio=3:attack=6:release=150:makeup=3.5,'  # steady level
    'alimiter=limit=0.93:level=false'
)


def repair_voice(src, dst, ffmpeg):
    cmd = [ffmpeg, '-hide_banner', '-v', 'error', '-y', '-i', src,
           '-af', VOICE_CHAIN, '-c:a', 'pcm_f32le', dst]
    subprocess.run(cmd, check=True)
    return dst


# ------------------------------------------------------------------------------
# Measurement helpers (ffmpeg-based: no numpy, no ffprobe on this box)
# ------------------------------------------------------------------------------
def _parse_ebur128(stderr_text):
    """ffmpeg ebur128 prints a Summary block; the running lines before it are
    partial windows, so only the summary counts."""
    lufs = tp = lra = None
    in_summary = False
    for line in stderr_text.splitlines():
        t = line.strip()
        if t.endswith('Summary:'):
            in_summary = True
            continue
        if not in_summary:
            continue
        if t.startswith('I:'):
            lufs = float(t.split()[1])
        elif t.startswith('LRA:'):
            lra = float(t.split()[1])
        elif t.startswith('Peak:'):
            tp = float(t.split()[1])
    return {'lufs': lufs, 'tp': tp, 'lra': lra}


def measure(path, ffmpeg):
    out = subprocess.run([ffmpeg, '-hide_banner', '-nostats', '-i', path,
                          '-af', 'ebur128=peak=true', '-f', 'null', '-'],
                         capture_output=True, text=True).stderr
    return _parse_ebur128(out)


def band_rms(path, ffmpeg, freqs):
    res = {}
    for label, (f, w) in freqs.items():
        if f is None:
            af = 'anull'
        else:
            af = f'bandpass=f={f}:width_type=q:w={w}'
        out = subprocess.run([ffmpeg, '-hide_banner', '-nostats', '-i', path,
                              '-af', f'{af},astats=metadata=1:reset=0', '-f', 'null', '-'],
                             capture_output=True, text=True).stderr
        for line in out.splitlines():
            if 'RMS level dB' in line:
                res[label] = float(line.split(':')[-1])
                break
    return res


def window_sweep(path, ffmpeg, win=4.0, dur=36.0):
    vals = []
    t = 0.0
    while t + win <= dur + 0.001:
        out = subprocess.run([ffmpeg, '-hide_banner', '-nostats', '-ss', f'{t:.2f}', '-t', f'{win}',
                              '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'],
                             capture_output=True, text=True).stderr
        vals.append(_parse_ebur128(out)['lufs'])
        t += win
    return vals


# ------------------------------------------------------------------------------
# Main
# ------------------------------------------------------------------------------
def find_ffmpeg(explicit):
    if explicit:
        return explicit
    cands = ['/tmp/bin/ffmpeg']
    binroot = '/tmp/py/imageio_ffmpeg/binaries'
    if os.path.isdir(binroot):
        for name in sorted(os.listdir(binroot)):
            if name.startswith('ffmpeg'):
                cands.append(os.path.join(binroot, name))
    for c in cands:
        if os.path.exists(c) and os.access(c, os.X_OK):
            return c
    return 'ffmpeg'

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--voice', default='/tmp/hourmarket_audio_master.wav')
    ap.add_argument('--lock', default='projects/hour-market-v17/voice-lock-hourmarket-v17.json')
    ap.add_argument('--out', default='/tmp/hourmarket_v18_master.wav')
    ap.add_argument('--work', default='/tmp/hm18')
    ap.add_argument('--ffmpeg', default='')
    args = ap.parse_args()
    args.ffmpeg = find_ffmpeg(args.ffmpeg)
    os.makedirs(args.work, exist_ok=True)

    lock = json.load(open(args.lock))
    shots = lock['shots']
    total_s = float(lock['duration_s'])
    total_n = int(SR * total_s)
    fps = float(lock.get('fps', FPS))
    cut_frames = [s['f1'] for s in shots[:-1]]
    shatter_f = int(lock.get('shatter_f', 466))
    dawn_f = int(lock.get('dawn_f', 771))
    sacred = lock.get('sacred_vacuum_window_s', [33.8, 34.04])
    print(f'[sd] {total_s:.2f}s  cuts={cut_frames}  shatter={shatter_f}  dawn={dawn_f}')

    # 1. voice ---------------------------------------------------------------
    keep_voice = os.path.join(args.work, 'voice_repaired.wav')
    repair_voice(args.voice, keep_voice, args.ffmpeg)
    vl, vr = read_wav(keep_voice)
    if len(vl) < total_n:
        vl = vl + [0.0] * (total_n - len(vl))
        vr = vr + [0.0] * (total_n - len(vr))
    vl, vr = vl[:total_n], vr[:total_n]
    print('[sd] voice repaired')

    # 2. layers --------------------------------------------------------------
    mixL = buf(total_n)
    mixR = buf(total_n)

    # room tone — never true silence
    rt = room_tone(total_n)
    add_into(mixL, rt, 0, 1.0)
    add_into(mixR, rt, 0, 0.94)

    # bed — hypnotic drone, roots drop as the film darkens
    roots = [110.0, 110.0, 98.0, 98.0, 87.31, 87.31, 110.0]
    bed = drone(total_n, roots, chord_s=5.2)
    normalise_peak(bed, 1.0)
    # duck the bed under the voice: fast attack, slow release
    duck = buf(total_n)
    env = 0.0
    atk = 0.010
    rel = 0.55
    a_co = math.exp(-1.0 / (atk * SR))
    r_co = math.exp(-1.0 / (rel * SR))
    for i in range(total_n):
        v = abs(vl[i]) + abs(vr[i])
        if v > env:
            env = v + (env - v) * a_co
        else:
            env = v + (env - v) * r_co
        # 0 dB when quiet, -11 dB when the voice is loud
        d = min(1.0, max(0.0, (env - 0.02) / 0.16))
        duck[i] = 1.0 - 0.72 * d
    outro_in = 28.40
    outro_peak = 30.20
    loop_duck = 35.30
    for i in range(total_n):
        t = i / SR
        # the voice owns the first 28 s; after it leaves, the bed takes the room
        if t <= outro_in:
            base = 0.16
        elif t <= outro_peak:
            base = 0.16 + (0.46 - 0.16) * ((t - outro_in) / (outro_peak - outro_in))
        elif t <= loop_duck:
            base = 0.46
        else:
            base = 0.46 * max(0.0, 1.0 - (t - loop_duck) / 0.55) + 0.14
        g = duck[i] * base
        mixL[i] += bed[i] * g
        mixR[i] += bed[i] * g * 0.97
    print('[sd] bed + room tone placed')

    # 3. cue sheet -----------------------------------------------------------
    def frame_to_n(f):
        return int(round(f / fps * SR))

    # whoosh 15 ms BEFORE every cut, peak on the cut
    for k, f in enumerate(cut_frames):
        w = whoosh(0.46, 300.0 + 40.0 * (k % 4), 2200.0 + 220.0 * (k % 5), 1.05, seed=100 + k)
        add_into(mixL, w, frame_to_n(f) - int(0.015 * SR), 0.30)
        add_into(mixR, w, frame_to_n(f) - int(0.012 * SR), 0.28)

    # risers into the two hero hits, peak frame-exact
    for f, amp, dur in ((shatter_f, 0.34, 1.45), (dawn_f, 0.26, 1.20)):
        r = riser(dur, 170.0, 3100.0, seed=f)
        add_into(mixL, r, frame_to_n(f) - len(r), amp)
        add_into(mixR, r, frame_to_n(f) - len(r), amp * 0.95)

    # impacts: the two hero hits plus soft ticks on the first cut and the open
    hits = [(shatter_f, True, 0.62), (dawn_f, True, 0.50),
            (cut_frames[1], False, 0.24), (cut_frames[-1], False, 0.20)]
    for f, big, amp in hits:
        im = impact(big, seed=f)
        n0 = frame_to_n(f)
        add_into(mixL, im, n0, amp)
        add_into(mixR, im, n0, amp)
    # terminal slam lands 40 ms AFTER the sacred vacuum window closes — the vacuum
    # is a weapon (contrast), so nothing may exist inside it
    slam = impact(True, seed=999)
    slam_at = int((sacred[1] + 0.04) * SR)
    add_into(mixL, slam, slam_at, 0.55)
    add_into(mixR, slam, slam_at, 0.55)

    # sub drop under the "for free" realisation
    sd_word = None
    for tok in lock['word_tokens']:
        if tok['w'].upper().strip('.,!?') == 'FREE':
            sd_word = tok['t0']
            break
    if sd_word is not None:
        sd = sub_drop(1.2)
        add_into(mixL, sd, int(sd_word * SR), 0.34)
        add_into(mixR, sd, int(sd_word * SR), 0.34)

    # sparkle chimes on the words that carry the story
    accents = {'BILLIONAIRE': 1046.5, 'LAUGHED': 1318.5, 'ABSOLUTELY': 1174.7,
               'SCROLL': 987.8, 'INSTAGRAM': 1046.5, 'FREE': 1396.9,
               'GIVING': 1174.7, 'BACK': 880.0}
    for tok in lock['word_tokens']:
        w = tok['w'].upper().strip('.,!?')
        if w in accents:
            c = chime(accents[w], 1.15, seed=len(w))
            n0 = int(tok['t0'] * SR)
            add_into(mixL, c, n0, 0.085)
            add_into(mixR, c, n0 + 37, 0.080)
    print('[sd] cue sheet placed')

    # ------------------------------------------------------------------
    # PER-OBJECT FOLEY (Amphitheater V15 discipline): every prop that moves on
    # screen gets its own designed sound, its own pan and its own decay — not a
    # generic whoosh. This is what separates "sound under picture" from "a place".
    # ------------------------------------------------------------------
    shot_at = {sh['id']: sh['f0'] / fps for sh in shots}
    soundtrack = []
    rr = Rand(777)

    # ceiling clock — hero prop: escapement tick every second, tick/tock, slightly
    # off-centre so it never sits on top of the voice
    for sec in range(0, 36):
        f = 2950.0 if sec % 2 == 0 else 3450.0
        tk = tick(f, 0.055, seed=40 + sec)
        n0 = int(sec * SR + 0.35 * SR)
        add_into(mixL, tk, n0, 0.085)
        add_into(mixR, tk, n0 + 19, 0.078)
    soundtrack.append('clock ticks x36')

    # shelf jars: small glass touches across the aisles, scattered and panned
    pan_step = 0
    t_cur = 0.9
    while t_cur < 27.5:
        t_cur += 2.15 + 1.35 * abs(rr.nextf())
        if t_cur >= 27.5:
            break
        c = clink(2100.0 + 1500.0 * abs(rr.nextf()), 0.2, seed=int(t_cur * 100))
        pan = 0.35 * (1 if pan_step % 2 == 0 else -1)
        n0 = int(t_cur * SR)
        add_into(mixL, c, n0, 0.055 * (1.0 - 0.5 * max(0.0, pan)))
        add_into(mixR, c, n0 + 14, 0.055 * (1.0 + 0.5 * min(0.0, pan)))
        pan_step += 1
    soundtrack.append('jar clinks')

    # receipt hall: till roll unspooling through S07
    for t_p in (shot_at['S07'] + 0.25, shot_at['S07'] + 0.95, shot_at['S07'] + 1.75):
        add_into(mixL, paper(0.42, seed=int(t_p * 10)), int(t_p * SR), 0.10)
        add_into(mixR, paper(0.42, seed=int(t_p * 10) + 1), int(t_p * SR) + 31, 0.095)
    soundtrack.append('receipt paper')

    # shoppers: shoe scuffs on lino, wandering, never on the beat
    for k, t_s in enumerate((2.6, 5.1, 7.8, 11.4, 14.2, 17.6, 20.9, 24.4)):
        sc = scuff(0.30, seed=90 + k, weight=0.9 + 0.3 * abs(rr.nextf()))
        n0 = int(t_s * SR)
        side = 1 if k % 2 else -1
        add_into(mixL, sc, n0, 0.075 * (1.0 - 0.3 * max(0, side)))
        add_into(mixR, sc, n0 + 23, 0.075 * (1.0 + 0.3 * min(0, side)))
    soundtrack.append('footsteps')

    # trolley wheel squeals, twice
    for k, t_q in enumerate((6.55, 21.2)):
        add_into(mixL, squeak(0.34, seed=120 + k), int(t_q * SR), 0.045)
        add_into(mixR, squeak(0.34, seed=121 + k), int(t_q * SR) + 40, 0.042)
    soundtrack.append('trolley squeaks')

    # the hero jar: vacuum release at the moment the seal breaks
    add_into(mixL, suction_pop(51), int(shot_at['S05'] * SR), 0.13)
    add_into(mixR, suction_pop(52), int(shot_at['S05'] * SR) + 12, 0.125)
    soundtrack.append('jar vacuum pop')

    # one dollar: coins on formica
    for tok in lock['word_tokens']:
        if tok['w'].upper().strip('.,!?') in ('DOLLAR', 'ONE'):
            add_into(mixL, coin_cluster(61), int(tok['t0'] * SR), 0.075)
            add_into(mixR, coin_cluster(62), int(tok['t0'] * SR) + 17, 0.072)
            break
    soundtrack.append('coins')

    # the shatter itself: a 14-splinter glass tail riding the impact at f466
    sh = shard_sparkle(0.85, seed=71)
    add_into(mixL, sh, frame_to_n(shatter_f) + int(0.03 * SR), 0.16)
    add_into(mixR, sh, frame_to_n(shatter_f) + int(0.05 * SR), 0.15)
    soundtrack.append('shatter splinters')

    print(f'[sd] foley: {", ".join(soundtrack)}')

    # the market clock: a soft tick once a second through the outro, so the last
    # act breathes instead of flat-lining into the loop point
    tick_src = chime(2217.0, 0.09, seed=17)
    n_tick = int(SR * 0.09)
    tick_buf = tick_src[:n_tick]
    for k in range(int(29.0), 36):
        n0 = int(k * SR)
        add_into(mixL, tick_buf, n0, 0.045)
        add_into(mixR, tick_buf, n0 + 23, 0.042)

    # 4. mix + master --------------------------------------------------------
    for i in range(total_n):
        mixL[i] += vl[i]
        mixR[i] += vr[i]
    # VACUUM GATES — mathematically silent windows, raised-cosine ramps (Amphitheater law)
    vac_windows = []
    if lock.get('vacuum_window_s'):
        vac_windows.append(tuple(lock['vacuum_window_s']))
    if lock.get('sacred_vacuum_window_s'):
        vac_windows.append(tuple(lock['sacred_vacuum_window_s']))
    for (v0, v1) in vac_windows:
        gate_vacuum(mixL, v0, v1, 4.5)
        gate_vacuum(mixR, v0, v1, 4.5)
    print(f'[sd] vacuum windows forced silent: {[(round(a, 2), round(b, 2)) for a, b in vac_windows]}')

    # LOOP-SEAM micro-fade (6 ms both ends) so the picture loop is click-free
    n_seam = int(SR * 0.006)
    for i in range(n_seam):
        g = i / n_seam
        mixL[i] *= g
        mixR[i] *= g
        mixL[total_n - 1 - i] *= g
        mixR[total_n - 1 - i] *= g

    # soft-clip safety on the bus, then let ffmpeg do the loudness normalisation
    for i in range(total_n):
        mixL[i] = math.tanh(mixL[i] * 1.02)
        mixR[i] = math.tanh(mixR[i] * 1.02)
    premix = os.path.join(args.work, 'premix.wav')
    write_wav_float(premix, mixL, mixR)
    print(f'[sd] premix written -> {premix}')

    pre_master = os.path.join(args.work, 'master_prelimiter.wav')
    subprocess.run([args.ffmpeg, '-hide_banner', '-v', 'error', '-y', '-i', premix,
                    '-af', 'loudnorm=I=-14:TP=-1.5:LRA=9,alimiter=limit=0.841:level=false',
                    '-c:a', 'pcm_s24le', '-ar', str(SR), pre_master], check=True)

    # alimiter smears its look-ahead gain envelope across the vacuum windows and
    # refills silence with programme material (measured: 0.000e+00 -> 3.3e-02 peak).
    # The Amphitheater V15 master solved this the same way: re-zero AFTER the limiter.
    ml, mr = read_wav(pre_master)
    for (v0, v1) in vac_windows:
        gate_vacuum(ml, v0, v1, 4.5)
        gate_vacuum(mr, v0, v1, 4.5)
    for i in range(n_seam):
        g = i / n_seam
        ml[i] *= g
        mr[i] *= g
        ml[total_n - 1 - i] *= g
        mr[total_n - 1 - i] *= g
    write_wav_pcm24(args.out, ml, mr)
    print(f'[sd] master -> {args.out} (vacuum re-zeroed after the limiter)')

    # 5. report --------------------------------------------------------------
    freqs = {'sub': (45, 1.0), 'low_60_250': (150, 0.7), 'mid': (900, 1.2),
             'presence_2_5k': (3100, 1.2), 'hiss_8k': (8000, 1.5)}
    before = {'lufs': measure(args.voice, args.ffmpeg), 'bands': band_rms(args.voice, args.ffmpeg, freqs)}
    after = {'lufs': measure(args.out, args.ffmpeg), 'bands': band_rms(args.out, args.ffmpeg, freqs)}
    sweep = window_sweep(args.out, args.ffmpeg)
    # voice-only balance: the "presence under low band" defect must be judged on
    # the voice stem, not on the full mix (the mix adds sub/bed energy by design).
    voice_before = band_rms(args.voice, args.ffmpeg, freqs)
    voice_after = band_rms(keep_voice, args.ffmpeg, freqs)
    gap_before = round(voice_before['presence_2_5k'] - voice_before['low_60_250'], 2)
    gap_after = round(voice_after['presence_2_5k'] - voice_after['low_60_250'], 2)
    sil = subprocess.run([args.ffmpeg, '-hide_banner', '-nostats', '-i', args.out,
                          '-af', 'silencedetect=-45dB:d=0.30', '-f', 'null', '-'],
                         capture_output=True, text=True).stderr
    true_silences = [ln.strip() for ln in sil.splitlines() if 'silence_start' in ln]
    report = {
        'before': before,
        'after': after,
        'sweep_4s': sweep,
        'sweep_range_db': round(max(v for v in sweep if v) - min(v for v in sweep if v), 2) if sweep else None,
        'duration_s': total_s,
        'voice_balance': {'before': voice_before, 'after': voice_after,
                          'presence_minus_low_before_db': gap_before,
                          'presence_minus_low_after_db': gap_after},
        'silence_events_over_0_3s': len(true_silences),
        'layers': {'room_tone': True, 'bed': True, 'cuts': len(cut_frames), 'impacts': len(hits) + 1,
                   'chimes': supported_chimes(lock, accents), 'risers': 2, 'sub_drop': sd_word is not None},
    }
    print('\n=== SOUND DESIGN REPORT ===')
    print(f"integrated   before {before['lufs']['lufs']} LUFS / {before['lufs']['tp']} dBTP / LRA {before['lufs']['lra']}"
          f"   ->   after {after['lufs']['lufs']} LUFS / {after['lufs']['tp']} dBTP / LRA {after['lufs']['lra']}")
    for k in freqs:
        print(f"  {k:<14} before {before['bands'].get(k):>7.1f} dB   after {after['bands'].get(k):>7.1f} dB")
    print(f"  voice-only presence-minus-low: {gap_before:+.1f} dB -> {gap_after:+.1f} dB (target >= -3.0)")
    print(f"  4s-window sweep: {sweep}  (range {report['sweep_range_db']} dB)")
    print(f"  silence events > 0.30 s in master: {len(true_silences)}")
    for (v0, v1) in vac_windows:
        a = int(round(v0 * SR))
        b = int(round(v1 * SR))
        l, r = ml, mr
        acc = 0.0
        for i in range(a, min(b, len(l))):
            acc += l[i] * l[i] + r[i] * r[i]
        rms = math.sqrt(acc / max(1, (min(b, len(l)) - a) * 2))
        print(f"  vacuum [{v0:.2f}..{v1:.2f}]s RMS: {rms:.3e} (target 0.000e+00)")
    with open(os.path.join(args.work, 'sound_design_report.json'), 'w') as f:
        json.dump(report, f, indent=2)
    print(f"[sd] report -> {os.path.join(args.work, 'sound_design_report.json')}")


def supported_chimes(lock, accents):
    n = 0
    for tok in lock['word_tokens']:
        if tok['w'].upper().strip('.,!?') in accents:
            n += 1
    return n


if __name__ == '__main__':
    sys.exit(main())
