import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { PropertyReportDetailResponse } from '../../types/api';
import { Building2, Search, ArrowUpRight } from 'lucide-react';

interface Props {
  data: PropertyReportDetailResponse;
}

export default function PropertyDetailView({ data }: Props) {
  const [search, setSearch] = useState('');

  const filtered = data.properties.filter((p) => {
    const q = search.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.address.toLowerCase().includes(q) ||
      p.propertyType.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#899390]" />
          <input
            type="text"
            placeholder="Search properties by name or address…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 w-full rounded-lg border border-[#d9ded9] bg-white pl-9 pr-3 text-xs text-[#172F3B] placeholder-[#899390] focus:border-[#526b4d] focus:outline-none focus:ring-1 focus:ring-[#526b4d]"
          />
        </div>
        <span className="text-xs text-[#738080]">
          Showing {filtered.length} of {data.properties.length} accessible properties
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#d9ded9] bg-white p-8 text-center text-xs text-[#738080]">
          No properties match your filter.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#e7e5dc] bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e7e5dc] bg-[#faf9f5] text-[11px] font-semibold uppercase tracking-wider text-[#738080]">
                <tr>
                  <th className="py-3 px-4">Property</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4 text-center">Total Units</th>
                  <th className="py-3 px-4 text-center">Occupied</th>
                  <th className="py-3 px-4 text-center">Vacant</th>
                  <th className="py-3 px-4">Occupancy</th>
                  <th className="py-3 px-4 text-right">Rent Range</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eeece6]">
                {filtered.map((p) => {
                  return (
                    <tr key={p.propertyId} className="transition-colors hover:bg-[#faf9f5]/80">
                      <td className="py-3.5 px-4 font-semibold text-[#172F3B]">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#edf0e9] text-[#526b4d]">
                            <Building2 size={14} />
                          </div>
                          <div>
                            <p className="font-semibold">{p.name}</p>
                            <p className="text-[11px] text-[#738080] font-normal truncate max-w-xs">{p.address}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="rounded bg-[#f1f0ea] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#52666b]">
                          {p.propertyType}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center font-medium text-[#172F3B]">{p.totalUnits}</td>
                      <td className="py-3.5 px-4 text-center font-medium text-[#526b4d]">{p.occupiedUnits}</td>
                      <td className="py-3.5 px-4 text-center font-medium text-[#866e43]">{p.vacantUnits}</td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[#eeece6]">
                            <div
                              className="h-full rounded-full bg-[#526b4d]"
                              style={{ width: `${Math.min(100, p.occupancyRate)}%` }}
                            />
                          </div>
                          <span className="font-semibold text-[#172F3B] text-[11px]">{p.occupancyRate}%</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-medium text-[#172F3B]">
                        {p.minRent != null ? (
                          <span>
                            ₹{Number(p.minRent).toLocaleString()}
                            {p.maxRent != null && p.maxRent > p.minRent
                              ? ` – ₹${Number(p.maxRent).toLocaleString()}`
                              : ''}
                            <span className="text-[10px] text-[#738080] font-normal"> /mo</span>
                          </span>
                        ) : (
                          <span className="text-[#899390]">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <Link
                          to={`/properties/${p.propertyId}`}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-[#526b4d] hover:bg-[#edf2e9]"
                        >
                          View <ArrowUpRight size={13} />
                        </Link>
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
