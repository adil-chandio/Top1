#!/usr/bin/env node
import { createRequire } from 'node:module';

const req = createRequire('/tmp/v6_runtime/package.json');
const { createServer } = req('vite');

const ROOT = process.cwd();
const PORT = 5173;

const vite = await createServer({
  configFile: false,
  appType: 'mpa',
  root: ROOT,
  plugins: [
    {
      name: 'singularity-root-redirect',
      configureServer(server) {
        server.middlewares.use((reqObj, res, next) => {
          if (reqObj.url === '/' || reqObj.url === '/index.html') {
            res.writeHead(302, { Location: '/projects/singularity-cinema-lab/index.html' });
            res.end();
            return;
          }
          next();
        });
      },
    },
  ],
  resolve: {
    alias: {
      three: '/tmp/v6_runtime/node_modules/three',
    },
  },
  server: {
    host: '0.0.0.0',
    port: PORT,
    strictPort: true,
    allowedHosts: true,
    fs: { allow: [ROOT, '/tmp'] },
  },
});

await vite.listen();
console.log(`[Singularity Live 3D Studio] Listening on http://0.0.0.0:${PORT}/projects/singularity-cinema-lab/index.html`);
