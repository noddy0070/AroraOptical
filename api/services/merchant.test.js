import test from 'node:test';
import assert from 'node:assert/strict';
import { getMerchantAuthClient } from '../config/googleMerchant.js';
import { mapProductToMerchant, getAvailability } from '../utils/merchantProductMapper.js';
import { merchantRequest } from './googleMerchantService.js';
import * as sync from './merchantSyncService.js';
import Product from '../models/product.model.js';
import MerchantSync from '../models/merchantSync.model.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// A throwaway key, so no test ever touches the real credentials or Google.
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const keyFile = path.join(os.tmpdir(), `merchant-test-key-${process.pid}.json`);
fs.writeFileSync(keyFile, JSON.stringify({
  type: 'service_account',
  client_email: 'test@example.iam.gserviceaccount.com',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
}));
test.after(() => fs.rmSync(keyFile, { force: true }));

Object.assign(process.env, {
  GOOGLE_MERCHANT_ACCOUNT_ID: '123',
  GOOGLE_SERVICE_ACCOUNT_KEY_PATH: keyFile,
  STORE_BASE_URL: 'https://shop.example.com/',
  PRODUCT_PATH_TEMPLATE: '/product/{slug}',
  MERCHANT_DATA_SOURCE_ID: '9',
});

const config = {
  storeBaseUrl: 'https://shop.example.com',
  productPathTemplate: '/product/{slug}',
  contentLanguage: 'en',
  feedLabel: 'IN',
  currency: 'INR',
  untrackedStockAvailability: 'IN_STOCK',
};

const id = '507f1f77bcf86cd799439011';
const product = {
  _id: id,
  modelName: 'Round metal',
  modelCode: '0RX3447V',
  modelTitle: '2502',
  brand: 'Ray Ban',
  category: 'Eyeglasses',
  gender: 'Man',
  isSellable: 'true',
  description: 'A round frame.',
  price: 9290,
  size: [],
  stock: [],
  images: ['https://img.example.com/1.png', 'https://img.example.com/2.png'],
  frameAttributes: [{ name: 'Frame Color', value: 'Gunmetal' }, { name: 'Exact Size', value: 'XXS, S' }],
};

const apiError = (status, message = 'x') =>
  Object.assign(new Error(message), { response: { status, data: { error: { message } } } });

// Replaces the HTTP call and the database with in-memory fakes.
const setup = (t, { doc = product, record = null, respond = () => ({ name: 'accounts/123/productInputs/x' }) } = {}) => {
  const calls = [];
  const writes = [];
  t.mock.method(getMerchantAuthClient().client, 'request', async (options) => {
    calls.push(options);
    return { data: await respond(options, calls.length) };
  });
  const lean = (value) => ({ lean: async () => value });
  t.mock.method(Product, 'findById', () => lean(doc));
  t.mock.method(MerchantSync, 'findOne', () => lean(record));
  t.mock.method(MerchantSync, 'findOneAndUpdate', (filter, update) => {
    writes.push(update.$set);
    return lean(update.$set);
  });
  return { calls, writes };
};

test('maps a product without inventing data', () => {
  const { productInput, errors } = mapProductToMerchant(product, config);
  const a = productInput.productAttributes;
  assert.deepEqual(errors, []);
  assert.equal(a.link, `https://shop.example.com/product/${id}`);
  assert.equal(a.price.amountMicros, '9290000000');
  assert.equal(a.gender, 'MALE');
  assert.equal(a.googleProductCategory, '524');
  assert.equal(a.additionalImageLinks.length, 1);
  assert.equal(a.size, undefined);
  assert.equal(a.gtins, undefined);
  assert.equal(a.identifierExists, undefined);
});

test('rejects incomplete products', () => {
  const { errors } = mapProductToMerchant({ ...product, description: '', images: ['http://x/1.png'], price: 0 }, config);
  assert.equal(errors.length, 3);
});

test('availability follows the storefront', () => {
  assert.equal(getAvailability({ size: [], stock: [] }, 'IN_STOCK'), 'IN_STOCK');
  assert.equal(getAvailability({ size: ['M'], stock: ['0'] }, 'IN_STOCK'), 'OUT_OF_STOCK');
  assert.equal(getAvailability({ size: ['M'], stock: [] }, 'IN_STOCK'), 'OUT_OF_STOCK');
  assert.equal(getAvailability({ size: ['S', 'M'], stock: [0, 3] }, 'IN_STOCK'), 'IN_STOCK');
});

test('creates, then skips an unchanged product, then updates a new price', async (t) => {
  const first = setup(t);
  assert.equal((await sync.syncProduct(id)).action, 'created');
  assert.equal(first.writes[0].status, 'Synced');
  assert.equal(first.calls[0].params.dataSource, 'accounts/123/dataSources/9');

  const record = { ...first.writes[0], lastSuccessAt: new Date() };
  t.mock.restoreAll();
  const second = setup(t, { record });
  assert.equal((await sync.syncProduct(id)).action, 'skipped');
  assert.equal(second.calls.length, 0);

  t.mock.restoreAll();
  const third = setup(t, { record, doc: { ...product, price: 8000 } });
  assert.equal((await sync.syncProduct(id)).action, 'updated');
  assert.equal(third.calls.length, 1);
});

test('deletes an unpublished product but keeps an out-of-stock one', async (t) => {
  const unpublished = setup(t, { record: { listed: true }, doc: { ...product, isSellable: 'false' } });
  assert.equal((await sync.syncProduct(id)).action, 'deleted');
  assert.equal(unpublished.calls[0].method, 'DELETE');

  t.mock.restoreAll();
  const soldOut = setup(t, { record: { listed: true }, doc: { ...product, size: ['M'], stock: [0] } });
  await sync.syncProduct(id);
  assert.equal(soldOut.calls[0].data.productAttributes.availability, 'OUT_OF_STOCK');
});

test('records an invalid product without calling Google', async (t) => {
  const { calls, writes } = setup(t, { doc: { ...product, images: [] } });
  await assert.rejects(sync.syncProduct(id), { code: 'INVALID_PRODUCT' });
  assert.equal(calls.length, 0);
  assert.equal(writes[0].status, 'Failed');
});

test('retries a transient error', async (t) => {
  const { calls } = setup(t, {
    respond: (options, attempt) => {
      if (attempt === 1) throw apiError(503);
      return { ok: true };
    },
  });
  await merchantRequest('GET', 'x');
  assert.equal(calls.length, 2);
});

test('does not retry permission or validation errors', async (t) => {
  for (const [status, code] of [[401, 'PERMISSION_DENIED'], [400, 'VALIDATION']]) {
    const { calls } = setup(t, { respond: () => { throw apiError(status); } });
    await assert.rejects(merchantRequest('GET', 'x'), { code });
    assert.equal(calls.length, 1);
    t.mock.restoreAll();
  }
});

const catalogue = (t, docs) => {
  t.mock.method(Product, 'find', (filter) => {
    const page = filter._id?.$gt ? [] : docs;
    return { sort: () => ({ limit: () => ({ lean: async () => page }) }) };
  });
  t.mock.method(MerchantSync, 'find', (filter) => ({ lean: async () => (filter.listed ? [] : []) }));
};

test('bulk sync carries on after one product fails', async (t) => {
  const docs = ['1', '2', '3'].map((n) => ({ ...product, _id: id.slice(0, -1) + n }));
  setup(t, { respond: (options, n) => { if (n === 2) throw apiError(400, 'bad'); return { name: 'p' }; } });
  catalogue(t, docs);
  const summary = await sync.syncMany({ limit: 3 });
  assert.equal(summary.succeeded, 2);
  assert.equal(summary.failed, 1);
  assert.equal(summary.aborted, null);
});

test('bulk sync stops on a permission error', async (t) => {
  const docs = ['1', '2', '3'].map((n) => ({ ...product, _id: id.slice(0, -1) + n }));
  const { calls } = setup(t, { respond: () => { throw apiError(401); } });
  catalogue(t, docs);
  const summary = await sync.syncMany({ limit: 3 });
  assert.ok(summary.aborted);
  assert.equal(calls.length, 1);
});

const ids = ['1', '2', '3'].map((n) => id.slice(0, -1) + n);

test('selected registration carries on after one product fails', async (t) => {
  const { writes } = setup(t, { respond: (options, n) => { if (n === 2) throw apiError(400, 'bad image'); return { name: 'p' }; } });
  const summary = await sync.syncProducts(ids);
  assert.equal(summary.succeeded, 2);
  assert.equal(summary.failed, 1);
  assert.equal(summary.aborted, null);
  assert.equal(summary.results[1].code, 'VALIDATION');
  assert.ok(writes.some((w) => w.status === 'Failed' && /bad image/.test(w.errorMessage)));
  assert.ok(writes.filter((w) => w.status === 'Synced').every((w) => w.registeredAt instanceof Date));
});

test('selected registration stops on a credentials error and reports the rest', async (t) => {
  const { calls } = setup(t, { respond: () => { throw apiError(403); } });
  const summary = await sync.syncProducts(ids);
  assert.ok(summary.aborted);
  assert.equal(calls.length, 1);
  assert.deepEqual(summary.results.map((r) => r.action), ['failed', 'not_attempted', 'not_attempted']);
});

test('selected registration ignores repeated ids', async (t) => {
  const { calls } = setup(t);
  const summary = await sync.syncProducts([id, id]);
  assert.equal(summary.processed, 1);
  assert.equal(calls.length, 1);
});

test('a product already being registered is refused', async (t) => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const { calls } = setup(t, { respond: () => gate.then(() => ({ name: 'p' })) });
  const first = sync.syncProduct(id);
  await new Promise((resolve) => setImmediate(resolve));
  await assert.rejects(sync.syncProduct(id), { code: 'IN_PROGRESS' });
  release();
  await first;
  assert.equal(calls.length, 1);
  await sync.syncProduct(id); // free again once the first finished
});

test('registration routes require sign-in and an admin role', async () => {
  const { default: router } = await import('../routes/googleMerchant.route.js');
  const names = (path, method) =>
    router.stack.find((l) => l.route?.path === path && l.route.methods[method]).route.stack.map((s) => s.name);
  for (const [path, method] of [['/products/sync', 'post'], ['/products/sync-selected', 'post'], ['/products', 'get']]) {
    const [first, second] = names(path, method);
    assert.equal(first, 'authMiddleware');
    assert.ok(second && second !== 'authMiddleware', 'a role check must follow sign-in');
  }
});

test('product list is filtered and counted in the database', async (t) => {
  let pipeline;
  t.mock.method(Product, 'aggregate', async (p) => {
    pipeline = p;
    return [{ items: [], total: [{ n: 3 }], counts: [{ _id: 'Failed', count: 3 }] }];
  });
  const out = await sync.listProductsWithState({ state: 'Failed', search: 'ray.ban(', page: 2, limit: 5 });
  assert.equal(out.total, 3);
  assert.deepEqual(out.counts, { 'Not Registered': 0, Registered: 0, Pending: 0, Failed: 3 });
  assert.equal(pipeline[0].$match.$or[0].modelName.test('Ray.Ban('), true);
  assert.equal(pipeline[0].$match.$or[0].modelName.test('RayXBan('), false); // special characters are escaped
  const items = pipeline.at(-1).$facet.items;
  assert.ok(items.some((s) => s.$skip === 5) && items.some((s) => s.$limit === 5));
});
