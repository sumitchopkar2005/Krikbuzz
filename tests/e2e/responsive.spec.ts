import { expect, test, type Page } from '@playwright/test';
import { ADMIN, expectNoHorizontalOverflow, loginViaUi } from './helpers';

const WIDTHS = [320, 375, 768, 1024, 1440];

const PUBLIC_PAGES: Array<{ path: string; ready: (page: Page) => ReturnType<Page['locator']> }> = [
  { path: '/', ready: (page) => page.locator('#featured-heading') },
  { path: '/matches', ready: (page) => page.getByRole('heading', { name: 'Matches', exact: true }) },
  { path: '/matches/demo', ready: (page) => page.getByRole('heading', { level: 1 }) },
  { path: '/matches/demo/scorecard', ready: (page) => page.getByText('Batting', { exact: true }).first() },
  {
    path: '/matches/demo/commentary',
    ready: (page) => page.getByRole('heading', { name: 'Every delivery, in order' }),
  },
  { path: '/matches/demo/stats', ready: (page) => page.getByRole('heading', { name: 'Numbers from every delivery' }) },
  { path: '/matches/demo/info', ready: (page) => page.getByRole('heading', { name: 'Fixture, toss and squads' }) },
  { path: '/teams', ready: (page) => page.getByRole('heading', { name: 'Teams', exact: true }) },
  { path: '/login', ready: (page) => page.getByRole('heading', { name: 'Sign in to Krikbuzz Live' }) },
];

test.describe('responsive layouts', () => {
  for (const width of WIDTHS) {
    test(`key pages do not overflow horizontally at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 860 });
      for (const entry of PUBLIC_PAGES) {
        await page.goto(entry.path);
        await expect(entry.ready(page)).toBeVisible();
        await expectNoHorizontalOverflow(page, `${entry.path} at ${width}px`);
      }
    });
  }

  test('admin pages do not overflow horizontally at 320px and 768px', async ({ page }) => {
    await loginViaUi(page, ADMIN.email, ADMIN.password);
    const adminPages: Array<{ path: string; ready: (p: Page) => ReturnType<Page['locator']> }> = [
      { path: '/admin', ready: (p) => p.getByRole('heading', { name: 'Overview', exact: true }) },
      { path: '/admin/simulator', ready: (p) => p.getByText('Demo simulator status') },
      { path: '/admin/teams', ready: (p) => p.getByRole('heading', { name: 'Teams', exact: true }) },
      { path: '/admin/players', ready: (p) => p.getByRole('heading', { name: 'Players', exact: true }) },
      { path: '/admin/audit-logs', ready: (p) => p.getByRole('heading', { name: 'Audit logs', exact: true }) },
      { path: '/admin/system', ready: (p) => p.getByText('PostgreSQL').first() },
    ];
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 860 });
      for (const entry of adminPages) {
        await page.goto(entry.path);
        await expect(entry.ready(page)).toBeVisible();
        await expectNoHorizontalOverflow(page, `${entry.path} at ${width}px`);
      }
    }
  });

  test('mobile navigation opens, navigates and closes', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await expect(page.locator('#featured-heading')).toBeVisible();

    // Desktop navigation is hidden at this width.
    await expect(page.getByRole('navigation', { name: 'Primary' })).toBeHidden();

    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    const matchesItem = page.getByRole('menuitem', { name: 'Matches' });
    await expect(matchesItem).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Live now' })).toBeVisible();

    await matchesItem.click();
    await expect(page).toHaveURL(/\/matches$/);
    await expect(page.getByRole('heading', { name: 'Matches', exact: true })).toBeVisible();
    await expectNoHorizontalOverflow(page, '/matches at 375px after mobile navigation');
  });
});
