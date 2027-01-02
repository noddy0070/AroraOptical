import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { ZoomIn } from 'lucide-react';
import { sharpImage } from '@/lib/imageZoom';

const ZOOM = 2;
const ACTIVATION_DELAY = 600; // ms the cursor has to stay before the image magnifies

// The main product image. With a mouse resting on it, it magnifies the spot under the cursor; a click or tap opens the viewer.
// Render with key={src} so loading state starts over for each image.
export default function ProductImageZoom({ src, alt, onOpen }) {
    const imageRef = useRef(null);
    const [status, setStatus] = useState('loading');

    const [zoomed, setZoomed] = useState(false); // only hides the hint; the zoom itself bypasses React
    const pointer = useRef(null); // last cursor position while a mouse is over the image
    const timer = useRef(null);
    const active = useRef(false);

    // Writes straight to the DOM so that following the cursor never re-renders.
    // The point under the cursor is the transform origin, so it stays under the cursor while scaled.
    const magnify = () => {
        const image = imageRef.current;
        const box = image.parentElement.getBoundingClientRect();
        const { x, y } = pointer.current;
        image.style.transformOrigin = `${((x - box.left) / box.width) * 100}% ${((y - box.top) / box.height) * 100}%`;
        image.style.transform = `scale(${ZOOM})`;
    };

    const cancel = () => {
        clearTimeout(timer.current);
        timer.current = null;
    };

    const deactivate = () => {
        cancel();
        if (!active.current) return;
        active.current = false;
        setZoomed(false);
        if (imageRef.current) imageRef.current.style.transform = '';
    };

    // Starts the countdown afresh, so there is never more than one timer
    const arm = () => {
        cancel();
        timer.current = setTimeout(() => {
            timer.current = null;
            if (!imageRef.current?.naturalWidth) return; // not loaded yet; the next mouse move tries again
            active.current = true;
            setZoomed(true);
            magnify();
        }, ACTIVATION_DELAY);
    };

    // Scrolling slides the image under a still cursor, which must not count as resting on it.
    // Listens only while a mouse is over the image, and passively, so scrolling is never blocked.
    const onScroll = useRef(null);
    const stopWatchingScroll = () => {
        window.removeEventListener('scroll', onScroll.current, true);
        onScroll.current = null;
    };

    const onPointerMove = (e) => {
        if (e.pointerType !== 'mouse' || !window.matchMedia('(hover: hover)').matches) return;
        pointer.current = { x: e.clientX, y: e.clientY };
        if (!onScroll.current) {
            onScroll.current = () => { deactivate(); arm(); };
            window.addEventListener('scroll', onScroll.current, { capture: true, passive: true });
        }
        if (active.current) magnify();
        else if (!timer.current) arm();
    };

    const reset = () => {
        stopWatchingScroll();
        deactivate();
    };

    useEffect(() => () => { clearTimeout(timer.current); window.removeEventListener('scroll', onScroll.current, true); }, []);

    return (
        <button
            type='button'
            onClick={() => { reset(); onOpen(); }}
            onPointerEnter={onPointerMove}
            onPointerMove={onPointerMove}
            onPointerLeave={reset}
            aria-label={`Open image viewer: ${alt}`}
            className='absolute inset-0 overflow-hidden rounded-[inherit] cursor-zoom-in focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-darkslategrey'
        >
            {status === 'loading' && <span className='absolute inset-0 image-loading bg-gray-100' />}
            {status === 'error' ? (
                <span className='text-gray-400'>Image unavailable</span>
            ) : (
                <img
                    ref={imageRef}
                    src={src}
                    alt={alt}
                    draggable={false}
                    onLoad={() => setStatus('loaded')}
                    onError={() => setStatus('error')}
                    style={sharpImage}
                    className={`h-full w-full object-contain p-[5vw] md:p-[2vw] transition-[transform,opacity] duration-300 ease-out ${status === 'loaded' ? 'opacity-100' : 'opacity-0'}`}
                />
            )}
            {status === 'loaded' && (
                <span
                    aria-hidden='true'
                    className={`pointer-events-none absolute bottom-3 right-3 hidden [@media(hover:hover)]:flex items-center gap-1.5 rounded-full border border-gray-200 bg-white/90 px-3 py-1.5 text-xs font-medium text-darkslategrey transition-opacity duration-300 ${zoomed ? 'opacity-0 invisible' : 'opacity-100'}`}
                >
                    <ZoomIn size={14} /> Hover to zoom
                </span>
            )}
        </button>
    );
}

ProductImageZoom.propTypes = {
    src: PropTypes.string.isRequired,
    alt: PropTypes.string.isRequired,
    onOpen: PropTypes.func.isRequired,
};
