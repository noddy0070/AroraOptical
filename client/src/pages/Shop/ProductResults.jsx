import { useState, useEffect } from 'react';
import Item from './item';
import { PAGE_SIZES } from './useListingControls';

const sortOptions = [
    'Price: Low to High',
    'Price: High to Low',
    'Newest Arrivals',
    'Best Sellers'
];

const FIRST_ROW = 4; // cards visible without scrolling: their pictures load first

// Sort bar, result count, product grid and pagination shared by the listing pages.
export default function ProductResults({ listing, controls, emptyAction, emptyMessage }) {
    const { selectedSort, setSelectedSorts, itemsPerPage, setItemsPerPage, page: currentPage, setPage: setCurrentPage } = controls;
    const { products, pagination, loading, error, retry } = listing;
    const [hoveredSort, setHoveredSort] = useState(null);
    const [isHovered, setIsHovered] = useState(false);

    const addSort = (sort) => {
        if (!selectedSort.includes(sort)) {
            setSelectedSorts([...selectedSort, sort]);
        } else {
            setSelectedSorts(selectedSort.filter((selected) => selected !== sort));
        }
    };

    const removeItem = (itemToRemove) => {
        setSelectedSorts(selectedSort.filter(sort => sort !== itemToRemove));
    };

    const totalProducts = pagination?.total ?? 0;
    const totalPages = pagination?.totalPages ?? 0;
    const startIndex = (currentPage - 1) * itemsPerPage;

    // A saved or typed ?page= beyond the end lands on the last page
    useEffect(() => {
        if (!loading && pagination && currentPage > Math.max(1, totalPages)) {
            setCurrentPage(Math.max(1, totalPages));
        }
    }, [loading, pagination, currentPage, totalPages, setCurrentPage]);

    const getPageNumbers = () => {
        const pages = [];
        if (totalPages <= 7) {
            for (let i = 1; i <= totalPages; i++) pages.push(i);
        } else {
            pages.push(1);
            if (currentPage > 3) pages.push('...');
            const start = Math.max(2, currentPage - 1);
            const end = Math.min(totalPages - 1, currentPage + 1);
            for (let i = start; i <= end; i++) pages.push(i);
            if (currentPage < totalPages - 2) pages.push('...');
            pages.push(totalPages);
        }
        return pages;
    };

    return (
        <>
        {/* Sort section */}
        <div className='flex flex-row items-center gap-[2vw] md:gap-[1vw] mb-[3vw] md:mb-[1vw]'>
            {/* Sort dropdown */}
            <div className='relative text-smallTextPhone md:text-smallText w-[41vw] md:w-[164px]' onClick={() => setIsHovered(!isHovered)}>
                <div className="w-full text-smallTextPhone md:text-smallText appearance-none rounded-[5vw] md:rounded-[2vw] focus:outline-none p-[1.25vw] md:p-[.5vw] border-black border-[1px] cursor-pointer">
                    <div className='flex flex-row justify-center items-center transition-transform ease-in-out gap-[1.25vw] md:gap-[.5vw]'>
                        <p>Sort</p>
                        <div className="pointer-events-none transform transition-transform duration-300 rotate-180" 
                            style={{ transform: isHovered ? 'rotate(180deg)' : 'rotate(0deg)' }}>
                            <svg width="3.25vw" height="2vw" className="md:w-[.8125vw] md:h-[.5vw]" viewBox="0 0 14 8" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path fillRule="evenodd" clipRule="evenodd" 
                                    d="M7.39819 7.20296C7.17851 7.42263 6.82241 7.42263 6.60274 7.20296L0.867876 1.46808C0.648208 1.24841 0.648208 0.892307 0.867876 0.672632L1.13305 0.407432C1.35271 0.187757 1.70887 0.187757 1.92854 0.407432L7.00046 5.47938L12.0724 0.407432C12.2921 0.187757 12.6482 0.187757 12.8679 0.407432L13.1331 0.672632C13.3527 0.892307 13.3527 1.24841 13.1331 1.46808L7.39819 7.20296Z" 
                                    fill="black"/>
                            </svg>
                        </div>
                    </div>
                </div>

                {isHovered && (
                    <div className="absolute w-full bg-white border border-black rounded-[3vw] md:rounded-[.75vw] hide-scrollbar z-10"
                        style={{ maxHeight: '200px', overflowY: 'auto' }}>
                        {sortOptions.map((sort, index) => (
                            <div key={index}
                                className="p-[3vw] md:p-[.75vw] hover:bg-gray-200 cursor-pointer text-smallTextPhone md:text-smallText"
                                onClick={() => {
                                    addSort(sort);
                                    setIsHovered(false);
                                }}>
                                {sort}
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Selected sort filters */}
            <div className='flex flex-row flex-wrap gap-[2vw] md:gap-[1vw]'>
                {selectedSort.map((sort, index) => (
                    <div key={sort} 
                        className="bg-[rgba(17,17,17,1)] gap-[1vw] md:gap-[.25vw] text-smallTextPhone md:text-smallText items-center flex flex-row appearance-none rounded-[5vw] md:rounded-[1.25vw] focus:outline-none p-[1.25vw] md:p-[.5vw] border-black border-[1px] cursor-pointer"
                        onMouseEnter={() => setHoveredSort(sort)} 
                        onMouseLeave={() => setHoveredSort(null)}
                    >
                        <div className='flex flex-row justify-center items-center font-light text-white transition-transform ease-in-out gap-[1.25vw] md:gap-[.5vw]'>
                            <p>{sort}</p>
                        </div>
                        <div 
                            className="transform transition-transform duration-300" 
                            style={{ transform: hoveredSort === sort ? 'rotate(180deg)' : 'rotate(0deg)'}}
                            onClick={() => removeItem(sort)}
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" width="4vw" height="4vw" className="md:w-[1vw] md:h-[1vw]" color='white'
                                viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" 
                                strokeLinecap="round" strokeLinejoin="round">
                                <line x1="18" y1="6" x2="6" y2="18"></line>
                                <line x1="6" y1="6" x2="18" y2="18"></line>
                            </svg>
                        </div>
                    </div>
                ))}
            </div>
        </div>

        {/* Showing X–Y of Z + per-page */}
        <div className='flex items-center justify-between mb-[3vw] md:mb-[1vw] text-smallTextPhone md:text-smallText text-gray-500'>
            <span>
                {loading
                    ? 'Loading products…'
                    : totalProducts === 0
                        ? 'No products'
                        : `Showing ${startIndex + 1}–${Math.min(startIndex + itemsPerPage, totalProducts)} of ${totalProducts}`}
            </span>
            <div className='flex items-center gap-[2vw] md:gap-[.5vw]'>
                <span className='text-gray-400'>Show:</span>
                {PAGE_SIZES.map(n => (
                    <button
                        key={n}
                        onClick={() => setItemsPerPage(n)}
                        className={`px-[3vw] md:px-[.6vw] py-[1vw] md:py-[.25vw] rounded-[3vw] md:rounded-[.5vw] border transition-colors ${
                            itemsPerPage === n
                                ? 'bg-black text-white border-black'
                                : 'bg-white text-gray-700 border-gray-300 hover:border-black'
                        }`}
                    >
                        {n}
                    </button>
                ))}
            </div>
        </div>

        {/* Product grid */}
        <div aria-busy={loading} className='grid grid-cols-2 md:grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-[3vw] md:gap-6'>
            {loading ? (
                Array.from({ length: itemsPerPage }, (_, i) => (
                    <div key={i} className='rounded-[3vw] md:rounded-lg bg-white shadow-sm animate-pulse'>
                        <div className='aspect-square rounded-t-[3vw] md:rounded-t-lg bg-gray-100' />
                        <div className='p-[3vw] md:p-4 space-y-2'>
                            <div className='h-[3vw] md:h-3 rounded bg-gray-100' />
                            <div className='h-[3vw] md:h-3 w-1/2 rounded bg-gray-100' />
                            <div className='h-[4vw] md:h-4 w-1/3 rounded bg-gray-100' />
                        </div>
                    </div>
                ))
            ) : error ? (
                <div role='alert' className='col-span-full text-center py-[10vw] md:py-[4vw] font-roboto'>
                    <p className='text-regularTextPhone md:text-regularText text-gray-600'>We couldn&apos;t load the products.</p>
                    <button onClick={retry} className='mt-[3vw] md:mt-[1vw] px-[5vw] md:px-[1.5vw] py-[2vw] md:py-[.5vw] rounded-[5vw] md:rounded-[2vw] bg-black text-white text-smallTextPhone md:text-smallText'>
                        Try again
                    </button>
                </div>
            ) : products.length > 0 ? (
                products.map((item, index) => (
                    <div key={item._id}>
                        <Item product={item} priority={index < FIRST_ROW} />
                    </div>
                ))
            ) : (
                <div className="col-span-full flex justify-center items-center h-[50vw] md:h-[20vw]">
                    <div className="text-center">
                        <h4 className="text-h4TextPhone md:text-h4Text font-dyeLine font-bold mb-[2vw] md:mb-[1vw]">No Products Found</h4>
                        <p className="text-regularTextPhone md:text-regularText font-roboto text-gray-600">
                            {emptyMessage ?? "We couldn't find any products matching your criteria."}
                        </p>
                        {emptyAction}
                    </div>
                </div>
            )}
        </div>

        {/* Pagination controls */}
        {totalPages > 1 && (
            <div className='flex items-center justify-center gap-[2vw] md:gap-[.5vw] mt-[6vw] md:mt-[2vw] flex-wrap'>
                {/* Prev */}
                <button
                    onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                    disabled={currentPage === 1}
                    className='px-[3vw] md:px-[.75vw] py-[1.5vw] md:py-[.4vw] rounded-[3vw] md:rounded-[.5vw] border border-gray-300 text-smallTextPhone md:text-smallText disabled:opacity-40 disabled:cursor-not-allowed hover:border-black transition-colors'
                >
                    ‹ Prev
                </button>

                {/* Page numbers */}
                {getPageNumbers().map((page, i) =>
                    page === '...'
                        ? <span key={`ellipsis-${i}`} className='px-[2vw] md:px-[.5vw] text-gray-400 text-smallTextPhone md:text-smallText'>…</span>
                        : (
                            <button
                                key={page}
                                onClick={() => setCurrentPage(page)}
                                className={`min-w-[8vw] md:min-w-[2vw] px-[2.5vw] md:px-[.6vw] py-[1.5vw] md:py-[.4vw] rounded-[3vw] md:rounded-[.5vw] border text-smallTextPhone md:text-smallText transition-colors ${
                                    currentPage === page
                                        ? 'bg-black text-white border-black'
                                        : 'bg-white text-gray-700 border-gray-300 hover:border-black'
                                }`}
                            >
                                {page}
                            </button>
                        )
                )}

                {/* Next */}
                <button
                    onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                    disabled={currentPage >= totalPages}
                    className='px-[3vw] md:px-[.75vw] py-[1.5vw] md:py-[.4vw] rounded-[3vw] md:rounded-[.5vw] border border-gray-300 text-smallTextPhone md:text-smallText disabled:opacity-40 disabled:cursor-not-allowed hover:border-black transition-colors'
                >
                    Next ›
                </button>
            </div>
        )}
        </>
    );
}
