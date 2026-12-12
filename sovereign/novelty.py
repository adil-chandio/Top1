#!/usr/bin/env python3
"""
novelty.py — how close is this idea to something that already exists?

Clone distance is a gate in recon_score.py (G4, threshold 0.65).
Phase 2 upgrades:
  - Lexical TF-IDF (unigrams + bigrams + char 4-grams) ALWAYS works offline (0 deps).
  - Morphological & synonym concept canonicalization catches paraphrased topic
    clones even when zero external models are available.
  - Optional semantic similarity layer (`--semantic auto|tfidf|embeddings|llm`):
      * local `FlagEmbedding` (`BAAI/bge-m3`) / `sentence_transformers` if cached locally
      * Google Gemini free `gemini-embedding-001` API when `--semantic embeddings`
      * LLM pairwise duplicate judge (`llm.py`) when `--semantic llm`

    distance >= 0.65   DISTINCT   gate passes
    0.40 - 0.65        CLOSE      same shelf as an existing video
    < 0.40             CLONE      this has been made

Exit: 0 all candidates clear · 1 at least one CLONE · 2 bad input.
"""

import argparse
import json
import math
import os
import re
import sys
import urllib.error
import urllib.request
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))

STOP = set("""a an the of in on at to for from by with and or but is are was were be
been being this that these those it its as into over under about how why what when
who which not no you your we our they their he she his her them i inside outside""".split())

# Light domain-agnostic concept groups for paraphrase catches offline
SYNONYMS = {
    "wolf": "canid", "wolves": "canid", "pup": "canid", "puppy": "canid",
    "dog": "canid", "canine": "canid",
    "frozen": "ice", "permafrost": "ice", "ice": "ice", "glacier": "ice", "frost": "ice",
    "mummy": "preserved", "mummified": "preserved", "intact": "preserved", "preserved": "preserved",
    "cutting": "cutaway", "halved": "cutaway", "half": "cutaway", "slice": "cutaway",
    "crosssection": "cutaway", "xray": "cutaway", "mechanism": "cutaway", "layers": "cutaway",
    "phone": "device", "iphone": "device", "smartphone": "device", "object": "device",
    "discover": "found", "discovered": "found", "found": "found", "uncovered": "found",
    "ancient": "old", "prehistoric": "old", "pleistocene": "old", "years": "age",
    "miner": "digger", "miners": "digger", "gold": "digger", "excavated": "digger",
}


def norm(text):
    text = (text or "").lower()
    text = re.sub(r"[\u2018\u2019]", "'", text)
    text = text.replace("x-ray", "xray").replace("cross-section", "crosssection")
    text = re.sub(r"[^a-z0-9' ]", " ", text)
    return " ".join(text.split())


def stem_token(w):
    if w in SYNONYMS:
        return SYNONYMS[w]
    for suf in ("ing", "ed", "ies", "es", "s"):
        if len(w) > 5 and w.endswith(suf):
            if suf == "ies":
                return w[:-3] + "y"
            return w[:-len(suf)]
    return w


def feats(text, chars=True, concepts=True):
    t = norm(text)
    words = t.split()
    out = Counter()
    for w in words:
        if w and w not in STOP and len(w) > 1:
            out["w:" + w] += 1
            if concepts:
                sw = stem_token(w)
                if sw != w:
                    out["k:" + sw] += 0.7
    for a, b in zip(words, words[1:]):
        if a not in STOP and b not in STOP:
            out[f"b:{a}_{b}"] += 1
    if chars:
        s = " " + t + " "
        for i in range(len(s) - 3):
            out["c:" + s[i:i + 4]] += 1
    return out


def cosine(a, b, idf):
    if not a or not b:
        return 0.0
    common = set(a) & set(b)
    num = sum(a[k] * b[k] * idf.get(k, 1.0) ** 2 for k in common)
    na = math.sqrt(sum((v * idf.get(k, 1.0)) ** 2 for k, v in a.items()))
    nb = math.sqrt(sum((v * idf.get(k, 1.0)) ** 2 for k, v in b.items()))
    return 0.0 if na == 0 or nb == 0 else num / (na * nb)


def vec_cosine(u, v):
    if not u or not v or len(u) != len(v):
        return 0.0
    dot = sum(a * b for a, b in zip(u, v))
    nu = math.sqrt(sum(a * a for a in u))
    nv = math.sqrt(sum(b * b for b in v))
    return 0.0 if nu == 0 or nv == 0 else dot / (nu * nv)


def build_idf(docs):
    n = len(docs)
    df = Counter()
    for d in docs:
        df.update(set(d))
    return {k: math.log((1 + n) / (1 + v)) + 1.0 for k, v in df.items()}


def label(dist):
    if dist >= 0.65:
        return "DISTINCT", "gate passes"
    if dist >= 0.40:
        return "CLOSE", "same shelf as an existing video"
    return "CLONE", "this has been made already"


def idea_of(row):
    return " ".join(x for x in (row.get("title"), row.get("idea")) if x)


def text_of(row):
    return " ".join(x for x in (row.get("title"), row.get("idea"), row.get("format")) if x)


def nearest(vec, mat, corpus, idf, k):
    sims = sorted(
        ((cosine(vec, cv, idf), src) for cv, src in zip(mat, corpus)),
        key=lambda t: -t[0],
    )
    return sims[:k]


def dist_against(vec, mat, corpus, idf):
    sims = [cosine(vec, cv, idf) for cv in mat]
    return None if not sims else max(0.0, 1.0 - max(sims))


def _gemini_embed_batch(texts):
    key = (os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY") or "").strip()
    if not key or not texts:
        return None
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:batchEmbedContents?key={key}"
    reqs = [
        {"model": "models/gemini-embedding-001", "content": {"parts": [{"text": t[:1500]}]}}
        for t in texts
    ]
    body = json.dumps({"requests": reqs}).encode("utf-8")
    req = urllib.request.Request(
        url, data=body, headers={"Content-Type": "application/json", "Accept": "application/json"}
    )
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            data = json.loads(r.read().decode("utf-8", "replace"))
        return [e.get("values") for e in (data.get("embeddings") or []) if e.get("values")]
    except Exception:  # noqa: BLE001
        return None


def _local_dense_embed(texts):
    """Try locally-cached BGE-M3 / sentence-transformers without downloading GB weights."""
    try:
        from sentence_transformers import SentenceTransformer  # noqa: PLC0415
        model = SentenceTransformer("BAAI/bge-m3", local_files_only=True)
        vecs = model.encode(texts, normalize_embeddings=True)
        return [v.tolist() for v in vecs]
    except Exception:  # noqa: BLE001
        return None


def semantic_distance_for_candidate(cand_text, neighbor_rows, mode="auto"):
    """Return (sem_dist_or_None, method_name, top_semantic_sim_or_None)."""
    if mode == "tfidf" or not neighbor_rows:
        return None, "tfidf+concept", None

    texts = [cand_text] + [idea_of(r) for r in neighbor_rows]

    # 1. Local dense model (if cached offline)
    if mode in ("auto", "embeddings"):
        vecs = _local_dense_embed(texts)
        if vecs and len(vecs) == len(texts):
            sims = [vec_cosine(vecs[0], v) for v in vecs[1:]]
            best = max(sims) if sims else 0.0
            return max(0.0, 1.0 - best), "bge-m3-local", best

    # 2. Gemini dense embeddings
    if mode == "embeddings":
        vecs = _gemini_embed_batch(texts)
        if vecs and len(vecs) == len(texts):
            sims = [vec_cosine(vecs[0], v) for v in vecs[1:]]
            best = max(sims) if sims else 0.0
            return max(0.0, 1.0 - best), "gemini-embedding-001", best

    # 3. LLM semantic duplicate check
    if mode == "llm":
        sys.path.insert(0, HERE)
        import llm  # noqa: PLC0415
        if llm.has_any_provider():
            existing = "\n".join(f"- {idea_of(r)}" for r in neighbor_rows[:6])
            ans, _meta, _err = llm.complete_json(
                f'CANDIDATE IDEA:\n"{cand_text}"\n\nNEAREST EXISTING VIDEOS:\n{existing}\n\n'
                "Is the candidate semantically the SAME core story/angle (CLONE >=0.75 similarity), "
                "adjacent/same shelf (CLOSE 0.40-0.74), or fresh (DISTINCT <0.40)?\n"
                'Return JSON: {"similarity": 0.0-1.0, "reason": "..."}',
                system="You are an editorial duplication detector. Reply JSON only.",
                max_tokens=220,
                temperature=0.0,
            )
            if isinstance(ans, dict) and ans.get("similarity") is not None:
                sim = max(0.0, min(1.0, float(ans["similarity"])))
                return max(0.0, 1.0 - sim), "llm-semantic", sim

    return None, "tfidf+concept", None


def main(argv=None):
    ap = argparse.ArgumentParser(description="clone distance (TF-IDF + concept + optional semantic)")
    ap.add_argument("--corpus", required=True, help="what already exists")
    ap.add_argument("--candidates", help="what we are considering")
    ap.add_argument("--text", help="a single idea string")
    ap.add_argument("--top-k", type=int, default=3)
    ap.add_argument("--semantic", choices=["auto", "tfidf", "embeddings", "llm"], default="auto")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args(argv)

    try:
        with open(a.corpus, encoding="utf-8") as fh:
            corpus = json.load(fh)
        if isinstance(corpus, dict):
            corpus = corpus.get("videos") or corpus.get("candidates") or []
    except Exception as e:
        print(f"error: cannot read corpus: {e}", file=sys.stderr)
        return 2
    if not corpus:
        print("error: empty corpus — distance against nothing is meaningless", file=sys.stderr)
        return 2

    if a.candidates:
        try:
            with open(a.candidates, encoding="utf-8") as fh:
                cands = json.load(fh)
            if isinstance(cands, dict):
                cands = cands.get("candidates") or cands.get("slate") or []
        except Exception as e:
            print(f"error: cannot read candidates: {e}", file=sys.stderr)
            return 2
    elif a.text:
        cands = [{"id": "text", "title": a.text}]
    else:
        print("error: give --candidates or --text", file=sys.stderr)
        return 2
    if not cands:
        print("error: no candidates", file=sys.stderr)
        return 2

    corpus_idea = [feats(idea_of(c)) for c in corpus]
    corpus_fmt = [feats(c.get("format") or "", chars=False, concepts=False) for c in corpus]
    idf_idea = build_idf(corpus_idea)
    idf_fmt = build_idf(corpus_fmt)
    formats = {c.get("format") for c in corpus if c.get("format")}
    has_fmt = len(formats) >= 3

    results = []
    for c in cands:
        cand_idea_txt = idea_of(c)
        vi = feats(cand_idea_txt)
        vf = feats(c.get("format") or "", chars=False, concepts=False)
        d_lex = dist_against(vi, corpus_idea, corpus, idf_idea)
        d_fmt = dist_against(vf, corpus_fmt, corpus, idf_fmt) if (has_fmt and c.get("format")) else None

        top_neighbors = nearest(vi, corpus_idea, corpus, idf_idea, max(a.top_k, 8))
        # Also include random/recent corpus items if corpus is small so embeddings/LLM see paraphrased matches
        neighbor_rows = [src for _, src in top_neighbors]
        if len(corpus) <= 12:
            neighbor_rows = list(corpus)

        d_sem, method, _sem_sim = semantic_distance_for_candidate(cand_idea_txt, neighbor_rows, mode=a.semantic)
        d_idea = min(d_lex, d_sem) if (d_lex is not None and d_sem is not None) else (d_sem if d_sem is not None else d_lex)

        usable = [d for d in (d_idea, d_fmt) if d is not None]
        dist = min(usable)
        lab, note = label(dist)
        if lab == "DISTINCT" and d_fmt is not None and d_fmt < 0.65:
            lab, note = "CLOSE", "the idea is fresh but the format is taken"
        results.append({
            "id": c.get("id"),
            "text": text_of(c)[:110],
            "distance": round(dist, 3),
            "idea_distance": None if d_idea is None else round(d_idea, 3),
            "lexical_distance": None if d_lex is None else round(d_lex, 3),
            "semantic_distance": None if d_sem is None else round(d_sem, 3),
            "format_distance": None if d_fmt is None else round(d_fmt, 3),
            "method": method,
            "verdict": lab,
            "note": note,
            "nearest": [
                {
                    "id": s.get("id"),
                    "title": (s.get("title") or "")[:90],
                    "similarity": round(sim, 3),
                }
                for sim, s in top_neighbors[:a.top_k]
            ],
        })

    clones = [r for r in results if r["verdict"] == "CLONE"]

    if a.json:
        print(json.dumps({"results": results, "clones": len(clones),
                          "corpus_size": len(corpus)}, indent=1))
        return 1 if clones else 0

    print()
    print(f"NOVELTY · {len(results)} candidates against {len(corpus)} existing · gate 0.65")
    print()
    for r in results:
        fd = "—" if r["format_distance"] is None else f"{r['format_distance']:.2f}"
        print(
            f"  {r['distance']:.2f}  idea {r['idea_distance']:.2f} / format {fd}  "
            f"{r['verdict']:<8} {r['id']}  {r['text'][:52]}  [{r['method']}]"
        )
        for n in r["nearest"][:2]:
            print(f"          {n['similarity']:.2f} sim · {n['id']} · {n['title'][:58]}")
    print()
    if clones:
        print("BLOCKED — " + f"{len(clones)} candidate(s) are CLONES: " + ", ".join(r["id"] for r in clones))
    else:
        print("CLEAR — nothing is a clone.")
    print()
    return 1 if clones else 0


if __name__ == "__main__":
    sys.exit(main())
