import test from 'node:test';
import assert from 'node:assert/strict';
import {shoppingVehicleForSession as pick} from '../frontend/src/shop/garage/shoppingVehicleSession.mjs';
const v1='yamaha-nvx-v1',v2='yamaha-nvx-v2',v3='yamaha-nvx-v3';
test('hard reload keeps same-account shopping choice over a different saved default',()=>{
  assert.equal(pick({currentId:v2,storedOwnerId:'A',nextOwnerId:'A',savedDefaultId:v3}),v2);
});
test('guest and legacy choices survive first sign-in without saving a garage default',()=>{
  assert.equal(pick({currentId:v2,nextOwnerId:'A',savedDefaultId:v3}),v2);
  assert.equal(pick({currentId:'',nextOwnerId:'A',savedDefaultId:v3}),v3);
});
test('known owner boundary selects new account default, never previous shopping preference',()=>{
  assert.equal(pick({currentId:v2,previousOwnerId:'A',nextOwnerId:'B',savedDefaultId:v1}),v1);
  assert.equal(pick({currentId:v2,storedOwnerId:'A',nextOwnerId:'B',savedDefaultId:v3}),v3);
  assert.equal(pick({currentId:v2,storedOwnerId:'A',nextOwnerId:'B'}),'');
});
test('logout/session expiry clears owned selection while guest reload keeps guest choice',()=>{
  assert.equal(pick({currentId:v2,previousOwnerId:'A'}),'');
  assert.equal(pick({currentId:v2,storedOwnerId:'A'}),'');
  assert.equal(pick({currentId:v2}),v2);
});
test('profile refresh does not replace shopping context, and malformed model IDs cannot be adopted',()=>{
  assert.equal(pick({currentId:v2,previousOwnerId:'A',nextOwnerId:'A',savedDefaultId:v3}),v2);
  assert.equal(pick({currentId:'invalid',nextOwnerId:'A',savedDefaultId:v3}),v3);
  assert.equal(pick({currentId:'invalid',nextOwnerId:'A',savedDefaultId:'foreign-model'}),'');
});
