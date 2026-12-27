import { test, expect } from '@playwright/test';
import { ADMIN, FAN, loginViaUi } from './helpers';

test.describe('Phase 2/3 match centre features', () => {
  test('live match page exposes prediction, chat and Ask AI tabs', async ({ page }) => {
    await page.goto('/matches/demo');
    await expect(page.getByRole('link', { name: 'Predictions' })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByRole('link', { name: 'Chat' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ask AI' })).toBeVisible();
  });

  test('predictions page shows lock note and leaderboard', async ({ page }) => {
    await page.goto('/matches/demo/predictions');
    await expect(page.getByRole('heading', { name: 'Predict next over' })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText('Predictions lock when the over starts.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Live leaderboard' })).toBeVisible();
  });

  test('stats page shows win probability and named charts', async ({ page }) => {
    await page.goto('/matches/demo/stats');
    await expect(page.getByText('Estimated win probability')).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText(/Manhattan chart/)).toBeVisible();
    await expect(page.getByText(/Worm chart/)).toBeVisible();
  });

  test('fan can sign in and open chat and Ask AI pages', async ({ page }) => {
    await loginViaUi(page, FAN.email, FAN.password);
    await page.goto('/matches/demo/chat');
    await expect(page.getByRole('heading', { name: 'Match chat' })).toBeVisible({ timeout: 25_000 });
    await page.goto('/matches/demo/ask');
    await expect(page.getByRole('heading', { name: 'Ask the match' })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByRole('button', { name: 'Ask', exact: true })).toBeVisible();
  });

  test('admin can open AI and monitoring page', async ({ page }) => {
    await loginViaUi(page, ADMIN.email, ADMIN.password);
    await page.goto('/admin/monitoring');
    await expect(page.getByRole('heading', { name: /AI, worker and WebSocket monitoring/ })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText('AI provider')).toBeVisible();
  });
});
