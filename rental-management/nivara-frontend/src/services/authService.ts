import api from '../lib/api';
import type {
  AuthUser,
  LoginRequest,
  RegisterRequest,
  ChangePasswordRequest,
  Role,
  GoogleAuthRequest,
  ResetPasswordRequest,
  AuthMessageResponse,
  OwnerOnboardingSubmitRequest,
  OwnerOnboardingResponse,
  OnboardingStatusResponse,
  FirstOwnerSetupRequest,
  CreateInvitationRequest,
  InvitationResponse,
  AcceptInvitationRequest,
  AcceptInvitationByCodeRequest,
} from '../types/api';

export const authService = {
  login: (data: LoginRequest) =>
    api.post<AuthUser>('/auth/login', data).then((r) => r.data),

  register: (data: RegisterRequest) =>
    api.post<AuthUser>('/auth/register', data).then((r) => r.data),

  googleAuth: (data: GoogleAuthRequest) =>
    api.post<AuthUser>('/auth/google', data).then((r) => r.data),

  verifyEmail: (token: string) =>
    api.post<AuthMessageResponse>('/auth/verify-email', { token }).then((r) => r.data),

  resendVerification: (email: string) =>
    api.post<AuthMessageResponse>('/auth/resend-verification', { email }).then((r) => r.data),

  forgotPassword: (email: string) =>
    api.post<AuthMessageResponse>('/auth/forgot-password', { email }).then((r) => r.data),

  getDevEmailPreview: (email: string) =>
    api.get<{ actionUrl: string }>('/auth/dev/email-preview', { params: { email } }).then((r) => r.data),

  resetPassword: (data: ResetPasswordRequest) =>
    api.post<AuthMessageResponse>('/auth/reset-password', data).then((r) => r.data),

  switchRole: (role: Role, email?: string, currentPassword?: string) =>
    api.post<AuthUser>('/auth/switch-role', { role, email, currentPassword }).then((r) => r.data),

  changePassword: (data: ChangePasswordRequest) =>
    api.post<void>('/auth/change-password', data),

  getOnboardingStatus: () =>
    api.get<OnboardingStatusResponse>('/auth/onboarding-status').then((r) => r.data),

  setupInitialOwner: (data: FirstOwnerSetupRequest) =>
    api.post<AuthUser>('/auth/first-owner-setup', data).then((r) => r.data),

  setupInitialOwnerWithGoogle: (idToken: string) =>
    api.post<AuthUser>('/auth/first-owner-setup/google', { idToken }).then((r) => r.data),

  applyForOwner: (data: OwnerOnboardingSubmitRequest) =>
    api.post<OwnerOnboardingResponse>('/owner-onboarding/apply', data).then((r) => r.data),

  getMyOwnerApplications: () =>
    api.get<OwnerOnboardingResponse[]>('/owner-onboarding/my').then((r) => r.data),

  listOwnerOnboardingRequests: (status?: string) =>
    api.get<OwnerOnboardingResponse[]>('/owner-onboarding', { params: status ? { status } : {} }).then((r) => r.data),

  approveOwnerOnboarding: (id: number) =>
    api.post<OwnerOnboardingResponse>(`/owner-onboarding/${id}/approve`).then((r) => r.data),

  rejectOwnerOnboarding: (id: number, reason?: string) =>
    api.post<OwnerOnboardingResponse>(`/owner-onboarding/${id}/reject`, { reason }).then((r) => r.data),

  createStaffInvitation: (data: CreateInvitationRequest) =>
    api.post<InvitationResponse>('/invitations', data).then((r) => r.data),

  getMyStaffInvitations: () =>
    api.get<InvitationResponse[]>('/invitations').then((r) => r.data),

  revokeStaffInvitation: (id: number) =>
    api.delete<void>(`/invitations/${id}`),

  acceptStaffInvitation: (data: AcceptInvitationRequest) =>
    api.post<AuthUser>('/invitations/accept', data).then((r) => r.data),

  acceptStaffInvitationByCode: (data: AcceptInvitationByCodeRequest) =>
    api.post<AuthUser>('/invitations/accept-by-code', data).then((r) => r.data),

  lookupStaffInvitation: (email: string) =>
    api
      .get<{ found: boolean; inviteCode?: string; role?: string; propertyName?: string }>('/invitations/lookup', {
        params: { email },
      })
      .then((r) => r.data),

  lookupStaffInvitationByToken: (token: string) =>
    api
      .get<{
        found: boolean;
        inviteCode?: string;
        email?: string;
        role?: string;
        propertyName?: string;
        used?: boolean;
        expired?: boolean;
      }>('/invitations/by-token', {
        params: { token },
      })
      .then((r) => r.data),
};
