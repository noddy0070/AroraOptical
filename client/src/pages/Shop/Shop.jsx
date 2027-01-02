import React, { useState, useMemo } from 'react';
import { IconButton } from '../../components/button';
import ProductResults from './ProductResults.jsx';
import useListingControls from './useListingControls';
import Filters from '../../components/Filters.jsx';
import useListingProducts from './useListingProducts';
import useStockFilter from './useStockFilter';
import StockFilter from '@/components/StockFilter.jsx';
import useFilterOptions from './useFilterOptions';
import { buildOptionSections, filterCatalog } from '@/lib/catalogFilters';
import { stockEmptyMessage } from '@/lib/stockFilter';
import { TransitionLink } from '@/Routes/TransitionLink';
import shopBanner1 from '../../assets/images/banners/shop-banner-1.png';

export default function Shop({category, audience}) {
    const controls = useListingControls();
    const [stock, setStock] = useStockFilter();
    const [activeFilters, setActiveFilters] = useState({});
    const [clearTrigger, setClearTrigger] = useState(0);
    const { options, loading: optionsLoading } = useFilterOptions();
    const sections = useMemo(() => buildOptionSections(options, activeFilters), [options, activeFilters]);


    // Convert audience to the listing API's parameters
    const audienceKey = audience.toLowerCase();
    const isNewArrivals = audienceKey === "new-arrivals";
    const isBestsellers = audienceKey === "bestsellers";
    const isAccessories = audienceKey === "accessories";

    // Public shop listing should use public product API (admin routes require auth)
    const { products, initialLoading, refreshing, error } = useListingProducts('/api/product/get', {
        category: category,
        gender: isNewArrivals || isBestsellers || audienceKey === "everyone" || audienceKey === "glasses" ? "" : audienceKey,
        newArrivals: isNewArrivals ? "true" : "false",
        bestsellers: isBestsellers ? "true" : "false",
        accessories: isAccessories ? "true" : "false"
    }, stock);

    // Handle clear all filters
    const handleClearAllFilters = () => {
        setActiveFilters({});
        setClearTrigger(prev => prev + 1); // Trigger clear in Filters component
        setStock('all');
    };

    // Update filtered products when filters change
    const filteredProducts = useMemo(() => filterCatalog(products, activeFilters), [products, activeFilters]);

    function formatCategoryName(category) {
        return category
            .split('-')
            .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ');
    }

    
    if (initialLoading) {
        return <div className="flex justify-center items-center h-screen">Loading...</div>;
    }

    if (error) {
        return <div className="text-red-600 text-center">Error fetching products</div>;
    }

    return (
        <div className=''>
            <div className='relative w-full  md:h-[25.25vw]'>
                <img 
                    alt='Shop Banner'
                    loading="eager"
                    fetchpriority="high"
                    sizes="100vw"
                    className='relative hide-scrollbar w-full  object-cover clickable'
                    src={shopBanner1}
                />
                <IconButton className='absolute right-[4vw] md:right-[4vw] top-[3vw] md:top-[3vw]' btnSizePhone={6} paddingPhone={1} iconWidthPhone={14} btnSize={3.0625} padding={.85} iconWidth={2.1875}/>
            </div>
            <h3 className='text-h3TextPhone md:text-h3Text font-dyeLine font-bold leading-[120%] text-center py-[6vw] md:py-[4vw] px-[5vw] md:px-0'>
                {audience==='Everyone' || audience==='Men' || audience==='Women' || audience==='Kids' ? 
                    `${formatCategoryName(category)} for ${audience}` : 
                    `${audience.charAt(0).toUpperCase() + audience.slice(1)} ${formatCategoryName(category)}`
                }
            </h3>
            <div className='flex flex-col md:flex-row mx-[5vw] md:mx-[2vw] gap-[6vw] md:gap-0'>
                <div className='w-full md:w-[24.1875vw] pr-0 md:pr-[1vw] md:sticky md:top-[5.5vw] md:self-start md:max-h-[calc(100vh-7vw)] md:overflow-y-auto hide-scrollbar'>
                    <div className='flex flex-col gap-[4vw] md:gap-[1.25vw] bg-white border border-gray-200 rounded-[3vw] md:rounded-[.75vw] shadow-[0px_2px_10px_rgba(0,_0,_0,_0.05)] px-[4vw] md:px-[1.5vw] py-[4vw] md:py-[1.5vw]'>
                        <div className='flex flex-row items-center'>
                            <h6 className='font-roboto font-bold text-h5TextPhone md:text-h5Text'>Filters</h6>
                            <button
                                onClick={handleClearAllFilters}
                                className='leading-[150%] font-roboto text-regularTextPhone md:text-regularText ml-auto text-gray-500 hover:text-black transition-colors'
                            >
                                Clear All
                            </button>
                        </div>
                        <StockFilter value={stock} onChange={setStock} />
                        <Filters
                            sections={sections}
                            loading={optionsLoading}
                            productCategory={category}
                            onFiltersChange={setActiveFilters}
                            clearTrigger={clearTrigger}
                        />
                    </div>
                </div>

                <div aria-busy={refreshing} className={`flex flex-col flex-1 transition-opacity ${refreshing ? 'opacity-50 pointer-events-none' : ''}`}>
                    <ProductResults
                        products={filteredProducts}
                        controls={controls}
                        emptyMessage={stockEmptyMessage(stock)}
                        emptyAction={stock !== 'all' && (
                            <button onClick={() => setStock('all')} className='mt-[3vw] md:mt-[1vw] underline font-roboto text-regularTextPhone md:text-regularText'>
                                Show all products
                            </button>
                        )}
                    />
                </div>
            </div>
        </div>
    );
}
