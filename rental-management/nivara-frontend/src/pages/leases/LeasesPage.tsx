import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { leaseService } from '../../services/leaseService';
import { applicationService } from '../../services/applicationService';
import { useAuth } from '../../context/AuthContext';
import type { ApplicationResponse, LeaseResponse } from '../../types/api';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import ErrorMessage from '../../components/ui/ErrorMessage';
import EmptyState from '../../components/ui/EmptyState';
import StatusBadge, { statusForLease } from '../../components/ui/StatusBadge';
import { format } from 'date-fns';
import { Download, CreditCard, Plus } from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import CreateLeaseModal from './CreateLeaseModal';

export default function LeasesPage() {
  const { user } = useAuth();
  const isOwnerOrManager = user?.role === 'OWNER' || user?.role === 'MANAGER';

  const [leases, setLeases] = useState<LeaseResponse[]>([]);
  const [approvedApps, setApprovedApps] = useState<ApplicationResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloadError, setDownloadError] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    const leasesPromise = leaseService.list();
    const appsPromise = isOwnerOrManager
      ? applicationService.propertyApplications().catch(() => [] as ApplicationResponse[])
      : Promise.resolve([] as ApplicationResponse[]);

    Promise.all([leasesPromise, appsPromise])
      .then(([leaseList, appList]) => {
        setLeases(leaseList);
        const activeUnitIds = new Set(
          leaseList
            .filter((l) => l.status.toUpperCase() === 'ACTIVE')
            .map((l) => l.unitId)
        );
        setApprovedApps(
          appList.filter((a) => a.status === 'APPROVED' && !activeUnitIds.has(a.unitId))
        );
      })
      .catch(() => setError('Failed to load leases.'))
      .finally(() => setLoading(false));
  }, [isOwnerOrManager]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleDownload(leaseId: number) {
    setDownloadError('');
    try {
      const blob = await leaseService.downloadDocument(leaseId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lease-${leaseId}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setDownloadError('The lease document could not be downloaded. Please try again.');
    }
  }

  return (
    <div>
      <PageHeader
        title="Leases"
        description="Review rental terms and open billing or lease documents."
        action={
          isOwnerOrManager && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex h-10 items-center gap-2 bg-[#172F3B] px-4 text-xs font-semibold text-white transition hover:bg-[#284653]"
            >
              <Plus size={15} /> Create lease
            </button>
          )
        }
      />

      {loading && <LoadingSpinner />}
      {error && <ErrorMessage message={error} onRetry={load} />}
      {downloadError && (
        <div role="alert" className="mb-4 border border-[#e8c9c2] bg-[#fbefec] px-4 py-3 text-sm text-[#9b4e43]">
          {downloadError}
        </div>
      )}
      {!loading && !error && leases.length === 0 && (
        <div className="space-y-4">
          <EmptyState message="No leases found." />
          {isOwnerOrManager && approvedApps.length > 0 && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex h-10 items-center gap-2 bg-[#172F3B] px-4 text-xs font-semibold text-white transition hover:bg-[#284653]"
              >
                <Plus size={15} /> Create lease from approved application ({approvedApps.length})
              </button>
            </div>
          )}
        </div>
      )}

      {!loading && !error && leases.length > 0 && (
        <div className="space-y-4">
          {leases.map((lease) => (
            <div key={lease.id} className="border border-[#e7e5dc] bg-white p-5 transition-colors hover:border-[#b9c4b3] sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-[#172F3B]">{lease.tenantName}</h3>
                    <StatusBadge label={lease.status} variant={statusForLease(lease.status)} />
                  </div>
                  <p className="mt-1 text-sm text-[#52666b]">
                    <span className="font-medium">{lease.propertyName}</span>
                    {' · '}Unit {lease.unitNumber}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#738080]">
                    <span>
                      {format(new Date(lease.startDate), 'MMM d, yyyy')} &rarr;{' '}
                      {format(new Date(lease.endDate), 'MMM d, yyyy')}
                    </span>
                    <span className="font-semibold text-[#172F3B]">
                      ₹{Number(lease.monthlyRent).toLocaleString()}/mo
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    to={`/billing/${lease.id}`}
                    className="inline-flex h-9 items-center gap-1.5 border border-[#d9ded9] px-3 text-xs font-semibold text-[#52666b] transition hover:bg-[#F6F4EE] hover:text-[#172F3B]"
                  >
                    <CreditCard size={14} /> Billing
                  </Link>
                  <button
                    onClick={() => handleDownload(lease.id)}
                    className="inline-flex h-9 items-center gap-1.5 bg-[#172F3B] px-3 text-xs font-semibold text-white transition hover:bg-[#284653]"
                  >
                    <Download size={14} /> PDF
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreateModal && (
        <CreateLeaseModal
          applications={approvedApps}
          onClose={() => setShowCreateModal(false)}
          onCreated={() => {
            setShowCreateModal(false);
            load();
          }}
        />
      )}
    </div>
  );
}
