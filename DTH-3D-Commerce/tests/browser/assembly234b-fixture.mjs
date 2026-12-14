/** Local Chrome acceptance using only synthetic GLBs and Vite preview catalog data. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
import {CALIBRATION_NORMALIZATION242,CALIBRATION_ORIENTATION242} from '../../shared/mount-calibration242.mjs';
import {MOUNT_SPACE234} from '../../shared/mounting234.mjs';

const require = createRequire(import.meta.url);
const {chromium} = require(process.env.DTH_PLAYWRIGHT_MODULE || 'playwright');
const frontend = fileURLToPath(new URL('../../frontend/', import.meta.url));
const fixturePath = '/__assembly-234b-fixture';
const vehiclePath = '/api/shop/ai-assets/models/v2.glb?rev=23040000-0000-4000-8000-000000000001';
const partPath = '/models/dth-assembly-fixture/shock-pair.glb';
const rotationXYZ = [0,.32,0];

function glb(translations, color) {
  const vertices = Buffer.alloc(36);
  [-.5,-.5,0, .5,-.5,0, 0,.5,0].forEach((value,index) => vertices.writeFloatLE(value,index*4));
  const nodes = translations.map((translation,mesh) => ({mesh,translation}));
  const json = JSON.stringify({
    asset:{version:'2.0'}, scene:0, scenes:[{nodes:nodes.map((_,index)=>index)}], nodes,
    meshes:nodes.map(()=>({primitives:[{attributes:{POSITION:0},material:0}]})),
    materials:[{doubleSided:true,pbrMetallicRoughness:{baseColorFactor:color}}],
    accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[-.5,-.5,0],max:[.5,.5,0]}],
    bufferViews:[{buffer:0,byteLength:vertices.length,target:34962}], buffers:[{byteLength:vertices.length}],
  });
  const raw = Buffer.from(json);
  const padded = Buffer.concat([raw,Buffer.alloc((4-raw.length%4)%4,0x20)]);
  const header = Buffer.alloc(20), binaryHeader = Buffer.alloc(8);
  [0x46546c67,2,28+padded.length+vertices.length,padded.length,0x4e4f534a].forEach((value,index)=>header.writeUInt32LE(value,index*4));
  binaryHeader.writeUInt32LE(vertices.length,0);
  binaryHeader.writeUInt32LE(0x004e4942,4);
  return Buffer.concat([header,padded,binaryHeader,vertices]);
}

const vehicleBytes = glb([[-.8,0,0],[.8,0,0]],[.3,.4,.6,1]);
const partBytes = glb([[-.28,0,0],[.28,0,0]],[1,.63,.08,1]);
const alteredPart = glb([[-.28,0,0],[.28,0,0]],[.08,.63,1,1]);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const vehicle = {id:'yamaha-nvx-v2',assetUrl:vehiclePath,sha256:sha256(vehicleBytes),rotationXYZ};
const product = {id:'fixture-shock-pair',assetUrl:partPath,sha256:sha256(partBytes),category:'suspension'};
const visualReview = {kind:'visual-only',note:'Synthetic fixture geometry only.'};
const profile = {
  schemaVersion:2,vehicleId:vehicle.id,productId:product.id,slotId:'suspension-rear',vehicle,product,
  coordinateFrame:MOUNT_SPACE234,units:'scene-units',
  display:{space:CALIBRATION_NORMALIZATION242,normalizationRevision:CALIBRATION_NORMALIZATION242,
    orientationRevision:CALIBRATION_ORIENTATION242,rotationXYZ},
  attachment:{position:[.8,0,0],quaternion:[0,0,0,1],scale:.55},
  partInstance:{id:'whole-asset-1',scope:'whole-asset',count:1,pivot:'part-source-origin-v1'},
  stock:{classification:'separable',nodeRefs:[{assetSha256:vehicle.sha256,nodeIndex:1}],review:visualReview},
  calibrationStatus:'reviewed',review:visualReview,notes:'Synthetic fixture only.',physicalCompatibility:'not-assessed',
};
const isolation = {
  schemaVersion:1,vehicle,slotId:profile.slotId,coordinateFrame:MOUNT_SPACE234,
  normalizationRevision:CALIBRATION_NORMALIZATION242,orientationRevision:CALIBRATION_ORIENTATION242,
  nodeIndices:[1],review:{reviewer:'Fixture test',evidence:'Second synthetic triangle only.',reviewedAt:'2026-01-01T00:00:00.000Z'},
};

process.env.VITE_STORE_MODE = 'preview';
const server = await createServer({root:frontend,configFile:`${frontend}/vite.config.mjs`,server:{port:0}});
let browser;
try {
  await server.listen();
  const base = server.resolvedUrls.local[0];
  browser = await chromium.launch({
    executablePath:process.env.DTH_CHROMIUM_EXECUTABLE || undefined,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],
  });
  const context = await browser.newContext({reducedMotion:'reduce',viewport:{width:1366,height:850},serviceWorkers:'block'});
  let vehicleRequests = 0, partRequests = 0, tampered = false;
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(base).origin) return route.abort();
    if (url.pathname === fixturePath) return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Synthetic assembly fixture</title><div id="fixture" style="width:760px;height:520px"></div>'});
    if (url.pathname+url.search === vehiclePath || /^\/models\/nvx\/nvx-v[23]\.glb$/.test(url.pathname)) {
      vehicleRequests++;
      return route.fulfill({contentType:'model/gltf-binary',body:vehicleBytes});
    }
    if (url.pathname === partPath) {
      partRequests++;
      return route.fulfill({contentType:'model/gltf-binary',body:tampered?alteredPart:partBytes});
    }
    if (url.pathname.startsWith('/api/')) return route.abort();
    return route.continue();
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(new URL(fixturePath,base).href);
  const spec = {id:vehicle.id,label:'Synthetic test vehicle',file:vehiclePath.slice(1),rotation:rotationXYZ};
  const request = {mode:'replace',profile,productBinding:product};
  await page.evaluate(async ({spec,isolation}) => {
    const {createHotspotStage233} = await import('/src/experience/hotspots233/createHotspotStage233.mjs');
    const host = document.querySelector('#fixture');
    window.openFixture = async (withReview) => {
      const stage = createHotspotStage233(host,withReview ? {
        getReviewedStockIsolation: binding => binding.sha256===isolation.vehicle.sha256 ? isolation : null,
      } : {});
      window.fixtureStage = stage;
      window.fixtureCanvas = host.querySelector('canvas');
      stage.setOptions({motion:false});
      await stage.select(spec);
    };
    await window.openFixture(false);
  },{spec,isolation});
  assert.equal(await page.evaluate(() => window.fixtureStage.assemblyState().phase),'stock');
  await assert.rejects(page.evaluate(request => window.fixtureStage.attachAssembly(request),request),/reviewed.*isolation/);
  assert.equal(partRequests,0);
  await page.evaluate(async () => {window.fixtureStage.dispose();await window.openFixture(true);});
  await page.waitForFunction(() => window.fixtureStage.metrics().drawCalls===2);
  const initialVehicleRequests = vehicleRequests;
  const attached = await page.evaluate(request => window.fixtureStage.attachAssembly(request),request);
  assert.equal(attached.status,'attached');
  await page.waitForFunction(() => window.fixtureStage.metrics().drawCalls===3);
  await page.evaluate(() => window.fixtureStage.removeAssembly());
  await page.waitForFunction(() => window.fixtureStage.metrics().drawCalls===2);
  assert.equal(await page.evaluate(() => document.querySelector('canvas')===window.fixtureCanvas && document.querySelectorAll('canvas').length===1),true);
  assert.equal(vehicleRequests,initialVehicleRequests);
  tampered = true;
  await assert.rejects(page.evaluate(request => window.fixtureStage.attachAssembly(request),request),/reviewed SHA-256/);
  assert.equal(await page.evaluate(() => window.fixtureStage.metrics().drawCalls),2);
  tampered = false;
  await page.evaluate(request => window.fixtureStage.attachAssembly(request),request);
  await page.evaluate(() => window.fixtureStage.select({id:'yamaha-nvx-v3',label:'Synthetic alternate vehicle',file:'models/nvx/nvx-v3.glb'}));
  await page.waitForFunction(() => window.fixtureStage.metrics().modelId==='yamaha-nvx-v3' && window.fixtureStage.metrics().drawCalls===2);
  assert.equal(await page.evaluate(() => window.fixtureStage.assemblyState().phase),'unavailable');
  assert.equal(await page.evaluate(() => document.querySelector('canvas')===window.fixtureCanvas),true);
  await page.evaluate(() => window.fixtureStage.dispose());
  assert.equal(await page.locator('canvas').count(),0);
  console.log('Renderer fixture passed: default gate, byte verification, one pair, stock restore, same canvas, no vehicle refetch, vehicle switch and cleanup.');

  await page.goto(new URL('/shop?mode=build',base).href);
  const build = page.locator('[data-commerce-build]');
  assert.match(await build.locator('.c23-disclosure').innerText(),/Vehicle part replacement is unavailable/);
  await build.locator('.c23-version-switch').getByRole('button',{name:'V2',exact:true}).click();
  await build.locator('.c23-vehicle-stage[data-ready="true"]').waitFor();
  const canvas = await build.locator('canvas[data-spatial-vehicle]').elementHandle();
  await build.getByRole('button',{name:'Rotate vehicle',exact:true}).click();
  await build.getByRole('button',{name:'Full vehicle',exact:true}).click();
  await build.getByRole('navigation',{name:'Vehicle systems'}).getByRole('button',{name:'Suspension',exact:true}).click();
  const part = build.locator('.c23-part-row').first();
  await part.getByRole('button',{name:'Add to build',exact:true}).click();
  await page.getByRole('dialog',{name:'Added to your build'}).getByRole('button',{name:'Continue building',exact:true}).click();
  await part.getByRole('button',{name:'Remove from build',exact:true}).click();
  assert.equal(await canvas.evaluate(node => node===document.querySelector('canvas[data-spatial-vehicle]')),true);
  assert.equal(partRequests,3);
  assert.deepEqual(errors,[]);
  console.log('Build route fixture passed: V2 selection, orbit/reset, category and shortlist keep one vehicle canvas and never request an assembly GLB.');
} finally {
  try {await browser?.close();} finally {await server.close();}
}
