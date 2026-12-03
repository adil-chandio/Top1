"""Monarch Autonomous Director — one command from topic to production package.

Usage:
  python3 tools/monarch-soul-engine/director.py \
      --topic "Kaam ki asli value kya hoti hai" \
      --seconds 33 --aspect 9:16 --seed 2026 --outdir projects/<slug>/soul/

Emits into --outdir:
  story.json               retention architecture (beats, hooks, loops, vacuum)
  sound-design.json        7-layer cue sheet mapped to real SDK synth names
  shot-plan.json           cadence-gated, 180/30-disciplined camera choreography
  production-package.json  everything + gate report + render checklist pointers
  differentiation.md       V3 s5.3 policy engine file (4 honesty questions)
  render-checklist.md      the exact existing-gate commands this package feeds

This planner is deterministic and honest: same seed -> byte-identical plan;
it never claims a render happened. Rendering stays with the V6 IMAX pipeline.
"""

from __future__ import annotations

import argparse
import json
import os
import sys

# allow running both as a package and as a plain script from repo root
_HERE = os.path.dirname(os.path.abspath(__file__))

try:  # package mode (python3 -m soul_engine.director / tests)
    from .story_spine import StorySpine                      # noqa: E402
    from .sound_designer import SoundDesigner                # noqa: E402
    from .camera_choreographer import CameraChoreographer    # noqa: E402
except ImportError:  # script mode (python3 tools/monarch-soul-engine/director.py)
    if _HERE not in sys.path:
        sys.path.insert(0, _HERE)
    from story_spine import StorySpine                       # noqa: E402
    from sound_designer import SoundDesigner                 # noqa: E402
    from camera_choreographer import CameraChoreographer     # noqa: E402


def produce(topic: str, seconds: float, aspect: str = "9:16",
            wpm: int = 172, seed: int = 2026, outdir: str | None = None) -> dict:
    """Full soul pass. Returns the production package dict (and writes files)."""
    story = StorySpine(topic, seconds, wpm=wpm, seed=seed).build()
    sound = SoundDesigner(story).build()
    shots = CameraChoreographer(story, aspect=aspect).build()

    gates = {
        "story": story["gates"],
        "sound": sound["gates"],
        "camera": shots["gates"],
    }
    package = {
        "schema": "monarch-soul/production-package@1",
        "generator": "Monarch Soul Engine v1 (deterministic planner)",
        "topic": topic,
        "seconds": seconds,
        "aspect": aspect,
        "wpm": wpm,
        "seed": seed,
        "story": story,
        "sound_design": sound,
        "shot_plan": shots,
        "gates": gates,
        "all_gates_green": all(g["ok"] for g in gates.values()),
        "downstream_contracts": {
            "gate_0_5_director_plan": "map story.world hints -> "
                "projects/<slug>/director-plan.json, run "
                "python3 tools/director-producer-os/validators/director_linter.py",
            "voice": "vo_lines -> 1.000x VO; word_aligner_v10.align_words_in_vo_clip",
            "audio_render": "sound-design cues -> audio_eargasm_v7 / "
                "audio_singularity_v14 / audio_spatial_v12 functions",
            "render": "shot-plan -> monarch-v6-imax-sdk compositor; "
                "verify_imax_mp4 Gate 7",
            "fingerprint": "after publish: register_fingerprint.py (anti-clone law)",
        },
    }

    if outdir:
        os.makedirs(outdir, exist_ok=True)
        _dump(outdir, "story.json", story)
        _dump(outdir, "sound-design.json", sound)
        _dump(outdir, "shot-plan.json", shots)
        _dump(outdir, "production-package.json", package)
        _dump_text(outdir, "differentiation.md", _differentiation_md(topic))
        _dump_text(outdir, "render-checklist.md", _checklist_md(package))
    return package


# --------------------------------------------------------------------------- CLI
def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(
        description="Monarch Soul Engine — topic -> gated production package")
    ap.add_argument("--topic", required=True)
    ap.add_argument("--seconds", type=float, default=33.0)
    ap.add_argument("--aspect", choices=("9:16", "16:9"), default="9:16")
    ap.add_argument("--wpm", type=int, default=172)
    ap.add_argument("--seed", type=int, default=2026)
    ap.add_argument("--outdir", default=None)
    args = ap.parse_args(argv)

    pkg = produce(args.topic, args.seconds, args.aspect, args.wpm,
                  args.seed, args.outdir)

    print("== MONARCH SOUL ENGINE — GATE REPORT ==")
    for name, g in pkg["gates"].items():
        status = "PASS" if g["ok"] else "FAIL: " + ", ".join(g["failed"])
        print(f"  [{status:>9}] {name}")
        if name == "camera" and g["ok"]:
            m = g["metrics"]
            print("            first_cut=%.2fs asl10=%.2fs asl=%.2fs cpm=%.1f"
                  % (m["first_cut_s"], m["asl_first10_s"], m["asl_overall_s"], m["cpm"]))
    print("ALL GATES GREEN" if pkg["all_gates_green"] else "GATES FAILED")
    if args.outdir:
        print("Package written to: %s" % os.path.abspath(args.outdir))
    return 0 if pkg["all_gates_green"] else 1


def _dump(outdir: str, name: str, obj: dict) -> None:
    with open(os.path.join(outdir, name), "w", encoding="utf-8") as fh:
        json.dump(obj, fh, indent=2, ensure_ascii=False)


def _dump_text(outdir: str, name: str, text: str) -> None:
    with open(os.path.join(outdir, name), "w", encoding="utf-8") as fh:
        fh.write(text)


def _differentiation_md(topic: str) -> str:
    """NEXT-LEVEL-PLAYBOOK-V3.md s5.3: per-video differentiation file skeleton."""
    return (
        "# Differentiation — %s\n\n"
        "Fill BEFORE publish; any unanswered line = template content = no publish.\n\n"
        "1. Unique decision we made in this video (angle / correction / data): ____\n"
        "2. What this video shows that no existing video shows: ____\n"
        "3. What we personally verified (sources read, numbers checked): ____\n"
        "4. Why this episode is materially different from the previous five: ____\n"
    ) % topic


def _checklist_md(pkg: dict) -> str:
    return (
        "# Render Checklist (existing Monarch gates)\n\n"
        "This package PLANS. Execution stays with the established pipeline:\n\n"
        "1. Gate 0.5 — author director-plan.json from story.json, then\n"
        "   `python3 tools/director-producer-os/validators/director_linter.py "
        "projects/<slug>/director-plan.json` (0 errors, 0 warnings)\n"
        "2. VO — render 1.000x VO from vo_lines; align via "
        "`word_aligner_v10.align_words_in_vo_clip`\n"
        "3. Audio — execute sound-design.json cues with the SDK synths; vacuum at "
        "%.3f s; master -14.2 LUFS / <= -1.0 dBTP; AAC alimiter 0.708\n"
        "4. Camera — execute shot-plan.json (first cut %.2f s, CPM %.1f); motion "
        "blur zeroed at every cut; 180-degree axis per shot\n"
        "5. Preflight — 2-pass visual microscope (cover PNG + beat sheet), fix, "
        "re-run\n"
        "6. Render — resumable --max-chunks batches; Gate 7 "
        "`verify_imax_mp4` + decoded proof sheet\n"
        "7. Register fingerprint (anti-clone >= 65%% divergence)\n"
    ) % (
        pkg["story"]["vacuum"]["t_start"],
        pkg["shot_plan"]["gates"]["metrics"]["first_cut_s"],
        pkg["shot_plan"]["gates"]["metrics"]["cpm"],
    )


if __name__ == "__main__":
    raise SystemExit(main())
