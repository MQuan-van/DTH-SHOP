import test from 'node:test';
import assert from 'node:assert/strict';
import { createChatDraftController, inboxCustomerName, inboxReplyLabel, inboxRequestPath, readInboxQuery, selectedConversation } from '../frontend/src/shop/support/inbox.logic.mjs';
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
test('inbox query retains legacy links while combining real server bucket, search and pagination',()=>{
  const query=readInboxQuery(`thread=${A}&q=customer%40example.com&bucket=waiting&page=2`);
  assert.equal(query.id,A);assert.equal(query.bucket,'waiting');assert.equal(query.page,2);
  assert.equal(inboxRequestPath(query),'/chat/conversations?page=2&bucket=waiting&q=customer%40example.com');
  assert.equal(readInboxQuery('status=resolved').bucket,'resolved');
  assert.equal(inboxRequestPath(readInboxQuery('status=open')),'/chat/conversations?page=1&status=open');
  assert.equal(readInboxQuery('thread=bad&page=-1&bucket=online').invalidThread,true);
  assert.equal(readInboxQuery('page=-1&bucket=online').bucket,'all');
});
test('selection remains available after replying removes its row from Waiting',()=>{
  const snapshot={id:A,status:'open',replyState:'active',updatedAt:'2026-12-06T10:00:00Z'};
  assert.equal(selectedConversation(A,[{id:B}],snapshot),snapshot);
  assert.equal(selectedConversation(B,[],snapshot),null);
  const fresh={...snapshot,replyState:'waiting',updatedAt:'2026-12-06T11:00:00Z'};
  assert.equal(selectedConversation(A,[fresh],snapshot),fresh);
  assert.equal(inboxReplyLabel(snapshot),'Active');
  assert.equal(inboxReplyLabel({...snapshot,replyState:'waiting'}),'Waiting');
  assert.equal(inboxReplyLabel({...snapshot,status:'resolved'}),'Resolved');
  assert.equal(inboxReplyLabel({replyState:'empty'}),'No messages');
});
test('display uses only customer data supplied by the server',()=>{
  assert.equal(inboxCustomerName({customer:{email:'customer@example.com'}}),'customer@example.com');
  assert.equal(inboxCustomerName({customer:{name:' Rider ',email:'customer@example.com'}}),'Rider');
  assert.equal(inboxCustomerName({}),'Customer');
});
test('drafts retain text, file identity and retry client ID by conversation through subscriber changes',()=>{
  const drafts=createChatDraftController('admin:session1'),file={name:'test.png'},pending={clientId:'retry-original',text:'Draft A',file,state:'failed'};
  let updatesA=0,updatesB=0;
  const unsubscribe=drafts.subscribe(A,()=>updatesA++);drafts.subscribe(B,()=>updatesB++);
  drafts.update(A,{text:'Draft A',file,pending,lastDraft:pending,error:'Connection lost'});
  drafts.update(B,{text:'Draft B'});unsubscribe();
  assert.equal(drafts.read(A).file,file);assert.equal(drafts.read(A).pending.clientId,'retry-original');
  assert.equal(drafts.read(B).text,'Draft B');assert.equal(drafts.read(B).pending,null);
  assert.equal(updatesA,1);assert.equal(updatesB,1);
  // A late send acknowledgment updates only A after the UI has switched to B.
  drafts.update(A,{text:'',file:null,pending:null,lastDraft:null,error:''});
  assert.equal(drafts.read(B).text,'Draft B');assert.equal(drafts.read(A).text,'');
});
test('ending an account session clears every draft and rejects late async writes',()=>{
  const old=createChatDraftController('admin:session1');old.update(A,{text:'Private',pending:{clientId:'private'}});old.dispose();
  assert.equal(old.isActive(),false);assert.equal(old.read(A).text,'');assert.equal(old.update(A,{text:'Late response'}),false);
  const next=createChatDraftController('admin:session2');assert.equal(next.read(A).text,'');assert.equal(next.read(A).pending,null);
});
