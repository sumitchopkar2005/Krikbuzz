import { Suspense } from 'react';
import type { Metadata } from 'next';
import { FullPageLoader } from '@/components/require-auth';
import { LoginForm } from './login-form';

export const metadata: Metadata = {
  title: 'Sign in',
  description: 'Sign in to your Krikbuzz Live fan account.',
};

export default function LoginPage() {
  return (
    <Suspense fallback={<FullPageLoader label="Loading sign in" />}>
      <LoginForm />
    </Suspense>
  );
}
