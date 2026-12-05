import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const req = createRequire('/tmp/v18_runtime/package.json');
const { createServer } = req('vite');

const ROOT = '/home/user/Top1';
const PORT = Number(process.argv[2] || process.env.V18_PREVIEW_PORT || 4177);

const MIME = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4',
  '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript',
  '.glb': 'model/gltf-binary', '.hdr': 'application/octet-stream',
};

function exportsAndRootPlugin() {
  return {
    name: 'v18-exports-and-root',
    configureServer(server) {
      server.middlewares.use((reqHttp, res, next) => {
        const url = new URL(reqHttp.url || '/', 'http://localhost');
        const pathname = decodeURIComponent(url.pathname);
        if (pathname === '/' || pathname === '/index.html') {
          res.writeHead(302, { Location: '/projects/planthopper-gears-monarch-v18/showcase_v18.html' });
          res.end();
          return;
        }
        if (!pathname.startsWith('/exports/')) return next();
        const fp = path.join(ROOT, pathname);
        if (!fp.startsWith(path.join(ROOT, 'exports') + path.sep) || !fs.existsSync(fp) || !fs.statSync(fp).isFile()) {
          res.writeHead(404); res.end('Not found'); return;
        }
        const stat = fs.statSync(fp);
        const type = MIME[path.extname(fp)] || 'application/octet-stream';
        const range = reqHttp.headers.range;
        if (range) {
          const m = /bytes=(\d+)-(\d*)/.exec(range);
          if (m) {
            const start = Number(m[1]);
            const end = m[2] ? Math.min(Number(m[2]), stat.size - 1) : stat.size - 1;
            res.writeHead(206, {
              'Content-Type': type, 'Accept-Ranges': 'bytes',
              'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Content-Length': end - start + 1,
            });
            fs.createReadStream(fp, { start, end }).pipe(res);
            return;
          }
        }
        res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size, 'Accept-Ranges': 'bytes' });
        fs.createReadStream(fp).pipe(res);
      });
    },
  };
}

const vite = await createServer({
  configFile: false,
  root: ROOT,
  plugins: [exportsAndRootPlugin()],
  optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: { three: '/tmp/v18_runtime/node_modules/three' } },
  server: {
    host: '0.0.0.0',
    port: PORT,
    strictPort: true,
    allowedHosts: true,
    hmr: false,
    fs: { allow: [ROOT, '/tmp/v18_runtime'] },
  },
  logLevel: 'error',
});
await vite.listen();
console.log(`[V18 SHOWCASE] http://0.0.0.0:${PORT}/ -> /projects/planthopper-gears-monarch-v18/showcase_v18.html`);
