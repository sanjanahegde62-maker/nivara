import { useEffect, useState } from 'react';
import { propertyService } from '../../services/propertyService';
import { useAuth } from '../../context/AuthContext';
import type { PropertyResponse } from '../../types/api';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import ErrorMessage from '../../components/ui/ErrorMessage';
import EmptyState from '../../components/ui/EmptyState';
import PropertyFormModal from './PropertyFormModal';
import StaffInviteModal from './StaffInviteModal';
import ExpandablePropertyCard from '../../components/properties/ExpandablePropertyCard';
import { ScrollReveal } from '../../components/ui/ScrollReveal';
import { Plus, Search, SlidersHorizontal, Mail } from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';

export default function PropertiesPage() {
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const [properties, setProperties] = useState<PropertyResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState('ALL');
  const [showModal, setShowModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [editing, setEditing] = useState<PropertyResponse | null>(null);
  const [deleteError, setDeleteError] = useState('');

  function load() {
    setLoading(true);
    setError('');
    propertyService
      .list()
      .then(setProperties)
      .catch(() => setError('Failed to load properties.'))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  function openCreate() {
    setEditing(null);
    setShowModal(true);
  }

  function openEdit(p: PropertyResponse) {
    setEditing(p);
    setShowModal(true);
  }

  async function handleDelete(id: number) {
    if (!confirm('Are you sure you want to delete this property? This cannot be undone.')) return;
    setDeleteError('');
    try {
      await propertyService.delete(id);
      setProperties((prev) => prev.filter((p) => p.id !== id));
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Failed to delete property. It may have active units or leases.';
      setDeleteError(msg);
    }
  }

  // Filter properties by search term and selected type
  const filteredProperties = properties.filter((p) => {
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.address.toLowerCase().includes(q) ||
      p.propertyType.toLowerCase().includes(q) ||
      (p.description && p.description.toLowerCase().includes(q));

    const matchesType = selectedType === 'ALL' || p.propertyType === selectedType;

    return matchesSearch && matchesType;
  });

  const propertyTypes = Array.from(new Set(properties.map((p) => p.propertyType)));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Properties"
        description="Explore the properties in your portfolio and review their details."
        action={
          isOwner && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setShowInviteModal(true)}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#c9d4c5] bg-[#f4f7f2] px-3.5 text-sm font-semibold text-[#3b5437] shadow-xs transition hover:bg-[#e7eee4] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#708268]"
              >
                <Mail size={16} /> Invite staff
              </button>
              <button
                onClick={openCreate}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#172F3B] px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-[#284653] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#708268]"
              >
                <Plus size={16} /> Add property
              </button>
            </div>
          )
        }
      />

      {/* Filter and Search Bar */}
      {!loading && !error && properties.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#899390]" />
            <input
              type="text"
              placeholder="Search by property name, address, or type…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-10 w-full rounded-lg border border-[#d9ded9] bg-white pl-10 pr-4 text-sm text-[#172F3B] placeholder-[#899390] focus:border-[#526b4d] focus:outline-none focus:ring-1 focus:ring-[#526b4d]"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
            <span className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#738080]">
              <SlidersHorizontal size={13} /> Filter:
            </span>
            <button
              onClick={() => setSelectedType('ALL')}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                selectedType === 'ALL'
                  ? 'bg-[#172F3B] text-white shadow-sm'
                  : 'bg-white text-[#52666b] border border-[#d9ded9] hover:bg-[#f5f4ef]'
              }`}
            >
              All ({properties.length})
            </button>
            {propertyTypes.map((t) => {
              const count = properties.filter((p) => p.propertyType === t).length;
              return (
                <button
                  key={t}
                  onClick={() => setSelectedType(t)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition whitespace-nowrap ${
                    selectedType === t
                      ? 'bg-[#172F3B] text-white shadow-sm'
                      : 'bg-white text-[#52666b] border border-[#d9ded9] hover:bg-[#f5f4ef]'
                  }`}
                >
                  {t.charAt(0) + t.slice(1).toLowerCase()} ({count})
                </button>
              );
            })}
          </div>
        </div>
      )}

      {loading && <LoadingSpinner />}
      {error && <ErrorMessage message={error} onRetry={load} />}

      {deleteError && (
        <div role="alert" className="border border-[#e8c9c2] bg-[#fbefec] p-4 text-sm text-[#9b4e43] rounded-lg">
          {deleteError}
        </div>
      )}

      {!loading && !error && properties.length === 0 && (
        <EmptyState
          message={
            isOwner
              ? 'No properties yet. Add your first property with photos to get started.'
              : 'No properties are currently assigned to your account.'
          }
        />
      )}

      {!loading && !error && properties.length > 0 && filteredProperties.length === 0 && (
        <div className="py-12 text-center text-sm text-[#738080]">
          No properties match "{searchQuery}". Try adjusting your search or filters.
        </div>
      )}

      {/* Redesigned Image-Led Expandable Cards Grid */}
      {!loading && !error && filteredProperties.length > 0 && (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredProperties.map((p, idx) => (
            <ScrollReveal key={p.id} delayMs={(idx % 6) * 70}>
              <ExpandablePropertyCard
                property={p}
                isOwner={isOwner}
                onEdit={openEdit}
                onDelete={handleDelete}
              />
            </ScrollReveal>
          ))}
        </div>
      )}

      {/* Property Creation & Editing Modal with Image Uploads & SaveToggle */}
      {showModal && (
        <PropertyFormModal
          existing={editing}
          onClose={() => setShowModal(false)}
          onSaved={() => {
            setShowModal(false);
            load();
          }}
        />
      )}

      {/* Staff Invitation Modal for Owners */}
      {showInviteModal && (
        <StaffInviteModal
          properties={properties}
          onClose={() => setShowInviteModal(false)}
        />
      )}
    </div>
  );
}
