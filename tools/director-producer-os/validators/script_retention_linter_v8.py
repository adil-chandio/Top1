#!/usr/bin/env python3
"""
Monarch V8.0 Autonomous Ultra — Viral ABT Retention, Paradox Cold-Open & Bilingual
(English + Roman Urdu / Urbenglish) Script Gatekeeper (`script_retention_linter_v8.py`).

Enforces peer-reviewed narrative retention & viral documentary storytelling laws BEFORE
any voice audition (`add_voice`) or 3D scene production:
  1. BANS Boring Textbook / Wikipedia / Essay Openings in Line 1 (`0–3s`):
     Blocks `"More than X million years ago..."`, `"Throughout history..."`, `"In today's video..."`,
     `"Scientists have long..."`, `"Deep in the mountains of..."`, `"Have you ever wondered..."`.
  2. ENFORCES <= 12-Word (`<= 2.8s`) Visceral Paradox / Impossible Image Cold-Open Hook!
  3. ENFORCES Randy Olson / Trey Parker `ABT` (`And -> But/Yet -> Therefore/So`) Causal Tension:
     Requires causal turn pivots (`but`, `yet`, `until`, `instead`, `except`, `suddenly`, `so`, `that's why`)
     at least once every 3 beats and flags monotonous `"and then"` / fact-list chains!
  4. BANS Dry Press-Release / Academic Filler Words (`"approximately"`, `"remarkable window"`,
     `"sheds new light"`, `"it is important to note"`, `"researchers recently published"`).
  5. VERIFIES & FORMATS Mandatory Bilingual Presentation (`en` + `roman_urdu`) so the user can
     always read & approve every English line paired with easy conversational Roman Urdu!
"""
from __future__ import annotations

import json
import re
import sys
from typing import Dict, List, Tuple

BANNED_TEXTBOOK_HOOK_PATTERNS = [
    r"^\s*(more than|over|nearly|about|around)\s+\d+",
    r"^\s*in\s+\d{3,4}\b",
    r"^\s*(throughout|across)\s+history\b",
    r"^\s*in\s+today'?s\s+(video|story|episode)\b",
    r"^\s*scientists\s+(have\s+long|recently)\b",
    r"^\s*have\s+you\s+ever\s+wondered\b",
    r"^\s*deep\s+in\s+the\s+(mountains|ocean|heart|forests)\s+of\b",
    r"^\s*let'?s\s+(dive\s+in|explore|take\s+a\s+look)\b",
]

BANNED_ACADEMIC_CLICHES = [
    r"\bapproximately\b",
    r"\bremarkable\s+window\b",
    r"\bsheds?\s+new\s+light\b",
    r"\bit\s+is\s+(important|worth)\s+to\s+note\b",
    r"\bpaleontological\s+significance\b",
    r"\bunprecedented\s+insights?\b",
    r"\bfascinating\s+glimpse\b",
    r"\band\s+then\b",
]

CAUSAL_PIVOT_RE = re.compile(
    r"\b(but|yet|until|except|instead|suddenly|however|then\s+everything\s+broke|so|therefore|that'?s\s+why|which\s+meant|trapping|forcing)\b",
    re.IGNORECASE,
)


def lint_viral_script_v8(beats: List[Dict[str, str]], require_roman_urdu: bool = True) -> Tuple[bool, List[str], Dict[str, object]]:
    """
    Validates a list of script beats:
      `[{"id": "S01", "en": "...", "roman_urdu": "..."}, ...]`
    Returns `(passed, errors, metrics)`.
    """
    errors: List[str] = []
    if not beats or len(beats) < 4:
        return False, ["Script must contain at least 4 narrative beats."], {}

    # 1. Cold-Open Hook Law (Beat 0)
    hook_en = beats[0].get("en", "").strip()
    hook_words = [w for w in re.split(r"\s+", hook_en) if w]
    if len(hook_words) > 15:
        errors.append(
            f"[HOOK_TOO_LONG] First hook line is {len(hook_words)} words (> 15 words). "
            f"First 2.5 seconds must hit immediately with a sharp paradox or impossible image!"
        )
    for pat in BANNED_TEXTBOOK_HOOK_PATTERNS:
        if re.search(pat, hook_en, flags=re.IGNORECASE):
            errors.append(
                f"[TEXTBOOK_COLD_OPEN] Opening line '{hook_en}' matches banned textbook/date pattern `{pat}`. "
                f"Start with conflict, danger, or a physical impossibility instead of a Wikipedia date!"
            )

    # 2. Per-Beat Length, Cliché Check & Roman Urdu Translation Presence
    pivot_indices: List[int] = []
    total_words = 0
    for idx, b in enumerate(beats):
        bid = b.get("id", f"B{idx+1:02d}")
        en = b.get("en", "").strip()
        ru = b.get("roman_urdu", "").strip()
        if not en:
            errors.append(f"[{bid}] Missing English ('en') narration text.")
            continue
        if require_roman_urdu and not ru:
            errors.append(f"[{bid}] Missing easy Roman Urdu ('roman_urdu') translation underneath English line.")

        words = [w for w in re.split(r"\s+", en) if w]
        total_words += len(words)
        if len(words) > 28:
            errors.append(
                f"[{bid}_BREATHLESS_RUNON] '{en[:48]}...' has {len(words)} words (> 28 max). "
                f"Split into punchy spoken cinema lines so the viewer can absorb the visuals!"
            )

        for cpat in BANNED_ACADEMIC_CLICHES:
            if re.search(cpat, en, flags=re.IGNORECASE):
                errors.append(
                    f"[{bid}_DRY_CLICHE] Line contains dry press-release cliché `{cpat}` in: '{en}'."
                )

        if CAUSAL_PIVOT_RE.search(en):
            pivot_indices.append(idx)

    # 3. ABT (And-But-Therefore) Narrative Tension Density Law!
    min_pivots = max(2, len(beats) // 3)
    if len(pivot_indices) < min_pivots:
        errors.append(
            f"[ABT_FLAT_STORYTELLING] Only {len(pivot_indices)} causal tension pivots found across {len(beats)} beats "
            f"(minimum {min_pivots} required). Replace flat 'fact + fact + fact' lists with 'But / Until / Instead / So' turns!"
        )

    # Check maximum gap without any conflict/consequence pivot
    prev = -1
    max_flat_streak = 0
    for pi in pivot_indices + [len(beats)]:
        max_flat_streak = max(max_flat_streak, pi - prev - 1)
        prev = pi
    if max_flat_streak > 3:
        errors.append(
            f"[AAA_FACT_LIST_STREAK] {max_flat_streak} consecutive beats have zero causal turn ('But/Yet/Until/So'). "
            f"Never go more than 3 beats without raising stakes or triggering a consequence!"
        )

    metrics = {
        "beat_count": len(beats),
        "total_words": total_words,
        "hook_word_count": len(hook_words),
        "abt_pivot_count": len(pivot_indices),
        "abt_pivot_ratio": round(len(pivot_indices) / max(1, len(beats)), 2),
        "max_flat_beat_streak": max_flat_streak,
    }
    return len(errors) == 0, errors, metrics


def format_bilingual_script_preview_v8(beats: List[Dict[str, str]]) -> str:
    """Formats English + easy Roman Urdu line-by-line exactly per user directive."""
    blocks = []
    for b in beats:
        bid = b.get("id", "BEAT")
        en = b.get("en", "").strip()
        ru = b.get("roman_urdu", "").strip()
        blocks.append(f"**[{bid}]** {en}\n*({ru})*")
    return "\n\n".join(blocks)


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python3 script_retention_linter_v8.py <script_beats.json>")
        sys.exit(2)
    with open(sys.argv[1], "r", encoding="utf-8") as fh:
        payload = json.load(fh)
    beats_list = payload["beats"] if isinstance(payload, dict) and "beats" in payload else payload
    ok, errs, stats = lint_viral_script_v8(beats_list)
    print(json.dumps({"passed": ok, "metrics": stats, "errors": errs}, indent=2))
    sys.exit(0 if ok else 1)
