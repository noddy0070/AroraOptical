import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { parseStock } from '@/lib/stockFilter';

// The selected availability, read from and written to the URL so it survives reloads and "back".
export default function useStockFilter() {
    const [searchParams, setSearchParams] = useSearchParams();
    const stock = parseStock(searchParams.get('stock'));

    const setStock = useCallback((value) => {
        setSearchParams((current) => {
            const next = new URLSearchParams(current);
            if (parseStock(value) === 'all') next.delete('stock');
            else next.set('stock', value);
            next.delete('page'); // a different set of products starts at its first page
            return next;
        }, { replace: true });
    }, [setSearchParams]);

    return [stock, setStock];
}
