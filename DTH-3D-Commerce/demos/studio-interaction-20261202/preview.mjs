import { createServer, build } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync, existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, relative, dirname } from 'node:path';
import { DEFAULT_EXPERIENCE } from '../../shared/experience.mjs';

const demo = fileURLToPath(new URL('.', import.meta.url));
const project = fileURLToPath(new URL('../../', import.meta.url));
const frontend = resolve(project, 'frontend');
const normalize = value => value.replaceAll('\\', '/');
const snapshot = JSON.parse(readFileSync(resolve(demo, 'catalog.fixture.json'), 'utf8'));
const user = { id: 'studio-interaction-preview', email: 'studio.preview@example.test', role: 'customer', garageVehicleIds: [], savedVehicleId: '', garageRevision: 0, createdAt: '2026-01-01T00:00:00Z' };
const baseline = process.argv.includes('--baseline');
const patches = JSON.parse(readFileSync(resolve(demo, 'patches.json'), 'utf8'));
const sources = new Map(Object.entries(patches).map(([path, patch]) => [normalize(resolve(project, path)), resolve(demo, patch)]));

function apiFixture(req, res, next) {
  const url = new URL(req.url, 'http://preview.invalid');
  if (!url.pathname.startsWith('/api/')) return next();
  res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
  const send = (status, value) => { res.statusCode = status; res.end(JSON.stringify(value)); };
  // No proxy or database connection exists in this isolated server.
  if (req.method === 'POST' && url.pathname === '/api/shop/auth/login') return send(200, { user, csrf: 'isolated-preview-only' });
  if (req.method !== 'GET') return send(405, { message: 'This isolated preview does not write application data.' });
  const fixture = {
    '/api/shop/auth/me': { user, csrf: 'isolated-preview-only' },
    '/api/shop/products': { data: snapshot.products }, '/api/shop/vehicles': { data: snapshot.vehicles },
    '/api/shop/ai-assets/models': { data: snapshot.models || {} },
    '/api/shop/experience/home': { data: { config: { ...DEFAULT_EXPERIENCE, productId: 'ohlins' }, version: 1 } },
    '/api/shop/chat/conversations': { data: [] }, '/api/shop/account/builds': { data: [] },
    '/api/shop/orders': { data: [] }, '/api/shop/account/orders': { data: [] },
    '/api/shop/account/garage': { user, garage: { vehicleIds: [], defaultVehicleId: '', revision: 0 } },
  };
  if (url.pathname === '/api/shop/chat/events') { res.statusCode = 204; return res.end(); }
  return Object.hasOwn(fixture, url.pathname) ? send(200, fixture[url.pathname]) : send(404, { message: 'This action is not connected in the preview.' });
}

const config = {
  root: frontend, configFile: false, envFile: false, cacheDir: resolve(demo, '.vite-cache'),
  define: { 'import.meta.env.VITE_STORE_MODE': JSON.stringify('api'), 'import.meta.env.VITE_SHOP_API_URL': JSON.stringify('/api/shop'), 'import.meta.env.VITE_EXPERIENCE_TESTS': JSON.stringify('true') },
  plugins: [{ name: 'studio-preview-isolated-overlays', enforce: 'pre',
    resolveId(source, importer) {
      if (baseline || !importer || !source.startsWith('.')) return null;
      const original = normalize(resolve(dirname(importer.split('?')[0]), source));
      return sources.has(original) ? original : null;
    },
    load(id) {
      const original = normalize(id.split('?')[0]);
      if (baseline || !sources.has(original)) return null;
      // Original module ID retains original relative imports. Only its reviewed
      // preview file contents change; no application file is overwritten.
      return readFileSync(sources.get(original), 'utf8');
    },
    configureServer(server) { server.middlewares.use(apiFixture); },
  }, react()],
  server: { host: '127.0.0.1', port: 5187, strictPort: true, fs: { allow: [project] } },
  build: { outDir: resolve(demo, 'dist'), emptyOutDir: true, copyPublicDir: false, chunkSizeWarningLimit: 950 },
};
await mkdir(demo, { recursive: true });
if (process.argv.includes('--build')) { await build(config); }
else {
  for (const [original, patch] of sources) if (!existsSync(patch)) throw Error(`Missing overlay: ${relative(demo, patch)} for ${original}`);
  const server = await createServer(config);
  try { await server.listen(); server.printUrls(); await writeFile(resolve(demo, 'running.json'), JSON.stringify({ pid: process.pid, port: 5187, baseline, patches: baseline ? [] : [...sources.keys()].map(path => relative(project, path)) }, null, 2)); }
  catch (error) { await server.close(); throw error; }
  let closing = false;
  async function close() { if (closing) return; closing = true; await server.close(); process.exitCode = 0; }
  process.once('SIGINT', close); process.once('SIGTERM', close);
}
