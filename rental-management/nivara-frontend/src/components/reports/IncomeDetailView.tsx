import { useState } from 'react';
import type { IncomeReportDetailResponse } from '../../types/api';
import { CreditCard, AlertCircle, CheckCircle, Clock } from 'lucide-react';

interface Props {
  data: IncomeReportDetailResponse;
}

export default function IncomeDetailView({ data }: Props) {
  const [tab, setTab] = useState<'payments' | 'outstanding' | 'byProperty'>('payments');

  if (data.summary.accessRestricted) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
        <AlertCircle size={24} className="mx-auto text-amber-700" />
        <h4 className="mt-2 text-sm font-semibold text-amber-900">Access Restricted</h4>
        <p className="mt-1 text-xs text-amber-700">
          Financial reporting is reserved for property owners, managers, and tenants for their respective units.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Sub-tab navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#eeece6] pb-3">
        <button
          onClick={() => setTab('payments')}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            tab === 'payments'
              ? 'bg-[#172F3B] text-white shadow-sm'
              : 'bg-white text-[#52666b] border border-[#d9ded9] hover:bg-[#faf9f5]'
          }`}
        >
          <CheckCircle size={13} />
          Completed Payments ({data.recentPayments.length})
        </button>
        <button
          onClick={() => setTab('outstanding')}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            tab === 'outstanding'
              ? 'bg-[#172F3B] text-white shadow-sm'
              : 'bg-white text-[#52666b] border border-[#d9ded9] hover:bg-[#faf9f5]'
          }`}
        >
          <Clock size={13} />
          Outstanding & Overdue ({data.outstandingCharges.length})
        </button>
        <button
          onClick={() => setTab('byProperty')}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            tab === 'byProperty'
              ? 'bg-[#172F3B] text-white shadow-sm'
              : 'bg-white text-[#52666b] border border-[#d9ded9] hover:bg-[#faf9f5]'
          }`}
        >
          <CreditCard size={13} />
          Breakdown by Property ({data.propertyBreakdown.length})
        </button>
      </div>

      {/* Tab: Completed Payments */}
      {tab === 'payments' && (
        <div>
          {data.recentPayments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#d9ded9] bg-white p-8 text-center text-xs text-[#738080]">
              No completed payments found for this period.
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-[#e7e5dc] bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#e7e5dc] bg-[#faf9f5] text-[11px] font-semibold uppercase tracking-wider text-[#738080]">
                    <tr>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Property & Unit</th>
                      <th className="py-3 px-4">Payer / Tenant</th>
                      <th className="py-3 px-4">Method & Ref</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eeece6]">
                    {data.recentPayments.map((p) => (
                      <tr key={p.paymentId} className="transition-colors hover:bg-[#faf9f5]/80">
                        <td className="py-3 px-4 font-medium text-[#172F3B]">
                          {p.paymentDate}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#172F3B]">{p.propertyName}</p>
                          <p className="text-[11px] text-[#738080]">Unit {p.unitNumber}</p>
                        </td>
                        <td className="py-3 px-4 font-medium text-[#344e56]">
                          {p.tenantName}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-medium text-[#172F3B]">{p.paymentMethod}</span>
                          {p.reference && (
                            <span className="block text-[10px] text-[#738080] truncate max-w-xs">{p.reference}</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span className="rounded bg-[#edf2e9] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#526b4d]">
                            {p.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-[#526b4d]">
                          ₹{Number(p.amount).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab: Outstanding & Overdue */}
      {tab === 'outstanding' && (
        <div>
          {data.outstandingCharges.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#d9ded9] bg-white p-8 text-center text-xs text-[#526b4d] bg-[#edf2e9]/40">
              ✓ All charges are up to date! No outstanding or overdue balances.
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-[#e7e5dc] bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#e7e5dc] bg-[#faf9f5] text-[11px] font-semibold uppercase tracking-wider text-[#738080]">
                    <tr>
                      <th className="py-3 px-4">Due Date</th>
                      <th className="py-3 px-4">Billing Month</th>
                      <th className="py-3 px-4">Property & Unit</th>
                      <th className="py-3 px-4">Tenant</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Amount Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eeece6]">
                    {data.outstandingCharges.map((rc) => {
                      const isOverdue = rc.status.toUpperCase() === 'OVERDUE';
                      return (
                        <tr key={rc.chargeId} className="transition-colors hover:bg-[#faf9f5]/80">
                          <td className="py-3 px-4 font-medium text-[#172F3B]">
                            {rc.dueDate}
                          </td>
                          <td className="py-3 px-4 text-[#738080]">
                            {rc.billingPeriod}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#172F3B]">{rc.propertyName}</p>
                            <p className="text-[11px] text-[#738080]">Unit {rc.unitNumber}</p>
                          </td>
                          <td className="py-3 px-4 font-medium text-[#344e56]">
                            {rc.tenantName}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                isOverdue
                                  ? 'bg-[#fbefec] text-[#9b4e43]'
                                  : 'bg-[#f5f0e5] text-[#866e43]'
                              }`}
                            >
                              {rc.status}
                            </span>
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-bold ${
                              isOverdue ? 'text-[#9b4e43]' : 'text-[#866e43]'
                            }`}
                          >
                            ₹{Number(rc.amount).toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab: By Property Breakdown */}
      {tab === 'byProperty' && (
        <div>
          {data.propertyBreakdown.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#d9ded9] bg-white p-8 text-center text-xs text-[#738080]">
              No property revenue records available for this period.
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-[#e7e5dc] bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#e7e5dc] bg-[#faf9f5] text-[11px] font-semibold uppercase tracking-wider text-[#738080]">
                    <tr>
                      <th className="py-3 px-4">Property</th>
                      <th className="py-3 px-4 text-center">Completed Payments</th>
                      <th className="py-3 px-4 text-right">Late Fees Assessed</th>
                      <th className="py-3 px-4 text-right">Rent Collected</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eeece6]">
                    {data.propertyBreakdown.map((row) => (
                      <tr key={row.propertyId} className="transition-colors hover:bg-[#faf9f5]/80">
                        <td className="py-3.5 px-4 font-semibold text-[#172F3B]">
                          <p>{row.propertyName}</p>
                          <p className="text-[11px] text-[#738080] font-normal">{row.propertyAddress}</p>
                        </td>
                        <td className="py-3.5 px-4 text-center font-medium text-[#172F3B]">
                          {row.paymentCount} payments
                        </td>
                        <td className="py-3.5 px-4 text-right font-medium text-[#9b4e43]">
                          ₹{Number(row.lateFees).toLocaleString()}
                        </td>
                        <td className="py-3.5 px-4 text-right font-bold text-[#526b4d]">
                          ₹{Number(row.rentCollected).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
