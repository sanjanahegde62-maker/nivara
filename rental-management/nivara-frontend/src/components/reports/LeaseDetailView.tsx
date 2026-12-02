import { useState } from 'react';
import type { LeaseReportDetailResponse } from '../../types/api';
import { FileText, AlertCircle, Clock, Home } from 'lucide-react';

interface Props {
  data: LeaseReportDetailResponse;
}

export default function LeaseDetailView({ data }: Props) {
  const [tab, setTab] = useState<'leases' | 'applications'>('leases');

  if (data.summary.accessRestricted) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
        <AlertCircle size={24} className="mx-auto text-amber-700" />
        <h4 className="mt-2 text-sm font-semibold text-amber-900">Access Restricted</h4>
        <p className="mt-1 text-xs text-amber-700">
          Lease and tenancy details are restricted to property owners, managers, and associated tenants.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Sub-tab navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#eeece6] pb-3">
        <button
          onClick={() => setTab('leases')}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            tab === 'leases'
              ? 'bg-[#172F3B] text-white shadow-sm'
              : 'bg-white text-[#52666b] border border-[#d9ded9] hover:bg-[#faf9f5]'
          }`}
        >
          <FileText size={13} />
          Lease Agreements ({data.leases.length})
        </button>
        <button
          onClick={() => setTab('applications')}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            tab === 'applications'
              ? 'bg-[#172F3B] text-white shadow-sm'
              : 'bg-white text-[#52666b] border border-[#d9ded9] hover:bg-[#faf9f5]'
          }`}
        >
          <Home size={13} />
          Applications ({data.applications.length})
        </button>
      </div>

      {/* Tab: Leases */}
      {tab === 'leases' && (
        <div>
          {data.leases.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#d9ded9] bg-white p-8 text-center text-xs text-[#738080]">
              No leases found for the selected period.
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-[#e7e5dc] bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#e7e5dc] bg-[#faf9f5] text-[11px] font-semibold uppercase tracking-wider text-[#738080]">
                    <tr>
                      <th className="py-3 px-4">Property & Unit</th>
                      <th className="py-3 px-4">Tenant</th>
                      <th className="py-3 px-4">Start Date</th>
                      <th className="py-3 px-4">End Date</th>
                      <th className="py-3 px-4">Status & Timeline</th>
                      <th className="py-3 px-4 text-right">Monthly Rent</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eeece6]">
                    {data.leases.map((l) => {
                      const isActive = l.status.toUpperCase() === 'ACTIVE';
                      const isExpiringSoon =
                        isActive && l.daysRemaining != null && l.daysRemaining >= 0 && l.daysRemaining <= 30;

                      return (
                        <tr key={l.leaseId} className="transition-colors hover:bg-[#faf9f5]/80">
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#172F3B]">{l.propertyName}</p>
                            <p className="text-[11px] text-[#738080]">Unit {l.unitNumber}</p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-medium text-[#172F3B]">{l.tenantName}</p>
                            <p className="text-[11px] text-[#738080]">{l.tenantEmail}</p>
                          </td>
                          <td className="py-3 px-4 text-[#738080]">{l.startDate}</td>
                          <td className="py-3 px-4 text-[#738080]">{l.endDate}</td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                  isActive
                                    ? 'bg-[#edf2e9] text-[#526b4d]'
                                    : 'bg-[#f1f0ea] text-[#738080]'
                                }`}
                              >
                                {l.status}
                              </span>
                              {isExpiringSoon && (
                                <span className="flex items-center gap-1 rounded bg-[#fbefec] px-2 py-0.5 text-[10px] font-semibold text-[#9b4e43]">
                                  <Clock size={11} /> {l.daysRemaining}d left
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-[#172F3B]">
                            ₹{Number(l.monthlyRent).toLocaleString()}/mo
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

      {/* Tab: Applications */}
      {tab === 'applications' && (
        <div>
          {data.applications.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#d9ded9] bg-white p-8 text-center text-xs text-[#738080]">
              No tenancy applications found for the selected period.
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-[#e7e5dc] bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#e7e5dc] bg-[#faf9f5] text-[11px] font-semibold uppercase tracking-wider text-[#738080]">
                    <tr>
                      <th className="py-3 px-4">Application ID</th>
                      <th className="py-3 px-4">Applicant</th>
                      <th className="py-3 px-4">Property & Unit</th>
                      <th className="py-3 px-4">Applied At</th>
                      <th className="py-3 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eeece6]">
                    {data.applications.map((a) => {
                      const isPending = a.status.toUpperCase() === 'PENDING';
                      const isApproved = a.status.toUpperCase() === 'APPROVED';

                      return (
                        <tr key={a.applicationId} className="transition-colors hover:bg-[#faf9f5]/80">
                          <td className="py-3 px-4 font-mono text-[11px] text-[#738080]">
                            #{a.applicationId}
                          </td>
                          <td className="py-3 px-4 font-medium text-[#172F3B]">
                            {a.tenantName}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#172F3B]">{a.propertyName}</p>
                            <p className="text-[11px] text-[#738080]">Unit {a.unitNumber}</p>
                          </td>
                          <td className="py-3 px-4 text-[#738080]">
                            {new Date(a.appliedAt).toLocaleDateString()}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <span
                              className={`rounded px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                                isPending
                                  ? 'bg-[#f5f0e5] text-[#866e43]'
                                  : isApproved
                                  ? 'bg-[#edf2e9] text-[#526b4d]'
                                  : 'bg-[#fbefec] text-[#9b4e43]'
                              }`}
                            >
                              {a.status}
                            </span>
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
    </div>
  );
}
