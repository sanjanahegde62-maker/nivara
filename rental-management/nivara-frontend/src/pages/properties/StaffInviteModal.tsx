import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail, Copy, Check, Trash2 } from 'lucide-react';
import { authService } from '../../services/authService';
import type { InvitationResponse, PropertyResponse } from '../../types/api';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/Dialog';

const schema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(254),
  role: z.enum(['MANAGER', 'MAINTENANCE_STAFF']),
  propertyId: z.coerce.number().optional(),
}).refine((data) => data.role !== 'MANAGER' || (data.propertyId && data.propertyId > 0), {
  message: 'Select a property for the Property Manager',
  path: ['propertyId'],
});
type FormData = z.infer<typeof schema>;

interface Props {
  properties: PropertyResponse[];
  onClose: () => void;
  preselectedPropertyId?: number;
  preselectedRole?: 'MANAGER' | 'MAINTENANCE_STAFF';
}

export default function StaffInviteModal({
  properties,
  onClose,
  preselectedPropertyId,
  preselectedRole = 'MANAGER',
}: Props) {
  const [invitations, setInvitations] = useState<InvitationResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [serverError, setServerError] = useState('');
  const [issuedInvite, setIssuedInvite] = useState<{
    inviteCode: string;
    passcode: string;
    link: string;
    email: string;
    propertyName?: string | null;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<'code' | 'passcode' | 'link' | null>(null);
  const [revokingId, setRevokingId] = useState<number | null>(null);

  const { register, handleSubmit, watch, reset, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      role: preselectedRole,
      propertyId: preselectedPropertyId || (properties[0]?.id || undefined),
    },
  });

  const selectedRole = watch('role');

  async function loadInvitations() {
    try {
      const data = await authService.getMyStaffInvitations();
      setInvitations(data);
    } catch {
      // Ignored
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadInvitations();
  }, []);

  async function onSubmit(data: FormData) {
    setServerError('');
    setIssuedInvite(null);
    try {
      const res = await authService.createStaffInvitation({
        email: data.email,
        role: data.role,
        propertyId: data.propertyId,
      });

      const link = res.token ? `${window.location.origin}/accept-invite?token=${res.token}` : '';
      setIssuedInvite({
        inviteCode: res.inviteCode ?? '',
        passcode: res.passcode ?? '',
        link,
        email: res.email,
        propertyName: res.propertyName,
      });
      reset({ role: data.role, propertyId: data.propertyId, email: '' });
      loadInvitations();
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Failed to issue invitation. Check details and try again.';
      setServerError(message);
    }
  }

  async function handleRevoke(id: number) {
    setServerError('');
    setRevokingId(id);
    try {
      await authService.revokeStaffInvitation(id);
      const removed = invitations.find((item) => item.id === id);
      setInvitations((prev) => prev.filter((item) => item.id !== id));
      if (removed && issuedInvite && removed.email === issuedInvite.email) {
        setIssuedInvite(null);
      }
      await loadInvitations();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Failed to delete invitation.';
      setServerError(msg);
    } finally {
      setRevokingId(null);
    }
  }

  function copyToClipboard(text: string, field: 'code' | 'passcode' | 'link') {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2500);
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="flex max-w-xl flex-col overflow-hidden p-0">
        <DialogHeader className="flex-row items-center gap-2 space-y-0 border-b border-[#e8e6df] px-6 py-4 pr-12 dark:border-[#2c313d]">
          <Mail size={18} className="text-[#172F3B] dark:text-[#f4f4f6]" />
          <DialogTitle className="text-base font-semibold">Invite Team Member</DialogTitle>
        </DialogHeader>
        <DialogClose />

        <div data-lenis-prevent className="overflow-y-auto px-6 py-4 space-y-5">
          {serverError && <p className="rounded border border-[#e8c7be] bg-[#fff7f4] px-3.5 py-2.5 text-xs text-[#8c3f32]">{serverError}</p>}

          {issuedInvite && (
            <div className="rounded border border-[#cbe0c6] bg-[#f2f8f0] p-4 text-xs space-y-3">
              <div className="flex items-center justify-between font-semibold text-[#2f4b26]">
                <span>Unique Invite Code Generated!</span>
                <span className="text-[11px] font-normal text-[#5a7353]">Valid for 72 hours</span>
              </div>
              <p className="text-[#465b41]">
                Share this <strong>Unique Invite Code</strong> with{' '}
                <span className="font-semibold">{issuedInvite.email}</span>
                {issuedInvite.propertyName ? ` for ${issuedInvite.propertyName}` : ''}. When they sign up on the Manager / Staff tab, they will see their assigned code and set their own protection passcode.
              </p>

              <div>
                <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#5a7353]">
                  Unique Invite Code
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    readOnly
                    value={issuedInvite.inviteCode || 'Restart backend to generate code'}
                    className="flex-1 rounded border border-[#b2cfab] bg-white px-2.5 py-1.5 font-mono text-xs font-bold tracking-wider text-[#172F3B] select-all"
                  />
                  <button
                    type="button"
                    onClick={() => copyToClipboard(issuedInvite.inviteCode, 'code')}
                    className="flex items-center gap-1 rounded bg-[#708268] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#5b6c54]"
                  >
                    {copiedField === 'code' ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copiedField === 'code' ? 'Copied' : 'Copy Code'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-3 rounded border border-[#eeece6] bg-[#faf9f5] p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#738280]">New Invitation</h3>
            
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#344e56]">Role</label>
                <select {...register('role')} className="w-full border border-[#d9ded9] bg-white px-3 py-2 text-xs text-[#172F3B]">
                  <option value="MANAGER">Property Manager</option>
                  <option value="MAINTENANCE_STAFF">Maintenance Staff</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#344e56]">
                  {selectedRole === 'MANAGER' ? 'Assigned Property *' : 'Property (Optional)'}
                </label>
                <select {...register('propertyId')} className="w-full border border-[#d9ded9] bg-white px-3 py-2 text-xs text-[#172F3B]">
                  {selectedRole === 'MAINTENANCE_STAFF' && <option value="">All properties in portfolio</option>}
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                {errors.propertyId && <p className="mt-1 text-xs text-red-700">{errors.propertyId.message}</p>}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#344e56]">Recipient Email Address</label>
              <input
                type="email"
                placeholder="manager@example.com"
                className="w-full border border-[#d9ded9] bg-white px-3 py-2 text-xs text-[#172F3B]"
                {...register('email')}
              />
              {errors.email && <p className="mt-1 text-xs text-red-700">{errors.email.message}</p>}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-2 inline-flex h-9 w-full items-center justify-center bg-[#172F3B] px-4 text-xs font-semibold text-white hover:bg-[#284653] disabled:opacity-50"
            >
              {isSubmitting ? 'Generating Invitation…' : 'Issue Secure Invitation'}
            </button>
          </form>

          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#738280]">Recent Invitations</h3>
            {loading ? (
              <p className="py-4 text-center text-xs text-[#87918e]">Loading invitations…</p>
            ) : invitations.length === 0 ? (
              <p className="py-3 text-center text-xs text-[#87918e]">No staff invitations issued yet.</p>
            ) : (
              <div className="divide-y divide-[#eeece6] rounded border border-[#eeece6]">
                {invitations.map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between p-3 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#172F3B]">{inv.email}</span>
                        <span className="rounded bg-[#eeece6] px-1.5 py-0.5 text-[10px] font-semibold text-[#536b4c]">
                          {inv.role.replace('_', ' ')}
                        </span>
                        <span className={`text-[10px] font-medium ${
                          inv.status === 'ACCEPTED' ? 'text-green-700' :
                          inv.status === 'EXPIRED' ? 'text-gray-500' : 'text-amber-700'
                        }`}>
                          • {inv.status}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#738280]">
                        {inv.propertyName ? `Assigned to: ${inv.propertyName}` : 'Portfolio-wide'}
                        {inv.inviteCode ? ` · Code: ${inv.inviteCode}` : ''}
                      </p>
                    </div>

                    {inv.status !== 'ACCEPTED' && (
                      <button
                        type="button"
                        onClick={() => void handleRevoke(inv.id)}
                        disabled={revokingId === inv.id}
                        className="rounded p-1.5 text-[#87918e] transition hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                        title="Delete invitation"
                        aria-label={`Delete invitation for ${inv.email}`}
                      >
                        <Trash2 size={14} className={revokingId === inv.id ? 'animate-pulse text-red-600' : ''} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-[#e8e6df] px-6 py-3 text-right">
          <button type="button" onClick={onClose} className="rounded border border-[#d9ded9] bg-white px-4 py-1.5 text-xs font-semibold text-[#172F3B] hover:bg-[#f6f4ee]">
            Close
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
