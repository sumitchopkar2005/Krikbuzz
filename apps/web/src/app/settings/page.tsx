import type { Metadata } from 'next';
import { RequireAuth } from '@/components/require-auth';
import { SettingsView } from './settings-view';

export const metadata: Metadata = {
  title: 'Settings',
  description: 'Manage your Krikbuzz Live theme and live match preferences.',
};

export default function SettingsPage() {
  return (
    <RequireAuth>
      <SettingsView />
    </RequireAuth>
  );
}
