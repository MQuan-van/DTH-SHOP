import test from 'node:test';
import assert from 'node:assert/strict';
import { NVX_VEHICLES } from '../shared/nvx.mjs';
import { safeAccessReturn } from '../frontend/src/experience/access181/access.logic.mjs';
import { accountVehicleHref, consumeAccountVehicleHandoff, readAccountVehicleHandoff } from '../frontend/src/shop/discovery174/accountVehicleHandoff.mjs';

const id = 'yamaha-nvx-v2';
const savedId = 'eebd3891-ff6a-450c-8bb4-67ac7bdd2f49';
const params = query => new URLSearchParams(query);

test('Account anchors carry an exact vehicle for normal and modified/new-tab navigation', () => {
  assert.equal(accountVehicleHref('build', id), '/shop?mode=build&vehicle=yamaha-nvx-v2');
  assert.equal(accountVehicleHref('shop', id), '/shop?mode=shop&fit=match&vehicle=yamaha-nvx-v2');
  assert.equal(accountVehicleHref('build', 'street155-2022'), '/shop?mode=build');
});
test('receiver accepts only a single exact published catalog NVX and consumes only transient vehicle', () => {
  const query = params(`mode=build&vehicle=${id}&category=suspension&spotlight=shock`);
  assert.deepEqual(readAccountVehicleHandoff(query, NVX_VEHICLES), {status:'ready',vehicleId:id});
  const consumed = consumeAccountVehicleHandoff(query);
  assert.equal(consumed.has('vehicle'), false);assert.equal(query.get('vehicle'), id);
  assert.equal(consumed.get('category'), 'suspension');assert.equal(consumed.get('spotlight'), 'shock');
  assert.equal(readAccountVehicleHandoff(query, []).status, 'invalid');
  for (const value of [`mode=build&vehicle=${id}&vehicle=${id}`,`mode=build&mode=shop&vehicle=${id}`,
    `mode=build&vehicle=unknown`,`mode=explore&vehicle=${id}`]) assert.equal(readAccountVehicleHandoff(params(value), NVX_VEHICLES).status, 'invalid');
});
test('cloud saved-build review always wins over a separate vehicle hint', () => {
  const query = params(`mode=build&savedBuild=${savedId}&vehicle=${id}`);
  assert.equal(readAccountVehicleHandoff(query, NVX_VEHICLES).status, 'saved-build');
  assert.equal(consumeAccountVehicleHandoff(query).get('savedBuild'), savedId);
});
test('auth return preserves one safe Account vehicle intent but cannot widen route or identity validation', () => {
  const target = accountVehicleHref('shop',id);
  assert.equal(safeAccessReturn(target),target);
  assert.equal(safeAccessReturn(accountVehicleHref('build',id)),accountVehicleHref('build',id));
  assert.equal(safeAccessReturn(`/shop?mode=build&vehicle=${id}&vehicle=${id}`),'/shop?mode=build');
  assert.equal(safeAccessReturn('/shop?mode=build&vehicle=unknown'),'/shop?mode=build');
  assert.equal(safeAccessReturn(`/account?vehicle=${id}`),'/account');
  assert.equal(safeAccessReturn(`/shop?mode=build&savedBuild=${savedId}&vehicle=${id}`),`/shop?mode=build&savedBuild=${savedId}`);
});
