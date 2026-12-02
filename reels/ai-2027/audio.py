"""Music and sound effects for the reel, synthesised in code and placed on the voiceover timeline.

Reads audio/vo.wav and audio/cues.json (written by tools/build_vo.py), writes audio/mix.wav.
"""
import json

import numpy as np
import soundfile as sf
from scipy import signal

SR = 44100
C = json.load(open('audio/cues.json'))
DUR = C['dur']
N = int((DUR + 0.5) * SR)          # the mux trims the mix to the picture
rng = np.random.default_rng(3)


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


# ---------------- SFX ----------------
def whoosh(dur=.35, up=True):
    n = int(dur * SR); x = rng.standard_normal(n); t = T(n)
    lo, hi = bp(x, 250, 1200), bp(x, 1500, 6000); k = np.linspace(0, 1, n) if up else np.linspace(1, 0, n)
    e = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.5
    return (lo * (1 - k) + hi * k) * e * 1.6


def thud(f0=70, dur=.35, g=1):
    n = int(dur * SR); t = T(n); f = f0 * (1 + 1.5 * np.exp(-t * 30))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 12)
    x += lp(rng.standard_normal(n), 900) * np.exp(-t * 40) * .6
    return x * g


def clang(f0=520, dur=1.0):
    n = int(dur * SR); t = T(n); x = np.zeros(n)
    for k, (r, a, d) in enumerate([(1, 1, 5), (2.76, .6, 7), (5.4, .4, 10), (8.9, .25, 14), (1.5, .5, 6)]):
        x += a * np.sin(2 * np.pi * f0 * r * t + k) * np.exp(-t * d)
    x += hp(rng.standard_normal(n), 2000) * np.exp(-t * 60) * .8
    return x * .5 + thud(90, dur, .7)[:n]


def pluck(f, dur=.5):
    n = int(dur * SR); p = int(SR / f); buf = rng.uniform(-1, 1, p); out = np.zeros(n)
    for i in range(n):
        out[i] = buf[i % p]
        buf[i % p] = .5 * (buf[i % p] + buf[(i + 1) % p]) * .995
    return out


def chime(f=1760, dur=.8):
    n = int(dur * SR); t = T(n)
    return (np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 2.01 * t) + .3 * np.sin(2 * np.pi * f * 3 * t)) * np.exp(-t * 6) * np.minimum(1, t / .003) * .5


def sparkle_sfx():
    out = np.zeros(int(.7 * SR))
    for i, f in enumerate([2093, 2637, 3136, 4186]):
        place(out, chime(f, .5) * .5, i * .05)
    return out


def tick():
    n = int(.04 * SR); t = T(n)
    return hp(rng.standard_normal(n), 3000) * np.exp(-t * 200) * .8 + np.sin(2 * np.pi * 2400 * t) * np.exp(-t * 150) * .4


def pop(f=600):
    n = int(.12 * SR); t = T(n); fr = f * (1 + 2 * t * 10)
    return np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.exp(-t * 40)


def boing(f=220, dur=.5):
    n = int(dur * SR); t = T(n); fr = f * (1 + .35 * np.sin(2 * np.pi * 9 * t) * np.exp(-t * 3)) * (1 + t)
    return np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.exp(-t * 5) * .6


def scribble(dur=.18):
    n = int(dur * SR); t = T(n)
    return bp(rng.standard_normal(n), 1500, 6000) * (0.5 + .5 * np.sin(2 * np.pi * 30 * t)) * np.sin(np.pi * t / dur) * .5


def flip():
    n = int(.09 * SR); t = T(n)
    return bp(rng.standard_normal(n), 1200, 7000) * np.exp(-t * 45) * .7


def powerdown(dur=.4):
    n = int(dur * SR); t = T(n); f = 620 * (120 / 620) ** (t / dur); ph = np.cumsum(f) / SR
    x = np.sign(np.sin(2 * np.pi * ph)) * .5 + np.sin(2 * np.pi * ph) * .5
    return lp(x, 2500) * np.exp(-t * 5) * np.minimum(1, t / .005) * .6


def horn():
    out = np.zeros(int(.42 * SR))
    for k in range(2):
        n = int(.15 * SR); t = T(n)
        x = (np.sin(2 * np.pi * 440 * t) + .6 * np.sin(2 * np.pi * 554 * t) + .3 * np.sin(2 * np.pi * 880 * t)) * np.minimum(1, t / .008) * np.minimum(1, (.15 - t) / .02)
        place(out, x * .35, k * .2)
    return out


def buzz(dur=.9):
    n = int(dur * SR); t = T(n); ph = (190 * t) % 1
    x = lp(2 * ph - 1, 1800) * (.6 + .4 * np.sin(2 * np.pi * 34 * t))
    return x * np.minimum(1, t / .15) * np.minimum(1, (dur - t) / .25) * .3


sh = {s['name']: s['s'] for s in C['shots']}
ev = C['events']
vo_end = C['vo_end']
sfx = np.zeros(N)
for name in ('sirf-jawab', 'gartner-board', 'screen-se-bahar', 'abhi-door', 'qanoon'):
    place(sfx, whoosh(.36), sh[name] - .22, .35)
# 1 hook: the sign lands, the boards pop, the bot hops, question marks
place(sfx, thud(70, .35, .7), ev['sign_land'], .55)
for i in range(3):
    place(sfx, pop(420 + i * 90), sh['hook'] + .1 + i * .09, .28)
place(sfx, boing(260, .35), ev['ai_se'] - .05, .3)
for i in range(3):
    place(sfx, pop(700 + i * 120), ev['q_marks'] + i * .12, .22)
# 2 sirf jawab: bubbles, the typed answer, the tick
place(sfx, pop(520), ev['ask'] - .05, .32)
place(sfx, pop(640), ev['answer'] - .05, .32)
for x in ev['answer_lines']:
    place(sfx, tick(), x, .4)
place(sfx, chime(1568, .6) * .6, ev['answer_ok'], .3)
# 3 khud kaam: tasks ticked off
for x in ev['ticks']:
    place(sfx, tick(), x, .5)
    place(sfx, whoosh(.25), x + .02, .12)
# 4 gartner board
place(sfx, pop(480), ev['gartner'] - .05, .32)
place(sfx, flip(), ev['cal'] - .05, .5)
place(sfx, scribble(.3), ev['cal'] + .18, .3)
# 5 forty percent: counter, four power-downs, one flicker
for i in range(9):
    place(sfx, tick() * .5, ev['count'] + i * .06, .32)
place(sfx, pop(820), ev['count'] + .55, .3)
place(sfx, pop(980), ev['plus'], .3)
for x in ev['off']:
    place(sfx, powerdown(.38), x, .42)
    place(sfx, thud(90, .2, .4), x + .05, .3)
for i in range(5):
    place(sfx, tick() * .35, ev['flick'] + i * .07, .3)
# 6 screen se bahar: pop out, land
place(sfx, pop(500), sh['screen-se-bahar'] + .1, .25)
place(sfx, pop(900), ev['bot_out'], .4)
place(sfx, whoosh(.45), ev['bot_out'], .3)
place(sfx, thud(65, .35, .8), ev['land'], .6)
# 7 robots, drones, cars
place(sfx, boing(240, .4), ev['rover'] - .05, .3)
place(sfx, buzz(1.0), ev['drone'] - .1, .32)
place(sfx, horn(), ev['car'] + .25, .34)
# 8 abhi door
place(sfx, pop(560), ev['zoom'] - .05, .3)
for i in range(4):
    place(sfx, tick() * .3, sh['abhi-door'] + .5 + i * .4, .25)
# 9 qanoon: the gavel, the date, the stars
place(sfx, whoosh(.3), ev['gavel'] - .3, .25)
place(sfx, thud(55, .5, .9), ev['gavel'], .8)
place(sfx, clang(190, .5) * .35, ev['gavel'], .5)
place(sfx, flip(), ev['cal2'] - .05, .5)
place(sfx, scribble(.3), ev['cal2'] + .22, .3)
place(sfx, sparkle_sfx(), ev['flag'], .28)
place(sfx, chime(1320, .7) * .6, ev['cert'], .3)
# 10 nigrani: banner, the button, the sparkle
place(sfx, thud(75, .3, .6), sh['nigrani'] + .3, .45)
place(sfx, tick() * .6, ev['press'] + .1, .6)
place(sfx, pop(300), ev['press'] + .12, .35)
place(sfx, sparkle_sfx(), ev['end'], .34)

# ---------------- music: a quiet plucked underscore, ducked under the voice ----------------
BEAT = 60 / 104


def midi(m):
    return 440 * 2 ** ((m - 69) / 12)


plk_cache = {}


def pizz(m, dur=.45, g=1.0):
    k = ('pz', m, round(dur, 2))
    if k not in plk_cache:
        x = pluck(midi(m), dur); n = len(x); t = T(n)
        x = bp(x, 180, 3500) * np.exp(-t * 7) + bp(rng.standard_normal(n), 1500, 5000) * np.exp(-t * 300) * .15
        plk_cache[k] = x / (np.max(np.abs(x)) + 1e-9)
    return plk_cache[k] * g


def glock(m, dur=1.2, g=1.0):
    n = int(dur * SR); t = T(n); f = midi(m)
    x = (np.sin(2 * np.pi * f * t) + .35 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 6) + .15 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 12))
    return x * np.exp(-t * 3.5) * np.minimum(1, t / .002) * .5 * g


def reed(m, dur=.22, g=1.0):
    n = int(dur * SR); t = T(n); f = midi(m); ph = (f * t) % 1
    x = lp(np.sign(np.sin(2 * np.pi * ph)) * .6 + (2 * ph - 1) * .4, 900)
    return x * np.minimum(1, t / .015) * np.exp(-t * 6) * np.minimum(1, (dur - t) / .03) * .5 * g


def strings(ms, dur, g=1.0):
    n = int(dur * SR); t = T(n); x = np.zeros(n)
    for m in ms:
        for d in (-.004, 0, .005):
            ph = np.cumsum(midi(m) * (1 + d) * (1 + .003 * np.sin(2 * np.pi * 5 * t))) / SR
            x += 2 * (ph % 1) - 1
    x = lp(x / (len(ms) * 3), 1100); e = np.minimum(1, t / .5) * np.minimum(1, (dur - t) / .5)
    return x * e * g


DM = [(38, (62, 65, 69)), (43, (62, 67, 71)), (38, (62, 65, 69)), (45, (61, 64, 67))]
DMAJ = [(38, (62, 66, 69)), (43, (62, 67, 71)), (45, (61, 64, 69)), (38, (62, 66, 69))]
motif = [(0, 74), (.5, 77), (1, 81), (2, 79), (2.5, 77), (3, 76)]
music = np.zeros(N)


def playful(t0, t1, prog, g=1.0, glock_on=True, stabs=True):
    t = t0; bar = 0
    while t < t1 - .05:
        root, ch = prog[bar % 4]
        place(music, pizz(root, .5, .9), t, g); place(music, pizz(root + 7, .5, .7), t + 2 * BEAT, g)
        if stabs:
            for bt in (1, 3):
                for m in ch:
                    place(music, pizz(m - 12, .3, .28), t + bt * BEAT, g)
        if glock_on and bar % 2 == 0:
            for (bt, m) in motif:
                mm = m if prog is DM else m + (1 if m % 12 in (5,) else 0)
                if t + bt * BEAT < t1:
                    place(music, glock(mm, 1.0, .35), t + bt * BEAT, g)
        t += 4 * BEAT; bar += 1


def sneak(t0, t1, g=1.0):
    steps = [38, 38, 41, 40, 39, 38, 36, 37]
    t = t0; i = 0
    while t < t1 - .05:
        place(music, reed(steps[i % 8] + 12, .2, .8), t, g); place(music, pizz(steps[i % 8], .35, .6), t, g)
        t += BEAT; i += 1


A, B, D, E, F = sh['gartner-board'], sh['screen-se-bahar'], sh['abhi-door'], sh['qanoon'], sh['nigrani']
# hook + agents: light and curious
playful(0, A, DM, .8, glock_on=False)
# the turn + the number: a low pad and a sparse pulse
place(music, strings((50, 57, 62), B - A + .1, .35), A)
for k in range(int((B - A) / (BEAT * 1.5))):
    place(music, pizz([38, 45][k % 2], .6, .5), A + k * BEAT * 1.5)
# physical AI: brighter
playful(B, D, DM, .75, glock_on=True)
# "abhi door": wistful
place(music, strings((50, 57, 62, 65), E - D + .1, .3), D)
for k in range(int((E - D) / (BEAT * 2))):
    place(music, glock([74, 77, 72, 69][k % 4], 1.2, .22), D + k * BEAT * 2)
# the law: tiptoe
sneak(E, F, .8)
place(music, strings((50, 56, 62), F - E + .1, .22), E)
# the payoff: bright D major, then the last chord
playful(F, vo_end - .3, DMAJ, .9)
place(music, strings((50, 57, 62, 66), 1.2, .5), vo_end - .3)
for m in (62, 66, 69, 74):
    place(music, pizz(m - 12, .8, .5), vo_end - .3)
    place(music, glock(m + 12, 1.3, .25), vo_end - .3)
music = lp(music, 6000)

# ---------------- VO + mix ----------------
vo, vsr = sf.read('audio/vo.wav')
if vo.ndim > 1:
    vo = vo.mean(1)
if vsr != SR:
    vo = signal.resample_poly(vo, SR, vsr)
vo = hp(vo, 90)
envv = np.abs(signal.hilbert(vo)); envv = lp(envv, 20)             # gentle compression
gain = np.where(envv > .15, (.15 / np.maximum(envv, 1e-6)) ** .4, 1.0)
vo = vo * gain
vo = vo / np.max(np.abs(vo)) * .9
VO = np.zeros(N); VO[:min(N, len(vo))] = vo[:N]
venv = lp(np.abs(VO), 6); vtrack = np.clip(venv / .05, 0, 1)
duck = 1 - .55 * vtrack                                                # duck the music under the voice
mixL = VO * 1.0 + music * .22 * duck + sfx * .7
out = np.stack([mixL, mixL], 1)
fade = np.ones(N); fl = int(.5 * SR); fade[-fl:] = np.linspace(1, 0, fl)
out *= fade[:, None]
pk = np.max(np.abs(out)); out = out / pk * .89
sf.write('audio/mix.wav', out, SR)
print('done', out.shape, 'rms dB', round(float(20 * np.log10(np.sqrt(np.mean(out ** 2)))), 1))
