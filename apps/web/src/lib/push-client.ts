'use client';

import { apiFetch } from './api';

export function pushSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) outputArray[i] = rawData.charCodeAt(i);
  return outputArray.buffer;
}

export async function subscribeToPush(): Promise<{ ok: boolean; message: string }> {
  if (!pushSupported()) return { ok: false, message: 'Push notifications are not supported in this browser.' };
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return { ok: false, message: 'Notification permission was not granted.' };
  const registration = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const keyResponse = await apiFetch<{ publicKey: string }>('/api/push/vapid-public-key', { auth: false });
  const existing = await registration.pushManager.getSubscription();
  const subscription = existing ?? (await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(keyResponse.publicKey),
  }));
  const json = subscription.toJSON();
  await apiFetch('/api/push/subscribe', {
    method: 'POST',
    body: { endpoint: subscription.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth },
  });
  return { ok: true, message: 'Push notifications enabled for this device.' };
}

export async function unsubscribeFromPush(): Promise<{ ok: boolean; message: string }> {
  if (!pushSupported()) return { ok: false, message: 'Push notifications are not supported in this browser.' };
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return { ok: true, message: 'No active push subscription.' };
  await apiFetch('/api/push/unsubscribe', { method: 'POST', body: { endpoint: subscription.endpoint } });
  await subscription.unsubscribe();
  return { ok: true, message: 'Push notifications disabled for this device.' };
}
