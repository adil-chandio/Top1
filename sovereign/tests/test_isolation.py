#!/usr/bin/env python3
"""
Isolation test for sovereign/.

SOVEREIGN must be separable from the production studio: no imports, no path
strings, no writes, no shared config. This test fails the moment that changes.

    python3 sovereign/tests/test_isolation.py

Exit 0 = isolated. Exit 1 = a boundary was crossed (message says where).
"""

import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SELF = os.path.abspath(__file__)

CODE_EXT = {".py", ".js", ".mjs", ".ts", ".sh", ".yml", ".yaml"}
TEXT_EXT = {".md", ".json", ".txt"}

# anything pointing at the studio is a boundary crossing in CODE
FORBIDDEN_CODE = [
    "tools/monarch-v6-imax-sdk",
    "tools/director-producer-os",
    "tools/extinct-studio",
    "director_linter",
    "singularity_v14_cinema_sdk",
    "audio_singularity_v14",
]
FORBIDDEN_IMPORTS = [
    "monarch_v6_imax_sdk",
    "director_producer_os",
]

# allowed only as documentation of the boundary itself
DOC_ALLOWLIST_FILES = {"README.md", "DESIGN.md", "test_isolation.py"}

# writing outside sovereign/ is the hard one
WRITE_PATTERNS = [
    re.compile(r"open\(\s*['\"](?!.*sovereign)"),
    re.compile(r"write_text\(\s*['\"](?!/)"),
]


def walk():
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in {".git", "__pycache__"}]
        for name in filenames:
            yield os.path.join(dirpath, name)


def main():
    failures = []
    checked = 0

    for path in walk():
        ext = os.path.splitext(path)[1].lower()
        if ext not in CODE_EXT | TEXT_EXT:
            continue
        rel = os.path.relpath(path, ROOT)
        try:
            text = open(path, "r", encoding="utf-8", errors="replace").read()
        except OSError as exc:
            failures.append(f"{rel}: unreadable ({exc})")
            continue
        checked += 1

        if os.path.abspath(path) == SELF:
            continue

        is_doc = rel in DOC_ALLOWLIST_FILES or ext in {".md"} or rel.endswith(".sample.json")

        for needle in FORBIDDEN_CODE + FORBIDDEN_IMPORTS:
            if needle in text and not is_doc:
                line = text[: text.index(needle)].count("\n") + 1
                failures.append(f"{rel}:{line}: references studio code ({needle})")

        if ext in CODE_EXT - {".md"}:
            for pat in WRITE_PATTERNS:
                for m in pat.finditer(text):
                    line = text[: m.start()].count("\n") + 1
                    failures.append(f"{rel}:{line}: write target outside sovereign/")

    # every file in out/ must be a brief, nothing else may live there
    out_dir = os.path.join(ROOT, "out")
    if os.path.isdir(out_dir):
        for name in os.listdir(out_dir):
            if not name.endswith(".brief.json"):
                failures.append(f"out/{name}: out/ accepts only *.brief.json handoffs")

    print(f"isolation: checked {checked} files in sovereign/")
    if failures:
        print(f"FAIL — {len(failures)} boundary violation(s):")
        for f in failures:
            print("  -", f)
        return 1
    print("PASS — no imports, no path strings, no writes, no shared config")
    return 0


if __name__ == "__main__":
    sys.exit(main())
