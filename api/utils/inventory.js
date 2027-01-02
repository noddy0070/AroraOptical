// Single source of truth for stock rules. The cart and order controllers both use it, so a
// quantity accepted into the cart is judged exactly as it will be at checkout.
//
// Products keep stock in two parallel arrays: size[i] has stock[i] units. Products with no sizes
// and no stock rows have nothing to sell and are treated as out of stock. Stock values may be stored as strings by the admin form, so they are always
// read through Number().
import Product from '../models/product.model.js';
import Order from '../models/order.model.js';

export const MAX_LINE_QUANTITY = 99;

export class StockError extends Error {
  constructor(message, problems = []) {
    super(message);
    this.name = 'StockError';
    this.statusCode = 409;
    this.code = 'INSUFFICIENT_STOCK';
    this.problems = problems;
  }
}

export const isSellable = (product) => String(product?.isSellable).toLowerCase() !== 'false';

const productName = (product) => product?.modelName || product?.modelTitle || 'Product';

// Where this size's stock lives, and how much is left.
export const locateStock = (product, size) => {
  const sizes = product.size || [];
  const stock = product.stock || [];
  if (sizes.length > 0) {
    if (!size) return { error: 'SIZE_REQUIRED' };
    const index = sizes.indexOf(size);
    if (index === -1) return { error: 'SIZE_INVALID' };
    return { index, available: Math.max(0, Math.floor(Number(stock[index]) || 0)) };
  }
  // no sizes and no stock rows: nothing to sell, so it counts as out of stock
  if (stock.length === 0) return { index: 0, available: 0 };
  return { index: 0, available: Math.max(0, Math.floor(Number(stock[0]) || 0)) };
};

const describe = (product, size) => `${productName(product)}${size ? ` (${size})` : ''}`;

// Judges one product+size against a total requested quantity. Returns null when it is fine.
export const stockProblem = (product, size, requested) => {
  const base = { productId: String(product?._id), size: size || null, name: productName(product), requested };
  if (!product || !isSellable(product)) {
    return { ...base, reason: 'UNAVAILABLE', available: 0, message: `${productName(product)} is no longer available.` };
  }
  const where = locateStock(product, size);
  if (where.error === 'SIZE_REQUIRED') {
    return { ...base, reason: 'SIZE_REQUIRED', available: 0, message: `Please select a size for ${productName(product)}.` };
  }
  if (where.error === 'SIZE_INVALID') {
    return { ...base, reason: 'SIZE_UNAVAILABLE', available: 0, message: `${describe(product, size)} is not available in that size.` };
  }
  if (where.untracked) return null;
  if (where.available === 0) {
    return { ...base, reason: 'OUT_OF_STOCK', available: 0, message: `${describe(product, size)} is out of stock.` };
  }
  if (requested > where.available) {
    return {
      ...base, reason: 'INSUFFICIENT_STOCK', available: where.available,
      message: `Only ${where.available} ${where.available === 1 ? 'item is' : 'items are'} available for ${describe(product, size)}.`,
    };
  }
  return null;
};

export const lineKey = (productId, size) => `${String(productId)}::${size || ''}`;

export const validQuantity = (quantity) => Number.isInteger(quantity) && quantity >= 1 && quantity <= MAX_LINE_QUANTITY;

// Several lines can share one stock pool (same frame and size, different lens options).
const groupLines = (lines) => {
  const groups = new Map();
  for (const line of lines) {
    const productId = String(line.productId?._id || line.productId);
    const size = line.size || null;
    const key = lineKey(productId, size);
    const group = groups.get(key) || { productId, size, quantity: 0 };
    group.quantity += Number(line.quantity);
    groups.set(key, group);
  }
  return [...groups.values()];
};

const loadProducts = async (groups) => {
  const products = await Product.find({ _id: { $in: [...new Set(groups.map((g) => g.productId))] } })
    .select('modelName modelTitle isSellable size stock')
    .lean();
  return new Map(products.map((p) => [String(p._id), p]));
};

// Quantities come from the browser. A negative or fractional one must never reach a stock update.
const assertQuantities = (lines) => {
  for (const line of lines) {
    if (!validQuantity(Number(line.quantity))) {
      throw new StockError('Each item needs a whole-number quantity between 1 and 99.', [
        { productId: String(line.productId?._id || line.productId), size: line.size || null, reason: 'INVALID_QUANTITY' },
      ]);
    }
  }
};

// Read-only check of the latest stock. Throws StockError naming every product and size that fails.
export const assertAvailable = async (lines) => {
  assertQuantities(lines);
  const groups = groupLines(lines);
  const products = await loadProducts(groups);
  const problems = groups
    .map((g) => stockProblem(products.get(g.productId), g.size, g.quantity))
    .filter(Boolean);
  if (problems.length) throw new StockError(problems.map((p) => p.message).join(' '), problems);
};

// Both updates run inside one document operation, so concurrent buyers cannot oversell and
// stock can never go below zero. They use an aggregation pipeline because stock values may
// be strings; only the target element is rewritten, as a number.
const asNumber = (expression) => ({ $convert: { input: expression, to: 'double', onError: 0, onNull: 0 } });
const stockAt = (index) => ({ $arrayElemAt: ['$stock', index] });

// ---- Listing filter ----

const asArray = (field) => ({ $cond: [{ $isArray: field }, field, []] });

// The database form of "can be bought": sellable, and at least one whole unit in a purchasable
// slot. Sized products sell size[i] from stock[i], so rows beyond the sizes do not count;
// sizeless products sell from stock[0]. Missing or unreadable stock counts as none.
const PURCHASABLE = {
  $and: [
    { $ne: [{ $toLower: { $ifNull: ['$isSellable', ''] } }, 'false'] },
    {
      $anyElementTrue: [{
        $map: {
          input: { $slice: [asArray('$stock'), { $max: [{ $size: asArray('$size') }, 1] }] },
          as: 'units',
          in: { $gte: [asNumber('$$units'), 1] },
        },
      }],
    },
  ],
};

// Query conditions for ?stock=in-stock|out-of-stock. Anything else means every product.
export const availabilityFilter = (stock) => {
  if (stock === 'in-stock') return { $expr: PURCHASABLE };
  if (stock === 'out-of-stock') return { $expr: { $not: [PURCHASABLE] } };
  return {};
};

const changeStock = (index, delta) => [
  {
    $set: {
      stock: {
        $map: {
          input: { $range: [0, { $size: '$stock' }] },
          as: 'i',
          in: {
            $cond: [
              { $eq: ['$$i', index] },
              { $add: [asNumber({ $arrayElemAt: ['$stock', '$$i'] }), delta] },
              { $arrayElemAt: ['$stock', '$$i'] },
            ],
          },
        },
      },
    },
  },
];

export const takeStock = (productId, index, quantity) =>
  Product.updateOne(
    { _id: productId, $expr: { $gte: [asNumber(stockAt(index)), quantity] } },
    changeStock(index, -quantity)
  );

export const returnStock = (productId, index, quantity) =>
  Product.updateOne({ _id: productId, $expr: { $gt: [{ $size: '$stock' }, index] } }, changeStock(index, quantity));

// Removes the stock for every line, or for none: lines already taken are returned if a later one fails.
export const deductStock = async (lines) => {
  assertQuantities(lines);
  const groups = groupLines(lines);
  const products = await loadProducts(groups);
  const taken = [];
  try {
    for (const g of groups) {
      const product = products.get(g.productId);
      const problem = stockProblem(product, g.size, g.quantity);
      if (problem) throw new StockError(problem.message, [problem]);
      const where = locateStock(product, g.size);
      if (where.untracked) continue;
      const result = await takeStock(g.productId, where.index, g.quantity);
      if (result.modifiedCount !== 1) {
        // another buyer took it between the check and the update
        const fresh = await Product.findById(g.productId).select('modelName modelTitle isSellable size stock').lean();
        const latest = stockProblem(fresh, g.size, g.quantity) || {
          productId: g.productId, size: g.size, requested: g.quantity, reason: 'INSUFFICIENT_STOCK',
          message: `${describe(product, g.size)} just sold out.`,
        };
        throw new StockError(latest.message, [latest]);
      }
      taken.push({ productId: g.productId, index: where.index, quantity: g.quantity });
    }
  } catch (error) {
    await giveBack(taken);
    throw error;
  }
  return taken;
};

const giveBack = async (taken) => {
  for (const t of taken.reverse()) {
    try {
      await returnStock(t.productId, t.index, t.quantity);
    } catch (error) {
      console.error('[Stock] Could not return stock', t, error.message);
    }
  }
};

export const restoreStock = async (lines) => {
  const groups = groupLines(lines);
  const products = await loadProducts(groups);
  for (const g of groups) {
    const product = products.get(g.productId);
    if (!product) continue;
    const where = locateStock(product, g.size);
    if (where.error || where.untracked) continue;
    await returnStock(g.productId, where.index, g.quantity);
  }
};

// ---- Per-order bookkeeping. Each flag is claimed with one atomic update, so a repeated
// payment callback, a double click or two admins cannot deduct or restore twice. ----

export const deductForOrder = async (order) => {
  const claimed = await Order.findOneAndUpdate(
    { _id: order._id, stockDeducted: { $ne: true } },
    { $set: { stockDeducted: true, stockIssue: null } }
  );
  if (!claimed) return { deducted: false, reason: 'already-deducted' };
  try {
    await deductStock(order.products);
    return { deducted: true };
  } catch (error) {
    // paid for, but the stock is gone: leave a visible note for the admin and release the claim
    await Order.updateOne({ _id: order._id }, { $set: { stockDeducted: false, stockIssue: error.message } });
    if (error instanceof StockError) return { deducted: false, reason: 'shortfall', message: error.message };
    throw error;
  }
};

export const restoreForOrder = async (order) => {
  if (!order.stockDeducted) return { restored: false, reason: 'never-deducted' };
  const claimed = await Order.findOneAndUpdate(
    { _id: order._id, stockDeducted: true, stockRestored: { $ne: true } },
    { $set: { stockRestored: true } }
  );
  if (!claimed) return { restored: false, reason: 'already-restored' };
  await restoreStock(order.products);
  return { restored: true };
};

// ---- Cart ----

// Marks every cart line with the current stock picture. Lines that share a size share its stock.
// The cart must have productId populated.
export const analyzeCart = (cart) => {
  const totals = new Map();
  for (const item of cart) {
    if (!item.productId?._id) continue;
    const key = lineKey(item.productId._id, item.size);
    totals.set(key, (totals.get(key) || 0) + item.quantity);
  }
  return cart.map((item) => {
    const plain = typeof item.toObject === 'function' ? item.toObject() : { ...item };
    const product = item.productId;
    if (!product?._id) return { ...plain, stockStatus: 'UNAVAILABLE', availableStock: 0, stockMessage: 'This product is no longer available.' };
    const where = locateStock(product, item.size);
    const problem = stockProblem(product, item.size, totals.get(lineKey(product._id, item.size)));
    return {
      ...plain,
      availableStock: where.untracked ? null : where.available ?? 0,
      stockStatus: problem ? problem.reason : 'OK',
      stockMessage: problem ? problem.message : null,
    };
  });
};
