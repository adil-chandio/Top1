#!/usr/bin/env python3
"""
novelty.py — how close is this idea to something that already exists?

Clone distance is a gate in recon_score.py (G4, threshold 0.65). Until now that
number was typed by a human. This computes it from the corpus.

    python3 sovereign/novelty.py --corpus corpus.json --candidates slate.json
    python3 sovereign/novelty.py --corpus corpus.json --candidates slate.json --json
    python3 sovereign/novelty.py --corpus corpus.json --text "one idea to check"

Corpus / candidates: [{"id": "...", "title": "...", "idea": "..."}, ...]

Method: word unigrams + bigrams + character 4-grams, TF-IDF weighted, cosine
distance against the nearest corpus item. No model, no download, stdlib only.

    distance >= 0.65   DISTINCT   the gate passes
    0.40 - 0.65        CLOSE      same shelf as something that already exists
    < 0.40             CLONE      this has been made

Exit: 0 all candidates clear · 1 at least one CLONE · 2 bad input.
"""

import argparse
import json
import math
import re
import sys
from collections import Counter

STOP = set("""a an the of in on at to for from by with and or but is are was were be
been being this that these those it its as into over under about how why what when
who which not no you your we our they their he she his her them i""".split())


def norm(text):
    text = (text or "").lower()
    text = re.sub(r"[\u2018\u2019]", "'", text)
    text = re.sub(r"[^a-z0-9' ]", " ", text)
    return " ".join(text.split())


def feats(text, chars=True):
    t = norm(text)
    words = t.split()
    out = Counter()
    for w in words:
        if w and w not in STOP and len(w) > 1:
            out["w:" + w] += 1
    for a, b in zip(words, words[1:]):
        if a not in STOP and b not in STOP:
            out["b:%s_%s" % (a, b)] += 1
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
    sims = sorted(((cosine(vec, cv, idf), src) for cv, src in zip(mat, corpus)),
                  key=lambda t: -t[0])
    return sims[:k]


def dist_against(vec, mat, corpus, idf):
    """1 - best similarity. None when there is nothing comparable in the corpus."""
    sims = [cosine(vec, cv, idf) for cv in mat]
    return None if not sims else max(0.0, 1.0 - max(sims))


def main(argv=None):
    ap = argparse.ArgumentParser(description="clone distance without a model")
    ap.add_argument("--corpus", required=True, help="what already exists")
    ap.add_argument("--candidates", help="what we are considering")
    ap.add_argument("--text", help="a single idea string")
    ap.add_argument("--top-k", type=int, default=3)
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args(argv)

    try:
        corpus = json.load(open(a.corpus))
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
            cands = json.load(open(a.candidates))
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

    # two axes, because an idea can be fresh while the format is exhausted
    corpus_idea = [feats(idea_of(c)) for c in corpus]
    corpus_fmt = [feats(c.get("format") or "", chars=False) for c in corpus]
    idf_idea = build_idf(corpus_idea)
    idf_fmt = build_idf(corpus_fmt)
    formats = {c.get("format") for c in corpus if c.get("format")}
    # one format across the whole corpus cannot discriminate: a candidate would
    # always read as a format clone. Only judge format when there is variety.
    has_fmt = len(formats) >= 3

    results = []
    for c in cands:
        vi, vf = feats(idea_of(c)), feats(c.get("format") or "", chars=False)
        d_idea = dist_against(vi, corpus_idea, corpus, idf_idea)
        d_fmt = dist_against(vf, corpus_fmt, corpus, idf_fmt) if (has_fmt and c.get("format")) else None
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
            "format_distance": None if d_fmt is None else round(d_fmt, 3),
            "verdict": lab,
            "note": note,
            "nearest": [{"id": s.get("id"), "title": (s.get("title") or "")[:90],
                         "similarity": round(sim, 3)}
                        for sim, s in nearest(vi, corpus_idea, corpus, idf_idea, a.top_k)],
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
        print(f"  {r['distance']:.2f}  idea {r['idea_distance']:.2f} / format {fd}  "
              f"{r['verdict']:<8} {r['id']}  {r['text'][:52]}")
        for n in r["nearest"][:2]:
            print(f"          {n['similarity']:.2f} sim · {n['id']} · {n['title'][:58]}")
    print()
    if clones:
        print(f"BLOCKED — {len(clones)} candidate(s) are CLONES: "
              + ", ".join(r["id"] for r in clones))
    else:
        print("CLEAR — nothing is a clone.")
    print()
    return 1 if clones else 0


if __name__ == "__main__":
    sys.exit(main())
