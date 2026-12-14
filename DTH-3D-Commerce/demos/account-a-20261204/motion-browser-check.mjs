/** Real-browser motion acceptance for the isolated Account A demo.
 * A/B clips run at natural wall-clock speed. No API, account or production writes.
 * node demos/account-a-20261204/motion-browser-check.mjs [--a|--b|--c|--mobile|--reduced]
 */
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {mkdir,writeFile,rename} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const require=createRequire(import.meta.url);
const bundled=join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {chromium}=require(process.env.DTH_PLAYWRIGHT_MODULE||(existsSync(bundled)?bundled:'playwright'));
const base=new URL(process.env.DTH_ACCOUNT_A_URL||'http://127.0.0.1:5190/');
const evidenceRoot=process.env.DTH_ACCOUNT_MOTION_EVIDENCE||fileURLToPath(new URL('../../frontend/.impeccable/review/account-a-motion-20261204/after/',import.meta.url));
const output=join(evidenceRoot,new Date().toISOString().replaceAll(':','-').replaceAll('.','-'));
await mkdir(output,{recursive:true});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const nav=(page,name)=>page.locator(`[data-nav="${name}"]`);
const shot=(page,name)=>page.screenshot({path:join(output,`${name}.png`)});
const viewport={width:1440,height:900};

async function ready(page){
  await page.waitForFunction(()=>{const el=document.querySelector('[data-vehicle-scene]');return el?.dataset.state==='ready'&&el.dataset.drawnVehicle==='yamaha-nvx-v3'&&Number(el.dataset.renderCount)>0;},null,{timeout:150000});
  await page.evaluate(()=>document.fonts.ready);
}
async function state(page){return page.evaluate(()=>{
  const scene=document.querySelector('[data-vehicle-scene]'),wrapper=document.querySelector('.aa-scene-composition'),canvas=document.querySelector('canvas');
  if(canvas&&!window.motionQA.ids.has(canvas))window.motionQA.ids.set(canvas,window.motionQA.next++);
  const box=wrapper?.getBoundingClientRect(),active=document.activeElement;
  return {section:document.querySelector('.account-a')?.dataset.section,scene:scene?{...scene.dataset}:null,
    host:box?{x:box.x,y:box.y,width:box.width,height:box.height}:null,
    transform:wrapper?getComputedStyle(wrapper).transform:null,canvases:document.querySelectorAll('canvas').length,
    canvasId:canvas?window.motionQA.ids.get(canvas):null,maxCanvases:window.motionQA.maxCanvases,
    draws:window.motionQA.draws,detachedDraws:window.motionQA.detachedDraws,overflow:document.documentElement.scrollWidth-innerWidth,
    focus:{tag:active?.tagName,id:active?.id,hidden:!!active?.closest('[hidden],[inert],[aria-hidden="true"]')},
    activeNav:[...document.querySelectorAll('.aa-nav [aria-current="page"]')].map(el=>el.dataset.nav),
    interactiveWork:[...document.querySelectorAll('.aa-work')].filter(el=>getComputedStyle(el).display!=='none'&&!el.hidden&&!el.inert&&!el.closest('[inert],[aria-hidden="true"]')).map(el=>el.getAttribute('aria-label'))};
});}
async function oneFrame(page){await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));}
async function environment(page){return page.evaluate(()=>{
  const canvas=document.querySelector('canvas'),gl=canvas?.getContext('webgl2')||canvas?.getContext('webgl');
  const ext=gl?.getExtension('WEBGL_debug_renderer_info');
  return {dpr:devicePixelRatio,viewport:{width:innerWidth,height:innerHeight},canvas:canvas?{width:canvas.width,height:canvas.height,clientWidth:canvas.clientWidth,clientHeight:canvas.clientHeight}:null,
    renderer:gl?.getParameter(gl.RENDERER)||null,vendor:gl?.getParameter(gl.VENDOR)||null,
    unmaskedRenderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null,
    unmaskedVendor:ext?gl.getParameter(ext.UNMASKED_VENDOR_WEBGL):null};
});}
async function startPaintAudit(page){await page.evaluate(()=>{
  const audit={running:true,samples:0,maxPanels:0,maxOrderViews:0,violations:[],changes:[],startedAt:performance.now()};
  window.motionQA.paintAudit=audit;
  const opacity=element=>{
    if(!element||!element.getClientRects().length)return 0;
    let value=1;
    for(let node=element;node instanceof Element;node=node.parentElement){
      const style=getComputedStyle(node);
      if(node.hidden||style.display==='none'||style.visibility==='hidden')return 0;
      value*=Number(style.opacity);
    }
    return value;
  };
  let previous='';
  const sample=rafTimestamp=>{
    if(!audit.running)return;
    const panelNodes=[...document.querySelectorAll('[data-panel]')];
    const panels=panelNodes.map(el=>({name:el.dataset.panel,opacity:opacity(el),presence:el.dataset.presence,inert:el.inert})).filter(el=>el.opacity>.01);
    const orderViews=['.aa-order-list','.aa-receipt'].map(selector=>({name:selector,opacity:opacity(document.querySelector(selector))})).filter(el=>el.opacity>.01);
    const frame={ms:performance.now()-audit.startedAt,rafMs:rafTimestamp-audit.startedAt,section:document.querySelector('.account-a')?.dataset.section,panels,orderViews};
    audit.samples++;audit.maxPanels=Math.max(audit.maxPanels,panels.length);audit.maxOrderViews=Math.max(audit.maxOrderViews,orderViews.length);
    if((panels.length>1||orderViews.length>1)&&audit.violations.length<100)audit.violations.push(frame);
    const key=panels.map(el=>el.name).join(',')+'|'+orderViews.map(el=>el.name).join(',');
    if(key!==previous){audit.changes.push(frame);previous=key;}
    requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
});}
async function stopPaintAudit(page){return page.evaluate(()=>{const audit=window.motionQA?.paintAudit;if(audit)audit.running=false;return audit||null;});}
async function settle(page,section){await page.waitForFunction(section=>document.querySelector('.account-a')?.dataset.section===section,section);await delay(1050);const value=await state(page);assert.equal(value.section,section);assert.deepEqual(value.activeNav,[section]);assert.equal(value.focus.hidden,false,'Focus is not retained in an exiting/hidden workspace');assert.equal(value.canvases,1);assert.ok(value.overflow<=1,'No horizontal overflow');return value;}
async function go(page,section){await nav(page,section).click();return settle(page,section);}
async function fixture(browser,name,{mobile=false,reduced=false}={}){
  const size=mobile?{width:390,height:844}:viewport;
  const network={api:[],writes:[],external:[],glbs:[]},errors=[],consoleErrors=[];
  const context=await browser.newContext({viewport:size,hasTouch:mobile,isMobile:mobile,serviceWorkers:'block',reducedMotion:reduced?'reduce':'no-preference',recordVideo:{dir:output,size}});
  await context.addInitScript(()=>{
    window.motionQA={ids:new WeakMap(),next:1,maxCanvases:0,draws:0,detachedDraws:0};
    new MutationObserver(()=>{window.motionQA.maxCanvases=Math.max(window.motionQA.maxCanvases,document.querySelectorAll('canvas').length);}).observe(document,{childList:true,subtree:true});
    for(const owner of ['WebGLRenderingContext','WebGL2RenderingContext'])for(const method of ['drawArrays','drawElements']){
      const proto=window[owner]?.prototype;if(!proto)continue;const original=proto[method];
      proto[method]=function(...args){window.motionQA.draws++;if(!this.canvas.isConnected)window.motionQA.detachedDraws++;return original.apply(this,args);};
    }
  });
  await context.route('**/*',route=>{const req=route.request(),url=new URL(req.url());if(url.origin!==base.origin){network.external.push(url.origin);return route.abort();}if(url.pathname.startsWith('/api/')){network.api.push(`${req.method()} ${url.pathname}`);return route.abort();}if(req.method()!=='GET'){network.writes.push(`${req.method()} ${url.pathname}`);return route.abort();}if(url.pathname.endsWith('.glb'))network.glbs.push(url.pathname);return route.continue();});
  const page=await context.newPage();page.setDefaultTimeout(12000);page.on('pageerror',error=>errors.push(error.message));page.on('console',entry=>{if(entry.type()==='error')consoleErrors.push(entry.text());});
  const result={name,viewport:size,reduced,pass:false,checks:[],chapters:[],errors,consoleErrors,network};
  const started=Date.now(),chapter=label=>result.chapters.push({label,videoSeconds:(Date.now()-started)/1000});
  return {page,context,video:page.video(),result,chapter};
}
function checked(result,label,value=true){result.checks.push({label,value});}
function clean(result){assert.deepEqual(result.errors,[]);assert.deepEqual(result.network.api,[]);assert.deepEqual(result.network.writes,[]);assert.deepEqual(result.network.external,[]);assert.equal(result.last.maxCanvases,1);assert.equal(result.last.detachedDraws,0);assert.equal(result.last.canvases,1);assert.equal(result.last.focus.hidden,false);}
async function execute(browser,name,fn,options){const f=await fixture(browser,name,options);try{await f.page.goto(base.href,{waitUntil:'domcontentloaded'});await ready(f.page);f.result.renderEnvironment=await environment(f.page);f.chapter('Original GLB drawn');f.result.start=await state(f.page);await startPaintAudit(f.page);await fn(f);f.result.last=await state(f.page);assert.equal(f.result.last.canvasId,f.result.start.canvasId,'Same Canvas survives the flow');clean(f.result);f.result.paintAudit=await stopPaintAudit(f.page);assert.ok(f.result.paintAudit.maxPanels<=1,'Only one main content panel may paint with effective opacity >0.01');assert.ok(f.result.paintAudit.maxOrderViews<=1,'Order list and receipt must not paint simultaneously');assert.equal(f.result.network.glbs.length,1,'No GLB reload across Account transitions');f.result.pass=true;}catch(error){f.result.failure={message:error.message,stack:error.stack};await shot(f.page,`${name}-failure`).catch(()=>{});console.error(`${name}: ${error.message}`);}finally{f.result.paintAudit=await stopPaintAudit(f.page).catch(()=>f.result.paintAudit||null);await f.context.close();const raw=await f.video.path(),target=join(output,`${name}.webm`);await rename(raw,target);f.result.video=target;await writeFile(join(output,`${name}.json`),JSON.stringify(f.result,null,2));}return f.result;}

async function normalFlow(f){const {page,result,chapter}=f;await delay(700);await shot(page,'after-garage');chapter('Garage to Profile');await go(page,'profile');await page.locator('#aa-displayName').fill('A draft kept through the journey');await shot(page,'after-profile');checked(result,'Profile interactive after the shared vehicle retreat');chapter('Profile to Orders');await go(page,'orders');await page.locator('.aa-order-scroll').hover();await page.mouse.wheel(0,500);await delay(180);const before=await page.locator('.aa-order-scroll').evaluate(el=>el.scrollTop);assert.ok(before>0);const visible=await page.locator('.aa-order-row').evaluateAll(rows=>{const view=rows[0].parentElement.getBoundingClientRect();return rows.findIndex(row=>{const b=row.getBoundingClientRect();return b.top>=view.top&&b.bottom<=view.bottom;});});assert.ok(visible>=0);chapter('Selected order to detail');await page.locator('.aa-order-row').nth(visible).click();await delay(450);await page.getByRole('button',{name:'Back to orders',exact:true}).waitFor();await shot(page,'after-order-detail');chapter('Back to the retained order list');await button(page,'Back to orders').click();await delay(450);const after=await page.locator('.aa-order-scroll').evaluate(el=>el.scrollTop);assert.ok(Math.abs(before-after)<4,`Order scroll retained: ${before} -> ${after}`);checked(result,'Order detail and Back preserve list scroll',{before,after});chapter('Orders to Messages');await go(page,'messages');await page.getByLabel('Message',{exact:true}).fill('Local draft; no message is sent.');await shot(page,'after-messages');await delay(400);chapter('Close to Garage');await button(page,'Close messages and return to Garage').click();await settle(page,'garage');checked(result,'Normal flow completes without replacing Canvas or GLB');await delay(500);await button(page,'Demo controls').click();await delay(260);await button(page,'Close demo controls').waitFor();await page.keyboard.press('Escape');await delay(200);assert.equal(await button(page,'Close demo controls').isVisible(),false);assert.equal(await button(page,'Demo controls').evaluate(el=>el===document.activeElement),true);checked(result,'Demo popup closes with Escape and restores trigger focus');}

async function interruptions(f){const {page,result,chapter}=f;const samples=[];await page.evaluate(()=>{window.motionQA.trace=[];window.motionQA.events=[];const start=performance.now();document.querySelector('.account-a').addEventListener('click',e=>{const b=e.target.closest('button');if(b)window.motionQA.events.push({ms:performance.now()-start,label:b.textContent.trim(),nav:b.dataset.nav||'',section:document.querySelector('.account-a').dataset.section});},true);const take=rafTimestamp=>{const el=document.querySelector('.aa-scene-composition'),r=el?.getBoundingClientRect(),root=document.querySelector('.account-a');if(r)window.motionQA.trace.push({ms:performance.now()-start,rafMs:rafTimestamp-start,wallMs:Date.now(),x:r.x,y:r.y,width:r.width,height:r.height,transform:getComputedStyle(el).transform,progress:Number(el.dataset.motionProgress),updatedAt:Number(el.dataset.motionUpdatedAt),tickerTime:Number(el.dataset.motionTickerTime),section:root.dataset.section,motionState:root.dataset.motionState});if(performance.now()-start<4500)requestAnimationFrame(take);};requestAnimationFrame(take);});chapter('Open then close while moving');samples.push({label:'garage',...(await state(page))});await nav(page,'profile').click();await delay(85);samples.push({label:'opening85ms',...(await state(page))});await button(page,'Close profile and return to Garage').click();await oneFrame(page);samples.push({label:'reversed',...(await state(page))});chapter('Reopen before close ends');await delay(70);await nav(page,'profile').click();await delay(80);samples.push({label:'reopened',...(await state(page))});await nav(page,'orders').click();await delay(45);await nav(page,'messages').click();chapter('Latest selection wins: Messages');await settle(page,'messages');await page.getByLabel('Message',{exact:true}).fill('Latest section remains usable');samples.push({label:'messagesSettled',...(await state(page))});assert.equal((await state(page)).interactiveWork.length,1,'One work function remains interactive');checked(result,'Open/close/open and rapid Profile/Orders/Messages finish at the last target',samples);await shot(page,'after-interrupted-messages');await button(page,'Close messages and return to Garage').click();await delay(95);await nav(page,'orders').click();await delay(45);await nav(page,'profile').click();chapter('Second interruption ends at Profile');await settle(page,'profile');assert.notEqual(await page.locator('#aa-displayName').inputValue(),undefined);checked(result,'No stale completion restores an earlier workspace');await delay(400);const trace=await page.evaluate(()=>window.motionQA.trace);const distance=(a,b)=>Math.hypot(...['x','y','width','height'].map(key=>a[key]-b[key]));const span=Math.max(1,distance(samples[0].host,samples.find(sample=>sample.label==='messagesSettled').host));const producer=trace.map((frame,index)=>({...frame,sourceIndex:index})).filter((frame,index,all)=>Number.isFinite(frame.updatedAt)&&(index===0||frame.updatedAt!==all[index-1].updatedAt));const distinct=producer.filter((frame,index,all)=>index===0||frame.progress!==all[index-1].progress);const shortSteps=distinct.slice(1).map((frame,index)=>({index:frame.sourceIndex,dt:frame.updatedAt-distinct[index].updatedAt,tickerDt:(frame.tickerTime-distinct[index].tickerTime)*1000,distance:distance(frame,distinct[index])})).filter(step=>step.dt>0&&step.dt<=50);const maxRatio=Math.max(0,...shortSteps.map(step=>step.distance/span));const excess=Math.max(0,...shortSteps.map(step=>step.distance/span-(.02+step.dt/125)));const events=await page.evaluate(()=>window.motionQA.events);const scored=shortSteps.map(step=>({...step,excess:step.distance/span-(.02+step.dt/125)})).sort((a,b)=>b.excess-a.excess);const worst=scored[0]||{index:0,excess:0};const callbackLags=trace.map(frame=>frame.ms-frame.rafMs);result.motionTrace={clock:'consecutive distinct producer updates (motionUpdatedAt), not RAF callback observation intervals',maxRatio,span,maxExcessRatio:excess,maxCallbackLagMs:Math.max(0,...callbackLags),producerUpdateCount:distinct.length,events,largestViolation:worst,violationContext:trace.slice(Math.max(0,worst.index-3),worst.index+4),producer:distinct,trace};assert.ok(excess===0,'Composition discontinuity exceeds producer-time distance bound; excess ratio='+excess);checked(result,'Observed composition path has no reset-sized jump between samples <=50ms apart',{maxRatio,span,maxExcessRatio:excess,trace});}

function poseOf(value){try{return JSON.parse(value.scene.cameraPose);}catch{return {position:value.scene.cameraPosition?.split(',').map(Number),target:value.scene.cameraTarget?.split(',').map(Number),zoom:Number(value.scene.cameraZoom),inspect:value.scene.cameraOwner==='inspect'};}}
function near(a,b,path='pose'){if(Array.isArray(a)){assert.equal(a.length,b?.length,`${path} length`);a.forEach((item,i)=>near(item,b[i],`${path}[${i}]`));}else assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<.002,`${path} restored: ${a} / ${b}`);}
async function stateContinuity(f){const {page,result,chapter}=f;await button(page,'Explore 3D').click();await delay(200);const dragBefore=poseOf(await state(page)),canvas=await page.locator('canvas').boundingBox();assert.ok(canvas);await page.mouse.move(canvas.x+canvas.width*.48,canvas.y+canvas.height*.46);await page.mouse.down();await page.mouse.move(canvas.x+canvas.width*.48+95,canvas.y+canvas.height*.46+25,{steps:12});await page.mouse.up();await delay(350);const dragAfter=poseOf(await state(page));assert.ok(Math.hypot(...dragBefore.position.map((v,i)=>v-dragAfter.position[i]))>.1,'Direct pointer drag reaches OrbitControls and changes the actual camera');checked(result,'Direct pointer drag changes the actual camera pose',{before:dragBefore,after:dragAfter});await button(page,'Rotate right').click();await button(page,'Rotate right').click();await button(page,'Zoom in').click();await delay(450);const start=poseOf(await state(page));assert.ok(start.position?.length===3&&start.target?.length===3&&Number.isFinite(start.zoom),'Actual camera pose is observable');chapter('Rotated and zoomed Garage pose');await go(page,'profile');await page.locator('#aa-displayName').fill('Retained camera and profile draft');chapter('Work tabs retain the Garage snapshot');await go(page,'orders');await go(page,'messages');await page.getByLabel('Message',{exact:true}).fill('Retained message draft');await go(page,'profile');assert.equal(await page.locator('#aa-displayName').inputValue(),'Retained camera and profile draft');await button(page,'Close profile and return to Garage').click();await settle(page,'garage');const end=poseOf(await state(page));near(start.position,end.position,'position');near(start.target,end.target,'target');near(start.zoom,end.zoom,'zoom');if(start.quaternion&&end.quaternion)near(start.quaternion,end.quaternion,'quaternion');assert.equal(await button(page,'Done exploring').count(),1,'The Garage manual view is restored rather than reset to overview');checked(result,'Exact rotated/zoomed Garage pose restored after multiple work sections',{start,end});chapter('Same manual Garage view restored');await shot(page,'after-restored-garage');await go(page,'messages');assert.equal(await page.getByLabel('Message',{exact:true}).inputValue(),'Retained message draft');checked(result,'Both form and message draft survive transitions');}

async function mobileFlow(f){const {page,result,chapter}=f;await go(page,'profile');await page.locator('#aa-displayName').fill('Mobile draft');chapter('Mobile profile input');await page.setViewportSize({width:390,height:520});await delay(250);await button(page,'Save changes').scrollIntoViewIfNeeded();assert.ok(await button(page,'Save changes').isVisible());await button(page,'Save changes').click();await page.waitForFunction(()=>document.querySelector('.aa-profile-form [role="status"]')?.textContent.includes('Saved'));checked(result,'Profile submit reachable in a reduced 390x520 visible area');chapter('Reduced visible-area emulation, not a physical keyboard');await shot(page,'after-mobile-short-profile');await page.setViewportSize({width:390,height:844});await go(page,'orders');await page.locator('.aa-order-scroll').hover();await page.mouse.wheel(0,650);await delay(200);assert.ok(await page.locator('.aa-order-scroll').evaluate(el=>el.scrollTop)>0);checked(result,'Long mobile history scrolls in its workspace');await go(page,'messages');await page.getByLabel('Message',{exact:true}).fill('A mobile draft stays local.');await page.setViewportSize({width:390,height:520});await page.getByLabel('Message',{exact:true}).scrollIntoViewIfNeeded();await button(page,'Send test').scrollIntoViewIfNeeded();assert.ok(await button(page,'Send test').isVisible());await shot(page,'after-mobile-short-messages');await page.setViewportSize({width:390,height:844});await button(page,'Close messages and return to Garage').click();await settle(page,'garage');await shot(page,'after-mobile-garage');checked(result,'Mobile input/Close usable without horizontal overflow');result.limitations=['390×520 is visible-area/viewport emulation. A physical device and real software keyboard were not used.'];}

async function reducedFlow(f){const {page,result,chapter}=f;chapter('Reduced motion Garage to Profile');await nav(page,'profile').click();await oneFrame(page);await oneFrame(page);const first=await state(page);await delay(500);const end=await state(page);for(const key of ['x','y','width','height'])assert.ok(Math.abs(first.host[key]-end.host[key])<1,`Reduced movement ${key} lands immediately`);assert.equal(end.section,'profile');await page.locator('#aa-displayName').fill('Reduced motion remains usable');checked(result,'Reduced motion removes the large shared-vehicle movement',{first:first.host,end:end.host});await nav(page,'orders').click();await delay(250);await nav(page,'messages').click();await delay(250);await button(page,'Close messages and return to Garage').click();await settle(page,'garage');await shot(page,'after-reduced-garage');checked(result,'Reduced-motion navigation and Close remain usable');}

let browser;const results=[];
try{browser=await chromium.launch({executablePath:process.env.DTH_CHROMIUM_EXECUTABLE||'C:/Program Files/Google/Chrome/Application/chrome.exe'});const flags=process.argv.slice(2),all=!flags.length;
  for(const [flag,name,fn,options] of [['--a','flow-a',normalFlow,{}],['--b','flow-b',interruptions,{}],['--c','flow-c',stateContinuity,{}],['--mobile','mobile',mobileFlow,{mobile:true}],['--reduced','reduced',reducedFlow,{reduced:true}]]){if(all||flags.includes(flag)){results.push(await execute(browser,name,fn,options));if(!results.at(-1).pass)break;}}
  const report={browser:await browser.version(),url:base.href,recordingSpeed:'natural wall-clock speed; no animation seeking or time scaling',results,limits:['Fixture state only; no production APIs or records.','Browser viewport/touch emulation is not a physical mobile device.','No FPS benchmark.']};await writeFile(join(output,'acceptance.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({output,cases:results.map(r=>({name:r.name,pass:r.pass,video:r.video,failure:r.failure?.message}))},null,2));assert.ok(results.length&&results.every(r=>r.pass),'Motion acceptance failed; inspect the saved report');
}finally{await browser?.close();}
