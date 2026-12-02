import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { unitService } from '../../services/propertyService';
import { useAuth } from '../../context/AuthContext';
import type { UnitResponse } from '../../types/api';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import ErrorMessage from '../../components/ui/ErrorMessage';
import EmptyState from '../../components/ui/EmptyState';
import UnitFormModal from './UnitFormModal';
import { ArrowLeft, Plus, Home, DollarSign } from 'lucide-react';
import clsx from 'clsx';
import PageHeader from '../../components/ui/PageHeader';

const STATUS_COLORS: Record<string, string> = {
  AVAILABLE: 'bg-[#edf2e9] text-[#526b4d]',
  VACANT: 'bg-[#edf2e9] text-[#526b4d]',
  OCCUPIED: 'bg-[#f5f0e5] text-[#866e43]',
  MAINTENANCE: 'bg-[#fbefec] text-[#9b4e43]',
};

export default function UnitsPage() {
  const { propertyId } = useParams<{ propertyId: string }>();
  const pid = Number(propertyId);
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const [units, setUnits] = useState<UnitResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<UnitResponse | null>(null);
  const [deleteError, setDeleteError] = useState('');

  function load() {
    setLoading(true);
    setError('');
    unitService
      .list(pid)
      .then(setUnits)
      .catch(() => setError('Failed to load units.'))
      .finally(() => setLoading(false));
  }
  useEffect(() => { load(); }, [pid]);

  async function handleDelete(unitId: number) {
    if (!confirm('Delete this unit? This cannot be undone.')) return;
    setDeleteError('');
    try {
      await unitService.delete(pid, unitId);
      setUnits((prev) => prev.filter((u) => u.id !== unitId));
    } catch {
      setDeleteError('Could not delete this unit. It may have active leases or applications.');
    }
  }

  return (
    <div>
      <div className="mb-3"><Link to={`/properties/${pid}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#526b5a] hover:text-[#172F3B]"><ArrowLeft size={14} /> Property details</Link></div>
      <PageHeader title="Units" description={`Units registered under property #${pid}.`} action={isOwner && <button onClick={() => { setEditing(null); setShowModal(true); }} className="inline-flex h-10 items-center gap-2 bg-[#172F3B] px-4 text-sm font-semibold text-white transition hover:bg-[#284653] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#708268]"><Plus size={16} /> Add unit</button>} />

      {loading && <LoadingSpinner />}
      {error && <ErrorMessage message={error} onRetry={load} />}
      {deleteError && <div role="alert" className="mb-4 border border-[#e8c9c2] bg-[#fbefec] px-4 py-3 text-sm text-[#9b4e43]">{deleteError}</div>}
      {!loading && !error && units.length === 0 && (
        <EmptyState message={isOwner ? 'No units yet. Add the first unit for this property.' : 'No units are listed for this property yet.'} />
      )}

      {!loading && !error && units.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {units.map((u) => (
            <div key={u.id} className="border border-[#e7e5dc] bg-white p-5 transition-colors hover:border-[#b9c4b3]">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center bg-[#edf0e9] text-[#607857]">
                    <Home size={18} />
                  </div>
                  <div>
                    <p className="font-semibold text-[#172F3B]">Unit {u.unitNumber}</p>
                    <p className="text-xs text-[#758181] capitalize">{u.unitType.toLowerCase()}</p>
                  </div>
                </div>
                <span
                  className={clsx(
                    'px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide',
                    STATUS_COLORS[u.status] ?? 'bg-[#f1f0ea] text-[#52666b]'
                  )}
                >
                  {u.status}
                </span>
              </div>
              <div className="mt-4 flex items-center gap-1.5 text-lg font-display font-semibold text-[#172F3B]">
                <DollarSign size={16} className="text-[#71836a]" />
                ₹{Number(u.monthlyRent).toLocaleString()}
                <span className="text-sm font-normal text-[#758181]">/mo</span>
              </div>
              {isOwner && <div className="mt-3 flex gap-2 border-t border-[#eeece6] pt-3">
                <button
                  onClick={() => { setEditing(u); setShowModal(true); }}
                  className="flex-1 px-3 py-2 text-xs font-semibold text-[#52666b] transition hover:bg-[#F6F4EE] hover:text-[#172F3B]"
                >
                  Edit
                </button>
                <button
                  onClick={() => handleDelete(u.id)}
                  className="flex-1 px-3 py-2 text-xs font-semibold text-[#9b4e43] transition hover:bg-[#fbefec]"
                >
                  Delete
                </button>
              </div>}
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <UnitFormModal
          propertyId={pid}
          existing={editing}
          onClose={() => setShowModal(false)}
          onSaved={() => { setShowModal(false); load(); }}
        />
      )}
    </div>
  );
}
