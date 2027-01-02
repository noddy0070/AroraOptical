import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { getMerchantAuthClient } from './googleMerchant.js';

// A throwaway key, so no test ever touches the real credentials or Google.
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const key = {
  type: 'service_account',
  client_email: 'env@example.iam.gserviceaccount.com',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
};

// The client is only cached on success, so the failure cases run first.
test('rejects invalid JSON in the variable without echoing it', () => {
  process.env.GOOGLE_SERVICE_ACCOUNT_KEY_JSON = '{"private_key": "do-not-print';
  assert.throws(getMerchantAuthClient, (error) => {
    assert.equal(error.code, 'CONFIG');
    assert.match(error.message, /not valid JSON/);
    assert.doesNotMatch(error.message, /do-not-print/);
    return true;
  });
});

test('reads the key from GOOGLE_SERVICE_ACCOUNT_KEY_JSON without a key file', () => {
  delete process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH;
  process.env.GOOGLE_SERVICE_ACCOUNT_KEY_JSON = JSON.stringify(key);
  assert.equal(getMerchantAuthClient().serviceAccountEmail, key.client_email);
});
