/** Actual Studio interaction QA. Uses ordinary mouse, keyboard and touch input.
 * The separately running preview serves the existing app with isolated API fixtures.
 * This runner never starts a backend or writes to production data.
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
const base = new URL(process.env.DTH_STUDIO_QA_URL || 'http://127.0.0.1:5187/');
const output = process.env.DTH_STUDIO_QA_EVIDENCE || join(homedir(), '.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/studio-interaction-20261202');
const snapshotPath = process.env.DTH_STUDIO_QA_SNAPSHOT || join(homedir(), '.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/statement-intro-20261201/catalog-readonly-snapshot.json');
const snapshot = JSON.parse(await readFile(snapshotPath, 'utf8'));
const rootSelector = '[data-studio="spatial25"][data-live="true"]';
const selectors = {
  view: '[data-carousel-action="view-product"]', inspect: '[data-carousel-action="inspect"]',
  details: '.showroom25-details', vehicle: '.showroom25-vehicle',
  playback: '.showroom25-playback button', previous: '[aria-label="Previous product"]',
  next: '[aria-label="Next product"]', collection: '.showroom25-collection',
};
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const btn = (page, name) => page.locator(selectors[name]);
const root = page => page.locator(rootSelector);
await mkdir(output, { recursive: true });
const shot = (page, name) => page.screenshot({ path: join(output, `${name}.png`) });

async function sourceHashes() {
  return Promise.all(snapshot.products.filter(p => p.modelUrl?.startsWith('/models/')).map(async p => {
    const path = fileURLToPath(new URL(`../../frontend/public${p.modelUrl.split('?')[0]}`, import.meta.url));
    const bytes = await readFile(path);
    return { id: p.id, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  }));
}

async function setup(browser, { viewport = { width: 1440, height: 900 }, video = false, reduced = false, failModel = null, failStatus = 503, login = false } = {}) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block', hasTouch: viewport.width < 600,
    isMobile: viewport.width < 600, reducedMotion: reduced ? 'reduce' : 'no-preference',
    ...(video ? { recordVideo: { dir: output, size: viewport } } : {}) });
  const evidence = { errors: [], consoleErrors: [], writes: [], api: [], external: [], glbs: [], failedGLBs: [] };
  const faults = { failModel };
  let signedIn = !login;
  await context.addInitScript(() => {
    sessionStorage.setItem('dth.ignition.seen.v1', '1');
    window.studioBarQA = { events: [], draws: 0, detachedDraws: 0, canvases: new WeakMap(), nextCanvas: 1, maxCanvases: 0 };
    const describe = n => n instanceof Element ? { tag: n.tagName, class: n.className?.baseVal ?? n.className, text: n.textContent?.trim().slice(0, 90), action: n.getAttribute('data-carousel-action') } : null;
    for (const type of ['pointerdown', 'pointerup', 'click', 'focusin', 'keydown']) document.addEventListener(type, event => {
      const q = window.studioBarQA; q.events.push({ type, target: describe(event.target), key: event.key || null, prevented: event.defaultPrevented, at: performance.now(), path: event.composedPath().slice(0, 6).map(describe) });
      if (q.events.length > 120) q.events.shift();
    }, true);
    new MutationObserver(() => { window.studioBarQA.maxCanvases = Math.max(window.studioBarQA.maxCanvases, document.querySelectorAll('[data-studio="spatial25"] canvas').length); }).observe(document, { childList: true, subtree: true });
    const owned = new WeakSet();
    for (const type of ['WebGLRenderingContext', 'WebGL2RenderingContext']) {
      const proto = window[type]?.prototype; if (!proto) continue;
      for (const method of ['drawElements', 'drawArrays']) {
        const original = proto[method]; proto[method] = function (...args) {
          if (this.canvas.closest('[data-studio="spatial25"]')) owned.add(this.canvas);
          if (owned.has(this.canvas)) { window.studioBarQA.draws++; if (!this.canvas.isConnected) window.studioBarQA.detachedDraws++; }
          return original.apply(this, args);
        };
      }
    }
  });
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== base.origin) { evidence.external.push(url.origin); return route.abort(); }
    if (url.pathname.endsWith('.glb')) evidence.glbs.push({path:url.pathname,at:Date.now()});
    if (url.pathname === faults.failModel) { evidence.failedGLBs.push(url.pathname); return route.fulfill({ status: failStatus, body: 'Isolated GLB failure fixture' }); }
    if (url.pathname === '/api/shop/auth/me' && login) return route.fulfill({ json: { user: signedIn ? { id: 'studio-qa', email: 'studio@example.test', role: 'customer', garageVehicleIds: [], savedVehicleId: null, garageRevision: 0 } : null, csrf: 'isolated-studio-qa' } });
    if (url.pathname === '/api/shop/auth/login' && login && request.method() === 'POST') { signedIn = true; return route.fulfill({ json: { user: { id: 'studio-qa', email: 'studio@example.test', role: 'customer', garageVehicleIds: [], savedVehicleId: null, garageRevision: 0 }, csrf: 'isolated-studio-qa' } }); }
    if (url.pathname.startsWith('/api/')) evidence.api.push(`${request.method()} ${url.pathname}`);
    if (request.method() !== 'GET') { evidence.writes.push(`${request.method()} ${url.pathname}`); return route.fulfill({ status: 405, json: {} }); }
    return route.continue();
  });
  const page = await context.newPage(); page.setDefaultTimeout(15000);
  page.on('pageerror', error => evidence.errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') evidence.consoleErrors.push(message.text()); });
  return { context, page, evidence, faults };
}

async function read(page) {
  return page.evaluate(({ rootSelector, selectors }) => {
    const host = document.querySelector(rootSelector), c = document.querySelector('[data-showroom-carousel]'), stage = document.querySelector('.s25-stage-canvas'), canvas = stage?.querySelector('canvas'), q = window.studioBarQA;
    const parse = s => { try { return JSON.parse(s); } catch { return null; } };
    const rect = n => { const r = n?.getBoundingClientRect(); return r ? { x:r.x, y:r.y, width:r.width, height:r.height, right:r.right, bottom:r.bottom } : null; };
    const describe = n => n ? { tag:n.tagName, class:n.className?.baseVal ?? n.className, text:n.textContent?.trim().slice(0,100) } : null;
    const controls = Object.fromEntries(Object.entries(selectors).map(([name, selector]) => {
      const n = document.querySelector(selector), r = rect(n), hit = r && document.elementFromPoint(r.x + r.width/2, r.y + r.height/2);
      const ancestors = []; for (let p = n; p && ancestors.length < 8; p = p.parentElement) { const s = getComputedStyle(p); ancestors.push({ ...describe(p), inert:p.inert, pe:s.pointerEvents, display:s.display, visibility:s.visibility, opacity:s.opacity, z:s.zIndex }); }
      return [name, { ...describe(n), rect:r, hit:describe(hit), unobstructed:!!n && (n===hit || n.contains(hit)), disabled:!!n?.disabled, ariaDisabled:n?.getAttribute('aria-disabled'), href:n?.getAttribute('href'), data:{...n?.dataset}, ancestors }];
    }));
    if (canvas && !q.canvases.has(canvas)) q.canvases.set(canvas,q.nextCanvas++);
    const gl = canvas?.getContext('webgl2'), ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return { url:location.pathname+location.search, scrollY, viewport:{width:innerWidth,height:innerHeight}, pageHeight:document.documentElement.scrollHeight, overflow:document.documentElement.scrollWidth-innerWidth,
      root:{...host?.dataset}, track:{...host?.querySelector('.dsp25-motion-runway')?.dataset}, carousel:{...c?.dataset,inert:c?.inert,ariaHidden:c?.getAttribute('aria-hidden')}, stage:{...stage?.dataset}, models:parse(stage?.dataset.showroomModels)||[], canvas:{count:host?.querySelectorAll('canvas').length||0,id:canvas?q.canvases.get(canvas):null},
      controls, dialogs:[...document.querySelectorAll('dialog[open]')].map(n=>({label:n.getAttribute('aria-label'),text:n.textContent.trim().slice(0,200),rect:rect(n)})),
      title:document.querySelector('[data-carousel-panel] h1')?.textContent, price:document.querySelector('.showroom25-price')?.textContent, camera:parse(canvas?.dataset.spatialCamera25), cameraControl:parse(canvas?.dataset.galleryControl25),
      intro:{text:host?.querySelector('.dsp25-statement')?.textContent.replace(/\s+/g,' ').trim(),hidden:host?.querySelector('.dsp25-statement')?.getAttribute('aria-hidden'),words:[...(host?.querySelectorAll('[data-statement-word]')||[])].map(n=>({text:n.textContent,opacity:getComputedStyle(n).opacity,filter:getComputedStyle(n).filter}))},
      bodyOverflow:getComputedStyle(document.body).overflowY,htmlOverflow:getComputedStyle(document.documentElement).overflowY,shoppingVehicle:parse(localStorage.getItem('dth.commerce.vehicle.v1')),
      focused:describe(document.activeElement),events:q.events.slice(-35),qa:{draws:q.draws,detachedDraws:q.detachedDraws,maxCanvases:q.maxCanvases},gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null };
  }, { rootSelector, selectors });
}

async function open(page) {
  await page.goto(base.href,{waitUntil:'domcontentloaded'}); await root(page).waitFor({timeout:60000});
  await root(page).and(page.locator('[data-allowed="true"]')).waitFor({timeout:60000});
  await page.locator('.dsp25-motion-runway[data-gallery-distance]').waitFor(); await wait(150);
  return read(page);
}
async function wheelTo(page, progress, { small = false } = {}) {
  const state = await read(page), target = Math.round(Number(state.track.galleryStart) + Number(state.track.galleryDistance) * progress);
  await page.mouse.move(25,Math.min(350,state.viewport.height*.42));
  let left = target - state.scrollY;
  while(Math.abs(left)>1) { const delta = Math.sign(left)*Math.min(Math.abs(left),small?180:500); await page.mouse.wheel(0,delta); await wait(small?100:75); const at=await page.evaluate(()=>scrollY); left=target-at; if(progress===1 && at>=target-1) break; }
  await wait(350);return read(page);
}
async function settle(page, allowError=false) {
  await page.waitForFunction(allowError=>{
    const c=document.querySelector('[data-showroom-carousel]'),s=document.querySelector('.s25-stage-canvas');
    if(!c || c.dataset.carouselMoving!=='false')return false;
    if(allowError&&s?.dataset.phase==='error')return true;
    return c.dataset.ready==='true'&&JSON.parse(s?.dataset.showroomModels||'[]').some(m=>m.id===c.dataset.carouselProduct&&m.ready&&m.rendered&&m.visible&&Math.abs(m.offset)<.001);
  },allowError,{timeout:120000});return read(page);
}
function clean(evidence) { assert.deepEqual(evidence.errors,[]);assert.deepEqual(evidence.writes,[]);assert.deepEqual(evidence.consoleErrors.filter(x=>/shader error|framebuffer.*incomplete|INVALID_(?:OPERATION|VALUE|ENUM)/i.test(x)),[]); }
async function pause(page) { const b=btn(page,'playback'); if((await b.getAttribute('aria-label'))?.startsWith('Pause'))await b.click(); }
async function activate(page,name,touch=false){if(touch)await btn(page,name).tap();else await btn(page,name).click();}
async function keyboardActivate(page,name){for(let i=0;i<55;i++){if(await btn(page,name).evaluate(n=>n===document.activeElement)){await page.keyboard.press('Enter');return;}await page.keyboard.press('Tab');}throw Error(`Tab could not reach ${name}.`);}
function productState(state){const id=state.carousel.carouselProduct,product=snapshot.products.find(p=>p.id===id);assert.ok(product,`Selected real product ${id}.`);assert.equal(state.title,product.name);assert.equal(state.controls.view.href,`/products/${product.slug}`);assert.equal(state.controls.view.data.productId,id);assert.equal(state.controls.inspect.data.productId,id);assert.equal(Number(state.price.replace(/\D/g,'')),product.price);return product;}
function stable(before,after){assert.equal(after.carousel.carouselProduct,before.carousel.carouselProduct);assert.ok(Math.abs(Number(after.root.carouselProgress)-Number(before.root.carouselProgress))<.00001);assert.ok(Math.abs(after.scrollY-before.scrollY)<=1);}
function interactable(state){assert.equal(state.carousel.inert,false);assert.equal(state.carousel.ariaHidden,'false');assert.ok(state.overflow<=1);assert.equal(state.canvas.count,1);assert.equal(state.qa.detachedDraws,0);for(const key of Object.keys(selectors)){const c=state.controls[key];assert.ok(c.unobstructed,`${key} is the pointer target.`);assert.ok(c.rect.y>=-1&&c.rect.bottom<=state.viewport.height+1,`${key} fits visible viewport.`);}assert.ok(state.gpu&&!/swiftshader|software/i.test(state.gpu));productState(state);}

async function detailsAction(page,label,{touch=false,keyboard=false}={}){
  const before=await read(page);if(keyboard)await keyboardActivate(page,'details');else await activate(page,'details',touch);
  const d=page.locator('.showroom25-details-dialog[open]');await d.waitFor();assert.equal(await d.locator('h2').innerText(),before.title);
  await wait(2400);const during=await read(page);stable(before,during);await shot(page,`details-${label}`);
  await page.keyboard.press('Escape');await d.waitFor({state:'hidden'});await wait(150);const after=await read(page);stable(before,after);assert.equal(await btn(page,'details').evaluate(n=>n===document.activeElement),true);
  return{before,during,after};
}
async function inspectAction(page,label,{touch=false}={}){
  const before=await read(page);await activate(page,'inspect',touch);await page.getByRole('button',{name:'Rotate right',exact:true}).waitFor();
  await page.getByRole('button',{name:'Rotate right',exact:true}).click();await wait(200);const rotated=await read(page);stable(before,rotated);assert.equal(rotated.canvas.id,before.canvas.id);
  if(before.camera?.position&&rotated.camera?.position)assert.ok(before.camera.position.some((n,i)=>Math.abs(n-rotated.camera.position[i])>.02),'Rotate changes actual camera.');
  await page.getByRole('button',{name:'Zoom in',exact:true}).click();await wait(180);const zoomed=await read(page);
  if(rotated.camera?.position&&zoomed.camera?.position)assert.ok(rotated.camera.position.some((n,i)=>Math.abs(n-zoomed.camera.position[i])>.02),'Zoom changes actual camera.');
  await page.getByRole('button',{name:'Expand 3D view',exact:true}).click();const expanded=page.getByRole('dialog',{name:'Expanded 3D product inspection',exact:true});await expanded.waitFor();await shot(page,`inspect-${label}`);await wait(2200);stable(before,await read(page));
  await page.keyboard.press('Escape');await expanded.waitFor({state:'hidden'});await wait(200);const after=await read(page);stable(before,after);assert.equal(after.canvas.id,before.canvas.id);return{before,rotated,zoomed,after};
}
async function collectionAction(page,label,touch=false){
  const before=await read(page);await activate(page,'collection',touch);const d=page.getByRole('dialog',{name:'Find your next part.',exact:true});await d.waitFor();
  await d.getByRole('searchbox',{name:'Search parts'}).fill('Profender');await d.getByRole('button',{name:/Profender X-Series/}).click();await d.waitFor({state:'hidden'});const after=await settle(page);assert.equal(after.carousel.carouselProduct,'profender');productState(after);await shot(page,`collection-result-${label}`);return{before,after};
}
async function collectionCloseAction(page,label,touch=false){
  const before=await read(page);await activate(page,'collection',touch);const d=page.getByRole('dialog',{name:'Find your next part.',exact:true});await d.waitFor();await d.hover();await page.mouse.wheel(0,400);await wait(120);stable(before,await read(page));await page.keyboard.press('Escape');await d.waitFor({state:'hidden'});await wait(250);const after=await read(page);stable(before,after);assert.equal(await btn(page,'collection').evaluate(n=>n===document.activeElement),true,'All parts restores its trigger focus.');await shot(page,`collection-close-${label}`);return{before,after};
}
async function vehicleAction(page,label,touch=false){
  const before=await read(page);await activate(page,'vehicle',touch);const d=page.getByRole('dialog',{name:'Choose your Yamaha NVX',exact:true});await d.waitFor();
  await d.getByRole('radio',{name:'NVX V2',exact:true}).check();await shot(page,`choose-vehicle-${label}`);await d.getByRole('button',{name:'Use NVX V2',exact:true}).click();await d.waitFor({state:'hidden'});await wait(180);const after=await read(page);assert.equal(after.shoppingVehicle,'yamaha-nvx-v2');assert.match(after.controls.vehicle.text,/NVX V2/);assert.equal(after.carousel.carouselProduct,before.carousel.carouselProduct);return{before,after};
}

async function acceptance(browser,viewport,{reduced=false}={}){
  const touch=viewport.width<600,label=`${viewport.width}x${viewport.height}${reduced?'-reduced':''}`,{context,page,evidence}=await setup(browser,{viewport,reduced}),result={label,evidence,buttonResults:{}};
  try{
    result.opening=await open(page);assert.equal(Number(result.opening.root.galleryProgress),0);assert.ok(!result.opening.models.length,'No intro models before Studio.');await shot(page,`opening-${label}`);
    result.statement=await wheelTo(page,.58,{small:true});assert.equal(result.statement.intro.text,'This project is a chance to learn, experiment and push my limits.');assert.equal(result.statement.intro.hidden,'false');await shot(page,`statement-${label}`);
    const state=await read(page),onePixel=(Number(state.track.galleryDistance)-1)/Number(state.track.galleryDistance);
    await wheelTo(page,onePixel,{small:true});await settle(page);result.handoff=await read(page);await shot(page,`one-pixel-${label}`);interactable(result.handoff);
    if(!reduced){await activate(page,'playback',touch);result.paused=await read(page);assert.equal(result.paused.root.carouselAutoplay,'false');}
    await settle(page);result.first=await read(page);assert.equal(result.first.carousel.carouselProduct,'ohlins');productState(result.first);
    result.details=await detailsAction(page,label,{touch});result.buttonResults.Details='PASS';
    await wait(2400);assert.equal((await read(page)).root.carouselAutoplay,'false','User Pause survives panel close.');result.buttonResults.Pause='PASS';
    result.inspect=await inspectAction(page,label,{touch});result.buttonResults.Inspect='PASS';
    result.vehicle=await vehicleAction(page,label,touch);result.buttonResults['Choose your NVX']='PASS';
    await activate(page,'next',touch);result.second=await settle(page);assert.equal(result.second.carousel.carouselProduct,'profender');productState(result.second);result.buttonResults.Next='PASS';
    result.secondDetails=await detailsAction(page,`${label}-second`,{touch});result.secondInspect=await inspectAction(page,`${label}-second`,{touch});
    await activate(page,'previous',touch);assert.equal((await settle(page)).carousel.carouselProduct,'ohlins');result.buttonResults.Previous='PASS';
    result.collection=await collectionAction(page,label,touch);result.buttonResults['All parts']='PASS';
    await activate(page,'view',touch);await page.waitForURL(url=>url.pathname==='/products/profender');result.productURL=page.url();await wait(250);await shot(page,`product-${label}`);await page.goBack({waitUntil:'domcontentloaded'});await root(page).waitFor();await page.waitForFunction(()=>Number(document.querySelector('[data-studio="spatial25"]')?.dataset.galleryProgress)>.99,null,{timeout:10000});await settle(page);await wait(180);result.back=await read(page);interactable(result.back);assert.equal(result.back.carousel.carouselProduct,'profender');assert.ok(Number(result.back.root.galleryProgress)>.99);result.buttonResults['View product / Back']='PASS';
    await activate(page,'view',touch);await page.waitForURL(url=>url.pathname==='/products/profender');await page.getByRole('link',{name:'Back to Studio',exact:true}).click();await root(page).waitFor();await page.waitForFunction(()=>Number(document.querySelector('[data-studio="spatial25"]')?.dataset.galleryProgress)>.99,null,{timeout:10000});await settle(page);result.explicitBack=await read(page);interactable(result.explicitBack);assert.equal(result.explicitBack.carousel.carouselProduct,'profender');assert.equal(result.explicitBack.shoppingVehicle,'yamaha-nvx-v2');result.buttonResults['Explicit Back to Studio']='PASS';
    for(let i=0;i<3;i++)await detailsAction(page,`${label}-repeat${i}`,{touch});result.keyboard=await detailsAction(page,`${label}-keyboard`,{keyboard:true});result.buttonResults.Keyboard='PASS';
    if(!reduced){const prior=await read(page);await activate(page,'playback',touch);await wait(200);assert.equal((await read(page)).root.carouselAutoplay,'true');await page.waitForFunction(id=>document.querySelector('[data-showroom-carousel]')?.dataset.carouselProduct!==id,prior.carousel.carouselProduct,{timeout:12000});result.autoplayAdvanced=await settle(page);assert.notEqual(result.autoplayAdvanced.carousel.carouselProduct,prior.carousel.carouselProduct,'Play advances the actual committed model and product facts.');productState(result.autoplayAdvanced);await pause(page);await activate(page,'playback',touch);await wait(180);result.playingDetails=await detailsAction(page,`${label}-playing`,{touch});result.buttonResults['Play / actual advance / panel stability']='PASS';await pause(page);}
    await page.mouse.move(25,viewport.height*.45);await page.mouse.wheel(0,-Number(result.back.track.galleryDistance)*.42);await wait(400);result.reverse=await read(page);assert.ok(Number(result.reverse.root.galleryProgress)<.8);assert.equal(result.reverse.intro.hidden,'false');await shot(page,`reverse-${label}`);assert.ok(!/hidden|clip/.test(result.reverse.bodyOverflow));assert.ok(!/hidden|clip/.test(result.reverse.htmlOverflow));
    if(!reduced){const p=Number(result.reverse.root.galleryProgress);await page.emulateMedia({reducedMotion:'reduce'});await wait(400);result.runtimeReduced=await read(page);assert.ok(Math.abs(Number(result.runtimeReduced.root.galleryProgress)-p)<.015,'Runtime reduced motion preserves normalized intro progress after returning from a product.');assert.equal(result.runtimeReduced.intro.hidden,'false');await page.emulateMedia({reducedMotion:'no-preference'});await wait(400);result.runtimeMotion=await read(page);assert.ok(Math.abs(Number(result.runtimeMotion.root.galleryProgress)-p)<.015,'Restoring motion does not replay the one-shot Studio return.');}
    clean(evidence);
  }catch(error){result.failure={message:error.message,stack:error.stack};result.failureState=await read(page).catch(()=>null);await shot(page,`failure-${label}`).catch(()=>{});throw error;}
  finally{await context.close();await writeFile(join(output,`acceptance-${label}.json`),JSON.stringify(result,null,2));}return result;
}

async function failureCase(browser,failStatus=503){
  const failModel=snapshot.products.find(p=>p.id==='ohlins').modelUrl.split('?')[0],{context,page,evidence,faults}=await setup(browser,{failModel,failStatus}),result={failStatus,evidence};
  try{await open(page);await wheelTo(page,1);result.failed=await settle(page,true);assert.equal(await btn(page,'inspect').isDisabled(),true);assert.ok(await page.getByRole('button',{name:'Retry model',exact:true}).isVisible());await shot(page,`failed-model-${failStatus}`);await detailsAction(page,`failed-model-${failStatus}`);faults.failModel=null;await page.getByRole('button',{name:'Retry model',exact:true}).click();await settle(page);await pause(page);assert.equal(await btn(page,'inspect').isDisabled(),false);result.recovered=await read(page);interactable(result.recovered);clean(evidence);}
  catch(error){result.failure={message:error.message,stack:error.stack};await shot(page,`failure-error-case-${failStatus}`).catch(()=>{});throw error;}finally{await context.close();await writeFile(join(output,`model-error-${failStatus}.json`),JSON.stringify(result,null,2));}return result;
}
async function partialPanels(browser,viewport){
  const label=`${viewport.width}x${viewport.height}`,{context,page,evidence}=await setup(browser,{viewport}),result={label,evidence};
  try{await open(page);await wheelTo(page,.98,{small:true});await settle(page);await pause(page);result.before=await read(page);assert.equal(result.before.carousel.inert,false);assert.equal(result.before.controls.details.unobstructed,true);assert.equal(result.before.controls.collection.unobstructed,true);result.details=await detailsAction(page,`partial-${label}`);result.collection=await collectionCloseAction(page,`partial-${label}`,viewport.width<600);clean(evidence);}
  catch(error){result.failure={message:error.message,stack:error.stack};result.failureState=await read(page).catch(()=>null);await shot(page,`failure-partial-${label}`).catch(()=>{});throw error;}finally{await context.close();await writeFile(join(output,`partial-panels-${label}.json`),JSON.stringify(result,null,2));}return result;
}

async function loginCase(browser,requested=''){
  const{context,page,evidence}=await setup(browser,{login:true}),result={requested,evidence};
  try{await page.goto(new URL(`/login${requested?`?return=${encodeURIComponent(requested)}`:''}`,base).href,{waitUntil:'domcontentloaded'});await page.getByLabel('Email',{exact:true}).fill('studio@example.test');await page.getByLabel('Password',{exact:true}).fill('IsolatedStudioQa2026!');await page.getByRole('button',{name:'Sign in',exact:true}).last().click();await page.waitForURL(url=>url.pathname+url.search===(requested||'/'));result.url=page.url();
    if(!requested){await root(page).waitFor();await wait(250);result.state=await read(page);assert.equal(result.state.scrollY,0);assert.equal(Number(result.state.root.galleryProgress),0);assert.equal(result.state.models.length,0);await shot(page,'login-black-opening');result.statement=await wheelTo(page,.58,{small:true});assert.equal(evidence.glbs.length,0,'No GLB request is needed for the statement after login.');await wheelTo(page,1,{small:true});await settle(page);await pause(page);result.studio=await read(page);interactable(result.studio);assert.equal(result.studio.track.galleryStart,'0');assert.equal(result.studio.root.galleryComplete,'true');await detailsAction(page,'login-studio');}
    clean(evidence);
  }catch(error){result.failure={message:error.message,stack:error.stack};await shot(page,'login-failure').catch(()=>{});throw error;}finally{await context.close();await writeFile(join(output,requested?'login-return.json':'login-default.json'),JSON.stringify(result,null,2));}return result;
}

async function recording(browser){
  const{context,page,evidence}=await setup(browser,{video:true}),result={evidence,chapters:[]};let video;
  const chapter=async label=>result.chapters.push({label,at:Date.now(),state:await read(page)});
  try{await open(page);video=page.video();result.start=Date.now();await chapter('Black intro');await wait(700);await wheelTo(page,.58,{small:true});await chapter('Statement reading hold');await wait(1100);await wheelTo(page,1,{small:true});await settle(page);await pause(page);await chapter('Studio and ordinary Pause');await wait(600);
    await btn(page,'details').click();await page.locator('.showroom25-details-dialog[open]').waitFor();await chapter('Details');await wait(900);await page.keyboard.press('Escape');await page.locator('.showroom25-details-dialog[open]').waitFor({state:'hidden'});await wait(150);
    await btn(page,'next').click();await settle(page);await btn(page,'inspect').click();await page.getByRole('button',{name:'Rotate right',exact:true}).click();await wait(600);await chapter('Second product Inspect');await page.keyboard.press('Escape');await wait(200);
    await btn(page,'view').click();await page.waitForURL(url=>url.pathname==='/products/profender');await wait(700);await page.goBack({waitUntil:'domcontentloaded'});await root(page).waitFor();await settle(page);await chapter('Product route and browser Back');await wait(650);await wheelTo(page,.58,{small:true});await chapter('Reverse to statement');await wait(1000);result.end=Date.now();clean(evidence);
  }catch(error){result.failure={message:error.message,stack:error.stack};throw error;}finally{await context.close();if(video)result.video=await video.path();await writeFile(join(output,'recording.json'),JSON.stringify(result,null,2));}return result;
}

async function baseline(browser,viewport) {
  const {context,page,evidence}=await setup(browser,{viewport}),label=`${viewport.width}x${viewport.height}`,result={label,evidence,partial:[]};
  try{
    result.opening=await open(page);await shot(page,`baseline-opening-${label}`);
    result.reading=await wheelTo(page,.58,{small:true});await shot(page,`baseline-statement-${label}`);
    for(const p of [.98,.99,.999]) { await wheelTo(page,p,{small:true});await settle(page);const before=await read(page);await shot(page,`baseline-p${String(p).replace('.','')}-${label}`);
      const r=before.controls.details.rect;if(r&&r.y>=0&&r.bottom<viewport.height){await page.mouse.click(r.x+r.width/2,r.y+r.height/2);await wait(200);}result.partial.push({progress:p,before,after:await read(page)});
      const dialog=page.locator('.showroom25-details-dialog[open]');if(await dialog.count()){await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});}
    }
    result.endpoint=await wheelTo(page,1);await pause(page);await settle(page);await shot(page,`baseline-endpoint-${label}`);
    const buttons={};for(const key of Object.keys(selectors))buttons[key]=(await read(page)).controls[key];result.endpointControls=buttons;
    await btn(page,'next').click();result.second=await settle(page);await btn(page,'view').click();await page.waitForURL(url=>url.pathname.startsWith('/products/'));result.detailURL=page.url();await wait(250);await page.goBack({waitUntil:'domcontentloaded'});await root(page).waitFor();await wait(900);result.back=await read(page);await shot(page,`baseline-back-${label}`);clean(evidence);
  }catch(error){result.failure={message:error.message,stack:error.stack};result.failureState=await read(page).catch(()=>null);await shot(page,`baseline-failure-${label}`).catch(()=>{});throw error;}
  finally{await context.close();await writeFile(join(output,`baseline-${label}.json`),JSON.stringify(result,null,2));}return result;
}

async function run(){let browser;const results=[],flags=process.argv.slice(2),all=!flags.length,original=await sourceHashes();try{browser=await chromium.launch({executablePath:process.env.DTH_CHROMIUM_EXECUTABLE||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  if(flags.includes('--baseline'))for(const viewport of[{width:1440,height:900},{width:390,height:844}])results.push(await baseline(browser,viewport));
  if(all||flags.includes('--partial'))for(const viewport of[{width:1440,height:900},{width:390,height:844}])results.push(await partialPanels(browser,viewport));
  if(all||flags.includes('--desktop'))results.push(await acceptance(browser,{width:1440,height:900}));
  if(all||flags.includes('--mobile'))results.push(await acceptance(browser,{width:390,height:844}));
  if(all||flags.includes('--reduced'))results.push(await acceptance(browser,{width:390,height:844},{reduced:true}));
  if(all||flags.includes('--failure')){results.push(await failureCase(browser));results.push(await failureCase(browser,404));}
  if(all||flags.includes('--login')){results.push(await loginCase(browser));results.push(await loginCase(browser,'/shop?category=suspension'));}
  if(all||flags.includes('--record'))results.push(await recording(browser));
  await writeFile(join(output,`suite${flags.join('-')}.json`),JSON.stringify({browser:await browser.version(),base:base.origin,assets:original,results},null,2));
  assert.deepEqual(await sourceHashes(),original);console.log(`PASS ${results.length} Studio QA cases; original assets unchanged.`);
}finally{await browser?.close();}}
await run();
