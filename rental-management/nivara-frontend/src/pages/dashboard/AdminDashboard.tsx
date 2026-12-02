import { useCallback, useEffect, useState } from 'react';
import { format } from 'date-fns';
import {
  Building2,
  CheckCircle2,
  Clock3,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { authService } from '../../services/authService';
import type { OwnerOnboardingResponse } from '../../types/api';

interface Props {
  name: string;
}

export default function AdminDashboard({ name }: Props) {
  const [requests, setRequests] = useState<OwnerOnboardingResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('PENDING');
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await authService.listOwnerOnboardingRequests();
      setRequests(data);
    } catch {
      setError('Could not load owner applications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleApprove(req: OwnerOnboardingResponse) {
    setProcessingId(req.id);
    setError('');
    setNotice('');
    try {
      await authService.approveOwnerOnboarding(req.id);
      setNotice(`Approved ${req.name} (${req.email}) as an independent Owner.`);
      await load();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Failed to approve application.';
      setError(msg);
    } finally {
      setProcessingId(null);
    }
  }

  async function handleReject(req: OwnerOnboardingResponse) {
    setProcessingId(req.id);
    setError('');
    setNotice('');
    try {
      await authService.rejectOwnerOnboarding(req.id, rejectReason.trim() || undefined);
      setNotice(`Rejected application for ${req.email}.`);
      setRejectingId(null);
      setRejectReason('');
      await load();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Failed to reject application.';
      setError(msg);
    } finally {
      setProcessingId(null);
    }
  }

  const pendingCount = requests.filter((r) => r.status === 'PENDING').length;
  const approvedCount = requests.filter((r) => r.status === 'APPROVED').length;
  const rejectedCount = requests.filter((r) => r.status === 'REJECTED').length;
  const visible =
    statusFilter === 'ALL' ? requests : requests.filter((r) => r.status === statusFilter);

  return (
    <div className="space-y-7 sm:space-y-9">
      <header className="flex flex-col justify-between gap-4 border-b border-[#dfdfd7] pb-6 sm:flex-row sm:items-end dark:border-[#2c313d]">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#71836a] dark:text-[#9bb592]">
            <ShieldCheck size={14} /> Platform Administration · {name.split(' ')[0]}
          </p>
          <h1 className="mt-1 font-display text-3xl font-medium tracking-tight text-[#172F3B] sm:text-4xl dark:text-[#f4f4f6]">
            Owner Applications
          </h1>
          <p className="mt-2 text-sm text-[#738080] dark:text-[#9ea7b8]">
            Review, approve, or reject independent property owner applications. Approved applicants start with an isolated portfolio.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex h-9 items-center gap-2 self-start border border-[#d9ded9] bg-white px-3.5 text-xs font-semibold text-[#52666b] transition hover:text-[#172F3B] disabled:opacity-60 sm:self-auto dark:border-[#2c313d] dark:bg-[#181b22] dark:text-[#c7cfd9]"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </header>

      <section className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="border border-[#e7e5dc] bg-white p-4 sm:p-5 dark:border-[#2c313d] dark:bg-[#181b22]">
          <p className="text-[10px] font-semibold uppercase tracking-[.14em] text-[#758181]">Pending Review</p>
          <p className="mt-1 font-display text-3xl font-medium text-[#172F3B] dark:text-[#f4f4f6]">{pendingCount}</p>
        </div>
        <div className="border border-[#e7e5dc] bg-white p-4 sm:p-5 dark:border-[#2c313d] dark:bg-[#181b22]">
          <p className="text-[10px] font-semibold uppercase tracking-[.14em] text-[#758181]">Approved</p>
          <p className="mt-1 font-display text-3xl font-medium text-[#526b4b] dark:text-[#9bb592]">{approvedCount}</p>
        </div>
        <div className="border border-[#e7e5dc] bg-white p-4 sm:p-5 dark:border-[#2c313d] dark:bg-[#181b22]">
          <p className="text-[10px] font-semibold uppercase tracking-[.14em] text-[#758181]">Rejected</p>
          <p className="mt-1 font-display text-3xl font-medium text-[#9b4e43] dark:text-[#e58e80]">{rejectedCount}</p>
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        {(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              statusFilter === tab
                ? 'bg-[#172F3B] text-white dark:bg-[#2c4a58]'
                : 'border border-[#d9ded9] bg-white text-[#52666b] hover:bg-[#f6f4ee] dark:border-[#2c313d] dark:bg-[#181b22] dark:text-[#c7cfd9]'
            }`}
          >
            {tab === 'ALL' ? `All (${requests.length})` : tab.charAt(0) + tab.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="border border-[#e8c9c2] bg-[#fbefec] px-4 py-3 text-sm text-[#9b4e43] dark:border-[#5b312d] dark:bg-[#281918] dark:text-[#f0a89c]">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="border border-[#d5e0d0] bg-[#f1f5ee] px-4 py-3 text-sm text-[#526b4b] dark:border-[#2e3f33] dark:bg-[#19231d] dark:text-[#b6d1ad]">
          {notice}
        </p>
      )}

      {loading ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="h-28 animate-pulse border border-[#e7e5dc] bg-white dark:border-[#2c313d] dark:bg-[#181b22]" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="border border-[#e7e5dc] bg-white p-8 text-center text-sm text-[#738080] dark:border-[#2c313d] dark:bg-[#181b22] dark:text-[#9ea7b8]">
          No {statusFilter === 'ALL' ? '' : statusFilter.toLowerCase()} owner applications found.
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((req) => (
            <article
              key={req.id}
              className="border border-[#e7e5dc] bg-white p-5 dark:border-[#2c313d] dark:bg-[#181b22]"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-lg font-medium text-[#172F3B] dark:text-[#f4f4f6]">
                      {req.name}
                    </h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        req.status === 'PENDING'
                          ? 'bg-[#fdf6e4] text-[#8a6513] dark:bg-[#332a14] dark:text-[#e6c36a]'
                          : req.status === 'APPROVED'
                          ? 'bg-[#edf2e9] text-[#526b4b] dark:bg-[#1f2e24] dark:text-[#9bb592]'
                          : 'bg-[#fbefec] text-[#9b4e43] dark:bg-[#341e1d] dark:text-[#f0a89c]'
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#657579] dark:text-[#9ea7b8]">
                    <span className="inline-flex items-center gap-1">
                      <Mail size={13} /> {req.email}
                    </span>
                    {req.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone size={13} /> {req.phone}
                      </span>
                    )}
                    {req.businessName && (
                      <span className="inline-flex items-center gap-1">
                        <Building2 size={13} /> {req.businessName}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Clock3 size={13} /> Submitted {format(new Date(req.createdAt), 'MMM d, yyyy')}
                    </span>
                  </div>

                  {req.notes && (
                    <p className="pt-1 text-xs text-[#52666b] dark:text-[#c7cfd9]">
                      Applicant notes: {req.notes}
                    </p>
                  )}

                  {req.status !== 'PENDING' && req.reviewedByName && (
                    <p className="text-[11px] text-[#738080] dark:text-[#9ea7b8]">
                      Reviewed by {req.reviewedByName}
                      {req.reviewedAt ? ` on ${format(new Date(req.reviewedAt), 'MMM d, yyyy')}` : ''}
                    </p>
                  )}

                  {req.status === 'REJECTED' && req.rejectionReason && (
                    <p className="text-xs font-medium text-[#9b4e43] dark:text-[#f0a89c]">
                      Rejection reason: {req.rejectionReason}
                    </p>
                  )}
                </div>

                {req.status === 'PENDING' && (
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={processingId === req.id}
                      onClick={() => void handleApprove(req)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#172F3B] px-3.5 text-xs font-semibold text-white transition hover:bg-[#284653] disabled:opacity-60 dark:bg-[#2c4a58]"
                    >
                      <CheckCircle2 size={14} /> Approve
                    </button>
                    <button
                      type="button"
                      disabled={processingId === req.id}
                      onClick={() => {
                        setRejectingId(rejectingId === req.id ? null : req.id);
                        setRejectReason('');
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#e8c9c2] bg-white px-3.5 text-xs font-semibold text-[#9b4e43] transition hover:bg-[#fbefec] disabled:opacity-60 dark:border-[#5b312d] dark:bg-[#1a1e26] dark:text-[#f0a89c]"
                    >
                      <XCircle size={14} /> Reject
                    </button>
                  </div>
                )}
              </div>

              {rejectingId === req.id && (
                <div className="mt-4 flex flex-col gap-2 border-t border-[#eeece6] pt-3 sm:flex-row dark:border-[#2c313d]">
                  <input
                    type="text"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Enter rejection reason (optional)…"
                    className="h-9 flex-1 rounded-lg border border-[#d9ded9] bg-white px-3 text-xs text-[#172F3B] dark:border-[#2c313d] dark:bg-[#14171d] dark:text-[#f4f4f6]"
                  />
                  <button
                    type="button"
                    disabled={processingId === req.id}
                    onClick={() => void handleReject(req)}
                    className="h-9 rounded-lg bg-[#9b4e43] px-3.5 text-xs font-semibold text-white transition hover:bg-[#7f3c33] disabled:opacity-60"
                  >
                    Confirm Reject
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
