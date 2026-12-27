'use client';

/**
 * Small localStorage snapshot cache used to keep the scorecard readable
 * while the browser is offline. Snapshots are overwritten on every successful
 * fetch, so the first reconnect paints cached data and then refreshes it.
 */

const PREFIX = 'krikbuzz:offline:';

export function readOffline<T>(key: string): T | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (!raw) return undefined;
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

export function writeOffline<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage may be full or unavailable in private mode.
  }
}
