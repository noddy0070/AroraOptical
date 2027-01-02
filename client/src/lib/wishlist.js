import { api } from './axios';

const inFlight = new Map(); // userId -> Promise

// Every product card asks whether it is wishlisted; cards mounting together share one request.
export default function fetchWishlist(userId) {
  if (!inFlight.has(userId)) {
    inFlight.set(userId, api.get(`/api/user/wishlist/${userId}`).finally(() => inFlight.delete(userId)));
  }
  return inFlight.get(userId);
}
