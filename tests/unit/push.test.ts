import { it, expect } from 'vitest';
import {ensureVapid, isPushEndpoint} from '../../apps/api/src/modules/push/push.service';

it('uses one stable VAPID key per process', () => {
  const key = ensureVapid().publicKey;
  expect(key).toHaveLength(87);
  expect(ensureVapid().publicKey).toEqual(key);
});

it('accepts browser push services and rejects unrelated or insecure URLs', () => {
  expect(isPushEndpoint('https://fcm.googleapis.com/fcm/send/id')).toBe(true);
  expect(isPushEndpoint('https://fcm.googleapis.com.example.org/id')).toBe(false);
  expect(isPushEndpoint('http://fcm.googleapis.com/id')).toBe(false);
  expect(isPushEndpoint('https://127.0.0.1/id')).toBe(false);
});
