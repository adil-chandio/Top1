#!/usr/bin/env python3
"""Whisper fallback — transcripts from audio when every caption route fails.

YouTube blocks datacenter IPs from its caption endpoints, but an audio track
that `fetch.py audio` already downloaded is just bytes. faster-whisper (CTranslate2,
no torch) turns it into lines in the exact schema the pipeline already reads:

    {id, title, duration_s, lines: [{t, text}], caption_lang, source, method}

Honesty: this is machine speech-recognition, NOT official captions. The
`source` says `whisper-<model>-int8` so every consumer can tell the difference
and never silently treat it as ground truth.

  python3 sovereign/whisper_fallback.py --audio a.m4a --video ID [--out f.json]

Exit codes: 0 = transcript written · 1 = transcription failed · 2 = no faster-whisper.
"""
import argparse
import json
import os
import sys


def main(argv=None):
    ap = argparse.ArgumentParser(description="audio -> transcript via faster-whisper")
    ap.add_argument("--audio", required=True, help="audio file (m4a/webm/mp3/wav)")
    ap.add_argument("--video", required=True, help="YouTube video id")
    ap.add_argument("--title", default="")
    ap.add_argument("--model", default="base",
                    choices=["tiny", "base", "small", "medium"])
    ap.add_argument("--language", default=None,
                    help="force language code (default: auto-detect)")
    ap.add_argument("--out", default=None)
    a = ap.parse_args(argv)

    if not os.path.exists(a.audio):
        print(f"error: no such audio: {a.audio}", file=sys.stderr)
        return 1
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        print("error: faster-whisper not installed (pip install faster-whisper)",
              file=sys.stderr)
        return 2

    # int8 on CPU: the runner has 4 cores and no GPU — this is the honest fit.
    model = WhisperModel(a.model, device="cpu", compute_type="int8")
    segments, info = model.transcribe(
        a.audio, language=a.language, vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 500})

    lines = []
    for s in segments:
        text = (s.text or "").strip()
        if text:
            lines.append({"t": round(float(s.start), 1), "text": text})
    if not lines:
        print(f"whisper: no speech recognised in {a.audio}", file=sys.stderr)
        return 1

    payload = {
        "id": a.video,
        "title": a.title,
        "duration_s": round(lines[-1]["t"], 1),
        "lines": lines,
        "caption_lang": None,
        "detected_language": getattr(info, "language", None),
        "language_probability": round(float(getattr(info, "language_probability", 0)), 2),
        "source": f"whisper-{a.model}-int8",
        "method": "faster-whisper on downloaded audio",
        "note": "machine speech-recognition, not official YouTube captions",
    }
    text = json.dumps(payload, indent=1, ensure_ascii=False)
    if a.out:
        os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
        with open(a.out, "w", encoding="utf-8") as fh:
            fh.write(text)
        print(f"wrote {a.out} · {len(lines)} lines · {payload['source']}")
    else:
        print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
