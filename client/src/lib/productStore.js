// In-memory read-through cache for product details, keyed by product ID.
// Framework-free so it can be unit tested without axios / Vite.

export const PRODUCT_CACHE_TTL_MS = 5 * 60 * 1000;

export function createProductStore({
  fetchProduct,
  ttl = PRODUCT_CACHE_TTL_MS,
  now = () => Date.now(),
  log = (msg) => { if (import.meta.env?.DEV) console.log(msg); },
}) {
  // id -> { data, addedAt, timer }
  const store = new Map();
  // id -> Promise, so concurrent requests for the same product share one call
  const inFlight = new Map();

  const remove = (id) => {
    const entry = store.get(id);
    if (!entry) return;
    clearTimeout(entry.timer);
    store.delete(id);
  };

  // One timer per entry: each product expires exactly `ttl` after it was added,
  // and a re-fetch simply replaces the entry (and its timer). A periodic sweep
  // would delete entries late by up to a sweep interval and keep running when
  // the store is empty.
  const put = (id, data) => {
    remove(id); // resets the timer if the id was already present
    const timer = setTimeout(() => remove(id), ttl);
    timer.unref?.(); // don't keep a Node process alive (no-op in browsers)
    store.set(id, { data, addedAt: now(), timer });
  };

  const readFresh = (id) => {
    const entry = store.get(id);
    if (!entry) return undefined;
    if (now() - entry.addedAt >= ttl) {
      remove(id); // expired but the timer hasn't fired yet
      return undefined;
    }
    return entry.data;
  };

  const getProduct = async (id) => {
    const cached = readFresh(id);
    if (cached !== undefined) {
      log(`[product-store] cache hit: ${id}`);
      return cached;
    }
    if (inFlight.has(id)) return inFlight.get(id);

    log(`[product-store] cache miss / fetching: ${id}`);
    const promise = (async () => {
      try {
        const data = await fetchProduct(id);
        put(id, data); // only successful fetches are stored
        return data;
      } finally {
        inFlight.delete(id);
      }
    })();
    inFlight.set(id, promise);
    return promise;
  };

  // Only IDs missing from the cache hit the network; results keep input order.
  const getProducts = (ids) => Promise.all(ids.map(getProduct));

  const invalidate = (id) => remove(id);

  const clear = () => {
    for (const entry of store.values()) clearTimeout(entry.timer);
    store.clear();
  };

  return { getProduct, getProducts, invalidate, clear, _size: () => store.size, _has: (id) => store.has(id) };
}
