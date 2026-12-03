#!/usr/bin/env bash
# Re-measure the photographic anchor corpus for tools/look_forensics.py.
#
# The corpus is the camera-captured sample imagery that ships in OpenCV's own repository
# (BSD-3, real photographs: faces, foliage, architecture, sky, grass, fur). We commit only
# the RESULTING STATISTICS (tools/look_forensics_refs/natural_anchors.json), never the
# images, so the gate stays reproducible offline and no third-party media enters git.
#
#   bash tools/look_forensics_refs/fetch_anchors.sh
#
# Needs: curl, and a python with numpy+pillow (the repo venv: .venv-look/bin/python).
set -euo pipefail
REPO=${REPO:-opencv/opencv}
REF=${REF:-4.x}
DIR=${DIR:-samples/data}
PHOTOS=(aloeR.jpg baboon.jpg building.jpg castle.jpg chicky_512.png ela_original.jpg graf1.png
        lena.jpg leuvenA.jpg leuvenB.jpg messi5.jpg starry_night.jpg)
CONTROLS=(rubberwhale1.png rubberwhale2.png)   # known CG renders, held out as negative controls
PY=${PY:-.venv-look/bin/python}
WORK=$(mktemp -d)
for f in "${PHOTOS[@]}" "${CONTROLS[@]}"; do
  curl -fsSL -H "Accept: application/vnd.github.raw+json" \
       -o "$WORK/$f" "https://api.github.com/repos/$REPO/contents/$DIR/$f"
done
$PY tools/look_forensics.py "$WORK" --glob '*' --json "$WORK/stats.json" >"$WORK/table.txt" || true
cat "$WORK/table.txt"
$PY - "$WORK/stats.json" <<'PY'
import json, sys, numpy as np
rows = json.load(open(sys.argv[1]))['frames']
photos = [r for r in rows if 'rubberwhale' not in r['file']]
ctrl = [r for r in rows if 'rubberwhale' in r['file']]
def q(k, p): return round(float(np.percentile([r[k] for r in photos], p)), 5)
quant = {f"{k}_{n}": q(k, p) for k in ("alpha", "beta", "flatness", "flatness_lit", "clip_ratio", "mscn_kurtosis", "saturation")
         for p, n in ((5, "p05"), (10, "p10"), (50, "p50"), (90, "p90"), (99, "p99"))}
out = {
  "schema": "top1.look_forensics.anchors/1",
  "measured": __import__('datetime').date.today().isoformat(),
  "n_photographs": len(photos),
  "source": (f"{len(photos)} real photographs shipped in github.com/{__import__('os').environ.get('REPO','opencv/opencv')} "
             "samples/data (BSD-3 corpus, camera-captured), scored by tools/look_forensics.py at its pinned analysis scale."),
  "quantiles": quant,
  "photographs": [{k: r[k] for k in ("file", "alpha", "beta", "flatness", "flatness_lit", "clip_ratio", "mscn_kurtosis", "saturation", "cgi_risk")} for r in photos],
  "synthetic_controls": [{"note": "known CG renders held out; they score INSIDE the photographic band, "
                                 "which is why absolute NSS risk is a screening number and the hard gate is per-shot drift",
                          **{k: r[k] for k in ("file", "alpha", "beta", "flatness", "clip_ratio", "cgi_risk")}} for r in ctrl],
}
json.dump(out, open('tools/look_forensics_refs/natural_anchors.json', 'w'), indent=1)
print("wrote tools/look_forensics_refs/natural_anchors.json")
PY
rm -rf "$WORK"
