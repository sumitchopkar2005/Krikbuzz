/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Real Web Push verification with installed Google Chrome (headless) and FCM.
 *
 * Requirements: Docker stack running on http://localhost:3000 / :4000 with VAPID keys
 * configured in .env, and Google Chrome installed. Playwright's bundled Chromium
 * cannot subscribe to FCM, so this script launches channel "chrome" with a
 * persistent profile (Push API is unavailable in incognito contexts).
 *
 * Run: node tests/e2e/push-real.cjs
 */
const { chromium } = require('@playwright/test');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');

const BASE = (process.env.PUSH_BASE_URL || 'http://localhost:4000').replace(/\/+$/, '');
const TIMEOUT_MS = Number(process.env.PUSH_TIMEOUT_MS || 150000);

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kb-push-real-'));
  let context;
  try {
    context = await chromium.launchPersistentContext(dir, {
      channel: 'chrome',
      headless: true,
      viewport: { width: 1280, height: 900 },
    });
    await context.grantPermissions(['notifications'], { origin: BASE });
    const page = context.pages()[0] || (await context.newPage());
    await page.addInitScript(() => {
      window.__pushEvents = [];
      navigator.serviceWorker?.addEventListener('message', (event) => {
        if (event.data?.type === 'push-received') window.__pushEvents.push(event.data);
      });
    });
    await page.goto(BASE + '/login');
    await page.getByLabel('Email address').fill('fan@krikbuzz.test');
    await page.getByLabel('Password', { exact: true }).fill('Fan@12345');
    await page.locator('form').getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('button', { name: /Account menu for/ }).waitFor({ timeout: 25000 });
    await page.goto(BASE + '/settings');
    await page.getByRole('button', { name: /Enable push notifications/ }).waitFor({ timeout: 20000 });
    console.log('PERMISSION', await page.evaluate(() => Notification.permission));
    await page.getByRole('button', { name: /Enable push notifications/ }).click();
    await page.getByRole('button', { name: /Disable push notifications/ }).waitFor({ timeout: 90000 });
    const subscription = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      return sub ? { endpoint: sub.endpoint, keys: sub.toJSON().keys } : null;
    });
    console.log('SUBSCRIBED', JSON.stringify({ endpointPrefix: subscription?.endpoint?.slice(0, 60), hasKeys: Boolean(subscription?.keys?.p256dh && subscription?.keys?.auth) }));

    // Keep the page alive and wait for a real wicket push over FCM.
    const deadline = Date.now() + TIMEOUT_MS;
    let events = [];
    while (Date.now() < deadline) {
      events = await page.evaluate(() => window.__pushEvents || []);
      if (events.length > 0) break;
      await page.waitForTimeout(2000);
    }
    if (events.length === 0) {
      console.log('PUSH_DELIVERED false (no wicket within timeout)');
      process.exitCode = 1;
    } else {
      console.log('PUSH_DELIVERED true', JSON.stringify(events[0]));
      const notifications = await page.evaluate(async () => {
        const reg = await navigator.serviceWorker.ready;
        const list = await reg.getNotifications();
        return list.map((n) => ({ title: n.title, body: n.body, data: n.data }));
      });
      console.log('NOTIFICATIONS', JSON.stringify(notifications.slice(0, 3)));

      // Exercise the SW notificationclick handler with the real notification object.
      const sw = context.serviceWorkers().find((w) => w.url().includes(new URL(BASE).host));
      let newPagePromise = context.waitForEvent('page', { timeout: 10000 }).catch(() => null);
      const clickResult = sw
        ? await sw
            .evaluate(async () => {
              try {
                const list = await self.registration.getNotifications();
                const note = list[0];
                if (!note) return { error: 'no notification' };
                if (typeof NotificationEvent === 'undefined') return { error: 'NotificationEvent unavailable' };
                const ev = new NotificationEvent('notificationclick', { notification: note });
                const pending = [];
                ev.waitUntil = (p) => pending.push(p);
                self.dispatchEvent(ev);
                await Promise.allSettled(pending);
                return { dispatched: true, url: note.data?.url ?? null };
              } catch (e) {
                return { error: String(e) };
              }
            })
            .catch((e) => ({ error: String(e) }))
        : { error: 'no service worker' };
      const newPage = await newPagePromise;
      console.log('CLICK_HANDLER', JSON.stringify(clickResult), 'OPENED_PAGE', newPage ? newPage.url() : null);
    }
  } catch (e) {
    console.log('ERROR', String(e).slice(0, 500));
    process.exitCode = 1;
  } finally {
    if (context) await context.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})();
