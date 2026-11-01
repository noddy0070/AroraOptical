import { api } from './axios';
import { createProductStore } from './productStore';

const productStore = createProductStore({
  fetchProduct: async (id) => (await api.get(`/api/product/${id}`)).data,
});

export const { getProduct, getProducts, invalidate, clear } = productStore;
export default productStore;
