import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, CheckCircle2, AlertCircle, Check, X } from 'lucide-react';
import AuthPageLayout from '../../components/auth/AuthPageLayout';
import { authService } from '../../services/authService';

const schema = z
  .object({
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(72, 'Password must be at most 72 characters')
      .regex(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).+$/,
        'Must contain uppercase, lowercase, digit, and symbol'
      ),
    confirmPassword: z.string().min(1, 'Confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type FormData = z.infer<typeof schema>;

const fieldClass = 'w-full border border-[#d9ded9] bg-white px-3.5 py-3 text-sm text-[#172F3B] placeholder:text-[#9aa4a2] outline-none transition focus:border-[#708268] focus:ring-2 focus:ring-[#708268]/15';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const watchedPassword = watch('password', '');

  const rules = [
    { label: 'At least 8 characters', met: watchedPassword.length >= 8 },
    { label: 'Lowercase letter (a-z)', met: /[a-z]/.test(watchedPassword) },
    { label: 'Uppercase letter (A-Z)', met: /[A-Z]/.test(watchedPassword) },
    { label: 'Number (0-9)', met: /\d/.test(watchedPassword) },
    { label: 'Special symbol (!@#$%^&*)', met: /[^A-Za-z0-9\s]/.test(watchedPassword) },
  ];

  async function onSubmit(data: FormData) {
    if (!token) {
      setServerError('Missing reset token. Please request a new password reset link.');
      return;
    }

    setServerError('');
    try {
      await authService.resetPassword({
        token,
        newPassword: data.password,
      });
      setIsSuccess(true);
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Failed to reset password. The link may have expired or was already used.';
      setServerError(message);
    }
  }

  if (!token) {
    return (
      <AuthPageLayout
        eyebrow="Security Alert"
        title="Invalid reset link"
        description="The password reset link is invalid or incomplete."
        footer={
          <Link
            to="/login"
            className="font-semibold text-[#172F3B] underline decoration-[#a9b5a2] underline-offset-4 hover:text-[#708268]"
          >
            Back to sign in
          </Link>
        }
      >
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded border border-[#e8c7be] bg-[#fff7f4] p-4 text-[#8c3f32]">
            <AlertCircle size={22} className="shrink-0 text-[#c24e3d]" />
            <div>
              <h2 className="text-sm font-semibold text-[#8c3f32]">No token provided</h2>
              <p className="mt-1 text-sm leading-5">
                We couldn’t find a reset token in the link you followed. Please request a new password reset link.
              </p>
            </div>
          </div>

          <Link
            to="/forgot-password"
            className="inline-flex h-11 w-full items-center justify-center bg-[#172F3B] px-4 text-xs font-semibold text-white transition hover:bg-[#284653]"
          >
            Request password reset
          </Link>
        </div>
      </AuthPageLayout>
    );
  }

  return (
    <AuthPageLayout
      eyebrow="Account Security"
      title="Create new password"
      description="Choose a strong, memorable password to secure your Nivara account."
      footer={
        <Link
          to="/login"
          className="font-semibold text-[#172F3B] underline decoration-[#a9b5a2] underline-offset-4 hover:text-[#708268]"
        >
          Back to sign in
        </Link>
      }
    >
      {isSuccess ? (
        <div className="space-y-6">
          <div className="flex items-start gap-3 rounded border border-[#c1d9be] bg-[#f4f9f3] p-4 text-[#2e5b29]">
            <CheckCircle2 size={24} className="shrink-0 text-[#4c8b44]" />
            <div>
              <h2 className="text-base font-semibold text-[#172F3B]">Password updated!</h2>
              <p className="mt-1 text-sm text-[#3b5e36]">
                Your password has been reset successfully. You can now sign in using your new credentials.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/login')}
            className="inline-flex h-12 w-full items-center justify-center bg-[#172F3B] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#284653]"
          >
            Sign in with new password
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          {serverError && (
            <div role="alert" className="border border-[#e8c7be] bg-[#fff7f4] px-3.5 py-3 text-sm leading-5 text-[#8c3f32]">
              <p>{serverError}</p>
              <div className="mt-2">
                <Link
                  to="/forgot-password"
                  className="text-xs font-semibold underline decoration-[#8c3f32] hover:text-[#172F3B]"
                >
                  Request a new reset link
                </Link>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="new-password" className="mb-1.5 block text-xs font-semibold text-[#344e56]">
              New password
            </label>
            <div className="relative">
              <input
                id="new-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Enter new password"
                aria-invalid={!!errors.password}
                aria-describedby={errors.password ? 'new-password-error' : undefined}
                className={`${fieldClass} pr-12 ${errors.password ? 'border-red-400' : ''}`}
                {...register('password')}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[#74817f] hover:text-[#172F3B]"
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {errors.password && (
              <p id="new-password-error" className="mt-1.5 text-xs text-red-700">
                {errors.password.message}
              </p>
            )}
          </div>

          {/* Password strength checklist */}
          <div className="rounded border border-[#e8e6dc] bg-[#fdfcf9] p-3 text-xs">
            <p className="mb-2 font-semibold text-[#344e56]">Password requirements:</p>
            <div className="grid grid-cols-1 gap-1 text-[11px] sm:grid-cols-2">
              {rules.map((rule) => (
                <div key={rule.label} className="flex items-center gap-1.5">
                  {rule.met ? (
                    <Check size={13} className="text-[#526b4d]" />
                  ) : (
                    <X size={13} className="text-[#a5b0ad]" />
                  )}
                  <span className={rule.met ? 'font-medium text-[#2d493a]' : 'text-[#87918e]'}>
                    {rule.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="confirm-password" className="mb-1.5 block text-xs font-semibold text-[#344e56]">
              Confirm new password
            </label>
            <div className="relative">
              <input
                id="confirm-password"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Confirm new password"
                aria-invalid={!!errors.confirmPassword}
                aria-describedby={errors.confirmPassword ? 'confirm-password-error' : undefined}
                className={`${fieldClass} pr-12 ${errors.confirmPassword ? 'border-red-400' : ''}`}
                {...register('confirmPassword')}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((v) => !v)}
                aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[#74817f] hover:text-[#172F3B]"
              >
                {showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {errors.confirmPassword && (
              <p id="confirm-password-error" className="mt-1.5 text-xs text-red-700">
                {errors.confirmPassword.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex h-12 w-full items-center justify-center bg-[#172F3B] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#284653] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#708268] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? 'Updating password…' : 'Reset password'}
          </button>
        </form>
      )}
    </AuthPageLayout>
  );
}
