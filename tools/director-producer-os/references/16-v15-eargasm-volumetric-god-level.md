# V15 Eargasm & Volumetric God Level — Sound + Light Tabahai

**Upgrades sound from V14 -14.2 LUFS clean to V15 eargasm, and light from HDR to WebGPU volumetrics.**

## Sound — Eargasm Spatial

- **Wwise/FMOD binaural:** Every foley placed in 3D (`binaural_place_3d_clip` + `convolve_acoustic_space` with room IR)
- **3-Layer SFX:** Every impact = `base (wood slam) + texture (metal shing) + sub (40Hz braam)` — not single sample.
- **Vacuum:** `<= -140 dBFS` digital vacuum 180ms before punchline ("With Wi-Fi.") — brain holds breath.
- **Sidechain:** `15ms attack / 380ms release` lookahead ducking — music ducks -6dB when VO speaks, pumps back.
- **Zero Hiss:** Kellet pink <230Hz only, 2.5-7kHz hiss <= -72 dBFS.

## Light — Volumetric God Level

- **WebGPU Volumetric:** `Volumetric god rays` via ray-marched `depthTexture` + Mie/Rayleigh scatter, local light volumes 96x48x96, shadow-mapped visibility.
- **Baked Voxel GI:** `BakedVoxelLighting` — voxel occupancy + transport, sky/bounce RGB indirect, relit without rebake.
- **three-fire:** Volumetric fire via ray marching (TSL/WGSL) for finale cage burn.
- **Fog-in-Fog:** Local ParticipatingMedia volumes, seamless nesting, TAA denoised.

## Gate

- Audio: post-AAC hiss <= -55 dBFS, vacuum <= -100 dBFS, LUFS -14.8 to -13.6
- Light: volumetric pass must be visible in preflight (god ray through cage bars)
