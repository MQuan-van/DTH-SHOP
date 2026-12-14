/** Real Chrome/React/GLB QA. All API/session responses are isolated browser fixtures.
 * The login POST below is fulfilled in-memory; it never reaches an API or database.
 * No model generation service, credits, production writer, geometry or material edit.
 * DTH_TERMINAL_EVIDENCE=<absolute output> node tests/browser/terminal-studio25.mjs
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { createServer as portProbe } from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import viteConfig from '../../frontend/vite.config.mjs';
import { DEFAULT_EXPERIENCE } from '../../shared/experience.mjs';
import { spatialCatalog25 } from '../../frontend/src/experience/spatial25/spatial25.logic.mjs';
import { STATEMENT_TEXT25 } from '../../frontend/src/experience/spatial25/statement-intro25.logic.mjs';

const require = createRequire(import.meta.url);
const bundled = join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || (existsSync(bundled) ? bundled : 'playwright'));
const output = process.env.DTH_TERMINAL_EVIDENCE;
assert.ok(output, 'Set DTH_TERMINAL_EVIDENCE to an evidence directory.');
await mkdir(output, { recursive: true });
const snapshotPath = process.env.DTH_TERMINAL_SNAPSHOT || join(homedir(), '.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/statement-intro-20261201/catalog-readonly-snapshot.json');
const snapshot = JSON.parse(await readFile(snapshotPath, 'utf8'));
const products = spatialCatalog25(snapshot.products);
const desktop = { width: 1440, height: 900 }, mobile = { width: 390, height: 844 };
const user = { id: 'terminal-studio-isolated', email: 'terminal-studio@example.test', role: 'customer', garageVehicleIds: [], garageRevision: 0, savedVehicleId: null, createdAt: '2026-01-01T00:00:00.000Z' };
const rootSelector = '[data-studio="spatial25"][data-live="true"]';
const root = page => page.locator(rootSelector), carousel = page => page.locator('[data-showroom-carousel]');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const shot = (page, name) => page.screenshot({ path: join(output, `${name}.png`) });
const nav = (page, direction = 1) => carousel(page).getByRole('button', { name: direction > 0 ? 'Next product' : 'Previous product', exact: true });

async function assets() {
  return Promise.all(products.map(async product => {
    const path = fileURLToPath(new URL(`../../frontend/public${product.modelUrl.split('?')[0]}`, import.meta.url));
    const bytes = await readFile(path);
    assert.equal(bytes.readUInt32LE(0), 0x46546c67); assert.equal(bytes.readUInt32LE(4), 2); assert.equal(bytes.readUInt32LE(8), bytes.length);
    return { id: product.id, url: product.modelUrl, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  }));
}
async function fixture(browser, base, options = {}) {
  const viewport = options.viewport || desktop;
  const touch = viewport.width < 600 || viewport.width <= 900 && viewport.height < 500;
  const context = await browser.newContext({ viewport, serviceWorkers: 'block', reducedMotion: options.reduced ? 'reduce' : 'no-preference',
    hasTouch: touch, isMobile: touch, ...(options.video ? { recordVideo: { dir: output, size: viewport } } : {}) });
  let signedIn = !options.login;
  const evidence = { apiMode: 'isolated browser route fixtures; no real authentication/database', errors: [], consoleErrors: [], unexpected: [], blockedWrites: [], fixtureWrites: [], external: [], glbs: [], failedGLBs: [] };
  await context.addInitScript(() => {
    sessionStorage.setItem('dth.ignition.seen.v1', '1');
    window.statementQA = { draws: 0, detachedDraws: 0, maxCanvases: 0, ids: new WeakMap(), nextId: 1 };
    const owned = new WeakSet();
    new MutationObserver(() => { window.statementQA.maxCanvases = Math.max(window.statementQA.maxCanvases, document.querySelectorAll('[data-studio="spatial25"] canvas').length); }).observe(document, { subtree: true, childList: true });
    for (const name of ['WebGLRenderingContext', 'WebGL2RenderingContext']) {
      const proto = window[name]?.prototype; if (!proto) continue;
      for (const method of ['drawArrays', 'drawElements']) {
        const original = proto[method]; proto[method] = function (...args) {
          if (this.canvas.closest('[data-studio="spatial25"]')) owned.add(this.canvas);
          if (owned.has(this.canvas)) { window.statementQA.draws++; if (!this.canvas.isConnected) window.statementQA.detachedDraws++; }
          return original.apply(this, args);
        };
      }
    }
  });
  await context.addInitScript(({ identity, bag }) => {
    sessionStorage.setItem(`dth.story.visited.v1:api:${encodeURIComponent(identity)}`, '1');
    if (bag) localStorage.setItem('dth.commerce.bag.v1', JSON.stringify(bag));
  }, { identity: user.id, bag: options.bag ? [{ productId: products[0].id, vehicleId: snapshot.vehicles[0].id, quantity: 3 }] : null });
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== base.origin) { evidence.external.push(url.origin); return route.abort(); }
    if (url.pathname.endsWith('.glb')) {
      evidence.glbs.push({ path: url.pathname, at: Date.now() });
      if (options.failModel === url.pathname) { evidence.failedGLBs.push(url.pathname); return route.fulfill({ status: 503, body: 'Isolated QA asset failure.' }); }
      if (options.slowModels) await wait(1800);
    }
    if (!url.pathname.startsWith('/api/')) return route.continue();
    if (request.method() === 'POST' && url.pathname === '/api/shop/auth/login' && options.login) {
      const body = request.postDataJSON(); assert.equal(body.email, user.email); assert.ok(typeof body.password === 'string' && body.password.length >= 12);
      signedIn = true; evidence.fixtureWrites.push('POST /api/shop/auth/login fulfilled in memory only');
      return route.fulfill({ json: { user, csrf: 'isolated-statement-csrf' } });
    }
    if (request.method() !== 'GET') { evidence.blockedWrites.push(`${request.method()} ${url.pathname}`); return route.fulfill({ status: 405, json: {} }); }
    const records = options.empty ? [] : snapshot.products;
    const responses = {
      '/api/shop/auth/me': { user: signedIn ? user : null, csrf: 'isolated-statement-csrf' },
      '/api/shop/products': { data: records }, '/api/shop/vehicles': { data: snapshot.vehicles },
      '/api/shop/ai-assets/models': { data: snapshot.models || {} },
      '/api/shop/chat/conversations': { data: [] }, '/api/shop/account/builds': { data: [] },
      '/api/shop/orders': { data: [] },
      '/api/shop/account/orders': { data: [] },
      '/api/shop/account/garage': { user, garage: { vehicleIds: [], defaultVehicleId: null, revision: 0 } },
      '/api/shop/experience/home': { data: { config: { ...DEFAULT_EXPERIENCE, productId: 'ohlins' }, version: 1 } },
    };
    if (url.pathname === '/api/shop/chat/events') return route.fulfill({ status: 204 });
    if (responses[url.pathname]) return route.fulfill({ json: responses[url.pathname] });
    evidence.unexpected.push(url.pathname); return route.fulfill({ status: 404, json: {} });
  });
  const page = await context.newPage(); page.setDefaultTimeout(30000);
  page.on('pageerror', error => evidence.errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') evidence.consoleErrors.push(message.text()); });
  return { page, context, evidence };
}
async function read(page) {
  return page.evaluate(rootSelector => {
    const host = document.querySelector(rootSelector), intro = host?.querySelector('.dsp25-statement'), stage = host?.querySelector('.s25-stage-canvas'), canvas = stage?.querySelector('canvas'), carousel = host?.querySelector('[data-showroom-carousel]');
    const rect = node => { const r = node?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom } : null; };
    const style = node => node ? Object.fromEntries(['opacity', 'visibility', 'display', 'backgroundColor', 'transform'].map(key => [key, getComputedStyle(node)[key]])) : null;
    const visible = node => { for (let el = node; el; el = el.parentElement) { const s = getComputedStyle(el); if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) <= .001) return false; } return !!node; };
    const parse = text => { try { return JSON.parse(text); } catch { return null; } };
    const qa = window.statementQA, gl = canvas?.getContext('webgl2'), debug = gl?.getExtension('WEBGL_debug_renderer_info');
    if (canvas && !qa.ids.has(canvas)) qa.ids.set(canvas, qa.nextId++);
    return { now: performance.now(), scrollY, viewport: { width: innerWidth, height: innerHeight }, overflow: document.documentElement.scrollWidth - innerWidth,
      tailSpace: host ? Number.parseFloat(getComputedStyle(host).getPropertyValue('--showroom-tail-space')) || 0 : 0,
      root: { ...host?.dataset }, runway: { ...host?.querySelector('.dsp25-motion-runway')?.dataset }, intro: { ...intro?.dataset, text: intro?.textContent.replace(/\s+/g, ' ').trim(), ariaHidden: intro?.getAttribute('aria-hidden'), inert: intro?.inert, style: style(intro), rect: rect(intro), heading: rect(intro?.querySelector('h2')), visible: visible(intro) },
      words: [...(intro?.querySelectorAll('[data-statement-word]') || [])].map(node => ({ text: node.textContent, reveal: Number(node.dataset.reveal), opacity: Number(getComputedStyle(node).opacity), transform: getComputedStyle(node).transform, filter: getComputedStyle(node).filter, rect: rect(node) })),
      stage: { ...stage?.dataset }, models: parse(stage?.dataset.showroomModels) || [], oldModels: parse(stage?.dataset.galleryModels) || [], canvas: { count: host?.querySelectorAll('canvas').length || 0, visible: visible(canvas), id: canvas ? qa.ids.get(canvas) : null, rect: rect(canvas) },
      carousel: { ...carousel?.dataset, visible: visible(carousel), inert: carousel?.inert, ariaHidden: carousel?.getAttribute('aria-hidden') },
      studioUI: [...(carousel?.children || [])].filter(el => !el.classList.contains('showroom25-announcement')).map(el => ({ class: el.className?.baseVal ?? el.className, translate: getComputedStyle(el).translate, rect: rect(el) })),
      gpu: debug ? { vendor: gl.getParameter(debug.UNMASKED_VENDOR_WEBGL), renderer: gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) } : null,
      graphicsError: gl?.getError(), qa: { draws: qa.draws, detachedDraws: qa.detachedDraws, maxCanvases: qa.maxCanvases },
      topLayers: document.elementsFromPoint(innerWidth / 2, innerHeight / 2).slice(0, 8).map(el => ({ tag: el.tagName, class: el.className?.baseVal ?? el.className, z: getComputedStyle(el).zIndex, opacity: getComputedStyle(el).opacity })),
      bodyOverflow: getComputedStyle(document.body).overflowY, htmlOverflow: getComputedStyle(document.documentElement).overflowY };
  }, rootSelector);
}
async function seek(page, p) {
  await page.evaluate(p => { const track = document.querySelector('.dsp25-motion-runway'); scrollTo({ top: (p === 1 ? Math.ceil : Math.round)(Number(track.dataset.galleryStart) + Number(track.dataset.galleryDistance) * p) + (p === 1 ? 2 : 0), behavior: 'instant' }); }, p);
  await page.waitForFunction(p => Math.abs(Number(document.querySelector('[data-studio="spatial25"]').dataset.galleryProgress) - p) < .0006, p);
  await wait(80); return read(page);
}
async function open(page, base, path = '/') {
  await page.goto(new URL(path, base).href, { waitUntil: 'domcontentloaded' }); await root(page).waitFor();
  await root(page).and(page.locator('[data-allowed="true"]')).waitFor({ timeout: 60000 });
  await page.evaluate(() => document.fonts.ready); await page.locator('.dsp25-motion-runway[data-gallery-distance]').waitFor();
  return seek(page, 0);
}
async function pause(page) {
  const button = carousel(page).getByRole('button', { name: /pause.*autoplay/i }); if (await button.count()) await button.click();
}
async function settle(page, allowError = false) {
  await page.waitForFunction(allowError => {
    const el = document.querySelector('[data-showroom-carousel]'), stage = document.querySelector('[data-studio="spatial25"] .s25-stage-canvas');
    if (!el || el.dataset.carouselMoving !== 'false') return false;
    if (allowError && stage?.dataset.phase === 'error') return true;
    if (el.dataset.ready !== 'true') return false;
    return JSON.parse(stage?.dataset.showroomModels || '[]').some(m => m.id === el.dataset.carouselProduct && m.ready && m.visible && m.rendered && Math.abs(m.offset) < .001);
  }, allowError, { timeout: 120000 });
  await wait(100); return read(page);
}
function clean(evidence) {
  assert.deepEqual(evidence.blockedWrites, []); assert.deepEqual(evidence.unexpected, []); assert.deepEqual(evidence.errors, []);
  assert.deepEqual(evidence.consoleErrors.filter(s => /shader error|validate_status|framebuffer.*incomplete|invalid_(?:operation|enum|value)/i.test(s)), []);
  assert.ok(evidence.external.every(origin => ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'].includes(origin)), 'Only existing font CSS may attempt an external request; all external requests are blocked.');
}
function layout(state) {
  assert.ok(state.overflow <= 1, `Horizontal overflow ${state.overflow}`); assert.ok(state.canvas.count <= 1); assert.ok(state.qa.maxCanvases <= 1); assert.equal(state.qa.detachedDraws, 0);
  assert.ok(!/hidden|clip/.test(state.bodyOverflow)); assert.ok(!/hidden|clip/.test(state.htmlOverflow));
}
function statement(state) {
  layout(state); assert.equal(state.intro.text, STATEMENT_TEXT25); assert.equal(state.words.map(w => w.text).join(' '), STATEMENT_TEXT25);
  assert.equal(state.intro.ariaHidden, 'false'); assert.equal(state.intro.inert, false);
  assert.ok(state.words.every(w => w.rect.x >= -1 && w.rect.right <= state.viewport.width + 1), 'Every word fits the viewport.');
  assert.equal(state.carousel.inert, true, 'Hidden Studio controls remain inert.');
  assert.ok(!state.canvas.visible || !state.models.some(model => model.visible), 'The retained scene has no visible 3D during the statement.');
}
async function blackPixels(page) {
  const png = await page.screenshot();
  return page.evaluate(async encoded => {
    const data = Uint8Array.from(atob(encoded), c => c.charCodeAt(0)), image = await createImageBitmap(new Blob([data], { type: 'image/png' }));
    const canvas = new OffscreenCanvas(image.width, image.height), ctx = canvas.getContext('2d'); ctx.drawImage(image, 0, 0);
    const samples = [.25, .5, .75].flatMap(x => [.28, .5, .72].map(y => [...ctx.getImageData(Math.round(image.width * x), Math.round(image.height * y), 1, 1).data]));
    const area = ctx.getImageData(Math.round(image.width * .2), Math.round(image.height * .25), Math.round(image.width * .6), Math.round(image.height * .5)).data;
    let brightPixels = 0; for (let i = 0; i < area.length; i += 4) if (area[i] > 100 && area[i + 1] > 100 && area[i + 2] > 100) brightPixels++;
    return { samples, maxRGB: Math.max(...samples.flatMap(pixel => pixel.slice(0, 3))), brightPixels };
  }, png.toString('base64'));
}
async function drag(page) {
  const surface = page.locator('[data-carousel-drag]').first(), box = await surface.boundingBox(); assert.ok(box);
  const x = box.x + box.width * .68, y = box.y + Math.min(box.height * .4, 250);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - Math.min(320, box.width * .4), y + 2, { steps: 18 });
  const release = await read(page); await page.mouse.up(); const after = await read(page);
  assert.ok(Math.abs(Number(release.root.carouselProgress) - Number(after.root.carouselProgress)) < .12);
  return { release, after, settled: await settle(page) };
}

async function baseline(browser, base, viewport) {
  const {page,context,evidence}=await fixture(browser,base,{viewport}), result={viewport,evidence};
  try {
    await open(page,base); await seek(page,1); await pause(page); result.studio=await settle(page); await shot(page,'baseline-studio-'+viewport.width);
    for(let i=0;i<10;i++){await page.mouse.wheel(0,800); await wait(90);}
    await wait(200); result.down=await read(page); await shot(page,'baseline-down-'+viewport.width);
    result.page=await page.evaluate(()=>({height:document.documentElement.scrollHeight,viewport:innerHeight,scrollY,footer:document.querySelector('footer')?.getBoundingClientRect().toJSON(),selection:document.querySelector('.dsp25-selection')?.getBoundingClientRect().toJSON(),headers:[...document.querySelectorAll('header')].map(n=>({class:n.className,rect:n.getBoundingClientRect().toJSON()}))}));
  }catch(error){result.failure=error.message;await shot(page,'baseline-failure-'+viewport.width).catch(()=>{});throw error;}
  finally{await context.close();await writeFile(join(output,'baseline-'+viewport.width+'.json'),JSON.stringify(result,null,2));}
  return result;
}
const activeId = state => state.carousel.carouselProduct;
const samePosition = (before, after) => {
  assert.equal(activeId(after), activeId(before), 'Opening and closing a dialog preserves the selected product.');
  assert.ok(Math.abs(after.scrollY - before.scrollY) <= 1, `Page scroll preserved (${before.scrollY} → ${after.scrollY}).`);
  assert.ok(Math.abs(Number(after.root.carouselProgress) - Number(before.root.carouselProgress)) < .00001, 'Dialog does not advance carousel progress.');
};
async function details(page) {
  const state = await read(page);
  return { ...state, layout: await page.evaluate(() => {
    const visible = node => {
      if (!node || !node.getClientRects().length) return false;
      for (let el = node; el; el = el.parentElement) { const s = getComputedStyle(el); if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < .001) return false; }
      return true;
    };
    const box = node => { const r = node?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height } : null; };
    const carousel = document.querySelector('[data-showroom-carousel]'), canvas = document.querySelector('.s25-stage-canvas canvas');
    const selectors = { hero: '.dsp25-hero', headline: '[data-carousel-headline]', panel: '[data-carousel-panel]', previous: '[aria-label="Previous product"]', next: '[aria-label="Next product"]', counter: '.showroom25-counter', price: '.showroom25-price', view: '[data-carousel-action="view-product"]', inspect: '[data-carousel-action="inspect"]' };
    const nodes = Object.fromEntries(Object.entries(selectors).map(([key, selector]) => {
      const node = document.querySelector(selector), r = box(node), hit = r && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return [key, { rect: r, visible: visible(node), text: node?.textContent, centreUnobstructed: !!node && (node === hit || node.contains(hit)), href: node?.getAttribute('href') }];
    }));
    const parse = value => { try { return JSON.parse(value); } catch { return null; } };
    return { nodes, pageHeight: document.documentElement.scrollHeight, maxY: document.documentElement.scrollHeight - innerHeight,
      canvas: box(canvas), modelReference: parse(document.querySelector('.s25-stage-canvas')?.dataset.showroomReference),
      dragTouchAction: getComputedStyle(document.querySelector('[data-carousel-drag]')).touchAction,
      headers: [...document.querySelectorAll('header')].filter(visible).map(node => ({ class: node.className, rect: box(node), text: node.textContent, background: getComputedStyle(node).backgroundColor })),
      oldNav: [...document.querySelectorAll('.c23-main-nav, .one-nav, .dsp25-header-links, .dth-demo-banner')].filter(visible).map(node => ({ class: node.className, rect: box(node), text: node.textContent })),
      brands: [...document.querySelectorAll('.showroom25-brand, .dsp25-header-brand, .one-brand, .c23-brand, .dth-terminal-brand25')].filter(visible).map(n=>n.className),
      trailing: [...document.querySelectorAll('.dsp25-selection, .dsp25-live-end, .dth-footer')].filter(visible).map(node => ({ class: node.className, rect: box(node) })),
      headerGap: document.querySelector('.dsp25-motion-runway')?.getBoundingClientRect().top + scrollY,
      stageCamera: parse(canvas?.dataset.spatialCamera25), control: parse(canvas?.dataset.carouselControl25),
      dialogCount: document.querySelectorAll('dialog[open]').length,
    };
  }) };
}
function terminalLayout(state) {
  layout(state);
  assert.equal(state.canvas.count, 1, 'Exactly one React Three Fiber Canvas.');
  assert.ok(state.gpu?.renderer && !/SwiftShader|software/i.test(state.gpu.renderer), 'Hardware WebGL is required.');
  assert.ok(state.models.some(model => model.id === activeId(state) && model.visible && model.rendered && model.ready), 'The actual selected catalog GLB is rendered.');
  for (const name of ['hero', 'headline', 'panel', 'previous', 'next', 'counter', 'price', 'view', 'inspect']) {
    const item = state.layout.nodes[name], r = item.rect;
    assert.ok(item.visible && r && r.width > 0 && r.height > 0, `${name} is visible.`);
    assert.ok(r.x >= -1 && r.right <= state.viewport.width + 1 && r.y >= -1 && r.bottom <= state.viewport.height + 1, `${name} fits viewport: ${JSON.stringify(r)}.`);
    if (['previous', 'next', 'view', 'inspect'].includes(name)) assert.ok(item.centreUnobstructed, `${name} hit target is unobstructed.`);
  }
  assert.equal(state.layout.trailing.length, 0, 'There is no old product grid or footer after terminal Studio.');
  assert.ok(Math.abs(state.layout.maxY - state.scrollY) <= 1, 'Studio is the natural document end.');
  assert.ok(state.layout.headerGap <= 1, 'No old header or demo-banner height remains above the runway.');
  assert.equal(state.layout.oldNav.length, 0, 'No old horizontal navigation or technical mode strip is visible.');
  assert.equal(state.layout.headers.length,1,'One visible shell header.');assert.equal(state.layout.brands.length,1,'One visible DTH brand.');
  const model=state.models.find(model=>model.id===activeId(state));assert.ok(model.bounds);
  assert.ok(model.bounds.top>=-.001 && model.bounds.bottom<=1.001 && model.bounds.left>=-.001 && model.bounds.right<=1.001,'The actual selected model bounds fit Canvas.');
  assert.ok(state.canvas.rect.y+model.bounds.bottom*state.canvas.rect.height<=state.layout.nodes.panel.rect.y+1,'The product panel does not cover the selected model bounds.');
  const product = products.find(product => product.id === activeId(state)); assert.ok(product);
  assert.equal(state.layout.nodes.view.href, `/products/${product.slug}`, 'View product targets the current real catalog slug.');
}
async function nativeForward(page) {
  for (let i = 0; i < 30; i++) {
    if (await root(page).getAttribute('data-gallery-complete') === 'true') break;
    await page.mouse.wheel(0, 350); await wait(110);
  }
  await root(page).and(page.locator('[data-gallery-complete="true"]')).waitFor();
  await pause(page); return settle(page);
}
async function terminalWheels(page) {
  await page.mouse.move(30, Math.round((await page.viewportSize()).height * .5));
  const before = await details(page), states = [];
  for (let i = 0; i < 10; i++) { await page.mouse.wheel(0, 950); await wait(110); const state = await details(page); samePosition(before, state); terminalLayout(state); states.push({ scrollY: state.scrollY, hero: state.layout.nodes.hero.rect, gallery: state.root.galleryProgress, product: activeId(state) }); }
  return { before, states };
}
async function touchDrag(page) {
  const surface = page.locator('[data-carousel-drag]'), box = await surface.boundingBox(); assert.ok(box);
  const x = box.x + box.width * .72, y = box.y + box.height * .4, end = x - Math.min(240, box.width * .52), client = await page.context().newCDPSession(page);
  const touch = async (type, points) => client.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x,y]) => ({ x, y, radiusX: 3, radiusY: 3, force: 1 })) });
  try {
    await touch('touchStart', [[x,y]]);
    for (let i = 1; i <= 14; i++) { await touch('touchMove', [[x + (end - x) * i / 14, y + 2]]); await wait(12); }
    await touch('touchEnd', []); return await settle(page);
  } finally { await client.detach(); }
}
async function nativeTouchReverse(page) {
  const box=await page.locator('[data-carousel-drag]').boundingBox(),client=await page.context().newCDPSession(page),x=box.x+box.width*.5,y=box.y+box.height*.22,end=Math.min(box.y+box.height*.86,y+350);
  try{await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=16;i++){await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+(end-y)*i/16}]});await wait(16);}await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await wait(450);return details(page);}finally{await client.detach();}
}
const menuButton = page => page.getByRole('button', { name: 'Menu', exact: true });
const menuDialog = page => page.getByRole('dialog').filter({ has: page.getByRole('link', { name: 'Studio', exact: true }) });
async function openMenu(page) { await menuButton(page).click(); const dialog = menuDialog(page); await dialog.waitFor({ state: 'visible' }); await wait(260); return dialog; }
async function menuExercise(page, label, expectedCount = 0) {
  const before = await details(page), dialog = await openMenu(page), result = { before };
  await shot(page,`menu-open-${label}`); result.overlay = await dialog.evaluate(node => {
    const r = node.getBoundingClientRect(), s = getComputedStyle(node);
    return { rect: { x:r.x,y:r.y,right:r.right,bottom:r.bottom }, contentWidth:document.documentElement.clientWidth, background: s.backgroundColor, backdrop:getComputedStyle(node,'::backdrop').backgroundColor, focused: node.contains(document.activeElement), modal: node.matches(':modal'), scrollHeight: node.scrollHeight, clientHeight: node.clientHeight,
      links: [...node.querySelectorAll('a')].map(n => ({ text:n.textContent.trim(),href:n.getAttribute('href'),label:n.getAttribute('aria-label') })) };
  });
  await writeFile(join(output,`menu-overlay-${label}.json`),JSON.stringify(result.overlay,null,2));
  assert.ok(result.overlay.focused && result.overlay.modal, 'Native modal owns focus and blocks background input.');
  assert.ok(result.overlay.rect.x <= 1 && result.overlay.rect.y <= 1 && result.overlay.rect.right >= before.layout.headers[0].rect.right-1 && result.overlay.rect.bottom >= before.viewport.height-1, 'Menu fills the original page content area; its native backdrop covers the scrollbar compensation.');
  assert.ok((result.overlay.backdrop.match(/[\d.]+/g)||[]).slice(0,3).every(x=>Number(x)<30),'The modal backdrop covers the entire viewport in the same near-black.');
  assert.ok((result.overlay.background.match(/[\d.]+/g)||[]).slice(0,3).every(x => Number(x)<30), 'Menu uses near-black background.');
  for(const [name,href] of [['Studio','/'],['Build','/shop?mode=build'],['Shop','/shop'],['Story','/story']]) assert.equal(await dialog.getByRole('link',{name,exact:true}).getAttribute('href'),href);
  const account = dialog.locator('a[href="/account"]'), bag = dialog.locator('a[href="/bag"]');
  assert.equal(await account.count(),1); assert.equal(await bag.count(),1); assert.match(await account.innerText(), /My DTH/i);
  assert.match(`${await bag.getAttribute('aria-label')} ${await bag.innerText()}`, new RegExp(`\\b${expectedCount}\\b`));
  assert.ok(await dialog.getByRole('button', { name: /choose.*vehicle|shopping vehicle/i }).count());
  for(let i=0;i<16;i++){await page.keyboard.press(i%5===0?'Shift+Tab':'Tab'); assert.equal(await dialog.evaluate(n=>n.contains(document.activeElement)),true,'Tab stays in menu.');}
  await dialog.hover(); for(let i=0;i<5;i++){await page.mouse.wheel(0,650);await wait(70);}
  result.scrolled = await details(page); samePosition(before,result.scrolled);
  result.reachable=await dialog.locator('a[href="/bag"]').evaluate(node=>{node.focus();const r=node.getBoundingClientRect();return {y:r.y,bottom:r.bottom,view:innerHeight};});
  assert.ok(result.reachable.y>=-1 && result.reachable.bottom<=result.reachable.view+1,'Bottom utility remains reachable on a short viewport.');
  await shot(page,`menu-${label}`); await page.keyboard.press('Escape'); await dialog.waitFor({state:'hidden'}); await wait(120);
  result.closed=await details(page); samePosition(before,result.closed); assert.equal(await menuButton(page).evaluate(n=>n===document.activeElement),true,'Escape restores focus to Menu.');
  await openMenu(page); await menuDialog(page).getByRole('button',{name:'Close',exact:true}).click(); await menuDialog(page).waitFor({state:'hidden'}); await wait(80);
  samePosition(before,await details(page)); assert.equal(await menuButton(page).evaluate(n=>n===document.activeElement),true,'Close restores focus to Menu.');
  return result;
}
async function collectionExercise(page) {
  const before=await details(page), trigger=page.getByRole('button',{name:/^(the collection|all parts)/i}).first();
  await trigger.click(); const dialog=page.getByRole('dialog',{name:'Find your next part.',exact:true}); await dialog.waitFor({state:'visible'});
  await dialog.hover(); await page.mouse.wheel(0,1000); await wait(150); const during=await details(page); samePosition(before,during);
  const inner=await dialog.evaluate(n=>({scrollTop:n.scrollTop,scrollHeight:n.scrollHeight,clientHeight:n.clientHeight}));
  await page.keyboard.press('Escape'); await dialog.waitFor({state:'hidden'}); await wait(200); const after=await details(page); samePosition(before,after);
  return {before,during,after,inner};
}
async function inspectExercise(page, label) {
  const before=await details(page);await page.getByRole('button',{name:'Inspect',exact:true}).click();await page.getByRole('button',{name:'Rotate right',exact:true}).waitFor();
  await page.getByRole('button',{name:'Rotate right',exact:true}).click();await wait(450);const rotate=await details(page);assert.equal(rotate.canvas.id,before.canvas.id,'Inspect reuses the same Canvas.');assert.equal(activeId(rotate),activeId(before));
  await openMenu(page);await page.keyboard.press('Escape');await menuDialog(page).waitFor({state:'hidden'});await wait(180);const menuClosed=await details(page);samePosition(rotate,menuClosed);assert.equal(menuClosed.canvas.id,before.canvas.id);assert.ok(rotate.layout.stageCamera.position.every((n,i)=>Math.abs(n-menuClosed.layout.stageCamera.position[i])<.005),'Opening and closing Menu retains the inspected camera orientation.');
  await page.getByRole('button',{name:'Expand 3D view',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Expanded 3D product inspection',exact:true});await dialog.waitFor({state:'visible'});
  await dialog.hover();await page.mouse.wheel(0,800);await wait(120);const expanded=await details(page);samePosition(before,expanded);assert.equal(expanded.canvas.id,before.canvas.id,'Expanded Inspect reuses Canvas.');await shot(page,`inspect-${label}`);
  await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});await wait(200);const after=await details(page);samePosition(before,after);assert.equal(after.canvas.id,before.canvas.id);return{before,rotate,expanded,after};
}
async function detailsExercise(page,label) {
  const before=await details(page),trigger=page.getByRole('button',{name:'Details',exact:true});await trigger.click();const dialog=page.locator('.showroom25-details-dialog');await dialog.waitFor({state:'visible'});await dialog.hover();await page.mouse.wheel(0,900);await wait(150);const during=await details(page);samePosition(before,during);const inner=await dialog.evaluate(n=>({scrollTop:n.scrollTop,scrollHeight:n.scrollHeight,clientHeight:n.clientHeight}));await shot(page,`details-${label}`);await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});await wait(200);const after=await details(page);samePosition(before,after);assert.equal(await trigger.evaluate(n=>n===document.activeElement),true,'Details restores trigger focus.');return{before,during,after,inner};
}
async function layoutCase(browser,base,viewport) {
 const label=`${viewport.width}x${viewport.height}`,{page,context,evidence}=await fixture(browser,base,{viewport}),result={label,viewport,evidence};
 try{await open(page,base);await seek(page,1);await pause(page);await settle(page);result.studio=await details(page);terminalLayout(result.studio);await shot(page,`layout-${label}`);result.down=await terminalWheels(page);result.details=await detailsExercise(page,label);result.menu=await menuExercise(page,label);clean(evidence);}
 catch(error){result.failure={message:error.message,stack:error.stack};result.failureState=await details(page).catch(()=>null);await shot(page,`layout-failure-${label}`).catch(()=>{});throw error;}finally{await context.close();await writeFile(join(output,`layout-${label}.json`),JSON.stringify(result,null,2));}return result;
}
async function utilityExercise(page) {
  const before=await details(page);let dialog=await openMenu(page);await dialog.getByRole('button',{name:/choose.*vehicle|shopping vehicle/i}).click();
  const picker=page.getByRole('dialog',{name:'Choose your Yamaha NVX',exact:true});await picker.waitFor({state:'visible'});await picker.hover();await page.mouse.wheel(0,850);await wait(120);samePosition(before,await details(page));await page.keyboard.press('Escape');await picker.waitFor({state:'hidden'});await wait(200);samePosition(before,await details(page));
  dialog=await openMenu(page);await dialog.locator('a[href="/bag"]').click();const cart=page.locator('#dth-cart-drawer');await cart.waitFor({state:'visible'});assert.equal(await menuDialog(page).count(),0);samePosition(before,await details(page));await page.getByRole('button',{name:'Close bag',exact:true}).click();await cart.waitFor({state:'hidden'});await wait(200);samePosition(before,await details(page));
  return {after:await details(page)};
}
async function acceptance(browser,base,viewport,reduced=false) {
  const label=`${viewport.width}x${viewport.height}${reduced?'-reduced':''}`,{page,context,evidence}=await fixture(browser,base,{viewport,reduced}),result={label,viewport,reduced,evidence};
  try{
    result.opening=await open(page,base);await shot(page,`opening-${label}`);result.statement=await seek(page,.58);statement(result.statement);await shot(page,`statement-${label}`);
    await nativeForward(page);result.studio=await details(page);terminalLayout(result.studio);assert.match(result.studio.layout.dragTouchAction,/\bpan-y\b/);await shot(page,`studio-${label}`);
    result.down=await terminalWheels(page);await shot(page,`terminal-down-${label}`);const initial=activeId(result.studio);
    await nav(page).click();result.next=await settle(page);assert.notEqual(activeId(result.next),initial);await nav(page,-1).click();assert.equal(activeId(await settle(page)),initial);
    const touch=viewport.width<600||viewport.width<=900&&viewport.height<500;result.drag=touch?await touchDrag(page):(await drag(page)).settled;assert.notEqual(activeId(result.drag),initial,'Horizontal gesture changes selected product.');
    terminalLayout(await details(page));result.details=await detailsExercise(page,label);result.inspect=await inspectExercise(page,label);result.collection=await collectionExercise(page);result.menu=await menuExercise(page,label);
    if(viewport.width===1440&&viewport.height===900&&!reduced)result.utilities=await utilityExercise(page);
    const studio=await details(page),distance=Number(studio.runway.galleryDistance);if(touch){result.touchReverse=await nativeTouchReverse(page);assert.ok(result.touchReverse.scrollY<studio.scrollY-10,'Native vertical touch scroll returns upward through pan-y.');assert.equal(activeId(result.touchReverse),activeId(studio),'Vertical touch does not select another product.');}
    await page.mouse.move(25,Math.round(viewport.height*.5));await page.mouse.wheel(0,-distance*.45);await wait(450);result.reverse=await details(page);assert.ok(result.reverse.scrollY<studio.scrollY-10);assert.ok(Number(result.reverse.root.galleryProgress)<.8);assert.equal(result.reverse.intro.ariaHidden,'false');await shot(page,`reverse-${label}`);
    clean(evidence);result.checks=['Actual hardware GLB, one Canvas, natural terminal document end, 10 unchanged downwheel endpoints, native upward return.','Visible responsive price/actions/headline/controls, next/previous and horizontal gesture, same-Canvas Inspect.','Dark native modal, keyboard containment, Escape/Close focus restoration, collection/Inspect/menu background isolation.'];
  }catch(error){result.failure={message:error.message,stack:error.stack};result.failureState=await details(page).catch(()=>null);await shot(page,`failure-${label}`).catch(()=>{});throw error;}
  finally{await context.close();await writeFile(join(output,`acceptance-${label}.json`),JSON.stringify(result,null,2));}
  return result;
}
async function routeExercise(browser,base,name,href) {
  const{page,context,evidence}=await fixture(browser,base,{bag:true}),result={name,href,evidence};
  try{
    await open(page,base);await seek(page,1);await pause(page);await settle(page);result.menu=await menuExercise(page,`route-${name}`,3);
    const dialog=await openMenu(page);await dialog.locator(`a[href="${href}"]`).click();
    if(href==='/bag'){const cart=page.locator('#dth-cart-drawer');await cart.waitFor({state:'visible'});await cart.locator('a[href="/bag"]').last().click();}
    await page.waitForURL(url=>url.pathname+url.search===href);await wait(500);
    result.destination=await page.evaluate(()=>({url:location.pathname+location.search,scrollY,height:document.documentElement.scrollHeight,viewport:innerHeight,bodyOverflow:getComputedStyle(document.body).overflowY,htmlOverflow:getComputedStyle(document.documentElement).overflowY,dialogs:document.querySelectorAll('dialog[open]').length,terminal:document.documentElement.dataset.studioSpatial25}));
    assert.equal(result.destination.dialogs,0);assert.ok(!/hidden|clip/.test(result.destination.bodyOverflow));assert.ok(!/hidden|clip/.test(result.destination.htmlOverflow));assert.ok(result.destination.scrollY<=2,'Destination starts at its normal top.');
    await page.mouse.move(30,200);await page.mouse.wheel(0,650);await wait(400);result.scrolled=await page.evaluate(()=>({scrollY,height:document.documentElement.scrollHeight,viewport:innerHeight}));if(result.scrolled.height>result.scrolled.viewport+50)assert.ok(result.scrolled.scrollY>20,`${name} allows native page scrolling.`);await shot(page,`route-${name}`);clean(evidence);
  }catch(error){result.failure={message:error.message,stack:error.stack};await shot(page,`route-${name}-failure`).catch(()=>{});throw error;}
  finally{await context.close();await writeFile(join(output,`route-${name}.json`),JSON.stringify(result,null,2));}return result;
}
async function productExercise(browser,base) {
  const{page,context,evidence}=await fixture(browser,base),result={evidence};
  try{await open(page,base);await seek(page,1);await pause(page);await settle(page);await nav(page).click();result.selected=await settle(page);const product=products.find(p=>p.id===activeId(result.selected));assert.ok(product);await page.getByRole('link',{name:'View product',exact:true}).click();await page.waitForURL(url=>url.pathname===`/products/${product.slug}`);await wait(350);result.destination=await page.evaluate(()=>({pathname:location.pathname,scrollY,bodyOverflow:getComputedStyle(document.body).overflowY,htmlOverflow:getComputedStyle(document.documentElement).overflowY,title:document.querySelector('h1')?.textContent}));assert.ok(result.destination.scrollY<=2);assert.ok(!/hidden|clip/.test(result.destination.bodyOverflow));assert.ok(!/hidden|clip/.test(result.destination.htmlOverflow));assert.ok(result.destination.title?.includes(product.name));await shot(page,'view-product-current-slug');clean(evidence);}
  catch(error){result.failure=error.message;await shot(page,'view-product-failure').catch(()=>{});throw error;}finally{await context.close();await writeFile(join(output,'view-product.json'),JSON.stringify(result,null,2));}return result;
}
async function catalogExercise(browser,base,viewport) {
 const label=`${viewport.width}x${viewport.height}`,{page,context,evidence}=await fixture(browser,base,{viewport}),result={label,evidence,steps:[]};
 try{await open(page,base);await seek(page,1);await pause(page);await settle(page);for(let i=0;i<products.length;i++){const state=await details(page);terminalLayout(state);result.steps.push({product:activeId(state),canvasId:state.canvas.id,model:state.models.find(model=>model.id===activeId(state)),panel:state.layout.nodes.panel,view:state.layout.nodes.view});await nav(page).click();await settle(page);}assert.equal(new Set(result.steps.map(s=>s.product)).size,products.length,'Every one of the 20 real catalog GLBs renders as the selected product.');assert.equal(new Set(result.steps.map(s=>s.canvasId)).size,1,'All catalog changes retain one Canvas.');await shot(page,`catalog-wrap-${label}`);clean(evidence);}
 catch(error){result.failure=error.message;result.failureState=await details(page).catch(()=>null);await shot(page,`catalog-failure-${label}`).catch(()=>{});throw error;}finally{await context.close();await writeFile(join(output,`catalog-${label}.json`),JSON.stringify(result,null,2));}return result;
}
async function failureExercise(browser,base) {
  const failModel=products.find(p=>p.id==='ohlins').modelUrl.split('?')[0],{page,context,evidence}=await fixture(browser,base,{failModel}),result={evidence};
  try{await open(page,base);await seek(page,1);await pause(page);result.failed=await settle(page,true);assert.equal(result.failed.stage.phase,'error');assert.ok(evidence.failedGLBs.includes(failModel));assert.equal(await page.getByRole('button',{name:'Inspect',exact:true}).isDisabled(),true);assert.ok(await page.getByRole('alert').filter({hasText:/could not|unavailable|failed/i}).isVisible());await shot(page,'failed-glb');await nav(page).click();result.recovered=await settle(page);assert.notEqual(activeId(result.recovered),'ohlins');terminalLayout(await details(page));clean(evidence);}
  catch(error){result.failure=error.message;await shot(page,'failed-glb-failure').catch(()=>{});throw error;}finally{await context.close();await writeFile(join(output,'failed-glb.json'),JSON.stringify(result,null,2));}return result;
}
async function record(browser,base) {
  const{page,context,evidence}=await fixture(browser,base,{video:true}),result={evidence,chapters:[]};let video;
  const chapter=async label=>result.chapters.push({label,at:Date.now(),scrollY:await page.evaluate(()=>scrollY),product:await carousel(page).count()?await carousel(page).getAttribute('data-carousel-product'):null});
  try{
    await open(page,base);video=page.video();result.start=Date.now();await chapter('Black opening');await wait(800);
    const d=Number((await read(page)).runway.galleryDistance);for(let i=0;i<10;i++){await page.mouse.wheel(0,d*.056);await wait(170);}await chapter('Native statement');await wait(1000);
    for(let i=0;i<10;i++){await page.mouse.wheel(0,d*.06);await wait(130);}await nativeForward(page);await chapter('Terminal Studio');await wait(700);
    await terminalWheels(page);await chapter('Ten downwheels: natural page end');await wait(600);await nav(page).click();await settle(page);await wait(600);await drag(page);await chapter('Next and horizontal drag');await wait(600);
    const menu=await openMenu(page);await chapter('Dark Menu');await wait(900);await menu.getByRole('link',{name:'Shop',exact:true}).click();await page.waitForURL(url=>url.pathname==='/shop');await wait(900);await page.mouse.move(30,220);await page.mouse.wheel(0,680);await wait(800);await chapter('Shop: normal page scroll');result.end=Date.now();clean(evidence);
  }catch(error){result.failure=error.message;throw error;}finally{await context.close();if(video)result.video=await video.path();await writeFile(join(output,'recording.json'),JSON.stringify(result,null,2));}return result;
}

process.env.VITE_STORE_MODE='api'; process.env.VITE_SHOP_API_URL='/api/shop'; process.env.VITE_EXPERIENCE_TESTS='true';
const probe=portProbe(); await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port; await new Promise(r=>probe.close(r));
const vite=await createServer({...viteConfig,root:fileURLToPath(new URL('../../frontend/',import.meta.url)),configFile:false,envFile:false,cacheDir:join(output,'vite-cache'),server:{...viteConfig.server,host:'127.0.0.1',port,strictPort:true,hmr:false,proxy:{}}});
let browser;
try{
 const original=await assets();await writeFile(join(output,'assets.json'),JSON.stringify(original,null,2));await writeFile(join(output,'catalog-readonly-snapshot.json'),JSON.stringify(snapshot,null,2));
 await vite.listen();const base=new URL(vite.resolvedUrls.local[0]);browser=await chromium.launch({executablePath:process.env.DTH_CHROMIUM_EXECUTABLE||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 const flags=process.argv.slice(2),all=!flags.length,results=[];
 const apiHealth=await fetch('http://127.0.0.1:5000/api/shop/products',{signal:AbortSignal.timeout(1800)}).then(async r=>({checkedAt:new Date().toISOString(),available:r.ok,status:r.status})).catch(e=>({checkedAt:new Date().toISOString(),available:false,error:e.message}));
 if(flags.includes('--baseline'))for(const vp of [desktop,mobile])results.push(await baseline(browser,base,vp));
 if(flags.includes('--layouts'))for(const vp of [{width:1366,height:768},mobile,{width:390,height:667},{width:844,height:390},{width:568,height:320},{width:1440,height:650}])results.push(await layoutCase(browser,base,vp));
 if(all||flags.includes('--desktop'))results.push(await acceptance(browser,base,desktop));
 if(flags.includes('--shorttarget'))results.push(await layoutCase(browser,base,{width:568,height:320}));
 if(all||flags.includes('--responsive'))for(const vp of [{width:1366,height:768},mobile,{width:844,height:390},{width:1440,height:650}])results.push(await acceptance(browser,base,vp));
 if(all||flags.includes('--reduced'))results.push(await acceptance(browser,base,mobile,true));
 if(all||flags.includes('--routes')){for(const [name,href]of[['shop','/shop'],['build','/shop?mode=build'],['story','/story'],['account','/account'],['bag','/bag']])results.push(await routeExercise(browser,base,name,href));results.push(await productExercise(browser,base));}
 if(all||flags.includes('--catalog'))for(const vp of [desktop,mobile])results.push(await catalogExercise(browser,base,vp));
 if(all||flags.includes('--failure'))results.push(await failureExercise(browser,base));
 if(all||flags.includes('--record'))results.push(await record(browser,base));
 assert.deepEqual(await assets(),original,'All 20 source GLB hashes remain unchanged.');
 await writeFile(join(output,(flags.includes('--baseline')?'baseline-suite':`suite${all?'':'-'+flags.map(f=>f.replace(/^--/,'')).join('-')}`)+'.json'),JSON.stringify({browser:await browser.version(),base:base.origin,sourceSnapshot:snapshotPath,apiHealth,originalAssets:original,results,limitations:['API/auth/catalog are isolated in-memory response fixtures; live authentication/MongoDB are not certified.','Real original catalog GLBs rendered on desktop Chrome hardware WebGL; mobile is touch/viewport emulation.','No FPS or GPU timing benchmark is claimed.']},null,2));console.log(`PASS ${results.length} terminal Studio cases; ${original.length} original GLB hashes unchanged; temporary server closed in finally.`);
}finally{try{await browser?.close();}finally{await vite.close();}}
