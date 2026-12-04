/**
 * Abyssal Apex V15 — Live Preview Server (Vite 6).
 * Binds 0.0.0.0 and accepts any proxy host (e.g. https://{port}-{sandbox}.e2b.app).
 * Usage: node projects/abyssal-apex-v16/serve_preview.mjs [port]
 * Open:  /projects/abyssal-apex-v16/index.html
 * Live WebGL2 engine: /projects/abyssal-apex-v16/page_abyssal_v16.html?live=1&w=1280&h=720
 */
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire('/tmp/v6_runtime/package.json');
const { createServer } = require('vite');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.argv[2] || process.env.PORT || 4175);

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
console.log(`[ABYSSAL V16 PREVIEW] Showcase: http://0.0.0.0:${PORT}/projects/abyssal-apex-v16/index.html`);
