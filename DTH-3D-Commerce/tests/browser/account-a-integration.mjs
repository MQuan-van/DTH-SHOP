/** Real main React app on :5173, original GLBs, production Express routes over memory.
 * All /api traffic is remapped to an owned OS-assigned test server. No Atlas/live writes.
 */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {startAccountHarness} from '../../artifacts/account-a-integration-20261205/harness.mjs';

const output=fileURLToPath(new URL('../../artifacts/account-a-integration-20261205/',import.meta.url));
const origin=process.env.DTH_ACCOUNT_MAIN_ORIGIN||'http://127.0.0.1:5173';
assert.equal(new URL(origin).port,'5173','Run against the real main application port');
const require=createRequire(import.meta.url),runtime=join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules');
const {chromium}=require(process.env.DTH_PLAYWRIGHT_MODULE||(existsSync(join(runtime,'playwright'))?join(runtime,'playwright'):'playwright'));
const sharp=require(existsSync(join(runtime,'sharp'))?join(runtime,'sharp'):'sharp');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const button=(scope,name)=>scope.getByRole('button',{name,exact:typeof name==='string'});
const app=page=>page.locator('.account-a');
const nav=(page,name)=>app(page).locator(`[data-nav="${name}"]`);
const scene=page=>app(page).locator('[data-vehicle-scene]');
const path=request=>new URL(request.url()).pathname;
const checked=(result,name,value=true)=>result.checks.push({name,value});

async function browserFixture(browser,harness,name,{mobile=false,reduced=false,record=false}={}){
  const viewport=mobile?{width:390,height:844}:{width:1440,height:900};
  const context=await browser.newContext({viewport,hasTouch:mobile,isMobile:mobile,reducedMotion:reduced?'reduce':'no-preference',serviceWorkers:'block',...(record&&{recordVideo:{dir:output,size:viewport}})});
  const control={failOrders:0,delayOrders:0,failModel:0,delayGarage:0};
  const result={name,pass:false,viewport,reduced,checks:[],chapters:[],errors:[],network:{api:[],models:[],external:[],transportFixtures:[]}};
  await context.addInitScript(()=>{
    sessionStorage.setItem('dth.ignition.seen.v1','1');
    window.accountIntegrationQA={ids:new WeakMap(),next:1,maxCanvases:0,draws:0,detachedDraws:0};
    new MutationObserver(()=>{window.accountIntegrationQA.maxCanvases=Math.max(window.accountIntegrationQA.maxCanvases,document.querySelectorAll('canvas').length);}).observe(document,{childList:true,subtree:true});
    for(const owner of ['WebGLRenderingContext','WebGL2RenderingContext'])for(const method of ['drawArrays','drawElements']){
      const proto=window[owner]?.prototype;if(!proto)continue;const original=proto[method];
      proto[method]=function(...args){window.accountIntegrationQA.draws++;if(!this.canvas.isConnected)window.accountIntegrationQA.detachedDraws++;return original.apply(this,args);};
    }
  });
  await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!==origin){result.network.external.push(url.origin+url.pathname);return route.abort();}
    if(url.pathname.endsWith('.glb')){
      result.network.models.push(url.pathname);
      if(control.failModel>0){control.failModel--;result.network.transportFixtures.push('503 original GLB');return route.fulfill({status:503});}
    }
    if(!url.pathname.startsWith('/api/'))return route.continue();
    const entry={method:request.method(),path:url.pathname,body:url.pathname.startsWith('/api/shop/auth/')?'[isolated authentication payload omitted]':request.postData()};result.network.api.push(entry);
    // SSE transport is deliberately ended; message reads/writes still use real HTTP handlers.
    if(url.pathname==='/api/shop/chat/events'){result.network.transportFixtures.push('SSE transport ended with204; real-time delivery not certified');return route.fulfill({status:204});}
    if(url.pathname==='/api/shop/account/orders'&&control.delayOrders)await wait(control.delayOrders);
    if(url.pathname==='/api/shop/account/garage'&&request.method()==='GET'&&control.delayGarage)await wait(control.delayGarage);
    if(url.pathname==='/api/shop/account/orders'&&control.failOrders>0){control.failOrders--;entry.status=503;result.network.transportFixtures.push('503 order list');return route.fulfill({status:503,json:{message:'Isolated test outage. Retry the request.'}});}
    const target=new URL(url.pathname+url.search,new URL(harness.api).origin).href;
    try{const response=await route.fetch({url:target,headers:{...request.headers(),origin},maxRedirects:0,timeout:15000});entry.status=response.status();return route.fulfill({response});}
    catch(error){entry.error=error.message;return route.abort();}
  });
  const page=await context.newPage();page.setDefaultTimeout(22000);page.on('pageerror',error=>result.errors.push(error.stack||error.message));
  const start=Date.now();
  return {context,page,result,control,harness,video:page.video(),elapsed:()=>(Date.now()-start)/1000,chapter:label=>result.chapters.push({label,wallClockSeconds:(Date.now()-start)/1000})};
}
async function state(page){return page.evaluate(()=>{
  const qa=window.accountIntegrationQA,root=document.querySelector('.account-a'),canvas=root?.querySelector('canvas'),active=document.activeElement;
  if(canvas&&!qa.ids.has(canvas))qa.ids.set(canvas,qa.next++);
  return {url:location.pathname+location.search+location.hash,section:root?.dataset.section,reduced:root?.dataset.reduced,canvasId:canvas?qa.ids.get(canvas):null,
    canvases:document.querySelectorAll('canvas').length,maxCanvases:qa.maxCanvases,draws:qa.draws,detachedDraws:qa.detachedDraws,overflow:document.documentElement.scrollWidth-innerWidth,
    activeNav:[...root?.querySelectorAll('[data-nav][aria-current=page]')||[]].map(n=>n.dataset.nav),scene:root?.querySelector('[data-vehicle-scene]')?{...root.querySelector('[data-vehicle-scene]').dataset}:null,
    focus:{tag:active?.tagName,label:active?.getAttribute('aria-label'),hidden:!!active?.closest('[hidden],[inert]')},shopping:JSON.parse(localStorage.getItem('dth.commerce.vehicle.v1')||'null')};
});}
async function shot(f,name){await f.page.screenshot({path:join(output,`${f.result.name}-${name}.png`),fullPage:false,mask:[f.page.locator('input[type=password]')]});const value=await state(f.page);assert.ok(value.overflow<=1,`Horizontal overflow in ${name}: ${value.overflow}`);checked(f.result,`Screenshot ${name}`,value);return value;}
async function computedContrast(f,locator,label){
  await locator.waitFor();await wait(250);
  const value=await locator.evaluate(node=>{
    const rgba=text=>{const values=text.match(/[\d.]+/g)?.map(Number);if(!values||values.length<3)throw Error('Unsupported computed color '+text);return [...values.slice(0,3),values[3]??1];};
    const over=(front,back)=>{const a=front[3]+back[3]*(1-front[3]);return a?[...front.slice(0,3).map((v,i)=>(v*front[3]+back[i]*back[3]*(1-front[3]))/a),a]:[0,0,0,0];};
    const chain=[];for(let current=node;current;current=current.parentElement){const style=getComputedStyle(current);chain.push({tag:current.tagName,className:current.className,color:style.color,background:style.backgroundColor,backgroundImage:style.backgroundImage,opacity:Number(style.opacity)});}
    let background=[255,255,255,1];for(const item of [...chain].reverse())background=over(rgba(item.background),background);
    const opacity=chain.reduce((n,item)=>n*item.opacity,1),color=rgba(chain[0].color);color[3]*=opacity;const foreground=over(color,background);
    const luminance=values=>values.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
    const a=luminance(foreground),b=luminance(background);return {text:node.textContent.trim(),computedColor:chain[0].color,foreground,background,opacity,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),chain};
  });
  assert.ok(value.ratio>=4.5,`${label} computed contrast ${value.ratio.toFixed(2)} must be at least4.5`);checked(f.result,`${label} computed contrast >=4.5`,value);return value;
}
async function settle(page,section){await page.waitForFunction(value=>document.querySelector('.account-a')?.dataset.section===value,section);await wait(1050);assert.equal((await state(page)).focus.hidden,false,'Focus is not in a hidden workspace');}
async function go(f,section){await nav(f.page,section).click();await settle(f.page,section);}
async function login(f,user=f.harness.owner,returnTo='/account'){
  await f.page.goto(origin+'/login?return='+encodeURIComponent(returnTo),{waitUntil:'domcontentloaded'});
  const form=f.page.locator('form').filter({has:f.page.getByLabel('Password',{exact:true})});
  await form.getByLabel('Email',{exact:true}).fill(user.email);await form.getByLabel('Password',{exact:true}).fill(f.harness.password);
  const response=f.page.waitForResponse(r=>path(r.request())==='/api/shop/auth/login'&&r.request().method()==='POST');
  await form.getByLabel('Password',{exact:true}).press('Enter');assert.equal((await response).status(),200);await app(f.page).waitFor();
}
async function realModel(f){
  await scene(f.page).locator('canvas').waitFor();
  await f.page.waitForFunction(()=>{const node=document.querySelector('[data-vehicle-scene]');return node?.dataset.state==='ready'&&node.dataset.drawnVehicle===node.dataset.selectedVehicle&&Number(node.dataset.renderCount)>0;},null,{timeout:120000});
  const pixels=await sharp(await scene(f.page).locator('canvas').screenshot()).resize(45,45).removeAlpha().raw().toBuffer();
  let foreground=0;for(let i=0;i<pixels.length;i+=3)if(Math.abs(pixels[i]-pixels[0])+Math.abs(pixels[i+1]-pixels[1])+Math.abs(pixels[i+2]-pixels[2])>65)foreground++;
  assert.ok(foreground>20,'Original GLB produces foreground pixels');assert.ok((await state(f.page)).draws>0);checked(f.result,'Original GLB drawn',{foreground,state:await state(f.page)});
}
function near(a,b,key){if(Array.isArray(a)){assert.equal(a.length,b?.length);a.forEach((v,i)=>near(v,b[i],`${key}[${i}]`));}else assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<.002,`${key} restored: ${a} / ${b}`);}
const pose=async page=>JSON.parse((await state(page)).scene.cameraPose);

async function desktop(f){
  const {page,harness,result,chapter}=f;await login(f);await realModel(f);const first=await state(page);chapter('Authenticated real main Account');await shot(f,'garage');
  assert.equal(new URL(page.url()).port,'5173');assert.equal(await page.locator('header.dth-header').count(),1);
  checked(result,'Main header and authenticated direct route');
  await page.reload({waitUntil:'domcontentloaded'});await app(page).waitFor();await realModel(f);checked(result,'Authenticated refresh uses real auth/me HTTP');
  const chooser=app(page).getByRole('group',{name:'Choose a vehicle to preview'});
  await button(chooser,/NVX V2/).click();await realModel(f);
  let records=harness.records(),owner=records.users.find(u=>u._id===harness.owner.id);
  assert.equal(owner.savedVehicleId,'yamaha-nvx-v3');const shopping=(await state(page)).shopping;
  checked(result,'Preview V2 leaves saved V3 and shopping choice distinct',{saved:owner.savedVehicleId,shopping});
  const save=button(app(page),'Set as default');if(await save.count()){const changed=page.waitForResponse(r=>path(r.request())==='/api/shop/account/garage'&&r.request().method()==='POST');await save.click();assert.equal((await changed).status(),200);}
  owner=harness.records().users.find(u=>u._id===harness.owner.id);assert.equal(owner.savedVehicleId,'yamaha-nvx-v2');assert.equal((await state(page)).shopping,shopping);
  await page.reload({waitUntil:'domcontentloaded'});await app(page).waitFor();await realModel(f);assert.equal(harness.records().users.find(u=>u._id===harness.owner.id).savedVehicleId,'yamaha-nvx-v2');
  checked(result,'Default mutation persists through API and reload without setting shopping');
  await button(app(page),'Explore 3D').click();await button(app(page),'Rotate right').click();await button(app(page),'Zoom in').click();await wait(450);
  const before=await pose(page),continuity=await state(page),modelCount=result.network.models.length;chapter('Manual Garage camera');
  await go(f,'profile');await shot(f,'profile');
  const parked=(await state(page)).draws;await wait(350);assert.equal((await state(page)).draws,parked,'Data workspace stops finite vehicle render work');checked(result,'Parked data workspace has no ongoing GL draw calls');
  assert.equal(await button(app(page),'Save changes').count(),0,'No invented backend profile edit');
  checked(result,'Profile presents available facts without a fabricated save');
  chapter('Orders and receipt');await go(f,'orders');await page.locator('.aa-order-row').first().waitFor();
  const list=page.locator('.aa-order-scroll');await list.hover();await page.mouse.wheel(0,550);await wait(180);const scroll=await list.evaluate(n=>n.scrollTop);assert.ok(scroll>0,'Long real order list scrolls');
  const visible=await page.locator('.aa-order-row').evaluateAll(rows=>{const bounds=rows[0].parentElement.getBoundingClientRect();return rows.findIndex(row=>{const b=row.getBoundingClientRect();return b.top>=bounds.top&&b.bottom<=bounds.bottom;});});assert.ok(visible>=0);
  const row=page.locator('.aa-order-row').nth(visible),orderId=await row.getAttribute('data-order-id');
  await page.evaluate(()=>{const list=document.querySelector('.aa-order-scroll');window.accountIntegrationQA.orderTrace=[];const take=event=>window.accountIntegrationQA.orderTrace.push({event,scrollTop:list.scrollTop,clientHeight:list.clientHeight,scrollHeight:list.scrollHeight,hidden:list.closest('.aa-order-list').hidden});list.addEventListener('scroll',()=>take('scroll'));document.querySelector('.account-a').addEventListener('pointerdown',()=>take('pointerdown'),true);document.querySelector('.account-a').addEventListener('click',()=>take('click'),true);});
  const target=await row.boundingBox();await page.mouse.click(target.x+target.width*.5,target.y+target.height*.5);await button(page,/Back to orders|All orders/).waitFor();await wait(500);await shot(f,'order-detail');
  const receipt=page.locator('.aa-receipt');const text=await receipt.innerText();assert.match(text,/Simulated|simulated/);assert.match(text,/no charge|No payment was charged/i);assert.doesNotMatch(text,/Payment successful|Payment received|Transaction confirmed/i);
  await computedContrast(f,receipt.locator('[data-account-order-action]'),'Receipt Explore parts');await shot(f,'order-detail');
  assert.ok(harness.records().orders.some(o=>o.id===orderId&&o.paymentStatus==='simulated'&&o.checkout.paymentMethod==='demo-cod'));
  await button(page,/Back to orders|All orders/).click();await wait(500);const after=await list.evaluate(n=>n.scrollTop);checked(result,'Order scroll lifecycle',{scroll,after,orderId,trace:await page.evaluate(()=>window.accountIntegrationQA.orderTrace)});assert.ok(Math.abs(scroll-after)<4,`Order list scroll retained ${scroll} / ${after}`);checked(result,'Order detail/Back preserves scroll and backend payment facts',{scroll,after,orderId});
  const payments=button(app(page),'Payments');if(await payments.count()){await payments.click();await page.locator('.aa-order-row').first().waitFor();assert.match(await list.innerText(),/simulated|no charge/i);}
  chapter('Real isolated customer ChatThread');await go(f,'messages');const input=app(page).getByLabel('Message',{exact:true});await input.waitFor();
  const message='Isolated acceptance message. This exists only in the disposable memory repository.';await input.fill(message);
  assert.equal((await app(page).locator('.dth-chat-send').innerText()).trim(),'Send');assert.equal((await app(page).locator('.dth-chat-attach').innerText()).trim(),'Attach image');
  const sent=page.waitForResponse(r=>/\/api\/shop\/chat\/conversations\/[^/]+\/messages$/.test(path(r.request()))&&r.request().method()==='POST');
  await app(page).locator('.dth-chat-send').click();assert.equal((await sent).status(),201);await app(page).getByRole('log',{name:'Messages',exact:true}).getByText(message,{exact:true}).waitFor();
  assert.equal(harness.records().messages.filter(m=>m.text===message).length,1);assert.equal(result.network.api.filter(r=>/\/chat\/conversations\/[^/]+\/messages$/.test(r.path)&&r.method==='POST').length,1,'One Send produces one actual POST acknowledgement');checked(result,'Customer send persisted by unchanged real chat handler in memory only');
  const ownMessage=app(page).locator('.dth-chat-message[data-own="true"]').filter({hasText:message});await computedContrast(f,ownMessage.locator('.dth-chat-bubble p'),'Customer message text');await computedContrast(f,ownMessage.locator(':scope > small'),'Customer message status');await shot(f,'messages');
  chapter('Exact camera restoration');await button(app(page),'Close messages and return to Garage').click();await settle(page,'garage');const restored=await pose(page);
  for(const key of ['position','target','zoom','quaternion'])if(before[key]!==undefined)near(before[key],restored[key],key);
  assert.equal((await state(page)).canvasId,continuity.canvasId);assert.equal(result.network.models.length,modelCount);checked(result,'Same Canvas/model and exact manual camera restored',{before,restored});
  chapter('Interrupted transitions');await nav(page,'profile').click();await wait(85);await button(app(page),'Close profile and return to Garage').click();await wait(75);await nav(page,'orders').click();await wait(50);await nav(page,'messages').click();await settle(page,'messages');
  assert.equal((await state(page)).canvasId,continuity.canvasId);assert.equal(result.network.models.length,modelCount);checked(result,'Rapid open/close/latest section keeps one Canvas');
  await shot(f,'rapid-messages');
  // Verify the main header entry returns to this integrated route from an ordinary route.
  await page.goto(origin+'/shop?mode=shop',{waitUntil:'domcontentloaded'});const account=page.getByRole('link',{name:/My DTH|Your account|Open your DTH account/,exact:true}).first();await account.click();await app(page).waitFor();checked(result,'Main shared header My DTH enters integrated Account');
  chapter('Direct Orders refresh and laptop resize');
  await page.goto(origin+'/account?view=orders',{waitUntil:'domcontentloaded'});await app(page).waitFor();await realModel(f);await page.locator('.aa-order-row').first().waitFor();await wait(350);
  const parkedDirect=(await state(page)).draws;await wait(350);assert.equal((await state(page)).draws,parkedDirect,'Direct Orders draws its real vehicle then parks');
  await page.reload({waitUntil:'domcontentloaded'});await app(page).waitFor();await realModel(f);await page.locator('.aa-order-row').first().waitFor();checked(result,'Direct Orders and refresh draw the original GLB before finite parked rendering');
  await page.setViewportSize({width:1280,height:720});await wait(500);await shot(f,'laptop-orders');
  await go(f,'garage');await realModel(f);await shot(f,'laptop-garage');await go(f,'profile');await shot(f,'laptop-profile');
  assert.ok(first.canvases===1);assert.equal((await state(page)).maxCanvases,1);
}

async function failureAndIdentity(f){
  const {page,harness,result,control}=f;await login(f,harness.owner,'/account?view=vehicle');await realModel(f);
  control.delayOrders=3000;await nav(page,'orders').click();await app(page).getByText(/Loading orders/).waitFor();control.delayOrders=0;await page.locator('.aa-order-row').first().waitFor();checked(result,'Slow order response keeps loading state usable');
  await go(f,'profile');control.failOrders=1;await go(f,'orders');await app(page).getByRole('alert').waitFor();await shot(f,'order-error');await button(app(page),'Try again').click();await page.locator('.aa-order-row').first().waitFor();checked(result,'Order503 has real retry and successful response');
  const libraryLink=page.getByRole('link',{name:/Saved builds/,exact:true});
  if(await libraryLink.count())await libraryLink.click();else{await go(f,'garage');await button(page.locator('.aa-builds'),'Saved builds').click();}
  const library=page.getByRole('region',{name:'My Builds'});await library.getByRole('heading',{name:harness.saved.name,exact:true}).waitFor();
  const rename=button(library,`Rename ${harness.saved.name}`);await rename.click();const dialog=page.getByRole('dialog',{name:'Rename build',exact:true});await dialog.getByLabel('New build name').fill('QA renamed through API');
  const updated=page.waitForResponse(r=>path(r.request())===`/api/shop/account/builds/${harness.saved.id}`&&r.request().method()==='PUT');await button(dialog,'Save name').click();assert.equal((await updated).status(),200);await library.getByRole('heading',{name:'QA renamed through API',exact:true}).waitFor();
  assert.equal(harness.records().builds.find(b=>b.id===harness.saved.id).name,'QA renamed through API');checked(result,'Saved build rename uses existing revision API');await shot(f,'saved-builds');
  assert.equal(await library.getByRole('link',{name:'Open in Build Studio: QA renamed through API',exact:true}).getAttribute('href'),`/shop?mode=build&savedBuild=${harness.saved.id}`);
  await page.reload({waitUntil:'domcontentloaded'});await app(page).waitFor();await library.getByRole('heading',{name:'QA renamed through API',exact:true}).waitFor();
  await button(library,'Delete QA renamed through API').click();const remove=page.getByRole('dialog',{name:'Delete saved build?',exact:true});
  const deleted=page.waitForResponse(r=>path(r.request())===`/api/shop/account/builds/${harness.saved.id}`&&r.request().method()==='DELETE');await button(remove,'Delete build').click();assert.equal((await deleted).status(),200);await remove.waitFor({state:'hidden'});assert.equal(harness.records().builds.length,0);checked(result,'Saved build reload/link/delete use existing API records');
  const conversation=await harness.request('/chat/conversations',{method:'POST',session:harness.owner,body:{}});assert.equal(conversation.status,200);
  const ownerText='Owner-only message in disposable Account identity fixture';const seeded=await harness.request(`/chat/conversations/${conversation.json.data.id}/messages`,{method:'POST',session:harness.owner,body:{clientId:crypto.randomUUID(),text:ownerText,image:null}});assert.equal(seeded.status,201);
  await go(f,'messages');await app(page).getByRole('log',{name:'Messages',exact:true}).getByText(ownerText,{exact:true}).waitFor();await app(page).getByLabel('Message',{exact:true}).fill('Owner-only unsent private draft');
  harness.revoke(harness.owner.id);await nav(page,'orders').click();await page.getByLabel('Password',{exact:true}).waitFor();assert.equal(await app(page).count(),0);checked(result,'Real revoked session401 removes private Account');
  await login(f,harness.other);await go(f,'orders');assert.equal(await page.locator('.aa-order-row').count(),0);assert.equal(await page.getByText('QA renamed through API',{exact:true}).count(),0);
  await go(f,'messages');await app(page).getByLabel('Message',{exact:true}).waitFor();assert.equal(await app(page).getByLabel('Message',{exact:true}).inputValue(),'');assert.equal(await app(page).getByText(ownerText,{exact:true}).count(),0);assert.equal((await harness.request(`/chat/conversations/${conversation.json.data.id}/messages`,{session:harness.other})).status,404);checked(result,'Other identity cannot inherit order/build/message content or private draft');
  await button(app(page),'Account options').click();const signout=page.waitForResponse(r=>path(r.request())==='/api/shop/auth/logout'&&r.request().method()==='POST');await button(app(page),'Sign out').click();assert.equal((await signout).status(),200);await page.getByLabel('Password',{exact:true}).waitFor();assert.equal(await app(page).count(),0);checked(result,'Explicit sign out revokes API session and removes private scene');
}

async function modelFailure(f){
  f.control.failModel=1;f.control.delayGarage=900;await login(f);await app(f.page).getByText('Loading your garage…',{exact:true}).waitFor();f.control.delayGarage=0;
  await button(app(f.page),'Retry 3D').waitFor({timeout:120000});await shot(f,'failed-original-glb');await button(app(f.page),'Retry 3D').click();await realModel(f);checked(f.result,'Failed original GLB has usable retry and then renders original bytes');
  const count=f.result.network.models.length;await button(app(f.page).getByRole('group',{name:'Choose a vehicle to preview'}),/NVX V1/).click();await app(f.page).getByText('3D unavailable for this version',{exact:true}).waitFor();assert.equal(f.result.network.models.length,count);await f.page.waitForFunction(()=>[...document.querySelectorAll('.account-a button')].some(n=>n.textContent==='Save vehicle'&&!n.disabled));checked(f.result,'Missing V1 is explicit and never substitutes a V2/V3 GLB');await shot(f,'missing-v1');
}

async function mobileAndReduced(f){
  const {page,result}=f;await login(f);await realModel(f);const initial=await state(page),models=result.network.models.length;await shot(f,'garage');
  await go(f,'profile');await shot(f,'profile');await go(f,'orders');await page.locator('.aa-order-row').first().waitFor();await shot(f,'orders');
  await page.locator('.aa-order-row').first().click();await button(page,/Back to orders|All orders/).waitFor();await computedContrast(f,page.locator('.aa-receipt [data-account-order-action]'),'Receipt Explore parts');await shot(f,'order-detail');await button(page,/Back to orders|All orders/).click();await wait(450);
  await go(f,'messages');await app(page).getByLabel('Message',{exact:true}).fill('Unsent mobile fixture draft');
  assert.equal((await app(page).locator('.dth-chat-send').innerText()).trim(),'Send');assert.equal((await app(page).locator('.dth-chat-attach').innerText()).trim(),'Attach image');
  if(result.viewport.width<700){await page.setViewportSize({width:390,height:520});await app(page).getByLabel('Message',{exact:true}).scrollIntoViewIfNeeded();assert.ok(await app(page).locator('.dth-chat-send').isVisible());await shot(f,'short-messages');await page.setViewportSize(result.viewport);}
  await button(app(page),'Close messages and return to Garage').click();await settle(page,'garage');await shot(f,'returned-garage');
  assert.equal((await state(page)).canvasId,initial.canvasId);assert.equal(result.network.models.length,models);checked(result,'Mobile/reduced navigation keeps one original GLB and native controls');
  if(result.reduced){assert.equal((await state(page)).reduced,'true');const a=(await state(page)).scene;await wait(600);const b=(await state(page)).scene;assert.equal(a.cameraPose,b.cameraPose,'Reduced motion has no ambient camera drift');checked(result,'Reduced-motion camera remains stationary');}
}

async function guest(f){await f.page.goto(origin+'/account',{waitUntil:'domcontentloaded'});await f.page.getByLabel('Password',{exact:true}).waitFor();assert.equal(await app(f.page).count(),0);assert.equal(await f.page.locator('canvas').count(),0);checked(f.result,'Unauthenticated /account uses the existing sign-in gate');await shot(f,'sign-in');}
async function compactClip(f){
  // This is the legitimate session issued by POST /auth/register in the owned fixture.
  const [name,...token]=f.harness.owner.cookie.split('=');await f.context.addCookies([{name,value:token.join('='),url:origin,httpOnly:true,sameSite:'Lax'}]);
  await f.page.goto(origin+'/account?view=vehicle',{waitUntil:'domcontentloaded'});await app(f.page).waitFor();await realModel(f);f.chapter('Garage: original NVX V3');await wait(1000);
  await go(f,'profile');f.chapter('Read-only Profile');await wait(600);
  await go(f,'orders');await f.page.locator('.aa-order-row').first().waitFor();f.chapter('Orders from isolated real API');await wait(600);
  await f.page.locator('.aa-order-row').first().click();await button(f.page,'All orders').waitFor();await wait(1100);f.chapter('Receipt and honest simulated payment facts');
  await button(f.page,'All orders').click();await wait(650);f.chapter('Back to retained Orders');
  await go(f,'messages');await app(f.page).getByLabel('Message',{exact:true}).waitFor();f.chapter('Existing ChatThread, no message sent');await wait(800);
  await button(app(f.page),'Close messages and return to Garage').click();await settle(f.page,'garage');f.chapter('Returned to same Garage Canvas');await wait(4200);await shot(f,'final-garage');
  assert.equal(f.result.network.models.length,1);checked(f.result,'Compact actual main-app walkthrough without time scaling',{naturalWallClockSeconds:f.elapsed()});
}
async function runCase(browser,name,fn,options={}){
  const harness=await startAccountHarness({origin});let f;
  try{
    f=await browserFixture(browser,harness,name,options);await fn(f);f.result.last=await state(f.page);
    assert.deepEqual(f.result.errors,[]);assert.equal(f.result.last.detachedDraws,0);assert.ok(f.result.last.maxCanvases<=1);
    assert.deepEqual(f.result.network.external.filter(url=>!url.startsWith('https://fonts.googleapis.com/css2')),[],'No external API/asset requests or :5190 dependencies');
    f.result.apiFixture={api:harness.api,mongoConnected:false,originalAssets:harness.assets,recordCounts:Object.fromEntries(Object.entries(harness.records()).map(([key,value])=>[key,value.length]))};f.result.pass=true;
  }catch(error){if(!f)throw error;f.result.failure={message:error.message,stack:error.stack};await shot(f,'failure').catch(()=>{});}
  finally{if(f){await f.context.close();if(f.video){const target=join(output,`${name}.webm`);await rename(await f.video.path(),target);f.result.video=target;}await writeFile(join(output,`${name}.json`),JSON.stringify(f.result,null,2));}await harness.close();}
  return f.result;
}
await mkdir(output,{recursive:true});
const demoFiles=['AccountA.jsx','VehicleScene.jsx','useAccountMotion.js','account-a.css','account-motion.css'];
async function demoHashes(){return Promise.all(demoFiles.map(async name=>({name,sha256:createHash('sha256').update(await readFile(new URL(`../../demos/account-a-20261204/${name}`,import.meta.url))).digest('hex')})));}
const before=await demoHashes(),results=[];let browser;
try{
  const main=await fetch(origin,{signal:AbortSignal.timeout(10000)});assert.equal(main.status,200,'Existing main Vite server is required');
  browser=await chromium.launch({executablePath:process.env.DTH_CHROMIUM_EXECUTABLE||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  const flags=process.argv.slice(2),all=!flags.length;
  for(const [flag,name,fn,options] of [['--guest','guest',guest,{}],['--desktop','desktop',desktop,{record:true}],['--failure','failure-identity',failureAndIdentity,{}],['--model-error','model-error',modelFailure,{}],['--mobile','mobile',mobileAndReduced,{mobile:true,record:true}],['--reduced','reduced',mobileAndReduced,{reduced:true}],['--clip','compact-main-account',compactClip,{record:true}]]){
    if(all&&flag!=='--clip'||flags.includes(flag)){const result=await runCase(browser,name,fn,options);results.push(result);console.log(JSON.stringify({name,pass:result.pass,failure:result.failure?.message}));}
  }
  const after=await demoHashes();assert.deepEqual(after,before,'Isolated preview source stays unchanged');
  await writeFile(join(output,flags.includes('--clip')?flags.length>1?'finish-fix-acceptance.json':'clip-acceptance.json':'acceptance.json'),JSON.stringify({origin,browser:await browser.version(),fixtureScope:'Actual main React/GLB application + unchanged Express production handlers + schema-validated disposable in-memory repository. Browser API requests remapped to owned OS-assigned loopback server; never production/Mongo/Atlas.',recording:'Natural wall-clock speed; no animation seeking/time scaling',demo:{port5190Requested:false,sourceHashes:after},results,limitations:['Memory persistence validates application/API contracts, not Mongo durability.','SSE transport is ended by the fixture; live event delivery is not certified.','503/delay transport injection covers error UI; successful operations use actual route handlers.','Existing main-app Google Fonts CSS requests were blocked; local/fallback fonts rendered. No external API or5190 requests occurred.','Mobile is390x844 touch/viewport emulation; reduced visible area is390x520, not a real software keyboard.','No FPS or physical-device benchmark.','Backend has no general profile-edit endpoint; no profile save is fabricated.']},null,2));
  assert.ok(results.length&&results.every(r=>r.pass),'Account A integration acceptance failed; inspect saved results');
}finally{await browser?.close();console.log('Owned browser, memory HTTP servers, support hubs and asset workers closed.');}
