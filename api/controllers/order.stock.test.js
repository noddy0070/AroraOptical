import test from 'node:test';
import assert from 'node:assert/strict';
import { StandardCheckoutClient } from 'pg-sdk-node';
import Order from '../models/order.model.js';
import Product from '../models/product.model.js';
import User from '../models/user.model.js';
import Notification from '../models/notification.model.js';
import { cancelOrder, createCODOrder, createMockOrder, createPhonepeOrder, getOrderStatus } from './order.controller.js';

const USER = '507f1f77bcf86cd7994390aa';
const P1 = '507f1f77bcf86cd799439011';
const ORDER = '507f1f77bcf86cd7994390bb';

Object.assign(process.env, {
  NODE_ENV: 'test', PHONEPE_ENV: 'SANDBOX', PHONEPE_CLIENT_ID: 'id', PHONEPE_CLIENT_SECRET: 'secret',
  PHONEPE_CLIENT_VERSION: '1', PHONEPE_FRONTEND_URL: 'https://shop.test', PHONEPE_REDIRECT_URL: 'https://api.test/api/order/status',
});

// The controller keeps the first PhonePe client it creates, so one fake serves every test.
let phonepeState = 'COMPLETED';
let payCalls = 0;
StandardCheckoutClient.getInstance = () => ({
  getOrderStatus: async () => ({ state: phonepeState }),
  pay: async () => { payCalls += 1; return { orderId: 'PP1', redirectUrl: 'https://pay.test' }; },
});

const address = { fullName: 'A', area: 'b', flat: 'c', city: 'd', state: 'e', pincode: '110001', mobileNumber: '9999999999', email: 'a@b.c' };
const line = (size, quantity) => ({ productId: P1, size, quantity, totalAmount: 100 });

const response = () => ({
  statusCode: 200, body: undefined, redirectedTo: undefined,
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; },
  redirect(url) { this.redirectedTo = url; return this; },
});

// One fake database: products with stock, plus the orders saved so far.
const world = (t, { stock = [5, 3, 0] } = {}) => {
  const product = { _id: P1, modelName: 'Round', modelTitle: 'Round', brand: 'RB', isSellable: 'true', size: ['Small', 'Medium', 'Large'], stock: [...stock] };
  const state = { product, orders: new Map(), saves: 0, notifications: 0 };

  t.mock.method(Product, 'find', () => ({ select() { return this; }, lean: async () => [state.product] }));
  t.mock.method(Product, 'findById', () => ({ select() { return this; }, lean: async () => state.product }));
  t.mock.method(Product, 'updateOne', async (filter, pipeline) => {
    const index = pipeline[0].$set.stock.$map.in.$cond[0].$eq[1];
    const delta = pipeline[0].$set.stock.$map.in.$cond[1].$add[1];
    if (filter.$expr?.$gte && !(Number(state.product.stock[index]) >= filter.$expr.$gte[1])) return { modifiedCount: 0 };
    state.product.stock[index] = Number(state.product.stock[index]) + delta;
    return { modifiedCount: 1 };
  });

  t.mock.method(Order.prototype, 'save', async function save() { state.saves += 1; state.orders.set(String(this._id), this); return this; });
  // Order.findById both resolves to the order and supports .populate (used by the Delhivery hook)
  t.mock.method(Order, 'findById', (id) => {
    const found = state.orders.get(String(id)) || null;
    return { then: (ok, fail) => Promise.resolve(found).then(ok, fail), populate: async () => null };
  });
  // The atomic claims: apply the filter's "not yet" conditions by hand.
  t.mock.method(Order, 'findOneAndUpdate', async (filter, update) => {
    const order = state.orders.get(String(filter._id));
    if (!order) return null;
    if (filter.stockDeducted?.$ne !== undefined && order.stockDeducted === filter.stockDeducted.$ne) return null;
    if (filter.stockDeducted === true && order.stockDeducted !== true) return null;
    if (filter.stockRestored?.$ne !== undefined && order.stockRestored === filter.stockRestored.$ne) return null;
    if (filter['paymentDetails.status']?.$ne && order.paymentDetails.status === filter['paymentDetails.status'].$ne) return null;
    for (const [k, v] of Object.entries(update.$set)) {
      if (k === 'paymentDetails.status') order.paymentDetails.status = v; else order[k] = v;
    }
    return order;
  });
  t.mock.method(Order, 'updateOne', async (filter, update) => {
    const order = state.orders.get(String(filter._id));
    if (!order) return;
    if (filter['paymentDetails.status']?.$ne && order.paymentDetails.status === filter['paymentDetails.status'].$ne) return;
    for (const [k, v] of Object.entries(update.$set)) {
      if (k === 'paymentDetails.status') order.paymentDetails.status = v; else order[k] = v;
    }
  });
  t.mock.method(User, 'findById', async () => null);
  t.mock.method(Notification, 'create', async () => { state.notifications += 1; });
  return state;
};

const placeCOD = async (items) => {
  const res = response();
  await createCODOrder({ body: { cartItems: items, shippingAddress: address, totalAmount: 500, userId: USER } }, res);
  return res;
};

test('COD order takes the stock of the exact size, once', async (t) => {
  const w = world(t);
  const res = await placeCOD([line('Medium', 2)]);
  assert.equal(res.statusCode, 201);
  assert.deepEqual(w.product.stock, [5, 1, 0]);
  const order = [...w.orders.values()][0];
  assert.equal(order.stockDeducted, true);
  assert.equal(order.products[0].size, 'Medium');
});

test('COD order for more than the stock is refused and nothing is saved', async (t) => {
  const w = world(t);
  const res = await placeCOD([line('Medium', 4)]);
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.code, 'INSUFFICIENT_STOCK');
  assert.match(res.body.message, /Only 3 items are available for Round \(Medium\)/);
  assert.equal(res.body.problems[0].size, 'Medium');
  assert.equal(w.saves, 0);
  assert.deepEqual(w.product.stock, [5, 3, 0]);
});

test('COD order with a sold-out size, a missing size, or a bad quantity is refused', async (t) => {
  const w = world(t);
  assert.equal((await placeCOD([line('Large', 1)])).body.problems[0].reason, 'OUT_OF_STOCK');
  assert.equal((await placeCOD([line(undefined, 1)])).body.problems[0].reason, 'SIZE_REQUIRED');
  assert.equal((await placeCOD([line('Small', -3)])).statusCode, 409);
  assert.equal((await placeCOD([line('Small', 0)])).statusCode, 409);
  assert.deepEqual(w.product.stock, [5, 3, 0]); // a negative quantity did not add stock
});

test('lines of one size are added together at checkout', async (t) => {
  const w = world(t);
  const res = await placeCOD([line('Small', 3), line('Small', 3)]);
  assert.equal(res.statusCode, 409);
  assert.equal(w.saves, 0);
});

test('the last unit goes to one of two simultaneous orders', async (t) => {
  const w = world(t, { stock: [1, 0, 0] });
  const [a, b] = await Promise.all([placeCOD([line('Small', 1)]), placeCOD([line('Small', 1)])]);
  assert.deepEqual([a.statusCode, b.statusCode].sort(), [201, 409]);
  assert.equal(w.product.stock[0], 0);
  assert.equal(w.orders.size, 1);
});

test('if saving the order fails the stock is put back', async (t) => {
  const w = world(t);
  t.mock.method(Order.prototype, 'save', async () => { throw new Error('db down'); });
  const res = await placeCOD([line('Small', 2)]);
  assert.equal(res.statusCode, 500);
  assert.deepEqual(w.product.stock, [5, 3, 0]);
});

test('mock payment follows the same rules', async (t) => {
  const w = world(t);
  const res = response();
  await createMockOrder({ body: { cartItems: [line('Small', 9)], shippingAddress: address, totalAmount: 50000, userId: USER } }, res);
  assert.equal(res.statusCode, 409);
  assert.equal(w.saves, 0);
});

test('PhonePe checkout is refused before payment when stock has gone, and does not touch stock', async (t) => {
  const w = world(t);
  payCalls = 0;
  const res = response();
  await createPhonepeOrder({ body: { cartItems: [line('Large', 1)], shippingAddress: address, totalAmount: 50000, userId: USER } }, res);
  assert.equal(res.statusCode, 409);
  assert.equal(w.saves, 0);
  assert.equal(payCalls, 0);
  assert.deepEqual(w.product.stock, [5, 3, 0]);
});

// ---- the PhonePe redirect callback ----

const pendingOrder = (w, size = 'Small', quantity = 2) => {
  const order = new Order({
    _id: ORDER, userId: USER, products: [{ productId: P1, quantity, price: 100, size }],
    totalPrice: 200, finalAmount: 200, shippingAddress: address,
    paymentDetails: { method: 'PhonePe', status: 'Pending' }, status: 'Pending',
  });
  w.orders.set(ORDER, order);
  return order;
};

const callback = async (state) => {
  phonepeState = state;
  const res = response();
  await getOrderStatus({ query: { merchantOrderId: ORDER } }, res);
  return res;
};

test('a confirmed payment deducts stock once even if the callback repeats', async (t) => {
  const w = world(t);
  const order = pendingOrder(w);

  const first = await callback('COMPLETED');
  assert.equal(first.redirectedTo, 'https://shop.test/thank-you');
  assert.equal(order.status, 'Confirmed');
  assert.equal(order.paymentDetails.status, 'Completed');
  assert.deepEqual(w.product.stock, [3, 3, 0]);

  await callback('COMPLETED');
  await callback('COMPLETED');
  assert.deepEqual(w.product.stock, [3, 3, 0]);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(w.notifications, 1);
});

test('failed and pending payments never touch stock', async (t) => {
  const w = world(t);
  const order = pendingOrder(w);

  assert.equal((await callback('PENDING')).redirectedTo, 'https://shop.test/failed');
  assert.equal(order.status, 'Pending'); // still waiting, not marked failed
  assert.equal(order.paymentDetails.status, 'Pending');

  assert.equal((await callback('FAILED')).redirectedTo, 'https://shop.test/failed');
  assert.equal(order.status, 'Failed');
  assert.deepEqual(w.product.stock, [5, 3, 0]);
});

test('a late failure notice cannot undo a completed payment', async (t) => {
  const w = world(t);
  const order = pendingOrder(w);
  await callback('COMPLETED');
  await callback('FAILED');
  assert.equal(order.paymentDetails.status, 'Completed');
  assert.equal(order.status, 'Confirmed');
  assert.deepEqual(w.product.stock, [3, 3, 0]);
});

test('a paid order whose stock sold out meanwhile stays confirmed and is flagged', async (t) => {
  const w = world(t);
  const order = pendingOrder(w, 'Small', 4);
  w.product.stock[0] = 1; // someone else bought it while the customer was paying
  const res = await callback('COMPLETED');
  assert.equal(res.redirectedTo, 'https://shop.test/thank-you');
  assert.equal(order.status, 'Confirmed');
  assert.equal(order.stockDeducted, false);
  assert.match(order.stockIssue, /Only 1 item/);
  assert.equal(w.product.stock[0], 1); // never negative
});

test('cancelling gives the stock back once, and only for orders that took it', async (t) => {
  const w = world(t);
  await placeCOD([line('Small', 2)]);
  const order = [...w.orders.values()][0];
  assert.equal(w.product.stock[0], 3);

  const cancel = async () => { const res = response(); await cancelOrder({ params: { orderId: String(order._id) }, body: {} }, res); return res; };
  assert.equal((await cancel()).statusCode, 200);
  assert.equal(w.product.stock[0], 5);
  await cancel();
  assert.equal(w.product.stock[0], 5);

  // a pending online order never took stock, so cancelling it must not add any
  const pending = pendingOrder(w, 'Medium', 1);
  const res = response();
  await cancelOrder({ params: { orderId: String(pending._id) }, body: {} }, res);
  assert.equal(w.product.stock[1], 3);
});

test('starting a PhonePe payment keeps the order pending and reserves nothing', async (t) => {
  const w = world(t);
  payCalls = 0;
  const res = response();
  await createPhonepeOrder({ body: { cartItems: [line('Small', 2)], shippingAddress: address, totalAmount: 50000, userId: USER } }, res);
  assert.equal(res.body.checkoutPageUrl, 'https://pay.test');
  assert.equal(payCalls, 1);
  const order = [...w.orders.values()][0];
  assert.equal(order.status, 'Pending');
  assert.equal(order.stockDeducted, false);
  assert.deepEqual(w.product.stock, [5, 3, 0]);
});
