import { expect, test } from '@playwright/test';
import { FAN, loginViaUi, logoutViaUi } from './helpers';

test.describe('authentication', () => {
  test('a guest is sent to sign in and returns to the requested page after login', async ({ page }) => {
    await page.goto('/profile');
    await expect(page).toHaveURL(/\/login\?next=%2Fprofile/);
    await expect(page.getByRole('heading', { name: 'Sign in to Krikbuzz Live' })).toBeVisible();

    await page.getByLabel('Email address').fill(FAN.email);
    await page.getByLabel('Password', { exact: true }).fill(FAN.password);
    await page.locator('form').getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByRole('heading', { name: 'Profile', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Account menu for/ })).toBeVisible();
  });

  test('wrong credentials show a clear error and keep the user on the sign in page', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email address').fill(FAN.email);
    await page.getByLabel('Password', { exact: true }).fill('DefinitelyWrong1');
    await page.locator('form').getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByText('Invalid email or password')).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('client side validation rejects an invalid sign in form', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email address').fill('not-an-email');
    await page.getByLabel('Password', { exact: true }).fill('');
    await page.locator('form').getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByText('Enter a valid email address').first()).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('a new fan can sign up, change theme, save settings and sign out', async ({ page }) => {
    const email = `e2e.fan.${Date.now()}@krikbuzz.test`;

    await page.goto('/signup');
    await expect(page.getByRole('heading', { name: 'Join Krikbuzz Live' })).toBeVisible();
    await page.getByLabel('Full name').fill('E2E Tester');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('E2ePassw0rd!');
    await page.getByLabel('Confirm password').fill('E2ePassw0rd!');
    await page
      .locator('form')
      .getByRole('button', { name: /Create fan account|Creating your account/i })
      .click();

    await expect(page.getByRole('button', { name: 'Account menu for E2E Tester' })).toBeVisible({ timeout: 20_000 });
    await expect(page).toHaveURL(/\/$/);

    // The new account can open its profile.
    await page.goto('/profile');
    await expect(page.getByRole('heading', { name: 'Profile', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save profile' })).toBeVisible();

    // Theme switch is available from the header on every page.
    await page.getByRole('button', { name: 'Change colour theme' }).click();
    await page.getByRole('menuitem', { name: 'Dark' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    // Settings persist to the account.
    await page.goto('/settings');
    await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
    await expect(page.getByRole('radiogroup', { name: 'Theme' })).toBeVisible();
    await page.getByRole('switch').first().click();
    await page.getByRole('button', { name: 'Save preferences' }).click();
    await expect(page.getByText('Preferences saved')).toBeVisible({ timeout: 15_000 });

    await logoutViaUi(page);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('link', { name: 'Sign in' }).first()).toBeVisible();
  });

  test('a signed in fan cannot open the admin area', async ({ page }) => {
    await loginViaUi(page, FAN.email, FAN.password);
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Administrator access required' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to home' })).toBeVisible();
  });
});
