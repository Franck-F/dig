import { test, expect } from '@playwright/test';

const email = process.env.E2E_TEST_EMAIL ?? 'e2e.mentee@digizelle.test';
const password = process.env.E2E_TEST_PASSWORD;

test.describe('authenticated account settings', () => {
  test.skip(!email || !password, 'Set local E2E_TEST_EMAIL and E2E_TEST_PASSWORD after seeding the local test database.');

  test('signs in and opens the account settings page', async ({ page, baseURL }) => {
    const host = new URL(baseURL ?? 'http://localhost').hostname;
    expect(['localhost', '127.0.0.1', '::1']).toContain(host);

    await page.goto('/login?next=%2Faccount%2Fsettings');
    await page.locator('#login-email').fill(email!);
    await page.locator('#login-password').fill(password!);
    await page.locator('button[type="submit"]').first().click();

    await expect(page).toHaveURL(/\/account\/settings(?:\?|$)/, { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: /bonjour compte/i })).toBeVisible();
    await expect(page.getByText(/mon profil mentorat/i)).toBeVisible();
    const horizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(horizontalOverflow, 'account settings should fit the viewport without horizontal scrolling').toBe(false);

    const unnamedControls = await page.locator('a,button,input:not([type="hidden"]),select,textarea').evaluateAll((controls) =>
      controls
        .filter((control) => {
          const element = control as HTMLElement;
          const style = window.getComputedStyle(element);
          const visible = style.visibility !== 'hidden' && style.display !== 'none' && element.getClientRects().length > 0;
          if (!visible) return false;
          const labelledBy = element.getAttribute('aria-labelledby')
            ?.split(/\s+/)
            .map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
            .join(' ');
          const labels = 'labels' in element
            ? Array.from((element as HTMLInputElement).labels ?? []).map((label) => label.textContent?.trim() ?? '').join(' ')
            : '';
          const name = element.getAttribute('aria-label') || labelledBy || labels || element.getAttribute('title') ||
            element.textContent?.trim() || element.getAttribute('alt') || element.getAttribute('placeholder');
          return !name?.trim();
        })
        .map((control) => (control as HTMLElement).outerHTML.slice(0, 180)),
    );
    expect(unnamedControls, 'visible interactive controls should expose an accessible name').toEqual([]);
  });
});
