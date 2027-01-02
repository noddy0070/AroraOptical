import test from 'node:test';
import assert from 'node:assert/strict';
import { createListingCache, LISTING_TTL_MS } from './listingCache.js';

// Each fetch stays pending until the test settles it.
const setup = (options = {}) => {
  const ctx = { time: 1000, requests: [] };
  ctx.cache = createListingCache({
    now: () => ctx.time,
    fetchPage: (url, params, signal) => new Promise((resolve, reject) => {
      ctx.requests.push({ url, params, signal, resolve, reject });
      signal.addEventListener('abort', () => reject(new Error('aborted')));
    }),
    ...options,
  });
  return ctx;
};
const req = (page, extra = {}) => ({ url: '/get', params: { page, limit: 12, ...extra } });
const load = async (ctx, request, data) => {
  const promise = ctx.cache.load(request);
  ctx.requests.at(-1).resolve(data);
  return promise;
};

test('a cached page is reused until it expires', async () => {
  const ctx = setup();
  assert.equal(ctx.cache.peek(req(1)), undefined);
  await load(ctx, req(1), 'one');
  assert.equal(ctx.cache.peek(req(1)), 'one');
  assert.equal(await ctx.cache.load(req(1)), 'one');
  assert.equal(ctx.requests.length, 1);
  ctx.time += LISTING_TTL_MS;
  assert.equal(ctx.cache.peek(req(1)), undefined);
  await load(ctx, req(1), 'fresh');
  assert.equal(ctx.requests.length, 2);
});

test('any differing parameter is a different entry; key order is irrelevant', async () => {
  const ctx = setup();
  await load(ctx, req(1, { stock: 'in-stock' }), 'a');
  assert.equal(ctx.cache.peek(req(1)), undefined);
  assert.equal(ctx.cache.peek(req(2, { stock: 'in-stock' })), undefined);
  assert.equal(ctx.cache.peek({ url: '/search', params: { page: 1, limit: 12, stock: 'in-stock' } }), undefined);
  assert.equal(ctx.cache.peek({ url: '/get', params: { stock: 'in-stock', limit: 12, page: 1 } }), 'a');
});

test('simultaneous loads of one page share a request', async () => {
  const ctx = setup();
  const both = [ctx.cache.load(req(2)), ctx.cache.load(req(2))];
  assert.equal(ctx.requests.length, 1);
  ctx.requests[0].resolve('two');
  assert.deepEqual(await Promise.all(both), ['two', 'two']);
});

test('changing filters cancels the old listing requests but not other pages of the new one', async () => {
  const ctx = setup();
  const old = ctx.cache.load(req(2));
  const current = ctx.cache.load(req(1, { filters: 'x' }));
  ctx.cache.retain(req(2, { filters: 'x' }));
  await assert.rejects(old, /aborted/);
  assert.equal(ctx.requests[1].signal.aborted, false);
  ctx.requests[1].resolve('kept');
  assert.equal(await current, 'kept');
  ctx.cache.load(req(2));
  assert.equal(ctx.requests.length, 3, 'a cancelled page can be asked for again');
});

test('a failed load is not cached', async () => {
  const ctx = setup();
  const failing = ctx.cache.load(req(1));
  ctx.requests[0].reject(new Error('offline'));
  await assert.rejects(failing, /offline/);
  await load(ctx, req(1), 'ok');
  assert.equal(ctx.requests.length, 2);
});

test('clear drops pages, including replies requested before it', async () => {
  const ctx = setup();
  await load(ctx, req(1), 'one');
  const early = ctx.cache.load(req(2));
  ctx.cache.clear();
  ctx.requests[1].resolve('stale');
  await early;
  assert.equal(ctx.cache.peek(req(1)), undefined);
  assert.equal(ctx.cache.peek(req(2)), undefined);
});

test('the oldest page is dropped once the cache is full', async () => {
  const ctx = setup({ max: 2 });
  await load(ctx, req(1), 1);
  await load(ctx, req(2), 2);
  await load(ctx, req(3), 3);
  assert.equal(ctx.cache.peek(req(1)), undefined);
  assert.equal(ctx.cache.peek(req(3)), 3);
});
