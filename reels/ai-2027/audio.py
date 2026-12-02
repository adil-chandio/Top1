"""Score + sound design for the AI-2027 reel, synthesised from scratch.

Design notes (v3, after the "echo / not cinematic" feedback):
  * the voice is 100% dry, centre, with no reverb and no delay at all;
  * space comes from a single short room on the music bed and short filtered
    ping-pong throws on a handful of SFX - never a wash over everything;
  * every hit is layered (sub sweep + body + crack + debris/tail) and panned
    to where the thing is on screen, which is what makes an impact read as
    "designed" instead of as a beep;
  * the music ducks under the voice and pumps against the kick, so the low end
    stays tight instead of turning into mud.

Reads audio/vo.wav + audio/cues.json, writes audio/mix.wav.
"""
import json

import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from scipy import signal

SR = 48000
C = json.load(open('audio/cues.json'))
DUR = C['dur']
N = int((DUR + .5) * SR)
rng = np.random.default_rng(11)

SH = {s['name']: s['s'] for s in C['shots']}
EV = C['events']
VO_END = C['vo_end']
BEAT = 60 / 104

MUS = np.zeros(N)          # mono score
SUB = np.zeros(N)          # mono sub-bus
SFX = np.zeros((N, 2))     # stereo designed fx


# ------------------------------------------------------------------ basics
def T(n):
    return np.arange(n) / SR


def place(buf, x, at, g=1.0, pan=0.0):
    i = int(round(at * SR))
    if i < 0:
        x = x[-i:]
        i = 0
    if i >= len(buf) or len(x) == 0:
        return
    n = min(len(x), len(buf) - i)
    th = (pan + 1) * np.pi / 4
    buf[i:i + n, 0] += x[:n] * g * np.cos(th)
    buf[i:i + n, 1] += x[:n] * g * np.sin(th)


def place_m(buf, x, at, g=1.0):
    i = int(round(at * SR))
    if i < 0:
        x, i = x[-i:], 0
    if i >= len(buf):
        return
    n = min(len(x), len(buf) - i)
    buf[i:i + n] += x[:n] * g


def bp(x, lo, hi, o=2):
    b, a = signal.butter(o, [lo / (SR / 2), min(hi / (SR / 2), .99)], 'band')
    return signal.lfilter(b, a, x)


def lp(x, f, o=2):
    b, a = signal.butter(o, min(f / (SR / 2), .99), 'low')
    return signal.lfilter(b, a, x)


def hp(x, f, o=2):
    b, a = signal.butter(o, max(f / (SR / 2), .0001), 'high')
    return signal.lfilter(b, a, x)


def expdec(n, tau):
    return np.exp(-T(n) / tau)


def fade(x, a=.002, d=.01):
    n = len(x)
    e = np.ones(n)
    na, nd = max(1, int(a * SR)), max(1, int(d * SR))
    e[:na] = np.linspace(0, 1, na)
    e[-nd:] = np.linspace(1, 0, nd)
    return x * e


def midi(m):
    return 440 * 2 ** ((m - 69) / 12)


def norm(x, p=1.0):
    return x / (np.max(np.abs(x)) + 1e-9) * p


# ------------------------------------------------------------------ drums
def kick(dur=.5, f0=128, f1=46, punch=1.0):
    n = int(dur * SR)
    t = T(n)
    f = f1 + (f0 - f1) * np.exp(-t * 30)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 6.5)
    click = bp(rng.standard_normal(n), 1800, 6500) * expdec(n, .0035) * .55
    snap = lp(rng.standard_normal(n), 300) * expdec(n, .028) * .35
    return fade(norm(body + click + snap, 1.0) * punch, .001, .02)


def snare(dur=.3):
    n = int(dur * SR)
    t = T(n)
    tone = (np.sin(2 * np.pi * 186 * t) + .5 * np.sin(2 * np.pi * 292 * t)) * expdec(n, .05)
    nz = bp(rng.standard_normal(n), 1300, 7800) * expdec(n, .075)
    return fade(norm(tone * .55 + nz, 1.0) * .85, .001, .02)


def clap():
    n = int(.26 * SR)
    out = np.zeros(n)
    for k in range(4):
        seg = bp(rng.standard_normal(int(.06 * SR)), 950, 5600) * expdec(int(.06 * SR), .012 + k * .004)
        i = int(k * .0135 * SR)
        out[i:i + len(seg)] += seg
    out += bp(rng.standard_normal(n), 800, 5200) * expdec(n, .085) * .55
    return fade(norm(out, 1.0) * .8, .001, .03)


def hat(open_=False):
    d = .30 if open_ else .085
    n = int(d * SR)
    x = hp(rng.standard_normal(n), 8200, 3) * expdec(n, .13 if open_ else .026)
    return fade(norm(x, 1.0), .0008, .02)


def tom(f=110, dur=.55):
    n = int(dur * SR)
    t = T(n)
    f2 = f * (.72 + .3 * np.exp(-t * 12))
    x = np.sin(2 * np.pi * np.cumsum(f2) / SR) * expdec(n, .16)
    x += bp(rng.standard_normal(n), 400, 2600) * expdec(n, .018) * .4
    return fade(norm(x, 1.0), .002, .05)


# ------------------------------------------------------------------ tonal
def bass(f, dur, bright=.35):
    n = int(dur * SR)
    t = T(n)
    sub = np.sin(2 * np.pi * f * t)
    saw = 2 * ((f * t) % 1) - 1
    x = sub * .85 + lp(saw, 220 + 900 * bright) * .5
    e = np.minimum(1, t / .008) * np.exp(-t * 2.2) * np.minimum(1, (dur - t) / .03)
    return x * e


def pluck(f, dur=.45, bright=.5):
    n = int(dur * SR)
    p = max(2, int(SR / f))
    buf = rng.uniform(-1, 1, p)
    out = np.empty(n)
    damp = .9965 - .004 * (1 - bright)
    for i in range(n):
        out[i] = buf[i % p]
        buf[i % p] = .5 * (buf[i % p] + buf[(i + 1) % p]) * damp
    return fade(bp(out, 260 + 700 * bright, 2600 + 4200 * bright) * expdec(n, dur * .5), .001, .03)


def marimba(f, dur=.9, g=1.0):
    n = int(dur * SR)
    t = T(n)
    x = (np.sin(2 * np.pi * f * t) * expdec(n, .32)
         + .45 * np.sin(2 * np.pi * f * 3.93 * t) * expdec(n, .07)
         + .18 * np.sin(2 * np.pi * f * 9.2 * t) * expdec(n, .025))
    x += bp(rng.standard_normal(n), 2000, 7000) * expdec(n, .004) * .18
    return fade(x, .0015, .04) * g


def bell(f, dur=1.6, g=1.0):
    n = int(dur * SR)
    t = T(n)
    x = (np.sin(2 * np.pi * f * t) * expdec(n, .9)
         + .38 * np.sin(2 * np.pi * f * 2.01 * t) * expdec(n, .45)
         + .2 * np.sin(2 * np.pi * f * 3.03 * t) * expdec(n, .22)
         + .09 * np.sin(2 * np.pi * f * 4.71 * t) * expdec(n, .12))
    return fade(x * g, .002, .08)


def pad(ms, dur, a=.35, d=.5, cut=1400, detune=.007):
    n = int(dur * SR)
    t = T(n)
    x = np.zeros(n)
    for m in ms:
        for dd in (-detune, 0, detune):
            f = midi(m) * (1 + dd) * (1 + .0018 * np.sin(2 * np.pi * 3.1 * t + m))
            ph = (f * t) % 1
            x += (2 * ph - 1)
    x = lp(x / (len(ms) * 3), cut)
    e = np.minimum(1, t / a) * np.minimum(1, (dur - t) / d)
    swell = .85 + .15 * np.sin(2 * np.pi * .18 * t)
    return x * e * swell


def stab(ms, dur=.5, cut=3600):
    n = int(dur * SR)
    t = T(n)
    x = np.zeros(n)
    for m in ms:
        for dd in (-.004, .004):
            x += np.sign(np.sin(2 * np.pi * midi(m) * (1 + dd) * t)) * .5
            x += np.sin(2 * np.pi * midi(m) * (1 + dd) * t)
    env = np.minimum(1, t / .006) * np.exp(-t * 7)
    return lp(x / (len(ms) * 4), cut) * env


# ------------------------------------------------------------------ SFX
def subdrop(f0=96, f1=36, dur=1.3, g=1.0):
    n = int(dur * SR)
    t = T(n)
    f = f1 + (f0 - f1) * np.exp(-t * 9)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * expdec(n, dur * .42)
    x += np.sin(2 * np.pi * np.cumsum(f * .5) / SR) * expdec(n, dur * .6) * .35
    return fade(x, .004, .12) * g


def hit_big(g=1.0, size=1.0):
    """sub sweep + body thump + crack + debris tail, tuned by `size`."""
    n = int((1.5 * size + .3) * SR)
    t = T(n)
    sub = subdrop(100 * size, 34, .9 + .5 * size, 1.0)
    body = np.sin(2 * np.pi * np.cumsum(150 * (1 + 1.3 * np.exp(-t * 26))) / SR) * expdec(n, .10)
    crack = bp(rng.standard_normal(n), 1700, 8200) * expdec(n, .012)
    debris = bp(rng.standard_normal(n), 300, 2600) * expdec(n, .22 * size) * .5
    x = np.zeros(n)
    for seg, gg in ((sub, 1.0), (body, .55), (crack, .5), (debris, .35)):
        m = min(len(seg), n)
        x[:m] += seg[:m] * gg
    return fade(norm(x, 1.0) * g, .001, .1)


def hit_mid(g=1.0, pan=0.0):
    n = int(.7 * SR)
    t = T(n)
    f = 70 + (150 - 70) * np.exp(-t * 30)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * expdec(n, .11)
    crack = bp(rng.standard_normal(n), 2200, 9000) * expdec(n, .008)
    wood = bp(rng.standard_normal(n), 500, 1800) * expdec(n, .05) * .5
    return fade(norm(body + crack * .55 + wood, 1.0) * g, .001, .05)


def riser(dur=1.2, g=1.0, tone=True):
    n = int(dur * SR)
    t = T(n)
    k = t / dur
    nz = rng.standard_normal(n)
    b1, b2, b3, b4 = bp(nz, 300, 900), bp(nz, 800, 2400), bp(nz, 2000, 6000), bp(nz, 5000, 12000)
    w1 = np.clip(1 - k * 3, 0, 1)
    w2 = np.clip(1 - np.abs(k - .35) * 3.4, 0, 1)
    w3 = np.clip(1 - np.abs(k - .68) * 3.4, 0, 1)
    w4 = np.clip((k - .6) / .4, 0, 1)
    x = b1 * w1 + b2 * w2 + b3 * w3 + b4 * w4
    if tone:
        x += np.sin(2 * np.pi * np.cumsum(220 * (1 + 8 * k ** 2.2)) / SR) * .22 * k ** 1.5
    return fade(x * (k ** 1.8), .01, .012) * g


def whoosh(dur=.42, g=1.0, up=True, bright=1.0):
    n = int(dur * SR)
    t = T(n)
    k = t / dur if up else 1 - t / dur
    nz = rng.standard_normal(n)
    a, b, c = bp(nz, 200, 900), bp(nz, 900, 3200), bp(nz, 3000, 11000)
    x = a * np.clip(1 - k * 2, 0, 1) + b * np.clip(1 - np.abs(k - .5) * 2, 0, 1) + c * np.clip((k - .3) / .7, 0, 1) * bright
    x *= np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.25
    # a little doppler: resample the tail up a touch
    if up:
        x = x * (0.9 + .1 * np.linspace(0, 1, n))
    return x * 1.5 * g


def powerdown(dur=.5, g=1.0):
    n = int(dur * SR)
    t = T(n)
    f = 720 * (86 / 720) ** (t / dur)
    ph = np.cumsum(f) / SR
    x = np.sign(np.sin(2 * np.pi * ph)) * .5 + np.sin(2 * np.pi * ph) * .6
    cut = 4200 * (240 / 4200) ** (t / dur) + 120
    # time-varying low-pass by crossfading three static bands
    y1, y2, y3 = lp(x, 200), lp(x, 900), lp(x, 4000)
    w1 = np.clip((cut - 120) / 380, 0, 1)
    w2 = np.clip((cut - 500) / 1200, 0, 1)
    w3 = np.clip((cut - 1600) / 1800, 0, 1)
    y = y1 * (1 - w1) + y2 * w1 * (1 - w2) + y3 * w2 * (1 - w3) + x * w3
    y *= expdec(n, dur * .55) * np.minimum(1, t / .004)
    # electric fizz + relay clunk on the way out
    fizz = bp(rng.standard_normal(n), 2600, 9000) * expdec(n, .09) * .35 * (np.sin(t * 90) > 0)
    clunk = np.zeros(n)
    i = int(dur * .72 * SR)
    c = lp(rng.standard_normal(n - i), 900) * expdec(n - i, .02) * .6
    clunk[i:] = c
    return fade(norm(y + fizz + clunk, 1.0) * g, .002, .05)


def gavel(g=1.0):
    n = int(1.0 * SR)
    t = T(n)
    x = np.zeros(n)
    # two wood impulses 9 ms apart (head meeting block)
    for off, gg in ((0.0, 1.0), (.009, .55)):
        nn = n - int(off * SR)
        tt = T(nn)
        imp = bp(rng.standard_normal(nn), 900, 9000) * expdec(nn, .0035) * gg
        for f, tau, a in ((420, .16, .8), (1180, .075, .5), (2620, .035, .32), (520, .28, .3)):
            imp += np.sin(2 * np.pi * f * tt) * expdec(nn, tau) * a * gg
        x[int(off * SR):int(off * SR) + nn] += imp
    bod = lp(rng.standard_normal(n), 700) * expdec(n, .09) * .35
    x = norm(x + bod, 1.0)
    x[:int(.002 * SR)] *= np.linspace(0, 1, int(.002 * SR))
    return x * g


def paper(dur=.3, g=1.0):
    n = int(dur * SR)
    t = T(n)
    gate = (np.sin(2 * np.pi * rng.uniform(16, 34) * t + rng.uniform(0, 6)) > -.15).astype(float)
    gate = lp(gate, 240)
    x = bp(rng.standard_normal(n), 2200, 11000) * gate * expdec(n, dur * .45)
    return fade(x * 1.3 * g, .002, .03)


def click(sharp=1.0, g=1.0):
    n = int(.035 * SR)
    x = hp(rng.standard_normal(n), 3500 * sharp) * expdec(n, .004)
    x += np.sin(2 * np.pi * 2600 * T(n)) * expdec(n, .006) * .4
    return fade(x, .0005, .01) * g


def servo(dur=.5, f0=180, f1=300, g=1.0):
    n = int(dur * SR)
    t = T(n)
    f = np.linspace(f0, f1, n)
    x = 2 * ((np.cumsum(f) / SR) % 1) - 1
    x = lp(x, 1800) * (.6 + .4 * np.sin(2 * np.pi * 26 * t))
    x += bp(rng.standard_normal(n), 600, 3000) * .18
    e = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** .7
    return fade(x * e, .01, .03) * g


def rotor(dur=.9, g=1.0):
    n = int(dur * SR)
    t = T(n)
    am = .55 + .45 * np.sin(2 * np.pi * 17 * t)
    x = bp(rng.standard_normal(n), 180, 1400) * am
    x += np.sin(2 * np.pi * 74 * t) * .35
    x += np.sin(2 * np.pi * 1180 * t) * .10 * am
    e = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** .6
    return fade(x * e * 1.2, .02, .05) * g


def motor(dur=1.0, f=62, g=1.0):
    n = int(dur * SR)
    t = T(n)
    x = np.sin(2 * np.pi * f * t) * .6 + lp(2 * ((f * 2 * t) % 1) - 1, 500) * .35
    x += bp(rng.standard_normal(n), 120, 900) * .25
    x *= .7 + .3 * np.sin(2 * np.pi * 8 * t)
    e = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** .5
    return fade(x * e, .03, .06) * g


def sparkle(g=1.0):
    out = np.zeros(int(1.4 * SR))
    base = [2410, 2860, 3240, 3710, 4180, 4790, 5320, 6100]
    for i, f in enumerate(base):
        nn = int(.9 * SR)
        x = np.sin(2 * np.pi * f * T(nn)) * expdec(nn, .30 + .1 * rng.random())
        x += np.sin(2 * np.pi * f * 1.005 * T(nn)) * expdec(nn, .22) * .5
        i0 = int((i * .028 + rng.random() * .02) * SR)
        out[i0:i0 + nn] += x * (.9 - i * .07)
    out += hp(rng.standard_normal(len(out)), 7000) * expdec(len(out), .12) * .18
    return norm(out, 1.0) * g


def pop(f=620, g=1.0):
    n = int(.14 * SR)
    t = T(n)
    f2 = f * (1 + .7 * np.exp(-t * 90))
    x = np.sin(2 * np.pi * np.cumsum(f2) / SR) * expdec(n, .035)
    x += np.sin(2 * np.pi * f * 2.02 * T(n)) * expdec(n, .02) * .35
    x += bp(rng.standard_normal(n), 3000, 9000) * expdec(n, .003) * .3
    return fade(x, .0008, .01) * g


def confirm(root=74, g=1.0):
    out = np.zeros(int(1.0 * SR))
    for i, m in enumerate([root, root + 7, root + 12]):
        b = bell(midi(m), .8, .55 - i * .08)
        i0 = int(i * .045 * SR)
        out[i0:i0 + len(b)] += b
    return out * g


def flick(g=1.0):
    n = int(.16 * SR)
    t = T(n)
    x = np.zeros(n)
    for k in range(5):
        i = int(k * .022 * SR)
        seg = hp(rng.standard_normal(int(.03 * SR)), 3000) * expdec(int(.03 * SR), .004)
        x[i:i + len(seg)] += seg
    x += np.sin(2 * np.pi * 120 * t) * expdec(n, .03) * .4
    return x * g


def stamp(g=1.0):
    n = int(.5 * SR)
    t = T(n)
    x = lp(rng.standard_normal(n), 1100) * expdec(n, .045)
    x += np.sin(2 * np.pi * np.cumsum(90 * (1 + np.exp(-t * 40))) / SR) * expdec(n, .09) * .8
    x += hp(rng.standard_normal(n), 2600) * expdec(n, .006) * .5
    return fade(norm(x, 1.0) * g, .001, .04)


def wind(dur, g=1.0):
    n = int(dur * SR)
    t = T(n)
    x = bp(rng.standard_normal(n), 180, 1500)
    x *= .6 + .4 * np.sin(2 * np.pi * .7 * t + 1.2)
    x *= .5 + .5 * np.sin(2 * np.pi * .23 * t)
    e = np.minimum(1, t / .4) * np.minimum(1, (dur - t) / .6)
    return x * e * g


def downlifter(dur=.5, g=1.0):
    n = int(dur * SR)
    t = T(n)
    k = t / dur
    nz = rng.standard_normal(n)
    hi, mid, lo = bp(nz, 4000, 11000), bp(nz, 1200, 5200), bp(nz, 250, 1600)
    w = k[:, None]
    x = hi * (1 - w[0]) * 0 if False else (hi * np.clip(1 - k * 3, 0, 1)
                                          + mid * np.clip(1 - np.abs(k - .5) * 3, 0, 1)
                                          + lo * np.clip((k - .35) / .65, 0, 1))
    x *= (1 - k) ** 1.6
    return fade(x * 1.5, .01, .05) * g


def suck(dur=.34, g=1.0):
    n = int(dur * SR)
    t = T(n)
    k = t / dur
    nz = rng.standard_normal(n)
    a, b, c = bp(nz, 3000, 12000), bp(nz, 1400, 6000), bp(nz, 400, 2200)
    x = (a * np.clip(1 - k * 2.4, 0, 1) + b * np.clip(1 - np.abs(k - .45) * 2.6, 0, 1)
         + c * np.clip((k - .3) / .7, 0, 1))
    x += np.sin(2 * np.pi * np.cumsum(900 * (1 / (1 + 4 * k))) / SR) * .25 * (1 - k)
    return fade(x * (k ** .6) * 1.5, .004, .02) * g


def reverse_swell(src, dur=.55, g=1.0):
    """play an impact backwards, swelling into the hit. the single most
    'cinematic' trick there is - it tells the ear something is coming."""
    n = int(dur * SR)
    tail = src[:n][::-1].copy()
    k = np.linspace(0, 1, len(tail)) ** 2.2
    x = tail * k
    x = fade(x, .01, .004)
    return norm(x, 1.0) * g


def braam(ms=(38, 45, 50), dur=1.5, g=1.0):
    """detuned brass-ish cluster, slow swell then hard cut - trailer hit."""
    n = int(dur * SR)
    t = T(n)
    x = np.zeros(n)
    for m in ms:
        for dd in (-.011, -.004, .003, .009):
            f = midi(m) * (1 + dd)
            ph = (f * t) % 1
            x += (2 * ph - 1) * (.8 + .2 * np.sin(2 * np.pi * 5.5 * t + m))
    x = lp(x / (len(ms) * 4), 900)
    x += np.sin(2 * np.pi * 48 * t) * .5
    att = np.minimum(1, t / .07) ** 1.5
    sus = np.exp(-t * 1.1)
    rel = np.minimum(1, (dur - t) / .28)
    return fade(x * att * sus * rel * .9, .01, .02) * g


def tick_clock(dur, rate=2.0, g=1.0):
    """metallic clock tick for tension sections"""
    n = int(dur * SR)
    out = np.zeros(n)
    step = BEAT / rate
    tt = 0.0
    k = 0
    while tt < dur - .02:
        i = int(tt * SR)
        nn = int(.06 * SR)
        x = (np.sin(2 * np.pi * 2100 * T(nn)) * expdec(nn, .012)
             + np.sin(2 * np.pi * 3300 * T(nn)) * expdec(nn, .007) * .6
             + hp(rng.standard_normal(nn), 5000) * expdec(nn, .002) * .4)
        x *= .9 if k % 2 else 1.0
        out[i:i + nn] += x[:max(0, min(nn, n - i))]
        tt += step
        k += 1
    return out * g


# ------------------------------------------------------------------ score
CH = {
    'Dm': (62, (62, 65, 69, 74)), 'Bb': (58, (58, 62, 65, 70)), 'F': (65, (65, 69, 72, 77)),
    'C': (60, (60, 64, 67, 72)), 'Gm': (55, (55, 58, 62, 67)), 'A': (57, (57, 61, 64, 69)),
    'D': (62, (62, 66, 69, 74)), 'Am': (57, (57, 60, 64, 69)),
}

MOTIF = [0, 2, 3, 2]          # scale-degree offsets inside the chord


def harmony(t0, t1, prog, level=.30, padcut=1300, padlevel=.5):
    t = t0
    i = 0
    while t < t1 - .02:
        name = prog[i % len(prog)]
        dur = min(8 * BEAT, t1 - t)
        root, notes = CH[name]
        place_m(MUS, pad(notes, dur + .35, a=.5, d=.7, cut=padcut), t, level * padlevel)
        t += 8 * BEAT
        i += 1


def bassline(t0, t1, prog, level=.42, rate=.5, octave=-24):
    t = t0
    k = 0
    while t < t1 - .05:
        name = prog[int((t - t0) / (8 * BEAT)) % len(prog)]
        root = CH[name][0]
        note = root + octave + (12 if k % 8 == 7 else 0)
        place_m(MUS, bass(midi(note), BEAT * rate * .92, .4), t, level)
        place_m(SUB, bass(midi(note - 12), BEAT * rate * .9, .1), t, level * .55)
        t += BEAT * rate
        k += 1


def arp(t0, t1, prog, level=.16, rate=.25, octv=1, bright=.55):
    t = t0
    k = 0
    while t < t1 - .03:
        name = prog[int((t - t0) / (8 * BEAT)) % len(prog)]
        notes = CH[name][1]
        m = notes[MOTIF[k % len(MOTIF)] if k % 8 < 4 else (3 - k % 4)] + 12 * octv
        place_m(MUS, pluck(midi(m), .34, bright), t, level)
        t += BEAT * rate
        k += 1


def melody(t0, t1, prog, level=.20, rate=1.0, octv=1):
    """the four-note motif on marimba - the thing that makes it feel scored"""
    t = t0
    k = 0
    while t < t1 - .05:
        name = prog[int((t - t0) / (8 * BEAT)) % len(prog)]
        notes = CH[name][1]
        m = notes[MOTIF[k % len(MOTIF)]] + 12 * octv
        place_m(MUS, marimba(midi(m), .8), t, level)
        t += BEAT * rate
        k += 1


def groove(t0, t1, level=1.0, four=True, hats16=True, openhat=True, snr=True, tom_fill=False):
    t = t0
    while t < t1 - .02:
        kicks = [0, BEAT * 2, BEAT * 4, BEAT * 6] if four else [0, BEAT * 3, BEAT * 4]
        for kt in kicks:
            if t + kt < t1:
                place_m(MUS, kick(), t + kt, .82 * level)
        if snr:
            for s in (BEAT * 2, BEAT * 6):
                if t + s < t1:
                    place(SFX, snare(), t + s, .30 * level, .06)
                    place(SFX, clap(), t + s, .16 * level, -.10)
        step = BEAT / 2 if hats16 else BEAT
        k = 0
        tt = t
        while tt < t1:
            # kick locks the transient, hats stay out of its way
            if (tt - t) % (BEAT * 4) > .02:
                place(SFX, hat(False), tt, (.065 if k % 2 else .095) * level, .22 if k % 2 else -.18)
            tt += step
            k += 1
        if openhat and t + BEAT * 7 < t1:
            place(SFX, hat(True), t + BEAT * 7, .075 * level, .12)
        t += 8 * BEAT
    if tom_fill:
        for i, m in enumerate([57, 55, 52, 50]):
            place(SFX, tom(midi(m), .5), t1 - .34 + i * .085, .34, .3 - i * .18)


# ---- 1 hook: sparse, curious, mostly space and motif
harmony(0, SH['sirf-jawab'] + .3, ['Dm', 'Bb'], .30, 1100, .55)
melody(0, SH['sirf-jawab'], ['Dm', 'Bb'], .26, 1.0)
place_m(MUS, bass(midi(38), 2.0, .15), 0, .30)
place_m(SUB, subdrop(70, 40, .8, .5), .02, .45)
place(SFX, riser(.42, .30), .01, 1, 0)
place(SFX, hit_big(.95, .9), EV['sign_land'], 1, .08)
place(SFX, hit_mid(.45), EV['sign_land'], .35, -.2)
for i in range(3):                                    # the sign's arrows snapping in
    place(SFX, wood_knock := click(1.4, .55), .10 + i * .09, 1, -.3 + i * .3)
place(SFX, pop(680, .5), EV['ai_se'], 1, .38)
place(SFX, sparkle(.22), EV['ai_se'] + .01, 1, .38)
place(SFX, whoosh(.3, .5), EV['q_marks'] - .04, 1, -.4)
for i in range(3):
    place(SFX, pop(520 + i * 90, .42), EV['q_marks'] + i * .12, 1, -.45 + i * .06)

# ---- 2 answer: playful, ticking, close-mic'd
harmony(SH['sirf-jawab'], SH['khud-kaam'] + .1, ['Bb', 'F', 'C'], .26, 1500, .5)
bassline(SH['sirf-jawab'], SH['khud-kaam'], ['Bb', 'F'], .40, .5)
arp(SH['sirf-jawab'], SH['khud-kaam'], ['Bb', 'F'], .15, .25, 1, .55)
groove(SH['sirf-jawab'], SH['khud-kaam'], .45, four=False, hats16=False, openhat=False)
place(SFX, downlifter(.42, .55), SH['sirf-jawab'] - .16, 1, .1)
place(SFX, pop(760, .5), EV['ask'] - .02, 1, -.45)
place(SFX, pop(880, .55), EV['answer'] - .02, 1, .30)
for x in EV['answer_lines']:
    place(SFX, click(1.6, .55), x, 1, .28)
    place(SFX, paper(.16, .3), x + .01, 1, .26)
place(SFX, confirm(79, .55), EV['answer_ok'], 1, .28)
place(SFX, sparkle(.20), EV['answer_ok'] + .02, 1, .30)

# ---- 3 work itself: tight and productive
harmony(SH['khud-kaam'], SH['gartner-board'], ['F'], .28, 1700, .45)
bassline(SH['khud-kaam'], SH['gartner-board'], ['F'], .38, .5)
arp(SH['khud-kaam'], SH['gartner-board'], ['F'], .17, .25, 1, .6)
groove(SH['khud-kaam'], SH['gartner-board'], .55, four=False, hats16=True, openhat=False)
place(SFX, whoosh(.3, .6), SH['khud-kaam'] - .2, 1, .05)
for i, x in enumerate(EV['ticks']):
    place(SFX, click(1.2, .7), x, 1, .1)
    place(SFX, pop(760 + i * 80, .35), x + .02, 1, .14)
    place(SFX, paper(.18, .32), x + .04, 1, -.15)

# ---- 4 Gartner: the floor drops out, tension only
harmony(SH['gartner-board'], SH['forty-percent'] + .2, ['Dm', 'Bb', 'Gm'], .34, 900, .85)
melody(SH['gartner-board'], SH['forty-percent'], ['Dm', 'Bb'], .18, 2.0)
place_m(SUB, np.sin(2 * np.pi * 43 * T(int(2.4 * SR))) * expdec(int(2.4 * SR), 1.6), SH['gartner-board'], .30)
place(SFX, riser(.6, .32), SH['gartner-board'] - .55, 1, .0)
place(SFX, hit_mid(.55), SH['gartner-board'], .55, .0)
place(SFX, pop(600, .5), EV['gartner'], 1, .12)
place(SFX, click(1.3, .5), EV['gartner'] + .02, 1, -.1)
place(SFX, stamp(.5), EV['cal'] - .01, 1, .10)      # the calendar slamming onto the board
place(SFX, paper(.22, .35), EV['cal'] + .03, 1, .12)

# ---- 5 forty percent: the biggest section
harmony(SH['forty-percent'], SH['screen-se-bahar'] + .2, ['Gm', 'A', 'Dm', 'Bb'], .36, 1200, .9)
bassline(SH['forty-percent'], SH['screen-se-bahar'], ['Gm', 'A'], .46, .5)
arp(SH['forty-percent'], SH['screen-se-bahar'], ['Gm', 'A'], .18, .25, 1, .65)
groove(SH['forty-percent'], SH['screen-se-bahar'], 1.0, four=True, hats16=True, openhat=True, tom_fill=True)
place(SFX, riser(.5, .42), EV['count'] - .5, 1, 0)
place(SFX, hit_big(1.0, 1.1), EV['count'], 1, .05)
place(SFX, subdrop(110, 32, 1.6, .55), EV['count'], 1, 0)
for i in range(9):                                     # the percentage counting up
    place(SFX, click(1.9, .30), EV['count'] + i * .058, 1, -.1 + i * .03)
for i, x in enumerate(EV['off']):                      # each cancelled agent dying
    place(SFX, powerdown(.46, .58), x, 1, -.45 + i * .30)
    place(SFX, flick(.30), x + .01, 1, -.45 + i * .30)
    place(SFX, hit_mid(.24), x + .05, 1, -.45 + i * .30)
place(SFX, bell(midi(88), 1.2, .42), EV['plus'], 1, .3)
place(SFX, sparkle(.26), EV['plus'] + .02, 1, .3)
place(SFX, flick(.4), EV['flick'], 1, -.2)

# ---- 6 out of the screen: suck, pop, land
harmony(SH['screen-se-bahar'], SH['robots-drones-cars'] + .2, ['Bb', 'F', 'C'], .30, 1500, .6)
bassline(SH['screen-se-bahar'], SH['robots-drones-cars'], ['Bb', 'F'], .42, .5)
arp(SH['screen-se-bahar'], SH['robots-drones-cars'], ['Bb', 'F'], .17, .25, 1, .6)
groove(SH['screen-se-bahar'] + .2, SH['robots-drones-cars'], .6, four=False, hats16=True, openhat=True)
place(SFX, whoosh(.4, .7), SH['screen-se-bahar'] - .2, 1, .0)
place(SFX, suck(.36, .85), EV['bot_out'] - .02, 1, .3)
place(SFX, riser(.55, .30), EV['bot_out'] - .58, 1, .2)
place(SFX, hit_big(.7, .8), EV['land'], 1, .35)
place(SFX, whoosh(.45, .5, False), EV['land'] + .02, 1, .2)

# ---- 7 street: mechanical, panned left to right across the frame
harmony(SH['robots-drones-cars'], SH['abhi-door'] + .1, ['F', 'C'], .28, 1600, .5)
bassline(SH['robots-drones-cars'], SH['abhi-door'], ['F', 'C'], .44, .25)
arp(SH['robots-drones-cars'], SH['abhi-door'], ['F', 'C'], .15, .25, 1, .55)
groove(SH['robots-drones-cars'], SH['abhi-door'], .85, four=True, hats16=True, openhat=True)
place(SFX, whoosh(.3, .6), SH['robots-drones-cars'] - .18, 1, -.3)
place(SFX, motor(1.0, 58, .55), EV['rover'], 1, -.6)      # rover crosses left -> centre
place(SFX, servo(.45, 150, 280, .5), EV['rover'], 1, -.2)
place(SFX, rotor(1.0, .55), EV['drone'] - .1, 1, .55)     # drone overhead, right
place(SFX, whoosh(.5, .45), EV['drone'] + .1, 1, .5)
place(SFX, motor(1.1, 74, .5), EV['car'] - .1, 1, .45)    # car sweeps in from the right
place(SFX, whoosh(.55, .55, up=False), EV['car'] + .1, 1, .35)
place(SFX, pop(330, .32), EV['car'] + .18, 1, .4)
place(SFX, pop(415, .28), EV['car'] + .28, 1, .4)

# ---- 8 still far away: strip to almost nothing, wide and airy
harmony(SH['abhi-door'], SH['qanoon'] + .1, ['Dm', 'Bb'], .24, 900, .7)
for k in range(5):
    place_m(MUS, bell(midi([86, 84, 81, 79, 77][k]), 1.5, .30), SH['abhi-door'] + k * BEAT * 2, 1)
place(SFX, wind(2.2, .35), SH['abhi-door'], 1, 0)
place(SFX, whoosh(.4, .45, up=False), SH['abhi-door'] - .18, 1, .2)
place(SFX, riser(.7, .16), EV['zoom'] - .62, 1, .1)
place(SFX, sparkle(.18), EV['zoom'], 1, .35)

# ---- 9 law: ceremonial, low toms, then the gavel
harmony(SH['qanoon'], SH['qanoon'] + 2.9, ['Dm', 'Bb', 'Gm', 'A'], .32, 1000, .95)
for k in range(6):
    place(SFX, tom(midi([45, 45, 48, 43, 45, 45][k]), .7), SH['qanoon'] + k * BEAT * 2, .40, -.25 + .1 * k)
place(SFX, whoosh(.4, .55), SH['qanoon'] - .25, 1, .0)
place(SFX, riser(.85, .34), EV['gavel'] - .85, 1, .12)
place(SFX, gavel(1.05), EV['gavel'], 1, .12)
place(SFX, subdrop(90, 36, 1.1, .55), EV['gavel'] + .01, 1, .05)
harmony(SH['qanoon'] + 3.1, SH['nigrani'] + .1, ['F', 'C'], .28, 1500, .55)
arp(SH['qanoon'] + 3.1, SH['nigrani'], ['F', 'C'], .16, .25, 1, .6)
place(SFX, stamp(.42), EV['cal2'] - .01, 1, .22)
place(SFX, confirm(81, .40), EV['cal2'] + .03, 1, .22)
place(SFX, sparkle(.34), EV['flag'], 1, .30)
place(SFX, whoosh(.32, .4), EV['flag'] - .1, 1, .3)
place(SFX, stamp(.5), EV['cert'], 1, .12)
place(SFX, pop(900, .35), EV['cert'] + .04, 1, .12)

# ---- 10 oversight: resolve, biggest and warmest
harmony(SH['nigrani'], VO_END + .2, ['Bb', 'F', 'C', 'D'], .34, 1400, .95)
bassline(SH['nigrani'] + .1, VO_END, ['Bb', 'F', 'C'], .44, .5)
arp(SH['nigrani'] + .2, VO_END, ['Bb', 'F', 'C'], .18, .25, 1, .65)
melody(SH['nigrani'] + .5, VO_END, ['Bb', 'F', 'C'], .20, 1.0)
groove(SH['nigrani'] + .1, VO_END, .85, four=True, hats16=True, openhat=True)
place(SFX, whoosh(.4, .55), SH['nigrani'] - .22, 1, 0)
place(SFX, servo(.5, 120, 210, .35), EV['ai_kaam'], 1, -.3)
place(SFX, pop(560, .4), EV['ai_kaam'] + .05, 1, -.28)
place(SFX, riser(.45, .3), EV['nigrani'] - .45, 1, .2)
place(SFX, hit_mid(.5), EV['nigrani'], .6, .2)
place(SFX, click(1.1, .85), EV['press'], 1, .35)       # the button: click, thunk, confirm
place(SFX, hit_mid(.55), EV['press'] + .015, .8, .35)
place(SFX, subdrop(120, 50, .55, .40), EV['press'] + .02, 1, .2)
place(SFX, confirm(84, .62), EV['press'] + .06, 1, .3)
place(SFX, riser(.9, .40), EV['end'] - .9, 1, 0)
place(SFX, stab([62, 66, 69, 74], .9, 3800), VO_END - .03, .55)   # final chord stab
place(SFX, hit_big(.95, 1.2), EV['end'], 1, .05)
place(SFX, sparkle(.42), EV['end'] + .02, 1, .2)
place(SFX, confirm(86, .45), EV['end'] + .05, 1, .15)

# ------------------------------------------------------------------ space
# a SHORT room, built twice with independent noise so L/R are decorrelated
# (decorrelation gives width; a delayed copy of the same channel gives a comb
#  filter, which is what read as "echo" before). the voice never touches it.
def make_ir(ms=210, decay=26, seed=0):
    r = np.random.default_rng(seed)
    n = int(ms / 1000 * SR)
    t = T(n)
    x = r.standard_normal(n) * np.exp(-t * decay)
    # early reflections keep it a room rather than a plate
    for d, a in ((.007, .6), (.013, .45), (.019, .35), (.027, .28), (.034, .2)):
        i = int(d * SR)
        if i < n:
            x[i] += a * np.sign(r.standard_normal()) * np.max(np.abs(x[i:i + 24])) if i + 24 < n else 0
    x = lp(x, 5600)
    x = hp(x, 220)
    return x / np.max(np.abs(x))


irL, irR = make_ir(210, 27, 3), make_ir(210, 27, 4)
roomL = signal.fftconvolve(MUS, irL)[:N]
roomR = signal.fftconvolve(MUS, irR)[:N]
roomGain = .085

# a single short filtered slap for the biggest impacts only (60 ms, quiet) -
# it reads as the room answering the hit, not as a repeat
slap = np.zeros((N, 2))
sd = int(.062 * SR)
slap[sd:, 0] = bp(SFX[:-sd, 1], 600, 4200) * .13
slap[sd:, 1] = bp(SFX[:-sd, 0], 600, 4200) * .13

# ------------------------------------------------------------------ mix
vo, vsr = sf.read('audio/vo.wav')
if vo.ndim > 1:
    vo = vo.mean(1)
if vsr != SR:
    vo = signal.resample_poly(vo, SR, vsr)
vo = hp(vo, 95, 2)
# presence + air lift and a touch of mud scoop: the voice stays dry, forward
vo = vo + .34 * bp(vo, 1900, 5600) + .18 * hp(vo, 7800) - .16 * lp(vo, 330)
env = lp(np.abs(vo), 20)
vo = vo * np.where(env > .18, (.18 / np.maximum(env, 1e-6)) ** .35, 1.0)
VO = np.zeros(N)
VO[:min(N, len(vo))] = vo[:N] / (np.max(np.abs(vo)) + 1e-9)

tt = np.arange(N) / SR

# ---- score: carve the voice's band out of the bed, keep the bottom mono
mus = MUS
b, a = signal.butter(1, 300 / (SR / 2), 'high')
mus = signal.lfilter(b, a, mus)
mus = mus - .45 * bp(mus, 300, 1000)          # de-box
mus = mus - .30 * bp(mus, 1800, 5200)         # get out of the way of consonants
mus = hp(mus, 110)
mus = mus / (np.max(np.abs(mus)) + 1e-9)

roomL = lp(hp(roomL, 260), 6000)
roomR = lp(hp(roomR, 260), 6000)
roomL /= (np.max(np.abs(roomL)) + 1e-9)
roomR /= (np.max(np.abs(roomR)) + 1e-9)

# sidechain: voice ducks the bed, the kick pumps it
venv = lp(np.abs(VO), 14)
vduck = 1 - .80 * np.clip((venv - .008) / .032, 0, 1)
kenv = lp(np.abs(MUS * 8), 42)
kduck = 1 - .28 * np.clip(kenv, 0, 1)

arc = np.interp(tt, [0, 1.6, SH['sirf-jawab'], 4.6, SH['khud-kaam'], SH['gartner-board'], 7.0,
                     SH['forty-percent'], 10.4, SH['screen-se-bahar'], 13.0, SH['robots-drones-cars'],
                     SH['abhi-door'], 18.6, SH['qanoon'], 21.0, 22.2, SH['nigrani'], 26.4,
                     EV['press'], 29.2, DUR],
              [.50, .64, .72, .66, .76, .54, .80, 1.0, .94, .88, .98, .95, .48, .54,
               .90, .99, .80, .93, 1.0, 1.08, .92, .38])
arc = lp(arc, 7)

gain = .30 * arc * vduck * kduck
musL = mus * gain + roomL * roomGain * 2.0 * vduck * (.55 + .45 * arc)
musR = mus * gain + roomR * roomGain * 2.0 * vduck * (.55 + .45 * arc)

sub = SUB / (np.max(np.abs(SUB)) + 1e-9)
sub = lp(sub, 88)
sub *= vduck * (.32 + .68 * arc) * .62

sfxL = SFX[:, 0] + slap[:, 0]
sfxR = SFX[:, 1] + slap[:, 1]
sfxL /= (np.max(np.abs(sfxL)) + 1e-9)
sfxR /= (np.max(np.abs(sfxR)) + 1e-9)
# tilt the effects up so they crack instead of thud
sfxL = sfxL + .30 * hp(sfxL, 3200)
sfxR = sfxR + .30 * hp(sfxR, 3200)
sfxL = sfxL - .20 * bp(sfxL, 180, 400)
sfxR = sfxR - .20 * bp(sfxR, 180, 400)

mixL = VO + musL + sfxL * (0.95 + .25 * arc) + sub
mixR = VO + musR + sfxR * (0.95 + .25 * arc) + sub
mix = np.stack([mixL, mixR], 1)
mix = hp(mix, 28)


def glue(x, thresh=.60, ratio=1.7):
    a = np.abs(x)
    o = a > thresh
    y = x.copy()
    y[o] = np.sign(x[o]) * (thresh + (a[o] - thresh) / ratio)
    return y


mix = glue(mix)
mix = np.tanh(mix * .95) / .95

meter = pyln.Meter(SR)
lufs = meter.integrated_loudness(mix)
mix *= 10 ** ((-14.0 - lufs) / 20)
pk = np.max(np.abs(mix))
if pk > .84:
    mix *= .84 / pk
lufs2 = meter.integrated_loudness(mix)

fl = int(.55 * SR)
mix[-fl:] *= np.linspace(1, 0, fl)[:, None] ** 1.6
mix[:int(.015 * SR)] *= np.linspace(0, 1, int(.015 * SR))[:, None]

sf.write('audio/mix.wav', mix, SR, subtype='PCM_24')
print(f'mix {mix.shape} @ {SR}  {lufs:.1f} -> {lufs2:.1f} LUFS  peak {20*np.log10(np.max(np.abs(mix))):.2f} dBFS')
