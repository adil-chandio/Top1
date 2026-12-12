# skill: memory-journal

> Purpose: every prediction this system makes is logged and later scored, so
> the system gets *calibrated*, not just busy. Pattern source: `affaan-m/ECC`
> (MIT, 314k★, verified 2026-12-01 — skills/instincts/memory/security);
> implemented with our own `memory.py` (Brier score + calibration).

## When to run

At every stage boundary where SOVEREIGN makes a call that reality can later
check: "this will clear 3x", "this thumbnail will beat the cohort median",
"this claim is safe to ship".

## Procedure

1. **Before the fact — write the prediction while it is still risky.**

   ```bash
   python3 sovereign/memory.py record --niche extinct-life \
       --question "the question the film must answer" \
       --p-success 0.7 --predicted-outlier 3.0 \
       --notes "variant B will lead watch-time share by >5pp"
   ```

   A prediction without a number (`--p-success`) and an outcome window is a
   horoscope. `record` returns an id — keep it for the resolution.

2. **After the fact — resolve against fetched data, not memory.**
   Views come from `ingest.py` rows; claim outcomes from `proof.py` verdicts;
   thumbnail outcomes from `thumbab.py report` rows. Cite the artifact path in
   the resolution note.

   ```bash
   python3 sovereign/memory.py outcome --id N --video-url "https://..." \
       --views-7d 12000 --baseline 4000
   ```

3. **Score honestly.** `memory.py calibrate` then `memory.py list` report
   Brier scores and calibration (overconfidence shows up as a curve, not an
   excuse).

4. **Update the instincts, not the scoreboard.** When calibration is off by
   a consistent margin, change the *gate thresholds* (`recon_score.py` bands,
   curiosity band) through a written decision in the mission folder — never by
   quietly editing history.

## What goes in the journal

* slate scores: "candidate X will be LAUNCH at the next audit"
* packaging calls: "variant B will lead watch-time share by >5pp"
* truth calls: "claim c3 will clear proof.py"
* meta calls: "this mission will end 'no gap this cycle'"

## What never goes in

Post-hoc rationalisations, unfalsifiable opinions, and any statement whose
outcome no artifact can settle. If reality cannot grade it, the journal does
not want it.
