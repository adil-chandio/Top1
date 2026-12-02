# V16 EARGASM CHAOS — Binaural ASMR Spatial God Audio (KU100 + HRTF + Steam Audio)

> **TABAHI SOUND = KAAN KO PAKAD KE HIPNOTIZE KARNA.** Stereo khatam. Har sound ka 3D position, distance, occlusion.

## 1. ASMR Spatial — KU100 Dummy-Head HRTF (HQmolin/asmr-spatial)
- **Analytic HRTF per ear:** `HRTF(azimuth, elevation, distance)` — azimuth -180→180, elevation -40→90, distance 2mm→3m — har sample pe alag HRTF compute [asmr-spatial].
- **2mm whisper:** Sound source 2mm from right ear canal = skull resonance, 3m orbit = distant judgement — proximity = intimacy = hypnotize.
- **Keyframe orbit path:** Bills girne pe circular orbit around head, `duration 4s, path = circle(radius=0.15m, height=earLevel)` — viewer head ghum jayega.
- **Occlusion + Wall diffraction:** Steam Audio / Resonance Audio se wall ke peeche sound muffled, door se diffract — real room physics.

## 2. AudioToys Binaural Studio — Proximity Eargasm Engine
- **165Hz proximity shelf:** 25cm pe +7.5dB bass boost, `HRTFHQ` mode ON — jaise 3Dio binaural mic kaan me ghusa ho [audiotoys].
- **Head shadow + ITD/ILD:** Left/right ear me time/level difference 0.6ms tak — brain ko fool karo ki sound sach me peeche hai.
- **AVFoundation render:** Mac binaural engine, 4096 FIR taps — eargasm clarity.

## 3. To-Gaze & Resonance — 8-Channel Spatial Bed
- **VBAP 8-speaker bed + HRTF fold-down:** Theatre me 8 channel, headphone pe HRTF decode [to-gaze-spatial-audio].
- **Church radar / Object panner:** Har SFX ka radar dot — bills left-rear, alarm right-front, whisper back-center — audience ka brain map banata hai.
- **Resonance Audio room model:** `roomDimensions, materials = {wall: brick, floor: concrete, ceiling: plaster}` — reverb RT60 0.8→3.2s act-wise.

## 4. 3-Layer Villeneuve SFX + Vacuum (-140 dBFS)
- Har impact = **Layer1 slam (dry wood/metal) + Layer2 verb wash (3.2s hall) + Layer3 sub-braam 40Hz sine -6dB** — Denis Villeneuve Dune formula.
- **Vacuum dip:** Climax se 0.4s pehle master fader -140 dBFS tak duck (0.12s fade) — phir BRAAM se blast — audience ka dil ruke.
- **Chain:** `level_and_polish_voice_clip → binaural_place_3d_clip(az,el,dist) → convolve_acoustic_space(room) → vacuum_duck → master -14.2 LUFS / -1.0 dBTP`.

## 5. ASMR Triggers — Kanon Ko Maza
- **Whisper close-mic:** VO whisper track 2mm distance, breath + lip smack retain — ASMR tingles.
- **Paper rustle, fabric flutter, chai sip:** Foley 15cm pe, high-freq 8kHz+ sparkle — eargasm texture.
- **Binaural panning automation:** Bills girne pe `az: -90→90 in 2s`, judge gavel `dist: 3m→0.3m` — motion = attention lock.

**Benchmark:** `HRTFSources >= 5 positioned, Proximity <25cm at least 1, Vacuum <= -100 dBFS, LUFS -14.2 ±0.6, hiss <= -55 dBFS`.

**Sources:** HQmolin/asmr-spatial KU100 analytic HRTF az/el/dist; jtdevos/audiotoys 165Hz proximity; glfernandez/to-gaze-spatial-audio VBAP; Yuan-ManX/Audio-Development-Tools Steam Audio/Resonance.
