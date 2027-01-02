import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import PropTypes from 'prop-types';
import { ChevronLeft, ChevronRight, Minus, Plus, RotateCcw, X } from 'lucide-react';
import { MAX_ZOOM, MIN_ZOOM, clampView, sharpImage, wrapIndex, zoomAt } from '@/lib/imageZoom';

const FIT = { scale: 1, x: 0, y: 0 };
const CLICK_ZOOM = 2.5;
const SWIPE_DISTANCE = 50; // px
const TAP_SLOP = 8; // px a pointer may wander and still count as a click

const controlClass = 'flex items-center justify-center w-11 h-11 rounded-full bg-white text-darkslategrey shadow-md hover:bg-btnHoverColour transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

// Full-screen image viewer. Mounted only while open.
export default function ProductImageLightbox({ images, index, alt, onIndexChange, onClose }) {
    const [view, setView] = useState(FIT);
    const [status, setStatus] = useState('loading');
    const [dragging, setDragging] = useState(false);
    const dialogRef = useRef(null);
    const closeRef = useRef(null);
    const stageRef = useRef(null);
    const imageRef = useRef(null);
    const pointers = useRef(new Map()); // pointerId -> last position
    const gesture = useRef({ startX: 0, startY: 0, moved: false, onImage: false });

    const many = images.length > 1;
    const zoomed = view.scale > 1;

    const show = useCallback((next) => {
        const target = wrapIndex(next, images.length);
        if (target === index) return;
        setView(FIT);
        setStatus('loading');
        onIndexChange(target);
    }, [images.length, index, onIndexChange]);

    const measure = () => ({
        stageW: stageRef.current.clientWidth,
        stageH: stageRef.current.clientHeight,
        imageW: imageRef.current?.offsetWidth ?? 0, // layout size, unaffected by the zoom transform
        imageH: imageRef.current?.offsetHeight ?? 0,
    });

    const fromCentre = (clientX, clientY) => {
        const box = stageRef.current.getBoundingClientRect();
        return { x: clientX - box.left - box.width / 2, y: clientY - box.top - box.height / 2 };
    };

    // `next` is a scale, or a function of the current one; `point` defaults to the centre
    const zoomTo = useCallback((next, point = { x: 0, y: 0 }) => {
        setView((v) => zoomAt(v, typeof next === 'function' ? next(v.scale) : next, point, measure()));
    }, []);

    // Lock the page behind the viewer, and hand focus back to where it was on close
    useEffect(() => {
        const opener = document.activeElement;
        const root = document.documentElement;
        const previous = { root: root.style.overflow, body: document.body.style.overflow, padding: document.body.style.paddingRight };
        const scrollbar = window.innerWidth - root.clientWidth;
        root.style.overflow = 'hidden';
        document.body.style.overflow = 'hidden';
        if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`; // keeps the page from shifting sideways
        closeRef.current.focus();
        return () => {
            root.style.overflow = previous.root;
            document.body.style.overflow = previous.body;
            document.body.style.paddingRight = previous.padding;
            opener?.focus?.({ preventScroll: true });
        };
    }, []);

    useEffect(() => {
        const onKeyDown = (e) => {
            if (e.key === 'Escape') onClose();
            else if (e.key === 'ArrowLeft') show(index - 1);
            else if (e.key === 'ArrowRight') show(index + 1);
            else if (e.key === '+' || e.key === '=') zoomTo((s) => s + 0.5);
            else if (e.key === '-') zoomTo((s) => s - 0.5);
            else if (e.key === '0') setView(FIT);
            else if (e.key === 'Tab') {
                // keep focus inside the viewer
                const focusable = [...dialogRef.current.querySelectorAll('button:not([disabled])')];
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
                const inside = dialogRef.current.contains(document.activeElement);
                if (e.shiftKey && (!inside || document.activeElement === first)) { e.preventDefault(); last.focus(); }
                else if (!e.shiftKey && (!inside || document.activeElement === last)) { e.preventDefault(); first.focus(); }
                return;
            } else return;
            e.preventDefault();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [index, onClose, show, zoomTo]);

    // Added by hand because React's onWheel is passive and cannot stop the browser's own scrolling/zooming
    useEffect(() => {
        const stage = stageRef.current;
        const onWheel = (e) => {
            e.preventDefault();
            zoomTo((s) => s * Math.exp(-e.deltaY * 0.002), fromCentre(e.clientX, e.clientY));
        };
        stage.addEventListener('wheel', onWheel, { passive: false });
        return () => stage.removeEventListener('wheel', onWheel);
    }, [zoomTo]);

    // A rotated or resized window can leave the image panned out of bounds
    useEffect(() => {
        const onResize = () => setView((v) => clampView(v, measure()));
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);

    useEffect(() => {
        dialogRef.current.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }, [index]);

    const onPointerDown = (e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        if (pointers.current.size === 0) {
            gesture.current = { startX: e.clientX, startY: e.clientY, moved: false, onImage: e.target !== e.currentTarget };
        } else {
            gesture.current.moved = true; // a second finger is never a click or a swipe
        }
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        setDragging(true);
    };

    const onPointerMove = (e) => {
        const last = pointers.current.get(e.pointerId);
        if (!last) return;
        const next = { x: e.clientX, y: e.clientY };
        if (Math.hypot(next.x - gesture.current.startX, next.y - gesture.current.startY) > TAP_SLOP) gesture.current.moved = true;
        const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
        pointers.current.set(e.pointerId, next);

        if (other) { // pinch
            const before = Math.hypot(last.x - other.x, last.y - other.y);
            const after = Math.hypot(next.x - other.x, next.y - other.y);
            if (before > 0) zoomTo((s) => s * (after / before), fromCentre((next.x + other.x) / 2, (next.y + other.y) / 2));
        } else if (zoomed) { // pan
            setView((v) => clampView({ ...v, x: v.x + next.x - last.x, y: v.y + next.y - last.y }, measure()));
        }
    };

    const onPointerEnd = (e) => {
        if (!pointers.current.delete(e.pointerId) || pointers.current.size > 0) return;
        setDragging(false);
        const dx = e.clientX - gesture.current.startX;
        const dy = e.clientY - gesture.current.startY;
        if (e.type === 'pointerup' && e.pointerType !== 'mouse' && !zoomed && many
            && Math.abs(dx) > SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy)) {
            show(index + (dx < 0 ? 1 : -1));
        }
    };

    // Handled on click, not pointerup: closing on pointerup would let a tap's click land on the page underneath
    const onClick = (e) => {
        if (gesture.current.moved) return;
        if (!gesture.current.onImage) onClose();
        else if (zoomed) setView(FIT);
        else zoomTo(CLICK_ZOOM, fromCentre(e.clientX, e.clientY));
    };

    // The dark surrounds of the controls count as "outside" too
    const onBackdropClick = (e) => { if (e.target.dataset.backdrop !== undefined) onClose(); };

    return createPortal(
        <div
            ref={dialogRef}
            role='dialog'
            aria-modal='true'
            data-backdrop
            onClick={onBackdropClick}
            aria-label={`Image viewer: ${alt}`}
            className='fixed inset-0 z-[1000] flex flex-col bg-black/85 font-roboto animate-in fade-in-0 duration-200'
        >
            <div data-backdrop className='flex items-center justify-between gap-3 p-3 text-white'>
                <p className='min-w-0 truncate text-sm' aria-live='polite'>
                    {alt}{many && ` · ${index + 1} of ${images.length}`}
                </p>
                <button ref={closeRef} type='button' onClick={onClose} aria-label='Close image viewer' className={`${controlClass} flex-shrink-0`}>
                    <X size={22} />
                </button>
            </div>

            <div data-backdrop className='flex flex-1 min-h-0 flex-col-reverse md:flex-row gap-3 px-3 pb-3'>
                {many && (
                    <div data-backdrop className='flex md:flex-col flex-shrink-0 gap-2 overflow-auto hide-scrollbar p-1'>
                        {images.map((src, i) => (
                            <button
                                key={i}
                                type='button'
                                onClick={() => show(i)}
                                aria-label={`Show image ${i + 1}`}
                                aria-current={i === index}
                                className={`flex-shrink-0 w-16 h-16 md:w-20 md:h-20 rounded-lg bg-white overflow-hidden border-2 transition-[border-color,opacity] ${i === index ? 'border-menu_color' : 'border-transparent opacity-60 hover:opacity-100'}`}
                            >
                                <img src={src} alt='' draggable={false} style={sharpImage} className='w-full h-full object-contain' />
                            </button>
                        ))}
                    </div>
                )}

                <div className='relative flex-1 min-h-0 min-w-0'>
                    <div
                        ref={stageRef}
                        onPointerDown={onPointerDown}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerEnd}
                        onPointerCancel={onPointerEnd}
                        onClick={onClick}
                        className='absolute inset-0 flex items-center justify-center overflow-hidden touch-none select-none'
                    >
                        {status === 'loading' && <div className='absolute w-10 h-10 rounded-full border-4 border-white/70 border-t-transparent animate-spin' />}
                        {status === 'error' ? (
                            <p className='text-white'>Image unavailable</p>
                        ) : (
                            <img
                                key={index}
                                ref={imageRef}
                                src={images[index]}
                                alt={`${alt}, image ${index + 1}`}
                                draggable={false}
                                onLoad={() => setStatus('loaded')}
                                onError={() => setStatus('error')}
                                style={{ ...sharpImage, transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
                                className={`max-w-full max-h-full rounded-lg bg-white ${status === 'loaded' ? 'opacity-100' : 'opacity-0'} ${dragging ? '' : 'transition-[transform,opacity] duration-200 ease-out'} ${zoomed ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'}`}
                            />
                        )}
                    </div>

                    {many && (
                        <>
                            <button type='button' onClick={() => show(index - 1)} aria-label='Previous image' className={`${controlClass} absolute left-0 top-1/2 -translate-y-1/2`}>
                                <ChevronLeft size={24} />
                            </button>
                            <button type='button' onClick={() => show(index + 1)} aria-label='Next image' className={`${controlClass} absolute right-0 top-1/2 -translate-y-1/2`}>
                                <ChevronRight size={24} />
                            </button>
                        </>
                    )}

                    <div className='absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-2'>
                        <button type='button' onClick={() => zoomTo((s) => s - 0.5)} disabled={view.scale <= MIN_ZOOM} aria-label='Zoom out' className={controlClass}>
                            <Minus size={20} />
                        </button>
                        <button type='button' onClick={() => setView(FIT)} disabled={!zoomed} aria-label='Reset zoom' className={controlClass}>
                            <RotateCcw size={20} />
                        </button>
                        <button type='button' onClick={() => zoomTo((s) => s + 0.5)} disabled={view.scale >= MAX_ZOOM} aria-label='Zoom in' className={controlClass}>
                            <Plus size={20} />
                        </button>
                    </div>
                </div>
            </div>
        </div>,
        document.body,
    );
}

ProductImageLightbox.propTypes = {
    images: PropTypes.arrayOf(PropTypes.string).isRequired,
    index: PropTypes.number.isRequired,
    alt: PropTypes.string.isRequired,
    onIndexChange: PropTypes.func.isRequired,
    onClose: PropTypes.func.isRequired,
};
