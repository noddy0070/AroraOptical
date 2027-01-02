import test from 'node:test';
import assert from 'node:assert/strict';
import Product from '../models/product.model.js';
import { getProducts, searchProducts } from './product.controller.js';

const response = () => ({
  statusCode: 200,
  body: undefined,
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; },
});

// Records what each Product.find was asked to do
const setup = (t, { total = 30 } = {}) => {
  const calls = [];
  t.mock.method(Product, 'find', (query) => {
    const call = { query };
    calls.push(call);
    const chain = { then: (resolve) => resolve([{ _id: 'a' }]) };
    for (const step of ['sort', 'skip', 'limit', 'select', 'lean']) {
      chain[step] = (arg) => { call[step] = arg ?? true; return chain; };
    }
    return chain;
  });
  t.mock.method(Product, 'countDocuments', async () => total);
  return calls;
};

const run = async (handler, query) => {
  const res = response();
  await handler({ query }, res);
  return res;
};

test('a page request reads only that page, as lean cards', async (t) => {
  const calls = setup(t);
  const { body } = await run(getProducts, { page: '2', limit: '12' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].skip, 12);
  assert.equal(calls[0].limit, 12);
  assert.equal(calls[0].lean, true);
  assert.deepEqual(calls[0].select.images, { $slice: 1 });
  assert.equal(calls[0].select.description, undefined);
  assert.deepEqual(body.pagination, { page: 2, limit: 12, total: 30, totalPages: 3, hasNextPage: true, hasPrevPage: true });
});

test('the page size is capped and bad paging is rejected', async (t) => {
  const calls = setup(t);
  await run(getProducts, { page: '1', limit: '100000' });
  assert.equal(calls[0].limit, 100);
  assert.equal((await run(getProducts, { page: '0' })).statusCode, 400);
  assert.equal((await run(getProducts, { page: '1', limit: 'x' })).statusCode, 400);
});

test('filters and sort reach the database alongside the page conditions', async (t) => {
  const calls = setup(t);
  await run(getProducts, { page: '1', category: 'sunglasses', filters: JSON.stringify({ Brands: ['Versace'] }), sort: 'price_desc' });
  assert.equal(calls[0].query.category, 'Sunglasses');
  assert.equal(calls[0].query.$and.length, 1);
  assert.deepEqual(calls[0].sort, { price: -1, _id: 1 });
});

test('bestseller pages stay within the top sellers', async (t) => {
  const calls = setup(t);
  await run(getProducts, { page: '1', limit: '12', bestsellers: 'true' });
  assert.equal(calls[0].limit, 20);
  assert.deepEqual(calls[1].query._id, { $in: ['a'] });
  assert.equal(calls[1].limit, 12);
});

test('search is paged, treats typed text literally and exposes no internals', async (t) => {
  const calls = setup(t);
  const { body } = await run(searchProducts, { q: 'a(+', page: '3', limit: '12' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].skip, 24);
  assert.equal(calls[0].query.$or[0].modelTitle.$regex, 'a\\(\\+');
  assert.equal(body.total, 30);
  assert.equal(body.debug, undefined);
});
