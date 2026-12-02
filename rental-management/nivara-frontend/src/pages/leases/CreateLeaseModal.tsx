import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { leaseService } from '../../services/leaseService';
import type { ApplicationResponse } from '../../types/api';
import { FileText } from 'lucide-react';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/Dialog';

const schema = z.object({
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().min(1, 'End date is required'),
  rentDueDay: z.coerce.number().min(1, 'Must be 1–31').max(31, 'Must be 1–31').optional(),
}).refine((d) => new Date(d.endDate) > new Date(d.startDate), {
  message: 'End date must be after start date',
  path: ['endDate'],
});
type FormData = z.infer<typeof schema>;

interface Props {
  application: ApplicationResponse;
  onClose: () => void;
  onCreated: () => void;
}

export default function CreateLeaseModal({ application, onClose, onCreated }: Props) {
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  async function onSubmit(data: FormData) {
    setServerError('');
    try {
      await leaseService.create(application.id, data.startDate, data.endDate, data.rentDueDay);
      onCreated();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Failed to create lease.';
      setServerError(msg);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-md p-5 sm:p-6">
        <DialogHeader className="mb-5 pr-8">
          <DialogTitle className="flex items-center gap-2">
            <FileText size={20} className="text-[#71836a]" /> Create lease
          </DialogTitle>
        </DialogHeader>
        <DialogClose />

        <div className="mb-4 rounded-xl bg-ivory-100 p-4 text-sm">
          <p className="text-warm-700">Tenant: <span className="font-semibold text-warm-900">{application.tenantName}</span></p>
          <p className="mt-1 text-warm-700">Unit: <span className="font-semibold text-warm-900">{application.unitNumber}</span></p>
        </div>

        {serverError && (
          <div className="mb-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="label">Start date</label>
            <input type="date" className="input-field" {...register('startDate')} />
            {errors.startDate && <p className="mt-1.5 text-xs text-red-600">{errors.startDate.message}</p>}
          </div>
          <div>
            <label className="label">End date</label>
            <input type="date" className="input-field" {...register('endDate')} />
            {errors.endDate && <p className="mt-1.5 text-xs text-red-600">{errors.endDate.message}</p>}
          </div>
          <div>
            <label className="label">Monthly rent due day (1–31, optional)</label>
            <input
              type="number"
              min={1}
              max={31}
              placeholder="Defaults to start date's day"
              className="input-field"
              {...register('rentDueDay')}
            />
            {errors.rentDueDay && <p className="mt-1.5 text-xs text-red-600">{errors.rentDueDay.message}</p>}
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={isSubmitting} className="h-10 bg-[#172F3B] px-4 text-sm font-semibold text-white transition hover:bg-[#284653] disabled:opacity-60">
              {isSubmitting ? 'Creating…' : 'Create lease'}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
