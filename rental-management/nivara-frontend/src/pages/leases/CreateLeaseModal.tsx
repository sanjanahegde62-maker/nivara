import { useState } from 'react';
import { Link } from 'react-router-dom';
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
  rentDueDay: z.coerce.number().min(1, 'Must be 1-31').max(31, 'Must be 1-31').optional(),
}).refine((d) => new Date(d.endDate) > new Date(d.startDate), {
  message: 'End date must be after start date',
  path: ['endDate'],
});
type FormData = z.infer<typeof schema>;

interface Props {
  application?: ApplicationResponse;
  applications?: ApplicationResponse[];
  onClose: () => void;
  onCreated: () => void;
}

export default function CreateLeaseModal({ application, applications, onClose, onCreated }: Props) {
  const [serverError, setServerError] = useState('');
  const selectableApps = applications ?? (application ? [application] : []);
  const [selectedAppId, setSelectedAppId] = useState<number>(
    application?.id ?? selectableApps[0]?.id ?? 0
  );

  const activeApp =
    application ?? selectableApps.find((a) => a.id === selectedAppId) ?? selectableApps[0];

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  async function onSubmit(data: FormData) {
    if (!activeApp) {
      setServerError('Please select an approved application first.');
      return;
    }
    setServerError('');
    try {
      await leaseService.create(activeApp.id, data.startDate, data.endDate, data.rentDueDay);
      onCreated();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Failed to create lease.';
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

        {!activeApp ? (
          <div className="space-y-4 text-sm text-[#52666b]">
            <p>
              No approved rental applications without an active lease were found. Approve a pending tenant application first, then create its lease.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={onClose} className="btn-secondary">
                Close
              </button>
              <Link
                to="/applications"
                onClick={onClose}
                className="inline-flex h-10 items-center bg-[#172F3B] px-4 text-sm font-semibold text-white transition hover:bg-[#284653]"
              >
                Go to Applications
              </Link>
            </div>
          </div>
        ) : (
          <>
            {!application && selectableApps.length > 0 && (
              <div className="mb-4">
                <label htmlFor="lease-application" className="label">
                  Approved application
                </label>
                <select
                  id="lease-application"
                  value={activeApp.id}
                  onChange={(e) => setSelectedAppId(Number(e.target.value))}
                  className="input-field"
                >
                  {selectableApps.map((app) => (
                    <option key={app.id} value={app.id}>
                      {app.tenantName} - {app.propertyName} (Unit {app.unitNumber})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="mb-4 rounded-xl bg-ivory-100 p-4 text-sm dark:bg-[#1a1e26]">
              <p className="text-warm-700 dark:text-[#9ea7b8]">
                Tenant: <span className="font-semibold text-warm-900 dark:text-[#f4f4f6]">{activeApp.tenantName}</span>
              </p>
              <p className="mt-1 text-warm-700 dark:text-[#9ea7b8]">
                Property: <span className="font-semibold text-warm-900 dark:text-[#f4f4f6]">{activeApp.propertyName}</span>
                {' '}&middot; Unit <span className="font-semibold text-warm-900 dark:text-[#f4f4f6]">{activeApp.unitNumber}</span>
              </p>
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
                <label className="label">Monthly rent due day (1-31, optional)</label>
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
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-10 bg-[#172F3B] px-4 text-sm font-semibold text-white transition hover:bg-[#284653] disabled:opacity-60"
                >
                  {isSubmitting ? 'Creating...' : 'Create lease'}
                </button>
              </div>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
