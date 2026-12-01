# skill: overnight-forensics

> Purpose: one long, deep, unattended research pass on a topic — the
> "microscope, 10x-think, every corner" mode. Pattern source: ARIS
> `wanshuiyin/Auto-claude-code-research-in-sleep` (MIT, 20k★, verified
> 2026-12-01). **Dispatch-gated variant:** ours runs once per owner command and
> stops at the brief. It does not sleep-loop, it does not schedule itself.
> That is the doctrine (README §2.5), and this skill inherits it without mercy.

## When to run

Owner dispatches: "deep forensic on X". One dispatch = one pass = one brief.

## Procedure (order matters)

1. **Record the mission** (`mission.py start` or a hand manifest) so the work
   has an id, an owner and a timestamp.
2. **Market forensics** — S1: `demand-scan.md` skill + `ingest.py` pull (CI
   dispatch if live API is needed). Every number dated.
3. **Winner forensics** — S2: capture competitor transcripts
   (`transcript.py --probe`), then `teardown.py` on each. Steal the QUESTION,
   the structural order and the mechanism class — never a sentence.
4. **Truth layer** — every factual claim that enters the slate goes through
   `proof.py` with the local retraction dump:

   ```bash
   python3 sovereign/proof.py claims.json --retraction-dump sovereign/data/retraction_watch.csv
   ```

   A retracted paper is a hard stop on that line, not a footnote.
5. **Packaging forensics** — S3: `thumbs.py` on the cohort, then score
   candidates through `clickmodel.py score` (input only) and `curiosity.py`
   (band gate).
6. **Compose + stop** — S5 writes `plan.md` and the brief
   `out/<date>-<slug>.brief.json`. Print `done`. **No follow-up is queued.**

## Hard limits

* If a fetch fails, record the failure. An invented number is worse than no
  number — `activate.py` exits 1 on empty live data for the same reason.
* Total wall time is bounded by the owner's dispatch (CI timeout or local
  budget). When the budget ends mid-stage, the brief says which stage stopped.
* The pass never writes outside `sovereign/`, and the brief carries no camera,
  no palette, no scene code.

## Output

Mission folder artifacts (s1–s5) + one brief. Then the agent goes silent until
the next human word.
