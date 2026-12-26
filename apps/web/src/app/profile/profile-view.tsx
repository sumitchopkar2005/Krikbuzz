'use client';

import * as React from 'react';
import Link from 'next/link';
import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, Loader2, Settings, ShieldCheck, UserRound } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { passwordSchema, type PreferencesDto } from '@krikbuzz/contracts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, InlineError } from '@/components/ui/feedback';
import { Input, Label } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { apiFetch, errorMessage } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';
import { initials } from '@/lib/utils';

const profileFormSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80, 'Name is too long'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(5, 'Enter a valid email address')
    .max(254, 'Email address is too long')
    .email('Enter a valid email address'),
});

type ProfileFormValues = z.infer<typeof profileFormSchema>;

const passwordFormSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password').max(200),
    newPassword: passwordSchema,
    confirmNewPassword: z.string().min(1, 'Confirm your new password'),
  })
  .refine((values) => values.newPassword === values.confirmNewPassword, {
    message: 'New passwords do not match',
    path: ['confirmNewPassword'],
  });

type PasswordFormValues = z.infer<typeof passwordFormSchema>;

interface ProfileResponse {
  user: {
    id: string;
    email: string;
    name: string;
    role: 'fan' | 'admin';
    createdAt?: string;
    preferences?: PreferencesDto;
  };
}

export function ProfileView() {
  const user = useAuthStore((state) => state.user);
  const setProfile = useAuthStore((state) => state.setProfile);
  const [profileError, setProfileError] = React.useState<string | null>(null);
  const [passwordError, setPasswordError] = React.useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = React.useState<string | null>(null);

  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: { name: user?.name ?? '', email: user?.email ?? '' },
  });

  const passwordForm = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordFormSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmNewPassword: '' },
  });

  React.useEffect(() => {
    if (user) profileForm.reset({ name: user.name, email: user.email });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  if (!user) return null;

  const onProfileSubmit = profileForm.handleSubmit(async (values) => {
    setProfileError(null);
    try {
      const result = await apiFetch<ProfileResponse>('/api/users/me', { method: 'PATCH', body: values });
      setProfile({ user: result.user, preferences: result.user.preferences });
      profileForm.reset({ name: result.user.name, email: result.user.email });
      toast.success('Profile updated');
    } catch (error) {
      setProfileError(errorMessage(error));
    }
  });

  const onPasswordSubmit = passwordForm.handleSubmit(async (values) => {
    setPasswordError(null);
    setPasswordSuccess(null);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: { currentPassword: values.currentPassword, newPassword: values.newPassword },
      });
      passwordForm.reset({ currentPassword: '', newPassword: '', confirmNewPassword: '' });
      setPasswordSuccess('Password changed. Use your new password the next time you sign in.');
      toast.success('Password changed');
    } catch (error) {
      setPasswordError(errorMessage(error));
    }
  });

  const { errors: profileErrors, isSubmitting: profileSubmitting, isDirty: profileDirty } = profileForm.formState;
  const { errors: passwordErrors, isSubmitting: passwordSubmitting } = passwordForm.formState;

  return (
    <div className="page-container space-y-6 py-6 sm:py-8">
      <div>
        <p className="eyebrow">Your account</p>
        <h1 className="mt-1 text-3xl font-bold sm:text-4xl">Profile</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">Manage your account details and password.</p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.3fr)] lg:items-start">
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center gap-4">
              <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-primary font-display text-xl font-bold text-primary-foreground">
                {initials(user.name)}
              </span>
              <div className="min-w-0">
                <p className="truncate font-display text-xl font-bold leading-tight">{user.name}</p>
                <p className="truncate text-sm text-muted-foreground">{user.email}</p>
                <div className="mt-1.5">
                  {user.role === 'admin' ? (
                    <Badge variant="accent" className="gap-1">
                      <ShieldCheck className="size-3" aria-hidden /> Administrator
                    </Badge>
                  ) : (
                    <Badge variant="muted">Fan account</Badge>
                  )}
                </div>
              </div>
            </div>

            <dl className="mt-5 space-y-2.5 border-t border-border pt-4 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Account ID</dt>
                <dd className="truncate font-mono text-xs" title={user.id}>
                  {user.id.slice(0, 8)}…{user.id.slice(-4)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Role</dt>
                <dd className="font-medium capitalize">{user.role}</dd>
              </div>
              {user.createdAt ? (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Member since</dt>
                  <dd className="font-medium">
                    {new Date(user.createdAt).toLocaleDateString('en-GB', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                      timeZone: 'UTC',
                    })}
                  </dd>
                </div>
              ) : null}
            </dl>

            <div className="mt-5 grid gap-2">
              <Button asChild variant="outline" className="justify-start">
                <Link href="/settings">
                  <Settings aria-hidden /> Preferences &amp; theme
                </Link>
              </Button>
              {user.role === 'admin' ? (
                <Button asChild variant="outline" className="justify-start">
                  <Link href="/admin">
                    <ShieldCheck aria-hidden /> Open admin panel
                  </Link>
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserRound className="size-4 text-accent" aria-hidden /> Edit profile
              </CardTitle>
              <CardDescription>Update your display name or the email you sign in with.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onProfileSubmit} noValidate className="space-y-4">
                {profileError ? <Alert variant="error">{profileError}</Alert> : null}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="profile-name">Full name</Label>
                    <Input
                      id="profile-name"
                      autoComplete="name"
                      aria-invalid={Boolean(profileErrors.name)}
                      aria-describedby={profileErrors.name ? 'profile-name-error' : undefined}
                      {...profileForm.register('name')}
                    />
                    {profileErrors.name ? (
                      <InlineError message={profileErrors.name.message ?? 'Enter your name'} />
                    ) : null}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="profile-email">Email address</Label>
                    <Input
                      id="profile-email"
                      type="email"
                      autoComplete="email"
                      aria-invalid={Boolean(profileErrors.email)}
                      aria-describedby={profileErrors.email ? 'profile-email-error' : undefined}
                      {...profileForm.register('email')}
                    />
                    {profileErrors.email ? (
                      <InlineError message={profileErrors.email.message ?? 'Enter a valid email'} />
                    ) : null}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button type="submit" accent disabled={profileSubmitting || !profileDirty}>
                    {profileSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : null}
                    {profileSubmitting ? 'Saving…' : 'Save profile'}
                  </Button>
                  {profileDirty ? (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        profileForm.reset({ name: user.name, email: user.email });
                        setProfileError(null);
                      }}
                    >
                      Discard changes
                    </Button>
                  ) : null}
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="size-4 text-accent" aria-hidden /> Change password
              </CardTitle>
              <CardDescription>
                Choose a new password with at least 8 characters, including a letter and a number.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onPasswordSubmit} noValidate className="space-y-4">
                {passwordError ? <Alert variant="error">{passwordError}</Alert> : null}
                {passwordSuccess ? <Alert variant="success">{passwordSuccess}</Alert> : null}
                <div className="space-y-1.5">
                  <Label htmlFor="current-password">Current password</Label>
                  <PasswordInput
                    id="current-password"
                    autoComplete="current-password"
                    aria-invalid={Boolean(passwordErrors.currentPassword)}
                    {...passwordForm.register('currentPassword')}
                  />
                  {passwordErrors.currentPassword ? (
                    <InlineError message={passwordErrors.currentPassword.message ?? 'Enter your current password'} />
                  ) : null}
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="new-password">New password</Label>
                    <PasswordInput
                      id="new-password"
                      autoComplete="new-password"
                      aria-invalid={Boolean(passwordErrors.newPassword)}
                      {...passwordForm.register('newPassword')}
                    />
                    {passwordErrors.newPassword ? (
                      <InlineError message={passwordErrors.newPassword.message ?? 'Choose a stronger password'} />
                    ) : null}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="confirm-new-password">Confirm new password</Label>
                    <PasswordInput
                      id="confirm-new-password"
                      autoComplete="new-password"
                      aria-invalid={Boolean(passwordErrors.confirmNewPassword)}
                      {...passwordForm.register('confirmNewPassword')}
                    />
                    {passwordErrors.confirmNewPassword ? (
                      <InlineError message={passwordErrors.confirmNewPassword.message ?? 'Passwords do not match'} />
                    ) : null}
                  </div>
                </div>
                <Button type="submit" variant="outline" disabled={passwordSubmitting}>
                  {passwordSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : <KeyRound aria-hidden />}
                  {passwordSubmitting ? 'Updating password…' : 'Update password'}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
