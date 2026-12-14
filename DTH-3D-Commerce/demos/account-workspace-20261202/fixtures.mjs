// Isolated review data. No API calls, account reads or persistent browser writes.
export const VEHICLES = [
  { id: 'yamaha-nvx-v1', label: 'NVX V1', make: 'Yamaha', spec: {file: null, rotation: [0,0,0]} },
  { id: 'yamaha-nvx-v2', label: 'NVX V2', make: 'Yamaha', spec: {file: 'models/nvx/nvx-v2.glb', rotation: [0,0,0]} },
  { id: 'yamaha-nvx-v3', label: 'NVX V3', make: 'Yamaha', spec: {file: 'models/nvx/nvx-v3.glb', rotation: [0,0,0]} },
];
export const SECTIONS = [
  ['garage','Garage'], ['profile','Profile'], ['orders','Orders'],
  ['payments','Payments'], ['messages','Messages'],
];
const order = (index, product, total) => ({
  id: `de000000-0000-4000-8000-${String(index).padStart(12,'0')}`,
  userId: 'demo-rider', idempotencyKey: `isolated-demo-${index}`, requestHash: 'fixture-only',
  lines: [{productId: product === 'Ohlins TTX' ? 'fixture-ttx' : 'fixture-profender',
    vehicleId: 'yamaha-nvx-v2', name: product, vehicleLabel: 'NVX V2',
    quantity: 1, unitPrice: total, lineTotal: total}],
  subtotal: total, delivery: 0, total, currency: 'VND', paymentStatus: 'simulated',
  quotedAt: '2026-11-27T09:30:00.000Z', quoteFingerprint: 'fixture-only',
  checkout: {recipientName: 'Demo Rider', phone: '0900000000', email: 'rider@dth.example',
    addressLine: 'Demo address', city: 'Ho Chi Minh City', note: '',
    fulfillment: 'demo-delivery', paymentMethod: 'demo-cod', demoOnly: true},
  status: 'demo-confirmed', demoOnly: true,
  createdAt: `2026-11-${String(28-index).padStart(2,'0')}T09:30:00.000Z`,
  updatedAt: `2026-11-${String(28-index).padStart(2,'0')}T09:30:00.000Z`,
});
export const ORDERS = Array.from({length: 8}, (_,i) => order(i+1,
  i%2 ? 'Profender X-Series' : 'Ohlins TTX', i%2 ? 8500000 : 25000000));
export const BUILDS = [
  {id:'bd000000-0000-4000-8000-000000000001',name:'The daily ride',vehicleId:'yamaha-nvx-v2',
    updatedAt:'2026-11-28T09:30:00.000Z',items:[{productId:'fixture-ttx',name:'Ohlins TTX',quantity:1}],total:25000000},
  {id:'bd000000-0000-4000-8000-000000000002',name:'Weekend edition',vehicleId:'yamaha-nvx-v3',
    updatedAt:'2026-11-27T09:30:00.000Z',items:[],total:0},
];
export const MESSAGES = [
  {id:'fixture-message-1',clientId:'fixture-history-1',seq:1,senderRole:'customer',
    body:'Can I keep a separate setup for each NVX version?',createdAt:'2026-11-28T09:30:00.000Z',status:'sent',demoOnly:true},
  {id:'fixture-message-2',clientId:'fixture-history-2',seq:2,senderRole:'admin',
    body:'Saved builds keep each configuration separate. You can open them from your garage.',
    createdAt:'2026-11-28T09:34:00.000Z',status:'sent',demoOnly:true},
];
