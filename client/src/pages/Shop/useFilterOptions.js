import { useEffect, useState } from 'react';
import filterOptionsStore from '@/lib/filterOptions.instance';

// The shared filter options: the saved copy straight away, refreshed only once it has expired.
export default function useFilterOptions() {
    const [state, setState] = useState(() => {
        const options = filterOptionsStore.peek();
        return { options, loading: !options, error: false };
    });

    useEffect(() => {
        let active = true;
        const settle = (options, error) => {
            if (!active) return;
            setState((prev) => (prev.options === options && !prev.loading && prev.error === error
                ? prev
                : { options, loading: false, error }));
        };
        filterOptionsStore.load()
            .then((options) => settle(options, false))
            .catch((err) => {
                console.error('Error fetching filter options:', err);
                settle(null, true);
            });
        return () => { active = false; };
    }, []);

    return state;
}
