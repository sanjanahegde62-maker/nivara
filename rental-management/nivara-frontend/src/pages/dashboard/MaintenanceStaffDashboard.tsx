import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CheckCircle2, Clock3, RefreshCw, Wrench } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { maintenanceService } from '../../services/maintenanceService';
import type { MaintenanceResponse } from '../../types/api';
import StatusBadge, { statusForMaintenance } from '../../components/ui/StatusBadge';

type DataState = 'loading' | 'error' | 'loaded';

function dateLabel(value: string) {
  try {
    return format(parseISO(value), 'MMM d, yyyy');
  } catch {
    return 'Date unavailable';
  }
}

function nextStaffStatus(status: MaintenanceResponse['status']) {
  if (status === 'ASSIGNED') return 'IN_PROGRESS';
  if (status === 'IN_PROGRESS') return 'RESOLVED';
  return null;
}

function PriorityBadge({ priority }: { priority: MaintenanceResponse['priority'] }) {
  const colors = {
    HIGH: 'border-[#e8c9c2] bg-[#fbefec] text-[#9b4e43]',
    MEDIUM: 'border-[#e8dfc9] bg-[#f5f0e5] text-[#866e43]',
    LOW: 'border-[#dce3d8] bg-[#edf2e9] text-[#526b4d]',
  };
  return <span className={`inline-flex items-center gap-1.5 border px-2 py-1 text-[10px] font-semibold uppercase tracking-wide ${colors[priority]}`}>
    {priority === 'HIGH' && <AlertTriangle size={12} />}{priority} priority
  </span>;
}

export default function MaintenanceStaffDashboard({ name }: { name: string }) {
  const [requests, setRequests] = useState<MaintenanceResponse[]>([]);
  const [state, setState] = useState<DataState>('loading');
  const [workingId, setWorkingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState('');

  const load = useCallback(async () => {
    setState('loading');
    setActionError('');
    try {
      const result = await maintenanceService.list();
      setRequests(result);
      setState('loaded');
    } catch {
      setState('error');
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const orderedRequests = useMemo(() => [...requests].sort((a, b) => {
    const attentionOrder = (request: MaintenanceResponse) => request.status === 'ASSIGNED' ? 0 : request.status === 'IN_PROGRESS' ? 1 : 2;
    return Number(b.slaBreached) - Number(a.slaBreached)
      || attentionOrder(a) - attentionOrder(b)
      || (a.dueAt ?? '').localeCompare(b.dueAt ?? '');
  }), [requests]);
  const activeCount = requests.filter((request) => request.status === 'ASSIGNED' || request.status === 'IN_PROGRESS').length;
  const overdueCount = requests.filter((request) => request.slaBreached && request.status !== 'RESOLVED' && request.status !== 'CLOSED').length;

  async function advance(request: MaintenanceResponse) {
    const status = nextStaffStatus(request.status);
    if (!status) return;
    setWorkingId(request.id);
    setActionError('');
    try {
      const updated = await maintenanceService.updateStatus(request.id, status);
      setRequests((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch {
      setActionError('This task could not be updated. Refresh the list and try again.');
    } finally {
      setWorkingId(null);
    }
  }

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return <div className="space-y-7 sm:space-y-9">
    <header className="flex flex-col justify-between gap-4 border-b border-[#dfdfd7] pb-6 sm:flex-row sm:items-end">
      <div><p className="text-xs font-semibold tracking-wide text-[#71836a]">{greeting}, {name.split(' ')[0]}</p><h1 className="mt-1 font-display text-3xl font-medium tracking-tight text-[#172F3B] sm:text-4xl">Your work queue</h1><p className="mt-2 text-sm text-[#738080]">Assigned maintenance tasks and the next step for each one.</p></div>
      <div className="flex flex-wrap gap-2 self-start sm:self-auto">
        <Link to="/maintenance" className="inline-flex h-9 items-center gap-2 bg-[#172F3B] px-3.5 text-xs font-semibold text-white transition hover:bg-[#284653] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#708268]">Open maintenance <ArrowRight size={14} /></Link>
        <button type="button" onClick={() => void load()} disabled={state === 'loading'} className="inline-flex h-9 items-center justify-center gap-2 border border-[#d9ded9] bg-white px-3.5 text-xs font-semibold text-[#52666b] transition hover:border-[#aeb9a9] hover:text-[#172F3B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#708268] disabled:opacity-60"><RefreshCw size={14} className={state === 'loading' ? 'animate-spin' : ''} /> Refresh</button>
      </div>
    </header>

    <section aria-label="Task overview" className="grid grid-cols-2 gap-3 sm:gap-4">
      <div className="border border-[#e7e5dc] bg-white p-4 sm:p-5"><div className="flex h-9 w-9 items-center justify-center bg-[#edf0e9] text-[#62795a]"><Wrench size={17} /></div><p className="mt-4 text-[10px] font-semibold uppercase tracking-[.14em] text-[#758181]">Tasks needing action</p><p className="mt-1 font-display text-3xl font-medium text-[#172F3B]">{state === 'loaded' ? activeCount : '—'}</p><p className="mt-1 text-xs text-[#84908d]">Assigned or in progress</p></div>
      <div className="border border-[#e7e5dc] bg-white p-4 sm:p-5"><div className="flex h-9 w-9 items-center justify-center bg-[#f5f0e5] text-[#866e43]"><Clock3 size={17} /></div><p className="mt-4 text-[10px] font-semibold uppercase tracking-[.14em] text-[#758181]">Past SLA target</p><p className="mt-1 font-display text-3xl font-medium text-[#172F3B]">{state === 'loaded' ? overdueCount : '—'}</p><p className="mt-1 text-xs text-[#84908d]">Unresolved requests</p></div>
    </section>

    <section>
      <div className="mb-3 flex items-end justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#71836a]">Assigned to you</p><h2 className="mt-1 font-display text-2xl text-[#172F3B]">Maintenance tasks</h2></div><Link to="/maintenance" className="inline-flex items-center gap-1 text-xs font-semibold text-[#526b5a] hover:text-[#172F3B]">All requests <ArrowRight size={14} /></Link></div>

      {actionError && <p role="alert" className="mb-3 border border-[#e8c9c2] bg-[#fbefec] px-4 py-3 text-sm text-[#9b4e43]">{actionError}</p>}
      {state === 'loading' && <div className="space-y-3" aria-label="Loading assigned tasks">{[0, 1, 2].map((item) => <div key={item} className="h-28 animate-pulse border border-[#e7e5dc] bg-white" />)}</div>}
      {state === 'error' && <div role="alert" className="border border-[#e7e5dc] bg-white px-5 py-6"><p className="text-sm font-semibold text-[#344e56]">Tasks couldn’t be loaded.</p><p className="mt-1 text-xs text-[#7c8988]">Refresh to try again.</p><button type="button" onClick={() => void load()} className="mt-4 inline-flex h-9 items-center gap-2 bg-[#172F3B] px-3.5 text-xs font-semibold text-white hover:bg-[#284653] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#708268]">Try again <ArrowRight size={14} /></button></div>}
      {state === 'loaded' && requests.length === 0 && <div className="border border-[#e7e5dc] bg-white px-5 py-8 text-center sm:py-10"><span className="mx-auto flex h-11 w-11 items-center justify-center bg-[#edf2e9] text-[#607857]"><CheckCircle2 size={20} /></span><h3 className="mt-3 font-display text-xl text-[#172F3B]">You’re all caught up</h3><p className="mx-auto mt-1 max-w-md text-sm leading-6 text-[#7c8988]">There are no maintenance requests assigned to you right now. New assignments will appear here.</p></div>}
      {state === 'loaded' && requests.length > 0 && <div className="space-y-3">{orderedRequests.map((request) => {
        const nextStatus = nextStaffStatus(request.status);
        return <article key={request.id} className={`border bg-white p-4 sm:p-5 ${request.slaBreached && request.status !== 'RESOLVED' && request.status !== 'CLOSED' ? 'border-[#e8c9c2]' : 'border-[#e7e5dc]'}`}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 gap-3"><div className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center ${request.priority === 'HIGH' ? 'bg-[#fbefec] text-[#9b4e43]' : request.priority === 'MEDIUM' ? 'bg-[#f5f0e5] text-[#866e43]' : 'bg-[#edf2e9] text-[#526b4d]'}`}><Wrench size={16} /></div><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold text-[#172F3B]">{request.description}</h3>{request.slaBreached && request.status !== 'RESOLVED' && request.status !== 'CLOSED' && <span className="border border-[#e8c9c2] bg-[#fbefec] px-2 py-1 text-[10px] font-semibold text-[#9b4e43]">Past SLA target</span>}</div>
              <div className="mt-2 flex flex-wrap items-center gap-2"><PriorityBadge priority={request.priority} /><StatusBadge label={request.status.replaceAll('_', ' ')} variant={statusForMaintenance(request.status)} /></div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#7c8988]"><span>{request.propertyName ? `${request.propertyName} • Unit ${request.unitNumber || request.unitId}` : `Unit #${request.unitId}`}</span>{request.tenantName && <span>Reported by {request.tenantName}</span>}<span>Reported {dateLabel(request.createdAt)}</span><span>Due {dateLabel(request.dueAt)}</span></div>
            </div></div>
            {nextStatus && <button type="button" onClick={() => void advance(request)} disabled={workingId === request.id} className="inline-flex h-9 shrink-0 items-center justify-center gap-2 self-start bg-[#172F3B] px-3.5 text-xs font-semibold text-white transition hover:bg-[#284653] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#708268] disabled:cursor-wait disabled:opacity-60">{workingId === request.id ? 'Updating…' : nextStatus === 'IN_PROGRESS' ? 'Start work' : 'Mark resolved'}<ArrowRight size={14} /></button>}
          </div>
        </article>;
      })}</div>}
    </section>
  </div>;
}
