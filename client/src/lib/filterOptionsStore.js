// Filter options cached in localStorage and shared by every listing page.
// Framework-free so it can be unit tested without axios / Vite.

export const FILTER_OPTIONS_KEY = 'arora_opticals_filter_options';
export const FILTER_OPTIONS_TTL_MS = 60 * 60 * 1000;
const CACHE_VERSION = 2; // bump when the shape of the options changes
const LISTS = ['category', 'price', 'gender', 'brand', 'shape', 'frameType', 'material', 'color', 'size'];

const isOptions = (data) =>
  LISTS.every((list) => Array.isArray(data?.[list]) && data[list].every((value) => typeof value === 'string'));

export function createFilterOptionsStore({ fetchOptions, storage, ttl = FILTER_OPTIONS_TTL_MS, now = () => Date.now() }) {
  let entry = null; // { version, fetchedAt, data }
  let parsedRaw = null; // the stored string `entry` came from, so it is parsed only once
  let inFlight = null;
  let generation = 0; // raised by invalidate, to discard replies requested before it

  // Storage is re-read so that a change made in another tab is picked up.
  const read = () => {
    let raw;
    try {
      raw = storage.getItem(FILTER_OPTIONS_KEY);
    } catch {
      return entry; // storage blocked: memory only
    }
    if (raw === null) return entry && parsedRaw === null ? entry : null;
    if (raw !== parsedRaw) {
      parsedRaw = raw;
      try {
        const saved = JSON.parse(raw);
        entry = saved?.version === CACHE_VERSION && isOptions(saved.data) ? saved : null;
      } catch {
        entry = null;
      }
    }
    return entry;
  };

  const write = (data) => {
    entry = { version: CACHE_VERSION, fetchedAt: now(), data };
    const raw = JSON.stringify(entry);
    try {
      storage.setItem(FILTER_OPTIONS_KEY, raw);
      parsedRaw = raw;
    } catch {
      parsedRaw = null; // full or blocked: keep the copy in memory
    }
  };

  // The saved options, even if expired, or null.
  const peek = () => read()?.data ?? null;

  const load = () => {
    const saved = read();
    if (saved && now() - saved.fetchedAt < ttl) return Promise.resolve(saved.data);
    if (inFlight) return inFlight;

    const requested = generation;
    const request = (async () => {
      try {
        const data = await fetchOptions();
        if (!isOptions(data)) throw new Error('Malformed filter options response');
        if (requested === generation) write(data);
        return data;
      } catch (error) {
        const stale = peek();
        if (stale) return stale;
        throw error;
      } finally {
        if (inFlight === request) inFlight = null;
      }
    })();
    inFlight = request;
    return request;
  };

  const invalidate = () => {
    generation += 1;
    entry = null;
    parsedRaw = null;
    inFlight = null;
    try {
      storage.removeItem(FILTER_OPTIONS_KEY);
    } catch {
      // storage blocked: the memory copy is already gone
    }
  };

  return { peek, load, invalidate };
}
