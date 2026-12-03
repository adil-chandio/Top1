"""Score + sound design for the PLANTHOPPER GEARS reel (English).

A different musical brief from ai-2027: this one has to feel cold, close and
controlled, not epic. Three rules drive it:

  * the voice is the only thing that is ever loud. Everything else is a texture;
  * each "Meanwhile..." lands on a hard downbeat, so the lies and the truth are
    separated by rhythm, not by volume;
  * the word CONTROL gets one big hit and then the music basically stops, so
    the last two lines are carried by the voice alone.

Material comes from the CC0 library fetched for ai-2027 (reels/ai-2027/sfx),
including real stereo impulse responses for the room.

Reads audio/vo.wav + audio/cues.json, writes audio/mix.wav.
"""
import json
import os
import subprocess
import tempfile

import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from scipy import signal

SR = 48000
ROOT = os.path.dirname(os.path.abspath(__file__))
SFXDIR = os.path.join(os.path.dirname(ROOT), 'ai-2027', 'sfx')
FFMPEG = os.path.join(os.path.dirname(ROOT), 'bin', 'ffmpeg')
if not os.path.exists(FFMPEG):
    FFMPEG = 'ffmpeg'

C = json.load(open(os.path.join(ROOT, 'audio/cues.json')))
DUR = C['dur']
N = int((DUR + 0.6) * SR)
EV = C['events']
SH = {s['name']: s for s in C['shots']}
VO_END = C['vo_end']
BEAT = 60 / 96                       # insect-quick
BAR = BEAT * 4
rng = np.random.default_rng(7)


# ------------------------------------------------------------------ io / dsp
def load(path, offset=None, dur=None):
    src = os.path.join(SFXDIR, path)
    if src.endswith('.wav'):
        x, sr = sf.read(src, always_2d=True, dtype='float32')
    else:
        with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as f:
            tmp = f.name
        subprocess.run([FFMPEG, '-v', 'error', '-y', '-i', src, '-ar', str(SR),
                        '-ac', '2', '-c:a', 'pcm_f32le', tmp], check=True)
        x, sr = sf.read(tmp, always_2d=True, dtype='float32')
        os.unlink(tmp)
    if sr != SR:
        x = signal.resample_poly(x, SR, sr, axis=0).astype(np.float32)
    if x.shape[1] == 1:
        x = np.repeat(x, 2, 1)
    if offset is not None:
        x = x[int(offset * SR):]
    if dur is not None:
        x = x[:int(dur * SR)]
    return np.ascontiguousarray(x.astype(np.float32))


def onset_of(x, thresh=.25):
    m = np.abs(x).max(1)
    hop = int(.005 * SR)
    e = np.array([m[i:i + hop].max() for i in range(0, max(1, len(m) - hop), hop)])
    if len(e) < 4:
        return 0.0
    k = int(np.argmax(e > e.max() * thresh))
    return max(0.0, k * hop / SR - .004)


def trim_to_onset(x, pad=.002):
    i = max(0, int((onset_of(x) - pad) * SR))
    return x[i:]


def norm(x, p=1.0):
    return x / (np.max(np.abs(x)) + 1e-9) * p


def fade(x, a=.002, d=.02):
    n = len(x)
    if x.ndim == 1:                     # mono: do not multiply by an (n, 1) column
        n = len(x)
        e = np.ones(n, dtype=np.float32)
        na, nd = max(1, int(a * SR)), max(1, int(d * SR))
        e[:na] = np.linspace(0, 1, na)
        e[-nd:] = np.linspace(1, 0, nd)
        return x * e
    e = np.ones((n, 1), dtype=np.float32)
    na, nd = max(1, int(a * SR)), max(1, int(d * SR))
    e[:na, 0] = np.linspace(0, 1, na)
    e[-nd:, 0] = np.linspace(1, 0, nd)
    return x * e


def bp(x, lo, hi, o=2):
    return signal.sosfilt(signal.butter(o, [lo / (SR / 2), min(hi / (SR / 2), .99)], 'band',
                                       output='sos'), x, axis=0)


def lp(x, f, o=2):
    return signal.sosfilt(signal.butter(o, min(f / (SR / 2), .99), 'low', output='sos'), x, axis=0)


def hp(x, f, o=2):
    return signal.sosfilt(signal.butter(o, max(f / (SR / 2), .0001), 'high', output='sos'), x, axis=0)


def env_follow(x, ms=8):
    a = np.exp(-1.0 / (SR * ms / 1000))
    m = np.abs(x)
    if m.ndim > 1:
        m = m.max(1)
    return signal.lfilter([1 - a], [1, -a], m)


def pan_gain(p):
    th = (p + 1) * np.pi / 4
    return np.cos(th), np.sin(th)


# ------------------------------------------------------------------ buses
MUS = np.zeros((N, 2), np.float32)
SFXL = np.zeros(N, np.float32)
SFXR = np.zeros(N, np.float32)
AUXL = np.zeros(N, np.float32)
AUXR = np.zeros(N, np.float32)


def put(buf, x, at, gain=1.0, pan=0.0, send=0.0):
    if x.ndim == 1:
        gl, gr = pan_gain(pan)
        x = np.stack([x * gl, x * gr], 1)
    i = int(round(at * SR))
    if i < 0:
        x = x[-i:]
        i = 0
    if i >= len(buf) or len(x) == 0:
        return
    n = min(len(x), len(buf) - i)
    buf[i:i + n] += x[:n] * gain
    if send:
        AUXL[i:i + n] += x[:n, 0] * gain * send
        AUXR[i:i + n] += x[:n, 1] * gain * send


def put_fx(x, at, gain=1.0, pan=0.0, send=.09):
    gl, gr = pan_gain(pan)
    i = int(round(at * SR))
    if i < 0:
        x = x[-i:]
        i = 0
    if i >= len(SFXL) or len(x) == 0:
        return
    n = min(len(x), len(SFXL) - i)
    if x.ndim == 2:
        l, r = x[:n, 0], x[:n, 1]
    else:
        l = r = x[:n]
    SFXL[i:i + n] += l * gain * gl
    SFXR[i:i + n] += r * gain * gr
    AUXL[i:i + n] += (l + r) * .5 * gain * send
    AUXR[i:i + n] += (l + r) * .5 * gain * send


# ------------------------------------------------------------------ material
print('loading material...')
CINE = trim_to_onset(load('lib/04_Climax_Impacts/cinematic_trailer_boom.mp3'))
SUBDROP = trim_to_onset(load('lib/01_Hooks/sub_bass_rumble_drop.mp3', dur=3.2))
BASS808 = trim_to_onset(load('lib/04_Climax_Impacts/808_bass_drop.mp3', dur=2.8))
LOWBOOM = trim_to_onset(load('kenney/DSGNBoom_LowBoom01_Kenney_KenneySciFi.ogg'))
METAL = [trim_to_onset(load(f'kenney/METLImpt_MetalHit0{i}_Kenney_KenneySciFi.ogg')) for i in (1, 2, 3)]
CRUNCH = trim_to_onset(load('kenney/EXPLDsgn_CrunchBlast01_Kenney_KenneySciFi.ogg'))
PHONE = trim_to_onset(load('lib/02_Context_UI/mouse_click.mp3')) if os.path.exists(
    os.path.join(SFXDIR, 'lib/02_Context_UI/mouse_click.mp3')) else None
SHUTTER = trim_to_onset(load('lib/05_Reactions/camera_shutter.mp3'))
WHOOSH = trim_to_onset(load('lib/niche_variations/fabric_swoosh.mp3', dur=1.3))
GLITCH = load('lib/01_Hooks/glitch_hologram_whoosh.mp3', offset=.2, dur=1.6)
REV_CYM = load('lib/06_Outro/reverse_cymbal_swell.mp3', dur=2.85)
TENSION = load('lib/03_Tension/synth_tension_riser.mp3', offset=1.88, dur=4.2)
STR_RISER = load('lib/03_Tension/strings_riser_impact.mp3', offset=2.88, dur=3.4)
PING = trim_to_onset(load('lib/05_Reactions/light_ping_chime.mp3', dur=1.9))
VIBRA = load('lib/05_Reactions/success_vibraphone_triad.mp3')
GLASS = trim_to_onset(load('lib/niche_variations/glass_ping.mp3'))
TICK = trim_to_onset(load('lib/02_Context_UI/chalkboard_tap.mp3')) if os.path.exists(
    os.path.join(SFXDIR, 'lib/02_Context_UI/chalkboard_tap.mp3')) else METAL[0]
DRONE = load('lib/03_Tension/low_frequency_bass_drone.mp3', dur=10.0)
DRONE_DARK = load('lib/niche_variations/dark_subharmonic_drone.mp3', dur=10.0)
PADWARM = load('lib/06_Outro/warm_ambient_pad_chord.mp3', dur=6.0)
WIND = load('lib/niche_variations/howling_wind.mp3', offset=1.0, dur=4.0)
IR = load('ir/Ambient Tail.wav', dur=3.0)
IR2 = load('ir/Flying Through Time and Space.wav')


# ------------------------------------------------------------------ voices
def midi(m):
    return 440 * 2 ** ((m - 69) / 12)


CH = {(0, 'min'): (57, (57, 60, 64, 69)), (0, 'maj'): (57, (57, 61, 64, 69)),
      (5, 'min'): (50, (50, 53, 57, 62)), (5, 'maj'): (50, (50, 54, 57, 62)),
      (3, 'min'): (53, (53, 56, 60, 65)), (3, 'maj'): (53, (53, 57, 60, 65)),
      (7, 'min'): (55, (55, 58, 62, 67)), (10, 'maj'): (58, (58, 62, 65, 70)),
      (8, 'maj'): (56, (56, 60, 63, 68))}


def pad(ms, dur, a=.5, d=.8, cut=1100, width=1.0):
    """true stereo: seven detuned voices panned across the field"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    pans = (-.92, -.58, -.24, 0.0, .26, .60, .92)
    dets = (-.010, -.0065, -.003, 0.0, .0035, .0068, .0105)
    acc = np.zeros((n, 2))
    for m in ms:
        for pn, dd in zip(pans, dets):
            v = (2 * ((midi(m) * (1 + dd) * (1 + .0012 * np.sin(2 * np.pi * 2.4 * t + m)) * t) % 1) - 1)
            gl, gr = pan_gain(pn * width)
            acc[:, 0] += v * gl
            acc[:, 1] += v * gr
    x = lp(acc * (1.0 / (len(ms) * len(pans)) * 2.2), cut)
    body = bp(x, 250, 900) * .85 + bp(x, 900, 2400) * .30
    x = x * .74 + body
    e = np.clip(np.minimum(1, t / a) * np.minimum(1, (dur - t) / d), 0, 1)
    return x * e[:, None]


def sub_note(f, dur, decay=1.4):
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.tanh(2.0 * np.sin(2 * np.pi * f * t)) * .6
    x += np.sin(2 * np.pi * f * .5 * t) * .22
    e = np.minimum(1, t / .008) * np.exp(-t * decay)
    return x * e


def glass_key(f, dur=1.1, bright=1.0):
    """a struck, glassy note - the 'expensive' sound of the whole reel"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.zeros(n)
    for mult, amp, dec in ((1, 1.0, 3.0), (2.01, .42, 5.5), (3.02, .22, 9.0), (4.98, .10, 14.0)):
        ph = rng.uniform(0, .3)
        x += amp * np.sin(2 * np.pi * f * mult * t + ph) * np.exp(-t * dec)
    x += bp(rng.standard_normal(n)[:, None], 2600, 8000)[:, 0] * np.exp(-t * 150) * .18 * bright
    return x / 1.6


def upright(f, dur=1.3):
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.zeros(n)
    for mult, amp, dec in ((1, 1.0, 2.2), (2, .5, 3.4), (3, .26, 5.6), (4.2, .12, 8.5), (5.4, .07, 12.)):
        x += amp * np.sin(2 * np.pi * f * mult * t) * np.exp(-t * dec)
    x += bp(rng.standard_normal(n)[:, None], 900, 4000)[:, 0] * np.exp(-t * 200) * .10
    return x / 1.7


def kick(soft=False):
    n = int(.42 * SR)
    t = np.arange(n) / SR
    f = 44 + (112 if not soft else 88 - 44) * np.exp(-t * 26)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * (7.5 if not soft else 10))
    click = bp(rng.standard_normal(n)[:, None], 1800, 6000)[:, 0] * np.exp(-t * 260) * (.34 if not soft else .16)
    return norm(body + click, 1) * .95


def clap():
    n = int(.22 * SR)
    t = np.arange(n) / SR
    e = np.exp(-t * 22)
    for k, off in enumerate((0, .011, .022)):
        e += np.exp(-np.maximum(0, t - off) * 70) * .5
    x = bp(rng.standard_normal(n)[:, None], 1200, 5200)[:, 0] * e
    return norm(x, 1) * .7


def hat(op=False):
    n = int((.22 if op else .06) * SR)
    t = np.arange(n) / SR
    return norm(hp(rng.standard_normal(n)[:, None], 7800)[:, 0] * np.exp(-t * (16 if op else 80)), 1)


def hit(size=1.0, sub=1.0, crack=.8, metal=0.0, air=.4):
    n = int(3.6 * SR)
    out = np.zeros((n, 2), np.float32)

    def add(x, g, off=0.0, hp_at=None, lp_at=None):
        i = int(off * SR)
        if i >= n:
            return
        y = x[:n - i]
        if hp_at:
            y = hp(y, hp_at)
        if lp_at:
            y = lp(y, lp_at)
        out[i:i + len(y)] += y * g

    add(CINE, .80 * size)
    add(SUBDROP, .50 * sub * size, lp_at=110)
    add(BASS808[:int(1.5 * SR)], .32 * sub * size, lp_at=150)
    if crack:
        add(CRUNCH, .26 * crack * size)
    if metal:
        add(METAL[1], .20 * metal, lp_at=9000)
    add(WHOOSH, .09 * air, lp_at=5000)
    return norm(fade(out, .001, .3), 1) * .95


def phone_tick():
    src = PHONE if PHONE is not None else TICK
    return fade(norm(src[:int(.16 * SR)], 1) * .6, .0008, .04)


# ------------------------------------------------------------------ score
# PLANTHOPPER GEARS. A tiny machine, not a big epic.
#   * mechanical palette: ratchets, tooth pings, a bowed-metal drone, a dry
#     "chitin" thump. The score is a grid of physical events, not a melody the
#     voice has to fight.
#   * the 23 s after the last word are not a tail; they are the film breathing
#     out. A new, quieter movement starts there and builds to the final card.
print('score...')
Cm = CH[(0, 'min')]
Dm = CH[(0, 'min')]
Am = CH[(5, 'min')]
F = CH[(5, 'maj')]
Gm = CH[(7, 'min')]
Eb = CH[(8, 'maj')]
Bb = CH[(10, 'maj')]
BEAT2 = 60 / 96                     # 96 bpm: quick, insect


def ratchet(f=1200, dur=.10, teeth=3):
    """a tiny ratchet: N clicks in a row, each a filtered noise transient.
    this is the 'gear' sound of the film - it returns every time teeth mesh."""
    n = int(dur * SR)
    x = np.zeros(n)
    for i in range(teeth):
        i0 = int(i * dur / teeth * SR)
        ln = min(n - i0, int(.012 * SR))
        if ln <= 0:
            continue
        tt = np.arange(ln) / SR
        x[i0:i0 + ln] += bp(rng.standard_normal(ln)[:, None], f * (.8 + .5 * rng.random()),
                            min(9000, f * 2.2))[:, 0] * np.exp(-tt * 420)
    return norm(fade(x, .0005, .01), 1)


def tooth_ping(f=2400, dur=.35):
    """one struck tooth: a very short, very bright metal ping"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.zeros(n)
    for mult, amp, dec in ((1, 1.0, 34), (2.76, .55, 52), (5.4, .28, 80), (8.9, .14, 120)):
        x += amp * np.sin(2 * np.pi * f * mult * t) * np.exp(-t * dec)
    return x / 1.9


def chitin(f=110, dur=1.2, bright=.35):
    """the body: a short, dry, woody thump with a hard click on the front"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    body = np.sin(2 * np.pi * f * t) * np.exp(-t * 5.5)
    click = bp(rng.standard_normal(n)[:, None], 900, 5000)[:, 0] * np.exp(-t * 180) * bright
    return norm(body + click, 1)


def blowtick(dur=.22):
    """the 30-microsecond idea, as sound: a single impossibly short tick with a
    long thin tail. the smallest event in the film."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = bp(rng.standard_normal(n)[:, None], 4200, 11000)[:, 0] * np.exp(-t * 900)
    x += np.sin(2 * np.pi * 3600 * t) * np.exp(-t * 260) * .4
    return norm(x, 1)


# ---- 1. HOOK: gear teeth in the dark. one ratchet, one ping, a drone.
put(MUS, sub_note(midi(33), 2.6, 1.5), 0.02, .26)
put(MUS, pad(Dm[1], 5.8, a=.9, cut=750), 0.0, .15)
put(MUS, tooth_ping(midi(84), .5)[:, None] * np.array([[.9, 1.0]]), EV['hook_gear'] - .05, .16)
put_fx(ratchet(1500, .16, 4), EV['hook_gear'] + .02, .28, -.20, .12)
put_fx(ratchet(1100, .12, 3), 0.35, .18, .25, .10)
put_fx(tooth_ping(midi(72), .4)[:, None] * np.array([pan_gain(.35)]), 3.9, .10, .35, .10)

# ---- 2. SCALE: five millimetres vs one metre. a ruler of ticks.
for k in range(10):
    put_fx(blowtick(.10), SH['scale']['s'] + .2 + k * BEAT2 / 2, .09 + .011 * k, -.5 + k * .11, .06)
put(MUS, pad(Am[1], 3.2, a=.4, cut=900), SH['scale']['s'], .19)
put(MUS, sub_note(midi(33), 3.0, 1.2), SH['scale']['s'], .24)
put(MUS, glass_key(midi(76), 1.6)[:, None] * np.array([[.4, 1.0]]), EV['scale_in'], .10)
# the jump: a rising whoosh, then a chitin snap on take-off
put_fx(TENSION[:int(1.9 * SR)], SH['arc']['s'], .17, .0, .20)
put_fx(chitin(midi(38), .9, .5), EV['jump'], .32, -.05, .10)
put_fx(ratchet(900, .09, 3), EV['jump'] + .04, .16, .1, .08)
put(MUS, glass_key(midi(81), 1.4)[:, None] * np.array([[.5, 1.0]]), EV['jump'] + .02, .11)

# ---- 3. SYNC: both legs, or the jump spins out.
put(MUS, pad(Cm[1], 4.0, a=.3, cut=1000), SH['sync']['s'], .21)
put(MUS, sub_note(midi(33), 3.6, 1.1), SH['sync']['s'], .24)
put_fx(ratchet(1700, .14, 4), EV['sync'], .24, -.15, .10)
# out of sync: two detuned keys beat against each other, then a spin
put(MUS, glass_key(midi(76), 1.8)[:, None] * np.array([[.8, 1.0]]), EV['spin'] - .1, .10)
put(MUS, glass_key(midi(77.6), 1.8)[:, None] * np.array([[1.0, .8]]), EV['spin'] - .1, .10)
put_fx(ratchet(600, .5, 6), EV['spin'] + .2, .13, .0, .10)
# the gear strip arrives: a ratchet run that resolves into a chord
put(MUS, pad(F[1], 3.6, a=.25, cut=1300), EV['strip'], .23)
for k in range(6):
    put_fx(ratchet(1300 + k * 120, .07, 2), EV['strip'] + k * BEAT2 / 4, .15, -.3 + k * .12, .07)

# ---- 4. MICRO: ten to twelve teeth, thirty microseconds.
put(MUS, pad(Eb[1], 5.6, a=.4, cut=1200), SH['micro']['s'], .21)
put(MUS, sub_note(midi(32), 5.0, 1.2), SH['micro']['s'], .25)
put_fx(ratchet(2000, .11, 3), EV['teeth'], .21, .0, .10)
for k, m in enumerate((84, 88, 91)):
    put(MUS, tooth_ping(midi(m), .4)[:, None] * np.array([[1.0, .9]]), EV['teeth'] + .12 + k * .10, .09)
# the single tick that means 30 microseconds
put_fx(blowtick(.30), EV['micros'] - .02, .38, .0, .25)
put(MUS, sub_note(midi(33), 1.6, .8), EV['micros'], .28)
put(MUS, tooth_ping(midi(96), .5)[:, None] * np.array([pan_gain(-.3)]), 24.7, .10, -.3, .10)
put(MUS, tooth_ping(midi(98), .5)[:, None] * np.array([pan_gain(.3)]), 25.35, .10, .3, .10)

# ---- 5. PROOF: the dead insect. the music stops, mechanics only.
put(MUS, pad(Am[1], 2.6, a=.6, cut=700), SH['proof']['s'], .12)
for k in range(4):
    put_fx(ratchet(1400, .06, 2), SH['proof']['s'] + .18 + k * BEAT2 / 2, .11, -.4 + k * .26, .05)
put_fx(blowtick(.22), EV['dead'], .21, .0, .12)
put(MUS, sub_note(midi(38), 1.6, 1.0), EV['dead'], .21)
put_fx(ratchet(1600, .10, 3), EV['dead'] + .22, .18, .0, .10)
put_fx(chitin(midi(45), .5, .4), EV['dead'] + .62, .14, -.2, .09)
put_fx(ratchet(1250, .08, 3), EV['dead'] + 1.4, .14, .2, .08)
put_fx(tooth_ping(midi(79), .5)[:, None] * np.array([pan_gain(.15)]), 32.4, .10, .15, .10)

# ---- 6. TWIST: the gears are thrown away.
put(MUS, pad(Gm[1], 2.8, a=.4, cut=1000), SH['twist']['s'], .21)
put(MUS, sub_note(midi(31), 2.4, 1.4), EV['twist'], .28)
put_fx(CINE[:int(2.4 * SR)], EV['twist'] + .05, .15, .0, .17)
# the throw: a falling ratchet, panning out, plus teeth hitting the floor
put_fx(WHOOSH[:int(.9 * SR)][::-1], EV['throw'] - .5, .13, .0, .11)
for k in range(5):
    put_fx(tooth_ping(midi(96 - k * 3), .3)[:, None] * np.array([pan_gain(-.6 + k * .3)]),
           EV['throw'] + .06 + k * .12, .09, -.6 + k * .3, .13)
put_fx(ratchet(700, .18, 4), EV['throw'] + .62, .13, .35, .10)
# the adult: a harder body, a metallic chitin
put(MUS, pad(Bb[1], 2.6, a=.4, cut=1100), EV['adult'], .19)
put_fx(chitin(midi(41), 1.1, .9), EV['adult'], .31, .0, .10)
put_fx(tooth_ping(midi(72), .5)[:, None] * np.array([pan_gain(.4)]), EV['adult'] + .05, .11, .4, .10)

# ---- 7. INSIGHT: repair vs no-repair; friction; then it jumps further.
put(MUS, pad(Cm[1], 2.4, a=.3, cut=1200), SH['insight']['s'], .21)
put(MUS, pad(F[1], 4.0, a=.35, cut=1200), EV['friction'] - .1, .21)
put(MUS, sub_note(midi(33), 4.0, 1.2), SH['insight']['s'], .23)
# one shell per moult: six soft clicks
for k in range(6):
    put_fx(chitin(midi(50 + k * 2), .35, .25), EV['moult'] + k * BEAT2 / 2, .07, -.4 + k * .16, .10)
# friction: a soft, continuous low rub
FR = lp(rng.standard_normal((int(1.8 * SR), 2)), 1800)
FR = FR * np.linspace(0, 1, len(FR))[:, None] ** 2 * .05
MUS[int(EV['friction'] * SR):int(EV['friction'] * SR) + len(FR)] += FR
# and it jumps further: the biggest physical event of the film
put_fx(CINE[:int(2.6 * SR)], EV['further'] - .04, .28, .0, .19)
put_fx(ratchet(1900, .12, 4), EV['further'], .24, .0, .10)
put(MUS, sub_note(midi(26), 2.4, 1.6), EV['further'], .30)
put_fx(chitin(midi(36), .7, .5), EV['further'] + .5, .18, .0, .09)

# ---- 8. PAYOFF: 1957, then 2013. a clock, then a shutter.
put(MUS, pad(Eb[1], 3.4, a=.5, cut=1400), SH['payoff']['s'], .21)
put(MUS, sub_note(midi(32), 3.0, 1.2), SH['payoff']['s'], .24)
for k in range(3):   # 1957: a slow, dull, old clock
    put_fx(TICK, EV['y1957'] - .02 + k * .5, .15 - k * .03, -.2 + k * .2, .13)
put(MUS, upright(midi(69), 1.8)[:, None] * np.array([[.6, 1.0]]), EV['y1957'] + .05, .09)
for k, m in enumerate((72, 76)):   # the old visual, still just a drawing: a soft pencil tone
    put(MUS, upright(midi(m), 1.6)[:, None] * np.array([[.5, .8]]), EV['y1957'] + .4 + k * .5, .07)
# 2013: the camera. a shutter crack and a bright tooth ping
put_fx(SHUTTER[:int(.6 * SR)], EV['cam'], .28, .0, .15)
put(MUS, tooth_ping(midi(88), .9)[:, None] * np.array([[1.0, .85]]), EV['cam'] + .02, .15)
for k, m in enumerate((76, 81, 84, 88)):
    put(MUS, glass_key(midi(m), 1.8)[:, None] * np.array([[.5, 1.0]]), EV['y2013'] + .06 + k * BEAT2, .07)
put_fx(ratchet(1600, .12, 4), EV['cam'] + .18, .16, .0, .10)

# ---- 9. LOOP: the gear teeth come back, exactly as they opened.
put(MUS, pad(Bb[1], 3.4, a=.4, cut=1200), SH['loop']['s'], .19)
put(MUS, sub_note(midi(33), 3.0, 1.3), SH['loop']['s'], .24)
put_fx(ratchet(1500, .16, 4), EV['look'] + .02, .24, -.20, .12)
put_fx(ratchet(1100, .12, 3), EV['loop'], .17, .25, .10)
put(MUS, tooth_ping(midi(84), .9)[:, None] * np.array([[1.0, .75]]), EV['loop'] + .1, .11)
# 10. OUTRO: a second movement, quiet, so the last 22 s are not empty air.
#     the drone opens up and a slow pulse of teeth counts up to the end card.
print('outro...')
put(MUS, pad(Dm[1], 9.0, a=2.2, cut=800), SH['outro']['s'], .30)
put(MUS, pad(Bb[1], 9.0, a=3.0, cut=820), SH['outro']['s'] + 1.0, .14)
put(MUS, glass_key(midi(69), 3.0)[:, None] * np.array([[.35, 1.0]]), SH['outro']['s'] + .6, .12)
put(MUS, sub_note(midi(33), 7.0, 2.2), SH['outro']['s'], .30)
put(MUS, sub_note(midi(40), 5.0, 2.0), SH['outro']['s'] + 3.0, .18)
put(MUS, pad(Am[1], 8.0, a=2.6, cut=780), SH['outro']['s'] + 4.0, .22)
put(MUS, glass_key(midi(76), 2.4)[:, None] * np.array([[.4, 1.0]]), SH['outro']['s'] + 4.2, .10)
put(MUS, pad(F[1], 9.5, a=2.8, cut=760), SH['outro']['s'] + 6.4, .24)
put(MUS, glass_key(midi(81), 2.6)[:, None] * np.array([[.3, 1.0]]), SH['outro']['s'] + 6.6, .09)
put(MUS, pad(Dm[1], 11.0, a=3.4, cut=780), SH['outro']['s'] + 10.0, .26)
put(MUS, sub_note(midi(33), 9.0, 2.4), SH['outro']['s'] + 10.0, .30)
put(MUS, glass_key(midi(88), 3.2)[:, None] * np.array([[.25, 1.0]]), SH['outro']['s'] + 10.4, .08)
for k in range(16):
    put_fx(ratchet(1200 + (k % 3) * 300, .10, 2), SH['outro']['s'] + 1.2 + k * BEAT2 * 2, .11,
           -.5 + (k % 4) * .33, .13)
# the machine "finishes": a run of teeth, faster and brighter, into the last card
for k in range(14):
    tt = DUR - 6.4 + k * .17
    put(MUS, tooth_ping(midi(72 + (k % 7) * 2), .35)[:, None] * np.array([pan_gain(-.5 + k / 13)]),
           tt, .055 + .004 * k, -.5 + k / 13, .09)
put_fx(tooth_ping(midi(96), 2.2)[:, None] * np.array([[1.0, .5]]), DUR - 2.2, .16)
put(MUS, sub_note(midi(26), 3.0, 2.2), DUR - 2.6, .26)
put(MUS, pad(Dm[1], 4.0, a=1.2, cut=700), DUR - 3.0, .20)
# ------------------------------------------------------------------ reverb
print('reverb + mixdown...')
ir = IR / (np.max(np.abs(IR)) + 1e-9)
pre = int(.021 * SR)
irp = np.zeros((len(ir) + pre, 2), np.float32)
irp[pre:] = ir
irL = hp(irp[:, :1], 300)
irR = hp(irp[:, 1:], 300)
irL = irL / (np.sqrt(np.sum(irL ** 2)) + 1e-9)
irR = irR / (np.sqrt(np.sum(irR ** 2)) + 1e-9)
revL = signal.fftconvolve(AUXL, irL[:, 0])[:N] * .36
revR = signal.fftconvolve(AUXR, irR[:, 0])[:N] * .36
revL = lp(revL[:, None], 3000)[:, 0]
revR = lp(revR[:, None], 3000)[:, 0]

ir2 = IR2 / (np.sqrt(np.sum(IR2 ** 2)) + 1e-9)
bedL = signal.fftconvolve(MUS[:, 0], ir2[:, 0])[:N] * .12
bedR = signal.fftconvolve(MUS[:, 1], ir2[:, 1])[:N] * .12
bedL = lp(bedL[:, None], 3200)[:, 0]
bedR = lp(bedR[:, None], 3200)[:, 0]

# ------------------------------------------------------------------ voice
vo, vsr = sf.read(os.path.join(ROOT, 'audio/vo.wav'))
if vo.ndim > 1:
    vo = vo.mean(1)
if vsr != SR:
    vo = signal.resample_poly(vo, SR, vsr)
vo = vo.astype(np.float32)
vo = hp(vo[:, None], 90)[:, 0]
vo = vo + .30 * bp(vo[:, None], 2000, 5200)[:, 0] + .14 * hp(vo[:, None], 7600)[:, 0] - .16 * lp(vo[:, None], 330)[:, 0]
e = env_follow(vo, 20)
vo = vo * np.where(e > .18, (.18 / np.maximum(e, 1e-6)) ** .35, 1.0)
# de-ess
sib = hp(vo[:, None], 5000)[:, 0]
senv = env_follow(sib, 4)
thr = np.percentile(senv, 88)
g = np.where(senv > thr, (thr / np.maximum(senv, 1e-6)) ** .55, 1.0)
g = np.convolve(g, np.ones(96) / 96, 'same')
vo = vo - sib * (1 - g) * .85

VO = np.zeros(N, np.float32)
rms = np.sqrt(np.mean(vo ** 2)) + 1e-9
VO[:min(N, len(vo))] = vo[:N] * (.118 / rms)

# ------------------------------------------------------------------ mix
print('automation...')
meter0 = pyln.Meter(SR)


def to_lufs(x, target):
    return x * 10 ** ((target - meter0.integrated_loudness(x)) / 20)


venv = env_follow(VO, 12)
duck = 1 - .52 * np.clip((venv - .004) / .024, 0, 1)
duck = np.convolve(duck, np.ones(int(.18 * SR)) / int(.18 * SR), 'same')

# the loudness arc of the film: one value per beat, then smoothed
arc = np.interp(np.arange(N) / SR,
                [0, SH['scale']['s'], SH['arc']['s'], SH['sync']['s'], SH['micro']['s'],
                 SH['proof']['s'], SH['twist']['s'], EV['throw'], SH['insight']['s'],
                 EV['further'], SH['payoff']['s'], EV['cam'], SH['loop']['s'],
                 VO_END, SH['outro']['s'] + 4, SH['outro']['s'] + 10, DUR - 4, DUR],
                [.55, .78, .88, .80, .94, .40, .88, 1.04, .74, 1.00, .78, .90, .70, .54, .62, .58, .56, .48])
arc = signal.sosfilt(signal.butter(2, 5 / (SR / 2), 'low', output='sos'), arc)

mus = MUS * (duck * arc)[:, None]
musL = mus[:, 0] + bedL * (arc ** .5)
musR = mus[:, 1] + bedR * (arc ** .5)
# take the fizz off the pulse so it reads as texture, not hiss
musL = musL - .32 * hp(musL[:, None], 3400)[:, 0]
musR = musR - .32 * hp(musR[:, None], 3400)[:, 0]
MUS_TARGET = -23.4
g = to_lufs(np.stack([musL, musR], 1), MUS_TARGET)
musL, musR = g[:, 0], g[:, 1]

sfxL = SFXL * (.74 + .26 * arc) + revL
sfxR = SFXR * (.74 + .26 * arc) + revR
sfxL = sfxL + .10 * bp(sfxL[:, None], 1200, 2600)[:, 0] - .16 * bp(sfxL[:, None], 170, 360)[:, 0]
sfxR = sfxR + .10 * bp(sfxR[:, None], 1200, 2600)[:, 0] - .16 * bp(sfxR[:, None], 170, 360)[:, 0]
FX_TARGET = -21.0
g = to_lufs(np.stack([sfxL, sfxR], 1), FX_TARGET)
sfxL, sfxR = g[:, 0], g[:, 1]
sfxL = sfxL / (np.max(np.abs(sfxL)) + 1e-9) * .90
sfxR = sfxR / (np.max(np.abs(sfxR)) + 1e-9) * .90

# FX duck + sidechain EQ so the words are never masked
fduck = 1 - .60 * np.clip((venv - .003) / .016, 0, 1)
fduck = np.convolve(fduck, np.ones(int(.22 * SR)) / int(.22 * SR), 'same')
for h in (EV['twist'], EV['further'], EV['cam'], EV['hook_gear']):
    i = int(h * SR)
    fduck[i:i + int(.04 * SR)] = 1.0
fxL, fxR = sfxL * fduck, sfxR * fduck
scL = bp(fxL[:, None], 1700, 3900)[:, 0]
scR = bp(fxR[:, None], 1700, 3900)[:, 0]
sg2 = 1 - .74 * np.clip((venv - .004) / .022, 0, 1)
sg2 = np.convolve(sg2, np.ones(int(.03 * SR)) / int(.03 * SR), 'same')
fxL = fxL - scL * (1 - sg2)
fxR = fxR - scR * (1 - sg2)

mix = np.stack([VO + musL + fxL, VO + musR + fxR], 1)
mix = hp(mix, 26)
lowL, lowR = lp(mix[:, :1], 118)[:, 0], lp(mix[:, 1:], 118)[:, 0]
lowM = (lowL + lowR) * .5
mix[:, 0] += lowM - lowL
mix[:, 1] += lowM - lowR
mix = mix - .30 * lp(mix, 55)
lo = lp(mix, 78)
mix = mix + .38 * np.tanh(lo * 2.2) - .38 * lo
mix = mix + .30 * hp(mix, 2600)
pres = hp(mix, 2800)
pres = pres - lp(pres, 9000)
mix = mix + .16 * np.tanh(pres * 2.4)
mix = mix - .22 * hp(mix, 6200)


def glue(x, thresh=.40, ratio=2.0):
    a = np.abs(x)
    o = a > thresh
    y = x.copy()
    y[o] = np.sign(x[o]) * (thresh + (a[o] - thresh) / ratio)
    return y


mix = glue(mix)
mix = mix / (np.max(np.abs(mix)) + 1e-9) * .90
meter = pyln.Meter(SR)
lufs2 = 0.0
# Two targets, one order, and a limiter doing the last 1.4 dB of work.
#   * loudness is the promise: -14.0 LUFS integrated, measured on the mix
#   * the ceiling is -1.0 dBTP after AAC, so the sample peak is parked lower
# Getting both at once needs a limiter, not another gain stage: the score's
# transients are 1.4 dB above where they can sit at -14 LUFS, and a brick wall
# that only moves those peaks is inaudible on this material.
target = -14.0
ceiling = .80                                    # -1.94 dBFS sample peak
for _ in range(4):
    lufs4 = meter.integrated_loudness(mix)
    if abs(lufs4 - target) < .12:
        break
    mix *= 10 ** ((target - lufs4) / 20)
    pk4 = np.max(np.abs(mix))
    if pk4 > ceiling:
        knee = ceiling * .70
        a4 = np.abs(mix)
        over = a4 > knee
        y = mix.copy()
        y[over] = np.sign(mix[over]) * (knee + (ceiling - knee) * np.tanh((a4[over] - knee) / (ceiling - knee)))
        mix = y
lufs5 = meter.integrated_loudness(mix)
print(f'  master: {lufs5:.1f} LUFS, sample peak {20*np.log10(np.max(np.abs(mix))):.2f} dBFS')

fl = int(.7 * SR)
mix[-fl:] *= np.linspace(1, 0, fl)[:, None] ** 1.7
mix[:int(.012 * SR)] *= np.linspace(0, 1, int(.012 * SR))[:, None]

sf.write(os.path.join(ROOT, 'audio/mix.wav'), mix.astype(np.float32), SR, subtype='PCM_24')
print(f'mix {mix.shape} @ {SR}  {lufs5:.1f} LUFS  peak {20*np.log10(np.max(np.abs(mix))):.2f} dBFS')
