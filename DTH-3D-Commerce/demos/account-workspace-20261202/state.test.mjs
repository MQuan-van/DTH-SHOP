import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,reducer,validateProfile} from './state.mjs';
test('preview, default and shopping identities remain separate',()=>{
  const a=initialState();const b=reducer(a,{type:'preview',id:'yamaha-nvx-v1'});
  assert.equal(b.shoppingId,a.shoppingId);assert.deepEqual(b.garage,a.garage);
  const c=reducer(b,{type:'garage',action:'add',id:b.previewId});
  assert.equal(c.garage.defaultVehicleId,'yamaha-nvx-v3');
  assert.equal(c.shoppingId,'yamaha-nvx-v2');
});
test('duplicate save is idempotent; removing default never selects another or changes shopping',()=>{
  const a=initialState(); const b=reducer(a,{type:'garage',action:'add',id:a.previewId});
  assert.equal(b.garage.revision,0);
  const c=reducer(b,{type:'garage',action:'remove',id:a.previewId});
  assert.equal(c.garage.defaultVehicleId,'');assert.equal(c.shoppingId,a.shoppingId);
});
test('profile draft survives panel actions and cancel restores committed proposal',()=>{
  let a=reducer(initialState(),{type:'profile-edit'});
  a=reducer(a,{type:'profile-change',field:'displayName',value:'New rider'});
  a=reducer(a,{type:'open-order',id:a.orders[0].id});
  assert.equal(a.profileDraft.displayName,'New rider');assert.equal(a.profile.displayName,'Rider');
  a=reducer(a,{type:'profile-cancel'});assert.equal(a.profileDraft.displayName,'Rider');
  assert.ok(validateProfile({displayName:' ',phone:'bad'}).displayName);
});
test('message retry reuses client ID and cannot append duplicate sends',()=>{
  const message={id:'x',clientId:'x',seq:3,body:'test',status:'sending',senderRole:'customer'};
  let a=reducer(initialState(),{type:'chat-start',message});
  const pending=reducer(a,{type:'chat-start',message});assert.equal(pending,a);
  a=reducer(a,{type:'chat-finish',clientId:'x',failed:true});
  a=reducer(a,{type:'chat-draft',value:'Keep next draft'});
  a=reducer(a,{type:'chat-start',message,preserveDraft:true});a=reducer(a,{type:'chat-finish',clientId:'x',failed:false});
  assert.equal(a.chat.messages.filter(m=>m.clientId==='x').length,1);
  assert.equal(a.chat.messages.at(-1).status,'sent');
  assert.equal(a.chat.draft,'Keep next draft');
});
test('payments are simulated order projections without invented transactions',()=>{
  const a=initialState();assert.ok(a.orders.every(o=>o.demoOnly&&o.paymentStatus==='simulated'&&o.checkout.paymentMethod==='demo-cod'));
  assert.equal('transactions' in a,false);
});
