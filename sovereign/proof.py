#!/usr/bin/env python3
"""
proof.py — every claim in a script gets a paper, a date, a retraction check,
and multi-stage evidence verification (Abstract -> Full-Text OA XML -> NLI).

    python3 sovereign/proof.py claims.json                     # live
    python3 sovereign/proof.py claims.json --offline           # cache only, never guesses
    python3 sovereign/proof.py claims.json --json
    python3 sovereign/proof.py claims.json --sync-rw           # sync Crossref Retraction Watch CSV
    python3 sovereign/proof.py claims.json --nli-backend local # optional local HHEM/DeBERTa NLI

Evidence Waterfall (Phase 2):
  1. Local Retraction Watch dump (--retraction-dump or --sync-rw 7-day cache)
  2. OpenAlex (SOVEREIGN_OPENALEX_KEY / OPENALEX_API_KEY via ?api_key= + Bearer)
  3. Crossref (DOI metadata, update-to retraction relations, JATS abstract)
  4. Europe PMC REST API (abstractText + pmcid/pmid)
  5. PubMed NCBI E-utilities efetch (abstract XML by PMID)
  6. Semantic Scholar Graph API (abstract / TLDR by DOI)
  7. Deep-dive escalation if abstract gives NOT_MENTION:
     Unpaywall OA lookup + Europe PMC fullTextXML / NCBI PMC efetch ->
     top claim-matching passages -> NLI re-verification!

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
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_CACHE = os.path.join(HERE, "data", "proof-cache")
UA = "SOVEREIGN-proof/4.2 (research; mailto:sovereign@example.invalid)"
TIMEOUT = 12

HARD_FAIL = {"retracted", "contradicted"}
RESOLVE = {"not_found", "unknown", "weak"}
JATS_TAG = re.compile(r"<[^>]+>")
STOP_TOKENS = set("the a an in on at to for from by with and or but is are was were be been her his its she he they this that".split())
_MEM_CACHE = {}
_LOCAL_NLI_MODEL = None


def _cache_path(cache_dir, key, ext="json"):
    safe = re.sub(r"[^A-Za-z0-9._-]+", "_", key)[:120]
    return os.path.join(cache_dir, f"{safe}.{ext}")


def _fetch_raw(url, cache_dir, key, offline=False, headers=None, retries=2, as_json=True, ext="json", timeout=TIMEOUT):
    mem_key = (cache_dir, key, offline, ext)
    if mem_key in _MEM_CACHE:
        return _MEM_CACHE[mem_key]
    path = _cache_path(cache_dir, key, ext=ext)
    if offline:
        if os.path.exists(path):
            with open(path, encoding="utf-8", errors="replace") as fh:
                payload = json.load(fh) if as_json else fh.read()
                res = (payload, {"from": "cache", "offline": True})
                _MEM_CACHE[mem_key] = res
                return res
        return None, {"from": "none", "offline": True}

    req_headers = {"User-Agent": UA, "Accept": "application/json" if as_json else "application/xml, text/plain"}
    if headers:
        req_headers.update(headers)
    req = urllib.request.Request(url, headers=req_headers)
    last = None
    for attempt in range(max(retries, 1)):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                raw_txt = r.read().decode("utf-8", "replace")
            payload = json.loads(raw_txt) if as_json else raw_txt
            os.makedirs(cache_dir, exist_ok=True)
            with open(path, "w", encoding="utf-8") as fh:
                if as_json:
                    json.dump(payload, fh)
                else:
                    fh.write(raw_txt)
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
        with open(path, encoding="utf-8", errors="replace") as fh:
            payload = json.load(fh) if as_json else fh.read()
            res = (payload, {"from": "cache", "offline": False, "error": last})
            _MEM_CACHE[mem_key] = res
            return res
    res = (None, {"from": "none", "offline": False, "error": last})
    _MEM_CACHE[mem_key] = res
    return res


def fetch(url, cache_dir, key, offline=False, headers=None, retries=2):
    return _fetch_raw(url, cache_dir, key, offline=offline, headers=headers, retries=retries, as_json=True, ext="json")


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


def extract_relevant_passages(claim_text, full_text, max_chars=3600):
    """Select sentences/paragraphs in full text that carry claim entities."""
    if not full_text:
        return ""
    if len(full_text) <= max_chars:
        return full_text

    claim_toks = {
        w for w in re.findall(r"[a-z0-9]{3,}", (claim_text or "").lower())
        if w not in STOP_TOKENS
    }
    chunks = re.split(r"(?<=[.!?])\s+|\n{2,}", full_text)
    scored = []
    for i, ch in enumerate(chunks):
        s = ch.strip()
        if len(s) < 20:
            continue
        toks = set(re.findall(r"[a-z0-9]{3,}", s.lower()))
        overlap = len(claim_toks & toks)
        # Keep adjacent sentence context when overlap > 0
        scored.append((overlap, i, s))

    scored.sort(key=lambda x: (-x[0], x[1]))
    picked_idx = set()
    budget = 0
    for ov, i, s in scored:
        if ov == 0 and picked_idx:
            break
        for j in (i - 1, i, i + 1):
            if 0 <= j < len(chunks) and j not in picked_idx:
                cand = chunks[j].strip()
                if cand and budget + len(cand) + 1 <= max_chars:
                    picked_idx.add(j)
                    budget += len(cand) + 1
        if budget >= max_chars:
            break

    if not picked_idx:
        return full_text[:max_chars]
    return " ".join(chunks[j].strip() for j in sorted(picked_idx) if chunks[j].strip())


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
                    out[nd] = {
                        "source": "retraction-watch-dump",
                        "date": d.get("date"),
                        "reason": d.get("reason"),
                    }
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


def sync_retraction_watch(_cache_dir=None, max_age_days=7):
    """Download/refresh Crossref-hosted Retraction Watch CSV (cached outside repo)."""
    tmp_dir = os.environ.get("RUNNER_TEMP") or tempfile.gettempdir()
    os.makedirs(tmp_dir, exist_ok=True)
    csv_path = os.path.join(tmp_dir, "sovereign_retraction_watch_live.csv")
    if os.path.exists(csv_path):
        age_s = time.time() - os.path.getmtime(csv_path)
        if age_s < max_age_days * 86400 and os.path.getsize(csv_path) > 1000:
            return load_retraction_dump(csv_path)
    url = "https://api.labs.crossref.org/data/retractionwatch?mailto=sovereign@example.invalid"
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            data = r.read()
        if len(data) > 1000:
            with open(csv_path, "wb") as fh:
                fh.write(data)
            return load_retraction_dump(csv_path)
    except Exception:  # noqa: BLE001
        if os.path.exists(csv_path):
            return load_retraction_dump(csv_path)
    return {}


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


def _clean_jats_xml(xml_txt):
    """Extract clean title/abstract/body paragraphs from JATS XML, stripping metadata and back-matter."""
    if not xml_txt:
        return ""
    cleaned = xml_txt
    for pat in (
        r"<back\b[^>]*>.*?</back>",
        r"<ref-list\b[^>]*>.*?</ref-list>",
        r"<journal-meta\b[^>]*>.*?</journal-meta>",
        r"<contrib-group\b[^>]*>.*?</contrib-group>",
        r"<aff\b[^>]*>.*?</aff>",
        r"<article-categories\b[^>]*>.*?</article-categories>",
        r"<subj-group\b[^>]*>.*?</subj-group>",
        r"<funding-group\b[^>]*>.*?</funding-group>",
        r"<author-notes\b[^>]*>.*?</author-notes>",
        r"<permissions\b[^>]*>.*?</permissions>",
        r"<counts\b[^>]*>.*?</counts>",
    ):
        cleaned = re.sub(pat, " ", cleaned, flags=re.S | re.I)
    block_broken = re.sub(r"</(?:p|title|sec|abstract|article-title|td|th|li|caption|fig)\s*>", "\n\n", cleaned, flags=re.I)
    txt = html.unescape(JATS_TAG.sub(" ", block_broken))
    lines = [" ".join(ln.split()) for ln in txt.splitlines()]
    return "\n\n".join(ln for ln in lines if ln)


def europepmc_fulltext(pmcid, cache, offline):
    if not pmcid:
        return "", None
    url = f"https://www.ebi.ac.uk/europepmc/webservices/rest/{urllib.parse.quote(pmcid)}/fullTextXML"
    xml_txt, _meta = _fetch_raw(
        url, cache, f"epmc_full_{pmcid}", offline=offline, retries=1, as_json=False, ext="xml", timeout=25
    )
    if xml_txt:
        return _clean_jats_xml(xml_txt), f"europepmc_fulltext:{pmcid}"
    return "", None


def ncbi_pmc_fulltext(pmcid, cache, offline):
    digits = re.sub(r"\D", "", str(pmcid or ""))
    if not digits:
        return "", None
    url = f"https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id={digits}&retmode=xml"
    xml_txt, _meta = _fetch_raw(
        url, cache, f"ncbi_pmc_full_{pmcid}", offline=offline, retries=1, as_json=False, ext="xml", timeout=25
    )
    if xml_txt and "<body" in xml_txt.lower():
        return _clean_jats_xml(xml_txt), f"ncbi_pmc_fulltext:PMC{digits}"
    return "", None


def plos_fulltext(doi, cache, offline):
    if not doi or not doi.lower().startswith("10.1371/"):
        return "", None
    url = f"https://journals.plos.org/plosgenetics/article/file?id={urllib.parse.quote(doi)}&type=manuscript"
    xml_txt, _meta = _fetch_raw(
        url, cache, f"plos_full_{doi}", offline=offline, retries=1, as_json=False, ext="xml", timeout=25
    )
    if xml_txt and "<body" in xml_txt.lower():
        return _clean_jats_xml(xml_txt), f"plos_fulltext:{doi}"
    return "", None


def pubmed_by_pmid(pmid, cache, offline):
    if not pmid:
        return "", None
    url = f"https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id={urllib.parse.quote(str(pmid))}&retmode=xml"
    xml_txt, _ = _fetch_raw(url, cache, f"pubmed_xml_{pmid}", offline=offline, retries=1, as_json=False, ext="xml")
    if xml_txt:
        ab_blocks = re.findall(r"<AbstractText[^>]*>(.*?)</AbstractText>", xml_txt, re.S)
        if ab_blocks:
            return clean_abstract(" ".join(ab_blocks)), f"pubmed:{pmid}"
    return "", None


def unpaywall_by_doi(doi, cache, offline):
    url = f"https://api.unpaywall.org/v2/{urllib.parse.quote(doi)}?email=sovereign@example.invalid"
    return fetch(url, cache, f"unpaywall_doi_{doi}", offline, retries=1)


def semanticscholar_by_doi(doi, cache, offline):
    url = (
        f"https://api.semanticscholar.org/graph/v1/paper/DOI:{urllib.parse.quote(doi)}"
        "?fields=title,year,abstract,tldr"
    )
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


def _normalize_pmcid(raw):
    s = str(raw or "").strip()
    if not s:
        return ""
    if s.startswith("http"):
        s = s.rstrip("/").split("/")[-1]
    m = re.match(r"^(?:PMC)?(\d+)$", s, re.I)
    if m:
        return f"PMC{m.group(1)}"
    return s.upper() if s.lower().startswith("pmc") else s


def _extract_oa_ids(work, epmc_rec):
    ids = (work or {}).get("ids") or {}
    pmid = (epmc_rec or {}).get("pmid") or ids.get("pmid") or ""
    if isinstance(pmid, str) and pmid.startswith("http"):
        pmid = pmid.rstrip("/").split("/")[-1]
    pmcid = _normalize_pmcid((epmc_rec or {}).get("pmcid") or ids.get("pmcid") or "")
    return str(pmid or "").strip(), pmcid


def gather_evidence_text(work, doi, cache, offline):
    """Collect (abstract_text, source, extra_meta) across OpenAlex -> Crossref -> EuropePMC -> PubMed -> S2."""
    epmc_rec = None
    net_dead = False

    ab = reconstruct_openalex_abstract(work.get("abstract_inverted_index"))
    if ab:
        pmid, pmcid = _extract_oa_ids(work, None)
        return ab, "openalex_abstract", {"pmid": pmid, "pmcid": pmcid}

    if doi:
        cr, _ = crossref_by_doi(doi, cache, offline)
        msg = (cr or {}).get("message") or {}
        cr_ab = clean_abstract(msg.get("abstract"))
        if cr_ab:
            pmid, pmcid = _extract_oa_ids(work, None)
            return cr_ab, "crossref_abstract", {"pmid": pmid, "pmcid": pmcid}

        epmc, emeta = europepmc_by_doi(doi, cache, offline)
        res = (((epmc or {}).get("resultList") or {}).get("result")) or []
        if res:
            epmc_rec = res[0]
            ep_ab = clean_abstract(epmc_rec.get("abstractText"))
            pmid, pmcid = _extract_oa_ids(work, epmc_rec)
            if ep_ab:
                return ep_ab, "europepmc_abstract", {"pmid": pmid, "pmcid": pmcid}
        elif not offline and emeta.get("error"):
            net_dead = True

        pmid, pmcid = _extract_oa_ids(work, epmc_rec)
        if pmid and not net_dead:
            pm_ab, pm_src = pubmed_by_pmid(pmid, cache, offline)
            if pm_ab:
                return pm_ab, pm_src, {"pmid": pmid, "pmcid": pmcid}

        if not net_dead:
            s2, _ = semanticscholar_by_doi(doi, cache, offline)
            if isinstance(s2, dict):
                s2_ab = clean_abstract(s2.get("abstract") or (s2.get("tldr") or {}).get("text"))
                if s2_ab:
                    return s2_ab, "semanticscholar", {"pmid": pmid, "pmcid": pmcid}

    pmid, pmcid = _extract_oa_ids(work, epmc_rec)
    return "", None, {"pmid": pmid, "pmcid": pmcid}


def gather_fulltext_deep_dive(doi, extra_meta, cache, offline):
    """Fetch OA full text via Europe PMC fullTextXML or Unpaywall when abstract says NOT_MENTION."""
    pmcid = (extra_meta or {}).get("pmcid") or ""
    if not pmcid and doi and not offline:
        upw, _ = unpaywall_by_doi(doi, cache, offline)
        if isinstance(upw, dict):
            for loc in [upw.get("best_oa_location") or {}] + list(upw.get("oa_locations") or []):
                url = str(loc.get("url") or loc.get("url_for_landing_page") or "")
                m = re.search(r"(PMC\d+)", url, re.I)
                if m:
                    pmcid = m.group(1).upper()
                    break
    if pmcid:
        ft, src = europepmc_fulltext(pmcid, cache, offline)
        if ft:
            return ft, src
        ft, src = ncbi_pmc_fulltext(pmcid, cache, offline)
        if ft:
            return ft, src
    if doi:
        ft, src = plos_fulltext(doi, cache, offline)
        if ft:
            return ft, src
    return "", None


def local_nli_check(claim_text, evidence_text):
    """Optional offline NLI via locally cached transformers CrossEncoder / HHEM."""
    global _LOCAL_NLI_MODEL  # noqa: PLW0603
    try:
        from sentence_transformers import CrossEncoder  # noqa: PLC0415
        if _LOCAL_NLI_MODEL is None:
            _LOCAL_NLI_MODEL = CrossEncoder(
                "cross-encoder/nli-deberta-v3-small",
                local_files_only=True,
            )
        scores = _LOCAL_NLI_MODEL.predict([(evidence_text[:1800], claim_text)])[0]
        # Label order for nli-deberta-v3: contradiction=0, entailment=1, neutral=2
        idx = int(max(range(len(scores)), key=lambda i: scores[i]))
        label_map = {0: "CONTRADICT", 1: "SUPPORT", 2: "NOT_MENTION"}
        v = label_map.get(idx, "NOT_MENTION")
        return {
            "verdict": v,
            "quote": "",
            "reason": f"local nli-deberta-v3-small score={[round(float(x), 3) for x in scores]}",
        }
    except Exception:  # noqa: BLE001
        return None


def entailment_check(claim_text, paper_title, evidence_text, llm_fn=None, backend="auto"):
    """Verify claim strictly against evidence text via local NLI or LLM NLI."""
    if not evidence_text or not claim_text:
        return None

    if backend in ("local", "auto") and llm_fn is None:
        loc = local_nli_check(claim_text, evidence_text)
        if loc:
            return loc
        if backend == "local":
            return {"verdict": "SKIPPED", "error": "local NLI model not installed"}

    if llm_fn is None:
        sys.path.insert(0, HERE)
        import llm  # noqa: PLC0415
        if not llm.available():
            return None
        llm_fn = llm.chat_json

    prompt = (
        f"CLAIM:\n{claim_text}\n\n"
        f"PAPER TITLE: {paper_title}\n"
        f"EVIDENCE EXCERPT:\n{evidence_text[:3600]}\n\n"
        "Compare the CLAIM strictly against the EVIDENCE EXCERPT. Reply JSON only with keys:\n"
        '  "verdict": one of "SUPPORT" | "CONTRADICT" | "NOT_MENTION"\n'
        '  "quote": short verbatim phrase from evidence (or "")\n'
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

def check_claim(claim, cache, offline, rw_dois=None, use_nli=True, llm_fn=None, nli_backend="auto"):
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

    # 5. Abstract + Full-Text OA Deep-Dive + NLI entailment
    if out["verdict"] == "supported":
        evidence_text, ev_src, extra_meta = gather_evidence_text(work, resolved_doi, cache, offline)
        out["evidence_source"] = ev_src
        if not evidence_text and use_nli:
            ft_text, ft_src = gather_fulltext_deep_dive(resolved_doi, extra_meta, cache, offline)
            if ft_text:
                evidence_text = extract_relevant_passages(out["text"], ft_text)
                ev_src = ft_src
                out["evidence_source"] = ev_src

        if not evidence_text:
            out["reason"] = "metadata_only_no_abstract"
        elif use_nli and out["text"]:
            nli = entailment_check(out["text"], resolved_title, evidence_text, llm_fn=llm_fn, backend=nli_backend)
            # If abstract gave NOT_MENTION, escalate to OA full-text XML if available!
            if nli and nli.get("verdict") == "NOT_MENTION" and resolved_doi:
                ft_text, ft_src = gather_fulltext_deep_dive(resolved_doi, extra_meta, cache, offline)
                if ft_text:
                    passages = extract_relevant_passages(out["text"], ft_text)
                    nli2 = entailment_check(out["text"], resolved_title, passages, llm_fn=llm_fn, backend=nli_backend)
                    if nli2 and nli2.get("verdict") in ("SUPPORT", "CONTRADICT"):
                        nli = nli2
                        ev_src = ft_src
                        out["evidence_source"] = ft_src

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
    ap = argparse.ArgumentParser(description="claim verification against OpenAlex + Crossref + EuropePMC + PubMed + OA full-text + NLI")
    ap.add_argument("claims", nargs="?", help="JSON array of claims")
    ap.add_argument("--offline", action="store_true", help="cache only, never touch the network")
    ap.add_argument("--no-nli", action="store_true", help="skip NLI check even if abstract exists")
    ap.add_argument("--nli-backend", choices=["auto", "llm", "local"], default="auto")
    ap.add_argument("--cache", default=DEFAULT_CACHE)
    ap.add_argument("--retraction-dump", default=None, help="local Retraction Watch CSV/JSON dump")
    ap.add_argument("--sync-rw", action="store_true", help="sync Crossref Retraction Watch CSV cache (live only)")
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

    rw_dois = {}
    if a.retraction_dump:
        try:
            rw_dois.update(load_retraction_dump(a.retraction_dump))
        except Exception as e:  # noqa: BLE001
            print(f"error: bad retraction dump: {e}", file=sys.stderr)
            return 2
    if a.sync_rw and not a.offline:
        rw_dois.update(sync_retraction_watch(a.cache))

    results = [
        check_claim(
            c, a.cache, a.offline, rw_dois=rw_dois or None,
            use_nli=not a.no_nli, nli_backend=a.nli_backend,
        )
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
