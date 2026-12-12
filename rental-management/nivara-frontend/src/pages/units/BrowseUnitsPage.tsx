import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { unitService } from '../../services/unitService';
import { applicationService } from '../../services/applicationService';
import { getImageUrl, propertyService } from '../../services/propertyService';
import type { AvailableUnitResponse, PropertyDetailResponse } from '../../types/api';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import ErrorMessage from '../../components/ui/ErrorMessage';
import EmptyState from '../../components/ui/EmptyState';
import { Home, MapPin, BedDouble, CircleCheck, Building2, ArrowDownRight, ArrowUpRight, ArrowUpDown, Maximize2, X, ChevronRight, ChevronLeft, Layers } from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import AppDropdown from '../../components/ui/AppDropdown';
import ViewOnMap from '../../components/properties/ViewOnMap';
import { ScrollReveal } from '../../components/ui/ScrollReveal';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/Dialog';

/** Simple confirmation dialog rendered inline */
function ConfirmDialog({
  unit,
  onConfirm,
  onCancel,
  submitting,
}: {
  unit: AvailableUnitResponse;
  onConfirm: () => void;
  onCancel: () => void;
  submitting: boolean;
}) {
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !submitting) onCancel(); }}>
      <DialogContent className="max-w-md p-6" disableBackdropClose={submitting}>
        <DialogHeader className="pr-8">
          <DialogTitle>Confirm Application</DialogTitle>
          <DialogDescription className="mt-2 text-sm text-warm-700">
            You are about to apply for{' '}
            <span className="font-semibold text-warm-900">Unit {unit.unitNumber}</span> at{' '}
            <span className="font-semibold text-warm-900">{unit.propertyName}</span>.
          </DialogDescription>
        </DialogHeader>
        <DialogClose onClick={onCancel} disabled={submitting} />
        <p className="mt-1 text-sm text-warm-600">
          {unit.propertyAddress} · ₹{Number(unit.monthlyRent).toLocaleString()}/mo
        </p>
        <p className="mt-3 text-xs text-warm-500">
          Once submitted, the property owner will review your application. You cannot withdraw it after submission.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <button
            onClick={onCancel}
            disabled={submitting}
            className="h-10 rounded-lg border border-[#d9ded9] px-4 text-sm font-semibold text-[#52666b] transition hover:bg-[#F6F4EE] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={submitting}
            className="flex h-10 items-center gap-2 rounded-lg bg-[#172F3B] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#284653] disabled:opacity-50"
          >
            {submitting ? 'Submitting…' : 'Submit Application'}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function BrowseUnitsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const propertyIdParam = searchParams.get('propertyId');
  const propertyNameParam = searchParams.get('propertyName');
  const selectedPropertyId = propertyIdParam ? Number(propertyIdParam) : null;
  const [units, setUnits] = useState<AvailableUnitResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'rent-asc' | 'rent-desc'>('rent-asc');

  // Confirmation dialog & expanded card state
  const [expandedUnit, setExpandedUnit] = useState<AvailableUnitResponse | null>(null);
  const [expandedProperty, setExpandedProperty] = useState<PropertyDetailResponse | null>(null);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [loadingExpandedDetail, setLoadingExpandedDetail] = useState(false);
  const [pending, setPending] = useState<AvailableUnitResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [successId, setSuccessId] = useState<number | null>(null);
  const [applyError, setApplyError] = useState('');
  const [failedImgUrls, setFailedImgUrls] = useState<Set<string>>(new Set());

  function markImageFailed(url: string | null) {
    if (!url) return;
    setFailedImgUrls((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  }

  useEffect(() => {
    if (!expandedUnit) {
      setExpandedProperty(null);
      setActivePhotoIdx(0);
      return;
    }
    setLoadingExpandedDetail(true);
    propertyService
      .get(expandedUnit.propertyId)
      .then((detail) => {
        setExpandedProperty(detail);
        if (detail.images?.length) {
          const coverIdx = detail.images.findIndex((img) => img.isCover);
          setActivePhotoIdx(coverIdx !== -1 ? coverIdx : 0);
        }
      })
      .catch(() => setExpandedProperty(null))
      .finally(() => setLoadingExpandedDetail(false));

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpandedUnit(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expandedUnit]);

  function load() {
    setLoading(true);
    setError('');
    unitService
      .availableUnits()
      .then(setUnits)
      .catch(() => setError('Failed to load available units.'))
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, []);

  async function handleApply() {
    if (!pending) return;
    setSubmitting(true);
    setApplyError('');
    try {
      await applicationService.apply(pending.unitId);
      setSuccessId(pending.unitId);
      setPending(null);
      // Remove the unit from the list so it no longer appears as available
      setUnits((prev) => prev.filter((u) => u.unitId !== pending.unitId));
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Application failed. You may have already applied for this unit.';
      setApplyError(msg);
      setPending(null);
    } finally {
      setSubmitting(false);
    }
  }

  // Filter + sort
  const filtered = units
    .filter((u) => {
      if (selectedPropertyId && !Number.isNaN(selectedPropertyId) && u.propertyId !== selectedPropertyId) {
        return false;
      }
      const q = search.toLowerCase();
      return (
        u.unitNumber.toLowerCase().includes(q) ||
        u.propertyName.toLowerCase().includes(q) ||
        u.propertyAddress.toLowerCase().includes(q) ||
        u.unitType.toLowerCase().includes(q)
      );
    })
    .sort((a, b) =>
      sortBy === 'rent-asc'
        ? Number(a.monthlyRent) - Number(b.monthlyRent)
        : Number(b.monthlyRent) - Number(a.monthlyRent)
    );

  return (
    <div>
      <PageHeader title="Find a home" description="Browse available units and submit a rental application." />

      {/* Toolbar */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="text"
          placeholder="Search by unit, property, address or type…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-11 w-full border border-[#d9ded9] bg-white px-4 text-sm text-[#172F3B] placeholder-[#899390] focus:outline-none focus:ring-2 focus:ring-[#9aaa91] sm:max-w-sm"
        />
        <div className="w-full sm:w-[230px]">
          <AppDropdown<'rent-asc' | 'rent-desc'>
            size="md"
            icon={ArrowUpDown}
            value={sortBy}
            options={[
              { value: 'rent-asc', label: 'Rent: Low to High', icon: ArrowUpRight },
              { value: 'rent-desc', label: 'Rent: High to Low', icon: ArrowDownRight },
            ]}
            onChange={(val) => setSortBy(val)}
            placement="right"
          />
        </div>
      </div>

      {/* Property Filter Banner when navigated from a specific property card */}
      {selectedPropertyId && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#dce3d8] bg-[#f4f7f2] px-4 py-2.5 text-xs text-[#344e56]">
          <span>
            Showing available units for{' '}
            <strong className="text-[#172F3B]">
              {propertyNameParam || filtered[0]?.propertyName || `Property #${selectedPropertyId}`}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => setSearchParams({})}
            className="font-semibold text-[#526b4d] underline underline-offset-2 hover:text-[#172F3B]"
          >
            Show all properties
          </button>
        </div>
      )}

      {/* Inline apply-error banner */}
      {applyError && (
        <div role="alert" className="mb-4 border border-[#e8c9c2] bg-[#fbefec] px-4 py-3 text-sm text-[#9b4e43]">
          {applyError}
        </div>
      )}

      {/* Success banner */}
      {successId !== null && (
        <div role="status" className="mb-4 flex items-center gap-2 border border-[#dce3d8] bg-[#edf2e9] px-4 py-3 text-sm text-[#526b4d]">
          <CircleCheck size={16} />
          Application submitted! Check{' '}
          <button
            onClick={() => navigate('/applications')}
            className="font-semibold underline underline-offset-2 hover:text-[#172F3B]"
          >
            My Applications
          </button>{' '}
          to track status.
        </div>
      )}

      {loading && <LoadingSpinner />}
      {error && <ErrorMessage message={error} onRetry={load} />}

      {!loading && !error && filtered.length === 0 && (
        <EmptyState
          message={
            search
              ? 'No units match your search.'
              : 'No available units at the moment. Check back soon!'
          }
        />
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((unit, idx) => {
            const rawCoverUrl = unit.propertyCoverImageUrl ? getImageUrl(unit.propertyCoverImageUrl) : null;
            const coverUrl = rawCoverUrl && !failedImgUrls.has(rawCoverUrl) ? rawCoverUrl : null;
            const layoutId = `expandable-unit-card-${unit.unitId}`;
            return (
              <ScrollReveal key={unit.unitId} delayMs={(idx % 6) * 70}>
                <motion.div
                  layoutId={layoutId}
                  onClick={() => setExpandedUnit(unit)}
                  whileHover="hover"
                  className="group flex h-full cursor-pointer flex-col overflow-hidden rounded-xl border border-[#e7e5dc] bg-white transition-all duration-300 hover:-translate-y-1 hover:border-[#b9c4b3] hover:shadow-lg"
                >
                {/* Genuine Property Photograph or Neutral Placeholder */}
                {coverUrl ? (
                  <div className="relative h-44 w-full overflow-hidden bg-[#172F3B]">
                    <motion.img
                      layoutId={`image-${layoutId}`}
                      src={coverUrl}
                      alt={unit.propertyName}
                      onError={() => markImageFailed(coverUrl)}
                      className="h-full w-full object-cover"
                      variants={{ hover: { scale: 1.05 } }}
                      transition={{ duration: 0.3 }}
                    />
                    <motion.div
                      layoutId={`subtitle-${layoutId}`}
                      className="absolute top-2.5 left-2.5 rounded bg-black/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white backdrop-blur-sm"
                    >
                      {unit.propertyType ?? 'Property'}
                    </motion.div>
                    <span
                      className="absolute top-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition-transform group-hover:scale-110"
                      title="Click to expand details"
                    >
                      <Maximize2 size={13} />
                    </span>
                  </div>
                ) : (
                  <div className="relative flex h-36 w-full flex-col items-center justify-center bg-[#f6f4ee] border-b border-[#e7e5dc] text-[#899390]">
                    <span
                      className="absolute top-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#172F3B] text-white transition-transform group-hover:scale-110"
                      title="Click to expand details"
                    >
                      <Maximize2 size={13} />
                    </span>
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#526b4d] shadow-sm">
                      <Building2 size={20} />
                    </div>
                    <span className="mt-1.5 text-[11px] font-medium text-[#738080]">
                      No property photos available
                    </span>
                  </div>
                )}

                <div className="flex flex-1 flex-col gap-4 p-5">
                  {/* Unit header */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <motion.p layoutId={`title-${layoutId}`} className="font-display text-xl font-medium text-[#172F3B]">
                        Unit {unit.unitNumber}
                      </motion.p>
                      <span className="mt-1 inline-block bg-[#edf2e9] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#526b4d]">
                        {unit.unitType}
                      </span>
                    </div>
                    <p className="whitespace-nowrap text-right text-lg font-semibold text-[#172F3B]">
                      ₹{Number(unit.monthlyRent).toLocaleString()}
                      <span className="block text-xs font-normal text-[#84908d]">/month</span>
                    </p>
                  </div>

                  {/* Property info */}
                  <div className="space-y-1.5 text-sm text-[#52666b]">
                    <div className="flex items-center gap-2">
                      <Home size={14} className="shrink-0 text-[#82917a]" />
                      <span className="font-medium text-[#344e56]">{unit.propertyName}</span>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <MapPin size={14} className="mt-0.5 shrink-0 text-[#82917a]" />
                        <span className="text-xs truncate">{unit.propertyAddress}</span>
                      </div>
                      <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                        <ViewOnMap
                          propertyId={unit.propertyId}
                          propertyName={unit.propertyName}
                          address={unit.propertyAddress}
                          latitude={unit.latitude}
                          longitude={unit.longitude}
                          mapUrl={unit.propertyMapUrl}
                          size="sm"
                          variant="ghost"
                          className="shrink-0"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Apply */}
                  <div className="mt-auto pt-2" onClick={(e) => e.stopPropagation()}>
                    {successId === unit.unitId ? (
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-[#526b4d]">
                        <BedDouble size={15} />
                        Applied!
                      </div>
                    ) : (
                      <button
                        onClick={() => {
                          setApplyError('');
                          setPending(unit);
                        }}
                        className="h-11 w-full bg-[#172F3B] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#284653] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#708268]"
                      >
                        Apply Now
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setExpandedUnit(unit)}
                      className="mt-2.5 flex w-full items-center justify-end text-[11px] font-medium text-[#708268] hover:text-[#172F3B]"
                    >
                      <span>View details</span>
                      <ChevronRight size={13} className="ml-0.5" />
                    </button>
                  </div>
                </div>
                </motion.div>
              </ScrollReveal>
            );
          })}
        </div>
      )}

      {/* Expanded Unit Detail Modal */}
      <AnimatePresence>
        {expandedUnit && (() => {
          const gallery = expandedProperty?.images ?? [];
          const rawActiveImgUrl = gallery[activePhotoIdx]
            ? getImageUrl(gallery[activePhotoIdx].url)
            : expandedUnit.propertyCoverImageUrl
            ? getImageUrl(expandedUnit.propertyCoverImageUrl)
            : null;
          const activeImgUrl =
            rawActiveImgUrl && !failedImgUrls.has(rawActiveImgUrl) ? rawActiveImgUrl : null;
          const monthlyRent = Number(expandedUnit.monthlyRent);
          const annualRent = monthlyRent * 12;
          const unitStatus = expandedUnit.status ?? 'AVAILABLE';
          const allUnits = expandedProperty?.units ?? [];
          const otherUnits = allUnits.filter((u) => u.id !== expandedUnit.unitId);
          const availableCount = allUnits.filter((u) => u.status === 'AVAILABLE').length;
          const totalCount = expandedProperty?.totalUnits ?? allUnits.length;
          const rents = allUnits.map((u) => Number(u.monthlyRent)).filter((r) => !Number.isNaN(r));
          const propMinRent = rents.length > 0 ? Math.min(...rents) : monthlyRent;
          const propMaxRent = rents.length > 0 ? Math.max(...rents) : monthlyRent;

          return createPortal(
            <div
              data-lenis-prevent
              className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 md:p-8"
            >
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setExpandedUnit(null)}
                className="absolute inset-0 bg-black/75 backdrop-blur-md"
              />
              <motion.div
                layoutId={`expandable-unit-card-${expandedUnit.unitId}`}
                role="dialog"
                aria-modal="true"
                className="relative z-10 flex h-[84vh] max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#27404e] bg-[#121f26] shadow-2xl md:flex-row"
              >
                <div className="relative flex h-64 w-full shrink-0 bg-[#0b1419] md:h-full md:w-[46%]">
                  {activeImgUrl ? (
                    <motion.img
                      layoutId={`image-expandable-unit-card-${expandedUnit.unitId}`}
                      src={activeImgUrl}
                      alt={expandedUnit.propertyName}
                      onError={() => markImageFailed(activeImgUrl)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center p-8 text-center text-[#82917a]">
                      <Building2 size={48} className="stroke-[1.5]" />
                      <p className="mt-3 text-sm font-medium text-white/80">
                        No photos uploaded for this property
                      </p>
                    </div>
                  )}
                  {gallery.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setActivePhotoIdx((p) => (p > 0 ? p - 1 : gallery.length - 1))}
                        aria-label="Previous photo"
                        className="absolute left-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/80"
                      >
                        <ChevronLeft size={18} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActivePhotoIdx((p) => (p < gallery.length - 1 ? p + 1 : 0))}
                        aria-label="Next photo"
                        className="absolute right-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/80"
                      >
                        <ChevronRight size={18} />
                      </button>
                      <span className="absolute bottom-3 left-3 rounded-full bg-black/60 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                        {activePhotoIdx + 1} / {gallery.length}
                      </span>
                    </>
                  )}
                </div>

                <div data-lenis-prevent className="flex flex-1 flex-col overflow-y-auto p-6 md:p-8 text-white">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <motion.span
                        layoutId={`subtitle-expandable-unit-card-${expandedUnit.unitId}`}
                        className="inline-block text-xs font-bold tracking-widest text-[#9aaa91] uppercase"
                      >
                        {expandedUnit.propertyType ?? 'PROPERTY'} · {expandedUnit.unitType}
                      </motion.span>
                      <motion.h2
                        layoutId={`title-expandable-unit-card-${expandedUnit.unitId}`}
                        className="font-display text-2xl md:text-3xl font-bold tracking-tight text-white mt-1"
                      >
                        Unit {expandedUnit.unitNumber}
                      </motion.h2>
                      <p className="mt-1 text-sm font-semibold text-[#d7e2e7]">
                        {expandedUnit.propertyName}
                      </p>
                      <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[#9bb0bc]">
                        <MapPin size={14} className="shrink-0 text-[#9aaa91]" />
                        <span>{expandedUnit.propertyAddress}</span>
                      </div>
                      <div className="mt-3">
                        <ViewOnMap
                          propertyId={expandedUnit.propertyId}
                          propertyName={expandedUnit.propertyName}
                          address={expandedUnit.propertyAddress}
                          latitude={expandedUnit.latitude}
                          longitude={expandedUnit.longitude}
                          mapUrl={expandedUnit.propertyMapUrl}
                          variant="dark"
                          size="sm"
                        />
                      </div>
                    </div>
                    <button
                      onClick={() => setExpandedUnit(null)}
                      aria-label="Close dialog"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  {/* Pricing & Unit Specs Grid */}
                  <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5 border-t border-[#233a46] pt-5">
                    <div className="rounded-xl border border-[#233a46] bg-[#182b35] p-3 text-center">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9bb0bc]">
                        Monthly Rent
                      </span>
                      <p className="mt-1 text-sm font-bold text-white">
                        ₹{monthlyRent.toLocaleString()}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#233a46] bg-[#182b35] p-3 text-center">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9bb0bc]">
                        Annual Rent
                      </span>
                      <p className="mt-1 text-sm font-bold text-white">
                        ₹{annualRent.toLocaleString()}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#233a46] bg-[#182b35] p-3 text-center">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9bb0bc]">
                        Unit Type
                      </span>
                      <p className="mt-1 text-sm font-bold text-white">
                        {expandedUnit.unitType}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#233a46] bg-[#182b35] p-3 text-center">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9bb0bc]">
                        Status
                      </span>
                      <p className="mt-1 text-sm font-bold text-[#a9c49d]">
                        {unitStatus}
                      </p>
                    </div>
                  </div>

                  {/* About this Property */}
                  <div className="mt-5 space-y-4">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[#9aaa91]">
                        About this Property
                      </h4>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#c3d1d8]">
                        {loadingExpandedDetail
                          ? 'Loading property details…'
                          : expandedProperty?.description ||
                            `${expandedUnit.propertyName} is a ${expandedUnit.propertyType?.toLowerCase() ?? 'residential'} property located at ${expandedUnit.propertyAddress}.`}
                      </p>
                    </div>

                    {/* Billing & Availability Overview */}
                    <div className="rounded-xl border border-[#233a46] bg-[#162730] p-4">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[#9aaa91]">
                        Pricing & Lease Terms
                      </h4>
                      <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-[#c3d1d8]">
                        <div className="flex items-center justify-between border-b border-[#233a46] pb-1.5">
                          <span className="text-[#9bb0bc]">Monthly Base Rent</span>
                          <span className="font-semibold text-white">₹{monthlyRent.toLocaleString()}/mo</span>
                        </div>
                        <div className="flex items-center justify-between border-b border-[#233a46] pb-1.5">
                          <span className="text-[#9bb0bc]">Payment Cycle</span>
                          <span className="font-semibold text-white">Monthly (UPI / Card / NetBanking)</span>
                        </div>
                        {expandedProperty && (
                          <>
                            <div className="flex items-center justify-between border-b border-[#233a46] pb-1.5 sm:border-b-0 sm:pb-0">
                              <span className="text-[#9bb0bc]">Property Availability</span>
                              <span className="font-semibold text-[#a9c49d]">
                                {availableCount} of {totalCount} units open
                              </span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-[#9bb0bc]">Property Rent Range</span>
                              <span className="font-semibold text-white">
                                ₹{propMinRent.toLocaleString()}
                                {propMaxRent > propMinRent ? ` – ₹${propMaxRent.toLocaleString()}` : ''}
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Other Units in this Property */}
                    {otherUnits.length > 0 && (
                      <div>
                        <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#9aaa91]">
                          <Layers size={13} /> Other Units in {expandedUnit.propertyName} ({otherUnits.length})
                        </h4>
                        <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {otherUnits.slice(0, 4).map((u) => (
                            <div
                              key={u.id}
                              className="flex items-center justify-between rounded-lg border border-[#233a46] bg-[#182b35] px-3 py-2 text-xs"
                            >
                              <div>
                                <span className="font-semibold text-white">Unit {u.unitNumber}</span>
                                <span className="ml-1.5 text-[#9bb0bc]">· {u.unitType}</span>
                              </div>
                              <span className="font-semibold text-[#a9c49d]">
                                ₹{Number(u.monthlyRent).toLocaleString()}/mo
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-6 border-t border-[#233a46] pt-5 flex items-center justify-between gap-3">
                    <span className="text-xs text-[#9bb0bc]">
                      Direct owner review after submission
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setExpandedUnit(null)}
                        className="rounded-lg border border-[#355263] bg-[#182b35] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#203642]"
                      >
                        Close
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const target = expandedUnit;
                          setExpandedUnit(null);
                          setApplyError('');
                          setPending(target);
                        }}
                        className="rounded-lg bg-[#9aaa91] px-5 py-2.5 text-xs font-bold text-[#121f26] shadow transition hover:bg-[#b0c2a7]"
                      >
                        Apply Now · ₹{monthlyRent.toLocaleString()}/mo
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>,
            document.body
          );
        })()}
      </AnimatePresence>

      {/* Confirmation dialog */}
      {pending && (
        <ConfirmDialog
          unit={pending}
          onConfirm={handleApply}
          onCancel={() => setPending(null)}
          submitting={submitting}
        />
      )}
    </div>
  );
}
