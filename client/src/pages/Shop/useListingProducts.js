import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/axios';

const NONE = [];

// Loads a listing, re-asking the server when the stock choice changes. Pass url = null to wait.
//   initialLoading: nothing to show yet for this listing
//   refreshing: the previous stock choice's products are still showing while new ones load
export default function useListingProducts(url, params, stock) {
    const [result, setResult] = useState({ key: '', listing: '', products: NONE, error: false });
    const [attempt, setAttempt] = useState(0);
    const listing = JSON.stringify([url, params]);
    const key = JSON.stringify([listing, stock, attempt]);

    useEffect(() => {
        const [requestUrl, requestParams] = JSON.parse(listing);
        if (!requestUrl) return undefined;
        const controller = new AbortController(); // a late reply for an old choice is dropped
        const settle = (products, error) => {
            if (!controller.signal.aborted) setResult({ key, listing, products, error });
        };
        api.get(requestUrl, { params: stock === 'all' ? requestParams : { ...requestParams, stock }, signal: controller.signal })
            .then(({ data }) => (data.success ? settle(data.products, false) : settle(NONE, true)))
            .catch((err) => {
                if (controller.signal.aborted) return;
                console.error('Error fetching products:', err);
                settle(NONE, true);
            });
        return () => controller.abort();
    }, [key, listing, stock]);

    const current = result.listing === listing;
    return {
        products: current ? result.products : NONE,
        initialLoading: !current,
        refreshing: current && result.key !== key,
        error: result.key === key && result.error,
        retry: useCallback(() => setAttempt((n) => n + 1), []),
    };
}
