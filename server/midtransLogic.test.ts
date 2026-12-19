import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBasicAuthHeader,
  computeMidtransSignature,
  generateOrderId,
  getMidtransEndpoints,
  isAmountMatching,
  isValidOrderId,
  mapMidtransStatus,
  sanitizeCustomerName,
  verifyMidtransSignature,
} from './midtransLogic.ts';

test('getMidtransEndpoints returns sandbox and production URLs accurately', () => {
  const sandbox = getMidtransEndpoints(false);
  assert.equal(sandbox.snapApiUrl, 'https://app.sandbox.midtrans.com/snap/v1/transactions');
  assert.equal(sandbox.snapJsUrl, 'https://app.sandbox.midtrans.com/snap/snap.js');
  assert.equal(sandbox.statusApiBase, 'https://api.sandbox.midtrans.com/v2');

  const prod = getMidtransEndpoints(true);
  assert.equal(prod.snapApiUrl, 'https://app.midtrans.com/snap/v1/transactions');
  assert.equal(prod.snapJsUrl, 'https://app.midtrans.com/snap/snap.js');
  assert.equal(prod.statusApiBase, 'https://api.midtrans.com/v2');
});

test('verifyMidtransSignature validates SHA-512 signatures strictly', () => {
  const orderId = 'wp-cf-abc12345-ltz9-1a2b3c4d';
  const statusCode = '200';
  const grossAmount = '29000.00';
  const serverKey = 'SB-Mid-server-TESTKEY';

  const validSig = computeMidtransSignature(orderId, statusCode, grossAmount, serverKey);
  assert.equal(verifyMidtransSignature(orderId, statusCode, grossAmount, validSig, serverKey), true);
  assert.equal(
    verifyMidtransSignature(orderId, statusCode, grossAmount, validSig.toUpperCase(), serverKey),
    true
  );

  // Tampered amount or key fails
  assert.equal(verifyMidtransSignature(orderId, statusCode, '1000.00', validSig, serverKey), false);
  assert.equal(verifyMidtransSignature(orderId, statusCode, grossAmount, validSig, 'OTHER'), false);
  assert.equal(verifyMidtransSignature(orderId, statusCode, grossAmount, 'not-hex', serverKey), false);
  assert.equal(verifyMidtransSignature('', statusCode, grossAmount, validSig, serverKey), false);
});

test('mapMidtransStatus covers settlement, capture, challenge, expire, refund, and failures', () => {
  assert.equal(mapMidtransStatus('settlement'), 'paid');
  assert.equal(mapMidtransStatus('capture', 'accept'), 'paid');
  assert.equal(mapMidtransStatus('capture', 'challenge'), 'pending');
  assert.equal(mapMidtransStatus('capture', 'deny'), 'failed');
  assert.equal(mapMidtransStatus('pending'), 'pending');
  assert.equal(mapMidtransStatus('expire'), 'expired');
  assert.equal(mapMidtransStatus('cancel'), 'failed');
  assert.equal(mapMidtransStatus('deny'), 'failed');
  assert.equal(mapMidtransStatus('refund'), 'refunded');
  assert.equal(mapMidtransStatus('partial_refund'), 'refunded');
});

test('order ID, amount matching, customer name, and auth header helpers work safely', () => {
  const oid = generateOrderId('user_998877665544');
  assert.equal(isValidOrderId(oid), true);
  assert.ok(oid.startsWith('wp-cf-'));
  assert.ok(oid.length <= 50);

  assert.equal(isValidOrderId('../evil'), false);
  assert.equal(isValidOrderId('abc'), false);
  assert.equal(isValidOrderId('ok-order-123'), true);

  assert.equal(isAmountMatching(29000, '29000.00'), true);
  assert.equal(isAmountMatching(29000, 29000), true);
  assert.equal(isAmountMatching(29000, '28999.00'), false);
  assert.equal(isAmountMatching(29000, 'NaN'), false);

  assert.equal(sanitizeCustomerName('   Budi   Santoso  '), 'Budi Santoso');
  assert.equal(sanitizeCustomerName(''), 'Pembaca');

  const auth = buildBasicAuthHeader('SB-Mid-server-123');
  assert.equal(auth, `Basic ${Buffer.from('SB-Mid-server-123:').toString('base64')}`);
});
