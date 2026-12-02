"""Fetch the CC0 / royalty-free sound material the score is built from.

Everything lands in `sfx/` (git-ignored, regenerate with this script):

  sfx/lib/      designed effects from Abhijeet-Ravan/sfx-audio-library
                (CC0 1.0, each file individually dedicated on its Freesound
                 page - see sfx/lib/SOURCES.md for per-file provenance)
  sfx/kenney/   Kenney sci-fi / impact / metal set, CC0 1.0
  sfx/ir/       true-stereo impulse responses, CASKaudio "Creative Impulse
                Responses Vol. 1" (royalty-free for media, no redistribution -
                they are downloaded locally and never committed)

Run:  .venv/bin/python tools/fetch_sfx.py
"""
import base64
import os
import shutil
import subprocess
import sys

BASE = 'https://raw.githubusercontent.com'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SFX = os.path.join(ROOT, 'sfx')

LIB_REPO = 'Abhijeet-Ravan/sfx-audio-library'
LIB_BRANCH = 'main'
LIB_FILES = [
    '01_Hooks/bass_boom.mp3',
    '01_Hooks/glitch_hologram_whoosh.mp3',
    '01_Hooks/reverse_rise_crash.mp3',
    '01_Hooks/sub_bass_rumble_drop.mp3',
    '03_Tension/deep_thumps.mp3',
    '03_Tension/low_frequency_bass_drone.mp3',
    '03_Tension/orchestral_swell.mp3',
    '03_Tension/strings_riser_impact.mp3',
    '03_Tension/synth_tension_riser.mp3',
    '03_Tension/tinnitus_ringing_drone.mp3',
    '02_Context_UI/chalkboard_tap.mp3',
    '02_Context_UI/mouse_click.mp3',
    '04_Climax_Impacts/808_bass_drop.mp3',
    '04_Climax_Impacts/cinematic_trailer_boom.mp3',
    '05_Reactions/light_ping_chime.mp3',
    '05_Reactions/camera_shutter.mp3',
    '05_Reactions/success_vibraphone_triad.mp3',
    '06_Outro/reverse_cymbal_swell.mp3',
    '06_Outro/warm_ambient_pad_chord.mp3',
    'niche_variations/fabric_swoosh.mp3',
    'niche_variations/glass_ping.mp3',
    'niche_variations/dark_subharmonic_drone.mp3',
    'niche_variations/howling_wind.mp3',
    'SOURCES.md',
    'LICENSE',
]

# Kenney sci-fi set, mirrored (CC0) - a handful of files we actually use
KENNEY_REPO = 'ignition-bench/sound-library'
KENNEY_FILES = [
    'sounds/DESIGNED/DSGNBoom_LowBoom01_Kenney_KenneySciFi.ogg',
    'sounds/DESIGNED/DSGNBoom_LowBoom02_Kenney_KenneySciFi.ogg',
    'sounds/EXPLOSIONS/EXPLDsgn_CrunchBlast01_Kenney_KenneySciFi.ogg',
    'sounds/METAL/METLImpt_MetalHit01_Kenney_KenneySciFi.ogg',
    'sounds/METAL/METLImpt_MetalHit02_Kenney_KenneySciFi.ogg',
    'sounds/METAL/METLImpt_MetalHit03_Kenney_KenneySciFi.ogg',
    'sounds/SCIFI/SCIEnrg_ForceField01_Kenney_KenneySciFi.ogg',
    'sounds/SCIFI/SCIMach_EngineCircular01_Kenney_KenneySciFi.ogg',
    'credits/kenney-sci-fi-License.txt',
]


def get(url, dest):
    """`gh api` -> base64, because raw.githubusercontent is not reachable
    from this sandbox but the REST API is."""
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    if os.path.exists(dest) and os.path.getsize(dest) > 0:
        return 'cached'
    repo = url.split('github.com/')[1].split('/blob/')[0]
    path = url.split('/blob/')[1].split('/', 1)[1]
    api = f'repos/{repo}/contents/{path}?ref=HEAD'
    for attempt in range(3):
        # large blobs come back without inline content, so fall back to media
        # type raw, which streams the bytes
        r = subprocess.run(['gh', 'api', '-H', 'Accept: application/vnd.github.raw', api],
                           capture_output=True)
        if r.returncode == 0 and len(r.stdout) > 0:
            with open(dest, 'wb') as f:
                f.write(r.stdout)
            return 'ok'
        if os.path.exists(dest):
            os.remove(dest)
    raise RuntimeError(f'could not fetch {url}: {r.stderr[:200]}')


def main():
    n = 0
    for p in LIB_FILES:
        url = f'https://github.com/{LIB_REPO}/blob/{LIB_BRANCH}/{p}'
        r = get(url, os.path.join(SFX, 'lib', p))
        n += r == 'ok'
    print(f'lib: {n} downloaded')
    n = 0
    for p in KENNEY_FILES:
        url = f'https://github.com/{KENNEY_REPO}/blob/HEAD/{p}'
        try:
            r = get(url, os.path.join(SFX, 'kenney', os.path.basename(p)))
            n += r == 'ok'
        except Exception as e:            # a missing kenney credit file is fine
            print('  skip', p, e)
    print(f'kenney: {n} downloaded')

    # Impulse responses: CASKaudio CIR vol.1. Licence allows use in media but
    # forbids redistribution, so they are pulled straight from the pack's
    # public repo and kept out of git.
    ir_src = os.path.join('/tmp', 'cask', 'Sample Packs',
                          'Creative Impulse Responses Vol. 1 [IMPULSE RESPONSES]',
                          'Impulse Responses')
    os.makedirs(os.path.join(SFX, 'ir'), exist_ok=True)
    if os.path.isdir(ir_src):
        for f in ('Ambient Tail.wav', 'Bandpass FX.wav', 'Chainsaw.wav',
                  'Flying Through Time and Space.wav', 'Jumping into a Blackhole.wav',
                  'Synthy Synth.wav', 'Slow Motion 8-Bit Explosion.wav'):
            src = os.path.join(ir_src, f)
            if os.path.exists(src):
                shutil.copy2(src, os.path.join(SFX, 'ir', f))
        print('ir: copied from local clone')
    else:
        print('ir: MISSING - clone Caskexe/CASKaudio-Free-Sample-Packs first (see README)')
    return 0


if __name__ == '__main__':
    sys.exit(main())
