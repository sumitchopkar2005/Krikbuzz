import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

/**
 * Loads the real service worker file inside a minimal worker-like sandbox and
 * verifies that a notification click navigates to the URL carried by the push.
 */
describe('service worker notification click', () => {
  it('opens the notification target URL when no client is focused', async () => {
    const source = readFileSync(resolve(process.cwd(), 'apps/web/public/sw.js'), 'utf8');
    const listeners = new Map<string, (event: any) => void>();
    const openWindow = vi.fn(async () => null);
    const close = vi.fn();
    const sandbox: any = {
      URL,
      caches: { open: vi.fn(), keys: vi.fn(async () => []), delete: vi.fn() },
      fetch: vi.fn(),
      self: {
        location: { origin: 'http://localhost:3000' },
        addEventListener: (type: string, fn: (event: any) => void) => listeners.set(type, fn),
        skipWaiting: vi.fn(),
        registration: { showNotification: vi.fn(async () => undefined) },
        clients: {
          claim: vi.fn(async () => undefined),
          matchAll: vi.fn(async () => []),
          openWindow,
        },
      },
    };
    vm.runInNewContext(source, sandbox);
    const onClick = listeners.get('notificationclick');
    expect(onClick).toBeTypeOf('function');

    const pending: Promise<unknown>[] = [];
    onClick!({
      notification: { close, data: { url: '/matches/demo' } },
      waitUntil: (promise: Promise<unknown>) => pending.push(promise),
    });
    await Promise.all(pending);

    expect(close).toHaveBeenCalledTimes(1);
    expect(openWindow).toHaveBeenCalledWith('/matches/demo');
  });
});
