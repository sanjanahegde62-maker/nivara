import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, AlertCircle, Loader2, ArrowRight, Mail } from 'lucide-react';
import AuthPageLayout from '../../components/auth/AuthPageLayout';
import { authService } from '../../services/authService';
import { useAuth } from '../../context/AuthContext';

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const navigate = useNavigate();
  const { isAuthenticated, refreshProfile } = useAuth();

  const [status, setStatus] = useState<'verifying' | 'success' | 'error' | 'idle'>(
    token ? 'verifying' : 'idle'
  );
  const [errorMessage, setErrorMessage] = useState('');
  const [resendEmail, setResendEmail] = useState('');
  const [resendStatus, setResendStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [resendFeedback, setResendFeedback] = useState('');

  useEffect(() => {
    if (!token) return;

    let isMounted = true;
    authService
      .verifyEmail(token)
      .then(async () => {
        if (!isMounted) return;
        setStatus('success');
        if (isAuthenticated) {
          try {
            await refreshProfile();
          } catch {
            // Profile refresh silent
          }
        }
      })
      .catch((err: unknown) => {
        if (!isMounted) return;
        setStatus('error');
        const message =
          (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
          'This verification link is invalid or has expired.';
        setErrorMessage(message);
      });

    return () => {
      isMounted = false;
    };
  }, [token, isAuthenticated, refreshProfile]);

  async function handleResend(e: React.FormEvent) {
    e.preventDefault();
    if (!resendEmail.trim()) {
      setResendFeedback('Please enter your email address.');
      return;
    }

    setResendStatus('sending');
    setResendFeedback('');
    try {
      const res = await authService.resendVerification(resendEmail.trim());
      setResendStatus('sent');
      setResendFeedback(res.message);
    } catch (err: unknown) {
      setResendStatus('idle');
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Could not send verification email. Please try again.';
      setResendFeedback(message);
    }
  }

  return (
    <AuthPageLayout
      eyebrow="Account confirmation"
      title="Verify your email"
      description="Keep your Nivara account secure with a verified email address."
      footer={
        <>
          Ready to sign in?{' '}
          <Link
            to="/login"
            className="ml-1 font-semibold text-[#172F3B] underline decoration-[#a9b5a2] underline-offset-4 hover:text-[#708268]"
          >
            Sign in
          </Link>
        </>
      }
    >
      {status === 'verifying' && (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <Loader2 className="h-10 w-10 animate-spin text-[#708268]" />
          <p className="mt-4 text-base font-semibold text-[#172F3B]">Verifying your email address…</p>
          <p className="mt-1 text-sm text-[#738280]">Please wait while we confirm your security token.</p>
        </div>
      )}

      {status === 'success' && (
        <div className="space-y-6">
          <div className="flex items-start gap-3 rounded border border-[#c1d9be] bg-[#f4f9f3] p-4 text-[#2e5b29]">
            <CheckCircle2 size={24} className="shrink-0 text-[#4c8b44]" />
            <div>
              <h2 className="text-base font-semibold text-[#172F3B]">Email verified successfully!</h2>
              <p className="mt-1 text-sm text-[#3b5e36]">
                Your email address is now confirmed. You have full access to all Nivara features.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate(isAuthenticated ? '/dashboard' : '/login?verified=true')}
            className="inline-flex h-12 w-full items-center justify-center gap-2 bg-[#172F3B] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#284653] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#708268]"
          >
            <span>{isAuthenticated ? 'Go to Dashboard' : 'Sign in to Nivara'}</span>
            <ArrowRight size={16} />
          </button>
        </div>
      )}

      {(status === 'error' || status === 'idle') && (
        <div className="space-y-6">
          {status === 'error' && (
            <div role="alert" className="flex items-start gap-3 rounded border border-[#e8c7be] bg-[#fff7f4] p-4 text-[#8c3f32]">
              <AlertCircle size={22} className="shrink-0 text-[#c24e3d]" />
              <div>
                <h2 className="text-sm font-semibold text-[#8c3f32]">Verification Unsuccessful</h2>
                <p className="mt-0.5 text-sm leading-5">{errorMessage}</p>
              </div>
            </div>
          )}

          <div className="border border-[#e7e3d9] bg-[#FAF9F5] p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[#172F3B]">
              <Mail size={16} className="text-[#708268]" />
              <span>Request a new verification email</span>
            </h3>
            <p className="mt-1 text-xs leading-5 text-[#68777a]">
              Enter the email address associated with your Nivara account and we will send you a fresh verification link.
            </p>

            <form onSubmit={handleResend} className="mt-4 space-y-3">
              <input
                type="email"
                required
                value={resendEmail}
                onChange={(e) => setResendEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full border border-[#d9ded9] bg-white px-3.5 py-2.5 text-sm text-[#172F3B] placeholder:text-[#9aa4a2] outline-none transition focus:border-[#708268] focus:ring-2 focus:ring-[#708268]/15"
              />

              {resendFeedback && (
                <p
                  className={`text-xs ${
                    resendStatus === 'sent' ? 'text-[#3b5e36]' : 'text-[#8c3f32]'
                  }`}
                >
                  {resendFeedback}
                </p>
              )}

              <button
                type="submit"
                disabled={resendStatus === 'sending'}
                className="inline-flex h-11 w-full items-center justify-center bg-[#172F3B] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#284653] disabled:opacity-60"
              >
                {resendStatus === 'sending' ? 'Sending link…' : 'Send verification link'}
              </button>
            </form>
          </div>
        </div>
      )}
    </AuthPageLayout>
  );
}
