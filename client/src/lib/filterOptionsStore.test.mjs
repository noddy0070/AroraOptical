import test from 'node:test';
import assert from 'node:assert/strict';
import { createFilterOptionsStore, FILTER_OPTIONS_KEY, FILTER_OPTIONS_TTL_MS } from './filterOptionsStore.js';

const options = (brand) => ({ category: [], price: [], gender: [], brand: [brand], shape: [], frameType: [], material: [], color: [], size: [] });

const memory = () => {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) };
};

const setup = ({ storage = memory(), replies = [options('A'), options('B')] } = {}) => {
  const ctx = { storage, calls: 0, time: 1000 };
  ctx.make = () => createFilterOptionsStore({
    storage,
    now: () => ctx.time,
    fetchOptions: async () => {
      const reply = replies[ctx.calls++];
      if (reply instanceof Error) throw reply;
      return reply;
    },
  });
  ctx.store = ctx.make();
  return ctx;
};

test('fetches once, stores it, and a reload reuses it', async () => {
  const ctx = setup();
  assert.equal(ctx.store.peek(), null);
  assert.deepEqual(await ctx.store.load(), options('A'));
  assert.deepEqual(JSON.parse(ctx.storage.getItem(FILTER_OPTIONS_KEY)), { version: 2, fetchedAt: 1000, data: options('A') });
  const reloaded = ctx.make();
  assert.deepEqual(reloaded.peek(), options('A'));
  await reloaded.load();
  assert.equal(ctx.calls, 1);
  assert.equal(reloaded.peek(), reloaded.peek(), 'same object, so React does not re-render');
});

test('concurrent loads share one request', async () => {
  const ctx = setup();
  await Promise.all([ctx.store.load(), ctx.store.load(), ctx.store.load()]);
  assert.equal(ctx.calls, 1);
});

test('refetches after one hour', async () => {
  const ctx = setup();
  assert.equal(FILTER_OPTIONS_TTL_MS, 60 * 60 * 1000);
  await ctx.store.load();
  ctx.time += FILTER_OPTIONS_TTL_MS - 1;
  await ctx.store.load();
  assert.equal(ctx.calls, 1);
  ctx.time += 1;
  assert.deepEqual(await ctx.store.load(), options('B'));
});

test('a failed or malformed refresh keeps the old copy', async () => {
  for (const bad of [new Error('offline'), { brand: 'nope' }, undefined]) {
    const ctx = setup({ replies: [options('A'), bad] });
    await ctx.store.load();
    const saved = ctx.storage.getItem(FILTER_OPTIONS_KEY);
    ctx.time += FILTER_OPTIONS_TTL_MS;
    assert.deepEqual(await ctx.store.load(), options('A'));
    assert.equal(ctx.storage.getItem(FILTER_OPTIONS_KEY), saved);
  }
});

test('with nothing saved, a failure is reported and the next load retries', async () => {
  const ctx = setup({ replies: [new Error('offline'), options('B')] });
  await assert.rejects(ctx.store.load(), /offline/);
  assert.deepEqual(await ctx.store.load(), options('B'));
});

test('corrupted or outdated entries are ignored', async () => {
  for (const raw of ['{oops', 'null', '{"version":1,"fetchedAt":1000,"data":{}}', '{"version":2,"fetchedAt":1000,"data":{"brand":[1]}}']) {
    const ctx = setup();
    ctx.storage.setItem(FILTER_OPTIONS_KEY, raw);
    assert.equal(ctx.store.peek(), null);
    assert.deepEqual(await ctx.store.load(), options('A'));
  }
});

test('works in memory when storage is blocked', async () => {
  const blocked = () => { throw new Error('denied'); };
  const ctx = setup({ storage: { getItem: blocked, setItem: blocked, removeItem: blocked } });
  await ctx.store.load();
  assert.deepEqual(await ctx.store.load(), options('A'));
  assert.equal(ctx.calls, 1);
  ctx.store.invalidate();
  assert.equal(ctx.store.peek(), null);
});

test('invalidate forces a new request', async () => {
  const ctx = setup();
  await ctx.store.load();
  ctx.store.invalidate();
  assert.equal(ctx.storage.getItem(FILTER_OPTIONS_KEY), null);
  assert.deepEqual(await ctx.store.load(), options('B'));
});

test('a reply that was requested before invalidate is not saved', async () => {
  const ctx = setup();
  const early = ctx.store.load();
  ctx.store.invalidate();
  await early;
  assert.equal(ctx.storage.getItem(FILTER_OPTIONS_KEY), null);
  assert.deepEqual(await ctx.store.load(), options('B'));
});
