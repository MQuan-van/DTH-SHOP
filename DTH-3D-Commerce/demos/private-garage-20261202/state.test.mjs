import test from 'node:test';
import assert from 'node:assert/strict';
import { initialDemoState } from './fixtures.mjs';
import { demoReducer } from './state.mjs';
test('preview changes neither shopping vehicle nor saved/default garage', () => {
  const state = initialDemoState();
  const next = demoReducer(state, { type: 'preview', id: 'yamaha-nvx-v1' });
  assert.equal(next.previewId, 'yamaha-nvx-v1');
  assert.equal(next.shoppingId, state.shoppingId); assert.deepEqual(next.garage, state.garage);
});
test('starting an unsaved preview build selects the exact vehicle without adding a Save prerequisite', () => {
  const state = demoReducer(initialDemoState('empty-garage'), { type: 'preview', id: 'yamaha-nvx-v1' });
  const next = demoReducer(state, { type: 'start' });
  assert.equal(next.shoppingId, 'yamaha-nvx-v1'); assert.deepEqual(next.garage.vehicleIds, []);
  assert.deepEqual(next.buildIntent, { vehicleId: 'yamaha-nvx-v1', savedBuildId: null });
});
test('saved build intent requires the exact record, never the first matching vehicle or label', () => {
  const state = initialDemoState(); const chosen = state.builds[1];
  const next = demoReducer(state, { type: 'open-build', id: chosen.id });
  assert.deepEqual(next.buildIntent, { vehicleId: chosen.vehicleId, savedBuildId: chosen.id });
  assert.equal(demoReducer(state, { type: 'open-build', id: 'missing' }), state);
});
test('shared garage rules preserve first-save, default clearing and shopping independence', () => {
  let state = initialDemoState('empty-garage'); const shopping = state.shoppingId;
  state = demoReducer(state, { type: 'garage', action: 'add', id: 'yamaha-nvx-v1' });
  state = demoReducer(state, { type: 'garage', action: 'add', id: 'yamaha-nvx-v3' });
  assert.equal(state.garage.defaultVehicleId, 'yamaha-nvx-v1');
  state = demoReducer(state, { type: 'garage', action: 'remove', id: 'yamaha-nvx-v1' });
  assert.equal(state.garage.defaultVehicleId, ''); assert.equal(state.shoppingId, shopping);
  assert.deepEqual(state.garage.vehicleIds, ['yamaha-nvx-v3']);
});
