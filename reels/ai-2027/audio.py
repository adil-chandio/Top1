"""Score + sound design for the AI-2027 reel.

This version is built on recorded material, not just oscillators:

  * impacts, risers, sub drops, booms, swells and whooshes come from a CC0
    designed-effects library (see tools/fetch_sfx.py and sfx/lib/SOURCES.md)
    plus Kenney's CC0 sci-fi set;
  * the space is a real stereo impulse response (CASKaudio CIR vol.1) on a
    dedicated reverb bus, with pre-delay and a high-pass so the tails stay
    out of the way of the voice;
  * the music is a true sidechain duck: the *dry* bed is what gets ducked,
    the reverb return is not, so the tail stays alive while the words land;
  * every hit is aligned to the picture frame-accurately using the measured
    onset of the sample, then layered (boom body + metal crack + braam + air);
  * nothing in the voice path is wet. ever.

Reads audio/vo.wav + audio/cues.json + sfx/**, writes audio/mix.wav.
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
SFXDIR = os.path.join(ROOT, 'sfx')
FFMPEG = os.path.join(os.path.dirname(ROOT), 'bin', 'ffmpeg')
if not os.path.exists(FFMPEG):
    FFMPEG = 'ffmpeg'
C = json.load(open(os.path.join(ROOT, 'audio/cues.json')))
DUR = C['dur']
N = int((DUR + .6) * SR)
rng = np.random.default_rng(23)

SH = {s['name']: s['s'] for s in C['shots']}
class _Ev(dict):
    def __missing__(self, k):
        raise KeyError(f'cues.json has no event {k!r}')


EV = _Ev(C['events'])
VO_END = C['vo_end']
BEAT = 60 / 104


# ------------------------------------------------------------------ io
def load(path, offset=None, dur=None):
    """read any format ffmpeg can decode, as float32 stereo at SR"""
    src = os.path.join(SFXDIR, path)
    if not os.path.exists(src):
        raise FileNotFoundError(path)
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
    return np.ascontiguousarray(x)


def onset_of(x, thresh=.25):
    m = np.abs(x).max(1)
    hop = int(.005 * SR)
    e = np.array([m[i:i + hop].max() for i in range(0, max(1, len(m) - hop), hop)])
    if len(e) < 4:
        return 0.0
    k = int(np.argmax(e > e.max() * thresh))
    return max(0.0, k * hop / SR - .004)


def trim_to_onset(x, pad=.002):
    """crop the lead-in so the sample starts on its transient"""
    o = onset_of(x)
    i = max(0, int((o - pad) * SR))
    return x[i:]


def tail_trim(x, floor_db=-62):
    m = np.abs(x).max(1)
    hop = int(.01 * SR)
    e = np.array([m[i:i + hop].max() for i in range(0, max(1, len(m) - hop), hop)]) + 1e-9
    pk = e.max()
    below = np.where(20 * np.log10(e / pk) > floor_db)[0]
    end = (below[-1] * hop + hop) if len(below) else len(m)
    return x[:min(len(x), end)]


def norm(x, p=1.0):
    return x / (np.max(np.abs(x)) + 1e-9) * p


def fade(x, a=.002, d=.02):
    n = len(x)
    e = np.ones((n, 1), dtype=np.float32)
    na, nd = max(1, int(a * SR)), max(1, int(d * SR))
    e[:na, 0] = np.linspace(0, 1, na)
    e[-nd:, 0] = np.linspace(1, 0, nd)
    return x * e


def bp(x, lo, hi, o=2):
    return signal.sosfilt(signal.butter(o, [lo / (SR / 2), min(hi / (SR / 2), .99)],
                                       'band', output='sos'), x, axis=0)


def lp(x, f, o=2):
    return signal.sosfilt(signal.butter(o, min(f / (SR / 2), .99), 'low', output='sos'),
                          x, axis=0)


def hp(x, f, o=2):
    return signal.sosfilt(signal.butter(o, max(f / (SR / 2), .0001), 'high', output='sos'),
                          x, axis=0)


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
MUS = np.zeros((N, 2), np.float32)      # score (stereo)
SFXL = np.zeros(N, np.float32)          # designed fx, dry mono
SFXR = np.zeros(N, np.float32)
AUXL = np.zeros(N, np.float32)          # reverb send
AUXR = np.zeros(N, np.float32)
VO_DRY = None


def put(buf, x, at, gain=1.0, pan=0.0, send=0.0):
    """place a stereo (or mono) sample at absolute time `at`"""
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
CINE_BODY = trim_to_onset(load('lib/04_Climax_Impacts/cinematic_trailer_boom.mp3', dur=2.6))
BASSBOOM = trim_to_onset(load('lib/01_Hooks/bass_boom.mp3', dur=3.0))
SUBDROP = trim_to_onset(load('lib/01_Hooks/sub_bass_rumble_drop.mp3', dur=3.2))
BASS808 = trim_to_onset(load('lib/04_Climax_Impacts/808_bass_drop.mp3', dur=2.8))
LOWBOOM1 = trim_to_onset(load('kenney/DSGNBoom_LowBoom01_Kenney_KenneySciFi.ogg'))
LOWBOOM2 = trim_to_onset(load('kenney/DSGNBoom_LowBoom02_Kenney_KenneySciFi.ogg'))
CRUNCH = trim_to_onset(load('kenney/EXPLDsgn_CrunchBlast01_Kenney_KenneySciFi.ogg'))
METAL = [trim_to_onset(load(f'kenney/METLImpt_MetalHit0{i}_Kenney_KenneySciFi.ogg')) for i in (1, 2, 3)]
FORCE = trim_to_onset(load('kenney/SCIEnrg_ForceField01_Kenney_KenneySciFi.ogg'))
ENGINE = trim_to_onset(load('kenney/SCIMach_EngineCircular01_Kenney_KenneySciFi.ogg'))

ORCH_SWELL = load('lib/03_Tension/orchestral_swell.mp3', dur=2.4)
TENSION_RISER = load('lib/03_Tension/synth_tension_riser.mp3', offset=1.88, dur=4.2)
STR_RISER = load('lib/03_Tension/strings_riser_impact.mp3', offset=2.88, dur=3.4)
REV_CYM = load('lib/06_Outro/reverse_cymbal_swell.mp3', dur=2.85)
REV_CRASH = load('lib/01_Hooks/reverse_rise_crash.mp3', offset=2.6, dur=1.5)
GLITCH = load('lib/01_Hooks/glitch_hologram_whoosh.mp3', offset=.2, dur=1.6)
WHOOSH = trim_to_onset(load('lib/niche_variations/fabric_swoosh.mp3', dur=1.3))
PING = trim_to_onset(load('lib/05_Reactions/light_ping_chime.mp3', dur=1.9))
VIBRA = load('lib/05_Reactions/success_vibraphone_triad.mp3')
GLASS = trim_to_onset(load('lib/niche_variations/glass_ping.mp3'))
THUMPS = load('lib/03_Tension/deep_thumps.mp3')
DRONE_LOW = load('lib/03_Tension/low_frequency_bass_drone.mp3', dur=8.0)
DRONE_PAD = load('lib/06_Outro/warm_ambient_pad_chord.mp3', dur=6.0)
WIND = load('lib/niche_variations/howling_wind.mp3', offset=1.0, dur=4.0)
RING = load('lib/03_Tension/tinnitus_ringing_drone.mp3', dur=3.0)

IR_TAIL = load('ir/Ambient Tail.wav', dur=3.2)
IR_SPACE = load('ir/Flying Through Time and Space.wav')
IR_SYNTH = load('ir/Synthy Synth.wav')

for nm, arr in [('CINE', CINE), ('BASSBOOM', BASSBOOM), ('SUBDROP', SUBDROP),
                ('LOWBOOM1', LOWBOOM1), ('CRUNCH', CRUNCH), ('WHOOSH', WHOOSH)]:
    print(f'  {nm:9s} {len(arr)/SR:5.2f}s')


# ------------------------------------------------------------------ design
def hit(size=1.0, sub=1.0, crack=1.0, metal=0.0, air=.6, rev=.55):
    """layered impact: trailer boom + sub + crunch + metal sparkle + air"""
    n = int(4.2 * SR)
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

    add(CINE, .85 * size)
    add(SUBDROP, .55 * sub * size, off=.0, lp_at=110)
    add(BASS808[:int(1.6 * SR)], .38 * sub * size if size > .8 else .22 * sub, lp_at=140)
    if size > .7:
        add(CRUNCH, .30 * crack * size)
    if metal:
        add(METAL[1], .22 * metal, lp_at=9000)
        add(METAL[2], .13 * metal, off=.017, lp_at=11000)
    add(WHOOSH, .10 * air, lp_at=6000)
    out = fade(out, .001, .35)
    return norm(out, 1.0) * .95


def tick(metal=1, g=1.0):
    x = METAL[metal % 3][:int(.5 * SR)]
    return fade(norm(x, 1) * g, .0008, .05)


def boom_s(mult=1.0):
    x = LOWBOOM1.copy()
    if mult != 1.0:
        n = int(len(x) / mult)
        x = signal.resample(x, n, axis=0)
    return x


def whoosh(dur=None, rev=False):
    x = WHOOSH if dur is None else WHOOSH[:int(dur * SR)]
    if rev:
        x = x[::-1].copy()
        x *= np.linspace(.15, 1, len(x))[:, None] ** 1.4
    return x


def swell(dur=1.6):
    """reverse cymbal that lands exactly on the hit"""
    x = REV_CYM.copy()
    if len(x) > dur * SR:
        x = x[-int(dur * SR):]
    return x * .9


def riser(dur=1.2, which='synth'):
    src = TENSION_RISER if which == 'synth' else STR_RISER
    x = src[:int(dur * SR)]
    if len(x) < int(dur * SR):
        x = np.pad(x, ((0, int(dur * SR) - len(x)), (0, 0)))
    x = x * (np.linspace(.25, 1, len(x))[:, None] ** 1.6)
    return fade(x, .01, .02)


def glass(g=1.0):
    return norm(GLASS, 1) * g


def ping(g=1.0):
    return norm(PING[:int(1.4 * SR)], 1) * g


def chime(g=1.0):
    return norm(VIBRA, 1) * g


# ------------------------------------------------------------------ score
CH = {'Dm': (62, (62, 65, 69, 74)), 'Bb': (58, (58, 62, 65, 70)), 'F': (65, (65, 69, 72, 77)),
      'C': (60, (60, 64, 67, 72)), 'Gm': (55, (55, 58, 62, 67)), 'A': (57, (57, 61, 64, 69)),
      'D': (62, (62, 66, 69, 74)), 'Am': (57, (57, 60, 64, 69))}
MOTIF = [0, 2, 3, 2]


def midi(m):
    return 440 * 2 ** ((m - 69) / 12)


def pad(ms, dur, a=.6, d=.8, cut=1300):
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.zeros(n)
    # seven detuned voices, spread L..R. Because each side sums a different set
    # of oscillators (not the same signal twice), this is true stereo width that
    # collapses perfectly to mono - no comb filter, no phasey haas delay.
    pans = (-.95, -.6, -.25, 0.0, .28, .62, .95)
    dets = (-.011, -.007, -.0035, 0.0, .004, .0075, .012)
    acc = np.zeros((n, 2))
    for m in ms:
        for pn, dd in zip(pans, dets):
            v = (2 * ((midi(m) * (1 + dd) * (1 + .0012 * np.sin(2 * np.pi * 2.7 * t + m)) * t) % 1) - 1)
            gl, gr = pan_gain(pn)
            acc[:, 0] += v * gl
            acc[:, 1] += v * gr
    norm_ = 1.0 / (len(ms) * len(pans)) * 2.2
    x = lp(acc * norm_, cut)
    # octave-up presence layer: the reels speakers on a phone have no sub, so
    # the chords need a body in 300 Hz - 1.2 kHz or they read as a low rumble
    body = bp(x, 260, 1300) * .9 + bp(x, 1300, 3200) * .35
    x = x * .78 + body
    e = np.clip(np.minimum(1, t / a) * np.minimum(1, (dur - t) / d), 0, 1)
    return x * e[:, None]


def sub_note(f, dur):
    n = int(dur * SR)
    t = np.arange(n) / SR
    # gentle saturation gives the sub a 2nd harmonic, so it still reads on
    # laptop and phone speakers instead of vanishing below 80 Hz
    x = np.tanh(2.2 * np.sin(2 * np.pi * f * t)) * .62
    x += np.sin(2 * np.pi * f * .5 * t) * .26
    e = np.minimum(1, t / .01) * np.exp(-t * 1.6)
    return x * e


def marimba(f, dur=.9):
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = (np.sin(2 * np.pi * f * t) * np.exp(-t * 3.4)
         + .45 * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t * 15)
         + .16 * np.sin(2 * np.pi * f * 9.2 * t) * np.exp(-t * 34))
    x += bp(rng.standard_normal(n)[:, None], 2200, 7600)[:, 0] * np.exp(-t * 120) * .16
    return x


def bells(ms, dur=1.8):
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.zeros(n)
    for m in ms:
        f = midi(m)
        x += np.sin(2 * np.pi * f * t) * np.exp(-t * 1.5)
        x += .36 * np.sin(2 * np.pi * f * 2.01 * t) * np.exp(-t * 3.4)
        x += .18 * np.sin(2 * np.pi * f * 3.03 * t) * np.exp(-t * 6)
    return x / len(ms)


def kick():
    n = int(.45 * SR)
    t = np.arange(n) / SR
    f = 46 + (128 - 46) * np.exp(-t * 32)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 8)
    click = bp(rng.standard_normal(n)[:, None], 2200, 7000)[:, 0] * np.exp(-t * 320) * .5
    return norm(body + click, 1) * .95


def snare():
    n = int(.26 * SR)
    t = np.arange(n) / SR
    return norm(bp(rng.standard_normal(n)[:, None], 1400, 8200)[:, 0] * np.exp(-t * 26)
                + np.sin(2 * np.pi * 190 * t) * np.exp(-t * 40) * .4, 1) * .8


def hat(op=False):
    n = int((.26 if op else .07) * SR)
    t = np.arange(n) / SR
    return norm(hp(rng.standard_normal(n)[:, None], 8000)[:, 0] * np.exp(-t * (14 if op else 70)), 1)


def kick_duck(t0, t1):
    """returns a gain curve that dips on every kick in [t0,t1]"""
    g = np.ones(N, np.float32)
    t = t0
    while t < t1 - .1:
        for b in (0, BEAT * 2, BEAT * 4, BEAT * 6):
            i = int((t + b) * SR)
            n = int(.22 * SR)
            if i + n < N:
                g[i:i + n] = np.minimum(g[i:i + n], np.linspace(.42, 1, n))
        t += 8 * BEAT
    return g


def pulse_tick(f=1800, dur=.12):
    n = int(dur * SR)
    t = np.arange(n) / SR
    body = np.sin(2 * np.pi * 320 * t) * np.exp(-t * 55) * .5
    click = bp(rng.standard_normal(n)[:, None], f * .55, min(f * 1.25, 5200))[:, 0] * np.exp(-t * 90)
    click = lp(click[:, None], 5200)[:, 0]
    return body + click * .75


def build_pulse(t0, t1):
    """a 16th-note pulse with a filter that opens across the whole reel.
    This is the hypnotic spine: it never stops, it only breathes."""
    out = np.zeros((int((t1 - t0) * SR) + SR, 2), np.float32)
    step = BEAT / 4
    k = 0
    while t0 + k * step < t1:
        t = t0 + k * step
        u = (t - t0) / (t1 - t0)
        f = 900 + 2600 * (u ** 1.4)
        g = .30 + .70 * (u ** .8)
        if k % 4 == 0:
            g *= 1.45
        x = pulse_tick(f) * g
        i = int((t - t0) * SR)
        # ping-pong across the stereo field, 16ths alternating, and drift the
        # centre slowly so it never sits still
        p = .30 * np.sin(2 * np.pi * (t - t0) / 9.1)
        gl, gr = pan_gain(np.clip(p, -.95, .95))
        out[i:i + len(x), 0] += x * gl
        out[i:i + len(x), 1] += x * gr
        k += 1
    return out


# ------------------------------------------------------------------ arrangement
L = lambda x: print(' ', x)

L('1 hook')
put(MUS, pad(CH['Dm'][1], 2.6, a=.9, cut=1000), 0, .22)
put(MUS, pad(CH['Bb'][1], 2.4, a=.9, cut=1000), 1.9, .20)
put(MUS, sub_note(midi(38), 2.2), 0, .18)
for i, m in enumerate([74, 77, 81, 77]):
    put(MUS, marimba(midi(m))[:, None] * np.array([[.6, 1.0]]), .18 + i * .5, .10)
put_fx(riser(.5, 'synth'), .02, .30, .1, .2)
put_fx(swell(.5), EV['sign_land'] - .5, .55, .0, .35)
put_fx(hit(.95, 1.0, .8, .5), EV['sign_land'], .92, .06, .30)
for i in range(3):
    put_fx(tick(0), .10 + i * .09, .5, -.35 + i * .35, .1)
put_fx(ping(.5), EV['ai_se'], .5, .38, .35)
put_fx(glass(.6), EV['ai_se'] + .02, .45, .38, .25)
put_fx(whoosh(rev=False), EV['q_marks'] - .30, .35, -.45, .05)
for i in range(3):
    put_fx(glass(.5), EV['q_marks'] + i * .12, .35, -.5 + i * .07, .2)

# lifter pads through the two places where the voice stops and nothing else
# happens - a dead room in the middle of a reel reads as a mistake
put(MUS, pad(CH['F'][1], 1.5, a=.25, cut=1500), 4.85, .17)
put(MUS, pad(CH['Gm'][1], 2.0, a=.3, cut=1200), 7.05, .16)

L('2 answer')
put(MUS, pad(CH['Bb'][1], 2.6, a=.35, cut=1500), SH['sirf-jawab'], .20)
put(MUS, pad(CH['F'][1], 2.4, a=.35, cut=1500), 3.85, .20)
put(MUS, pad(CH['C'][1], 1.4, a=.35, cut=1500), 4.7, .18)
for k, m in enumerate([62, 65, 69, 72, 69, 65, 62, 65]):
    put(MUS, marimba(midi(m + 12))[:, None] * np.array([[.45, 1.0]]), SH['sirf-jawab'] + .1 + k * BEAT * .5, .085)
put_fx(whoosh(), SH['sirf-jawab'] - .3, .40, -.1, .05)
put_fx(glass(.55), EV['ask'] - .01, .45, -.45, .25)
put_fx(glass(.6), EV['answer'] - .01, .5, .32, .25)
for x in EV['answer_lines']:
    put_fx(tick(2), x, .30, .3, .08)
put_fx(chime(.55), EV['answer_ok'], .55, .32, .30)
put_fx(ping(.35), EV['answer_ok'] + .03, .30, .34, .3)

L('3 work')
put(MUS, pad(CH['F'][1], 1.3, a=.2, cut=1700), SH['khud-kaam'], .22)
for k, m in enumerate([77, 81, 84, 81]):
    put(MUS, marimba(midi(m)), SH['khud-kaam'] + .05 + k * BEAT * .5, .10)
put_fx(whoosh(), SH['khud-kaam'] - .28, .38, .1, .05)
for i, x in enumerate(EV['ticks']):
    put_fx(tick(0), x, .34, .15, .06)
    put_fx(glass(.4), x + .02, .26, .18, .2)

L('4 gartner')
put(MUS, pad(CH['Dm'][1], 2.6, a=.5, cut=900), SH['gartner-board'], .26)
put(MUS, pad(CH['Bb'][1], 2.4, a=.5, cut=900), 8.0 - .2, .22)
put(MUS, sub_note(midi(38), 2.6), SH['gartner-board'], .30)
put(MUS, DRONE_LOW[:int(2.6 * SR)] * .5, SH['gartner-board'], .30)
put(MUS, pad(CH['Dm'][1], 1.6, a=.2, cut=1400), 10.2, .20)
put(MUS, pad(CH['Gm'][1], 1.6, a=.2, cut=1400), 11.4, .19)
put_fx(riser(.7, 'strings'), SH['gartner-board'] - .72, .34, 0, .2)
put_fx(boom_s(.8), SH['gartner-board'], .55, .0, .25)
put_fx(glass(.5), EV['gartner'], .35, .1, .2)
put_fx(fade(np.pad(BASS808[:int(.5 * SR)], ((0, int(.4 * SR)), (0, 0))), .001, .2), EV['cal'], .40, .1, .1)
put_fx(tick(1), EV['cal'] + .01, .40, .12, .1)

L('5 forty percent')
put(MUS, pad(CH['Gm'][1], 2.4, a=.2, cut=1200), SH['forty-percent'], .24)
put(MUS, pad(CH['A'][1], 2.4, a=.2, cut=1200), SH['forty-percent'] + 8 * BEAT, .24)
put(MUS, pad(CH['Dm'][1], 2.2, a=.2, cut=1200), SH['forty-percent'] + 16 * BEAT, .24)
put(MUS, pad(CH['Bb'][1], 1.4, a=.2, cut=1200), SH['forty-percent'] + 24 * BEAT, .24)
t = SH['forty-percent']
k = 0
while t < SH['screen-se-bahar']:
    for b in (0, BEAT * 2, BEAT * 4, BEAT * 6):
        put(MUS, kick()[:, None] * np.array([[.7, 1.0]]), t + b, .30)
    for b in (BEAT * 2, BEAT * 6):
        put(MUS, snare()[:, None] * np.array([[.8, 1.0]]), t + b, .13)
    for b in range(16):
        put(MUS, hat(False)[:, None] * np.array([[.6, 1.0]]), t + b * BEAT * .5,
            .030 if b % 2 else .045)
    put(MUS, hat(True)[:, None] * np.array([[.7, 1.0]]), t + BEAT * 7, .040)
    t += 8 * BEAT
for i in range(5):
    put(MUS, sub_note(midi(43), BEAT * .9), SH['forty-percent'] + i * BEAT, .26)
put_fx(riser(.6, 'strings'), EV['count'] - .62, .40, 0, .2)
put_fx(swell(.6), EV['count'] - .6, .40, 0, .35)
put_fx(hit(1.0, 1.0, 1.0, .8), EV['count'], .95, .05, .30)
for i in range(10):
    put_fx(tick(0), EV['count'] + i * .055, .16 + .02 * i, -.15 + i * .03, .03)
for i, x in enumerate(EV['off']):
    p = -.5 + i * .32
    put_fx(FORCE, x, .30, p, .20)
    put_fx(tick(1), x + .005, .26, p, .05)
put_fx(chime(.5), EV['plus'], .45, .3, .3)
put_fx(ping(.3), EV['plus'] + .03, .26, .3, .3)

L('6 out of screen')
put(MUS, pad(CH['Bb'][1], 2.2, a=.25, cut=1500), SH['screen-se-bahar'], .22)
put(MUS, pad(CH['F'][1], 2.4, a=.25, cut=1500), SH['screen-se-bahar'] + 1.6, .22)
for k, m in enumerate([65, 69, 72, 77, 72, 69, 65, 69]):
    put(MUS, marimba(midi(m + 12))[:, None] * np.array([[.5, 1.0]]), SH['screen-se-bahar'] + .1 + k * BEAT * .5, .085)
put_fx(whoosh(1.2), SH['screen-se-bahar'] - .4, .45, 0, .1)
put_fx(riser(.6, 'synth'), EV['bot_out'] - .62, .34, .25, .2)
put_fx(GLITCH, EV['bot_out'] - .1, .55, .30, .25)
put_fx(hit(.65, .7, .6, .4, .5), EV['land'], .70, .35, .25)
put_fx(ping(.35), EV['land'] + .06, .26, .35, .3)

L('7 street')
put(MUS, pad(CH['F'][1], 1.3, a=.2, cut=1600), SH['robots-drones-cars'], .22)
put(MUS, pad(CH['C'][1], 1.3, a=.2, cut=1600), SH['robots-drones-cars'] + 1.2, .22)
t = SH['robots-drones-cars']
while t < SH['abhi-door']:
    for b in (0, BEAT * 2, BEAT * 4, BEAT * 6):
        put(MUS, kick()[:, None] * np.array([[.7, 1.0]]), t + b, .26)
    for b in (BEAT * 2, BEAT * 6):
        put(MUS, snare()[:, None] * np.array([[.8, 1.0]]), t + b, .12)
    for b in range(16):
        put(MUS, hat(False)[:, None] * np.array([[.6, 1.0]]), t + b * BEAT * .5, .028 if b % 2 else .04)
    t += 8 * BEAT
put_fx(whoosh(), SH['robots-drones-cars'] - .3, .40, -.2, .05)
put(MUS, ENGINE[:int(.9 * SR)] * .5, EV['rover'], .26, -.55)
put_fx(tick(1), EV['rover'] + .02, .24, -.5, .05)
put_fx(GLITCH[:int(.9 * SR)], EV['drone'] - .05, .30, .55, .15)
put_fx(whoosh(.6), EV['drone'] + .05, .30, .55, .05)
put_fx(boom_s(1.3)[:int(.6 * SR)], EV['car'] + .05, .35, .45)
put_fx(glass(.4), EV['car'] + .22, .26, .42, .2)
put_fx(glass(.35), EV['car'] + .32, .22, .42, .2)

L('8 still far')
put(MUS, pad(CH['Dm'][1], 2.4, a=.8, cut=900), SH['abhi-door'], .20)
put(MUS, pad(CH['Bb'][1], 2.2, a=.8, cut=900), SH['abhi-door'] + 1.3, .18)
put(MUS, WIND[:int(2.2 * SR)] * .5, SH['abhi-door'], .26)
put(MUS, pad(CH['F'][1], 2.2, a=.5, cut=1100), SH['abhi-door'] + .1, .18)
put(MUS, pad(CH['Dm'][1], 2.0, a=.5, cut=1100), SH['abhi-door'] + 1.5, .16)
for k, m in enumerate([86, 84, 81, 79]):
    put(MUS, bells([m], 1.6)[:, None] * np.array([[.6, 1.0]]), SH['abhi-door'] + .1 + k * BEAT, .10)
put_fx(whoosh(1.4, rev=True), SH['abhi-door'] - .35, .30, .2, .15)
put_fx(riser(.7, 'synth'), EV['zoom'] - .72, .18, .1, .25)
put_fx(ping(.4), EV['zoom'], .30, .35, .35)

L('9 law')
put(MUS, pad(CH['Dm'][1], 2.2, a=.4, cut=950), SH['qanoon'], .26)
put(MUS, pad(CH['Bb'][1], 2.2, a=.4, cut=950), SH['qanoon'] + 1.4, .24)
put(MUS, pad(CH['Gm'][1], 2.2, a=.4, cut=950), SH['qanoon'] + 2.8, .24)
for k in range(3):
    put(MUS, sub_note(midi(50 - k * 2), .5), SH['qanoon'] + .2 + k * BEAT * 2, .24)
put_fx(whoosh(), SH['qanoon'] - .3, .45, 0, .1)
put_fx(riser(.95, 'strings'), EV['gavel'] - .98, .38, .15, .25)
put_fx(swell(.7), EV['gavel'] - .7, .42, .12, .35)
put_fx(hit_custom := hit(.9, .7, .9, 1.0, .7), EV['gavel'], 1.0, .12, .35)
put_fx(METAL[0], EV['gavel'], .55, .12, .30)
put_fx(BASSBOOM[:int(1.1 * SR)], EV['gavel'] + .01, .30, .05, .2)
put(MUS, pad(CH['F'][1], 2.0, a=.3, cut=1500), SH['qanoon'] + 3.1, .22)
put(MUS, pad(CH['C'][1], 2.2, a=.3, cut=1500), SH['qanoon'] + 4.6, .22)
for k, m in enumerate([65, 69, 72, 77, 72, 69, 65, 69]):
    put(MUS, marimba(midi(m + 12))[:, None] * np.array([[.5, 1.0]]), SH['qanoon'] + 3.2 + k * BEAT * .5, .08)
put_fx(tick(2), EV['cal2'] - .02, .40, .22, .1)
put_fx(chime(.45), EV['cal2'] + .02, .40, .22, .3)
put_fx(ping(.4), EV['flag'], .34, .3, .35)
put_fx(whoosh(.5), EV['flag'] - .3, .30, .3, .05)
put_fx(tick(1), EV['cert'], .40, .12, .1)

L('10 oversight')
put(MUS, pad(CH['Bb'][1], 3.2, a=.4, cut=1300), SH['nigrani'], .26)
put(MUS, pad(CH['F'][1], 2.6, a=.4, cut=1300), SH['nigrani'] + 2.0, .25)
put(MUS, pad(CH['C'][1], 2.2, a=.4, cut=1300), SH['nigrani'] + 3.6, .24)
put(MUS, pad(CH['D'][1], 2.6, a=.4, cut=1300), SH['nigrani'] + 4.9, .24)
t = SH['nigrani']
while t < VO_END:
    for b in (0, BEAT * 2, BEAT * 4, BEAT * 6):
        put(MUS, kick()[:, None] * np.array([[.7, 1.0]]), t + b, .24)
    for b in (BEAT * 2, BEAT * 6):
        put(MUS, snare()[:, None] * np.array([[.8, 1.0]]), t + b, .11)
    for b in range(16):
        put(MUS, hat(False)[:, None] * np.array([[.6, 1.0]]), t + b * BEAT * .5, .026 if b % 2 else .038)
    for b in (0, BEAT * 4):
        put(MUS, sub_note(midi(34), BEAT * 1.6), t + b, .26)
    t += 8 * BEAT
for k, m in enumerate([74, 77, 81, 84, 81, 77]):
    put(MUS, marimba(midi(m)), SH['nigrani'] + .3 + k * BEAT, .085)
put_fx(whoosh(), SH['nigrani'] - .3, .45, 0, .1)
put_fx(glass(.4), EV['ai_kaam'] + .04, .26, -.3, .2)
put_fx(riser(.5, 'synth'), EV['nigrani'] - .5, .26, .2, .2)
put_fx(tick(1), EV['press'], .55, .35, .1)
put_fx(boom_s(1.4)[:int(.5 * SR)], EV['press'] + .01, .45, .3, .2)
put_fx(chime(.5), EV['press'] + .05, .40, .3, .35)
put_fx(riser(1.0, 'strings'), EV['end'] - 1.0, .40, 0, .25)
put_fx(swell(.8), EV['end'] - .8, .45, 0, .4)
put_fx(hit(1.0, .9, .9, .6, .8), EV['end'], .95, .05, .35)
put_fx(chime(.45), EV['end'] + .08, .45, .15, .4)
put_fx(ping(.4), EV['end'] + .1, .30, .2, .35)

# every designed hit gets the same accent in the score, an octave down and with
# a pad bloom. this is what makes a boom feel composed into the reel.
def accent(at, note, size=1.0, dur=1.5):
    put(MUS, sub_note(midi(note), dur) * size, at, .55 * size)
    put(MUS, pad(CH['Dm'][1] if note < 60 else CH['F'][1], dur, a=.05, d=.5, cut=1600),
        at, .26 * size)


for _at, _n, _z in [(EV['sign_land'], 38, .8), (EV['gartner'], 36, .6), (EV['count'], 38, 1.0),
                    (EV['gavel'], 36, .9), (EV['land'], 33, .5), (EV['press'], 38, .8),
                    (EV['end'], 38, 1.0)]:
    accent(_at, _n, _z)

# pre-hit headroom: the score and the spine take a short step down before every
# designed hit. this is the 'inhale before the punch' that makes trailers feel
# inevitable. impacts themselves are left completely alone.
_HITS = [EV[k] for k in ('sign_land', 'gartner', 'count', 'gavel', 'land', 'press', 'end')]
_duck_hit = np.ones(N, np.float32)
for _h in _HITS:
    _i = int(_h * SR)
    _n = int(.16 * SR)
    _a = int(.10 * SR)
    _duck_hit[max(0, _i - _n):_i] = np.minimum(
        _duck_hit[max(0, _i - _n):_i],
        np.concatenate([np.linspace(1, .42, _n - _a), np.linspace(.42, .62, _a)]))
_m = np.ones(int(.18 * SR), np.float32)
_duck_hit = np.convolve(_duck_hit, _m / _m.sum(), 'same')
MUS *= _duck_hit[:, None]

# the spine: from just after the first hit to the final hit
PULSE = build_pulse(SH['sirf-jawab'], EV['press'])
MUS[:len(PULSE)] += PULSE * .34

# ------------------------------------------------------------------ reverb
print('reverb + mixdown...')
IR = IR_TAIL
IR = IR / (np.max(np.abs(IR)) + 1e-9)
# pre-delay so transients stay punchy, and a high-pass so the tail is air not mud
pre = int(.019 * SR)
ir = np.zeros((len(IR) + pre, 2), np.float32)
ir[pre:] = IR
irL = hp(ir[:, :1], 320)
irR = hp(ir[:, 1:], 320)
irL = irL / (np.sqrt(np.sum(irL ** 2)) + 1e-9)
irR = irR / (np.sqrt(np.sum(irR ** 2)) + 1e-9)

revL = signal.fftconvolve(AUXL, irL[:, 0])[:N] * .34
revR = signal.fftconvolve(AUXR, irR[:, 0])[:N] * .34
revL = hp(revL[:, None], 300)[:, 0]
revR = hp(revR[:, None], 300)[:, 0]
revL = lp(revL[:, None], 3200)[:, 0]
revR = lp(revR[:, None], 3200)[:, 0]

# a second, longer space for the score bed only, at a low level
ir2 = IR_SPACE / (np.sqrt(np.sum(IR_SPACE ** 2)) + 1e-9)
bedReverbL = signal.fftconvolve(MUS[:, 0], ir2[:, 0])[:N] * .10
bedReverbR = signal.fftconvolve(MUS[:, 1], ir2[:, 1])[:N] * .10
bedReverbL = lp(bedReverbL[:, None], 3600)[:, 0]
bedReverbR = lp(bedReverbR[:, None], 3600)[:, 0]

# ------------------------------------------------------------------ voice
vo, vsr = sf.read(os.path.join(ROOT, 'audio/vo.wav'))
if vo.ndim > 1:
    vo = vo.mean(1)
if vsr != SR:
    vo = signal.resample_poly(vo, SR, vsr)
vo = vo.astype(np.float32)
vo = hp(vo[:, None], 95)[:, 0]
vo = vo + .32 * bp(vo[:, None], 1900, 5600)[:, 0] + .16 * hp(vo[:, None], 7800)[:, 0] - .14 * lp(vo[:, None], 330)[:, 0]
e = env_follow(vo, 20)
vo = vo * np.where(e > .18, (.18 / np.maximum(e, 1e-6)) ** .35, 1.0)

# de-ess: sibilance is what a phone speaker turns into 'shhh' smear
_sib = hp(vo[:, None], 5000)[:, 0]
_senv = env_follow(_sib, 4)
_thr = np.percentile(_senv, 88)
_g = np.where(_senv > _thr, (_thr / np.maximum(_senv, 1e-6)) ** .55, 1.0)
_g = np.convolve(_g, np.ones(96) / 96, 'same')
vo = vo - _sib * (1 - _g) * .85
# level the voice by its RMS, not by its peak: the compressor above already
# squashes the peak, so peak-normalising leaves the words 20 dB down.
VO = np.zeros(N, np.float32)
rms = np.sqrt(np.mean(vo ** 2)) + 1e-9
VO[:min(N, len(vo))] = vo[:N] * (.126 / rms)

# ------------------------------------------------------------------ automation
print('automation...')
# sidechain: the DRY bed ducks, the reverb return of the bed does not, so the
# tail keeps breathing under the words (classic duck-pump, no pumping hole)
voenv = env_follow(VO, 18)
duck = 1 - .45 * np.clip((voenv - .004) / .022, 0, 1)

arc = np.interp(np.arange(N) / SR,
                [0, 1.5, SH['sirf-jawab'], 4.4, SH['khud-kaam'], SH['gartner-board'], 7.2,
                 SH['forty-percent'], 10.5, SH['screen-se-bahar'], 13.2, SH['robots-drones-cars'],
                 SH['abhi-door'], 18.7, SH['qanoon'], 21.1, 22.4, SH['nigrani'], 26.5,
                 EV['press'], 29.3, DUR],
                [.72, .80, .86, .80, .90, .74, .94, 1.0, .97, .93, 1.02, .99, .70, .74,
                 .95, 1.02, .86, .97, 1.04, 1.10, .97, .42])
arc = signal.sosfilt(signal.butter(2, 5 / (SR / 2), 'low', output='sos'), arc)

kd = kick_duck(SH['forty-percent'], SH['screen-se-bahar'])
kd2 = kick_duck(SH['nigrani'], VO_END)

# gain staging by loudness, not by peak: the score has to sit a fixed number
# of dB under the voice, the hits only need to peak high.
meter0 = pyln.Meter(SR)


def to_lufs(x, target):
    cur = meter0.integrated_loudness(x)
    return x * 10 ** ((target - cur) / 20)


mus = MUS * (duck * arc)[:, None]
mus[:, 0] *= kd * kd2
mus[:, 1] *= kd * kd2
musL = mus[:, 0] + bedReverbL * (arc ** .5)
musR = mus[:, 1] + bedReverbR * (arc ** .5)
# the score's sub is what smears the low end: a 38 Hz sine that never stops eats
# headroom and beats against the hit booms. keep the note, lose the wobble.
musL = musL - .55 * bp(musL[:, None], 28, 58)[:, 0]
musR = musR - .55 * bp(musR[:, None], 28, 58)[:, 0]

# the pulse's filter opens up to 3.5 kHz by the end, which reads as hiss on a
# phone speaker. keep its body, take the fizz off the bed only.
musL = musL - .34 * hp(musL[:, None], 3400)[:, 0]
musR = musR - .34 * hp(musR[:, None], 3400)[:, 0]
MUS_TARGET = -25.4
g = to_lufs(np.stack([musL, musR], 1), MUS_TARGET)
musL, musR = g[:, 0], g[:, 1]

# effects: full level, small arc, and NOT ducked (they are the story beats)
sfxGain = (.72 + .28 * arc)
sfxL = SFXL * sfxGain + revL
sfxR = SFXR * sfxGain + revR
# tilt the fx bus brighter so hits crack; carve the muddy octave
sfxL = sfxL + .20 * bp(sfxL[:, None], 1800, 3800)[:, 0] - .18 * bp(sfxL[:, None], 180, 380)[:, 0]
sfxR = sfxR + .20 * bp(sfxR[:, None], 1800, 3800)[:, 0] - .18 * bp(sfxR[:, None], 180, 380)[:, 0]
# the source mp3s are loudness-compressed, so their top octave is mostly hiss.
# dynamic cut: wherever the 6-12 kHz band is hot, pull it back. This is a
# de-hisser for the whole FX bus, not a static EQ.
for _ch in (0, 1):
    pass
_hissL = bp(sfxL[:, None], 6000, 12000)[:, 0]
_hissR = bp(sfxR[:, None], 6000, 12000)[:, 0]
_henv = np.maximum(env_follow(_hissL, 6), 0)
_ht = np.percentile(_henv, 75)
_hg = np.where(_henv > _ht, (_ht / np.maximum(_henv, 1e-9)) ** .8, 1.0)
_hg = np.convolve(_hg, np.ones(240) / 240, 'same')
sfxL = sfxL - _hissL * (1 - _hg) * .9
sfxR = sfxR - _hissR * (1 - _hg) * .9
sfxL = sfxL - .35 * bp(sfxL[:, None], 6000, 14000)[:, 0]
sfxR = sfxR - .35 * bp(sfxR[:, None], 6000, 14000)[:, 0]
FX_TARGET = -22.2
g = to_lufs(np.stack([sfxL, sfxR], 1), FX_TARGET)
sfxL, sfxR = g[:, 0], g[:, 1]
sfxL = sfxL / (np.max(np.abs(sfxL)) + 1e-9) * .92
sfxR = sfxR / (np.max(np.abs(sfxR)) + 1e-9) * .92

# ---- FX vs voice: the missing duck -------------------------------------
# the voice envelope has been computed above; use it here so the designed FX
# (and their tails) drop away whenever a word is happening. The duck is
# asymmetric: it lets go slowly, so a hit that lands ON a word still punches,
# while the wash AFTER it falls out of the way.
venv2 = env_follow(VO, 12)
_fx_duck = 1 - .58 * np.clip((venv2 - .003) / .020, 0, 1)
_rel = np.ones(int(.22 * SR), np.float32)
_fx_duck = np.convolve(_fx_duck, _rel / _rel.sum(), 'same')
# never duck the first 30 ms of a designed hit: that is the transient itself
for _h in [EV[k] for k in ('sign_land', 'gartner', 'count', 'gavel', 'land', 'press', 'end')]:
    _i = int(_h * SR)
    _fx_duck[_i:_i + int(.03 * SR)] = 1.0
fxL = sfxL * _fx_duck
fxR = sfxR * _fx_duck

# sidechain EQ on the FX presence band
_scL = bp(fxL[:, None], 1700, 3900)[:, 0]
_scR = bp(fxR[:, None], 1700, 3900)[:, 0]
_sg2 = 1 - .75 * np.clip((venv2 - .004) / .022, 0, 1)
_sg2 = np.convolve(_sg2, np.ones(int(.03 * SR)) / int(.03 * SR), 'same')
fxL = fxL - _scL * (1 - _sg2)
fxR = fxR - _scR * (1 - _sg2)

if os.environ.get('DBGDUCK'):
    print('DBG venv2 max %.4f mean %.4f  duck min %.3f mean %.3f' % (
        venv2.max(), venv2.mean(), _fx_duck.min(), _fx_duck.mean()))

if os.environ.get('STEMS'):
    np.save('/tmp/stem_vo.npy', VO)
    np.save('/tmp/stem_mus.npy', np.stack([musL, musR], 1))
    np.save('/tmp/stem_sfx.npy', np.stack([sfxL, sfxR], 1))

mixL = VO + musL + fxL
mixR = VO + musR + fxR
mix = np.stack([mixL, mixR], 1)
mix = hp(mix, 26)
# mono the bottom so the sub does not smear the image on phone speakers
lowL, lowR = lp(mix[:, :1], 118)[:, 0], lp(mix[:, 1:], 118)[:, 0]
lowM = (lowL + lowR) * .5
mix[:, 0] += lowM - lowL
mix[:, 1] += lowM - lowR
# master tilt: the reel is heard on phone speakers, so trade sub for presence
mix = mix - .34 * lp(mix, 55)
# a saturated copy of the low band: adds 2nd harmonic so the weight survives a
# phone speaker, without adding level down where nothing can reproduce it
_low = lp(mix, 78)
mix = mix + .42 * np.tanh(_low * 2.2) - .42 * _low
mix = mix + .34 * hp(mix, 2600)
mix = mix - .10 * bp(mix, 170, 330)
# harmonic exciter in the presence band: adds intelligibility and 'air' with
# no extra level, which is what the phone speaker is missing
pres = hp(mix, 2800)
pres = pres - lp(pres, 9000)
mix = mix + .18 * np.tanh(pres * 2.4)


def glue(x, thresh=.40, ratio=2.1):
    a = np.abs(x)
    o = a > thresh
    y = x.copy()
    y[o] = np.sign(x[o]) * (thresh + (a[o] - thresh) / ratio)
    return y


mix = glue(mix)
mix = mix / (np.max(np.abs(mix)) + 1e-9) * .89

meter = pyln.Meter(SR)
lufs = meter.integrated_loudness(mix)
mix *= 10 ** ((-14.0 - lufs) / 20)
pk = np.max(np.abs(mix))
if pk > .885:
    mix *= .885 / pk
lufs2 = meter.integrated_loudness(mix)

fl = int(.6 * SR)
mix[-fl:] *= np.linspace(1, 0, fl)[:, None] ** 1.7
mix[:int(.012 * SR)] *= np.linspace(0, 1, int(.012 * SR))[:, None]

sf.write(os.path.join(ROOT, 'audio/mix.wav'), mix.astype(np.float32), SR, subtype='PCM_24')
print(f'mix {mix.shape} @ {SR}  {lufs:.1f} -> {lufs2:.1f} LUFS  peak {20*np.log10(np.max(np.abs(mix))):.2f} dBFS')
