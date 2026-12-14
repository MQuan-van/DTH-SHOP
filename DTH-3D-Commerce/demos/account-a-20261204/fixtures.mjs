// Isolated, labelled review fixtures. These are not customer records or catalog claims.
export const VEHICLES = Object.freeze([
  {id:'yamaha-nvx-v1',label:'NVX V1',make:'Yamaha',spec:{file:null,rotation:[0,0,0]}},
  {id:'yamaha-nvx-v2',label:'NVX V2',make:'Yamaha',spec:{file:'models/nvx/nvx-v2.glb',rotation:[0,0,0]}},
  {id:'yamaha-nvx-v3',label:'NVX V3',make:'Yamaha',spec:{file:'models/nvx/nvx-v3.glb',rotation:[0,0,0]}},
]);
export const SECTIONS = [['garage','Garage'],['profile','Profile'],['orders','Orders'],['messages','Messages']];
const products = [
  ['fixture-ttx','Ohlins TTX',25000000,'Suspension'],
  ['fixture-profender','Profender X-Series',8500000,'Suspension'],
  ['fixture-tire','Road tire',1800000,'Tires'],
  ['fixture-wheel','Alloy wheel',4200000,'Rims'],
  ['fixture-brake','Brake disc',2300000,'Brakes'],
  ['fixture-mirror','Bar-end mirrors',1200000,'Mirrors'],
];
const freeze = value => {
  if (value && typeof value==='object' && !Object.isFrozen(value)) {
    Object.freeze(value); Object.values(value).forEach(freeze);
  }
  return value;
};
export const ORDERS = freeze(Array.from({length:24},(_,index)=>{
  const [productId,name,unitPrice,category]=products[index%products.length];
  const quantity=index%5===0?2:1;
  const vehicleId=index%3===0?'yamaha-nvx-v3':'yamaha-nvx-v2';
  const createdAt=new Date(Date.UTC(2026,11,3-index,9,30)).toISOString();
  return {
    id:`demo-order-${String(24-index).padStart(4,'0')}`,
    reference:`DTH-${String(24-index).padStart(4,'0')}`,
    demoOnly:true,userId:'demo-rider',createdAt,updatedAt:createdAt,
    lines:[{productId,name,category,vehicleId,vehicleLabel:vehicleId.endsWith('v3')?'NVX V3':'NVX V2',quantity,unitPrice,lineTotal:unitPrice*quantity}],
    subtotal:unitPrice*quantity,delivery:0,total:unitPrice*quantity,currency:'VND',
    status:'demo-confirmed',paymentStatus:'simulated',
    checkout:{recipientName:'Demo Rider',phone:'0900000000',email:'rider@dth.example',
      addressLine:'Demo address',city:'Ho Chi Minh City',fulfillment:'demo-delivery',paymentMethod:'demo-cod',demoOnly:true},
  };
}));
export const BUILDS = freeze([
  {id:'demo-build-daily',name:'Daily NVX',vehicleId:'yamaha-nvx-v2',updatedAt:'2026-12-02T09:30:00.000Z',items:[{productId:'fixture-ttx',name:'Ohlins TTX',quantity:1}],total:25000000,demoOnly:true},
  {id:'demo-build-weekend',name:'Weekend setup',vehicleId:'yamaha-nvx-v3',updatedAt:'2026-12-01T09:30:00.000Z',items:[],total:0,demoOnly:true},
]);
export const MESSAGES = freeze([
  {id:'demo-history-1',clientId:'demo-history-1',seq:1,senderRole:'customer',body:'Can I keep a separate setup for each NVX version?',createdAt:'2026-12-03T09:30:00.000Z',status:'sent',demoOnly:true},
  {id:'demo-history-2',clientId:'demo-history-2',seq:2,senderRole:'admin',body:'Yes. Your saved builds keep the vehicle and selected parts together.',createdAt:'2026-12-03T09:34:00.000Z',status:'sent',demoOnly:true},
]);
