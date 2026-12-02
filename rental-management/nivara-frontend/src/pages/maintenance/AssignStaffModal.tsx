import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { maintenanceService } from '../../services/maintenanceService';
import { userDirectoryService } from '../../services/propertyService';
import type { MaintenanceResponse, UserSummaryResponse } from '../../types/api';
import { UserCheck, AlertTriangle, User } from 'lucide-react';
import AppDropdown from '../../components/ui/AppDropdown';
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
  const [staffList, setStaffList] = useState<UserSummaryResponse[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(true);
  const [serverError, setServerError] = useState('');

  useEffect(() => {
    userDirectoryService
      .listStaff()
      .then(setStaffList)
      .catch(() => setServerError('Could not load maintenance staff directory.'))
      .finally(() => setLoadingStaff(false));
  }, []);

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
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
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

        <div className="mb-5 rounded-lg border border-[#e7e5dc] bg-[#faf9f5] p-3.5 text-xs">
          <p className="font-semibold text-[#172F3B]">{request.description}</p>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[#74817f]">
            <span>
              {request.propertyName ? `${request.propertyName} · ` : ''}Unit {request.unitNumber || `#${request.unitId}`}
            </span>
            <span className="font-semibold uppercase text-[#344e56]">{request.priority} Priority</span>
            <span>Status: {request.status}</span>
          </div>
          {request.assignedStaffName && (
            <p className="mt-2 text-[#526b4d]">
              Currently assigned to: <span className="font-semibold">{request.assignedStaffName}</span>
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#344e56]">
              Select Staff Member
            </label>
            {loadingStaff && <p className="mb-2 text-xs text-[#738080]">Loading staff directory…</p>}
            {!loadingStaff && staffList.length === 0 && (
              <div className="mb-3 flex items-start gap-2 border border-[#e8dfc9] bg-[#fbf8f0] p-3 text-xs text-[#866e43]">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                <span>
                  No active maintenance staff accounts found in the directory. You can register a staff member via the registration page.
                </span>
              </div>
            )}
            <AppDropdown<number>
              label="Select Staff Member"
              disabled={loadingStaff || staffList.length === 0}
              placeholder={loadingStaff ? 'Loading staff directory…' : 'Choose staff member…'}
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
              {isSubmitting ? 'Assigning…' : 'Confirm Assignment'}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
