"""Music + sound design for the AI-2027 reel, synthesised in code.

Reads audio/vo.wav and audio/cues.json (written by tools/build_vo.py), writes
audio/mix.wav.

Arrangement is cut to the story beats: the score changes colour at every
section (curious -> tense -> driving -> wistful -> ominous -> resolve), and the
SFX bed is placed on the same frames the picture hits, so sound and image land
together.
"""
import json

import numpy as np
import soundfile as sf
from scipy import signal

SR = 44100
C = json.load(open('audio/cues.json'))
DUR = C['dur']
N = int((DUR + 0.4) * SR)
rng = np.random.default_rng(7)

sh = {s['name']: s['s'] for s in C['shots']}
ev = C['events']
vo_end = C['vo_end']
BEAT = 60 / 104


def T(n):
    return np.arange(n) / SR


def place(buf, x, at, g=1.0):
    i = int(at * SR)
    j = min(len(buf), i + len(x))
    if i < 0 or i >= len(buf):
        return
    buf[i:j] += x[:j - i] * g


def bp(x, lo, hi, order=2):
    b, a = signal.butter(order, [lo / (SR / 2), min(hi / (SR / 2), .99)], 'band')
    return signal.lfilter(b, a, x)


def lp(x, f, order=2):
    b, a = signal.butter(order, f / (SR / 2), 'low')
    return signal.lfilter(b, a, x)


def hp(x, f, order=2):
    b, a = signal.butter(order, f / (SR / 2), 'high')
    return signal.lfilter(b, a, x)


def midi(m):
    return 440 * 2 ** ((m - 69) / 12)


def norm(x, peak=1.0):
    return x / (np.max(np.abs(x)) + 1e-9) * peak


def env(n, a=.004, d=.2, curve=6):
    t = T(n)
    return np.minimum(1, t / a) * np.exp(-t / d) * np.minimum(1, (n / SR - t) / .01)


# ---------------------------------------------------------------- instruments
def sine(f, dur, a=.004, d=.3):
    n = int(dur * SR); t = T(n)
    return np.sin(2 * np.pi * f * t) * env(n, a, d)


def saw(f, dur, a=.004, d=.3):
    n = int(dur * SR); t = T(n); ph = (f * t) % 1
    return (2 * ph - 1) * env(n, a, d)


def square(f, dur, a=.004, d=.3):
    n = int(dur * SR); t = T(n)
    return np.sign(np.sin(2 * np.pi * f * t)) * env(n, a, d)


def sub(f, dur, a=.02, d=.6):
    n = int(dur * SR); t = T(n)
    return np.sin(2 * np.pi * np.cumsum(f * (1 + .4 * np.exp(-t * 18))) / SR) * env(n, a, d)


def pad(ms, dur, a=.5, d=1.0, shape=1.0):
    """detuned saw stack, low-passed: the warm bed under everything"""
    n = int(dur * SR); t = T(n); x = np.zeros(n)
    for m in ms:
        for dd in (-.006, -.002, .003, .007):
            x += (2 * ((midi(m) * (1 + dd) * (1 + .0025 * np.sin(2 * np.pi * 4.5 * t + m))) * t % 1) - 1)
    x = lp(x / (len(ms) * 4), 900 + 1500 * shape)
    e = np.minimum(1, t / a) * np.minimum(1, (dur - t) / (.25 + d))
    return x * e


def pluck(f, dur=.5, bright=.5):
    n = int(dur * SR); p = max(2, int(SR / f)); buf = rng.uniform(-1, 1, p); out = np.zeros(n)
    for i in range(n):
        out[i] = buf[i % p]
        buf[i % p] = .5 * (buf[i % p] + buf[(i + 1) % p]) * (.993 + .006 * bright)
    return bp(out, 200 + 600 * bright, 3200 + 2600 * bright) * env(n, .002, dur * .55, 5)


def bell(f, dur=1.4, g=1.0):
    n = int(dur * SR); t = T(n)
    x = (np.sin(2 * np.pi * f * t)
         + .42 * np.sin(2 * np.pi * f * 2.01 * t) * np.exp(-t * 5)
         + .22 * np.sin(2 * np.pi * f * 3.02 * t) * np.exp(-t * 9)
         + .1 * np.sin(2 * np.pi * f * 4.68 * t) * np.exp(-t * 14))
    return x * np.exp(-t * 2.4) * np.minimum(1, t / .002) * g


def brassy(ms, dur, g=1.0):
    n = int(dur * SR); t = T(n); x = np.zeros(n)
    for m in ms:
        for dd in (-.004, 0, .005):
            x += np.sign(np.sin(2 * np.pi * midi(m) * (1 + dd) * t)) * .3
            x += np.sin(2 * np.pi * midi(m) * (1 + dd) * t)
    x = lp(x / (len(ms) * 6), 2600)
    att = np.minimum(1, t / .05)
    return x * att * np.minimum(1, (dur - t) / .18) * g


def kick(dur=.45, f0=118, f1=44, g=1.0):
    n = int(dur * SR); t = T(n)
    f = f1 + (f0 - f1) * np.exp(-t * 26)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7.5)
    x += lp(rng.standard_normal(n), 200) * np.exp(-t * 60) * .35
    return x * g


def snare(dur=.26, g=1.0):
    n = int(dur * SR); t = T(n)
    x = bp(rng.standard_normal(n), 900, 7000) * np.exp(-t * 26)
    x += np.sin(2 * np.pi * 190 * t) * np.exp(-t * 34) * .5
    return x * g


def hat(dur=.07, open_=False, g=1.0):
    n = int(dur * SR); t = T(n)
    return hp(rng.standard_normal(n), 7200) * np.exp(-t * (38 if open_ else 150)) * g


def clap(g=1.0):
    n = int(.22 * SR); t = T(n); x = np.zeros(n)
    for k in range(3):
        place(x, bp(rng.standard_normal(int(.05 * SR)), 1100, 5200) * np.exp(-T(int(.05 * SR)) * 60), k * .011)
    x += bp(rng.standard_normal(n), 900, 6200) * np.exp(-t * 24)
    return x * .7 * g


# ---------------------------------------------------------------- sfx library
def whoosh(dur=.36, up=True, g=1.0):
    n = int(dur * SR); x = rng.standard_normal(n); t = T(n)
    lo, hi = bp(x, 220, 1100), bp(x, 1400, 6800); k = np.linspace(0, 1, n) if up else np.linspace(1, 0, n)
    e = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.4
    return (lo * (1 - k) + hi * k) * e * 1.7 * g


def riser(dur=1.2, g=1.0):
    n = int(dur * SR); t = T(n); k = t / dur
    noise = rng.standard_normal(n)
    # sweep the band by crossfading three static bands (keeps filter coefficients scalar)
    b1 = bp(noise, 250, 900); b2 = bp(noise, 700, 2600); b3 = bp(noise, 2200, 8000)
    w1 = np.clip(1 - k * 2.2, 0, 1); w3 = np.clip((k - .35) / .65, 0, 1); w2 = 1 - w1 - w3
    x = (b1 * w1 + b2 * np.clip(w2, 0, 1) + b3 * w3) * (.4 + .9 * k)
    x += np.sin(2 * np.pi * np.cumsum(180 * (1 + 6 * k ** 2)) / SR) * .32 * k
    return x * (k ** 1.7) * g


def impact(g=1.0, dur=1.6, f0=66):
    n = int(dur * SR); t = T(n)
    x = np.sin(2 * np.pi * np.cumsum(f0 * (1 + 1.9 * np.exp(-t * 22))) / SR) * np.exp(-t * 3.4)
    x += lp(rng.standard_normal(n), 1400) * np.exp(-t * 24) * .8       # crack
    x += lp(rng.standard_normal(n), 160) * np.exp(-t * 2.2) * .5        # boom tail
    return norm(x, 1) * g


def thud(f0=70, dur=.35, g=1.0):
    n = int(dur * SR); t = T(n)
    x = np.sin(2 * np.pi * np.cumsum(f0 * (1 + 1.5 * np.exp(-t * 30))) / SR) * np.exp(-t * 12)
    x += lp(rng.standard_normal(n), 900) * np.exp(-t * 40) * .6
    return x * g


def woodblock(f=780, g=1.0):
    n = int(.14 * SR); t = T(n)
    return (np.sin(2 * np.pi * f * t) * .7 + np.sin(2 * np.pi * f * 2.7 * t) * .3) * np.exp(-t * 42) * g


def click(g=1.0):
    n = int(.03 * SR); t = T(n)
    return hp(rng.standard_normal(n), 4200) * np.exp(-t * 260) * g


def powerdown(dur=.44, g=1.0):
    n = int(dur * SR); t = T(n); f = 640 * (90 / 640) ** (t / dur)
    ph = np.cumsum(f) / SR
    x = np.sign(np.sin(2 * np.pi * ph)) * .45 + np.sin(2 * np.pi * ph) * .55
    x = lp(x, 2600)
    return x * np.exp(-t * 4.4) * np.minimum(1, t / .004) * g


def glitch(dur=.2, g=1.0):
    n = int(dur * SR); out = np.zeros(n)
    for k in range(6):
        seg = int(rng.integers(200, 900))
        s = int(rng.integers(0, max(1, n - seg)))
        out[s:s + seg] = np.sign(rng.standard_normal(seg)) * .6
    return lp(out, 5200) * g


def sparkle_burst(g=1.0):
    out = np.zeros(int(.9 * SR))
    for i, m in enumerate([88, 91, 95, 98, 100]):
        place(out, bell(midi(m), .8, .55), i * .045)
    return out * g


def chime(f=1760, dur=.8, g=1.0):
    n = int(dur * SR); t = T(n)
    return (np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 2.01 * t) + .3 * np.sin(2 * np.pi * f * 3 * t)) * np.exp(-t * 6) * np.minimum(1, t / .003) * .5 * g


def paper_flutter(dur=.3, g=1.0):
    n = int(dur * SR); t = T(n)
    return bp(rng.standard_normal(n), 1800, 7200) * (.4 + .6 * np.abs(np.sin(2 * np.pi * 26 * t))) * np.exp(-t * 9) * g


def drone_sweep(dur, f0=42, f1=52, g=1.0):
    n = int(dur * SR); t = T(n); k = t / dur
    f = f0 + (f1 - f0) * k
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) + .5 * np.sin(2 * np.pi * np.cumsum(f * 1.5) / SR)
    x += .25 * lp(rng.standard_normal(n), 400)
    return lp(x, 700) * np.sin(np.pi * k) ** .6 * g


def crowd_swell(dur, g=1.0):
    n = int(dur * SR); t = T(n)
    x = bp(rng.standard_normal(n), 250, 2400)
    mod = .6 + .4 * np.sin(2 * np.pi * 1.7 * t)
    return lp(x * mod, 3000) * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 2 * g


# ---------------------------------------------------------------- score
music = np.zeros(N)
SFX = np.zeros(N)

CH = {
    'Dm': (62, (62, 65, 69, 74)), 'Bb': (58, (58, 62, 65, 70)), 'F': (65, (65, 69, 72, 77)),
    'C': (60, (60, 64, 67, 72)), 'Gm': (55, (55, 58, 62, 67)), 'A': (57, (57, 61, 64, 69)),
    'D': (62, (62, 66, 69, 74)), 'Bm': (59, (59, 62, 66, 71)),
}


def chord_mix(name, lvl, dur, a=.6):
    root, notes = CH[name]
    place(music, pad(notes, dur, a=a, d=.8, shape=.55), 0, lvl)


def section_bed(t0, t1, prog, lvl=.3, bass=True, a=.4):
    """slow pad progression, one chord per 2 bars"""
    t = t0; i = 0
    while t < t1 - .05:
        name = prog[i % len(prog)]
        dur = min(8 * BEAT, t1 - t)
        root, notes = CH[name]
        place(music, pad(notes, dur + .3, a=a, d=.9, shape=.5), t, lvl)
        if bass:
            place(music, sub(midi(root - 24), dur, .03, 1.2), t, lvl * .9)
        t += 8 * BEAT; i += 1


def arp(t0, t1, prog, pattern=(0, 2, 1, 3, 2, 1, 3, 2), lvl=.16, rate=.5, bright=.55, octv=1):
    t = t0; k = 0
    while t < t1 - .05:
        name = prog[int((t - t0) / (8 * BEAT)) % len(prog)]
        root, notes = CH[name]
        m = notes[pattern[k % len(pattern)]] + 12 * octv
        place(music, pluck(midi(m), .42, bright), t, lvl)
        place(music, bell(midi(m + 12), .7, .28), t, lvl * .35)
        t += BEAT * rate; k += 1


def pulse(t0, t1, root, lvl=.3, rate=1):
    t = t0
    while t < t1 - .02:
        place(music, sub(midi(root - 24), .3, .004, .18), t, lvl)
        t += BEAT * rate


def drums(t0, t1, lvl=1.0, kick_on=(0,), snare_on=(2,), hats=.5):
    """8-beat bar groove; kick_on/snare_on are beat indices in the bar"""
    bar = int(8 * BEAT * SR)
    t = t0
    while t < t1 - .02:
        for b in kick_on:
            tt = t + b * BEAT * 2
            if tt < t1: place(SFX, kick(.4, 120, 44), tt, .8 * lvl)
        for b in snare_on:
            tt = t + b * BEAT * 2
            if tt < t1: place(SFX, snare(.24), tt, .30 * lvl); place(SFX, clap(), tt, .18 * lvl)
        if hats > 0:
            for b in range(8):
                place(SFX, hat(.06, False), t + b * BEAT, .10 * hats * lvl)
        place(music, hat(.05, True), t + 7 * BEAT, .05 * lvl)
        t += 8 * BEAT


# ---- 1 hook (0 - 2.29): curious, small, wonder
section_bed(0, sh['sirf-jawab'] + .2, ['Dm', 'Bb', 'F', 'C'], .30, a=.8)
arp(0, sh['sirf-jawab'], ['Dm', 'Bb'], pattern=(0, 2, 3, 2, 1, 3, 2, 1), lvl=.18, rate=.5, bright=.45)
place(SFX, riser(.55, .34), .04, 1)
place(SFX, impact(.95, 1.6, 62), ev['sign_land'], 1.45)
place(SFX, thud(96, .22), ev['sign_land'] + .01, 1.2)
for i in range(3):
    place(SFX, woodblock(700 + i * 90, .5), .1 + i * .09, 1)
place(SFX, bell(midi(86), 1.0, .5), ev['ai_se'], 1)
for i in range(3):
    place(SFX, woodblock(900 + i * 110, .35), ev['q_marks'] + i * .12, 1)
place(SFX, whoosh(.3), ev['q_marks'] - .04, 1)

# ---- 2 answer (2.29 - 5.05): playful, ticking, a little silly
section_bed(sh['sirf-jawab'], sh['khud-kaam'] + .1, ['Bb', 'F', 'C', 'Dm'], .28, a=.25)
arp(sh['sirf-jawab'], sh['khud-kaam'], ['Bb', 'F'], pattern=(0, 1, 2, 3, 2, 1, 2, 3), lvl=.15, rate=.5, bright=.6)
place(SFX, whoosh(.26), sh['sirf-jawab'] - .18, .7)
place(SFX, pop_like := sine(560, .12, .002, .05), ev['ask'] - .02, .5)
place(SFX, bell(midi(79), .6, .5), ev['ask'], 1)
place(SFX, sine(720, .12, .002, .04), ev['answer'] - .02, .5)
place(SFX, bell(midi(84), .7, .55), ev['answer'], 1)
for x in ev['answer_lines']:
    place(SFX, click(.8), x, 1); place(SFX, paper_flutter(.18, .35), x, 1)
place(SFX, chime(midi(91), .7, .55), ev['answer_ok'], 1)
place(SFX, sparkle_burst(.28), ev['answer_ok'] + .02, 1)
for x in ev['ticks']:
    place(SFX, click(.9), x, 1); place(SFX, woodblock(980, .4), x + .01, 1)

# ---- 3 work itself (5.05 - 6.12): light, bouncy, productive
section_bed(sh['khud-kaam'], sh['gartner-board'], ['F', 'C'], .3, a=.2)
arp(sh['khud-kaam'], sh['gartner-board'], ['F'], pattern=(0, 2, 1, 3), lvl=.16, rate=.5, bright=.65)
place(SFX, whoosh(.3), sh['khud-kaam'] - .2, .75)
for i, x in enumerate(ev['ticks']):
    place(SFX, paper_flutter(.26, .5), x + .04, 1)
    place(SFX, woodblock(1100 + i * 120, .3), x, 1)
place(SFX, glitch(.12, .25), sh['gartner-board'] - .12, 1)

# ---- 4 Gartner (6.12 - 8.57): the turn. minor, tension rising
section_bed(sh['gartner-board'], sh['forty-percent'] + .2, ['Dm', 'Bb', 'Gm', 'A'], .34, a=.5)
pulse(sh['gartner-board'], sh['forty-percent'], 50, .16, rate=1.5)
place(SFX, riser(.5, .3), sh['gartner-board'] - .45, 1)
place(SFX, thud(80, .4, .8), sh['gartner-board'], 1)
place(SFX, woodblock(660, .5), ev['gartner'], 1)
for i in range(4):
    place(SFX, click(.45), ev['cal'] + i * .09, 1)
place(SFX, bell(midi(74), 1.2, .5), ev['cal'], 1)

# ---- 5 forty percent (8.57 - 12.42): driving, ticking clock, four deaths
section_bed(sh['forty-percent'], sh['screen-se-bahar'] + .2, ['Gm', 'A', 'Dm', 'Bb'], .36, a=.25)
drums(sh['forty-percent'], sh['screen-se-bahar'], .85, kick_on=(0, 1.5), snare_on=(1, 3), hats=1)
pulse(sh['forty-percent'], sh['screen-se-bahar'], 50, .2, rate=.5)
for i in range(9):
    place(SFX, click(.35), ev['count'] + i * .06, 1)
place(SFX, riser(.55, .45), ev['count'] - .5, 1)
place(SFX, impact(.8, 1.4, 58), ev['count'], 1)
for i, x in enumerate(ev['off']):
    place(SFX, powerdown(.44, .55), x, 1)
    place(SFX, glitch(.10 + i * .02, .3), x + .01, 1)
    place(SFX, thud(90, .18, .35), x + .05, 1)
for i in range(5):
    place(SFX, click(.3), ev['flick'] + i * .07, 1)
    place(SFX, glitch(.05, .2), ev['flick'] + i * .07, 1)
for i in range(3):
    place(SFX, click(.4), ev['plus'] - .02 + i * .03, 1)
place(SFX, bell(midi(86), 1.4, .55), ev['plus'], 1)
place(SFX, sparkle_burst(.3), ev['plus'] + .02, 1)

# ---- 6 out of the screen (12.42 - 15.64): whoosh, pop, land. bright again
section_bed(sh['screen-se-bahar'], sh['robots-drones-cars'] + .2, ['Bb', 'F', 'C'], .32, a=.2)
arp(sh['screen-se-bahar'], sh['robots-drones-cars'], ['Bb', 'F'], pattern=(0, 2, 1, 3, 2, 3, 1, 2), lvl=.17, rate=.5, bright=.7)
drums(sh['screen-se-bahar'] + .2, sh['robots-drones-cars'], .7, kick_on=(0, 2), snare_on=(2,), hats=.7)
place(SFX, whoosh(.4), sh['screen-se-bahar'] - .22, .85)
place(SFX, riser(.7, .3), ev['bot_out'] - .7, 1)
place(SFX, glitch(.16, .4), ev['bot_out'], 1)
place(SFX, whoosh(.5, False, .7), ev['bot_out'], 1)
place(SFX, sine(300, .3, .002, .12), ev['bot_out'], .6)
place(SFX, impact(.7, 1.0, 62), ev['land'], 1)
place(SFX, bell(midi(81), .9, .5), ev['land'] + .05, 1)

# ---- 7 robots/drones/cars (15.64 - 17.65): groovy, wheels and rotors
section_bed(sh['robots-drones-cars'], sh['abhi-door'] + .1, ['F', 'C', 'Bb', 'C'], .3, a=.15)
drums(sh['robots-drones-cars'], sh['abhi-door'], 1.0, kick_on=(0, 1.5, 2.5), snare_on=(2,), hats=1.1)
arp(sh['robots-drones-cars'], sh['abhi-door'], ['F', 'C'], pattern=(0, 1, 2, 3, 1, 2, 3, 2), lvl=.18, rate=.5, bright=.75)
place(SFX, whoosh(.28), sh['robots-drones-cars'] - .2, .7)
place(SFX, sine(180, .5, .01, .25), ev['rover'], .8)          # rover servo
place(SFX, click(.6), ev['rover'], 1)
place(SFX, saw(220, .9, .05, .5), ev['drone'], .22)            # drone buzz body
place(SFX, bp(rng.standard_normal(int(.9 * SR)), 900, 3600) * np.exp(-T(int(.9 * SR)) * 2), ev['drone'], .5)
place(SFX, kick(.3, 90, 40), ev['car'], .7)
place(SFX, horn_f := sine(392, .12, .01, .1), ev['car'] + .28, .5)
place(SFX, sine(494, .12, .01, .1), ev['car'] + .42, .4)
place(SFX, whoosh(.3), ev['car'] + .2, .3)

# ---- 8 still far (17.65 - 19.81): wistful, wide, empty
section_bed(sh['abhi-door'], sh['qanoon'] + .1, ['Dm', 'Bb'], .26, a=1.2)
for k in range(5):
    place(music, bell(midi([86, 84, 81, 79, 77][k]), 1.6, .3), sh['abhi-door'] + k * BEAT * 2, 1)
place(SFX, whoosh(.35, False, .6), sh['abhi-door'] - .2, 1)
place(SFX, crowd_swell(1.2, .18), sh['abhi-door'] + .2, 1)
place(SFX, chime(midi(84), 1.0, .4), ev['zoom'], 1)
place(SFX, riser(.6, .18), ev['zoom'] - .5, 1)

# ---- 9 the law (19.81 - 24.92): ominous, ceremonial, then confident
section_bed(sh['qanoon'], sh['qanoon'] + 2.6, ['Dm', 'Bb', 'Gm', 'A'], .34, a=.7)
drums(sh['qanoon'], sh['qanoon'] + 2.8, .5, kick_on=(0,), snare_on=(), hats=.4)
place(SFX, whoosh(.4), sh['qanoon'] - .3, .9)
place(SFX, riser(.9, .35), ev['gavel'] - .9, 1)
place(SFX, impact(1.0, 2.2, 52), ev['gavel'], 1)
place(SFX, woodblock(420, .8), ev['gavel'] + .02, 1)
place(SFX, glitch(.12, .2), ev['gavel'] + .05, 1)
place(SFX, woodblock(700, .5), ev['cal2'] - .04, 1)
place(SFX, bell(midi(79), 1.4, .55), ev['cal2'], 1)
section_bed(sh['qanoon'] + 3.0, sh['nigrani'] + .1, ['F', 'C', 'Dm', 'Bb'], .3, a=.4)
arp(sh['qanoon'] + 3.0, sh['nigrani'], ['F', 'C'], pattern=(0, 1, 2, 3, 2, 3, 1, 2), lvl=.17, rate=.5, bright=.6)
place(SFX, whoosh(.35), ev['flag'] - .2, .6)
place(SFX, sparkle_burst(.45), ev['flag'], 1)
place(SFX, chime(midi(88), .9, .5), ev['cert'], 1)

# ---- 10 oversight (24.92 - 30): resolve, warm and big
section_bed(sh['nigrani'], vo_end + .1, ['Bb', 'F', 'C', 'D'], .34, a=.4)
drums(sh['nigrani'] + .1, vo_end, .8, kick_on=(0, 2), snare_on=(2,), hats=.8)
arp(sh['nigrani'] + .2, vo_end, ['Bb', 'F', 'C'], pattern=(0, 2, 1, 3, 2, 1, 3, 2), lvl=.19, rate=.5, bright=.7)
place(SFX, whoosh(.4), sh['nigrani'] - .25, .8)
place(SFX, thud(70, .5, .7), sh['nigrani'] + .3, 1)
place(SFX, bell(midi(74), 1.5, .4), sh['nigrani'] + .35, 1)
place(SFX, click(1.0), ev['press'], 1)
place(SFX, impact(.5, .9, 70), ev['press'] + .02, 1)
place(SFX, chime(midi(84), .8, .6), ev['press'] + .05, 1)
place(SFX, riser(.8, .4), ev['end'] - .8, 1)
place(SFX, brassy([62, 66, 69, 74], 1.8, .55), vo_end - .05, 1)
place(SFX, impact(.9, 2.4, 62), vo_end - .02, 1)
place(SFX, sparkle_burst(.6), ev['end'], 1)
place(SFX, bell(midi(86), 1.8, .5), ev['end'], 1)

# ---------------------------------------------------------------- mix
vo, vsr = sf.read('audio/vo.wav')
if vo.ndim > 1:
    vo = vo.mean(1)
if vsr != SR:
    vo = signal.resample_poly(vo, SR, vsr)
vo = hp(vo, 85)
envv = np.abs(signal.hilbert(vo)); envv = lp(envv, 24)
gain = np.where(envv > .16, (.16 / np.maximum(envv, 1e-6)) ** .40, 1.0)
vo = vo * gain
# presence/air lift + low-mid tidy so the words cut through the bed
b, a = signal.butter(2, 240 / (SR / 2), 'high'); vo = signal.lfilter(b, a, vo)
b, a = signal.butter(2, [1800 / (SR / 2), 5200 / (SR / 2)], 'band'); vo = vo + .42 * signal.lfilter(b, a, vo)
b, a = signal.butter(2, 7200 / (SR / 2), 'high'); vo = vo + .22 * signal.lfilter(b, a, vo)
b, a = signal.butter(1, 380 / (SR / 2), 'low'); vo = vo - .16 * signal.lfilter(b, a, vo)
vo = vo / np.max(np.abs(vo)) * .95
VO = np.zeros(N); VO[:min(N, len(vo))] = vo[:N]

tt = np.arange(N) / SR

# ---- music: roll off the sub, soften the top, tame -> glue -> stereo
b, a = signal.butter(2, 34 / (SR / 2), 'high'); music = signal.lfilter(b, a, music)
b, a = signal.butter(1, 2400 / (SR / 2), 'low'); music = .72 * music + .28 * signal.lfilter(b, a, music)
music = music / (np.max(np.abs(music)) + 1e-9)

# ---- sfx: air + punch
b, a = signal.butter(2, 6800 / (SR / 2), 'high'); SFX = SFX + .16 * signal.lfilter(b, a, SFX)
SFX = SFX / (np.max(np.abs(SFX)) + 1e-9)

# ---- arrangement dynamics: quiet hook, lift into the Gartner drop, thin
#      out for the long shot down the road, biggest at the end
arc_x = [0, 1.2, 2.29, 4.4, 5.1, 6.12, 7.2, 8.57, 10.2, sh['screen-se-bahar'], 12.55,
         15.3, sh['robots-drones-cars'], 16.6, sh['abhi-door'], 18.6, sh['qanoon'], 20.3,
         21.0, sh['nigrani'], 26.5, ev['press'], 29.0, DUR]
arc_y = [.40, .50, .60, .52, .60, .62, .86, 1.16, 1.10, .80, 1.0,
         .95, 1.02, 1.0, .55, .62, .92, 1.05,
         .95, 1.0, 1.06, 1.16, 1.05, .55]
arc = np.interp(tt, arc_x, arc_y)
arc = lp(arc, 6)  # smooth the automation so it breathes instead of stepping

# ---- the voice ducks the bed (sidechain-ish), and the bed ducks INTO hits
venv = lp(np.abs(VO), 12); vtrack = np.clip((venv - .008) / .030, 0, 1)
duck = 1 - .82 * vtrack
pre = np.ones(N)
for h in [ev['count'], ev['land'], ev['gavel'], ev['press'], vo_end - .02, sh['gartner-board'], sh['qanoon']]:
    a0 = int((h - .26) * SR); a1 = int(h * SR); a2 = int((h + .05) * SR)
    if a0 < 0 or a2 >= N:
        continue
    pre[a0:a1] = np.minimum(pre[a0:a1], np.linspace(1, .42, a1 - a0))
    pre[a1:a2] = np.minimum(pre[a1:a2], np.linspace(.42, 1, a2 - a1))
pre = lp(pre, 60)

musicL = music * .21 * arc * pre
musicR = np.roll(music, int(.009 * SR)) * .21 * arc * pre
# the bed gets out of the way of the words
musicL *= duck; musicR *= duck

# ---- sfx bus: hits stay full even when the score drops away
sfxL = SFX * 1.55 * (.68 + .32 * arc)
sfxR = np.roll(SFX, int(.004 * SR)) * 1.55 * (.68 + .32 * arc)

# ---- a short shared room so everything sits in the same space
ir_n = int(.85 * SR); ir_t = T(ir_n)
ir = rng.standard_normal(ir_n) * np.exp(-ir_t * 7.4)
ir = lp(ir, 4600); ir /= np.max(np.abs(ir))
send = signal.fftconvolve(musicL * .18 + sfxL * .10, ir)[:N] * .30

mixL = VO * 1.0 + musicL + sfxL + send
mixR = VO * 1.0 + musicR + sfxR + np.roll(send, 260)

# ---- master: light bus compression, no brickwalling
def bus_comp(x, thresh=.62, ratio=2.0):
    a = np.abs(x); over = a > thresh
    y = x.copy(); y[over] = np.sign(x[over]) * (thresh + (a[over] - thresh) / ratio)
    return y


out = np.stack([bus_comp(mixL), bus_comp(mixR)], 1)
fl = int(.5 * SR); out[-fl:] *= np.linspace(1, 0, fl)[:, None] ** 1.5
out[:int(.02 * SR)] *= np.linspace(0, 1, int(.02 * SR))[:, None]
# peak-normalise only if we'd actually clip; otherwise keep the internal balance
pk = np.max(np.abs(out))
if pk > .95:
    out = out * (.95 / pk)
out = out / (np.max(np.abs(out)) + 1e-9) * .93
sf.write('audio/mix.wav', out, SR)
rms = float(20 * np.log10(np.sqrt(np.mean(out ** 2))))
print('music+sfx', out.shape, 'rms dB', round(rms, 1), 'peak', round(float(np.max(np.abs(out))), 3))
