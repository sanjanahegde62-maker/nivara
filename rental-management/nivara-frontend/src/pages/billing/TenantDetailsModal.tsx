import { useEffect, useMemo, useState } from 'react';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import {
  AlertTriangle,
  Bell,
  Calendar,
  CheckCircle2,
  Mail,
  Phone,
  Send,
  User,
} from 'lucide-react';
import { reminderService } from '../../services/reminderService';
import type {
  InAppNotificationResponse,
  LeaseChargesSummary,
  LeaseResponse,
  RentReminderConfigResponse,
} from '../../types/api';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/Dialog';

interface Props {
  lease: LeaseResponse;
  summary: LeaseChargesSummary | null;
  onClose: () => void;
}

function formatNotificationType(type: string): string {
  switch (type) {
    case 'RENT_OVERDUE_REMINDER':
      return 'Overdue Notice';
    case 'RENT_DUE_TODAY_REMINDER':
      return 'Due Today';
    case 'RENT_DUE_REMINDER':
      return 'Due Reminder';
    default:
      return type.replaceAll('_', ' ');
  }
}

export default function TenantDetailsModal({ lease, summary, onClose }: Props) {
  const [config, setConfig] = useState<RentReminderConfigResponse | null>(null);
  const [notifications, setNotifications] = useState<InAppNotificationResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');

  async function loadDetails() {
    setLoading(true);
    try {
      const [cfg, notifs] = await Promise.all([
        reminderService.get(lease.id).catch(() => null),
        reminderService.getLeaseNotifications(lease.id).catch(() => []),
      ]);
      setConfig(cfg);
      setNotifications(notifs);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDetails();
  }, [lease.id]);

  const overdueInfo = useMemo(() => {
    const charges = summary?.charges ?? [];
    const today = new Date();
    const overdueCharges = charges.filter((c) => {
      const paid = c.paidAmount ?? 0;
      const remaining = c.outstandingAmount ?? Math.max(0, c.amount - paid);
      if (remaining <= 0) return false;
      const status = c.displayStatus ?? c.status;
      return status === 'OVERDUE' || differenceInCalendarDays(today, parseISO(c.dueDate)) > 0;
    });

    const totalOverdue = overdueCharges.reduce((sum, c) => {
      const paid = c.paidAmount ?? 0;
      return sum + (c.outstandingAmount ?? Math.max(0, c.amount - paid));
    }, 0);

    const earliestDue = overdueCharges
      .map((c) => parseISO(c.dueDate))
      .sort((a, b) => a.getTime() - b.getTime())[0];

    const maxDaysOverdue = earliestDue ? Math.max(0, differenceInCalendarDays(today, earliestDue)) : 0;

    return {
      overdueCharges,
      totalOverdue,
      earliestDue,
      maxDaysOverdue,
    };
  }, [summary]);

  async function handleSendOverdueNotice() {
    setSending(true);
    setActionMessage('');
    setActionError('');
    try {
      const res = await reminderService.sendOverdueNotice(lease.id);
      if (res.notificationsCreated > 0) {
        setActionMessage(`Sent ${res.notificationsCreated} rent notification(s) to ${lease.tenantName}.`);
      } else {
        setActionMessage('All unpaid charges for this lease already have an active notification sent.');
      }
      const notifs = await reminderService.getLeaseNotifications(lease.id).catch(() => []);
      setNotifications(notifs);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Failed to send overdue notification. Please try again.';
      setActionError(msg);
    } finally {
      setSending(false);
    }
  }

  const mailtoSubject = encodeURIComponent(
    `Rent Overdue Notice — ${lease.propertyName} (Unit ${lease.unitNumber})`
  );
  const mailtoBody = encodeURIComponent(
    `Hi ${lease.tenantName},\n\n` +
      (overdueInfo.totalOverdue > 0
        ? `This is a reminder regarding your overdue rent balance of ₹${overdueInfo.totalOverdue.toLocaleString()} for ${lease.propertyName} (Unit ${lease.unitNumber}). Please complete the payment at your earliest convenience.\n\n`
        : `This is a rent payment reminder for ${lease.propertyName} (Unit ${lease.unitNumber}).\n\n`) +
      `Thank you.`
  );

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-2xl p-5 sm:p-6 max-h-[88vh] overflow-y-auto">
        <DialogHeader className="mb-4 pr-8">
          <DialogTitle className="flex items-center gap-2">
            <User size={18} className="text-[#71836a]" /> Tenant Details &amp; Overdue Notifications
          </DialogTitle>
          <DialogDescription>
            {lease.propertyName} · Unit {lease.unitNumber} · Monthly rent ₹{Number(lease.monthlyRent).toLocaleString()} (Due day {lease.rentDueDay ?? 1})
          </DialogDescription>
        </DialogHeader>
        <DialogClose />

        <div className="space-y-5">
          {/* Contact Information */}
          <section className="rounded-xl border border-[#e7e5dc] bg-[#faf9f5] p-4 dark:border-[#2c313d] dark:bg-[#1a1e26]">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#758181] dark:text-[#9ea7b8]">
              Tenant Contact Information
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex items-start gap-2.5">
                <User size={16} className="mt-0.5 shrink-0 text-[#607857] dark:text-[#9bb592]" />
                <div>
                  <p className="text-[11px] text-[#738080] dark:text-[#9ea7b8]">Full Name</p>
                  <p className="text-sm font-semibold text-[#172F3B] dark:text-[#f4f4f6]">{lease.tenantName}</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Calendar size={16} className="mt-0.5 shrink-0 text-[#607857] dark:text-[#9bb592]" />
                <div>
                  <p className="text-[11px] text-[#738080] dark:text-[#9ea7b8]">Lease Term</p>
                  <p className="text-sm font-medium text-[#172F3B] dark:text-[#f4f4f6]">
                    {format(parseISO(lease.startDate), 'MMM d, yyyy')} – {format(parseISO(lease.endDate), 'MMM d, yyyy')}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Mail size={16} className="mt-0.5 shrink-0 text-[#607857] dark:text-[#9bb592]" />
                <div className="min-w-0">
                  <p className="text-[11px] text-[#738080] dark:text-[#9ea7b8]">Email Address</p>
                  {lease.tenantEmail ? (
                    <a
                      href={`mailto:${lease.tenantEmail}?subject=${mailtoSubject}&body=${mailtoBody}`}
                      className="break-all text-sm font-medium text-[#172F3B] underline decoration-[#aeb9a9] underline-offset-2 hover:text-[#526b4b] dark:text-[#f4f4f6] dark:decoration-[#52666b] dark:hover:text-[#9bb592]"
                    >
                      {lease.tenantEmail}
                    </a>
                  ) : (
                    <p className="text-sm text-[#84908d] dark:text-[#8c95a6]">Not provided</p>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Phone size={16} className="mt-0.5 shrink-0 text-[#607857] dark:text-[#9bb592]" />
                <div>
                  <p className="text-[11px] text-[#738080] dark:text-[#9ea7b8]">Phone Number</p>
                  {lease.tenantPhone ? (
                    <a
                      href={`tel:${lease.tenantPhone}`}
                      className="text-sm font-medium text-[#172F3B] underline decoration-[#aeb9a9] underline-offset-2 hover:text-[#526b4b] dark:text-[#f4f4f6] dark:decoration-[#52666b] dark:hover:text-[#9bb592]"
                    >
                      {lease.tenantPhone}
                    </a>
                  ) : (
                    <p className="text-sm text-[#84908d] dark:text-[#8c95a6]">Not available</p>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Overdue Status & Notification Trigger */}
          <section
            className={`rounded-xl border p-4 ${
              overdueInfo.overdueCharges.length > 0
                ? 'border-[#e8c9c2] bg-[#fbefec] dark:border-[#5b312d] dark:bg-[#281918]'
                : 'border-[#d5e0d0] bg-[#f1f5ee] dark:border-[#2e3f33] dark:bg-[#19231d]'
            }`}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-2.5">
                {overdueInfo.overdueCharges.length > 0 ? (
                  <AlertTriangle size={18} className="mt-0.5 shrink-0 text-[#9b4e43] dark:text-[#e58e80]" />
                ) : (
                  <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[#526b4b] dark:text-[#9bb592]" />
                )}
                <div>
                  <h3
                    className={`text-sm font-semibold ${
                      overdueInfo.overdueCharges.length > 0
                        ? 'text-[#9b4e43] dark:text-[#f0a89c]'
                        : 'text-[#526b4b] dark:text-[#b6d1ad]'
                    }`}
                  >
                    {overdueInfo.overdueCharges.length > 0
                      ? `${overdueInfo.overdueCharges.length} Overdue Charge${overdueInfo.overdueCharges.length > 1 ? 's' : ''} · ₹${overdueInfo.totalOverdue.toLocaleString()} Due`
                      : 'No Overdue Rent Charges'}
                  </h3>
                  <p className="mt-1 text-xs text-[#52666b] dark:text-[#c7cfd9]">
                    {overdueInfo.overdueCharges.length > 0 && overdueInfo.earliestDue
                      ? `Earliest unpaid due date: ${format(overdueInfo.earliestDue, 'MMM d, yyyy')} (${overdueInfo.maxDaysOverdue} day${overdueInfo.maxDaysOverdue === 1 ? '' : 's'} overdue).`
                      : `Outstanding balance: ₹${Number(summary?.outstandingBalance ?? 0).toLocaleString()}.`}
                  </p>
                  <p className="mt-1 text-xs text-[#667373] dark:text-[#9ea7b8]">
                    Auto-reminders: {config ? (config.active ? 'Active' : 'Paused') : 'Active (Default)'} ·{' '}
                    {config?.daysBeforeDue ?? 2} day(s) before due date (day {lease.rentDueDay ?? 1})
                    {config?.customMessage ? ` · Custom note: "${config.customMessage}"` : ''}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                {Number(summary?.outstandingBalance ?? 0) > 0 && (
                  <button
                    type="button"
                    disabled={sending}
                    onClick={handleSendOverdueNotice}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#172F3B] px-3 text-xs font-semibold text-white transition hover:bg-[#284653] disabled:opacity-60 dark:bg-[#2c4a58] dark:hover:bg-[#385d6e]"
                  >
                    <Send size={13} />
                    {sending ? 'Sending…' : overdueInfo.overdueCharges.length > 0 ? 'Send Overdue Notice' : 'Send Reminder'}
                  </button>
                )}
                {lease.tenantEmail && (
                  <a
                    href={`mailto:${lease.tenantEmail}?subject=${mailtoSubject}&body=${mailtoBody}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#d9ded9] bg-white px-3 text-xs font-semibold text-[#172F3B] transition hover:bg-[#F6F4EE] dark:border-[#353b48] dark:bg-[#20242d] dark:text-[#f4f4f6] dark:hover:bg-[#282d38]"
                  >
                    <Mail size={13} /> Email Tenant
                  </a>
                )}
              </div>
            </div>

            {actionMessage && (
              <p role="status" className="mt-3 text-xs font-medium text-[#526b4b] dark:text-[#b6d1ad]">
                {actionMessage}
              </p>
            )}
            {actionError && (
              <p role="alert" className="mt-3 text-xs font-medium text-[#9b4e43] dark:text-[#f0a89c]">
                {actionError}
              </p>
            )}
          </section>

          {/* Notification History */}
          <section>
            <div className="mb-2.5 flex items-center gap-2">
              <Bell size={15} className="text-[#71836a] dark:text-[#9bb592]" />
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#758181] dark:text-[#9ea7b8]">
                Rent &amp; Overdue Notifications Sent ({notifications.length})
              </h3>
            </div>

            {loading ? (
              <p className="text-xs text-[#738080] dark:text-[#9ea7b8]">Loading notification history…</p>
            ) : notifications.length === 0 ? (
              <div className="rounded-xl border border-[#e7e5dc] bg-white p-4 text-xs text-[#738080] dark:border-[#2c313d] dark:bg-[#1a1e26] dark:text-[#9ea7b8]">
                No rent or overdue notifications have been dispatched for this lease yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-xl border border-[#e7e5dc] bg-white p-3.5 text-xs dark:border-[#2c313d] dark:bg-[#1a1e26]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#172F3B] dark:text-[#f4f4f6]">{n.title}</span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                            n.notificationType === 'RENT_OVERDUE_REMINDER'
                              ? 'bg-[#fbefec] text-[#9b4e43] dark:bg-[#3a201e] dark:text-[#f0a89c]'
                              : 'bg-[#edf2e9] text-[#526b4b] dark:bg-[#223127] dark:text-[#b6d1ad]'
                          }`}
                        >
                          {formatNotificationType(n.notificationType)}
                        </span>
                      </div>
                      <span className="text-[11px] text-[#738080] dark:text-[#9ea7b8]">
                        {format(new Date(n.createdAt), 'MMM d, yyyy · h:mm a')}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[#52666b] dark:text-[#c7cfd9]">{n.message}</p>
                    <p className="mt-1.5 text-[11px] text-[#84908d] dark:text-[#8c95a6]">
                      Tenant status:{' '}
                      {n.isRead
                        ? `Read${n.readAt ? ` on ${format(new Date(n.readAt), 'MMM d, yyyy')}` : ''}`
                        : 'Unread'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
