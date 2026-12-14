/** Main :5173 app, real catalog/assets, actual Express handlers over disposable repositories. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {mkdir,writeFile,rename} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {startAccountHarness} from '../../artifacts/demo-order-loop-20261206/harness.mjs';
import {commerceAvailability} from '../../shared/productCommerce.mjs';
const origin='http://127.0.0.1:5173',out=fileURLToPath(new URL('../../artifacts/demo-order-loop-20261206/',import.meta.url));
const require=createRequire(import.meta.url),runtime=join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules');
const {chromium}=require(existsSync(join(runtime,'playwright'))?join(runtime,'playwright'):'playwright');
const sharp=require(existsSync(join(runtime,'sharp'))?join(runtime,'sharp'):'sharp');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),b=(scope,name)=>scope.getByRole('button',{name,exact:typeof name==='string'}),l=(scope,name)=>scope.getByRole('link',{name,exact:typeof name==='string'});
const apiPath=r=>new URL(r.url()).pathname,ordersWrite=r=>r.request().method()==='POST'&&apiPath(r.request())==='/api/shop/orders';
const product=f=>f.page.locator('[data-product-detail]'),checkout=f=>f.page.locator('[data-checkout]'),cart=f=>f.page.locator('[data-full-cart]');
const check=(f,name,value=true)=>f.result.checks.push({name,value}),bag=f=>f.page.evaluate(()=>JSON.parse(localStorage.getItem('dth.commerce.bag.v1')||'[]'));
// Navigation is committed before the cart hook's persistence effect. Observe the
// settled receipt and persisted bag instead of racing that effect at waitForURL.
async function emptyAcknowledgedBag(f){await f.page.waitForFunction(()=>JSON.parse(localStorage.getItem('dth.commerce.bag.v1')||'[]').length===0);assert.deepEqual(await bag(f),[]);}

async function fixture(browser,h,name,{width=1366,height=768,record=false,seed=[]}={}){
  const viewport={width,height},context=await browser.newContext({viewport,serviceWorkers:'block',reducedMotion:record?'no-preference':'reduce',...(record&&{recordVideo:{dir:out,size:viewport}})});
  const result={name,pass:false,viewport,checks:[],errors:[],network:[],models:[],chapters:[]},control={failOrders:0,loseAck:0,delayOrders:0,delayAck:0,afterPersist:null,persisted:null,expireOrder:false};
  await context.addInitScript(({api,seed})=>{
    sessionStorage.setItem('dth.ignition.seen.v1','1');
    if(!localStorage.getItem('dth.commerce.bag.v1'))localStorage.setItem('dth.commerce.bag.v1',JSON.stringify(seed));
    if(!localStorage.getItem('dth.commerce.vehicle.v1'))localStorage.setItem('dth.commerce.vehicle.v1',JSON.stringify('yamaha-nvx-v2'));
    window.orderQA={draws:0,detached:0,maxCanvas:0};
    new MutationObserver(()=>window.orderQA.maxCanvas=Math.max(window.orderQA.maxCanvas,document.querySelectorAll('canvas').length)).observe(document,{subtree:true,childList:true});
    for(const type of ['WebGLRenderingContext','WebGL2RenderingContext'])for(const method of ['drawArrays','drawElements']){const proto=window[type]?.prototype;if(!proto)continue;const original=proto[method];proto[method]=function(...args){window.orderQA.draws++;if(!this.canvas.isConnected)window.orderQA.detached++;return original.apply(this,args);};}
    const Native=window.EventSource;window.EventSource=class extends Native{constructor(url,options){const u=new URL(url,location.href);super(u.pathname==='/api/shop/chat/events'?api+'/chat/events':url,options);}};
  },{api:h.api,seed});
  await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin===new URL(h.api).origin&&url.pathname==='/api/shop/chat/events')return route.continue();
    if(url.origin!==origin)return route.abort();
    if(url.pathname.endsWith('.glb'))result.models.push(url.pathname);
    if(!url.pathname.startsWith('/api/'))return route.continue();
    const entry={method:request.method(),path:url.pathname,query:url.search,body:url.pathname.includes('/auth/')?'[isolated authentication omitted]':request.postData()};result.network.push(entry);
    const writing=request.method()==='POST'&&url.pathname==='/api/shop/orders';
    if(writing&&control.expireOrder){control.expireOrder=false;h.revoke(h.owner.id);}
    if(writing&&control.delayOrders)await wait(control.delayOrders);
    if(writing&&control.failOrders){control.failOrders--;entry.status=503;return route.fulfill({status:503,json:{message:'Isolated order create outage.'}});}
    try{
      const response=await route.fetch({url:new URL(url.pathname+url.search,new URL(h.api).origin).href,headers:{...request.headers(),origin},maxRedirects:0,timeout:25000});entry.status=response.status();
      if(writing&&[200,201].includes(response.status())){
        const order=(await response.json()).data;entry.orderId=order.id;control.persisted?.(order);
        if(control.afterPersist){const action=control.afterPersist;control.afterPersist=null;await action(order);}
        if(control.delayAck)await wait(control.delayAck);
        if(control.loseAck){control.loseAck--;entry.lostAfterPersistence=true;return route.abort();}
      }
      return route.fulfill({response});
    }catch(error){entry.error=error.message;return route.abort();}
  });
  const page=await context.newPage();page.setDefaultTimeout(30000);page.on('pageerror',e=>result.errors.push(e.stack||e.message));page.on('dialog',d=>d.accept());
  const started=Date.now();return{h,page,context,result,control,video:page.video(),chapter:label=>result.chapters.push({label,seconds:(Date.now()-started)/1000}),record};
}
async function auth(f,user=f.h.owner,path='/shop?mode=shop'){
  const[name,...parts]=user.cookie.split('=');await f.context.addCookies([{name,value:parts.join('='),url:origin,httpOnly:true,sameSite:'Lax'}]);
  if(f.page.url()===origin+path)await f.page.reload({waitUntil:'domcontentloaded'});else await f.page.goto(origin+path,{waitUntil:'domcontentloaded'});
}
async function shot(f,label,{fullPage=false}={}){
  await wait(180);const path=join(out,`${f.result.name}-${label}.png`);await f.page.screenshot({path,fullPage,mask:[f.page.locator('input[type=password]')]});
  const state=await f.page.evaluate(()=>({url:location.pathname+location.search,overflow:document.documentElement.scrollWidth-innerWidth,canvas:document.querySelectorAll('canvas').length,draws:window.orderQA.draws,detached:window.orderQA.detached,dialogs:[...document.querySelectorAll('dialog[open]')].map(n=>n.getAttribute('aria-label')||n.textContent.slice(0,80)),bodyOverflow:getComputedStyle(document.body).overflow}));assert.ok(state.overflow<=1,`${label} horizontal overflow ${state.overflow}`);assert.equal(state.detached,0);check(f,'Screenshot '+label,{path,...state});return path;
}
async function dwell(f,label){f.chapter(label);if(f.record)await wait(900);}
async function pixels(f){const media=product(f).locator('[data-product-media]');await media.scrollIntoViewIfNeeded();await media.locator('[data-ready=true] canvas').waitFor({timeout:120000});const data=await sharp(await media.locator('canvas').screenshot()).resize(48,48).removeAlpha().raw().toBuffer();let foreground=0;for(let i=0;i<data.length;i+=3)if(Math.abs(data[i]-data[0])+Math.abs(data[i+1]-data[1])+Math.abs(data[i+2]-data[2])>65)foreground++;assert.ok(foreground>20);check(f,'Actual original Ohlins GLB rendered',{foreground,canvases:await f.page.locator('canvas').count()});}
async function openProduct(f,{render=true}={}){
  await auth(f);await b(f.page,'Catalog').click();const search=f.page.getByRole('combobox',{name:'Search parts by name or finish',exact:true});await search.fill('Ohlins');await b(f.page.getByRole('search',{name:'Search product catalog'}),'Search').click();
  const card=f.page.locator('[data-shop-id=ohlins]');await card.waitFor();await card.getByRole('link',{name:'Details',exact:true}).click();
  await product(f).getByRole('heading',{name:'Ohlins TTX',exact:true}).waitFor();assert.equal(new URL(f.page.url()).pathname,'/products/'+f.h.snapshot.products.find(p=>p.id==='ohlins').slug);if(render)await pixels(f);await dwell(f,'Shop → exact Ohlins product detail');await shot(f,'product');
  assert.equal(f.h.records().users.find(u=>u._id===f.h.owner.id).savedVehicleId,'yamaha-nvx-v3');
}
async function addAndReview(f,{exercise=true}={}){
  await product(f).getByLabel('Quantity',{exact:true}).selectOption('2');await b(product(f),/^Add (?:pre-order )?to bag$/).click();const drawer=f.page.locator('dialog[data-cart-dialog][open]');await drawer.waitFor();
  assert.deepEqual(await bag(f),[{productId:'ohlins',vehicleId:'yamaha-nvx-v2',quantity:2}]);
  if(exercise){await b(drawer,'Increase Ohlins TTX').click();assert.equal((await bag(f))[0].quantity,3);await b(drawer,'Decrease Ohlins TTX').click();assert.equal((await bag(f))[0].quantity,2);check(f,'Product exact SKU/vehicle/quantity accepted; drawer increment/decrement consistent');}
  await drawer.getByRole('link',{name:'Review bag & checkout',exact:true}).click();await cart(f).waitFor();await f.page.locator('[data-bag-line]').waitFor();
  if(exercise){await f.page.getByLabel('Quantity for Ohlins TTX',{exact:true}).selectOption('3');assert.equal((await bag(f))[0].quantity,3);await f.page.getByLabel('Quantity for Ohlins TTX',{exact:true}).selectOption('2');}
  assert.equal((await bag(f))[0].quantity,2);await dwell(f,'Bag quantity and exact vehicle');await shot(f,'bag');
  await b(cart(f),'Review order').click();await cart(f).getByText('Server checked',{exact:true}).waitFor();await cart(f).getByRole('checkbox').check();await b(cart(f),'Continue to checkout').click();await checkout(f).waitFor();
}
async function details(f){
  const c=checkout(f);await c.getByLabel('Recipient name',{exact:true}).fill('Desktop Fixture Rider');await c.getByLabel('Phone',{exact:true}).fill('0900000000');await c.getByLabel('Email',{exact:true}).fill(f.h.owner.email);await c.getByLabel('Address',{exact:true}).fill('123 Isolated Fixture Street');await c.getByLabel('City',{exact:true}).fill('Fixture City');await c.getByLabel('Order note',{exact:false}).fill('Desktop/laptop demonstrator test only');await c.getByRole('checkbox').check();await b(c,'Place demo order').waitFor({state:'visible'});await f.page.waitForFunction(()=>document.querySelector('[data-checkout] button[type=submit]')?.disabled===false);await dwell(f,'Validated simulated checkout');await shot(f,'checkout');
}
async function place(f,{repeat=false}={}){
  const before=f.h.records().orders.length,requests=f.result.network.filter(r=>r.method==='POST'&&r.path==='/api/shop/orders').length;
  if(repeat)f.control.delayOrders=700;
  const response=f.page.waitForResponse(ordersWrite);
  if(repeat){await checkout(f).getByLabel('City',{exact:true}).focus();await f.page.keyboard.press('Enter');await f.page.keyboard.press('Enter');await f.page.keyboard.press('Enter');await b(checkout(f),'Confirming order…').waitFor();assert.equal(await b(checkout(f),'Confirming order…').isDisabled(),true);}else await b(checkout(f),/^(Place demo order|Retry demo order)$/).click();
  const r=await response,order=(await r.json()).data;assert.ok([200,201].includes(r.status()));await f.page.waitForURL(/\/order-complete\?order=/);await f.page.getByRole('heading',{name:'Your demo order is confirmed.',exact:true}).waitFor();f.control.delayOrders=0;
  assert.equal(order.lines[0].productId,'ohlins');assert.equal(order.lines[0].vehicleId,'yamaha-nvx-v2');assert.equal(order.lines[0].quantity,2);assert.equal(order.lines[0].unitPrice,25000000);assert.equal(order.total,50000000);assert.equal(order.paymentStatus,'simulated');assert.equal(order.demoOnly,true);assert.equal(f.h.records().orders.length,before+1);assert.equal(f.result.network.filter(r=>r.method==='POST'&&r.path==='/api/shop/orders').length-requests,1);
  await dwell(f,'Backend acknowledgement and demo receipt');await shot(f,'confirmation');check(f,repeat?'Backend snapshot and one native repeated-submit order':'Backend snapshot and one acknowledged demo order',{id:order.id,total:order.total,lines:order.lines,paymentStatus:order.paymentStatus});return order;
}
async function accountOrder(f,order,{navigate=true,expected='demo-confirmed'}={}){
  if(navigate){const exact=l(f.page,'View order in Account');if(await exact.count())await exact.click();else{const target=l(f.page,'View my orders');if(await target.count())await target.first().click();else await f.page.goto(origin+'/account?view=orders',{waitUntil:'domcontentloaded'});await f.page.locator(`.aa-order-row[data-order-id="${order.id}"]`).waitFor();await f.page.locator(`.aa-order-row[data-order-id="${order.id}"]`).click();}}
  const detail=f.page.locator('.aa-receipt-scroll');await detail.getByRole('heading',{name:order.id,exact:true}).waitFor();await detail.locator(`[data-order-status="${expected}"]`).waitFor();await dwell(f,'Account order detail '+expected);await shot(f,'account-'+expected);return detail;
}
async function adminUpdate(f,order,status='demo-processing'){
  await auth(f,f.h.admin,'/admin/orders');const input=f.page.getByRole('searchbox',{name:'Search admin orders',exact:true});await input.fill(order.id);const form=input.locator('..').locator('..');await b(form,'Search').click();const row=f.page.getByRole('row').filter({has:f.page.getByRole('link',{name:order.id,exact:true})});await row.getByRole('link',{name:'View',exact:true}).click();const panel=f.page.locator(`[data-admin-order-id="${order.id}"]`);await panel.waitFor();await dwell(f,'Admin finds exact demo order');await shot(f,'admin-before');
  await f.page.getByLabel('Next order status',{exact:true}).selectOption(status);const response=f.page.waitForResponse(r=>r.request().method()==='PUT'&&apiPath(r.request())===`/api/shop/admin/studio/orders/${order.id}/status`);await b(f.page,'Update demo status').click();assert.equal((await response).status(),200);await panel.locator(`[data-order-status="${status}"]`).waitFor();assert.equal(f.h.records().orders.find(o=>o.id===order.id).paymentStatus,order.paymentStatus);await dwell(f,'Admin acknowledged '+status+'; payment unchanged');await shot(f,'admin-'+status);check(f,'Real admin UI updates exact order; payment remains simulated',{id:order.id,status,paymentStatus:order.paymentStatus});
}
async function journey(f){
  await openProduct(f);await addAndReview(f);await details(f);const order=await place(f,{repeat:!f.record});assert.deepEqual(await bag(f),[]);await accountOrder(f,order);await f.page.reload({waitUntil:'domcontentloaded'});await accountOrder(f,order,{navigate:false});
  const snapshot=structuredClone(f.h.records().orders.find(o=>o.id===order.id));f.h.setProductPrice('ohlins',26000000);await b(f.page.locator('.aa-receipt-scroll'),'Refresh order').click();await accountOrder(f,order,{navigate:false});assert.equal(f.h.records().orders.find(o=>o.id===order.id).total,50000000);await f.page.locator('.aa-receipt-scroll').getByText('2 × 25.000.000 ₫',{exact:true}).waitFor().catch(async()=>{assert.match(await f.page.locator('.aa-receipt-scroll').innerText(),/25\.000\.000/);});check(f,'Catalog price change cannot rewrite stored order snapshot');
  await adminUpdate(f,order);await auth(f,f.h.owner,`/account?view=orders&order=${order.id}`);await accountOrder(f,order,{navigate:false,expected:'demo-processing'});await b(f.page.locator('.aa-receipt-scroll'),'Refresh order').click();await f.page.locator('.aa-receipt-scroll [data-order-status=demo-processing]').waitFor();assert.deepEqual(f.h.records().orders.find(o=>o.id===order.id).lines,snapshot.lines);assert.equal(f.h.records().users.find(u=>u._id===f.h.owner.id).savedVehicleId,'yamaha-nvx-v3');check(f,'Customer refresh sees admin status; order lines/payment/default unchanged');
  const foreign=await f.h.request(`/account/orders/${order.id}`,{session:f.h.other});assert.equal(foreign.status,404);const forbidden=await f.h.request(`/admin/studio/orders/${order.id}/status`,{method:'PUT',session:f.h.owner,body:{expectedStatus:'demo-processing',status:'demo-ready'}});assert.equal(forbidden.status,403);check(f,'Owner and admin permissions enforced',{foreignRead:foreign.status,customerAdminWrite:forbidden.status});
  return order;
}
async function setupCheckout(f){await auth(f,f.h.owner,'/checkout');await checkout(f).waitFor();await details(f);}
async function failures(f){
  await setupCheckout(f);f.control.failOrders=1;let response=f.page.waitForResponse(ordersWrite);await b(checkout(f),'Place demo order').click();assert.equal((await response).status(),503);await checkout(f).getByRole('alert').waitFor();assert.equal((await bag(f))[0].quantity,2);assert.equal(await checkout(f).getByLabel('Recipient name',{exact:true}).inputValue(),'Desktop Fixture Rider');assert.equal(f.h.records().orders.length,0);await shot(f,'503-retained');const first=f.result.network.filter(r=>r.method==='POST'&&r.path==='/api/shop/orders').at(-1);
  response=f.page.waitForResponse(ordersWrite);await b(checkout(f),'Retry demo order').click();assert.equal((await response).status(),201);await f.page.waitForURL(/order-complete/);await f.page.getByRole('heading',{name:'Your demo order is confirmed.',exact:true}).waitFor();const second=f.result.network.filter(r=>r.method==='POST'&&r.path==='/api/shop/orders').at(-1);assert.equal(JSON.parse(first.body).idempotencyKey,JSON.parse(second.body).idempotencyKey);assert.equal(f.h.records().orders.length,1);await emptyAcknowledgedBag(f);await shot(f,'retry-confirmed');check(f,'503 retained bag/form; exact retry acknowledged once');
}
async function lostAck(f,{cancelled=false}={}){
  await setupCheckout(f);f.control.loseAck=1;f.control.afterPersist=async order=>{const r=await f.h.request(`/admin/studio/orders/${order.id}/status`,{method:'PUT',session:f.h.admin,body:{expectedStatus:'demo-confirmed',status:cancelled?'demo-cancelled':'demo-processing'}});assert.equal(r.status,200);};await b(checkout(f),'Place demo order').click();await checkout(f).getByRole('alert').waitFor();assert.equal(f.h.records().orders.length,1);assert.equal((await bag(f))[0].quantity,2);const first=f.result.network.filter(r=>r.method==='POST'&&r.path==='/api/shop/orders').at(-1);await shot(f,'lost-ack-retained');const response=f.page.waitForResponse(ordersWrite);await b(checkout(f),'Retry demo order').click();assert.equal((await response).status(),200);await f.page.waitForURL(/order-complete/);await f.page.getByRole('heading',{name:cancelled?'Your demo order was cancelled.':'Your demo order is saved.',exact:true}).waitFor();assert.equal(f.h.records().orders.length,1);const second=f.result.network.filter(r=>r.method==='POST'&&r.path==='/api/shop/orders').at(-1);assert.equal(JSON.parse(first.body).idempotencyKey,JSON.parse(second.body).idempotencyKey);if(cancelled)assert.equal((await bag(f))[0].quantity,2);else await emptyAcknowledgedBag(f);await shot(f,cancelled?'cancelled-receipt':'processing-receipt');check(f,'Lost ACK after admin transition replays one original order',{cancelled,status:f.h.records().orders[0].status,retainedBag:await bag(f)});
}
async function inFlightBag(f){
  await setupCheckout(f);f.control.delayAck=1800;const persisted=new Promise(r=>{f.control.persisted=r;});await b(checkout(f),'Place demo order').click();const order=await persisted;await f.page.getByRole('link',{name:'Shopping bag, 2 items',exact:true}).click();const drawer=f.page.locator('dialog[data-cart-dialog][open]');await drawer.waitFor();await b(drawer,'Increase Ohlins TTX').click();assert.equal((await bag(f))[0].quantity,3);await b(drawer,'Close bag').click();await f.page.waitForURL(/order-complete/);assert.equal((await bag(f))[0].quantity,3);assert.equal(order.lines[0].quantity,2);check(f,'ACK preserves a line edited while original quantity2 order was in flight',{orderQuantity:2,remainingBag:await bag(f)});await shot(f,'bag-mutation-kept');
}
async function emptyAndRemove(f){
  await auth(f,f.h.owner,'/bag');await cart(f).getByRole('heading',{name:'Your bag is empty.',exact:true}).waitFor();await shot(f,'empty');assert.equal(f.h.records().orders.length,0);await f.page.goto(origin+'/checkout',{waitUntil:'domcontentloaded'});await f.page.getByRole('heading',{name:'Your bag is empty.',exact:true}).waitFor();assert.equal(await f.page.getByRole('button',{name:/Place demo order/}).count(),0);await openProduct(f,{render:false});await addAndReview(f,{exercise:false});await l(checkout(f),'Back to bag').click();await b(cart(f),'Remove Ohlins TTX').click();await cart(f).getByRole('heading',{name:'Your bag is empty.',exact:true}).waitFor();assert.deepEqual(await bag(f),[]);check(f,'Empty bag/checkout and explicit removal produce no order');
}
async function narrow(f){
  const order=await journey(f);await f.page.setViewportSize({width:1100,height:768});await wait(500);await accountOrder(f,order,{navigate:false,expected:'demo-processing'});await shot(f,'1100-account');check(f,'Reasonable narrowed desktop window uses1100×768; no mobile or native browser zoom claim');
}
async function expiry(f){
  await setupCheckout(f);f.control.expireOrder=true;const response=f.page.waitForResponse(ordersWrite);await b(checkout(f),'Place demo order').click();assert.equal((await response).status(),401);
  const signIn=f.page.getByRole('form',{name:'Sign in',exact:true});await signIn.waitFor({state:'visible'});await signIn.getByLabel('Email',{exact:true}).fill(f.h.owner.email);await signIn.getByLabel('Password',{exact:true}).fill(f.h.password);
  const authenticated=f.page.waitForResponse(r=>r.request().method()==='POST'&&apiPath(r.request())==='/api/shop/auth/login');await b(signIn,'Sign in').click();assert.equal((await authenticated).status(),200);await checkout(f).waitFor();
  assert.equal(await checkout(f).getByLabel('Recipient name',{exact:true}).inputValue(),'Desktop Fixture Rider');assert.equal(await checkout(f).getByLabel('Address',{exact:true}).inputValue(),'123 Isolated Fixture Street');assert.equal(await checkout(f).getByLabel('City',{exact:true}).inputValue(),'Fixture City');assert.equal((await bag(f))[0].quantity,2);assert.equal(await checkout(f).getByRole('checkbox').isChecked(),true);assert.equal(f.h.records().orders.length,0);await shot(f,'same-owner-form-restored');
  const accepted=f.page.waitForResponse(ordersWrite);await b(checkout(f),/^(Place demo order|Retry demo order)$/).click();assert.ok([200,201].includes((await accepted).status()));await f.page.waitForURL(/order-complete/);assert.equal(f.h.records().orders.length,1);check(f,'Expired session native SPA Sign in restores same-owner form+bag, retry creates one order without reload');
}
async function longOrder(f){
  const items=[];for(const p of f.h.snapshot.products)if(p.active!==false&&commerceAvailability(p).orderable)for(const id of p.vehicleIds||[])if(f.h.snapshot.vehicles.some(v=>v.id===id)&&items.length<20)items.push({productId:p.id,vehicleId:id,quantity:1});assert.equal(items.length,20);
  const q=await f.h.request('/cart/quote',{method:'POST',session:f.h.owner,body:{items}});assert.equal(q.status,200);const quote=q.json.data;assert.equal(quote.valid,true);
  const r=await f.h.request('/orders',{method:'POST',session:f.h.owner,body:{idempotencyKey:crypto.randomUUID(),demoAcknowledged:true,expectedTotal:quote.total,quoteFingerprint:quote.fingerprint,items,checkout:{recipientName:'Long Order Fixture',phone:'0900000000',email:f.h.owner.email,addressLine:'123 Isolated Test Lane',city:'Fixture City',note:'Twenty actual catalog SKU/vehicle rows in an isolated demo order.',fulfillment:'demo-delivery',paymentMethod:'demo-cod',demoOnly:true}}});assert.equal(r.status,201);const order=r.json.data;
  await auth(f,f.h.owner,`/account?view=orders&order=${order.id}`);const detail=await accountOrder(f,order,{navigate:false});const scroller=detail;const before=await scroller.evaluate(n=>({top:n.scrollTop,client:n.clientHeight,height:n.scrollHeight}));assert.ok(before.height>before.client);await scroller.hover();await f.page.mouse.wheel(0,1600);await wait(250);assert.ok(await scroller.evaluate(n=>n.scrollTop)>before.top);await l(scroller,'Explore parts').scrollIntoViewIfNeeded();await shot(f,'long-order-bottom');await b(scroller,'Refresh order').scrollIntoViewIfNeeded();await b(scroller,'Refresh order').click();await detail.locator('[data-order-status=demo-confirmed]').waitFor();check(f,'Twenty-line order uses laptop internal native scroll; top refresh and bottom actions reachable',{lines:order.lines.length,...before});
  await f.page.setViewportSize({width:1100,height:768});await wait(400);await l(scroller,'Explore parts').scrollIntoViewIfNeeded();await shot(f,'long-order-narrow');assert.equal(await l(scroller,'Explore parts').isVisible(),true);check(f,'Long order remains usable at1100×768 without nativebrowserzoom claim');
}
async function studioLink(f){
  await auth(f,f.h.owner,'/');const panel=f.page.locator('[data-carousel-panel]');await panel.waitFor({state:'attached'});await panel.scrollIntoViewIfNeeded();await f.page.waitForFunction(()=>!!document.querySelector('[data-carousel-action="view-product"]')?.getAttribute('href'),null,{timeout:120000});const link=panel.locator('[data-carousel-action=view-product]');await link.focus();const id=await link.getAttribute('data-product-id'),href=await link.getAttribute('href');assert.equal(href,'/products/'+f.h.snapshot.products.find(p=>p.id===id).slug);await shot(f,'studio-product-action');await link.click();await product(f).waitFor();assert.equal(new URL(f.page.url()).pathname,href);await product(f).getByRole('heading',{name:f.h.snapshot.products.find(p=>p.id===id).name,exact:true}).waitFor();check(f,'Studio active product action opens exact catalog ID and slug',{id,href});
}
async function run(browser,name,fn,options={}){
  const h=await startAccountHarness({origin,adminMode:true});let f;
  try{f=await fixture(browser,h,name,options);await fn(f);assert.deepEqual(f.result.errors,[]);f.result.rendering=await f.page.evaluate(()=>window.orderQA);assert.equal(f.result.rendering.detached,0);f.result.pass=true;}
  catch(error){if(!f)throw error;f.result.failure={message:error.message,stack:error.stack};await shot(f,'failure').catch(()=>{});}
  finally{if(f){await f.context.close();if(f.video){const path=join(out,`${name}.webm`);await rename(await f.video.path(),path);f.result.video=path;}f.result.fixture={api:h.api,mongoConnected:false,assets:h.assets,requests:h.requests,counts:Object.fromEntries(Object.entries(h.records()).map(([key,rows])=>[key,rows.length]))};await writeFile(join(out,`${name}.json`),JSON.stringify(f.result,null,2));}await h.close();}
  return f.result;
}
await mkdir(out,{recursive:true});let browser;const results=[];
try{assert.equal((await fetch(origin,{signal:AbortSignal.timeout(10000)})).status,200);browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});const flags=process.argv.slice(2),all=!flags.length,seed=[{productId:'ohlins',vehicleId:'yamaha-nvx-v2',quantity:2}];
  for(const[flag,name,fn,options]of[
    ['--laptop','laptop-order-loop',narrow,{}],['--desktop','desktop-order-loop',journey,{width:1920,height:1080}],
    ['--failure','order-failure-retained',failures,{seed}],['--lost-ack','order-lost-ack',lostAck,{seed}],
    ['--cancelled-replay','order-cancelled-replay',f=>lostAck(f,{cancelled:true}),{seed}],['--bag-race','order-bag-race',inFlightBag,{seed}],
    ['--empty','empty-remove',emptyAndRemove,{}],['--expiry','checkout-expiry-spa',expiry,{seed}],['--long','laptop-long-order',longOrder,{}],['--studio','studio-product-link',studioLink,{}],['--clip','demo-order-loop-clip',journey,{record:true}],
  ])if(all||flags.includes(flag)){const result=await run(browser,name,fn,options);results.push(result);console.log(JSON.stringify({name,pass:result.pass,failure:result.failure?.message}));}
  await writeFile(join(out,'acceptance.json'),JSON.stringify({origin,browser:await browser.version(),scope:'Desktop/laptop only: main5173 app, actual originalGLB/currentpubliccatalog, unchangedproductionhandlers over disposable repositories; no live5000 writes/Atlas/providers',results,limitations:['Memory repository is not Mongo persistence proof.','Authentication setup uses actual fixtureHTTP plus cookie/bootstrap unless markedUI.','No physicalhardware/FPS benchmark or nativebrowserzoom certification.','Externalfont requests blocked; local/fallback fonts render.']},null,2));assert.ok(results.every(r=>r.pass));
}finally{await browser?.close();console.log('Owned browser/API/SSE resources closed.');}
