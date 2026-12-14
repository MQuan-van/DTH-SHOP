import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,reducer,validateProfile,serializeState,restoreState,STORAGE_KEY} from './state.mjs';
import {ORDERS,VEHICLES} from './fixtures.mjs';
const act=(state,type,fields={})=>reducer(state,{type,...fields});

test('previewing does not save or change default/shopping; V1 has no invented GLB',()=>{
  const state=initialState(),next=act(state,'preview',{id:'yamaha-nvx-v1'});
  assert.equal(next.previewId,'yamaha-nvx-v1');
  assert.strictEqual(next.garage,state.garage);assert.equal(next.shoppingId,state.shoppingId);
  assert.equal(VEHICLES[0].spec.file,null);
  assert.strictEqual(act(next,'preview',{id:'fabricated-version'}),next);
});
test('saving is idempotent; default requires saving; removing default clears only default',()=>{
  let state=initialState('empty');
  state=act(state,'garage',{action:'default',id:'yamaha-nvx-v2'});
  assert.equal(state.garage.defaultVehicleId,'');
  state=act(state,'garage',{action:'save',id:'yamaha-nvx-v2'});
  assert.strictEqual(act(state,'garage',{action:'save',id:'yamaha-nvx-v2'}),state);
  state=act(state,'garage',{action:'default',id:'yamaha-nvx-v2'});
  state=act(state,'garage',{action:'remove',id:'yamaha-nvx-v2'});
  assert.equal(state.garage.defaultVehicleId,'');assert.deepEqual(state.garage.vehicleIds,[]);
  assert.equal(state.previewId,'yamaha-nvx-v3');assert.equal(state.shoppingId,'yamaha-nvx-v2');
});
test('profile validation, save failure, cancel and captured in-flight save preserve drafts',()=>{
  assert.deepEqual(Object.keys(validateProfile({displayName:'',email:'bad',phone:'x'})),['displayName','email','phone']);
  let state=act(initialState(),'profile-change',{field:'displayName',value:'Changed rider'});
  assert.equal(state.profile.displayName,'Demo Rider');
  state=act(state,'profile-save-start');
  assert.equal(state.profileStatus,'saving');assert.strictEqual(act(state,'profile-save-start'),state);
  state=act(state,'profile-error');
  assert.equal(state.profileDraft.displayName,'Changed rider');assert.equal(state.profile.displayName,'Demo Rider');
  state=act(state,'profile-cancel');assert.equal(state.profileDraft.displayName,'Demo Rider');
  state=act(act(state,'profile-change',{field:'displayName',value:'First save'}),'profile-save-start');
  state=act(state,'profile-change',{field:'displayName',value:'New draft'});
  state=act(state,'profile-saved');
  assert.equal(state.profile.displayName,'First save');assert.equal(state.profileDraft.displayName,'New draft');
});
test('invalid profile cannot enter save flow or be marked saved',()=>{
  let state=act(initialState(),'profile-change',{field:'email',value:'broken'});
  state=act(state,'profile-save-start');assert.equal(state.profileStatus,'error');
  assert.strictEqual(act(state,'profile-saved'),state);
  assert.equal(state.profile.email,'rider@dth.example');
});
test('a new edit, save attempt, failure or message cannot retain an old success notice',()=>{
  const saved=act(act(initialState(),'profile-save-start'),'profile-saved');
  assert.match(saved.notice,/saved/i);
  assert.equal(act(saved,'profile-change',{field:'displayName',value:'New draft'}).notice,'');
  const pending=act(saved,'profile-save-start');assert.equal(pending.notice,'');
  assert.equal(act({...pending,notice:'Old success'},'profile-error').notice,'');
  const message=act(saved,'chat-draft',{value:'Local message'});
  assert.equal(act(message,'chat-start',{clientId:'clear-notice',createdAt:'2026-12-04T00:00:00Z'}).notice,'');
});
test('messages keep stable retry IDs, reject duplicate sends and ignore stale completions',()=>{
  let state=act(initialState(),'chat-draft',{value:'A demo message'});
  state=act(state,'chat-start',{clientId:'local-1',createdAt:'2026-12-04T00:00:00Z'});
  const sending=state;
  assert.strictEqual(act(state,'chat-start',{clientId:'local-2',createdAt:'2026-12-04T00:00:00Z'}),state);
  assert.strictEqual(act(state,'chat-finish',{clientId:'stale'}),state);
  state=act(state,'chat-finish',{clientId:'local-1',failed:true});
  state=act(state,'chat-draft',{value:'Retain a later draft'});
  state=act(state,'chat-start',{clientId:'local-1',createdAt:'2026-12-04T00:00:01Z'});
  assert.equal(state.chat.messages.length,sending.chat.messages.length);assert.equal(state.chat.draft,'Retain a later draft');
  state=act(state,'chat-finish',{clientId:'local-1'});
  assert.equal(state.chat.messages.at(-1).body,'A demo message');assert.equal(state.chat.messages.at(-1).status,'sent');
  assert.strictEqual(act(state,'chat-start',{clientId:'local-1',createdAt:'2026-12-04T00:00:02Z'}),state);
});
test('versioned isolated persistence restores user state, never accepts modified order/payment history',()=>{
  assert.equal(STORAGE_KEY,'dth-account-a-demo-v1');
  let state=act(initialState(),'profile-change',{field:'displayName',value:'Unsent draft'});
  state=act(state,'preview',{id:'yamaha-nvx-v2'});
  const raw=JSON.parse(serializeState(state));
  raw.orders=[{paymentStatus:'paid'}];
  const restored=restoreState(JSON.stringify(raw));
  assert.equal(restored.profileDraft.displayName,'Unsent draft');assert.equal(restored.previewId,'yamaha-nvx-v2');
  assert.strictEqual(restored.orders,ORDERS);assert.equal(restored.orders[0].paymentStatus,'simulated');
  assert.equal(ORDERS.length,24);assert.ok(new Set(ORDERS.map(order=>order.lines[0].name)).size>3);
  assert.throws(()=>{ORDERS[0].paymentStatus='paid';});
});
test('corrupt, unknown-version, invalid vehicle/default and duplicate-message storage falls back safely',()=>{
  for(const raw of ['\0'.repeat(80),'not-json','{"version":999}'])assert.deepEqual(restoreState(raw),initialState());
  let raw=JSON.parse(serializeState(initialState()));
  raw.garage.defaultVehicleId='yamaha-nvx-v1';assert.deepEqual(restoreState(JSON.stringify(raw)),initialState());
  raw=JSON.parse(serializeState(initialState()));raw.chat.messages.push({...raw.chat.messages[0]});
  assert.deepEqual(restoreState(JSON.stringify(raw)),initialState());
  assert.equal(restoreState(serializeState(initialState()),'empty').orders.length,0);
});
