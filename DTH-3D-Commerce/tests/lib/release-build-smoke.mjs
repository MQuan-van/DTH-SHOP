import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer, request } from 'node:https';

export async function verifyBuild(origin, ttx) {
  const get = (path, options) => fetch(origin + path, { signal: AbortSignal.timeout(10000), redirect: 'error', ...options });
  const root = await get('/');
  assert.equal(root.status, 200);
  assert.match(root.headers.get('content-type'), /^text\/html/);
  const shell = await root.text();
  const entry = /<script\b[^>]*\bsrc="(\/assets\/[^"]+\.js)"/.exec(shell)?.[1];
  assert.ok(entry, 'Express served the Vite build entry');
  for (const path of ['/login', '/story', '/products/' + ttx.slug, '/account?view=vehicle', '/shop?mode=build', '/admin/ai-assets']) {
    const response = await get(path, { headers: { Accept: 'text/html' } });
    assert.equal(response.status, 200, path);
    assert.equal(await response.text(), shell, path);
  }
  assert.match((await get(entry, { method: 'HEAD' })).headers.get('content-type'), /javascript/);
  const catalog = await get('/api/shop/products');
  assert.equal(catalog.status, 200);
  assert.ok((await catalog.json()).data.some(row => row.id === ttx.id && row.modelUrl === ttx.modelUrl));
  const vehicles = await get('/api/shop/vehicles');
  assert.equal(vehicles.status, 200);
  assert.equal((await vehicles.json()).data.length, 3);
  for (const path of ['/api/shop/no-such-release-route', '/api/no-such-release-route']) {
    const response = await get(path);
    assert.equal(response.status, 404);
    assert.match(response.headers.get('content-type'), /^application\/json/);
    await response.json();
  }
  for (const path of ['/models/not-installed.glb', '/models/no-extension', '/previews/missing.webp',
    '/decoders/nvx3d/draco/missing.wasm', '/assets/missing.js', '/story/missing-texture.ktx2']) {
    const response = await get(path, { headers: { Accept: 'text/html' } });
    assert.equal(response.status, 404, path);
    assert.doesNotMatch(response.headers.get('content-type'), /^text\/html/, path);
    await response.text();
  }
  for (const path of [ttx.modelUrl, '/models/nvx/nvx-v2.glb']) {
    const response = await get(path, { headers: { Range: 'bytes=0-19' } });
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('content-type'), 'model/gltf-binary');
    assert.equal(Buffer.from(await response.arrayBuffer()).toString('ascii', 0, 4), 'glTF');
  }
  for (const [path, type] of [[ttx.imageUrl, /^image\/webp/],
    ['/decoders/nvx3d/draco/draco_decoder.wasm', /^application\/wasm/]]) {
    const response = await get(path, { method: 'HEAD' });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), type);
  }
}

export async function verifyProductionAuth(makeApp, port, owner, password) {
  const hostname = '127.0.0.1';
  const origin = 'https://' + hostname + ':' + port;
  const { DTH_RELEASE_HTTPS_CERT: certPath, DTH_RELEASE_HTTPS_KEY: keyPath } = process.env;
  assert.ok(certPath && keyPath, 'Supply a test certificate and key for 127.0.0.1.');
  const [cert, key] = await Promise.all([readFile(certPath), readFile(keyPath)]);
  const savedEnv = { NODE_ENV: process.env.NODE_ENV, SHOP_ORIGINS: process.env.SHOP_ORIGINS, TRUST_PROXY: process.env.TRUST_PROXY };
  let app, server;
  function call(path, method = 'GET', { body, cookie, csrf, requestOrigin = origin } = {}) {
    return new Promise((resolve, reject) => {
      const req = request({ hostname, port, path: '/api/shop' + path, method, ca: cert, agent: false, timeout: 8000,
        headers: { Origin: requestOrigin, 'Content-Type': 'application/json',
          ...(cookie && { Cookie: cookie }), ...(csrf && { 'X-CSRF-Token': csrf }) } }, res => {
        const chunks = [];
        res.on('data', data => chunks.push(data));
        res.on('error', reject);
        res.on('end', () => {
          try { resolve({ status: res.statusCode, headers: res.headers, data: JSON.parse(Buffer.concat(chunks)) }); }
          catch (error) { reject(error); }
        });
      });
      req.once('timeout', () => req.destroy(new Error('HTTPS fixture request timed out.')));
      req.on('error', reject);
      req.end(body ? JSON.stringify(body) : undefined);
    });
  }
  try {
    process.env.NODE_ENV = 'production';
    process.env.SHOP_ORIGINS = origin;
    delete process.env.TRUST_PROXY;
    app = await makeApp();
    server = createServer({ cert, key }, app);
    server.listen(port, hostname);
    await once(server, 'listening');
    const login = await call('/auth/login', 'POST', { body: { email: owner.email, password } });
    assert.equal(login.status, 200);
    assert.equal(login.headers['access-control-allow-origin'], origin);
    assert.equal(login.headers['access-control-allow-credentials'], 'true');
    const setCookie = login.headers['set-cookie']?.[0] || '';
    // Boolean assertions avoid emitting the fixture's session token on failure.
    for (const flag of [/;\s*Secure(?:;|$)/i, /;\s*HttpOnly(?:;|$)/i, /;\s*SameSite=Lax(?:;|$)/i]) {
      assert.ok(flag.test(setCookie), 'Production cookie flag: ' + flag);
    }
    const session = { cookie: setCookie.split(';')[0], csrf: login.data.csrf };
    assert.ok(session.csrf);
    assert.equal((await call('/auth/me', 'GET', session)).data.user.id, owner.id);
    assert.equal((await call('/admin/products', 'GET', session)).status, 403);
    assert.equal((await call('/auth/logout', 'POST', { ...session, body: {}, requestOrigin: 'https://wrong-origin.test' })).status, 403);
    assert.equal((await call('/auth/logout', 'POST', { cookie: session.cookie, body: {} })).status, 403);
    assert.equal((await call('/auth/logout', 'POST', { ...session, body: {} })).status, 200);
    assert.equal((await call('/auth/me', 'GET', session)).data.user, null);
  } finally {
    app?.locals.supportHub?.close();
    if (app?.locals.aiAssetService) {
      await app.locals.aiAssetService.ready().catch(() => {});
      app.locals.aiAssetService.close();
    }
    if (server?.listening) await new Promise(resolve => server.close(resolve));
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}
