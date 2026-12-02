import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { leaseService } from '../../services/leaseService';
import type { LeaseResponse } from '../../types/api';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import ErrorMessage from '../../components/ui/ErrorMessage';
import EmptyState from '../../components/ui/EmptyState';
import StatusBadge, { statusForLease } from '../../components/ui/StatusBadge';
import { format } from 'date-fns';
import { Download, CreditCard } from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';

export default function LeasesPage() {
  const [leases, setLeases] = useState<LeaseResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloadError, setDownloadError] = useState('');

  function load() {
    setLoading(true);
    setError('');
    leaseService
      .list()
      .then(setLeases)
      .catch(() => setError('Failed to load leases.'))
      .finally(() => setLoading(false));
  }
  useEffect(() => { load(); }, []);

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
      <PageHeader title="Leases" description="Review rental terms and open billing or lease documents." />

      {loading && <LoadingSpinner />}
      {error && <ErrorMessage message={error} onRetry={load} />}
      {downloadError && <div role="alert" className="mb-4 border border-[#e8c9c2] bg-[#fbefec] px-4 py-3 text-sm text-[#9b4e43]">{downloadError}</div>}
      {!loading && !error && leases.length === 0 && (
        <EmptyState message="No leases found." />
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
                      {format(new Date(lease.startDate), 'MMM d, yyyy')} →{' '}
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
    </div>
  );
}
