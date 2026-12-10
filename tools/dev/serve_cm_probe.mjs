import { createRequire } from 'module';
const req = createRequire('/home/user/Top1/');
const { createServer } = req('vite');
const ROOT = '/home/user/Top1';
const vite = await createServer({
  configFile: false,
  root: ROOT,
  optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: { three: '/tmp/v6_runtime/node_modules/three' } },
  server: { port: 5174, host: '127.0.0.1', fs: { allow: [ROOT, '/tmp/v6_runtime'] } },
  logLevel: 'error',
});
await vite.listen();
console.log('ready 5174');
