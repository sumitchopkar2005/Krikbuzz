'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { RotateCcw, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('Unhandled page error', error);
  }, [error]);

  return (
    <div className="page-container flex min-h-[55vh] flex-col items-center justify-center py-16 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <TriangleAlert className="size-7" aria-hidden />
      </span>
      <p className="mt-5 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Unexpected error</p>
      <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">Something went wrong on this page</h1>
      <p className="mt-3 max-w-md text-sm text-muted-foreground">
        The page hit an unexpected problem. You can try again, or head back to the live match while we recover.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2.5">
        <Button accent onClick={() => reset()}>
          <RotateCcw aria-hidden /> Try again
        </Button>
        <Button asChild variant="outline">
          <Link href="/">Back to home</Link>
        </Button>
      </div>
    </div>
  );
}
