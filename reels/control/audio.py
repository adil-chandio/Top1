"""Score + sound design for the CONTROL reel (English).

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
BEAT = 60 / 84                       # slow, deliberate - 84 bpm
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
print('score...')
Cm = CH[(0, 'min')]
A_maj = CH[(5, 'maj')]
Fm = CH[(5, 'min')]
Gm = CH[(7, 'min')]
Bb = CH[(10, 'maj')]
Ab = CH[(8, 'maj')]
Dm = CH[(0, 'min')]
F = CH[(5, 'maj')]

# ---- 1. hook: one cold glass note, a sub, and nothing else
put(MUS, sub_note(midi(33), 1.5, 1.2), 0.02, .26)
put(MUS, glass_key(midi(69), 2.4)[:, None] * np.array([[.7, 1.0]]), EV['start'] + .04, .30)
put(MUS, glass_key(midi(76), 2.0)[:, None] * np.array([[1.0, .7]]), EV['humble'] - .02, .20)
put(MUS, pad(Cm[1], 2.2, a=.8, cut=900), 0.0, .13)

# ---- 2. "be humble / don't show off": the room gets colder
put(MUS, pad(Cm[1], 2.6, a=.5, cut=1000), SH['say-humble']['s'], .24)
put(MUS, pad(A_maj[1], 2.4, a=.5, cut=1000), EV['dont'] - .1, .22)
put(MUS, sub_note(midi(33), 2.4, 1.0), SH['say-humble']['s'], .30)
for k, m in enumerate((69, 72, 76, 81)):
    put(MUS, glass_key(midi(m), 1.8)[:, None] * np.array([[.6, 1.0]]), SH['say-humble']['s'] + .1 + k * BEAT, .075)

# ---- 3. the feed: a pulse starts here and never really stops until CONTROL
def pulse(t0, t1, gain=.34, rate=16, centre=0.0):
    step = BEAT / (rate / 4)
    out = np.zeros((int((t1 - t0) * SR) + SR, 2), np.float32)
    k = 0
    while t0 + k * step < t1:
        t = t0 + k * step
        u = (t - t0) / max(1e-6, t1 - t0)
        n = int(.10 * SR)
        tt = np.arange(n) / SR
        body = np.sin(2 * np.pi * 300 * tt) * np.exp(-tt * 60) * .55
        click = bp(rng.standard_normal(n)[:, None], 1400 + 900 * u, min(4200, 2600 + 1400 * u))[:, 0] * np.exp(-tt * 95)
        x = norm(body + click * .8, 1) * (gain * (.55 + .45 * u) * (1.5 if k % 4 == 0 else 1.0))
        p = centre + .16 * np.sin(2 * np.pi * (t - t0) / 11.0)
        gl, gr = pan_gain(np.clip(p, -.8, .8))
        i = int((t - t0) * SR)
        out[i:i + n, 0] += x * gl
        out[i:i + n, 1] += x * gr
        k += 1
    return out


P1 = pulse(SH['feed']['s'], SH['advice']['s'], .30)
MUS[:len(P1)] += P1
put(MUS, pad(Fm[1], 2.4, a=.3, cut=1200), SH['feed']['s'], .26)
put(MUS, pad(Dm[1], 2.4, a=.3, cut=1200), SH['feed']['s'] + 2 * BEAT * 2, .24)
put(MUS, pad(Fm[1], 2.0, a=.3, cut=1200), EV['meal'] - .1, .22)
put(MUS, pad(Gm[1], 2.2, a=.3, cut=1200), EV['outfit'] - .05, .23)

# feed sounds, panned like a phone screen, one per beat
for k, ev in enumerate(('feed_in', 'meal', 'outfit', 'moment')):
    t = EV[ev]
    put_fx(phone_tick(), t, .34, -.42 + k * .28, .05)
    put_fx(SHUTTER[:int(.35 * SR)], t + .04, .26, -.42 + k * .28, .10)
    put_fx(glass_key(midi(72 - k), .7, bright=.5)[:, None] * np.array([pan_gain(-.42 + k * .28)]),
           t + .05, .11, 0, .20)

# ---- 4. "money isn't everything"
put(MUS, pad(Bb[1], 2.4, a=.35, cut=1100), SH['say-money']['s'], .26)
put(MUS, sub_note(midi(34), 2.6, .9), SH['say-money']['s'], .32)
put(MUS, glass_key(midi(70), 2.6)[:, None] * np.array([[.8, 1.0]]), EV['money'] - .02, .26)
put_fx(REV_CYM[-int(1.2 * SR):], SH['say-money']['s'] - .2, .30, 0, .18)

# ---- 5. "they won't even look at you if you're broke"  - the coldest point
put(MUS, pad(Gm[1], 2.8, a=.7, cut=800), SH['broke']['s'], .26)
put(MUS, DRONE_DARK[:int(3.4 * SR)], SH['broke']['s'], .30)
put(MUS, sub_note(midi(31), 3.2, .7), SH['broke']['s'], .30)
put_fx(REV_CYM, EV['broke'] - .55, .34, 0, .20)
put_fx(hit(.55, .7, .4, .2, .3), EV['broke'], .48, -.05, .14)
# the ice: a high, thin cluster that appears when 'broke' lands and stays
ice = np.zeros((int(2.6 * SR), 2), np.float32)
for m in (93, 96, 100):
    v = np.sin(2 * np.pi * midi(m) * np.arange(int(2.6 * SR)) / SR) * .042
    v *= np.exp(-np.arange(int(2.6 * SR)) / SR * .8)
    ice[:, 0] += v
    ice[:, 1] += v
put(MUS, ice, EV['broke'] + .02, .20)
put_fx(GLASS, EV['look'] - .02, .30, -.35, .18)

# ---- 6. "just be happy with what you have"
put(MUS, pad(Ab[1], 2.6, a=.4, cut=1000), SH['say-happy']['s'], .24)
put(MUS, pad(Fm[1], 2.4, a=.4, cut=1000), EV['happy_in'] + .1, .22)
put(MUS, upright(midi(56), 1.6), EV['happy_in'] + .05, .10)
put(MUS, upright(midi(60), 1.6), EV['happy_in'] + BEAT * 1, .09)
put_fx(REV_CYM[-int(.9 * SR):], EV['have'] - .9, .26, 0, .14)

# ---- 7. "competing for things they can't afford"  - drums enter, rising
t = SH['competing']['s']
while t < SH['advice']['s']:
    put(MUS, kick()[:, None] * np.array([[.75, 1.0]]), t, .34)
    put(MUS, kick(soft=True)[:, None] * np.array([[1.0, .75]]), t + BEAT * 2, .22)
    put(MUS, clap()[:, None] * np.array([[.8, 1.0]]), t + BEAT * 2, .16)
    for b in range(8):
        put(MUS, hat(False)[:, None] * np.array([[.6, 1.0]]), t + b * BEAT * .5, .026 if b % 2 else .038)
    t += BAR
put(MUS, pad(Cm[1], 2.2, a=.2, cut=1300), SH['competing']['s'], .26)
put(MUS, pad(Bb[1], 2.2, a=.2, cut=1300), SH['competing']['s'] + BAR, .25)
put(MUS, sub_note(midi(33), BAR, .8), SH['competing']['s'], .30)
put(MUS, sub_note(midi(34), BAR, .8), SH['competing']['s'] + BAR, .28)
put_fx(TENSION[:int(1.6 * SR)], EV['afford'] - 1.65, .34, .1, .22)
put_fx(REV_CYM, EV['afford'] - .5, .30, 0, .18)

# ---- 8. "people don't give advice"  - everything drops out but the voice
put(MUS, pad(Fm[1], 1.8, a=.5, cut=800), SH['advice']['s'], .22)
put(MUS, sub_note(midi(29), 2.0, .8), EV['remember'], .32)
put_fx(hit(.7, .8, .5, .5), EV['remember'], .55, 0, .18)
# dead air before the answer, held for a beat and a half
for k in range(2):
    put_fx(TICK[:int(.10 * SR)], EV['advice'] + .05 + k * .30, .16, .1, .06)

# ---- 9. CONTROL: one hit, then almost silence
put_fx(REV_CYM, EV['control'] - .75, .34, 0, .25)
put_fx(TENSION[:int(.75 * SR)], EV['control'] - .78, .30, 0, .16)
put_fx(hit(1.0, 1.0, .9, .8, .5), EV['control_hit'], 1.0, 0, .34)
put_fx(METAL[0], EV['control_hit'], .40, 0, .30)
put(MUS, sub_note(midi(29), 1.6, .9), EV['control_hit'], .34)
put(MUS, pad(Dm[1], 1.2, a=.02, d=.9, cut=1800), EV['control_hit'], .26)

# ---- 10. "listen to what they do, not what they say" - warm, close, resolved
put(MUS, PADWARM[:int(2.6 * SR)] * .55, SH['do-not-say']['s'] + .05, .30)
put(MUS, pad(F[1], 2.6, a=.35, cut=1500), SH['do-not-say']['s'] + .1, .22)
put(MUS, pad(Cm[1], 2.4, a=.35, cut=1500), EV['do'] - .1, .21)
put(MUS, pad(Bb[1], 2.6, a=.35, cut=1500), EV['say'] - .15, .22)
for k, m in enumerate((65, 69, 72)):
    put(MUS, upright(midi(m), 2.0), SH['do-not-say']['s'] + .15 + k * BEAT * 2, .085)
put_fx(REV_CYM[-int(.8 * SR):], EV['say'] - .8, .26, 0, .18)
put_fx(VIBRA, EV['say'] + .02, .30, .2, .30)
put(MUS, sub_note(midi(36), 2.6, .55), EV['say'], .26)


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

arc = np.interp(np.arange(N) / SR,
                [0, SH['say-humble']['s'], SH['feed']['s'], SH['say-money']['s'],
                 SH['broke']['s'], SH['say-happy']['s'], SH['competing']['s'],
                 SH['advice']['s'], SH['control']['s'], EV['control_hit'], EV['do'],
                 EV['say'], DUR],
                [.50, .70, .84, .76, .88, .74, .98, .34, 1.06, 1.12, .70, .76, .34])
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
for h in (EV['control_hit'],):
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

# ---- loop close -------------------------------------------------------------
# The last spoken word ends at 32.04 but the reel runs to 36.0. Left alone that
# is 3.9s of dead air, which is where people swipe. Instead the tail is folded
# back into the opening: bars 1-2 of the score come up under a long reverse
# swell, so the reel ends sounding like it is about to start again.
tail_start = int(VO_END + .30 * SR)
tail_len = N - tail_start
if tail_len > 0:
    # the opening bed, faded up under the tail (0.5s fade so the splice is inaudible)
    head = mix[:tail_len].copy()
    w = np.ones(tail_len); fade = int(.5 * SR); w[:fade] = np.linspace(0, 1, fade)
    tail_cur = mix[tail_start:]
    mix[tail_start:] = tail_cur + head * .42 * w[:, None]
    # a soft reverse swell that peaks exactly at the join
    rs = int(.55 * SR)
    a0 = max(0, tail_start - rs // 2)
    seg = mix[a0:tail_start + rs - rs // 2]
    ii = np.arange(len(seg))[::-1] / max(1, len(seg))
    sw = (ii ** 2.2)[:, None]
    mix[a0:tail_start + rs - rs // 2] = seg + .10 * sw
# ---- final loudness + ceiling (must run after the loop fold) ----------------
meter = pyln.Meter(SR)
lufs = meter.integrated_loudness(mix)
mix *= 10 ** ((-14.0 - lufs) / 20)
pk = np.max(np.abs(mix))
CEIL = 10 ** (-1.2 / 20)          # -1.2 dBFS, a hair under -1 dBTP after AAC
if pk > CEIL:
    mix *= CEIL / pk
lufs2 = meter.integrated_loudness(mix)

# a short fade at the very end so the loop point is clean, not a splice
fl = int(.22 * SR)
mix[-fl:] *= np.linspace(1, 0, fl)[:, None] ** 1.5
mix[:int(.012 * SR)] *= np.linspace(0, 1, int(.012 * SR))[:, None]

sf.write(os.path.join(ROOT, 'audio/mix.wav'), mix.astype(np.float32), SR, subtype='PCM_24')
print(f'mix {mix.shape} @ {SR}  {lufs:.1f} -> {lufs2:.1f} LUFS  peak {20*np.log10(np.max(np.abs(mix))):.2f} dBFS')
