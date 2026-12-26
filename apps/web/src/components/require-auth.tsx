'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { logout } from '@/lib/auth-actions';
import { useAuthStore } from '@/lib/auth-store';

export function FullPageLoader({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3" role="status" aria-live="polite">
      <div className="size-7 animate-spin rounded-full border-2 border-muted border-t-accent" aria-hidden />
      <p className="text-sm text-muted-foreground">{label}…</p>
    </div>
  );
}

/** Client-side route protection. Server-side authorization is always enforced by the API. */
export function RequireAuth({ children, adminOnly = false }: { children: React.ReactNode; adminOnly?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);

  React.useEffect(() => {
    if (status === 'guest') {
      router.replace(`/login?next=${encodeURIComponent(pathname || '/')}`);
    }
  }, [status, router, pathname]);

  if (status === 'loading' || !user) {
    return <FullPageLoader label={status === 'loading' ? 'Checking your session' : 'Redirecting to sign in'} />;
  }

  if (adminOnly && user.role !== 'admin') {
    return (
      <div className="page-container py-16">
        <div className="card-surface mx-auto max-w-lg p-8 text-center">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <ShieldAlert className="size-6" aria-hidden />
          </div>
          <h1 className="font-display text-2xl font-bold">Administrator access required</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            You are signed in as <span className="font-medium text-foreground">{user.email}</span>, which does not have
            administrator permissions. The admin area is protected on the server as well.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
            <Button asChild variant="outline">
              <Link href="/">Back to home</Link>
            </Button>
            <Button
              onClick={async () => {
                await logout();
                router.push(`/login?next=${encodeURIComponent('/admin')}`);
              }}
            >
              Sign in as admin
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
