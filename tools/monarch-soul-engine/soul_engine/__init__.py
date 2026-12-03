"""Monarch Soul Engine — the executable autonomous director brain.

Topic in -> gated production package out:
  StorySpine (retention architecture) -> SoundDesigner (cue sheet) ->
  CameraChoreographer (shot plan) -> director.produce (package + contracts)

Zero third-party dependencies. Deterministic under seed. Honest: plans only.
"""

__version__ = "1.0.0"

try:
    from .story_spine import StorySpine, topic_seed
    from .sound_designer import SoundDesigner
    from .camera_choreographer import CameraChoreographer
    from .director import produce, export_story, export_shot_plan
except ImportError:  # direct script execution
    from story_spine import StorySpine, topic_seed
    from sound_designer import SoundDesigner
    from camera_choreographer import CameraChoreographer
    from director import produce, export_story, export_shot_plan

__all__ = ["StorySpine", "topic_seed", "SoundDesigner", "CameraChoreographer",
           "produce", "export_story", "export_shot_plan", "__version__"]
