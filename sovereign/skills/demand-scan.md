# skill: demand-scan

> Purpose: what does the crowd actually care about, in the last days, across
> platforms — before anyone in our niche notices. Pattern source:
> `mvanhorn/last30days-skill` (MIT, 78k★, verified 2026-12-01) — scored by
> engagement and real money, not by editors. Adapted to our honesty rules.

## When to run

Owner says "check demand for X", or as step 0 of a `mission.py start`. Never on
a timer.

## Procedure

1. **Instrument check first.** Refuse to scan on a dead instrument.

   ```bash
   python3 sovereign/social.py check
   ```

2. **Keyless platform signals** (RSS + YouTube, via agent-reach):

   ```bash
   python3 sovereign/social.py scan --topic "TOPIC" \
       --feeds "https://news.google.com/rss/search?q=TOPIC" \
       --youtube VIDEOID1 VIDEOID2 \
       --limit 5
   ```

   Writes `sovereign/data/signals-social-<date>.json` — every row dated,
   sourced, with engagement. Failures are listed, never filled in.

3. **In-niche signals** (our own instruments):

   ```bash
   python3 sovereign/signals.py suggest --seed "TOPIC" --alphabet
   python3 sovereign/signals.py rss --channel UCxxxx
   python3 sovereign/signals.py skips --video VIDEOID
   ```

4. **Score by the people, not by vibes.** Order every row by engagement
   (upvotes, likes, views-per-hour where present). A Polymarket-style "money"
   signal we cannot fetch is simply absent — a missing signal is not zero.

5. **Kill rules before excitement.** Run the slate through
   `recon_score.py --explain` and `novelty.py`. Demand without scarcity is a
   trap (see IDEA-BANK kill log — MC-002 died exactly there).

## Output

One markdown block in the mission folder (`s1-demand-social.md`) + the JSON in
`data/`. Structure: top 10 rows by engagement, each with URL + date + number;
then "what this does NOT tell us" (platform gaps, fetch failures). If nothing
cleared, say **"no gap this cycle"** — padding a slate costs a channel its trust.
