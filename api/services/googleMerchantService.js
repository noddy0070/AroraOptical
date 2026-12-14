// Merchant API v1 calls only. No database access here.
import { getMerchantAuthClient, getMerchantConfig, MerchantError } from '../config/googleMerchant.js';

const BASE_URL = 'https://merchantapi.googleapis.com';
const DATA_SOURCE_NAME = 'Arora Optical API feed';
const MAX_ATTEMPTS = 5;
const RETRY_STATUSES = new Set([408, 429, 500, 502, 503, 504]);
const RETRY_NETWORK_CODES = new Set(['ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED', 'EAI_AGAIN', 'ENOTFOUND', 'EPIPE']);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isTransient = (error) =>
  RETRY_STATUSES.has(error.response?.status) ||
  (!error.response && (RETRY_NETWORK_CODES.has(error.code) || error.name === 'AbortError' || error.name === 'TimeoutError'));

// Turns a gaxios error into a MerchantError without carrying request headers (they hold the token).
export const toMerchantError = (error) => {
  if (error instanceof MerchantError) return error;

  const status = error.response?.status;
  const body = error.response?.data?.error;
  const message = body?.message || error.response?.data?.error_description || error.message;
  const details = body?.details;
  const make = (code, text, fatal = false) => new MerchantError(code, text, { status, details, fatal });

  if (/invalid_grant|invalid jwt|DECODER routines|PEM/i.test(`${error.response?.data?.error} ${message}`)) {
    return make('INVALID_CREDENTIALS', `Google rejected the service account key: ${message}`, true);
  }
  if (/not registered/i.test(message)) {
    return make('GCP_NOT_REGISTERED', `Google Cloud project is not registered with this Merchant account: ${message}`, true);
  }
  if (status === 401 || status === 403) {
    return make('PERMISSION_DENIED', `Service account has no permission: ${message}`, true);
  }
  if (status === 404) return make('NOT_FOUND', message);
  if (status === 409) return make('CONFLICT', message);
  if (status === 429) return make('QUOTA_EXCEEDED', `API quota or rate limit exceeded: ${message}`, true);
  if (status === 400) {
    const fields = (details || [])
      .flatMap((d) => d.fieldViolations || [])
      .map((v) => `${v.field}: ${v.description}`)
      .join('; ');
    return make('VALIDATION', fields ? `${message} (${fields})` : message);
  }
  if (status >= 500) return make('GOOGLE_SERVER_ERROR', message);
  return make('NETWORK', `Could not reach Google: ${message}`);
};

export const merchantRequest = async (method, path, { params, data } = {}) => {
  const { client } = getMerchantAuthClient();

  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await client.request({
        url: `${BASE_URL}/${path}`,
        method,
        params,
        data,
        timeout: 20000,
        retry: false, // retries are handled here
      });
      return response.data;
    } catch (error) {
      if (attempt >= MAX_ATTEMPTS || !isTransient(error)) throw toMerchantError(error);
      const delay = 2 ** (attempt - 1) * 1000 + Math.random() * 500;
      console.warn(JSON.stringify({
        scope: 'merchant', event: 'retry', method, path, attempt,
        status: error.response?.status || error.code, delayMs: Math.round(delay),
      }));
      await sleep(delay);
    }
  }
};

const account = () => `accounts/${getMerchantConfig().accountId}`;

export const listDataSources = async () => {
  const sources = [];
  let pageToken;
  do {
    const page = await merchantRequest('GET', `datasources/v1/${account()}/dataSources`, {
      params: { pageSize: 100, pageToken },
    });
    sources.push(...(page.dataSources || []));
    pageToken = page.nextPageToken;
  } while (pageToken);
  return sources;
};

let cachedDataSource = null;

// Products can only be written to an API-type primary data source.
export const resolveDataSource = async () => {
  const config = getMerchantConfig();
  if (config.dataSourceId) return `accounts/${config.accountId}/dataSources/${config.dataSourceId}`;
  if (cachedDataSource) return cachedDataSource;

  const existing = (await listDataSources()).find(
    (s) => s.input === 'API' && s.primaryProductDataSource && s.displayName === DATA_SOURCE_NAME
  );
  const source =
    existing ||
    (await merchantRequest('POST', `datasources/v1/${account()}/dataSources`, {
      data: {
        displayName: DATA_SOURCE_NAME,
        primaryProductDataSource: {
          contentLanguage: config.contentLanguage,
          feedLabel: config.feedLabel,
          countries: ['IN'],
        },
      },
    }));
  cachedDataSource = source.name;
  return cachedDataSource;
};

const productKey = (offerId) => {
  const { contentLanguage, feedLabel } = getMerchantConfig();
  return `${contentLanguage}~${feedLabel}~${offerId}`;
};

// insert creates the offer, or fully replaces it if the offerId already exists.
export const insertProductInput = async (productInput) => {
  const result = await merchantRequest('POST', `products/v1/${account()}/productInputs:insert`, {
    params: { dataSource: await resolveDataSource() },
    data: productInput,
  });
  if (!result?.name) throw new MerchantError('BAD_RESPONSE', 'Merchant API did not return a product name');
  return result;
};

export const deleteProductInput = async (offerId) => {
  try {
    await merchantRequest('DELETE', `products/v1/${account()}/productInputs/${productKey(offerId)}`, {
      params: { dataSource: await resolveDataSource() },
    });
  } catch (error) {
    if (error.code !== 'NOT_FOUND') throw error; // already gone
  }
};

// The processed product, including approval status and item-level issues.
export const getProcessedProduct = (offerId) =>
  merchantRequest('GET', `products/v1/${account()}/products/${productKey(offerId)}`);

export const verifyConnection = async () => {
  const checks = [];
  let serviceAccountEmail = null;

  const run = async (name, required, fn) => {
    try {
      checks.push({ name, required, ok: true, info: await fn() });
      return true;
    } catch (error) {
      const { code, message } = toMerchantError(error);
      checks.push({ name, required, ok: false, code, message });
      return false;
    }
  };

  const authenticated = await run('authentication', true, async () => {
    const auth = getMerchantAuthClient();
    serviceAccountEmail = auth.serviceAccountEmail;
    await auth.client.getAccessToken();
    return 'Access token issued';
  });

  const hasAccess = authenticated && (await run('accountAccess', true, async () => {
    const data = await merchantRequest('GET', `accounts/v1/${account()}`);
    return { accountName: data.accountName, languageCode: data.languageCode, timeZone: data.timeZone?.id };
  }));

  if (hasAccess) {
    await run('developerRegistration', true, async () => {
      const data = await merchantRequest('GET', `accounts/v1/${account()}/developerRegistration`);
      return { gcpIds: data.gcpIds || [] };
    });
    await run('websiteClaim', false, async () => {
      const data = await merchantRequest('GET', `accounts/v1/${account()}/homepage`);
      return { uri: data.uri, claimed: Boolean(data.claimed) };
    });
    await run('dataSources', true, async () =>
      (await listDataSources()).map((s) => ({ name: s.name, displayName: s.displayName, input: s.input }))
    );
  }

  return {
    ok: hasAccess && checks.every((c) => c.ok || !c.required),
    accountId: getMerchantConfig().accountId,
    serviceAccountEmail,
    checks,
  };
};
