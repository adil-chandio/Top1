#!/usr/bin/env python3
"""Reproduce the validated cleanup of the consented voice (mono / 70 Hz HPF / −1 dBFS peak)."""
import os, sys
import numpy as np
import soundfile as sf
from scipy import signal

src, dst = sys.argv[1], sys.argv[2]
os.makedirs(os.path.dirname(dst), exist_ok=True)
x, sr = sf.read(src, always_2d=True)
mono = x.mean(axis=1)
sos = signal.butter(4, 70, "highpass", fs=sr, output="sos")
y = signal.sosfilt(sos, mono)
peak = np.max(np.abs(y))
if peak > 0:
    y = y * (10 ** (-1 / 20) / peak)
y16 = (y * 32767).astype(np.int16)
sf.write(dst, y16, sr, subtype="PCM_16")
print(f"clean wav: {dst}  samples={len(y16)} sr={sr} peak={np.max(np.abs(y16))}")
