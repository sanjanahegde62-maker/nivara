import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from 'react';
import type { AcceptInvitationByCodeRequest, AuthUser, FirstOwnerSetupRequest, LoginRequest, RegisterRequest, Role, UserProfileResponse } from '../types/api';
import { authService } from '../services/authService';
import { userService } from '../services/userService';

interface AuthContextValue {
  user: AuthUser | null;
  login: (data: LoginRequest) => Promise<AuthUser>;
  googleLogin: (idToken: string, role?: Role) => Promise<AuthUser>;
  register: (data: RegisterRequest) => Promise<void>;
  setupInitialOwner: (data: FirstOwnerSetupRequest) => Promise<AuthUser>;
  setupInitialOwnerWithGoogle: (idToken: string) => Promise<AuthUser>;
  acceptStaffInviteByCode: (data: AcceptInvitationByCodeRequest) => Promise<AuthUser>;
  switchRole: (role: Role, email?: string, currentPassword?: string) => Promise<void>;
  refreshProfile: () => Promise<UserProfileResponse>;
  applyProfile: (profile: UserProfileResponse) => void;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function loadUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem('nivara_user');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthUser;
    return { ...parsed, roles: parsed.roles?.length ? parsed.roles : [parsed.role] };
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(loadUser);

  const saveUser = useCallback((authUser: AuthUser) => {
    const normalized = { ...authUser, roles: authUser.roles?.length ? authUser.roles : [authUser.role] };
    localStorage.setItem('nivara_token', normalized.token);
    localStorage.setItem('nivara_user', JSON.stringify(normalized));
    setUser(normalized);
  }, []);

  const login = useCallback(async (data: LoginRequest) => {
    const authUser = await authService.login(data);
    saveUser(authUser);
    return authUser;
  }, [saveUser]);

  const googleLogin = useCallback(async (idToken: string, role?: Role) => {
    const authUser = await authService.googleAuth({ idToken, role });
    saveUser(authUser);
    return authUser;
  }, [saveUser]);

  const register = useCallback(async (data: RegisterRequest) => {
    const authUser = await authService.register(data);
    saveUser(authUser);
  }, [saveUser]);

  const setupInitialOwner = useCallback(async (data: FirstOwnerSetupRequest) => {
    const authUser = await authService.setupInitialOwner(data);
    saveUser(authUser);
    return authUser;
  }, [saveUser]);

  const setupInitialOwnerWithGoogle = useCallback(async (idToken: string) => {
    const authUser = await authService.setupInitialOwnerWithGoogle(idToken);
    saveUser(authUser);
    return authUser;
  }, [saveUser]);

  const acceptStaffInviteByCode = useCallback(async (data: AcceptInvitationByCodeRequest) => {
    const authUser = await authService.acceptStaffInvitationByCode(data);
    saveUser(authUser);
    return authUser;
  }, [saveUser]);

  const switchRole = useCallback(async (role: Role, email?: string, currentPassword?: string) => {
    const authUser = await authService.switchRole(role, email, currentPassword);
    saveUser(authUser);
  }, [saveUser]);

  const applyProfile = useCallback((profile: UserProfileResponse) => {
    setUser((current) => {
      const token = current?.token ?? localStorage.getItem('nivara_token');
      if (!token) return current;
      const updated: AuthUser = { ...current, ...profile, token, roles: profile.roles?.length ? profile.roles : [profile.role] };
      localStorage.setItem('nivara_user', JSON.stringify(updated));
      return updated;
    });
  }, []);

  const refreshProfile = useCallback(async () => {
    const profile = await userService.getProfile();
    applyProfile(profile);
    return profile;
  }, [applyProfile]);

  const logout = useCallback(() => {
    localStorage.removeItem('nivara_token');
    localStorage.removeItem('nivara_user');
    setUser(null);
  }, []);

  useEffect(() => {
    const handleExpired = () => setUser(null);
    window.addEventListener('nivara:session-expired', handleExpired);
    return () => window.removeEventListener('nivara:session-expired', handleExpired);
  }, []);

  useEffect(() => {
    if (!localStorage.getItem('nivara_token')) return;
    void refreshProfile().catch(() => {
      // The API interceptor clears the session on 401. Keep cached account data
      // during temporary network errors so a protected route can recover.
    });
  }, [refreshProfile]);

  return (
    <AuthContext.Provider value={{ user, login, googleLogin, register, setupInitialOwner, setupInitialOwnerWithGoogle, acceptStaffInviteByCode, switchRole, refreshProfile, applyProfile, logout, isAuthenticated: !!user }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
