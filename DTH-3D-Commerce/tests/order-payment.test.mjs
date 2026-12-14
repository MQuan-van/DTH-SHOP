import test from 'node:test';
import assert from 'node:assert/strict';
import {orderPaymentSummary} from '../frontend/src/shop/account/orderPayment.mjs';
test('Account reflects the actual simulated payment snapshot without calling it paid',()=>{
  assert.deepEqual(orderPaymentSummary({status:'demo-confirmed',paymentStatus:'simulated',checkout:{paymentMethod:'demo-cod'}}),
    {status:'Simulated — no charge',method:'Pay on delivery — demo only'});
});
test('confirmed order without payment facts never invents a transaction state',()=>{
  assert.deepEqual(orderPaymentSummary({status:'demo-confirmed'}),{status:'Not provided',method:'Not provided'});
});
test('admin fulfilment updates never imply payment collection or erase the recorded simulated method',()=>{
  for (const status of ['demo-processing','demo-ready','demo-completed','demo-cancelled']) {
    assert.deepEqual(orderPaymentSummary({status,paymentStatus:'simulated',checkout:{paymentMethod:'demo-cod'}}),
      {status:'Simulated — no charge',method:'Pay on delivery — demo only'});
    assert.equal(orderPaymentSummary({status}).status,'Not provided');
  }
});
