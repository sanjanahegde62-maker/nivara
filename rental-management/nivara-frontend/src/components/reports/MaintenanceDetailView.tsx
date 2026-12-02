import { useState } from 'react';
import type { MaintenanceReportDetailResponse } from '../../types/api';
import { AlertCircle, Clock, CheckCircle2, ShieldAlert } from 'lucide-react';

interface Props {
  data: MaintenanceReportDetailResponse;
}

export default function MaintenanceDetailView({ data }: Props) {
  const [statusFilter, setStatusFilter] = useState('ALL');

  const filtered = data.requests.filter((r) => {
    if (statusFilter === 'ALL') return true;
    if (statusFilter === 'OPEN') {
      const s = r.status.toUpperCase();
      return s === 'OPEN' || s === 'ASSIGNED' || s === 'IN_PROGRESS';
    }
    if (statusFilter === 'RESOLVED') {
      const s = r.status.toUpperCase();
      return s === 'RESOLVED' || s === 'CLOSED';
    }
    if (statusFilter === 'BREACHED') return r.slaBreached;
    return true;
  });

  return (
    <div className="space-y-4">
      {/* Filter tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#eeece6] pb-3">
        <button
          onClick={() => setStatusFilter('ALL')}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            statusFilter === 'ALL'
              ? 'bg-[#172F3B] text-white shadow-sm'
              : 'bg-white text-[#52666b] border border-[#d9ded9] hover:bg-[#faf9f5]'
          }`}
        >
          All Requests ({data.requests.length})
        </button>
        <button
          onClick={() => setStatusFilter('OPEN')}
          className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            statusFilter === 'OPEN'
              ? 'bg-[#172F3B] text-white shadow-sm'
              : 'bg-white text-[#52666b] border border-[#d9ded9] hover:bg-[#faf9f5]'
          }`}
        >
          <Clock size={12} /> Open ({data.summary.openRequests})
        </button>
        <button
          onClick={() => setStatusFilter('RESOLVED')}
          className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            statusFilter === 'RESOLVED'
              ? 'bg-[#172F3B] text-white shadow-sm'
              : 'bg-white text-[#52666b] border border-[#d9ded9] hover:bg-[#faf9f5]'
          }`}
        >
          <CheckCircle2 size={12} /> Resolved ({data.summary.resolvedRequests})
        </button>
        {data.summary.slaBreachedCount > 0 && (
          <button
            onClick={() => setStatusFilter('BREACHED')}
            className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              statusFilter === 'BREACHED'
                ? 'bg-[#9b4e43] text-white shadow-sm'
                : 'bg-white text-[#9b4e43] border border-red-200 hover:bg-[#fbefec]'
            }`}
          >
            <ShieldAlert size={12} /> SLA Overdue ({data.summary.slaBreachedCount})
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#d9ded9] bg-white p-8 text-center text-xs text-[#738080]">
          No maintenance requests match this filter.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#e7e5dc] bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e7e5dc] bg-[#faf9f5] text-[11px] font-semibold uppercase tracking-wider text-[#738080]">
                <tr>
                  <th className="py-3 px-4">Ticket</th>
                  <th className="py-3 px-4">Property & Unit</th>
                  <th className="py-3 px-4">Priority & SLA</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Assigned Staff</th>
                  <th className="py-3 px-4">Timeline</th>
                  <th className="py-3 px-4 text-right">Resolution</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eeece6]">
                {filtered.map((r) => {
                  const isResolved =
                    r.status.toUpperCase() === 'RESOLVED' || r.status.toUpperCase() === 'CLOSED';
                  const isHigh = r.priority.toUpperCase() === 'HIGH';

                  return (
                    <tr key={r.requestId} className="transition-colors hover:bg-[#faf9f5]/80">
                      <td className="py-3.5 px-4 font-semibold text-[#172F3B]">
                        <p className="font-mono text-[11px] text-[#738080]">#{r.requestId}</p>
                        <p className="font-semibold text-[#172F3B] line-clamp-1 max-w-xs">{r.description}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#172F3B]">{r.propertyName}</p>
                        <p className="text-[11px] text-[#738080]">Unit {r.unitNumber}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              isHigh ? 'bg-[#fbefec] text-[#9b4e43]' : 'bg-[#f1f0ea] text-[#52666b]'
                            }`}
                          >
                            {r.priority}
                          </span>
                          {r.slaBreached && (
                            <span className="flex items-center gap-1 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                              <AlertCircle size={10} /> SLA Breached
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            isResolved
                              ? 'bg-[#edf2e9] text-[#526b4d]'
                              : 'bg-[#f5f0e5] text-[#866e43]'
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-[#52666b]">
                        {r.assignedStaffName ?? <span className="text-[#899390] italic">Unassigned</span>}
                      </td>
                      <td className="py-3.5 px-4 text-[11px] text-[#738080]">
                        <p>Created: {new Date(r.createdAt).toLocaleDateString()}</p>
                        {r.resolvedAt && (
                          <p className="text-[#526b4d]">
                            Resolved: {new Date(r.resolvedAt).toLocaleDateString()}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-medium">
                        {r.resolutionTimeHours != null ? (
                          <span className="text-[#526b4d] font-semibold">
                            {r.resolutionTimeHours}h
                          </span>
                        ) : (
                          <span className="text-[#899390]">—</span>
                        )}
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
  );
}
