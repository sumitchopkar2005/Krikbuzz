import Link from 'next/link';
import { Compass } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="page-container flex min-h-[55vh] flex-col items-center justify-center py-16 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-secondary text-muted-foreground">
        <Compass className="size-7" aria-hidden />
      </span>
      <p className="mt-5 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
        404 · Page not found
      </p>
      <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">That page is outside the boundary</h1>
      <p className="mt-3 max-w-md text-sm text-muted-foreground">
        The page you were looking for does not exist or may have moved. Head back to the live match or browse all
        fixtures.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2.5">
        <Button asChild accent>
          <Link href="/matches/demo">Open the live demo</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/">Back to home</Link>
        </Button>
      </div>
    </div>
  );
}
