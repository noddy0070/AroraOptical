import test from 'node:test';
import assert from 'node:assert/strict';
import Product from '../models/product.model.js';
import Order from '../models/order.model.js';
import {
  StockError, analyzeCart, assertAvailable, deductForOrder, deductStock, locateStock,
  restoreForOrder, stockProblem,
} from './inventory.js';

const P1 = '507f1f77bcf86cd799439011';
const P2 = '507f1f77bcf86cd799439012';

const sized = { _id: P1, modelName: 'Round', isSellable: 'true', size: ['Small', 'Medium', 'Large'], stock: [5, '3', 0] };
const unsized = { _id: P2, modelName: 'Case', isSellable: 'true', size: [], stock: [] };

const chain = (value) => ({ select() { return this; }, lean: async () => value });

// In-memory products. updateOne applies the same "enough stock" rule the real filter expresses,
// one call at a time, which is what MongoDB guarantees for a single document.
const fakeCatalogue = (t, docs) => {
  const byId = new Map(docs.map((d) => [d._id, structuredClone(d)]));
  const updates = [];
  t.mock.method(Product, 'find', (filter) => chain([...byId.values()].filter((d) => filter._id.$in.includes(d._id))));
  t.mock.method(Product, 'findById', (id) => chain(byId.get(String(id)) || null));
  t.mock.method(Product, 'updateOne', async (filter, pipeline) => {
    const doc = byId.get(filter._id);
    // recover the target index and delta from the pipeline, and the guard from the filter
    const cond = pipeline[0].$set.stock.$map.in.$cond[0].$eq[1];
    const delta = pipeline[0].$set.stock.$map.in.$cond[1].$add[1];
    if (filter.$expr?.$gte) {
      const need = filter.$expr.$gte[1];
      if (!(Number(doc.stock[cond]) >= need)) return { modifiedCount: 0 };
    }
    doc.stock[cond] = Number(doc.stock[cond]) + delta;
    updates.push({ id: filter._id, index: cond, delta });
    return { modifiedCount: 1 };
  });
  return { byId, updates };
};

test('finds stock by size, reads string values, and treats products with no sizes and no stock as out of stock', () => {
  assert.deepEqual(locateStock(sized, 'Medium'), { index: 1, available: 3 });
  assert.deepEqual(locateStock(sized, 'Large'), { index: 2, available: 0 });
  assert.equal(locateStock(sized, undefined).error, 'SIZE_REQUIRED');
  assert.equal(locateStock(sized, 'XL').error, 'SIZE_INVALID');
  assert.deepEqual(locateStock(unsized, undefined), { index: 0, available: 0 });
  assert.deepEqual(locateStock({ size: [], stock: [4] }, undefined), { index: 0, available: 4 });
  assert.equal(locateStock({ size: ['S'], stock: [-3] }, 'S').available, 0); // never negative
});

test('names the problem and the product and size it affects', () => {
  assert.equal(stockProblem(sized, 'Small', 5), null);
  assert.equal(stockProblem(unsized, undefined, 1).reason, 'OUT_OF_STOCK');
  assert.equal(stockProblem(sized, 'Large', 1).reason, 'OUT_OF_STOCK');
  assert.equal(stockProblem(sized, 'Medium', 4).message, 'Only 3 items are available for Round (Medium).');
  assert.equal(stockProblem(sized, undefined, 1).reason, 'SIZE_REQUIRED');
  assert.equal(stockProblem(sized, 'XL', 1).reason, 'SIZE_UNAVAILABLE');
  assert.equal(stockProblem({ ...sized, isSellable: 'false' }, 'Small', 1).reason, 'UNAVAILABLE');
  assert.equal(stockProblem(null, 'Small', 1).reason, 'UNAVAILABLE');
});

test('checkout validation adds up lines that share a size', async (t) => {
  fakeCatalogue(t, [sized, unsized]);
  await assertAvailable([{ productId: P1, size: 'Small', quantity: 3 }, { productId: P1, size: 'Medium', quantity: 3 }]);
  // two lens variants of the same frame and size draw on the same five units
  await assert.rejects(
    assertAvailable([{ productId: P1, size: 'Small', quantity: 3 }, { productId: P1, size: 'Small', quantity: 3 }]),
    (e) => e instanceof StockError && e.statusCode === 409 && e.problems[0].available === 5 && /Round \(Small\)/.test(e.message)
  );
});

test('rejects unusable quantities before they can touch stock', async (t) => {
  fakeCatalogue(t, [sized]);
  for (const quantity of [0, -2, 1.5, 100, 'x', undefined]) {
    await assert.rejects(assertAvailable([{ productId: P1, size: 'Small', quantity }]), { code: 'INSUFFICIENT_STOCK' });
    await assert.rejects(deductStock([{ productId: P1, size: 'Small', quantity }]), StockError);
  }
});

test('reports every unavailable item at once', async (t) => {
  fakeCatalogue(t, [sized]);
  await assert.rejects(
    assertAvailable([{ productId: P1, size: 'Large', quantity: 1 }, { productId: P1, size: 'XL', quantity: 1 }]),
    (e) => e.problems.length === 2
  );
});

test('deducts the exact size and leaves other sizes alone', async (t) => {
  const { byId, updates } = fakeCatalogue(t, [sized]);
  await deductStock([{ productId: P1, size: 'Medium', quantity: 2 }]);
  assert.deepEqual(byId.get(P1).stock, [5, 1, 0]);
  assert.deepEqual(updates, [{ id: P1, index: 1, delta: -2 }]);
});

test('an order that fails part-way gives back what it already took', async (t) => {
  const { byId } = fakeCatalogue(t, [sized]);
  await assert.rejects(
    deductStock([{ productId: P1, size: 'Small', quantity: 2 }, { productId: P1, size: 'Large', quantity: 1 }]),
    StockError
  );
  assert.deepEqual(byId.get(P1).stock, [5, '3', 0]); // untouched, and still never negative
});

test('simultaneous buyers of the last unit: exactly one succeeds', async (t) => {
  const { byId } = fakeCatalogue(t, [{ ...sized, stock: [1, 0, 0] }]);
  const attempts = await Promise.allSettled(
    Array.from({ length: 5 }, () => deductStock([{ productId: P1, size: 'Small', quantity: 1 }]))
  );
  assert.equal(attempts.filter((a) => a.status === 'fulfilled').length, 1);
  assert.equal(attempts.filter((a) => a.reason instanceof StockError).length, 4);
  assert.equal(byId.get(P1).stock[0], 0);
});

test('losing the race after the check is reported as sold out', async (t) => {
  fakeCatalogue(t, [sized]);
  // the check passes, then another buyer wins the update
  t.mock.method(Product, 'updateOne', async () => ({ modifiedCount: 0 }));
  await assert.rejects(deductStock([{ productId: P1, size: 'Small', quantity: 2 }]), StockError);
});

test('products with no sizes and no stock cannot be bought', async (t) => {
  const { updates } = fakeCatalogue(t, [unsized]);
  await assert.rejects(deductStock([{ productId: P2, quantity: 1 }]), StockError);
  assert.equal(updates.length, 0);
});

test('stock is deducted once per order however often payment is confirmed', async (t) => {
  const { byId } = fakeCatalogue(t, [sized]);
  let claimed = false;
  const writes = [];
  t.mock.method(Order, 'findOneAndUpdate', async () => {
    if (claimed) return null;
    claimed = true;
    return { _id: 'o1' };
  });
  t.mock.method(Order, 'updateOne', async (...args) => { writes.push(args); });
  const order = { _id: 'o1', products: [{ productId: P1, size: 'Small', quantity: 2 }] };

  assert.deepEqual(await deductForOrder(order), { deducted: true });
  assert.equal((await deductForOrder(order)).deducted, false);
  assert.equal((await deductForOrder(order)).reason, 'already-deducted');
  assert.equal(byId.get(P1).stock[0], 3);
  assert.equal(writes.length, 0);
});

test('a paid order that cannot be deducted is flagged, not lost', async (t) => {
  const { byId } = fakeCatalogue(t, [{ ...sized, stock: [1, 0, 0] }]);
  const writes = [];
  t.mock.method(Order, 'findOneAndUpdate', async () => ({ _id: 'o1' }));
  t.mock.method(Order, 'updateOne', async (filter, update) => { writes.push(update.$set); });
  const out = await deductForOrder({ _id: 'o1', products: [{ productId: P1, size: 'Small', quantity: 3 }] });
  assert.equal(out.reason, 'shortfall');
  assert.equal(byId.get(P1).stock[0], 1);
  assert.equal(writes[0].stockDeducted, false);
  assert.match(writes[0].stockIssue, /Only 1 item/);
});

test('stock is restored on cancellation once, and only if it was deducted', async (t) => {
  const { byId } = fakeCatalogue(t, [{ ...sized, stock: [3, 0, 0] }]);
  let restored = false;
  t.mock.method(Order, 'findOneAndUpdate', async () => {
    if (restored) return null;
    restored = true;
    return { _id: 'o1' };
  });
  const products = [{ productId: P1, size: 'Small', quantity: 2 }];

  assert.equal((await restoreForOrder({ _id: 'o1', stockDeducted: false, products })).reason, 'never-deducted');
  assert.equal(byId.get(P1).stock[0], 3);

  assert.equal((await restoreForOrder({ _id: 'o1', stockDeducted: true, products })).restored, true);
  assert.equal((await restoreForOrder({ _id: 'o1', stockDeducted: true, products })).restored, false);
  assert.equal(byId.get(P1).stock[0], 5);
});

test('cart analysis flags lines that no longer fit and shares stock between variants', () => {
  const line = (size, quantity, extra = {}) => ({ productId: sized, size, quantity, ...extra });
  const result = analyzeCart([
    line('Small', 3, { lensType: 'None' }),
    line('Small', 3, { lensType: 'Single Vision' }), // same size, other lens: together 6 > 5
    line('Medium', 3),
    line('Large', 1),
    { productId: null, quantity: 1 },
  ]);
  assert.deepEqual(result.map((r) => r.stockStatus), ['INSUFFICIENT_STOCK', 'INSUFFICIENT_STOCK', 'OK', 'OUT_OF_STOCK', 'UNAVAILABLE']);
  assert.deepEqual(result.map((r) => r.availableStock), [5, 5, 3, 0, 0]);
  assert.match(result[0].stockMessage, /Only 5 items/);
});
