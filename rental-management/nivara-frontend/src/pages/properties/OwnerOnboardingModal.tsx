import { useEffect, useState } from 'react';
import { Building2, Check, XCircle, RefreshCw } from 'lucide-react';
import { authService } from '../../services/authService';
import type { OwnerOnboardingResponse } from '../../types/api';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/Dialog';

interface Props {
  onClose: () => void;
  onUpdated?: () => void;
}

export default function OwnerOnboardingModal({ onClose, onUpdated }: Props) {
  const [requests, setRequests] = useState<OwnerOnboardingResponse[]>([]);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [processingId, setProcessingId] = useState<number | null>(null);

  async function loadRequests() {
    setLoading(true);
    setError('');
    try {
      const data = await authService.listOwnerOnboardingRequests();
      setRequests(Array.isArray(data) ? data : []);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Could not load owner onboarding applications.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadRequests();
  }, []);

  async function handleApprove(req: OwnerOnboardingResponse) {
    setProcessingId(req.id);
    setError('');
    setNotice('');
    try {
      await authService.approveOwnerOnboarding(req.id);
      setNotice(`Approved ${req.email} as Property Owner.`);
      await loadRequests();
      onUpdated?.();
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
      await authService.rejectOwnerOnboarding(req.id);
      setNotice(`Rejected application for ${req.email}.`);
      await loadRequests();
      onUpdated?.();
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
  const visibleRequests =
    statusFilter === 'ALL' ? requests : requests.filter((r) => r.status === statusFilter);

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="flex max-w-2xl flex-col overflow-hidden p-0">
        <DialogHeader className="flex-row items-center justify-between space-y-0 border-b border-[#e8e6df] px-6 py-4 pr-12 dark:border-[#2c313d]">
          <div className="flex items-center gap-2">
            <Building2 size={18} className="text-[#172F3B] dark:text-[#f4f4f6]" />
            <DialogTitle className="text-base font-semibold">
              Owner Onboarding Requests
            </DialogTitle>
            {pendingCount > 0 && (
              <span className="rounded-full bg-[#fdf6e4] px-2 py-0.5 text-[11px] font-semibold text-[#8a6513]">
                {pendingCount} pending
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => void loadRequests()}
            disabled={loading}
            title="Refresh requests"
            className="rounded p-1.5 text-[#87918e] hover:bg-[#f6f4ee] hover:text-[#172F3B] disabled:opacity-50"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
        </DialogHeader>
        <DialogClose />

        <div className="border-b border-[#eeece6] bg-[#faf9f5] px-6 py-2.5 flex items-center gap-2">
          {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                statusFilter === tab
                  ? 'bg-[#172F3B] text-white'
                  : 'bg-white text-[#5f6f73] border border-[#d9ded9] hover:bg-[#f6f4ee]'
              }`}
            >
              {tab === 'ALL' ? `All (${requests.length})` : tab}
            </button>
          ))}
        </div>

        <div data-lenis-prevent className="overflow-y-auto px-6 py-4 space-y-4">
          {error && (
            <p role="alert" className="rounded border border-[#e8c7be] bg-[#fff7f4] px-3.5 py-2.5 text-xs text-[#8c3f32]">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="rounded border border-[#cbe0c6] bg-[#f4f7f2] px-3.5 py-2.5 text-xs text-[#2f5b28]">
              {notice}
            </p>
          )}

          {loading ? (
            <p className="py-6 text-center text-xs text-[#87918e]">Loading applications…</p>
          ) : visibleRequests.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#87918e]">
              {statusFilter === 'ALL'
                ? 'No owner onboarding applications have been submitted.'
                : `No ${statusFilter.toLowerCase()} owner onboarding applications.`}
            </p>
          ) : (
            <div className="divide-y divide-[#eeece6] rounded border border-[#eeece6]">
              {visibleRequests.map((req) => (
                <div key={req.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#172F3B]">{req.name}</span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                          req.status === 'APPROVED'
                            ? 'bg-[#e8f2e5] text-[#2f5b28]'
                            : req.status === 'REJECTED'
                            ? 'bg-[#fbf0ee] text-[#8c3f32]'
                            : 'bg-[#fdf6e4] text-[#8a6513]'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#5f6f73]">
                      {req.email}
                      {req.phone ? ` · ${req.phone}` : ''}
                    </p>
                    <p className="text-[11px] text-[#738280]">
                      {req.businessName ? `${req.businessName} · ` : ''}
                      {req.propertyCount ?? 1} propert{(req.propertyCount ?? 1) === 1 ? 'y' : 'ies'}
                    </p>
                    {req.notes && <p className="text-[11px] italic text-[#84908d]">{req.notes}</p>}
                  </div>

                  {req.status === 'PENDING' && (
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        disabled={processingId === req.id}
                        onClick={() => void handleApprove(req)}
                        className="inline-flex items-center gap-1 rounded bg-[#708268] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#5b6c54] disabled:opacity-50"
                      >
                        <Check size={14} /> Approve
                      </button>
                      <button
                        type="button"
                        disabled={processingId === req.id}
                        onClick={() => void handleReject(req)}
                        className="inline-flex items-center gap-1 rounded border border-[#e8c7be] bg-[#fff7f4] px-3 py-1.5 text-xs font-semibold text-[#8c3f32] hover:bg-[#fdebe6] disabled:opacity-50"
                      >
                        <XCircle size={14} /> Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-[#e8e6df] px-6 py-3 text-right">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-[#d9ded9] bg-white px-4 py-1.5 text-xs font-semibold text-[#172F3B] hover:bg-[#f6f4ee]"
          >
            Close
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
