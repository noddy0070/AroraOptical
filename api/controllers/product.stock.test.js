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

// Records every filter handed to Product.find
const setup = (t) => {
  const queries = [];
  t.mock.method(Product, 'find', (query) => {
    queries.push(query);
    const chain = {
      sort: () => chain, skip: () => chain, limit: () => chain, select: () => chain, lean: () => chain,
      then: (resolve) => resolve([]),
    };
    return chain;
  });
  t.mock.method(Product, 'findOne', async () => null);
  t.mock.method(Product, 'countDocuments', async () => 0);
  return queries;
};

const run = async (handler, query) => {
  const res = response();
  await handler({ query }, res);
  assert.equal(res.statusCode, 200);
};

test('listing adds no stock condition unless one is asked for', async (t) => {
  const queries = setup(t);
  await run(getProducts, {});
  await run(getProducts, { stock: 'all' });
  await run(getProducts, { stock: 'nonsense' });
  assert.deepEqual(queries, [{}, {}, {}]);
});

test('listing combines the stock condition with category, gender and brand', async (t) => {
  const queries = setup(t);
  await run(getProducts, { stock: 'in-stock', category: 'sunglasses', gender: 'men', brand: 'Ray-Ban' });
  assert.equal(queries[0].category, 'Sunglasses');
  assert.equal(queries[0].brand, 'Ray-Ban');
  assert.ok(queries[0].gender);
  assert.ok(queries[0].$expr);
});

test('out of stock is the exact negation of in stock', async (t) => {
  const queries = setup(t);
  await run(getProducts, { stock: 'in-stock' });
  await run(getProducts, { stock: 'out-of-stock' });
  assert.deepEqual(queries[1].$expr, { $not: [queries[0].$expr] });
});

test('bestsellers are filtered by stock before the limit', async (t) => {
  const queries = setup(t);
  await run(getProducts, { bestsellers: 'true', stock: 'in-stock' });
  assert.ok(queries[0].$expr);
});

test('search applies the stock condition, in a single query even with no matches', async (t) => {
  const queries = setup(t);
  await run(searchProducts, { q: 'round', stock: 'out-of-stock' });
  assert.equal(queries.length, 1);
  assert.ok(queries[0].$or);
  assert.ok(queries[0].$expr);
});
