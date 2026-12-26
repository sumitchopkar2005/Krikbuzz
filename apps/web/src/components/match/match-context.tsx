'use client';

import * as React from 'react';
import type { MatchFeed } from '@/lib/live-feed';

const MatchFeedContext = React.createContext<MatchFeed | null>(null);

export function MatchFeedProvider({ value, children }: { value: MatchFeed; children: React.ReactNode }) {
  return <MatchFeedContext.Provider value={value}>{children}</MatchFeedContext.Provider>;
}

/** Access the shared live feed for the current match centre page. */
export function useMatchContext(): MatchFeed {
  const context = React.useContext(MatchFeedContext);
  if (!context) throw new Error('useMatchContext must be used inside the match centre layout');
  return context;
}
