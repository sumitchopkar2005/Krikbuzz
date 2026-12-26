import { Suspense } from 'react';
import type { Metadata } from 'next';
import { FullPageLoader } from '@/components/require-auth';
import { SignupForm } from './signup-form';

export const metadata: Metadata = {
  title: 'Create account',
  description: 'Create your free Krikbuzz Live fan account.',
};

export default function SignupPage() {
  return (
    <Suspense fallback={<FullPageLoader label="Loading sign up" />}>
      <SignupForm />
    </Suspense>
  );
}
