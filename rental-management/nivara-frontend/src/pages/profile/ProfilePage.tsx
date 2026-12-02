import { useEffect, useState } from 'react';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Building2, Check, Eye, EyeOff, KeyRound, LoaderCircle, RefreshCw, ShieldCheck, UserRound } from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import SaveToggle, { type ButtonStatus } from '../../components/ui/SaveToggle';
import { authService } from '../../services/authService';
import { userService } from '../../services/userService';
import { useAuth } from '../../context/AuthContext';
import type { OwnerOnboardingResponse, ProfileUpdateRequest, Role, UserProfileResponse } from '../../types/api';

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(100, 'Name must be 100 characters or fewer'),
  phone: z.string().trim().max(20, 'Phone must be 20 characters or fewer'),
});
type ProfileForm = z.infer<typeof profileSchema>;

const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password'),
  newPassword: z.string().min(8, 'Use at least 8 characters'),
  confirmPassword: z.string().min(1, 'Confirm your new password'),
}).refine((values) => values.newPassword === values.confirmPassword, {
  path: ['confirmPassword'], message: 'Passwords do not match',
});
type PasswordForm = z.infer<typeof passwordSchema>;

const inputClass = 'mt-1.5 w-full border border-[#d9ded9] bg-white px-3.5 py-2.5 text-sm text-[#172F3B] outline-none transition placeholder:text-[#9aa4a2] focus:border-[#708268] focus:ring-2 focus:ring-[#708268]/15';

function roleName(role: Role) { return role.toLowerCase().replaceAll('_', ' '); }
function errorMessage(error: unknown, fallback: string) {
  return (error as { response?: { data?: { message?: string } } })?.response?.data?.message ?? fallback;
}

export default function ProfilePage() {
  const { user, refreshProfile, applyProfile } = useAuth();
  const [profile, setProfile] = useState<UserProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');
  const [profileSaveStatus, setProfileSaveStatus] = useState<ButtonStatus>('idle');
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [passwordSaveStatus, setPasswordSaveStatus] = useState<ButtonStatus>('idle');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);

  const profileForm = useForm<ProfileForm>({ resolver: zodResolver(profileSchema), defaultValues: { name: '', phone: '' } });
  const passwordForm = useForm<PasswordForm>({ resolver: zodResolver(passwordSchema) });

  async function loadProfile() {
    setLoading(true);
    setLoadError('');
    try {
      const result = await refreshProfile();
      setProfile(result);
      profileForm.reset({ name: result.name, phone: result.phone ?? '' });
    } catch (error) {
      setLoadError(errorMessage(error, 'We could not load your profile. Check your connection and try again.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadProfile(); }, []);

  const isDirty = profileForm.formState.isDirty;
  const effectiveSaveStatus = isDirty && profileSaveStatus === 'saved' ? 'idle' : profileSaveStatus;

  async function saveProfile(values: ProfileForm) {
    setProfileError('');
    setProfileSuccess('');
    setProfileSaveStatus('loading');
    const payload: ProfileUpdateRequest = { name: values.name, phone: values.phone || null };
    try {
      const updated = await userService.updateProfile(payload);
      setProfile(updated);
      applyProfile(updated);
      profileForm.reset({ name: updated.name, phone: updated.phone ?? '' });
      setProfileSuccess('Your profile details have been saved.');
      setProfileSaveStatus('success');
    } catch (error) {
      setProfileSaveStatus('idle');
      setProfileError(errorMessage(error, 'We could not save your changes. Please try again.'));
    }
  }

  const isPasswordDirty = passwordForm.formState.isDirty;
  const effectivePasswordSaveStatus =
    isPasswordDirty && passwordSaveStatus === 'saved' ? 'idle' : passwordSaveStatus;

  async function changePassword(values: PasswordForm) {
    setPasswordError('');
    setPasswordSuccess('');
    setPasswordSaveStatus('loading');
    try {
      await authService.changePassword({ currentPassword: values.currentPassword, newPassword: values.newPassword });
      passwordForm.reset({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordSuccess('Your password has been changed.');
      setPasswordSaveStatus('success');
    } catch (error) {
      setPasswordSaveStatus('idle');
      setPasswordError(errorMessage(error, 'We could not change your password. Please try again.'));
    }
  }

  const initials = (profile?.name ?? user?.name ?? '?').trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  const assignedRoles = profile?.roles?.length ? profile.roles : user?.roles ?? (user ? [user.role] : []);
  const canApplyAsOwner = !assignedRoles.includes('OWNER') && !assignedRoles.includes('ADMIN');

  const [myOwnerApps, setMyOwnerApps] = useState<OwnerOnboardingResponse[]>([]);
  const [businessName, setBusinessName] = useState('');
  const [propertyCount, setPropertyCount] = useState(1);
  const [ownerNotes, setOwnerNotes] = useState('');
  const [applyingOwner, setApplyingOwner] = useState(false);
  const [ownerAppError, setOwnerAppError] = useState('');
  const [ownerAppNotice, setOwnerAppNotice] = useState('');

  useEffect(() => {
    if (!profile || !canApplyAsOwner) return;
    authService.getMyOwnerApplications().then(setMyOwnerApps).catch(() => {});
  }, [profile, canApplyAsOwner]);

  async function submitOwnerApplication(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setApplyingOwner(true);
    setOwnerAppError('');
    setOwnerAppNotice('');
    try {
      const created = await authService.applyForOwner({
        name: profile.name,
        email: profile.email,
        phone: profile.phone ?? undefined,
        businessName: businessName.trim() || undefined,
        propertyCount,
        notes: ownerNotes.trim() || undefined,
      });
      setMyOwnerApps((prev) => [created, ...prev]);
      setBusinessName('');
      setOwnerNotes('');
      setOwnerAppNotice('Your owner application has been submitted for platform admin review.');
    } catch (err) {
      setOwnerAppError(errorMessage(err, 'Could not submit owner application.'));
    } finally {
      setApplyingOwner(false);
    }
  }

  return (
    <>
      <PageHeader title="Your profile" description="Manage your personal details, account security and Nivara workspaces." />

      {loading ? (
        <div className="flex min-h-48 items-center justify-center gap-3 border border-[#e5e3dc] bg-white text-sm text-[#74817f]" role="status"><LoaderCircle className="animate-spin" size={18} />Loading your profile…</div>
      ) : loadError ? (
        <div className="border border-[#e8c7be] bg-[#fff7f4] p-5 text-sm text-[#8c3f32]" role="alert"><p>{loadError}</p><button type="button" onClick={() => void loadProfile()} className="mt-3 inline-flex items-center gap-2 font-semibold underline underline-offset-4"><RefreshCw size={14} /> Try again</button></div>
      ) : profile ? (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(330px,.8fr)]">
          <section className="border border-[#e5e3dc] bg-white">
            <div className="flex flex-wrap items-center gap-4 border-b border-[#eceae4] bg-[#faf9f5] px-5 py-5 sm:px-7">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#e8ede4] font-display text-lg font-semibold uppercase text-[#536b4c]" aria-label={`Profile initials ${initials}`}>{initials}</div>
              <div className="min-w-0 flex-1"><p className="font-display text-xl text-[#172F3B]">{profile.name}</p><p className="mt-1 truncate text-sm text-[#738080]">{profile.email}</p></div>
              <span className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-[11px] font-medium ${profile.emailVerified ? 'border-[#d5e0d0] bg-[#eef3eb] text-[#526b4b]' : 'border-[#eadfc9] bg-[#faf5e9] text-[#806c43]'}`}><ShieldCheck size={13} />{profile.emailVerified ? 'Email verified' : 'Email not verified'}</span>
            </div>

            <form onSubmit={profileForm.handleSubmit(saveProfile)} noValidate className="space-y-5 p-5 sm:p-7">
              <div>
                <h2 className="font-display text-xl text-[#172F3B]">Personal details</h2>
                <p className="mt-1 text-xs leading-5 text-[#738080]">Your email is used to sign in and cannot be changed here.</p>
              </div>
              <div>
                <label htmlFor="profile-name" className="text-xs font-semibold text-[#344e56]">Full name</label>
                <input id="profile-name" autoComplete="name" aria-invalid={!!profileForm.formState.errors.name} aria-describedby={profileForm.formState.errors.name ? 'profile-name-error' : undefined} className={inputClass} {...profileForm.register('name')} />
                {profileForm.formState.errors.name && <p id="profile-name-error" className="mt-1 text-xs text-red-700">{profileForm.formState.errors.name.message}</p>}
              </div>
              <div>
                <label htmlFor="profile-email" className="text-xs font-semibold text-[#344e56]">Email address</label>
                <input id="profile-email" type="email" value={profile.email} readOnly className={`${inputClass} cursor-not-allowed bg-[#f8f8f4] text-[#738080]`} />
              </div>
              <div>
                <label htmlFor="profile-phone" className="text-xs font-semibold text-[#344e56]">Phone number</label>
                <input id="profile-phone" type="tel" autoComplete="tel" placeholder="Add a phone number" aria-invalid={!!profileForm.formState.errors.phone} aria-describedby={profileForm.formState.errors.phone ? 'profile-phone-error' : undefined} className={inputClass} {...profileForm.register('phone')} />
                {profileForm.formState.errors.phone && <p id="profile-phone-error" className="mt-1 text-xs text-red-700">{profileForm.formState.errors.phone.message}</p>}
              </div>
              {profileError && <p role="alert" className="border border-[#e8c7be] bg-[#fff7f4] px-3 py-2.5 text-sm text-[#8c3f32]">{profileError}</p>}
              {profileSuccess && <p role="status" className="flex items-center gap-2 border border-[#d5e0d0] bg-[#f1f5ee] px-3 py-2.5 text-sm text-[#526b4b]"><Check size={15} />{profileSuccess}</p>}
              <div className="flex flex-wrap items-center gap-3 border-t border-[#eceae4] pt-5">
                <SaveToggle
                  type="submit"
                  size="sm"
                  status={effectiveSaveStatus}
                  onStatusChange={setProfileSaveStatus}
                  disabled={!isDirty || effectiveSaveStatus === 'loading'}
                  idleText="Save changes"
                  savedText="Saved"
                />
                <button
                  type="button"
                  onClick={() => {
                    profileForm.reset({ name: profile.name, phone: profile.phone ?? '' });
                    setProfileSaveStatus('idle');
                  }}
                  disabled={!profileForm.formState.isDirty || profileSaveStatus === 'loading'}
                  className="min-h-10 px-3 text-sm font-medium text-[#657579] hover:text-[#172F3B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#708268]"
                >
                  Discard
                </button>
              </div>
            </form>
          </section>

          <div className="space-y-5">
            <section className="border border-[#e5e3dc] bg-white p-5 sm:p-7">
              <div className="flex items-center gap-2"><UserRound size={17} className="text-[#708268]" /><h2 className="font-display text-xl text-[#172F3B]">Assigned workspaces</h2></div>
              <p className="mt-1 text-xs leading-5 text-[#738080]">Your access is set by Nivara and can’t be changed from your profile.</p>
              <div className="mt-5 flex flex-wrap gap-2">{assignedRoles.map((role) => <span key={role} className={`border px-3 py-1.5 text-xs capitalize ${role === profile.role ? 'border-[#172F3B] bg-[#172F3B] text-white' : 'border-[#dce3d7] bg-[#f2f5ef] text-[#536b4c]'}`}>{roleName(role)}{role === profile.role ? ' · active' : ''}</span>)}</div>
            </section>

            {canApplyAsOwner && (
              <section className="border border-[#e5e3dc] bg-white p-5 sm:p-7">
                <div className="flex items-center gap-2"><Building2 size={17} className="text-[#708268]" /><h2 className="font-display text-xl text-[#172F3B]">Apply as Property Owner</h2></div>
                <p className="mt-1 text-xs leading-5 text-[#738080]">Request an independent owner workspace. A platform administrator will review your application.</p>

                {myOwnerApps.length > 0 && (
                  <div className="mt-4 space-y-2">
                    {myOwnerApps.map((app) => (
                      <div key={app.id} className="border border-[#eceae4] bg-[#faf9f5] p-3 text-xs dark:border-[#2c313d] dark:bg-[#1a1e26]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#172F3B] dark:text-[#f4f4f6]">{app.businessName || 'Owner Application'}</span>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${app.status === 'PENDING' ? 'bg-[#fdf6e4] text-[#8a6513] dark:bg-[#332a14] dark:text-[#e6c36a]' : app.status === 'APPROVED' ? 'bg-[#edf2e9] text-[#526b4b] dark:bg-[#1f2e24] dark:text-[#9bb592]' : 'bg-[#fbefec] text-[#9b4e43] dark:bg-[#341e1d] dark:text-[#f0a89c]'}`}>
                            {app.status}
                          </span>
                        </div>
                        {app.status === 'PENDING' && (
                          <p className="mt-1 text-[#738080] dark:text-[#9ea7b8]">
                            Your application is under review by a platform administrator.
                          </p>
                        )}
                        {app.status === 'REJECTED' && app.rejectionReason && (
                          <p className="mt-1 text-[#9b4e43] dark:text-[#f0a89c]">Reason: {app.rejectionReason}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {!myOwnerApps.some((a) => a.status === 'PENDING') && (
                  <form onSubmit={submitOwnerApplication} className="mt-4 space-y-3">
                    <div>
                      <label htmlFor="owner-business" className="text-xs font-semibold text-[#344e56]">Business or portfolio name</label>
                      <input id="owner-business" type="text" value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="e.g. Skyline Residences" className={inputClass} />
                    </div>
                    <div>
                      <label htmlFor="owner-prop-count" className="text-xs font-semibold text-[#344e56]">Estimated properties</label>
                      <input id="owner-prop-count" type="number" min={1} value={propertyCount} onChange={(e) => setPropertyCount(Number(e.target.value) || 1)} className={inputClass} />
                    </div>
                    <div>
                      <label htmlFor="owner-notes" className="text-xs font-semibold text-[#344e56]">Notes (optional)</label>
                      <textarea id="owner-notes" rows={2} value={ownerNotes} onChange={(e) => setOwnerNotes(e.target.value)} placeholder="Tell us about your properties…" className={inputClass} />
                    </div>
                    {ownerAppError && <p role="alert" className="border border-[#e8c7be] bg-[#fff7f4] px-3 py-2 text-xs text-[#8c3f32]">{ownerAppError}</p>}
                    {ownerAppNotice && <p role="status" className="border border-[#d5e0d0] bg-[#f1f5ee] px-3 py-2 text-xs text-[#526b4b]">{ownerAppNotice}</p>}
                    <button type="submit" disabled={applyingOwner} className="inline-flex h-9 items-center bg-[#172F3B] px-4 text-xs font-semibold text-white transition hover:bg-[#284653] disabled:opacity-60">
                      {applyingOwner ? 'Submitting…' : 'Submit owner application'}
                    </button>
                  </form>
                )}
              </section>
            )}

            <section className="border border-[#e5e3dc] bg-white p-5 sm:p-7">
              <div className="flex items-center gap-2"><KeyRound size={17} className="text-[#708268]" /><h2 className="font-display text-xl text-[#172F3B]">Change password</h2></div>
              <p className="mt-1 text-xs leading-5 text-[#738080]">Confirm your current password before choosing a new one.</p>
              <form onSubmit={passwordForm.handleSubmit(changePassword)} noValidate className="mt-5 space-y-4">
                <div>
                  <label htmlFor="current-password" className="text-xs font-semibold text-[#344e56]">Current password</label>
                  <div className="relative"><input id="current-password" type={showCurrent ? 'text' : 'password'} autoComplete="current-password" aria-invalid={!!passwordForm.formState.errors.currentPassword} aria-describedby={passwordForm.formState.errors.currentPassword ? 'current-password-error' : undefined} className={`${inputClass} pr-11`} {...passwordForm.register('currentPassword')} /><button type="button" onClick={() => setShowCurrent((visible) => !visible)} aria-label={showCurrent ? 'Hide current password' : 'Show current password'} className="absolute bottom-0 right-0 top-1.5 flex w-10 items-center justify-center text-[#74817f]">{showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>
                  {passwordForm.formState.errors.currentPassword && <p id="current-password-error" className="mt-1 text-xs text-red-700">{passwordForm.formState.errors.currentPassword.message}</p>}
                </div>
                <div>
                  <label htmlFor="new-password" className="text-xs font-semibold text-[#344e56]">New password</label>
                  <div className="relative"><input id="new-password" type={showNew ? 'text' : 'password'} autoComplete="new-password" aria-invalid={!!passwordForm.formState.errors.newPassword} aria-describedby={passwordForm.formState.errors.newPassword ? 'new-password-error' : undefined} className={`${inputClass} pr-11`} {...passwordForm.register('newPassword')} /><button type="button" onClick={() => setShowNew((visible) => !visible)} aria-label={showNew ? 'Hide new password' : 'Show new password'} className="absolute bottom-0 right-0 top-1.5 flex w-10 items-center justify-center text-[#74817f]">{showNew ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>
                  {passwordForm.formState.errors.newPassword && <p id="new-password-error" className="mt-1 text-xs text-red-700">{passwordForm.formState.errors.newPassword.message}</p>}
                </div>
                <div>
                  <label htmlFor="confirm-password" className="text-xs font-semibold text-[#344e56]">Confirm new password</label>
                  <input id="confirm-password" type="password" autoComplete="new-password" aria-invalid={!!passwordForm.formState.errors.confirmPassword} aria-describedby={passwordForm.formState.errors.confirmPassword ? 'confirm-password-error' : undefined} className={inputClass} {...passwordForm.register('confirmPassword')} />
                  {passwordForm.formState.errors.confirmPassword && <p id="confirm-password-error" className="mt-1 text-xs text-red-700">{passwordForm.formState.errors.confirmPassword.message}</p>}
                </div>
                {passwordError && <p role="alert" className="border border-[#e8c7be] bg-[#fff7f4] px-3 py-2.5 text-sm text-[#8c3f32]">{passwordError}</p>}
                {passwordSuccess && <p role="status" className="flex items-center gap-2 border border-[#d5e0d0] bg-[#f1f5ee] px-3 py-2.5 text-sm text-[#526b4b]"><Check size={15} />{passwordSuccess}</p>}
                <div className="flex flex-wrap items-center gap-3 border-t border-[#eceae4] pt-4">
                  <SaveToggle
                    type="submit"
                    size="sm"
                    status={effectivePasswordSaveStatus}
                    onStatusChange={setPasswordSaveStatus}
                    disabled={!isPasswordDirty || effectivePasswordSaveStatus === 'loading'}
                    idleText="Update password"
                    savedText="Saved"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      passwordForm.reset({ currentPassword: '', newPassword: '', confirmPassword: '' });
                      setPasswordSaveStatus('idle');
                      setPasswordError('');
                    }}
                    disabled={!isPasswordDirty || passwordSaveStatus === 'loading'}
                    className="min-h-10 px-3 text-sm font-medium text-[#657579] hover:text-[#172F3B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#708268]"
                  >
                    Discard
                  </button>
                </div>
              </form>
            </section>
          </div>
        </div>
      ) : null}
    </>
  );
}
