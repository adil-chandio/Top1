#!/usr/bin/env python3
# COLD 20s sound design (skill-agnostic pure numpy!): wind bed + drone + whooshes + impacts + riser + boom!
import numpy as np, wave, os
SR = 44100
DUR = 20.0
N = int(SR * DUR)
t = np.arange(N) / SR
np.random.seed(20261210)
class _R:
    standard_normal = staticmethod(np.random.randn)
rng = _R()

# wind bed (blizzard!) + swell at cuts
white = rng.standard_normal(N)
wind = np.convolve(white, np.ones(48) / 48, mode='same')
bliz = np.interp(t, [0, 3, 3.2, 8, 8.2, 15, 15.2, 18, 20], [0.9, 0.9, 0.45, 0.45, 0.7, 0.55, 0.9, 0.35, 0.3])
wind_sig = wind * (0.16 + 0.22 * bliz) * 0.5

# low drone + slow AM
drone = (np.sin(2*np.pi*55*t) * 0.5 + np.sin(2*np.pi*82.5*t + 0.7) * 0.32 + np.sin(2*np.pi*41.2*t) * 0.28)
drone *= 0.10 * (0.8 + 0.2*np.sin(2*np.pi*0.15*t))

# impact + whoosh helpers
fx = np.zeros(N)
def whoosh(center, dur=1.0, amp=0.5, f0=900, f1=140):
    i0 = int((center - dur*0.35) * SR); n = int(dur * SR)
    if i0 < 0 or i0 + n > N: return
    tt = np.arange(n) / SR
    env = np.exp(-((tt - dur*0.35)**2) / (2*(dur*0.22)**2))
    nz = rng.standard_normal(n)
    sweep = np.sin(2*np.pi*(f0*(f1/f0)**(tt/dur))*tt)
    fx[i0:i0+n] += amp * env * (nz*0.7 + sweep*0.5)

def impact(center, amp=1.0):
    i0 = int(center * SR); n = int(0.5 * SR)
    if i0 < 0 or i0 + n > N: return
    tt = np.arange(n) / SR
    env = np.exp(-tt * 7)
    boom = np.sin(2*np.pi*(95*np.exp(-tt*3.2))*tt) * 1.2
    click = rng.standard_normal(n) * np.exp(-tt*26)
    fx[i0:i0+n] += amp * env * (boom + click*0.6)

# beat map: whooshes at cuts + impacts at slams!
for w in [2.7, 7.3, 10.2, 14.3, 16.0]:
    whoosh(w, 0.9, 0.42)
for im in [3.0, 8.0, 11.5, 12.9, 14.4, 18.5]:
    impact(im, 0.75)

# riser into title (16.5 -> 18.45!)
riser_env = np.clip((t - 16.4) / 2.05, 0, 1)**2 * (t < 18.45)
riser = rng.standard_normal(N) * 0.05 * riser_env
riser += np.sin(2*np.pi*(160 + 700*np.clip((t-16.4)/2.05, 0, 1))*t) * 0.05 * riser_env
# title boom (18.45!)
boom_env = np.exp(-np.clip(t - 18.45, 0, None) * 4.2) * (t >= 18.45)
boom = boom_env * (np.sin(2*np.pi*58*t) * 0.9 + np.sin(2*np.pi*36*t) * 0.6 + rng.standard_normal(N) * 0.18)

mono = wind_sig + drone + fx + riser + boom
mono = np.tanh(mono * 1.25) * 0.88
# stereo widen
left = mono + 0.06 * np.roll(mono, 240)
right = mono - 0.06 * np.roll(mono, 240)
data = np.stack([left, right], axis=1)
pcm = (np.clip(data, -1, 1) * 32767).astype('<i2')

os.makedirs('/home/user/Top1/exports/audio', exist_ok=True)
out = '/home/user/Top1/exports/audio/cold20_sound.wav'
with wave.open(out, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print('sound ->', out)
