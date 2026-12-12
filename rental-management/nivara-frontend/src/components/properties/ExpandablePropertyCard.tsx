import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Building2,
  MapPin,
  X,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Home,
  CheckCircle2,
  AlertCircle,
  Pencil,
  Trash2,
  ExternalLink,
  Layers,
} from 'lucide-react';
import type { PropertyResponse, PropertyImageResponse, UnitResponse } from '../../types/api';
import { getImageUrl, propertyService } from '../../services/propertyService';
import { applicationService } from '../../services/applicationService';
import { useAuth } from '../../context/AuthContext';
import ViewOnMap from './ViewOnMap';

interface ExpandablePropertyCardProps {
  property: PropertyResponse;
  isOwner?: boolean;
  onEdit?: (p: PropertyResponse) => void;
  onDelete?: (id: number) => void;
}

export default function ExpandablePropertyCard({
  property,
  isOwner = false,
  onEdit,
  onDelete,
}: ExpandablePropertyCardProps) {
  const { user } = useAuth();
  const isTenant = user?.role === 'TENANT';

  const [isExpanded, setIsExpanded] = useState(false);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [coverImgFailed, setCoverImgFailed] = useState(false);
  const [failedModalUrls, setFailedModalUrls] = useState<Set<string>>(new Set());

  // Loaded full details (including units and full images list) when expanded
  const [units, setUnits] = useState<UnitResponse[]>([]);
  const [images, setImages] = useState<PropertyImageResponse[]>(property.images ?? []);
  const [loadingDetails, setLoadingDetails] = useState(false);

  // Tenant inline application state
  const [applyingUnitId, setApplyingUnitId] = useState<number | null>(null);
  const [appliedUnitIds, setAppliedUnitIds] = useState<Set<number>>(new Set());
  const [applyError, setApplyError] = useState('');
  const [applySuccessMsg, setApplySuccessMsg] = useState('');

  // When expanding, fetch freshest units & images
  useEffect(() => {
    if (isExpanded) {
      setLoadingDetails(true);
      setApplyError('');
      setApplySuccessMsg('');

      propertyService
        .get(property.id)
        .then((detail) => {
          if (detail.units) setUnits(detail.units);
          if (detail.images && detail.images.length > 0) {
            setImages(detail.images);
            // Default active photo to cover photo
            const coverIdx = detail.images.findIndex((img) => img.isCover);
            setActivePhotoIdx(coverIdx !== -1 ? coverIdx : 0);
          }
        })
        .catch(() => {
          // If fetching detail fails, retain existing data
        })
        .finally(() => setLoadingDetails(false));
    }
  }, [isExpanded, property.id]);

  // Handle ESC key to close
  useEffect(() => {
    if (!isExpanded) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsExpanded(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isExpanded]);

  const coverUrl = property.coverImageUrl ? getImageUrl(property.coverImageUrl) : null;
  const hasCoverImage = !!coverUrl && !coverImgFailed;
  const currentPhoto = images[activePhotoIdx];
  const activePhotoUrl = currentPhoto ? getImageUrl(currentPhoto.url) : coverUrl;
  const showModalImage = !!activePhotoUrl && !failedModalUrls.has(activePhotoUrl);

  useEffect(() => {
    setCoverImgFailed(false);
  }, [property.coverImageUrl]);

  // Format rent range
  const formatRentRange = () => {
    if (property.minRent !== undefined && property.minRent !== null) {
      const min = Number(property.minRent).toLocaleString();
      if (property.maxRent && property.maxRent > property.minRent) {
        const max = Number(property.maxRent).toLocaleString();
        return `₹${min} – ₹${max} / mo`;
      }
      return `₹${min} / mo`;
    }
    return 'No rent listed';
  };

  async function handleApplyToUnit(unitId: number) {
    setApplyingUnitId(unitId);
    setApplyError('');
    setApplySuccessMsg('');
    try {
      await applicationService.apply(unitId);
      setAppliedUnitIds((prev) => new Set(prev).add(unitId));
      setApplySuccessMsg(`Application submitted successfully for Unit!`);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Application could not be submitted. You may have already applied.';
      setApplyError(msg);
    } finally {
      setApplyingUnitId(null);
    }
  }

  function handlePrevPhoto(e: React.MouseEvent) {
    e.stopPropagation();
    setActivePhotoIdx((prev) => (prev > 0 ? prev - 1 : images.length - 1));
  }

  function handleNextPhoto(e: React.MouseEvent) {
    e.stopPropagation();
    setActivePhotoIdx((prev) => (prev < images.length - 1 ? prev + 1 : 0));
  }

  const layoutId = `expandable-property-card-${property.id}`;

  return (
    <>
      {/* ─── COLLAPSED CARD (ExpandableCard template with shared-element layoutId) ─── */}
      <motion.div
        layoutId={layoutId}
        onClick={() => setIsExpanded(true)}
        className="group relative flex min-h-[390px] w-full cursor-pointer flex-col justify-between overflow-hidden rounded-xl border border-[#e7e5dc] bg-white shadow-sm transition-colors duration-300 hover:border-[#b9c4b3] hover:shadow-xl dark:border-[#2c313d] dark:bg-[#121f26]"
        whileHover="hover"
      >
        {/* Background Image or Neutral Placeholder */}
        {hasCoverImage ? (
          <div className="absolute inset-0 overflow-hidden bg-[#172F3B]">
            <motion.img
              layoutId={`image-${layoutId}`}
              src={coverUrl}
              alt={property.name}
              onError={() => setCoverImgFailed(true)}
              className="h-full w-full object-cover"
              variants={{
                hover: { scale: 1.05 },
              }}
              transition={{ duration: 0.35 }}
            />
            {/* Rich gradient overlay for text readability */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/15 opacity-85 transition-opacity group-hover:opacity-100" />
          </div>
        ) : (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-[#faf8f4] to-[#ebe5da] pb-32 dark:from-[#16242c] dark:to-[#0f191f]">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#e2dcd2] bg-white text-[#526b4d] shadow-sm dark:border-[#2c3d44] dark:bg-[#1a2b34] dark:text-[#9aaa91]">
              <Building2 size={28} />
            </div>
            <p className="mt-2.5 text-xs font-medium text-[#738080] dark:text-[#9ea7b8]">
              {coverImgFailed ? 'Property photo unavailable' : 'No photographs added yet'}
            </p>
          </div>
        )}

        {/* Top Badges Bar */}
        <div className="relative z-10 flex items-center justify-between gap-2 p-4">
          <motion.span
            layoutId={`subtitle-${layoutId}`}
            className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${
              hasCoverImage
                ? 'border border-white/15 bg-black/40 text-[#9aaa91] backdrop-blur-md'
                : 'bg-[#172F3B]/10 text-[#172F3B] dark:border dark:border-white/10 dark:bg-white/10 dark:text-[#9aaa91]'
            }`}
          >
            {property.propertyType}
          </motion.span>

          {hasCoverImage && images.length > 0 ? (
            <span className="flex items-center gap-1 rounded-full border border-white/10 bg-black/40 px-2.5 py-1 text-[11px] font-medium text-white/90 backdrop-blur-md">
              📷 {images.length} {images.length === 1 ? 'photo' : 'photos'}
            </span>
          ) : (
            <span className="rounded-full border border-[#d9ded9] bg-white/80 px-2.5 py-1 text-[11px] font-medium text-[#738080] backdrop-blur-sm dark:border-white/10 dark:bg-black/30 dark:text-[#9ea7b8]">
              {coverImgFailed ? 'Photo unavailable' : 'No photos'}
            </span>
          )}
        </div>

        {/* Bottom Content Area */}
        <div
          className={`relative z-10 p-5 transition-colors duration-300 ${
            hasCoverImage
              ? 'text-white'
              : 'border-t border-[#e2dcd2] bg-white/95 text-[#172F3B] backdrop-blur-sm dark:border-white/10 dark:bg-[#121f26]/95 dark:text-white'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <motion.h3
              layoutId={`title-${layoutId}`}
              className={`font-display text-xl font-bold tracking-tight line-clamp-1 transition-colors ${
                hasCoverImage
                  ? 'text-white group-hover:text-[#c4d6c0]'
                  : 'text-[#172F3B] group-hover:text-[#526b4d] dark:text-white dark:group-hover:text-[#c4d6c0]'
              }`}
            >
              {property.name}
            </motion.h3>
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-transform duration-300 group-hover:scale-110 ${
                hasCoverImage
                  ? 'bg-white/15 text-white backdrop-blur-sm'
                  : 'bg-[#172F3B] text-white dark:bg-white/15'
              }`}
              title="Click to expand"
            >
              <Maximize2 size={13} />
            </span>
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-2">
            <div
              className={`flex items-center gap-1.5 text-xs line-clamp-1 min-w-0 ${
                hasCoverImage ? 'text-white/80' : 'text-[#738080] dark:text-white/75'
              }`}
            >
              <MapPin size={13} className="shrink-0 text-[#9aaa91]" />
              <span className="truncate">{property.address}</span>
            </div>
            <div onClick={(e) => e.stopPropagation()} className="shrink-0">
              <ViewOnMap
                propertyId={property.id}
                propertyName={property.name}
                address={property.address}
                latitude={property.latitude}
                longitude={property.longitude}
                mapUrl={property.mapUrl}
                mapContentType={property.mapContentType}
                mapOriginalFileName={property.mapOriginalFileName}
                mapFileSize={property.mapFileSize}
                variant={hasCoverImage ? 'dark' : 'light'}
                size="sm"
              />
            </div>
          </div>

          {/* Pricing & Units Stats */}
          <div
            className={`mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t pt-3 ${
              hasCoverImage ? 'border-white/10' : 'border-[#e7e5dc] dark:border-white/10'
            }`}
          >
            <div className="flex flex-col">
              <span
                className={`text-[10px] uppercase tracking-wider ${
                  hasCoverImage ? 'text-white/60' : 'text-[#738080] dark:text-white/60'
                }`}
              >
                Rent Range
              </span>
              <span
                className={`text-sm font-semibold ${
                  hasCoverImage ? 'text-white' : 'text-[#172F3B] dark:text-white'
                }`}
              >
                {formatRentRange()}
              </span>
            </div>

            <div className="flex flex-col text-right">
              <span
                className={`text-[10px] uppercase tracking-wider ${
                  hasCoverImage ? 'text-white/60' : 'text-[#738080] dark:text-white/60'
                }`}
              >
                Availability
              </span>
              <span
                className={`text-xs font-semibold ${
                  hasCoverImage ? 'text-[#9aaa91]' : 'text-[#526b4d] dark:text-[#9aaa91]'
                }`}
              >
                {property.availableUnits ?? 0} available of {property.totalUnits ?? 0}
              </span>
            </div>
          </div>

          {/* Subtle click indicator */}
          <div
            className={`mt-3 flex items-center justify-end text-[11px] font-medium group-hover:translate-x-0.5 transition-transform ${
              hasCoverImage ? 'text-[#9aaa91]' : 'text-[#526b4d] dark:text-[#9aaa91]'
            }`}
          >
            <span>Explore details &amp; units</span>
            <ChevronRight size={13} className="ml-0.5" />
          </div>
        </div>
      </motion.div>

      {/* ─── EXPANDED MODAL / SIDE-BY-SIDE VIEW (Watermelon UI Inspired) ─── */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isExpanded && (
              <div
                data-lenis-prevent
                className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 md:p-8"
              >
            {/* Backdrop Overlay */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsExpanded(false)}
              className="absolute inset-0 bg-black/75 backdrop-blur-md"
            />

            {/* Expanded Modal Content */}
            <motion.div
              layoutId={layoutId}
              role="dialog"
              aria-modal="true"
              className="relative z-10 flex h-[85vh] max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#27404e] bg-[#121f26] shadow-2xl md:flex-row"
            >
              {/* ─── LEFT COLUMN: Visuals / Gallery ─── */}
              <div className="relative flex h-72 w-full shrink-0 flex-col bg-[#0b1419] md:h-full md:w-[48%]">
                {/* Main Active Photo */}
                <div className="relative flex-1 overflow-hidden bg-[#0d171d]">
                  {showModalImage ? (
                    <motion.img
                      layoutId={`image-${layoutId}`}
                      src={activePhotoUrl}
                      alt={property.name}
                      onError={() =>
                        setFailedModalUrls((prev) => new Set(prev).add(activePhotoUrl))
                      }
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center p-8 text-center text-[#82917a]">
                      <Building2 size={48} className="stroke-[1.5]" />
                      <p className="mt-3 text-sm font-medium text-white/80">
                        {activePhotoUrl ? 'Property photo unavailable' : 'No photos uploaded for this property'}
                      </p>
                      <p className="text-xs text-[#738080]">
                        {activePhotoUrl
                          ? 'The uploaded photo could not be loaded.'
                          : "Owner hasn't uploaded genuine photos yet."}
                      </p>
                    </div>
                  )}

                  {/* Top Overlay: Photo counter & Cover badge */}
                  {images.length > 0 && (
                    <div className="absolute top-4 left-4 flex items-center gap-2">
                      <span className="rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white/90 backdrop-blur-md border border-white/10">
                        {activePhotoIdx + 1} / {images.length}
                      </span>
                      {images[activePhotoIdx]?.isCover && (
                        <span className="rounded-full bg-[#172F3B] px-2.5 py-1 text-xs font-bold text-white shadow-md border border-white/20">
                          ★ Cover
                        </span>
                      )}
                    </div>
                  )}

                  {/* Left & Right Arrow Navigation (for multiple photos) */}
                  {images.length > 1 && (
                    <>
                      <button
                        onClick={handlePrevPhoto}
                        aria-label="Previous photo"
                        className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-2 text-white/90 backdrop-blur-sm transition hover:bg-black/80 hover:text-white"
                      >
                        <ChevronLeft size={20} />
                      </button>
                      <button
                        onClick={handleNextPhoto}
                        aria-label="Next photo"
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-2 text-white/90 backdrop-blur-sm transition hover:bg-black/80 hover:text-white"
                      >
                        <ChevronRight size={20} />
                      </button>
                    </>
                  )}
                </div>

                {/* Bottom Gallery Thumbnail Strip (if multiple photos) */}
                {images.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto border-t border-white/10 bg-black/60 p-3 backdrop-blur-md">
                    {images.map((img, idx) => {
                      const isActive = idx === activePhotoIdx;
                      const thumbUrl = getImageUrl(img.url);
                      return (
                        <button
                          key={img.id}
                          onClick={() => setActivePhotoIdx(idx)}
                          className={`relative h-14 w-20 shrink-0 overflow-hidden rounded-md border transition-all ${
                            isActive
                              ? 'border-[#9aaa91] ring-2 ring-[#9aaa91]/80 scale-105'
                              : 'border-transparent opacity-60 hover:opacity-100'
                          }`}
                        >
                          {thumbUrl && (
                            <img
                              src={thumbUrl}
                              alt={img.originalFileName}
                              className="h-full w-full object-cover"
                            />
                          )}
                          {img.isCover && (
                            <span className="absolute bottom-0.5 right-0.5 rounded bg-black/70 px-1 text-[9px] text-white">
                              ★
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* ─── RIGHT COLUMN: Details, Real Units & Actions ─── */}
              <div data-lenis-prevent className="flex flex-1 flex-col overflow-y-auto p-6 md:p-8 text-white">
                {/* Header Row */}
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <motion.span
                      layoutId={`subtitle-${layoutId}`}
                      className="inline-block text-xs font-bold tracking-widest text-[#9aaa91] uppercase"
                    >
                      {property.propertyType}
                    </motion.span>
                    <motion.h2
                      layoutId={`title-${layoutId}`}
                      className="font-display text-2xl md:text-3xl font-bold tracking-tight text-white mt-1"
                    >
                      {property.name}
                    </motion.h2>
                    <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[#9bb0bc]">
                      <MapPin size={14} className="shrink-0 text-[#9aaa91]" />
                      <span>{property.address}</span>
                    </div>
                    <div className="mt-3">
                      <ViewOnMap
                        propertyId={property.id}
                        propertyName={property.name}
                        address={property.address}
                        latitude={property.latitude}
                        longitude={property.longitude}
                        mapUrl={property.mapUrl}
                        mapContentType={property.mapContentType}
                        mapOriginalFileName={property.mapOriginalFileName}
                        mapFileSize={property.mapFileSize}
                        variant="dark"
                        size="sm"
                      />
                    </div>
                  </div>

                  {/* Close button */}
                  <button
                    onClick={() => setIsExpanded(false)}
                    aria-label="Close dialog"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 hover:scale-105"
                  >
                    <X size={18} />
                  </button>
                </div>

                {/* About / Description Section (Inspired by Watermelon UI "Background") */}
                <div className="mt-6 border-t border-[#233a46] pt-5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#9aaa91]">
                    About this property
                  </h4>
                  <p className="mt-2 text-sm leading-relaxed text-[#c3d1d8]">
                    {property.description?.trim()
                      ? property.description
                      : 'An authentic residence in the Nivara portfolio, offering carefully maintained spaces with verified amenities.'}
                  </p>
                </div>

                {/* Metrics / Key Specifications Cards */}
                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-[#233a46] bg-[#182b35] p-3 text-center">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9bb0bc]">
                      Rent Range
                    </span>
                    <p className="mt-1 text-sm font-bold text-white line-clamp-1">
                      {formatRentRange()}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#233a46] bg-[#182b35] p-3 text-center">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9bb0bc]">
                      Total Units
                    </span>
                    <p className="mt-1 text-sm font-bold text-white">
                      {property.totalUnits ?? units.length} units
                    </p>
                  </div>
                  <div className="col-span-2 sm:col-span-1 rounded-xl border border-[#233a46] bg-[#182b35] p-3 text-center">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9bb0bc]">
                      Availability
                    </span>
                    <p className="mt-1 text-sm font-bold text-[#9aaa91]">
                      {property.availableUnits ?? 0} vacant
                    </p>
                  </div>
                </div>

                {/* Real Units Section */}
                <div className="mt-6 border-t border-[#233a46] pt-5">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#9aaa91]">
                      Units in this property ({units.length})
                    </h4>
                    {isOwner && (
                      <Link
                        to={`/properties/${property.id}/units`}
                        className="text-xs font-semibold text-[#9aaa91] hover:underline"
                      >
                        Manage units →
                      </Link>
                    )}
                  </div>

                  {applyError && (
                    <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs text-red-300">
                      <AlertCircle size={14} className="shrink-0" />
                      <span>{applyError}</span>
                    </div>
                  )}

                  {applySuccessMsg && (
                    <div className="mb-3 flex items-center gap-2 rounded-lg border border-green-500/40 bg-green-950/40 px-3 py-2 text-xs text-green-300">
                      <CheckCircle2 size={14} className="shrink-0" />
                      <span>{applySuccessMsg}</span>
                    </div>
                  )}

                  {loadingDetails ? (
                    <div className="py-6 text-center text-xs text-[#9bb0bc]">Loading units…</div>
                  ) : units.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#233a46] p-4 text-center text-xs text-[#9bb0bc]">
                      No units listed for this property yet.
                    </div>
                  ) : (
                    <div data-lenis-prevent className="max-h-48 space-y-2 overflow-y-auto pr-1">
                      {units.map((unit) => {
                        const isAvailable =
                          unit.status?.toUpperCase() === 'AVAILABLE' ||
                          unit.status?.toUpperCase() === 'VACANT';
                        const hasApplied = appliedUnitIds.has(unit.id);
                        const isApplying = applyingUnitId === unit.id;

                        return (
                          <div
                            key={unit.id}
                            className="flex items-center justify-between rounded-xl border border-[#233a46] bg-[#182a33] p-3 text-xs"
                          >
                            <div className="flex items-center gap-3">
                              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#203642] text-[#9aaa91]">
                                <Home size={15} />
                              </div>
                              <div>
                                <p className="font-semibold text-white">Unit {unit.unitNumber}</p>
                                <span className="text-[11px] text-[#9bb0bc]">{unit.unitType}</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-3">
                              <span className="font-bold text-white">
                                ₹{Number(unit.monthlyRent).toLocaleString()}/mo
                              </span>

                              {/* Status pill */}
                              <span
                                className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                  isAvailable
                                    ? 'bg-[#1e392a] text-[#86e2a2]'
                                    : 'bg-[#3b2a1a] text-[#f4ba78]'
                                }`}
                              >
                                {unit.status}
                              </span>

                              {/* Tenant Apply Action */}
                              {isTenant && isAvailable && (
                                <button
                                  type="button"
                                  onClick={() => handleApplyToUnit(unit.id)}
                                  disabled={hasApplied || isApplying}
                                  className="rounded-md bg-[#9aaa91] px-3 py-1 font-semibold text-[#172F3B] transition hover:bg-[#b0c2a7] disabled:opacity-50"
                                >
                                  {isApplying
                                    ? 'Applying…'
                                    : hasApplied
                                    ? 'Applied'
                                    : 'Apply'}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Footer Action Bar */}
                <div className="mt-auto border-t border-[#233a46] pt-6 flex flex-wrap items-center justify-between gap-3">
                  <Link
                    to={`/properties/${property.id}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9bb0bc] transition hover:text-white"
                  >
                    View complete property portfolio page <ExternalLink size={13} />
                  </Link>

                  <div className="flex items-center gap-2">
                    {isOwner && onEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsExpanded(false);
                          onEdit(property);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#355263] bg-[#182b35] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#203642]"
                      >
                        <Pencil size={13} /> Edit property
                      </button>
                    )}

                    {isOwner && onDelete && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsExpanded(false);
                          onDelete(property.id);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-950/30 px-3.5 py-2 text-xs font-semibold text-red-300 transition hover:bg-red-900/40"
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    )}

                    <Link
                      to={`/properties/${property.id}/units`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#9aaa91] px-4 py-2 text-xs font-bold text-[#121f26] shadow transition hover:bg-[#b0c2a7]"
                    >
                      <Layers size={14} /> View all units
                    </Link>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
