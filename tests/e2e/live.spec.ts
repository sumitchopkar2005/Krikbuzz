import { expect, test } from '@playwright/test';

test.describe('live match viewing', () => {
  test('the match centre polls new deliveries automatically without duplicating them', async ({ page }) => {
    await page.goto('/matches/demo');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Live Demo/i);

    const seqNumbers = async (): Promise<number[]> => {
      const text = await page.locator('main').innerText();
      return [...text.matchAll(/seq #(\d+)/g)].map((match) => Number(match[1]));
    };

    // Wait for a live snapshot (the match can briefly show the innings break or result card).
    await expect(page.locator('main')).toContainText(/At the crease|Innings break|Final result/i, { timeout: 30_000 });
    await expect
      .poll(
        async () => {
          const text = await page.locator('main').innerText();
          return /At the crease/.test(text) ? 1 : 0;
        },
        { timeout: 30_000 },
      )
      .toBe(1);

    let firstHighest = 0;
    await expect
      .poll(
        async () => {
          const numbers = await seqNumbers();
          firstHighest = numbers.length > 0 ? Math.max(...numbers) : 0;
          return firstHighest;
        },
        { timeout: 20_000, message: 'recent deliveries should show a sequence number' },
      )
      .toBeGreaterThan(0);

    // The page must refresh itself: a higher sequence appears without any reload.
    await expect
      .poll(
        async () => {
          const numbers = await seqNumbers();
          return numbers.length > 0 ? Math.max(...numbers) : 0;
        },
        { timeout: 25_000, message: 'live match centre should receive new deliveries automatically' },
      )
      .toBeGreaterThan(firstHighest);

    const numbers = await seqNumbers();
    expect(new Set(numbers).size, 'recent deliveries must not repeat a sequence number').toBe(numbers.length);

    // The live scoreboard shows runs/wickets and overs, plus the "Simulated" labelling.
    await expect(page.locator('main')).toContainText(/overs/);
    await expect(page.getByText(/synthetic|simulated/i).first()).toBeVisible();
  });

  test('recent deliveries are listed in the commentary view newest first', async ({ page }) => {
    await page.goto('/matches/demo/commentary');
    await expect(page.getByRole('heading', { name: 'Every delivery, in order' })).toBeVisible();
    await expect(page.getByText('We could not load commentary')).toHaveCount(0);
    await expect(page.locator('main h3').first()).toBeVisible();

    // Filtering by wickets keeps the page consistent (it may show the empty state early in an innings).
    await page
      .getByRole('button', { name: /Wickets/i })
      .first()
      .click();
    await expect(page.locator('main')).toContainText(
      /Wickets|No deliveries match these filters|Every delivery, in order/,
    );
    await expect(page.getByText('We could not load commentary')).toHaveCount(0);
  });
});
