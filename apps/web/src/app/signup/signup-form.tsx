'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, UserPlus } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { signupSchema, type AuthResponseDto, type MeResponseDto } from '@krikbuzz/contracts';
import { BrandMark } from '@/components/layout/brand';
import { Alert, InlineError } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { apiFetch, errorMessage } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';
import { safeNextPath } from '@/app/login/login-form';

const signupFormSchema = signupSchema
  .extend({
    confirmPassword: z.string().min(1, 'Confirm your password'),
  })
  .refine((values: { password: string; confirmPassword: string }) => values.password === values.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type SignupValues = z.infer<typeof signupFormSchema>;

export function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get('next'));
  const status = useAuthStore((state) => state.status);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignupValues>({
    resolver: zodResolver(signupFormSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '' },
  });

  React.useEffect(() => {
    if (status === 'authenticated') router.replace(nextPath);
  }, [status, router, nextPath]);

  const onSubmit = handleSubmit(async (values) => {
    setSubmitting(true);
    setServerError(null);
    try {
      // Only the three API fields are sent; the role is always assigned server-side as `fan`.
      const session = await apiFetch<AuthResponseDto>('/api/auth/signup', {
        method: 'POST',
        body: { name: values.name, email: values.email, password: values.password },
        auth: false,
        retryOn401: false,
      });
      useAuthStore.getState().setSession({ token: session.token, user: session.user });
      try {
        const me = await apiFetch<MeResponseDto>('/api/auth/me');
        useAuthStore.getState().setProfile({ user: me.user, preferences: me.user.preferences });
      } catch {
        // Preferences load on next restore.
      }
      toast.success('Your Krikbuzz Live account is ready');
      router.replace(nextPath);
    } catch (error) {
      setServerError(errorMessage(error));
    } finally {
      setSubmitting(false);
    }
  });

  return (
    <div className="page-container py-8 sm:py-12">
      <div className="mx-auto grid w-full max-w-4xl gap-6 lg:grid-cols-[1fr_0.9fr] lg:items-start">
        <div className="card-surface p-6 sm:p-8">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              Create account
            </span>
          </div>
          <h1 className="mt-4 font-display text-3xl font-bold leading-tight">Join Krikbuzz Live</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Fan accounts are free. Follow matches, keep your favourite team handy and manage your preferences.
          </p>

          <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
            {serverError ? <Alert variant="error">{serverError}</Alert> : null}

            <div className="space-y-1.5">
              <Label htmlFor="name">Full name</Label>
              <Input
                id="name"
                autoComplete="name"
                placeholder="Cricket Fan"
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? 'name-error' : undefined}
                {...register('name')}
              />
              {errors.name ? <InlineError message={errors.name.message ?? 'Enter your name'} /> : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'email-error' : 'email-hint'}
                {...register('email')}
              />
              {errors.email ? (
                <InlineError message={errors.email.message ?? 'Enter a valid email'} />
              ) : (
                <p id="email-hint" className="text-xs text-muted-foreground">
                  We use this only to sign you in.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <PasswordInput
                id="password"
                autoComplete="new-password"
                placeholder="At least 8 characters"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? 'password-error' : 'password-hint'}
                {...register('password')}
              />
              {errors.password ? (
                <InlineError message={errors.password.message ?? 'Choose a stronger password'} />
              ) : (
                <p id="password-hint" className="text-xs text-muted-foreground">
                  8–72 characters with at least one letter and one number.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="confirmPassword">Confirm password</Label>
              <PasswordInput
                id="confirmPassword"
                autoComplete="new-password"
                placeholder="Repeat your password"
                aria-invalid={Boolean(errors.confirmPassword)}
                aria-describedby={errors.confirmPassword ? 'confirm-error' : undefined}
                {...register('confirmPassword')}
              />
              {errors.confirmPassword ? (
                <InlineError message={errors.confirmPassword.message ?? 'Passwords do not match'} />
              ) : null}
            </div>

            <Button type="submit" accent size="lg" className="w-full" disabled={submitting}>
              {submitting ? <Loader2 className="animate-spin" aria-hidden /> : <UserPlus aria-hidden />}
              {submitting ? 'Creating your account…' : 'Create fan account'}
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              Every new account gets the fan role. Administrator accounts are provisioned separately.
            </p>
          </form>

          <p className="mt-5 text-center text-sm text-muted-foreground">
            Already have an account?{' '}
            <Link
              href={nextPath !== '/' ? `/login?next=${encodeURIComponent(nextPath)}` : '/login'}
              className="font-semibold text-accent hover:underline"
            >
              Sign in
            </Link>
          </p>
        </div>

        <div className="rounded-lg border border-border bg-surface p-5 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">What you get</p>
          <ul className="mt-3 space-y-2.5 text-sm text-muted-foreground">
            <li>• A persistent session with secure refresh token rotation</li>
            <li>• A favourite team shortcut stored with your preferences</li>
            <li>• Light, dark or system theme saved to your account</li>
            <li>• Control over live score auto-refresh</li>
          </ul>
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            Notification preferences are stored for future phases; no emails or push notifications are sent in Phase 1.
          </p>
        </div>
      </div>
    </div>
  );
}
