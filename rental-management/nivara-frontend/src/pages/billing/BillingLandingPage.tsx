import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { billingService } from '../../services/billingService';
import { useAuth } from '../../context/AuthContext';
import type { BillingOverviewResponse, RentChargeResponse } from '../../types/api';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import EmptyState from '../../components/ui/EmptyState';
import ErrorMessage from '../../components/ui/ErrorMessage';
import StatusBadge, { formatChargeStatusLabel, statusForCharge } from '../../components/ui/StatusBadge';
import PageHeader from '../../components/ui/PageHeader';
import RecordPaymentModal from './RecordPaymentModal';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  Receipt,
  TrendingUp,
  Wallet,
} from 'lucide-react';

function money(val?: number | null) {
  return `₹${Number(val ?? 0).toLocaleString('en-IN')}`;
}

export default function BillingLandingPage() {
  const { user } = useAuth();
  const [overview, setOverview] = useState<BillingOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [payCharge, setPayCharge] = useState<RentChargeResponse | null>(null);
  const [preparingPay, setPreparingPay] = useState(false);

  function load() {
    setLoading(true);
    setError('');
    billingService
      .getOverview()
      .then(setOverview)
      .catch(() => setError('Failed to load rent and payment details.'))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  async function handlePayForLease(leaseId: number, existingCharge: RentChargeResponse | null) {
    if (existingCharge) {
      setPayCharge(existingCharge);
      return;
    }
    setPreparingPay(true);
    try {
      const created = await billingService.ensureCurrentCharge(leaseId);
      setPayCharge(created);
    } catch {
      alert('Could not prepare current month rent charge. Please try again.');
    } finally {
      setPreparingPay(false);
    }
  }

  const isTenant = user?.role === 'TENANT';

  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorMessage message={error} onRetry={load} />;
  if (!overview) return null;

  const firstPayableCharge =
    overview.charges.find((c) => c.displayStatus !== 'PAID' && (c.outstandingAmount ?? c.amount) > 0) ?? null;
  const firstUpcomingLease =
    !firstPayableCharge ? overview.leases.find((l) => l.paymentStatus !== 'PAID') ?? null : null;
  const ctaAmount = firstPayableCharge
    ? (firstPayableCharge.outstandingAmount ?? firstPayableCharge.amount)
    : firstUpcomingLease
    ? firstUpcomingLease.monthlyRent
    : 0;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Rent & Payments"
        description={
          isTenant
            ? 'Track your monthly rent, upcoming due date, remaining balance, and payment receipts.'
            : 'Monitor expected rent, collections, overdue balances, and tenant payment history.'
        }
        action={
          isTenant && (firstPayableCharge || firstUpcomingLease) ? (
            <button
              type="button"
              disabled={preparingPay}
              onClick={() =>
                void handlePayForLease(
                  firstPayableCharge ? firstPayableCharge.leaseId : firstUpcomingLease!.leaseId,
                  firstPayableCharge
                )
              }
              className="inline-flex h-10 items-center gap-2 bg-[#172F3B] px-5 text-sm font-semibold text-white transition hover:bg-[#284653] disabled:opacity-60"
            >
              <CreditCard size={16} /> {preparingPay ? 'Preparing…' : `Pay Rent (${money(ctaAmount)})`}
            </button>
          ) : undefined
        }
      />

      {overview.leases.length === 0 ? (
        <EmptyState
          message={
            isTenant
              ? 'You do not have an active lease yet. Once a lease is active, your monthly rent and due dates will appear here.'
              : 'No active leases found for your properties.'
          }
        />
      ) : (
        <>
          {/* Summary Cards */}
          {isTenant ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              <div className="border border-[#e7e5dc] bg-white p-4">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#758181]">Monthly Rent</p>
                <p className="mt-1 font-display text-xl font-medium text-[#172F3B]">{money(overview.monthlyRentOrExpected)}</p>
                <p className="mt-1 text-[11px] text-[#738080]">From signed lease</p>
              </div>
              <div className="border border-[#e7e5dc] bg-white p-4">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#758181]">This Month Charge</p>
                <p className="mt-1 font-display text-xl font-medium text-[#172F3B]">{money(overview.currentMonthCharge)}</p>
                <p className="mt-1 text-[11px] text-[#738080]">Current cycle</p>
              </div>
              <div className="border border-[#e7e5dc] bg-white p-4">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#758181]">Paid This Month</p>
                <p className="mt-1 font-display text-xl font-medium text-[#526b4b]">{money(overview.amountPaidThisMonth)}</p>
                <p className="mt-1 text-[11px] text-[#738080]">Completed payments</p>
              </div>
              <div className={`border bg-white p-4 ${overview.totalOutstanding > 0 ? 'border-[#e8c9c2]' : 'border-[#e7e5dc]'}`}>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#758181]">Outstanding</p>
                <p className={`mt-1 font-display text-xl font-medium ${overview.totalOutstanding > 0 ? 'text-[#9b4e43]' : 'text-[#172F3B]'}`}>
                  {money(overview.totalOutstanding)}
                </p>
                <p className="mt-1 text-[11px] text-[#738080]">Remaining balance</p>
              </div>
              <div className="border border-[#e7e5dc] bg-white p-4">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#758181]">Next Rent Due</p>
                <p className="mt-1 font-display text-lg font-medium text-[#172F3B]">
                  {overview.nextDueDate ? format(parseISO(overview.nextDueDate), 'MMM d, yyyy') : '—'}
                </p>
                <p className="mt-1 text-[11px] text-[#738080]">Lease schedule</p>
              </div>
              <div className="border border-[#e7e5dc] bg-white p-4">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#758181]">Payment Status</p>
                <div className="mt-2">
                  <StatusBadge
                    label={formatChargeStatusLabel(overview.paymentStatus)}
                    variant={statusForCharge(overview.paymentStatus)}
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-[#738080]">
                  {overview.totalOutstanding > 0 ? 'Action required' : 'All caught up'}
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="border border-[#e7e5dc] bg-white p-4">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#758181]">Expected Monthly</p>
                <p className="mt-1 font-display text-xl font-medium text-[#172F3B]">{money(overview.monthlyRentOrExpected)}</p>
              </div>
              <div className="border border-[#e7e5dc] bg-white p-4">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#758181]">Collected This Month</p>
                  <TrendingUp size={15} className="text-[#526b4b]" />
                </div>
                <p className="mt-1 font-display text-xl font-medium text-[#526b4b]">{money(overview.amountPaidThisMonth)}</p>
              </div>
              <div className="border border-[#e7e5dc] bg-white p-4">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#758181]">Outstanding Rent</p>
                  <Wallet size={15} className="text-[#9b4e43]" />
                </div>
                <p className="mt-1 font-display text-xl font-medium text-[#9b4e43]">{money(overview.totalOutstanding)}</p>
              </div>
              <div className="border border-[#e7e5dc] bg-white p-4">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#758181]">Overdue Rent</p>
                <p className="mt-1 font-display text-xl font-medium text-[#9b4e43]">{money(overview.overdueAmount)}</p>
              </div>
              <div className="border border-[#e7e5dc] bg-white p-4">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#758181]">Partial / Upcoming</p>
                  <CalendarDays size={15} className="text-[#708268]" />
                </div>
                <p className="mt-1 font-display text-xl font-medium text-[#172F3B]">
                  {overview.partiallyPaidCount} / {overview.upcomingDueCount}
                </p>
              </div>
            </div>
          )}

          {/* Lease Rent Breakdown */}
          <section>
            <h2 className="mb-3 font-display text-xl font-medium text-[#172F3B]">
              {isTenant ? 'Your Lease Rent Schedule' : 'Tenant Rent Overview'}
            </h2>
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    {!isTenant && <th>Tenant</th>}
                    <th>Property / Unit</th>
                    <th>Monthly Rent</th>
                    <th>Due Date</th>
                    <th>Paid This Month</th>
                    <th>Outstanding</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {overview.leases.map((row) => {
                    const rowCharge = row.currentChargeId
                      ? overview.charges.find((c) => c.id === row.currentChargeId) ?? null
                      : null;
                    return (
                      <tr key={row.leaseId}>
                        {!isTenant && <td className="font-medium text-[#172F3B]">{row.tenantName}</td>}
                        <td>
                          <span className="font-medium text-[#172F3B]">{row.propertyName}</span>
                          <span className="ml-1.5 text-xs text-warm-600">Unit {row.unitNumber}</span>
                        </td>
                        <td>{money(row.monthlyRent)}/mo</td>
                        <td className="text-xs text-warm-600">
                          {row.dueDate ? format(parseISO(row.dueDate), 'MMM d, yyyy') : `Day ${row.rentDueDay}`}
                        </td>
                        <td className="text-[#526b4b] font-medium">{money(row.amountPaid)}</td>
                        <td className={row.outstandingAmount > 0 ? 'font-semibold text-[#9b4e43]' : 'text-warm-700'}>
                          {money(row.outstandingAmount)}
                        </td>
                        <td>
                          <StatusBadge
                            label={formatChargeStatusLabel(row.paymentStatus)}
                            variant={statusForCharge(row.paymentStatus)}
                          />
                        </td>
                        <td>
                          <div className="flex items-center gap-2">
                            {isTenant && row.paymentStatus !== 'PAID' && (
                              <button
                                type="button"
                                disabled={preparingPay}
                                onClick={() => void handlePayForLease(row.leaseId, rowCharge)}
                                className="bg-[#172F3B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#284653] disabled:opacity-60"
                              >
                                {rowCharge?.paidAmount && rowCharge.paidAmount > 0 ? 'Pay Remaining' : 'Pay Rent'}
                              </button>
                            )}
                            <Link
                              to={`/billing/${row.leaseId}`}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#526b5a] hover:text-[#172F3B]"
                            >
                              Details <ArrowRight size={13} />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Tenant Charges List */}
          {isTenant && overview.charges.length > 0 && (
            <section>
              <h2 className="mb-3 font-display text-xl font-medium text-[#172F3B]">Rent Charges</h2>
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
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {overview.charges.map((charge) => {
                      const paid = charge.paidAmount ?? 0;
                      const remaining = charge.outstandingAmount ?? Math.max(0, charge.amount - paid);
                      const statusLabel = charge.displayStatus ?? charge.status;
                      return (
                        <tr key={charge.id}>
                          <td className="font-medium">{charge.billingPeriod}</td>
                          <td>{money(charge.amount)}</td>
                          <td className="text-[#526b4b] font-medium">{money(paid)}</td>
                          <td className={remaining > 0 ? 'font-semibold text-[#9b4e43]' : 'text-warm-700'}>
                            {money(remaining)}
                          </td>
                          <td className="text-xs text-warm-600">
                            {format(parseISO(charge.dueDate), 'MMM d, yyyy')}
                          </td>
                          <td>
                            <StatusBadge
                              label={formatChargeStatusLabel(statusLabel)}
                              variant={statusForCharge(statusLabel)}
                            />
                          </td>
                          <td>
                            {remaining > 0 ? (
                              <button
                                type="button"
                                onClick={() => setPayCharge(charge)}
                                className="bg-[#172F3B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#284653]"
                              >
                                {paid > 0 ? 'Pay Remaining' : 'Pay Rent'}
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#526b4b]">
                                <CheckCircle2 size={14} /> Settled
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Payment History & Receipts */}
          <section>
            <div className="mb-3 flex items-center gap-2">
              <Receipt size={18} className="text-[#708268]" />
              <h2 className="font-display text-xl font-medium text-[#172F3B]">Payment History</h2>
            </div>
            {overview.payments.length === 0 ? (
              <div className="border border-[#e7e5dc] bg-white p-6 text-sm text-[#738080]">
                No payments recorded yet. Your completed payments and receipts will appear here.
              </div>
            ) : (
              <div className="table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Payment Date</th>
                      {!isTenant && <th>Tenant</th>}
                      <th>Property / Unit</th>
                      <th>Billing Period</th>
                      <th>Amount</th>
                      <th>Method</th>
                      <th>Reference</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {overview.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="text-xs text-warm-600">
                          {format(parseISO(p.paymentDate), 'MMM d, yyyy')}
                        </td>
                        {!isTenant && <td className="font-medium">{p.tenantName}</td>}
                        <td>
                          <span className="font-medium">{p.propertyName}</span>
                          <span className="ml-1.5 text-xs text-warm-600">Unit {p.unitNumber}</span>
                        </td>
                        <td className="text-xs font-medium">{p.billingPeriod}</td>
                        <td className="font-semibold text-[#172F3B]">{money(p.amount)}</td>
                        <td className="text-xs text-warm-700">
                          {p.paymentMethod}
                          {p.simulated ? (
                            <span className="ml-1 text-[10px] text-[#738080]">(Recorded)</span>
                          ) : (
                            <span className="ml-1 text-[10px] text-[#526b4b]">(Razorpay)</span>
                          )}
                        </td>
                        <td className="text-xs text-warm-600">
                          {p.gatewayPaymentId || p.reference || `RCPT-${p.id}`}
                        </td>
                        <td>
                          <StatusBadge
                            label={p.status}
                            variant={p.status === 'COMPLETED' ? 'success' : p.status === 'REFUNDED' ? 'neutral' : 'warn'}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {payCharge && (
        <RecordPaymentModal
          rentChargeId={payCharge.id}
          billingPeriod={payCharge.billingPeriod}
          totalAmount={payCharge.amount}
          paidAmount={payCharge.paidAmount ?? 0}
          outstandingAmount={payCharge.outstandingAmount ?? payCharge.amount}
          onClose={() => setPayCharge(null)}
          onRecorded={() => {
            setPayCharge(null);
            load();
          }}
        />
      )}
    </div>
  );
}
