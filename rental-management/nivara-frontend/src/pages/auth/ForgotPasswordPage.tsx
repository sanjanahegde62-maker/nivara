import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail, CheckCircle2, ArrowLeft } from 'lucide-react';
import AuthPageLayout from '../../components/auth/AuthPageLayout';
import { authService } from '../../services/authService';

const schema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});
type FormData = z.infer<typeof schema>;

const fieldClass = 'w-full border border-[#d9ded9] bg-white px-3.5 py-3 text-sm text-[#172F3B] placeholder:text-[#9aa4a2] outline-none transition focus:border-[#708268] focus:ring-2 focus:ring-[#708268]/15';

export default function ForgotPasswordPage() {
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [devResetUrl, setDevResetUrl] = useState<string | null>(null);
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  async function onSubmit(data: FormData) {
    setServerError('');
    setDevResetUrl(null);
    try {
      await authService.forgotPassword(data.email);
      setSubmittedEmail(data.email);
      try {
        const preview = await authService.getDevEmailPreview(data.email);
        if (preview?.actionUrl) {
          setDevResetUrl(preview.actionUrl);
        }
      } catch {
        // 404 in production or when SMTP delivery is enabled — intentionally ignored
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } }; request?: unknown };
      const message =
        axiosErr?.response?.data?.message ??
        (!axiosErr?.response && axiosErr?.request
          ? 'Unable to reach the Nivara server. Please ensure the backend is running and try again.'
          : 'We could not process your password reset request. Please try again.');
      setServerError(message);
    }
  }

  return (
    <AuthPageLayout
      eyebrow="Account Recovery"
      title="Forgot password?"
      description="Enter your email and we'll send you instructions to reset your password."
      footer={
        <div className="flex items-center gap-1.5">
          <ArrowLeft size={16} className="text-[#68777a]" />
          <Link
            to="/login"
            className="font-semibold text-[#172F3B] underline decoration-[#a9b5a2] underline-offset-4 hover:text-[#708268]"
          >
            Back to sign in
          </Link>
        </div>
      }
    >
      {submittedEmail ? (
        <div className="space-y-6">
          <div className="flex items-start gap-3 rounded border border-[#c1d9be] bg-[#f4f9f3] p-4 text-[#2e5b29]">
            <CheckCircle2 size={24} className="shrink-0 text-[#4c8b44]" />
            <div>
              <h2 className="text-base font-semibold text-[#172F3B]">Check your inbox</h2>
              <p className="mt-1 text-sm text-[#3b5e36]">
                If an account exists for <strong className="text-[#172F3B]">{submittedEmail}</strong>, we have sent instructions to reset your password.
              </p>
            </div>
          </div>

          <div className="border-t border-[#ece9e1] pt-4 text-xs leading-5 text-[#738280]">
            <p>
              Didn’t receive the email? Make sure to check your spam or junk folder, or wait 60 seconds before trying again.
            </p>
          </div>

          {devResetUrl && (
            <div className="rounded border border-[#d6e3d2] bg-[#f4f7f2] p-3 text-xs text-[#3b5437]">
              <p className="font-semibold">Local Dev Mode (SMTP disabled)</p>
              <a
                href={devResetUrl}
                className="mt-1 inline-block font-semibold text-[#172F3B] underline underline-offset-4 hover:text-[#708268]"
              >
                Open Password Reset Link
              </a>
            </div>
          )}

          <button
            type="button"
            onClick={() => setSubmittedEmail(null)}
            className="inline-flex h-11 w-full items-center justify-center border border-[#d9ded9] bg-white px-4 text-xs font-semibold text-[#172F3B] transition hover:bg-[#FAF9F5]"
          >
            Try another email address
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
          {serverError && (
            <div role="alert" className="border border-[#e8c7be] bg-[#fff7f4] px-3.5 py-3 text-sm leading-5 text-[#8c3f32]">
              {serverError}
            </div>
          )}

          <div>
            <label htmlFor="reset-email" className="mb-1.5 block text-xs font-semibold text-[#344e56]">
              Email address
            </label>
            <div className="relative">
              <input
                id="reset-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                aria-invalid={!!errors.email}
                aria-describedby={errors.email ? 'reset-email-error' : undefined}
                className={`${fieldClass} pl-10 ${errors.email ? 'border-red-400 focus:border-red-500' : ''}`}
                {...register('email')}
              />
              <Mail size={16} className="absolute left-3.5 top-3.5 text-[#9aa4a2]" />
            </div>
            {errors.email && (
              <p id="reset-email-error" className="mt-1.5 text-xs text-red-700">
                {errors.email.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex h-12 w-full items-center justify-center bg-[#172F3B] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#284653] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#708268] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? 'Sending instructions…' : 'Send reset instructions'}
          </button>
        </form>
      )}
    </AuthPageLayout>
  );
}
