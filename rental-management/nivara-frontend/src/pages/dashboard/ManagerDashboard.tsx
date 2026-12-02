import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Building2, ClipboardList, FileText, RefreshCw, Wrench } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { applicationService } from '../../services/applicationService';
import { leaseService } from '../../services/leaseService';
import { maintenanceService } from '../../services/maintenanceService';
import { propertyService } from '../../services/propertyService';
import type { ApplicationResponse, LeaseResponse, MaintenanceResponse, PropertyDetailResponse, PropertyResponse } from '../../types/api';
import StatusBadge, { statusForApplication, statusForLease, statusForMaintenance } from '../../components/ui/StatusBadge';
import CreateNewDisclosure from '../../components/dashboard/CreateNewDisclosure';

type Resource<T> = { state: 'loading' } | { state: 'error' } | { state: 'loaded'; data: T };
type DashboardData = {
  properties: Resource<PropertyResponse[]>;
  details: Resource<PropertyDetailResponse[]>;
  applications: Resource<ApplicationResponse[]>;
  leases: Resource<LeaseResponse[]>;
  maintenance: Resource<MaintenanceResponse[]>;
};

const loadingData: DashboardData = {
  properties: { state: 'loading' }, details: { state: 'loading' }, applications: { state: 'loading' },
  leases: { state: 'loading' }, maintenance: { state: 'loading' },
};

function formatDate(dateStr?: string, fmt = 'MMM d, yyyy') {
  if (!dateStr) return 'Date unavailable';
  try {
    return format(parseISO(dateStr), fmt);
  } catch {
    try {
      return format(new Date(dateStr), fmt);
    } catch {
      return 'Date unavailable';
    }
  }
}

function SectionTitle({ eyebrow, title, to, action }: { eyebrow: string; title: string; to: string; action: string }) {
  return <div className="mb-3 flex items-end justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#71836a]">{eyebrow}</p><h2 className="mt-1 font-display text-2xl text-[#172F3B]">{title}</h2></div><Link to={to} className="inline-flex items-center gap-1 text-xs font-semibold text-[#526b5a] hover:text-[#172F3B]">{action}<ArrowRight size={14} /></Link></div>;
}

function ResourceMessage<T>({ resource, empty }: { resource: Resource<T>; empty: string }) {
  if (resource.state === 'loading') return <div className="h-16 animate-pulse border-y border-[#e7e5dc] bg-white" aria-label="Loading" />;
  if (resource.state === 'error') return <p role="status" className="border-y border-[#e7e5dc] bg-white px-4 py-5 text-sm text-[#7c8988]">This information couldn’t be loaded. Use refresh to try again.</p>;
  return <p className="border-y border-[#e7e5dc] bg-white px-4 py-5 text-sm text-[#7c8988]">{empty}</p>;
}

function SummaryCard({ label, value, note, icon: Icon, to }: { label: string; value: string | number; note: string; icon: typeof Building2; to: string }) {
  return <Link to={to} className="group border border-[#e7e5dc] bg-white p-4 transition-colors hover:border-[#b7c2b1] sm:p-5">
    <div className="flex items-start justify-between gap-3"><span className="flex h-9 w-9 items-center justify-center bg-[#edf0e9] text-[#62795a]"><Icon size={17} strokeWidth={1.8} /></span><ArrowUpRight size={15} className="mt-1 text-[#a5aeaa] transition group-hover:text-[#172F3B]" /></div>
    <p className="mt-5 text-[10px] font-semibold uppercase tracking-[.14em] text-[#758181]">{label}</p><p className="mt-1 font-display text-3xl font-medium text-[#172F3B]">{value}</p><p className="mt-1 text-xs text-[#84908d]">{note}</p>
  </Link>;
}

export default function ManagerDashboard({ name }: { name: string }) {
  const [data, setData] = useState<DashboardData>(loadingData);
  const load = useCallback(async () => {
    setData(loadingData);
    const [propertiesResult, applicationsResult, leasesResult, maintenanceResult] = await Promise.allSettled([
      propertyService.list(), applicationService.propertyApplications(), leaseService.list(), maintenanceService.list(),
    ]);
    const properties = propertiesResult.status === 'fulfilled' ? propertiesResult.value : null;
    const detailResults = properties && properties.length > 0
      ? await Promise.allSettled(properties.map((property) => propertyService.get(property.id)))
      : [];

    const loadedDetails = detailResults
      .flatMap((result) => result.status === 'fulfilled' && result.value ? [result.value] : []);

    setData({
      properties: propertiesResult.status === 'fulfilled' ? { state: 'loaded', data: propertiesResult.value } : { state: 'error' },
      details: propertiesResult.status === 'rejected'
        ? { state: 'error' }
        : { state: 'loaded', data: loadedDetails },
      applications: applicationsResult.status === 'fulfilled' ? { state: 'loaded', data: applicationsResult.value } : { state: 'error' },
      leases: leasesResult.status === 'fulfilled' ? { state: 'loaded', data: leasesResult.value } : { state: 'error' },
      maintenance: maintenanceResult.status === 'fulfilled' ? { state: 'loaded', data: maintenanceResult.value } : { state: 'error' },
    });
  }, []);

  useEffect(() => { void load(); }, [load]);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const pending = data.applications.state === 'loaded' ? data.applications.data.filter((item) => item.status?.toUpperCase() === 'PENDING') : null;
  const activeLeases = data.leases.state === 'loaded' ? data.leases.data.filter((item) => item.status?.toUpperCase() === 'ACTIVE') : null;
  const attentionRequests = data.maintenance.state === 'loaded' ? data.maintenance.data.filter((item) => ['OPEN', 'ASSIGNED', 'IN_PROGRESS'].includes(item.status?.toUpperCase())) : null;
  const totals = data.details.state === 'loaded' && data.details.data.length > 0 ? data.details.data.reduce((sum, item) => ({ units: sum.units + item.totalUnits, occupied: sum.occupied + item.occupiedUnits, available: sum.available + item.vacantUnits }), { units: 0, occupied: 0, available: 0 }) : (data.details.state === 'loaded' ? { units: 0, occupied: 0, available: 0 } : null);
  const propertyCount = data.properties.state === 'loaded' ? data.properties.data.length : null;

  return <div className="space-y-7 sm:space-y-9">
    <header className="flex flex-col justify-between gap-4 border-b border-[#dfdfd7] pb-6 sm:flex-row sm:items-end">
      <div><p className="text-xs font-semibold tracking-wide text-[#71836a]">{greeting}, {name.split(' ')[0]}</p><h1 className="mt-1 font-display text-3xl font-medium tracking-tight text-[#172F3B] sm:text-4xl">Manager workspace</h1><p className="mt-2 text-sm text-[#738080]">A focused view of the properties and operations assigned to you.</p></div>
      <div className="flex items-center gap-3 self-start sm:self-auto">
        <button type="button" onClick={() => void load()} className="inline-flex h-9 items-center justify-center gap-2 border border-[#d9ded9] bg-white px-3.5 text-xs font-semibold text-[#52666b] transition hover:border-[#aeb9a9] hover:text-[#172F3B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#708268]"><RefreshCw size={14} /> Refresh</button>
        <CreateNewDisclosure role="MANAGER" onCreated={() => void load()} />
      </div>
    </header>

    <nav aria-label="Manager shortcuts" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
      {[
        { label: 'Properties', to: '/properties', icon: Building2 }, { label: 'Applications', to: '/applications', icon: FileText },
        { label: 'Leases', to: '/leases', icon: ClipboardList }, { label: 'Maintenance', to: '/maintenance', icon: Wrench },
        { label: 'Reports', to: '/reports', icon: FileText },
      ].map(({ label, to, icon: Icon }) => <Link key={to} to={to} className="group flex min-h-[60px] items-center justify-between gap-3 border border-[#e7e5dc] bg-white px-3.5 text-xs font-semibold text-[#344e56] transition-colors hover:border-[#b9c4b3] hover:bg-[#fbfaf7] sm:px-4"><span className="flex items-center gap-2.5"><Icon size={16} className="text-[#71866a]" />{label}</span><ArrowUpRight size={14} className="text-[#a4aeaa] transition group-hover:text-[#172F3B]" /></Link>)}
    </nav>

    <section aria-label="Portfolio overview" className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
      <SummaryCard label="Assigned properties" value={propertyCount ?? '—'} note="In your authorized scope" icon={Building2} to="/properties" />
      <SummaryCard label="Units occupied" value={totals ? `${totals.occupied} / ${totals.units}` : '—'} note={totals ? `${totals.available} available` : data.details.state === 'error' ? 'Unit details unavailable' : 'Across assigned properties'} icon={Building2} to="/properties" />
      <SummaryCard label="Awaiting review" value={pending?.length ?? '—'} note="Tenant applications" icon={FileText} to="/applications" />
      <SummaryCard label="Open maintenance" value={attentionRequests?.length ?? '—'} note="Requests needing attention" icon={Wrench} to="/maintenance" />
    </section>

    <section className="grid gap-7 xl:grid-cols-2">
      <div><SectionTitle eyebrow="Portfolio" title="Assigned properties" to="/properties" action="All properties" />
        {data.properties.state === 'loaded' && data.properties.data.length > 0 ? <div className="divide-y divide-[#e8e6df] border-y border-[#e8e6df] bg-white">{data.properties.data.map((property) => {
          const detail = data.details.state === 'loaded' ? data.details.data.find((item) => item.id === property.id) : undefined;
          return <Link key={property.id} to={`/properties/${property.id}`} className="flex items-center justify-between gap-4 px-4 py-4 transition-colors hover:bg-[#faf9f5] sm:px-5"><div className="min-w-0"><h3 className="truncate text-sm font-semibold text-[#172F3B]">{property.name}</h3><p className="mt-1 truncate text-xs text-[#798582]">{property.address}</p></div><div className="shrink-0 text-right">{detail ? <><p className="text-xs font-semibold text-[#344e56]">{detail.totalUnits} {detail.totalUnits === 1 ? 'unit' : 'units'}</p><p className="mt-1 text-[11px] text-[#798582]">{detail.occupiedUnits} occupied · {detail.vacantUnits} available</p></> : <p className="text-xs text-[#87918e]">{data.details.state === 'error' ? 'Unit details unavailable' : 'Loading units…'}</p>}</div></Link>;
        })}</div> : data.properties.state === 'loaded' ? <p className="border-y border-[#e8e6df] bg-white px-5 py-6 text-sm text-[#798582]">No properties are currently assigned to your account.</p> : <ResourceMessage resource={data.properties} empty="No assigned properties." />}
        {data.details.state === 'error' && data.properties.state === 'loaded' && data.properties.data.length > 0 && <p role="status" className="mt-2 text-xs text-[#87918e]">Some unit totals could not be loaded.</p>}
      </div>
      <div><SectionTitle eyebrow="Needs attention" title="Applications" to="/applications" action="Review applications" />
        {pending && pending.length > 0 ? <div className="divide-y divide-[#e8e6df] border-y border-[#e8e6df] bg-white">{pending.slice(0, 5).map((application) => <div key={application.id} className="flex items-start justify-between gap-4 px-4 py-4 sm:px-5"><div className="min-w-0"><p className="truncate text-sm font-semibold text-[#172F3B]">{application.tenantName}</p><p className="mt-1 truncate text-xs text-[#798582]">{application.propertyName} · Unit {application.unitNumber}</p><p className="mt-1 text-[11px] text-[#87918e]">Applied {formatDate(application.appliedAt)}</p></div><StatusBadge label="Pending" variant={statusForApplication(application.status)} /></div>)}</div> : data.applications.state === 'loaded' ? <p className="border-y border-[#e8e6df] bg-white px-5 py-6 text-sm text-[#798582]">No applications are awaiting review.</p> : <ResourceMessage resource={data.applications} empty="No applications found." />}
      </div>
    </section>

    <section className="grid gap-7 xl:grid-cols-2">
      <div><SectionTitle eyebrow="Tenancy overview" title="Active leases" to="/leases" action="View leases" />
        {activeLeases && activeLeases.length > 0 ? <div className="overflow-x-auto border-y border-[#e8e6df] bg-white"><table className="w-full min-w-[440px] text-left"><thead><tr className="border-b border-[#e8e6df] text-[10px] uppercase tracking-wide text-[#87918e]"><th className="px-4 py-3 font-semibold">Tenant / home</th><th className="px-4 py-3 font-semibold">Lease ends</th><th className="px-4 py-3 text-right font-semibold">Status</th></tr></thead><tbody className="divide-y divide-[#eeece6]">{activeLeases.slice(0, 5).map((lease) => <tr key={lease.id} className="text-xs"><td className="px-4 py-3"><p className="font-semibold text-[#344e56]">{lease.tenantName}</p><p className="mt-1 text-[#87918e]">{lease.propertyName} · Unit {lease.unitNumber}</p></td><td className="px-4 py-3 text-[#68777a]">{formatDate(lease.endDate)}</td><td className="px-4 py-3 text-right"><StatusBadge label={lease.status} variant={statusForLease(lease.status)} /></td></tr>)}</tbody></table></div> : data.leases.state === 'loaded' ? <p className="border-y border-[#e8e6df] bg-white px-5 py-6 text-sm text-[#798582]">No active leases in your assigned portfolio.</p> : <ResourceMessage resource={data.leases} empty="Lease information unavailable." />}
      </div>
      <div><SectionTitle eyebrow="Property care" title="Maintenance requests" to="/maintenance" action="Manage requests" />
        {attentionRequests && attentionRequests.length > 0 ? <div className="divide-y divide-[#e8e6df] border-y border-[#e8e6df] bg-white">{attentionRequests.slice(0, 5).map((request) => <div key={request.id} className="flex items-start justify-between gap-4 px-4 py-4 sm:px-5"><div className="min-w-0"><p className="line-clamp-2 text-sm font-medium text-[#344e56]">{request.description}</p><p className="mt-1 text-[11px] text-[#87918e]">{request.propertyName ? `${request.propertyName} · Unit ${request.unitNumber || request.unitId}` : `Unit ${request.unitId}`} · {request.priority?.toLowerCase()} priority · Due {formatDate(request.dueAt, 'MMM d')}</p>{request.slaBreached && <p className="mt-1 text-[10px] font-semibold text-[#9b4e43]">Response target exceeded</p>}</div><StatusBadge label={request.status.replaceAll('_', ' ')} variant={statusForMaintenance(request.status)} /></div>)}</div> : data.maintenance.state === 'loaded' ? <p className="border-y border-[#e8e6df] bg-white px-5 py-6 text-sm text-[#798582]">No open maintenance requests.</p> : <ResourceMessage resource={data.maintenance} empty="Maintenance information unavailable." />}
      </div>
    </section>
  </div>;
}
