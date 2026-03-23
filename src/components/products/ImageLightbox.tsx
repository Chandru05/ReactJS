"use client";
import React, { useEffect, useCallback, useState, useRef } from 'react';

interface ImageLightboxProps {
  images: string[];
  index: number;
  onClose: () => void;
  onIndexChange: (next: number) => void;
  title?: string;
}

const ImageLightbox: React.FC<ImageLightboxProps> = ({ images, index, onClose, onIndexChange, title }) => {
  const total = images.length;
  const [scale, setScale] = useState(1);
  const [origin, setOrigin] = useState<{x: number; y: number}>({x: 0, y: 0});
  const [dragging, setDragging] = useState(false);
  const [offset, setOffset] = useState<{x: number; y: number}>({x: 0, y: 0});
  const [startDrag, setStartDrag] = useState<{x: number; y: number} | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [touchStart, setTouchStart] = useState<{x: number; y: number; dist?: number} | null>(null);
  const prev = useCallback(() => onIndexChange((index - 1 + total) % total), [index, total, onIndexChange]);
  const next = useCallback(() => onIndexChange((index + 1) % total), [index, total, onIndexChange]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
      if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
      if (e.key === '+' || (e.key === '=' && e.ctrlKey)) { setScale(s => Math.min(5, s + 0.25)); }
      if (e.key === '-' ) { setScale(s => Math.max(1, s - 0.25)); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [prev, next, onClose]);

  // Wheel zoom
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (!imgRef.current) return;
      if (e.ctrlKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        setScale(s => {
          const nextScale = e.deltaY < 0 ? Math.min(5, s + 0.2) : Math.max(1, s - 0.2);
          return nextScale;
        });
      }
    };
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => window.removeEventListener('wheel', onWheel as any);
  }, []);

  const startPan = (clientX: number, clientY: number) => {
    if (scale === 1) return;
    setDragging(true);
    setStartDrag({ x: clientX - offset.x, y: clientY - offset.y });
  };
  const doPan = (clientX: number, clientY: number) => {
    if (!dragging || !startDrag) return;
    setOffset({ x: clientX - startDrag.x, y: clientY - startDrag.y });
  };
  const endPan = () => { setDragging(false); setStartDrag(null); };

  const onMouseDown = (e: React.MouseEvent) => {
    startPan(e.clientX, e.clientY);
  };
  const onMouseMove = (e: React.MouseEvent) => { doPan(e.clientX, e.clientY); };
  const onMouseUp = () => endPan();
  const onMouseLeave = () => endPan();

  // Touch handling (swipe or pinch)
  const onTouchStartHandler = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      setTouchStart({ x: e.touches[0].clientX, y: e.touches[0].clientY });
    } else if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      setTouchStart({ x: 0, y: 0, dist: Math.sqrt(dx*dx + dy*dy) });
    }
  };
  const onTouchMoveHandler = (e: React.TouchEvent) => {
    if (!touchStart) return;
    if (e.touches.length === 1 && touchStart.dist === undefined) {
      const deltaX = e.touches[0].clientX - touchStart.x;
      // If not zoomed, horizontal swipe changes image
      if (scale === 1 && Math.abs(deltaX) > 50) {
        if (deltaX > 0) prev(); else next();
        setTouchStart(null);
      } else if (scale > 1 && dragging) {
        doPan(e.touches[0].clientX, e.touches[0].clientY);
      }
    } else if (e.touches.length === 2 && touchStart.dist !== undefined) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.sqrt(dx*dx + dy*dy);
      const ratio = dist / touchStart.dist;
      setScale(s => Math.min(5, Math.max(1, s * ratio)));
    }
  };
  const onTouchEndHandler = () => { setTouchStart(null); endPan(); };

  const resetView = () => { setScale(1); setOffset({x:0,y:0}); };

  if (!total) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/90 flex flex-col" role="dialog" aria-modal="true" aria-label={title || 'Image gallery'}>
      <div className="flex items-center justify-between p-4 text-white text-sm">
        <span>{title}</span>
        <button onClick={onClose} aria-label="Close" className="px-2 py-1 rounded bg-white/10 hover:bg-white/20">✕</button>
      </div>
      <div className="flex-1 flex items-center justify-center relative px-8">
        <button
          onClick={prev}
          aria-label="Previous image"
          className="absolute left-4 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-white/15 hover:bg-white/30 text-white text-xl flex items-center justify-center"
        >‹</button>
        <div className="relative">
          <img
            ref={imgRef}
            src={images[index]}
            alt={title || 'Product image'}
            loading="lazy"
            onMouseDown={onMouseDown}
            onMouseMove={onMouseMove}
            onMouseUp={onMouseUp}
            onMouseLeave={onMouseLeave}
            onTouchStart={onTouchStartHandler}
            onTouchMove={onTouchMoveHandler}
            onTouchEnd={onTouchEndHandler}
            style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`, transition: dragging ? 'none' : 'transform 0.15s ease-out' }}
            className="max-h-[80vh] max-w-[80vw] object-contain drop-shadow-xl cursor-grab active:cursor-grabbing select-none"
          />
          {scale > 1 && (
            <button
              onClick={resetView}
              className="absolute top-2 right-2 text-xs bg-white/20 hover:bg-white/40 text-white px-2 py-1 rounded"
            >Reset</button>
          )}
        </div>
        <button
          onClick={next}
          aria-label="Next image"
          className="absolute right-4 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-white/15 hover:bg-white/30 text-white text-xl flex items-center justify-center"
        >›</button>
      </div>
      {total > 1 && (
        <div className="p-4 flex gap-2 flex-wrap justify-center bg-black/70">
          {images.map((src, i) => (
            <button
              key={i}
              onClick={() => onIndexChange(i)}
              aria-label={`Go to image ${i + 1}`}
              className={`h-16 w-16 rounded overflow-hidden border ${i === index ? 'border-purple-400' : 'border-transparent'} focus:outline-none focus:ring-2 focus:ring-purple-400`}
            >
              <img src={src} alt="thumbnail" loading="lazy" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default ImageLightbox;