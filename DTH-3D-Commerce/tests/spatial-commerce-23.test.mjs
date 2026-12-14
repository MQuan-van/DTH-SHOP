import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {SYSTEMS23,isSystem23,clamp23,smooth23,shortAngle23,mixPose23,boundsCorners23,fitBox23,orbitFitBox23,accountPose23,nav23,safeProductHref23,estimate23,publicModelPath23,assetKey23,emptyProfile23,validateProfile23,focusProfilePath23,profileDownloadName23,labelLayout23,readGLBReport23} from '../frontend/src/experience/commerce23/spatial23.logic.mjs';
const spec={id:'yamaha-nvx-v3',file:'models/nvx/nvx-v3.glb',rotation:[0,0,0]},sha='a'.repeat(64);
const clone=v=>structuredClone(v);
const profile=()=>{const p=emptyProfile23(spec,sha);p.anchors.suspension={point:[-.5,.8,.2],normal:[0,0,1],pose:{radius:2,phi:1.1,theta:.6,target:[-.5,.8,.2]}};return p;};
const root=new URL('../frontend/src/experience/commerce23/',import.meta.url),read=f=>fs.readFileSync(new URL(f,root),'utf8');
function projectCorner(point,pose,aspect,fov){const p=point.map((v,i)=>v-pose.target[i]);const {phi,theta}=pose;const dir=[Math.sin(phi)*Math.sin(theta),Math.cos(phi),Math.sin(phi)*Math.cos(theta)],right=[Math.cos(theta),0,-Math.sin(theta)],up=[-Math.cos(phi)*Math.sin(theta),Math.sin(phi),-Math.cos(phi)*Math.cos(theta)],dot=a=>p.reduce((n,v,i)=>n+v*a[i],0),depth=pose.radius-dot(dir);return [dot(right)/(depth*Math.tan(fov*Math.PI/360)*aspect),dot(up)/(depth*Math.tan(fov*Math.PI/360)),depth];}
test('system IDs match existing catalogue categories and remain immutable',()=>{assert.deepEqual(SYSTEMS23.map(v=>v.id).sort(),['brakes','exhausts','mirrors','rims','suspension','tires']);assert(Object.isFrozen(SYSTEMS23));assert(SYSTEMS23.every(Object.isFrozen));assert(!isSystem23('engine'));});
test('numeric clamps do not propagate NaN or coerce strings',()=>{assert.equal(clamp23(NaN,1,5),1);assert.equal(clamp23('3',1,5),1);assert.equal(clamp23(8,1,5),5);assert.equal(smooth23(0),0);assert.equal(smooth23(1),1);});
test('shortest-angle interpolation crosses ±pi without a full spin',()=>{const a=Math.PI-.05,b=-Math.PI+.05;assert(Math.abs(shortAngle23(a,b)-a)<.11);const p={radius:2,phi:1,target:[0,1,0],theta:a},q={...p,theta:b};assert(Math.abs(mixPose23(p,q,.5).theta-Math.PI)<1e-10);});
test('pose interpolation is bounded and does not mutate endpoints',()=>{const a={radius:2,phi:1,theta:.5,target:[0,1,0]},b={radius:3,phi:1.4,theta:.8,target:[.4,1.2,0]},s=JSON.stringify([a,b]);assert.deepEqual(mixPose23(a,b,-1),a);assert.deepEqual(mixPose23(a,b,2),b);assert.equal(JSON.stringify([a,b]),s);});
for(const [w,h]of [[320,620],[390,460],[768,570],[1024,650],[1440,720],[1920,800],[2560,1000]])test(`camera fits all real-box corners at ${w}×${h}`,()=>{for(const [min,max]of [[[-2,0,-.6],[2,2,.6]],[[-.4,0,-.3],[.4,4,.3]],[[-1.4,0,-1.4],[1.4,2.8,1.4]]])for(const theta of [-2.8,-.6,.86,2.4]){const p=fitBox23({min,max,aspect:w/h,theta});for(const c of boundsCorners23(min,max)){const [x,y,z]=projectCorner(c,p,w/h,35);assert(z>0);assert(Math.abs(x)<.9,`x ${x}`);assert(Math.abs(y)<.9,`y ${y}`);}}});
test('box fitting rejects invalid bounds, aspect, FOV and target',()=>{for(const value of [{aspect:0},{fov:100},{phi:0},{padding:.5},{target:[NaN,0,0]},{min:[2,0,0],max:[1,1,1]}])assert.throws(()=>fitBox23({min:[-2,0,-1],max:[2,2,1],aspect:1.5,...value}));});
test('account framing uses actual dimensions and different overview/garage angles',()=>{const o={dimensions:[4,2,.9],aspect:1.7};const a=accountPose23(o),b=accountPose23({...o,mode:'vehicle'});assert.notEqual(a.theta,b.theta);assert(a.radius<12);assert.throws(()=>accountPose23({radius:2,height:2,aspect:1}));});
test('the parked Account angle fits close to the vehicle while keeping the entire model in frame', () => {
  for (const [x, y, z] of [[4, 2.36, 1.53], [4, 2.33, 1.55]]) {
    const min = [-x / 2, 0, -z / 2], max = [x / 2, y, z / 2];
    for (const aspect of [.8, 1.16, 1.8, 2.5]) {
      for (const mode of ['overview', 'vehicle']) {
        const pose = accountPose23({ dimensions: [x, y, z], aspect, mode });
        for (const corner of boundsCorners23(min, max)) {
          const [u, v, depth] = projectCorner(corner, pose, aspect, 35);
          assert(depth > 0 && Math.abs(u) < .89 && Math.abs(v) < .89);
        }
        if (aspect >= 1.8) {
          const orbitPose = orbitFitBox23({ min, max, aspect, theta: pose.theta, phi: pose.phi, padding: 1.13 });
          assert(pose.radius < orbitPose.radius * .9);
        }
      }
    }
  }
});
test('route marker distinguishes Build from Shop with the same pathname',()=>{assert.equal(nav23('/shop','?mode=build'),'build');assert.equal(nav23('/shop','?category=wheels'),'shop');assert.equal(nav23('/products/x1r-red'),'shop');assert.equal(nav23('/account','?view=vehicle'),'account');assert.equal(nav23('/story'),'story');assert.equal(nav23('/'),'studio');assert.equal(nav23('/admin'),'');});
test('product links cannot navigate to an external or malformed route',()=>{assert.equal(safeProductHref23({slug:'x1r-gtr'}),'/products/x1r-gtr');for(const slug of ['//evil.test','../admin','https://x.test','X1R','x'.repeat(81)])assert.equal(safeProductHref23({slug}),null);});
test('catalogue estimate uses integer prices and does not invent missing values',()=>{assert.equal(estimate23([{price:3500000},{price:2000000}]),5500000);assert.equal(estimate23([]),0);for(const price of [undefined,'3500000',NaN,-1,1.2,1e9+1])assert.equal(estimate23([{price}]),null);});
test('model allowlist permits known local/published files only',()=>{assert.equal(publicModelPath23(spec.file),spec.file);const p='api/shop/ai-assets/models/v3.glb?rev=12345678-1234-1234-1234-123456789abc';assert.equal(publicModelPath23(p),p);for(const s of ['https://other.test/a.glb','../a.glb','models/nvx/../../a.glb','models/a.glb?x=1','/etc/passwd'])assert.equal(publicModelPath23(s),null);});
test('empty focus profiles carry no invented semantic points',()=>{const p=emptyProfile23(spec,sha);assert.deepEqual(p.anchors,{});assert.equal(p.coordinateSpace,'normalized-stage-4-v1');assert.throws(()=>emptyProfile23({...spec,id:'made-up'},sha));});
test('profile round-trip preserves verified data without sharing mutable arrays',()=>{const p=profile(),out=validateProfile23(p,spec,sha);assert.deepEqual(out,p);out.anchors.suspension.point[0]=99;assert.equal(p.anchors.suspension.point[0],-.5);});
for(const [label,edit]of [
 ['asset hash',p=>p.sha256='b'.repeat(64)],['vehicle version',p=>p.vehicleId='yamaha-nvx-v2'],['asset file',p=>p.assetFile='models/nvx/other.glb'],['orientation',p=>p.rotation=[0,Math.PI,0]],['coordinate space',p=>p.coordinateSpace='source-model'],['unknown part',p=>p.anchors.engine=p.anchors.suspension],['non-finite point',p=>p.anchors.suspension.point[0]=Infinity],['invalid normal',p=>p.anchors.suspension.normal=[0,0,0]],['unsafe camera',p=>p.anchors.suspension.pose.radius=.01],['unsafe target',p=>p.anchors.suspension.pose.target=[100,0,0]],
])test(`profile refuses mismatched ${label}`,()=>{const p=profile();edit(p);assert.throws(()=>validateProfile23(p,spec,sha));});
test('profile file names cannot escape the focus folder',()=>{assert.equal(focusProfilePath23(spec),'models/nvx/focus/yamaha-nvx-v3.json');assert.equal(profileDownloadName23('../../bad'),null);assert.notEqual(assetKey23(spec),assetKey23({...spec,rotation:[0,1,0]}));});
test('callout layout filters hidden and out-of-frame points and avoids vertical overlap',()=>{const points=Array.from({length:5},(_,i)=>({id:SYSTEMS23[i].id,x:40,y:150+i,visible:true}));const result=labelLayout23([...points,{id:'bad',x:-2,y:20,visible:true}],390,460);assert.equal(result.length,5);for(let i=1;i<result.length;i++)assert(result[i].labelY>result[i-1].labelY);assert(result.every(p=>p.labelX>=18&&p.labelY<=352));assert.deepEqual(labelLayout23(points,100,100),[]);});
function glb(json){const raw=new TextEncoder().encode(JSON.stringify(json)),len=Math.ceil(raw.length/4)*4,bytes=new Uint8Array(20+len),d=new DataView(bytes.buffer);d.setUint32(0,0x46546c67,true);d.setUint32(4,2,true);d.setUint32(8,bytes.length,true);d.setUint32(12,len,true);d.setUint32(16,0x4e4f534a,true);bytes.fill(32,20);bytes.set(raw,20);return bytes;}
test('GLB audit reads structure, not invented semantic names',()=>{const b=glb({asset:{version:'2.0'},nodes:[{mesh:0}],meshes:[{primitives:[{}]}],materials:[{}]});const r=readGLBReport23(b);assert.equal(r.nodes[0].name,'');assert.equal(r.meshes[0].primitives,1);assert.equal(r.bytes,b.length);});
test('GLB audit rejects LFS pointer, truncated length and wrong chunk',()=>{assert.throws(()=>readGLBReport23(new TextEncoder().encode('version https://git-lfs.github.com/spec/v1\noid sha256:...')));const b=glb({});assert.throws(()=>readGLBReport23(b.slice(0,-1)));const d=new DataView(b.buffer);d.setUint32(16,0,true);assert.throws(()=>readGLBReport23(b));});
// Static source checks below are deliberately NOT labelled browser / WebGL tests.
test('source contract: original material/geometry and byte guard are retained',()=>{const s=read('createVehicleStage23.mjs');assert.doesNotMatch(s,/\.roughness\s*=|\.metalness\s*=|material\.color\.set|computeVertexNormals|mergeGeometries/);assert.match(s,/NVX_STAGE\.maxModelBytes/);assert.match(s,/readBytes/);assert.match(s,/disposeModel/);});
test('source contract: camera is sole-controlled and viewport wheel remains native',()=>{const s=read('createVehicleStage23.mjs');assert.match(s,/controls\.enableZoom=false/);assert.match(s,/cameraTween/);assert.match(s,/controls\.enabled=interactive/);assert.match(s,/occlusionRemaining/);assert.doesNotMatch(s,/motion&&interactive\|\|profile/);});
test('source contract: authoring uses actual mesh raycast plus GLB digest',()=>{const s=read('createVehicleStage23.mjs');assert.match(s,/intersectObjects\(current\.meshes,false\)/);assert.match(s,/crypto\.subtle\.digest\('SHA-256'/);assert.match(s,/validateProfile23/);assert.match(s,/containsPoint/);assert.match(s,/hit\.face/);const css=read('commerce23.css');assert.match(css,/c23-vehicle-host\{inset:15px 0 110px/);assert.match(css,/c23-callout-lines\{height:calc\(100% - 125px\)!important/);});
test('source contract: Build retains existing shortlist callbacks, never writes a fake cart or DB',()=>{
  const source = read('BuildExperience23.jsx');
  assert.match(source, /useBuildFeedback232\(\{[^}]*\bonPin\b/);
  assert.match(source, /onAdd=\{feedback232\.add\}/);
  assert.match(source, /onRemove=\{onRemove\}/);
  assert.match(source, /pinned \? onRemove\(product\.id\) : onAdd\(product, event\.currentTarget\)/);
  assert.match(source, /Unsaved shortlist/);
  assert.match(source, /not fitted to the vehicle/);
  assert.doesNotMatch(source, /localStorage|fetch\(|updateAccountGarage|addToBag/);
});
test('source contract: active authoring is local export with stale import protection',()=>{
  assert.match(read('VehicleStage23.jsx'),/export \{ default \} from ['"]\.\.\/hotspots233\/VehicleStage233\.jsx['"]/);
  const s=read('../hotspots233/VehicleStage233.jsx');
  assert.match(s,/Export JSON/);
  assert.match(s,/metaRef\.current!==meta/);
  assert.doesNotMatch(s,/setProfile\(previous=>/);
  assert.match(s,/fetchRef\.current\?\.abort/);
  assert.match(s,/engine\?\.dispose/);
  assert.match(s,/validateProfile233\(value,meta\.spec,meta\.sha256/);
});
test('source contract: shared header preserves modified-click bag navigation',()=>{const s=read('DTHNavigation23.jsx');assert.match(s,/ctrlKey\|\|e\.metaKey\|\|e\.shiftKey\|\|e\.altKey/);assert.match(s,/openCart\(e\.currentTarget\)/);assert.match(s,/className="dth-header c23-header(?: [^"]+)?"/);assert.doesNotMatch(s,/className="dth-navigation"/);});
test('source contract: Account keeps one mounted vehicle engine and identity-guarded garage',()=>{const s=read('Account23.jsx'),v=read('AccountVehicleStage23.jsx');assert.match(s,/useGarage\(\)/);assert.match(s,/garageState\.mutate\(action,\s*id\)/);assert.doesNotMatch(s,/<AccountVehicleStage(?:22A|23)[^>]*key=/);assert.match(v,/selected\.current\s*===\s*key\)\s*return/);assert.match(v,/stage\?\.dispose/);});
test('source contract: new motion cleans up and honours reduced motion',()=>{const s=read('useMotion23.js');assert.match(s,/context\.revert\(\)/);assert.match(s,/prefers-reduced-motion/);assert.match(s,/removeEventListener/);for(const css of ['commerce23.css','surfaces23.css']){const t=read(css);assert.match(t,/max-width/);assert.match(t,/prefers-reduced-motion/);}});

test('automatic full view remains inside the frustum throughout a complete yaw turn',()=>{const min=[-2,0,-.45],max=[2,1.8,.45];for(const aspect of [.55,1,1.8,2.5]){const p=orbitFitBox23({min,max,aspect});for(let degree=0;degree<360;degree++){for(const c of boundsCorners23(min,max)){const [x,y,z]=projectCorner(c,{...p,theta:degree*Math.PI/180},aspect,35);assert(z>0);assert(Math.abs(x)<.91);assert(Math.abs(y)<.91);}}}});
