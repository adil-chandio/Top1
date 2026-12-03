"""Monarch Soul Engine — executable autonomous director brain for Top1.

The "soul" layer of the Monarch OS Director: turns ANY topic + duration into a
deterministic, gate-checked production package (story spine + sound-design cue
sheet + camera choreography) that downstream tools consume directly:

  - story beats      -> tools/director-producer-os (Gate 0.5, director-plan.json)
  - sound cues       -> tools/monarch-v6-imax-sdk/python/audio_*.py synth names
  - camera shots     -> tools/monarch-v6-imax-sdk (CinematicCurves, optics, rig)

Zero third-party dependencies: stdlib only, deterministic under a fixed seed,
every emitted number carries its source. Honesty law applies: this engine PLANS,
it never claims a render happened.
"""

__version__ = "1.0.0"

try:
    from .story_spine import StorySpine
    from .sound_designer import SoundDesigner
    from .camera_choreographer import CameraChoreographer
    from .director import produce
except ImportError:  # direct script execution from the package folder
    from story_spine import StorySpine
    from sound_designer import SoundDesigner
    from camera_choreographer import CameraChoreographer
    from director import produce

__all__ = [
    "StorySpine",
    "SoundDesigner",
    "CameraChoreographer",
    "produce",
    "__version__",
]
