import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { garageFrame, vehicleSource, vehicleBinding, projectedBounds } from './vehicleScene.logic.mjs';

test('exact vehicle sources do not substitute V3 for V1 or cross vehicle identity', () => {
  assert.equal(vehicleSource({id:'yamaha-nvx-v1',file:null}),null);
  assert.throws(()=>vehicleSource({id:'yamaha-nvx-v2',file:'models/nvx/nvx-v3.glb'}));
  assert.throws(()=>vehicleSource({file:'https://example.com/model.glb'}));
  assert.equal(vehicleSource({id:'yamaha-nvx-v3',file:'models/nvx/nvx-v3.glb',rotation:[0,0,0]}).url,'/models/nvx/nvx-v3.glb');
});

test('outer vehicle selection cannot borrow a different spec or let a nested ID override it', () => {
  assert.throws(() => vehicleBinding({ id: 'yamaha-nvx-v2', spec: { file: 'models/nvx/nvx-v3.glb', rotation: [0, 0, 0] } }), /identity/i);
  assert.throws(() => vehicleBinding({ id: 'yamaha-nvx-v2', spec: { id: 'yamaha-nvx-v3', file: 'models/nvx/nvx-v3.glb' } }), /identity/i);
  assert.throws(() => vehicleBinding({ spec: { file: 'models/nvx/nvx-v3.glb' } }), /recognized/i);
  assert.equal(vehicleBinding({ id: 'yamaha-nvx-v1', spec: { file: null } }), null);
  assert.equal(vehicleBinding({ id: 'yamaha-nvx-v3', spec: { file: 'models/nvx/nvx-v3.glb' } }).key.split('|')[0], 'yamaha-nvx-v3');
});

test('actual box corners fit on desktop, laptop, mobile and short viewer rectangles', () => {
  const bounds={min:[-2,0,-.78],max:[2,2.36,.78]};
  for(const [width,height] of [[1440,620],[1366,500],[390,400],[500,190]]){
    const pose=garageFrame(bounds,width/height),camera=new THREE.PerspectiveCamera(34,width/height,.01,100);
    camera.position.setFromSphericalCoords(pose.radius,pose.phi,pose.theta).add(new THREE.Vector3(...pose.target)); camera.lookAt(...pose.target); camera.updateMatrixWorld(true);
    const projected=projectedBounds(bounds,p=>new THREE.Vector3(...p).project(camera).toArray());
    assert.ok(projected.min.every(n=>n>=-1));assert.ok(projected.max.every(n=>n<=1));
  }
});
