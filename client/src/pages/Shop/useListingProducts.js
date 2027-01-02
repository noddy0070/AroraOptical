import { useCallback, useEffect, useState } from 'react';
import listingCache from '@/lib/listingCache.instance';
import { CARD_SIZES, CARD_WIDTHS, imageSrcSet } from '@/lib/cloudinary';

const SORT_IDS = {
    'Price: Low to High': 'price_asc',
    'Price: High to Low': 'price_desc',
    'Newest Arrivals': 'newest',
    'Best Sellers': 'best',
};

// Warms the browser cache with the next page's pictures, behind everything else.
const preloadImages = ({ products }) => products.forEach(({ images }) => {
    const srcSet = imageSrcSet(images?.[0], CARD_WIDTHS);
    if (!srcSet) return;
    const image = new Image();
    image.fetchPriority = 'low';
    image.sizes = CARD_SIZES;
    image.srcset = srcSet;
});

// One page of a listing from the server, then the following page in the background.
// Pass url = null to wait.
export default function useListingProducts(url, baseParams, controls) {
    const { page, itemsPerPage, stock, filters, selectedSort } = controls;
    const params = {
        ...baseParams,
        page,
        limit: itemsPerPage,
        ...(stock !== 'all' && { stock }),
        ...(Object.keys(filters).length && { filters: JSON.stringify(filters) }),
        ...(selectedSort.length && { sort: selectedSort.map((label) => SORT_IDS[label]).join(',') }),
    };
    const key = url ? JSON.stringify([url, params]) : '';
    const [result, setResult] = useState({ key: '', data: null, error: false });
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        if (!key) return undefined;
        const [requestUrl, requestParams] = JSON.parse(key);
        const request = { url: requestUrl, params: requestParams };
        let active = true; // a late reply for an old choice is ignored

        listingCache.retain(request);
        listingCache.load(request).then((data) => {
            if (!active) return;
            setResult({ key, data, error: false });
            if (!data.pagination.hasNextPage) return;
            listingCache.load({ url: requestUrl, params: { ...requestParams, page: requestParams.page + 1 } })
                .then(preloadImages)
                .catch(() => {}); // only a head start: a real visit asks again
        }).catch((err) => {
            if (!active) return;
            console.error('Error fetching products:', err);
            setResult({ key, data: null, error: true });
        });
        return () => { active = false; };
    }, [key, attempt]);

    const settled = result.key === key;
    // A prefetched page is read straight from the cache, so it shows without a loading frame.
    const data = (settled && result.data) || (key ? listingCache.peek({ url, params }) : undefined);
    const error = settled && result.error;

    return {
        products: data?.products ?? [],
        // while a page loads, the last known totals keep the pagination bar in place
        pagination: (data ?? result.data)?.pagination,
        loading: !data && !error,
        error,
        retry: useCallback(() => {
            setResult({ key: '', data: null, error: false });
            setAttempt((n) => n + 1);
        }, []),
    };
}
