import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { maintenanceService } from '../../services/maintenanceService';
import { propertyService, userDirectoryService } from '../../services/propertyService';
import { useAuth } from '../../context/AuthContext';
import type { MaintenanceResponse, PropertyResponse, UserSummaryResponse } from '../../types/api';
import { UserCheck, AlertTriangle, User, UserPlus, RefreshCw } from 'lucide-react';
import AppDropdown from '../../components/ui/AppDropdown';
import StaffInviteModal from '../properties/StaffInviteModal';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/Dialog';

const schema = z.object({
  staffId: z.coerce.number().min(1, 'Please select a maintenance staff member'),
});
type FormData = z.infer<typeof schema>;

interface Props {
  request: MaintenanceResponse;
  onClose: () => void;
  onAssigned: (updated: MaintenanceResponse) => void;
}

export default function AssignStaffModal({ request, onClose, onAssigned }: Props) {
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';

  const [staffList, setStaffList] = useState<UserSummaryResponse[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(true);
  const [serverError, setServerError] = useState('');
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [properties, setProperties] = useState<PropertyResponse[]>([]);
  const [loadingProperties, setLoadingProperties] = useState(false);

  const loadStaff = useCallback(() => {
    setLoadingStaff(true);
    userDirectoryService
      .listStaff()
      .then(setStaffList)
      .catch(() => setServerError('Could not load maintenance staff directory.'))
      .finally(() => setLoadingStaff(false));
  }, []);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  async function handleOpenInvite() {
    if (properties.length === 0) {
      setLoadingProperties(true);
      try {
        const list = await propertyService.list();
        setProperties(list);
      } catch {
        setServerError('Could not load properties for invitation.');
        setLoadingProperties(false);
        return;
      } finally {
        setLoadingProperties(false);
      }
    }
    setShowInviteModal(true);
  }

  const {
    setValue,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      staffId: request.assignedStaffId || ('' as unknown as number),
    },
  });

  const selectedStaffId = watch('staffId');

  async function onSubmit(data: FormData) {
    setServerError('');
    try {
      const updated = await maintenanceService.assign(request.id, data.staffId);
      onAssigned(updated);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Failed to assign maintenance staff. Please try again.';
      setServerError(msg);
    }
  }

  return (
    <>
      <Dialog open onOpenChange={(open) => { if (!open && !showInviteModal) onClose(); }}>
        <DialogContent className="max-w-md p-5 sm:p-6">
          <DialogHeader className="mb-5 pr-8">
            <DialogTitle className="flex items-center gap-2">
              <UserCheck size={20} className="text-[#71836a]" /> Assign Maintenance Staff
            </DialogTitle>
          </DialogHeader>
          <DialogClose />

          {serverError && (
            <div className="mb-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
              {serverError}
            </div>
          )}

          <div className="mb-5 rounded-lg border border-[#e7e5dc] bg-[#faf9f5] p-3.5 text-xs dark:border-[#2c313d] dark:bg-[#1a1e26]">
            <p className="font-semibold text-[#172F3B] dark:text-[#f4f4f6]">{request.description}</p>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[#74817f] dark:text-[#9ea7b8]">
              <span>
                {request.propertyName ? `${request.propertyName} · ` : ''}Unit {request.unitNumber || `#${request.unitId}`}
              </span>
              <span className="font-semibold uppercase text-[#344e56] dark:text-[#c7cfd9]">{request.priority} Priority</span>
              <span>Status: {request.status}</span>
            </div>
            {request.assignedStaffName && (
              <p className="mt-2 text-[#526b4d] dark:text-[#9bb592]">
                Currently assigned to: <span className="font-semibold">{request.assignedStaffName}</span>
              </p>
            )}
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[#344e56] dark:text-[#c7cfd9]">
                  Select Staff Member
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={loadStaff}
                    disabled={loadingStaff}
                    title="Refresh staff list"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#52666b] hover:text-[#172F3B] disabled:opacity-50 dark:text-[#9ea7b8] dark:hover:text-[#f4f4f6]"
                  >
                    <RefreshCw size={12} className={loadingStaff ? 'animate-spin' : ''} /> Refresh
                  </button>
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => void handleOpenInvite()}
                      disabled={loadingProperties}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#526b4d] underline underline-offset-2 hover:text-[#172F3B] disabled:opacity-50 dark:text-[#9bb592]"
                    >
                      <UserPlus size={12} /> {loadingProperties ? 'Loading...' : 'Invite Staff'}
                    </button>
                  )}
                </div>
              </div>

              {loadingStaff && <p className="mb-2 text-xs text-[#738080]">Loading staff directory...</p>}
              {!loadingStaff && staffList.length === 0 && (
                <div className="mb-3 space-y-2.5 border border-[#e8dfc9] bg-[#fbf8f0] p-3 text-xs text-[#866e43] dark:border-[#4b3e24] dark:bg-[#2a2315] dark:text-[#e6c36a]">
                  <div className="flex items-start gap-2">
                    <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                    <span>
                      {isOwner
                        ? 'No active maintenance staff accounts found yet. Issue an invite code below and share it with your staff member so they can activate their account on the Manager / Staff signup tab.'
                        : 'No active maintenance staff accounts found. Ask the property owner to invite a maintenance staff member.'}
                    </span>
                  </div>
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => void handleOpenInvite()}
                      disabled={loadingProperties}
                      className="inline-flex h-8 items-center gap-1.5 bg-[#172F3B] px-3 text-xs font-semibold text-white transition hover:bg-[#284653] disabled:opacity-60"
                    >
                      <UserPlus size={13} /> {loadingProperties ? 'Opening...' : 'Invite Maintenance Staff'}
                    </button>
                  )}
                </div>
              )}

              <AppDropdown<number>
                label="Select Staff Member"
                disabled={loadingStaff || staffList.length === 0}
                placeholder={loadingStaff ? 'Loading staff directory...' : 'Choose staff member...'}
                value={selectedStaffId ? Number(selectedStaffId) : null}
                options={staffList.map((staff) => ({
                  value: staff.id,
                  label: staff.name,
                  description: staff.email,
                  icon: User,
                }))}
                onChange={(val) => setValue('staffId', val, { shouldValidate: true })}
                error={errors.staffId?.message}
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={onClose} className="btn-secondary">
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || loadingStaff || staffList.length === 0}
                className="h-10 bg-[#172F3B] px-4 text-sm font-semibold text-white transition hover:bg-[#284653] disabled:opacity-60"
              >
                {isSubmitting ? 'Assigning...' : 'Confirm Assignment'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {showInviteModal && (
        <StaffInviteModal
          properties={properties}
          preselectedPropertyId={request.propertyId}
          preselectedRole="MAINTENANCE_STAFF"
          onClose={() => {
            setShowInviteModal(false);
            loadStaff();
          }}
        />
      )}
    </>
  );
}
