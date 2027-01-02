import { useCallback, useMemo, useState } from 'react';
import { IconButton } from '../../components/button';
import shopBanner1 from '../../assets/images/banners/shop-banner-1.png';
import Filters from '../../components/Filters.jsx';
import { buildFilterSections, buildOptionSections, filterCatalog } from '@/lib/catalogFilters';
import useFilterOptions from './useFilterOptions';
import ProductResults from './ProductResults.jsx';
import useListingControls from './useListingControls';
import useListingProducts from './useListingProducts';
import useStockFilter from './useStockFilter';
import StockFilter from '@/components/StockFilter.jsx';
import { stockEmptyMessage } from '@/lib/stockFilter';

export default function ShopAll() {
    const [activeFilters, setActiveFilters] = useState({});
    const [clearTrigger, setClearTrigger] = useState(0);
    const [showFilters, setShowFilters] = useState(false);
    const controls = useListingControls();

    const [stock, setStock] = useStockFilter();

    // No category params: the public listing returns every category.
    const { products, initialLoading: loading, refreshing, error, retry } = useListingProducts('/api/product/get', {}, stock);

    const { options, loading: optionsLoading } = useFilterOptions();
    // Category and price come from the listed products; the rest from the shared filter options.
    const sections = useMemo(() => [
        ...buildFilterSections(products, activeFilters).filter(({ id }) => id === 'Category' || id === 'Price'),
        ...buildOptionSections(options, activeFilters),
    ], [products, options, activeFilters]);
    const filteredProducts = useMemo(() => filterCatalog(products, activeFilters), [products, activeFilters]);

    const clearFilters = useCallback(() => {
        setActiveFilters({});
        setClearTrigger((prev) => prev + 1);
        setStock('all');
    }, [setStock]);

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
                {loading ? (
                    <div role='status' aria-label='Loading products' className='grid grid-cols-2 lg:grid-cols-4 gap-[3vw] md:gap-6 animate-pulse'>
                        {Array.from({ length: 8 }, (_, i) => (
                            <div key={i} className='aspect-[3/4] bg-gray-100 rounded-[3vw] md:rounded-lg' />
                        ))}
                    </div>
                ) : error ? (
                    <div role='alert' className='text-center py-[10vw] md:py-[4vw] font-roboto'>
                        <p className='text-regularTextPhone md:text-regularText text-gray-600'>We couldn&apos;t load the products.</p>
                        <button onClick={retry} className='mt-[3vw] md:mt-[1vw] px-[5vw] md:px-[1.5vw] py-[2vw] md:py-[.5vw] rounded-[5vw] md:rounded-[2vw] bg-black text-white text-smallTextPhone md:text-smallText'>
                            Try again
                        </button>
                    </div>
                ) : products.length === 0 && stock === 'all' && !refreshing ? (
                    <p className='text-center py-[10vw] md:py-[4vw] font-roboto text-regularTextPhone md:text-regularText text-gray-600'>
                        No products are available right now. Please check back soon.
                    </p>
                ) : (
                    <>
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
                                    emptyAction={(
                                        <button onClick={clearFilters} className='mt-[3vw] md:mt-[1vw] underline font-roboto text-regularTextPhone md:text-regularText'>
                                            Clear all filters
                                        </button>
                                    )}
                                />
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
