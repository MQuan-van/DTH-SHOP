/** Test-only WebGL fixture. Neither the mesh nor its authored points are vehicle assets. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { emptyProfile233 } from '../../frontend/src/experience/hotspots233/hotspots233.logic.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || 'playwright');
const frontend = fileURLToPath(new URL('../../frontend/', import.meta.url));
const fixturePath = '/__showroom-camera-241-fixture';
const spec = { id: 'yamaha-nvx-v2', label: 'Synthetic camera fixture', file: 'models/nvx/nvx-v2.glb', rotation: [0, 0, 0] };

function fixtureGlb() {
  const vertices = Buffer.alloc(36);
  [-1, 0, 0, 1, 0, 0, 0, 1, 0].forEach((n, i) => vertices.writeFloatLE(n, i * 4));
  const data = Buffer.from(JSON.stringify({
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }], materials: [{ doubleSided: true }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [-1, 0, 0], max: [1, 1, 0] }],
    bufferViews: [{ buffer: 0, byteLength: vertices.length, target: 34962 }], buffers: [{ byteLength: vertices.length }],
  }));
  const json = Buffer.concat([data, Buffer.alloc((4 - data.length % 4) % 4, 0x20)]);
  const header = Buffer.alloc(20), binHeader = Buffer.alloc(8);
  [0x46546c67, 2, 28 + json.length + vertices.length, json.length, 0x4e4f534a].forEach((n, i) => header.writeUInt32LE(n, i * 4));
  binHeader.writeUInt32LE(vertices.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, json, binHeader, vertices]);
}

const bytes = fixtureGlb();
const sha256 = createHash('sha256').update(bytes).digest('hex');
const point = (x, y, theta) => ({
  point: [x, y, 0], normal: [0, 0, Math.cos(theta) > 0 ? 1 : -1],
  pose: { target: [x, y, 0], radius: 1.35, theta, phi: 1.32 },
  pickRadius: .16, viewAspect: 1.6, confirmed: true,
});
const profile = { ...emptyProfile233(spec, sha256), anchors: {
  'suspension-rear': point(-.6, .64, .42),
  'rims-front': point(.7, .43, -2.38),
  'brakes-front': point(.65, .6, .2),
  exhaust: point(-.45, .52, 2.5),
} };

const server = await createServer({ root: frontend, configFile: `${frontend}/vite.config.mjs`, server: { port: 5241, strictPort: false } });
let browser;
try {
  await server.listen();
  const origin = new URL(server.resolvedUrls.local[0]).origin;
  browser = await chromium.launch({
    executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const context = await browser.newContext({ deviceScaleFactor: 1.5, viewport: { width: 1180, height: 820 }, serviceWorkers: 'block' });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || url.pathname.startsWith('/api/')) return route.abort();
    if (url.pathname === fixturePath) return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Camera fixture</title><div id="fixture" style="width:800px;height:500px"></div>' });
    if (url.pathname === `/${spec.file}`) return route.fulfill({ contentType: 'model/gltf-binary', body: bytes });
    return route.continue();
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${origin}${fixturePath}`);
  const legacy = await page.evaluate(async spec => {
    const { createHotspotStage233 } = await import('/src/experience/hotspots233/createHotspotStage233.mjs');
    const host = document.getElementById('fixture');
    const legacy = createHotspotStage233(host);
    await legacy.select(spec);
    await new Promise(resolve => setTimeout(resolve, 450));
    const first = legacy.metrics().renderCount;
    await new Promise(resolve => setTimeout(resolve, 350));
    const legacyFrames = legacy.metrics().renderCount - first;
    legacy.dispose();
    window.fixtureStage = createHotspotStage233(host, {
      presentation: 'showroom', onPicked: hit => { window.fixturePicked = hit; },
    });
    window.fixtureCanvas = host.querySelector('canvas');
    await window.fixtureStage.select(spec);
    return legacyFrames;
  }, spec);
  assert.ok(legacy > 0);
  const capture = () => page.evaluate(() => window.fixtureStage.capture());
  const mode = () => page.evaluate(() => window.fixtureStage.metrics().mode);
  const rayTests = () => page.evaluate(() => window.fixtureStage.metrics().rayTests);
  const overview = await capture();
  assert.equal(await mode(), 'auto');
  assert.equal(await page.evaluate(() => window.fixtureStage.focus('suspension')), false);
  const clickMesh = () => page.locator('#fixture canvas').click();
  const beforePick = await rayTests();
  await clickMesh();
  assert.equal(await rayTests(), beforePick, 'A click cannot select a point when no hotspots are visible.');
  await page.evaluate(() => window.fixtureStage.setOptions({ authoring: 'suspension-rear' }));
  await clickMesh();
  assert.equal(await rayTests(), beforePick + 1, 'Authoring still casts a ray to mark the actual surface.');
  assert.equal(await page.evaluate(() => window.fixturePicked?.id), 'suspension-rear');
  await page.evaluate(() => window.fixtureStage.setOptions({ authoring: '' }));
  await assert.rejects(page.evaluate(profile => window.fixtureStage.setProfile({ ...profile, sha256: '0'.repeat(64) }), profile), /does not match/);
  await page.evaluate(profile => window.fixtureStage.setProfile(profile), profile);

  const transitions = await page.evaluate(async () => {
    const stage = window.fixtureStage;
    const rear = stage.focus('suspension');
    const firstMode = stage.metrics().mode;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const interruptedPose = stage.capture();
    const wheel = stage.focus('rims');
    return { rear, firstMode, wheel, continuous: JSON.stringify(interruptedPose) === JSON.stringify(stage.capture()) };
  });
  assert.deepEqual(transitions, { rear: true, firstMode: 'transition', wheel: true, continuous: true });
  await page.waitForFunction(() => window.fixtureStage.metrics().mode === 'focus' && window.fixtureStage.metrics().slot === 'rims-front');
  assert.deepEqual((await capture()).target, profile.anchors['rims-front'].pose.target);

  const manual = await page.evaluate(async () => {
    window.fixtureStage.focus('brakes');
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const before = window.fixtureStage.capture();
    window.fixtureStage.setOptions({ interactive: true });
    const after = window.fixtureStage.capture();
    return { before, after };
  });
  assert.equal(await mode(), 'orbit');
  for (const key of ['radius', 'phi', 'theta']) assert.ok(Math.abs(manual.before[key] - manual.after[key]) < 1e-8);
  assert.deepEqual(manual.before.target, manual.after.target);
  await page.evaluate(() => window.fixtureStage.command('left'));
  await page.waitForFunction(() => window.fixtureStage.metrics().mode === 'orbit');
  await page.evaluate(() => window.fixtureStage.reset());
  await page.waitForFunction(() => window.fixtureStage.metrics().mode === 'auto');
  const restored = await capture();
  assert.ok(Math.abs(restored.radius - overview.radius) < 1e-8 && Math.abs(restored.theta - overview.theta) < 1e-8);

  await page.evaluate(() => {
    const stage = window.fixtureStage;
    stage.setOptions({ motion: false });
    stage.focus('exhausts');
  });
  assert.equal(await mode(), 'focus');
  assert.deepEqual((await capture()).target, profile.anchors.exhaust.pose.target);
  assert.equal(await page.evaluate(() => window.fixtureStage.focus('mirrors')), false);
  assert.equal(await mode(), 'auto');
  assert.deepEqual((await capture()).target, overview.target);
  await page.evaluate(() => {
    window.fixtureStage.reset();
    const host = document.getElementById('fixture');
    host.style.width = '390px';
    host.style.height = '420px';
    window.fixtureStage.setOptions({ compact: true });
  });
  await page.waitForFunction(() => window.fixtureStage.metrics().pixelRatio === 1.25 && window.fixtureStage.metrics().drawingBuffer[0] === 487);
  const measurement = await page.evaluate(async () => {
    const stage = window.fixtureStage;
    await new Promise(resolve => setTimeout(resolve, 450));
    const idleStart = stage.metrics().renderCount;
    await new Promise(resolve => setTimeout(resolve, 350));
    const metrics = stage.metrics();
    const gl = window.fixtureCanvas.getContext('webgl2');
    return { metrics, idleFrames: metrics.renderCount - idleStart, samples: gl.getParameter(gl.SAMPLES), oneCanvas: document.querySelector('canvas') === window.fixtureCanvas && document.querySelectorAll('canvas').length === 1 };
  });
  assert.equal(measurement.idleFrames, 0);
  assert.equal(measurement.oneCanvas, true);
  assert.equal(measurement.metrics.drawCalls, 2);
  await page.evaluate(() => window.fixtureStage.dispose());
  assert.equal(await page.locator('canvas').count(), 0);
  assert.deepEqual(errors, []);
  console.log('Showroom camera fixture passed with click and authoring raycast guards, exact-byte test profiles, interrupted transitions, manual control, full reset, reduced motion, responsive DPR, idle rendering and disposal.');
  console.log(JSON.stringify({ legacyFramesOver350ms: legacy, idleFramesOver350ms: measurement.idleFrames, drawCalls: measurement.metrics.drawCalls, samples: measurement.samples, pixelRatio: measurement.metrics.pixelRatio, buffer: measurement.metrics.drawingBuffer }));
} finally {
  try { await browser?.close(); } finally { await server.close(); }
}
