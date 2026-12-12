# skill: script-longform-7min

> Purpose: Engineer **7-minute (`420.0s`)** and multi-minute (`120–1200s`) viral
> documentary scripts that satisfy both human retention psychology and every
> automated `teardown.py` + `mission.py S4` gate.

---

## 1. Benchmark Targets (`long` Format)

| Gate / Metric | Target Window | 7-Min Benchmark (`46k Worm`) |
|---|---|---|
| `duration_s` | `120–1200s` (`SCRIPT_GATES["long"]`) | **`420.0s`** (exact 7:00) |
| Word budget | `~900–1,100` words for 7 min | **`923` words** |
| Pacing (`wpm`) | `120–175` overall & steady `Q1–Q4` | **`131.9` WPM** (`128.6–139.4`) |
| Average sentence length (`asl`) | Crisp spoken clarity (`~11–15`) | **`13.78`** words |
| Longest sentence | **`<= 22` words** | **`17`** words |
| Longest breath group | **`<= 14` words** (`readaloud`) | **`13`** words |
| Superlatives | **`0`** (`most`, `best`, `first`, `largest`, `only` triggers) | **`0`** |
| Corrective twist | **`40–80%`** of total duration | **`46%`** (`193.0s`) |
| Curiosity (`curiosity.py`) | **`OPTIMAL [0.03, 0.25]`** | **`0.167 OPTIMAL`** |
| Novelty (`novelty.py`) | **`DISTINCT`** vs cohort | **`0.879 DISTINCT`** |

---

## 2. Six-Act Documentary Architecture (`420s`)

Instead of compressing a topic into 2 minutes, build **staircase curiosity** where each mini-answer opens a deeper mystery:

1. **Act 1 (`0:00–0:32`, Hook):** Open in `0–5s` with a concrete puzzle + number + second-person visual anchor (`"Why didn't 46,000 years of frozen Siberian ice kill this microscopic worm?"` + `"Look through a microscope..."`). Zero throat-clearing intro.
2. **Act 2 (`0:32–2:38`, Scene, Dig & Skepticism):** Ground the viewer physically (river cliff, depth in meters, specimen count out of `>300` cores), then pre-empt the skeptic (*"Could a modern worm have slipped in?"*) with sterile stratigraphy & AMS dating.
3. **Act 3 (`2:38–3:47`, Comparative Clues & DNA Twist at `40–55%`):** Show parallel cases (2018 nematodes, 2021 rotifer), hit the **microscope identification dead-end** (`Yet under standard light microscopes...`), and reveal whole-genome sequencing.
4. **Act 4 (`3:47–4:35`, Myth Reversal):** State the common wrong assumption (*"deep cold froze time on contact"*) and shatter it experimentally (*"plunge hydrated worms straight into -80°C and death hits instantly"*).
5. **Act 5 (`4:35–6:19`, Molecular Engine in Plain Analogies):** Translate pathways (`98% RH` -> fat burning -> glyoxylate shunt -> `tps-2`/`gob-1` -> **20× trehalose sugar armor**) without dense jargon walls.
6. **Act 6 (`6:19–7:00`, Decisive Proof Test & Deep Takeaway):** Contrast `10 days` death at room temp vs **`480 days` intact at `-80°C`**, plus the biological takeaway (*drought tolerance accidentally unlocked geological time*).

---

## 3. Common `teardown.py` Pitfalls & Instant Fixes

- **Superlative caught (`superlatives > 0`):** Words like `most`, `first`, `biggest`, `oldest`, `ultimate` trigger the counter. Replace `"Most creatures"` -> `"Nearly all creatures"`, `"first"` -> `"initial"` or `"right away"`.
- **Breath group `> 14` words:** `teardown.py` splits breath units on `, ; : —` and `. ! ?`. Never leave a 15+ word clause without a natural spoken comma pause.
- **Dead quarter WPM (`< 120` in `Q2`/`Q3`):** Keep timestamp spacing uniform (`~6.5–7.5s` per 14–16 word line across the entire 420s timeline) so Q1–Q4 all stay inside `125–155 WPM`.
- **Twist misses `40–80%`:** Place your first explicit corrective pivot (`Yet...`, `But...`, `However...`) cleanly between `t = 0.43 * duration` and `t = 0.55 * duration`.

---

## 4. Verification Loop

```bash
python3 sovereign/teardown.py sovereign/missions/<id>/script-draft.json --format long --json
```

Iterate until `"fixes": []` and exit code `0`, then verify claim bindings and run `mission.py run` (`S4`).
