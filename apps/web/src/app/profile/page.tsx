import type { Metadata } from 'next';
import { RequireAuth } from '@/components/require-auth';
import { ProfileView } from './profile-view';

export const metadata: Metadata = {
  title: 'Profile',
  description: 'Manage your Krikbuzz Live account details and password.',
};

export default function ProfilePage() {
  return (
    <RequireAuth>
      <ProfileView />
    </RequireAuth>
  );
}
