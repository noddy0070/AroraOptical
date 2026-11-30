import test from 'node:test';
import assert from 'node:assert/strict';
import User from '../models/user.model.js';
import Order from '../models/order.model.js';
import { getUserOrderHistory } from './order.controller.js';

const USER_ID = '507f1f77bcf86cd799439011';

const response = () => ({
  statusCode: 200,
  body: undefined,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

test('admin order history queries only the requested user and paginates results', async (t) => {
  let orderQuery;
  let skipAmount;
  let requestedLimit;
  t.mock.method(User, 'exists', async () => ({ _id: USER_ID }));
  t.mock.method(Order, 'find', (query) => {
    orderQuery = query;
    const chain = {
      select() { return this; },
      populate() { return this; },
      sort() { return this; },
      skip(value) { skipAmount = value; return this; },
      limit(value) { requestedLimit = value; return Promise.resolve([{ _id: 'order-1' }]); },
    };
    return chain;
  });
  t.mock.method(Order, 'countDocuments', async () => 11);

  const res = response();
  await getUserOrderHistory({
    params: { userId: USER_ID },
    query: { page: '2', limit: '5' },
  }, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(orderQuery, { userId: USER_ID });
  assert.equal(skipAmount, 5);
  assert.equal(requestedLimit, 5);
  assert.deepEqual(res.body.data.pagination, {
    currentPage: 2,
    totalPages: 3,
    totalOrders: 11,
    limit: 5,
  });
});

test('order history returns an empty page when the user has no orders', async (t) => {
  t.mock.method(User, 'exists', async () => ({ _id: USER_ID }));
  t.mock.method(Order, 'find', () => ({
    select() { return this; },
    populate() { return this; },
    sort() { return this; },
    skip() { return this; },
    limit() { return Promise.resolve([]); },
  }));
  t.mock.method(Order, 'countDocuments', async () => 0);

  const res = response();
  await getUserOrderHistory({ params: { userId: USER_ID }, query: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.data.orders, []);
  assert.equal(res.body.data.pagination.totalPages, 0);
});

test('order history validates user IDs and pagination before querying', async (t) => {
  let queried = false;
  t.mock.method(User, 'exists', async () => {
    queried = true;
    return null;
  });

  const invalidIdRes = response();
  await getUserOrderHistory({ params: { userId: 'invalid' }, query: {} }, invalidIdRes);
  assert.equal(invalidIdRes.statusCode, 400);
  assert.equal(queried, false);

  const invalidPageRes = response();
  await getUserOrderHistory({ params: { userId: USER_ID }, query: { page: '-1' } }, invalidPageRes);
  assert.equal(invalidPageRes.statusCode, 400);
  assert.equal(queried, false);
});

test('order history returns 404 when the requested user does not exist', async (t) => {
  t.mock.method(User, 'exists', async () => null);
  const res = response();
  await getUserOrderHistory({ params: { userId: USER_ID }, query: {} }, res);
  assert.equal(res.statusCode, 404);
});
