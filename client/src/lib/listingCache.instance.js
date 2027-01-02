import { api } from './axios';
import { createListingCache } from './listingCache';

const listingCache = createListingCache({
  fetchPage: async (url, params, signal) => {
    const { data } = await api.get(url, { params, signal });
    if (!data?.success || !data.pagination) throw new Error('Unexpected listing response');
    return data;
  },
});

// A change made from this tab (product added, edited, deleted; order placed) makes the cached
// pages wrong. Changes made elsewhere are picked up when a page expires.
const CHANGES_LISTINGS = /\/api\/(product|admin|order)\b/;
const READ_ONLY = /\/api\/product\/get-color/;

api.interceptors.response.use((response) => {
  const { method, url = '' } = response.config;
  if (method !== 'get' && CHANGES_LISTINGS.test(url) && !READ_ONLY.test(url)) listingCache.clear();
  return response;
});

export default listingCache;
