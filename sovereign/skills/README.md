# sovereign/skills — what an agent may do inside this folder

Skills are instructions, not code. Each one is a repeatable procedure an agent
may run **when the owner asks** — every command below writes only inside
`sovereign/`, and every number it produces must be fetched or `null`.

| Skill | What it does | Backed by |
|---|---|---|
| [`demand-scan.md`](demand-scan.md) | cross-platform demand signals for one topic | `social.py`, `signals.py`, agent-reach (verified CLI 2026-12-01) |
| [`overnight-forensics.md`](overnight-forensics.md) | one long unattended research pass, ends at the brief | `mission.py` stages, teardown.py, proof.py |
| [`memory-journal.md`](memory-journal.md) | calibration journal — predictions get scored, not forgotten | `memory.py` |

Three laws, inherited from README.md and enforced by `tests/test_isolation.py`:

1. **No cron, ever.** A skill runs because a human dispatched it. The moment a
   skill schedules itself or queues follow-up work, it is broken. (This is why
   `overnight-forensics.md` is explicitly *dispatch-gated* even though the
   pattern it borrows runs "in sleep".)
2. **Fetched or null.** Every claim carries a source and a date or it does not
   enter the output.
3. **One door out.** The only artifact that leaves `sovereign/` is
   `out/<date>-<slug>.brief.json`. Skills may write anywhere else in here.

Install note for the external instrument (optional, keyless):

```bash
pip install agent-reach && agent-reach install rss && agent-reach install youtube
```
