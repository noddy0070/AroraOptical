import test from 'node:test';
import assert from 'node:assert/strict';
import { cartQuantity, isSoldOut, limitMessage, maxAddable, sizeOptions, stockFor } from './inventory.js';

const sized = { size: ['Small', 'Medium', 'Large', 'XL'], stock: [5, '3', 0, 8] };
const unsized = { size: [], stock: [] };

test('lists each size with its stock and status', () => {
  assert.deepEqual(sizeOptions(sized).map((o) => [o.size, o.stock, o.inStock, o.low]), [
    ['Small', 5, true, true], ['Medium', 3, true, true], ['Large', 0, false, false], ['XL', 8, true, false],
  ]);
  assert.deepEqual(sizeOptions(unsized), []);
});

test('stock follows the chosen size and treats products with no sizes and no stock as sold out', () => {
  assert.equal(stockFor(sized, 'Medium'), 3);
  assert.equal(stockFor(sized, 'Large'), 0);
  assert.equal(stockFor(sized, ''), undefined); // size still needed
  assert.equal(stockFor(sized, 'XXL'), 0);
  assert.equal(stockFor(unsized, ''), 0);
  assert.equal(stockFor({ size: [], stock: [4] }, ''), 4);
});

test('the quantity limit changes with the size and counts the cart', () => {
  assert.equal(maxAddable(sized, 'Small', 0), 5);
  assert.equal(maxAddable(sized, 'Medium', 0), 3);
  assert.equal(maxAddable(sized, 'Small', 3), 2);
  assert.equal(maxAddable(sized, 'Small', 5), 0);
  assert.equal(maxAddable(sized, 'Small', 9), 0); // never negative
  assert.equal(maxAddable(sized, '', 0), undefined);
  assert.equal(maxAddable(unsized, '', 0), 0);
});

test('detects a product that is sold out everywhere', () => {
  assert.equal(isSoldOut(sized), false);
  assert.equal(isSoldOut({ size: ['S', 'M'], stock: [0, '0'] }), true);
  assert.equal(isSoldOut({ size: [], stock: [0] }), true);
  assert.equal(isSoldOut(unsized), true);
});

test('adds up a product and size across cart lines', () => {
  const cart = [
    { productId: { _id: 'a' }, size: 'Small', quantity: 2 },
    { productId: 'a', size: 'Small', quantity: 1 },
    { productId: 'a', size: 'Medium', quantity: 4 },
    { productId: 'b', size: 'Small', quantity: 7 },
  ];
  assert.equal(cartQuantity(cart, 'a', 'Small'), 3);
  assert.equal(cartQuantity(cart, 'a', 'Medium'), 4);
  assert.equal(cartQuantity(cart, 'a', ''), 0);
});

test('messages say how many are left', () => {
  assert.equal(limitMessage(3, 0, true), 'Only 3 items are available in this size.');
  assert.equal(limitMessage(1, 0, false), 'Only 1 item is available.');
  assert.equal(limitMessage(5, 3, true), 'Only 5 items are available in this size. You already have 3 in your cart.');
  assert.equal(limitMessage(0, 0, true), 'This size is out of stock.');
  assert.equal(limitMessage(null, 0, false), '');
});
