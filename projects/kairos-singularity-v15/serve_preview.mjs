/**
 * Kairos Singularity V15 — Live Preview Server (Vite 6).
 * Binds 0.0.0.0 and accepts any proxy host (e.g. https://{port}-{sandbox}.e2b.app).
 * Usage: node projects/kairos-singularity-v15/serve_preview.mjs [port]
 * Open:  /projects/kairos-singularity-v15/index.html
 * Live WebGL2 engine: /projects/kairos-singularity-v15/page_kairos.html?live=1&w=1280&h=720
 */
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire('/tmp/v6_runtime/package.json');
const { createServer } = require('vite');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.argv[2] || process.env.PORT || 4173);

const server = await createServer({
  configFile: false,
  root: ROOT,
  optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: { three: '/tmp/v6_runtime/node_modules/three' } },
  server: {
    host: '0.0.0.0',
    port: PORT,
    strictPort: false,
    allowedHosts: true,
    cors: true,
    fs: { allow: [ROOT, '/tmp/v6_runtime'] },
  },
  logLevel: 'info',
});
await server.listen();
server.printUrls();
console.log(`[KAIROS PREVIEW] Showcase: http://0.0.0.0:${PORT}/projects/kairos-singularity-v15/index.html`);
