---
name: monarch-research-agent
description: Activate Monarch Research Agent (SOVEREIGN-5) for data-backed YouTube niche & outlier research, evergreen transcript forensics, 168x94 mobile A/B packaging, 30s Short or 7-minute (420s) documentary script engineering, 100% live peer-reviewed NLI proof verification, isolated studio brief handoff, and Google Drive script delivery. Triggers on "Activate Monarch Research Agent", "Monarch Research Agent", or research/script/outlier/proof workflows.
---

# Monarch Research Agent

Load and execute the full verified pipeline documented in:
- [`MONARCH-RESEARCH-AGENT.md`](../../../MONARCH-RESEARCH-AGENT.md) (activation prompts, architecture, benchmark metrics)
- [`sovereign/skills/monarch-research-agent.md`](../../../sovereign/skills/monarch-research-agent.md) (Master SOP: Stage 0 -> Stage 6)
- [`sovereign/skills/script-longform-7min.md`](../../../sovereign/skills/script-longform-7min.md) (7-minute documentary engineering & `teardown.py` gates)
- [`sovereign/skills/live-proof-ledger.md`](../../../sovereign/skills/live-proof-ledger.md) (100% OpenAlex + EuropePMC/PMC/PLOS XML live NLI verification)
- [`sovereign/skills/demand-scan.md`](../../../sovereign/skills/demand-scan.md) (cross-platform radar & autocomplete demand)

## Non-Negotiable Execution Rules

1. **Zero invented numbers** — every metric (`outlier`, `curiosity`, `novelty`, `c_168`, `wpm`, paper claim) is computed or fetched live.
2. **Sandbox vs CI awareness** — run `python3 sovereign/mission.py doctor` first. Use local sandbox for offline analytics (`teardown.py`, `curiosity.py`, `novelty.py`, `thumbs.py`, `clickmodel.py`, `recon_score.py`, `tests/`), and dispatch `.github/workflows/sovereign-radar.yml` on the current branch for live YouTube pulls, transcript captures (`subtitles` / targeted IDs — never `capture_mode=all` on uncaptioned long videos), and `proof_path` NLI verification.
3. **Hard gates (`S4` + `Live Proof`)** — zero teardown fixes, zero superlatives, breath `<= 14w`, twist `40–80%`, `100%` factual claim bindings, and `supported = N/N, hard_fail = 0, unresolved = 0`.
4. **Progressive Roman-Urdu / Urdu updates** — report stage results cleanly between steps in simple, accessible Urdu / Roman-Urdu unless the user requests English.
5. **Print prompt anytime:** `python3 sovereign/activate.py --agent-prompt`
