#!/usr/bin/env python3
# SHOWREEL sound (77s!): wind bed + drone + whooshes at every cut + impacts + riser + boom!
import numpy as np, wave, os
SR = 44100
DUR = 78.0
N = int(SR * DUR)
t = np.arange(N) / SR
np.random.seed(20261210)
class _R:
    standard_normal = staticmethod(np.random.randn)
rng = _R()

white = rng.standard_normal(N)
wind = np.convolve(white, np.ones(48) / 48, mode='same')
bliz = np.interp(t, [0, 20, 20.2, 40, 40.2, 60, 60.2, 78], [0.85, 0.85, 0.5, 0.5, 0.7, 0.55, 0.4, 0.35])
wind_sig = wind * (0.15 + 0.20 * bliz) * 0.5

drone = (np.sin(2*np.pi*55*t) * 0.5 + np.sin(2*np.pi*82.5*t + 0.7) * 0.32 + np.sin(2*np.pi*41.2*t) * 0.28)
drone *= 0.09 * (0.8 + 0.2*np.sin(2*np.pi*0.12*t))

fx = np.zeros(N)
def whoosh(center, dur=0.9, amp=0.42, f0=900, f1=140):
    i0 = int((center - dur*0.35) * SR); n = int(dur * SR)
    if i0 < 0 or i0 + n > N: return
    tt = np.arange(n) / SR
    env = np.exp(-((tt - dur*0.35)**2) / (2*(dur*0.22)**2))
    fx[i0:i0+n] += amp * env * (rng.standard_normal(n)*0.7 + np.sin(2*np.pi*(f0*(f1/f0)**(tt/dur))*tt)*0.5)

def impact(center, amp=0.8):
    i0 = int(center * SR); n = int(0.5 * SR)
    if i0 < 0 or i0 + n > N: return
    tt = np.arange(n) / SR
    env = np.exp(-tt * 7)
    fx[i0:i0+n] += amp * env * (np.sin(2*np.pi*(95*np.exp(-tt*3.2))*tt) * 1.2 + rng.standard_normal(n) * np.exp(-tt*26) * 0.6)

# cuts at 20, 28, 36, 44, 51, 59, 67 (segment boundaries!)!
for w in [19.6, 27.6, 35.6, 43.6, 50.6, 58.6, 66.6]:
    whoosh(w, 0.85, 0.45)
for im in [20, 28, 36, 44, 51, 59, 67, 18.45]:
    impact(im, 0.7)

# riser into STIX closer (65 -> 67!)!
riser_env = np.clip((t - 64.8) / 2.1, 0, 1)**2 * (t < 67)
riser = rng.standard_normal(N) * 0.045 * riser_env
riser += np.sin(2*np.pi*(160 + 700*np.clip((t-64.8)/2.1, 0, 1))*t) * 0.045 * riser_env
boom_env = np.exp(-np.clip(t - 67, 0, None) * 3.4) * (t >= 67)
boom = boom_env * (np.sin(2*np.pi*58*t) * 0.8 + np.sin(2*np.pi*36*t) * 0.55 + rng.standard_normal(N) * 0.15)

mono = wind_sig + drone + fx + riser + boom
mono = np.tanh(mono * 1.25) * 0.88
left = mono + 0.06 * np.roll(mono, 240)
right = mono - 0.06 * np.roll(mono, 240)
pcm = (np.clip(np.stack([left, right], axis=1), -1, 1) * 32767).astype('<i2')
out = '/home/user/Top1/exports/audio/showreel_sound.wav'
os.makedirs('/home/user/Top1/exports/audio', exist_ok=True)
with wave.open(out, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print('sound ->', out)
