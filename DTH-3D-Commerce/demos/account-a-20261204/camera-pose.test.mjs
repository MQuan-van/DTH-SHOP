import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {captureCameraPose, validateCameraPose,restoreCameraPose} from './camera-pose.logic.mjs';

function fixture(){
  const camera = new THREE.PerspectiveCamera(34, 1.7, .01, 100); camera.position.set(3.34,2.5,-4.2); camera.zoom=1.4;
  const controls={target:new THREE.Vector3(.1, .8, -.2),minDistance:2,maxDistance:15,minPolarAngle:.3,maxPolarAngle:1.5,rotateSpeed:.65,dampingFactor:.09,enableZoom:false,enablePan:false};
  camera.lookAt(controls.target); camera.updateMatrixWorld(true);
  return {camera,controls,binding:{key:'yamaha-nvx-v3|models/nvx/nvx-v3.glb|0,0,0',serial:4}};
}
test('camera snapshot preserves actual position, target, zoom, quaternion and manual mode without fitting',()=>{
  const {camera,controls,binding}=fixture(),pose=captureCameraPose(camera,controls,binding,true);
  assert.deepEqual(pose.position,[3.34,2.5,-4.2]);assert.deepEqual(pose.target,[.1,.8,-.2]);assert.deepEqual(pose.quaternion,camera.quaternion.toArray());assert.equal(pose.zoom,1.4);assert.equal(pose.inspect,true);
  assert.deepEqual(validateCameraPose(pose,{assetKey:binding.key,assetSerial:binding.serial}),pose);
  camera.position.x=99;controls.target.x=99;assert.equal(pose.position[0],3.34);assert.equal(pose.target[0],.1);
});
test('restore contract rejects another vehicle, replaced asset and invalid camera values',()=>{
  const {camera,controls,binding}=fixture(),pose=captureCameraPose(camera,controls,binding,false);
  assert.equal(validateCameraPose(pose,{assetKey:'yamaha-nvx-v2',assetSerial:4}),null);
  assert.equal(validateCameraPose(pose,{assetKey:binding.key,assetSerial:5}),null);
  for(const bad of [{version:2},{position:[NaN,1,2]},{target:[...pose.position]},{quaternion:[0,0,0,0]},{up:[0,2,0]},{zoom:0},{zoom:Infinity},{fov:180},{inspect:'true'},{controls:{...pose.controls,maxDistance:1}}]) assert.equal(validateCameraPose({...pose,...bad}),null);
});
test('snapshot identity and returned arrays are independent and contain no extra controls payload',()=>{
  const {camera,controls,binding}=fixture(),pose=captureCameraPose(camera,controls,binding,false),result=validateCameraPose({...pose,secret:'not copied',controls:{...pose.controls,extra:'not copied'}});
  result.position[0]=5;result.controls.minDistance=3;assert.equal(pose.position[0],3.34);assert.equal(pose.controls.minDistance,2);assert.equal('secret' in result,false);assert.equal('extra' in result.controls,false);
  assert.equal(captureCameraPose(null,controls,binding,false),null);
});
test('restore drains stale control velocity then assigns exact camera values; invalid snapshots mutate nothing',()=>{
  const {camera,controls,binding}=fixture(),pose=captureCameraPose(camera,controls,binding,true);
  let updates=0;controls.update=()=>{updates++;camera.position.x+=10;};
  camera.position.set(5,8,9);camera.zoom=.8;camera.fov=48;controls.target.set(1,1,1);
  const before=camera.position.toArray();assert.equal(restoreCameraPose(camera,controls,{...pose,assetSerial:5},binding),null);assert.deepEqual(camera.position.toArray(),before);assert.equal(updates,0);
  assert.deepEqual(restoreCameraPose(camera,controls,pose,binding),pose);assert.equal(updates,2);
  assert.deepEqual(camera.position.toArray(),pose.position);assert.deepEqual(camera.quaternion.toArray(),pose.quaternion);assert.deepEqual(camera.up.toArray(),pose.up);assert.deepEqual(controls.target.toArray(),pose.target);assert.equal(camera.zoom,pose.zoom);assert.equal(camera.fov,pose.fov);assert.equal(controls.enabled,false);assert.equal(controls.enableDamping,false);
});
