import test,{beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rememberStudioReturn25,resolveStudioReturn25,clearStudioReturn25} from '../frontend/src/experience/spatial25/studioReturn25.logic.mjs';
import {productReturn} from '../frontend/src/shop/product/productDecision.logic.mjs';
const scope=JSON.stringify(['member-a',3,'yamaha-nvx-v2']);
const record={scope,entryKey:'studio-origin',productId:'profender',autoplay:false,href:'/products/profender-x-series'};
const resolve=extra=>resolveStudioReturn25({scope,entryKey:record.entryKey,navigationType:'POP',productIds:['ohlins','profender'],...extra});
beforeEach(()=>clearStudioReturn25());
test('browser Back restores exact product and paused intent for the captured origin entry',()=>{
  assert.equal(rememberStudioReturn25(record),true);
  assert.deepEqual(resolve(),{productId:'profender',autoplay:false});
  assert.equal(resolve({entryKey:'unrelated-entry'}),null);
});
test('fresh login/default navigation never turns into a remembered product return',()=>{
  rememberStudioReturn25(record);
  assert.equal(resolve({navigationType:'PUSH',entryKey:'new-studio'}),null);
  assert.equal(resolve({navigationType:'REPLACE',entryKey:'login-return'}),null);
});
test('explicit Back to Studio requires same-scope proof even with animated Routes POP override',()=>{
  const intent={navigationType:'POP',entryKey:'new-return-link',fromStudio:true,fromProductHref:record.href};
  assert.equal(resolve(intent),null);
  rememberStudioReturn25(record);
  assert.deepEqual(resolve(intent),{productId:'profender',autoplay:false});
  assert.deepEqual(resolve(),{productId:'profender',autoplay:false},'Back/Forward retains bounded history proof.');
});
test('changed user, auth epoch or shopping vehicle invalidates the previous scope permanently',()=>{
  for(const next of [JSON.stringify(['member-b',3,'yamaha-nvx-v2']),JSON.stringify(['member-a',4,'yamaha-nvx-v2']),JSON.stringify(['member-a',3,'yamaha-nvx-v3'])]){
    rememberStudioReturn25(record);assert.equal(resolve({scope:next}),null);assert.equal(resolve(),null);
  }
});
test('logout clearing, removed products and wrong product href cannot restore stale context',()=>{
  rememberStudioReturn25(record);clearStudioReturn25();assert.equal(resolve(),null);
  rememberStudioReturn25(record);assert.equal(resolve({productIds:['ohlins']}),null);assert.equal(resolve(),null);
  rememberStudioReturn25(record);assert.equal(resolve({entryKey:'new-explicit-return',fromStudio:true,fromProductHref:'/products/another-part'}),null);assert.equal(resolve(),null);
});
test('POP exact entry wins over the stale incoming href of an earlier explicit return',()=>{
  rememberStudioReturn25({...record,entryKey:'studio-a',productId:'ohlins',href:'/products/ohlins'});
  assert.deepEqual(resolve({entryKey:'studio-b',fromStudio:true,fromProductHref:'/products/ohlins'}),{productId:'ohlins',autoplay:false});
  rememberStudioReturn25({...record,entryKey:'studio-b'});
  // Studio B still carries the old Ohlins Link state after selecting Profender.
  assert.deepEqual(resolve({entryKey:'studio-b',fromStudio:true,fromProductHref:'/products/ohlins'}),{productId:'profender',autoplay:false});
  assert.deepEqual(resolve({entryKey:'studio-c',fromStudio:true,fromProductHref:record.href}),{productId:'profender',autoplay:false});
});
test('unsafe captures fail closed and the navigation memory is bounded',()=>{
  for(const invalid of [{href:'#'},{href:'https://example.com/products/profender'},{href:'/shop'},{productId:''},{entryKey:''},{autoplay:'false'}])assert.equal(rememberStudioReturn25({...record,...invalid}),false);
  rememberStudioReturn25(record);assert.equal(rememberStudioReturn25({...record,href:'#'}),false);assert.equal(resolve(),null);
  for(let i=0;i<14;i++)rememberStudioReturn25({...record,entryKey:`entry-${i}`});
  assert.equal(resolve({entryKey:'entry-0'}),null);assert.deepEqual(resolve({entryKey:'entry-13'}),{productId:'profender',autoplay:false});
});
test('PDP return forwards only a same-origin product path and retains legacy Studio intent',()=>{
  assert.deepEqual(productReturn({fromStudio:true}),{href:'/',label:'Back to Studio',state:{fromStudio:true}});
  const back=productReturn({fromStudio:true,fromStudioProductHref:record.href});
  assert.equal(back.state.fromStudioProductHref,record.href);
  rememberStudioReturn25(record);
  assert.deepEqual(resolve({entryKey:'explicit-back',...back.state,fromProductHref:back.state.fromStudioProductHref}),{productId:'profender',autoplay:false});
  assert.equal(productReturn({fromStudio:true,fromStudioProductHref:'https://evil.test'}).state.fromStudioProductHref,'');
});
test('one-shot restore survives StrictMode and does not replay on a reduced-motion change',()=>{
  const read=path=>readFileSync(new URL('../frontend/src/'+path,import.meta.url),'utf8');
  const scroll=read('experience/spatial25/useGalleryScroll25.js');
  assert.match(scroll,/restoreEnd && !restoredReturn\.current/);
  assert.match(scroll,/alive&&track\.isConnected&&!restoredReturn\.current/);
  assert.match(scroll,/const keep = measured \? preserve \|\| changed : everMeasured\.current/);
  const studio=read('experience/spatial25/StudioSpatial25.jsx');
  assert.match(studio,/initialReturn\.scope===returnScope \? initialReturn\.context : null/);
  assert.match(studio,/event\.ctrlKey\|\|event\.metaKey\|\|event\.shiftKey\|\|event\.altKey/);
  assert.match(studio,/initialProductId:returnContext\?\.productId/);
});
