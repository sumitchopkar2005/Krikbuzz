'use client';

import type { AuthResponseDto, MeResponseDto } from '@krikbuzz/contracts';
import { useAuthStore } from './auth-store';

// Empty string means same-origin (Nginx serves the web app and API on one origin).
// Undefined keeps the local development default.
const configuredApiBase = process.env.NEXT_PUBLIC_API_URL;
export const API_BASE_URL = (configuredApiBase === undefined ? 'http://localhost:4000' : configuredApiBase).replace(/\/+$/, '');

const authBase = process.env.NEXT_PUBLIC_PROXY_AUTH === 'true' ? '' : API_BASE_URL;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  /** Attach Bearer token when available. Default true. */
  auth?: boolean;
  /** Disable refresh-and-retry on 401. Default true. */
  retryOn401?: boolean;
  idempotencyKey?: string;
}

interface ErrorEnvelope {
  error?: { code?: string; message?: string; details?: unknown };
}

async function parseError(response: Response): Promise<ApiError> {
  let code = `HTTP_${response.status}`;
  let message = response.statusText || 'Request failed';
  let details: unknown;
  try {
    const data = (await response.json()) as ErrorEnvelope;
    if (data.error?.code) code = data.error.code;
    if (data.error?.message) message = data.error.message;
    details = data.error?.details;
  } catch {
    // Body was not JSON; keep defaults.
  }
  return new ApiError(response.status, code, message, details);
}

let refreshPromise: Promise<boolean> | null = null;

/** Restore a session from the httpOnly refresh cookie and load the profile. */
export async function restoreSession(): Promise<boolean> {
  try {
    const response = await fetch(`${authBase}/api/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (!response.ok) return false;
    const session = (await response.json()) as AuthResponseDto;
    useAuthStore.getState().setSession({ token: session.token, user: session.user });
    try {
      const meResponse = await fetch(`${authBase}/api/auth/me`, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (meResponse.ok) {
        const me = (await meResponse.json()) as MeResponseDto;
        useAuthStore.getState().setProfile({ user: me.user, preferences: me.user.preferences });
      }
    } catch {
      // Profile refresh is optional.
    }
    return true;
  } catch {
    return false;
  }
}

/** Single-flight refresh used when an access token expires mid-session. */
export function refreshSession(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = restoreSession().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

/** Typed fetch wrapper with Bearer auth, automatic token refresh and error normalisation. */
export async function apiFetch<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { method = 'GET', body, signal, auth = true, retryOn401 = true, idempotencyKey } = options;

  const perform = async (): Promise<Response> => {
    const token = auth ? useAuthStore.getState().token : null;
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
    const base = path.startsWith('/api/auth/') ? authBase : API_BASE_URL;
    return fetch(`${base}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: 'include',
      signal,
      cache: 'no-store',
    });
  };

  let response = await perform();

  if (response.status === 401 && retryOn401 && !path.startsWith('/api/auth/refresh')) {
    const refreshed = await refreshSession();
    if (refreshed) {
      response = await perform();
    } else {
      useAuthStore.getState().clear();
    }
  }

  if (!response.ok) {
    throw await parseError(response);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}
