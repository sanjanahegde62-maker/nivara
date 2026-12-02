import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, ShieldCheck, Building2, CheckCircle2, User, KeyRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import AuthPageLayout from '../../components/auth/AuthPageLayout';
import GoogleAuthButton from '../../components/auth/GoogleAuthButton';
import { authService } from '../../services/authService';

const passwordRule = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).+$/;

const accountSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(100, 'Name must be at most 100 characters'),
  email: z.string().trim().email('Enter a valid email address').max(254, 'Email must be at most 254 characters'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password must be at most 72 characters')
    .regex(passwordRule, 'Use uppercase and lowercase letters, a number, and a symbol'),
  phone: z.string().max(20, 'Phone must be at most 20 characters').optional(),
});
type AccountFormData = z.infer<typeof accountSchema>;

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

export default function RegisterPage() {
  const { register: registerUser, googleLogin, acceptStaffInviteByCode } = useAuth();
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
  const [showPasscode, setShowPasscode] = useState(false);
  const [serverError, setServerError] = useState('');

  // Tenant / Owner registration form
  const {
    register: registerAccount,
    handleSubmit: handleAccountSubmit,
    formState: { errors: accountErrors, isSubmitting: isAccountSubmitting },
  } = useForm<AccountFormData>({
    resolver: zodResolver(accountSchema),
  });

  // Manager / Maintenance Staff invite code form
  const {
    register: registerStaff,
    handleSubmit: handleStaffSubmit,
    watch: watchStaff,
    setValue: setStaffValue,
    formState: { errors: staffErrors, isSubmitting: isStaffSubmitting },
  } = useForm<StaffInviteFormData>({
    resolver: zodResolver(staffInviteSchema),
  });
  const staffEmail = watchStaff('email') ?? '';
  const [foundInvitePopup, setFoundInvitePopup] = useState<{
    role: string;
    propertyName: string;
    inviteCode?: string;
  } | null>(null);
  const [lookingUpInvite, setLookingUpInvite] = useState(false);

  async function handleLookupInvite(emailToCheck?: string) {
    const target = (emailToCheck ?? staffEmail).trim();
    if (!target || !target.includes('@')) return;
    setLookingUpInvite(true);
    try {
      const res = await authService.lookupStaffInvitation(target);
      if (res.found) {
        if (res.inviteCode) {
          setStaffValue('inviteCode', res.inviteCode, { shouldValidate: true });
        }
        setFoundInvitePopup({
          role: res.role ?? 'STAFF',
          propertyName: res.propertyName ?? 'Assigned Property',
          inviteCode: res.inviteCode,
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

  useEffect(() => {
    if (activeTab !== 'staff') return;
    const trimmed = staffEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setFoundInvitePopup(null);
      return;
    }
    const timer = setTimeout(() => {
      void handleLookupInvite(trimmed);
    }, 400);
    return () => clearTimeout(timer);
  }, [activeTab, staffEmail]);

  async function handleGoogleSuccess(idToken: string) {
    setServerError('');
    const targetRole = activeTab === 'owner' ? 'OWNER' : 'TENANT';
    try {
      await googleLogin(idToken, targetRole);
      navigate('/dashboard');
    } catch (err: unknown) {
      setServerError(extractApiError(err, 'We couldn\'t create your account with Google. Please try again.'));
    }
  }

  async function onAccountSubmit(data: AccountFormData) {
    setServerError('');
    const targetRole = activeTab === 'owner' ? 'OWNER' : 'TENANT';
    try {
      await registerUser({ ...data, role: targetRole });
      navigate('/dashboard');
    } catch (err: unknown) {
      setServerError(extractApiError(err, 'We couldn\'t create your account. Please try again.'));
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

      {activeTab !== 'staff' ? (
        <>
          {activeTab === 'owner' && (
            <div className="mb-4 rounded border border-[#dce3d8] bg-[#f4f7f2] p-3.5 text-xs text-[#344e56]">
              <p className="flex items-center gap-1.5 font-semibold text-[#172F3B]">
                <Building2 size={14} className="text-[#708268]" />
                Property Owner Account
              </p>
              <p className="mt-1 leading-5 text-[#52666b]">
                Create your own isolated Owner workspace to list properties, invite staff, and manage leases. Your portfolio starts empty, while tenants can browse available units across all owners.
              </p>
            </div>
          )}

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
              onSuccess={handleGoogleSuccess}
              onError={(msg) => setServerError(msg)}
              label={activeTab === 'owner' ? 'Sign up as Owner with Google' : 'Sign up with Google'}
            />
          </div>

          <div className="relative my-4 flex items-center justify-center">
            <div className="w-full border-t border-[#e2dfd5]" />
            <span className="absolute bg-white px-3 text-[11px] font-medium uppercase tracking-wider text-[#87918e]">
              or register with email
            </span>
          </div>

          <form onSubmit={handleAccountSubmit(onAccountSubmit)} noValidate className="space-y-3">
            <div>
              <label htmlFor="register-name" className="mb-1 block text-xs font-semibold text-[#344e56]">
                Full name
              </label>
              <input
                id="register-name"
                type="text"
                autoComplete="name"
                placeholder="Alex Johnson"
                aria-invalid={!!accountErrors.name}
                className={`${fieldClass} ${accountErrors.name ? 'border-red-400' : ''}`}
                {...registerAccount('name')}
              />
              {accountErrors.name && <p className="mt-1 text-xs text-red-700">{accountErrors.name.message}</p>}
            </div>

            <div>
              <label htmlFor="register-email" className="mb-1 block text-xs font-semibold text-[#344e56]">
                Email address
              </label>
              <input
                id="register-email"
                type="email"
                autoComplete="email"
                placeholder={activeTab === 'owner' ? 'owner@example.com' : 'you@example.com'}
                aria-invalid={!!accountErrors.email}
                className={`${fieldClass} ${accountErrors.email ? 'border-red-400' : ''}`}
                {...registerAccount('email')}
              />
              {accountErrors.email && <p className="mt-1 text-xs text-red-700">{accountErrors.email.message}</p>}
            </div>

            <div>
              <label htmlFor="register-phone" className="mb-1 block text-xs font-semibold text-[#344e56]">
                Phone <span className="font-normal text-[#87918e]">(optional)</span>
              </label>
              <input id="register-phone" type="tel" autoComplete="tel" placeholder="Phone number" className={fieldClass} {...registerAccount('phone')} />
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
                  aria-invalid={!!accountErrors.password}
                  className={`${fieldClass} pr-12 ${accountErrors.password ? 'border-red-400' : ''}`}
                  {...registerAccount('password')}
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
              {accountErrors.password && <p className="mt-1 text-xs text-red-700">{accountErrors.password.message}</p>}
            </div>

            <div className="flex items-center gap-2 rounded border border-[#e4e7e2] bg-[#f9faf7] px-3 py-2 text-xs text-[#526b4d]">
              <ShieldCheck size={16} className="shrink-0 text-[#708268]" />
              <span>A verification link will be sent to your email to verify your account.</span>
            </div>

            <button
              type="submit"
              disabled={isAccountSubmitting}
              className="mt-1 inline-flex h-11 w-full items-center justify-center bg-[#172F3B] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#284653] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isAccountSubmitting
                ? 'Creating account...'
                : activeTab === 'owner'
                  ? 'Create Owner Account'
                  : 'Create Account'}
            </button>
          </form>
        </>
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
                <strong>{foundInvitePopup.propertyName}</strong>
                {foundInvitePopup.inviteCode ? (
                  <>
                    {' '}&middot; Code: <strong className="font-mono">{foundInvitePopup.inviteCode}</strong>
                  </>
                ) : null}
                . Your invite code has been filled below&mdash;set your protection passcode and complete your profile.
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
