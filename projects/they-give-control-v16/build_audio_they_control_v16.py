#!/usr/bin/env python3
"""
V16 AUTONOMOUS ULTRA CHAOS — "They Give CONTROL" Audio Master
Hollywood tabahai: KU100 HRTF + 3-layer braam + vacuum -140dBFS + binaural foley

Script (9 lines, 1.000x natural):
  L01 Be humble. Don't show off.
  L02 Meanwhile... posting every meal/outfit/moment
  L03 Money isn't everything.
  L04 Won't look at you if broke
  L05 Just be happy with what you have
  L06 Competing for things can't afford
  L07 Remember man people don't give advice
  L08 They give CONTROL
  L09 Listen to what they DO not what they SAY
"""
import json, math, os, sys
sys.path.insert(0, "/tmp/py")
sys.path.insert(0, "/home/user/Top1/tools/monarch-v6-imax-sdk/python")

import numpy as np
from scipy import signal
import soundfile as sf

from audio_imax_dsp import SR, FPS, apply_vacuum_window, fade_io, load_wav_48k_stereo, place_clip, write_srt_vtt
from audio_eargasm_v7 import (
    build_and_verify_eargasm_master,
    normalize_and_polish_vo_clip,
    synth_bowed_warm_cello_pad,
    synth_clean_sub_impact,
    synth_karplus_strong_pluck,
    synth_marimba_bar,
    synth_shepard_suction_into_vacuum,
    synth_sub_air_breeze,
)
from word_aligner_v10 import apply_burial_lowpass_sweep, compute_frame_audio_envelopes
from audio_spatial_v12 import binaural_place_3d_clip, convolve_acoustic_space, align_words_spectral_flux_v12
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

RAW_DIR = "/tmp/they-give-control-v16/raw_vo"
OUT_DIR = "/tmp/they-give-control-v16"
PROJECT_DIR = "/home/user/Top1/projects/they-give-control-v16"
EXPORT_DIR = "/home/user/Top1/exports/they-give-control-v16"
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(EXPORT_DIR, exist_ok=True)

def trim_and_tighten_clip(wav: np.ndarray, max_internal_pause_s: float = 0.13, thresh: float = 0.0020) -> np.ndarray:
    mono_sq = np.mean(wav ** 2, axis=1)
    win = int(0.012 * SR)
    rms = np.sqrt(np.convolve(mono_sq, np.ones(win, dtype=np.float32) / win, mode="same"))
    voiced = np.flatnonzero(rms > thresh)
    if len(voiced)==0:
        return wav
    s0 = max(0, int(voiced[0]) - int(0.022*SR))
    s1 = min(len(wav), int(voiced[-1]) + int(0.036*SR))
    seg = wav[s0:s1]
    seg_rms = rms[s0:s1]
    is_sil = seg_rms <= thresh
    max_sil_samples = int(round(max_internal_pause_s * SR))
    fade_n = int(0.008*SR)
    chunks=[]
    i=0; n=len(seg)
    while i<n:
        if not is_sil[i]:
            j=i+1
            while j<n and not is_sil[j]: j+=1
            chunks.append(seg[i:j]); i=j
        else:
            j=i+1
            while j<n and is_sil[j]: j+=1
            sil_len=j-i
            if sil_len <= max_sil_samples:
                chunks.append(seg[i:j])
            else:
                keep=seg[i:i+max_sil_samples].copy()
                if len(keep)>2*fade_n:
                    keep[:fade_n]*=np.linspace(1.0,0.25,fade_n)[:,None]
                    keep[-fade_n:]*=np.linspace(0.25,1.0,fade_n)[:,None]
                chunks.append(keep)
            i=j
    return np.concatenate(chunks, axis=0).astype(np.float32)

# ---- synth helpers ----
def synth_phone_shutter_burst(n_clicks=5, spacing_s=0.07):
    """iPhone camera shutter burst — crisp click train (binaural later)"""
    out = np.zeros(int(0.9*SR), dtype=np.float32)
    for k in range(n_clicks):
        t0 = int(k*spacing_s*SR)
        tick = np.zeros(int(0.055*SR), dtype=np.float64)
        n=len(tick)
        t=np.arange(n)/SR
        tick = 0.65*np.sin(2*math.pi*2400*t)*np.exp(-t*180) + 0.35*np.sin(2*math.pi*4200*t)*np.exp(-t*280)
        tick *= np.exp(-t*120)
        tl=len(tick)
        if t0+tl < len(out):
            out[t0:t0+tl] += fade_io(tick.astype(np.float32), 0.0008, 0.012)*0.85
    return fade_io(out, 0.001, 0.02)

def synth_cash_register_ding():
    n=int(0.45*SR); t=np.arange(n)/SR
    sig = 0.55*np.sin(2*math.pi*880*t)*np.exp(-t*12) + 0.35*np.sin(2*math.pi*1320*t)*np.exp(-t*14) + 0.18*np.sin(2*math.pi*1760*t)*np.exp(-t*18)
    # coin clink
    for k in range(3):
        onset=int((0.08+k*0.045)*SR)
        cl=np.sin(2*math.pi*(5200+k*1200)*np.arange(int(0.04*SR))/SR)*np.exp(-np.arange(int(0.04*SR))/SR*90)*0.22
        if onset+len(cl) < len(sig):
            sig[onset:onset+len(cl)] += cl
    return fade_io(sig.astype(np.float32),0.002,0.04)

def synth_door_slam_isolation():
    n=int(0.6*SR); t=np.arange(n)/SR
    # slam low thud + latch click
    sig = 0.75*np.sin(2*math.pi*(65*np.exp(-t*10)+28)*t)*np.exp(-t*7.5)
    sig[int(0.02*SR):int(0.055*SR)] += 0.4*np.sin(2*math.pi*3100*np.arange(int(0.035*SR))/SR)*np.exp(-np.arange(int(0.035*SR))/SR*220)
    # room emptiness tail
    return fade_io(sig.astype(np.float32),0.003,0.08)

def synth_competition_race_whoosh(dur_s=0.45):
    n=int(dur_s*SR); t=np.arange(n)/SR
    # frantic scroll/race Doppler
    f0=450; f1=1800
    f = f0 + (f1-f0)*(t/dur_s)**0.6
    ph=2*math.pi*np.cumsum(f)/SR
    sig=0.5*np.sin(ph)*np.exp(-((t/dur_s-0.5)**2)/0.18) + 0.25*np.sin(2*ph)*np.exp(-t*14)
    # add click train for competing bids
    for k in range(6):
        tk=int((0.06+k*0.065)*SR)
        ck= np.sin(2*math.pi*1800*np.arange(int(0.015*SR))/SR)*np.exp(-np.arange(int(0.015*SR))/SR*180)*0.18
        if tk+len(ck) < len(sig):
            sig[tk:tk+len(ck)] += ck
    return fade_io(sig.astype(np.float32),0.004,0.025)

def synth_control_iron_slam():
    n=int(1.1*SR); t=np.arange(n)/SR
    # heavy cage slam + sub drop + metallic ring
    sub = 0.8*np.sin(2*math.pi*(42*np.exp(-t*6)+18)*t)*np.exp(-t*5.2)
    ring = 0.32*np.sin(2*math.pi*420*t)*np.exp(-t*9) + 0.22*np.sin(2*math.pi*890*t)*np.exp(-t*13) + 0.15*np.sin(2*math.pi*1650*t)*np.exp(-t*18)
    sig = sub + ring
    # chain rattle
    rng=np.random.default_rng(77)
    for k in range(8):
        onset=int(rng.uniform(0.04,0.38)*SR)
        leng=int(0.045*SR)
        tt=np.arange(leng)/SR
        rattle=0.18*np.sin(2*math.pi*(2400+rng.uniform(-300,300))*tt)*np.exp(-tt*140)
        if onset+leng < len(sig):
            sig[onset:onset+leng]+=rattle
    return fade_io(np.tanh(sig*1.2).astype(np.float32),0.003,0.12)

def synth_clean_final_chime():
    n=int(1.6*SR); t=np.arange(n)/SR
    # clean wisdom chime — 440 + 880 + 1320 bell
    sig = 0.45*np.sin(2*math.pi*440*t)*np.exp(-t*1.8) + 0.28*np.sin(2*math.pi*880*t)*np.exp(-t*2.4) + 0.16*np.sin(2*math.pi*1320*t)*np.exp(-t*3.2) + 0.10*np.sin(2*math.pi*1760*t)*np.exp(-t*3.8)
    # subtle pad under
    sig += 0.12*np.sin(2*math.pi*110*t)*np.exp(-t*1.1)
    return fade_io(sig.astype(np.float32),0.008,0.35)

def main():
    line_specs = [
        {"id":"L01","file":"vo_01.wav","gap_after_s":0.28,"roman":["THEY'LL","TELL","YOU:","BE","HUMBLE.","DON'T","SHOW","OFF."]},
        {"id":"L02","file":"vo_02.wav","gap_after_s":0.30,"roman":["MEANWHILE...","THEY'RE","POSTING","EVERY","MEAL,","EVERY","OUTFIT,","EVERY","MOMENT."]},
        {"id":"L03","file":"vo_03.wav","gap_after_s":0.28,"roman":["THEY'LL","TELL","YOU:","MONEY","ISN'T","EVERYTHING."]},
        {"id":"L04","file":"vo_04.wav","gap_after_s":0.34,"roman":["MEANWHILE...","THEY","WON'T","EVEN","LOOK","AT","YOU","IF","YOU'RE","BROKE."]},
        {"id":"L05","file":"vo_05.wav","gap_after_s":0.28,"roman":["THEY'LL","TELL","YOU:","JUST","BE","HAPPY","WITH","WHAT","YOU","HAVE."]},
        {"id":"L06","file":"vo_06.wav","gap_after_s":0.38,"roman":["MEANWHILE...","THEY'RE","COMPETING","FOR","THINGS","THEY","CAN'T","AFFORD."]},
        {"id":"L07","file":"vo_07.wav","gap_after_s":0.42,"roman":["REMEMBER","MAN...","PEOPLE","DON'T","GIVE","ADVICE."]}, # VAC1 before CONTROL
        {"id":"L08","file":"vo_08.wav","gap_after_s":0.45,"roman":["THEY","GIVE","CONTROL."]},
        {"id":"L09","file":"vo_09.wav","gap_after_s":1.95,"roman":["LISTEN","TO","WHAT","THEY","DO...","NOT","WHAT","THEY","SAY."]},
    ]

    polished=[]
    cursor_s=0.22
    line_timings=[]
    word_tokens=[]
    words_by_line={}
    for spec in line_specs:
        wav_path=os.path.join(RAW_DIR, spec["file"])
        raw_st=load_wav_48k_stereo(wav_path)  # upsamples 24k->48k stereo
        tight=trim_and_tighten_clip(raw_st, max_internal_pause_s=0.12)
        pol=normalize_and_polish_vo_clip(tight, target_voiced_rms_db=-18.0, tighten=False)
        dur_s=len(pol)/float(SR)
        t0=round(cursor_s,4); t1=round(cursor_s+dur_s,4)
        mono=0.5*(pol[:,0]+pol[:,1])
        aligned=align_words_spectral_flux_v12(mono, spec["roman"], t0, sr=SR, line_id=spec["id"])
        words_by_line[spec["id"]]=aligned
        word_tokens.extend(aligned)
        line_timings.append({"id":spec["id"],"t0":round(t0,3),"t1":round(t1,3),"dur":round(dur_s,3),"text":" ".join(spec["roman"])})
        polished.append((t0,pol))
        cursor_s=t1+spec["gap_after_s"]

    TOTAL_FRAMES = max(840, int(math.ceil(cursor_s*FPS/30.0)*30)) # lock to 30fps grid, min 28s
    DURATION_S = round(TOTAL_FRAMES/float(FPS),3)
    total_samples=int(round(DURATION_S*SR))
    L={x["id"]:x for x in line_timings}
    print(f"[TIMINGS] total {DURATION_S}s {TOTAL_FRAMES}f")
    for lt in line_timings:
        print(f' {lt["id"]} {lt["t0"]:.3f}-{lt["t1"]:.3f} {lt["text"]}')

    # Vacuums: main reveal vacuum before CONTROL
    VAC1_T0 = round(L["L07"]["t1"]+0.02,3)
    VAC1_T1 = round(L["L08"]["t0"]-0.015,3)
    # second sacred vacuum before final wisdom (optional smaller)
    VAC2_T0 = round(L["L08"]["t1"]+0.02,3)
    VAC2_T1 = round(L["L09"]["t0"]-0.015,3)

    print(f"[VACUUMS] VAC1 {VAC1_T0}-{VAC1_T1} ({round((VAC1_T1-VAC1_T0)*1000)}ms) before CONTROL")
    print(f"         VAC2 {VAC2_T0}-{VAC2_T1} ({round((VAC2_T1-VAC2_T0)*1000)}ms) before LISTEN DO")

    # Assemble buses
    vo_bus=np.zeros((total_samples,2),dtype=np.float32)
    score_bus=np.zeros((total_samples,2),dtype=np.float32)
    foley_bus=np.zeros((total_samples,2),dtype=np.float32)
    impact_bus=np.zeros((total_samples,2),dtype=np.float32)
    for t0, clip in polished:
        place_clip(vo_bus, clip, t0, gain=1.0)

    sub_air_bus = synth_sub_air_breeze(DURATION_S, seed=1201)*0.52

    # === SCORE ARC (D minor tension -> release) ===
    # Act I hypocrisy (L01-L03): muted cello + ticking hypocrisy
    place_clip(score_bus, synth_bowed_warm_cello_pad(73.42, dur_s=L["L03"]["t1"]-0.0), 0.0, gain=0.30) # D2
    # add subtle Shepard suction building to first vacuum
    # Act II broke/reveal (L04-L06): darker cello 65.41 (C2) + rising heartbeat
    act2_t0 = L["L04"]["t0"]
    act2_dur = max(1.5, VAC1_T0 - act2_t0)
    place_clip(score_bus, synth_bowed_warm_cello_pad(65.41, dur_s=act2_dur), act2_t0, gain=0.32)
    hb_grid = heartbeat_tempo_grid(act2_dur, bpm_start=64.0, bpm_peak=108.0, peak_at_ratio=0.88)
    hb_single = neural_heartbeat_thump(bpm=78.0, beats=1, f_lub_hz=52.0, sr=SR)
    for bt in hb_grid:
        t_abs = act2_t0 + bt
        if t_abs < VAC1_T0 - 0.30:
            binaural_place_3d_clip(impact_bus, hb_single, t_abs, pos_xyz=(0.0, -0.15, -0.9), gain=0.28, sr=SR)

    # suction into VAC1
    place_clip(impact_bus, reverse_suction_vacuum_drop(riser_s=0.72, silence_hold_s=max(0.06, VAC1_T1-VAC1_T0), f_base_hz=118.0, sr=SR), max(0.1, VAC1_T0-0.72), gain=0.50)

    # Act III CONTROL (L08): massive slam + braam
    control_t = round(L["L08"]["t0"]+0.03,3)
    place_clip(impact_bus, synth_clean_sub_impact(dur_s=1.35, root_hz=34.0), control_t, gain=0.58)
    place_clip(impact_bus, cinematic_sub_braam_horn(duration_s=1.9, f0_hz=48.0), control_t, gain=0.48)
    # iron slam with 3D position
    binaural_place_3d_clip(foley_bus, synth_control_iron_slam(), control_t+0.02, pos_xyz=(0.15, 0.35, -1.2), gain=0.38, sr=SR)
    # crystalline shatter for "CONTROL" word
    binaural_place_3d_clip(foley_bus, crystalline_shatter_burst(duration_s=0.65, n_shards=18, sr=SR), control_t+0.04, pos_xyz=(-0.25,0.3,-1.1), gain=0.30, sr=SR)

    # Act IV Wisdom (L09): warm resolution pad + chime
    dawn_dur = max(1.2, DURATION_S - L["L09"]["t0"])
    dawn_pad = synth_bowed_warm_cello_pad(73.42, dur_s=dawn_dur) + 0.55*synth_bowed_warm_cello_pad(146.83, dur_s=dawn_dur)
    dawn_pad = convolve_acoustic_space(dawn_pad, preset="fajr_graveyard_mist", wet=0.32, sr=SR)
    place_clip(score_bus, dawn_pad, L["L09"]["t0"], gain=0.33)
    place_clip(foley_bus, synth_marimba_bar(293.66, dur_s=1.0, pan=0.0), L["L09"]["t0"], gain=0.16)
    place_clip(foley_bus, synth_clean_final_chime(), L["L09"]["t0"]+0.55, gain=0.42)

    # === FOLEY BUS — Hypocrisy vs Reality design ===
    # L02 posting: shutter burst orbit + scroll whoosh
    l02_t0 = L["L02"]["t0"]
    # 5 shutter bursts panned orbit around head (mono)
    for si in range(5):
        ang = si*0.55
        pos=(1.2*math.sin(ang), 0.15+0.06*math.sin(si), -1.3*math.cos(ang))
        mono_shutter = synth_phone_shutter_burst(n_clicks=1, spacing_s=0.04)[:int(0.08*SR)]
        binaural_place_3d_clip(foley_bus, mono_shutter, l02_t0+0.12+si*0.18, pos_xyz=pos, gain=0.26, sr=SR)
    place_clip(foley_bus, hyper_speed_ramp_whoosh(duration_s=0.32, pan_start=-0.7, pan_end=0.7, sr=SR), l02_t0+0.55, gain=0.22)
    # notification pings during L02 (stereo direct)
    for pi, ping_t in enumerate([l02_t0+0.35, l02_t0+0.85, l02_t0+1.35]):
        place_clip(foley_bus, synth_karplus_strong_pluck(880+pi*120, dur_s=0.35, pan=(-0.3+pi*0.3), seed=400+pi), ping_t, gain=0.18)

    # L03 money: cash register behind, muffled
    binaural_place_3d_clip(foley_bus, synth_cash_register_ding(), L["L03"]["t0"]+0.18, pos_xyz=(0.6,-0.1,-1.0), gain=0.24, sr=SR)
    # low money drone under L03
    place_clip(score_bus, synth_bowed_warm_cello_pad(58.27, dur_s=L["L04"]["t0"]-L["L03"]["t0"]), L["L03"]["t0"], gain=0.18)

    # L04 broke: door slam + empty room reverb + crowd cut
    binaural_place_3d_clip(foley_bus, synth_door_slam_isolation(), L["L04"]["t0"]+0.22, pos_xyz=(-0.55,0.0,-1.4), gain=0.32, sr=SR)
    # crowd murmur then cut — we simulate with low filtered noise burst before slam, then silence
    # whoosh leading into isolation
    place_clip(foley_bus, hyper_speed_ramp_whoosh(duration_s=0.28, pan_start=0.6, pan_end=-0.6, sr=SR, seed=881), L["L04"]["t0"]-0.05, gain=0.20)

    # L05 happy: fake halo chime (plucky) — stereo pluck to mix bus directly
    place_clip(foley_bus, synth_karplus_strong_pluck(659.25, dur_s=0.85, pan=0.0, seed=91), L["L05"]["t0"]+0.16, gain=0.22)

    # L06 competing: race whoosh + frantic clicks
    comp_t = L["L06"]["t0"]
    binaural_place_3d_clip(foley_bus, synth_competition_race_whoosh(dur_s=0.65), comp_t+0.18, pos_xyz=(0.0, -0.2, -1.0), gain=0.30, sr=SR)
    for ci in range(4):
        place_clip(foley_bus, crisp_mechanical_ratchet_click(n_clicks=2, spacing_s=0.05, metallic=0.55, sr=SR), comp_t+0.45+ci*0.22, gain=0.16)

    # L07 Remember: heartbeat already, plus paper snap for emphasis
    w_l07 = words_by_line["L07"]
    if len(w_l07)>=4:
        binaural_place_3d_clip(foley_bus, tactile_paper_dossier_snap(duration_s=0.18, sr=SR), w_l07[3]["t0"]+0.06, pos_xyz=(0.25,-0.1,-1.0), gain=0.24, sr=SR)

    # L08 CONTROL already has slam, add dossier snap on CONTROL word
    w_l08 = words_by_line["L08"]
    if len(w_l08)>=2:
        binaural_place_3d_clip(foley_bus, tactile_paper_dossier_snap(duration_s=0.20, sr=SR, seed=1499), w_l08[2]["t0"]+0.04, pos_xyz=(-0.3,-0.2,-1.0), gain=0.27, sr=SR)

    # L09 Listen DO/SAY: clean pen clicks on DO and SAY (stereo direct)
    w_l09 = words_by_line["L09"]
    if len(w_l09) >= 9:
        place_clip(foley_bus, synth_karplus_strong_pluck(440, dur_s=0.5, pan=-0.2, seed=701), w_l09[4]["t0"]+0.06, gain=0.20)
        place_clip(foley_bus, synth_karplus_strong_pluck(523.25, dur_s=0.7, pan=0.25, seed=702), w_l09[8]["t0"]+0.05, gain=0.22)

    # === 3D Binaural ornamentation: subtle phone orbit ticks in first half ===
    t_tick = 1.2
    tick_idx=0
    while t_tick < L["L03"]["t0"]+0.2:
        ang=tick_idx*0.42
        pos=(1.1*math.sin(ang), 0.12, -1.4*math.cos(ang))
        # tiny notification tick
        mono_tick = np.sin(2*math.pi*3200*np.arange(int(0.012*SR))/SR)*np.exp(-np.arange(int(0.012*SR))/SR*320)*0.18
        binaural_place_3d_clip(foley_bus, fade_io(mono_tick.astype(np.float32),0.0005,0.004), t_tick, pos_xyz=pos, gain=0.14, sr=SR)
        t_tick+=0.42; tick_idx+=1

    # convolve foley with modern loft / street verb
    foley_bus = convolve_acoustic_space(foley_bus, preset="courtyard_dusk", wet=0.18, sr=SR)

    # silk low-pass + burial sweeps before vacuums
    sos_silk = signal.butter(4, 1750.0/(SR*0.5), btype="low", output="sos")
    score_bus = signal.sosfilt(sos_silk, np.tanh(score_bus/0.38)*0.38, axis=0).astype(np.float32)
    foley_bus = signal.sosfilt(sos_silk, np.tanh(foley_bus/0.36)*0.36, axis=0).astype(np.float32)
    apply_burial_lowpass_sweep(score_bus, VAC1_T0-1.05, VAC1_T0-0.02, sr=SR, f_hi=1900.0, f_lo=210.0)
    apply_burial_lowpass_sweep(foley_bus, VAC1_T0-1.05, VAC1_T0-0.02, sr=SR, f_hi=1900.0, f_lo=210.0)
    apply_burial_lowpass_sweep(score_bus, VAC2_T0-0.85, VAC2_T0-0.02, sr=SR, f_hi=1900.0, f_lo=220.0)
    apply_burial_lowpass_sweep(foley_bus, VAC2_T0-0.85, VAC2_T0-0.02, sr=SR, f_hi=1900.0, f_lo=220.0)

    # vacuum on non-VO buses
    for bus in (score_bus, foley_bus, impact_bus, sub_air_bus):
        apply_vacuum_window(bus, VAC1_T0, VAC1_T1)
        apply_vacuum_window(bus, VAC2_T0, VAC2_T1)
    # also VO vacuum for true silence before CONTROL
    apply_vacuum_window(vo_bus, VAC1_T0, VAC1_T1)

    impact_bus = signal.sosfilt(sos_silk, np.tanh((impact_bus*0.52)/0.28)*0.28, axis=0).astype(np.float32)
    sub_air_bus = signal.sosfilt(sos_silk, sub_air_bus*0.14, axis=0).astype(np.float32)

    master_wav = f"{OUT_DIR}/master_mix_they_control_v16.wav"
    qa = build_and_verify_eargasm_master(
        vo_bus=vo_bus,
        score_bus=score_bus,
        foley_bus=foley_bus,
        impact_bus=impact_bus,
        sub_air_bus=sub_air_bus,
        line_timings=line_timings,
        vacuum_window_s=(VAC1_T0, VAC1_T1),
        out_wav=master_wav,
        target_lufs=-14.15,
        target_tp=-1.35,
    )

    # enforce VAC2 + fade seams
    m_st,_ = sf.read(master_wav, dtype="float32")
    apply_vacuum_window(m_st, VAC2_T0, VAC2_T1)
    fade_n0=int(0.035*SR); fade_n1=int(0.065*SR)
    m_st[:fade_n0]*=np.linspace(0.0,1.0,fade_n0,dtype=np.float32)[:,None]
    m_st[-fade_n1:]*=np.linspace(1.0,0.0,fade_n1,dtype=np.float32)[:,None]
    sf.write(master_wav, m_st, SR, subtype="PCM_24")

    # exports
    import shutil
    sf.write(f"{EXPORT_DIR}/they_control_master_28s.wav", m_st, SR, subtype="PCM_24")
    # quick mp3 via ffmpeg not available, keep wav

    frame_audio_env = compute_frame_audio_envelopes(m_st, TOTAL_FRAMES, fps=FPS, sr=SR)
    frame_audio_env[0]=[0.0,0.0]; frame_audio_env[-1]=[0.0,0.0]

    def s_to_f(sec): return max(0,min(TOTAL_FRAMES,int(round(sec*FPS))))
    shots=[]
    cuts=[0]
    # cuts locked to lines: S01 L01 hook, S02 L02, S03 L03, S04 L04, S05 L05, S06 L06, S07 L07, S08 L08 CONTROL, S09 L09 wisdom
    # plus micro cuts inside L02 for posting montage
    l02_mid = (L["L02"]["t0"]+L["L02"]["t1"])/2
    raw_cuts = [
        s_to_f(L["L02"]["t0"]-0.06),
        s_to_f(l02_mid),
        s_to_f(L["L03"]["t0"]-0.08),
        s_to_f(L["L04"]["t0"]-0.08),
        s_to_f(L["L05"]["t0"]-0.08),
        s_to_f(L["L06"]["t0"]-0.08),
        s_to_f(L["L07"]["t0"]-0.08),
        s_to_f(L["L08"]["t0"]-0.04),
        s_to_f(L["L09"]["t0"]-0.06),
        TOTAL_FRAMES,
    ]
    # deduplicate and sort with 0
    cuts = sorted(set([0]+raw_cuts))
    shot_ids = ["S01_HUMBLE_HOOK","S02_POST_MEAL","S03_POST_OUTFIT","S04_MONEY_LIE","S05_BROKE_TRUTH","S06_HAPPY_LIE","S07_COMPETE_TRUTH","S08_ADVICE_LIE","S09_CONTROL_REVEAL","S10_LISTEN_DO"][:len(cuts)-1]
    # adjust if mismatch
    while len(shot_ids) < len(cuts)-1:
        shot_ids.append(f"S{len(shot_ids)+1:02d}_EXTRA")
    while len(shot_ids) > len(cuts)-1:
        shot_ids.pop()
    shots=[]
    for idx,sid in enumerate(shot_ids):
        a=cuts[idx]; b=cuts[idx+1]
        shots.append({"id":sid,"f0":a,"f1":b,"t0":round(a/FPS,3),"t1":round(b/FPS,3)})
    # SRT
    srt_entries=[{"t0":lt["t0"],"t1":lt["t1"],"text":lt["text"]} for lt in line_timings]
    write_srt_vtt(srt_entries, f"{EXPORT_DIR}/they_control.srt", f"{EXPORT_DIR}/they_control.vtt")

    protected_climax=[[round(shots[-2]["t0"],3), round(DURATION_S,3)]]

    lock_data={
        "project":"they-give-control-v16",
        "edition":"V16.0-Autonomous-Ultra-Chaos-Tabahai-NegX",
        "physics_engine":"cannon-es-240Hz-voronoi",
        "archetype_id":"W24_DUAL_STRAND_OPPENHEIMER_CONTRAST",
        "hud_philosophy":"H0_PURE_CINEMA",
        "voice_id":"voice-01",
        "language":"en",
        "time_stretch_applied": False,
        "fps": FPS,
        "duration_s": DURATION_S,
        "total_frames": TOTAL_FRAMES,
        "vacuum_window_s":[VAC1_T0,VAC1_T1],
        "vacuum_qa_window":[round(VAC1_T0+0.025,3), round(VAC1_T1-0.025,3)],
        "second_vacuum_window_s":[VAC2_T0,VAC2_T1],
        "control_t":control_t,
        "control_f":s_to_f(control_t),
        "protected_climax_windows_s":protected_climax,
        "audio_qa": qa,
        "lines": line_timings,
        "shots": shots,
        "word_tokens": word_tokens,
        "words_by_line": words_by_line,
        "frame_audio_env": frame_audio_env,
    }
    lock_path=f"{PROJECT_DIR}/voice-lock-they-control-v16.json"
    with open(lock_path,"w",encoding="utf-8") as fh:
        json.dump(lock_data,fh,indent=2,ensure_ascii=False)
    # also export copy
    with open(f"{EXPORT_DIR}/voice-lock.json","w",encoding="utf-8") as fh:
        json.dump(lock_data,fh,indent=2,ensure_ascii=False)

    print("\n[THEY CONTROL V16 AUDIO TELEMETRY]", json.dumps(qa, indent=2))
    print(f"[VOICE LOCK READY] -> {lock_path} | duration={DURATION_S}s ({TOTAL_FRAMES}f) | words={len(word_tokens)}")
    for s in shots:
        print(f'  {s["id"]:32s} f=[{s["f0"]:4d}..{s["f1"]:4d}) t=[{s["t0"]:6.3f}..{s["t1"]:6.3f}s]')

if __name__=="__main__":
    main()
