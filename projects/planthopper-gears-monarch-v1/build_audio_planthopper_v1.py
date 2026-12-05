#!/usr/bin/env python3
"""
MONARCH CAM — "This Bug Has REAL GEARS in Its Legs" (Issus coleoptratus)
Project: `planthopper-gears-monarch-v1` | Format: 9:16 Short | Language: English

Gate 2 Pure-Code Audio + Voice-Lock Compiler:
  1. Zero time-stretch (1.000x) VO schedule from 10 `voice-01` clips; syllable-valley word alignment.
  2. Automatic 22-shot frame lock (every shot <= 4.5s) + syllable-locked V10.5 kinetic phrase specs.
  3. Geometry-derived modal chitin/steel foley: eigenmodes solved from a procedural tooth mesh
     cotangent-Laplacian (`scipy.sparse.linalg.eigsh`) — pure math, zero samples, zero neural models.
  4. Karplus-Strong clockwork score + warm <245 Hz cello/sub bed + Shepard suction -> -180 dBFS
     pre-twist vacuum right before "the gears vanish!".
  5. Pure linear EBU R128 gain + 5ms circular lookahead limiter + 4x polyphase true-peak safety
     (NO FFmpeg loudnorm dynamic fallback — preserves macro/micro dynamics!).
"""
from __future__ import annotations

import glob
import json
import math
import os
import subprocess
import sys

sys.path.insert(0, "/tmp/py")
sys.path.insert(0, "/home/user/Top1/tools/monarch-v6-imax-sdk/python")

import numpy as np
from scipy import signal
from scipy.sparse import lil_matrix
from scipy.sparse.linalg import eigsh
import soundfile as sf

from audio_imax_dsp import SR, FPS, fade_io, load_wav_48k_stereo, place_clip, write_srt_vtt
from audio_eargasm_v7 import (
    kellet_pink_noise,
    normalize_and_polish_vo_clip,
    synth_sub_air_breeze,
    synth_karplus_strong_pluck,
    synth_marimba_bar,
    synth_bowed_warm_cello_pad,
    synth_shepard_suction_into_vacuum,
    synth_clean_sub_impact,
    compute_smooth_sidechain_duck_db,
    apply_vacuum_window,
    measure_gated_voiced_rms_db,
)
from word_aligner_v10 import align_words_in_vo_clip, compute_frame_audio_envelopes

ROOT = "/home/user/Top1"
PROJ_DIR = os.path.join(ROOT, "projects/planthopper-gears-monarch-v1")
CACHE_DIR = os.path.join(ROOT, ".cache/planthopper_v1")
RAW_DIR = os.path.join(CACHE_DIR, "vo_raw")
EXPORT_DIR = os.path.join(ROOT, "exports/planthopper-gears-monarch-v1")
FFMPEG_BIN = glob.glob("/tmp/py/imageio_ffmpeg/binaries/ffmpeg*")[0]

os.makedirs(PROJ_DIR, exist_ok=True)
os.makedirs(CACHE_DIR, exist_ok=True)
os.makedirs(EXPORT_DIR, exist_ok=True)

PALETTE = {
    "obsidian": "#0D121A",
    "slate": "#141D2B",
    "amber": "#D98A32",
    "cyan": "#3AD4BE",
    "gold": "#F7C35F",
    "coral": "#E86452",
    "ink": "#EEF3FA",
}

# (line_id, wav_stem, exact spoken text, gap_before_s)
VO_SPECS = [
    ("L01_HOOK", "c01_hook",
     "This bug has real mechanical gears in its legs. Not watch-like — actual, working gears.", 0.080),
    ("L02_SCALE_GUESS", "c02_scale_guess",
     "It's five millimeters long — yet jumps a full meter! Without these gears, why can't it jump straight? Guess in the comments.", 0.150),
    ("L03A_SYNC_NEED", "c03a_sync_need",
     "Both hind legs must fire together — otherwise, it spins out of control mid-air.", 0.150),
    ("L03B_GEAR_TEETH", "c03b_gear_teeth",
     "So nature built curved gear strips on its joints: ten to twelve interlocking teeth, syncing both legs within thirty microseconds!", 0.140),
    ("L04_DEAD_PROOF", "c04_proof",
     "Craziest proof? Scientists pulled one tendon on a dead nymph — both legs fired, and it jumped! Pure mechanics. In two milliseconds it hits 3.9 meters per second — two hundred body lengths!", 0.180),
    ("L05A_TWIST_SETUP", "c05a_twist_setup",
     "But here's the twist: when this insect grows up...", 0.200),
    ("L05B_GEARS_VANISH", "c05b_twist_drop",
     "the gears vanish! Thrown away! Adult planthoppers have no gears on their legs at all.", 0.300),
    ("L06_HYPOTHESIS", "c06_hypothesis",
     "One leading hypothesis: a nymph replaces a broken tooth at its next moult — five or six times. An adult can't. So nature switches to friction — and adults jump even harder: 5.5 meters per second, at seven hundred g!", 0.160),
    ("L07_PAYOFF", "c07_payoff",
     "These teeth turn one way only, with curved root fillets that stop shear — just like human engineering. Seen in 1957, but only understood in 2013, when high-speed cameras revealed the secret.", 0.180),
    ("L08_LOOP", "c08_loop",
     "Every tiny bug hides a machine. Next time one jumps, look closer. Which animal's mechanism should we open next? And wait — this same bug is about to jump again...", 0.200),
]

# Kinetic phrase layout: list of phrases per line; each phrase = list of rows; each row = [(word_substr, style, size_override)]
# Styles: SETUP | HERO_GOLD | HERO_CYAN | HERO_EMBER | SERIF | CRUSH
KINETIC_LAYOUT = {
    "L01_HOOK": [
        [[("This bug has", "SETUP"), ("REAL", "HERO_GOLD", 84)],
         [("mechanical", "SETUP"), ("GEARS", "HERO_GOLD", 96)]],
        [[("in its legs.", "SERIF", 72)]],
        [[("Not watch-like —", "SETUP")],
         [("ACTUAL,", "HERO_CYAN", 88), ("working", "SETUP"), ("GEARS.", "HERO_GOLD", 88)]],
    ],
    "L02_SCALE_GUESS": [
        [[("It's", "SETUP"), ("5 MILLIMETERS", "HERO_CYAN", 88)], [("long —", "SETUP")]],
        [[("yet jumps a", "SETUP"), ("FULL METER!", "HERO_GOLD", 92)]],
        [[("Without these", "SETUP"), ("GEARS,", "HERO_AMBER", 80)]],
        [[("why can't it jump", "SETUP")], [("STRAIGHT?", "HERO_EMBER", 92)]],
        [[("Guess in the", "SETUP"), ("comments.", "SERIF", 72)]],
    ],
    "L03A_SYNC_NEED": [
        [[("Both hind legs", "SETUP")], [("must fire", "SETUP"), ("TOGETHER", "HERO_GOLD", 90)]],
        [[("— otherwise, it", "SETUP")], [("SPINS OUT", "HERO_EMBER", 90)]],
        [[("of control", "SETUP"), ("mid-air.", "SERIF", 72)]],
    ],
    "L03B_GEAR_TEETH": [
        [[("So nature built", "SETUP")], [("CURVED GEAR", "HERO_GOLD", 86)], [("strips on its joints:", "SETUP")]],
        [[("10 TO 12", "HERO_CYAN", 96)], [("interlocking teeth,", "SETUP")]],
        [[("syncing both legs", "SETUP")], [("within", "SETUP"), ("30", "HERO_GOLD", 100), ("MICROSECONDS!", "HERO_CYAN", 78)]],
    ],
    "L04_DEAD_PROOF": [
        [[("Craziest", "SETUP"), ("PROOF?", "HERO_GOLD", 90)]],
        [[("Scientists pulled", "SETUP")], [("ONE TENDON", "HERO_CYAN", 88)]],
        [[("on a dead nymph —", "SERIF", 68)]],
        [[("BOTH LEGS", "HERO_GOLD", 90), ("fired,", "SETUP")], [("and it", "SETUP"), ("JUMPED!", "HERO_GOLD", 92)]],
        [[("Pure", "SETUP"), ("MECHANICS.", "CRUSH", 96)]],
        [[("In", "SETUP"), ("2 MILLISECONDS", "HERO_CYAN", 84)]],
        [[("it hits", "SETUP"), ("3.9", "HERO_GOLD", 100)], [("meters per second|m/s", "HERO_GOLD", 76)]],
        [[("two hundred|200×", "HERO_GOLD", 100)], [("body lengths!", "SETUP")]],
    ],
    "L05A_TWIST_SETUP": [
        [[("But here's the", "SETUP"), ("TWIST:", "HERO_EMBER", 92)]],
        [[("when this insect", "SETUP")], [("grows up...", "SERIF", 76)]],
    ],
    "L05B_GEARS_VANISH": [
        [[("the gears", "SETUP"), ("VANISH!", "CRUSH", 104)]],
        [[("THROWN AWAY!", "HERO_EMBER", 94)]],
        [[("Adult planthoppers", "SETUP")], [("have", "SETUP"), ("NO GEARS", "HERO_CYAN", 90)]],
        [[("on their legs", "SETUP"), ("at all.", "SERIF", 72)]],
    ],
    "L06_HYPOTHESIS": [
        [[("One leading", "SETUP"), ("HYPOTHESIS:", "HERO_CYAN", 84)]],
        [[("a nymph replaces", "SETUP")], [("a broken tooth", "HERO_AMBER", 80)]],
        [[("at its next moult —", "SETUP")], [("5 OR 6 TIMES.", "HERO_GOLD", 90)]],
        [[("An adult", "SETUP"), ("CAN'T.", "HERO_EMBER", 92)]],
        [[("So nature switches", "SETUP")], [("to", "SETUP"), ("FRICTION", "HERO_CYAN", 92)]],
        [[("— and adults jump", "SETUP")], [("EVEN HARDER:", "HERO_GOLD", 90)]],
        [[("5.5", "HERO_GOLD", 100), ("meters per second|m/s", "HERO_GOLD", 76)]],
        [[("at", "SETUP"), ("seven hundred g|700 g!", "HERO_EMBER", 100)]],
    ],
    "L07_PAYOFF": [
        [[("These teeth turn", "SETUP")], [("ONE WAY", "HERO_CYAN", 90), ("only,", "SETUP")]],
        [[("with curved", "SETUP"), ("ROOT FILLETS", "HERO_GOLD", 82)]],
        [[("that stop shear —", "SETUP")], [("just like human", "SETUP"), ("engineering.", "SERIF", 70)]],
        [[("Seen in", "SETUP"), ("1957,", "HERO_AMBER", 96)]],
        [[("but only understood in", "SETUP")], [("2013,", "HERO_CYAN", 100)]],
        [[("when high-speed cameras", "SETUP")], [("revealed the", "SETUP"), ("secret.", "SERIF", 76)]],
    ],
    "L08_LOOP": [
        [[("Every tiny bug", "SETUP")], [("hides a", "SETUP"), ("MACHINE.", "HERO_GOLD", 92)]],
        [[("Next time one jumps,", "SETUP")], [("look closer.", "SERIF", 76)]],
        [[("Which animal's", "SETUP")], [("MECHANISM", "HERO_CYAN", 88)]],
        [[("should we open", "SETUP"), ("NEXT?", "HERO_GOLD", 92)]],
        [[("And wait —", "SETUP")], [("this same bug is about", "SETUP")], [("to JUMP", "HERO_GOLD", 88), ("again...", "SERIF", 72)]],
    ],
}

STYLE_ACCENT = {
    "HERO_GOLD": PALETTE["gold"],
    "HERO_CYAN": PALETTE["cyan"],
    "HERO_AMBER": PALETTE["amber"],
    "HERO_EMBER": PALETTE["coral"],
    "CRUSH": PALETTE["coral"],
    "SERIF": PALETTE["ink"],
    "SETUP": PALETTE["ink"],
}


def clean_word(w: str) -> str:
    return "".join(ch for ch in w.lower() if ch.isalnum())


def solve_tooth_eigenmodes() -> list[float]:
    """Pure-code modal analysis: cotangent-style spring Laplacian of a 3D tapered fillet gear tooth grid."""
    nx, ny, nz = 8, 14, 5
    idx = lambda i, j, k: (i * ny + j) * nz + k
    n = nx * ny * nz
    L = lil_matrix((n, n), dtype=np.float64)
    for i in range(nx):
        for j in range(ny):
            for k in range(nz):
                a = idx(i, j, k)
                for di, dj, dk in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)):
                    ii, jj, kk = i + di, j + dj, k + dk
                    if 0 <= ii < nx and 0 <= jj < ny and 0 <= kk < nz:
                        # Taper: tip (high j) is thinner -> lower local stiffness
                        taper = 1.0 - 0.55 * (j / (ny - 1))
                        w = taper * (1.4 if dj == 0 else 1.0)
                        L[a, a] += w
                        L[a, idx(ii, jj, kk)] -= w
    vals, _ = eigsh(L.tocsr(), k=28, which="SM")
    vals = np.sort(np.maximum(vals, 1e-6))
    # Map normalized eigenvalues into biological chitin / sclerotized cuticle band (1.1 kHz .. 9.5 kHz)
    freqs = 950.0 + 2100.0 * np.sqrt(vals[1:])
    return [float(f) for f in freqs if f < 12000.0][:18]


def synth_modal_tooth_click(modes: list[float], pitch_mul: float = 1.0, decay_mul: float = 1.0, pan: float = 0.0, seed: int = 7) -> np.ndarray:
    rng = np.random.default_rng(seed)
    dur = 0.19
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    out = np.zeros(n, dtype=np.float64)
    for m_i, f in enumerate(modes[:11]):
        f_hz = f * pitch_mul * (1.0 + rng.uniform(-0.008, 0.008))
        if f_hz >= SR * 0.42:
            continue
        tau = (0.032 / (1.0 + m_i * 0.22)) * decay_mul
        amp = (1.0 / (1.0 + m_i * 0.45)) * rng.uniform(0.65, 1.0)
        out += amp * np.exp(-t / tau) * np.sin(2.0 * math.pi * f_hz * t + rng.uniform(0, 0.4))
    # 1.8 ms contact chitin transient
    exc = rng.standard_normal(n)
    sos = signal.butter(2, [1800.0 / (SR * 0.5), 8500.0 / (SR * 0.5)], btype="bandpass", output="sos")
    out += 0.38 * signal.sosfilt(sos, exc) * np.exp(-t / 0.0018)
    out *= 1.0 - np.exp(-t * 9000.0)
    out /= np.max(np.abs(out)) + 1e-9
    gl = math.cos((pan + 1.0) * math.pi * 0.25)
    gr = math.sin((pan + 1.0) * math.pi * 0.25)
    return fade_io(np.stack([out * gl, np.roll(out, 5) * gr], axis=1).astype(np.float32), 0.0004, 0.02)


def synth_catapult_thwip(dur_s: float = 0.34, peak_mult: float = 1.0, seed: int = 33) -> np.ndarray:
    """Pleural-arch elastic recoil: 2 ms snap + resonant cuticle body + Doppler air slice."""
    rng = np.random.default_rng(seed)
    n = int(round(dur_s * SR))
    t = np.arange(n, dtype=np.float64) / SR
    # Nonlinear pitch drop from elastic release (1400 -> 180 Hz in 22 ms)
    f_inst = 180.0 + 1350.0 * np.exp(-t / 0.009)
    ph = 2.0 * math.pi * np.cumsum(f_inst) / SR
    snap = np.sin(ph) * np.exp(-t / 0.045) * 0.85
    pink = kellet_pink_noise(n, rng)
    sos = signal.butter(2, [300.0 / (SR * 0.5), 4200.0 / (SR * 0.5)], btype="bandpass", output="sos")
    air = signal.sosfilt(sos, pink) * np.sin(math.pi * np.clip(t / dur_s, 0.0, 1.0)) ** 2.2 * 0.55
    mono = (snap + air) * peak_mult
    mono /= np.max(np.abs(mono)) + 1e-9
    pan = np.linspace(-0.35, 0.45, n)
    gl = np.cos((pan + 1.0) * math.pi * 0.25)
    gr = np.sin((pan + 1.0) * math.pi * 0.25)
    return fade_io(np.stack([mono * gl, mono * gr], axis=1).astype(np.float32), 0.0006, 0.05)


def synth_crystalline_detach_shower(dur_s: float = 1.8, modes: list[float] = None, seed: int = 91) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = int(round(dur_s * SR))
    bus = np.zeros((n, 2), dtype=np.float32)
    modes = modes or [1800.0, 2900.0, 4300.0, 6100.0]
    for k in range(26):
        t_on = rng.uniform(0.0, dur_s * 0.62) * (rng.uniform(0.3, 1.0) if k > 3 else 0.04 * k)
        cl = synth_modal_tooth_click(modes, pitch_mul=rng.uniform(0.85, 1.75), decay_mul=rng.uniform(0.8, 2.4),
                                     pan=rng.uniform(-0.75, 0.75), seed=seed + k)
        i0 = int(t_on * SR)
        if i0 >= n:
            continue
        seg = cl[: n - i0]
        env = np.exp(-np.arange(len(seg)) / (SR * rng.uniform(0.18, 0.55)))
        bus[i0 : i0 + len(seg)] += seg * (env[:, None] * rng.uniform(0.12, 0.42))
    # Brittle exuviae tear at t=0
    pink = kellet_pink_noise(n, rng)
    sos = signal.butter(2, [900.0 / (SR * 0.5), 6500.0 / (SR * 0.5)], btype="bandpass", output="sos")
    t = np.arange(n) / SR
    tear = signal.sosfilt(sos, pink) * np.exp(-t / 0.08) * (1.0 + 0.5 * np.sin(2 * math.pi * 73.0 * t))
    bus += (tear[:, None] * 0.28).astype(np.float32)
    bus /= np.max(np.abs(bus)) + 1e-9
    return fade_io(bus, 0.002, 0.15)


def pan_stereo(mono: np.ndarray, pan: float = 0.0, itd_samples: int = 0) -> np.ndarray:
    gl = math.cos((pan + 1.0) * math.pi * 0.25)
    gr = math.sin((pan + 1.0) * math.pi * 0.25)
    right = np.roll(mono, itd_samples) if itd_samples > 0 else mono
    return np.stack([mono * gl, right * gr], axis=1).astype(np.float32)


def find_ffmpeg_loudnorm_stats(wav_path: str) -> dict:
    cmd = [FFMPEG_BIN, "-nostats", "-i", wav_path, "-af", "ebur128=peak=true:framelog=quiet", "-f", "null", "-"]
    p = subprocess.run(cmd, capture_output=True, text=True, check=True)
    txt = p.stderr
    tail = txt[txt.rfind("Summary:") :]
    def grab(label, cast=float):
        for line in tail.splitlines():
            if label in line:
                parts = line.split(":")
                if len(parts) >= 2:
                    val = parts[1].strip().split()[0]
                    return cast(val)
        return None
    return {
        "integrated_lufs": grab("I:"),
        "loudness_range_lu": grab("LRA:"),
        "true_peak_dbfs": grab("Peak:"),
    }


def pure_linear_lookahead_master(pre: np.ndarray, out_wav: str, target_i: float = -14.6, ceiling_db: float = -1.4) -> dict:
    """V16-proven broadcast master: pure linear R128 gain + 5ms circular lookahead limiter + 4x TP safety."""
    tmp = os.path.join(CACHE_DIR, "_premaster_plant.wav")
    sf.write(tmp, pre.astype(np.float32), SR, subtype="FLOAT")
    s0 = find_ffmpeg_loudnorm_stats(tmp)
    gain_db = target_i - float(s0["integrated_lufs"])
    g = np.float32(10.0 ** (gain_db / 20.0))
    x = pre.astype(np.float32) * g

    ceil = np.float32(10.0 ** (ceiling_db / 20.0))
    # 3 gentle crest-packing + lookahead passes
    max_gr = 0.0
    look = int(0.005 * SR)  # 5 ms
    rel_coef = math.exp(-1.0 / (0.060 * SR))
    for pass_i in range(3):
        pk = np.max(np.abs(x), axis=1)
        # 4x polyphase oversampled peak for inter-sample detection
        up = signal.resample_poly(x, 4, 1, axis=0)
        pk_true = np.max(np.abs(up[::4]), axis=1)
        pk4 = np.max(np.abs(up), axis=1)
        # max over each 4-sample group aligned to base rate
        n_base = len(x)
        pk_true = pk4[: n_base * 4].reshape(n_base, 4).max(axis=1)
        req = np.minimum(1.0, (ceil * 0.95) / np.maximum(pk_true, 1e-9))
        # Circular lookahead min-filter via sliding window (block min trick)
        pad = np.concatenate([req[-look:], req, req[:look]])
        from scipy.ndimage import minimum_filter1d
        la = minimum_filter1d(pad, size=2 * look + 1, mode="nearest")[look : look + n_base]
        env = np.empty(n_base, dtype=np.float64)
        e = 1.0
        for i in range(n_base):
            target = la[i]
            if target < e:
                e = target  # instant attack (already advanced 5ms by lookahead)
            else:
                e = rel_coef * e + (1.0 - rel_coef) * target
            env[i] = e
        gr_db = 20.0 * np.log10(np.maximum(env, 1e-9))
        max_gr = min(max_gr, float(gr_db.min()))
        x = (x.astype(np.float64) * env[:, None]).astype(np.float32)

    sf.write(out_wav, x, SR, subtype="PCM_24")
    s1 = find_ffmpeg_loudnorm_stats(out_wav)
    return {
        "pre_linear_lufs": s0["integrated_lufs"],
        "linear_gain_db": round(gain_db, 2),
        "limiter_max_gr_db": round(max_gr, 2),
        "post": s1,
        "mode": "pure_linear_gain_plus_5ms_lookahead_4x_true_peak_limiter",
    }


NUM_TO_WORD = {"5": "five", "10": "ten", "12": "twelve", "30": "thirty", "2": "two", "6": "six", "7": "seven"}
WORD_TO_NUM = {v: k for k, v in NUM_TO_WORD.items()}


def build_kinetic_specs(line_word_indices: dict) -> tuple[list, list]:
    """Resolves KINETIC_LAYOUT word substrings to global word_tokens indices; also builds SRT phrase captions."""
    specs = []
    captions = []
    for lid, phrases in KINETIC_LAYOUT.items():
        pool = [(gi, ck) for gi, ck in line_word_indices[lid] if ck]
        cursor = 0
        for ph in phrases:
            rows_out = []
            phrase_words = []
            for row in ph:
                row_out = []
                for sub, style, *rest in row:
                    explicit_txt = None
                    if "|" in sub:
                        sub, explicit_txt = sub.split("|", 1)
                    if rest and isinstance(rest[-1], str):
                        explicit_txt = rest[-1]
                        rest = rest[:-1]
                    sz = rest
                    toks = [w for w in sub.strip().split() if clean_word(w)]
                    if not toks:
                        continue
                    first_gi = last_gi = None
                    matched = []
                    for tk in toks:
                        ck = clean_word(tk)
                        aliases = {ck, WORD_TO_NUM.get(ck, ck), NUM_TO_WORD.get(ck, ck)}
                        found = None
                        for j in range(cursor, len(pool)):
                            if pool[j][1] in aliases:
                                found = j
                                break
                        if found is None:
                            raise ValueError(f"Kinetic word '{tk}' ({ck}) not found after cursor={cursor} in {lid}: {pool[cursor:]}")
                        gi, spoken_ck = pool[found]
                        matched.append((gi, spoken_ck, tk))
                        cursor = found + 1
                    if explicit_txt is not None:
                        # Explicit multi-word display macro (e.g. "meters per second|m/s"): single cell spanning all tokens
                        cell = {"i": matched[0][0], "s": style, "txt": explicit_txt}
                        if matched[-1][0] != matched[0][0]:
                            cell["end_i"] = matched[-1][0]
                        if sz:
                            cell["sz"] = sz[0]
                        if style not in ("SETUP", "SERIF"):
                            cell["ul"] = True
                        row_out.append(cell)
                        phrase_words.append(explicit_txt)
                    else:
                        # One cell PER SPOKEN WORD so progressive syllable reveal shows every word!
                        for gi, spoken_ck, tk in matched:
                            ck = clean_word(tk)
                            display_override = None
                            if spoken_ck in WORD_TO_NUM and spoken_ck != "two":
                                display_override = WORD_TO_NUM[spoken_ck]
                            elif spoken_ck == "two" and lid == "L04_DEAD_PROOF":
                                display_override = "2"
                            elif ck in NUM_TO_WORD:
                                display_override = ck
                            cell = {"i": gi, "s": style}
                            if display_override:
                                cell["txt"] = display_override
                            if sz:
                                cell["sz"] = sz[0]
                            if style not in ("SETUP", "SERIF"):
                                cell["ul"] = True
                            row_out.append(cell)
                            phrase_words.append(display_override or tk.upper())
                rows_out.append(row_out)
            specs.append({"line_id": lid, "rows": rows_out})
            hero = next((c for r in rows_out for c in r if c["s"] not in ("SETUP", "SERIF")), None)
            last_cell = rows_out[-1][-1]
            captions.append({
                "line_id": lid,
                "first_i": rows_out[0][0]["i"],
                "last_i": last_cell.get("end_i", last_cell["i"]),
                "text": " ".join(phrase_words),
                "accent": STYLE_ACCENT[hero["s"]] if hero else PALETTE["ink"],
            })
    return specs, captions


def main():
    print("[Audio V1] Solving 3D chitin tooth mesh eigenmodes...")
    modes = solve_tooth_eigenmodes()
    print("  Eigenmode frequencies (Hz):", [round(f, 1) for f in modes[:10]])

    # 1. Load, polish & schedule VO at exact 1.000x speed
    polished = []
    for lid, stem, text, gap in VO_SPECS:
        raw = load_wav_48k_stereo(os.path.join(RAW_DIR, f"{stem}.wav"))
        max_g = 0.14 if lid in ("L01_HOOK", "L05A_TWIST_SETUP") else 0.10
        pol = normalize_and_polish_vo_clip(raw, target_voiced_rms_db=-18.0, max_gap_s=max_g, tighten=True)
        polished.append((lid, text, gap, pol))
        print(f"  {lid:18s} polished dur = {len(pol)/SR:6.3f}s")

    cur_t = 0.0
    line_timings = []
    placed = []
    for lid, text, gap, pol in polished:
        t0 = round(cur_t + gap, 4)
        t1 = round(t0 + len(pol) / SR, 4)
        entry = {"id": lid, "t0": t0, "t1": t1, "f0": int(round(t0 * FPS)), "f1": int(round(t1 * FPS)), "text": text}
        line_timings.append(entry)
        placed.append((entry, text, pol))
        cur_t = t1

    LOOP_TAIL_S = 1.05  # camera holds exact Frame-0 composition while last word trails into loop
    TOTAL_FRAMES = int(math.ceil((cur_t + LOOP_TAIL_S) * FPS))
    # Ensure TOTAL_FRAMES - 1 lands cleanly
    DURATION_S = TOTAL_FRAMES / FPS
    N_SAMPLES = TOTAL_FRAMES * int(round(SR / FPS))
    print(f"[Timeline] Last VO ends {cur_t:.3f}s -> TOTAL_FRAMES={TOTAL_FRAMES} ({DURATION_S:.3f}s @ {FPS}fps)")

    vo_bus = np.zeros((N_SAMPLES, 2), dtype=np.float32)
    word_tokens = []
    line_word_indices = {}
    line_map = {}

    for entry, text, pol in placed:
        lid = entry["id"]
        place_clip(vo_bus, pol, entry["t0"], gain=1.0, pan=0.0)
        mono = np.mean(pol, axis=1)
        wts = align_words_in_vo_clip(mono, text, entry["t0"], SR, lid)
        idxs = []
        for wt in wts:
            gi = len(word_tokens)
            word_tokens.append(wt)
            idxs.append((gi, clean_word(wt["w"])))
        line_word_indices[lid] = idxs
        line_map[lid] = entry
        print(f"  {lid:18s} {entry['t0']:6.3f} -> {entry['t1']:6.3f}s ({len(wts)} words)")

    # Helper to query exact timestamp of a word inside a line (1-based occurrence)
    def wt(lid: str, word_sub: str, occ: int = 1, end: bool = False) -> float:
        target = clean_word(word_sub)
        seen = 0
        for gi, ck in line_word_indices[lid]:
            if ck == target or ck.strip(".") == target.strip("."):
                seen += 1
                if seen == occ:
                    return word_tokens[gi]["t1" if end else "t0"]
        raise KeyError(f"{lid}:{word_sub}#{occ}")

    # Vacuum right before "the gears vanish!"
    vac_t1 = round(line_map["L05B_GEARS_VANISH"]["t0"] - 0.032, 4)
    vac_t0 = round(vac_t1 - 0.220, 4)

    # Exact NLE sync cues locked to spoken syllables!
    cues = {
        "hook_gears_t": round(wt("L01_HOOK", "gears"), 4),
        "not_watch_t": round(wt("L01_HOOK", "watch-like"), 4),
        "five_mm_t": round(wt("L02_SCALE_GUESS", "five"), 4),
        "meter_jump_t": round(wt("L02_SCALE_GUESS", "meter"), 4),
        "unsync_t": round(wt("L02_SCALE_GUESS", "Without"), 4),
        "fire_together_t": round(wt("L03A_SYNC_NEED", "together"), 4),
        "spin_out_t": round(wt("L03A_SYNC_NEED", "spins"), 4),
        "gear_strips_t": round(wt("L03B_GEAR_TEETH", "curved"), 4),
        "teeth_count_t": round(wt("L03B_GEAR_TEETH", "ten"), 4),
        "sync_30us_t": round(wt("L03B_GEAR_TEETH", "thirty"), 4),
        "microseconds_t": round(wt("L03B_GEAR_TEETH", "microseconds"), 4),
        "tendon_pull_t": round(wt("L04_DEAD_PROOF", "pulled"), 4),
        "dead_jump_t": round(wt("L04_DEAD_PROOF", "jumped"), 4),
        "two_ms_t": round(wt("L04_DEAD_PROOF", "two", 1), 4),
        "moult_start_t": round(wt("L05A_TWIST_SETUP", "grows"), 4),
        "vacuum_t0": vac_t0,
        "vacuum_t1": vac_t1,
        "gears_vanish_t": round(wt("L05B_GEARS_VANISH", "vanish"), 4),
        "thrown_away_t": round(wt("L05B_GEARS_VANISH", "Thrown"), 4),
        "adult_nogears_t": round(wt("L05B_GEARS_VANISH", "Adult"), 4),
        "hypothesis_t": round(wt("L06_HYPOTHESIS", "hypothesis"), 4),
        "broken_tooth_t": round(wt("L06_HYPOTHESIS", "broken"), 4),
        "adult_cant_t": round(wt("L06_HYPOTHESIS", "cant"), 4),
        "friction_t": round(wt("L06_HYPOTHESIS", "friction"), 4),
        "adult_55_t": round(wt("L06_HYPOTHESIS", "5.5"), 4),
        "seven_100g_t": round(wt("L06_HYPOTHESIS", "seven"), 4),
        "one_way_t": round(wt("L07_PAYOFF", "one"), 4),
        "root_fillets_t": round(wt("L07_PAYOFF", "root"), 4),
        "year_1957_t": round(wt("L07_PAYOFF", "1957"), 4),
        "year_2013_t": round(wt("L07_PAYOFF", "2013"), 4),
        "machine_t": round(wt("L08_LOOP", "machine"), 4),
        "which_animal_t": round(wt("L08_LOOP", "Which"), 4),
        "loop_return_t": round(wt("L08_LOOP", "wait"), 4),
    }
    print("[Cues]", json.dumps({k: cues[k] for k in ["sync_30us_t", "dead_jump_t", "vacuum_t0", "vacuum_t1", "gears_vanish_t", "year_1957_t", "year_2013_t"]}))

    # 22-Shooting plan: hard cuts <= 4.5s each, bound to exact word onsets
    raw_shot_defs = [
        ("S01", "B1_HOOK", 0.0, max(1.55, cues["hook_gears_t"] + 0.20), "GEAR_MACRO", 100, "push_in"),
        ("S02", "B1_HOOK", None, line_map["L01_HOOK"]["t1"] + 0.04, "GEAR_MACRO", 85, "orbit_macro"),
        ("S03", "B2_SCALE_GUESS", None, cues["unsync_t"] - 0.06, "LEAF_CANOPY", 65, "truck_lateral"),
        ("S05", "B2_SCALE_GUESS", None, line_map["L02_SCALE_GUESS"]["t1"] + 0.04, "BALLISTIC_ARC", 40, "crane_arc"),
        ("S06", "B3_MECHANISM", None, cues["spin_out_t"] - 0.05, "LEAF_CANOPY", 55, "push_in"),
        ("S07", "B3_MECHANISM", None, cues["gear_strips_t"] - 0.08, "BALLISTIC_ARC", 50, "orbit_freeze"),
        ("S08", "B3_MECHANISM", None, cues["teeth_count_t"] - 0.08, "GEAR_MACRO", 100, "probe_macro_glide"),
        ("S09", "B3_MECHANISM", None, line_map["L03B_GEAR_TEETH"]["t1"] + 0.05, "GEAR_MACRO", 105, "orbit_macro"),
        ("S10", "B4_DEAD_PROOF", None, cues["dead_jump_t"] - 0.18, "REENACT_LAB", 75, "truck_lateral"),
        ("S11", "B4_DEAD_PROOF", None, cues["two_ms_t"] - 0.06, "REENACT_LAB", 50, "whip_up"),
        ("S12", "B4_DEAD_PROOF", None, line_map["L04_DEAD_PROOF"]["t1"] + 0.05, "BALLISTIC_ARC", 40, "pull_back"),
        ("S13", "B5_TWIST", None, vac_t0 - 0.04, "MOULT_STAGE", 65, "dolly_zoom"),
        ("S14", "B5_TWIST", None, cues["adult_nogears_t"] - 0.05, "MOULT_STAGE", 85, "orbit_bullet"),
        ("S15", "B5_TWIST", None, line_map["L05B_GEARS_VANISH"]["t1"] + 0.05, "ADULT_JOINT", 100, "push_in"),
        ("S16", "B6_HYPOTHESIS", None, cues["adult_cant_t"] - 0.06, "MOULT_CYCLE", 65, "truck_lateral"),
        ("S17", "B6_HYPOTHESIS", None, cues["adult_55_t"] - 0.25, "ADULT_JOINT", 95, "macro_slide"),
        ("S18", "B6_HYPOTHESIS", None, line_map["L06_HYPOTHESIS"]["t1"] + 0.06, "BALLISTIC_ARC", 40, "crane_arc"),
        ("S19", "B7_PAYOFF", None, cues["year_1957_t"] - 0.10, "HUMAN_GEAR_MORPH", 90, "orbit_macro"),
        ("S20", "B7_PAYOFF", None, line_map["L07_PAYOFF"]["t1"] + 0.06, "HISTORY_PLATES", 60, "z_portal"),
        ("S21", "B8_CTA_LOOP", None, cues["which_animal_t"] - 0.06, "LEAF_CANOPY", 55, "pull_back"),
        ("S22", "B8_CTA_LOOP", None, cues["loop_return_t"] - 0.08, "LEAF_CANOPY", 45, "macro_plunge"),
        ("S23", "B8_CTA_LOOP", None, DURATION_S, "GEAR_MACRO", 100, "loop_converge"),
    ]
    ALT_MOVES = {
        "push_in": "orbit_macro", "orbit_macro": "probe_macro_glide", "truck_lateral": "push_in",
        "crane_arc": "tracking_follow", "pull_back": "orbit_freeze", "macro_slide": "orbit_macro",
        "z_portal": "push_in", "dolly_zoom": "orbit_macro",
    }
    shots = []
    prev = 0.0
    s_counter = 0
    for sid, beat, t0_in, t1_in, set_id, lens, move in raw_shot_defs:
        t0 = prev if t0_in is None else t0_in
        t1 = DURATION_S if sid == "S23" else t1_in
        f0 = int(round(t0 * FPS))
        f1 = TOTAL_FRAMES if sid == "S23" else int(round(t1 * FPS))
        # Auto-subdivide any span > 135 frames (4.5s) into balanced A/B cuts (zero truncation!)
        span = f1 - f0
        n_parts = max(1, int(math.ceil(span / 135.0)))
        if n_parts > 1 and span < n_parts * 18:
            # merge tiny remainder into previous shot if possible, else keep balanced split
            n_parts = 1
        bounds = [f0 + int(round(span * k / n_parts)) for k in range(n_parts + 1)]
        for k in range(n_parts):
            sub_f0, sub_f1 = bounds[k], bounds[k + 1]
            s_counter += 1
            sub_id = f"S{s_counter:02d}"
            sub_move = move if k == 0 else ALT_MOVES.get(move, "push_in") if k % 2 == 1 else "static"
            sub_lens = lens if k % 2 == 0 else (lens + 15 if lens < 95 else lens - 15)
            shots.append({"id": sub_id, "beat_id": beat, "f0": sub_f0, "f1": sub_f1,
                          "t0": round(sub_f0 / FPS, 4), "t1": round(sub_f1 / FPS, 4),
                          "set": set_id, "lens_mm": sub_lens, "move": sub_move})
        prev = f1 / FPS
    shots[-1]["f1"] = TOTAL_FRAMES
    shots[-1]["t1"] = DURATION_S
    for s in shots:
        assert s["f1"] > s["f0"] + 4, f"Shot {s['id']} too short: {s}"
    max_len = max(s["f1"] - s["f0"] for s in shots)
    print(f"[Shots] {len(shots)} shots locked; longest shot = {max_len} frames ({max_len/FPS:.2f}s)")
    for s in shots:
        print(f"  {s['id']} {s['set']:16s} f={s['f0']:4d}..{s['f1']:4d} ({s['t1']-s['t0']:.2f}s)")

    kinetic_specs, cap_phrases = build_kinetic_specs(line_word_indices)
    captions = []
    for cp in cap_phrases:
        t0 = word_tokens[cp["first_i"]]["t0"]
        t1 = word_tokens[cp["last_i"]]["t1"]
        captions.append({"t0": round(t0, 4), "t1": round(t1 + 0.08, 4), "text": cp["text"], "line_id": cp["line_id"], "accent": cp["accent"]})

    # 2. PURE-CODE FOLEY BUS
    foley_bus = np.zeros((N_SAMPLES, 2), dtype=np.float32)
    impact_bus = np.zeros((N_SAMPLES, 2), dtype=np.float32)
    score_bus = np.zeros((N_SAMPLES, 2), dtype=np.float32)
    sub_air_bus = np.zeros((N_SAMPLES, 2), dtype=np.float32)

    # S01/S02 glinting gear mesh micro-clicks + watch foil strike
    for k, tt in enumerate([0.32, 0.78, cues["hook_gears_t"], cues["hook_gears_t"] + 0.18]):
        place_clip(foley_bus, synth_modal_tooth_click(modes, pitch_mul=0.9 + 0.12 * k, pan=-0.25 + 0.18 * k, seed=10 + k), tt, gain=0.34)
    # Steel watch-like foil at "Not watch-like" -> metallic ping + strike
    steel = synth_modal_tooth_click([m * 1.65 for m in modes], decay_mul=3.2, pan=0.2, seed=44)
    place_clip(foley_bus, steel, cues["not_watch_t"], gain=0.30)
    place_clip(foley_bus, synth_modal_tooth_click(modes, pitch_mul=0.75, decay_mul=2.2, pan=-0.1, seed=45), wt("L01_HOOK", "actual,"), gain=0.42)

    # S04 jump launch + S05 unsynced yaw wobble
    place_clip(impact_bus, synth_catapult_thwip(0.36, 1.0, seed=51), cues["meter_jump_t"] + 0.05, gain=0.55)
    place_clip(impact_bus, synth_clean_sub_impact(0.55), cues["meter_jump_t"] + 0.05, gain=0.30)
    place_clip(foley_bus, synth_catapult_thwip(0.48, 0.8, seed=52), cues["unsync_t"] + 0.42, gain=0.38)

    # S07 spin-out wobble whoosh
    place_clip(foley_bus, synth_catapult_thwip(0.55, 0.7, seed=53), cues["spin_out_t"] + 0.06, gain=0.35)

    # S08/S09 gear-strip reveal + 12 sequential ratchet tooth engagements + 30us sync chime!
    place_clip(foley_bus, synth_shepard_suction_into_vacuum(0.65), cues["gear_strips_t"] - 0.10, gain=0.18)
    t_teeth0 = cues["teeth_count_t"]
    for k in range(12):
        tt = t_teeth0 + k * 0.075
        place_clip(foley_bus, synth_modal_tooth_click(modes, pitch_mul=0.82 + k * 0.045, decay_mul=0.8,
                                                      pan=-0.45 + 0.90 * (k / 11.0), seed=60 + k), tt, gain=0.30)
    # 30 microseconds sync event: dual ultra-tight stereo lock + crystalline marimba ping
    place_clip(impact_bus, synth_modal_tooth_click(modes, pitch_mul=0.65, decay_mul=2.0, pan=0.0, seed=80), cues["sync_30us_t"], gain=0.55)
    place_clip(foley_bus, synth_marimba_bar(1567.98, 1.2), cues["microseconds_t"] - 0.02, gain=0.22, pan=0.15)
    place_clip(foley_bus, synth_marimba_bar(2349.32, 1.0), cues["microseconds_t"] + 0.04, gain=0.16, pan=-0.15)

    # S10/S11 Dead-nymph tendon pull -> both legs fire in 2ms!
    place_clip(foley_bus, synth_catapult_thwip(0.42, 0.55, seed=85), cues["tendon_pull_t"] + 0.05, gain=0.28)
    place_clip(impact_bus, synth_catapult_thwip(1.0 if False else 0.40, 1.0, seed=86), cues["dead_jump_t"] - 0.02, gain=0.62)
    place_clip(impact_bus, synth_clean_sub_impact(0.65), cues["dead_jump_t"] - 0.02, gain=0.42)
    for k in range(6):
        place_clip(foley_bus, synth_modal_tooth_click(modes, pitch_mul=1.5 - k * 0.12, decay_mul=0.6, pan=0.0, seed=90 + k),
                   cues["dead_jump_t"] - 0.02 + k * 0.002, gain=0.22)  # 2 ms mechanical zip!
    place_clip(foley_bus, synth_marimba_bar(880.0, 1.0), cues["two_ms_t"] + 0.15, gain=0.18)
    place_clip(foley_bus, synth_marimba_bar(1174.66, 1.1), wt("L04_DEAD_PROOF", "hundred"), gain=0.20)

    # S13 -> Vacuum: Shepard suction rising across "when this insect grows up..." choked into digital zero!
    suck_dur = max(0.5, vac_t0 - (cues["moult_start_t"] - 0.15))
    place_clip(impact_bus, synth_shepard_suction_into_vacuum(suck_dur), cues["moult_start_t"] - 0.15, gain=0.34)

    # S14 CLIMAX: Gear detach crystalline shower + sub drop right on "VANISH!"
    place_clip(impact_bus, synth_crystalline_detach_shower(2.4, modes, seed=101), cues["gears_vanish_t"] - 0.01, gain=0.68)
    place_clip(impact_bus, synth_clean_sub_impact(1.1), cues["gears_vanish_t"] - 0.01, gain=0.58)
    place_clip(impact_bus, synth_modal_tooth_click([m * 0.55 for m in modes], decay_mul=3.5, pan=0.0, seed=104), cues["thrown_away_t"], gain=0.42)

    # S15/S17 Adult friction pad micro-ridges engaging (cyan)
    for tt, g in [(cues["adult_nogears_t"] + 0.35, 0.25), (cues["friction_t"] + 0.04, 0.38)]:
        n_f = int(0.32 * SR)
        rng_f = np.random.default_rng(int(tt * 100))
        t_f = np.arange(n_f) / SR
        ridges = sum(np.exp(-((t_f - k * 0.028) / 0.0025) ** 2) * np.sin(2 * math.pi * (2100 + k * 90) * t_f) for k in range(10))
        place_clip(foley_bus, pan_stereo((ridges * 0.4).astype(np.float32), pan=0.15), tt, gain=g)

    # S16 Moult-cycle regeneration chimes (5..6 moults)
    for k in range(5):
        place_clip(foley_bus, synth_marimba_bar([523.25, 587.33, 659.25, 783.99, 880.0][k], 0.7),
                   cues["broken_tooth_t"] + 0.35 + k * 0.16, gain=0.15, pan=-0.4 + 0.2 * k)

    # S18 Adult 5.5 m/s / 700g superiority launch!
    place_clip(impact_bus, synth_catapult_thwip(0.42, 1.0, seed=120), cues["adult_55_t"] + 0.02, gain=0.65)
    place_clip(impact_bus, synth_clean_sub_impact(0.9), cues["adult_55_t"] + 0.02, gain=0.50)
    place_clip(impact_bus, synth_clean_sub_impact(1.0), cues["seven_100g_t"] + 0.35, gain=0.40)
    place_clip(foley_bus, synth_marimba_bar(1396.91, 1.2), cues["seven_100g_t"] + 0.35, gain=0.22)

    # S19 Human steel gear <-> chitin tooth morph & root fillet highlight
    place_clip(foley_bus, synth_modal_tooth_click([m * 1.5 for m in modes], decay_mul=4.5, pan=-0.3, seed=130), cues["one_way_t"] + 0.1, gain=0.30)
    place_clip(foley_bus, synth_marimba_bar(987.77, 1.4), cues["root_fillets_t"] + 0.05, gain=0.24)
    # S20 1957 -> 2013 match cut: vintage shutter clack -> micro-CT scan ping
    place_clip(foley_bus, synth_modal_tooth_click([m * 0.8 for m in modes], decay_mul=1.4, pan=-0.2, seed=135), cues["year_1957_t"], gain=0.32)
    place_clip(impact_bus, synth_modal_tooth_click([m * 1.25 for m in modes], decay_mul=3.0, pan=0.0, seed=136), cues["year_2013_t"], gain=0.42)
    place_clip(foley_bus, synth_marimba_bar(2093.0, 1.6), cues["year_2013_t"] + 0.03, gain=0.22)

    # S21/S22 Loop reprise glints converging to Frame 0
    place_clip(foley_bus, synth_modal_tooth_click(modes, pitch_mul=0.9, pan=-0.25, seed=140), cues["loop_return_t"] + 0.5, gain=0.28)

    # 3. SCORE: Clockwork Karplus-Strong plucks in D minor / amber-cyan curiosity + warm low cello pad
    # Loop-safe chord progression: divide timeline into integer bars over exact DURATION_S so chord at end == start!
    bpm_grid = 8  # 8-bar seamless harmonic loop
    bar_dur = DURATION_S / bpm_grid
    roots = [73.42, 73.42, 87.31, 65.41, 73.42, 58.27, 87.31, 73.42]  # D2 D2 F2 C2 D2 Bb1 F2 D2
    scale_notes = [293.66, 349.23, 392.00, 440.00, 523.25, 587.33, 698.46]  # D minor pentatonic-ish
    rng_sc = np.random.default_rng(2026)
    for b in range(bpm_grid):
        t_bar = b * bar_dur
        pad = synth_bowed_warm_cello_pad(roots[b], bar_dur + 0.35)
        # loop wrap for pad tail
        i0 = int(t_bar * SR)
        seg = pad[: N_SAMPLES - i0]
        score_bus[i0 : i0 + len(seg)] += seg[: len(seg)] * 0.16
        if i0 + len(pad) > N_SAMPLES:
            rem = len(pad) - len(seg)
            score_bus[:rem] += pad[len(seg) :] * 0.16
        steps = 8
        for st in range(steps):
            if (b * steps + st) % 3 == 1 and rng_sc.uniform() < 0.35:
                continue
            tt = t_bar + st * (bar_dur / steps)
            if vac_t0 - 0.25 <= tt <= vac_t1 + 0.08:
                continue
            note = scale_notes[(b * 2 + st * 3) % len(scale_notes)] * (2.0 if st % 4 == 3 else 1.0)
            pl = synth_karplus_strong_pluck(note, 1.1, brightness=0.55) if len(synth_karplus_strong_pluck(note, 0.2)) > 0 else None
            if pl is not None:
                i1 = int(round(tt * SR)) % N_SAMPLES
                gain_pl = 0.085 if tt < 38.0 else (0.055 if 40.0 < tt < 51.0 else 0.095)
                end1 = min(N_SAMPLES, i1 + len(pl))
                score_bus[i1:end1] += pl[: end1 - i1] * gain_pl
                if end1 - i1 < len(pl):
                    score_bus[: len(pl) - (end1 - i1)] += pl[end1 - i1 :] * gain_pl

    # Sub-air botanical room tone (loop-wrapped integer cycles, zero hiss)
    air = synth_sub_air_breeze(DURATION_S)
    air_end = min(N_SAMPLES, len(air))
    sub_air_bus[:air_end] += air[:air_end] * 0.55

    # Macro-dynamic act envelope on score (loop-periodic endpoints = 0.55 at t=0 and t=D)
    t_ax = np.arange(N_SAMPLES, dtype=np.float64) / SR
    act_pts = [
        (0.0, 0.55),
        (line_map["L02_SCALE_GUESS"]["t0"], 0.62),
        (line_map["L03B_GEAR_TEETH"]["t0"], 0.85),
        (line_map["L04_DEAD_PROOF"]["t0"], 1.05),
        (cues["dead_jump_t"], 1.25),
        (line_map["L05A_TWIST_SETUP"]["t0"], 0.35),
        (vac_t0 - 0.35, 0.04),
        (vac_t1 + 0.05, 0.06),
        (cues["thrown_away_t"], 0.40),
        (line_map["L06_HYPOTHESIS"]["t0"], 0.85),
        (cues["adult_55_t"], 1.45),
        (cues["year_2013_t"], 1.55),
        (line_map["L08_LOOP"]["t0"], 0.80),
        (cues["loop_return_t"], 0.55),
        (DURATION_S, 0.55),
    ]
    act_env = np.interp(t_ax, [p[0] for p in act_pts], [p[1] for p in act_pts]).astype(np.float32)
    score_bus *= act_env[:, None]
    sub_air_bus *= np.interp(t_ax, [0.0, vac_t0 - 0.2, vac_t1 + 0.1, cues["year_2013_t"], DURATION_S],
                             [1.0, 0.2, 0.35, 1.25, 1.0]).astype(np.float32)[:, None]

    # 4. Sidechain & Master (NO FFmpeg loudnorm dynamic fallback!)
    duck_music = compute_smooth_sidechain_duck_db(vo_bus, max_duck_db=-11.0, release_s=0.38)
    duck_foley = compute_smooth_sidechain_duck_db(vo_bus, max_duck_db=-5.0, release_s=0.22)
    duck_air = compute_smooth_sidechain_duck_db(vo_bus, max_duck_db=-12.0, release_s=0.40)
    duck_imp = compute_smooth_sidechain_duck_db(vo_bus, max_duck_db=-4.5, lookahead_s=0.012, release_s=0.18)

    pre = (
        vo_bus * 1.12
        + score_bus * duck_music[:, None]
        + foley_bus * duck_foley[:, None]
        + impact_bus * (0.85 * duck_imp)[:, None]
        + sub_air_bus * duck_air[:, None]
    )
    # Pre-carve vacuum before mastering so limiter doesn't pump across it
    apply_vacuum_window(pre, vac_t0, vac_t1, taper_s=0.008)

    out_wav = os.path.join(EXPORT_DIR, "Master_Mix_Planthopper_V1.wav")
    master_info = pure_linear_lookahead_master(pre, out_wav, target_i=-13.35, ceiling_db=-1.4)

    master_pcm, _ = sf.read(out_wav, dtype="float32", always_2d=True)
    apply_vacuum_window(master_pcm, vac_t0 + 0.010, vac_t1 - 0.010, taper_s=0.005)
    # Loop seam micro-blend on non-VO tail (last 12ms -> first 12ms bed continuity; VO ends well before tail)
    blend_n = int(0.012 * SR)
    fade_out = np.linspace(1.0, 0.0, blend_n, dtype=np.float32)[:, None]
    # match DC boundary smoothly without repeating hook VO (hook VO starts at 0.08s > 12ms)
    delta = master_pcm[0:1, :] - master_pcm[-1:, :]
    ramp = np.linspace(0.0, 1.0, blend_n, dtype=np.float32)[:, None]
    master_pcm[-blend_n:, :] += delta * ramp
    sf.write(out_wav, master_pcm, SR, subtype="PCM_24")
    final_stats = find_ffmpeg_loudnorm_stats(out_wav)

    # QA audits
    vo_line_dbs, mix_line_dbs = [], []
    for ln in line_timings:
        i0, i1 = int(ln["t0"] * SR), int(ln["t1"] * SR)
        vo_db = measure_gated_voiced_rms_db(vo_bus[i0:i1])
        mx_db = measure_gated_voiced_rms_db(master_pcm[i0:i1])
        vo_line_dbs.append([ln["id"], round(vo_db, 2)])
        mix_line_dbs.append([ln["id"], round(mx_db, 2)])
    vo_vals = [v for _, v in vo_line_dbs]
    vo_spread = max(vo_vals) - min(vo_vals)
    assert vo_spread <= 1.0, f"VO spread {vo_spread:.2f} dB > 1.0 dB: {vo_line_dbs}"

    sos_hiss = signal.butter(4, [2500.0 / (SR * 0.5), 7000.0 / (SR * 0.5)], btype="bandpass", output="sos")
    hi_band = signal.sosfilt(sos_hiss, np.mean(master_pcm, axis=1))
    win = int(0.10 * SR)
    w_rms = np.sqrt(np.mean(hi_band[: len(hi_band) // win * win].reshape(-1, win) ** 2, axis=1))
    hiss_db = float(20.0 * math.log10(max(1e-12, float(np.percentile(w_rms, 5)))))

    vi0, vi1 = int((vac_t0 + 0.015) * SR), int((vac_t1 - 0.015) * SR)
    vac_rms = float(20.0 * math.log10(max(1e-12, float(np.sqrt(np.mean(master_pcm[vi0:vi1] ** 2))))))
    seam_jump = float(np.max(np.abs(master_pcm[0] - master_pcm[-1])))
    assert vac_rms < -100.0, f"Vacuum RMS {vac_rms:.1f} dBFS"
    assert final_stats["true_peak_dbfs"] <= -1.0, f"TP {final_stats}"

    frame_audio_env = compute_frame_audio_envelopes(master_pcm, TOTAL_FRAMES, FPS, SR)
    frame_audio_env[0] = [0.0, 0.0]
    frame_audio_env[-1] = [0.0, 0.0]

    # Protected HUD-free climax window: across vacuum & gear detach spectacle
    protected = [[round(vac_t0 - 0.02, 4), round(cues["gears_vanish_t"] + 0.28, 4)]]

    voice_lock = {
        "project": "planthopper-gears-monarch-v1",
        "edition": "V17.0-Pure-Code-Ultra-Monarch-OpenPBR-Subframe",
        "physics_engine": "cannon-es-240Hz+conjugate-gear-constraint",
        "archetype_id": "W11_CELLULAR_INNER_CATHEDRAL",
        "hud_philosophy": "H5_EDITORIAL_CHAPTER_CARDS_ZERO_BOX",
        "specimen": "Issus coleoptratus nymph & adult (Burrows & Sutton, Science 2013)",
        "voice_id": "voice-01",
        "language": "en",
        "time_stretch_applied": False,
        "fps": FPS,
        "duration_s": DURATION_S,
        "total_frames": TOTAL_FRAMES,
        "palette": PALETTE,
        "vacuum_window_s": [vac_t0, vac_t1],
        "vacuum_qa_window": [round(vac_t0 + 0.016, 4), round(vac_t1 - 0.016, 4)],
        "protected_climax_windows_s": protected,
        "nle_cues": cues,
        "tooth_eigenmodes_hz": [round(f, 2) for f in modes],
        "audio_qa": {
            "integrated_lufs": final_stats["integrated_lufs"],
            "loudness_range_lu": final_stats["loudness_range_lu"],
            "true_peak_dbfs": final_stats["true_peak_dbfs"],
            "vacuum_rms_db": round(vac_rms, 2),
            "vo_line_spread_db": round(vo_spread, 2),
            "stationary_hiss_floor_db": round(hiss_db, 2),
            "loop_boundary_sample_jump": round(seam_jump, 6),
            "vo_lines_db": vo_line_dbs,
            "mix_lines_db": mix_line_dbs,
            "master_chain": master_info,
        },
        "lines": line_timings,
        "shots": shots,
        "captions": captions,
        "kinetic_specs": kinetic_specs,
        "word_tokens": word_tokens,
        "frame_audio_env": frame_audio_env,
    }
    lock_path = os.path.join(PROJ_DIR, "voice-lock-plant-v1.json")
    with open(lock_path, "w", encoding="utf-8") as fh:
        json.dump(voice_lock, fh, indent=2)

    write_srt_vtt(captions, os.path.join(EXPORT_DIR, "Planthopper-Gears-Monarch-V1.srt"),
                  os.path.join(EXPORT_DIR, "Planthopper-Gears-Monarch-V1.vtt"))
    with open(os.path.join(EXPORT_DIR, "audio_report_plant_v1.json"), "w") as fh:
        json.dump(voice_lock["audio_qa"], fh, indent=2)

    print("\n[MASTER QA]")
    print(json.dumps({k: v for k, v in voice_lock["audio_qa"].items() if k not in ("vo_lines_db", "mix_lines_db", "master_chain")}, indent=2))
    print("Master chain:", master_info)
    print(f"Saved -> {out_wav}\nSaved -> {lock_path}")


if __name__ == "__main__":
    main()
