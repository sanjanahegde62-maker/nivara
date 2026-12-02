import { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Clock, Home, Info, Sparkles } from 'lucide-react';
import { leaseService } from '../../services/leaseService';
import { reminderService } from '../../services/reminderService';
import type { LeaseResponse } from '../../types/api';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/Dialog';

interface Props {
  onClose: () => void;
  onSaved: () => void;
}

function getNextDueAndAlarmDates(lease: LeaseResponse) {
  const now = new Date();
  const dueDay = lease.rentDueDay ?? 30;
  const year = now.getFullYear();
  const month = now.getMonth();
  const lastDayOfMonth = new Date(year, month + 1, 0).getDate();
  const clampedDay = Math.min(dueDay, lastDayOfMonth);
  let dueDate = new Date(year, month, clampedDay);
  if (now.getDate() > clampedDay) {
    const nextLastDay = new Date(year, month + 2, 0).getDate();
    dueDate = new Date(year, month + 1, Math.min(dueDay, nextLastDay));
  }
  const alarmDate = new Date(dueDate);
  alarmDate.setDate(dueDate.getDate() - 2);
  const fmt = (d: Date) =>
    d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  return { dueLabel: fmt(dueDate), alarmLabel: fmt(alarmDate) };
}

export default function RentReminderModal({ onClose, onSaved }: Props) {
  const [leases, setLeases] = useState<LeaseResponse[]>([]);
  const [loadingLeases, setLoadingLeases] = useState(true);
  const [serverError, setServerError] = useState<string>('');
  const [testResult, setTestResult] = useState<string>('');
  const [testingCheck, setTestingCheck] = useState(false);

  useEffect(() => {
    let isMounted = true;
    leaseService
      .list()
      .then((data) => {
        if (!isMounted) return;
        setLeases(data.filter((l) => l.status.toUpperCase() === 'ACTIVE'));
      })
      .catch(() => {
        if (isMounted) setServerError('Unable to load active leases. Please try again.');
      })
      .finally(() => {
        if (isMounted) setLoadingLeases(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const handleTriggerAll = async () => {
    setTestingCheck(true);
    setServerError('');
    setTestResult('');
    try {
      const res = await reminderService.triggerCheck();
      setTestResult(
        `Alarm check completed across all ${leases.length} active ${leases.length === 1 ? 'lease' : 'leases'}: ${res.notificationsCreated} new notification${
          res.notificationsCreated === 1 ? '' : 's'
        } dispatched.`
      );
      onSaved();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Failed to run automatic rent alarm check.';
      setServerError(msg);
    } finally {
      setTestingCheck(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="flex max-w-xl flex-col overflow-hidden p-0">
        <DialogHeader className="flex-row items-center gap-2.5 space-y-0 border-b border-[#e7e5dc] bg-[#faf9f5] px-6 py-4 pr-12 dark:border-[#2c313d] dark:bg-[#20242d]">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm bg-[#edf0e9] text-[#607857]">
            <Bell size={18} />
          </span>
          <div>
            <DialogTitle className="text-lg">Automatic 2-Day Rent Alarms</DialogTitle>
            <DialogDescription>
              Every assigned tenant is automatically notified 2 days before their lease due date
            </DialogDescription>
          </div>
        </DialogHeader>
        <DialogClose />

        <div data-lenis-prevent className="flex-1 overflow-y-auto p-6 space-y-4">
          {serverError && (
            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {serverError}
            </div>
          )}

          {testResult && (
            <div className="flex items-start gap-2 rounded-md border border-[#c5d6c2] bg-[#f2f7f1] p-3 text-xs text-[#415e3c]">
              <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-[#5e7c59]" />
              <span>{testResult}</span>
            </div>
          )}

          <div className="rounded-md border border-[#dce3d8] bg-[#f4f7f2] p-3.5 text-xs text-[#344e56]">
            <p className="font-semibold text-[#172F3B] flex items-center gap-1.5">
              <Clock size={14} className="text-[#708268]" />
              Automated Schedule: Exactly 2 Days Before Due Date
            </p>
            <p className="mt-1 leading-5 text-[#52666b]">
              No manual message setup is required. The system automatically tracks all active tenant leases and dispatches rent alarm notifications 2 days prior to each lease’s monthly due date (plus due-today and overdue alerts if unpaid).
            </p>
          </div>

          {loadingLeases ? (
            <div className="py-8 text-center text-xs text-[#7c8988]">
              <div className="mx-auto mb-2 h-5 w-5 animate-spin rounded-full border-2 border-[#708268] border-t-transparent" />
              Loading assigned active tenancies...
            </div>
          ) : leases.length === 0 ? (
            <div className="py-8 text-center">
              <Info size={28} className="mx-auto mb-2 text-[#b0bbb7]" />
              <p className="text-sm font-semibold text-[#172F3B]">No Active Leases Found</p>
              <p className="mt-1 text-xs text-[#7c8988]">
                Assign a tenant to an active lease to enable automatic 2-day rent alarms.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#73827d]">
                Assigned Active Tenancies ({leases.length})
              </p>
              <div className="divide-y divide-[#eeece6] rounded-md border border-[#e8e6df]">
                {leases.map((lease) => {
                  const { dueLabel, alarmLabel } = getNextDueAndAlarmDates(lease);
                  return (
                    <div key={lease.id} className="flex items-center justify-between gap-3 p-3.5 text-xs">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <Home size={13} className="shrink-0 text-[#708268]" />
                          <span className="truncate font-semibold text-[#172F3B]">
                            {lease.propertyName} · Unit {lease.unitNumber}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[#52666b]">
                          Tenant: <span className="font-medium text-[#172F3B]">{lease.tenantName}</span> · ₹
                          {Number(lease.monthlyRent).toLocaleString('en-IN')}/mo
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#edf0e9] px-2.5 py-0.5 text-[10px] font-semibold text-[#526b4d]">
                          Alarm: {alarmLabel}
                        </span>
                        <p className="mt-1 text-[10px] text-[#8b9692]">Due: {dueLabel}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-[#e8e6df] bg-[#faf9f5] px-6 py-4">
          <button
            type="button"
            onClick={handleTriggerAll}
            disabled={testingCheck || leases.length === 0}
            className="inline-flex items-center gap-1.5 rounded-sm bg-[#172F3B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#284653] disabled:opacity-50"
          >
            <Sparkles size={14} />
            {testingCheck ? 'Syncing Alarms…' : 'Trigger 2-Day Alarms Now'}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-sm border border-[#d9ded9] bg-white px-4 py-2 text-xs font-semibold text-[#52666b] transition hover:bg-[#faf9f5]"
          >
            Close
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
