import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  MapPin,
  X,
  ExternalLink,
  Loader2,
  FileText,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Download,
  Layers,
  Map as MapIcon,
  Compass,
} from 'lucide-react';
import { getMapFileUrl } from '../../services/propertyService';

export interface ViewOnMapProps {
  propertyId?: number;
  propertyName?: string;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  mapUrl?: string | null;
  mapContentType?: string | null;
  mapOriginalFileName?: string | null;
  mapFileSize?: number | null;
  className?: string;
  variant?: 'light' | 'dark' | 'ghost';
  size?: 'sm' | 'md';
}

export const ViewOnMap: React.FC<ViewOnMapProps> = ({
  propertyName = 'Property',
  address = '',
  latitude,
  longitude,
  mapUrl,
  mapContentType,
  mapOriginalFileName,
  mapFileSize,
  className = '',
  variant = 'light',
  size = 'md',
}) => {
  const hasCoordinates =
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180;

  const hasAddress = Boolean(address && address.trim().length > 0);
  const hasInteractiveLocation = hasCoordinates || hasAddress;
  const hasUploadedMap = Boolean(mapUrl);

  // If neither location nor uploaded map exists, do not display button
  if (!hasInteractiveLocation && !hasUploadedMap) {
    return null;
  }

  const [isOpen, setIsOpen] = useState(false);
  const [isMapLoaded, setIsMapLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState<'interactive' | 'uploaded'>(
    hasInteractiveLocation ? 'interactive' : 'uploaded'
  );

  // Image zoom state for uploaded image maps
  const [zoomLevel, setZoomLevel] = useState(1);
  const modalRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  // When opening, reset tab & zoom
  const handleOpen = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveTab(hasInteractiveLocation ? 'interactive' : 'uploaded');
    setZoomLevel(1);
    setIsMapLoaded(false);
    setIsOpen(true);
  };

  const handleClose = () => {
    setIsOpen(false);
    setIsMapLoaded(false);
    setZoomLevel(1);
  };

  // Keyboard navigation & accessibility
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    // Focus the close button when opened
    setTimeout(() => closeButtonRef.current?.focus(), 50);

    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  // Prevent background scrolling when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  // Construct iframe embed URL
  const embedUrl = hasCoordinates
    ? `https://maps.google.com/maps?q=${latitude},${longitude}&t=&z=16&ie=UTF8&iwloc=&output=embed`
    : `https://maps.google.com/maps?q=${encodeURIComponent(address)}&t=&z=16&ie=UTF8&iwloc=&output=embed`;

  // Construct external "Open in Maps" URL
  const externalMapUrl = hasCoordinates
    ? `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

  const resolvedMapFileUrl = mapUrl ? getMapFileUrl(mapUrl) : null;
  const isPdf =
    mapContentType === 'application/pdf' ||
    (mapOriginalFileName && mapOriginalFileName.toLowerCase().endsWith('.pdf'));

  const formatFileSize = (bytes?: number | null) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const springTransition = {
    type: 'spring' as const,
    stiffness: 380,
    damping: 28,
    mass: 0.8,
  };

  // Button styling variants
  const buttonVariantStyles = {
    light:
      'bg-[#f4f2ec] hover:bg-[#eae6db] text-[#172F3B] border border-[#d9d5c9] shadow-sm focus-visible:ring-[#526b4d]',
    dark:
      'bg-[#172F3B]/90 hover:bg-[#172F3B] text-white border border-white/20 shadow-md backdrop-blur-md focus-visible:ring-white',
    ghost:
      'bg-transparent hover:bg-[#edeae1] text-[#172F3B] border border-[#d9d5c9] focus-visible:ring-[#526b4d]',
  }[variant];

  const buttonSizeStyles = size === 'sm' ? 'h-8 px-3 text-xs gap-1.5' : 'h-10 px-4 text-sm gap-2';

  return (
    <>
      {/* ─── PILL-SHAPED "VIEW ON MAP" BUTTON ─── */}
      <button
        type="button"
        onClick={handleOpen}
        aria-label={`View map for ${propertyName}`}
        className={`group inline-flex items-center justify-center font-medium rounded-full cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 select-none active:scale-95 ${buttonVariantStyles} ${buttonSizeStyles} ${className}`}
      >
        <MapIcon
          className={`shrink-0 transition-transform duration-200 group-hover:scale-110 ${
            variant === 'dark' ? 'text-[#9aaa91]' : 'text-[#607857]'
          } ${size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'}`}
        />
        <span className="tracking-tight font-semibold">View on Map</span>
        {hasUploadedMap && !hasInteractiveLocation && (
          <span className="ml-0.5 rounded-full bg-[#526b4d]/20 px-1.5 py-0.2 text-[10px] font-bold text-[#355034]">
            Plan
          </span>
        )}
      </button>

      {/* ─── EXPANDED MAP VIEWER MODAL / OVERLAY ─── */}
      <AnimatePresence>
        {isOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#172F3B]/65 p-3 sm:p-5 backdrop-blur-md overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) handleClose();
            }}
          >
            <motion.div
              ref={modalRef}
              role="dialog"
              aria-modal="true"
              aria-label={`Map for ${propertyName}`}
              initial={{ opacity: 0, scale: 0.94, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 15 }}
              transition={springTransition}
              className="relative flex flex-col w-full max-w-3xl overflow-hidden rounded-3xl border border-[#dcd7cb] bg-white shadow-2xl transition-all max-h-[92vh]"
            >
              {/* TOP HEADER / TOOLBAR */}
              <div className="relative z-20 flex flex-wrap items-center justify-between gap-2.5 border-b border-[#e5e1d5] bg-[#faf9f5] px-4 py-3 sm:px-6">
                {/* Left: "Open in Maps" external link button */}
                <div className="flex items-center gap-2">
                  {hasInteractiveLocation && activeTab === 'interactive' && (
                    <a
                      href={externalMapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group inline-flex items-center gap-1.5 rounded-xl border border-[#d9d5c9] bg-white px-3 py-1.5 text-xs font-semibold text-[#172F3B] shadow-sm transition hover:border-[#b8c2b5] hover:bg-[#f6f4ee] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#526b4d]"
                    >
                      <MapPin size={13} className="text-[#526b4d] group-hover:scale-110 transition-transform" />
                      <span>Open in Maps</span>
                      <ExternalLink size={12} className="text-[#7c8988]" />
                    </a>
                  )}

                  {/* Mode switcher tabs if both interactive location & uploaded map exist */}
                  {hasInteractiveLocation && hasUploadedMap && (
                    <div className="flex items-center rounded-xl bg-[#eeece4] p-0.5 border border-[#e0dcce]">
                      <button
                        type="button"
                        onClick={() => setActiveTab('interactive')}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                          activeTab === 'interactive'
                            ? 'bg-white text-[#172F3B] font-semibold shadow-xs'
                            : 'text-[#5f6c6b] hover:text-[#172F3B]'
                        }`}
                      >
                        <Compass size={12} />
                        Location
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('uploaded')}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                          activeTab === 'uploaded'
                            ? 'bg-white text-[#172F3B] font-semibold shadow-xs'
                            : 'text-[#5f6c6b] hover:text-[#172F3B]'
                        }`}
                      >
                        <Layers size={12} />
                        Site Plan
                      </button>
                    </div>
                  )}
                </div>

                {/* Right: Property Title & Close Button */}
                <div className="flex items-center gap-3 ml-auto">
                  <div className="text-right hidden sm:block">
                    <p className="font-display text-sm font-semibold text-[#172F3B] line-clamp-1">
                      {propertyName}
                    </p>
                    <p className="text-[11px] text-[#738080] line-clamp-1">{address}</p>
                  </div>

                  <button
                    ref={closeButtonRef}
                    type="button"
                    onClick={handleClose}
                    aria-label="Close map dialog"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#172F3B]/10 text-[#172F3B] transition hover:bg-[#172F3B] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#172F3B] active:scale-90"
                  >
                    <X size={18} strokeWidth={2.5} />
                  </button>
                </div>
              </div>

              {/* ─── MAIN CONTENT AREA ─── */}
              <div className="relative flex-1 min-h-[380px] sm:min-h-[460px] bg-[#f0eee6] overflow-hidden flex flex-col justify-center">
                {/* VIEW A: INTERACTIVE GOOGLE / OSM STREET MAP */}
                {activeTab === 'interactive' && hasInteractiveLocation && (
                  <div className="relative h-full w-full min-h-[400px] sm:min-h-[480px]">
                    <iframe
                      title={`Interactive map of ${propertyName}`}
                      width="100%"
                      height="100%"
                      src={embedUrl}
                      allowFullScreen
                      loading="lazy"
                      onLoad={() => setIsMapLoaded(true)}
                      className={`h-full w-full border-0 transition-opacity duration-500 ${
                        isMapLoaded ? 'opacity-100' : 'opacity-0'
                      }`}
                      style={{
                        minHeight: 400,
                      }}
                    />

                    {/* Loading State Spinner */}
                    {!isMapLoaded && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#FAF9F5] text-[#52666b]">
                        <Loader2 className="h-8 w-8 animate-spin text-[#607857]" />
                        <p className="text-xs font-medium">Loading interactive map…</p>
                      </div>
                    )}
                  </div>
                )}

                {/* VIEW B: OWNER-UPLOADED PROPERTY MAP / SITE PLAN / PDF */}
                {activeTab === 'uploaded' && hasUploadedMap && resolvedMapFileUrl && (
                  <div className="flex flex-col h-full w-full">
                    {isPdf ? (
                      /* PDF Viewer */
                      <div className="flex flex-col p-4 h-full">
                        <div className="mb-2 flex items-center justify-between text-xs text-[#52666b]">
                          <span className="flex items-center gap-1.5 font-semibold text-[#172F3B]">
                            <FileText size={15} className="text-[#526b4d]" />
                            {mapOriginalFileName || 'Property Site Plan.pdf'}
                          </span>
                          <span className="text-[11px] text-[#738080]">
                            {formatFileSize(mapFileSize)}
                          </span>
                        </div>
                        <div className="relative flex-1 min-h-[400px] sm:min-h-[460px] overflow-hidden rounded-2xl border border-[#d9ded9] bg-white">
                          <iframe
                            title={`PDF Document: ${mapOriginalFileName}`}
                            src={`${resolvedMapFileUrl}#toolbar=1&navpanes=0`}
                            className="h-full w-full border-0"
                          />
                        </div>
                        <div className="mt-3 flex items-center justify-end gap-2">
                          <a
                            href={resolvedMapFileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
                          >
                            <ExternalLink size={13} /> Open in new tab
                          </a>
                          <a
                            href={resolvedMapFileUrl}
                            download={mapOriginalFileName || 'property-map.pdf'}
                            className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold"
                          >
                            <Download size={13} /> Download PDF
                          </a>
                        </div>
                      </div>
                    ) : (
                      /* High-Resolution Image Viewer with Zoom Controls */
                      <div className="relative flex flex-col items-center justify-center p-4 min-h-[380px] sm:min-h-[460px] overflow-hidden">
                        {/* Zoom toolbar */}
                        <div className="absolute top-4 right-4 z-10 flex items-center gap-1 rounded-xl bg-white/90 p-1 shadow-md backdrop-blur-md border border-[#d9ded9]">
                          <button
                            type="button"
                            onClick={() => setZoomLevel((z) => Math.min(z + 0.25, 3))}
                            title="Zoom In"
                            className="rounded-lg p-1.5 text-[#172F3B] hover:bg-[#f1efe8]"
                          >
                            <ZoomIn size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setZoomLevel((z) => Math.max(z - 0.25, 0.75))}
                            title="Zoom Out"
                            className="rounded-lg p-1.5 text-[#172F3B] hover:bg-[#f1efe8]"
                          >
                            <ZoomOut size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setZoomLevel(1)}
                            title="Reset Zoom"
                            className="rounded-lg p-1.5 text-[#172F3B] hover:bg-[#f1efe8]"
                          >
                            <RotateCcw size={16} />
                          </button>
                          <a
                            href={resolvedMapFileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open full size"
                            className="rounded-lg p-1.5 text-[#172F3B] hover:bg-[#f1efe8]"
                          >
                            <ExternalLink size={16} />
                          </a>
                        </div>

                        {/* Image Preview */}
                        <div data-lenis-prevent className="flex items-center justify-center overflow-auto max-h-[62vh] w-full p-2">
                          <img
                            src={resolvedMapFileUrl}
                            alt={mapOriginalFileName || 'Property Map'}
                            style={{ transform: `scale(${zoomLevel})` }}
                            className="max-h-[58vh] max-w-full rounded-xl object-contain shadow-lg transition-transform duration-200"
                          />
                        </div>

                        <div className="mt-2 text-center text-xs text-[#738080]">
                          <span className="font-semibold text-[#172F3B]">
                            {mapOriginalFileName}
                          </span>
                          {mapFileSize ? ` · ${formatFileSize(mapFileSize)}` : ''}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* BOTTOM FOOTER BAR */}
              <div className="flex items-center justify-between border-t border-[#e5e1d5] bg-[#faf9f5] px-4 py-2.5 sm:px-6 text-xs text-[#738080]">
                <div className="flex items-center gap-2">
                  <MapPin size={13} className="text-[#526b4d]" />
                  <span className="truncate max-w-md">{address || propertyName}</span>
                </div>
                {hasCoordinates && (
                  <span className="font-mono text-[11px] text-[#86928e] hidden sm:inline">
                    {latitude?.toFixed(4)}, {longitude?.toFixed(4)}
                  </span>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};

export default ViewOnMap;
