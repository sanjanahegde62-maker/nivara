import api from '../lib/api';
import type {
  InAppNotificationResponse,
  RentReminderConfigRequest,
  RentReminderConfigResponse,
} from '../types/api';

export const reminderService = {
  list: async (): Promise<RentReminderConfigResponse[]> => {
    const res = await api.get<RentReminderConfigResponse[]>('/reminders/configs');
    return res.data;
  },

  get: async (leaseId: number): Promise<RentReminderConfigResponse> => {
    const res = await api.get<RentReminderConfigResponse>(`/reminders/configs/${leaseId}`);
    return res.data;
  },

  save: async (req: RentReminderConfigRequest): Promise<RentReminderConfigResponse> => {
    const res = await api.post<RentReminderConfigResponse>('/reminders/configs', req);
    return res.data;
  },

  triggerCheck: async (): Promise<{ processed: boolean; notificationsCreated: number }> => {
    const res = await api.post<{ processed: boolean; notificationsCreated: number }>('/reminders/process');
    return res.data;
  },

  getLeaseNotifications: async (leaseId: number): Promise<InAppNotificationResponse[]> => {
    const res = await api.get<InAppNotificationResponse[]>(`/reminders/leases/${leaseId}/notifications`);
    return res.data;
  },

  sendOverdueNotice: async (leaseId: number): Promise<{ sent: boolean; notificationsCreated: number }> => {
    try {
      const res = await api.post<{ sent: boolean; notificationsCreated: number }>(
        `/reminders/leases/${leaseId}/send-overdue`
      );
      return res.data;
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 404 || status === 405) {
        const fallback = await api.post<{ processed: boolean; notificationsCreated: number }>('/reminders/process');
        return { sent: fallback.data.processed, notificationsCreated: fallback.data.notificationsCreated };
      }
      throw err;
    }
  },
};
