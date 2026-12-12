# skill: live-proof-ledger

> Purpose: Guarantee **100% live NLI-supported claims (`supported=N/N, hard_fail=0, unresolved=0`)**
> before any Short or 7-Minute Documentary leaves SOVEREIGN.

---

## Why Offline Proof Alone Is Never Enough

Without `GEMINI_API_KEY` / `GROQ_API_KEY` / `OPENROUTER_API_KEY` in a sandbox,
`proof.py --offline` only checks DOI metadata (`year`, `title`, cached
retraction). It does **not** run full-text Natural Language Inference (NLI) on
whether the paper actually supports your claim sentence.

Therefore, **always verify the real mission `claims.json` on GitHub Actions**
via `sovereign-radar.yml` before locking `S4`!

---

## 1. Atomic Claim Rules (Avoid `NOT_MENTION` Failures)

`proof.py` runs `extract_relevant_passages(claim_text, full_text, max_chars=3600)`
before asking the NLI judge (`SUPPORT` / `CONTRADICT` / `NOT_MENTION`).

1. **One claim = one paper section / mechanism.**
   - **BAD:** *"Desiccated dauer larvae survived 34°C heat and anoxia, and adapting to short cryptobiosis lets nematodes survive geological timeframes."* (Heat/anoxia is in Methods/Fig S1; geological timeframes is in Discussion — a `3,600`-char passage window can pick one and drop the other!)
   - **GOOD:** Split into `c12` (heat stress 34°C & nitrogen anoxia) and `c13` (cryptobiosis across geological timeframes unless drastic environmental changes occur).
2. **Use exact paper terminology in `claims.json`** (`P. kolymaensis`, `98% relative humidity`, `trehalose`, `tps-2`, `gob-1`, `45,839–47,769 cal BP`, `-80 degrees C`, `480 days`), while translating those exact verified facts into simple conversational language inside `script-draft.json`.
3. **Every factual script line must bind `"claim": "cN"`:** any line containing numbers, dates, locations, species traits, or experimental findings must reference a claim ID in `claims.json`.

---

## 2. How `proof.py` Escalates Full-Text Sources

1. **Metadata + Retraction:** Local Retraction Watch dump + Crossref `update-to` + OpenAlex `is_retracted`.
2. **Abstracts:** OpenAlex inverted index -> Crossref -> EuropePMC -> PubMed XML -> Semantic Scholar.
3. **Full-Text Deep Dive (when abstract says `NOT_MENTION`):**
   - `_normalize_pmcid()` handles full OpenAlex URLs (`https://pmc.ncbi.nlm.nih.gov/articles/PMC10374039`).
   - `europepmc_fulltext(pmcid)` -> fallback `ncbi_pmc_fulltext(pmcid)` -> fallback `plos_fulltext(doi)`.
   - `_clean_jats_xml()` strips `<back>`, `<ref-list>`, `<journal-meta>`, `<contrib-group>`, `<subj-group>`, etc., so header/bibliography noise never crowds out real results paragraphs inside the `3,600`-char NLI window.

---

## 3. Pre-Flight Passage Check (Before Pushing)

When you already have cached XML in `sovereign/data/proof-cache/`, test the exact `3,600`-char window locally in 1 second before triggering CI:

```bash
python3 - <<'PY'
import sys, json
sys.path.insert(0, "sovereign")
import proof
ft, _ = proof.europepmc_fulltext("PMC10374039", "sovereign/data/proof-cache", offline=True)
for c in json.load(open("sovereign/missions/<id>/claims.json")):
    p = proof.extract_relevant_passages(c["text"], ft)
    print(c["id"], "passage_len=", len(p))
PY
```

---

## 4. Live CI Verification Command & Regression Guard

```bash
gh workflow run sovereign-radar.yml --ref <current-branch> \
  -f niche=<niche> -f ingest_mode=skip \
  -f proof_path=sovereign/missions/<id>/claims.json
```

Watch the run, `git pull --rebase origin <current-branch>`, and inspect `sovereign/data/proof-live.txt`. Require:
```text
PROOF LIVE · N claims · supported=N · hard_fail=0 · unresolved=0
```
And always confirm fixture invariance:
```bash
python3 sovereign/tests/test_proof_regression.py
```
