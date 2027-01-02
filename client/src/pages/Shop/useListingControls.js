import { useCallback, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import useStockFilter from './useStockFilter';

export const PAGE_SIZES = [12, 24, 48];

const parsePage = (value) => (/^[1-9]\d*$/.test(value ?? '') ? Number(value) : 1);
const withoutEmpty = (filters) => Object.fromEntries(Object.entries(filters).filter(([, values]) => values.length));

// Everything that decides which products are listed. Page and stock live in the URL so a
// reload or "back" returns to them. Changing filters, sort or page size returns to page 1.
export default function useListingControls() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [stock, setStock] = useStockFilter();
    const [selectedSort, setSorts] = useState([]);
    const [itemsPerPage, setPageSize] = useState(PAGE_SIZES[0]);
    const [filters, setFilters] = useState({});
    const filtersKey = useRef('{}');
    const page = parsePage(searchParams.get('page'));

    const setPage = useCallback((value) => {
        if (value === page) return;
        setSearchParams((current) => {
            const next = new URLSearchParams(current);
            if (value <= 1) next.delete('page');
            else next.set('page', String(value));
            return next;
        }, { replace: true });
    }, [page, setSearchParams]);

    // The filter panel reports on mount too; only a real change counts.
    const onFiltersChange = useCallback((selected) => {
        const next = withoutEmpty(selected);
        const key = JSON.stringify(next);
        if (key === filtersKey.current) return;
        filtersKey.current = key;
        setFilters(next);
        setPage(1);
    }, [setPage]);

    const setSelectedSorts = (value) => { setSorts(value); setPage(1); };
    const setItemsPerPage = (value) => { setPageSize(value); setPage(1); };

    const clearFilters = () => {
        filtersKey.current = '{}';
        setFilters({});
        setStock('all'); // also returns to page 1
    };

    return {
        page, setPage, stock, setStock, filters, onFiltersChange, clearFilters,
        selectedSort, setSelectedSorts, itemsPerPage, setItemsPerPage,
    };
}
