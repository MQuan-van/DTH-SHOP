import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { mergeProfileUser, normalizeProfileCommand, normalizeProfileFields, profileFieldErrors, verifyProfileUser } from '../shared/profile.mjs';

const owner = { id: 'profile-owner', email: 'owner@dth.test', role: 'customer', displayName: '', phone: '', profileRevision: 0,
  savedVehicleId: 'yamaha-nvx-v2', garageVehicleIds: ['yamaha-nvx-v2'], garageRevision: 4 };
test('Personal details normalize Unicode names/phone presentation and remain optional', () => {
  assert.deepEqual(normalizeProfileFields({ displayName: '  Nguyễn   An  ', phone: '+84 (900) 123-456' }), { displayName: 'Nguyễn An', phone: '+84900123456' });
  assert.deepEqual(normalizeProfileCommand({ displayName: '', phone: '', revision: 0 }), { displayName: '', phone: '', revision: 0 });
  assert.deepEqual(Object.keys(profileFieldErrors({ displayName: 'invalid\nname', phone: '12' })).sort(), ['displayName', 'phone']);
});
test('Profile commands reject account identity, privileges, injected fields and unsafe revisions', () => {
  const valid = { displayName: 'Owner', phone: '0900000000', revision: 0 };
  for (const extra of [{ email: 'other@dth.test' }, { role: 'admin' }, { userId: 'someone-else' }, { passwordHash: 'injected' }, { savedVehicleId: 'yamaha-nvx-v3' }]) assert.throws(() => normalizeProfileCommand({ ...valid, ...extra }));
  for (const revision of [-1, '0', 0.5, Number.MAX_SAFE_INTEGER, undefined]) assert.throws(() => normalizeProfileCommand({ ...valid, revision }));
  for (const phone of ['+123', '001+12345678', '0900<script>', 123456789, '0'.repeat(41)]) assert.throws(() => normalizeProfileFields({ displayName: '', phone }));
  assert.throws(() => normalizeProfileFields({ displayName: 'x'.repeat(81), phone: '' }));
});
test('Profile ACKs merge only personal fields for the current identity epoch without reverting Garage', () => {
  const next = { ...owner, displayName: 'Saved rider', phone: '0900000000', profileRevision: 1, savedVehicleId: 'yamaha-nvx-v3', garageRevision: 99 };
  const merged = mergeProfileUser(owner, next, 8, 8);
  assert.equal(merged.displayName, 'Saved rider'); assert.equal(merged.profileRevision, 1);
  assert.equal(merged.savedVehicleId, owner.savedVehicleId); assert.equal(merged.garageRevision, 4);
  assert.equal(mergeProfileUser(owner, next, 7, 8), null);
  assert.equal(mergeProfileUser(owner, { ...next, id: 'foreign' }, 8, 8), null);
  assert.equal(mergeProfileUser(owner, { ...next, role: 'admin' }, 8, 8), null);
  assert.equal(mergeProfileUser(merged, owner, 8, 8), null);
  assert.throws(() => verifyProfileUser({ ...next, phone: '(0900) 000000' }, owner));
});

let sequence = 0;
async function apiModule() {
  const bundled = await build({ entryPoints: [fileURLToPath(new URL('../frontend/src/shop/api.js', import.meta.url))], bundle: true, write: false, platform: 'node', format: 'esm', logLevel: 'silent', define: { 'import.meta.env': JSON.stringify({ VITE_STORE_MODE: 'api' }) } });
  return import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text + `\n// isolated profile API ${++sequence}`).toString('base64')}`);
}
test('Profile API uses session CSRF, strict normalized payload and verified server acknowledgement', async () => {
  const api = await apiModule(), original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return new Response(JSON.stringify(url.endsWith('/auth/me') ? { user: owner, csrf: 'profile-csrf' } : { user: { ...owner, displayName: 'Rider', phone: '+84900000000', profileRevision: 1 } }), { status: 200 });
  };
  try {
    await api.currentUser();
    const saved = await api.saveAccountProfile(owner, { displayName: '  Rider  ', phone: '+84 900 000 000', revision: 0 });
    assert.equal(saved.displayName, 'Rider'); assert.equal(calls[1].options.method, 'PUT');
    assert.equal(calls[1].url, '/api/shop/account/profile'); assert.equal(calls[1].options.headers['X-CSRF-Token'], 'profile-csrf');
    assert.deepEqual(JSON.parse(calls[1].options.body), { displayName: 'Rider', phone: '+84900000000', revision: 0 });
    globalThis.fetch = async () => new Response(JSON.stringify({ user: { ...owner, id: 'foreign' } }), { status: 200 });
    await assert.rejects(api.loadAccountProfile(owner), error => error.status === 502);
    globalThis.fetch = async () => new Response(JSON.stringify({ message: 'Read-only test outage' }), { status: 503 });
    await assert.rejects(api.saveAccountProfile(owner, { displayName: 'Draft kept', phone: '', revision: 0 }), /Read-only test outage/);
  } finally { globalThis.fetch = original; }
});
test('A late Profile load/save cannot update or acknowledge the session after logout', async () => {
  for (const mode of ['load', 'save']) {
    const api = await apiModule(), original = globalThis.fetch; let finish;
    globalThis.fetch = async url => url.endsWith('/account/profile') ? new Promise(resolve => { finish = () => resolve(new Response(JSON.stringify({ user: owner }), { status: 200 })); }) : new Response('{}', { status: 200 });
    try {
      const pending = mode === 'load' ? api.loadAccountProfile(owner) : api.saveAccountProfile(owner, { displayName: '', phone: '', revision: 0 });
      await api.logout(); finish(); await assert.rejects(pending, error => error.status === 409);
    } finally { globalThis.fetch = original; }
  }
});
