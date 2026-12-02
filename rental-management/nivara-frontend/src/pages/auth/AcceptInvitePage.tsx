import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ShieldCheck, Eye, EyeOff, CheckCircle2, KeyRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import AuthPageLayout from '../../components/auth/AuthPageLayout';
import { authService } from '../../services/authService';

const schema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(100, 'Name must be at most 100 characters'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(72, 'Password must be at most 72 characters')
    .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).+$/, 'Use uppercase and lowercase letters, a number, and a symbol'),
  confirmPassword: z.string(),
  phone: z.string().max(20, 'Phone must be at most 20 characters').optional(),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});
type FormData = z.infer<typeof schema>;

const fieldClass = 'w-full border border-[#d9ded9] bg-white px-3.5 py-2.5 text-sm text-[#172F3B] placeholder:text-[#9aa4a2] outline-none transition focus:border-[#708268] focus:ring-2 focus:ring-[#708268]/15';

export default function AcceptInvitePage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const { applyProfile } = useAuth();
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [inviteInfo, setInviteInfo] = useState<{
    inviteCode?: string;
    email?: string;
    role?: string;
    propertyName?: string;
  } | null>(null);

  useEffect(() => {
    if (!token) return;
    authService
      .lookupStaffInvitationByToken(token)
      .then((res) => {
        if (res.found) {
          setInviteInfo({
            inviteCode: res.inviteCode,
            email: res.email,
            role: res.role,
            propertyName: res.propertyName,
          });
          if (res.used) {
            setServerError('This invitation has already been accepted.');
          } else if (res.expired) {
            setServerError('This invitation has expired. Please request a new one from the property owner.');
          }
        }
      })
      .catch(() => {
        // ignore if backend not reachable
      });
  }, [token]);

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  async function onSubmit(data: FormData) {
    if (!token) {
      setServerError('Missing invitation token. Please check the link from your invitation email.');
      return;
    }
    setServerError('');
    try {
      const authUser = await authService.acceptStaffInvitation({
        token,
        name: data.name,
        password: data.password,
        phone: data.phone,
      });

      localStorage.setItem('nivara_token', authUser.token);
      localStorage.setItem('nivara_user', JSON.stringify(authUser));
      applyProfile({ ...authUser, phone: authUser.phone ?? null, emailVerified: !!authUser.emailVerified });

      setIsSuccess(true);
      setTimeout(() => {
        navigate('/dashboard');
      }, 1500);
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Failed to accept invitation. The invitation may be expired or already used.';
      setServerError(message);
    }
  }

  if (!token) {
    return (
      <AuthPageLayout
        eyebrow="Staff Invitation"
        title="Invalid Invitation Link"
        description="This invitation link is missing a required security token."
        footer={<Link to="/login" className="font-semibold text-[#172F3B] underline hover:text-[#708268]">Go to sign in</Link>}
      >
        <div className="rounded border border-[#e8c7be] bg-[#fff7f4] p-4 text-sm text-[#8c3f32]">
          Please use the exact link provided by the property owner to activate your account.
        </div>
      </AuthPageLayout>
    );
  }

  return (
    <AuthPageLayout
      eyebrow="Team Invitation"
      title="Join the property team"
      description="You have been invited to manage operations on Nivara. Set up your password to activate your access."
      footer={<>Already have an account? <Link to="/login" className="ml-1 font-semibold text-[#172F3B] underline decoration-[#a9b5a2] underline-offset-4 hover:text-[#708268]">Sign in</Link></>}
    >
      {serverError && <p role="alert" className="mb-4 border border-[#e8c7be] bg-[#fff7f4] px-3.5 py-3 text-sm leading-5 text-[#8c3f32]">{serverError}</p>}

      {inviteInfo && !isSuccess && (
        <div className="mb-4 rounded border border-[#dce3d8] bg-[#f4f7f2] p-3.5 text-xs text-[#344e56]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#172F3B] flex items-center gap-1.5">
              <KeyRound size={14} className="text-[#708268]" />
              Your Assigned Invite Code
            </span>
            {inviteInfo.inviteCode && (
              <span className="rounded border border-[#cbe0c6] bg-white px-2.5 py-0.5 font-mono text-xs font-bold tracking-wider text-[#172F3B] select-all">
                {inviteInfo.inviteCode}
              </span>
            )}
          </div>
          <p className="mt-1.5 text-[11px] text-[#52666b]">
            {inviteInfo.role ? <>Role: <strong>{inviteInfo.role.replace('_', ' ')}</strong></> : null}
            {inviteInfo.propertyName ? <> · Property: <strong>{inviteInfo.propertyName}</strong></> : null}
            {inviteInfo.email ? <> · Email: <strong>{inviteInfo.email}</strong></> : null}
          </p>
        </div>
      )}

      {isSuccess ? (
        <div className="rounded border border-[#d6e3d2] bg-[#f4f7f2] p-6 text-center">
          <CheckCircle2 size={36} className="mx-auto mb-2 text-[#567a4d]" />
          <h3 className="font-display text-base font-semibold text-[#1f372a]">Account Activated</h3>
          <p className="mt-1.5 text-xs text-[#495b45]">
            Your account is set up and your workspace is ready. Redirecting to your dashboard…
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-3">
          <div>
            <label htmlFor="invite-name" className="mb-1 block text-xs font-semibold text-[#344e56]">Full name</label>
            <input id="invite-name" type="text" placeholder="Your full name" aria-invalid={!!errors.name} className={`${fieldClass} ${errors.name ? 'border-red-400' : ''}`} {...register('name')} />
            {errors.name && <p className="mt-1 text-xs text-red-700">{errors.name.message}</p>}
          </div>

          <div>
            <label htmlFor="invite-phone" className="mb-1 block text-xs font-semibold text-[#344e56]">Phone <span className="font-normal text-[#87918e]">(optional)</span></label>
            <input id="invite-phone" type="tel" placeholder="Phone number" className={fieldClass} {...register('phone')} />
          </div>

          <div>
            <label htmlFor="invite-password" className="mb-1 block text-xs font-semibold text-[#344e56]">Create password</label>
            <div className="relative">
              <input id="invite-password" type={showPassword ? 'text' : 'password'} placeholder="At least 8 characters" aria-invalid={!!errors.password} className={`${fieldClass} pr-12 ${errors.password ? 'border-red-400' : ''}`} {...register('password')} />
              <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[#74817f] transition hover:text-[#172F3B]">{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
            </div>
            {errors.password && <p className="mt-1 text-xs text-red-700">{errors.password.message}</p>}
          </div>

          <div>
            <label htmlFor="invite-confirm-password" className="mb-1 block text-xs font-semibold text-[#344e56]">Confirm password</label>
            <input id="invite-confirm-password" type={showPassword ? 'text' : 'password'} placeholder="Re-enter password" aria-invalid={!!errors.confirmPassword} className={`${fieldClass} ${errors.confirmPassword ? 'border-red-400' : ''}`} {...register('confirmPassword')} />
            {errors.confirmPassword && <p className="mt-1 text-xs text-red-700">{errors.confirmPassword.message}</p>}
          </div>

          <div className="flex items-center gap-2 rounded border border-[#e4e7e2] bg-[#f9faf7] px-3 py-2 text-xs text-[#526b4d]">
            <ShieldCheck size={16} className="shrink-0 text-[#708268]" />
            <span>This single-use invitation secures property access exclusively for you.</span>
          </div>

          <button type="submit" disabled={isSubmitting} className="mt-1 inline-flex h-11 w-full items-center justify-center bg-[#172F3B] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#284653] disabled:cursor-not-allowed disabled:opacity-60">{isSubmitting ? 'Activating account…' : 'Activate & Enter Dashboard'}</button>
        </form>
      )}
    </AuthPageLayout>
  );
}
