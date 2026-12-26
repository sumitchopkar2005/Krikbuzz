import type { Metadata } from 'next';
import { RequireAuth } from '@/components/require-auth';
import { AdminShell } from '@/components/admin/admin-shell';

export const metadata: Metadata = {
  title: 'Admin',
  description: 'Krikbuzz Live operations: matches, teams, players, simulator, system health and audit logs.',
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth adminOnly>
      <AdminShell>{children}</AdminShell>
    </RequireAuth>
  );
}
