import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2, FileText, MapPin, Users, Wrench } from 'lucide-react';
import { format } from 'date-fns';
import { applicationService } from '../../services/applicationService';
import { leaseService } from '../../services/leaseService';
import { maintenanceService } from '../../services/maintenanceService';
import { propertyService } from '../../services/propertyService';
import type { ApplicationResponse, LeaseResponse, MaintenanceResponse, PropertyDetailResponse, PropertyResponse } from '../../types/api';
import CreateNewDisclosure from '../../components/dashboard/CreateNewDisclosure';

type LoadState<T> = { status: 'loading' } | { status: 'error' } | { status: 'loaded'; data: T };
type DashboardData = {
  properties: LoadState<PropertyResponse[]>;
  details: LoadState<PropertyDetailResponse[]>;
  applications: LoadState<ApplicationResponse[]>;
  leases: LoadState<LeaseResponse[]>;
  maintenance: LoadState<MaintenanceResponse[]>;
};

const initialData: DashboardData = {
  properties: { status: 'loading' }, details: { status: 'loading' }, applications: { status: 'loading' },
  leases: { status: 'loading' }, maintenance: { status: 'loading' },
};

function SectionLink({ to, children }: { to: string; children: string }) {
  return <Link to={to} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#526b5a] hover:text-[#172F3B]">{children}<ArrowRight size={14} /></Link>;
}

function DataMessage({ state, empty }: { state: LoadState<unknown>; empty: string }) {
  if (state.status === 'loading') return <div className="h-16 animate-pulse bg-[#f3f2ed]" />;
  if (state.status === 'error') return <p role="status" className="border-t border-[#e7e5dc] py-4 text-sm text-[#7a8585]">This information is temporarily unavailable.</p>;
  return <p className="border-t border-[#e7e5dc] py-4 text-sm text-[#7a8585]">{empty}</p>;
}

function SummaryCard({ label, value, note, icon: Icon, to }: { label: string; value: string | number; note: string; icon: typeof Building2; to: string }) {
  return <Link to={to} className="group border border-[#e7e5dc] bg-white p-4 transition-colors hover:border-[#b7c2b1] sm:p-5">
    <div className="flex items-start justify-between gap-3"><span className="flex h-9 w-9 items-center justify-center bg-[#edf0e9] text-[#62795a]"><Icon size={17} strokeWidth={1.8} /></span><ArrowRight size={15} className="mt-1 text-[#a5aeaa] transition group-hover:text-[#172F3B]" /></div>
    <p className="mt-5 text-[10px] font-semibold uppercase tracking-[.14em] text-[#758181]">{label}</p>
    <p className="mt-1 font-display text-3xl font-medium text-[#172F3B]">{value}</p>
    <p className="mt-1 text-xs text-[#84908d]">{note}</p>
  </Link>;
}

export default function OwnerDashboard({ name }: { name: string }) {
  const [data, setData] = useState<DashboardData>(initialData);

  const loadData = useCallback(async () => {
    setData(initialData);
    const [propertiesResult, applicationsResult, leasesResult, maintenanceResult] = await Promise.allSettled([
      propertyService.list(),
      applicationService.propertyApplications(),
      leaseService.list(),
      maintenanceService.list(),
    ]);
    const properties = propertiesResult.status === 'fulfilled' ? propertiesResult.value : null;
    const detailsResult = properties
      ? await Promise.allSettled(properties.map((property) => propertyService.get(property.id)))
      : null;

    setData({
      properties: propertiesResult.status === 'fulfilled' ? { status: 'loaded', data: propertiesResult.value } : { status: 'error' },
      details: !detailsResult ? { status: propertiesResult.status === 'rejected' ? 'error' : 'loaded', data: [] } : detailsResult.every((result) => result.status === 'fulfilled')
        ? { status: 'loaded', data: detailsResult.map((result) => result.status === 'fulfilled' ? result.value : undefined).filter((detail): detail is PropertyDetailResponse => !!detail) }
        : { status: 'error' },
      applications: applicationsResult.status === 'fulfilled' ? { status: 'loaded', data: applicationsResult.value } : { status: 'error' },
      leases: leasesResult.status === 'fulfilled' ? { status: 'loaded', data: leasesResult.value } : { status: 'error' },
      maintenance: maintenanceResult.status === 'fulfilled' ? { status: 'loaded', data: maintenanceResult.value } : { status: 'error' },
    });
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const propertyCount = data.properties.status === 'loaded' ? data.properties.data.length : null;
  const unitTotals = data.details.status === 'loaded' ? data.details.data.reduce((totals, detail) => ({
    total: totals.total + detail.totalUnits, occupied: totals.occupied + detail.occupiedUnits, available: totals.available + detail.vacantUnits,
  }), { total: 0, occupied: 0, available: 0 }) : null;
  const pendingApplications = data.applications.status === 'loaded' ? data.applications.data.filter((item) => item.status === 'PENDING') : null;
  const activeLeases = data.leases.status === 'loaded' ? data.leases.data.filter((item) => item.status.toUpperCase() === 'ACTIVE') : null;
  const openRequests = data.maintenance.status === 'loaded' ? data.maintenance.data.filter((item) => ['OPEN', 'ASSIGNED', 'IN_PROGRESS'].includes(item.status)) : null;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return <div className="space-y-8">
    <header className="flex flex-col justify-between gap-4 border-b border-[#dfdfd7] pb-6 sm:flex-row sm:items-end">
      <div><p className="text-xs font-semibold tracking-wide text-[#708268]">{greeting}, {name.split(' ')[0]}</p><h1 className="mt-1 font-display text-3xl font-medium tracking-tight text-[#172F3B] sm:text-4xl">Your portfolio, at a glance</h1><p className="mt-2 text-sm text-[#738080]">A clear view of your properties and the work around them.</p></div>
      <CreateNewDisclosure role="OWNER" onCreated={() => void loadData()} />
    </header>

    <section aria-label="Portfolio overview" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
      <SummaryCard label="Properties" value={propertyCount ?? '—'} note="In your portfolio" icon={Building2} to="/properties" />
      <SummaryCard label="Units" value={unitTotals ? unitTotals.total : '—'} note={unitTotals ? `${unitTotals.occupied} occupied · ${unitTotals.available} available` : 'Unit overview'} icon={Building2} to="/properties" />
      <SummaryCard label="Pending applications" value={pendingApplications?.length ?? '—'} note="Awaiting your review" icon={Users} to="/applications" />
      <SummaryCard label="Active leases" value={activeLeases?.length ?? '—'} note="Currently in place" icon={FileText} to="/leases" />
      <SummaryCard label="Open requests" value={openRequests?.length ?? '—'} note="Maintenance to follow up" icon={Wrench} to="/maintenance" />
    </section>

    <section className="grid gap-8 xl:grid-cols-[1.05fr_.95fr]">
      <div>
        <div className="mb-4 flex items-end justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[.15em] text-[#708268]">Your portfolio</p><h2 className="mt-1 font-display text-2xl text-[#172F3B]">Properties</h2></div><SectionLink to="/properties">View all</SectionLink></div>
        {data.properties.status === 'loaded' && data.properties.data.length > 0 ? <div className="divide-y divide-[#e8e6df] border-y border-[#e8e6df] bg-white">
          {data.properties.data.slice(0, 4).map((property) => {
            const detail = data.details.status === 'loaded' ? data.details.data.find((item) => item.id === property.id) : undefined;
            return <Link key={property.id} to={`/properties/${property.id}`} className="flex items-start justify-between gap-4 px-4 py-4 transition-colors hover:bg-[#faf9f5] sm:px-5">
              <div className="min-w-0"><h3 className="truncate font-semibold text-[#172F3B]">{property.name}</h3><p className="mt-1 flex items-start gap-1.5 text-xs leading-5 text-[#798582]"><MapPin size={13} className="mt-0.5 shrink-0 text-[#82917a]" />{property.address}</p></div>
              <div className="shrink-0 text-right"><p className="text-xs font-semibold text-[#344e56]">{detail ? `${detail.totalUnits} ${detail.totalUnits === 1 ? 'unit' : 'units'}` : data.details.status === 'error' ? 'Unavailable' : '…'}</p>{detail && <p className="mt-1 text-[11px] text-[#798582]">{detail.occupiedUnits} occupied · {detail.vacantUnits} available</p>}</div>
            </Link>;
          })}
        </div> : data.properties.status === 'loaded' ? <div className="border-y border-[#e8e6df] bg-white px-5 py-7 text-sm text-[#798582]">No properties in your portfolio yet. <Link to="/properties" className="font-semibold text-[#526b5a] underline underline-offset-4">Add a property</Link></div> : <DataMessage state={data.properties} empty="No properties available." />}
        {data.details.status === 'error' && <p role="status" className="mt-2 text-xs text-[#87918e]">Some unit totals could not be loaded.</p>}
      </div>

      <div>
        <div className="mb-4 flex items-end justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[.15em] text-[#708268]">Needs attention</p><h2 className="mt-1 font-display text-2xl text-[#172F3B]">Applications</h2></div><SectionLink to="/applications">Review all</SectionLink></div>
        {data.applications.status === 'loaded' && pendingApplications && pendingApplications.length > 0 ? <div className="divide-y divide-[#e8e6df] border-y border-[#e8e6df] bg-white">{pendingApplications.slice(0, 4).map((application) => <div key={application.id} className="flex items-start justify-between gap-4 px-4 py-4 sm:px-5"><div className="min-w-0"><p className="truncate text-sm font-semibold text-[#172F3B]">{application.tenantName}</p><p className="mt-1 truncate text-xs text-[#798582]">{application.propertyName} · Unit {application.unitNumber}</p></div><span className="shrink-0 bg-[#f4eee0] px-2.5 py-1 text-[10px] font-semibold text-[#866c3f]">Pending</span></div>)}</div> : data.applications.status === 'loaded' ? <div className="border-y border-[#e8e6df] bg-white px-5 py-7 text-sm text-[#798582]">No applications awaiting review.</div> : <DataMessage state={data.applications} empty="No applications found." />}
      </div>
    </section>

    <section className="grid gap-8 xl:grid-cols-[1.05fr_.95fr]">
      <div>
        <div className="mb-4 flex items-end justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[.15em] text-[#708268]">Tenancy overview</p><h2 className="mt-1 font-display text-2xl text-[#172F3B]">Active leases</h2></div><SectionLink to="/leases">View leases</SectionLink></div>
        {data.leases.status === 'loaded' && activeLeases && activeLeases.length > 0 ? <div className="overflow-x-auto border-y border-[#e8e6df] bg-white"><table className="w-full min-w-[460px] text-left"><thead><tr className="border-b border-[#e8e6df] text-[10px] uppercase tracking-wide text-[#87918e]"><th className="px-4 py-3 font-semibold">Tenant / home</th><th className="px-4 py-3 font-semibold">Lease ends</th><th className="px-4 py-3 text-right font-semibold">Monthly rent</th></tr></thead><tbody className="divide-y divide-[#eeece6]">{activeLeases.slice(0, 5).map((lease) => <tr key={lease.id} className="text-xs"><td className="px-4 py-3"><p className="font-semibold text-[#344e56]">{lease.tenantName}</p><p className="mt-1 text-[#87918e]">{lease.propertyName} · Unit {lease.unitNumber}</p></td><td className="px-4 py-3 text-[#68777a]">{format(new Date(lease.endDate), 'MMM d, yyyy')}</td><td className="px-4 py-3 text-right font-medium text-[#172F3B]">₹{Number(lease.monthlyRent).toLocaleString()}</td></tr>)}</tbody></table></div> : data.leases.status === 'loaded' ? <div className="border-y border-[#e8e6df] bg-white px-5 py-7 text-sm text-[#798582]">No active leases at the moment.</div> : <DataMessage state={data.leases} empty="Lease information is unavailable." />}
      </div>
      <div>
        <div className="mb-4 flex items-end justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[.15em] text-[#708268]">Property care</p><h2 className="mt-1 font-display text-2xl text-[#172F3B]">Maintenance</h2></div><SectionLink to="/maintenance">View requests</SectionLink></div>
        {data.maintenance.status === 'loaded' && openRequests && openRequests.length > 0 ? <div className="divide-y divide-[#e8e6df] border-y border-[#e8e6df] bg-white">{openRequests.slice(0, 4).map((request) => <div key={request.id} className="flex items-start justify-between gap-4 px-4 py-4 sm:px-5"><div className="flex min-w-0 gap-3"><Wrench size={15} className="mt-0.5 shrink-0 text-[#82917a]" /><div className="min-w-0"><p className="line-clamp-2 text-sm font-medium text-[#344e56]">{request.description}</p><p className="mt-1 text-[11px] text-[#87918e]">{request.propertyName ? `${request.propertyName} · Unit ${request.unitNumber || request.unitId}` : `Unit ${request.unitId}`} · {request.priority.toLowerCase()} priority</p></div></div><span className="shrink-0 text-[10px] font-semibold capitalize text-[#677b60]">{request.status.replace('_', ' ').toLowerCase()}</span></div>)}</div> : data.maintenance.status === 'loaded' ? <div className="border-y border-[#e8e6df] bg-white px-5 py-7 text-sm text-[#798582]">No open maintenance requests.</div> : <DataMessage state={data.maintenance} empty="Maintenance information is unavailable." />}
      </div>
    </section>
  </div>;
}
