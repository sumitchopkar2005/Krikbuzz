'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { Bell, Heart, Loader2, LogOut, Monitor, Moon, Radio, RotateCcw, Save, Sun } from 'lucide-react';
import { toast } from 'sonner';
import type { PreferencesDto } from '@krikbuzz/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert } from '@/components/ui/feedback';
import { Label, Select, Switch } from '@/components/ui/input';
import { logout } from '@/lib/auth-actions';
import { apiFetch, errorMessage } from '@/lib/api';
import { useTeamsQuery } from '@/lib/api-hooks';
import { useAuthStore } from '@/lib/auth-store';
import { PushSettingsCard } from '@/components/settings/push-settings-card';
import { cn } from '@/lib/utils';

type ThemeValue = PreferencesDto['theme'];

const THEME_OPTIONS: Array<{ value: ThemeValue; label: string; description: string; icon: typeof Sun }> = [
  { value: 'light', label: 'Light', description: 'Bright, neutral surfaces', icon: Sun },
  { value: 'dark', label: 'Dark', description: 'Deep navy for low light', icon: Moon },
  { value: 'system', label: 'System', description: 'Match your device', icon: Monitor },
];

interface PreferencesForm {
  theme: ThemeValue;
  notificationsEnabled: boolean;
  liveRefreshEnabled: boolean;
  favouriteTeamId: string | null;
}

const DEFAULT_FORM: PreferencesForm = {
  theme: 'system',
  notificationsEnabled: false,
  liveRefreshEnabled: true,
  favouriteTeamId: null,
};

function toForm(preferences: PreferencesDto | null): PreferencesForm {
  if (!preferences) return DEFAULT_FORM;
  return {
    theme: preferences.theme,
    notificationsEnabled: preferences.notificationsEnabled,
    liveRefreshEnabled: preferences.liveRefreshEnabled,
    favouriteTeamId: preferences.favouriteTeamId,
  };
}

export function SettingsView() {
  const router = useRouter();
  const preferences = useAuthStore((state) => state.preferences);
  const setPreferences = useAuthStore((state) => state.setPreferences);
  const teamsQuery = useTeamsQuery();
  const teams = teamsQuery.data?.teams ?? [];

  const [form, setForm] = React.useState<PreferencesForm>(() => toForm(preferences));
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [signingOut, setSigningOut] = React.useState(false);

  React.useEffect(() => {
    setForm(toForm(useAuthStore.getState().preferences));
  }, [
    preferences?.theme,
    preferences?.notificationsEnabled,
    preferences?.liveRefreshEnabled,
    preferences?.favouriteTeamId,
  ]);

  const saved = toForm(preferences);
  const dirty = JSON.stringify(saved) !== JSON.stringify(form);

  const update = <K extends keyof PreferencesForm>(key: K, value: PreferencesForm[K]) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    setError(null);
  };

  const { setTheme } = useTheme();
  const selectTheme = (value: ThemeValue) => {
    update('theme', value);
    setTheme(value); // Instant preview; persisted when preferences are saved.
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const result = await apiFetch<{ preferences: PreferencesDto }>('/api/users/me/preferences', {
        method: 'PATCH',
        body: form,
      });
      setPreferences(result.preferences);
      setForm(toForm(result.preferences));
      setTheme(result.preferences.theme);
      toast.success('Preferences saved');
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setForm(saved);
    setTheme(saved.theme);
    setError(null);
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    await logout();
    toast.success('You have been signed out');
    router.push('/');
  };

  return (
    <div className="page-container space-y-6 py-6 sm:py-8">
      <div>
        <p className="eyebrow">Your account</p>
        <h1 className="mt-1 text-3xl font-bold sm:text-4xl">Settings</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Preferences are saved to your account and applied whenever you sign in.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.8fr)] lg:items-start">
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Theme</CardTitle>
              <CardDescription>Pick how Krikbuzz Live looks on this account.</CardDescription>
            </CardHeader>
            <CardContent>
              <div role="radiogroup" aria-label="Theme" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {THEME_OPTIONS.map((option) => {
                  const active = form.theme === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => selectTheme(option.value)}
                      className={cn(
                        'flex items-start gap-3 rounded-lg border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        active
                          ? 'border-accent bg-accent/[0.07] ring-1 ring-accent'
                          : 'border-border bg-card hover:bg-surface',
                      )}
                    >
                      <span
                        className={cn(
                          'flex size-9 shrink-0 items-center justify-center rounded-md',
                          active ? 'bg-accent text-accent-foreground' : 'bg-secondary text-foreground',
                        )}
                      >
                        <option.icon className="size-4" aria-hidden />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold">{option.label}</span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">{option.description}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Live match experience</CardTitle>
              <CardDescription>Control how live scores and updates behave for your account.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-1">
              <div className="flex items-start justify-between gap-4 py-3">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-md bg-secondary text-foreground">
                    <Radio className="size-4" aria-hidden />
                  </span>
                  <div>
                    <Label htmlFor="live-refresh" className="text-sm font-semibold">
                      Live score auto-refresh
                    </Label>
                    <p id="live-refresh-hint" className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      When on, live pages poll the API every 2.5 seconds while the match is in progress. When off, live
                      pages show the last saved score until you reload them. You can still refresh any page manually.
                    </p>
                  </div>
                </div>
                <Switch
                  id="live-refresh"
                  checked={form.liveRefreshEnabled}
                  onCheckedChange={(checked) => update('liveRefreshEnabled', checked)}
                  aria-describedby="live-refresh-hint"
                />
              </div>

              <div className="flex items-start justify-between gap-4 border-t border-border py-3">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-md bg-secondary text-foreground">
                    <Bell className="size-4" aria-hidden />
                  </span>
                  <div>
                    <Label htmlFor="notifications" className="text-sm font-semibold">
                      Email notifications
                    </Label>
                    <p id="notifications-hint" className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      Your preference is stored for future phases. No emails or push notifications are sent in Phase 1.
                    </p>
                  </div>
                </div>
                <Switch
                  id="notifications"
                  checked={form.notificationsEnabled}
                  onCheckedChange={(checked) => update('notificationsEnabled', checked)}
                  aria-describedby="notifications-hint"
                />
              </div>

              <div className="flex flex-col gap-3 border-t border-border py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-md bg-secondary text-foreground">
                    <Heart className="size-4" aria-hidden />
                  </span>
                  <div>
                    <Label htmlFor="favourite-team" className="text-sm font-semibold">
                      Favourite team
                    </Label>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      Saved with your account for quick access in future phases.
                    </p>
                  </div>
                </div>
                <Select
                  id="favourite-team"
                  className="sm:w-56"
                  value={form.favouriteTeamId ?? ''}
                  onChange={(event) => update('favouriteTeamId', event.target.value === '' ? null : event.target.value)}
                >
                  <option value="">No favourite team</option>
                  {teams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name}
                    </option>
                  ))}
                </Select>
              </div>
            </CardContent>
          </Card>

          {error ? <Alert variant="error">{error}</Alert> : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button accent onClick={() => void handleSave()} disabled={saving || !dirty}>
              {saving ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
              {saving ? 'Saving…' : 'Save preferences'}
            </Button>
            {dirty ? (
              <Button variant="ghost" onClick={handleDiscard} disabled={saving}>
                <RotateCcw aria-hidden /> Discard changes
              </Button>
            ) : (
              <span className="text-xs text-muted-foreground">All changes are saved.</span>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <PushSettingsCard />
          <Card>
            <CardHeader>
              <CardTitle>Session</CardTitle>
              <CardDescription>Signing out revokes your refresh session on the server.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                variant="outline"
                className="w-full justify-center"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
              >
                {signingOut ? <Loader2 className="animate-spin" aria-hidden /> : <LogOut aria-hidden />}
                {signingOut ? 'Signing out…' : 'Sign out of this device'}
              </Button>
            </CardContent>
          </Card>
          <p className="px-1 text-xs leading-relaxed text-muted-foreground">
            Theme changes preview immediately. Other preferences take effect when you press “Save preferences”. The
            theme picker in the header changes the look for this browser only.
          </p>
        </div>
      </div>
    </div>
  );
}
