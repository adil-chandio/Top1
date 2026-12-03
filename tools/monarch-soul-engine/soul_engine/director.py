"""Monarch Autonomous Director — one command from topic to production package.

Usage:
  python3 tools/monarch-soul-engine/director.py \
      --topic "Kaam ki asli value kya hoti hai" \
      --seconds 33 --aspect 9:16 --seed 2026 --outdir projects/<slug>/soul/

Emits into --outdir:
  soul-package.json        full gated package (story + sound + camera + contracts)
  story.json               Extinct-Studio-schema-compatible story record
  shot-plan.json           Extinct-Studio-schema-compatible shot plan
  sound-design.json        second-precise cue sheet (real SDK function names)
  differentiation.md       Playbook V3 s5.3 policy-engine skeleton
  render-checklist.md      the exact existing-gate execution order

Honesty: deterministic planner; same seed -> identical output. It PLANS — it
never claims a render happened. Execution stays with the V6 IMAX pipeline and
the extinct-studio state machine gates.
"""

from __future__ import annotations

import argparse
import json
import os
import sys

try:  # package mode
    from .story_spine import StorySpine, topic_seed
    from .sound_designer import SoundDesigner
    from .camera_choreographer import CameraChoreographer
except ImportError:  # script mode
    _HERE = os.path.dirname(os.path.abspath(__file__))
    if _HERE not in sys.path:
        sys.path.insert(0, _HERE)
    from story_spine import StorySpine, topic_seed
    from sound_designer import SoundDesigner
    from camera_choreographer import CameraChoreographer


def produce(topic: str, seconds: float = 33.0, aspect: str = "9:16",
            wpm: int = 172, seed: int | None = None,
            project_id: str | None = None, outdir: str | None = None) -> dict:
    story = StorySpine(topic, seconds, wpm=wpm, seed=seed,
                       project_id=project_id).build()
    sound = SoundDesigner(story).build()
    camera = CameraChoreographer(story, aspect=aspect).build()

    gates = {"story": story["gates"], "sound": sound["gates"],
             "camera": camera["gates"]}
    all_green = all(g["ok"] for g in gates.values())

    package = {
        "schema": "monarch-soul/production-package@1",
        "generator": "Monarch Soul Engine v1 (deterministic planner)",
        "topic": topic,
        "seconds": seconds,
        "aspect": aspect,
        "wpm": wpm,
        "seed": story["seed"],
        "story": story,
        "sound_design": sound,
        "shot_plan": camera,
        "gates": gates,
        "all_gates_green": all_green,
        "honesty": {
            "planner_only": True,
            "note": "Ye plan hai, render nahi. Execution Gate 0.5 / 3.5 / 7 se "
                    "hoga (director-producer-os + v6-imax-sdk + extinct-studio).",
            "claims": "Story claims research gate se verify honge; planner "
                      "claims invent nahi karta.",
        },
        "downstream_contracts": {
            "gate_0_5": "director-producer-os: world archetype from catalog + "
                        "director_linter.py (0 errors) using story beats",
            "story_schema": "extinct-studio story.json.schema.json (see export_story)",
            "shot_schema": "extinct-studio shot-plan.json.schema.json (see export_shot_plan)",
            "audio_render": "sound-design cues -> audio_eargasm_v7 / "
                            "audio_singularity_v14 / audio_spatial_v12 functions",
            "voice": "vo_lines -> 1.000x VO; align_words_spectral_flux_v12 word timings",
            "render": "shot-plan -> monarch-v6-imax-sdk compositor; "
                      "verify_imax_mp4 Gate 7",
            "fingerprint": "after publish: register_fingerprint.py (anti-clone law)",
        },
    }

    if outdir:
        os.makedirs(outdir, exist_ok=True)
        _dump(outdir, "soul-package.json", package)
        _dump(outdir, "story.json", export_story(package))
        _dump(outdir, "shot-plan.json", export_shot_plan(package))
        _dump(outdir, "sound-design.json", sound)
        _dump_text(outdir, "differentiation.md", _differentiation_md(topic))
        _dump_text(outdir, "render-checklist.md", _checklist_md(package))
    return package


# ------------------------------------------------------- schema-compatible exports
def export_story(package: dict) -> dict:
    """Extinct-Studio story.json.schema.json record (required keys only)."""
    story = package["story"]
    beats = [{"id": b["id"], "seconds": b["t_start"],
              "caption": l["hint"]} for b, l in zip(story["beats"], story["vo_lines"])]
    return {
        "projectId": story["projectId"],
        "createdAt": story["createdAt"],
        "premise": "%s — %s hook, %s asymmetry, %d-beat retention spine"
                   % (story["topic"], story["hook"]["winner"],
                      story["info_asymmetry"]["mode"], len(story["beats"])),
        "claimCheck": {
            "claimsSupported": [
                "Planner-stage draft: every factual line must be sourced at the "
                "research gate before production (planner invents no facts)."
            ],
            "claimsNotSupported": [
                "Specific numbers/statistics mentioned on screen (fill at claims gate)"
            ],
        },
        "narration": " | ".join(l["hint"] for l in story["vo_lines"]),
        "screenDescription": "12-beat 3D cinema; escalation every 2.5s; WTF twist "
                             "inside 68-82%% runtime; loop-back ending to frame 0",
        "plannedSeconds": story["duration_s"],
        "beats": beats,
    }


def export_shot_plan(package: dict) -> dict:
    """Extinct-Studio shot-plan.json.schema.json record (required keys only)."""
    plan = package["shot_plan"]
    return {
        "projectId": plan["projectId"],
        "createdAt": package["story"]["createdAt"],
        "format": "short" if plan["mode"] == "short_viral" else "long",
        "totalSeconds": plan["duration_s"],
        "shots": [{"id": s["id"], "range": s["range"], "screen": s["screen"],
                   "evidenceType": s["evidenceType"]} for s in plan["shots"]],
    }


# --------------------------------------------------------------------------- CLI
def main(argv=None) -> int:
    ap = argparse.ArgumentParser(
        description="Monarch Soul Engine — topic -> gated production package")
    ap.add_argument("--topic", required=True)
    ap.add_argument("--seconds", type=float, default=33.0)
    ap.add_argument("--aspect", choices=("9:16", "16:9"), default="9:16")
    ap.add_argument("--wpm", type=int, default=172)
    ap.add_argument("--seed", type=int, default=None)
    ap.add_argument("--project-id", default=None)
    ap.add_argument("--outdir", default=None)
    args = ap.parse_args(argv)

    pkg = produce(args.topic, args.seconds, args.aspect, args.wpm,
                  args.seed, args.project_id, args.outdir)

    print("== MONARCH SOUL ENGINE — GATE REPORT ==")
    for name, g in pkg["gates"].items():
        status = "PASS" if g["ok"] else "FAIL: " + ", ".join(g["failed"])
        print("  [%s] %s" % (status.center(9), name))
    cam = pkg["shot_plan"]["gates"]["metrics"]
    print("  camera: first_cut=%.2fs asl10=%.2fs asl=%.2fs cpm=%.1f shots=%d"
          % (cam["first_cut_s"], cam["asl_first10_s"], cam["asl_overall_s"],
             cam["cpm"], pkg["shot_plan"]["shots_total"]))
    snd = len(pkg["sound_design"]["cues"])
    print("  sound: %d cues across 7 layers; vacuum @%.2fs for %dms"
          % (snd, pkg["story"]["vacuum"]["t_start"],
             pkg["story"]["vacuum"]["duration_ms"]))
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
    return (
        "# Differentiation — %s\n\n"
        "Fill BEFORE publish; any unanswered line = template content = no publish.\n\n"
        "1. Unique decision we made in this video (angle / correction / data): ____\n"
        "2. What this video shows that no existing video shows: ____\n"
        "3. What we personally verified (sources read, numbers checked): ____\n"
        "4. Why this episode is materially different from the previous five: ____\n"
    ) % topic


def _checklist_md(pkg: dict) -> str:
    vac = pkg["story"]["vacuum"]
    m = pkg["shot_plan"]["gates"]["metrics"]
    return (
        "# Render Checklist (existing Monarch gates)\n\n"
        "This package PLANS. Execution stays with the established pipeline:\n\n"
        "1. Gate 0.5 — pick a fresh world archetype from "
        "tools/director-producer-os/catalog/world_archetypes.json, author "
        "director-plan.json, run director_linter.py (0 errors, 0 warnings)\n"
        "2. VO — 1.000x VO from vo_lines; word timings via "
        "align_words_spectral_flux_v12\n"
        "3. Audio — execute sound-design.json cues with the named SDK synths; "
        "vacuum %.3f-%.3f s; ducking via compute_smooth_sidechain_duck_db; "
        "master -14.2 LUFS / <= -1.0 dBTP; AAC alimiter 0.708\n"
        "4. Camera — execute shot-plan.json (first cut %.2f s, CPM %.1f); "
        "180-degree axis per shot; motion blur zeroed at every cut\n"
        "5. Gate 3.5 — auditActorBiomechanicsWorld 0 violations (if human actors)\n"
        "6. Preflight — 2-pass visual microscope (cover PNG + beat sheet)\n"
        "7. Render — resumable --max-chunks; Gate 7 verify_imax_mp4 + proof sheet\n"
        "8. Register fingerprint (anti-clone >= 65%% divergence)\n"
    ) % (vac["t_start"], vac["t_end"], m["first_cut_s"], m["cpm"])


if __name__ == "__main__":
    raise SystemExit(main())
