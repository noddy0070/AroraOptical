import { useMemo, useState } from 'react';
import { IconButton } from '../../components/button';
import shopBanner1 from '../../assets/images/banners/shop-banner-1.webp';
import Filters from '../../components/Filters.jsx';
import { buildOptionSections } from '@/lib/catalogFilters';
import useFilterOptions from './useFilterOptions';
import ProductResults from './ProductResults.jsx';
import useListingControls from './useListingControls';
import useListingProducts from './useListingProducts';
import StockFilter from '@/components/StockFilter.jsx';
import { stockEmptyMessage } from '@/lib/stockFilter';

export default function ShopAll() {
    const [clearTrigger, setClearTrigger] = useState(0);
    const [showFilters, setShowFilters] = useState(false);
    const controls = useListingControls();
    const { stock, setStock, filters: activeFilters, onFiltersChange } = controls;

    // No category params: the public listing covers every category.
    const listing = useListingProducts('/api/product/get', {}, controls);

    const { options, loading: optionsLoading } = useFilterOptions();
    const sections = useMemo(
        () => buildOptionSections(options, activeFilters, { catalogSections: true }), [options, activeFilters]);

    const clearFilters = () => {
        controls.clearFilters();
        setClearTrigger((prev) => prev + 1);
    };

    const activeCount = Object.values(activeFilters).reduce((total, values) => total + values.length, stock === 'all' ? 0 : 1);

    return (
        <div className='pb-[8vw] md:pb-[3vw]'>
            <div className='relative w-full'>
                <img
                    alt='Shop Banner'
                    loading='eager'
                    fetchpriority='high'
                    sizes='100vw'
                    className='relative hide-scrollbar w-full object-cover clickable'
                    src={shopBanner1}
                />
                <IconButton className='absolute right-[4vw] md:right-[4vw] top-[3vw] md:top-[3vw]' btnSizePhone={6} paddingPhone={1} iconWidthPhone={14} btnSize={3.0625} padding={.85} iconWidth={2.1875}/>
            </div>
            <header className='text-center py-[6vw] md:py-[3vw]'>
                <h1 className='text-h3TextPhone md:text-h3Text font-dyeLine font-bold leading-[120%]'>Shop All Eyewear</h1>
                <p className='font-roboto text-regularTextPhone md:text-regularText text-gray-600 mt-[2vw] md:mt-[.5vw]'>
                    Every frame in our collection, from everyday eyeglasses to statement sunglasses.
                </p>
            </header>

            <div className='mx-[5vw] md:mx-[2vw]'>
                <div className='flex flex-col md:flex-row gap-[4vw] md:gap-0'>
                    <div className='w-full md:w-[24.1875vw] pr-0 md:pr-[1vw] md:sticky md:top-[5.5vw] md:self-start md:max-h-[calc(100vh-7vw)] md:overflow-y-auto hide-scrollbar'>
                        <button
                            type='button'
                            onClick={() => setShowFilters((prev) => !prev)}
                            aria-expanded={showFilters}
                            className='md:hidden w-full border border-black rounded-[5vw] py-[2vw] mb-[3vw] font-roboto text-smallTextPhone'
                        >
                            {showFilters ? 'Hide filters' : 'Filters'}{activeCount > 0 && ` (${activeCount})`}
                        </button>
                        {/* Stays mounted while hidden so selections are kept */}
                        <div className={`${showFilters ? 'flex' : 'hidden'} md:flex flex-col gap-[4vw] md:gap-[1.25vw] bg-white border border-gray-200 rounded-[3vw] md:rounded-[.75vw] shadow-[0px_2px_10px_rgba(0,_0,_0,_0.05)] px-[4vw] md:px-[1.5vw] py-[4vw] md:py-[1.5vw]`}>
                            <div className='flex flex-row items-center'>
                                <h2 className='font-roboto font-bold text-h5TextPhone md:text-h5Text'>Filters</h2>
                                <button
                                    onClick={clearFilters}
                                    className='leading-[150%] font-roboto text-regularTextPhone md:text-regularText ml-auto text-gray-500 hover:text-black transition-colors'
                                >
                                    Clear All
                                </button>
                            </div>
                            <StockFilter value={stock} onChange={setStock} />
                            <Filters
                                sections={sections}
                                loading={optionsLoading}
                                onFiltersChange={onFiltersChange}
                                clearTrigger={clearTrigger}
                            />
                        </div>
                    </div>

                    <div className='flex flex-col flex-1'>
                        <ProductResults
                            listing={listing}
                            controls={controls}
                            emptyMessage={activeCount === 0
                                ? 'No products are available right now. Please check back soon.'
                                : stockEmptyMessage(stock)}
                            emptyAction={(
                                <button onClick={clearFilters} className='mt-[3vw] md:mt-[1vw] underline font-roboto text-regularTextPhone md:text-regularText'>
                                    Clear all filters
                                </button>
                            )}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
