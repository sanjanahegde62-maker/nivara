import api from '../lib/api';
import type { LeaseResponse } from '../types/api';

export const leaseService = {
  /** Role-aware list: TENANT → own; OWNER/MANAGER → their properties */
  list: () =>
    api.get<LeaseResponse[]>('/leases').then((r) => r.data),

  get: (leaseId: number) =>
    api.get<LeaseResponse>(`/leases/${leaseId}`).then((r) => r.data),

  /** OWNER / MANAGER: create lease from approved application */
  create: (applicationId: number, startDate: string, endDate: string, rentDueDay?: number) =>
    api
      .post<LeaseResponse>(`/leases/applications/${applicationId}`, null, {
        params: rentDueDay ? { startDate, endDate, rentDueDay } : { startDate, endDate },
      })
      .then((r) => r.data),

  /** OWNER / MANAGER: update lease rent due day or monthly rent for future charges */
  updateRentTerms: (leaseId: number, params: { rentDueDay?: number; monthlyRent?: number }) =>
    api
      .patch<LeaseResponse>(`/leases/${leaseId}/rent-terms`, null, { params })
      .then((r) => r.data),

  /** Download lease PDF as blob */
  downloadDocument: (leaseId: number) =>
    api.get(`/leases/${leaseId}/document`, { responseType: 'blob' }).then((r) => r.data as Blob),
};
