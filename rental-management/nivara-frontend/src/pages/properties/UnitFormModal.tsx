import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { unitService } from '../../services/propertyService';
import type { UnitResponse } from '../../types/api';
import { DoorOpen, CheckCircle, Wrench, Home, Check } from 'lucide-react';
import SaveToggle, { type ButtonStatus } from '../../components/ui/SaveToggle';
import AppDropdown from '../../components/ui/AppDropdown';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/Dialog';

const schema = z.object({
  unitNumber: z.string().min(1, 'Unit number is required'),
  unitType: z.string().min(1, 'Unit type is required'),
  monthlyRent: z.coerce.number().min(1, 'Rent must be > 0'),
  status: z.string().min(1, 'Status is required'),
});
type FormData = z.infer<typeof schema>;

interface Props {
  propertyId: number;
  existing: UnitResponse | null;
  onClose: () => void;
  onSaved: () => void;
}

const UNIT_TYPES = ['1BHK', '2BHK', '3BHK', 'STUDIO', 'PENTHOUSE', 'COMMERCIAL'];

export default function UnitFormModal({ propertyId, existing, onClose, onSaved }: Props) {
  const [serverError, setServerError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState('');
  const [hasSavedUpdate, setHasSavedUpdate] = useState(false);
  const [status, setStatus] = useState<ButtonStatus>('idle');

  const initialStatus = existing?.status
    ? (existing.status.toUpperCase() === 'VACANT' ? 'AVAILABLE' : existing.status.toUpperCase())
    : 'AVAILABLE';

  const {
    setValue,
    watch,
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: existing
      ? { unitNumber: existing.unitNumber, unitType: existing.unitType, monthlyRent: existing.monthlyRent, status: initialStatus }
      : { status: 'AVAILABLE' },
  });

  const selectedUnitType = watch('unitType');
  const selectedStatus = watch('status');
  const effectiveStatus = isDirty && status === 'saved' ? 'idle' : status;

  function handleDismiss() {
    if (hasSavedUpdate) {
      onSaved();
    } else {
      onClose();
    }
  }

  async function onSubmit(data: FormData) {
    setServerError('');
    setSaveSuccess('');
    setStatus('loading');
    try {
      const payload = {
        ...data,
        status: data.status.toUpperCase() === 'VACANT' ? 'AVAILABLE' : data.status.toUpperCase(),
      };
      if (existing) {
        await unitService.update(propertyId, existing.id, payload);
        reset(data);
        setHasSavedUpdate(true);
        setSaveSuccess('Your unit details have been saved.');
        setStatus('success');
      } else {
        await unitService.create(propertyId, payload);
        setStatus('success');
        setTimeout(() => {
          setStatus('saved');
          setTimeout(() => {
            onSaved();
          }, 600);
        }, 800);
      }
    } catch (err: unknown) {
      setStatus('idle');
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Save failed.';
      setServerError(msg);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) handleDismiss(); }}>
      <DialogContent className="max-w-md p-5 sm:p-6">
        <DialogHeader className="mb-5 pr-8">
          <DialogTitle>
            {existing ? 'Edit unit' : 'Add unit'}
          </DialogTitle>
        </DialogHeader>
        <DialogClose onClick={handleDismiss} />

        {serverError && (
          <div className="mb-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="label">Unit number</label>
            <input type="text" placeholder="e.g. A-101" className="input-field" {...register('unitNumber')} />
            {errors.unitNumber && <p className="mt-1.5 text-xs text-red-600">{errors.unitNumber.message}</p>}
          </div>
          <div>
            <AppDropdown<string>
              label="Unit type"
              placeholder="Select type…"
              value={selectedUnitType || null}
              options={UNIT_TYPES.map((t) => ({
                value: t,
                label: t,
                icon: DoorOpen,
              }))}
              onChange={(val) => {
                setValue('unitType', val, { shouldValidate: true, shouldDirty: true });
                setStatus('idle');
              }}
              error={errors.unitType?.message}
            />
          </div>
          <div>
            <label className="label">Monthly rent (₹)</label>
            <input type="number" min="0" placeholder="25000" className="input-field" {...register('monthlyRent')} />
            {errors.monthlyRent && <p className="mt-1.5 text-xs text-red-600">{errors.monthlyRent.message}</p>}
          </div>
          <div>
            <AppDropdown<string>
              label="Status"
              value={selectedStatus || 'AVAILABLE'}
              options={[
                { value: 'AVAILABLE', label: 'Available', icon: CheckCircle, description: 'Ready for lease' },
                { value: 'OCCUPIED', label: 'Occupied', icon: Home, description: 'Currently rented out' },
                { value: 'MAINTENANCE', label: 'Maintenance', icon: Wrench, description: 'Under repair or inspection' },
              ]}
              onChange={(val) => {
                setValue('status', val, { shouldValidate: true, shouldDirty: true });
                setStatus('idle');
              }}
            />
          </div>
          {saveSuccess && (
            <p role="status" className="flex items-center gap-2 border border-[#d5e0d0] bg-[#f1f5ee] px-3 py-2.5 text-sm text-[#526b4b]">
              <Check size={15} />
              {saveSuccess}
            </p>
          )}
          <div className="flex items-center gap-3 border-t border-[#eeece6] pt-4">
            <SaveToggle
              type="submit"
              size="sm"
              status={effectiveStatus}
              onStatusChange={setStatus}
              disabled={existing ? (!isDirty || effectiveStatus === 'loading') : effectiveStatus === 'loading'}
              idleText={existing ? 'Save changes' : 'Save'}
              savedText="Saved"
            />
            <button
              type="button"
              onClick={handleDismiss}
              disabled={status === 'loading'}
              className="min-h-10 px-3 text-sm font-medium text-[#657579] hover:text-[#172F3B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#708268]"
            >
              {existing ? 'Discard' : 'Cancel'}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
