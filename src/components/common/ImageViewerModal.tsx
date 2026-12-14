import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export interface ViewerImageItem {
  url: string;
  caption?: string;
}

interface ImageViewerModalProps {
  images: ViewerImageItem[];
  initialIndex: number;
  open: boolean;
  onClose: () => void;
}

export function ImageViewerModal({
  images,
  initialIndex,
  open,
  onClose,
}: ImageViewerModalProps) {
  const [index, setIndex] = useState(initialIndex);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    setIndex(initialIndex);
    setZoomed(false);
  }, [initialIndex, open, images]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && images.length > 1) {
        setZoomed(false);
        setIndex((prev) => (prev + 1) % images.length);
      }
      if (e.key === 'ArrowLeft' && images.length > 1) {
        setZoomed(false);
        setIndex((prev) => (prev - 1 + images.length) % images.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [images.length, onClose, open]);

  if (!open || images.length === 0) return null;

  const current = images[index] ?? images[0];

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex flex-col bg-black/92 backdrop-blur-md text-white"
      onClick={onClose}
    >
      {/* Top Bar */}
      <div
        className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-white/10 pt-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <p className="text-xs font-bold text-[#FF8C3A]">
            Photo {index + 1} of {images.length}
          </p>
          {current?.caption && (
            <p className="text-sm font-semibold text-white truncate max-w-[65vw]">
              {current.caption}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer transition"
            aria-label={zoomed ? 'Zoom out' : 'Zoom in'}
          >
            {zoomed ? <ZoomOut className="h-5 w-5" /> : <ZoomIn className="h-5 w-5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer transition"
            aria-label="Close viewer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main Image Stage */}
      <div
        className="flex-1 relative flex items-center justify-center overflow-auto p-4 sm:p-8"
        onClick={onClose}
      >
        {images.length > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setZoomed(false);
              setIndex((prev) => (prev - 1 + images.length) % images.length);
            }}
            className="fixed left-3 sm:left-6 top-1/2 -translate-y-1/2 z-10 min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full bg-black/60 border border-white/20 text-white hover:bg-[#FF6B00] transition cursor-pointer"
            aria-label="Previous photo"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}

        <img
          src={current.url}
          alt={current.caption || 'Full view'}
          onClick={(e) => {
            e.stopPropagation();
            setZoomed((z) => !z);
          }}
          className={`max-h-[75vh] max-w-full rounded-2xl object-contain shadow-2xl transition-transform duration-200 cursor-zoom-in ${
            zoomed ? 'scale-150 cursor-zoom-out' : 'scale-100'
          }`}
        />

        {images.length > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setZoomed(false);
              setIndex((prev) => (prev + 1) % images.length);
            }}
            className="fixed right-3 sm:right-6 top-1/2 -translate-y-1/2 z-10 min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full bg-black/60 border border-white/20 text-white hover:bg-[#FF6B00] transition cursor-pointer"
            aria-label="Next photo"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        )}
      </div>

      {/* Thumbnail Strip */}
      {images.length > 1 && (
        <div
          className="px-4 py-3 border-t border-white/10 flex items-center justify-center gap-2 overflow-x-auto pb-safe"
          onClick={(e) => e.stopPropagation()}
        >
          {images.map((item, idx) => (
            <button
              key={`${item.url}-${idx}`}
              type="button"
              onClick={() => {
                setZoomed(false);
                setIndex(idx);
              }}
              className={`h-14 w-14 rounded-xl overflow-hidden border-2 shrink-0 cursor-pointer transition ${
                idx === index ? 'border-[#FF6B00] scale-105' : 'border-white/20 opacity-60 hover:opacity-100'
              }`}
            >
              <img src={item.url} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body
  );
}
