'use client';

import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, useTheme } from 'next-themes';
import { Toaster } from 'sonner';
import { restoreSession } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';

function AppToaster() {
  const { resolvedTheme } = useTheme();
  return <Toaster position="top-right" richColors closeButton theme={resolvedTheme === 'dark' ? 'dark' : 'light'} />;
}

/** Restores a session once per tab from the httpOnly refresh cookie and syncs theme preferences. */
function AuthProvider({ children }: { children: React.ReactNode }) {
  const { setTheme } = useTheme();
  const preferences = useAuthStore((state) => state.preferences);

  React.useEffect(() => {
    let cancelled = false;
    restoreSession().then((ok) => {
      const store = useAuthStore.getState();
      if (cancelled) return;
      if (ok) {
        if (store.status !== 'authenticated') store.setStatus('authenticated');
      } else if (store.status === 'loading') {
        store.setStatus('guest');
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Apply the stored theme only on the first session restore, and only when the
  // browser has no theme of its own yet (next-themes keeps that in localStorage).
  // This prevents a late preference refresh from clobbering a choice the user
  // just made via the header toggle or the settings page.
  const initialThemeAppliedRef = React.useRef(false);
  React.useEffect(() => {
    if (initialThemeAppliedRef.current) return;
    if (!preferences?.theme) return;
    initialThemeAppliedRef.current = true;
    if (typeof window !== 'undefined' && !window.localStorage.getItem('theme')) {
      setTheme(preferences.theme);
    }
  }, [preferences?.theme, setTheme]);

  return <>{children}</>;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 10_000,
            retry: 1,
            refetchOnWindowFocus: true,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
        <AuthProvider>{children}</AuthProvider>
        <AppToaster />
      </ThemeProvider>
    </QueryClientProvider>
  );
}
