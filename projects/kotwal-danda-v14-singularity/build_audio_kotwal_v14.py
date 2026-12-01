#!/usr/bin/env python3
"""
Gate 2 — KOTWAL / DANDA (V14.0 Singularity) audio master.

Script (verbatim, user-locked, not one word changed):
  "Ek andha insan tha jiski zindagi me uska ek hi sahara tha — uska danda,
   ek stick jo usko har jagah guide karta, support karta, uski madad karta.
   Phir ek din uski ankhon ka ilaj hone wala tha, aur woh ilaj kaamyab bhi
   raha. Lekin ankhen milne ke baad usne sab se pehle kya kiya — usne sab se
   pehle apne us dande ko kachre me phenk diya. Aur yeh baat dande ke liye
   nahi thi."

VO: `voice-07` (masculine Urdu narration), 8 discrete lines, zero time-stretch.
Master: 40.000s @ 30fps = 1200 frames, -14.2 LUFS, <= -1.0 dBTP.

40s, not the 52s I first planned. The narration measures 28.24s; anything
longer is padding, and padding is exactly the "glossy but empty" failure the
user rejected in V10. 40s = 28.24s of speech + 11.76s of silence placed only
where the silence does work.
"""
import json
import math
import os
import sys

sys.path.insert(0, "/tmp/py")
sys.path.insert(0, "/home/user/Top1/tools/monarch-v6-imax-sdk/python")

import numpy as np
import soundfile as sf

from audio_imax_dsp import (
    FPS,
    SR,
    apply_vacuum_window,
    find_ffmpeg,
    load_wav_48k_stereo,
    master_ebu_r128_linear,
    synth_imax_braam,
    synth_modal_impact,
    synth_vacuum_suction,
    write_srt_vtt,
)
from audio_eargasm_v7 import (
    compute_smooth_sidechain_duck_db,
    normalize_and_polish_vo_clip,
    synth_bowed_warm_cello_pad,
    synth_clean_sub_impact,
    synth_karplus_strong_pluck,
    synth_marimba_bar,
    synth_story_curiosity_score_v7,
    synth_sub_air_breeze,
)
from audio_singularity_v14 import (
    cinematic_sub_braam_horn,
    crisp_mechanical_ratchet_click,
    crystalline_shatter_burst,
    heartbeat_tempo_grid,
    hyper_speed_ramp_whoosh,
    metallic_blade_shing,
    neural_heartbeat_thump,
    reverse_suction_vacuum_drop,
    tactile_paper_dossier_snap,
)
from audio_spatial_v12 import (
    align_words_spectral_flux_v12,
    convolve_acoustic_space,
)
from word_aligner_v10 import compute_frame_audio_envelopes

TOTAL_S = 40.0
TOTAL_FRAMES = int(round(TOTAL_S * FPS))          # 1200
N = int(round(TOTAL_S * SR))

PROJECT = "/home/user/Top1/projects/kotwal-danda-v14-singularity"
VO_DIR = os.path.join(PROJECT, "vo")
OUT_DIR = "/tmp/kotwal_v14"
EXPORT = "/home/user/Top1/exports/kotwal-danda-v14-singularity"
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(EXPORT, exist_ok=True)

LINES = [
    ("VO_01", "Ek andha insan tha."),
    ("VO_02", "Jiski zindagi mein ek hi sahara tha. Uska danda."),
    ("VO_03", "Ek stick. Jo usko har jagah guide karti, support karti, uski madad karti."),
    ("VO_04", "Phir ek din uski aankhon ka ilaj hone wala tha."),
    ("VO_05", "Aur woh ilaj kaamyab bhi raha."),
    ("VO_06", "Lekin aankhen milne ke baad, usne sabse pehle kya kiya?"),
    ("VO_07", "Usne sabse pehle apne us dande ko kachre mein phenk diya."),
    ("VO_08", "Aur yeh baat dande ke liye nahi thi."),
]

# Hand-timed. Silence placed only where it earns its keep:
#   0.00-0.52  frame-zero hook: the cane already falling, no VO yet
#   after VO_03 -> held breath before the cure
#   after VO_07 -> 3.3s of nothing but the bin lid
#   after VO_08 -> the last line is allowed to sit in the room
STARTS = [0.52, 3.06, 7.12, 13.62, 17.32, 20.10, 24.52, 32.10]
VACUUM = (29.55, 30.15)


def as_stereo(x):
    if x is None:
        return None
    x = np.asarray(x, dtype=np.float32)
    if x.ndim == 1:
        x = np.stack([x, x], axis=1)
    return x


def fit(x, n):
    """Pad or truncate to exactly n samples."""
    x = as_stereo(x)
    if x is None:
        return None
    if len(x) >= n:
        return x[:n]
    return np.pad(x, ((0, n - len(x)), (0, 0)))


def main():
    ffmpeg = find_ffmpeg()
    print(f"[kotwal] ffmpeg={os.path.basename(ffmpeg)}  SR={SR}  frames={TOTAL_FRAMES}")

    # ------------------------------------------------------------------
    # 1. VO
    # ------------------------------------------------------------------
    clips, acts, mono_lines = [], [], {}
    for (vid, text), t0 in zip(LINES, STARTS):
        src = os.path.join(VO_DIR, f"{vid.lower()}.mp3")
        raw = os.path.join(OUT_DIR, f"{vid.lower()}_48k.wav")
        if not os.path.exists(raw):
            os.system(f'"{ffmpeg}" -hide_banner -loglevel error -y -i "{src}" '
                      f'-ar {SR} -ac 2 -c:a pcm_s24le "{raw}"')
        wav = normalize_and_polish_vo_clip(load_wav_48k_stereo(raw),
                                           target_voiced_rms_db=-18.0)
        dur = len(wav) / SR
        acts.append({"id": vid, "t0": round(t0, 3), "t1": round(t0 + dur, 3),
                     "dur": round(dur, 3), "en": text, "text": text})
        clips.append((t0, wav))
        mono_lines[vid] = np.mean(as_stereo(wav), axis=1)
        print(f"  {vid}  t={t0:6.2f}  dur={dur:5.2f}  {text[:46]}")

    speech_end = max(a["t1"] for a in acts)
    print(f"[kotwal] speech ends {speech_end:.2f}s / {TOTAL_S:.0f}s "
          f"({speech_end / TOTAL_S:.0%} voiced)")

    vo = np.zeros((N, 2), dtype=np.float32)
    for t0, wav in clips:
        i0 = int(t0 * SR)
        i1 = min(N, i0 + len(wav))
        vo[i0:i1] += wav[: i1 - i0]

    mask = np.zeros(N, dtype=np.float32)
    for a in acts:
        mask[int(a["t0"] * SR): min(N, int(a["t1"] * SR))] = 1.0
    k = int(0.22 * SR)
    mask = np.clip(np.convolve(mask, np.ones(k, dtype=np.float32) / k, mode="same") * 1.55,
                   0.0, 1.0)

    # ------------------------------------------------------------------
    # 2. Buses
    # ------------------------------------------------------------------
    music = np.zeros((N, 2), dtype=np.float32)
    sfx = np.zeros((N, 2), dtype=np.float32)

    def put(bus, clip, t, gain_db=0.0, pan=0.0):
        clip = as_stereo(clip)
        if clip is None or len(clip) == 0:
            return
        i0 = int(t * SR)
        if i0 >= N or i0 < 0:
            return
        i1 = min(N, i0 + len(clip))
        g = float(10.0 ** (gain_db / 20.0))
        seg = clip[: i1 - i0].copy()
        if pan:
            seg[:, 0] *= float(np.clip(1.0 - pan, 0.0, 2.0))
            seg[:, 1] *= float(np.clip(1.0 + pan, 0.0, 2.0))
        bus[i0:i1] += seg * g

    # --- 2a. Score: one harmonic idea that refuses to resolve -----------
    # A sustained D3 under everything. The cure is the moment it *could*
    # move to the major third and doesn't — a thinner F3 (minor third)
    # enters instead. What he gained did not make him happier.
    put(music, fit(synth_bowed_warm_cello_pad(146.83, TOTAL_S, 1.2), N), 0.0, -19.5, -0.12)
    put(music, synth_bowed_warm_cello_pad(174.61, TOTAL_S - 17.40, 1.5), 17.40, -24.5, 0.16)
    put(music, fit(synth_story_curiosity_score_v7(TOTAL_S), N), 0.60, -22.5)

    # --- 2b. The three "guided" domains in VO_03 ------------------------
    # har jagah / support / madad — the cane touching stone, cloth, mud.
    for i, (t, hz) in enumerate([(8.90, 392.00), (9.95, 349.23), (11.00, 293.66)]):
        put(music, synth_marimba_bar(hz, 0.75, pan=-0.30 + i * 0.30),
            t, -22.0 + i * 0.6)

    # --- 2c. The cane's tap rhythm. The only regular rhythm in the film,
    #         and it stops at 13.3s and never comes back.
    for i in range(6):
        put(sfx, synth_karplus_strong_pluck(1760.0 - i * 60.0, 0.22, pan=-0.34 + 0.11 * i),
            2.95 + i * 0.655, -25.0)

    # ------------------------------------------------------------------
    # 3. The five sounds the film is built out of
    # ------------------------------------------------------------------

    # 3a. 0.00 WTF#1 — the cane already falling. No fade-in from black.
    put(music, synth_imax_braam(2.4, 36.71), 0.00, -13.0)
    put(music, cinematic_sub_braam_horn(2.2, 41.2), 0.02, -15.0)
    put(sfx, hyper_speed_ramp_whoosh(0.62, -0.75, 0.75, 340.0, SR, 3), 0.00, -9.5)
    put(sfx, synth_sub_air_breeze(3.0, 9), 0.00, -27.0)
    # It lands at 0.38s, exactly where the frame-zero dive bottoms out.
    put(sfx, synth_modal_impact(0.90, ((1140.0, 32.0), (2490.0, 48.0), (3870.0, 65.0)), 52.0), 0.38, -8.0)
    put(sfx, synth_clean_sub_impact(0.85, 33.0), 0.38, -6.5)

    # 3b. 13.30 — the last tap. Then the film takes the sound away.
    put(sfx, synth_karplus_strong_pluck(1480.0, 0.28, pan=0.0), 13.30, -16.0)
    put(sfx, crisp_mechanical_ratchet_click(1, 0.055, 0.5, SR, 5), 13.34, -18.0)

    # 3c. 17.30 — the cure. A crystalline shing that is too bright.
    put(sfx, metallic_blade_shing(1.35, 1480.0), 17.30, -11.0)
    put(sfx, crystalline_shatter_burst(1.10, 18, SR, 13), 17.42, -16.5)
    put(sfx, neural_heartbeat_thump(54.0, 2), 17.20, -14.0)
    for bt in heartbeat_tempo_grid(6.0, 52.0, 58.0, 0.5):
        put(music, synth_marimba_bar(146.83, 0.5, pan=0.0), 17.6 + bt, -34.0)

    # 3d. 28.10 — the drop. The film's gravity well.
    put(sfx, reverse_suction_vacuum_drop(2.9, 0.28, 130.0, SR, 21), 28.10, -9.0)
    put(sfx, synth_vacuum_suction(1.9, 23), 28.55, -12.0)
    # 28.42 — the cane leaves his hand. One clean sound, no soundtrack under it.
    put(sfx, metallic_blade_shing(0.95, 1480.0), 28.42, -15.0, 0.24)
    put(sfx, hyper_speed_ramp_whoosh(0.50, 0.0, 0.9, 300.0, SR, 33), 28.44, -13.0, 0.30)
    # 28.97 — the lid. Metal on metal, and the room is empty.
    put(sfx, tactile_paper_dossier_snap(0.20, SR, 41), 28.97, -20.0)
    put(sfx, synth_modal_impact(1.45, ((820.0, 26.0), (1970.0, 40.0), (3310.0, 58.0)), 41.0), 28.98, -7.0)
    put(sfx, synth_clean_sub_impact(1.50, 28.0), 28.99, -5.5)

    # 3e. The verdict — one low strike at 36.95, dying under VO_08.
    put(music, synth_imax_braam(4.6, 36.71), 36.95, -16.0)

    # ------------------------------------------------------------------
    # 4. Space
    # ------------------------------------------------------------------
    music = as_stereo(convolve_acoustic_space(music, "courtyard_dusk", 0.34, SR))
    sfx = as_stereo(convolve_acoustic_space(sfx, "courtyard_dusk", 0.20, SR))
    vo_wet = as_stereo(convolve_acoustic_space(vo, "lonely_room_clock", 0.10, SR))
    # The post-cure world gets the drier, smaller room: he can see now, and
    # the space around him got smaller, not bigger.
    vo_post = as_stereo(convolve_acoustic_space(vo, "lonely_room_clock", 0.06, SR))
    i_cure = int(17.30 * SR)
    vo_wet[i_cure:] = vo_post[i_cure:]

    # ------------------------------------------------------------------
    # 5. Duck + vacuum + master
    # ------------------------------------------------------------------
    d = compute_smooth_sidechain_duck_db(vo, max_duck_db=-4.6, release_s=0.42)
    dg = (10.0 ** (d / 20.0)).astype(np.float32)[:, None]
    music *= dg
    sfx *= dg * 0.86 + 0.14

    for nm, b in (("music", music), ("sfx", sfx), ("vo", vo_wet)):
        print(f"    {nm:6s} {b.shape} {b.shape[0]/SR:.2f}s")
    mix = fit(vo_wet, N) + fit(music, N) + fit(sfx, N)
    apply_vacuum_window(mix, VACUUM[0], VACUUM[1], taper_s=0.010)  # in-place, returns None

    pre = os.path.join(OUT_DIR, "mix_pre.wav")
    sf.write(pre, mix, SR, subtype="PCM_24")

    # ------------------------------------------------------------------
    # 6. Deliver
    # ------------------------------------------------------------------
    master = os.path.join(EXPORT, "Kotwal-Danda-V14-master.wav")
    stats = master_ebu_r128_linear(mix, master, target_i=-14.2, target_tp=-1.0)
    print(f"[kotwal] master {stats}")

    os.system(f'"{ffmpeg}" -hide_banner -loglevel error -y -i "{master}" '
              f'-c:a aac -b:a 320k -ar 48000 "{os.path.join(OUT_DIR, "master.m4a")}"')

    # ------------------------------------------------------------------
    # 7. Frame envelopes + word tokens
    # ------------------------------------------------------------------
    env = compute_frame_audio_envelopes(load_wav_48k_stereo(master), TOTAL_FRAMES, FPS, SR)

    tokens = []
    for (vid, text), a in zip(LINES, acts):
        toks = align_words_spectral_flux_v12(mono_lines[vid], text.split(), a["t0"], SR, vid)
        tokens.extend(toks)
    print(f"[kotwal] aligned {len(tokens)} word tokens")

    lock = {
        "film": "kotwal-danda-v14-singularity",
        "version": "V14.0",
        "total_frames": TOTAL_FRAMES,
        "fps": FPS,
        "duration_s": TOTAL_S,
        "voice": "voice-07",
        "time_stretch_applied": False,
        "script_locked": " ".join(t for _, t in LINES),
        "starts": STARTS,
        "shots": [],
        "acts": acts,
        "vacuum": {"t0": VACUUM[0], "t1": VACUUM[1], "floor_dbfs": -180.0},
        "word_tokens": tokens,
        "frame_audio_env": [[round(float(a), 5), round(float(b), 5)] for a, b in env],
        "loudness": stats,
    }
    with open(os.path.join(PROJECT, "voice-lock-kotwal-v14.json"), "w") as f:
        json.dump(lock, f, indent=1)

    write_srt_vtt(acts, os.path.join(EXPORT, "Kotwal-Danda-V14.srt"),
                  os.path.join(EXPORT, "Kotwal-Danda-V14.vtt"))
    print("[kotwal] DONE")


if __name__ == "__main__":
    main()
