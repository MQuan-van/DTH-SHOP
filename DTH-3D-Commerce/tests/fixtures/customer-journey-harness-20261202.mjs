/** Disposable real HTTP/Mongo fixture. Never imports server.mjs or reads .env. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomUUID,createHash} from 'node:crypto';
import {once} from 'node:events';
import {mkdtemp,mkdir,readFile,realpath,rm} from 'node:fs/promises';
import {createServer as netServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join,dirname,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {createServer as createVite} from 'vite';
import viteConfig from '../../frontend/vite.config.mjs';

const host='127.0.0.1',prefix='dth-complete-journey-20261202-';
const snapshot=JSON.parse(await readFile(new URL('./customer-journey-catalog-20261202.json',import.meta.url),'utf8'));
async function port(){const s=netServer();s.listen(0,host);await once(s,'listening');const p=s.address().port;await new Promise(r=>s.close(r));assert.ok(![5000,5173,27017].includes(p));return p;}
export async function startJourneyHarness(){
  const tempParent=await realpath(tmpdir()),temporary=await mkdtemp(join(tempParent,prefix));
  const dbName=`dth_complete_journey_${randomUUID().replaceAll('-','')}`,password=`Journey isolated ${randomUUID()}`;
  let child,stopped,mongoAdmin,mongoose,app,http,vite,closed=false,verified=false;
  const assetHashes=[];
  async function hashes(){for(const h of snapshot.hashes){const bytes=await readFile(new URL(`../../frontend/public${h.url}`,import.meta.url));const sha256=createHash('sha256').update(bytes).digest('hex');assert.equal(sha256,h.sha256,'Original GLB unchanged');assert.equal(bytes.length,h.bytes);assetHashes.push({...h});}}
  async function close(){
    if(closed)return;closed=true;
    try{await vite?.close();app?.locals.supportHub?.close();await app?.locals.aiAssetService?.close();
      if(http?.listening){http.closeAllConnections();await new Promise(resolve=>http.close(resolve));}
      await mongoose?.disconnect();
    }finally{
      try{if(verified&&child?.exitCode===null)await mongoAdmin.db('admin').command({shutdown:1,timeoutSecs:0}).catch(()=>{});}
      finally{await mongoAdmin?.close();if(child?.pid&&child.exitCode===null&&child.signalCode===null)child.kill();if(stopped)await stopped;
        const checked=await realpath(temporary);assert.equal(dirname(checked),tempParent);assert.ok(basename(checked).startsWith(prefix));await rm(checked,{recursive:true,force:true,maxRetries:4});}
    }
  }
  try{
    await hashes();const frontendPort=await port(),mongoPort=await port(),origin=`http://${host}:${frontendPort}`;
    process.env.NODE_ENV='test';process.env.SHOP_ORIGINS=origin;
    process.env.AI_ASSET_INBOX=join(temporary,'inbox');process.env.AI_ASSET_OUTPUT=join(temporary,'generated');
    process.env.MESHY_API_KEY='';delete process.env.MESHY_API_BASE;
    const dbPath=join(temporary,'mongo');await mkdir(dbPath);
    const executable=process.env.DTH_MONGOD_TEST_EXECUTABLE||'C:/Program Files/MongoDB/Server/8.2/bin/mongod.exe';
    assert.match(executable,/[\\/]mongod\.exe$/i);
    child=spawn(executable,['--bind_ip',host,'--port',String(mongoPort),'--dbpath',dbPath,'--logpath',join(temporary,'mongod.log'),'--quiet'],{stdio:'ignore',windowsHide:true});
    let startupError;child.on('error',e=>{startupError=e;});stopped=new Promise(resolve=>child.once('close',resolve));
    mongoose=(await import('mongoose')).default;
    const uri=`mongodb://${host}:${mongoPort}`;
    const deadline=Date.now()+20000;let options;
    while(Date.now()<deadline&&!startupError&&child.exitCode===null){
      const probe=new mongoose.mongo.MongoClient(uri,{directConnection:true,serverSelectionTimeoutMS:600,socketTimeoutMS:4000});
      try{options=await probe.db('admin').command({getCmdLineOpts:1});mongoAdmin=probe;break;}catch{await probe.close();await delay(100);}
    }
    assert.ok(options&&child.pid&&!startupError,'Private Mongo must start');
    assert.equal(options.parsed.net.bindIp,host);assert.equal(options.parsed.net.port,mongoPort);
    assert.equal(await realpath(options.parsed.storage.dbPath),await realpath(dbPath));
    assert.equal(Number((await mongoAdmin.db('admin').command({serverStatus:1})).pid),child.pid);verified=true;
    await mongoose.connect(uri,{dbName,directConnection:true,serverSelectionTimeoutMS:5000});
    assert.equal(mongoose.connection.name,dbName);assert.equal(mongoose.connection.host,host);
    const {Product,Vehicle,User,Session,Order,SavedBuild}=await import('../../backend/commerce/models.mjs');
    await Promise.all([Product.init(),Vehicle.init(),User.init(),Session.init(),Order.init(),SavedBuild.init()]);
    await Vehicle.insertMany(snapshot.vehicles);await Product.insertMany(snapshot.products);
    const {makeApp}=await import('../../backend/commerce/app.mjs');app=await makeApp();await app.locals.aiAssetService.ready();
    http=app.listen(0,host);await once(http,'listening');const api=`http://${host}:${http.address().port}/api/shop`;
    async function request(path,{method='GET',body,session}={}){
      const response=await fetch(api+path,{method,redirect:'error',signal:AbortSignal.timeout(15000),headers:{Origin:origin,'Content-Type':'application/json',...(session&&{Cookie:session.cookie,'X-CSRF-Token':session.csrf})},...(body!==undefined&&{body:JSON.stringify(body)})});
      return {status:response.status,json:await response.json(),cookie:response.headers.getSetCookie()[0]?.split(';')[0]};
    }
    async function register(email){const r=await request('/auth/register',{method:'POST',body:{email,password}});assert.equal(r.status,201);return {email,id:r.json.user.id,cookie:r.cookie,csrf:r.json.csrf};}
    const owner=await register('journey-complete-owner@dth.test'),other=await register('journey-complete-other@dth.test');
    vite=await createVite({...viteConfig,root:fileURLToPath(new URL('../../frontend/',import.meta.url)),configFile:false,envFile:false,cacheDir:join(temporary,'vite-cache'),
      define:{'import.meta.env.VITE_STORE_MODE':'"api"','import.meta.env.VITE_SHOP_API_URL':'"/api/shop"'},
      server:{...viteConfig.server,host,port:frontendPort,strictPort:true,hmr:false,proxy:{'/api':{target:new URL(api).origin}}}});
    await vite.listen();
    function guard(){assert.equal(mongoose.connection.name,dbName);assert.equal(mongoose.connection.host,host);assert.ok(verified);}
    return {origin,api,owner,other,password,request,snapshot,assetHashes,mongoPid:child.pid,mongoPort,
      async updateProduct(id,changes){guard();assert.ok(snapshot.products.some(p=>p.id===id));assert.ok(Object.keys(changes).every(k=>['price','active'].includes(k)));assert.equal((await Product.updateOne({id},{$set:changes})).matchedCount,1);},
      async records(userId){guard();assert.ok([owner.id,other.id].includes(userId));return {orders:await Order.find({userId}).lean(),builds:await SavedBuild.find({userId}).lean(),user:await User.findById(userId).select('savedVehicleId garageVehicleIds garageRevision').lean()};},
      async verifyAssets(){const old=assetHashes.length;await hashes();return assetHashes.slice(old);},
      close};
  }catch(error){await close();throw error;}
}
