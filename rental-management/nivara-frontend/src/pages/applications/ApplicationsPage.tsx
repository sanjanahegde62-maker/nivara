
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { applicationService } from '../../services/applicationService';
import { leaseService } from '../../services/leaseService';
import type { ApplicationResponse } from '../../types/api';
import { useAuth } from '../../context/AuthContext';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import ErrorMessage from '../../components/ui/ErrorMessage';
import EmptyState from '../../components/ui/EmptyState';
import StatusBadge, { statusForApplication } from '../../components/ui/StatusBadge';
import { format } from 'date-fns';
import { CheckCircle, XCircle, FileText, MapPin, Clock } from 'lucide-react';
import CreateLeaseModal from '../leases/CreateLeaseModal';
import PageHeader from '../../components/ui/PageHeader';
import FilterDisclosure, { type FilterItem } from '../../components/ui/FilterDisclosure';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/Dialog';

function formatDate(value?: string) {
  if (!value) return 'Date unavailable';
  try {
    return format(new Date(value), 'MMM d, yyyy');
  } catch {
    return 'Date unavailable';
  }
}

/** Inline confirmation for approve/reject */
function ReviewConfirmDialog({
  app,
  decision,
  onConfirm,
  onCancel,
  submitting,
}: {
  app: ApplicationResponse;
  decision: 'APPROVED' | 'REJECTED';
  onConfirm: () => void;
  onCancel: () => void;
  submitting: boolean;
}) {
  const isApprove = decision === 'APPROVED';
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !submitting) onCancel(); }}>
      <DialogContent className="max-w-md p-6" disableBackdropClose={submitting}>
        <DialogHeader className="pr-8">
          <DialogTitle>
            {isApprove ? 'Approve Application' : 'Reject Application'}
          </DialogTitle>
          <DialogDescription className="mt-2 text-sm text-warm-700">
            {isApprove ? 'Approve' : 'Reject'} the application from{' '}
            <span className="font-semibold text-warm-900">{app.tenantName}</span> for Unit{' '}
            <span className="font-semibold text-warm-900">{app.unitNumber}</span> at{' '}
            <span className="font-semibold text-warm-900">{app.propertyName}</span>?
          </DialogDescription>
        </DialogHeader>
        <DialogClose onClick={onCancel} disabled={submitting} />
        {isApprove && (
          <p className="mt-1.5 text-xs text-warm-500">
            Approving will mark the unit as occupied and allow a lease to be created.
          </p>
        )}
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
            className={`flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold text-white transition-colors disabled:opacity-50 ${
              isApprove
                ? 'bg-[#526b4d] hover:bg-[#42563e]'
                : 'bg-[#9b4e43] hover:bg-[#843f35]'
            }`}
          >
            {submitting
              ? 'Processing…'
              : isApprove
              ? 'Yes, Approve'
              : 'Yes, Reject'}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function ApplicationsPage() {
  const { user } = useAuth();
  const [applications, setApplications] = useState<ApplicationResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');

  // Confirmation dialog state
  const [confirm, setConfirm] = useState<{
    app: ApplicationResponse;
    decision: 'APPROVED' | 'REJECTED';
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Lease creation modal
  const [leaseApp, setLeaseApp] = useState<ApplicationResponse | null>(null);
  const [activeLeaseUnitIds, setActiveLeaseUnitIds] = useState<Set<number>>(new Set());
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  function load() {
    setLoading(true);
    setError('');
    const appsPromise =
      user?.role === 'TENANT'
        ? applicationService.myApplications()
        : applicationService.propertyApplications();
    const leasesPromise =
      user?.role === 'OWNER' || user?.role === 'MANAGER'
        ? leaseService.list().catch(() => [])
        : Promise.resolve([]);

    Promise.all([appsPromise, leasesPromise])
      .then(([apps, leases]) => {
        setApplications(apps);
        setActiveLeaseUnitIds(
          new Set(
            leases
              .filter((l) => l.status.toUpperCase() === 'ACTIVE')
              .map((l) => l.unitId)
          )
        );
      })
      .catch(() => setError('Failed to load applications.'))
      .finally(() => setLoading(false));
  }
  useEffect(() => { load(); }, [user]);

  async function handleReview(app: ApplicationResponse, decision: 'APPROVED' | 'REJECTED') {
    setSubmitting(true);
    setActionError('');
    try {
      const updated = await applicationService.review(app.id, decision);
      setApplications((prev) => prev.map((a) => (a.id === app.id ? updated : a)));
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Action failed. Please try again.';
      setActionError(msg);
    } finally {
      setSubmitting(false);
      setConfirm(null);
    }
  }

  const isOwnerOrManager = user?.role === 'OWNER' || user?.role === 'MANAGER';

  const filterItems: FilterItem[] = [
    { id: 'ALL', label: 'All Applications', icon: FileText, count: applications.length },
    { id: 'PENDING', label: 'Pending Review', icon: Clock, count: applications.filter((a) => a.status === 'PENDING').length },
    { id: 'APPROVED', label: 'Approved', icon: CheckCircle, count: applications.filter((a) => a.status === 'APPROVED').length },
    { id: 'REJECTED', label: 'Rejected', icon: XCircle, count: applications.filter((a) => a.status === 'REJECTED').length },
  ];

  const filteredApplications = statusFilter === 'ALL'
    ? applications
    : applications.filter((a) => a.status === statusFilter);

  return (
    <div>
      <PageHeader
        title="Applications"
        description={user?.role === 'TENANT'
          ? 'Track your rental applications'
          : 'Review tenant applications for your properties'}
        action={
          applications.length > 0 && (
            <FilterDisclosure
              items={filterItems}
              activeId={statusFilter}
              onChange={setStatusFilter}
              title="Filter status"
            />
          )
        }
      />

      {loading && <LoadingSpinner />}
      {error && <ErrorMessage message={error} onRetry={load} />}

      {actionError && (
        <div role="alert" className="mb-4 border border-[#e8c9c2] bg-[#fbefec] px-4 py-3 text-sm text-[#9b4e43]">
          {actionError}
        </div>
      )}

      {!loading && !error && applications.length === 0 && (
        <EmptyState message="No applications found." />
      )}

      {!loading && !error && applications.length > 0 && filteredApplications.length === 0 && (
        <EmptyState message={`No applications found with status "${statusFilter.toLowerCase()}".`} />
      )}

      {!loading && !error && filteredApplications.length > 0 && (
        <div className="overflow-x-auto border-y border-[#e7e5dc] bg-white">
          <table className="w-full min-w-[760px] text-left">
            <thead className="border-b border-[#e7e5dc] bg-[#faf9f5] text-[10px] uppercase tracking-wide text-[#84908d]">
              <tr>
                <th className="px-4 py-3 font-semibold">Tenant</th>
                <th className="px-4 py-3 font-semibold">Unit</th>
                <th className="px-4 py-3 font-semibold">Property</th>
                <th className="px-4 py-3 font-semibold">Applied</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                {isOwnerOrManager && <th className="px-4 py-3 font-semibold">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredApplications.map((app) => (
                <tr key={app.id} className="border-b border-[#eeece6] text-sm last:border-0">
                  <td className="px-4 py-4 font-medium text-[#344e56]">{app.tenantName}</td>
                  <td className="px-4 py-4">
                    <span className="text-warm-600">Unit</span>{' '}
                    <span className="font-medium">{app.unitNumber}</span>
                    <span className="ml-1.5 text-xs text-warm-400">#{app.unitId}</span>
                  </td>
                  <td className="px-4 py-4">
                    <p className="font-medium text-warm-900">{app.propertyName}</p>
                    <p className="flex items-center gap-1 text-xs text-warm-500">
                      <MapPin size={10} className="shrink-0" />
                      {app.propertyAddress}
                    </p>
                  </td>
                  <td className="px-4 py-4 text-xs text-[#738080]">
                    {formatDate(app.appliedAt)}
                  </td>
                  <td className="px-4 py-4">
                    <StatusBadge label={app.status} variant={statusForApplication(app.status)} />
                  </td>
                  {isOwnerOrManager && (
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-2">
                        {app.status === 'PENDING' && (
                          <>
                            <button
                              onClick={() => setConfirm({ app, decision: 'APPROVED' })}
                              className="flex h-8 items-center gap-1 bg-[#edf2e9] px-2.5 text-xs font-semibold text-[#526b4d] transition-colors hover:bg-[#dfe8d8]"
                            >
                              <CheckCircle size={13} /> Approve
                            </button>
                            <button
                              onClick={() => setConfirm({ app, decision: 'REJECTED' })}
                              className="flex h-8 items-center gap-1 bg-[#fbefec] px-2.5 text-xs font-semibold text-[#9b4e43] transition-colors hover:bg-[#f6dfda]"
                            >
                              <XCircle size={13} /> Reject
                            </button>
                          </>
                        )}
                        {app.status === 'APPROVED' && (
                          activeLeaseUnitIds.has(app.unitId) ? (
                            <Link
                              to="/leases"
                              className="flex h-8 items-center gap-1 bg-[#edf2e9] px-2.5 text-xs font-semibold text-[#526b4d] transition-colors hover:bg-[#dfe8d8]"
                            >
                              <CheckCircle size={13} /> Lease active
                            </Link>
                          ) : (
                            <button
                              onClick={() => setLeaseApp(app)}
                              className="flex h-8 items-center gap-1 bg-[#f5f0e5] px-2.5 text-xs font-semibold text-[#866e43] transition-colors hover:bg-[#ece4d3]"
                            >
                              <FileText size={13} /> Create lease
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Review confirmation dialog */}
      {confirm && (
        <ReviewConfirmDialog
          app={confirm.app}
          decision={confirm.decision}
          onConfirm={() => handleReview(confirm.app, confirm.decision)}
          onCancel={() => setConfirm(null)}
          submitting={submitting}
        />
      )}

      {/* Lease creation modal */}
      {leaseApp && (
        <CreateLeaseModal
          application={leaseApp}
          onClose={() => setLeaseApp(null)}
          onCreated={() => { setLeaseApp(null); load(); }}
        />
      )}
    </div>
  );
}
