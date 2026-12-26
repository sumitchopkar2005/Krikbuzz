import { expect, test } from '@playwright/test';

test.describe('match discovery and match centre', () => {
  test('the home page shows the live featured match and primary navigation', async ({ page }) => {
    await page.goto('/');

    await expect(page.locator('#featured-heading')).toBeVisible();
    await expect(page.locator('#featured-heading')).not.toBeEmpty();
    await expect(page.locator('main a[href="/matches/demo"]').first()).toBeVisible();
    await expect(
      page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Matches' }),
    ).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Teams' })).toBeVisible();
    await expect(
      page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Live now' }),
    ).toBeVisible();
  });

  test('the matches page lists fixtures, filters by status and searches', async ({ page }) => {
    await page.goto('/matches');
    await expect(page.getByRole('heading', { name: 'Matches', exact: true })).toBeVisible();

    const cards = page.locator('main a[href^="/matches/"]');
    await expect(cards.first()).toBeVisible();
    const initialCount = await cards.count();
    expect(initialCount).toBeGreaterThan(0);

    // Status filter.
    await page
      .getByRole('group', { name: 'Filter matches by status' })
      .getByRole('button', { name: 'Upcoming' })
      .click();
    await expect(page).toHaveURL(/status=upcoming/);
    await expect(page.getByRole('button', { name: 'Upcoming' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('main a[href^="/matches/"]').first()).toBeVisible();

    // Search with no results shows the empty state, then clearing restores the list.
    await page.getByRole('button', { name: 'All matches' }).click();
    await page.getByLabel('Search matches').fill('zzzz-no-such-fixture');
    await expect(page.getByText('No matches match these filters')).toBeVisible();
    await page.getByRole('button', { name: 'Clear filters' }).first().click();
    await expect(page.locator('main a[href^="/matches/"]').first()).toBeVisible();
  });

  test('the match centre tabs show live score, scorecard, commentary, statistics and info', async ({ page }) => {
    await page.goto('/matches/demo');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Live Demo/i);

    const tabs = page.getByRole('navigation', { name: 'Match centre' });

    // Live tab: either a live snapshot or the current result / upcoming state is rendered.
    await expect(page.locator('main')).toContainText(/At the crease|Final result|Scheduled fixture|Innings break/i);

    // Scorecard.
    await tabs.getByRole('link', { name: 'Scorecard' }).click();
    await expect(page).toHaveURL(/\/matches\/demo\/scorecard$/);
    await expect(page.getByText('Scorecard', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Batting', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Bowling', { exact: true }).first()).toBeVisible();

    // Commentary.
    await tabs.getByRole('link', { name: 'Commentary' }).click();
    await expect(page).toHaveURL(/\/matches\/demo\/commentary$/);
    await expect(page.getByRole('heading', { name: 'Every delivery, in order' })).toBeVisible();
    await expect(page.getByText('We could not load commentary')).toHaveCount(0);
    await expect(page.locator('main h3').first()).toBeVisible();

    // Statistics with charts.
    await tabs.getByRole('link', { name: 'Statistics' }).click();
    await expect(page).toHaveURL(/\/matches\/demo\/stats$/);
    await expect(page.getByRole('heading', { name: 'Numbers from every delivery' })).toBeVisible();
    await expect(page.getByText('Run progression').first()).toBeVisible();
    await expect(page.locator('.recharts-surface').first()).toBeVisible({ timeout: 15_000 });

    // Match info.
    await tabs.getByRole('link', { name: 'Match info' }).click();
    await expect(page).toHaveURL(/\/matches\/demo\/info$/);
    await expect(page.getByRole('heading', { name: 'Fixture, toss and squads' })).toBeVisible();
    await expect(page.getByText('Match details')).toBeVisible();
  });

  test('the teams page lists teams and opens a team detail page', async ({ page }) => {
    await page.goto('/teams');
    await expect(page.getByRole('heading', { name: 'Teams', exact: true })).toBeVisible();
    const teamLink = page.locator('main a[href^="/teams/"]').first();
    await expect(teamLink).toBeVisible();
    await teamLink.click();
    await expect(page).toHaveURL(/\/teams\/[^/]+$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Hawks|Dynamos|Nomads|Cobras|Comets|Falcons/);
    await expect(page.getByText(/squad/i).first()).toBeVisible();
  });

  test('unknown pages and unknown matches show helpful error states', async ({ page }) => {
    await page.goto('/this-page-does-not-exist');
    await expect(page.getByRole('heading', { name: 'That page is outside the boundary' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to home' })).toBeVisible();

    await page.goto('/matches/no-such-match');
    await expect(
      page
        .locator('main')
        .getByText(/could not|not found|no longer/i)
        .first(),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'All matches' }).first()).toBeVisible();
  });
});
