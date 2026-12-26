'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, LogIn } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { loginSchema, type AuthResponseDto, type MeResponseDto } from '@krikbuzz/contracts';
import { BrandMark } from '@/components/layout/brand';
import { Alert, InlineError } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { apiFetch, errorMessage } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';

type LoginValues = z.infer<typeof loginSchema>;

const SHOW_DEMO_HINT =
  process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_SHOW_DEMO_CREDENTIALS === 'true';

export function safeNextPath(value: string | null): string {
  if (!value) return '/';
  if (!value.startsWith('/') || value.startsWith('//')) return '/';
  return value;
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get('next'));
  const status = useAuthStore((state) => state.status);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  React.useEffect(() => {
    if (status === 'authenticated') router.replace(nextPath);
  }, [status, router, nextPath]);

  const onSubmit = handleSubmit(async (values) => {
    setSubmitting(true);
    setServerError(null);
    try {
      const session = await apiFetch<AuthResponseDto>('/api/auth/login', {
        method: 'POST',
        body: values,
        auth: false,
        retryOn401: false,
      });
      useAuthStore.getState().setSession({ token: session.token, user: session.user });
      try {
        const me = await apiFetch<MeResponseDto>('/api/auth/me');
        useAuthStore.getState().setProfile({ user: me.user, preferences: me.user.preferences });
      } catch {
        // Preferences can load on the next session restore.
      }
      toast.success(`Welcome back, ${session.user.name.split(' ')[0]}`);
      router.replace(nextPath);
    } catch (error) {
      setServerError(errorMessage(error));
    } finally {
      setSubmitting(false);
    }
  });

  const fillDemo = (email: string, password: string) => {
    setValue('email', email, { shouldValidate: true });
    setValue('password', password, { shouldValidate: true });
    setServerError(null);
  };

  return (
    <div className="page-container py-8 sm:py-12">
      <div className="mx-auto grid w-full max-w-4xl gap-6 lg:grid-cols-[1fr_0.9fr] lg:items-start">
        <div className="card-surface p-6 sm:p-8">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Fan account</span>
          </div>
          <h1 className="mt-4 font-display text-3xl font-bold leading-tight">Sign in to Krikbuzz Live</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Follow the always-live demo match, save your favourite team and pick up where you left off.
          </p>

          <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
            {serverError ? <Alert variant="error">{serverError}</Alert> : null}

            <div className="space-y-1.5">
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'email-error' : undefined}
                {...register('email')}
              />
              {errors.email ? <InlineError message={errors.email.message ?? 'Enter a valid email'} /> : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <PasswordInput
                id="password"
                autoComplete="current-password"
                placeholder="Your password"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? 'password-error' : undefined}
                {...register('password')}
              />
              {errors.password ? <InlineError message={errors.password.message ?? 'Enter your password'} /> : null}
            </div>

            <Button type="submit" accent size="lg" className="w-full" disabled={submitting}>
              {submitting ? <Loader2 className="animate-spin" aria-hidden /> : <LogIn aria-hidden />}
              {submitting ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>

          <p className="mt-5 text-center text-sm text-muted-foreground">
            New to Krikbuzz Live?{' '}
            <Link
              href={nextPath !== '/' ? `/signup?next=${encodeURIComponent(nextPath)}` : '/signup'}
              className="font-semibold text-accent hover:underline"
            >
              Create an account
            </Link>
          </p>
        </div>

        <div className="space-y-4">
          {SHOW_DEMO_HINT ? (
            <div className="rounded-lg border border-border bg-surface p-4 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Seeded demo accounts
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Local evaluation accounts created by the database seed. Do not use these passwords in a real deployment.
              </p>
              <div className="mt-3 space-y-2">
                <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-card px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold">Fan · fan@krikbuzz.test</p>
                    <p className="font-mono text-[11px] text-muted-foreground">Fan@12345</p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fillDemo('fan@krikbuzz.test', 'Fan@12345')}
                  >
                    Use
                  </Button>
                </div>
                <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-card px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold">Admin · admin@krikbuzz.test</p>
                    <p className="font-mono text-[11px] text-muted-foreground">Admin@12345</p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fillDemo('admin@krikbuzz.test', 'Admin@12345')}
                  >
                    Use
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
          <div className="rounded-lg border border-border p-4 text-xs leading-relaxed text-muted-foreground">
            <p className="font-semibold text-foreground">Security</p>
            <p className="mt-1">
              Access tokens are kept in memory only. Your session continues through a secure, httpOnly refresh cookie
              with rotation, and signing out revokes it on the server.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
