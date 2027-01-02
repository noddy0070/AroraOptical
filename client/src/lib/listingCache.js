// In-memory cache of listing pages, keyed by every request parameter (page, size, filters,
// sort, search, stock). Kept briefly: price and stock must not be shown stale for long.
// Framework-free so it can be unit tested without axios / Vite.

export const LISTING_TTL_MS = 60 * 1000;

const stable = (params) => JSON.stringify(Object.keys(params).sort().map((name) => [name, params[name]]));
const keyOf = ({ url, params }) => `${url} ${stable(params)}`;
// Everything but the page number: requests sharing it belong to the same listing.
const listingOf = ({ url, params }) => `${url} ${stable({ ...params, page: undefined })}`;

export function createListingCache({ fetchPage, ttl = LISTING_TTL_MS, max = 50, now = () => Date.now() }) {
  const entries = new Map(); // key -> { data, addedAt }, oldest first
  const pending = new Map(); // key -> { promise, controller, listing }
  let generation = 0; // raised by clear, to discard replies requested before it

  // The cached reply, or undefined.
  const peek = (request) => {
    const entry = entries.get(keyOf(request));
    return entry && now() - entry.addedAt < ttl ? entry.data : undefined;
  };

  const load = (request) => {
    const cached = peek(request);
    if (cached !== undefined) return Promise.resolve(cached);
    const key = keyOf(request);
    if (pending.has(key)) return pending.get(key).promise;

    const controller = new AbortController();
    const requested = generation;
    const job = { controller, listing: listingOf(request) };
    job.promise = (async () => {
      try {
        const data = await fetchPage(request.url, request.params, controller.signal);
        if (requested === generation) {
          entries.delete(key);
          entries.set(key, { data, addedAt: now() });
          if (entries.size > max) entries.delete(entries.keys().next().value);
        }
        return data;
      } finally {
        if (pending.get(key) === job) pending.delete(key);
      }
    })();
    pending.set(key, job);
    return job.promise;
  };

  // Cancels requests still running for any other listing (old filters, search or sort).
  const retain = (request) => {
    const listing = listingOf(request);
    for (const [key, job] of pending) {
      if (job.listing !== listing) {
        pending.delete(key);
        job.controller.abort();
      }
    }
  };

  const clear = () => {
    generation += 1;
    entries.clear();
    pending.clear();
  };

  return { peek, load, retain, clear };
}
