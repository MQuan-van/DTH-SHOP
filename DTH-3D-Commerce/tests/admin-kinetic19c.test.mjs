import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const adminFile = name => readFile(new URL(`../frontend/src/shop/admin/ops18b/${name}`, import.meta.url), 'utf8');
const supportFile = name => readFile(new URL(`../frontend/src/shop/support/${name}`, import.meta.url), 'utf8');

test('Admin topbar has no manual motion toggle and Overview has no refresh icon', async () => {
  const [shared, overview] = await Promise.all([adminFile('ProShared.jsx'), adminFile('OverviewPro.jsx')]);
  assert.doesNotMatch(shared, /Pause interface motion|Enable interface motion|setMotion/);
  assert.doesNotMatch(overview, /Refresh dashboard/);
  assert.match(shared, /connectionLabel\(status\)/);
});

test('Focus mode and obsolete persisted controls are gone; motion follows accessibility preference', async () => {
  const [inbox, ui] = await Promise.all([adminFile('InboxPro.jsx'), adminFile('useOpsUI.js')]);
  assert.doesNotMatch(inbox, /Focus inbox|Exit focus|ui\.focus|setFocus|data-focus=/);
  assert.doesNotMatch(ui, /sessionStorage|UI_KEY|prefs\.focus|setMotion|setFocus/);
  assert.match(ui, /motion:!reduced/);
});

test('Inbox promotes the conversation workspace and retains account navigation', async () => {
  const [entry,inbox] = await Promise.all([adminFile('InboxPro.jsx'),supportFile('AdminInboxWorkspace.jsx')]);
  assert.match(entry,/<AdminInboxWorkspace variant="admin"/);
  assert.match(inbox,/to="\/account\?view=messages"/);
  assert.match(inbox,/aria-label="Back to conversations"/);
  assert.doesNotMatch(entry+inbox,/<Hero\b|<iframe\b|useInboxKinetics/);
});

test('Existing real support behavior is preserved', async () => {
  const [inbox,hook,thread,provider]=await Promise.all([supportFile('AdminInboxWorkspace.jsx'),supportFile('useInbox.js'),supportFile('ChatThread.jsx'),supportFile('SupportProvider.jsx')]);
  assert.equal((inbox.match(/<ChatThread\b/g)||[]).length,1,'One selected conversation renderer');
  assert.match(inbox,/active=\{threadActive\}/);assert.match(inbox,/ReplyTools/);assert.match(inbox,/<CustomerContext/);
  assert.match(hook,/support\.revision/);assert.match(hook,/method: 'PUT'/);
  assert.match(thread,/return support\.subscribe/);assert.match(thread,/clientId:draft\.clientId/);
  assert.match(thread,/if\(!active\)return/);assert.match(thread,/draftController\.isActive/);
  assert.match(provider,/listeners\.current\.delete\(fn\)/);
  assert.doesNotMatch(inbox+hook,/new EventSource|setInterval\(|wheelDelta|preventDefault\(\).*scroll/);
});

test('Retained legacy animation helper remains separate from chat transport', async () => {
  const hook=await adminFile('useInboxKinetics.js');
  assert.match(hook, /IntersectionObserver/);
  assert.match(hook, /MutationObserver/);
  assert.match(hook, /WeakSet/);
  assert.match(hook, /fresh\.slice\(-4\)/);
  assert.match(hook, /document\.hidden/);
  assert.doesNotMatch(hook, /fetch\(|studioRequest|sendMessage|addEventListener\(['"]wheel/);
});

test('Shared Inbox styles are scoped, responsive and respect reduced-motion', async () => {
  const css=await supportFile('admin-inbox.css');
  assert.match(css,/\.dth-inbox-workspace/);
  assert.match(css,/\.dth-inbox\[data-selected=true\] \.dth-inbox-queue\{display:none\}/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.match(css,/max-width:760px/);
  assert.doesNotMatch(css,/\.dth-admin\s*\{|\.account-a\s*\{|@import|url\(https?:/);
});
