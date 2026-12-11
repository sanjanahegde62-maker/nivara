import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, Mail, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import AuthPageLayout from '../../components/auth/AuthPageLayout';
import GoogleAuthButton from '../../components/auth/GoogleAuthButton';
import { authService } from '../../services/authService';
import type { Role } from '../../types/api';

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
});
type FormData = z.infer<typeof schema>;

const fieldClass = 'w-full border border-[#d9ded9] bg-white px-3.5 py-3 text-sm text-[#172F3B] placeholder:text-[#9aa4a2] outline-none transition focus:border-[#708268] focus:ring-2 focus:ring-[#708268]/15';
const ROLES: Role[] = ['TENANT', 'OWNER', 'MANAGER', 'MAINTENANCE_STAFF'];
const roleLabel = (role: Role) => role.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

function extractLoginError(err: unknown, fallback: string): string {
  const axiosErr = err as {
    code?: string;
    response?: { data?: { message?: string } };
    request?: unknown;
  };
  if (axiosErr?.response?.data?.message) {
    return axiosErr.response.data.message;
  }
  if (axiosErr?.code === 'ECONNABORTED') {
    return 'The server took too long to respond (it may be waking up). Please try again.';
  }
  if (!axiosErr?.response && axiosErr?.request) {
    return 'Unable to reach the Nivara server. Please ensure the backend is running and try again.';
  }
  return fallback;
}

export default function LoginPage() {
  const { login, googleLogin, switchRole, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const roleParam = searchParams.get('role');
  const selectedRole = ROLES.includes(roleParam as Role) ? (roleParam as Role) : null;
  const invalidRoleParam = roleParam !== null && selectedRole === null;
  const verifiedNotice = searchParams.get('verified') === 'true';

  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState('');
  const [resendStatus, setResendStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [resendEmail, setResendEmail] = useState('');

  const { register, handleSubmit, getValues, formState: { errors, isSubmitting } } = useForm<FormData>({ resolver: zodResolver(schema) });

  async function handleGoogleSuccess(idToken: string) {
    setServerError('');
    if (invalidRoleParam) {
      setServerError('The selected workspace is invalid. Choose a role from the dashboard and try again.');
      return;
    }
    try {
      const authenticatedUser = await googleLogin(idToken, selectedRole ?? undefined);
      if (selectedRole) {
        if (!authenticatedUser.roles.includes(selectedRole)) {
          logout();
          setServerError(`This Google account does not have ${roleLabel(selectedRole)} access.`);
          return;
        }
        if (authenticatedUser.role !== selectedRole) {
          await switchRole(selectedRole);
        }
      }
      navigate('/dashboard');
    } catch (err: unknown) {
      logout();
      setServerError(extractLoginError(err, 'We couldn\'t sign you in with Google. Please try again.'));
    }
  }

  async function onSubmit(data: FormData) {
    setServerError('');
    setResendEmail(data.email);
    if (invalidRoleParam) {
      setServerError('The selected workspace is invalid. Choose a role from the dashboard and try again.');
      return;
    }
    try {
      const authenticatedUser = await login(data);
      if (selectedRole) {
        if (!authenticatedUser.roles.includes(selectedRole)) {
          logout();
          setServerError(`This account does not have ${roleLabel(selectedRole)} access.`);
          return;
        }
        if (authenticatedUser.role !== selectedRole) {
          await switchRole(selectedRole, data.email, data.password);
        }
      }
      navigate('/dashboard');
    } catch (err: unknown) {
      logout();
      setServerError(extractLoginError(err, 'We couldn\'t sign you in. Check your details and try again.'));
    }
  }

  async function handleResendVerification() {
    const emailToUse = resendEmail || getValues('email');
    if (!emailToUse) {
      setServerError('Please enter your email address to resend the verification link.');
      return;
    }
    setResendStatus('sending');
    try {
      await authService.resendVerification(emailToUse);
      setResendStatus('sent');
      setTimeout(() => setResendStatus('idle'), 8000);
    } catch (err: unknown) {
      setResendStatus('idle');
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Could not resend verification email. Please try again later.';
      setServerError(message);
    }
  }

  return (
    <AuthPageLayout
      eyebrow={selectedRole ? `${roleLabel(selectedRole)} workspace` : 'Welcome back'}
      title={selectedRole ? `${roleLabel(selectedRole)} Login` : 'Sign in to Nivara'}
      description={selectedRole ? `Sign in to continue to your ${roleLabel(selectedRole).toLowerCase()} workspace.` : 'Pick up where you left off and manage your home with ease.'}
      footer={<>New to Nivara? <Link to="/register" className="ml-1 font-semibold text-[#172F3B] underline decoration-[#a9b5a2] underline-offset-4 hover:text-[#708268]">Create an account</Link></>}
    >
      {verifiedNotice && (
        <div role="status" className="mb-5 flex items-center gap-2.5 border border-[#c1d9be] bg-[#f4f9f3] px-3.5 py-3 text-sm text-[#2e5b29]">
          <CheckCircle2 size={18} className="shrink-0 text-[#4c8b44]" />
          <span>Your email has been verified! Sign in with your password to continue.</span>
        </div>
      )}

      {serverError && (
        <div role="alert" className="mb-5 space-y-2 border border-[#e8c7be] bg-[#fff7f4] px-3.5 py-3 text-sm leading-5 text-[#8c3f32]">
          <p>{serverError}</p>
          {(serverError.toLowerCase().includes('verif') || serverError.toLowerCase().includes('not active')) && (
            <div className="pt-1">
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={resendStatus === 'sending'}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#172F3B] underline decoration-[#8c3f32] hover:text-[#708268]"
              >
                <Mail size={13} />
                {resendStatus === 'sending' ? 'Sending link…' : resendStatus === 'sent' ? 'Verification link sent!' : 'Resend verification email'}
              </button>
            </div>
          )}
          {serverError.toLowerCase().includes('google') && (
            <div className="pt-1">
              <Link
                to="/forgot-password"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#172F3B] underline decoration-[#8c3f32] hover:text-[#708268]"
              >
                Want to sign in with a password instead? Set a password via Forgot Password
              </Link>
            </div>
          )}
        </div>
      )}

      {resendStatus === 'sent' && (
        <div role="status" className="mb-5 flex items-center gap-2.5 border border-[#c1d9be] bg-[#f4f9f3] px-3.5 py-3 text-sm text-[#2e5b29]">
          <CheckCircle2 size={18} className="shrink-0 text-[#4c8b44]" />
          <span>A fresh verification link has been sent to your email. Check your inbox.</span>
        </div>
      )}

      {/* Quora-inspired terms agreement notice */}
      <p className="mb-3.5 text-xs leading-5 text-[#738280]">
        By continuing you indicate that you agree to Nivara’s{' '}
        <span className="cursor-pointer text-[#172F3B] underline decoration-[#a9b5a2] underline-offset-2 hover:text-[#708268]">Terms of Service</span>{' '}
        and{' '}
        <span className="cursor-pointer text-[#172F3B] underline decoration-[#a9b5a2] underline-offset-2 hover:text-[#708268]">Privacy Policy</span>.
      </p>

      {/* Google Sign-In button */}
      <div className="mb-5">
        <GoogleAuthButton
          onSuccess={handleGoogleSuccess}
          onError={(msg) => setServerError(msg)}
          label={selectedRole ? `Continue with Google as ${roleLabel(selectedRole)}` : 'Continue with Google'}
        />
      </div>

      {/* Divider */}
      <div className="relative my-5 flex items-center justify-center">
        <div className="w-full border-t border-[#e2dfd5]" />
        <span className="absolute bg-white px-3 text-[11px] font-medium uppercase tracking-wider text-[#87918e]">
          or sign in with email
        </span>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div>
          <label htmlFor="login-email" className="mb-1.5 block text-xs font-semibold text-[#344e56]">Email address</label>
          <input id="login-email" type="email" autoComplete="email" placeholder="you@example.com" aria-invalid={!!errors.email} aria-describedby={errors.email ? 'login-email-error' : undefined} className={`${fieldClass} ${errors.email ? 'border-red-400 focus:border-red-500 focus:ring-red-500/10' : ''}`} {...register('email')} />
          {errors.email && <p id="login-email-error" className="mt-1.5 text-xs text-red-700">{errors.email.message}</p>}
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="login-password" className="text-xs font-semibold text-[#344e56]">Password</label>
            <Link to="/forgot-password" className="text-xs font-semibold text-[#708268] underline decoration-[#708268]/40 underline-offset-2 transition hover:text-[#172F3B]">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input id="login-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" aria-invalid={!!errors.password} aria-describedby={errors.password ? 'login-password-error' : undefined} className={`${fieldClass} pr-12 ${errors.password ? 'border-red-400 focus:border-red-500 focus:ring-red-500/10' : ''}`} {...register('password')} />
            <button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[#74817f] transition hover:text-[#172F3B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#708268]">{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
          </div>
          {errors.password && <p id="login-password-error" className="mt-1.5 text-xs text-red-700">{errors.password.message}</p>}
        </div>

        <button type="submit" disabled={isSubmitting} className="inline-flex h-12 w-full items-center justify-center bg-[#172F3B] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#284653] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#708268] disabled:cursor-not-allowed disabled:opacity-60">{isSubmitting ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </AuthPageLayout>
  );
}
