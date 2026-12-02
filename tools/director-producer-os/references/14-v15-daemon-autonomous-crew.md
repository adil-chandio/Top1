# V15 Daemon Director — Autonomous 7-Agent Crew

**Inspired by: The Director is a Daemon (Medium) + Universal AI Film Director + FilmAgent + OpenDirector**

V14 was linear: human writes plan → code renders. V15 is autonomous: daemon thinks → critiques → refines.

## The Daemon Loop

User idea → Daemon wakes → spawns 7 agents in parallel:

1. **Producer:** Epistemic ledger, budget, risks
2. **Screenwriter:** Beats, dialogue, paradox
3. **Director:** Metaphor DNA, see-hide-reveal
4. **DP:** Lens, Kelvin, geography
5. **Gaffer:** Volumetric light, shadows
6. **Editor:** Murch Rule of Six, transitions
7. **Sound:** Eargasm map, vacuum
8. **QA (8th shadow agent):** Biomechanics + loop + loudness + divergence

Each agent: `prompt → generate → critic (Gemini) → refine` until score >=4.5/5. Loop is exponential-backoff resilient.

## Why This is God Level

- No more template copy — each agent has memory of past films via `production_fingerprints.json` and must diverge >=65%.
- Agents debate: DP says "28mm too wide", Director overrules "need cage distortion".
- Human is Executive Producer, not button-pusher.

## How to Invoke in New Chat

No manual install. Just say: "Direct a film about X". Daemon auto-loads SKILL.md and runs 12-step workflow. You approve screenplay, Visual Bible, storyboard — daemon does rest.
