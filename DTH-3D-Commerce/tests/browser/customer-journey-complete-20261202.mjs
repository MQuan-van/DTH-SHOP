/** Real Chrome + real API/Mongo on disposable loopback ports. No Atlas, Meshy or live mutation. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {startJourneyHarness} from '../fixtures/customer-journey-harness-20261202.mjs';
import {formatMoney} from '../../shared/domain.mjs';

const require=createRequire(import.meta.url),runtime=join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules');
const {chromium}=require(process.env.DTH_PLAYWRIGHT_MODULE||(existsSync(join(runtime,'playwright'))?join(runtime,'playwright'):'playwright'));
const sharp=require(existsSync(join(runtime,'sharp'))?join(runtime,'sharp'):'sharp');
const evidence=process.env.DTH_JOURNEY_EVIDENCE||join(homedir(),'.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/customer-journey-complete-20261202');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const button=(scope,name)=>scope.getByRole('button',{name,exact:typeof name==='string'});
const link=(scope,name)=>scope.getByRole('link',{name,exact:typeof name==='string'});
const path=request=>new URL(request.url()).pathname;
const product=page=>page.locator('[data-product-detail]');
const build=page=>page.locator('[data-commerce-build]');
const comparison=page=>page.locator('[data-build-comparison]');
const selected=(page,id)=>comparison(page).locator(`[data-build-selection="${id}"]`);
const stockCanvas=page=>build(page).locator('[data-hotspots233][data-ready="true"] canvas[data-spatial-vehicle]');
const bag=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('dth.commerce.bag.v1')||'[]'));
const v2='yamaha-nvx-v2',v3='yamaha-nvx-v3';

async function contextFor(browser,harness,{mobile=false,record=false,reduced=true}={}){
  const viewport=mobile?{width:390,height:844}:{width:1440,height:900};
  const context=await browser.newContext({viewport,hasTouch:mobile,isMobile:mobile,reducedMotion:reduced?'reduce':'no-preference',serviceWorkers:'block',...(record&&{recordVideo:{dir:evidence,size:viewport}})});
  const log={errors:[],external:[],requests:[],models:[],orderPosts:[],checkpoints:[]};
  await context.addInitScript(()=>{
    window.journeyQA={draws:0,detachedDraws:0};
    for(const name of ['WebGLRenderingContext','WebGL2RenderingContext']){
      const proto=window[name]?.prototype;if(!proto)continue;
      for(const method of ['drawElements','drawArrays']){const original=proto[method];proto[method]=function(...args){window.journeyQA.draws++;if(!this.canvas.isConnected)window.journeyQA.detachedDraws++;return original.apply(this,args);};}
    }
  });
  await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!==harness.origin){log.external.push(url.origin);return route.abort();}
    if(url.pathname.endsWith('.glb'))log.models.push(url.pathname);
    if(url.pathname.startsWith('/api/'))log.requests.push({path:url.pathname,method:request.method()});
    if(url.pathname==='/api/shop/orders'&&request.method()==='POST'){
      const body=request.postDataJSON(),response=await route.fetch({maxRedirects:0});
      const data=await response.json();log.orderPosts.push({status:response.status(),idempotencyKey:body.idempotencyKey,id:data.data?.id,total:data.data?.total,body});
      await wait(350);return route.fulfill({response});
    }
    return route.continue();
  });
  const page=await context.newPage();page.journeyRecord=record;page.setDefaultTimeout(25000);page.on('pageerror',e=>log.errors.push(e.message));
  return {context,page,log,viewport};
}
async function capture(page,name,log){
  const state=await page.evaluate(()=>({url:location.pathname+location.search,scrollY,overflow:document.documentElement.scrollWidth-innerWidth,
    htmlOverflow:document.documentElement.style.overflow,bodyOverflow:document.body.style.overflow,
    openDialogs:[...document.querySelectorAll('dialog[open]')].map(n=>n.getAttribute('aria-label')||n.textContent.slice(0,80)),
    canvases:document.querySelectorAll('canvas').length,draws:window.journeyQA?.draws,detachedDraws:window.journeyQA?.detachedDraws,
    history:history.state,studio:document.querySelector('[data-studio]')?{...document.querySelector('[data-studio]').dataset}:null,
    runway:document.querySelector('.dsp25-motion-runway')?{...document.querySelector('.dsp25-motion-runway').dataset}:null,
    studioProductId:document.querySelector('[data-carousel-panel]')?.dataset.productId}));
  assert.ok(state.overflow<=1,`No horizontal overflow at ${name}: ${state.overflow}`);
  assert.equal(state.detachedDraws,0,'No detached renderer work');
  await page.screenshot({path:join(evidence,`${name}.png`),mask:[page.locator('input[type=password]')],fullPage:false});
  log.checkpoints.push({name,...state});if(page.journeyRecord)await wait(900);return state;
}
async function actualModel(page,locator,label,log){
  await locator.waitFor({timeout:120000});assert.equal(await locator.count(),1,`${label} one active canvas`);
  const bytes=await locator.screenshot({timeout:60000}),pixels=await sharp(bytes).resize(45,45).removeAlpha().raw().toBuffer();
  let difference=0;for(let i=0;i<pixels.length;i+=3){if(Math.abs(pixels[i]-pixels[0])+Math.abs(pixels[i+1]-pixels[1])+Math.abs(pixels[i+2]-pixels[2])>65)difference++;}
  assert.ok(difference>20,`${label} has rendered foreground pixels`);assert.ok(await page.evaluate(()=>window.journeyQA.draws)>0);
  log.checkpoints.push({name:label,foregroundSamples:difference});
}
async function login(page,harness,user,returnTo='/account?view=vehicle'){
  await page.goto(`${harness.origin}/login?return=${encodeURIComponent(returnTo)}`,{waitUntil:'domcontentloaded'});
  const form=page.locator('form').filter({has:page.getByLabel('Password',{exact:true})});
  await form.getByLabel('Email',{exact:true}).fill(user.email);await form.getByLabel('Password',{exact:true}).fill(harness.password);
  const response=page.waitForResponse(r=>path(r.request())==='/api/shop/auth/login'&&r.request().method()==='POST');
  await form.getByLabel('Password',{exact:true}).press('Enter');assert.equal((await response).status(),200);
  await page.waitForURL(harness.origin+returnTo);await form.waitFor({state:'detached'});
}
async function saveVersion(page,label){
  const add=button(page,'Add vehicle');await add.click();const dialog=page.getByRole('dialog',{name:'Add your NVX',exact:true});
  await dialog.getByRole('radio',{name:`Yamaha ${label}`,exact:true}).check();
  const response=page.waitForResponse(r=>path(r.request())==='/api/shop/account/garage'&&r.request().method()==='POST');
  await button(dialog,'Add to garage').click();assert.equal((await response).status(),200);await dialog.waitFor({state:'detached'});
}
async function previewVersion(page,label){
  await page.locator('.pg-vehicle-strip li').filter({has:page.getByText(label,{exact:true})}).getByRole('button').click();
  await page.locator('#pg-vehicle-title').filter({hasText:label}).waitFor();
}
async function openComparison(page,id){await button(build(page),'Review build').click();await comparison(page).waitFor();if(id)await selected(page,id).waitFor();}
async function addFromProduct(page){
  await button(product(page),'Add to build').click();
  const dialog=page.getByRole('dialog',{name:/Added to your build|Build selection updated/});
  if(await dialog.count()){const target=dialog.getByRole('button',{name:/View build|Review build|Xem bản build/});await target.click();}
  else await link(product(page),'View build').click();
  await build(page).waitFor();
}
async function saveBuild(page,name){
  const panel=page.locator('[data-build-save]');await button(panel,'Save build').click();
  const dialog=page.getByRole('dialog',{name:'Save build',exact:true});await dialog.getByLabel('Build name').fill(name);
  const response=page.waitForResponse(r=>path(r.request())==='/api/shop/account/builds'&&r.request().method()==='POST');
  await button(dialog,'Save build').click();const saved=await response;assert.equal(saved.status(),201);await dialog.waitFor({state:'detached'});return (await saved.json()).data;
}
async function closeBag(page){const close=button(page,'Close bag');if(await close.isVisible())await close.click();await page.locator('dialog[open][data-cart-drawer]').waitFor({state:'hidden'}).catch(()=>{});}

async function desktopFlow(browser,harness,{record=false}={}){
  const {page,context,log}=await contextFor(browser,harness,{record});const video=page.video();let phase='login';
  const p=harness.snapshot.products.find(p=>p.id==='ohlins');let result={name:'desktop-full-journey',pass:false,log};
  try{
    await login(page,harness,harness.owner);await page.locator('[data-account-one]').waitFor();
    phase='Account saved default V3 and independent preview V2';
    await saveVersion(page,'NVX V3');await saveVersion(page,'NVX V2');await previewVersion(page,'NVX V2');
    let records=await harness.records(harness.owner.id);assert.equal(records.user.savedVehicleId,v3);assert.deepEqual(records.user.garageVehicleIds,[v3,v2]);
    await actualModel(page,page.locator('[data-account-vehicle][data-state="ready"] canvas'),'Account original NVX V2 GLB',log);await capture(page,'01-account-preview-v2',log);
    phase='New tab Start build carries preview V2 independently of default V3';
    const startHref=await link(page,'Start a build').getAttribute('href');assert.equal(new URL(startHref,harness.origin).searchParams.get('vehicle'),v2);
    const tab=await context.newPage();try{await tab.goto(new URL(startHref,harness.origin).href,{waitUntil:'domcontentloaded'});await build(tab).waitFor();await button(build(tab).locator('.c23-version-switch'),'V2').waitFor();assert.equal(await button(build(tab).locator('.c23-version-switch'),'V2').getAttribute('aria-pressed'),'true');}finally{await tab.close();}
    phase='Start build preserves exact vehicle across reload';await link(page,'Start a build').click();await build(page).waitFor();
    assert.equal(await button(build(page).locator('.c23-version-switch'),'V2').getAttribute('aria-pressed'),'true');
    await page.reload({waitUntil:'domcontentloaded'});await build(page).waitFor();
    assert.equal(await button(build(page).locator('.c23-version-switch'),'V2').getAttribute('aria-pressed'),'true');
    records=await harness.records(harness.owner.id);assert.equal(records.user.savedVehicleId,v3);
    phase='Account Shop for selected vehicle';await page.goto(harness.origin+'/account?view=vehicle',{waitUntil:'domcontentloaded'});await previewVersion(page,'NVX V2');
    await link(page,'Shop for this vehicle').click();await page.waitForURL(/\/shop\?/);
    const params=new URL(page.url()).searchParams;assert.equal(params.get('fit'),'match');
    await button(page,'Catalog').click();const search=page.getByRole('combobox',{name:'Search parts by name or finish',exact:true});await search.fill('Ohlins');await button(page.getByRole('search',{name:'Search product catalog'}),'Search').click();
    const card=page.getByRole('article',{name:p.name,exact:true});await card.waitFor();await link(card,p.name).click();
    await product(page).getByRole('heading',{name:p.name,exact:true}).waitFor();
    await product(page).locator('[data-fitment-status=compatible]').waitFor();
    await actualModel(page,page.locator('[data-product-media][data-media-state="ready"] canvas'),'Product original Ohlins GLB',log);
    phase='Product Inspect orbit zoom and Add to Build';
    const inspect=button(product(page),'Drag to inspect');if(await inspect.isVisible())await inspect.click();
    const canvas=page.locator('[data-product-media][data-media-state="ready"] canvas');const rect=await canvas.boundingBox();
    await page.mouse.move(rect.x+rect.width*.5,rect.y+rect.height*.5);await page.mouse.down();await page.mouse.move(rect.x+rect.width*.6,rect.y+rect.height*.55,{steps:10});await page.mouse.up();
    const zoom=button(product(page),'Zoom in');if(await zoom.isEnabled())await zoom.click();await button(product(page),'Reset view').click();
    await capture(page,'02-product-real-3d',log);await addFromProduct(page);await openComparison(page,p.id);
    await capture(page,'03-build-selected-product',log);
    phase='Replace selected category explicitly, cancel first, then confirm';await button(comparison(page),'Close comparison').click();
    const suspensionMenu=button(build(page).getByRole('navigation',{name:'Vehicle systems'}),/^Suspension/);if(await suspensionMenu.getAttribute('aria-pressed')!=='true')await suspensionMenu.click();
    const alternative=harness.snapshot.products.find(p=>p.id==='profender');
    const alternativeRow=build(page).locator('.c23-part-row').filter({has:page.getByRole('heading',{name:alternative.name,exact:true})});
    await link(alternativeRow,'Details').click();await button(product(page),'Add to build').click();
    const replace=page.getByRole('dialog',{name:'Replace selected part?',exact:true});await replace.getByText(p.name,{exact:true}).waitFor();await replace.getByText(alternative.name,{exact:true}).waitFor();
    await page.keyboard.press('Escape');await replace.waitFor({state:'detached'});await button(product(page),'Add to build').click();await button(replace,'Replace part').click();
    const replaced=page.getByRole('dialog',{name:'Build selection updated',exact:true});await replaced.getByRole('button',{name:/Xem bản build|View build|Review build/}).click();
    await openComparison(page,alternative.id);assert.equal(await selected(page,p.id).count(),0);await capture(page,'03b-build-category-replaced',log);
    phase='Remove part and re-add exact product';await button(comparison(page),`Remove ${alternative.name} from build`).click();await selected(page,alternative.id).waitFor({state:'detached'});
    await button(comparison(page),'Close comparison').click();
    const suspension=button(build(page).getByRole('navigation',{name:'Vehicle systems'}),/^Suspension/);if(await suspension.getAttribute('aria-pressed')!=='true')await suspension.click();
    const row=build(page).locator('.c23-part-row').filter({has:page.getByRole('heading',{name:p.name,exact:true})});
    await button(row,'Add to build').click();const added=page.getByRole('dialog',{name:'Added to your build',exact:true});await button(added,'Review build').click();
    await selected(page,p.id).waitFor();
    phase='Save cloud build then reload and open review';const saved=await saveBuild(page,'Complete Journey NVX V2');result.buildId=saved.id;
    assert.equal(saved.configuration.vehicleId,v2);assert.deepEqual(saved.configuration.selections,[{productId:p.id,category:p.category}]);
    assert.equal(new URL(page.url()).searchParams.get('savedBuild'),saved.id);
    await page.reload({waitUntil:'domcontentloaded'});const loader=page.locator('[data-build-load]');await button(loader,'Open saved build').click();
    await page.locator('[data-build-save]').getByRole('heading',{name:saved.name,exact:true}).waitFor();
    await openComparison(page,p.id);await actualModel(page,stockCanvas(page),'Build original NVX V2 GLB',log);
    await capture(page,'04-build-reloaded-cloud-configuration',log);
    phase='Build to Bag transfer';await button(comparison(page),'Add Build to Bag').click();
    const transfer=page.getByRole('dialog',{name:'Add Build to Bag',exact:true});await button(transfer,'Confirm transfer').click();await transfer.waitFor({state:'detached'});await closeBag(page);
    assert.deepEqual(await bag(page),[{productId:p.id,vehicleId:v2,quantity:1}]);
    phase='Product Add to Cart preserves product vehicle and quantity';
    await page.goto(harness.origin+'/products/'+p.slug,{waitUntil:'domcontentloaded'});await product(page).waitFor();
    await button(product(page),'Add pre-order to bag').click();
    await page.locator('dialog[open]').getByRole('link',{name:/Review bag/}).click();await page.locator('[data-full-cart]').waitFor();
    assert.deepEqual(await bag(page),[{productId:p.id,vehicleId:v2,quantity:2}]);
    await page.getByLabel(`Quantity for ${p.name}`,{exact:true}).selectOption('1');await page.getByLabel(`Quantity for ${p.name}`,{exact:true}).selectOption('2');
    await capture(page,'05-cart-real-product-two-items',log);
    phase='Backend quote and checkout';const quoteResponse=page.waitForResponse(r=>path(r.request())==='/api/shop/cart/quote');await button(page,'Review order').click();
    const quote=(await(await quoteResponse).json()).data;assert.equal(quote.source,'api');assert.equal(quote.total,p.price*2);assert.equal(quote.valid,true);
    await page.getByRole('checkbox',{name:/I understand this is a demonstration/}).check();await button(page,/Continue to checkout/).click();
    const checkout=page.locator('[data-checkout]');await checkout.waitFor();
    await checkout.getByLabel('Recipient name').fill('Journey Test Rider');await checkout.getByLabel('Phone').fill('0900000000');
    await checkout.getByLabel('Email',{exact:true}).fill(harness.owner.email);await checkout.getByLabel('Address',{exact:true}).fill('123 Isolated Test Street');await checkout.getByLabel('City').fill('Test City');
    await checkout.getByRole('checkbox',{name:/I understand this is an FYP demonstrator/}).check();await capture(page,'06-checkout-server-total',log);
    const submit=checkout.locator('button[type=submit]');await submit.click({clickCount:2,delay:25});await page.getByRole('heading',{name:'Your demo order is confirmed.',exact:true}).waitFor();
    assert.equal(log.orderPosts.length,1,'Double click must produce one POST');assert.equal(log.orderPosts[0].status,201);const orderId=log.orderPosts[0].id;result.orderId=orderId;
    assert.deepEqual(await bag(page),[],'Bag clears only after server acknowledgement');assert.equal(log.orderPosts[0].total,p.price*2);
    const replay=await harness.request('/orders',{method:'POST',body:log.orderPosts[0].body,session:harness.owner});assert.equal(replay.status,200);assert.equal(replay.json.data.id,orderId);
    await capture(page,'07-demo-order-confirmed',log);
    phase='Account Orders own record persists after reload';await link(page,'View my orders').click();await page.locator('.aa22-order-row').filter({hasText:orderId}).click();
    await page.getByRole('heading',{name:orderId,exact:true}).waitFor();await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:orderId,exact:true}).waitFor();
    await capture(page,'08-account-order-reloaded',log);
    records=await harness.records(harness.owner.id);assert.equal(records.orders.length,1);assert.equal(records.orders[0].paymentStatus,'simulated');assert.equal(records.orders[0].checkout.paymentMethod,'demo-cod');assert.equal(records.orders[0].demoOnly,true);
    assert.deepEqual(records.orders[0].lines.map(l=>[l.productId,l.vehicleId,l.quantity,l.unitPrice]),[[p.id,v2,2,p.price]]);assert.equal(records.builds.find(b=>b.id===saved.id).configuration.vehicleId,v2);
    assert.equal((await harness.request('/account/orders/'+orderId,{session:harness.other})).status,404);assert.equal((await harness.request('/account/builds/'+saved.id,{session:harness.other})).status,404);
    result.database={orderId,orderCount:records.orders.length,total:records.orders[0].total,paymentStatus:records.orders[0].paymentStatus,paymentMethod:records.orders[0].checkout.paymentMethod,buildId:saved.id,defaultVehicleId:records.user.savedVehicleId};
    assert.deepEqual(log.errors,[]);result.pass=true;
  }catch(error){result.failure={phase,message:error.message,stack:error.stack};await capture(page,'failure-desktop',log).catch(()=>{});}
  finally{await context.close();if(video)result.video=await video.path();await writeFile(join(evidence,'desktop-journey.json'),JSON.stringify(result,null,2));}
  return result;
}

async function studioFlow(browser,harness){
  const {page,context,log}=await contextFor(browser,harness,{reduced:false});let phase='login';const result={name:'studio-current-product-actions',pass:false,log};
  try{
    await login(page,harness,harness.owner,'/');await page.locator('[data-studio="spatial25"]').waitFor();await button(page,'Skip to Studio').focus();await button(page,'Skip to Studio').press('Enter');
    const bar=page.locator('[data-carousel-panel]');await bar.waitFor();const initialProductId=await bar.getAttribute('data-product-id');phase='select exact catalog Ohlins in collection';
    await button(page,/All parts/).click();const collection=page.getByRole('dialog',{name:'Find your next part.',exact:true});
    await collection.getByRole('button').filter({has:page.getByText('Ohlins TTX',{exact:true})}).click();await collection.waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.querySelector('[data-carousel-panel]')?.dataset.productId==='ohlins');
    await page.locator('[data-carousel-action=inspect]').focus();await page.waitForFunction(()=>!document.querySelector('[data-carousel-action=inspect]')?.disabled,null,{timeout:120000});
    phase='actual Studio 3D and Inspect';await actualModel(page,page.locator('.dsp25-canvas canvas'),'Studio original current GLB',log);
    await page.locator('[data-carousel-action=inspect]').click();assert.equal(await page.locator('[data-carousel-action=inspect]').getAttribute('aria-pressed'),'true');await wait(400);await page.keyboard.press('Escape');
    assert.equal(await page.locator('[data-carousel-action=inspect]').getAttribute('aria-pressed'),'false');
    phase='Details dialog and cleanup';await button(bar,'Details').click();const details=page.getByRole('dialog',{name:'Ohlins TTX',exact:true});await details.waitFor();
    assert.ok((await details.innerText()).includes(formatMoney(25000000)));await page.keyboard.press('Escape');await details.waitFor({state:'hidden'});await wait(300);
    await capture(page,'09-studio-current-product-actions',log);phase='View product exact ID';const href=await page.locator('[data-carousel-action=view-product]').getAttribute('href');assert.equal(new URL(href,harness.origin).pathname,'/products/ohlins');
    await page.locator('[data-carousel-action=view-product]').click();await product(page).getByRole('heading',{name:'Ohlins TTX',exact:true}).waitFor();await wait(250);
    const style=await page.evaluate(()=>({html:document.documentElement.style.overflow,body:document.body.style.overflow,openDialogs:document.querySelectorAll('dialog[open]').length}));
    assert.notEqual(style.html,'hidden');assert.notEqual(style.body,'hidden');assert.equal(style.openDialogs,0);await product(page).locator('button[type=submit]').waitFor();
    await actualModel(page,page.locator('[data-product-media][data-media-state="ready"] canvas'),'Studio to Product real GLB',log);
    phase='Non-default current product survives Product browser Back and Back to Studio';
    await link(product(page),'Back to Studio').click();await page.locator('[data-studio][data-gallery-complete=true]').waitFor();
    const targetId=initialProductId==='profender'?'ohlins':'profender',target=harness.snapshot.products.find(p=>p.id===targetId);
    assert.notEqual(targetId,initialProductId,'Explicit non-default carousel product');
    await button(page,/All parts/).click();const again=page.getByRole('dialog',{name:'Find your next part.',exact:true});await again.getByRole('button').filter({has:page.getByText(target.name,{exact:true})}).click();await again.waitFor({state:'hidden'});
    async function restored(){await page.locator('[data-studio][data-gallery-complete=true]').waitFor();await page.waitForFunction(id=>document.querySelector('[data-carousel-panel]')?.dataset.productId===id,targetId);await page.locator('[data-carousel-action=inspect]').focus();await page.waitForFunction(()=>!document.querySelector('[data-carousel-action=inspect]')?.disabled,null,{timeout:120000});}
    await restored();await page.locator('[data-carousel-action=view-product]').click();await product(page).getByRole('heading',{name:target.name,exact:true}).waitFor();
    await page.goBack({waitUntil:'domcontentloaded'});await restored();await capture(page,'09b-studio-browser-back-nondefault',log);
    await page.locator('[data-carousel-action=view-product]').click();await product(page).getByRole('heading',{name:target.name,exact:true}).waitFor();await link(product(page),'Back to Studio').click();await restored();await capture(page,'09c-studio-link-back-nondefault',log);
    result.returnContext={initialProductId,returnedProductId:targetId,browserBack:true,backToStudioLink:true};assert.deepEqual(log.errors,[]);result.pass=true;
  }catch(error){result.failure={phase,message:error.message,stack:error.stack};await capture(page,'failure-studio',log).catch(()=>{});}
  finally{await context.close();await writeFile(join(evidence,'studio-actions.json'),JSON.stringify(result,null,2));}return result;
}

async function mobileFlow(browser,harness){
  const {page,context,log}=await contextFor(browser,harness,{mobile:true});const result={name:'mobile-account-product-cart-checkout-orders',pass:false,log};let phase='login';
  const p=harness.snapshot.products.find(p=>p.id==='profender');
  try{
    await login(page,harness,harness.other);await saveVersion(page,'NVX V2');await link(page,'Shop for this vehicle').click();
    await button(page,'Catalog').click();const search=page.getByRole('combobox',{name:'Search parts by name or finish',exact:true});await search.fill('Profender');await button(page.getByRole('search',{name:'Search product catalog'}),'Search').click();const card=page.getByRole('article',{name:p.name,exact:true});await link(card,p.name).click();
    phase='mobile real Product Inspect';await actualModel(page,page.locator('[data-product-media][data-media-state="ready"] canvas'),'Mobile original Profender GLB',log);await capture(page,'10-mobile-product-3d',log);
    await product(page).getByRole('button',{name:'Drag to inspect',exact:true}).click();await product(page).getByRole('button',{name:'Reset view',exact:true}).click();
    phase='mobile Add to Build';await addFromProduct(page);await openComparison(page,p.id);const saved=await saveBuild(page,'Mobile Journey V2');result.buildId=saved.id;
    await page.reload({waitUntil:'domcontentloaded'});await button(page.locator('[data-build-load]'),'Open saved build').click();await openComparison(page,p.id);await capture(page,'11-mobile-build-saved-reloaded',log);
    await button(comparison(page),'Add Build to Bag').click();const transfer=page.getByRole('dialog',{name:'Add Build to Bag',exact:true});await button(transfer,'Confirm transfer').click();await transfer.waitFor({state:'detached'});
    await page.locator('dialog[open]').getByRole('link',{name:/Review bag/}).click();await page.locator('[data-full-cart]').waitFor();
    await page.getByLabel(`Quantity for ${p.name}`,{exact:true}).selectOption('2');await page.getByLabel(`Quantity for ${p.name}`,{exact:true}).selectOption('1');await capture(page,'12-mobile-cart',log);
    await button(page,'Review order').click();await page.getByRole('checkbox',{name:/I understand this is a demonstration/}).check();await button(page,/Continue to checkout/).click();
    phase='mobile form and submit';const checkout=page.locator('[data-checkout]');await checkout.getByLabel('Recipient name').fill('Mobile Test Rider');await checkout.getByLabel('Phone').fill('0900000000');await checkout.getByLabel('Email',{exact:true}).fill(harness.other.email);await checkout.getByLabel('Address',{exact:true}).fill('456 Isolated Test Street');await checkout.getByLabel('City').fill('Test City');
    await checkout.getByRole('checkbox',{name:/I understand this is an FYP demonstrator/}).check();await capture(page,'13-mobile-checkout',log);await checkout.locator('button[type=submit]').click();
    await page.getByRole('heading',{name:'Your demo order is confirmed.',exact:true}).waitFor();assert.equal(log.orderPosts.length,1);const id=log.orderPosts[0].id;result.orderId=id;
    await link(page,'View my orders').click();await page.locator('.aa22-order-row').filter({hasText:id}).click();await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:id,exact:true}).waitFor();await capture(page,'14-mobile-account-order-reloaded',log);
    const records=await harness.records(harness.other.id);assert.equal(records.orders.length,1);assert.equal(records.orders[0].total,p.price);assert.equal(records.orders[0].lines[0].productId,p.id);assert.equal(records.orders[0].paymentStatus,'simulated');assert.deepEqual(log.errors,[]);result.pass=true;
  }catch(error){result.failure={phase,message:error.message,stack:error.stack};await capture(page,'failure-mobile',log).catch(()=>{});}
  finally{await context.close();await writeFile(join(evidence,'mobile-journey.json'),JSON.stringify(result,null,2));}return result;
}

export async function runJourneyComplete(){
  await mkdir(evidence,{recursive:true});const results=[];let harness,browser;
  try{
    harness=await startJourneyHarness();console.log(JSON.stringify({isolatedOrigin:harness.origin,api:harness.api,mongoPid:harness.mongoPid,mongoPort:harness.mongoPort}));
    if(process.argv.includes('--probe')){assert.equal((await harness.request('/products')).status,200);return;}
    browser=await chromium.launch({executablePath:process.env.DTH_CHROMIUM_EXECUTABLE||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    if(!process.argv.includes('--mobile-only')&&!process.argv.includes('--studio-only')){results.push(await desktopFlow(browser,harness,{record:process.argv.includes('--record')}));console.log(JSON.stringify({name:results.at(-1).name,pass:results.at(-1).pass,failure:results.at(-1).failure}));}
    if(!process.argv.includes('--mobile-only')&&!process.argv.includes('--desktop-only')){results.push(await studioFlow(browser,harness));console.log(JSON.stringify({name:results.at(-1).name,pass:results.at(-1).pass,failure:results.at(-1).failure}));}
    if(!process.argv.includes('--desktop-only')&&!process.argv.includes('--studio-only')){results.push(await mobileFlow(browser,harness));console.log(JSON.stringify({name:results.at(-1).name,pass:results.at(-1).pass,failure:results.at(-1).failure}));}
    await harness.verifyAssets();await writeFile(join(evidence,'acceptance.json'),JSON.stringify({browser:await browser.version(),origin:harness.origin,products:harness.snapshot.products.map(({id,modelUrl,price,vehicleIds})=>({id,modelUrl,price,vehicleIds})),assets:harness.assetHashes,results,limitations:['Disposable real API+Mongo test environment; no Atlas/livecatalog writes.','Mobile is390px browser/touch emulation; no physicalphone/softkeyboard test.','No FPSbenchmark.']},null,2));
    assert.ok(results.every(r=>r.pass),'One or more real-browser journeys failed.');
  }finally{await browser?.close();await harness?.close();console.log('Journey test browser/API/Vite/private Mongo closed.');}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])await runJourneyComplete();
