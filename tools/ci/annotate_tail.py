#!/usr/bin/env python3
"""Print the tail of a log file as GitHub ::error:: annotations.

Used by CI steps so failures remain diagnosable even when the Actions
log receiver is unreachable from tooling.
"""
import sys

path = sys.argv[1]
n = int(sys.argv[2]) if len(sys.argv) > 2 else 40
try:
    with open(path, errors="ignore") as handle:
        lines = handle.read().splitlines()
except OSError as exc:
    print(f"::error::cannot read {path}: {exc}")
    sys.exit(0)

name = path.rsplit("/", 1)[-1]
for line in lines[-n:]:
    line = line.replace("%", "%25").replace("\r", " ").strip()
    if line:
        print(f"::error::{name}: {line[:180]}")
