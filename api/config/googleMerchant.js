// Google Merchant API configuration and authentication.
// Everything is read lazily: ES module imports run before dotenv.config() in index.js.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JWT } from 'google-auth-library';

const API_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCOPE = 'https://www.googleapis.com/auth/content';

export class MerchantError extends Error {
  constructor(code, message, { status, details, fatal = false } = {}) {
    super(message);
    this.name = 'MerchantError';
    this.code = code;
    this.status = status; // HTTP status returned by Google, if any
    this.details = details;
    this.fatal = fatal; // true = affects every product, so stop a batch
  }
}

const configError = (message) => new MerchantError('CONFIG', message, { fatal: true });

export const getMerchantConfig = () => {
  const env = process.env;
  const accountId = env.GOOGLE_MERCHANT_ACCOUNT_ID?.trim();
  if (!accountId || !/^\d+$/.test(accountId)) {
    throw configError('GOOGLE_MERCHANT_ACCOUNT_ID is missing or is not a numeric account ID');
  }

  return {
    accountId,
    storeBaseUrl: (env.STORE_BASE_URL || '').trim().replace(/\/+$/, ''),
    productPathTemplate: env.PRODUCT_PATH_TEMPLATE?.trim() || '/product/{id}',
    contentLanguage: env.MERCHANT_CONTENT_LANGUAGE?.trim() || 'en',
    feedLabel: env.MERCHANT_FEED_LABEL?.trim() || 'IN',
    currency: env.MERCHANT_CURRENCY?.trim() || 'INR',
    dataSourceId: env.MERCHANT_DATA_SOURCE_ID?.trim() || null,
    untrackedStockAvailability:
      env.MERCHANT_UNTRACKED_STOCK_AVAILABILITY === 'OUT_OF_STOCK' ? 'OUT_OF_STOCK' : 'IN_STOCK',
    autoSync: env.MERCHANT_AUTO_SYNC === 'true',
  };
};

const readKeyFile = () => {
  const configured = process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH;
  if (!configured) {
    throw configError('Set GOOGLE_SERVICE_ACCOUNT_KEY_JSON or GOOGLE_SERVICE_ACCOUNT_KEY_PATH');
  }

  const keyPath = path.resolve(API_ROOT, configured);
  if (!fs.existsSync(keyPath)) {
    throw configError(`Service account key file not found at ${configured}`);
  }
  return fs.readFileSync(keyPath, 'utf8');
};

// Hosts without the git-ignored key file (Vercel) put its contents in GOOGLE_SERVICE_ACCOUNT_KEY_JSON.
const loadCredentials = () => {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_KEY_JSON?.trim() || readKeyFile();

  let key;
  try {
    key = JSON.parse(raw);
  } catch {
    // The parse error is dropped on purpose: it can quote file contents.
    throw configError('Service account key is not valid JSON');
  }
  if (key?.type !== 'service_account' || !key.client_email || !key.private_key) {
    throw configError('Not a service account key (type, client_email, private_key required)');
  }
  return key;
};

let cachedClient = null;

export const getMerchantAuthClient = () => {
  if (!cachedClient) {
    const key = loadCredentials();
    const client = new JWT({ email: key.client_email, key: key.private_key, scopes: [SCOPE] });
    cachedClient = { client, serviceAccountEmail: key.client_email };
  }
  return cachedClient;
};
