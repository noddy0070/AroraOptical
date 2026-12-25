import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/axios';
import { toast } from 'react-toastify';
import { formatINR } from '@/components/IntToPrice';

const PAGE_SIZE = 20;
const BULK_CHUNK = 10; // products per request, so progress can be shown
const REQUEST_TIMEOUT = 30000;

const STATE_STYLES = {
  'Registered':     'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  'Not Registered': 'bg-gray-100 text-gray-600 ring-1 ring-gray-200',
  'Pending':        'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
  'Failed':         'bg-red-50 text-red-600 ring-1 ring-red-200',
};

const FILTERS = [
  ['', 'All'],
  ['Registered', 'Registered'],
  ['Not Registered', 'Not registered'],
  ['Failed', 'Failed'],
];

const fmtDate = (d) =>
  d ? new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
const errorText = (e, fallback) => e?.response?.data?.message || fallback;

const GoogleMerchant = () => {
  const [products, setProducts] = useState([]);
  const [total, setTotal]       = useState(0);
  const [counts, setCounts]     = useState({});
  const [loading, setLoading]   = useState(true);
  const [loadError, setLoadError] = useState('');
  const [page, setPage]         = useState(1);
  const [state, setState]       = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch]     = useState('');

  const [busyIds, setBusyIds]   = useState(new Set()); // registrations in flight from this page
  const [selected, setSelected] = useState(new Map());  // id -> name, kept across pages
  const [confirmBulk, setConfirmBulk] = useState(false);
  const [progress, setProgress] = useState(null);       // { done, total, failed }
  const [report, setReport]     = useState(null);       // result of the last bulk run

  const requestSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setLoadError('');
    try {
      const { data } = await api.get('/api/merchant/products', {
        params: { page, limit: PAGE_SIZE, state: state || undefined, search: search || undefined },
        timeout: REQUEST_TIMEOUT,
      });
      if (seq !== requestSeq.current) return; // a newer request replaced this one
      setProducts(data.products ?? []);
      setTotal(data.total ?? 0);
      setCounts(data.counts ?? {});
    } catch (e) {
      if (seq !== requestSeq.current) return;
      setLoadError(errorText(e, e.code === 'ECONNABORTED' ? 'The server took too long to respond.' : 'Could not load products.'));
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [page, state, search]);

  useEffect(() => { load(); }, [load]);

  // wait for a pause in typing before searching
  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  const setBusy = (ids, on) =>
    setBusyIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });

  const registerOne = async (product) => {
    if (busyIds.has(product._id)) return;
    setBusy([product._id], true);
    try {
      const { data } = await api.post('/api/merchant/products/sync', { productId: product._id }, { timeout: 120000 });
      if (data.result?.action === 'skipped') toast.info(`${product.modelName}: ${data.result.reason}`);
      else toast.success(`${product.modelName} registered on Google Merchant`);
    } catch (e) {
      toast.error(`${product.modelName}: ${errorText(e, 'Registration failed')}`);
    } finally {
      setBusy([product._id], false);
      load(); // shows the saved result, success or failure
    }
  };

  const registerSelected = async () => {
    setConfirmBulk(false);
    const entries = [...selected.entries()];
    const ids = entries.map(([id]) => id);
    const names = new Map(entries);
    const result = { succeeded: 0, skipped: 0, failures: [], aborted: null, sent: new Set() };

    setReport(null);
    setProgress({ done: 0, total: ids.length, failed: 0 });
    setBusy(ids, true);

    for (let i = 0; i < ids.length && !result.aborted; i += BULK_CHUNK) {
      const chunk = ids.slice(i, i + BULK_CHUNK);
      chunk.forEach((id) => result.sent.add(id));
      try {
        const { data } = await api.post('/api/merchant/products/sync-selected', { productIds: chunk }, { timeout: 300000 });
        result.succeeded += data.succeeded;
        result.skipped += data.skipped;
        data.results
          .filter((r) => r.action === 'failed' || r.action === 'not_attempted')
          .forEach((r) => result.failures.push({ id: r.productId, name: names.get(r.productId), error: r.error }));
        if (data.aborted) result.aborted = data.aborted;
      } catch (e) {
        // the whole request failed (network, session): report the chunk and stop
        chunk.forEach((id) => result.failures.push({ id, name: names.get(id), error: errorText(e, 'Request failed') }));
        result.aborted = errorText(e, 'Request failed');
      }
      setBusy(chunk, false);
      setProgress({ done: Math.min(i + BULK_CHUNK, ids.length), total: ids.length, failed: result.failures.length });
    }

    // products never sent because the run stopped early
    if (result.aborted) {
      const reported = new Set(result.failures.map((f) => f.id));
      ids.filter((id) => !result.sent.has(id) && !reported.has(id))
        .forEach((id) => result.failures.push({ id, name: names.get(id), error: 'Not attempted' }));
    }
    setBusy(ids, false);
    setProgress(null);
    setReport(result);
    // leave only the failures selected, so they can be retried in one click
    setSelected(new Map(result.failures.map((f) => [f.id, f.name || f.id])));
    if (result.failures.length) toast.warn(`${result.succeeded} registered, ${result.failures.length} failed`);
    else toast.success(`${result.succeeded + result.skipped} products processed`);
    load();
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const bulkRunning = progress !== null;
  const allOnPageSelected = products.length > 0 && products.every((p) => selected.has(p._id));

  const toggleOne = (p) =>
    setSelected((prev) => {
      const next = new Map(prev);
      next.has(p._id) ? next.delete(p._id) : next.set(p._id, p.modelName);
      return next;
    });

  const toggleAllOnPage = () =>
    setSelected((prev) => {
      const next = new Map(prev);
      products.forEach((p) => (allOnPageSelected ? next.delete(p._id) : next.set(p._id, p.modelName)));
      return next;
    });

  const changeFilter = (value) => { setState(value); setPage(1); };
  const countFor = (value) =>
    value ? counts[value] ?? 0 : Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div className="min-h-screen bg-gray-50/60 p-4 sm:p-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Google Merchant</h1>
          <p className="text-sm text-gray-500 mt-0.5">Register products so they can appear in Google Shopping.</p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 shadow-sm transition-colors disabled:opacity-50"
        >
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm mb-4 px-4 py-3 flex items-center gap-4 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          {FILTERS.map(([value, label]) => (
            <button
              key={label}
              onClick={() => changeFilter(value)}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                state === value ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {label} <span className="opacity-70">({countFor(value)})</span>
            </button>
          ))}
        </div>
        <input
          type="text"
          placeholder="Search name, brand, model…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="ml-auto px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-900 w-full sm:w-56"
        />
      </div>

      {/* Bulk bar */}
      {(selected.size > 0 || progress) && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm mb-4 px-4 py-3 flex items-center gap-3 flex-wrap">
          {progress ? (
            <div className="flex-1 min-w-[12rem]">
              <p className="text-sm font-medium text-gray-700 mb-1.5">
                Registering {progress.done} of {progress.total}
                {progress.failed > 0 && <span className="text-red-600"> · {progress.failed} failed</span>}
              </p>
              <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                <div className="h-full bg-gray-900 transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
              </div>
            </div>
          ) : (
            <>
              <span className="text-sm font-medium text-gray-700">{selected.size} selected</span>
              <button onClick={() => setSelected(new Map())} className="text-xs font-semibold text-gray-500 hover:text-gray-800">Clear</button>
              <button
                onClick={() => setConfirmBulk(true)}
                className="ml-auto px-4 py-2 bg-gray-900 text-white rounded-lg text-sm font-medium hover:bg-gray-800 shadow-sm transition-colors"
              >
                Register Selected on Google Merchant
              </button>
            </>
          )}
        </div>
      )}

      {/* Bulk result */}
      {report && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm mb-4 px-4 py-3 text-sm">
          <div className="flex items-start justify-between gap-3">
            <p className="font-medium text-gray-800">
              {report.succeeded} registered{report.skipped > 0 && `, ${report.skipped} already up to date`}
              {report.failures.length > 0 && <span className="text-red-600">, {report.failures.length} failed</span>}
            </p>
            <button onClick={() => setReport(null)} className="text-gray-400 hover:text-gray-700" aria-label="Dismiss">✕</button>
          </div>
          {report.aborted && <p className="text-red-600 text-xs mt-1">Stopped early: {report.aborted}</p>}
          {report.failures.length > 0 && (
            <ul className="mt-2 max-h-40 overflow-y-auto text-xs text-gray-600 space-y-1">
              {report.failures.map((f) => (
                <li key={f.id}><span className="font-semibold text-gray-800">{f.name || f.id}</span>: {f.error}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        {loading && products.length === 0 ? (
          <div className="flex justify-center items-center h-64">
            <div className="w-8 h-8 border-2 border-gray-900 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center justify-center h-48 gap-3 text-center px-4">
            <p className="text-sm font-medium text-red-600">{loadError}</p>
            <button onClick={load} className="px-4 py-2 bg-gray-900 text-white rounded-lg text-sm font-medium hover:bg-gray-800">
              Try again
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-gray-400 gap-2">
            <span className="text-4xl">📦</span>
            <p className="text-sm font-medium">No products found</p>
          </div>
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/70">
                  <th className="pl-5 pr-2 py-3.5 w-8">
                    <input
                      type="checkbox"
                      checked={allOnPageSelected}
                      onChange={toggleAllOnPage}
                      disabled={bulkRunning}
                      aria-label="Select all products on this page"
                      title="Select all products on this page"
                    />
                  </th>
                  {['Product', 'Brand', 'Price', 'Status', 'Details'].map((h) => (
                    <th key={h} className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {products.map((product) => {
                  const m = product.merchant;
                  const busy = busyIds.has(product._id);
                  const shown = busy ? 'Pending' : product.merchantState;
                  return (
                    <tr key={product._id} className="hover:bg-gray-50/70 transition-colors align-top">
                      <td className="pl-5 pr-2 py-3.5">
                        <input
                          type="checkbox"
                          checked={selected.has(product._id)}
                          onChange={() => toggleOne(product)}
                          disabled={bulkRunning}
                          aria-label={`Select ${product.modelName}`}
                        />
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          {product.image ? (
                            <img src={product.image} alt="" className="w-10 h-10 rounded-lg object-contain shrink-0 bg-gray-100" />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center text-gray-300 text-xs shrink-0">📷</div>
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-gray-800 truncate max-w-[14rem]">{product.modelName}</p>
                            <p className="text-[11px] text-gray-400 mt-0.5">{[product.modelCode, product.category].filter(Boolean).join(' · ')}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-gray-700 text-xs font-medium whitespace-nowrap">{product.brand || '—'}</td>
                      <td className="px-5 py-3.5 font-semibold text-gray-800 whitespace-nowrap">{formatINR(product.price)}</td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1.5">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${STATE_STYLES[shown]}`}>
                            {busy && <span className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />}
                            {shown}
                          </span>
                          <button
                            onClick={() => registerOne(product)}
                            disabled={busy || bulkRunning}
                            className="text-xs font-semibold text-blue-600 hover:text-blue-800 disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            {product.merchantState === 'Registered' ? 'Re-sync'
                              : product.merchantState === 'Failed' ? 'Retry'
                              : 'Register on Google Merchant'}
                          </button>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 min-w-[14rem] text-[11px] leading-4 text-gray-500">
                        {m?.listed && (
                          <>
                            <p title={m.merchantProductName}>Merchant ID: {m.merchantProductName?.split('/').pop() || '—'}</p>
                            <p>Registered: {fmtDate(m.registeredAt || m.lastSuccessAt)}</p>
                            <p>Last synced: {fmtDate(m.lastSuccessAt)}</p>
                            {m.status === 'Update Required' && <p className="text-amber-600">Product changed since last sync</p>}
                          </>
                        )}
                        {m?.status === 'Failed' && (
                          <p className="text-red-600 max-w-[18rem] whitespace-normal" title={m.errorMessage}>{m.errorMessage}</p>
                        )}
                        {!m?.listed && m?.status !== 'Failed' && '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="px-5 py-3.5 border-t border-gray-100 flex items-center justify-between">
            <span className="text-xs text-gray-500">Page {page} of {totalPages} · {total} products</span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setPage((p) => Math.max(p - 1, 1))}
                disabled={page === 1 || loading}
                className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-medium disabled:opacity-40 hover:bg-gray-50 transition-colors"
              >
                Previous
              </button>
              <button
                onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                disabled={page === totalPages || loading}
                className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-medium disabled:opacity-40 hover:bg-gray-50 transition-colors"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bulk confirmation */}
      {confirmBulk && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setConfirmBulk(false)} />
          <div className="relative bg-white rounded-2xl shadow-2xl p-6 w-full max-w-sm mx-4">
            <h3 className="text-lg font-bold text-gray-900 mb-1">
              Register {selected.size} product{selected.size !== 1 ? 's' : ''}?
            </h3>
            <p className="text-sm text-gray-500 mb-6">
              They will be sent to Google Merchant Center. Products that fail validation are skipped and listed afterwards; the rest continue.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmBulk(false)}
                className="flex-1 px-4 py-2.5 border border-gray-200 rounded-lg text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={registerSelected}
                className="flex-1 px-4 py-2.5 bg-gray-900 hover:bg-gray-800 text-white rounded-lg text-sm font-semibold transition-colors"
              >
                Register
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GoogleMerchant;
