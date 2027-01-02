import React, { useState, useEffect } from 'react';
import { IconButton } from '../../components/button';
import ProductResults from './ProductResults.jsx';
import useListingControls from './useListingControls';
import Filters from '../../components/Filters.jsx';
import { api } from '@/lib/axios';
import { TransitionLink } from '@/Routes/TransitionLink';
import shopBanner1 from '../../assets/images/banners/shop-banner-1.png';

export default function Shop({category, audience}) {
    const controls = useListingControls();
    const [products, setProducts] = useState([]);
    const [filteredProducts, setFilteredProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [activeFilters, setActiveFilters] = useState({Audience:[],Brands:[],Shapes:[],"Frame Type":[],"Frame Material":[],"Colors":[],"Sizes":[]});
    const [clearTrigger, setClearTrigger] = useState(0);


    useEffect(() => {
        
        const fetchProducts = async () => {
            try {
                setLoading(true);
                // Convert audience to gender parameter
                const genderParam = audience.toLowerCase() === "everyone" || audience.toLowerCase() === "glasses" ? "" : audience.toLowerCase();
                
                // Check if this is a new arrivals or bestsellers request
                const isNewArrivals = audience.toLowerCase() === "new-arrivals";
                const isBestsellers = audience.toLowerCase() === "bestsellers";
                const isAccessories = audience.toLowerCase() === "accessories";
                
                // Public shop listing should use public product API (admin routes require auth)
                const response = await api.get('/api/product/get', {
                    params: {
                        category: category,
                        gender: isNewArrivals || isBestsellers ? "" : genderParam,
                        newArrivals: isNewArrivals ? "true" : "false",
                        bestsellers: isBestsellers ? "true" : "false",
                        accessories: isAccessories ? "true" : "false"
                    }
                });

                if (response.data.success) {
                    setProducts(response.data.products);
                    setFilteredProducts(response.data.products); // Initialize filtered products
                } else {
                    setError('Failed to fetch products');
                }
            } catch (err) {
                console.error('Error fetching products:', err);
                setError('Error fetching products');
            } finally {
                setLoading(false);
            }
        };

        fetchProducts();
    }, [category, audience]);

    // Handle filter changes from Filters component
    const handleFiltersChange = (filters) => {
        setActiveFilters(filters);
    };

    // Handle clear all filters
    const handleClearAllFilters = () => {
        setActiveFilters({Audience:[],Brands:[],Shapes:[],"Frame Type":[],"Frame Material":[],"Colors":[],"Sizes":[]});
        setClearTrigger(prev => prev + 1); // Trigger clear in Filters component
    };

    // Filter products based on active filters
    const filterProducts = (products, filters) => {
        let filtered = [...products];
        
        
        // Filter by audience
        if (filters.Audience && filters.Audience.length > 0) {
            filtered = filtered.filter(product => {
                // Check if product has gender field
                if (product.gender) {
                    const productGender = product.gender.toLowerCase();
                    const isUnisex = productGender === 'unisex';
                    
                    // If product is unisex, show it for Men, Women, and Unisex filters
                    if (isUnisex) {
                        return filters.Audience.some(audience => 
                            audience.toLowerCase() === 'unisex' ||
                            audience.toLowerCase() === 'men' ||
                            audience.toLowerCase() === 'women'
                        );
                    }
                    
                    // For non-unisex products, match exact gender
                    return filters.Audience.some(audience => 
                        audience.toLowerCase() === productGender
                    );
                }
                
                // Check in frameAttributes for gender/audience
                const hasAudienceMatch = product.frameAttributes?.some(attr => 
                    (attr.name.toLowerCase().includes('gender') || 
                     attr.name.toLowerCase().includes('audience') ||
                     attr.name.toLowerCase().includes('classification')) && 
                    filters.Audience.some(audience => {
                        const attrValue = attr.value.toLowerCase();
                        const audienceLower = audience.toLowerCase();
                        
                        // If attribute says unisex, show for Men, Women, and Unisex
                        if (attrValue.includes('unisex')) {
                            return audienceLower === 'unisex' ||
                                   audienceLower === 'men' ||
                                   audienceLower === 'women';
                        }
                        
                        // Otherwise match exactly
                        return attrValue.includes(audienceLower);
                    })
                );
                
                if (hasAudienceMatch) return true;
                
                // Fallback: check in text fields
                const textFields = [
                    product.modelTitle,
                    product.modelName,
                    product.description,
                    product.brand
                ].join(' ').toLowerCase();
                
                // Check if text contains unisex - if so, show for Men, Women, and Unisex
                if (textFields.includes('unisex')) {
                    return filters.Audience.some(audience => 
                        audience.toLowerCase() === 'unisex' ||
                        audience.toLowerCase() === 'men' ||
                        audience.toLowerCase() === 'women'
                    );
                }
                
                return filters.Audience.some(audience => 
                    textFields.includes(audience.toLowerCase())
                );
            });
        }
        
        // Filter by brand
        if (filters.Brands && filters.Brands.length > 0) {
            filtered = filtered.filter(product => 
                filters.Brands.includes(product.brand)
            );
        }
        
        // Filter by shape
        if (filters.Shapes && filters.Shapes.length > 0) {
            filtered = filtered.filter(product => 
                product.frameAttributes?.some(attr => 
                    (attr.name.toLowerCase().includes('shape') || 
                     attr.name.toLowerCase().includes('frame')) && 
                    filters.Shapes.some(shape => 
                        attr.value.toLowerCase().includes(shape.toLowerCase())
                    )
                ) || 
                // Fallback: check in text fields
                filters.Shapes.some(shape => {
                    const textFields = [
                        product.modelTitle,
                        product.modelName,
                        product.description,
                        product.brand
                    ].join(' ').toLowerCase();
                    return textFields.includes(shape.toLowerCase());
                })
            );
        }
        
        // Filter by frame type
        if (filters["Frame Type"] && filters["Frame Type"].length > 0) {
            filtered = filtered.filter(product => 
                product.frameAttributes?.some(attr => 
                    (attr.name.toLowerCase().includes('type') || 
                     attr.name.toLowerCase().includes('frame')) && 
                    filters["Frame Type"].some(type => 
                        attr.value.toLowerCase().includes(type.toLowerCase())
                    )
                ) ||
                // Fallback: check in text fields
                filters["Frame Type"].some(type => {
                    const textFields = [
                        product.modelTitle,
                        product.modelName,
                        product.description,
                        product.brand
                    ].join(' ').toLowerCase();
                    return textFields.includes(type.toLowerCase());
                })
            );
        }
        
        // Filter by frame material
        if (filters["Frame Material"] && filters["Frame Material"].length > 0) {
            filtered = filtered.filter(product => 
                product.frameAttributes?.some(attr => 
                    (attr.name.toLowerCase().includes('material') || 
                     attr.name.toLowerCase().includes('frame')) && 
                    filters["Frame Material"].some(material => 
                        attr.value.toLowerCase().includes(material.toLowerCase())
                    )
                ) ||
                // Fallback: check in text fields
                filters["Frame Material"].some(material => {
                    const textFields = [
                        product.modelTitle,
                        product.modelName,
                        product.description,
                        product.brand
                    ].join(' ').toLowerCase();
                    return textFields.includes(material.toLowerCase());
                })
            );
        }
        
        // Filter by colors
        if (filters.Colors && filters.Colors.length > 0) {
            filtered = filtered.filter(product => 
                product.frameAttributes?.some(attr => 
                    (attr.name.toLowerCase().includes('color') || 
                     attr.name.toLowerCase().includes('colour')) && 
                    filters.Colors.some(color => 
                        attr.value.toLowerCase().includes(color.toLowerCase())
                    )
                ) ||
                // Fallback: check in text fields
                filters.Colors.some(color => {
                    const textFields = [
                        product.modelTitle,
                        product.modelName,
                        product.description,
                        product.brand
                    ].join(' ').toLowerCase();
                    return textFields.includes(color.toLowerCase());
                })
            );
        }
        
        // Filter by size
        if (filters.Sizes && filters.Sizes.length > 0) {
            filtered = filtered.filter(product => {
                // Check if product has size field
                if (product.size && Array.isArray(product.size)) {
                    return product.size.some(size => filters.Sizes.includes(size));
                }
                
                // Check in frameAttributes for size
                const hasSizeMatch = product.frameAttributes?.some(attr => 
                    attr.name.toLowerCase().includes('size') && 
                    filters.Sizes.some(size => 
                        attr.value.toLowerCase().includes(size.toLowerCase())
                    )
                );
                
                if (hasSizeMatch) return true;
                
                // Fallback: check in text fields
                const textFields = [
                    product.modelTitle,
                    product.modelName,
                    product.description,
                    product.brand
                ].join(' ').toLowerCase();
                
                return filters.Sizes.some(size => 
                    textFields.includes(size.toLowerCase())
                );
            });
        }
        
        return filtered;
    };

    // Update filtered products when filters change
    useEffect(() => {
        const filtered = filterProducts(products, activeFilters);
        setFilteredProducts(filtered);
    }, [products, activeFilters]);

    function formatCategoryName(category) {
        return category
            .split('-')
            .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ');
    }

    
    if (loading) {
        return <div className="flex justify-center items-center h-screen">Loading...</div>;
    }

    if (error) {
        return <div className="text-red-600 text-center">{error}</div>;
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
                        <Filters
                            productCategory={category}
                            audienceShop={audience}
                            onFiltersChange={handleFiltersChange}
                            onClearAll={handleClearAllFilters}
                            clearTrigger={clearTrigger}
                        />
                    </div>
                </div>

                <div className='flex flex-col flex-1'>
                    <ProductResults products={filteredProducts} controls={controls} />
                </div>
            </div>
        </div>
    );
}
