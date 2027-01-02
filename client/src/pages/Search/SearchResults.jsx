import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import useListingProducts from '../Shop/useListingProducts';
import useListingControls from '../Shop/useListingControls';
import ProductResults from '../Shop/ProductResults';
import StockFilter from '@/components/StockFilter.jsx';
import useFilterOptions from '../Shop/useFilterOptions';
import { buildOptionSections } from '@/lib/catalogFilters';
import { stockEmptyMessage } from '@/lib/stockFilter';
import SearchIcon from '../../assets/images/icons/SearchIcon.svg';
import Filters from '../../components/Filters.jsx';

export default function SearchResults() {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const [searchQuery, setSearchQuery] = useState('');
    const controls = useListingControls();
    const { stock, setStock, filters: activeFilters, onFiltersChange } = controls;
    const query = searchParams.get('q');
    const listing = useListingProducts(query ? '/api/product/search' : null, { q: query }, controls);

    const [clearTrigger, setClearTrigger] = useState(0);
    const { options, loading: optionsLoading } = useFilterOptions();
    const sections = useMemo(() => buildOptionSections(options, activeFilters), [options, activeFilters]);

    useEffect(() => {
        if (query) {
            setSearchQuery(query);
        } else {
            navigate('/');
        }
    }, [query, navigate]);

    const handleSearch = (e) => {
        e.preventDefault();
        if (searchQuery.trim()) {
            navigate(`/search?q=${encodeURIComponent(searchQuery.trim())}${stock === 'all' ? '' : `&stock=${stock}`}`);
        }
    };

    const handleClearAllFilters = () => {
        controls.clearFilters();
        setClearTrigger(prev => prev + 1);
    };

    return (
        <div className=''>
            <div className='flex justify-center pt-[6vw] md:pt-[3vw] px-[5vw] md:px-0'>
                <form onSubmit={handleSearch} className='relative w-full md:w-[36vw]'>
                    <div className='flex items-center bg-gray-100 rounded-[3vw] md:rounded-[2vw] px-[4vw] md:px-[1.25vw] py-[2.5vw] md:py-[.75vw] border border-transparent focus-within:border-black transition-colors'>
                        <img src={SearchIcon} alt="Search" className='w-[5vw] md:w-[1.25vw] h-[5vw] md:h-[1.25vw] mr-[3vw] md:mr-[.75vw]' />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search for products..."
                            className='flex-1 bg-transparent outline-none text-gray-800 font-roboto text-regularTextPhone md:text-regularText'
                        />
                    </div>
                </form>
            </div>

            <h3 className='text-h3TextPhone md:text-h3Text font-dyeLine font-bold leading-[120%] text-center py-[6vw] md:py-[4vw] px-[5vw] md:px-0'>
                Search results for &quot;{searchQuery}&quot;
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
                            onFiltersChange={onFiltersChange}
                                clearTrigger={clearTrigger}
                        />
                    </div>
                </div>

                <div className='flex flex-col flex-1'>
                    <ProductResults
                        listing={listing}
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
