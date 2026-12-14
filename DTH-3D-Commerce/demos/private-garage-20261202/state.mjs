import { applyGarageCommand, garageFields } from '../../shared/garage.mjs';
import { initialDemoState, vehicles } from './fixtures.mjs';

const allowed = vehicles.map(v => v.id);
export function demoReducer(state, action) {
  if (action.type === 'scenario') return initialDemoState(action.value);
  if (action.type === 'preview') return allowed.includes(action.id) ? { ...state, previewId: action.id, notice: '' } : state;
  if (action.type === 'view') return ['garage', 'builds', 'orders', 'profile'].includes(action.view) ? { ...state, view: action.view, notice: '' } : state;
  if (action.type === 'notice') return { ...state, notice: action.message };
  if (action.type === 'garage') {
    const garage = applyGarageCommand(garageFields(state.garage), { action: action.action, vehicleId: action.id, revision: state.garage.revision }, allowed);
    return { ...state, garage, notice: 'Demo garage updated. Your live account is unchanged.' };
  }
  if (action.type === 'use') return allowed.includes(action.id) ? { ...state, shoppingId: action.id, notice: 'Vehicle selected for this demo session.' } : state;
  if (action.type === 'start') {
    if (!allowed.includes(state.previewId)) return state;
    return { ...state, shoppingId: state.previewId, buildIntent: { vehicleId: state.previewId, savedBuildId: null }, notice: '' };
  }
  if (action.type === 'open-build') {
    const record = state.builds.find(build => build.id === action.id);
    return record ? { ...state, shoppingId: record.vehicleId, buildIntent: { vehicleId: record.vehicleId, savedBuildId: record.id }, notice: '' } : state;
  }
  return state;
}
