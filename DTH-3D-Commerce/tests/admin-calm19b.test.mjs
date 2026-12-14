import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const file = path => readFile(new URL(`../frontend/src/shop/admin/ops18b/${path}`, import.meta.url),'utf8');
const supportFile = path => readFile(new URL(`../frontend/src/shop/support/${path}`, import.meta.url),'utf8');

test('Admin hero no longer mounts 3D Mechanism or imports a WebGL scene',async()=>{
  const body=await file('ProShared.jsx');
  assert.doesNotMatch(body,/import\s+Mechanism\s+from/);
  assert.doesNotMatch(body,/<Mechanism\b/);
  assert.match(body,/className=\{calm\.heroGraphic\}/);
  assert.match(body,/In control\./);
});

test('Inbox uses the shared workspace inside the existing shell navigation',async()=>{
  const [entry,layout,shell]=await Promise.all([file('InboxPro.jsx'),readFile(new URL('../frontend/src/shop/admin/AdminLayout.jsx',import.meta.url),'utf8'),readFile(new URL('../frontend/src/shop/admin/premium213/PremiumAdminShell213.jsx',import.meta.url),'utf8')]);
  assert.match(entry,/import AdminInboxWorkspace from '\.\.\/\.\.\/support\/AdminInboxWorkspace'/);
  assert.match(entry,/<AdminInboxWorkspace variant="admin"/);
  assert.match(layout,/<PremiumAdminShell213/);
  assert.match(layout,/store\.user\?\.role!=='admin'/);
  assert.match(shell,/to="\/admin" aria-label="DTH Admin overview"/);
  assert.match(shell,/to="\/shop" className="p213-view-site"/);
  assert.doesNotMatch(entry,/iframe|studioRequest|EventSource/);
});

test('Inbox retains live support, thread, identity, status update, and customer context',async()=>{
  const [body,hook]=await Promise.all([supportFile('AdminInboxWorkspace.jsx'),supportFile('useInbox.js')]);
  assert.match(body,/<ChatThread key=/);assert.match(body,/conversationId=\{query\.id\}/);
  assert.match(body,/draftController=\{inbox\.drafts\}/);assert.match(body,/onMeta=\{inbox\.receiveMeta\}/);
  assert.match(body,/composerTools=\{args => <ReplyTools/);
  assert.match(body,/<CustomerContext key=\{query\.id\}/);
  assert.match(body,/\/context`/);assert.match(body,/Recent demo orders/);
  assert.match(body,/onClick=\{inbox\.toggleResolved\}/);assert.match(hook,/method: 'PUT'/);
  assert.match(hook,/support\.revision/);assert.match(hook,/epoch === store\.getIdentityEpoch/);
  assert.match(body,/data-selected=\{!!query\.id\}/);
  assert.match(body,/Clear search and filters/);
});

test('The refinement styles are scoped, static for Hero, and accommodate mobile/reduced motion',async()=>{
  const body=await file('adminCalm19B.module.css');
  assert.match(body,/\.inboxRoot/);
  assert.match(body,/\.heroGraphic/);
  assert.match(body,/@media\(max-width:680px\)/);
  assert.match(body,/prefers-reduced-motion/);
  assert.doesNotMatch(body,/@keyframes/);
});
