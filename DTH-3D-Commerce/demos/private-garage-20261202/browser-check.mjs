/** Isolated Private Garage demo acceptance, real local GLBs and installed Chrome.
 * Never starts/stops a backend or submits application data.
 * DTH_GARAGE_DEMO_URL=http://127.0.0.1:<demo-port>/ node demos/private-garage-20261202/browser-check.mjs
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const bundled = join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || (existsSync(bundled) ? bundled : 'playwright'));
const base = new URL(process.env.DTH_GARAGE_DEMO_URL || 'http://127.0.0.1:5186/');
const output = process.env.DTH_GARAGE_DEMO_EVIDENCE || join(homedir(), '.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/private-garage-demo-20261202');
await mkdir(output, { recursive: true });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const screenshot = (page, name) => page.screenshot({ path: join(output, `${name}.png`) });
const parse = value => { try { return JSON.parse(value); } catch { return null; } };

async function assetHashes() {
  return Promise.all(['v2', 'v3'].map(async version => {
    const path = fileURLToPath(new URL(`../../frontend/public/models/nvx/nvx-${version}.glb`, import.meta.url));
    const data = await readFile(path);
    assert.equal(data.readUInt32LE(0), 0x46546c67);
    assert.equal(data.readUInt32LE(4), 2);
    assert.equal(data.readUInt32LE(8), data.length);
    return { version, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') };
  }));
}

async function fixture(browser, viewport, { reduced = false, video = false, failGLB = false, delayGLB = false, noWebGL = false } = {}) {
  const evidence = { errors: [], consoleErrors: [], apiRequests: [], external: [], writes: [], glbs: [], failed: [] };
  const faults = { failGLB, delayGLB };
  const context = await browser.newContext({ viewport, hasTouch: viewport.width < 600, isMobile: viewport.width < 600,
    serviceWorkers: 'block', reducedMotion: reduced ? 'reduce' : 'no-preference',
    ...(video ? { recordVideo: { dir: output, size: viewport } } : {}) });
  if(noWebGL)await context.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return /webgl/i.test(type)?null:get.call(this,type,...args);};});
  await context.addInitScript(() => {
    window.garageQA = { draws: 0, detachedDraws: 0, maxCanvases: 0, nextId: 1, ids: new WeakMap() };
    const owned = new WeakSet();
    new MutationObserver(() => { window.garageQA.maxCanvases = Math.max(window.garageQA.maxCanvases, document.querySelectorAll('canvas').length); }).observe(document, { childList: true, subtree: true });
    for (const name of ['WebGLRenderingContext', 'WebGL2RenderingContext']) {
      const proto = window[name]?.prototype;
      if (!proto) continue;
      for (const method of ['drawArrays', 'drawElements']) {
        const original = proto[method];
        proto[method] = function (...args) {
          owned.add(this.canvas); window.garageQA.draws++;
          if (!this.canvas.isConnected) window.garageQA.detachedDraws++;
          return original.apply(this, args);
        };
      }
    }
  });
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== base.origin) { evidence.external.push(url.origin); return route.abort(); }
    if (url.pathname.startsWith('/api/')) { evidence.apiRequests.push(`${request.method()} ${url.pathname}`); return route.fulfill({ status: 405, body: 'Offline demo: API disabled.' }); }
    if (request.method() !== 'GET') { evidence.writes.push(`${request.method()} ${url.pathname}`); return route.fulfill({ status: 405, body: 'Read-only demo test.' }); }
    if (url.pathname.endsWith('.glb')) {
      evidence.glbs.push(url.pathname);
      if (faults.failGLB) { evidence.failed.push(url.pathname); return route.fulfill({ status: 503, body: 'Isolated asset failure.' }); }
      if (faults.delayGLB) await wait(1600);
    }
    return route.continue();
  });
  const page = await context.newPage(); page.setDefaultTimeout(30000);
  page.on('pageerror', error => evidence.errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') evidence.consoleErrors.push(message.text()); });
  return { context, page, evidence, faults };
}

async function read(page) {
  return page.evaluate(() => {
    const parse = value => { try { return JSON.parse(value); } catch { return null; } };
    const root = document.querySelector('[data-garage-demo], [data-private-garage-demo], [data-demo-state]');
    const scene = document.querySelector('[data-garage-scene], [data-vehicle-scene]');
    const rect = node => { const r = node?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom } : null; };
    const canvas = document.querySelector('canvas'), qa = window.garageQA;
    if (canvas && !qa.ids.has(canvas)) qa.ids.set(canvas, qa.nextId++);
    const gl = canvas?.getContext('webgl2'), debug = gl?.getExtension('WEBGL_debug_renderer_info');
    return {
      viewport: { width: innerWidth, height: innerHeight }, scrollY, overflow: document.documentElement.scrollWidth - innerWidth,
      root: root ? { ...root.dataset } : null, state: parse(root?.dataset.demoState),
      scene: scene ? { ...scene.dataset } : null, sceneRect: rect(scene), canvasRect: rect(canvas),
      fittedBounds: parse(scene?.dataset.fittedBounds), cameraPosition: scene?.dataset.cameraPosition?.split(',').map(Number),
      canvases: document.querySelectorAll('canvas').length, canvasId: canvas ? qa.ids.get(canvas) : null,
      qa: { draws: qa.draws, detachedDraws: qa.detachedDraws, maxCanvases: qa.maxCanvases },
      gpu: debug ? { vendor: gl.getParameter(debug.UNMASKED_VENDOR_WEBGL), renderer: gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) } : null,
      htmlOverflow: getComputedStyle(document.documentElement).overflowY, bodyOverflow: getComputedStyle(document.body).overflowY,
      dialogs: [...document.querySelectorAll('dialog[open]')].map(node => ({ label: node.getAttribute('aria-label'), text: node.textContent.trim().slice(0, 1500), rect: rect(node) })),
      focused: { tag: document.activeElement?.tagName, text: document.activeElement?.textContent?.trim(), label: document.activeElement?.getAttribute('aria-label') },
      buttons: [...document.querySelectorAll('button')].filter(node => node.getClientRects().length).map(node => ({ text: node.textContent.trim(), label: node.getAttribute('aria-label'), disabled: node.disabled, rect: rect(node) })),
    };
  });
}

async function ready(page, vehicleId = 'yamaha-nvx-v3') {
  await page.waitForFunction(id => {
    const scene = document.querySelector('[data-vehicle-scene]');
    return scene?.dataset.state === 'ready' && scene.dataset.visibleVehicle === id && scene.dataset.drawnVehicle === id && Number(scene.dataset.renderCount) > 0;
  }, vehicleId, { timeout: 120000 });
  await wait(650);
  return read(page);
}

function inside(rect, viewport, label) {
  assert.ok(rect && rect.width > 0 && rect.height > 0, `${label} has a real visible rectangle.`);
  assert.ok(rect.x >= -1 && rect.right <= viewport.width + 1 && rect.y >= -1 && rect.bottom <= viewport.height + 1,
    `${label} stays inside the current viewport: ${JSON.stringify(rect)}.`);
}

function heroLayout(state) {
  assert.ok(state.overflow <= 1, 'No horizontal page overflow.');
  assert.equal(state.canvases, 1, 'Exactly one renderer canvas.');
  assert.ok(state.qa.draws > 0, 'The WebGL renderer has actually issued draw calls.');
  assert.ok(state.qa.maxCanvases <= 1, 'No overlapping hidden renderer canvases.');
  inside(state.canvasRect, state.viewport, 'Vehicle Canvas');
  const bounds = state.fittedBounds;
  assert.ok(bounds && [...bounds.min, ...bounds.max].every(Number.isFinite), 'Measured projected original vehicle bounds exist.');
  assert.ok(bounds.min[0] >= -1 && bounds.max[0] <= 1 && bounds.min[1] >= -1 && bounds.max[1] <= 1,
    `All original model bounds fit the camera: ${JSON.stringify(bounds)}.`);
  for (const name of ['Change vehicle', 'Details', 'Inspect']) {
    const button = state.buttons.find(item => item.text === name || item.label === name);
    assert.ok(button, `${name} remains available.`); inside(button.rect, state.viewport, name);
  }
  const primary = state.buttons.find(item => /^Start a build$/.test(item.text));
  assert.ok(primary && !primary.disabled, 'One actionable Start a build CTA.'); inside(primary.rect, state.viewport, 'Start a build');
}

function clean(evidence) {
  assert.deepEqual(evidence.errors, [], 'No blocking JavaScript errors.');
  assert.deepEqual(evidence.apiRequests, [], 'The demo must not call production/API routes.');
  assert.deepEqual(evidence.writes, [], 'The demo must not submit network writes.');
}

async function open(page, { scenario, view } = {}) {
  const url = new URL(base);
  if (scenario) url.searchParams.set('scenario', scenario);
  if (view) url.searchParams.set('view', view);
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await page.locator('.gd-app[data-demo-state]').waitFor();
}

const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });
const button = (page, name) => page.getByRole('button', { name, exact: true });
async function show(page, action, title = action) {
  await button(page, action).click(); await dialog(page, title).waitFor({ state: 'visible' }); await wait(320);
  assert.ok(await dialog(page, title).evaluate(node => node.contains(document.activeElement)), 'Opening focuses the native modal.');
  return dialog(page, title);
}
async function dismiss(page, title, trigger) {
  await page.keyboard.press('Escape'); await dialog(page, title).waitFor({ state: 'hidden' }); await wait(150);
  if (trigger) assert.equal(await button(page, trigger).evaluate(node => document.activeElement === node), true, 'Escape restores focus to the opening control.');
}
async function choose(page, version) {
  const panel = await show(page, 'Change vehicle');
  await panel.getByRole('button', { name: new RegExp(`^NVX ${version}\\b`) }).click();
  await panel.waitFor({ state: 'hidden' }); await wait(100);
}
function identities(state) { return { shoppingId: state.shoppingId, garage: state.garage }; }
async function accountView(page, view) {
  const panel = await show(page, 'My DTH');
  await panel.getByRole('button', { name: new RegExp(`^${view}\\b`) }).click();
  await panel.waitFor({ state: 'hidden' }); await wait(220);
}
async function keyboardModal(page, name) {
  const panel = dialog(page, name);
  const count = await panel.locator('button:not(:disabled),a[href]').count();
  for (let i = 0; i < count + 2; i++) {
    await page.keyboard.press('Tab');
    assert.ok(await panel.evaluate(node => node.contains(document.activeElement)), 'Tab remains inside the modal.');
  }
  await page.keyboard.press('Shift+Tab');
  assert.ok(await panel.evaluate(node => node.contains(document.activeElement)));
}

async function responsiveCase(browser, viewport, { thorough = false, reduced = false } = {}) {
  const label = `${viewport.width}x${viewport.height}${reduced ? '-reduced' : ''}`;
  const { context, page, evidence } = await fixture(browser, viewport, { reduced });
  const result = { label, viewport, reduced, evidence };
  try {
    await open(page); result.initial = await ready(page); heroLayout(result.initial); await screenshot(page, `hero-${label}`);
    if(reduced){assert.equal(result.initial.root.reduced,'true');assert.equal(await page.locator('.gd-atmosphere').getAttribute('data-running'),'false');}
    const initialIdentity = identities(result.initial.state), canvasId = result.initial.canvasId;
    let panel = await show(page, 'Change vehicle'); await screenshot(page, `change-vehicle-${label}`);
    const beforeDraws = (await read(page)).qa.draws; await wait(400); assert.equal((await read(page)).qa.draws, beforeDraws, 'Modal stops background 3D frame work.');
    await keyboardModal(page, 'Change vehicle'); await dismiss(page, 'Change vehicle', 'Change vehicle');
    assert.deepEqual(identities((await read(page)).state), initialIdentity);
    panel = await show(page, 'Details', 'Vehicle details'); await screenshot(page, `details-${label}`);
    await panel.hover(); const scrollY = await page.evaluate(() => scrollY); await page.mouse.wheel(0,900); await wait(180);
    assert.equal(await page.evaluate(() => scrollY), scrollY, 'Details scroll does not move the hero.');
    await dismiss(page, 'Vehicle details', 'Details');
    await button(page, 'Inspect').click(); await button(page, 'Rotate right').waitFor({ state: 'visible' });
    const camera = (await read(page)).cameraPosition; await button(page, 'Rotate right').click(); await wait(200);
    assert.notDeepEqual((await read(page)).cameraPosition, camera, 'Inspect actually rotates the rendered camera.');
    await button(page, 'Zoom in').click(); await wait(200); await screenshot(page, `inspect-${label}`);
    await page.keyboard.press('Escape'); await button(page, 'Inspect').waitFor({ state: 'visible' });
    await wait(160); assert.equal((await read(page)).state.inspect, false); assert.equal((await read(page)).canvasId, canvasId);
    panel = await show(page, 'Menu'); await screenshot(page, `menu-${label}`); await keyboardModal(page, 'Menu');
    for (const [name, path] of [['Studio','/'],['Build','/shop?mode=build'],['Shop','/shop'],['Story','/story']]) {
      const link = panel.getByRole('link', { name, exact: true }); assert.equal(await link.getAttribute('href'), 'http://127.0.0.1:5173'+path);
    }
    await dismiss(page, 'Menu', 'Menu');
    assert.deepEqual(identities((await read(page)).state), initialIdentity);
    await accountView(page, 'Saved builds'); result.buildsView = await read(page); assert.equal(result.buildsView.state.view, 'builds');
    assert.equal(result.buildsView.canvasId, canvasId, 'Data views retain the existing renderer/cache.');
    const hiddenDraws = result.buildsView.qa.draws; await wait(400); assert.equal((await read(page)).qa.draws, hiddenDraws, 'Hidden hero stops 3D work.');
    await screenshot(page, `saved-builds-${label}`);
    await page.getByRole('button', { name: 'Open build', exact: true }).first().click(); await dialog(page,'Build preview').waitFor({ state:'visible' });
    const intent=(await read(page)).state.buildIntent; assert.ok(intent.savedBuildId); assert.equal(intent.vehicleId,'yamaha-nvx-v3');
    await dismiss(page,'Build preview'); await accountView(page,'Orders'); await screenshot(page,`orders-${label}`);
    await button(page,'View order').click(); await dialog(page,'Order details').waitFor({state:'visible'}); await dismiss(page,'Order details');
    await accountView(page,'Profile'); await screenshot(page,`profile-${label}`); assert.ok(await page.getByText('rider@dth.example',{exact:true}).isVisible());
    assert.ok(!/hidden|clip/.test((await read(page)).bodyOverflow)); assert.ok(!/hidden|clip/.test((await read(page)).htmlOverflow));
    await accountView(page,'Garage'); await ready(page); assert.equal((await read(page)).canvasId,canvasId);
    const beforePreview = identities((await read(page)).state);
    await choose(page,'V1'); await page.waitForFunction(()=>document.querySelector('[data-vehicle-scene]')?.dataset.state==='missing');
    result.missing = await read(page); assert.equal(result.missing.state.previewId,'yamaha-nvx-v1');
    assert.deepEqual(identities(result.missing.state),beforePreview, 'Unsaved preview does not change shopping, saved membership or default.');
    assert.equal(await button(page,'Inspect').isDisabled(),true); await screenshot(page,`missing-v1-${label}`);
    await button(page,'Start a build').click(); await dialog(page,'Build preview').waitFor({state:'visible'});
    result.unsavedBuild=(await read(page)).state; assert.deepEqual(result.unsavedBuild.buildIntent,{vehicleId:'yamaha-nvx-v1',savedBuildId:null});
    assert.deepEqual(result.unsavedBuild.garage,initialIdentity.garage,'Start a build does not require or implicitly Save a vehicle.');
    await button(page,'Back to Garage').click(); await choose(page,'V3'); await ready(page);
    if(thorough){
      await show(page,'Details','Vehicle details'); await button(page,'Use this vehicle').click(); assert.equal((await read(page)).state.shoppingId,'yamaha-nvx-v3');
      await dismiss(page,'Vehicle details'); await choose(page,'V2'); result.v2=await ready(page,'yamaha-nvx-v2'); heroLayout(result.v2); await screenshot(page,'hero-v2-1440x900');
      await show(page,'Details','Vehicle details'); await button(page,'Set as default').click();
      const setDefault=(await read(page)).state; assert.equal(setDefault.garage.defaultVehicleId,'yamaha-nvx-v2'); assert.equal(setDefault.shoppingId,'yamaha-nvx-v3');
      await button(page,'Remove from garage').click(); await dialog(page,'Remove vehicle?').waitFor({state:'visible'}); await button(page,'Remove from demo garage').click();
      await page.waitForSelector('dialog[open]',{state:'hidden'}); const removed=(await read(page)).state;
      assert.equal(removed.garage.defaultVehicleId,''); assert.deepEqual(removed.garage.vehicleIds,['yamaha-nvx-v3']); assert.equal(removed.shoppingId,'yamaha-nvx-v3');
      result.explicitMutations={setDefault,removed}; await choose(page,'V3'); await ready(page);
    }
    result.final=await read(page); clean(evidence);
  }catch(error){ result.failure={message:error.message,stack:error.stack}; result.failureState=await read(page).catch(()=>null); await screenshot(page,`failure-${label}`).catch(()=>{}); throw error; }
  finally{ await context.close(); await writeFile(join(output,`acceptance-${label}.json`),JSON.stringify(result,null,2)); }
  return result;
}

async function scenarioCase(browser,scenario) {
  const {context,page,evidence}=await fixture(browser,{width:390,height:844}); const result={scenario,evidence};
  try{
    await open(page,{scenario}); await wait(350);
    if(scenario==='empty-garage'){
      assert.equal((await read(page)).state.previewId,''); assert.ok(await button(page,'Choose a vehicle').isVisible());
      await show(page,'Change vehicle'); assert.ok(await page.getByText(/Your garage is empty/).isVisible()); await dismiss(page,'Change vehicle');
      await choose(page,'V1'); await show(page,'Details','Vehicle details'); await button(page,'Save to garage').click();
      const saved=(await read(page)).state; assert.deepEqual(saved.garage.vehicleIds,['yamaha-nvx-v1']); assert.equal(saved.garage.defaultVehicleId,'yamaha-nvx-v1'); assert.equal(saved.shoppingId,'yamaha-nvx-v2');
      result.saved=saved; await screenshot(page,'empty-garage-saved');
    }else if(scenario==='empty-builds'){
      await accountView(page,'Saved builds'); assert.ok(await page.getByText('Your saved builds will appear here.',{exact:true}).isVisible()); assert.equal(await page.getByRole('button',{name:'Open build',exact:true}).count(),0); await screenshot(page,'empty-saved-builds');
    }else if(scenario==='error'){
      await page.waitForFunction(()=>document.querySelector('[data-vehicle-scene]')?.dataset.state==='error'); assert.ok(await button(page,'Retry 3D').isVisible()); assert.equal(await button(page,'Inspect').isDisabled(),true); await screenshot(page,'error-state');
      await button(page,'Retry 3D').click(); result.restored=await ready(page); heroLayout(result.restored);
    }else if(scenario==='loading'){
      assert.ok(await page.getByText(/Preparing NVX V3/).isVisible()); await screenshot(page,'loading-state');
      const modal=await show(page,'My DTH'); await dismiss(page,'My DTH','My DTH'); result.ready=await ready(page); heroLayout(result.ready);
    }else if(scenario==='admin'){
      await accountView(page,'Profile'); assert.ok(await page.getByRole('link',{name:'Admin tools',exact:true}).isVisible());
      await button(page,'Delete account').click(); assert.ok(await dialog(page,'Account deletion').getByText('Your real account is protected.',{exact:true}).isVisible()); await dismiss(page,'Account deletion','Delete account');
      await button(page,'Sign out of demo').click(); assert.equal((await read(page)).state.signedOut,true); await screenshot(page,'signed-out-demo');
    }
    result.final=await read(page); assert.ok(result.final.overflow<=1); clean(evidence);
  }catch(error){ result.failure={message:error.message,stack:error.stack}; result.failureState=await read(page).catch(()=>null); await screenshot(page,`failure-${scenario}`).catch(()=>{}); throw error; }
  finally{await context.close();await writeFile(join(output,`scenario-${scenario}.json`),JSON.stringify(result,null,2));}return result;
}

async function networkFailure(browser) {
 const{context,page,evidence,faults}=await fixture(browser,{width:1440,height:900},{failGLB:true}),result={evidence};
 try{await open(page);await page.waitForFunction(()=>document.querySelector('[data-vehicle-scene]')?.dataset.state==='error');assert.ok(evidence.failed.length);assert.equal(await button(page,'Inspect').isDisabled(),true);await screenshot(page,'actual-asset-error');faults.failGLB=false;await button(page,'Retry 3D').click();result.recovered=await ready(page);heroLayout(result.recovered);clean(evidence);}
 catch(error){result.failure={message:error.message,stack:error.stack};result.failureState=await read(page).catch(()=>null);throw error;}finally{await context.close();await writeFile(join(output,'asset-failure-retry.json'),JSON.stringify(result,null,2));}return result;
}

async function capture(browser, viewport, {version='V3',hover=false}={}) {
 const label=`${viewport.width}x${viewport.height}${version==='V3'?'':'-v2'}`,{context,page,evidence}=await fixture(browser,viewport),result={label,evidence};
 try{await open(page);if(version==='V2')await choose(page,'V2');result.ready=await ready(page,`yamaha-nvx-${version.toLowerCase()}`);heroLayout(result.ready);await screenshot(page,`hero-${label}`);clean(evidence);
  if(hover){const cta=button(page,'Start a build');await cta.hover();await wait(280);result.hover=await cta.evaluate(node=>({color:getComputedStyle(node).color,background:getComputedStyle(node).backgroundColor}));
   const luminance=rgb=>rgb.match(/[\d.]+/g).slice(0,3).map(Number).map(n=>{const v=n/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
   const a=luminance(result.hover.color),b=luminance(result.hover.background);result.hover.contrast=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);assert.ok(result.hover.contrast>=4.5,'Computed CTA hover contrast remains >=4.5:1.');await screenshot(page,'primary-hover-desktop');}
 }
 catch(error){result.failure={message:error.message,stack:error.stack};result.failureState=await read(page).catch(()=>null);await screenshot(page,`failure-capture-${label}`).catch(()=>{});throw error;}
 finally{await context.close();await writeFile(join(output,`capture-${label}.json`),JSON.stringify(result,null,2));}return result;
}

async function fallbackCase(browser){
 const{context,page,evidence}=await fixture(browser,{width:390,height:844},{noWebGL:true}),result={evidence};
 try{await open(page);await page.getByText('3D preview unavailable.',{exact:true}).waitFor({state:'visible'});assert.equal(await button(page,'Inspect').isDisabled(),true);await show(page,'Details','Vehicle details');assert.ok(await dialog(page,'Vehicle details').getByText('NVX V3',{exact:true}).isVisible());await dismiss(page,'Vehicle details','Details');await button(page,'Start a build').click();await dialog(page,'Build preview').waitFor({state:'visible'});result.final=await read(page);assert.deepEqual(evidence.apiRequests,[]);assert.deepEqual(evidence.writes,[]);await screenshot(page,'webgl-unavailable');}
 catch(error){result.failure={message:error.message,stack:error.stack};result.failureState=await read(page).catch(()=>null);await screenshot(page,'failure-webgl-unavailable').catch(()=>{});throw error;}finally{await context.close();await writeFile(join(output,'webgl-unavailable.json'),JSON.stringify(result,null,2));}return result;
}

async function motionCase(browser){
 const{context,page,evidence,faults}=await fixture(browser,{width:1440,height:900}),result={evidence};
 const background=()=>page.locator('.gd-glow-pointer i').first().evaluate(node=>getComputedStyle(node).transform);
 try{
  await open(page);const initial=await ready(page),identity=identities(initial.state);result.before=await background();await wait(10000);result.idleAfter=await background();assert.notEqual(result.before,result.idleAfter,'Blue atmosphere keeps moving after ten seconds without pointer input.');
  const pointer=page.locator('.gd-glow-pointer'),beforePointer=await pointer.evaluate(node=>node.style.transform);await page.mouse.move(1220,350,{steps:12});await wait(1000);result.pointerAfter=await pointer.evaluate(node=>node.style.transform);assert.notEqual(result.pointerAfter,beforePointer,'Background reacts softly to pointer motion.');
  faults.delayGLB=true;await choose(page,'V2');await show(page,'Change vehicle');await dialog(page,'Change vehicle').getByRole('button',{name:/^NVX V3\b/}).click();await ready(page);await wait(1800);result.afterRapid=await read(page);assert.equal(result.afterRapid.scene.drawnVehicle,'yamaha-nvx-v3');assert.equal(result.afterRapid.scene.selectedVehicle,'yamaha-nvx-v3');assert.deepEqual(identities(result.afterRapid.state),identity);assert.equal(result.afterRapid.canvasId,initial.canvasId);heroLayout(result.afterRapid);clean(evidence);await screenshot(page,'idle-pointer-rapid-return');
 }catch(error){result.failure={message:error.message,stack:error.stack};result.failureState=await read(page).catch(()=>null);await screenshot(page,'failure-motion').catch(()=>{});throw error;}finally{await context.close();await writeFile(join(output,'motion-idle-rapid.json'),JSON.stringify(result,null,2));}return result;
}

async function touchScrollCase(browser){
 const{context,page,evidence}=await fixture(browser,{width:390,height:844}),result={evidence};
 try{
  await open(page);await ready(page);await button(page,'My DTH').tap();await dialog(page,'My DTH').getByRole('button',{name:/^Profile\b/}).tap();await wait(220);
  const before=await page.evaluate(()=>({y:scrollY,height:document.documentElement.scrollHeight,viewport:innerHeight}));await page.mouse.move(200,380);await page.mouse.wheel(0,650);await wait(250);result.profileScroll={before,after:await page.evaluate(()=>scrollY)};if(before.height>before.viewport+20)assert.ok(result.profileScroll.after>before.y,'Long Profile view allows native vertical scrolling.');
  await button(page,'Back to Garage').tap();await ready(page);await button(page,'Details').tap();await dialog(page,'Vehicle details').waitFor({state:'visible'});await page.setViewportSize({width:390,height:560});await wait(200);
  const panel=dialog(page,'Vehicle details'),scrollport=await panel.evaluate(node=>({height:node.clientHeight,scrollHeight:node.scrollHeight,top:node.scrollTop})),y=await page.evaluate(()=>scrollY),identity=identities((await read(page)).state);
  await panel.hover();await page.mouse.wheel(0,600);await wait(220);result.detailsScroll={before:scrollport,after:await panel.evaluate(node=>node.scrollTop)};assert.ok(scrollport.scrollHeight>scrollport.height);assert.ok(result.detailsScroll.after>scrollport.top,'Short-screen Details scrolls internally.');assert.equal(await page.evaluate(()=>scrollY),y,'The underlying page does not scroll.');assert.deepEqual(identities((await read(page)).state),identity);await screenshot(page,'details-short-internal-scroll');await page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});await page.setViewportSize({width:390,height:844});await ready(page);heroLayout(await read(page));clean(evidence);
 }catch(error){result.failure={message:error.message,stack:error.stack};result.failureState=await read(page).catch(()=>null);await screenshot(page,'failure-touch-scroll').catch(()=>{});throw error;}finally{await context.close();await writeFile(join(output,'touch-native-scroll.json'),JSON.stringify(result,null,2));}return result;
}

async function run() {
  const assetsBefore = await assetHashes();
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
    const results=[],flags=process.argv.slice(2),all=!flags.length;
    if(flags.includes('--probe')){
      const {context,page,evidence}=await fixture(browser,{width:1440,height:900});
      try{await open(page);await wait(800);results.push({state:await read(page),evidence});await screenshot(page,'initial-probe');clean(evidence);}finally{await context.close();}
    }
    if(flags.includes('--captures'))for(const viewport of[{width:1440,height:900},{width:1366,height:768},{width:390,height:844}])results.push(await capture(browser,viewport));
    if(flags.includes('--v2-hover'))for(const viewport of[{width:1366,height:768},{width:390,height:844}])results.push(await capture(browser,viewport,{version:'V2',hover:viewport.width>600}));
    if(all||flags.includes('--desktop'))results.push(await responsiveCase(browser,{width:1440,height:900},{thorough:true}));
    if(all||flags.includes('--responsive'))for(const viewport of[{width:1366,height:768},{width:390,height:844}])results.push(await responsiveCase(browser,viewport));
    if(all||flags.includes('--reduced'))results.push(await responsiveCase(browser,{width:390,height:844},{reduced:true}));
    if(all||flags.includes('--scenarios'))for(const scenario of['empty-garage','empty-builds','loading','error','admin'])results.push(await scenarioCase(browser,scenario));
    if(all||flags.includes('--failure'))results.push(await networkFailure(browser));
    if(all||flags.includes('--fallback'))results.push(await fallbackCase(browser));
    if(all||flags.includes('--motion-native')){results.push(await motionCase(browser));results.push(await touchScrollCase(browser));}
    assert.deepEqual(await assetHashes(), assetsBefore);
    await writeFile(join(output, `suite${all?'':flags.join('-')}.json`), JSON.stringify({ browser: await browser.version(), base: base.origin, assets: assetsBefore, results, limitations:['Original local GLBs render in installed Chrome; mobile is viewport/touch emulation.','The entire demo uses isolated in-memory state; no live authentication or persistence is certified.','No FPS/physical-mobile benchmark.'] }, null, 2));
    console.log(`PASS ${results.length} isolated Garage browser cases; source V2/V3 hashes unchanged.`);
  } finally { await browser?.close(); }
}
await run();

export { assetHashes, fixture, read, screenshot, clean, parse, wait, output, base };
