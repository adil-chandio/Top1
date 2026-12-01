#!/usr/bin/env python3
"""
Monarch V8.0 Autonomous Ultra — Master Audio & Exact Frame-Locked Timeline Builder
for `Python Gape & Glottis Snorkel` (`projects/python-gape-ultra-v8/`).

Uses `audio_chaos_eargasm_v8.py` + `audio_eargasm_v7.py`:
  - 1.000x zero-time-stretch broadcast VO leveling (`voice-03`)
  - Custom physical foley: Glottis tracheal snorkel breathing, collagen/skin stretch creaks,
    left-right pterygoid tooth-hook ratchet clicks, quadrate bone articulation, and Everglades water
  - Inverse gap-swell ambience + 4-act tension score (zero dead inter-sentence dropouts!)
  - Exact -240 dBFS Villeneuve vacuum right before the 43%-skin twist (Act 6)
"""
from __future__ import annotations

import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "../.."))
sys.path.insert(0, "/tmp/py")
sys.path.insert(0, os.path.join(ROOT, "tools/monarch-v6-imax-sdk/python"))

import numpy as np
from scipy import signal
import soundfile as sf

from audio_imax_dsp import SR, FPS, fade_io, place_clip, write_srt_vtt
from audio_eargasm_v7 import (
    normalize_and_polish_vo_clip,
    synth_bowed_warm_cello_pad,
    synth_marimba_bar,
    synth_karplus_strong_pluck,
    synth_osteological_rib_click,
    synth_shepard_suction_into_vacuum,
    synth_strouhal_whoosh,
)
from audio_chaos_eargasm_v8 import (
    analyze_audio_telemetry_v8,
    synth_crisp_chisel_or_hammer_strike_v8,
    build_and_verify_chaos_eargasm_v8,
)

RAW_DIR = "/tmp/python_gape_v8/vo_raw"
OUT_DIR = "/tmp/python_gape_v8"
os.makedirs(OUT_DIR, exist_ok=True)

SCRIPT_ACTS = [
    {
        "id": "A01",
        "wav": "vo_01.wav",
        "en": (
            "This snake is about to swallow something wider than its own head. "
            "And it will not stop breathing while it does. Watch the hole it breathes through."
        ),
        "roman_urdu": (
            "Yeh saanp abhi apne hi sir se zyada chauri cheez nigalne wala hai. "
            "Aur nigalte waqt iski saans ek pal ke liye bhi nahi rukegi. Us surakh ko ghaur se dekho jahan se yeh saans leta hai."
        ),
    },
    {
        "id": "A02",
        "wav": "vo_02.wav",
        "en": (
            "Two things are happening at once here, and only one of them gets filmed. "
            "The swallow is obvious. The breathing is invisible, and it is the harder problem. "
            "By the end of this you will know why the biggest pythons take relatively smaller meals than the small ones. Hold that thought."
        ),
        "roman_urdu": (
            "Yahan ek saath do kaam ho rahe hain, magar camera sirf ek ko dikhata hai. "
            "Nigalna toh saaf nazar aata hai. Saans lena chhupa hua hai, aur asal mushkil masla wahi hai. "
            "Video ke aakhir tak aap jaan jayenge ke sabse bade ajgar chhote ajgaron ke muqable apni body ke hisab se chhota shikar kyun khate hain."
        ),
    },
    {
        "id": "A03",
        "wav": "vo_03.wav",
        "en": (
            "Start with the jaw, because almost everything you have heard about it is wrong. "
            "A snake does not dislocate anything. Nothing pops out. "
            "The two halves of the lower jaw are not fused at the chin. They are tied by skin and ligament, and each half moves on its own. "
            "Behind them, a long bone called the quadrate swings the whole frame outward. "
            "Most animals have one hinge. A snake has a frame that opens at the corners without breaking."
        ),
        "roman_urdu": (
            "Jabde se shuru karte hain, kyunki iske baare mein aapne jo kuch suna hai usmein se zyada-tar ghalat hai. "
            "Saanp apni koi haddi utarta ya dislocate nahi karta. Kuch bhi apni jagah se bahar nahi nikalta. "
            "Nichle jabde ke dono hisse thuddi par jude nahi hote—wo lachakdar khaal aur ligament se bandhe hote hain, aur har hissa alag chalta hai. "
            "Unke peeche quadrate naam ki lambi haddi poore frame ko bahar ki taraf khol deti hai."
        ),
    },
    {
        "id": "A04",
        "wav": "vo_04.wav",
        "en": (
            "In twenty twenty-two, Bruce Jayne and his colleagues measured maximum gape in two large invasive snakes across a huge range of body sizes, "
            "the Burmese python and the brown tree snake. They corrected for head size. "
            "At the same body length, the python's gape area was four to six times larger. "
            "And when they looked at where all that area came from, the answer was not bone. We will come back to that. First, what the snake does with the space."
        ),
        "roman_urdu": (
            "2022 mein Bruce Jayne aur unki team ne do bade invasive saanpon—Burmese python aur brown tree snake—ke munh khulne ki adhiktam hadd naapi. "
            "Jab barabar lambai par muqabla kiya gaya, toh python ke munh ka gape area chaar se chhe guna bada nikla. "
            "Aur jab unhone dekha ke yeh saari jagah kahan se aayi, toh jawab haddi nahi tha."
        ),
    },
    {
        "id": "A05",
        "wav": "vo_05.wav",
        "en": (
            "One side of the jaw grips while the other side reaches forward. Then they swap. "
            "Left, right, left, right, each grip walking the meal deeper. "
            "The teeth curve backwards. They are hooks, not cutlery. Nothing is chewed. "
            "Now the part nobody films. The entrance to the windpipe sits far forward, on the floor of the mouth, "
            "and it can be pushed out past the meal like a snorkel. Cartilage rings keep it from collapsing under the pressure. "
            "The snake is not holding its breath. It is plumbing."
        ),
        "roman_urdu": (
            "Jabde ka ek hissa pakad banata hai jabki doosra aage badhta hai. Phir dono apni baari badalte hain—left, right, left, right—har pakad shikar ko andar kheenchti hai. "
            "Daant peeche ki taraf mude hote hain; yeh kante hain, chabane ke chhuri-kante nahi. "
            "Ab wo hissa jise koi film nahi karta: saans ki nali munh ke farsh par bilkul aage hoti hai, aur shikar ke neeche se snorkel ki tarah bahar nikal aati hai. "
            "Cartilage ke chhalle ise dabav mein pichakne nahi dete—saanp saans rok nahi raha, yeh zinda plumbing hai."
        ),
    },
    {
        "id": "A06",
        "wav": "vo_06.wav",
        "en": (
            "But the measurement did not land on bone. "
            "Roughly forty three percent of a python's gape area is stretchy skin between the two lower jaws. "
            "In a brown tree snake, that figure is about seventeen. "
            "The mouth is mostly skin, and the skin does most of the work. That is the correction almost nobody makes."
        ),
        "roman_urdu": (
            "Magar paimaish ka raaz haddi par nahi ruka. "
            "Python ke poore khule munh ka taqreeban 43 feesad hissa dono nichle jabdon ke beech khinchne wali khaal hoti hai—jabki brown tree snake mein sirf 17 feesad. "
            "Asal kaam haddi nahi, balki yeh lachakdar khaal karti hai."
        ),
    },
    {
        "id": "A07",
        "wav": "vo_07.wav",
        "en": (
            "Which brings us back to that promise. Bigger snake, smaller relative meal. "
            "Gape is not the ceiling. The throat is. "
            "The meal still has to pass through the mouth cavity, and that space is set by the width of the head, not by how far the jaw can stretch. "
            "As pythons grow, the prey they can manage at maximum gape becomes a smaller fraction of their own body. "
            "The widest mouth is not the biggest dinner."
        ),
        "roman_urdu": (
            "Aur yahin se hamare shuru wale sawaal ka jawab milta hai: bada saanp, jism ke hisab se chhota khana. "
            "Asal hadd jabda nahi, gala aur khopdi ki chaurai hai. "
            "Jaise-jaise python bada hota hai, uske sir ki chaurai jism ke wazan ke muqable dheere badhti hai—isliye sabse chauda munh hamesha sabse badi dawat nahi hota."
        ),
    },
    {
        "id": "A08",
        "wav": "vo_08.wav",
        "en": (
            "In Florida this stops being trivia. Burmese pythons are invasive there. "
            "One measured python took a thirty five kilogram deer, about ninety three percent of the gape area it had available. "
            "Contractors have removed hundreds of them from the Everglades. "
            "If each of those snakes took one deer of the size it could just manage, the arithmetic gets ugly fast. "
            "That is what a mouth like this costs an ecosystem."
        ),
        "roman_urdu": (
            "Florida mein yeh baat sirf ek dilchasp maloomat nahi rehti—wahan Burmese pythons qabza kar chuke hain. "
            "Ek naape gaye python ne 35 kilo ka poora hiran nigal liya, jo uske munh ki adhiktam gunjaish ka 93 feesad tha. "
            "Everglades se aise saikron ajgar pakde ja chuke hain; agar har ek sirf ek aisa hiran nigle, toh poore jangal ka hisab khौfnaak ho jata hai."
        ),
    },
    {
        "id": "A09",
        "wav": "vo_09.wav",
        "en": (
            "So next time you see the footage, watch two things. "
            "The jaw, opening far wider than the head. "
            "And the small opening on the floor of the mouth, pushed forward, still taking air. "
            "The swallow is the show. The breathing is the trick. Watch it again. You will see the tube now."
        ),
        "roman_urdu": (
            "Toh agli baar jab aap aisi koi video dekhein, do cheezon par nazar rakhein: "
            "Sir se kahin zyada chauda khulta jabda, aur munh ke farsh par aage nikli wo chhoti si saans ki nali jo lagatar hawa kheench rahi hai. "
            "Nigalna toh tamasha hai—asal jaadu wo saans hai. Dobara dekhiye, ab aapko wo tube saaf dikhegi."
        ),
    },
]


def synth_glottis_snorkel_breath_v8(dur_s: float = 0.85, inhale: bool = True, seed: int = 77) -> np.ndarray:
    """
    Synthesizes the visceral biological sound of a python's cartilaginous glottis snorkel:
      1. Tiny wet mucosal valve pop (`0..14 ms`) as the glottis slit opens
      2. Resonant hollow tracheal tube formant airflow (`520 Hz` & `1,180 Hz` tube resonances, zero >2.4kHz hiss!)
    """
    rng = np.random.default_rng(seed)
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR

    # 1. Wet mucosal valve opening micro-pop
    pop = (
        0.28 * np.sin(2.0 * math.pi * (680.0 + 420.0 * np.exp(-t * 90.0)) * t) * np.exp(-t * 95.0)
        + 0.16 * np.sin(2.0 * math.pi * 1420.0 * t) * np.exp(-t * 130.0)
    )

    # 2. Hollow cartilaginous tube airflow (strictly formant-bandpassed < 1.7 kHz so zero hiss!)
    env = np.sin(np.pi * np.clip(t / dur_s, 0.0, 1.0)) ** 1.4
    raw = rng.standard_normal(n)
    f1 = 480.0 if inhale else 410.0
    f2 = 1140.0 if inhale else 960.0
    sos1 = signal.butter(3, [f1 * 0.78 / (SR * 0.5), f1 * 1.25 / (SR * 0.5)], btype="bandpass", output="sos")
    sos2 = signal.butter(3, [f2 * 0.82 / (SR * 0.5), f2 * 1.18 / (SR * 0.5)], btype="bandpass", output="sos")
    tube = (signal.sosfilt(sos1, raw) * 0.34 + signal.sosfilt(sos2, raw) * 0.18) * env

    mono = (pop + tube).astype(np.float32)
    pk = float(np.max(np.abs(mono))) + 1e-9
    mono = fade_io((mono / pk) * 0.52, 0.015, 0.08)
    return np.column_stack([mono * 0.96, mono * 1.04]).astype(np.float32)


def synth_collagen_skin_stretch_creak_v8(dur_s: float = 1.15, seed: int = 88) -> np.ndarray:
    """
    Organic viscoelastic collagen/ligament stretch creak (pulse-train stick-slip 95–380 Hz)
    for the unfused mandible & 43% stretchy intermandibular skin reveals!
    """
    rng = np.random.default_rng(seed)
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR
    out = np.zeros(n, dtype=np.float64)

    n_grains = int(dur_s * 24)
    for i in range(n_grains):
        u = i / max(1, n_grains - 1)
        gt = u * (dur_s - 0.06) + float(rng.uniform(0.0, 0.015))
        ig = int(gt * SR)
        rem = min(int(0.055 * SR), n - ig)
        if rem <= 16:
            continue
        tg = np.arange(rem, dtype=np.float64) / SR
        f0 = 145.0 + 165.0 * math.sin(u * math.pi) + float(rng.uniform(-18, 18))
        grain = (
            0.45 * np.sin(2.0 * math.pi * f0 * tg) * np.exp(-tg * 65.0)
            + 0.25 * np.sin(2.0 * math.pi * f0 * 2.15 * tg) * np.exp(-tg * 85.0)
        )
        out[ig : ig + rem] += grain * math.sin(u * math.pi)

    pk = float(np.max(np.abs(out))) + 1e-9
    mono = fade_io(((out / pk) * 0.46).astype(np.float32), 0.03, 0.06)
    return np.column_stack([mono * 1.02, mono * 0.94]).astype(np.float32)


def synth_pterygoid_hook_bite_v8(pan: float = -0.35, seed: int = 99) -> np.ndarray:
    """Crisp wet recurved-tooth hook ratchet grip ('Left... right... left... right')."""
    rng = np.random.default_rng(seed)
    dur_s = 0.28
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR

    # Wet muscular jaw clamp + crisp enamel hook click
    sub = 0.42 * np.sin(2.0 * math.pi * (52.0 + 48.0 * np.exp(-t * 38.0)) * t) * np.exp(-t * 24.0)
    hook = (
        0.34 * np.sin(2.0 * math.pi * 620.0 * t) * np.exp(-t * 55.0)
        + 0.26 * np.sin(2.0 * math.pi * 1480.0 * t) * np.exp(-t * 78.0)
        + 0.20 * signal.sosfilt(
            signal.butter(2, [900.0 / (SR * 0.5), 3600.0 / (SR * 0.5)], btype="bandpass", output="sos"),
            rng.standard_normal(n),
        ) * np.exp(-t * 120.0)
    )
    mono = ((sub + hook) / (float(np.max(np.abs(sub + hook))) + 1e-9) * 0.68).astype(np.float32)
    lg = math.cos((pan + 1.0) * math.pi * 0.25)
    rg = math.sin((pan + 1.0) * math.pi * 0.25)
    return np.column_stack([mono * lg, mono * rg]).astype(np.float32)


def synth_everglades_swamp_bed_v8(dur_s: float, seed: int = 505) -> np.ndarray:
    """
    Warm, atmospheric Florida Everglades dusk slough world bed (ZERO >2.2kHz radio hiss!):
      - Warm wetland air & slow water swell (`42–260 Hz`)
      - Distant cypress water ripples (`260–740 Hz` gentle undulating liquid band)
      - Subtle distant night-amphibian / marsh woody tonal calls (`340–680 Hz` pure sine/FM droplets)
    """
    rng = np.random.default_rng(seed)
    n = int(dur_s * SR)
    t = np.arange(n, dtype=np.float64) / SR

    mod = 0.68 + 0.32 * np.sin(2.0 * math.pi * 0.11 * t) * np.cos(2.0 * math.pi * 0.05 * t)
    sos_low = signal.butter(3, [42.0 / (SR * 0.5), 250.0 / (SR * 0.5)], btype="bandpass", output="sos")
    sos_wat = signal.butter(3, [250.0 / (SR * 0.5), 720.0 / (SR * 0.5)], btype="bandpass", output="sos")

    nl = rng.standard_normal(n)
    nr = rng.standard_normal(n)
    bl = signal.sosfilt(sos_low, nl) * 0.26 * mod + signal.sosfilt(sos_wat, nl) * 0.075 * mod
    br = signal.sosfilt(sos_low, nr) * 0.26 * mod + signal.sosfilt(sos_wat, nr) * 0.075 * mod

    # Sparse warm marsh frog / water-drop tonal calls every ~2.2s
    n_calls = int(dur_s / 2.1)
    for k in range(n_calls):
        ct = 0.8 + k * 2.1 + float(rng.uniform(-0.35, 0.35))
        ic = int(ct * SR)
        rem = min(int(0.16 * SR), n - ic)
        if rem <= 32:
            continue
        tc = np.arange(rem, dtype=np.float64) / SR
        f0 = float(rng.choice([310.0, 392.0, 440.0, 523.25]))
        call = (
            np.sin(2.0 * math.pi * f0 * tc + 1.5 * np.sin(2.0 * math.pi * 28.0 * tc))
            * np.sin(np.pi * tc / (rem / SR))
            * 0.045
        )
        pan = float(rng.uniform(-0.7, 0.7))
        bl[ic : ic + rem] += call * (0.6 - 0.3 * pan)
        br[ic : ic + rem] += call * (0.6 + 0.3 * pan)

    stereo = np.column_stack([bl, br]).astype(np.float32)
    pk = float(np.max(np.abs(stereo))) + 1e-9
    return fade_io((stereo / pk) * 0.36, 0.25, 0.45)


def synth_4act_biomech_score_v8(dur_s: float, act_timings: list) -> np.ndarray:
    """
    4-Act D-minor / D-Dorian anatomical thriller & ecological documentary score:
      - Sustained warm cello harmonic drones (D2-A2-F3 -> Bb1-F2-D3 -> G1-D2-Bb2 -> A1-E2-C#3)
      - Rhythmic rosewood marimba + Karplus-Strong osteological curiosity pulses!
    """
    n = int(dur_s * SR)
    score = np.zeros((n, 2), dtype=np.float32)

    # Chord progression cycling smoothly every 8.0 seconds
    chords = [
        (73.42, 110.00, 174.61),   # Dm (D2, A2, F3)
        (58.27, 116.54, 174.61),   # Bbmaj (Bb1, Bb2, F3)
        (49.00,  98.00, 146.83),   # Gm (G1, G2, D3)
        (55.00, 110.00, 164.81),   # Asus/A5 (A1, A2, E3)
    ]
    bar_s = 8.0
    t_cur = 0.0
    idx = 0
    while t_cur < dur_s - 0.5:
        seg_d = min(bar_s + 0.6, dur_s - t_cur)
        c = chords[idx % len(chords)]
        pad_root = synth_bowed_warm_cello_pad(c[0], seg_d)
        pad_fifth = synth_bowed_warm_cello_pad(c[1], seg_d)
        place_clip(score, pad_root, t_cur, gain=0.22)
        place_clip(score, pad_fifth, t_cur, gain=0.14)

        # Gentle curiosity marimba & plucked string pulses on 0.5s grid
        scale_notes = [146.83, 174.61, 220.0, 261.63, 293.66, 349.23]
        steps = int(min(bar_s, dur_s - t_cur) / 1.0)
        for s in range(steps):
            nt = t_cur + s * 1.0
            freq = scale_notes[(idx * 3 + s) % len(scale_notes)]
            mar = synth_marimba_bar(freq, dur_s=0.45, pan=-0.25 if s % 2 == 0 else 0.25)
            place_clip(score, mar, nt, gain=0.14)
            if s % 2 == 1:
                plk = synth_karplus_strong_pluck(freq * 1.5, dur_s=0.65, pan=0.3 if s % 4 == 1 else -0.3)
                place_clip(score, plk, nt + 0.5, gain=0.12)

        t_cur += bar_s
        idx += 1

    pk = float(np.max(np.abs(score))) + 1e-9
    return fade_io((score / pk) * 0.48, 0.25, 0.85)


def main():
    # 1. Load, resample to 48kHz, tighten internal dead silences, and broadcast-level all 9 VO acts!
    polished_clips = []
    t_cursor = 0.35  # 350ms crisp atmospheric breath before Hook word 1!
    act_timings = []
    vacuum_window = None

    for idx, act in enumerate(SCRIPT_ACTS):
        wav_path = os.path.join(RAW_DIR, act["wav"])
        raw, sr = sf.read(wav_path, dtype="float32")
        if sr != SR:
            raw = signal.resample_poly(raw, SR, sr, axis=0).astype(np.float32)
        pol = normalize_and_polish_vo_clip(raw, target_voiced_rms_db=-18.0, max_gap_s=0.16, tighten=True)
        dur = len(pol) / SR

        # Insert a dramatic 0.42s Villeneuve -240 dBFS vacuum right before Act 6 ("But the measurement did not land on bone.")!
        if act["id"] == "A06":
            vac_start = t_cursor + 0.06
            vac_end = vac_start + 0.36
            vacuum_window = (round(vac_start, 3), round(vac_end, 3))
            t_cursor = vac_end + 0.04

        t0 = round(t_cursor, 3)
        t1 = round(t0 + dur, 3)
        act_timings.append({
            "id": act["id"],
            "t0": t0,
            "t1": t1,
            "dur": round(dur, 3),
            "f0": int(round(t0 * FPS)),
            "f1": int(round(t1 * FPS)),
            "en": act["en"],
            "roman_urdu": act["roman_urdu"],
        })
        polished_clips.append((t0, pol))
        # Natural dramatic breath gap between acts (0.44s)
        t_cursor = t1 + 0.44

    total_dur = math.ceil((t_cursor + 1.05) * FPS) / FPS
    total_frames = int(round(total_dur * FPS))
    n_samples = int(round(total_dur * SR))

    vo_bus = np.zeros((n_samples, 2), dtype=np.float32)
    for t0, clip in polished_clips:
        place_clip(vo_bus, clip, t0, gain=1.0)

    # 2. Synthesize Living Everglades World Bed + 4-Act Anatomical Curiosity/Dread Score!
    world_bed = synth_everglades_swamp_bed_v8(total_dur)
    score_bus = synth_4act_biomech_score_v8(total_dur, act_timings)

    # 3. Frame-Accurate Physical Foley & Sub-Impact Choreography!
    foley_bus = np.zeros((n_samples, 2), dtype=np.float32)
    impact_bus = np.zeros((n_samples, 2), dtype=np.float32)

    a_map = {a["id"]: a for a in act_timings}

    # Act 1: Cold-open jaw tension + audible snorkel inhalation on "Watch the hole it breathes through"
    place_clip(foley_bus, synth_collagen_skin_stretch_creak_v8(1.2, seed=11), a_map["A01"]["t0"] + 0.2, gain=0.75)
    place_clip(foley_bus, synth_glottis_snorkel_breath_v8(0.95, inhale=True, seed=12), a_map["A01"]["t1"] - 2.1, gain=0.92)
    place_clip(foley_bus, synth_glottis_snorkel_breath_v8(0.85, inhale=False, seed=13), a_map["A01"]["t1"] - 0.8, gain=0.82)

    # Act 2: Subtle snorkel pulse + low curiosity sub boom on "Hold that thought."
    place_clip(foley_bus, synth_glottis_snorkel_breath_v8(0.90, inhale=True, seed=21), a_map["A02"]["t0"] + 4.8, gain=0.78)
    place_clip(impact_bus, synth_crisp_chisel_or_hammer_strike_v8(dur_s=0.45, hardness=0.55, seed=22), a_map["A02"]["t1"] - 1.1, gain=0.45)

    # Act 3: Osteology X-ray whoosh + unfused chin ligament stretch + swinging quadrate bone clicks!
    place_clip(foley_bus, synth_strouhal_whoosh(0.55, pan_dir=1.0), a_map["A03"]["t0"] - 0.15, gain=0.55)
    place_clip(foley_bus, synth_collagen_skin_stretch_creak_v8(1.4, seed=31), a_map["A03"]["t0"] + 10.5, gain=0.82)
    for k, off in enumerate([16.2, 18.0, 21.5, 24.0]):
        if a_map["A03"]["t0"] + off < a_map["A03"]["t1"]:
            clk = synth_osteological_rib_click(freq_hz=580.0 + k * 90.0, pan=-0.4 + 0.25 * k)
            place_clip(foley_bus, clk, a_map["A03"]["t0"] + off, gain=0.85)

    # Act 4: Bruce Jayne 2022 caliper clicks & 4x-6x gape area expansion tone!
    place_clip(foley_bus, synth_strouhal_whoosh(0.48, pan_dir=-1.0), a_map["A04"]["t0"] - 0.12, gain=0.50)
    place_clip(foley_bus, synth_osteological_rib_click(freq_hz=920.0, pan=-0.3), a_map["A04"]["t0"] + 7.2, gain=0.72)
    place_clip(foley_bus, synth_collagen_skin_stretch_creak_v8(1.3, seed=41), a_map["A04"]["t0"] + 13.8, gain=0.80)

    # Act 5: "Left, right, left, right" pterygoid tooth-hook walk + Snorkel windpipe breathing + Pre-Twist Shepard Suction!
    a5_t0 = a_map["A05"]["t0"]
    for step_idx, step_off in enumerate([1.2, 2.6, 5.2, 6.0, 6.8, 7.6, 11.4]):
        pan = -0.55 if step_idx % 2 == 0 else 0.55
        place_clip(foley_bus, synth_pterygoid_hook_bite_v8(pan=pan, seed=50 + step_idx), a5_t0 + step_off, gain=0.88)

    # Snorkel breathing sequence during "pushed out past the meal like a snorkel... Cartilage rings..."
    for b_idx, b_off in enumerate([18.5, 20.4, 22.8, 25.2, 27.6]):
        if a5_t0 + b_off < a_map["A05"]["t1"] - 0.8:
            place_clip(
                foley_bus,
                synth_glottis_snorkel_breath_v8(0.88, inhale=(b_idx % 2 == 0), seed=60 + b_idx),
                a5_t0 + b_off,
                gain=0.92,
            )

    # Shepard suction riser right into the Villeneuve -240 dBFS vacuum before Act 6!
    riser = synth_shepard_suction_into_vacuum(dur_s=1.35)
    place_clip(impact_bus, riser, vacuum_window[0] - 1.36, gain=0.72)

    # Act 6: Post-vacuum sub impact + visceral 43% stretchy skin tension creaks!
    place_clip(impact_bus, synth_crisp_chisel_or_hammer_strike_v8(dur_s=0.5, hardness=0.45, seed=66), a_map["A06"]["t0"] + 0.02, gain=0.68)
    place_clip(foley_bus, synth_collagen_skin_stretch_creak_v8(1.6, seed=67), a_map["A06"]["t0"] + 3.8, gain=0.92)
    place_clip(foley_bus, synth_collagen_skin_stretch_creak_v8(1.2, seed=68), a_map["A06"]["t0"] + 11.2, gain=0.80)

    # Act 7: Cranial throat ceiling osteological lock clicks
    place_clip(foley_bus, synth_strouhal_whoosh(0.50, pan_dir=1.0), a_map["A07"]["t0"] - 0.12, gain=0.50)
    place_clip(foley_bus, synth_osteological_rib_click(freq_hz=480.0, pan=0.0), a_map["A07"]["t0"] + 5.2, gain=0.82)

    # Act 8: Florida Everglades heavy dread impact on "thirty five kilogram deer... ninety three percent"
    place_clip(foley_bus, synth_strouhal_whoosh(0.60, pan_dir=-1.0), a_map["A08"]["t0"] - 0.15, gain=0.58)
    place_clip(impact_bus, synth_crisp_chisel_or_hammer_strike_v8(dur_s=0.55, hardness=0.40, seed=81), a_map["A08"]["t0"] + 5.8, gain=0.72)
    place_clip(foley_bus, synth_collagen_skin_stretch_creak_v8(1.4, seed=82), a_map["A08"]["t0"] + 8.5, gain=0.85)

    # Act 9: Final payoff — jaw stretch + crystal-clear snorkel breath on "still taking air... You will see the tube now."
    place_clip(foley_bus, synth_collagen_skin_stretch_creak_v8(1.2, seed=91), a_map["A09"]["t0"] + 3.2, gain=0.82)
    place_clip(foley_bus, synth_glottis_snorkel_breath_v8(0.95, inhale=True, seed=92), a_map["A09"]["t0"] + 7.8, gain=0.95)
    place_clip(foley_bus, synth_glottis_snorkel_breath_v8(1.05, inhale=False, seed=93), a_map["A09"]["t1"] - 1.4, gain=0.95)
    place_clip(foley_bus, synth_glottis_snorkel_breath_v8(0.95, inhale=True, seed=94), a_map["A09"]["t1"] + 0.08, gain=0.85)

    out_wav = os.path.join(OUT_DIR, "master_mix_python_gape_v8.wav")
    stats = build_and_verify_chaos_eargasm_v8(
        vo_bus=vo_bus,
        score_bus=score_bus,
        world_bed_bus=world_bed,
        foley_bus=foley_bus,
        impact_bus=impact_bus,
        line_timings=act_timings,
        vacuum_window_s=vacuum_window,
        out_wav=out_wav,
        target_lufs=-14.2,
        target_tp=-1.5,
    )

    # Write SRT & VTT subtitles
    cues = [{"t0": a["t0"], "t1": a["t1"], "text": a["en"]} for a in act_timings]
    write_srt_vtt(
        cues,
        os.path.join(HERE, "captions_python_gape_v8.srt"),
        os.path.join(HERE, "captions_python_gape_v8.vtt"),
    )

    timeline_payload = {
        "fps": FPS,
        "total_duration_s": round(total_dur, 3),
        "total_frames": total_frames,
        "voice_id": "voice-03",
        "vacuum_window_s": list(vacuum_window),
        "audio_verification": stats,
        "acts": act_timings,
    }
    timeline_path = os.path.join(HERE, "timeline_v8.json")
    with open(timeline_path, "w", encoding="utf-8") as fh:
        json.dump(timeline_payload, fh, indent=2)

    print(f"[V8 AUDIO PRINTMASTER READY] {out_wav}")
    print(f"Total Duration: {total_dur:.2f}s ({total_frames} frames @ {FPS} fps)")
    print(json.dumps(stats, indent=2))


if __name__ == "__main__":
    main()
