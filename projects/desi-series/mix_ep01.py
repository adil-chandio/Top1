"""Assemble EP01 VO chunks (48k, +3 st, 1.32x, -18 dBFS RMS, phone-hyped chain) and mix with bed."""
import numpy as np, soundfile as sf, librosa, scipy.signal as sg, json

SR = 48000
RATE = 1.35
PITCH_ST = -2.0
chunks = []
for i in range(1, 9):
    y, sr = sf.read('exports/desi-series/vo3/chunk_%02d.wav' % i)
    if y.ndim > 1: y = y.mean(axis=1)
    y, _ = librosa.effects.trim(y.astype(np.float32), top_db=26)
    y = librosa.effects.time_stretch(y, rate=RATE)
    y = librosa.effects.pitch_shift(y, sr=sr, n_steps=PITCH_ST, bins_per_octave=12)
    y = sg.resample(y, int(len(y) * SR / sr)).astype(np.float32)
    rms = np.sqrt(np.mean(y**2)) + 1e-9
    y = y * (10 ** (-18/20) / rms)
    chunks.append(y)
    print('chunk %d  dur %.2fs' % (i, len(y)/SR))

def eq_phone(x):
    sos = sg.butter(2, 80, btype='highpass', fs=SR, output='sos')
    x = sg.sosfilt(sos, x)
    # presence bell +2.3 dB @ 3.3 kHz Q 1.0
    b, a = sg.iirpeak(3.3e3, Q=1.0, fs=SR)
    x = x + 0.0  # placeholder no-op
    # manual peaking biquad
    A = 10 ** (2.3/40); w0 = 2*np.pi*3.3e3/SR; alpha = np.sin(w0)/(2*1.0)
    b0, b1, b2 = 1+alpha*A, -2*np.cos(w0), 1-alpha*A
    a0, a1, a2 = 1+alpha/A, -2*np.cos(w0), 1-alpha/A
    x = sg.lfilter([b0/a0, b1/a0, b2/a0], [1, a1/a0, a2/a0], x)
    A = 10 ** (1.5/40); w0 = 2*np.pi*160/SR; alpha = np.sin(w0)/(2*0.8)
    b0, b1, b2 = 1+alpha*A, -2*np.cos(w0), 1-alpha*A
    a0, a1, a2 = 1+alpha/A, -2*np.cos(w0), 1-alpha/A
    x = sg.lfilter([b0/a0, b1/a0, b2/a0], [1, a1/a0, a2/a0], x)
    return x.astype(np.float32)

def compress(x, thresh=-14.0, ratio=3.0, atk=0.005, rel=0.09):
    env = np.abs(x)
    k_a = np.exp(-1/(atk*SR)); k_r = np.exp(-1/(rel*SR))
    e = np.empty_like(env); prev = 0.0
    for n in range(len(env)):
        a = k_a if env[n] > prev else k_r
        prev = a*prev + (1-a)*env[n]
        e[n] = prev
    thr = 10 ** (thresh/20)
    gain = np.where(e > thr, thr * (e/thr) ** (1 - 1/ratio) / e, 1.0)
    return (x * gain).astype(np.float32)

chunks = [compress(eq_phone(c)) for c in chunks]

start = 0.35
gaps = {1: .28, 2: .34, 3: .44, 4: .36, 5: .80, 6: .92, 7: .30}  # gap AFTER chunk i
tl = np.zeros(SR * 40, dtype=np.float32)
cursor = int(start * SR)
offsets = []
for i, c in enumerate(chunks, 1):
    end = cursor + len(c)
    tl[cursor:end] += c
    offsets.append((cursor / SR, end / SR))
    cursor = end + int(gaps.get(i, 0) * SR)
natural_end = cursor / SR
print('natural end %.2fs' % natural_end)

vo = tl[:int(32.0 * SR)]

bed, _ = sf.read('exports/desi-series/EP01_bed_48k.wav')
if bed.ndim > 1: bed = bed.mean(axis=1)
bed = bed[:len(vo)] if len(bed) >= len(vo) else np.pad(bed, (0, len(vo)-len(bed)))
# sidechain duck bed under vo activity
vo_env = np.abs(sg.hilbert(vo))
bed_env = np.sqrt(np.convolve(vo_env**2, np.ones(int(0.05*SR))/int(0.05*SR), mode='same') + 1e-9)
duck = np.where(bed_env > 0.03, 0.42, 0.62).astype(np.float32)
duck = np.convolve(duck, np.ones(int(0.08*SR))/int(0.08*SR), mode='same')
mix = vo * 1.0 + bed * duck
peak = np.abs(mix).max()
mix = mix * (0.891 / peak)
sf.write('exports/desi-series/EP01_demo_v2.wav', np.stack([mix, mix], axis=1).astype(np.float32), SR)
info = {'rate': RATE, 'pitch_st': PITCH_ST, 'offsets': offsets, 'natural_end_s': natural_end}
json.dump(info, open('exports/desi-series/EP01_demo_v2.offsets.json', 'w'), indent=1)
print('offsets:', [(round(a,2), round(b,2)) for a,b in offsets])
print('wrote exports/desi-series/EP01_demo_v2.wav')
