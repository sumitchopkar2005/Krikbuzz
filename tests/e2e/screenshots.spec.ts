import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { ADMIN, FAN, loginViaUi } from './helpers';

const SCREENSHOT_DIR = path.resolve(__dirname, '../../docs/screenshots');

test.beforeAll(() => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
});

async function setTheme(page: Page, theme: 'light' | 'dark'): Promise<void> {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.evaluate((value) => window.localStorage.setItem('theme', value), theme);
  await page.reload();
  await page.waitForLoadState('networkidle');
  await expect(page.locator('html')).toHaveClass(new RegExp(theme));
  await expect(page.locator('#featured-heading')).toBeVisible();
}

async function capture(page: Page, name: string, fullPage = true): Promise<void> {
  // Give fonts, charts and fade-in transitions a moment to settle before the screenshot.
  await page.waitForTimeout(700);
  await expect(page.locator('main')).toBeVisible();
  const group = name.includes('mobile') ? 'mobile' : name.includes('admin') ? 'admin'
    : name.includes('desktop') ? 'features' : 'desktop';
  const directory = path.join(SCREENSHOT_DIR, group);
  fs.mkdirSync(directory, { recursive: true });
  await page.screenshot({ path: path.join(directory, name), fullPage, animations: 'disabled' });
}

test.describe('application screenshots', () => {
  test('public pages (desktop)', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    await setTheme(page, 'dark');
    await capture(page, '01-home-dark.png');

    await setTheme(page, 'light');
    await capture(page, '02-home-light.png');

    await setTheme(page, 'dark');
    await page.goto('/matches');
    await expect(page.getByRole('heading', { name: 'Matches', exact: true })).toBeVisible();
    await capture(page, '03-matches-dark.png');

    await page.goto('/matches/demo');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Live Demo/i);
    await capture(page, '04-match-live-dark.png');

    await page.goto('/matches/demo/scorecard');
    await expect(page.getByText('Batting', { exact: true }).first()).toBeVisible();
    await capture(page, '05-match-scorecard-dark.png');

    await page.goto('/matches/demo/commentary');
    await expect(page.getByRole('heading', { name: 'Every delivery, in order' })).toBeVisible();
    await expect(page.locator('main h3').first()).toBeVisible();
    await capture(page, '06-match-commentary-dark.png');

    await page.goto('/matches/demo/stats');
    await expect(page.locator('.recharts-surface').first()).toBeVisible({ timeout: 15_000 });
    await capture(page, '07-match-stats-dark.png');

    await page.goto('/matches/demo/info');
    await expect(page.getByRole('heading', { name: 'Fixture, toss and squads' })).toBeVisible();
    await capture(page, '08-match-info-dark.png');

    await page.goto('/teams');
    await expect(page.getByRole('heading', { name: 'Teams', exact: true })).toBeVisible();
    await expect(page.locator('main a[href^="/teams/"]').first()).toBeVisible();
    await capture(page, '09-teams-dark.png');

    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Sign in to Krikbuzz Live' })).toBeVisible();
    await capture(page, '10-login-dark.png');

    await page.goto('/signup');
    await expect(page.getByRole('heading', { name: 'Join Krikbuzz Live' })).toBeVisible();
    await capture(page, '11-signup-dark.png');
  });

  test('admin pages (desktop)', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginViaUi(page, ADMIN.email, ADMIN.password);
    await setTheme(page, 'dark');

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible({ timeout: 20_000 });
    await capture(page, '12-admin-dashboard-dark.png');

    await page.goto('/admin/simulator');
    await expect(page.getByText('Demo simulator status')).toBeVisible();
    await capture(page, '13-admin-simulator-dark.png');

    await page.goto('/admin/teams');
    await expect(page.getByText('Harbour City Hawks').first()).toBeVisible();
    await capture(page, '14-admin-teams-dark.png');

    await page.goto('/admin/audit-logs');
    await expect(page.locator('main table tbody tr').first()).toBeVisible();
    await capture(page, '15-admin-audit-logs-dark.png');

    await page.goto('/admin/system');
    await expect(page.getByText('PostgreSQL').first()).toBeVisible();
    await capture(page, '16-admin-system-health-dark.png');

    await page.goto('/admin/monitoring');
    await expect(page.getByRole('heading', { name: /AI, worker and WebSocket monitoring/ })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('AI provider')).toBeVisible();
    await capture(page, '21-admin-monitoring-dark.png');
  });

  test('phase 2/3 fan pages (desktop and mobile)', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginViaUi(page, FAN.email, FAN.password);
    await setTheme(page, 'dark');

    await page.goto('/matches/demo/predictions');
    await expect(page.getByRole('heading', { name: 'Predict next over' })).toBeVisible({ timeout: 20_000 });
    await capture(page, '22-predictions-desktop-dark.png');

    await page.goto('/matches/demo/chat');
    await expect(page.getByRole('heading', { name: 'Match chat' })).toBeVisible();
    await capture(page, '23-chat-desktop-dark.png');

    await page.goto('/matches/demo/ask');
    await expect(page.getByRole('heading', { name: 'Ask the match' })).toBeVisible();
    await expect(page.getByLabel('Ask a question about this match')).toBeVisible();
    await capture(page, '24-ask-desktop-dark.png');

    await page.goto('/settings');
    await expect(page.getByText('Wicket push notifications')).toBeVisible({ timeout: 20_000 });
    await capture(page, '25-settings-desktop-dark.png');

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/matches/demo/predictions');
    await expect(page.getByRole('heading', { name: 'Predict next over' })).toBeVisible({ timeout: 20_000 });
    await capture(page, '26-mobile-predictions-dark.png');

    await page.goto('/matches/demo/chat');
    await expect(page.getByRole('heading', { name: 'Match chat' })).toBeVisible();
    await capture(page, '27-mobile-chat-dark.png');

    await page.goto('/matches/demo/ask');
    await expect(page.getByRole('heading', { name: 'Ask the match' })).toBeVisible();
    await capture(page, '28-mobile-ask-dark.png');

    await page.goto('/matches/demo/stats');
    await expect(page.locator('.recharts-surface').first()).toBeVisible({ timeout: 15_000 });
    await capture(page, '29-mobile-stats-dark.png');
  });

  test('mobile pages and navigation', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await setTheme(page, 'dark');
    await capture(page, '17-mobile-home-dark.png');

    await page.goto('/matches/demo');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Live Demo/i);
    await capture(page, '18-mobile-match-live-dark.png');

    await page.goto('/matches/demo/scorecard');
    await expect(page.getByText('Batting', { exact: true }).first()).toBeVisible();
    await capture(page, '19-mobile-scorecard-dark.png');

    await page.goto('/');
    await expect(page.locator('#featured-heading')).toBeVisible();
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    await expect(page.getByRole('menuitem', { name: 'Matches' })).toBeVisible();
    await capture(page, '20-mobile-navigation-dark.png', false);
  });
});
