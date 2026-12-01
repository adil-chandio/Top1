# SOVEREIGN — a separate space

**Status:** isolated. Nothing here touches the production studio.

This folder is its own world: research, psychology and packaging decisions. It has no imports from, no writes into, and no knowledge of `tools/monarch-v6-imax-sdk/`, `tools/director-producer-os/`, or any render pipeline. The studio can be deleted tomorrow and SOVEREIGN keeps working.

---

## 1. The boundary law

| Rule | Enforcement |
|---|---|
| No `import` / `require` from studio code | `tests/test_isolation.py` fails the build |
| No path string pointing into `tools/` | same test |
| No writes outside `sovereign/` | same test + code review |
| Studio never writes into `sovereign/` | one-way door, see §3 |
| No shared config, no shared state, no shared secrets | separate workflow, separate data |

A test that cannot fail a build is not a boundary. Run it:

```bash
python3 sovereign/tests/test_isolation.py      # exit 0 = isolated
```

---

## 2. What is in here

```
sovereign/
  DESIGN.md                    the five engines, the psychology model, the gates
  recon_score.py               arbitrage scorer — stdlib only, no dependencies
  data/
    candidates.sample.json     the six anchor candidates (calibration set)
    formats/                   radar output, one file per day  (phase 2)
  out/                         handoff briefs for production       (only exit)
  tests/
    test_isolation.py          the boundary test
```

**Use it:**

```bash
python3 sovereign/recon_score.py sovereign/data/candidates.sample.json
python3 sovereign/recon_score.py sovereign/data/candidates.sample.json --explain
python3 sovereign/recon_score.py sovereign/data/candidates.sample.json --json
```

Exit `0` = at least one candidate cleared every gate. Exit `1` = nothing worth making this cycle. **An empty slate is a real answer.**

---

## 3. The one-way door

SOVEREIGN's only output that leaves this folder is a **brief file**:

```
sovereign/out/<date>-<slug>.brief.json
```

It contains: the idea, the format, the question, the trigger scores, the gates passed, the sources, and the claim-confidence figure. It contains **no camera, no shot list, no palette, no scene code**.

Production may read that file. Production may ignore it. Production never writes back into `sovereign/`, and SOVEREIGN never assumes a film was made.

```
SOVEREIGN  ──brief──▶  (studio, separate repo area)
    ▲                        │
    └────── nothing ◀─────────┘
```

That is deliberate: the moment a research agent starts optimising for what the renderer finds convenient, it stops finding the awkward ideas that actually travel.

---

## 4. What this division is for

Not to make videos. To find, before anyone else, the **format gap** where a proven idea has not yet been told in a new visual language — and to put five ranked choices in front of the owner once a week.

One line: **proven idea × new format ÷ clone risk = arbitrage.**

Full model: [`DESIGN.md`](DESIGN.md).

---

## 5. Honesty rules

1. Every number is fetched, or `null`. Nothing is estimated to look impressive.
2. A trend claim needs a date and a source or it does not enter the slate.
3. Safety vetoes are absolute: `disgust_bait`, `pest_filth`, `fake_found_footage`, `gore`, `shock_for_shock`.
4. If the radar finds nothing, the slate says **"no gap this cycle"**. Padding a slate costs a channel its trust.
