import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, ShieldCheck, Building2, CheckCircle2, Clock3, User, KeyRound, ArrowRight, LogIn } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import AuthPageLayout from '../../components/auth/AuthPageLayout';
import GoogleAuthButton from '../../components/auth/GoogleAuthButton';
import { authService } from '../../services/authService';
import type { OwnerOnboardingResponse } from '../../types/api';

const passwordRule = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).+$/;

const tenantSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(100, 'Name must be at most 100 characters'),
  email: z.string().trim().email('Enter a valid email address').max(254, 'Email must be at most 254 characters'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password must be at most 72 characters')
    .regex(passwordRule, 'Use uppercase and lowercase letters, a number, and a symbol'),
  phone: z.string().max(20, 'Phone must be at most 20 characters').optional(),
});
type TenantFormData = z.infer<typeof tenantSchema>;

const ownerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(100, 'Name must be at most 100 characters'),
  email: z.string().trim().email('Enter a valid email address').max(254, 'Email must be at most 254 characters'),
  phone: z.string().max(20, 'Phone must be at most 20 characters').optional(),
  businessName: z.string().max(150, 'Business name must be at most 150 characters').optional(),
  propertyCount: z.coerce
    .number()
    .int('Enter a whole number')
    .min(1, 'Enter at least 1 property')
    .max(10000, 'Property count must be 10,000 or fewer'),
  notes: z.string().max(1000, 'Notes must be at most 1000 characters').optional(),
  password: z.string().optional(),
});
type OwnerFormData = z.infer<typeof ownerSchema>;

const staffInviteSchema = z.object({
  inviteCode: z.string().trim().min(4, 'Enter the unique invite code (e.g. NIV-XXXX-XXXX)').max(24),
  passcode: z.string().trim().min(4, 'Enter the protection passcode').max(20),
  name: z.string().trim().min(2, 'Enter your full name').max(100),
  email: z.string().trim().email('Enter the invited email address').max(254),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password must be at most 72 characters')
    .regex(passwordRule, 'Use uppercase and lowercase letters, a number, and a symbol'),
  phone: z.string().max(20).optional(),
});
type StaffInviteFormData = z.infer<typeof staffInviteSchema>;

const fieldClass =
  'w-full border border-[#d9ded9] bg-white px-3.5 py-2.5 text-sm text-[#172F3B] placeholder:text-[#9aa4a2] outline-none transition focus:border-[#708268] focus:ring-2 focus:ring-[#708268]/15';

function extractApiError(err: unknown, fallback: string): string {
  const axiosErr = err as { response?: { status?: number; data?: { message?: string } }; request?: unknown };
  if (axiosErr?.response?.data?.message) {
    return axiosErr.response.data.message;
  }
  if (!axiosErr?.response && axiosErr?.request) {
    return 'Unable to reach the Nivara server. Please ensure the backend is running and try again.';
  }
  return fallback;
}

function isExistingAccountError(err: unknown): boolean {
  const axiosErr = err as { response?: { status?: number; data?: { message?: string } } };
  const status = axiosErr?.response?.status;
  const msg = (axiosErr?.response?.data?.message ?? '').toLowerCase();
  return (
    status === 409 ||
    msg.includes('already registered') ||
    msg.includes('already exists') ||
    msg.includes('email is already')
  );
}

export default function RegisterPage() {
  const { user, register: registerUser, googleLogin, acceptStaffInviteByCode, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialRoleParam = (searchParams.get('role') ?? searchParams.get('tab') ?? '').toLowerCase();
  const initialTab: 'tenant' | 'owner' | 'staff' =
    initialRoleParam === 'owner'
      ? 'owner'
      : initialRoleParam === 'staff' || initialRoleParam === 'manager'
        ? 'staff'
        : 'tenant';

  const [activeTab, setActiveTab] = useState<'tenant' | 'owner' | 'staff'>(initialTab);
  const [showPassword, setShowPassword] = useState(false);
  const [showOwnerPassword, setShowOwnerPassword] = useState(false);
  const [showPasscode, setShowPasscode] = useState(false);
  const [serverError, setServerError] = useState('');
  const [ownerGoogleLoading, setOwnerGoogleLoading] = useState(false);
  const [existingAccountEmail, setExistingAccountEmail] = useState<string | null>(null);
  const [ownerSubmittedApp, setOwnerSubmittedApp] = useState<{
    application: OwnerOnboardingResponse;
    viaGoogle: boolean;
    alreadyExisted?: boolean;
  } | null>(null);

  // Tenant registration form
  const {
    register: registerTenant,
    handleSubmit: handleTenantSubmit,
    formState: { errors: tenantErrors, isSubmitting: isTenantSubmitting },
  } = useForm<TenantFormData>({
    resolver: zodResolver(tenantSchema),
  });

  // Owner registration + onboarding application form
  const {
    register: registerOwner,
    handleSubmit: handleOwnerSubmit,
    getValues: getOwnerValues,
    setValue: setOwnerValue,
    setError: setOwnerError,
    formState: { errors: ownerErrors, isSubmitting: isOwnerSubmitting },
  } = useForm<OwnerFormData>({
    resolver: zodResolver(ownerSchema),
    defaultValues: { propertyCount: 1 },
  });

  useEffect(() => {
    if (!user) return;
    setOwnerValue('email', user.email);
    if (!getOwnerValues('name')) {
      setOwnerValue('name', user.name);
    }
    if (!getOwnerValues('phone') && user.phone) {
      setOwnerValue('phone', user.phone);
    }
  }, [user, setOwnerValue, getOwnerValues]);

  // Manager / Maintenance Staff invite code form
  const {
    register: registerStaff,
    handleSubmit: handleStaffSubmit,
    watch: watchStaff,
    formState: { errors: staffErrors, isSubmitting: isStaffSubmitting },
  } = useForm<StaffInviteFormData>({
    resolver: zodResolver(staffInviteSchema),
  });
  const staffEmail = watchStaff('email') ?? '';
  const [foundInvitePopup, setFoundInvitePopup] = useState<{
    role: string;
    propertyName: string;
  } | null>(null);
  const [lookingUpInvite, setLookingUpInvite] = useState(false);

  async function handleLookupInvite(emailToCheck?: string) {
    const target = (emailToCheck ?? staffEmail).trim();
    if (!target || !target.includes('@')) return;
    setLookingUpInvite(true);
    try {
      const res = await authService.lookupStaffInvitation(target);
      if (res.found) {
        setFoundInvitePopup({
          role: res.role ?? 'STAFF',
          propertyName: res.propertyName ?? 'Assigned Property',
        });
      } else {
        setFoundInvitePopup(null);
      }
    } catch {
      setFoundInvitePopup(null);
    } finally {
      setLookingUpInvite(false);
    }
  }

  async function handleTenantGoogleSuccess(idToken: string) {
    setServerError('');
    try {
      await googleLogin(idToken, 'TENANT');
      navigate('/dashboard');
    } catch (err: unknown) {
      setServerError(extractApiError(err, 'We couldn\'t create your account with Google. Please try again.'));
    }
  }

  async function onTenantSubmit(data: TenantFormData) {
    setServerError('');
    try {
      await registerUser({ ...data, role: 'TENANT' });
      navigate('/dashboard');
    } catch (err: unknown) {
      setServerError(extractApiError(err, 'We couldn\'t create your account. Please try again.'));
    }
  }

  async function handleOwnerGoogleSuccess(idToken: string) {
    setServerError('');
    setExistingAccountEmail(null);
    setOwnerGoogleLoading(true);
    try {
      const authUser = await googleLogin(idToken, 'TENANT');

      if (authUser.roles?.includes('OWNER') || authUser.role === 'OWNER' || authUser.roles?.includes('ADMIN') || authUser.role === 'ADMIN') {
        navigate('/dashboard');
        return;
      }

      const existingApps = await authService.getMyOwnerApplications();
      const existingPending = existingApps.find((app) => app.status === 'PENDING');
      if (existingPending) {
        setOwnerSubmittedApp({
          application: existingPending,
          viaGoogle: true,
          alreadyExisted: true,
        });
        return;
      }

      const formValues = getOwnerValues();
      const parsedCount = Number(formValues.propertyCount);
      const created = await authService.applyForOwner({
        name: authUser.name,
        email: authUser.email,
        phone: formValues.phone?.trim() || authUser.phone || undefined,
        businessName: formValues.businessName?.trim() || undefined,
        propertyCount: Number.isFinite(parsedCount) && parsedCount >= 1 ? Math.floor(parsedCount) : 1,
        notes: formValues.notes?.trim() || undefined,
      });

      setOwnerSubmittedApp({
        application: created,
        viaGoogle: true,
      });
    } catch (err: unknown) {
      setServerError(
        extractApiError(
          err,
          'We couldn\'t verify or submit your Owner onboarding application with Google. Please try again.'
        )
      );
    } finally {
      setOwnerGoogleLoading(false);
    }
  }

  async function onOwnerSubmit(data: OwnerFormData) {
    setServerError('');
    setExistingAccountEmail(null);

    const normalizedEmail = data.email.trim().toLowerCase();

    if (user) {
      if (user.email.trim().toLowerCase() !== normalizedEmail) {
        setOwnerError('email', {
          type: 'validate',
          message: 'Email must match your signed-in account (' + user.email + ').',
        });
        setServerError('You cannot submit an Owner application for a different email while signed in.');
        return;
      }
      if (user.roles?.includes('OWNER') || user.role === 'OWNER' || user.roles?.includes('ADMIN') || user.role === 'ADMIN') {
        navigate('/dashboard');
        return;
      }
    } else {
      const pw = data.password ?? '';
      if (pw.length < 8) {
        setOwnerError('password', { type: 'manual', message: 'Password must be at least 8 characters' });
        return;
      }
      if (pw.length > 72) {
        setOwnerError('password', { type: 'manual', message: 'Password must be at most 72 characters' });
        return;
      }
      if (!passwordRule.test(pw)) {
        setOwnerError('password', {
          type: 'manual',
          message: 'Use uppercase and lowercase letters, a number, and a symbol',
        });
        return;
      }

      try {
        await registerUser({
          name: data.name,
          email: normalizedEmail,
          password: pw,
          phone: data.phone,
          role: 'TENANT',
        });
      } catch (err: unknown) {
        if (isExistingAccountError(err)) {
          setExistingAccountEmail(normalizedEmail);
          return;
        }
        setServerError(extractApiError(err, 'We couldn\'t create your account. Please try again.'));
        return;
      }
    }

    try {
      const existingApps = await authService.getMyOwnerApplications();
      const existingPending = existingApps.find((app) => app.status === 'PENDING');
      if (existingPending) {
        setOwnerSubmittedApp({
          application: existingPending,
          viaGoogle: false,
          alreadyExisted: true,
        });
        return;
      }

      const created = await authService.applyForOwner({
        name: data.name,
        email: user ? user.email : normalizedEmail,
        phone: data.phone?.trim() || undefined,
        businessName: data.businessName?.trim() || undefined,
        propertyCount: data.propertyCount,
        notes: data.notes?.trim() || undefined,
      });

      setOwnerSubmittedApp({
        application: created,
        viaGoogle: false,
      });
    } catch (err: unknown) {
      setServerError(
        extractApiError(
          err,
          'We couldn\'t verify your application status or submit your Owner application. Please try again.'
        )
      );
    }
  }

  async function onStaffSubmit(data: StaffInviteFormData) {
    setServerError('');
    try {
      await acceptStaffInviteByCode({
        inviteCode: data.inviteCode,
        passcode: data.passcode,
        email: data.email,
        name: data.name,
        password: data.password,
        phone: data.phone,
      });
      navigate('/dashboard');
    } catch (err: unknown) {
      setServerError(extractApiError(err, 'Invalid invite code, passcode, or email. Please check with your property owner.'));
    }
  }

  return (
    <AuthPageLayout
      eyebrow="Make yourself at home"
      title="Create your account"
      description="Join Nivara for a more considered rental experience."
      footer={
        <>
          Already have an account?{' '}
          <Link
            to="/login"
            className="ml-1 font-semibold text-[#172F3B] underline decoration-[#a9b5a2] underline-offset-4 hover:text-[#708268]"
          >
            Sign in
          </Link>
        </>
      }
    >
      {serverError && (
        <p role="alert" className="mb-4 border border-[#e8c7be] bg-[#fff7f4] px-3.5 py-3 text-sm leading-5 text-[#8c3f32]">
          {serverError}
        </p>
      )}

      {/* Account Type Selector Tabs */}
      <div className="mb-5 grid grid-cols-3 gap-1 rounded bg-[#eeece6] p-1 text-xs font-semibold dark:bg-[#111318] dark:border dark:border-[#2c313d]">
        <button
          type="button"
          onClick={() => {
            setActiveTab('tenant');
            setServerError('');
          }}
          className={`flex items-center justify-center gap-1.5 rounded py-2 transition ${
            activeTab === 'tenant'
              ? 'bg-white text-[#172F3B] shadow-sm dark:bg-[#2c313d] dark:text-[#f4f4f6]'
              : 'text-[#667579] hover:text-[#172F3B] dark:text-[#9aa3b2] dark:hover:text-[#f4f4f6]'
          }`}
        >
          <User size={14} />
          <span>Tenant</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('owner');
            setServerError('');
          }}
          className={`flex items-center justify-center gap-1.5 rounded py-2 transition ${
            activeTab === 'owner'
              ? 'bg-white text-[#172F3B] shadow-sm dark:bg-[#2c313d] dark:text-[#f4f4f6]'
              : 'text-[#667579] hover:text-[#172F3B] dark:text-[#9aa3b2] dark:hover:text-[#f4f4f6]'
          }`}
        >
          <Building2 size={14} />
          <span>Owner</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('staff');
            setServerError('');
          }}
          className={`flex items-center justify-center gap-1.5 rounded py-2 transition ${
            activeTab === 'staff'
              ? 'bg-white text-[#172F3B] shadow-sm dark:bg-[#2c313d] dark:text-[#f4f4f6]'
              : 'text-[#667579] hover:text-[#172F3B] dark:text-[#9aa3b2] dark:hover:text-[#f4f4f6]'
          }`}
        >
          <KeyRound size={14} />
          <span>Manager / Staff</span>
        </button>
      </div>

      {activeTab === 'tenant' ? (
        <>
          <p className="mb-3.5 text-xs leading-5 text-[#738280]">
            By continuing you indicate that you agree to Nivara&rsquo;s{' '}
            <Link
              to="/terms"
              className="text-[#172F3B] underline decoration-[#a9b5a2] underline-offset-2 hover:text-[#708268]"
            >
              Terms of Service
            </Link>{' '}
            and{' '}
            <Link
              to="/privacy"
              className="text-[#172F3B] underline decoration-[#a9b5a2] underline-offset-2 hover:text-[#708268]"
            >
              Privacy Policy
            </Link>
            .
          </p>

          <div className="mb-4">
            <GoogleAuthButton
              onSuccess={handleTenantGoogleSuccess}
              onError={(msg) => setServerError(msg)}
              label="Sign up with Google"
            />
          </div>

          <div className="relative my-4 flex items-center justify-center">
            <div className="w-full border-t border-[#e2dfd5]" />
            <span className="absolute bg-white px-3 text-[11px] font-medium uppercase tracking-wider text-[#87918e]">
              or register with email
            </span>
          </div>

          <form onSubmit={handleTenantSubmit(onTenantSubmit)} noValidate className="space-y-3">
            <div>
              <label htmlFor="register-name" className="mb-1 block text-xs font-semibold text-[#344e56]">
                Full name
              </label>
              <input
                id="register-name"
                type="text"
                autoComplete="name"
                placeholder="Alex Johnson"
                aria-invalid={!!tenantErrors.name}
                className={`${fieldClass} ${tenantErrors.name ? 'border-red-400' : ''}`}
                {...registerTenant('name')}
              />
              {tenantErrors.name && <p className="mt-1 text-xs text-red-700">{tenantErrors.name.message}</p>}
            </div>

            <div>
              <label htmlFor="register-email" className="mb-1 block text-xs font-semibold text-[#344e56]">
                Email address
              </label>
              <input
                id="register-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                aria-invalid={!!tenantErrors.email}
                className={`${fieldClass} ${tenantErrors.email ? 'border-red-400' : ''}`}
                {...registerTenant('email')}
              />
              {tenantErrors.email && <p className="mt-1 text-xs text-red-700">{tenantErrors.email.message}</p>}
            </div>

            <div>
              <label htmlFor="register-phone" className="mb-1 block text-xs font-semibold text-[#344e56]">
                Phone <span className="font-normal text-[#87918e]">(optional)</span>
              </label>
              <input id="register-phone" type="tel" autoComplete="tel" placeholder="Phone number" className={fieldClass} {...registerTenant('phone')} />
            </div>

            <div>
              <label htmlFor="register-password" className="mb-1 block text-xs font-semibold text-[#344e56]">
                Password
              </label>
              <div className="relative">
                <input
                  id="register-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  aria-invalid={!!tenantErrors.password}
                  className={`${fieldClass} pr-12 ${tenantErrors.password ? 'border-red-400' : ''}`}
                  {...registerTenant('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[#74817f] transition hover:text-[#172F3B]"
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              {tenantErrors.password && <p className="mt-1 text-xs text-red-700">{tenantErrors.password.message}</p>}
            </div>

            <div className="flex items-center gap-2 rounded border border-[#e4e7e2] bg-[#f9faf7] px-3 py-2 text-xs text-[#526b4d]">
              <ShieldCheck size={16} className="shrink-0 text-[#708268]" />
              <span>A verification link will be sent to your email to verify your account.</span>
            </div>

            <button
              type="submit"
              disabled={isTenantSubmitting}
              className="mt-1 inline-flex h-11 w-full items-center justify-center bg-[#172F3B] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#284653] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isTenantSubmitting ? 'Creating account...' : 'Create Account'}
            </button>

            <div className="mt-3 flex items-start gap-2 rounded border border-[#e7e5dc] bg-[#faf9f5] px-3 py-2.5 text-xs text-[#52666b] dark:border-[#2c313d] dark:bg-[#1a1e26] dark:text-[#9ea7b8]">
              <Building2 size={15} className="mt-0.5 shrink-0 text-[#708268]" />
              <span>
                Want to list properties as an <strong>Owner</strong>?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('owner');
                    setServerError('');
                  }}
                  className="font-semibold text-[#172F3B] underline decoration-[#a9b5a2] underline-offset-2 hover:text-[#708268] dark:text-[#f4f4f6]"
                >
                  Apply in the Owner tab
                </button>{' '}
                for admin approval.
              </span>
            </div>
          </form>
        </>
      ) : activeTab === 'owner' ? (
        ownerSubmittedApp ? (
          <div className="space-y-4">
            <div className="rounded border border-[#dce3d8] bg-[#f4f7f2] p-4 text-xs text-[#2f4b26]">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 font-semibold text-[#172F3B]">
                  <Clock3 size={15} className="text-[#8a6513]" />
                  <span>
                    {ownerSubmittedApp.alreadyExisted
                      ? 'Existing Owner Application Pending'
                      : 'Owner Application Submitted'}
                  </span>
                </p>
                <span className="rounded-full bg-[#fdf6e4] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#8a6513]">
                  {ownerSubmittedApp.application.status}
                </span>
              </div>

              <p className="mt-2 leading-5 text-[#344e56]">
                Your Nivara account ({ownerSubmittedApp.application.email}) is active with{' '}
                <strong>Tenant</strong> access, and your Property Owner application
                {ownerSubmittedApp.application.businessName
                  ? ` for ${ownerSubmittedApp.application.businessName}`
                  : ''}{' '}
                is currently <strong>PENDING</strong> platform administrator review.
              </p>

              {!ownerSubmittedApp.viaGoogle && (
                <p className="mt-2 leading-5 text-[#52666b]">
                  A verification link has been sent to your email address. Once an administrator approves your application, your <strong>Owner</strong> role will be activated&mdash;sign back in to access your Owner dashboard.
                </p>
              )}

              {ownerSubmittedApp.viaGoogle && (
                <p className="mt-2 leading-5 text-[#52666b]">
                  Once an administrator approves your application, your <strong>Owner</strong> role will be activated&mdash;sign back in with Google to access your Owner dashboard.
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 bg-[#172F3B] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#284653]"
              >
                <span>Continue to Dashboard</span>
                <ArrowRight size={15} />
              </button>
              <button
                type="button"
                onClick={() => navigate('/profile')}
                className="inline-flex h-11 items-center justify-center border border-[#d9ded9] bg-white px-4 text-sm font-semibold text-[#172F3B] transition hover:bg-[#f6f4ee]"
              >
                View Status in Profile
              </button>
            </div>
          </div>
        ) : user && (user.roles?.includes('OWNER') || user.role === 'OWNER') ? (
          <div className="space-y-4">
            <div className="rounded border border-[#dce3d8] bg-[#f4f7f2] p-4 text-xs text-[#2f4b26]">
              <p className="flex items-center gap-1.5 font-semibold text-[#172F3B]">
                <CheckCircle2 size={15} className="text-[#526b4d]" />
                <span>You already have Owner access</span>
              </p>
              <p className="mt-2 leading-5 text-[#344e56]">
                You are signed in as <strong>{user.email}</strong>, which already has the <strong>Owner</strong> role enabled.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="inline-flex h-11 w-full items-center justify-center gap-2 bg-[#172F3B] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#284653]"
            >
              <span>Go to Owner Dashboard</span>
              <ArrowRight size={15} />
            </button>
          </div>
        ) : user && (user.roles?.includes('ADMIN') || user.role === 'ADMIN') ? (
          <div className="space-y-4">
            <div className="rounded border border-[#e8c7be] bg-[#fff7f4] p-4 text-xs text-[#8c3f32]">
              <p className="font-semibold">Administrator Account</p>
              <p className="mt-1.5 leading-5">
                You are signed in as <strong>{user.email}</strong>. Platform administrator accounts cannot apply as Property Owners.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="inline-flex h-11 w-full items-center justify-center gap-2 bg-[#172F3B] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#284653]"
            >
              <span>Go to Admin Dashboard</span>
              <ArrowRight size={15} />
            </button>
          </div>
        ) : existingAccountEmail ? (
          <div className="space-y-4">
            <div className="rounded border border-[#e7dfd0] bg-[#fbf8f1] p-4 text-xs text-[#4f4331]">
              <p className="flex items-center gap-1.5 font-semibold text-[#172F3B]">
                <LogIn size={15} className="text-[#8a6513]" />
                <span>Account already exists for {existingAccountEmail}</span>
              </p>
              <p className="mt-2 leading-5 text-[#52666b]">
                An account with this email is already registered in Nivara. For your security, existing passwords and account details cannot be overwritten here.
              </p>
              <p className="mt-2 leading-5 text-[#52666b]">
                Please sign in with your existing password or Google account, then submit your Property Owner application from <strong>Profile &amp; Account</strong> (or return to this Owner tab while signed in).
              </p>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 bg-[#172F3B] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#284653]"
              >
                <LogIn size={15} />
                <span>Sign in to Existing Account</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExistingAccountEmail(null);
                  setServerError('');
                }}
                className="inline-flex h-11 items-center justify-center border border-[#d9ded9] bg-white px-4 text-sm font-semibold text-[#172F3B] transition hover:bg-[#f6f4ee]"
              >
                Use Another Email
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded border border-[#dce3d8] bg-[#f4f7f2] p-3.5 text-xs text-[#344e56]">
              <p className="flex items-center gap-1.5 font-semibold text-[#172F3B]">
                <Building2 size={14} className="text-[#708268]" />
                Property Owner Onboarding
              </p>
              <p className="mt-1 leading-5 text-[#52666b]">
                {user
                  ? 'Submit an Owner application for your signed-in account. Your account keeps Tenant access while your request is PENDING, and your Owner dashboard unlocks upon admin approval.'
                  : 'Create your account and submit an Owner application for platform admin review. Your account starts with Tenant access while your request is PENDING, and your Owner dashboard unlocks upon approval.'}
              </p>
            </div>

            {user ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#e4e7e2] bg-[#faf9f5] px-3.5 py-2.5 text-xs text-[#344e56]">
                <span>
                  Signed in as <strong>{user.email}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setServerError('');
                    setExistingAccountEmail(null);
                    setOwnerValue('email', '');
                  }}
                  className="font-semibold text-[#172F3B] underline decoration-[#a9b5a2] underline-offset-2 hover:text-[#708268]"
                >
                  Sign out to use another email
                </button>
              </div>
            ) : (
              <>
                <div>
                  <GoogleAuthButton
                    onSuccess={handleOwnerGoogleSuccess}
                    onError={(msg) => setServerError(msg)}
                    label={ownerGoogleLoading ? 'Submitting Owner application...' : 'Sign up as Owner with Google'}
                    disabled={ownerGoogleLoading || isOwnerSubmitting}
                  />
                </div>

                <div className="relative my-3 flex items-center justify-center">
                  <div className="w-full border-t border-[#e2dfd5]" />
                  <span className="absolute bg-white px-3 text-[11px] font-medium uppercase tracking-wider text-[#87918e]">
                    or apply with email
                  </span>
                </div>
              </>
            )}

            <form onSubmit={handleOwnerSubmit(onOwnerSubmit)} noValidate className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="owner-name" className="mb-1 block text-xs font-semibold text-[#344e56]">
                    Full name *
                  </label>
                  <input
                    id="owner-name"
                    type="text"
                    autoComplete="name"
                    placeholder="Alex Johnson"
                    aria-invalid={!!ownerErrors.name}
                    className={`${fieldClass} ${ownerErrors.name ? 'border-red-400' : ''}`}
                    {...registerOwner('name')}
                  />
                  {ownerErrors.name && <p className="mt-1 text-xs text-red-700">{ownerErrors.name.message}</p>}
                </div>

                <div>
                  <label htmlFor="owner-phone" className="mb-1 block text-xs font-semibold text-[#344e56]">
                    Phone <span className="font-normal text-[#87918e]">(optional)</span>
                  </label>
                  <input
                    id="owner-phone"
                    type="tel"
                    autoComplete="tel"
                    placeholder="+91 98765 43210"
                    aria-invalid={!!ownerErrors.phone}
                    className={`${fieldClass} ${ownerErrors.phone ? 'border-red-400' : ''}`}
                    {...registerOwner('phone')}
                  />
                  {ownerErrors.phone && <p className="mt-1 text-xs text-red-700">{ownerErrors.phone.message}</p>}
                </div>
              </div>

              <div>
                <label htmlFor="owner-email" className="mb-1 block text-xs font-semibold text-[#344e56]">
                  Email address *
                </label>
                <input
                  id="owner-email"
                  type="email"
                  autoComplete="email"
                  readOnly={!!user}
                  placeholder="owner@example.com"
                  aria-invalid={!!ownerErrors.email}
                  className={`${fieldClass} ${user ? 'cursor-not-allowed bg-[#f8f8f4] text-[#738080]' : ''} ${ownerErrors.email ? 'border-red-400' : ''}`}
                  {...registerOwner('email')}
                />
                {ownerErrors.email && <p className="mt-1 text-xs text-red-700">{ownerErrors.email.message}</p>}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px]">
                <div>
                  <label htmlFor="owner-business" className="mb-1 block text-xs font-semibold text-[#344e56]">
                    Business or portfolio name <span className="font-normal text-[#87918e]">(optional)</span>
                  </label>
                  <input
                    id="owner-business"
                    type="text"
                    placeholder="e.g. Skyline Residences"
                    aria-invalid={!!ownerErrors.businessName}
                    className={`${fieldClass} ${ownerErrors.businessName ? 'border-red-400' : ''}`}
                    {...registerOwner('businessName')}
                  />
                  {ownerErrors.businessName && <p className="mt-1 text-xs text-red-700">{ownerErrors.businessName.message}</p>}
                </div>

                <div>
                  <label htmlFor="owner-property-count" className="mb-1 block text-xs font-semibold text-[#344e56]">
                    Properties *
                  </label>
                  <input
                    id="owner-property-count"
                    type="number"
                    min={1}
                    max={10000}
                    aria-invalid={!!ownerErrors.propertyCount}
                    className={`${fieldClass} ${ownerErrors.propertyCount ? 'border-red-400' : ''}`}
                    {...registerOwner('propertyCount')}
                  />
                  {ownerErrors.propertyCount && <p className="mt-1 text-xs text-red-700">{ownerErrors.propertyCount.message}</p>}
                </div>
              </div>

              <div>
                <label htmlFor="owner-notes" className="mb-1 block text-xs font-semibold text-[#344e56]">
                  Portfolio notes <span className="font-normal text-[#87918e]">(optional)</span>
                </label>
                <textarea
                  id="owner-notes"
                  rows={2}
                  placeholder="Briefly describe the properties you plan to list..."
                  aria-invalid={!!ownerErrors.notes}
                  className={`${fieldClass} ${ownerErrors.notes ? 'border-red-400' : ''}`}
                  {...registerOwner('notes')}
                />
                {ownerErrors.notes && <p className="mt-1 text-xs text-red-700">{ownerErrors.notes.message}</p>}
              </div>

              {!user && (
                <div>
                  <label htmlFor="owner-password" className="mb-1 block text-xs font-semibold text-[#344e56]">
                    Password *
                  </label>
                  <div className="relative">
                    <input
                      id="owner-password"
                      type={showOwnerPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="At least 8 characters"
                      aria-invalid={!!ownerErrors.password}
                      className={`${fieldClass} pr-12 ${ownerErrors.password ? 'border-red-400' : ''}`}
                      {...registerOwner('password')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowOwnerPassword((visible) => !visible)}
                      aria-label={showOwnerPassword ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[#74817f] transition hover:text-[#172F3B]"
                    >
                      {showOwnerPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                  {ownerErrors.password && <p className="mt-1 text-xs text-red-700">{ownerErrors.password.message}</p>}
                </div>
              )}

              <div className="flex items-center gap-2 rounded border border-[#e4e7e2] bg-[#f9faf7] px-3 py-2 text-xs text-[#526b4d]">
                <ShieldCheck size={16} className="shrink-0 text-[#708268]" />
                <span>Your application will be submitted with status PENDING for admin approval.</span>
              </div>

              <button
                type="submit"
                disabled={isOwnerSubmitting || ownerGoogleLoading}
                className="mt-1 inline-flex h-11 w-full items-center justify-center bg-[#172F3B] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#284653] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isOwnerSubmitting
                  ? user
                    ? 'Submitting Owner application...'
                    : 'Creating account & submitting...'
                  : user
                    ? 'Submit Owner Application'
                    : 'Create Account & Apply as Owner'}
              </button>
            </form>
          </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="rounded border border-[#dce3d8] bg-[#f4f7f2] p-3.5 text-xs text-[#344e56]">
            <p className="font-semibold text-[#172F3B] flex items-center gap-1.5">
              <KeyRound size={14} className="text-[#708268]" />
              Manager &amp; Maintenance Staff Onboarding
            </p>
            <p className="mt-1 leading-5 text-[#52666b]">
              Enter the <strong>Invite Code</strong> and <strong>6-digit Passcode</strong> shared by your property owner to activate your staff account.
            </p>
          </div>

          {foundInvitePopup && (
            <div className="rounded border border-[#cbe0c6] bg-[#f2f8f0] p-3.5 text-xs text-[#2f4b26] shadow-sm">
              <div className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 size={14} className="text-[#526b4d]" />
                <span>Pending Invitation Verified</span>
              </div>
              <p className="mt-1 text-[11px] text-[#465b41]">
                Role: <strong>{foundInvitePopup.role.replace('_', ' ')}</strong> &middot; Property:{' '}
                <strong>{foundInvitePopup.propertyName}</strong>. Enter the invite code and passcode from your owner below.
              </p>
            </div>
          )}

          <form onSubmit={handleStaffSubmit(onStaffSubmit)} className="space-y-3.5" noValidate>
            <div>
              <label htmlFor="staff-email" className="mb-1 block text-xs font-semibold text-[#344e56]">
                Invited Email Address *
              </label>
              <div className="flex gap-2">
                <input
                  id="staff-email"
                  type="email"
                  placeholder="manager@example.com"
                  className={fieldClass}
                  {...registerStaff('email', {
                    onBlur: (e) => void handleLookupInvite(e.target.value),
                  })}
                />
                <button
                  type="button"
                  onClick={() => void handleLookupInvite()}
                  disabled={lookingUpInvite}
                  className="shrink-0 border border-[#d9ded9] bg-white px-3 text-xs font-semibold text-[#172F3B] transition hover:bg-[#f6f4ee] disabled:opacity-50"
                >
                  {lookingUpInvite ? 'Checking...' : 'Find Code'}
                </button>
              </div>
              {staffErrors.email && <p className="mt-1 text-xs text-[#9b4e43]">{staffErrors.email.message}</p>}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="staff-code" className="mb-1 block text-xs font-semibold text-[#344e56]">
                  Assigned Invite Code *
                </label>
                <input
                  id="staff-code"
                  type="text"
                  placeholder="NIV-XXXX-XXXX"
                  className={`${fieldClass} font-mono uppercase tracking-wider`}
                  {...registerStaff('inviteCode')}
                />
                {staffErrors.inviteCode && <p className="mt-1 text-xs text-[#9b4e43]">{staffErrors.inviteCode.message}</p>}
              </div>

              <div>
                <label htmlFor="staff-passcode" className="mb-1 block text-xs font-semibold text-[#344e56]">
                  Set Protection Passcode *
                </label>
                <div className="relative">
                  <input
                    id="staff-passcode"
                    type={showPasscode ? 'text' : 'password'}
                    placeholder="Create a passcode (min 4 chars)"
                    className={`${fieldClass} pr-10 font-mono tracking-widest`}
                    {...registerStaff('passcode')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((p) => !p)}
                    aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#87918e] hover:text-[#172F3B]"
                  >
                    {showPasscode ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                {staffErrors.passcode && <p className="mt-1 text-xs text-[#9b4e43]">{staffErrors.passcode.message}</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="staff-name" className="mb-1 block text-xs font-semibold text-[#344e56]">
                  Full name *
                </label>
                <input
                  id="staff-name"
                  type="text"
                  placeholder="Alex Morgan"
                  className={fieldClass}
                  {...registerStaff('name')}
                />
                {staffErrors.name && <p className="mt-1 text-xs text-[#9b4e43]">{staffErrors.name.message}</p>}
              </div>

              <div>
                <label htmlFor="staff-phone" className="mb-1 block text-xs font-semibold text-[#344e56]">
                  Phone <span className="font-normal text-[#87918e]">(optional)</span>
                </label>
                <input
                  id="staff-phone"
                  type="tel"
                  placeholder="+91 98765 43210"
                  className={fieldClass}
                  {...registerStaff('phone')}
                />
              </div>
            </div>

            <div>
              <label htmlFor="staff-password" className="mb-1 block text-xs font-semibold text-[#344e56]">
                Create Password *
              </label>
              <div className="relative">
                <input
                  id="staff-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Min 8 chars, upper, lower, number & symbol"
                  className={`${fieldClass} pr-10`}
                  {...registerStaff('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#87918e] hover:text-[#172F3B]"
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              {staffErrors.password && <p className="mt-1 text-xs text-[#9b4e43]">{staffErrors.password.message}</p>}
            </div>

            <button
              type="submit"
              disabled={isStaffSubmitting}
              className="mt-2 inline-flex h-11 w-full items-center justify-center bg-[#172F3B] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#284653] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isStaffSubmitting ? 'Verifying & Activating...' : 'Activate Manager / Staff Account'}
            </button>
          </form>
        </div>
      )}
    </AuthPageLayout>
  );
}
