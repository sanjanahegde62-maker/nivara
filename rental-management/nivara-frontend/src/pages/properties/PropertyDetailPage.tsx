import { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { propertyService, unitService, getImageUrl } from '../../services/propertyService';
import type { PropertyDetailResponse, UnitResponse } from '../../types/api';
import { useAuth } from '../../context/AuthContext';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import ErrorMessage from '../../components/ui/ErrorMessage';
import EmptyState from '../../components/ui/EmptyState';
import UnitFormModal from './UnitFormModal';
import ManagerAssignModal from './ManagerAssignModal';
import PropertyFormModal from './PropertyFormModal';
import ViewOnMap from '../../components/properties/ViewOnMap';
import clsx from 'clsx';
import {
  ArrowLeft,
  Building2,
  MapPin,
  Home,
  DollarSign,
  Plus,
  Users,
  Pencil,
  Trash2,
  CheckCircle,
  Compass,
  FileText,
} from 'lucide-react';

const STATUS_PILL: Record<string, string> = {
  AVAILABLE: 'bg-[#edf2e9] text-[#526b4d]',
  VACANT: 'bg-[#edf2e9] text-[#526b4d]',
  OCCUPIED: 'bg-[#f5f0e5] text-[#866e43]',
  MAINTENANCE: 'bg-[#fbefec] text-[#9b4e43]',
};

export default function PropertyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const propertyId = Number(id);
  const { user } = useAuth();

  const [detail, setDetail] = useState<PropertyDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);

  const [showUnitModal, setShowUnitModal] = useState(false);
  const [editingUnit, setEditingUnit] = useState<UnitResponse | null>(null);
  const [showManagerModal, setShowManagerModal] = useState(false);
  const [showEditProperty, setShowEditProperty] = useState(false);
  const [deleteUnitError, setDeleteUnitError] = useState('');

  const isOwner = user?.role === 'OWNER';

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    setNotFound(false);
    propertyService
      .get(propertyId)
      .then((d) => {
        setDetail(d);
        if (d.images && d.images.length > 0) {
          const coverIdx = d.images.findIndex((img) => img.isCover);
          setSelectedPhotoIdx(coverIdx !== -1 ? coverIdx : 0);
        }
      })
      .catch((err) => {
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (status === 404 || status === 403) {
          setNotFound(true);
        } else {
          setError('Failed to load property details.');
        }
      })
      .finally(() => setLoading(false));
  }, [propertyId]);

  useEffect(() => { load(); }, [load]);

  async function handleDeleteUnit(unitId: number) {
    if (!confirm('Delete this unit? This cannot be undone.')) return;
    setDeleteUnitError('');
    try {
      await unitService.delete(propertyId, unitId);
      load();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Failed to delete unit. It may have active leases.';
      setDeleteUnitError(msg);
    }
  }

  if (loading) return <LoadingSpinner />;

  if (notFound) {
    return (
      <div className="flex flex-col items-center gap-4 py-20 text-center">
        <Building2 size={40} className="text-warm-300" />
        <h2 className="font-display text-xl font-semibold text-warm-900">Property not found</h2>
        <p className="text-sm text-warm-600">This property doesn't exist or you don't have access.</p>
        <Link to="/properties" className="btn-primary mt-2">
          <ArrowLeft size={16} /> Back to properties
        </Link>
      </div>
    );
  }

  if (error) return <ErrorMessage message={error} onRetry={load} />;
  if (!detail) return null;

  return (
    <div>
      {/* Breadcrumb + back */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 text-sm text-warm-600">
        <div className="flex items-center gap-2 min-w-0">
          <Link to="/properties" className="flex items-center gap-1 text-[#526b5a] transition-colors hover:text-[#172F3B]">
            <ArrowLeft size={14} /> Properties
          </Link>
          <span>/</span>
          <span className="font-medium text-[#172F3B] truncate">{detail.name}</span>
        </div>
        {(isOwner || user?.role === 'MANAGER') && (
          <div className="flex items-center gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${detail.isPublished !== false ? 'bg-[#edf2e9] text-[#526b4b]' : 'bg-[#fbefec] text-[#9b4e43]'}`}>
              {detail.isPublished !== false ? 'Published on Marketplace' : 'Unpublished (Private)'}
            </span>
            <button
              type="button"
              onClick={async () => {
                const nextPublished = detail.isPublished === false;
                try {
                  await propertyService.updateVisibility(propertyId, nextPublished);
                  setDetail((prev) => prev ? { ...prev, isPublished: nextPublished } : prev);
                } catch {
                  setError('Failed to update property visibility.');
                }
              }}
              className="rounded-lg border border-[#d9ded9] bg-white px-3 py-1.5 text-xs font-semibold text-[#172F3B] transition hover:bg-[#f6f4ee]"
            >
              {detail.isPublished !== false ? 'Unpublish' : 'Publish'}
            </button>
          </div>
        )}
      </div>

      {/* Photograph Gallery (Real photos uploaded by owner) */}
      {detail.images && detail.images.length > 0 && (
        <div className="mb-6 overflow-hidden border border-[#e7e5dc] bg-white">
          <div className="relative h-64 sm:h-96 w-full bg-[#121f26]">
            {detail.images[selectedPhotoIdx] && (
              <img
                src={getImageUrl(detail.images[selectedPhotoIdx].url) ?? ''}
                alt={detail.name}
                className="h-full w-full object-cover transition-all duration-300"
              />
            )}
            <div className="absolute top-4 left-4 flex items-center gap-2">
              <span className="rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md">
                Photo {selectedPhotoIdx + 1} of {detail.images.length}
              </span>
              {detail.images[selectedPhotoIdx]?.isCover && (
                <span className="rounded-full bg-[#172F3B] px-2.5 py-1 text-xs font-bold text-white border border-white/20">
                  ★ Cover photo
                </span>
              )}
            </div>
          </div>
          {detail.images.length > 1 && (
            <div className="flex gap-2.5 overflow-x-auto bg-[#faf9f5] p-3 border-t border-[#eeece6]">
              {detail.images.map((img, idx) => {
                const url = getImageUrl(img.url);
                return (
                  <button
                    key={img.id}
                    onClick={() => setSelectedPhotoIdx(idx)}
                    className={`relative h-16 w-24 shrink-0 overflow-hidden rounded border transition-all ${
                      idx === selectedPhotoIdx
                        ? 'border-[#526b4d] ring-2 ring-[#526b4d] scale-105'
                        : 'border-[#d9ded9] opacity-70 hover:opacity-100'
                    }`}
                  >
                    {url && (
                      <img
                        src={url}
                        alt={img.originalFileName}
                        className="h-full w-full object-cover"
                      />
                    )}
                    {img.isCover && (
                      <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1 text-[9px] text-white">
                        ★
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Header card */}
      <div className="mb-6 border border-[#e7e5dc] bg-white">
        <div className="p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center bg-[#edf0e9] text-[#607857]">
                <Building2 size={26} />
              </div>
              <div>
                <h1 className="font-display text-2xl font-medium text-[#172F3B]">{detail.name}</h1>
                <div className="mt-1 flex items-center gap-1.5 text-sm text-[#738080]">
                  <MapPin size={13} className="shrink-0 text-[#82917a]" />
                  {detail.address}
                </div>
                <span className="mt-2 inline-block bg-[#f1f0ea] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#52666b]">
                  {detail.propertyType.charAt(0) + detail.propertyType.slice(1).toLowerCase()}
                </span>
                {detail.description && (
                  <p className="mt-2 max-w-lg text-sm leading-6 text-[#738080]">{detail.description}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <ViewOnMap
                propertyId={detail.id}
                propertyName={detail.name}
                address={detail.address}
                latitude={detail.latitude}
                longitude={detail.longitude}
                mapUrl={detail.mapUrl}
                mapContentType={detail.mapContentType}
                mapOriginalFileName={detail.mapOriginalFileName}
                mapFileSize={detail.mapFileSize}
              />
              {isOwner && (
                <button
                  onClick={() => setShowEditProperty(true)}
                  className="inline-flex h-9 items-center gap-1.5 border border-[#d9ded9] px-3 text-xs font-semibold text-[#52666b] transition hover:bg-[#F6F4EE] hover:text-[#172F3B]"
                >
                  <Pencil size={14} /> Edit
                </button>
              )}
            </div>
          </div>

          {/* Stat row */}
          <div className="mt-5 grid grid-cols-3 gap-3 border-t border-[#eeece6] pt-5">
            <div className="text-center">
              <p className="font-display text-2xl font-medium text-[#172F3B]">{detail.totalUnits}</p>
              <p className="mt-0.5 text-xs font-medium text-[#738080]">Total units</p>
            </div>
            <div className="border-x border-[#eeece6] text-center">
              <p className="font-display text-2xl font-medium text-[#866e43]">{detail.occupiedUnits}</p>
              <p className="mt-0.5 text-xs font-medium text-[#738080]">Occupied</p>
            </div>
            <div className="text-center">
              <p className="font-display text-2xl font-medium text-[#607857]">{detail.vacantUnits}</p>
              <p className="mt-0.5 text-xs font-medium text-[#738080]">Vacant</p>
            </div>
          </div>
        </div>
      </div>

      {deleteUnitError && (
        <div role="alert" className="mb-4 border border-[#e8c9c2] bg-[#fbefec] px-4 py-3 text-sm text-[#9b4e43]">
          {deleteUnitError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Units section — takes 2/3 width on large screens */}
        <div className="lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-xl font-medium text-[#172F3B]">
              Units <span className="ml-1.5 text-sm font-normal text-warm-600">({detail.units.length})</span>
            </h2>
            <div className="flex items-center gap-2">
              <Link
                to={`/properties/${propertyId}/units`}
                className="inline-flex h-9 items-center gap-1.5 border border-[#d9ded9] px-3 text-xs font-semibold text-[#344e56] transition hover:bg-[#faf9f5]"
              >
                Manage units
              </Link>
              {isOwner && (
                <button
                  onClick={() => { setEditingUnit(null); setShowUnitModal(true); }}
                  className="inline-flex h-9 items-center gap-1.5 bg-[#172F3B] px-3 text-xs font-semibold text-white transition hover:bg-[#284653]"
                >
                  <Plus size={14} /> Add unit
                </button>
              )}
            </div>
          </div>

          {detail.units.length === 0 ? (
            <EmptyState message={isOwner ? 'No units yet. Add the first unit.' : 'No units are listed for this property yet.'} />
          ) : (
            <div className="space-y-3">
              {detail.units.map((u) => (
                <div key={u.id} className="flex flex-col items-start gap-4 border border-[#e7e5dc] bg-white px-4 py-4 sm:flex-row sm:items-center sm:px-5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center bg-[#edf0e9] text-[#607857]">
                    <Home size={18} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-[#172F3B]">Unit {u.unitNumber}</p>
                      <span
                        className={clsx(
                          'px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide',
                          STATUS_PILL[u.status] ?? 'bg-[#f1f0ea] text-[#52666b]'
                        )}
                      >
                        {u.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#738080]">{u.unitType}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 font-display font-semibold text-[#172F3B] sm:ml-auto">
                    <DollarSign size={14} className="text-[#71836a]" />
                    ₹{Number(u.monthlyRent).toLocaleString()}
                    <span className="text-xs font-normal text-[#738080]">/mo</span>
                  </div>
                  {isOwner && (
                    <div className="flex gap-1 shrink-0">
                      <button
                        onClick={() => { setEditingUnit(u); setShowUnitModal(true); }}
                        className="btn-ghost p-1.5 text-xs"
                        title="Edit unit"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        onClick={() => handleDeleteUnit(u.id)}
                        className="p-1.5 text-[#9b4e43] transition-colors hover:bg-[#fbefec]"
                        title="Delete unit"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Managers section — sidebar */}
        <div>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-warm-900">
              Managers
            </h2>
            {isOwner && (
              <button
                onClick={() => setShowManagerModal(true)}
                className="btn-ghost text-xs flex items-center gap-1"
              >
                <Users size={14} /> Manage
              </button>
            )}
          </div>

          {detail.managers.length === 0 ? (
            <div className="card p-5 text-center">
              <p className="text-sm text-warm-600">No managers assigned.</p>
              {isOwner && (
                <button
                  onClick={() => setShowManagerModal(true)}
                  className="btn-primary mt-3 text-xs py-1.5"
                >
                  <UserPlusIcon /> Assign manager
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {detail.managers.map((m) => (
                <div key={m.managerId} className="card flex items-center gap-3 p-4">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sage-100 text-xs font-bold text-sage-500 uppercase">
                    {m.managerName.slice(0, 2)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-warm-900 truncate">{m.managerName}</p>
                    <p className="text-xs text-warm-600 truncate">{m.managerEmail}</p>
                  </div>
                  <CheckCircle size={16} className="text-sage-400 shrink-0" />
                </div>
              ))}
            </div>
          )}

          {/* Occupancy visual */}
          {detail.totalUnits > 0 && (
            <div className="card mt-4 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-warm-700 mb-3">Occupancy</p>
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-ivory-200">
                <div
                  className="h-full rounded-full bg-terracotta-400 transition-all"
                  style={{ width: `${(detail.occupiedUnits / detail.totalUnits) * 100}%` }}
                />
              </div>
              <div className="mt-2 flex justify-between text-xs text-warm-600">
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2 w-2 rounded-full bg-terracotta-400" />
                  {detail.occupiedUnits} occupied
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2 w-2 rounded-full bg-ivory-300" />
                  {detail.vacantUnits} vacant
                </span>
              </div>
            </div>
          )}

          {/* Location & Property Map Card */}
          <div className="card mt-4 p-4 border border-[#e7e5dc] bg-white">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-warm-700 flex items-center gap-1.5">
                <Compass size={14} className="text-[#526b4d]" />
                Location & Plans
              </p>
              {detail.mapUrl && (
                <span className="rounded-full bg-[#edf2e9] px-2 py-0.5 text-[10px] font-bold text-[#526b4d]">
                  Plan attached
                </span>
              )}
            </div>

            <div className="text-xs text-[#738080] space-y-1.5 mb-3">
              <div className="flex items-start gap-1.5">
                <MapPin size={13} className="shrink-0 text-[#82917a] mt-0.5" />
                <span className="line-clamp-2">{detail.address}</span>
              </div>
              {detail.latitude && detail.longitude && (
                <div className="flex items-center gap-1 font-mono text-[11px] text-[#86928e] pl-4">
                  GPS: {detail.latitude.toFixed(4)}, {detail.longitude.toFixed(4)}
                </div>
              )}
              {detail.mapOriginalFileName && (
                <div className="flex items-center gap-1.5 pl-4 text-[11px] font-medium text-[#172F3B]">
                  <FileText size={12} className="text-[#526b4d]" />
                  <span className="truncate">{detail.mapOriginalFileName}</span>
                </div>
              )}
            </div>

            <ViewOnMap
              propertyId={detail.id}
              propertyName={detail.name}
              address={detail.address}
              latitude={detail.latitude}
              longitude={detail.longitude}
              mapUrl={detail.mapUrl}
              mapContentType={detail.mapContentType}
              mapOriginalFileName={detail.mapOriginalFileName}
              mapFileSize={detail.mapFileSize}
              className="w-full justify-center"
              size="sm"
            />
          </div>
        </div>
      </div>

      {/* Unit CRUD modal */}
      {showUnitModal && (
        <UnitFormModal
          propertyId={propertyId}
          existing={editingUnit}
          onClose={() => setShowUnitModal(false)}
          onSaved={() => { setShowUnitModal(false); load(); }}
        />
      )}

      {/* Manager assignment modal — OWNER only */}
      {showManagerModal && isOwner && (
        <ManagerAssignModal
          propertyId={propertyId}
          currentManagers={detail.managers}
          onClose={() => setShowManagerModal(false)}
          onChanged={() => { setShowManagerModal(false); load(); }}
        />
      )}

      {/* Property edit modal — OWNER only */}
      {showEditProperty && isOwner && detail && (
        <PropertyFormModal
          existing={{ id: detail.id, name: detail.name, address: detail.address, propertyType: detail.propertyType, description: detail.description, createdAt: '', updatedAt: '' }}
          onClose={() => setShowEditProperty(false)}
          onSaved={() => { setShowEditProperty(false); load(); }}
        />
      )}
    </div>
  );
}

// inline icon helper to avoid extra import
function UserPlusIcon() {
  return <Users size={14} className="mr-1" />;
}
