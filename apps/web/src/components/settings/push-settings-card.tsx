'use client';

import * as React from 'react';
import { Bell } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { pushSupported, subscribeToPush, unsubscribeFromPush } from '@/lib/push-client';

export function PushSettingsCard() {
  const [supported, setSupported] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [enabled, setEnabled] = React.useState(false);

  React.useEffect(() => {
    setSupported(pushSupported());
    if (pushSupported()) {
      void navigator.serviceWorker.getRegistration().then(async (reg) => {
        const sub = await reg?.pushManager.getSubscription();
        setEnabled(Boolean(sub));
      }).catch(() => undefined);
    }
  }, []);

  async function enable() {
    setBusy(true);
    try {
      const result = await subscribeToPush();
      setEnabled(result.ok);
      toast[result.ok ? 'success' : 'error'](result.message);
    } catch (e: any) {
      toast.error(e?.message ?? 'Could not enable push notifications.');
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const result = await unsubscribeFromPush();
      setEnabled(false);
      toast.success(result.message);
    } catch (e: any) {
      toast.error(e?.message ?? 'Could not disable push notifications.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Bell className="size-4" aria-hidden /> Wicket push notifications</CardTitle>
        <CardDescription>Get a real browser notification when a wicket falls. Requires HTTPS or localhost.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-3">
        {!supported ? (
          <p className="text-sm text-muted-foreground">Push notifications are not supported in this browser.</p>
        ) : enabled ? (
          <Button variant="outline" onClick={disable} disabled={busy}>{busy ? 'Working…' : 'Disable push notifications'}</Button>
        ) : (
          <Button onClick={enable} disabled={busy}>{busy ? 'Working…' : 'Enable push notifications'}</Button>
        )}
      </CardContent>
    </Card>
  );
}
