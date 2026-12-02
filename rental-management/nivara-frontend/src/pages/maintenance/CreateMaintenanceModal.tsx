import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { maintenanceService } from '../../services/maintenanceService';
import { leaseService } from '../../services/leaseService';
import { applicationService } from '../../services/applicationService';
import { DoorOpen, AlertTriangle, AlertCircle, Clock } from 'lucide-react';
import AppDropdown from '../../components/ui/AppDropdown';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/Dialog';

const schema = z.object({
  unitId: z.coerce.number().min(1, 'Select a unit'),
  description: z.string().min(10, 'Description must be at least 10 characters'),
  priority: z.enum(['HIGH', 'MEDIUM', 'LOW'] as const),
});
type FormData = z.infer<typeof schema>;

interface Props {
  onClose: () => void;
  onCreated: () => void;
}

interface PermittedUnit {
  unitId: number;
  unitNumber: string;
  propertyName: string;
}

export default function CreateMaintenanceModal({ onClose, onCreated }: Props) {
  const [serverError, setServerError] = useState('');
  const [units, setUnits] = useState<PermittedUnit[]>([]);
  const [unitLoadError, setUnitLoadError] = useState(false);
  const [unitLoading, setUnitLoading] = useState(true);

  async function loadPermittedUnits() {
    setUnitLoading(true);
    setUnitLoadError(false);
    try {
      const [leasesResult, appsResult] = await Promise.allSettled([
        leaseService.list(),
        applicationService.myApplications(),
      ]);

      const unitMap = new Map<number, PermittedUnit>();

      if (leasesResult.status === 'fulfilled') {
        for (const l of leasesResult.value) {
          if (l.status.toUpperCase() === 'ACTIVE') {
            unitMap.set(l.unitId, {
              unitId: l.unitId,
              unitNumber: l.unitNumber,
              propertyName: l.propertyName,
            });
          }
        }
      }

      if (appsResult.status === 'fulfilled') {
        for (const a of appsResult.value) {
          if (a.status.toUpperCase() === 'APPROVED' && !unitMap.has(a.unitId)) {
            unitMap.set(a.unitId, {
              unitId: a.unitId,
              unitNumber: a.unitNumber,
              propertyName: a.propertyName,
            });
          }
        }
      }

      setUnits(Array.from(unitMap.values()));
    } catch {
      setUnitLoadError(true);
    } finally {
      setUnitLoading(false);
    }
  }

  useEffect(() => { void loadPermittedUnits(); }, []);

  const {
    setValue,
    watch,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { priority: 'MEDIUM' },
  });

  const selectedUnitId = watch('unitId');
  const selectedPriority = watch('priority');

  async function onSubmit(data: FormData) {
    setServerError('');
    try {
      await maintenanceService.create(data.unitId, data.description, data.priority);
      onCreated();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Failed to submit request.';
      setServerError(msg);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-md p-5 sm:p-6">
        <DialogHeader className="mb-5 pr-8">
          <DialogTitle>Submit maintenance request</DialogTitle>
        </DialogHeader>
        <DialogClose />
        {serverError && (
          <div className="mb-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
            {serverError}
          </div>
        )}
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="label">Unit</label>
            {unitLoadError && (
              <div role="alert" className="mb-2 flex items-center justify-between gap-2 text-xs text-[#9b4e43]">
                <span>Your unit details could not be loaded.</span>
                <button type="button" onClick={() => void loadPermittedUnits()} className="font-semibold underline underline-offset-2">Retry</button>
              </div>
            )}
            {unitLoading && <p role="status" className="mb-2 text-xs text-[#738080]">Loading your units…</p>}
            {!unitLoading && !unitLoadError && units.length === 0 && (
              <p className="mb-2 text-xs text-[#738080]">No active lease or approved tenancy units found for your account.</p>
            )}
            <AppDropdown<number>
              disabled={unitLoading || unitLoadError || units.length === 0}
              placeholder={unitLoading ? 'Loading units…' : 'Select your unit…'}
              value={selectedUnitId ? Number(selectedUnitId) : null}
              options={units.map((u) => ({
                value: u.unitId,
                label: `Unit ${u.unitNumber}`,
                description: u.propertyName,
                icon: DoorOpen,
              }))}
              onChange={(val) => setValue('unitId', val, { shouldValidate: true })}
              error={errors.unitId?.message}
            />
          </div>
          <div>
            <AppDropdown<'HIGH' | 'MEDIUM' | 'LOW'>
              label="Priority"
              value={selectedPriority || 'MEDIUM'}
              options={[
                { value: 'HIGH', label: 'High — Urgent', icon: AlertTriangle, description: 'Requires immediate attention' },
                { value: 'MEDIUM', label: 'Medium', icon: Clock, description: 'Standard service request' },
                { value: 'LOW', label: 'Low', icon: AlertCircle, description: 'Minor non-urgent fix' },
              ]}
              onChange={(val) => setValue('priority', val, { shouldValidate: true })}
            />
          </div>
          <div>
            <label className="label">Description</label>
            <textarea
              rows={4}
              placeholder="Describe the issue in detail…"
              className="input-field resize-none"
              {...register('description')}
            />
            {errors.description && <p className="mt-1.5 text-xs text-red-600">{errors.description.message}</p>}
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
            <button
              type="submit"
              disabled={isSubmitting || unitLoading || units.length === 0}
              className="h-10 bg-[#172F3B] px-4 text-sm font-semibold text-white transition hover:bg-[#284653] disabled:opacity-60"
            >
              {isSubmitting ? 'Submitting…' : 'Submit request'}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
