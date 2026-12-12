# sovereign/skills — Monarch Research Agent & SOVEREIGN-5 Skills

Skills are instructions, not code. Each one is a repeatable procedure an agent
runs **when the owner asks** — every command below writes only inside
`sovereign/`, and every number it produces must be fetched or `null`.

| Skill | What it does | Backed by |
|---|---|---|
| [`monarch-research-agent.md`](monarch-research-agent.md) | **Master end-to-end SOP (`Stage 0 -> Stage 6`)**: readiness, CI radar, forensics, A/B thumbs, script, live proof, Drive handoff | `mission.py`, `activate.py`, `sovereign-radar.yml` |
| [`demand-scan.md`](demand-scan.md) | cross-platform demand signals for one topic | `social.py`, `signals.py` |
| [`overnight-forensics.md`](overnight-forensics.md) | one long dispatch-gated research pass ending at the brief | `mission.py` stages, `teardown.py`, `proof.py` |
| [`script-longform-7min.md`](script-longform-7min.md) | 7-minute (`420s`) documentary architecture, breath/WPM control & `teardown.py` gates | `teardown.py`, `curiosity.py`, `novelty.py`, `hooklab.py` |
| [`live-proof-ledger.md`](live-proof-ledger.md) | atomic claim decomposition + live OpenAlex/EuropePMC/NCBI PMC/PLOS XML NLI verification | `proof.py`, `sovereign-radar.yml` |
| [`memory-journal.md`](memory-journal.md) | calibration journal — predictions get scored, not forgotten | `memory.py` |

Three laws, inherited from README.md and enforced by `tests/test_isolation.py`:

1. **No cron, ever.** A skill runs because a human dispatched it. The moment a
   skill schedules itself or queues follow-up work, it is broken.
2. **Fetched or null.** Every claim carries a source and a date or it does not
   enter the output.
3. **One door out.** The only artifact that leaves `sovereign/` is
   `out/<date>-<slug>.brief.json`. Skills may write anywhere else in here.

Install note for the external instrument (optional, keyless):

```bash
pip install agent-reach && agent-reach install rss && agent-reach install youtube
```
