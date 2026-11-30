"""EP01 'Sab Hanste Rahe' — dark half-time trap bed, 30.0 s @ 48 kHz stereo.
Style: deep D-minor drone, 102 BPM half-time feel, 808 sub kicks, clap/snare on 3,
sparse hats, one impact at 24.05 s (pay-off), one chime at 27.7 s (button)."""
import numpy as np, soundfile as sf

SR = 48000
T = 30.0
n = int(SR * T)
t = np.arange(n) / SR
bpm = 102.0
beat = 60.0 / bpm
bar = 4 * beat
print(f'beat {beat:.3f}s bar {bar:.3f}s')

def adsr(length, a=0.002, d=0.08, sustain=0.0, rel=0.15, peak=1.0):
    i = np.arange(length)
    env = np.ones(length)
    aN, dN = int(a*SR), int(d*SR)
    if aN: env[:aN] = np.linspace(0, 1, aN)
    if dN and dN < length: env[aN:aN+dN] = np.linspace(1, sustain, dN)
    env[aN+dN:] = sustain
    rN = int(rel*SR)
    if rel > 0 and rN < length: env[-rN:] *= np.linspace(1, 0, rN)
    return env * peak

def kick(dur=0.55, f0=56.0, f1=38.0):
    i = np.arange(int(dur*SR))
    ft = f0 * (f1/f0) ** (i/len(i))
    phase = 2*np.pi*np.cumsum(ft)/SR
    body = np.sin(phase) * np.exp(-i/SR*4.2)
    click = (np.random.default_rng(7).standard_normal(len(i)) * np.exp(-i/SR*120) * 0.25)
    return (body*0.9 + click).astype(np.float64)

def snare(dur=0.28):
    rng = np.random.default_rng(11)
    i = np.arange(int(dur*SR))
    noise = rng.standard_normal(len(i))
    noise = np.convolve(noise, np.exp(-np.arange(200)/30)/np.sum(np.exp(-np.arange(200)/30)), mode='same')
    tone = np.sin(2*np.pi*190*i/SR) * np.exp(-i/SR*22)
    env = np.exp(-i/SR*14)
    return (noise*0.7 + tone*0.8) * env * 0.8

def hat(dur=0.05, gain=0.5):
    rng = np.random.default_rng(13)
    i = np.arange(int(dur*SR))
    noise = rng.standard_normal(len(i))
    noise -= noise.mean()
    hp = noise - np.convolve(noise, np.ones(32)/32, mode='same')  # crude highpass
    return hp * np.exp(-i/SR*70) * gain

def impact(dur=1.4):
    i = np.arange(int(dur*SR))
    low = np.sin(2*np.pi*36.7*i/SR) * np.exp(-i/SR*2.2)
    air = np.random.default_rng(17).standard_normal(len(i)) * np.exp(-i/SR*9) * 0.12
    return (low*0.9 + air) * 0.95

def chime(dur=2.1):
    i = np.arange(int(dur*SR))
    f = 1320.0
    s = np.sin(2*np.pi*f*i/SR) + 0.45*np.sin(2*np.pi*f*2*i/SR) + 0.2*np.sin(2*np.pi*f*2.996*i/SR)
    return s * np.exp(-i/SR*1.8) * 0.32

mix = np.zeros(n + 64)

# --- Pad: D2-F2-A2 slow saw, heavy lowpass illusion via additive partials ---
pad = np.zeros(n)
for f0, amp in [(73.42, .40), (87.31, .30), (110.0, .34), (146.83, .12)]:
    for h in range(1, 9):
        pad += amp/h * np.sin(2*np.pi*f0*h*t + 0.3*np.sin(2*np.pi*0.11*t + h))
# slow attack/release, sidechained feel via gentle LFO on gain
lfo = 0.82 + 0.18*np.sin(2*np.pi*(1/bar)*t + np.pi/2)
pad = pad / np.abs(pad).max() * 0.5 * lfo
mix[:n] += pad

# --- Drums: 8th-step pattern per bar, alternate two bar patterns ---
steps_per_bar = 8
for b in range(int(T/bar) + 1):
    t0 = b*bar
    pat_kick = [0, 3, 6] if b % 2 == 0 else [0, 2, 6]
    for s in range(steps_per_bar):
        st = t0 + s * (bar/steps_per_bar)
        if st >= T: break
        if s in pat_kick:
            k = kick(); i0 = int(st*SR); mix[i0:i0+len(k)] += k
        if s == 4:
            sn = snare(); i0 = int(st*SR); mix[i0:i0+len(sn)] += sn
        # hats: every 8th, accent offbeats, 16th roll in last bar pair
        acc = 0.75 if s % 2 == 1 else 0.42
        h = hat(0.05, acc); i0 = int(st*SR); mix[i0:i0+len(h)] += h
        if b % 4 == 3 and s in (6, 7):  # small 16th roll
            for off in (0.25, 0.5, 0.75):
                st2 = t0 + (s + off) * (bar/steps_per_bar)
                if st2 < T:
                    h2 = hat(0.04, 0.35); j0 = int(st2*SR); mix[j0:j0+len(h2)] += h2

# --- Impact + chime synced to VO beats ---
for t_hit, fn in [(24.05, impact), (27.65, chime)]:
    s = fn(); i0 = int(t_hit*SR); mix[i0:i0+len(s)] += s

# --- Vinyl-ish noise floor ---
rng = np.random.default_rng(23)
noise = rng.standard_normal(n) * 0.0016
noise = np.convolve(noise, np.ones(64)/64, mode='same')
mix = mix[:n] + noise

# --- Stereo: Haas widen hats/pad, dry center drums ---
left = mix.copy(); right = mix.copy()
hs = int(0.008*SR)
left  = np.roll(left, 0); right = np.roll(right, hs)
left  = left*0.92; right = right*0.92
fade = int(0.25*SR)
env = np.ones(n); env[:fade] = np.linspace(0, 1, fade); env[-int(1.0*SR):] = np.linspace(1, 0, int(1.0*SR))
left *= env; right *= env

# gentle saturation
left = np.tanh(left*1.15); right = np.tanh(right*1.15)
peak = np.abs([left, right]).max()
left *= 0.891/peak; right *= 0.891/peak   # -1 dBFS-ish ceiling in float terms
stereo = np.stack([left, right], axis=1).astype(np.float32)
sf.write('exports/desi-series/EP01_bed_48k.wav', stereo, SR)
print('bed peak after limit:', float(np.abs(stereo).max()))
print('wrote exports/desi-series/EP01_bed_48k.wav')
