import test from 'node:test';
import assert from 'node:assert/strict';
import User from '../models/user.model.js';
import Product from '../models/product.model.js';
import { addToCart, updateCartQuantity, getCartItems } from './user.controller.js';

const USER = '507f1f77bcf86cd7994390aa';
const P1 = '507f1f77bcf86cd799439011';
const P2 = '507f1f77bcf86cd799439012';

const sized = { _id: P1, modelName: 'Round', isSellable: 'true', size: ['Small', 'Medium', 'Large'], stock: [5, 3, 0] };
const unsized = { _id: P2, modelName: 'Case', isSellable: 'true', size: [], stock: [] };

const response = () => ({
  statusCode: 200,
  body: undefined,
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; },
});

// A user whose cart is a plain array; save() records that it happened.
const setup = (t, { cart = [], products = [sized, unsized] } = {}) => {
  const user = { _id: USER, cart: cart.map((c, i) => ({ _id: `line${i}`, lensType: 'None', lensCoating: 'None', lensThickness: 'None', ...c })), saved: 0, async save() { this.saved += 1; } };
  t.mock.method(User, 'findById', async () => user);
  t.mock.method(Product, 'findById', (id) => ({
    select() { return this; },
    lean: async () => products.find((p) => p._id === String(id)) || null,
  }));
  return user;
};

const add = async (body) => {
  const res = response();
  await addToCart({ user: { id: USER }, body }, res);
  return res;
};
const update = async (body) => {
  const res = response();
  await updateCartQuantity({ user: { id: USER }, body }, res);
  return res;
};

test('adds an in-stock size to the cart', async (t) => {
  const user = setup(t);
  const res = await add({ productId: P1, size: 'Small', quantity: 2, totalAmount: 100 });
  assert.equal(res.statusCode, 200);
  assert.equal(user.cart.length, 1);
  assert.equal(user.cart[0].size, 'Small');
  assert.equal(user.cart[0].quantity, 2);
});

test('refuses an out-of-stock size', async (t) => {
  const user = setup(t);
  const res = await add({ productId: P1, size: 'Large', quantity: 1, totalAmount: 100 });
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.code, 'OUT_OF_STOCK');
  assert.equal(user.saved, 0);
});

test('refuses a sized product without a size, and a size the product does not have', async (t) => {
  setup(t);
  assert.equal((await add({ productId: P1, quantity: 1, totalAmount: 1 })).body.code, 'SIZE_REQUIRED');
  assert.equal((await add({ productId: P1, size: 'XL', quantity: 1, totalAmount: 1 })).body.code, 'SIZE_UNAVAILABLE');
});

test('refuses more than the stock, counting what is already in the cart', async (t) => {
  const user = setup(t, { cart: [{ productId: P1, size: 'Small', quantity: 3, totalAmount: 100 }] });
  const res = await add({ productId: P1, size: 'Small', quantity: 3, totalAmount: 100 });
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.availableStock, 5);
  assert.match(res.body.message, /Only 5 items are available.*already have 3 in your cart/);
  assert.equal(user.cart[0].quantity, 3);
  // topping up to exactly the stock is allowed
  assert.equal((await add({ productId: P1, size: 'Small', quantity: 2, totalAmount: 100 })).statusCode, 200);
  assert.equal(user.cart[0].quantity, 5);
});

test('repeated adds merge into one line and cannot get around the limit', async (t) => {
  const user = setup(t);
  for (let i = 0; i < 3; i += 1) await add({ productId: P1, size: 'Medium', quantity: 1, totalAmount: 100 });
  assert.equal(user.cart.length, 1);
  assert.equal((await add({ productId: P1, size: 'Medium', quantity: 1, totalAmount: 100 })).statusCode, 409);
  assert.equal(user.cart[0].quantity, 3);
});

test('different sizes are separate lines, and lens variants share the size stock', async (t) => {
  const user = setup(t);
  await add({ productId: P1, size: 'Small', quantity: 1, totalAmount: 100 });
  await add({ productId: P1, size: 'Medium', quantity: 1, totalAmount: 100 });
  assert.equal(user.cart.length, 2);
  await add({ productId: P1, size: 'Small', quantity: 4, lensType: 'Single Vision', totalAmount: 200 });
  assert.equal(user.cart.length, 3);
  // 1 + 4 of Small are in the cart: the stock of 5 is used up whichever line asks
  assert.equal((await add({ productId: P1, size: 'Small', quantity: 1, lensType: 'Zero Power', totalAmount: 100 })).statusCode, 409);
});

test('products without sizes are not given a size requirement', async (t) => {
  const counted = { _id: P2, modelName: 'Case', isSellable: 'true', size: [], stock: [10] };
  const user = setup(t, { products: [sized, counted] });
  assert.equal((await add({ productId: P2, quantity: 5, totalAmount: 10 })).statusCode, 200);
  assert.equal(user.cart[0].size, undefined);
});

test('a product with no sizes and no stock cannot be added', async (t) => {
  const user = setup(t);
  const res = await add({ productId: P2, quantity: 1, totalAmount: 10 });
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.availableStock, 0);
  assert.equal(user.cart.length, 0);
});

test('rejects invalid quantities and products', async (t) => {
  setup(t);
  for (const quantity of [0, -1, 1.5, '2', 100]) {
    assert.equal((await add({ productId: P1, size: 'Small', quantity, totalAmount: 1 })).statusCode, 400);
  }
  assert.equal((await add({ productId: 'nope', quantity: 1 })).statusCode, 400);
  assert.equal((await add({ productId: '507f1f77bcf86cd799439099', quantity: 1, totalAmount: 1 })).statusCode, 404);
});

test('refuses unsellable products', async (t) => {
  setup(t, { products: [{ ...sized, isSellable: 'false' }] });
  assert.equal((await add({ productId: P1, size: 'Small', quantity: 1, totalAmount: 1 })).body.code, 'UNAVAILABLE');
});

test('cart quantity cannot be raised past the stock', async (t) => {
  const user = setup(t, { cart: [{ productId: P1, size: 'Medium', quantity: 2, totalAmount: 100 }] });
  assert.equal((await update({ itemId: 'line0', quantity: 3 })).statusCode, 200);
  const over = await update({ itemId: 'line0', quantity: 4 });
  assert.equal(over.statusCode, 409);
  assert.equal(over.body.availableStock, 3);
  assert.equal(user.cart[0].quantity, 3);
});

test('stock shared by two variants limits each of them', async (t) => {
  const user = setup(t, { cart: [
    { productId: P1, size: 'Small', quantity: 2, totalAmount: 100 },
    { productId: P1, size: 'Small', quantity: 2, lensType: 'Single Vision', totalAmount: 200 },
  ] });
  assert.equal((await update({ itemId: 'line0', quantity: 4 })).statusCode, 409); // 4 + 2 > 5
  assert.equal((await update({ itemId: 'line0', quantity: 3 })).statusCode, 200);
  assert.equal(user.cart[0].quantity, 3);
});

test('a cart that went over stock can always be reduced', async (t) => {
  // stock fell to 3 after the customer added 5
  const user = setup(t, {
    cart: [{ productId: P1, size: 'Medium', quantity: 5, totalAmount: 100 }],
  });
  assert.equal((await update({ itemId: 'line0', quantity: 5 })).statusCode, 200); // not an increase
  assert.equal((await update({ itemId: 'line0', quantity: 4 })).statusCode, 200);
  assert.equal(user.cart[0].quantity, 4);
});

test('updating one size does not touch another size of the same product', async (t) => {
  const user = setup(t, { cart: [
    { productId: P1, size: 'Small', quantity: 1, totalAmount: 100 },
    { productId: P1, size: 'Medium', quantity: 1, totalAmount: 100 },
  ] });
  await update({ itemId: 'line1', quantity: 2 });
  assert.deepEqual(user.cart.map((c) => c.quantity), [1, 2]);
});

test('reading the cart reports stock changes made since items were added', async (t) => {
  const cart = [
    { productId: sized, size: 'Small', quantity: 5, totalAmount: 100 },
    { productId: sized, size: 'Large', quantity: 1, totalAmount: 100 },
    { productId: unsized, quantity: 1, totalAmount: 10 },
  ];
  t.mock.method(User, 'findById', () => ({ populate: async () => ({ cart }) }));
  const res = response();
  await getCartItems({ user: { id: USER }, params: { userId: USER } }, res);
  assert.deepEqual(res.body.cart.map((c) => c.stockStatus), ['OK', 'OUT_OF_STOCK', 'OUT_OF_STOCK']);
  assert.equal(res.body.cart[0].availableStock, 5);
  assert.equal(res.body.cart[2].availableStock, 0);
});

test('a user cannot read another user\'s cart', async (t) => {
  const findById = t.mock.method(User, 'findById', () => ({ populate: async () => ({ cart: [] }) }));
  const res = response();
  await getCartItems({ user: { id: 'someone-else' }, params: { userId: USER } }, res);
  assert.equal(res.statusCode, 403);
  assert.equal(findById.mock.callCount(), 0);
});
