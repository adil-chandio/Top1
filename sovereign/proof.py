#!/usr/bin/env python3
"""
proof.py — every claim in a script gets a paper, a date, and a retraction check.

    python3 sovereign/proof.py claims.json                     # live (needs internet)
    python3 sovereign/proof.py claims.json --offline           # cache only, never guesses
    python3 sovereign/proof.py claims.json --json
    python3 sovereign/proof.py --template > claims.json

Claims file:
[
  {"id": "c1",
   "text": "The pup's fur and skin were still intact.",
   "doi": "10.1016/j.cub.2020.11.011",        # preferred
   "title": "Mummified Pleistocene gray wolf pup",   # fallback
   "year": 2020}
]

Verdicts, in order of severity:

    retracted     the paper has been withdrawn. The line cannot ship. Hard fail.
    contradicted  a DOI was given and it resolves to something unrelated.
    supported     the DOI (or title+year match) resolves to the cited work, and
                  no retraction is on record as of the check date.
    weak          a match was found but the year is off by >2, or the title only
                  partly matches. Reword as a hypothesis or tighten the citation.
    not_found     nothing matched. Reword as hypothesis or cut.
    unknown       the network failed and there was no cache. We never invent.

Exit: 0 all clear · 1 at least one hard fail or unresolved claim · 2 bad input.

Data sources: OpenAlex, Crossref.
  ⚠ OpenAlex has required an API key since 2026-02-13 (free tier, small quota;
    a work/doi lookup costs 1×, a search costs ~10×). Set SOVEREIGN_OPENALEX_KEY
    in the environment for live runs. Without it, live OpenAlex calls fail with
    HTTP 401/403 and claims fall back to Crossref + cache — honestly labelled.

Optional local Retraction Watch dump (open data, hosted by Crossref):

    python3 sovereign/proof.py claims.json --retraction-dump rw.csv

The dump (CSV with an original-paper-DOI column, or a JSON list of DOIs) makes
retraction checks complete even fully offline — a claim cleared last month can
rot, and the dump is what catches it.
"""

import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_CACHE = os.path.join(HERE, "data", "proof-cache")
UA = "SOVEREIGN-proof/3.0 (research; mailto:sovereign@example.invalid)"
TIMEOUT = 20

HARD_FAIL = {"retracted", "contradicted"}
RESOLVE = {"not_found", "unknown", "weak"}


# ---------------------------------------------------------------- http + cache

def _cache_path(cache_dir, key):
    safe = re.sub(r"[^A-Za-z0-9._-]+", "_", key)[:120]
    return os.path.join(cache_dir, safe + ".json")


def fetch(url, cache_dir, key, offline=False):
    """Return (payload, meta). meta['stale'] tells the caller it came from disk."""
    path = _cache_path(cache_dir, key)
    if offline:
        if os.path.exists(path):
            with open(path) as fh:
                return json.load(fh), {"from": "cache", "offline": True}
        return None, {"from": "none", "offline": True}

    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    last = None
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
                payload = json.load(r)
            os.makedirs(cache_dir, exist_ok=True)
            with open(path, "w") as fh:
                json.dump(payload, fh)
            return payload, {"from": "live", "offline": False}
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None, {"from": "live", "offline": False, "http": 404}
            last = f"HTTP {e.code}"
            if e.code in (401, 403):
                last += " (auth — OpenAlex needs SOVEREIGN_OPENALEX_KEY since 2026-02-13)"
            if e.code in (429, 500, 502, 503):
                time.sleep(2 * (attempt + 1))
                continue
            break
        except Exception as e:  # DNS, TLS, timeout
            last = type(e).__name__
            time.sleep(1 + attempt)

    if os.path.exists(path):
        with open(path) as fh:
            return json.load(fh), {"from": "cache", "offline": False, "error": last}
    return None, {"from": "none", "offline": False, "error": last}


def norm_title(s):
    s = (s or "").lower()
    s = re.sub(r"\(.*?\)", " ", s)
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    return " ".join(s.split())


def title_overlap(a, b):
    A, B = set(norm_title(a).split()), set(norm_title(b).split())
    if not A or not B:
        return 0.0
    return len(A & B) / min(len(A), len(B))


# ------------------------------------------------------------------- resolvers

def _openalex_params():
    """OpenAlex requires api_key since 2026-02-13; mailto keeps the polite pool."""
    p = "mailto=sovereign@example.invalid"
    key = (os.environ.get("SOVEREIGN_OPENALEX_KEY") or "").strip()
    if key:
        p += "&api_key=" + urllib.parse.quote(key)
    return p


def norm_doi(doi):
    d = (doi or "").strip().lower()
    d = re.sub(r"^https?://(dx\.)?doi\.org/", "", d)
    return d


def load_retraction_dump(path):
    """Local Retraction Watch dump -> {normalized original-paper DOI: detail}.

    Accepts the Crossref-hosted CSV (any column whose name looks like an
    original-paper DOI) or a plain JSON list of DOI strings. Every row is a
    hard-fail match: the cited paper has a retraction on record.
    """
    out = {}
    with open(path) as fh:
        raw = fh.read()
    if path.lower().endswith(".json"):
        data = json.loads(raw)
        rows = data if isinstance(data, list) else data.get("dois", [])
        for d in rows:
            if isinstance(d, str) and norm_doi(d):
                out[norm_doi(d)] = {"source": "retraction-watch-dump", "date": None, "reason": None}
            elif isinstance(d, dict):
                nd = norm_doi(d.get("doi") or d.get("original_paper_doi"))
                if nd:
                    out[nd] = {"source": "retraction-watch-dump",
                               "date": d.get("date"), "reason": d.get("reason")}
        return out
    # CSV — find the original-paper DOI column, never the retraction's own DOI.
    import csv as _csv
    import io as _io
    if not raw.strip():
        return out
    reader = _csv.DictReader(_io.StringIO(raw))
    doi_col = None
    for c in reader.fieldnames or []:
        n = re.sub(r"[^a-z]", "", (c or "").lower())
        if "doi" in n and "retraction" not in n:
            doi_col = c
            break
    if doi_col is None:
        return out
    date_col = next((c for c in reader.fieldnames or [] if "date" in (c or "").lower()), None)
    reason_col = next((c for c in reader.fieldnames or [] if "reason" in (c or "").lower() or "title" in (c or "").lower()), None)
    for row in reader:
        nd = norm_doi(row.get(doi_col))
        if nd:
            out[nd] = {"source": "retraction-watch-dump",
                       "date": (row.get(date_col) if date_col else None),
                       "reason": (row.get(reason_col) if reason_col else None)}
    return out


def openalex_by_doi(doi, cache, offline):
    url = f"https://api.openalex.org/works/doi:{urllib.parse.quote(doi)}?{_openalex_params()}"
    return fetch(url, cache, f"openalex_doi_{doi}", offline)


def openalex_search(title, cache, offline):
    # ID-first discipline: this search path runs only when no DOI exists, and a
    # search costs ~10× a record lookup on the OpenAlex free tier. Keep it to one.
    q = urllib.parse.quote(title)
    url = f"https://api.openalex.org/works?search={q}&per-page=5&{_openalex_params()}"
    return fetch(url, cache, f"openalex_search_{norm_title(title)}", offline)


def crossref_by_doi(doi, cache, offline):
    url = f"https://api.crossref.org/works/{urllib.parse.quote(doi)}"
    return fetch(url, cache, f"crossref_doi_{doi}", offline)


def crossref_retraction(doi, cache, offline):
    """Crossref records retractions as update-to relations on the original work."""
    payload, meta = crossref_by_doi(doi, cache, offline)
    if not payload:
        return None, meta
    msg = payload.get("message", {})
    for upd in msg.get("update-to", []) or []:
        if (upd.get("type") or "").lower() in ("retraction", "withdrawal", "removal"):
            return {"retracted": True, "by": upd.get("DOI"), "type": upd.get("type")}, meta
    return {"retracted": False}, meta


# ---------------------------------------------------------------------- verdict

def check_claim(claim, cache, offline, rw_dois=None):
    cid = claim.get("id") or "?"
    out = {
        "id": cid,
        "text": claim.get("text", ""),
        "verdict": "unknown",
        "resolved": None,
        "retraction": None,
        "checked_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": None,
        "notes": [],
    }
    doi = (claim.get("doi") or "").strip()
    title = (claim.get("title") or "").strip()
    year = claim.get("year")

    if not doi and not title:
        out["verdict"] = "not_found"
        out["notes"].append("no doi and no title — nothing to check")
        return out

    # 0. Local Retraction Watch dump first — it settles the question even when
    #    the network is dead, and a dump match is a hard fail regardless.
    if rw_dois and norm_doi(doi) in rw_dois:
        det = rw_dois[norm_doi(doi)]
        out["verdict"] = "retracted"
        out["source"] = "retraction-watch-dump"
        out["retraction"] = {"retracted": True, "by": det.get("reason"), "type": "retraction-watch-dump"}
        out["notes"].append(
            f"local Retraction Watch dump match ({det.get('date') or 'date unknown'}) — this line cannot ship")
        return out

    work = None
    # 1. DOI path — the only path that can produce 'supported' with certainty
    if doi:
        payload, meta = openalex_by_doi(doi, cache, offline)
        if payload:
            work = payload
            out["source"] = "openalex"
        else:
            cr, cmeta = crossref_by_doi(doi, cache, offline)
            if cr:
                m = cr.get("message", {})
                work = {
                    "title": (m.get("title") or [""])[0],
                    "publication_year": (m.get("issued", {}).get("date-parts") or [[None]])[0][0],
                    "is_retracted": None,
                }
                out["source"] = "crossref"
                meta = cmeta
            else:
                # A broken network must never be reported as a bad citation.
                # Only a clean 404 from a live fetch means "this DOI is not real".
                clean_404 = (meta.get("http") == 404 and cmeta.get("http") == 404)
                if clean_404:
                    out["verdict"] = "not_found"
                    out["notes"].append(f"DOI {doi} does not resolve at OpenAlex or Crossref")
                else:
                    out["verdict"] = "unknown"
                    reason = meta.get("error") or cmeta.get("error") or "no cache entry"
                    out["notes"].append(f"could not reach the APIs ({reason}) — unverified, not wrong")
                out["_meta"] = meta
                return out

    # 2. Title path
    if work is None and title:
        payload, meta = openalex_search(title, cache, offline)
        if not payload:
            out["verdict"] = "unknown" if meta.get("from") == "none" else "not_found"
            out["notes"].append(f"search failed: {meta.get('error') or 'no results'}")
            out["_meta"] = meta
            return out
        results = payload.get("results") or []
        if not results:
            out["verdict"] = "not_found"
            out["notes"].append("no work matched the title")
            out["_meta"] = meta
            return out
        best = max(results, key=lambda w: title_overlap(title, w.get("title")))
        ov = title_overlap(title, best.get("title"))
        if ov < 0.5:
            out["verdict"] = "not_found"
            out["notes"].append(f"best title overlap {ov:.0%} — too weak to cite")
            out["_meta"] = meta
            return out
        work = best
        out["source"] = "openalex"

    resolved_title = work.get("title") or work.get("display_name") or ""
    resolved_year = work.get("publication_year")
    resolved_doi = (work.get("doi") or "").replace("https://doi.org/", "") or doi or None
    out["resolved"] = {"title": resolved_title, "year": resolved_year, "doi": resolved_doi}

    # 3. Retraction — local dump, then OpenAlex flag, then Crossref relations
    retracted = bool(work.get("is_retracted"))
    retr_detail = {"retracted": retracted, "by": None, "type": None}
    if resolved_doi and rw_dois and norm_doi(resolved_doi) in rw_dois:
        det = rw_dois[norm_doi(resolved_doi)]
        retr_detail = {"retracted": True, "by": det.get("reason"), "type": "retraction-watch-dump"}
        retracted = True
        out["notes"].append("local Retraction Watch dump match")
    if resolved_doi:
        cr_retr, _ = crossref_retraction(resolved_doi, cache, offline)
        if cr_retr and cr_retr.get("retracted"):
            retr_detail = cr_retr
            retracted = True
    out["retraction"] = retr_detail

    if retracted:
        out["verdict"] = "retracted"
        out["notes"].append("retraction on record — this line cannot ship")
        return out

    # 4. Supported vs weak. A DOI that resolves to an unrelated paper is a
    #    mis-citation, which is worse than a missing one.
    ov = title_overlap(title, resolved_title) if title else 1.0
    if doi and title and ov < 0.35:
        out["verdict"] = "contradicted"
        out["notes"].append(f"DOI {doi} resolves to a different paper (overlap {ov:.0%})")
        return out
    year_gap = abs((year or resolved_year or 0) - (resolved_year or 0)) if (year and resolved_year) else 0
    if not title or ov >= 0.6:
        if year_gap <= 2:
            out["verdict"] = "supported"
        else:
            out["verdict"] = "weak"
            out["notes"].append(f"year off by {year_gap} (cited {year}, paper {resolved_year})")
    else:
        out["verdict"] = "weak"
        out["notes"].append(f"title overlap {ov:.0%} — citation does not match the claim")

    if out["resolved"]["doi"]:
        out["notes"].append(f"checked {out['checked_at']} — retraction status is a snapshot, not a guarantee")
    return out


# ------------------------------------------------------------------------ main

TEMPLATE = [
    {"id": "c1", "text": "one sentence of narration",
     "doi": "10.xxxx/xxxxx", "title": "", "year": 2020}
]


def main(argv=None):
    ap = argparse.ArgumentParser(description="verify every claim against the literature")
    ap.add_argument("claims", nargs="?", help="claims JSON file")
    ap.add_argument("--cache", default=DEFAULT_CACHE)
    ap.add_argument("--offline", action="store_true", help="cache only; never guess")
    ap.add_argument("--retraction-dump", default="",
                    help="local Retraction Watch dump (CSV or JSON) — offline retraction truth")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--template", action="store_true")
    a = ap.parse_args(argv)

    if a.template:
        print(json.dumps(TEMPLATE, indent=2))
        return 0
    if not a.claims:
        ap.error("claims file required (or use --template)")

    rw_dois = None
    if a.retraction_dump:
        try:
            rw_dois = load_retraction_dump(a.retraction_dump)
        except Exception as e:
            print(f"error: cannot read retraction dump {a.retraction_dump}: {e}", file=sys.stderr)
            return 2

    try:
        with open(a.claims) as fh:
            claims = json.load(fh)
    except Exception as e:
        print(f"error: cannot read {a.claims}: {e}", file=sys.stderr)
        return 2
    if isinstance(claims, dict):
        claims = claims.get("claims", [])
    if not isinstance(claims, list) or not claims:
        print("error: expected a non-empty list of claims", file=sys.stderr)
        return 2

    results = [check_claim(c, a.cache, a.offline, rw_dois) for c in claims]
    hard = [r for r in results if r["verdict"] in HARD_FAIL]
    soft = [r for r in results if r["verdict"] in RESOLVE]

    if a.json:
        print(json.dumps({"claims": results,
                          "summary": {"total": len(results), "hard_fail": len(hard),
                                      "unresolved": len(soft)}}, indent=2))
        return 1 if (hard or soft) else 0

    print()
    print(f"PROOF · {len(results)} claims · {a.cache}")
    print()
    for r in results:
        mark = {"supported": "OK  ", "weak": "WEAK", "not_found": "MISS",
                "retracted": "FAIL", "contradicted": "FAIL", "unknown": "????"}[r["verdict"]]
        print(f"  [{mark}] {r['id']}  {r['text'][:70]}")
        if r["resolved"]:
            y = r["resolved"].get("year") or "----"
            print(f"         {y}  {r['resolved']['title'][:66]}")
            if r["resolved"].get("doi"):
                print(f"         doi:{r['resolved']['doi']}")
        for n in r["notes"]:
            print(f"         - {n}")
    print()
    if hard:
        print(f"BLOCKED — {len(hard)} claim(s) cannot ship: " + ", ".join(r["id"] for r in hard))
    if soft:
        print(f"REVIEW  — {len(soft)} claim(s) unresolved or weak: " + ", ".join(r["id"] for r in soft))
    if not hard and not soft:
        print("CLEAR — every claim resolves, no retraction on record.")
    print()
    return 1 if (hard or soft) else 0


if __name__ == "__main__":
    sys.exit(main())
