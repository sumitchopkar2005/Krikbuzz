import { expect, type Page } from '@playwright/test';

export const ADMIN = {
  email: process.env.E2E_ADMIN_EMAIL ?? 'admin@krikbuzz.test',
  password: process.env.E2E_ADMIN_PASSWORD ?? 'Admin@12345',
};

export const FAN = {
  email: process.env.E2E_FAN_EMAIL ?? 'fan@krikbuzz.test',
  password: process.env.E2E_FAN_PASSWORD ?? 'Fan@12345',
};

export async function loginViaUi(page: Page, email: string, password: string): Promise<void> {
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Sign in to Krikbuzz Live' })).toBeVisible();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  const login = page.waitForResponse(
    (response) => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/auth/login',
  );
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click();
  const response = await login;
  expect(response.status(), 'POST /api/auth/login').toBe(200);
  const cookies = await page.context().cookies(new URL('/api/auth/refresh', response.url()).href);
  const refresh = cookies.find((cookie) => cookie.name === 'kb_refresh');
  expect(refresh?.httpOnly, 'Browser accepted the HttpOnly refresh cookie').toBe(true);
  expect(refresh?.sameSite).toBe('Lax');
  if (response.url().startsWith('https:')) expect(refresh?.secure).toBe(true);
  await expect(page.getByRole('button', { name: /Account menu for/ })).toBeVisible({ timeout: 20_000 });
}

export async function logoutViaUi(page: Page): Promise<void> {
  await page.getByRole('button', { name: /Account menu for/ }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: /Account menu for/ })).toBeHidden({ timeout: 20_000 });
}

export async function expectNoHorizontalOverflow(page: Page, label: string): Promise<void> {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    scrollWidth,
    `${label}: page scrollWidth ${scrollWidth} must not exceed viewport ${clientWidth}`,
  ).toBeLessThanOrEqual(clientWidth + 1);
}
