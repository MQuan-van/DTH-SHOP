import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { rememberStudioReturn25, resolveStudioReturn25, clearStudioReturn25 } from './studioReturn25.logic.mjs';

const scope = JSON.stringify(['member-a', 3, 'yamaha-nvx-v2']);
const record = { scope, entryKey: 'studio-origin', productId: 'profender', autoplay: false, href: '/products/profender-x-series' };
const resolve = extra => resolveStudioReturn25({ scope, entryKey: record.entryKey, navigationType: 'POP', productIds: ['ohlins', 'profender'], ...extra });
beforeEach(() => clearStudioReturn25());

test('POP restores the exact captured product and explicit paused intent for its history entry', () => {
  assert.equal(rememberStudioReturn25(record), true);
  assert.deepEqual(resolve(), { productId: 'profender', autoplay: false });
  assert.equal(resolve({ entryKey: 'unrelated-entry' }), null);
});

test('fresh login/default PUSH to Studio does not reuse an old return record', () => {
  rememberStudioReturn25(record);
  assert.equal(resolve({ navigationType: 'PUSH', entryKey: 'new-studio' }), null);
  assert.equal(resolve({ navigationType: 'REPLACE', entryKey: 'login-return' }), null);
});

test('the existing explicit Back to Studio state restores a remembered product visit only', () => {
  assert.equal(resolve({ navigationType: 'PUSH', fromStudio: true }), null);
  rememberStudioReturn25({ ...record, autoplay: true });
  assert.deepEqual(resolve({ navigationType: 'PUSH', entryKey: 'back-link', fromStudio: true }), { productId: 'profender', autoplay: true });
  assert.deepEqual(resolve(), { productId: 'profender', autoplay: true }, 'Back/Forward does not consume history proof.');
});

test('account, session epoch or shopping vehicle scope changes invalidate the old proof', () => {
  for (const nextScope of [JSON.stringify(['member-b', 3, 'yamaha-nvx-v2']), JSON.stringify(['member-a', 4, 'yamaha-nvx-v2']), JSON.stringify(['member-a', 3, 'yamaha-nvx-v3'])]) {
    rememberStudioReturn25(record);
    assert.equal(resolve({ scope: nextScope }), null);
    assert.equal(resolve(), null, 'Returning to the earlier scope does not resurrect its record.');
  }
});

test('explicit return still works when the animated Routes location override reports POP for a new entry', () => {
  rememberStudioReturn25(record);
  assert.deepEqual(resolve({ navigationType: 'POP', entryKey: 'new-back-link-entry', fromStudio: true }), { productId: record.productId, autoplay: record.autoplay });
  assert.equal(resolve({ navigationType: 'POP', entryKey: 'new-default-entry', fromStudio: false }), null);
});

test('removed catalog IDs and a mismatched source href cannot restore stale product context', () => {
  rememberStudioReturn25(record);
  assert.equal(resolve({ productIds: ['ohlins'] }), null);
  assert.equal(resolve(), null);
  rememberStudioReturn25(record);
  assert.equal(resolve({ fromProductHref: '/products/another-part' }), null);
});

test('only finite, real product-link records are accepted; memory remains bounded', () => {
  for (const invalid of [{ href: '#' }, { href: 'https://example.com/products/profender' }, { href: '/shop' }, { productId: '' }, { entryKey: '' }, { autoplay: 'false' }]) {
    assert.equal(rememberStudioReturn25({ ...record, ...invalid }), false);
  }
  rememberStudioReturn25(record);
  assert.equal(rememberStudioReturn25({ ...record, href: '#' }), false);
  assert.equal(resolve(), null, 'A rejected new visit cannot reuse stale entry proof.');
  for (let i = 0; i < 14; i++) rememberStudioReturn25({ ...record, entryKey: `entry-${i}` });
  assert.equal(resolve({ entryKey: 'entry-0' }), null);
  assert.deepEqual(resolve({ entryKey: 'entry-13' }), { productId: 'profender', autoplay: false });
});
