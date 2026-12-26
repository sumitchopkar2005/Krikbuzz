'use client';

import { create } from 'zustand';
import type { AuthUserDto, PreferencesDto } from '@krikbuzz/contracts';

export type AuthStatus = 'loading' | 'authenticated' | 'guest';

interface AuthState {
  user: AuthUserDto | null;
  token: string | null;
  preferences: PreferencesDto | null;
  status: AuthStatus;
  setSession: (payload: { token: string; user: AuthUserDto }) => void;
  setProfile: (payload: { user: AuthUserDto; preferences?: PreferencesDto }) => void;
  setPreferences: (preferences: PreferencesDto) => void;
  setStatus: (status: AuthStatus) => void;
  clear: () => void;
}

/**
 * Authentication state. The access token lives in memory only (never in
 * localStorage) so script injection cannot read it. Session continuity comes
 * from the httpOnly refresh cookie handled by the API.
 */
export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  preferences: null,
  status: 'loading',
  setSession: ({ token, user }) =>
    set((state) => ({ token, user, status: 'authenticated', preferences: state.preferences })),
  setProfile: ({ user, preferences }) =>
    set((state) => ({
      user,
      status: 'authenticated',
      preferences: preferences ?? state.preferences,
    })),
  setPreferences: (preferences) => set({ preferences }),
  setStatus: (status) => set({ status }),
  clear: () => set({ user: null, token: null, preferences: null, status: 'guest' }),
}));
