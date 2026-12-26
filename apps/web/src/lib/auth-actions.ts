'use client';

import { apiFetch } from './api';
import { useAuthStore } from './auth-store';

/** Revoke the refresh session on the server and clear local auth state. */
export async function logout(): Promise<void> {
  try {
    await apiFetch('/api/auth/logout', { method: 'POST', body: {}, retryOn401: false });
  } catch {
    // Local logout still proceeds if the network call fails.
  }
  useAuthStore.getState().clear();
}
