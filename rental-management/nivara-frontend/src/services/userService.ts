import api from '../lib/api';
import type { ProfileUpdateRequest, UserProfileResponse } from '../types/api';

export const userService = {
  getProfile: () => api.get<UserProfileResponse>('/users/me').then((response) => response.data),
  updateProfile: (data: ProfileUpdateRequest) =>
    api.patch<UserProfileResponse>('/users/me', data).then((response) => response.data),
};
