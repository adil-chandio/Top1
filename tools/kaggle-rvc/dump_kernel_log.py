#!/usr/bin/env python3
"""Print Kaggle kernel .log contents (JSON-stream items) as ::error:: annotations."""
import json, sys
for path in sys.argv[1:]:
    blob = ''
    try:
        items = json.loads(open(path, errors='ignore').read())
        blob = ''.join(str(i.get('data', '')) for i in items if isinstance(i, dict))
    except Exception:
        try:
            blob = open(path, errors='ignore').read()
        except Exception:
            blob = ''
    lines = [l for l in blob.splitlines() if l.strip()]
    head = ' | '.join(lines[:30])[:3000]
    tail = ' | '.join(lines[-40:])[:3200]
    print(f'::error::kernel log head ({len(lines)} lines): {head}')
    print(f'::error::kernel log tail: {tail}')
