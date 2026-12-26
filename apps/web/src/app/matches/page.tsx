import { Suspense } from 'react';
import type { Metadata } from 'next';
import { MatchesBrowser } from './matches-browser';

export const metadata: Metadata = {
  title: 'Matches',
  description: 'Live, upcoming and completed simulated cricket matches on Krikbuzz Live.',
};

export default function MatchesPage() {
  return (
    <Suspense
      fallback={
        <div className="page-container py-8">
          <div className="skeleton h-64 w-full" />
        </div>
      }
    >
      <MatchesBrowser />
    </Suspense>
  );
}
