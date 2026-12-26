import { expect, test } from '@playwright/test';
import { ADMIN, loginViaUi } from './helpers';

test.describe('admin operations', () => {
  test('an administrator can review the dashboard, simulate one delivery and browse admin sections', async ({
    page,
  }) => {
    await loginViaUi(page, ADMIN.email, ADMIN.password);

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
    await expect(page.getByText('Deliveries saved')).toBeVisible();
    await expect(page.getByText('Users', { exact: true }).first()).toBeVisible();

    // Simulator: manual one-off delivery uses the same engine and is audited.
    await page.getByRole('navigation', { name: 'Admin sections' }).getByRole('link', { name: 'Simulator' }).click();
    await expect(page).toHaveURL(/\/admin\/simulator$/);
    await expect(page.getByText('Demo simulator status')).toBeVisible();

    const simulateButton = page.getByRole('button', { name: 'Simulate one delivery' });
    await expect(simulateButton).toBeEnabled();
    await simulateButton.click();
    await expect(page.getByText(/Delivery #\d+ saved to the demo match/)).toBeVisible({ timeout: 20_000 });
    await expect(
      page
        .locator('main')
        .getByText(/seq #\d+/)
        .first(),
    ).toBeVisible();

    // Teams.
    await page.getByRole('navigation', { name: 'Admin sections' }).getByRole('link', { name: 'Teams' }).click();
    await expect(page).toHaveURL(/\/admin\/teams$/);
    await expect(page.getByRole('heading', { name: 'Teams', exact: true })).toBeVisible();
    await expect(page.getByText('Harbour City Hawks').first()).toBeVisible();

    // Players.
    await page.getByRole('navigation', { name: 'Admin sections' }).getByRole('link', { name: 'Players' }).click();
    await expect(page).toHaveURL(/\/admin\/players$/);
    await expect(page.getByRole('heading', { name: 'Players', exact: true })).toBeVisible();
    await expect(page.locator('main table tbody tr').first()).toBeVisible();

    // Matches.
    await page.getByRole('navigation', { name: 'Admin sections' }).getByRole('link', { name: 'Matches' }).click();
    await expect(page).toHaveURL(/\/admin\/matches$/);
    await expect(page.getByRole('heading', { name: 'Matches', exact: true })).toBeVisible();
    await expect(page.locator('main table tbody tr').first()).toContainText(/demo|Demo/i);

    // Audit logs: the manual simulate action must be recorded.
    await page.getByRole('navigation', { name: 'Admin sections' }).getByRole('link', { name: 'Audit logs' }).click();
    await expect(page).toHaveURL(/\/admin\/audit-logs$/);
    await expect(page.getByRole('heading', { name: 'Audit logs', exact: true })).toBeVisible();
    await expect(page.locator('main table tbody tr').first()).toBeVisible();
    await expect(page.getByText(/match\.simulate|simulator\./i).first()).toBeVisible();

    // System health.
    await page.getByRole('navigation', { name: 'Admin sections' }).getByRole('link', { name: 'System health' }).click();
    await expect(page).toHaveURL(/\/admin\/system$/);
    await expect(page.getByRole('heading', { name: 'System health', exact: true })).toBeVisible();
    await expect(page.getByText(/All systems operational|degraded/i).first()).toBeVisible();
    await expect(page.getByText('PostgreSQL').first()).toBeVisible();
  });

  test('the admin area is not shown to anonymous visitors', async ({ page }) => {
    await page.goto('/admin/simulator');
    await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fsimulator/);
    await expect(page.getByRole('heading', { name: 'Sign in to Krikbuzz Live' })).toBeVisible();
  });
});
