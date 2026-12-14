import { NVX_MODELS } from '../../frontend/src/shop/discovery174/nvx3d/nvx3d.config.mjs';

export const vehicles = Object.entries(NVX_MODELS).map(([id, spec]) => ({ id, label: spec.label, make: 'Yamaha', spec }));
// Deliberate examples, unrelated to any real account or recovered AI Asset job.
export const exampleBuilds = [
  { id: 'a720c390-9b15-4b90-8a23-06abe8643c20', vehicleId: 'yamaha-nvx-v3', name: 'City setup', parts: ['Ohlins TTX'], updatedAt: '2026-11-30T09:00:00Z' },
  { id: '40c988be-3280-4b2a-bbb7-793fc1092cc1', vehicleId: 'yamaha-nvx-v2', name: 'Daily ride', parts: [], updatedAt: '2026-11-28T09:00:00Z' },
];
export const exampleOrders = [{ id: 'DESIGN-001', state: 'Demo order', product: 'Ohlins TTX', quantity: 1, vehicleId: 'yamaha-nvx-v3', payment: 'Simulated · no payment', createdAt: '2026-11-30T09:00:00Z' }];
export const scenarios = [ ['standard', 'Standard'], ['empty-garage', 'Empty garage'], ['empty-builds', 'No saved builds'], ['loading', 'Slow loading'], ['error', '3D load error'], ['admin', 'Admin account'] ];

export function initialDemoState(scenario = 'standard') {
  const empty = scenario === 'empty-garage';
  return { scenario, view: 'garage', previewId: empty ? '' : 'yamaha-nvx-v3', shoppingId: 'yamaha-nvx-v2',
    garage: { vehicleIds: empty ? [] : ['yamaha-nvx-v2', 'yamaha-nvx-v3'], defaultVehicleId: empty ? '' : 'yamaha-nvx-v3', revision: 0 },
    builds: scenario === 'empty-builds' || empty ? [] : exampleBuilds.map(b => ({ ...b })), orders: empty ? [] : exampleOrders.map(o => ({ ...o })),
    user: { id: 'isolated-design-account', email: 'rider@dth.example', role: scenario === 'admin' ? 'admin' : 'customer' }, notice: '', buildIntent: null };
}
