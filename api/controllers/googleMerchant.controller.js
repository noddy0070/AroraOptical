import mongoose from 'mongoose';
import { SYNC_STATUSES } from '../models/merchantSync.model.js';
import { toMerchantError, verifyConnection } from '../services/googleMerchantService.js';
import * as sync from '../services/merchantSyncService.js';
import { parsePagination } from '../utils/pagination.js';

// Google's 401/403 are not forwarded: the client would read them as the admin's own session failing.
const HTTP_BY_CODE = {
  CONFIG: 500,
  PRODUCT_NOT_FOUND: 404,
  NOT_SYNCED: 404,
  INVALID_PRODUCT: 422,
  IN_PROGRESS: 409,
  VALIDATION: 422,
  CONFLICT: 409,
  QUOTA_EXCEEDED: 429,
};

const handle = (fn) => async (req, res, next) => {
  try {
    res.json({ success: true, ...(await fn(req)) });
  } catch (error) {
    if (error.name !== 'MerchantError') return next(error);
    res.status(HTTP_BY_CODE[error.code] || 502).json({ success: false, code: error.code, message: error.message });
  }
};

const badRequest = (message) => Object.assign(new Error(message), { statusCode: 400 });

const requireId = (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) throw badRequest('A valid product ID is required');
  return id;
};

export const checkConnection = async (req, res, next) => {
  try {
    const report = await verifyConnection();
    res.status(report.ok ? 200 : 502).json({ success: report.ok, ...report });
  } catch (error) {
    const { code, message } = toMerchantError(error);
    res.status(HTTP_BY_CODE[code] || 502).json({ success: false, code, message });
  }
};

export const syncOne = handle(async (req) => ({
  result: await sync.syncProduct(requireId(req.body?.productId)),
}));

export const updateOne = handle(async (req) => ({
  result: await sync.syncProduct(requireId(req.params.id), { force: true }),
}));

export const removeOne = handle(async (req) => ({
  result: await sync.removeProduct(requireId(req.params.id), { exclude: true }),
}));

const MAX_SELECTED = 50;

export const syncSelected = handle(async (req) => {
  const { productIds, force } = req.body || {};
  if (!Array.isArray(productIds) || productIds.length === 0 || productIds.length > MAX_SELECTED) {
    throw badRequest(`productIds must be a list of 1 to ${MAX_SELECTED} product IDs`);
  }
  productIds.forEach((id) => requireId(id));
  return sync.syncProducts(productIds, { force: force === true });
});

export const listProducts = handle(async (req) => {
  const { state, search } = req.query;
  if (state && !sync.MERCHANT_STATES.includes(state)) throw badRequest(`state must be one of: ${sync.MERCHANT_STATES.join(', ')}`);
  const { page, limit } = parsePagination(req.query.page, req.query.limit) || { page: 1, limit: 20 };
  return sync.listProductsWithState({ state, search: String(search || '').trim().slice(0, 100), page, limit });
});

// An explicit limit or all:true is required, so the whole catalogue is never sent by accident.
export const syncAll = handle(async (req) => {
  const { limit, all, force, dryRun } = req.body || {};
  if (all !== true && !(Number.isInteger(limit) && limit > 0)) {
    throw badRequest('Send {"limit": <number>} or {"all": true}');
  }
  return sync.syncMany({ limit: all === true ? Infinity : limit, force: force === true, dryRun: dryRun === true });
});

export const getStatus = handle(async (req) => {
  const { status } = req.query;
  if (status && !SYNC_STATUSES.includes(status)) throw badRequest(`status must be one of: ${SYNC_STATUSES.join(', ')}`);
  const { page, limit } = parsePagination(req.query.page, req.query.limit) || { page: 1, limit: 50 };
  return sync.getSyncOverview({ status, page, limit });
});

export const getGoogleStatus = handle(async (req) => sync.refreshGoogleStatus(requireId(req.params.id)));
