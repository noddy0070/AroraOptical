import { useCallback, useState } from 'react';
import PropTypes from 'prop-types';
import { sharpImage } from '@/lib/imageZoom';
import ProductImageZoom from './ProductImageZoom';
import ProductImageLightbox from './ProductImageLightbox';

// Thumbnails, main image and full-screen viewer. `children` is drawn on top of the main image.
// Render with key={product._id} so that switching product starts from the first image.
export default function ProductImageGallery({ images, alt, children }) {
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [hoveredIndex, setHoveredIndex] = useState(null);
    const [open, setOpen] = useState(false);
    const mainImage = images[hoveredIndex ?? selectedIndex];
    const close = useCallback(() => setOpen(false), []);

    const select = (index) => {
        setSelectedIndex(index);
        setHoveredIndex(null);
        setOpen(true);
    };

    return (
        <div className='flex flex-col-reverse md:flex-row md:h-[47.75vw] w-full gap-[3vw] md:gap-[1.125vw]'>
            {/* Thumbnails */}
            <div className='flex flex-row md:flex-col md:h-[46.75vw] flex-shrink-0 overflow-auto gap-[2vw] md:gap-[1vw] hide-scrollbar'>
                {images.map((src, index) => (
                    <button
                        key={index}
                        type='button'
                        onPointerEnter={(e) => e.pointerType === 'mouse' && setHoveredIndex(index)}
                        onPointerLeave={() => setHoveredIndex(null)}
                        onClick={() => select(index)}
                        aria-label={`View image ${index + 1} of ${images.length}`}
                        aria-current={index === selectedIndex}
                        className={`flex-shrink-0 h-[28vw] md:h-[7vw] w-[28vw] md:w-[6.875vw] overflow-hidden bg-white rounded-[2.5vw] md:rounded-[10px] ${index === selectedIndex ? 'border-2 border-black' : 'border border-gray-600'}`}
                    >
                        <img src={src} alt='' draggable={false} style={sharpImage} className='w-full h-full object-contain' />
                    </button>
                ))}
            </div>

            {/* Main image. The fixed aspect ratio on phones keeps the page from jumping while it loads. */}
            <div className='relative w-full aspect-[4/3] md:aspect-auto md:h-full md:w-[45.6875vw] ml-0 md:ml-4 overflow-hidden bg-white rounded-[5vw] md:rounded-[2vw]'>
                {mainImage && <ProductImageZoom key={mainImage} src={mainImage} alt={alt} onOpen={() => setOpen(true)} />}
                {children}
            </div>

            {open && (
                <ProductImageLightbox
                    images={images}
                    index={selectedIndex}
                    alt={alt}
                    onIndexChange={setSelectedIndex}
                    onClose={close}
                />
            )}
        </div>
    );
}

ProductImageGallery.propTypes = {
    images: PropTypes.arrayOf(PropTypes.string).isRequired,
    alt: PropTypes.string.isRequired,
    children: PropTypes.node,
};
