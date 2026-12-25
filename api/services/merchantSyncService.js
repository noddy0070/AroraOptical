// Connects the product database to the Merchant API and records the outcome.
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Product from '../models/product.model.js';
import MerchantSync from '../models/merchantSync.model.js';
import { getMerchantConfig, MerchantError } from '../config/googleMerchant.js';
import { isPublished, mapProductToMerchant } from '../utils/merchantProductMapper.js';
import * as merchant from './googleMerchantService.js';

// Google expires API products after 30 days unless they are sent again.
const REFRESH_AFTER_MS = 25 * 24 * 60 * 60 * 1000;
const BATCH_SIZE = 50;
const PAUSE_MS = 250;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const log = (event, fields) => console.log(JSON.stringify({ scope: 'merchant', event, ...fields }));

const save = (productId, set) =>
  MerchantSync.findOneAndUpdate(
    { productId },
    { $set: set, $setOnInsert: { offerId: String(productId) } },
    { upsert: true, new: true }
  ).lean();

const recordFailure = async (productId, error) => {
  await save(productId, {
    status: 'Failed',
    lastAttemptAt: new Date(),
    errorCode: error.code || 'UNKNOWN',
    errorMessage: error.message,
  });
  log('sync_failed', { productId: String(productId), code: error.code, message: error.message });
};

const result = (productId, action, extra = {}) => ({ productId: String(productId), action, ...extra });

export const removeProduct = async (productId, { exclude = false } = {}) => {
  try {
    await merchant.deleteProductInput(String(productId));
  } catch (error) {
    await recordFailure(productId, error);
    throw error;
  }
  const now = new Date();
  await save(productId, {
    status: 'Deleted',
    listed: false,
    payloadHash: null,
    ...(exclude && { excluded: true }),
    lastAttemptAt: now,
    lastSuccessAt: now,
    errorCode: null,
    errorMessage: null,
  });
  log('product_deleted', { productId: String(productId) });
  return result(productId, 'deleted');
};

// Decides what a product needs, without calling Google.
const plan = (product, record, config, { force, explicit }) => {
  if (!isPublished(product)) {
    return record?.listed ? { action: 'delete' } : { action: 'skip', reason: 'Product is not sellable' };
  }
  if (record?.excluded && !explicit) return { action: 'skip', reason: 'Removed by an admin' };

  const mapped = mapProductToMerchant(product, config);
  if (mapped.errors.length) return { action: 'invalid', mapped };

  const payloadHash = crypto.createHash('sha256').update(JSON.stringify(mapped.productInput)).digest('hex');
  const fresh = record?.lastSuccessAt && Date.now() - new Date(record.lastSuccessAt).getTime() < REFRESH_AFTER_MS;
  if (!force && record?.listed && record.payloadHash === payloadHash && fresh) {
    return { action: 'skip', reason: 'Already up to date', unchanged: true };
  }
  return { action: 'upsert', mapped, payloadHash };
};

const execute = async (productId, record, step) => {
  if (step.action === 'skip') {
    // A change that does not affect the Google payload leaves the listing current.
    if (step.unchanged && record.status !== 'Synced') {
      await save(productId, { status: 'Synced', errorCode: null, errorMessage: null });
    }
    return result(productId, 'skipped', { reason: step.reason });
  }
  if (step.action === 'delete') return removeProduct(productId);

  if (step.action === 'invalid') {
    const note = record?.listed ? ' The previous version is still listed in Merchant Center.' : '';
    const error = new MerchantError('INVALID_PRODUCT', `${step.mapped.errors.join('; ')}.${note}`);
    await recordFailure(productId, error);
    throw error;
  }

  let response;
  try {
    response = await merchant.insertProductInput(step.mapped.productInput);
  } catch (error) {
    await recordFailure(productId, error);
    throw error;
  }
  const now = new Date();
  await save(productId, {
    status: 'Synced', // submitted and accepted; approval is checked separately
    listed: true,
    excluded: false,
    ...(!record?.listed && { registeredAt: now }),
    lastAttemptAt: now,
    lastSuccessAt: now,
    errorCode: null,
    errorMessage: null,
    warnings: step.mapped.warnings,
    payloadHash: step.payloadHash,
    merchantProductName: response.name,
    googleStatus: null,
  });
  const action = record?.listed ? 'updated' : 'created';
  log('product_synced', { productId: String(productId), action });
  return result(productId, action, { merchantProductName: response.name, warnings: step.mapped.warnings });
};

// One request per product at a time, so a double click or two admins cannot race.
// In-memory, so it covers a single server process (the app runs as one).
const inFlight = new Set();

export const syncProduct = async (productId, { force = false, explicit = true } = {}) => {
  const key = String(productId);
  if (inFlight.has(key)) {
    throw new MerchantError('IN_PROGRESS', 'This product is already being registered. Try again in a moment.');
  }
  inFlight.add(key);
  try {
    const config = getMerchantConfig();
    const [product, record] = await Promise.all([
      Product.findById(productId).lean(),
      MerchantSync.findOne({ productId }).lean(),
    ]);
    if (!product) {
      if (record?.listed) return await removeProduct(productId);
      throw new MerchantError('PRODUCT_NOT_FOUND', 'Product not found');
    }
    return await execute(productId, record, plan(product, record, config, { force, explicit }));
  } finally {
    inFlight.delete(key);
  }
};

// Registers the chosen products one by one. A failed product never stops the rest;
// only an error that would fail every product (credentials, quota) ends the run.
export const syncProducts = async (productIds, { force = false } = {}) => {
  const summary = { processed: 0, succeeded: 0, failed: 0, skipped: 0, aborted: null, results: [] };
  for (const productId of [...new Set(productIds.map(String))]) {
    if (summary.aborted) {
      summary.results.push(result(productId, 'not_attempted', { error: summary.aborted }));
      continue;
    }
    summary.processed += 1;
    try {
      const outcome = await syncProduct(productId, { force });
      summary[outcome.action === 'skipped' ? 'skipped' : 'succeeded'] += 1;
      summary.results.push(outcome);
    } catch (error) {
      summary.failed += 1;
      summary.results.push(result(productId, 'failed', { code: error.code || 'UNKNOWN', error: error.message }));
      if (error.fatal) summary.aborted = error.message;
    }
    await sleep(PAUSE_MS);
  }
  log('selected_sync_finished', { processed: summary.processed, succeeded: summary.succeeded, failed: summary.failed });
  return summary;
};

// limit counts products that need work, so repeated runs move through the catalogue.
export const syncMany = async ({ limit = Infinity, force = false, dryRun = false } = {}) => {
  const config = getMerchantConfig();
  const summary = { dryRun, processed: 0, succeeded: 0, failed: 0, skipped: 0, aborted: null, results: [] };

  const handle = async (productId, record, step) => {
    if (step.action === 'skip') {
      summary.skipped += 1;
      if (!dryRun) await execute(productId, record, step);
      return;
    }
    summary.processed += 1;
    if (dryRun) {
      const errors = step.mapped?.errors || [];
      summary[errors.length ? 'failed' : 'succeeded'] += 1;
      summary.results.push(result(productId, step.action, { errors, warnings: step.mapped?.warnings }));
      return;
    }
    try {
      summary.results.push(await execute(productId, record, step));
      summary.succeeded += 1;
    } catch (error) {
      summary.failed += 1;
      summary.results.push(result(productId, 'failed', { code: error.code, error: error.message }));
      if (error.fatal) summary.aborted = error.message;
    }
    if (step.action !== 'invalid') await sleep(PAUSE_MS);
  };

  const done = () => summary.aborted || summary.processed >= limit;

  let lastId = null;
  while (!done()) {
    const products = await Product.find(lastId ? { _id: { $gt: lastId } } : {})
      .sort({ _id: 1 })
      .limit(BATCH_SIZE)
      .lean();
    if (products.length === 0) break;
    lastId = products.at(-1)._id;

    const records = await MerchantSync.find({ productId: { $in: products.map((p) => p._id) } }).lean();
    const byId = new Map(records.map((r) => [String(r.productId), r]));

    for (const product of products) {
      if (done()) break;
      const record = byId.get(String(product._id));
      await handle(product._id, record, plan(product, record, config, { force, explicit: false }));
    }
  }

  // Offers whose product no longer exists in the database.
  if (!done()) {
    const listed = await MerchantSync.find({ listed: true }).lean();
    const existing = new Set(
      (await Product.find({ _id: { $in: listed.map((r) => r.productId) } }).select('_id').lean()).map((p) => String(p._id))
    );
    for (const record of listed.filter((r) => !existing.has(String(r.productId)))) {
      if (done()) break;
      await handle(record.productId, record, { action: 'delete' });
    }
  }

  log('bulk_sync_finished', { dryRun, processed: summary.processed, succeeded: summary.succeeded, failed: summary.failed });
  return summary;
};

export const refreshGoogleStatus = async (productId) => {
  const record = await MerchantSync.findOne({ productId }).lean();
  if (!record?.listed) throw new MerchantError('NOT_SYNCED', 'Product has not been sent to Merchant Center');

  let processed;
  try {
    processed = await merchant.getProcessedProduct(record.offerId);
  } catch (error) {
    if (error.code !== 'NOT_FOUND') throw error;
    return { productId: String(productId), processed: false, message: 'Google is still processing it. Try again in a few minutes.' };
  }

  const googleStatus = {
    checkedAt: new Date(),
    destinations: processed.productStatus?.destinationStatuses || [],
    issues: processed.productStatus?.itemLevelIssues || [],
  };
  await MerchantSync.updateOne({ productId }, { $set: { googleStatus } });
  return { productId: String(productId), processed: true, ...googleStatus };
};

export const MERCHANT_STATES = ['Not Registered', 'Registered', 'Pending', 'Failed'];

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// One page of products with their Merchant state, for the Google Merchant admin page.
// The state is worked out in the database so filters and counts cover the whole catalogue.
export const listProductsWithState = async ({ state, search, page = 1, limit = 20 } = {}) => {
  const match = {};
  if (search) {
    const re = new RegExp(escapeRegex(search), 'i');
    match.$or = ['modelName', 'modelTitle', 'modelCode', 'brand'].map((f) => ({ [f]: re }));
  }
  const [out] = await Product.aggregate([
    { $match: match },
    { $lookup: { from: MerchantSync.collection.name, localField: '_id', foreignField: 'productId', as: 'merchant' } },
    { $addFields: { merchant: { $first: '$merchant' } } },
    {
      $addFields: {
        merchantState: {
          $switch: {
            branches: [
              { case: { $eq: ['$merchant.status', 'Failed'] }, then: 'Failed' },
              { case: { $eq: ['$merchant.listed', true] }, then: 'Registered' },
              { case: { $eq: ['$merchant.status', 'Pending'] }, then: 'Pending' },
            ],
            default: 'Not Registered',
          },
        },
      },
    },
    {
      $facet: {
        counts: [{ $group: { _id: '$merchantState', count: { $sum: 1 } } }],
        total: [...(state ? [{ $match: { merchantState: state } }] : []), { $count: 'n' }],
        items: [
          ...(state ? [{ $match: { merchantState: state } }] : []),
          { $sort: { _id: -1 } },
          { $skip: (page - 1) * limit },
          { $limit: limit },
          {
            $project: {
              modelName: 1, modelTitle: 1, modelCode: 1, brand: 1, category: 1, price: 1, isSellable: 1,
              image: { $first: '$images' },
              merchantState: 1,
              'merchant.status': 1, 'merchant.listed': 1, 'merchant.registeredAt': 1, 'merchant.lastSuccessAt': 1,
              'merchant.errorCode': 1, 'merchant.errorMessage': 1, 'merchant.warnings': 1, 'merchant.merchantProductName': 1,
            },
          },
        ],
      },
    },
  ]);
  return {
    products: out.items,
    total: out.total[0]?.n || 0,
    page,
    limit,
    counts: Object.fromEntries(MERCHANT_STATES.map((s) => [s, out.counts.find((c) => c._id === s)?.count || 0])),
  };
};

export const getSyncOverview = async ({ status, page = 1, limit = 50 } = {}) => {
  const filter = status ? { status } : {};
  const [records, total, counts, totalProducts] = await Promise.all([
    MerchantSync.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).select('-payloadHash').lean(),
    MerchantSync.countDocuments(filter),
    MerchantSync.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Product.countDocuments(),
  ]);
  return {
    totalProducts,
    counts: Object.fromEntries(counts.map((c) => [c._id, c.count])),
    total,
    page,
    limit,
    records,
  };
};

// ---------- Hooks called by the product and order controllers ----------
// They never throw: a Google problem must not break a product edit or an order.

let queue = Promise.resolve();

const enqueue = (task) => {
  queue = queue.then(task).catch((error) => log('auto_sync_failed', { code: error.code, message: error.message }));
};

const onProducts = async (ids, task) => {
  try {
    if (mongoose.connection.readyState !== 1) return;
    const productIds = [ids].flat().filter(Boolean);
    // Recorded before responding, so a later bulk run still sees it if the process stops.
    await MerchantSync.updateMany({ productId: { $in: productIds } }, { $set: { status: 'Update Required' } });
    if (process.env.MERCHANT_AUTO_SYNC === 'true') {
      productIds.forEach((id) => enqueue(() => task(id)));
    }
  } catch (error) {
    log('auto_sync_failed', { message: error.message });
  }
};

export const onProductsChanged = (ids) => onProducts(ids, (id) => syncProduct(id, { explicit: false }));

export const onProductDeleted = (id) =>
  onProducts(id, async (productId) => {
    if (await MerchantSync.exists({ productId, listed: true })) await removeProduct(productId);
  });
