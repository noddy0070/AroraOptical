import { useState } from 'react';

// Sort and page-size choices, held by the page so they survive a reload of products.
export default function useListingControls() {
    const [selectedSort, setSelectedSorts] = useState([]);
    const [itemsPerPage, setItemsPerPage] = useState(20);
    return { selectedSort, setSelectedSorts, itemsPerPage, setItemsPerPage };
}
