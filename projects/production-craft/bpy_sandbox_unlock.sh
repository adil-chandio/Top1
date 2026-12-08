#!/usr/bin/env bash
# =============================================================================
# MONARCH ULTRA — BLENDER-IN-SANDBOX UNLOCK RECIPE (VERIFIED 2026-12-08)
# bpy==5.0.1 (Python 3.11) + X11/GL stub libs -> Cycles CPU rendering LIVE!
# Run once per fresh sandbox. /tmp is NOT persistent - re-run after rollback.
# =============================================================================
set -euo pipefail

# 1. Blender as Python module (PyPI wheel)
pip install bpy==5.0.1 --user --break-system-packages --quiet

# 2. Scan undefined X/GL symbols of the bpy binary
BPY_SO="$HOME/.local/lib/python3.11/site-packages/bpy"
mkdir -p /tmp/xstubs
{ nm -D --undefined-only "$BPY_SO/__init__.so" "$BPY_SO"/lib/*.so* 2>/dev/null | awk '{print $NF}'; } \
  | grep -E "^X[A-Z]|^_X|^gl[A-Z]|^glX|^GLX|^Ice|^SM_|^xkb|^Xrm|^Xkb|^Xau|^Xdmcp" \
  | grep -vE "@|[^A-Za-z0-9_]" | sort -u > /tmp/xsyms.txt
{ nm -D --undefined-only "$BPY_SO/__init__.so" "$BPY_SO"/lib/*.so* 2>/dev/null | awk '{print $NF}'; } \
  | grep -E "@V_|@GL_|@X_|@ICE|@SM" | sort -u > /tmp/ver_needed.txt

# 3. Generate stub C (abort() bodies - UI funcs are NEVER called in headless CPU render)
python3 - <<'EOF'
import re
pairs = [re.fullmatch(r'([A-Za-z_][A-Za-z0-9_]*)@([A-Za-z0-9_.]+)', l.strip()).groups()
         for l in open('/tmp/ver_needed.txt') if re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]*@[A-Za-z0-9_.]+', l.strip())]
groups = {}
for n, v in pairs:
    groups.setdefault(v, []).append(n)
lines = []
for v, names in groups.items():
    lines += [f'{v} {{', '  global:'] + [f'    {n};' for n in sorted(set(names))] + ['};']
open('/tmp/xstubs/vers.map', 'w').write('\n'.join(lines) + '\n')
syms = sorted(set([l.strip() for l in open('/tmp/xsyms.txt') if l.strip()]) | set(n for n, _ in pairs))
with open('/tmp/xstubs/stub.c', 'w') as f:
    f.write('#include <stdlib.h>\n')
    for s in syms:
        if re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]*', s):
            f.write(f'void {s}(void) {{ abort(); }}\n')
print('stub fns:', len(syms))
EOF

# 4. Build the 7 missing SONAME stubs (xkbcommon carries the V_0.5.0 version node)
cd /tmp/xstubs
for lib in libGL.so.1 libICE.so.6 libSM.so.6 libXfixes.so.3 libXi.so.6 libXrender.so.1; do
  gcc -shared -fPIC -o "$lib" stub.c -Wl,-soname,"$lib"
done
gcc -shared -fPIC -o libxkbcommon.so.0 stub.c -Wl,-soname,libxkbcommon.so.0 -Wl,--version-script=vers.map

# 5. Smoke test
LD_LIBRARY_PATH=/tmp/xstubs python3 -c "import bpy; print('BPY OK', bpy.app.version_string)"
echo "=== UNLOCKED: use LD_LIBRARY_PATH=/tmp/xstubs for every bpy render ==="
