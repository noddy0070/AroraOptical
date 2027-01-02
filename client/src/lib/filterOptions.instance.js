import { api } from './axios';
import { createFilterOptionsStore } from './filterOptionsStore';

const filterOptionsStore = createFilterOptionsStore({
  fetchOptions: async () => (await api.get('/api/product/filter-options')).data?.options,
  // resolved on each use: merely touching window.localStorage throws when storage is disabled
  storage: {
    getItem: (key) => window.localStorage.getItem(key),
    setItem: (key, value) => window.localStorage.setItem(key, value),
    removeItem: (key) => window.localStorage.removeItem(key),
  },
});

export const invalidateFilterOptions = filterOptionsStore.invalidate;
export default filterOptionsStore;
