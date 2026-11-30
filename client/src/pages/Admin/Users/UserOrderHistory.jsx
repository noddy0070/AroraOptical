import { useEffect, useState } from 'react';
import { api } from '@/lib/axios';
import PropTypes from 'prop-types';

const formatDate = (date) => (
  date ? new Date(date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—'
);

const formatPrice = (amount) => (
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(amount ?? 0)
);

const productName = (item) => (
  item.productSnapshot?.modelName ||
  item.productId?.modelName ||
  item.productSnapshot?.modelTitle ||
  item.productId?.modelTitle ||
  item.productSnapshot?.modelCode ||
  item.productId?.modelCode ||
  'Product'
);

const OrderDetailsModal = ({ order, onClose }) => (
  <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6">
    <button className="absolute inset-0 bg-black/50" onClick={onClose} aria-label="Close order details" />
    <div className="relative w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-xl bg-white shadow-2xl">
      <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-gray-100 bg-white px-5 py-4">
        <div>
          <h3 className="font-bold text-gray-900">Order #{String(order._id).slice(-8)}</h3>
          <p className="mt-1 break-all text-[11px] text-gray-400">Order ID: {order._id}</p>
          <p className="mt-1 text-xs text-gray-500">{formatDate(order.orderDate || order.createdAt)}</p>
        </div>
        <button onClick={onClose} className="rounded-lg px-3 py-1 text-sm text-gray-500 hover:bg-gray-100">Close</button>
      </div>

      <div className="space-y-5 p-5 text-sm">
        <section>
          <h4 className="mb-3 font-semibold text-gray-800">Products</h4>
          <div className="space-y-3">
            {(order.products || []).map((item, index) => {
              const image = item.productSnapshot?.images?.[0] || item.productId?.images?.[0];
              return (
                <div key={`${item.productId?._id || 'item'}-${index}`} className="flex items-center gap-3 rounded-lg border border-gray-100 p-3">
                  {image ? <img src={image} alt="" className="h-14 w-14 rounded-md object-cover" /> : <div className="h-14 w-14 rounded-md bg-gray-100" />}
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-gray-800">{productName(item)}</p>
                    <p className="text-xs text-gray-500">Qty {item.quantity} × {formatPrice(item.price)}</p>
                  </div>
                  <p className="shrink-0 font-semibold text-gray-800">{formatPrice((item.price || 0) * (item.quantity || 0))}</p>
                </div>
              );
            })}
          </div>
        </section>

        <div className="grid gap-5 sm:grid-cols-2">
          <section>
            <h4 className="mb-2 font-semibold text-gray-800">Payment</h4>
            <div className="space-y-1 text-gray-600">
              <p>Method: {order.paymentDetails?.method || '—'}</p>
              <p>Status: {order.paymentDetails?.status || '—'}</p>
              {order.paymentDetails?.transactionId && <p className="break-all">Transaction: {order.paymentDetails.transactionId}</p>}
            </div>
          </section>
          <section>
            <h4 className="mb-2 font-semibold text-gray-800">Shipping address</h4>
            <div className="space-y-1 text-gray-600">
              <p>{order.shippingAddress?.fullName || '—'}</p>
              <p>{[order.shippingAddress?.flat, order.shippingAddress?.area].filter(Boolean).join(', ') || '—'}</p>
              <p>{[order.shippingAddress?.city, order.shippingAddress?.state, order.shippingAddress?.pincode].filter(Boolean).join(', ')}</p>
              <p>{order.shippingAddress?.mobileNumber || '—'}</p>
              <p>{order.shippingAddress?.email || '—'}</p>
            </div>
          </section>
        </div>

        <section>
          <h4 className="mb-2 font-semibold text-gray-800">Delivery</h4>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-gray-600">
            <span>Order status: {order.status || '—'}</span>
            <span>Carrier: {order.shippingDetails?.carrier || '—'}</span>
            <span>Shipping status: {order.shippingDetails?.status || '—'}</span>
            <span>Tracking number: {order.shippingDetails?.waybill || '—'}</span>
          </div>
        </section>

        <section className="ml-auto max-w-sm space-y-1 border-t border-gray-100 pt-3 text-gray-600">
          <div className="flex justify-between"><span>Subtotal</span><span>{formatPrice(order.totalPrice)}</span></div>
          <div className="flex justify-between"><span>Tax</span><span>{formatPrice(order.taxAmount)}</span></div>
          <div className="flex justify-between"><span>Shipping</span><span>{formatPrice(order.deliveryCharges)}</span></div>
          {order.codCharges > 0 && <div className="flex justify-between"><span>COD charge</span><span>{formatPrice(order.codCharges)}</span></div>}
          {order.discountAmount > 0 && <div className="flex justify-between text-emerald-700"><span>Discount</span><span>−{formatPrice(order.discountAmount)}</span></div>}
          <div className="flex justify-between border-t border-gray-100 pt-2 font-bold text-gray-900"><span>Final amount</span><span>{formatPrice(order.finalAmount)}</span></div>
        </section>
      </div>
    </div>
  </div>
);

OrderDetailsModal.propTypes = {
  order: PropTypes.object.isRequired,
  onClose: PropTypes.func.isRequired,
};

export default function UserOrderHistory({ userId }) {
  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({ currentPage: 1, totalPages: 0, totalOrders: 0, limit: 10 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);

  useEffect(() => {
    setPage(1);
    setSelectedOrder(null);
  }, [userId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api.get(`/api/admin/users/${userId}/orders`, { params: { page, limit: 10 } })
      .then(({ data }) => {
        if (!active) return;
        setOrders(data.data?.orders || []);
        setPagination(data.data?.pagination || { currentPage: 1, totalPages: 0, totalOrders: 0, limit: 10 });
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Could not load this user’s orders.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [userId, page]);

  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-400">Order History</h4>
        <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-600">{pagination.totalOrders} orders</span>
      </div>

      {loading ? (
        <div className="space-y-2" aria-label="Loading order history">
          {[0, 1, 2].map((item) => <div key={item} className="h-16 animate-pulse rounded-lg bg-gray-100" />)}
        </div>
      ) : error ? (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>
      ) : orders.length === 0 ? (
        <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-500">This user has no orders yet.</p>
      ) : (
        <>
          <div className="space-y-2">
            {orders.map((order) => (
              <article key={order._id} className="rounded-lg border border-gray-100 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-gray-800">#{String(order._id).slice(-8)} <span className="font-normal text-gray-500">· {order.status}</span></p>
                    <p className="mt-1 text-xs text-gray-500">{formatDate(order.orderDate || order.createdAt)}</p>
                  </div>
                  <p className="font-semibold text-gray-900">{formatPrice(order.finalAmount)}</p>
                </div>
                <p className="mt-2 line-clamp-2 text-xs text-gray-600">
                  {(order.products || []).map((item) => `${productName(item)} × ${item.quantity}`).join(', ')}
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
                  <span>{order.paymentDetails?.method || '—'} · Payment {order.paymentDetails?.status || '—'}</span>
                  <span>Shipping: {order.shippingDetails?.status || '—'}</span>
                  <button onClick={() => setSelectedOrder(order)} className="font-semibold text-indigo-600 hover:text-indigo-800">View Details</button>
                </div>
              </article>
            ))}
          </div>

          {pagination.totalPages > 1 && (
            <div className="mt-3 flex items-center justify-between text-xs text-gray-500">
              <span>Page {pagination.currentPage} of {pagination.totalPages}</span>
              <div className="flex gap-2">
                <button onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1} className="rounded border border-gray-200 px-3 py-1 disabled:opacity-40">Previous</button>
                <button onClick={() => setPage((current) => Math.min(pagination.totalPages, current + 1))} disabled={page >= pagination.totalPages} className="rounded border border-gray-200 px-3 py-1 disabled:opacity-40">Next</button>
              </div>
            </div>
          )}
        </>
      )}

      {selectedOrder && <OrderDetailsModal order={selectedOrder} onClose={() => setSelectedOrder(null)} />}
    </section>
  );
}

UserOrderHistory.propTypes = {
  userId: PropTypes.string.isRequired,
};
