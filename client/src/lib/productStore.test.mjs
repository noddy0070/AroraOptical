// Run: node --test src/lib/productStore.test.mjs
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createProductStore, PRODUCT_CACHE_TTL_MS } from './productStore.js';

function setup() {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  let calls = 0;
  const fetchProduct = async (id) => {
    calls += 1;
    if (id === 'bad') throw new Error('boom');
    return { _id: id, n: calls };
  };
  const s = createProductStore({ fetchProduct, log: () => {} });
  return { s, calls: () => calls };
}

test('second request within TTL is a cache hit', async () => {
  const { s, calls } = setup();
  await s.getProduct('a');
  mock.timers.tick(PRODUCT_CACHE_TTL_MS - 1000);
  await s.getProduct('a');
  assert.equal(calls(), 1);
  s.clear(); mock.timers.reset();
});

test('request after TTL refetches and resets the timer', async () => {
  const { s, calls } = setup();
  await s.getProduct('a');
  mock.timers.tick(PRODUCT_CACHE_TTL_MS + 1);
  const p = await s.getProduct('a');
  assert.equal(calls(), 2);
  assert.equal(p.n, 2);
  mock.timers.tick(PRODUCT_CACHE_TTL_MS - 1000);
  assert.ok(s._has('a')); // new timer, not the old one
  s.clear(); mock.timers.reset();
});

test('entry is removed from the store after TTL', async () => {
  const { s } = setup();
  await s.getProduct('a');
  assert.ok(s._has('a'));
  mock.timers.tick(PRODUCT_CACHE_TTL_MS);
  assert.equal(s._has('a'), false);
  mock.timers.reset();
});

test('concurrent requests share one fetch', async () => {
  const { s, calls } = setup();
  await Promise.all([s.getProduct('a'), s.getProduct('a')]);
  assert.equal(calls(), 1);
  s.clear(); mock.timers.reset();
});

test('failed fetch stores nothing and rejects', async () => {
  const { s } = setup();
  await assert.rejects(s.getProduct('bad'), /boom/);
  assert.equal(s._size(), 0);
  mock.timers.reset();
});

test('getProducts fetches only missing ids; invalidate/clear work', async () => {
  const { s, calls } = setup();
  await s.getProduct('a');
  const out = await s.getProducts(['a', 'b']);
  assert.equal(calls(), 2);
  assert.deepEqual(out.map((p) => p._id), ['a', 'b']);
  s.invalidate('a');
  assert.equal(s._has('a'), false);
  s.clear();
  assert.equal(s._size(), 0);
  mock.timers.reset();
});
