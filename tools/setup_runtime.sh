#!/bin/bash
# MONARCH RUNTIME SETUP — one-command /tmp runtime rebuild! (sandbox recycle recovery)
# Rebuilds: /tmp/v6_runtime (npm), /tmp/sparticuz_libs (chromium+swiftshader+fonts), /tmp/py (python)
set -e
echo "== 1/3 NPM runtime =="
mkdir -p /tmp/v6_runtime && cd /tmp/v6_runtime
npm install --silent --no-audit --no-fund playwright-core @sparticuz/chromium pngjs three @fontsource-variable/space-grotesk @fontsource-variable/montserrat @fontsource/ibm-plex-mono 2>&1 | tail -1
echo "== 2/3 Chromium/sparcticuz extraction =="
cd /tmp/v6_runtime && node -e "
const sp0 = require('@sparticuz/chromium');
const sp = sp0.default || sp0;
sp.executablePath().then(p => {
  console.log('chromium at', p);
  const fs = require('fs');
  // find extracted lib roots
  const cands = ['/tmp/al2023', '/tmp/swiftshader', '/tmp/fonts'];
  // extract al2023.tar.br (compat libs) if not already present:
  const zlib = require('zlib');
  const binDir = '/tmp/v6_runtime/node_modules/@sparticuz/chromium/bin';
  if (!fs.existsSync('/tmp/lib/libnspr4.so')) {
    try {
      fs.writeFileSync('/tmp/al2023.tar', zlib.brotliDecompressSync(fs.readFileSync(binDir + '/al2023.tar.br')));
      require('child_process').execSync('tar xf /tmp/al2023.tar -C /tmp');
      console.log('al2023 extracted -> /tmp/lib');
    } catch (e) { console.log('al2023 extract warn:', e.message); }
  }
  // new sparticuz extracts libs into /tmp root — build canonical layout:
  fs.mkdirSync('/tmp/sparticuz_libs/al2023/lib', { recursive: true });
  fs.mkdirSync('/tmp/sparticuz_libs/swiftshader', { recursive: true });
  for (const f of ['libEGL.so','libGLESv2.so','libvulkan.so.1']) {
    if (fs.existsSync('/tmp/' + f)) { try { fs.rmSync('/tmp/sparticuz_libs/al2023/lib/' + f, {force:true}); } catch(e){}; fs.symlinkSync('/tmp/' + f, '/tmp/sparticuz_libs/al2023/lib/' + f); }
  }
  for (const f of ['libvk_swiftshader.so','libGLESv2.so','libEGL.so','vk_swiftshader_icd.json']) {
    if (fs.existsSync('/tmp/' + f)) { try { fs.rmSync('/tmp/sparticuz_libs/swiftshader/' + f, {force:true}); } catch(e){}; fs.symlinkSync('/tmp/' + f, '/tmp/sparticuz_libs/swiftshader/' + f); }
  }
  console.log('extracted dirs:', cands.map(c => c + '=' + fs.existsSync(c)).join(' '));
  // build canonical /tmp/sparticuz_libs layout (symlinks!)
  fs.mkdirSync('/tmp/sparticuz_libs', { recursive: true });
  for (const [name, src] of [['al2023','/tmp/al2023'],['swiftshader','/tmp/swiftshader'],['fonts','/tmp/fonts']]) {
    const dst = '/tmp/sparticuz_libs/' + name;
    try { fs.rmSync(dst, { recursive: true, force: true }); } catch (e) {}
    if (fs.existsSync(src)) fs.symlinkSync(src, dst, 'dir');
  }
  console.log('sparticuz_libs layout:', fs.readdirSync('/tmp/sparticuz_libs').join(','));
});
"
echo "== 3/3 Python runtime =="
pip install --quiet --target=/tmp/py pillow numpy imageio-ffmpeg scikit-image scipy 2>&1 | tail -1 || pip install --quiet --break-system-packages --target=/tmp/py pillow numpy imageio-ffmpeg 2>&1 | tail -1
echo "== 4/4 GLB assets (gitignored = wiped on recycle!) =="
cd "$(dirname "$0")/.." || exit 1
PYTHONPATH=/tmp/py python3 projects/polar-bear-3d/build_glb_assets_polar_v1.py >/dev/null 2>&1
PYTHONPATH=/tmp/py python3 projects/polar-bear-3d/build_glb_assets_polar_v4.py >/dev/null 2>&1
echo "GLBs rebuilt"
echo "== VERIFY =="
NODE_PATH=/tmp/v6_runtime/node_modules node -e "require('playwright-core'); require('pngjs'); require('three'); console.log('npm OK')"
PYTHONPATH=/tmp/py python3 -c "from PIL import Image; import numpy; print('py OK')"
ls /tmp/sparticuz_libs/ 2>/dev/null | tr '\n' ' '; echo
ls /tmp/py/imageio_ffmpeg/binaries/ 2>/dev/null | head -1
echo "== RUNTIME READY! Use env prefix: =="
echo "LD_LIBRARY_PATH=/tmp/sparticuz_libs/al2023/lib:/tmp/sparticuz_libs/swiftshader VK_ICD_FILENAMES=/tmp/sparticuz_libs/swiftshader/vk_swiftshader_icd.json FONTCONFIG_PATH=/tmp/sparticuz_libs/fonts NODE_PATH=/tmp/v6_runtime/node_modules"
