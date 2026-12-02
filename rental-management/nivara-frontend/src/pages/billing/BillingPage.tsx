import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { billingService } from '../../services/billingService';
import { leaseService } from '../../services/leaseService';
import type {
  LeaseChargesSummary,
  LeaseResponse,
  LedgerEntryResponse,
  PaymentHistoryItemResponse,
  RentChargeResponse,
} from '../../types/api';
import { useAuth } from '../../context/AuthContext';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import ErrorMessage from '../../components/ui/ErrorMessage';
import StatusBadge, { formatChargeStatusLabel, statusForCharge } from '../../components/ui/StatusBadge';
import SaveToggle, { type ButtonStatus } from '../../components/ui/SaveToggle';
import { format, parseISO } from 'date-fns';
import { ArrowLeft, Check, CheckCircle2, Plus, Receipt, TrendingDown, TrendingUp, User, Wallet } from 'lucide-react';
import CreateChargeModal from './CreateChargeModal';
import RecordPaymentModal from './RecordPaymentModal';
import TenantDetailsModal from './TenantDetailsModal';
import PageHeader from '../../components/ui/PageHeader';

export default function BillingPage() {
  const { leaseId } = useParams<{ leaseId: string }>();
  const lid = Number(leaseId);
  const { user } = useAuth();
  const [lease, setLease] = useState<LeaseResponse | null>(null);
  const [summary, setSummary] = useState<LeaseChargesSummary | null>(null);
  const [payments, setPayments] = useState<PaymentHistoryItemResponse[]>([]);
  const [ledger, setLedger] = useState<LedgerEntryResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCharge, setShowCharge] = useState(false);
  const [showTenantDetails, setShowTenantDetails] = useState(false);
  const [payCharge, setPayCharge] = useState<RentChargeResponse | null>(null);
  const [preparingPay, setPreparingPay] = useState(false);

  // Owner/Manager rent terms editor (SaveToggle)
  const [dueDayInput, setDueDayInput] = useState<string>('1');
  const [monthlyRentInput, setMonthlyRentInput] = useState<string>('');
  const [termsStatus, setTermsStatus] = useState<ButtonStatus>('idle');
  const [termsSavedMsg, setTermsSavedMsg] = useState('');
  const [termsError, setTermsError] = useState('');

  const isOwnerOrManager = user?.role === 'OWNER' || user?.role === 'MANAGER';
  const isTenant = user?.role === 'TENANT';

  function load() {
    setLoading(true);
    setError('');
    Promise.all([
      leaseService.get(lid),
      billingService.getCharges(lid),
      billingService.getLeasePayments(lid),
      isOwnerOrManager ? billingService.getLedger(lid) : Promise.resolve([]),
    ])
      .then(([leaseData, s, p, l]) => {
        setLease(leaseData);
        setDueDayInput(String(leaseData.rentDueDay ?? 1));
        setMonthlyRentInput(String(leaseData.monthlyRent ?? ''));
        setSummary(s);
        setPayments(p);
        setLedger(l);
      })
      .catch(() => setError('Failed to load billing data.'))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, [lid]);

  const termsDirty =
    lease !== null &&
    (Number(dueDayInput) !== (lease.rentDueDay ?? 1) ||
      Number(monthlyRentInput) !== Number(lease.monthlyRent));
  const effectiveTermsStatus = termsDirty && termsStatus === 'saved' ? 'idle' : termsStatus;

  async function handleSaveTerms(e: React.FormEvent) {
    e.preventDefault();
    if (!lease) return;
    setTermsError('');
    setTermsSavedMsg('');
    setTermsStatus('loading');
    try {
      const updated = await leaseService.updateRentTerms(lid, {
        rentDueDay: Number(dueDayInput),
        monthlyRent: Number(monthlyRentInput),
      });
      setLease(updated);
      setDueDayInput(String(updated.rentDueDay ?? 1));
      setMonthlyRentInput(String(updated.monthlyRent));
      setTermsSavedMsg('Lease rent terms saved for future billing cycles.');
      setTermsStatus('success');
    } catch (err: unknown) {
      setTermsStatus('idle');
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Could not update lease rent terms.';
      setTermsError(msg);
    }
  }

  async function handleRefund(paymentId: number) {
    if (!confirm('Refund this payment and restore the outstanding balance?')) return;
    try {
      await billingService.refundPayment(paymentId);
      load();
    } catch {
      alert('Failed to refund payment.');
    }
  }

  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorMessage message={error} onRetry={load} />;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Rent & Payments"
        description={
          lease
            ? `${lease.propertyName} · Unit ${lease.unitNumber} · Monthly rent ₹${Number(lease.monthlyRent).toLocaleString()} (Due day ${lease.rentDueDay ?? 1})`
            : `Lease #${lid} · rent charges and payment history.`
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/billing"
              className="inline-flex h-10 items-center gap-2 border border-[#d9ded9] px-3 text-sm font-semibold text-[#52666b] transition hover:bg-[#F6F4EE] hover:text-[#172F3B]"
            >
              <ArrowLeft size={15} /> All Rent & Payments
            </Link>
            {isTenant && lease && lease.status?.toUpperCase() === 'ACTIVE' && (
              <button
                type="button"
                disabled={preparingPay}
                onClick={async () => {
                  const unpaid = summary?.charges.find(
                    (c) => c.displayStatus !== 'PAID' && (c.outstandingAmount ?? c.amount) > 0
                  );
                  if (unpaid) {
                    setPayCharge(unpaid);
                    return;
                  }
                  setPreparingPay(true);
                  try {
                    const current = await billingService.ensureCurrentCharge(lid);
                    setPayCharge(current);
                  } catch {
                    alert('Could not prepare current month rent charge.');
                  } finally {
                    setPreparingPay(false);
                  }
                }}
                className="inline-flex h-10 items-center gap-2 bg-[#172F3B] px-4 text-sm font-semibold text-white transition hover:bg-[#284653] disabled:opacity-60"
              >
                {preparingPay ? 'Preparing…' : `Pay Rent (₹${Number(lease.monthlyRent).toLocaleString()})`}
              </button>
            )}
            {isOwnerOrManager && lease && (
              <button
                type="button"
                onClick={() => setShowTenantDetails(true)}
                className="inline-flex h-10 items-center gap-2 border border-[#d9ded9] bg-white px-3.5 text-sm font-semibold text-[#172F3B] transition hover:bg-[#F6F4EE]"
              >
                <User size={15} /> Tenant details
              </button>
            )}
            {isOwnerOrManager && (
              <button
                onClick={() => setShowCharge(true)}
                className="inline-flex h-10 items-center gap-2 bg-[#172F3B] px-4 text-sm font-semibold text-white transition hover:bg-[#284653]"
              >
                <Plus size={16} /> Create charge
              </button>
            )}
          </div>
        }
      />

      {/* Summary cards */}
      {summary && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="flex items-center gap-4 border border-[#e7e5dc] bg-white p-5">
            <div className="flex h-10 w-10 items-center justify-center bg-[#edf0e9] text-[#607857]">
              <TrendingDown size={20} />
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#758181]">Total charged</p>
              <p className="mt-0.5 font-display text-xl font-medium text-[#172F3B]">
                ₹{Number(summary.totalCharged).toLocaleString()}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4 border border-[#e7e5dc] bg-white p-5">
            <div className="flex h-10 w-10 items-center justify-center bg-[#edf2e9] text-[#607857]">
              <TrendingUp size={20} />
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#758181]">Total paid</p>
              <p className="mt-0.5 font-display text-xl font-medium text-[#172F3B]">
                ₹{Number(summary.totalPaid).toLocaleString()}
              </p>
            </div>
          </div>
          <div className={`flex items-center gap-4 border bg-white p-5 ${Number(summary.outstandingBalance) > 0 ? 'border-[#e8c9c2]' : 'border-[#e7e5dc]'}`}>
            <div className={`flex h-10 w-10 items-center justify-center ${Number(summary.outstandingBalance) > 0 ? 'bg-[#fbefec] text-[#9b4e43]' : 'bg-[#f1f0ea] text-[#52666b]'}`}>
              <Wallet size={20} />
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#758181]">Outstanding</p>
              <p className={`mt-0.5 font-display text-xl font-medium ${Number(summary.outstandingBalance) > 0 ? 'text-[#9b4e43]' : 'text-[#172F3B]'}`}>
                ₹{Number(summary.outstandingBalance).toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Owner/Manager Lease Billing Settings with SaveToggle */}
      {isOwnerOrManager && lease && (
        <section className="border border-[#e7e5dc] bg-white p-5">
          <h2 className="font-display text-lg font-medium text-[#172F3B]">Lease Billing Schedule</h2>
          <p className="mt-0.5 text-xs text-[#738080]">
            Adjust the monthly due day or rent amount for future charges. Existing rent charges remain unchanged.
          </p>
          <form onSubmit={handleSaveTerms} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 max-w-xl">
              <div>
                <label className="label">Rent due day of month (1–31)</label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={dueDayInput}
                  onChange={(e) => setDueDayInput(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label className="label">Monthly rent (₹)</label>
                <input
                  type="number"
                  min={1}
                  step="0.01"
                  value={monthlyRentInput}
                  onChange={(e) => setMonthlyRentInput(e.target.value)}
                  className="input-field"
                />
              </div>
            </div>
            {termsError && (
              <p role="alert" className="border border-[#e8c7be] bg-[#fff7f4] px-3 py-2 text-sm text-[#8c3f32]">
                {termsError}
              </p>
            )}
            {termsSavedMsg && (
              <p role="status" className="flex items-center gap-2 border border-[#d5e0d0] bg-[#f1f5ee] px-3 py-2 text-sm text-[#526b4b]">
                <Check size={15} /> {termsSavedMsg}
              </p>
            )}
            <div className="flex items-center gap-3 border-t border-[#eeece6] pt-4">
              <SaveToggle
                type="submit"
                size="sm"
                status={effectiveTermsStatus}
                onStatusChange={setTermsStatus}
                disabled={!termsDirty || effectiveTermsStatus === 'loading'}
                idleText="Save changes"
                savedText="Saved"
              />
              <button
                type="button"
                onClick={() => {
                  setDueDayInput(String(lease.rentDueDay ?? 1));
                  setMonthlyRentInput(String(lease.monthlyRent));
                  setTermsStatus('idle');
                  setTermsError('');
                }}
                disabled={!termsDirty || termsStatus === 'loading'}
                className="min-h-10 px-3 text-sm font-medium text-[#657579] hover:text-[#172F3B]"
              >
                Discard
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Rent Charges */}
      <section>
        <h2 className="mb-3 font-display text-xl font-medium text-[#172F3B]">Rent charges</h2>
        {summary && summary.charges.length > 0 ? (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Billing Period</th>
                  <th>Total Rent</th>
                  <th>Paid</th>
                  <th>Remaining</th>
                  <th>Due Date</th>
                  <th>Status</th>
                  {isTenant && <th>Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {summary.charges.map((charge) => {
                  const paid = charge.paidAmount ?? 0;
                  const remaining = charge.outstandingAmount ?? Math.max(0, charge.amount - paid);
                  const statusLabel = charge.displayStatus ?? charge.status;
                  return (
                    <tr key={charge.id}>
                      <td className="font-medium">{charge.billingPeriod}</td>
                      <td>₹{Number(charge.amount).toLocaleString()}</td>
                      <td className="text-[#526b4b] font-medium">₹{Number(paid).toLocaleString()}</td>
                      <td className={remaining > 0 ? 'font-semibold text-[#9b4e43]' : 'text-warm-700'}>
                        ₹{Number(remaining).toLocaleString()}
                      </td>
                      <td className="text-xs text-warm-600">{format(parseISO(charge.dueDate), 'MMM d, yyyy')}</td>
                      <td>
                        <StatusBadge
                          label={formatChargeStatusLabel(statusLabel)}
                          variant={statusForCharge(statusLabel)}
                        />
                      </td>
                      {isTenant && (
                        <td>
                          {remaining > 0 ? (
                            <button
                              onClick={() => setPayCharge(charge)}
                              className="bg-[#172F3B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#284653] transition-colors"
                            >
                              {paid > 0 ? 'Pay Remaining' : 'Pay Rent'}
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#526b4b]">
                              <CheckCircle2 size={14} /> Paid
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-warm-600">No rent charges generated yet for this lease.</p>
        )}
      </section>

      {/* Payment History & Receipts */}
      <section>
        <div className="mb-3 flex items-center gap-2">
          <Receipt size={18} className="text-[#708268]" />
          <h2 className="font-display text-xl font-medium text-[#172F3B]">Payment History</h2>
        </div>
        {payments.length > 0 ? (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Billing Period</th>
                  <th>Amount</th>
                  <th>Method</th>
                  <th>Reference</th>
                  <th>Status</th>
                  {isOwnerOrManager && <th>Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="text-xs text-warm-600">{format(parseISO(p.paymentDate), 'MMM d, yyyy')}</td>
                    <td className="text-xs font-medium">{p.billingPeriod}</td>
                    <td className="font-semibold text-[#172F3B]">₹{Number(p.amount).toLocaleString()}</td>
                    <td className="text-xs text-warm-700">
                      {p.paymentMethod}
                      {p.simulated && <span className="ml-1 text-[10px] text-[#738080]">(Recorded)</span>}
                    </td>
                    <td className="text-xs text-warm-600">{p.reference || `RCPT-${p.id}`}</td>
                    <td>
                      <StatusBadge
                        label={p.status}
                        variant={p.status === 'COMPLETED' ? 'success' : p.status === 'REFUNDED' ? 'neutral' : 'warn'}
                      />
                    </td>
                    {isOwnerOrManager && (
                      <td>
                        {p.status === 'COMPLETED' && (
                          <button
                            type="button"
                            onClick={() => handleRefund(p.id)}
                            className="text-xs font-semibold text-[#9b4e43] hover:underline"
                          >
                            Refund
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-warm-600">No payments recorded yet.</p>
        )}
      </section>

      {/* Audit Ledger — Owner & Manager only */}
      {isOwnerOrManager && (
        <section>
          <h2 className="mb-3 font-display text-xl font-medium text-[#172F3B]">Audit Ledger</h2>
          {ledger.length > 0 ? (
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Type</th>
                    <th>Description</th>
                    <th>Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {ledger.map((entry) => (
                    <tr key={entry.id}>
                      <td className="text-xs text-warm-600">{format(new Date(entry.createdAt), 'MMM d, yyyy')}</td>
                      <td>
                        <span className={`text-xs font-semibold uppercase ${entry.entryType === 'PAYMENT' ? 'text-sage-500' :
                            entry.entryType === 'LATE_FEE' || entry.entryType === 'REFUND' ? 'text-red-500' :
                              'text-warm-700'
                          }`}>{entry.entryType.replace('_', ' ')}</span>
                      </td>
                      <td className="text-sm text-warm-700">{entry.description}</td>
                      <td className={`font-semibold ${entry.entryType === 'PAYMENT' ? 'text-sage-500' : 'text-warm-900'}`}>
                        {entry.entryType === 'PAYMENT' ? '+' : '-'}₹{Number(entry.amount).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-warm-600">No ledger entries yet.</p>
          )}
        </section>
      )}

      {showTenantDetails && lease && (
        <TenantDetailsModal
          lease={lease}
          summary={summary}
          onClose={() => setShowTenantDetails(false)}
        />
      )}
      {showCharge && (
        <CreateChargeModal
          leaseId={lid}
          onClose={() => setShowCharge(false)}
          onCreated={() => { setShowCharge(false); load(); }}
        />
      )}
      {payCharge && (
        <RecordPaymentModal
          rentChargeId={payCharge.id}
          billingPeriod={payCharge.billingPeriod}
          totalAmount={payCharge.amount}
          paidAmount={payCharge.paidAmount ?? 0}
          outstandingAmount={payCharge.outstandingAmount ?? payCharge.amount}
          onClose={() => setPayCharge(null)}
          onRecorded={() => { setPayCharge(null); load(); }}
        />
      )}
    </div>
  );
}
