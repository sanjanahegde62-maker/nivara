import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, CalendarDays, CheckCircle2, Clock3, CreditCard, FileText, Home, Search, Wrench } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { applicationService } from '../../services/applicationService';
import { billingService } from '../../services/billingService';
import { leaseService } from '../../services/leaseService';
import { maintenanceService } from '../../services/maintenanceService';
import { unitService } from '../../services/unitService';
import type { ApplicationResponse, AvailableUnitResponse, LeaseChargesSummary, LeaseResponse, MaintenanceResponse } from '../../types/api';

type Resource<T> = { state: 'loading' } | { state: 'error' } | { state: 'loaded'; data: T };
type DashboardData = {
  leases: Resource<LeaseResponse[]>;
  applications: Resource<ApplicationResponse[]>;
  maintenance: Resource<MaintenanceResponse[]>;
  billing: Resource<LeaseChargesSummary[]>;
  availableUnits: Resource<AvailableUnitResponse[]>;
};

const emptyDashboard: DashboardData = {
  leases: { state: 'loading' }, applications: { state: 'loading' },
  maintenance: { state: 'loading' }, billing: { state: 'loading' },
  availableUnits: { state: 'loading' },
};

function formatMoney(amount: number) {
  return `₹${Number(amount).toLocaleString('en-IN')}`;
}

function Status({ value }: { value: string }) {
  const normalized = value.toUpperCase();
  const tone = normalized === 'ACTIVE' || normalized === 'APPROVED' || normalized === 'PAID' || normalized === 'RESOLVED' || normalized === 'CLOSED'
    ? 'bg-[#edf2e9] text-[#526b4d]'
    : normalized === 'OVERDUE' || normalized === 'REJECTED'
      ? 'bg-[#fbefec] text-[#9b4e43]'
      : 'bg-[#f5f0e5] text-[#866e43]';
  return <span className={`inline-flex items-center px-2.5 py-1 text-[10px] font-semibold capitalize tracking-wide ${tone}`}>{value.replaceAll('_', ' ').toLowerCase()}</span>;
}

function ResourceMessage<T>({ resource, empty }: { resource: Resource<T>; empty: string }) {
  if (resource.state === 'loading') return <div className="h-16 animate-pulse border-y border-[#e7e5dc] bg-white" aria-label="Loading" />;
  if (resource.state === 'error') return <p role="status" className="border-y border-[#e7e5dc] bg-white px-4 py-5 text-sm text-[#7c8988]">This information couldn’t be loaded. Use the refresh control to try again.</p>;
  return <p className="border-y border-[#e7e5dc] bg-white px-4 py-5 text-sm text-[#7c8988]">{empty}</p>;
}

function SectionHeading({ eyebrow, title, to, action }: { eyebrow: string; title: string; to: string; action: string }) {
  return <div className="mb-3 flex items-end justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#708268]">{eyebrow}</p><h2 className="mt-1 font-display text-2xl text-[#172F3B]">{title}</h2></div><Link to={to} className="inline-flex items-center gap-1 text-xs font-semibold text-[#526b5a] hover:text-[#172F3B]">{action}<ArrowRight size={14} /></Link></div>;
}

export default function TenantDashboard({ name }: { name: string }) {
  const [data, setData] = useState<DashboardData>(emptyDashboard);

  const load = useCallback(async () => {
    setData(emptyDashboard);
    const [leasesResult, applicationsResult, maintenanceResult, unitsResult] = await Promise.allSettled([
      leaseService.list(),
      applicationService.myApplications(),
      maintenanceService.list(),
      unitService.availableUnits(),
    ]);
    const leases = leasesResult.status === 'fulfilled' ? leasesResult.value : null;
    const activeLeases = leases?.filter((lease) => lease.status.toUpperCase() === 'ACTIVE') ?? [];
    const billingResults = await Promise.allSettled(activeLeases.map((lease) => billingService.getCharges(lease.id)));
    setData({
      leases: leasesResult.status === 'fulfilled' ? { state: 'loaded', data: leasesResult.value } : { state: 'error' },
      applications: applicationsResult.status === 'fulfilled' ? { state: 'loaded', data: applicationsResult.value } : { state: 'error' },
      maintenance: maintenanceResult.status === 'fulfilled' ? { state: 'loaded', data: maintenanceResult.value } : { state: 'error' },
      availableUnits: unitsResult.status === 'fulfilled' ? { state: 'loaded', data: unitsResult.value } : { state: 'error' },
      billing: billingResults.every((result) => result.status === 'fulfilled')
        ? { state: 'loaded', data: billingResults.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []) }
        : { state: 'error' },
    });
  }, []);

  useEffect(() => { void load(); }, [load]);

  const activeLeases = data.leases.state === 'loaded' ? data.leases.data.filter((lease) => lease.status.toUpperCase() === 'ACTIVE') : [];
  const unpaidCharges = data.billing.state === 'loaded' ? data.billing.data.flatMap((summary) => summary.charges).filter((charge) => charge.status !== 'PAID').sort((a, b) => a.dueDate.localeCompare(b.dueDate)) : [];
  const availableHomes = data.availableUnits.state === 'loaded' ? data.availableUnits.data : [];
  const greeting = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 17 ? 'Good afternoon' : 'Good evening';

  return <div className="space-y-7 sm:space-y-9">
    <header className="flex flex-col justify-between gap-4 border-b border-[#dfdfd7] pb-6 sm:flex-row sm:items-end">
      <div><p className="text-xs font-semibold tracking-wide text-[#708268]">{greeting}, {name.split(' ')[0]}</p><h1 className="mt-1 font-display text-3xl font-medium tracking-tight text-[#172F3B] sm:text-4xl">Your home, in one place</h1><p className="mt-2 text-sm text-[#738080]">Keep track of your rental and what comes next.</p></div>
      <button type="button" onClick={() => void load()} className="inline-flex h-9 items-center justify-center gap-2 self-start border border-[#d9ded9] bg-white px-3.5 text-xs font-semibold text-[#52666b] transition hover:border-[#aeb9a9] hover:text-[#172F3B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#708268] sm:self-auto">Refresh <ArrowRight size={14} /></button>
    </header>

    <nav aria-label="Tenant shortcuts" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
      {[
        { label: 'Browse homes', to: '/browse-units', icon: Search },
        { label: 'Applications', to: '/applications', icon: FileText },
        { label: 'My leases', to: '/leases', icon: Home },
        { label: 'Billing', to: '/billing', icon: CreditCard },
        { label: 'Maintenance', to: '/maintenance', icon: Wrench },
      ].map(({ label, to, icon: Icon }) => <Link key={to} to={to} className="group flex min-h-[60px] items-center justify-between gap-3 border border-[#e7e5dc] bg-white px-3.5 text-xs font-semibold text-[#344e56] transition-colors hover:border-[#b9c4b3] hover:bg-[#fbfaf7] sm:px-4"><span className="flex items-center gap-2.5"><Icon size={16} className="text-[#71866a]" />{label}</span><ArrowUpRight size={14} className="text-[#a4aeaa] transition group-hover:text-[#172F3B]" /></Link>)}
    </nav>

    <section>
      <SectionHeading eyebrow="Your rental" title="Current lease" to="/leases" action="All leases" />
      {data.leases.state === 'loaded' && activeLeases.length > 0 ? <div className="grid gap-4 lg:grid-cols-[1.15fr_.85fr]">
        {activeLeases.slice(0, 3).map((lease) => {
          return <article key={lease.id} className="border border-[#e7e5dc] bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[.15em] text-[#708268]">Your home</p><h3 className="mt-1 font-display text-2xl text-[#172F3B]">{lease.propertyName}</h3><p className="mt-1 text-sm text-[#74817f]">Unit {lease.unitNumber}</p></div><Status value={lease.status} /></div>
            <div className="mt-5 grid grid-cols-2 gap-4 border-t border-[#eeece6] pt-4">
              <div><p className="text-[10px] font-semibold uppercase tracking-wide text-[#8a9491]">Monthly rent</p><p className="mt-1 text-lg font-semibold text-[#172F3B]">{formatMoney(lease.monthlyRent)}<span className="ml-1 text-xs font-normal text-[#87918e]">/ month</span></p></div>
              <div><p className="text-[10px] font-semibold uppercase tracking-wide text-[#8a9491]">Lease period</p><p className="mt-1 text-xs leading-5 text-[#52666b]">{format(parseISO(lease.startDate), 'MMM d, yyyy')} – {format(parseISO(lease.endDate), 'MMM d, yyyy')}</p></div>
            </div>
            <Link to={`/billing/${lease.id}`} className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-[#526b5a] underline decoration-[#b6c1af] underline-offset-4 hover:text-[#172F3B]">View rent and payments <ArrowRight size={14} /></Link>
          </article>;
        })}
        <div className="border border-[#e7e5dc] bg-[#faf9f5] p-5 sm:p-6">
          <div className="flex items-center gap-2"><CalendarDays size={16} className="text-[#708268]" /><p className="text-[10px] font-semibold uppercase tracking-[.15em] text-[#708268]">Rent & payments</p></div>
          {data.billing.state === 'loading' ? <div className="mt-4 h-16 animate-pulse bg-white" aria-label="Loading payment status" /> : data.billing.state === 'error' ? <p role="status" className="mt-4 text-sm leading-6 text-[#778482]">Payment details are temporarily unavailable. You can check your billing page for the latest information.</p> : unpaidCharges.length > 0 ? <div className="mt-4 space-y-3">{unpaidCharges.slice(0, 4).map((charge) => {
            const lease = activeLeases.find((item) => item.id === charge.leaseId);
            if (!lease) return null;
            return <Link key={charge.id} to={`/billing/${lease.id}`} className="flex items-start justify-between gap-3 border-t border-[#e7e5dc] bg-white px-3 py-3 hover:border-[#bcc8b7]"><div className="min-w-0"><p className="truncate text-xs font-semibold text-[#344e56]">{lease.propertyName} · Unit {lease.unitNumber}</p><p className="mt-1 flex items-center gap-1 text-[11px] text-[#7c8988]"><Clock3 size={12} /> Due {format(parseISO(charge.dueDate), 'MMM d, yyyy')}</p></div><div className="shrink-0 text-right"><p className="text-xs font-semibold text-[#172F3B]">{formatMoney(charge.amount)}</p><div className="mt-1"><Status value={charge.status} /></div></div></Link>;
          })}</div> : <div className="mt-4 border-t border-[#e7e5dc] pt-4"><p className="text-sm text-[#52666b]">No unpaid rent charges recorded.</p><Link to="/billing" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#526b5a]">Open billing <ArrowRight size={13} /></Link></div>}
        </div>
      </div> : data.leases.state === 'loaded' ? <div className="space-y-4">
        <div className="flex flex-col items-start gap-4 border border-[#e7e5dc] bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <div className="flex items-center gap-2 text-[#708268]"><CheckCircle2 size={17} /><p className="text-[10px] font-semibold uppercase tracking-[.15em]">A new place awaits</p></div>
            <h3 className="mt-2 font-display text-2xl text-[#172F3B]">No active lease yet</h3>
            <p className="mt-1 max-w-lg text-sm leading-6 text-[#74817f]">Browse available homes and apply when you find a place that feels right.</p>
          </div>
          <Link to="/browse-units" className="inline-flex h-10 shrink-0 items-center gap-2 bg-[#172F3B] px-4 text-xs font-semibold text-white transition hover:bg-[#284653]">Browse available homes <ArrowRight size={14} /></Link>
        </div>
        {availableHomes.length > 0 && (
          <div className="border border-[#e7e5dc] bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs font-semibold text-[#344e56]">Available homes right now</p>
              <Link to="/browse-units" className="text-xs font-semibold text-[#526b5a] hover:underline">View all ({availableHomes.length})</Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {availableHomes.slice(0, 3).map((u) => (
                <div key={u.unitId} className="flex flex-col justify-between border border-[#e7e5dc] p-3.5 transition hover:border-[#b9c4b3]">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-display text-base font-medium text-[#172F3B]">Unit {u.unitNumber}</span>
                      <span className="bg-[#edf2e9] px-2 py-0.5 text-[9px] font-semibold uppercase text-[#526b4d]">{u.unitType}</span>
                    </div>
                    <p className="mt-1 truncate text-xs font-medium text-[#344e56]">{u.propertyName}</p>
                    <p className="truncate text-[11px] text-[#74817f]">{u.propertyAddress}</p>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[#eeece6] pt-2">
                    <span className="text-xs font-semibold text-[#172F3B]">₹{Number(u.monthlyRent).toLocaleString()}/mo</span>
                    <Link to="/browse-units" className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#526b5a] hover:text-[#172F3B]">Apply <ArrowRight size={11} /></Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div> : <ResourceMessage resource={data.leases} empty="No active lease information." />}
    </section>

    <div className="grid gap-7 xl:grid-cols-2">
      <section>
        <SectionHeading eyebrow="Your applications" title="Application status" to="/applications" action="View all" />
        {data.applications.state === 'loaded' && data.applications.data.length > 0 ? <div className="divide-y divide-[#eeece6] border-y border-[#e7e5dc] bg-white">{data.applications.data.slice(0, 4).map((application) => <article key={application.id} className="flex items-start justify-between gap-4 px-4 py-4"><div className="min-w-0"><h3 className="truncate text-sm font-semibold text-[#344e56]">{application.propertyName}</h3><p className="mt-1 truncate text-xs text-[#7c8988]">Unit {application.unitNumber} · Applied {format(parseISO(application.appliedAt), 'MMM d, yyyy')}</p><p className="mt-2 text-xs leading-5 text-[#667879]">{application.status === 'PENDING' ? 'The property team is reviewing your application.' : application.status === 'APPROVED' ? 'Your application was approved. Check your lease details for next steps.' : 'This application was not approved. Browse other available homes.'}</p></div><Status value={application.status} /></article>)}</div> : data.applications.state === 'loaded' ? <div className="border-y border-[#e7e5dc] bg-white px-4 py-5"><p className="text-sm text-[#7c8988]">You haven’t submitted an application yet.</p><Link to="/browse-units" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#526b5a]">Explore available homes <ArrowRight size={13} /></Link></div> : <ResourceMessage resource={data.applications} empty="No applications found." />}
      </section>

      <section>
        <SectionHeading eyebrow="Home care" title="Maintenance requests" to="/maintenance" action="View all" />
        {data.maintenance.state === 'loaded' && data.maintenance.data.length > 0 ? <div className="divide-y divide-[#eeece6] border-y border-[#e7e5dc] bg-white">{data.maintenance.data.slice(0, 4).map((request: MaintenanceResponse) => <article key={request.id} className="flex items-start justify-between gap-4 px-4 py-4"><div className="flex min-w-0 gap-3"><Wrench size={15} className="mt-0.5 shrink-0 text-[#75886b]" /><div className="min-w-0"><h3 className="line-clamp-2 text-sm font-medium text-[#344e56]">{request.description}</h3><p className="mt-1 text-[11px] text-[#7c8988]">{request.propertyName ? `${request.propertyName} · Unit ${request.unitNumber || request.unitId}` : `Unit ${request.unitId}`} · {request.priority.toLowerCase()} priority</p></div></div><Status value={request.status} /></article>)}</div> : data.maintenance.state === 'loaded' ? <div className="border-y border-[#e7e5dc] bg-white px-4 py-5"><p className="text-sm text-[#7c8988]">No maintenance requests yet.</p><Link to="/maintenance" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#526b5a]">Report an issue <ArrowRight size={13} /></Link></div> : <ResourceMessage resource={data.maintenance} empty="No requests found." />}
      </section>
    </div>
  </div>;
}
