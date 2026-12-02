import api from '../lib/api';
import type { InAppNotificationResponse } from '../types/api';

export const notificationService = {
  list: async (): Promise<InAppNotificationResponse[]> => {
    const res = await api.get<InAppNotificationResponse[]>('/notifications');
    return res.data;
  },

  getUnreadCount: async (): Promise<number> => {
    const res = await api.get<{ unreadCount: number }>('/notifications/unread-count');
    return res.data.unreadCount;
  },

  markAsRead: async (id: number): Promise<InAppNotificationResponse> => {
    const res = await api.patch<InAppNotificationResponse>(`/notifications/${id}/read`);
    return res.data;
  },

  markAllAsRead: async (): Promise<{ updatedCount: number }> => {
    const res = await api.patch<{ updatedCount: number }>('/notifications/read-all');
    return res.data;
  },
};
