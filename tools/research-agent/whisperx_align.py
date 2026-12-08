#!/usr/bin/env python3
"""
whisperx_align.py — word-level timestamps from audio, in word_aligner_v10's schema.

    python3 tools/research-agent/whisperx_align.py --audio vo.wav --out words.json
    python3 tools/research-agent/whisperx_align.py --audio vo.wav --qc script.txt

Output rows are exactly what `align_words_in_vo_clip` returns, so any consumer
of the V10.5 aligner can swap sources without a format change:

    [{"w": "WORD", "t0": 0.0, "t1": 0.42, "line_id": ""}, ...]

Why this exists: word_aligner_v10 is forced alignment (it already knows the
script). whisperX (`m-bain/whisperX`, 26k★, BSD-2, verified 2026-12-01) is the
route when we do NOT have clean text — competitor audio forensics, VO quality
control against the locked script, or transcript repair.

--qc compares recognized words against a script and reports word accuracy —
a cheap "did the VO artist actually say the locked line" gate.

Requires: pip install whisperx (torch + ctranslate2). GPU recommended; CPU
works but is slow. Without whisperx installed this exits 2 and says so —
it never guesses timings.

Usage note: this is a studio-side research instrument. It writes only where
--out points (or stdout).
"""
from __future__ import annotations

import argparse
import difflib
import json
import sys


def transcribe(audio, model_name, device, compute):
    try:
        import whisperx  # noqa: F401
    except ImportError:
        print("error: whisperx is not installed (pip install whisperx) — "
              "refusing to invent timings", file=sys.stderr)
        return None
    import torch
    import whisperx
    dev = device or ("cuda" if torch.cuda.is_available() else "cpu")
    asr = whisperx.load_model(model_name, dev, compute_type=compute)
    audio_obj = whisperx.load_audio(audio)
    result = asr.transcribe(audio_obj, batch_size=8)
    model_a, metadata = whisperx.load_align_model(language_code=result.get("language") or "en", device=dev)
    aligned = whisperx.align(result["segments"], model_a, metadata, audio_obj, dev,
                             return_char_alignments=False)
    rows = []
    for seg in aligned.get("segments", []):
        for w in seg.get("words", []):
            if w.get("start") is None or w.get("word") is None:
                continue
            rows.append({
                "w": str(w["word"]).strip().upper(),
                "t0": round(float(w["start"]), 4),
                "t1": round(float(w.get("end") or w["start"]), 4),
                "line_id": "",
            })
    return rows


def qc(rows, script_path):
    with open(script_path) as fh:
        said = " ".join(r["w"].lower() for r in rows)
        want = " ".join(fh.read().lower().split())
    sm = difflib.SequenceMatcher(a=want.split(), b=said.split())
    acc = round(sm.ratio(), 4)
    missing = [t for t in want.split() if t not in said.split()]
    return {
        "word_accuracy": acc,
        "script_words": len(want.split()),
        "heard_words": len(said.split()),
        "missing_from_vo": missing[:25],
        "gate": ">= 0.97 passes read-aloud; below that the take goes back",
    }


def main(argv=None):
    ap = argparse.ArgumentParser(description="word-level timestamps (word_aligner_v10 schema)")
    ap.add_argument("--audio", required=True)
    ap.add_argument("--out", default="")
    ap.add_argument("--qc", default="", help="locked script .txt -> read-aloud accuracy report")
    ap.add_argument("--model", default="small")
    ap.add_argument("--device", default="")
    ap.add_argument("--compute", default="int8")
    a = ap.parse_args(argv)

    rows = transcribe(a.audio, a.model, a.device, a.compute)
    if rows is None:
        return 2
    if not rows:
        print("error: no words recognized", file=sys.stderr)
        return 1

    out = {"kind": "whisperx-align", "audio": a.audio, "n_words": len(rows), "words": rows}
    if a.qc:
        out["qc"] = qc(rows, a.qc)

    text = json.dumps(out, indent=1)
    if a.out:
        with open(a.out, "w") as fh:
            fh.write(text)
        print(f"{len(rows)} word(s) -> {a.out}")
    else:
        print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
