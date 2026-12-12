// Checks our Finik signer against the official webhook example from
// https://finik.kg/documentation/web-sdk/webhooks/ (beta key). Run: npx tsx server/finik.test.ts
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { canonicalString, finikPublicKey, signRequest, verifySignature, type SignableRequest } from './finik.js';

delete process.env.FINIK_PUBLIC_KEY; // test the built-in official keys

const officialWebhook: SignableRequest = {
  body: {
    fields: {
      amount: 1,
      webhook_url: 'https://huntpro.kg/finik-callback',
      paymentId: '141fc797-0366-480e-8ba7-2982632b2b2c',
      success_redirect_url:
        'https://api.acquiring.averspay.kg/v1/redirect?paymentId=141fc797-0366-480e-8ba7-2982632b2b2c&clientId=1295102413&status=succeeded',
      name: 'HuntPro',
      qrTransactionId: 'aaa76e79-f808-4ac5-b88e-76a9b4055832',
    },
    amount: 1,
    transactionDate: 1781697937466,
    clientId: '25c1aabe-fc4a-4968-85d9-90600466e9a5',
    id: '320259584_aaa76e79-f808-4ac5-b88e-76a9b4055832_DEBIT',
    status: 'succeeded',
    transactionId: '141fc797-0366-480e-8ba7-2982632b2b2c',
    data: {
      accountId: '8d4e1d11-e50c-4278-a5e2-4e55de196c6a',
      description: 'Order 2606',
      webhookUrl: 'https://huntpro.kg/finik-callback',
      name_en: 'HuntPro',
    },
  },
  httpMethod: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Host: 'huntpro.kg',
    'x-api-timestamp': '1781763261255',
  },
  path: '/finik-callback',
  queryStringParameters: null,
};

const officialSignature =
  'jS1a8HW4BTIea8iCmoW/EF7FXUA0JSsHe/kSRBfCYdxFwvyrMe0SOfU9pAKzOOO0bIsa9FW+WqAzqxExHjcscmG8k/vwgB+dCMcM04K91vTL6eZAVOE/Hcx2iALNZnG6UVnP/jnUt8MjK+xwBhamwFktxdUovf+cVFZ2io10RAT1pOEIHtZceXbQeg7XlhcPuTAKmOuF1B4gGoksRtGglGwwyvYaa9ml8OPMP3uoCaauYqT0aUKLTNsJdFfO0Q3Dvsy9uyWvuVa5t6adbIm+SHlbz9VGSZ2xrwgETUBVj86dfA3oiAgERLKhQTBSMTxRYlUKhPVHGfR3kjAhD3g4JQ==';

// The docs label this example as beta, but it is a real production webhook: it verifies
// with Finik's PROD key (its redirect URL is api.acquiring.averspay.kg) and not the beta one.
test('official Finik webhook example verifies with the prod key', () => {
  assert.equal(verifySignature(officialWebhook, officialSignature, finikPublicKey('prod')), true);
});

test('tampered amount fails verification', () => {
  const body = { ...(officialWebhook.body as Record<string, unknown>), amount: 1000 };
  assert.equal(verifySignature({ ...officialWebhook, body }, officialSignature, finikPublicKey('prod')), false);
});

test('tampered accountId (nested) fails verification', () => {
  const b = officialWebhook.body as Record<string, any>;
  const body = { ...b, data: { ...b.data, accountId: 'someone-else' } };
  assert.equal(verifySignature({ ...officialWebhook, body }, officialSignature, finikPublicKey('prod')), false);
});

test('other environment key fails verification', () => {
  assert.equal(verifySignature(officialWebhook, officialSignature, finikPublicKey('beta')), false);
});

test('canonical string: only host + x-api-* headers, top-level keys sorted', () => {
  const s = canonicalString({
    httpMethod: 'POST',
    path: '/v1/payment',
    headers: { Host: 'beta.api.acquiring.averspay.kg', 'x-api-timestamp': '1', 'x-api-key': 'K', 'Content-Type': 'x' },
    body: { b: 1, A: { z: 1, a: 2 }, a: 3 },
  });
  assert.equal(
    s,
    'post\n/v1/payment\nhost:beta.api.acquiring.averspay.kg&x-api-key:K&x-api-timestamp:1\n{"a":3,"A":{"z":1,"a":2},"b":1}'
  );
});

test('sign / verify round trip with our own key pair', () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const req: SignableRequest = {
    httpMethod: 'POST',
    path: '/v1/payment',
    headers: { Host: 'beta.api.acquiring.averspay.kg', 'x-api-key': 'k', 'x-api-timestamp': '1' },
    body: { Amount: 10, PaymentId: 'p' },
  };
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const pub = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  assert.equal(verifySignature(req, signRequest(req, pem), pub), true);
});
