/** Acceptance for this isolated preview only. No backend or customer records.
 * node demos/account-a-20261204/browser-check.mjs [--desktop|--mobile|--record]
 * Assets are original project GLBs; Chrome must really draw before a ready pass.
 */
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {mkdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const require=createRequire(import.meta.url);
const bundled=join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {chromium}=require(process.env.DTH_PLAYWRIGHT_MODULE||(existsSync(bundled)?bundled:'playwright'));
const base=new URL(process.env.DTH_ACCOUNT_A_URL||'http://127.0.0.1:5190/');
const output=process.env.DTH_ACCOUNT_A_EVIDENCE||fileURLToPath(new URL('../../frontend/.impeccable/review/account-a-20261204/',import.meta.url));
await mkdir(output,{recursive:true});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const tab=(page,name)=>page.locator(`[data-nav="${name}"]`);
const snap=(page,name)=>page.screenshot({path:join(output,`${name}.png`)});
const stored=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('dth-account-a-demo-v1')));
async function fontsReady(page){
  await page.evaluate(()=>document.fonts.ready);
  const fonts=await page.evaluate(()=>({faces:[...document.fonts].map(face=>({family:face.family,status:face.status,weight:face.weight})),body:getComputedStyle(document.body).fontFamily}));
  assert.ok(fonts.faces.some(face=>face.family.replaceAll('"','')==='Manrope'&&face.status==='loaded'),'Local Manrope face is actually loaded');
  assert.match(fonts.body,/Manrope/);return fonts;
}
async function openTab(page,name){
  await tab(page,name).click();await page.waitForFunction(name=>document.querySelector('.account-a')?.dataset.section===name,name);await delay(780);
  if(page.viewportSize().width<600&&name!=='garage'){
    const host=await page.locator('.aa-scene-composition').boundingBox(),close=await page.locator('.aa-close').boundingBox();
    const gate=await page.locator('.aa-scene-composition').evaluate(el=>({opacity:Number(getComputedStyle(el).opacity),inert:el.inert,ariaHidden:el.getAttribute('aria-hidden'),pointerEvents:getComputedStyle(el).pointerEvents}));
    const hidden=gate.opacity<=.01&&gate.inert&&gate.ariaHidden==='true'&&gate.pointerEvents==='none';
    assert.ok(hidden||(host&&close&&host.x+host.width<=close.x-4),`Mobile work scene is hidden/noninteractive or visibly clear of Close: ${JSON.stringify({host,close,gate})}`);
  }
}
async function ready(page,id='yamaha-nvx-v3'){
  await page.waitForFunction(id=>{const node=document.querySelector('[data-vehicle-scene]');return node?.dataset.state==='ready'&&node.dataset.drawnVehicle===id&&Number(node.dataset.renderCount)>0;},id,{timeout:150000});
  await delay(250);
}
async function captureState(page){return page.evaluate(()=>{
  const scene=document.querySelector('[data-vehicle-scene]'),canvas=document.querySelector('canvas');
  if(canvas&&!window.accountATest.ids.has(canvas))window.accountATest.ids.set(canvas,window.accountATest.next++);
  return {section:document.querySelector('.account-a')?.dataset.section,scene:scene?{...scene.dataset}:null,
    canvasId:canvas?window.accountATest.ids.get(canvas):null,canvases:document.querySelectorAll('canvas').length,
    maxCanvases:window.accountATest.maxCanvases,draws:window.accountATest.draws,detachedDraws:window.accountATest.detachedDraws,
    overflow:document.documentElement.scrollWidth-innerWidth,viewport:{width:innerWidth,height:innerHeight},
    hiddenActive:document.activeElement?.closest('[hidden]')!=null,focus:document.activeElement?.tagName};
});}
async function fixture(browser,viewport,{video=false,reduced=false}={}){
  const evidence={errors:[],consoleErrors:[],api:[],writes:[],external:[],glbs:[],fonts:[]};
  const context=await browser.newContext({viewport,hasTouch:viewport.width<600,isMobile:viewport.width<600,serviceWorkers:'block',reducedMotion:reduced?'reduce':'no-preference',...(video?{recordVideo:{dir:output,size:viewport}}:{})});
  await context.addInitScript(()=>{
    window.accountATest={ids:new WeakMap(),next:1,maxCanvases:0,draws:0,detachedDraws:0};
    new MutationObserver(()=>{window.accountATest.maxCanvases=Math.max(window.accountATest.maxCanvases,document.querySelectorAll('canvas').length);}).observe(document,{childList:true,subtree:true});
    for(const name of ['WebGLRenderingContext','WebGL2RenderingContext'])for(const method of ['drawArrays','drawElements']){
      const proto=window[name]?.prototype;if(!proto)continue;const original=proto[method];
      proto[method]=function(...args){window.accountATest.draws++;if(!this.canvas.isConnected)window.accountATest.detachedDraws++;return original.apply(this,args);};
    }
  });
  await context.route('**/*',route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!==base.origin){evidence.external.push(url.origin);return route.abort();}
    if(url.pathname.startsWith('/api/')){evidence.api.push(`${request.method()} ${url.pathname}`);return route.abort();}
    if(request.method()!=='GET'){evidence.writes.push(`${request.method()} ${url.pathname}`);return route.abort();}
    if(url.pathname.endsWith('.glb'))evidence.glbs.push(url.pathname);
    if(url.pathname.endsWith('.woff2'))evidence.fonts.push(url.pathname);
    return route.continue();
  });
  const page=await context.newPage();page.setDefaultTimeout(15000);
  page.on('pageerror',error=>evidence.errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')evidence.consoleErrors.push(message.text());});
  return {page,context,evidence};
}
function clean(evidence){assert.deepEqual(evidence.errors,[],'No blocking JavaScript errors');assert.deepEqual(evidence.api,[],'No application API request');assert.deepEqual(evidence.writes,[],'No network write');assert.deepEqual(evidence.external,[],'Local assets only');}
async function tool(page,label){await button(page,'Demo controls').click();await page.getByLabel(label,{exact:true}).check();await button(page,'Close demo controls').click();}

async function acceptance(browser,viewport){
  const name=viewport.width<600?'mobile':'desktop',result={name,viewport,checks:[],pass:false};
  const {page,context,evidence}=await fixture(browser,viewport);result.evidence=evidence;
  const checked=(label,value=true)=>{result.checks.push({label,value});console.log(`${name}: ${label}`);};
  try{
    await page.goto(base.href,{waitUntil:'domcontentloaded'});await ready(page);checked('Local Manrope loaded without external font requests',await fontsReady(page));assert.ok(evidence.fonts.some(path=>path.includes('manrope')&&path.endsWith('.woff2')));
    const start=await captureState(page);assert.equal(start.canvases,1);assert.ok(start.draws>0);assert.ok(start.overflow<=1);checked('Original NVX V3 really renders',start);
    if(viewport.width<600){
      const garageGap=async()=>{
        const tools=await page.locator('.aa-model-tools').boundingBox(),chooser=await page.locator('.aa-chooser').boundingBox(),primary=await button(page,'Remove saved vehicle').boundingBox();
        assert.ok(tools&&chooser&&tools.y+tools.height+8<=chooser.y,`Mobile model tools leave at least 8px before vehicle chooser: ${JSON.stringify({tools,chooser})}`);
        assert.ok((await captureState(page)).overflow<=1,'Mobile controls create no horizontal overflow');
        return {tools,chooser,gap:chooser.y-tools.y-tools.height,primary,primaryWithinInitialFold:!!primary&&primary.y>=0&&primary.y+primary.height<=viewport.height};
      };
      const normal=await garageGap();await button(page,'Explore 3D').click();
      const inspecting=await garageGap();await button(page,'Rotate right').click();await button(page,'Zoom in').click();await button(page,'Reset view').click();await button(page,'Done exploring').click();await delay(500);
      await page.evaluate(()=>scrollTo(0,0));checked('Mobile Explore controls and chooser remain separated in normal and Inspect modes',{normal,inspecting,restored:await garageGap()});
    }
    if(viewport.width>=600){
      const summary=page.locator('.aa-builds summary'),bounds=await summary.boundingBox();
      assert.ok(bounds&&bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=viewport.width&&bounds.y+bounds.height<=viewport.height,'Saved builds summary is wholly within the desktop viewport');
      await summary.click();assert.equal(await page.locator('.aa-builds details[open]').count(),1);assert.equal(await button(page,'Preview vehicle').count(),2);await summary.click();
      checked('Desktop Saved builds is visible and opens without page scrolling',bounds);
    }
    await snap(page,`${name}-garage`);
    const requestCount=evidence.glbs.length;
    for(const name of ['profile','orders','messages','garage'])await openTab(page,name);
    const after=await captureState(page);assert.equal(after.canvasId,start.canvasId);assert.equal(after.maxCanvases,1);assert.equal(evidence.glbs.length,requestCount);checked('Same Canvas and no GLB reload across sections');

    await page.getByRole('button',{name:/^NVX V2/}).click();await ready(page,'yamaha-nvx-v2');
    assert.equal((await stored(page)).garage.defaultVehicleId,'yamaha-nvx-v3');
    await button(page,'Set as default').click();assert.equal((await stored(page)).garage.defaultVehicleId,'yamaha-nvx-v2');
    await button(page,'Remove saved vehicle').click();let state=await stored(page);assert.equal(state.garage.defaultVehicleId,'');assert.ok(!state.garage.vehicleIds.includes('yamaha-nvx-v2'));
    await button(page,'Save vehicle').click();await button(page,'Set as default').click();
    await page.getByRole('button',{name:/^NVX V1/}).click();await page.waitForFunction(()=>document.querySelector('[data-vehicle-scene]')?.dataset.state==='missing');
    const missing=await captureState(page);assert.notEqual(missing.scene.drawnVehicle,'yamaha-nvx-v3');assert.notEqual(missing.scene.drawnVehicle,'yamaha-nvx-v2');
    assert.equal((await stored(page)).garage.defaultVehicleId,'yamaha-nvx-v2');
    await page.getByRole('button',{name:/^NVX V3/}).click();await ready(page);checked('Preview/save/remove/default remain distinct; V1 is missing, not substituted');

    await openTab(page,'profile');await page.locator('#aa-displayName').fill('');await page.locator('#aa-email').fill('invalid');await button(page,'Save changes').click();
    assert.equal(await page.locator('#aa-displayName').getAttribute('aria-invalid'),'true');assert.equal(await page.locator('#aa-email').getAttribute('aria-invalid'),'true');
    await page.locator('#aa-displayName').fill('Account A Rider');await page.locator('#aa-email').fill('rider@dth.example');
    await openTab(page,'orders');await openTab(page,'profile');assert.equal(await page.locator('#aa-displayName').inputValue(),'Account A Rider');
    await button(page,'Cancel changes').click();assert.equal(await page.locator('#aa-displayName').inputValue(),'Demo Rider');
    await page.locator('#aa-displayName').fill('Saved demo rider');await button(page,'Save changes').click();assert.ok(await button(page,'Saving…').isDisabled());
    await button(page,'Save changes').waitFor();assert.equal((await stored(page)).profile.displayName,'Saved demo rider');
    await tool(page,'Fail next profile save or message');await page.locator('#aa-displayName').fill('Kept after failure');await button(page,'Save changes').click();await button(page,'Save changes').waitFor();
    assert.equal((await stored(page)).profile.displayName,'Saved demo rider');assert.equal(await page.locator('#aa-displayName').inputValue(),'Kept after failure');
    assert.match(await page.locator('.aa-form-footer').innerText(),/fail|kept|try again/i);assert.equal((await page.locator('.aa-notice').innerText()).trim(),'','No old success notice contradicts a failed save');checked('Profile validation, retained draft, cancel, local save and simulated failure');
    await snap(page,`${name}-profile`);

    await openTab(page,'orders');assert.equal(await page.locator('.aa-order-row').count(),24);
    await page.getByRole('searchbox').fill('Ohlins');assert.equal(await page.locator('.aa-order-row').count(),4);
    await page.getByRole('searchbox').fill('no-matching-part');await page.getByRole('heading',{name:'No matching orders',exact:true}).waitFor();
    await button(page,'Clear search').click();assert.equal(await page.locator('.aa-order-row').count(),24);
    await page.locator('.aa-order-row').nth(12).scrollIntoViewIfNeeded();const listTop=await page.locator('.aa-order-scroll').evaluate(node=>node.scrollTop);assert.ok(listTop>0);
    await page.locator('.aa-order-row').nth(12).click();await page.getByRole('heading',{name:'Payment information',exact:true}).waitFor();
    assert.match(await page.locator('.aa-receipt').innerText(),/Simulated · no charge/);await button(page,'Back to orders').click();
    await page.waitForFunction(()=>{const list=document.querySelector('.aa-order-list');return list&&!list.hidden&&!list.inert&&Number(getComputedStyle(list).opacity)>=.99;});
    assert.equal(await page.locator('.aa-order-scroll').evaluate(node=>node.scrollTop),listTop);
    await button(page,'Payments').click();assert.match(await page.locator('.aa-order-scroll').innerText(),/Simulated · no charge/);
    assert.equal(await page.locator('.aa-order-scroll input,.aa-order-scroll select').count(),0);checked('24 identifiable orders, search/empty, long scroll, Back restore and read-only payments');
    await tool(page,'Empty order history');await page.getByRole('heading',{name:'No orders yet',exact:true}).waitFor();
    await button(page,'Demo controls').click();await page.getByLabel('Empty order history',{exact:true}).uncheck();await button(page,'Close demo controls').click();
    await snap(page,`${name}-payments`);

    await openTab(page,'messages');await page.getByLabel('Message',{exact:true}).fill('Draft retained across sections');await openTab(page,'garage');await openTab(page,'messages');
    assert.equal(await page.getByLabel('Message',{exact:true}).inputValue(),'Draft retained across sections');
    const before=await page.locator('.aa-message').count();await button(page,'Send test').click();assert.ok(await button(page,'Sending…').isDisabled());await button(page,'Send test').waitFor();
    assert.equal(await page.locator('.aa-message').count(),before+1);assert.equal((await stored(page)).chat.messages.at(-1).status,'sent');
    await tool(page,'Fail next profile save or message');await page.getByLabel('Message',{exact:true}).fill('Retry only this failed local message');await button(page,'Send test').click();await button(page,'Send test').waitFor();
    const failed=(await stored(page)).chat.messages.at(-1);assert.equal(failed.status,'failed');
    const retry=page.getByRole('button',{name:/Retry.*message/i});assert.equal(await retry.count(),1,'Failed local message exposes Retry');
    await page.getByLabel('Message',{exact:true}).fill('Keep a newer draft');await retry.click();await page.waitForFunction(id=>JSON.parse(localStorage.getItem('dth-account-a-demo-v1')).chat.messages.find(message=>message.clientId===id)?.status==='sent',failed.clientId);
    assert.equal(await page.locator('.aa-message').count(),before+2);assert.equal(await page.getByLabel('Message',{exact:true}).inputValue(),'Keep a newer draft');checked('Chat draft, local send, failure and same-ID retry without duplication');
    await snap(page,`${name}-messages`);

    for(const section of ['profile','orders','messages','profile','garage','orders','messages'])await tab(page,section).click();
    await page.waitForTimeout(850);assert.equal((await captureState(page)).section,'messages');await button(page,'Close messages and return to Garage').click();await delay(850);
    const final=await captureState(page);assert.equal(final.section,'garage');assert.equal(final.canvasId,start.canvasId);assert.equal(final.maxCanvases,1);assert.equal(final.detachedDraws,0);assert.ok(final.overflow<=1);checked('Rapid section switches and Close remain stable',final);
    const prior=await stored(page);await page.reload({waitUntil:'domcontentloaded'});await ready(page);const restored=await stored(page);assert.equal(restored.profile.displayName,prior.profile.displayName);assert.equal(restored.profileDraft.displayName,'Kept after failure');assert.equal(restored.garage.defaultVehicleId,'yamaha-nvx-v2');assert.equal(restored.chat.draft,'Keep a newer draft');assert.equal(restored.chat.messages.length,prior.chat.messages.length);checked('Demo-only localStorage survives reload');
    await openTab(page,'profile');await page.keyboard.press('Tab');assert.equal(await button(page,'Close profile and return to Garage').evaluate(node=>node===document.activeElement),true,'Close is first keyboard action after the workspace heading');await page.keyboard.press('Tab');assert.equal(await page.locator('.aa-profile input').first().evaluate(node=>node===document.activeElement),true,'Tab then reaches the active form');
    clean(evidence);result.pass=true;
  }catch(error){result.failure={message:error.message,stack:error.stack};await snap(page,`${name}-failure`).catch(()=>{});console.error(`${name} FAIL: ${error.message}`);}
  finally{await context.close();await writeFile(join(output,`${name}-acceptance.json`),JSON.stringify(result,null,2));}
  return result;
}
async function recording(browser){
  const {page,context,evidence}=await fixture(browser,{width:1440,height:900},{video:true});const video=page.video(),result={name:'recording',pass:false,evidence,chapters:[]};
  let started=Date.now();const chapter=label=>result.chapters.push({label,seconds:(Date.now()-started)/1000});
  try{await page.goto(base.href,{waitUntil:'domcontentloaded'});await ready(page);await fontsReady(page);started=Date.now();chapter('Garage original GLB');await delay(1100);
    await openTab(page,'profile');chapter('Profile workspace');await page.locator('#aa-displayName').fill('Draft stays with you');await delay(700);
    await openTab(page,'orders');chapter('Orders ledger');await page.locator('.aa-order-row').first().click();chapter('Order detail');await delay(1100);await button(page,'Back to orders').click();await button(page,'Payments').click();chapter('Read-only payment facts');await delay(1000);
    await openTab(page,'messages');chapter('Messages');await page.getByLabel('Message',{exact:true}).fill('A local test, never sent to a real admin.');await button(page,'Send test').click();await button(page,'Send test').waitFor();await delay(1000);
    await button(page,'Close messages and return to Garage').click();await delay(1200);chapter('Close returns to same Garage');clean(evidence);result.pass=true;
  }catch(error){result.failure={message:error.message};}
  finally{await context.close();result.video=await video.path();await writeFile(join(output,'recording.json'),JSON.stringify(result,null,2));}return result;
}
async function boundary(browser){
  const {page,context,evidence}=await fixture(browser,{width:1440,height:900},{video:true});const video=page.video(),result={name:'natural-profile-boundary',pass:false,evidence,frames:[]};
  try{
    await page.goto(base.href,{waitUntil:'domcontentloaded'});await ready(page);result.fonts=await fontsReady(page);
    await page.evaluate(()=>{
      window.accountABoundaryFrames=[];
      const rect=node=>{const r=node.getBoundingClientRect(),style=getComputedStyle(node);return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom,rectCount:node.getClientRects().length,display:style.display,visibility:style.visibility,opacity:style.opacity};};
      const measure=targetMs=>{const email=document.querySelector('#aa-email'),phone=document.querySelector('#aa-phone'),grid=document.querySelector('.aa-form-grid');window.accountABoundaryFrames.push({targetMs,elapsedMs:performance.now()-window.accountABoundaryStart,email:rect(email),phone:rect(phone),gridColumns:getComputedStyle(grid).gridTemplateColumns,workOpacity:getComputedStyle(document.querySelector('.aa-profile')).opacity});};
      document.querySelector('[data-nav="profile"]').addEventListener('click',()=>{window.accountABoundaryStart=performance.now();requestAnimationFrame(()=>measure(0));setTimeout(()=>measure(120),120);},{once:true});
      document.querySelector('[data-nav="profile"]').click();
    });
    for(const targetMs of [0,120]){
      await page.waitForFunction(targetMs=>window.accountABoundaryFrames.some(frame=>frame.targetMs===targetMs),targetMs);
      const frame=await page.evaluate(targetMs=>window.accountABoundaryFrames.find(frame=>frame.targetMs===targetMs),targetMs);result.frames.push(frame);
      for(const field of ['email','phone']){assert.ok(frame[field].rectCount>0&&frame[field].width>0&&frame[field].height>0,`${field} has visible layout geometry at natural ${frame.elapsedMs.toFixed(1)}ms`);assert.notEqual(frame[field].display,'none');assert.notEqual(frame[field].visibility,'hidden');}
      assert.ok(Math.abs(frame.email.y-frame.phone.y)<=2&&frame.email.right+4<=frame.phone.x,`Email and Phone remain separate columns at ${frame.elapsedMs.toFixed(1)}ms: ${JSON.stringify(frame)}`);
      frame.screenshotRequestedMs=await page.evaluate(()=>performance.now()-window.accountABoundaryStart);
      await snap(page,`profile-boundary-${String(targetMs).padStart(3,'0')}ms`);
      frame.screenshotCompletedMs=await page.evaluate(()=>performance.now()-window.accountABoundaryStart);
    }
    await delay(500);clean(evidence);result.pass=true;
  }catch(error){result.failure={message:error.message,stack:error.stack};}
  finally{await context.close();result.video=await video.path();await writeFile(join(output,'profile-boundary.json'),JSON.stringify(result,null,2));}
  return result;
}
let browser;const results=[];
try{
  browser=await chromium.launch({executablePath:process.env.DTH_CHROMIUM_EXECUTABLE||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  const flags=process.argv.slice(2),all=!flags.length;
  if(all||flags.includes('--desktop'))results.push(await acceptance(browser,{width:1440,height:900}));
  if(results.every(result=>result.pass)&&(all||flags.includes('--mobile')))results.push(await acceptance(browser,{width:390,height:844}));
  if(results.every(result=>result.pass)&&(all||flags.includes('--record')))results.push(await recording(browser));
  if(results.every(result=>result.pass)&&(all||flags.includes('--boundary')))results.push(await boundary(browser));
  await writeFile(join(output,'acceptance.json'),JSON.stringify({browser:await browser.version(),base:base.href,results,limitations:['Fixture state and browser-local saves only, not production API verification.','Mobile is browser viewport/touch emulation, not a physical device or opened software keyboard.','No FPS benchmark or screen-reader certification.']},null,2));
  assert.ok(results.length&&results.every(result=>result.pass),'Acceptance incomplete; inspect acceptance.json');
  console.log(`PASS ${results.length} Account A browser cases; evidence ${output}`);
}finally{await browser?.close();}
