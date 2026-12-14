/** Disposable repository doubles beneath the unchanged production Express handlers.
 * No server.mjs, dotenv, Mongo connection, external provider, or live API is used.
 */
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {randomUUID,createHash} from 'node:crypto';
import mongoose from 'mongoose';
import {Product,Vehicle,User,Session,Order,SavedBuild} from '../../../backend/commerce/models.mjs';
import {Conversation,Message,supportModels} from '../../../backend/commerce/support/models.mjs';
import {Experience} from '../../../backend/commerce/experience/routes.mjs';
import {AIAssetService} from '../../../backend/commerce/ai-assets/aiAssets.service.mjs';
import {makeApp} from '../../../backend/commerce/app.mjs';

const copy=value=>structuredClone(value);
function field(row,key){return key.split('.').reduce((value,part)=>Array.isArray(value)?value.map(v=>v?.[part]):value?.[part],row);}
const equal=(left,right)=>left instanceof Date||right instanceof Date?Number(new Date(left))===Number(new Date(right)):String(left)===String(right);
function expression(value,row,variables={}){
  if(typeof value==='string'&&value.startsWith('$$'))return variables[value.slice(2)];
  if(typeof value==='string'&&value.startsWith('$'))return field(row,value.slice(1));
  if(Array.isArray(value))return value.map(v=>expression(v,row,variables));
  if(value===null||typeof value!=='object'||value instanceof Date)return value;
  const [operator,args]=Object.entries(value)[0]||[];
  const run=v=>expression(v,row,variables),values=()=>run(args);
  if(operator==='$eq'){const[a,b]=values();return equal(a,b);}
  if(operator==='$ne'){const[a,b]=values();return !equal(a,b);}
  if(operator==='$gt'){const[a,b]=values();return a>b;}
  if(operator==='$gte'){const[a,b]=values();return a>=b;}
  if(operator==='$and')return args.every(run);
  if(operator==='$or')return args.some(run);
  if(operator==='$ifNull'){const[a,b]=values();return a??b;}
  if(operator==='$arrayElemAt'){const[a,b]=values();return a?.[b];}
  if(operator==='$switch'){for(const b of args.branches)if(run(b.case))return run(b.then);return run(args.default);}
  if(operator==='$cond'){if(Array.isArray(args))return run(args[0])?run(args[1]):run(args[2]);return run(args.if)?run(args.then):run(args.else);}
  if(operator==='$literal')return args;
  throw new Error(`Unsupported fixture aggregation expression ${operator}`);
}
function matches(row,filter={}){
  return Object.entries(filter).every(([key,value])=>{
    if(key==='$or')return value.some(f=>matches(row,f));
    if(key==='$and')return value.every(f=>matches(row,f));
    if(key==='$expr')return !!expression(value,row);
    const actual=field(row,key);
    if(value&&typeof value==='object'&&!(value instanceof Date)&&!(value instanceof mongoose.Types.ObjectId)){
      return Object.entries(value).every(([operator,expected])=>{
        if(operator==='$options')return true;
        if(operator==='$in')return expected.some(v=>equal(actual,v));
        if(operator==='$exists')return (actual!==undefined)===expected;
        if(operator==='$gt')return actual>expected;
        if(operator==='$gte')return actual>=expected;
        if(operator==='$lt')return actual<expected;
        if(operator==='$lte')return actual<=expected;
        if(operator==='$ne')return !equal(actual,expected);
        if(operator==='$regex')return new RegExp(expected,value.$options||'').test(Array.isArray(actual)?actual.join(' '):String(actual??''));
        throw new Error(`Unsupported repository fixture operator ${operator}`);
      });
    }
    return Array.isArray(actual)?actual.some(v=>equal(v,value)):actual===undefined?value===undefined:equal(actual,value);
  });
}
function query(run,single=false){
  let ordering=null,offset=0,count=Infinity;
  const resolve=async()=>{
    let value=await run();
    if(Array.isArray(value)){
      value=[...value];
      if(ordering)value.sort((a,b)=>{for(const [key,direction] of Object.entries(ordering)){const av=field(a,key),bv=field(b,key);if(av<bv)return -direction;if(av>bv)return direction;}return 0;});
      value=value.slice(offset,offset+count);
    }
    return copy(single?(value[0]||null):value);
  };
  return {select(){return this;},sort(value){ordering=value;return this;},skip(value){offset=value;return this;},limit(value){count=value;return this;},read(){return this;},lean:resolve,then(a,b){return resolve().then(a,b);}};
}
function normalize(value){return JSON.parse(JSON.stringify(value));}

export async function startAccountHarness({origin='http://127.0.0.1:5173',inbox=false,adminMode=true}={}){
  assert.equal(mongoose.connection.readyState,0,'Fixture must not have a MongoDB connection');
  const snapshot=JSON.parse(await readFile(new URL('./catalog.json',import.meta.url),'utf8'));
  const rows=new Map(),restores=[],requests=[],assets=[];
  let app,server,closed=false;
  const patch=(target,key,value)=>{const original=target[key];target[key]=value;restores.push(()=>{target[key]=original;});};
  const envKeys=['NODE_ENV','SHOP_ORIGINS','MESHY_API_KEY'],prior=Object.fromEntries(envKeys.map(k=>[k,process.env[k]]));
  process.env.NODE_ENV='test';process.env.SHOP_ORIGINS=origin;process.env.MESHY_API_KEY='';
  const models=[Product,Vehicle,User,Session,Order,SavedBuild,...supportModels,Experience];
  function aggregate(records,pipeline,variables={}){
    let result=copy(records);
    for(const stage of pipeline){
      const [operator,value]=Object.entries(stage)[0];
      if(operator==='$match')result=result.filter(row=>Object.entries(value).every(([key,v])=>key==='$expr'?expression(v,row,variables):matches(row,{[key]:v})));
      else if(operator==='$lookup')result=result.map(row=>{
        const model=models.find(m=>m.collection.name===value.from);assert.ok(model,`Known fixture collection ${value.from}`);
        const source=rows.get(model.modelName),scope={...variables,...Object.fromEntries(Object.entries(value.let||{}).map(([k,v])=>[k,expression(v,row,variables)]))};
        const found=value.pipeline?aggregate(source,value.pipeline,scope):source.filter(other=>equal(field(row,value.localField),field(other,value.foreignField)));
        return {...row,[value.as]:copy(found)};
      });
      else if(operator==='$addFields'||operator==='$set')result=result.map(row=>({...row,...Object.fromEntries(Object.entries(value).map(([key,v])=>[key,expression(v,row,variables)]))}));
      else if(operator==='$sort')result.sort((a,b)=>{for(const[k,d]of Object.entries(value)){const av=field(a,k),bv=field(b,k);if(av<bv)return -d;if(av>bv)return d;}return 0;});
      else if(operator==='$skip')result=result.slice(value);
      else if(operator==='$limit')result=result.slice(0,value);
      else if(operator==='$project')result=result.map(row=>Object.values(value).some(v=>v===1)?Object.fromEntries(Object.entries(value).filter(([k,v])=>v===1&&row[k]!==undefined).map(([k])=>[k,row[k]])):Object.fromEntries(Object.entries(row).filter(([k])=>value[k]!==0)));
      else if(operator==='$count')result=result.length?[{[value]:result.length}]:[];
      else if(operator==='$group'){
        assert.equal(value._id,null,'Fixture supports single aggregate count group');
        result=result.length?[Object.fromEntries(Object.entries(value).map(([k,v])=>[k,k==='_id'?null:result.reduce((n,row)=>n+Number(expression(v.$sum,row,variables)),0)]))]:[];
      }else if(operator==='$facet')result=[Object.fromEntries(Object.entries(value).map(([k,v])=>[k,aggregate(result,v,variables)]))];
      else throw new Error(`Unsupported fixture aggregation stage ${operator}`);
    }
    return result;
  }
  function update(row,change){
    if(change.$set)Object.assign(row,copy(change.$set));
    for(const [key,value] of Object.entries(change.$inc||{}))row[key]=(row[key]||0)+value;
    for(const [key,value] of Object.entries(change.$max||{}))row[key]=Math.max(row[key]||0,value);
    for(const key of Object.keys(change.$unset||{}))delete row[key];
    row.updatedAt=new Date();return row;
  }
  for(const model of models){
    const records=[];rows.set(model.modelName,records);
    const find=filter=>records.filter(row=>matches(row,filter));
    patch(model,'init',async()=>model);patch(model,'createIndexes',async()=>{});
    patch(model,'find',filter=>query(()=>find(filter)));
    patch(model,'findOne',filter=>query(()=>find(filter),true));
    patch(model,'findById',id=>query(()=>find({_id:id}),true));
    patch(model,'exists',filter=>query(()=>find(filter)[0]?{_id:find(filter)[0]._id}:null));
    patch(model,'countDocuments',async filter=>find(filter).length);
    patch(model,'aggregate',pipeline=>query(()=>aggregate(records,pipeline)));
    patch(model,'create',async values=>{
      const document=new model(values);await document.validate();
      const row=normalize(document.toObject());row.createdAt=values.createdAt?new Date(values.createdAt):new Date();row.updatedAt=new Date();
      if(model===Message&&values.image?.data)row.image.data=Uint8Array.from(values.image.data);
      for(const key of ['expiresAt','pendingUntil','quotedAt'])if(values[key])row[key]=new Date(values[key]);
      const unique=model===User?[['email']]:model===Session?[['tokenHash']]:model===SavedBuild?[['id'],['userId','slot'],['userId','idempotencyKey']]:model===Conversation?[['id'],['customerId']]:model===Message?[['id'],['conversationId','seq'],['conversationId','senderId','clientId']]:model===Order?[['id'],['userId','idempotencyKey']]:[['id']];
      if(unique.some(keys=>keys.every(k=>row[k]!==undefined)&&records.some(other=>keys.every(k=>equal(other[k],row[k])))))throw Object.assign(new Error('Fixture duplicate key'),{code:11000});
      records.push(row);return copy(row);
    });
    patch(model,'findOneAndUpdate',(filter,change,options={})=>query(async()=>{
      let row=find(filter)[0];
      if(!row&&options.upsert){const values={...Object.fromEntries(Object.entries(filter).filter(([k,v])=>!k.startsWith('$')&&(typeof v!=='object'||v instanceof mongoose.Types.ObjectId))),...change.$setOnInsert};row=await model.create(values);row=records.find(r=>equal(r._id,row._id));}
      return row?update(row,change):null;
    }));
    patch(model,'updateOne',async(filter,change)=>{const row=find(filter)[0];if(row)update(row,change);return {matchedCount:Number(!!row),modifiedCount:Number(!!row)};});
    for(const method of ['deleteOne','deleteMany'])patch(model,method,async filter=>{const remove=find(filter).slice(0,method==='deleteOne'?1:Infinity);for(const row of remove)records.splice(records.indexOf(row),1);return {deletedCount:remove.length};});
  }
  // Disable the external asset worker and disk state; its real manifest route returns empty.
  patch(AIAssetService.prototype,'start',async function(){});
  patch(AIAssetService.prototype,'ready',async function(){});
  async function close(){
    if(closed)return;closed=true;
    try{app?.locals.supportHub?.close();await app?.locals.aiAssetService?.close();
      if(server?.listening){server.closeAllConnections();await new Promise(r=>server.close(r));}
    }finally{for(const restore of restores.reverse())restore();for(const key of envKeys){if(prior[key]===undefined)delete process.env[key];else process.env[key]=prior[key];}for(const records of rows.values())records.splice(0);assert.equal(mongoose.connection.readyState,0);}
  }
  try{
    for(const product of snapshot.products)await Product.create(product);
    for(const vehicle of snapshot.vehicles)await Vehicle.create(vehicle);
    app=await makeApp();server=app.listen(0,'127.0.0.1');await once(server,'listening');
    const api=`http://127.0.0.1:${server.address().port}/api/shop`;
    assert.ok(![5000,5173,5190,27017].includes(server.address().port));
    async function request(path,{method='GET',body,session}={}){
      assert.ok(!closed);assert.equal(mongoose.connection.readyState,0);
      const response=await fetch(api+path,{method,redirect:'error',signal:AbortSignal.timeout(10000),headers:{Origin:origin,'Content-Type':'application/json',...(session&&{Cookie:session.cookie,'X-CSRF-Token':session.csrf})},...(body!==undefined&&{body:JSON.stringify(body)})});
      const json=await response.json();requests.push({method,path,status:response.status});
      return {status:response.status,json,cookie:response.headers.getSetCookie()[0]?.split(';')[0]};
    }
    const password=`Account isolated ${randomUUID()}`;
    async function register(email){const r=await request('/auth/register',{method:'POST',body:{email,password}});assert.equal(r.status,201);return {email,id:r.json.user.id,cookie:r.cookie,csrf:r.json.csrf};}
    const owner=await register('account-a-owner@dth.test'),other=await register('account-a-other@dth.test');
    let admin=null,inboxFixtures=[];
    if(inbox||adminMode){
      const passwordHash=rows.get(User.modelName).find(u=>u.email===owner.email).passwordHash;
      await User.create({email:'qa-admin@dth.test',passwordHash,role:'admin',disabled:false});
      const auth=await request('/auth/login',{method:'POST',body:{email:'qa-admin@dth.test',password}});assert.equal(auth.status,200);
      admin={email:'qa-admin@dth.test',id:auth.json.user.id,cookie:auth.cookie,csrf:auth.json.csrf};
      for(let i=0;inbox&&i<44;i++){
        const email=`qa-rider-${String(i).padStart(2,'0')}@dth.test`,user=await User.create({email,passwordHash,role:'customer',disabled:false});
        const id=randomUUID(),state=i<36?'waiting':i<40?'active':'resolved',createdAt=new Date(Date.now()-i*100000);
        await Message.create({id:randomUUID(),conversationId:id,senderId:user._id,senderRole:'customer',clientId:randomUUID(),requestHash:'fixture-seed',seq:1,text:`Fixture question ${String(i).padStart(2,'0')}`,createdAt});
        if(state!=='waiting')await Message.create({id:randomUUID(),conversationId:id,senderId:admin.id,senderRole:'admin',clientId:randomUUID(),requestHash:'fixture-seed',seq:2,text:`Fixture admin answer ${i}`,createdAt});
        await Conversation.create({id,customerId:user._id,status:state==='resolved'?'resolved':'open',nextSeq:state==='waiting'?1:2,lastMessageSeq:state==='waiting'?1:2,lastMessageAt:createdAt,lastPreview:state==='waiting'?`Fixture question ${String(i).padStart(2,'0')}`:`Fixture admin answer ${i}`});
        inboxFixtures.push({id,email,customerId:String(user._id),state});
      }
    }
    async function garage(action,vehicleId){const read=await request('/account/garage',{session:owner});const r=await request('/account/garage',{method:'POST',session:owner,body:{action,vehicleId,revision:read.json.garage.revision}});assert.equal(r.status,200);return r.json;}
    await garage('add','yamaha-nvx-v3');await garage('add','yamaha-nvx-v2');
    const p=snapshot.products.find(p=>p.id==='ohlins');
    const saved=await request('/account/builds',{method:'POST',session:owner,body:{idempotencyKey:randomUUID(),name:'QA isolated NVX V2',configuration:{schemaVersion:1,vehicleId:'yamaha-nvx-v2',revision:0,selections:[{productId:p.id,category:p.category}]}}});assert.equal(saved.status,201);
    const orders=[];
    for(let i=0;i<0;i++){
      const order=await request('/orders',{method:'POST',session:owner,body:{idempotencyKey:randomUUID(),demoAcknowledged:true,expectedTotal:p.price,items:[{productId:p.id,vehicleId:'yamaha-nvx-v2',quantity:1}],checkout:{recipientName:'Isolated QA Rider',phone:'0900000000',email:owner.email,addressLine:'123 Fixture Street',city:'Fixture City',note:'Disposable acceptance fixture',fulfillment:'demo-delivery',paymentMethod:'demo-cod',demoOnly:true}}});assert.equal(order.status,201);orders.push(order.json.data);
    }
    for(const url of ['/models/nvx/nvx-v2.glb','/models/nvx/nvx-v3.glb']){const bytes=await readFile(new URL(`../../../frontend/public${url}`,import.meta.url));assets.push({url,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});}
    return {origin,api,password,owner,other,admin,inboxFixtures,snapshot,saved:saved.json.data,order:orders[0],orders,requests,assets,request,garage,close,
      disconnectStreams:()=>app.locals.supportHub.close(),
      records:()=>({users:copy(rows.get(User.modelName)),sessions:copy(rows.get(Session.modelName)),orders:copy(rows.get(Order.modelName)),builds:copy(rows.get(SavedBuild.modelName)),messages:copy(rows.get(Message.modelName)),conversations:copy(rows.get(Conversation.modelName))}),
      setProductActive:(id,active)=>{const product=rows.get(Product.modelName).find(p=>p.id===id);assert.ok(product);product.active=active;},
      setProductPrice:(id,price)=>{const product=rows.get(Product.modelName).find(p=>p.id===id);assert.ok(product);product.price=price;},
      revoke:ownerId=>{const records=rows.get(Session.modelName);for(let i=records.length-1;i>=0;i--)if(equal(records[i].userId,ownerId))records.splice(i,1);}};
  }catch(error){await close();throw error;}
}

