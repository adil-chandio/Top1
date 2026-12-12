#!/usr/bin/env python3
"""
proof.py — every claim in a script gets a paper, a date, a retraction check,
and (when an abstract is available + LLM configured) NLI entailment verification.

    python3 sovereign/proof.py claims.json                     # live
    python3 sovereign/proof.py claims.json --offline           # cache only, never guesses
    python3 sovereign/proof.py claims.json --json
    python3 sovereign/proof.py claims.json --retraction-dump rw.csv
    python3 sovereign/proof.py --template > claims.json

Data sources (waterfall):
  1. Local Retraction Watch dump (CSV/JSON) if provided via --retraction-dump
  2. OpenAlex (SOVEREIGN_OPENALEX_KEY or OPENALEX_API_KEY via ?api_key= + Bearer)
  3. Crossref (DOI metadata, update-to retraction relations, JATS abstract)
  4. Europe PMC REST API (abstractText by DOI)
  5. Semantic Scholar Graph API (abstract / TLDR by DOI)
  6. LLM NLI entailment check against retrieved abstract (SUPPORT / CONTRADICT / NOT_MENTION)

Verdicts, in order of severity:
    retracted     the paper has been withdrawn. Hard fail.
    contradicted  a DOI resolves to an unrelated paper, OR abstract contradicts claim.
    supported     resolved work matches citation (and NLI confirms if abstract available).
    weak          year off by >2, partial title match, OR abstract does not mention claim.
    not_found     nothing matched. Reword as hypothesis or cut.
    unknown       network failed and no cache entry exists. Never invents.

Exit: 0 all clear · 1 hard fail or unresolved claim · 2 bad input.
"""

import argparse
import csv
import html
import io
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
UA = "SOVEREIGN-proof/4.0 (research; mailto:sovereign@example.invalid)"
TIMEOUT = 10

HARD_FAIL = {"retracted", "contradicted"}
RESOLVE = {"not_found", "unknown", "weak"}
JATS_TAG = re.compile(r"<[^>]+>")
_MEM_CACHE = {}


def _cache_path(cache_dir, key):
    safe = re.sub(r"[^A-Za-z0-9._-]+", "_", key)[:120]
    return os.path.join(cache_dir, safe + ".json")


def fetch(url, cache_dir, key, offline=False, headers=None, retries=2):
    """Return (payload, meta). Never writes secret headers/params into cache keys."""
    mem_key = (cache_dir, key, offline)
    if mem_key in _MEM_CACHE:
        return _MEM_CACHE[mem_key]
    path = _cache_path(cache_dir, key)
    if offline:
        if os.path.exists(path):
            with open(path, encoding="utf-8") as fh:
                res = (json.load(fh), {"from": "cache", "offline": True})
                _MEM_CACHE[mem_key] = res
                return res
        return None, {"from": "none", "offline": True}

    req_headers = {"User-Agent": UA, "Accept": "application/json"}
    if headers:
        req_headers.update(headers)
    req = urllib.request.Request(url, headers=req_headers)
    last = None
    for attempt in range(max(retries, 1)):
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
                payload = json.load(r)
            os.makedirs(cache_dir, exist_ok=True)
            with open(path, "w", encoding="utf-8") as fh:
                json.dump(payload, fh)
            res = (payload, {"from": "live", "offline": False})
            _MEM_CACHE[mem_key] = res
            return res
        except urllib.error.HTTPError as e:
            if e.code == 404:
                res = (None, {"from": "live", "offline": False, "http": 404})
                _MEM_CACHE[mem_key] = res
                return res
            last = f"HTTP {e.code}"
            if e.code in (401, 403):
                last += " (auth — OpenAlex needs SOVEREIGN_OPENALEX_KEY)"
            if e.code in (429, 500, 502, 503):
                time.sleep(min(2 * (attempt + 1), 3))
                continue
            break
        except Exception as e:  # noqa: BLE001
            last = type(e).__name__
            if attempt + 1 < max(retries, 1):
                time.sleep(1)

    if os.path.exists(path):
        with open(path, encoding="utf-8") as fh:
            res = (json.load(fh), {"from": "cache", "offline": False, "error": last})
            _MEM_CACHE[mem_key] = res
            return res
    res = (None, {"from": "none", "offline": False, "error": last})
    _MEM_CACHE[mem_key] = res
    return res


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


def norm_doi(doi):
    d = (doi or "").strip().lower()
    d = re.sub(r"^https?://(dx\.)?doi\.org/", "", d)
    return d


def reconstruct_openalex_abstract(inv_idx):
    """Rebuild plain text from OpenAlex abstract_inverted_index dict."""
    if not isinstance(inv_idx, dict) or not inv_idx:
        return ""
    max_pos = -1
    pairs = []
    for word, positions in inv_idx.items():
        if not isinstance(positions, list):
            continue
        for pos in positions:
            if isinstance(pos, int) and pos >= 0:
                pairs.append((pos, str(word)))
                if pos > max_pos:
                    max_pos = pos
    if max_pos < 0:
        return ""
    tokens = [""] * (max_pos + 1)
    for pos, word in pairs:
        tokens[pos] = word
    return " ".join(t for t in tokens if t).strip()


def clean_abstract(text):
    if not text:
        return ""
    txt = html.unescape(JATS_TAG.sub(" ", str(text)))
    return " ".join(txt.split())


def load_retraction_dump(path):
    """Local Retraction Watch dump -> {normalized original-paper DOI: detail}."""
    out = {}
    with open(path, encoding="utf-8", errors="replace") as fh:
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
    if not raw.strip():
        return out
    reader = csv.DictReader(io.StringIO(raw))
    doi_col = None
    for c in reader.fieldnames or []:
        n = re.sub(r"[^a-z]", "", (c or "").lower())
        if "doi" in n and "retraction" not in n:
            doi_col = c
            break
    if doi_col is None:
        return out
    date_col = next((c for c in reader.fieldnames or [] if "date" in (c or "").lower()), None)
    reason_col = next(
        (c for c in reader.fieldnames or [] if "reason" in (c or "").lower() or "title" in (c or "").lower()),
        None,
    )
    for row in reader:
        nd = norm_doi(row.get(doi_col))
        if nd:
            out[nd] = {
                "source": "retraction-watch-dump",
                "date": (row.get(date_col) if date_col else None),
                "reason": (row.get(reason_col) if reason_col else None),
            }
    return out


# ------------------------------------------------------------------- resolvers

def _openalex_auth():
    key = (os.environ.get("SOVEREIGN_OPENALEX_KEY")
           or os.environ.get("OPENALEX_API_KEY") or "").strip()
    params = ["mailto=sovereign@example.invalid"]
    headers = {}
    if key:
        params.append(f"api_key={urllib.parse.quote(key)}")
        headers["Authorization"] = f"Bearer {key}"
    return "&".join(params), headers


def openalex_by_doi(doi, cache, offline):
    qs, headers = _openalex_auth()
    url = f"https://api.openalex.org/works/doi:{urllib.parse.quote(doi)}?{qs}"
    return fetch(url, cache, f"openalex_doi_{doi}", offline, headers=headers)


def openalex_search(title, cache, offline):
    qs, headers = _openalex_auth()
    q = urllib.parse.quote(title)
    url = f"https://api.openalex.org/works?search={q}&per-page=5&{qs}"
    return fetch(url, cache, f"openalex_search_{norm_title(title)}", offline, headers=headers)


def crossref_by_doi(doi, cache, offline):
    url = f"https://api.crossref.org/works/{urllib.parse.quote(doi)}"
    return fetch(url, cache, f"crossref_doi_{doi}", offline)


def europepmc_by_doi(doi, cache, offline):
    q = urllib.parse.quote(f'DOI:"{doi}"')
    url = f"https://www.ebi.ac.uk/europepmc/webservices/rest/search?query={q}&resultType=core&format=json"
    return fetch(url, cache, f"epmc_doi_{doi}", offline, retries=1)


def semanticscholar_by_doi(doi, cache, offline):
    url = (f"https://api.semanticscholar.org/graph/v1/paper/DOI:{urllib.parse.quote(doi)}"
           "?fields=title,year,abstract,tldr")
    return fetch(url, cache, f"s2_doi_{doi}", offline, retries=1)


def crossref_retraction(doi, cache, offline):
    payload, meta = crossref_by_doi(doi, cache, offline)
    if not payload:
        return None, meta
    msg = payload.get("message", {})
    for upd in msg.get("update-to", []) or []:
        if (upd.get("type") or "").lower() in (
            "retraction", "withdrawal", "removal", "expression_of_concern"
        ):
            return {"retracted": True, "by": upd.get("DOI"), "type": upd.get("type")}, meta
    return {"retracted": False}, meta


def gather_evidence_text(work, doi, cache, offline):
    """Collect abstract/TLDR text across OpenAlex -> Crossref -> EuropePMC -> Semantic Scholar."""
    ab = reconstruct_openalex_abstract(work.get("abstract_inverted_index"))
    if ab:
        return ab, "openalex_abstract"

    if doi:
        cr, _ = crossref_by_doi(doi, cache, offline)
        msg = (cr or {}).get("message") or {}
        cr_ab = clean_abstract(msg.get("abstract"))
        if cr_ab:
            return cr_ab, "crossref_abstract"

        epmc, emeta = europepmc_by_doi(doi, cache, offline)
        res = (((epmc or {}).get("resultList") or {}).get("result")) or []
        if res:
            ep_ab = clean_abstract(res[0].get("abstractText"))
            if ep_ab:
                return ep_ab, "europepmc_abstract"
        if not offline and emeta.get("error"):
            return "", None

        s2, _ = semanticscholar_by_doi(doi, cache, offline)
        if isinstance(s2, dict):
            s2_ab = clean_abstract(s2.get("abstract") or (s2.get("tldr") or {}).get("text"))
            if s2_ab:
                return s2_ab, "semanticscholar"

    return "", None


def entailment_check(claim_text, paper_title, abstract_text, llm_fn=None):
    """Run LLM NLI entailment against abstract text. Returns dict or None."""
    if not abstract_text or not claim_text:
        return None
    if llm_fn is None:
        sys.path.insert(0, HERE)
        import llm  # noqa: PLC0415
        if not llm.available():
            return None
        llm_fn = llm.chat_json

    prompt = (
        f"CLAIM:\n{claim_text}\n\n"
        f"PAPER TITLE: {paper_title}\n"
        f"ABSTRACT:\n{abstract_text[:2800]}\n\n"
        "Compare the CLAIM strictly against the ABSTRACT. Reply JSON only with keys:\n"
        '  "verdict": one of "SUPPORT" | "CONTRADICT" | "NOT_MENTION"\n'
        '  "quote": short verbatim phrase from abstract (or "")\n'
        '  "reason": 1 crisp sentence explaining why.'
    )
    try:
        ans = llm_fn(
            prompt,
            system="You are a strict scientific fact-checking NLI judge. Reply valid JSON only.",
            max_tokens=600,
            temperature=0.0,
        )
        v = str(ans.get("verdict") or "").upper().strip()
        if v in ("SUPPORT", "CONTRADICT", "NOT_MENTION"):
            return {
                "verdict": v,
                "quote": str(ans.get("quote") or "")[:200],
                "reason": str(ans.get("reason") or "")[:240],
            }
        return {"verdict": "SKIPPED", "error": f"invalid verdict field: {ans}"}
    except Exception as exc:  # noqa: BLE001
        return {"verdict": "SKIPPED", "error": str(exc)[:200]}


# ---------------------------------------------------------------------- verdict

def check_claim(claim, cache, offline, rw_dois=None, use_nli=True, llm_fn=None):
    cid = claim.get("id") or "?"
    out = {
        "id": cid,
        "text": claim.get("text", ""),
        "verdict": "unknown",
        "reason": None,
        "resolved": None,
        "retraction": None,
        "evidence_source": None,
        "nli": None,
        "checked_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": None,
        "notes": [],
    }
    doi = (claim.get("doi") or "").strip()
    title = (claim.get("title") or "").strip()
    year = claim.get("year")

    if not doi and not title:
        out["verdict"] = "not_found"
        out["reason"] = "missing_identifier"
        out["notes"].append("no doi and no title — nothing to check")
        return out

    # 0. Local Retraction Watch dump first
    if rw_dois and norm_doi(doi) in rw_dois:
        det = rw_dois[norm_doi(doi)]
        out["verdict"] = "retracted"
        out["reason"] = "retracted"
        out["source"] = "retraction-watch-dump"
        out["retraction"] = {"retracted": True, "by": det.get("reason"), "type": "retraction-watch-dump"}
        out["notes"].append(
            f"local Retraction Watch dump match ({det.get('date') or 'date unknown'}) — this line cannot ship"
        )
        return out

    work = None
    # 1. DOI path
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
                clean_404 = (meta.get("http") == 404 and cmeta.get("http") == 404)
                if clean_404:
                    out["verdict"] = "not_found"
                    out["reason"] = "doi_not_found"
                    out["notes"].append(f"DOI {doi} does not resolve at OpenAlex or Crossref")
                else:
                    out["verdict"] = "unknown"
                    out["reason"] = "offline_or_network_error"
                    reason = meta.get("error") or cmeta.get("error") or "no cache entry"
                    out["notes"].append(f"could not reach the APIs ({reason}) — unverified, not wrong")
                out["_meta"] = meta
                return out

    # 2. Title path
    if work is None and title:
        payload, meta = openalex_search(title, cache, offline)
        if not payload:
            out["verdict"] = "unknown" if meta.get("from") == "none" else "not_found"
            out["reason"] = "search_unavailable"
            out["notes"].append(f"search failed: {meta.get('error') or 'no results'}")
            out["_meta"] = meta
            return out
        results = payload.get("results") or []
        if not results:
            out["verdict"] = "not_found"
            out["reason"] = "title_not_found"
            out["notes"].append("no work matched the title")
            out["_meta"] = meta
            return out
        best = max(results, key=lambda w: title_overlap(title, w.get("title")))
        ov = title_overlap(title, best.get("title"))
        if ov < 0.5:
            out["verdict"] = "not_found"
            out["reason"] = "title_overlap_too_low"
            out["notes"].append(f"best title overlap {ov:.0%} — too weak to cite")
            out["_meta"] = meta
            return out
        work = best
        out["source"] = "openalex"

    resolved_title = work.get("title") or work.get("display_name") or ""
    resolved_year = work.get("publication_year")
    resolved_doi = (work.get("doi") or "").replace("https://doi.org/", "") or doi or None
    out["resolved"] = {"title": resolved_title, "year": resolved_year, "doi": resolved_doi}

    # 3. Retraction checks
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
        out["reason"] = "retracted"
        out["notes"].append("retraction on record — this line cannot ship")
        return out

    # 4. Metadata consistency check
    ov = title_overlap(title, resolved_title) if title else 1.0
    if doi and title and ov < 0.35:
        out["verdict"] = "contradicted"
        out["reason"] = "title_mismatch"
        out["notes"].append(f"DOI {doi} resolves to a different paper (overlap {ov:.0%})")
        return out

    year_gap = abs((year or resolved_year or 0) - (resolved_year or 0)) if (year and resolved_year) else 0
    if not title or ov >= 0.6:
        if year_gap <= 2:
            out["verdict"] = "supported"
        else:
            out["verdict"] = "weak"
            out["reason"] = "year_mismatch"
            out["notes"].append(f"year off by {year_gap} (cited {year}, paper {resolved_year})")
    else:
        out["verdict"] = "weak"
        out["reason"] = "partial_title_match"
        out["notes"].append(f"title overlap {ov:.0%} — citation does not match the claim")

    # 5. Abstract + NLI entailment check (non-blocking if abstract/LLM absent, except offline regression stability)
    if out["verdict"] == "supported":
        abstract_text, ev_src = gather_evidence_text(work, resolved_doi, cache, offline)
        out["evidence_source"] = ev_src
        if not abstract_text:
            out["reason"] = "metadata_only_no_abstract"
        elif use_nli and out["text"]:
            nli = entailment_check(out["text"], resolved_title, abstract_text, llm_fn=llm_fn)
            if nli and nli.get("verdict") in ("SUPPORT", "CONTRADICT", "NOT_MENTION"):
                out["nli"] = nli
                if nli["verdict"] == "CONTRADICT":
                    out["verdict"] = "contradicted"
                    out["reason"] = "nli_contradicted"
                    out["notes"].append(f"NLI contradicted by {ev_src}: {nli['reason']}")
                elif nli["verdict"] == "NOT_MENTION":
                    out["verdict"] = "weak"
                    out["reason"] = "nli_not_mentioned"
                    out["notes"].append(f"NLI unmentioned in {ev_src}: {nli['reason']}")
                else:
                    out["reason"] = "nli_supported"
                    out["notes"].append(f"NLI supported ({ev_src}): {nli['reason']}")
            else:
                out["reason"] = "abstract_present_nli_skipped"
                if nli and nli.get("error"):
                    out["nli_error"] = nli["error"]
        else:
            out["reason"] = "abstract_present_nli_disabled"

    if out["resolved"]["doi"]:
        out["notes"].append(f"checked {out['checked_at']} — retraction status is a snapshot, not a guarantee")
    return out


# ------------------------------------------------------------------------ main

TEMPLATE = [
    {"id": "c1", "text": "One factual sentence from the script.",
     "doi": "10.1016/j.cub.2020.11.011", "year": 2020},
    {"id": "c2", "text": "Another claim — cite the paper, not the news article.",
     "title": "Title if you do not have the DOI yet", "year": 2020},
]


def main(argv=None):
    ap = argparse.ArgumentParser(description="claim verification against OpenAlex + Crossref + NLI")
    ap.add_argument("claims", nargs="?", help="JSON array of claims")
    ap.add_argument("--offline", action="store_true", help="cache only, never touch the network")
    ap.add_argument("--no-nli", action="store_true", help="skip LLM NLI check even if abstract exists")
    ap.add_argument("--cache", default=DEFAULT_CACHE)
    ap.add_argument("--retraction-dump", default=None,
                    help="local Retraction Watch CSV/JSON dump for offline retraction checks")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--template", action="store_true", help="print a blank claims.json and exit")
    a = ap.parse_args(argv)

    if a.template:
        print(json.dumps(TEMPLATE, indent=1))
        return 0
    if not a.claims:
        ap.error("pass a claims.json file, or --template")

    try:
        with open(a.claims, encoding="utf-8") as fh:
            claims = json.load(fh)
        assert isinstance(claims, list)
    except Exception as e:  # noqa: BLE001
        print(f"error: bad claims file: {e}", file=sys.stderr)
        return 2

    rw_dois = None
    if a.retraction_dump:
        try:
            rw_dois = load_retraction_dump(a.retraction_dump)
        except Exception as e:  # noqa: BLE001
            print(f"error: bad retraction dump: {e}", file=sys.stderr)
            return 2

    results = [
        check_claim(c, a.cache, a.offline, rw_dois=rw_dois, use_nli=not a.no_nli)
        for c in claims
    ]
    hard = [r for r in results if r["verdict"] in HARD_FAIL]
    unresolved = [r for r in results if r["verdict"] in RESOLVE]

    summary = {
        "total": len(results),
        "supported": sum(1 for r in results if r["verdict"] == "supported"),
        "hard_fail": len(hard),
        "unresolved": len(unresolved),
        "offline": a.offline,
    }
    report = {"summary": summary, "claims": results}

    if a.json:
        print(json.dumps(report, indent=1))
    else:
        print(f"\nPROOF · {len(results)} claims · {a.cache}\n")
        for r in results:
            mark = {
                "supported": "OK  ", "weak": "WEAK", "not_found": "MISS",
                "retracted": "FAIL", "contradicted": "FAIL", "unknown": "????",
            }[r["verdict"]]
            print(f"  [{mark}] {r['id']}  {r['text'][:70]}")
            res = r.get("resolved")
            if res:
                print(f"         {res.get('year') or '?'}  {(res.get('title') or '')[:66]}")
                if res.get("doi"):
                    print(f"         doi:{res['doi']}")
            for n in r["notes"]:
                print(f"         - {n}")
        print()
        if hard:
            print(f"BLOCKED — {len(hard)} claim(s) cannot ship: {', '.join(r['id'] for r in hard)}")
        if unresolved:
            print(f"REVIEW  — {len(unresolved)} claim(s) unresolved or weak: {', '.join(r['id'] for r in unresolved)}")
        if not hard and not unresolved:
            print("ALL CLEAR — every claim resolves to an unretracted work.")
        print()

    return 1 if (hard or unresolved) else 0


if __name__ == "__main__":
    sys.exit(main())
