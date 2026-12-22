import { test, expect } from '@playwright/test';

const password = process.env.E2E_TEST_PASSWORD;
const mentorUserId = 'e2e-mentor-user-1';

test.describe('Mentora request journey', () => {
  test.skip(!password, 'Set E2E_TEST_PASSWORD and seed the disposable local test database first.');

  test('a mentee sends a mentorship request from the mentor profile', async ({ page, baseURL }, testInfo) => {
    const host = new URL(baseURL ?? 'http://localhost').hostname;
    expect(['localhost', '127.0.0.1', '::1']).toContain(host);
    const device = testInfo.project.name === 'mobile-chromium' ? 'mobile' : 'desktop';
    const email = `e2e.mentee.${device}@digizelle.test`;

    await page.goto(`/login?next=%2Fmentora%2F${mentorUserId}`);
    await page.locator('#login-email').fill(email);
    await page.locator('#login-password').fill(password!);
    await page.locator('button[type="submit"]').first().click();
    await expect(page).toHaveURL(new RegExp(`/mentora/${mentorUserId}$`), { timeout: 15_000 });

    await page.getByRole('button', { name: 'Demander un mentor' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Envoyer une demande à Mentor E2E' })).toBeVisible();
    await dialog.getByLabel('Votre message').fill('Bonjour, je souhaite progresser sur les compétences techniques et structurer mon parcours.');
    await dialog.getByRole('button', { name: 'Compétence E2E' }).click();
    await dialog.getByRole('button', { name: 'Envoyer la demande' }).click();
    await expect(dialog.getByRole('heading', { name: 'Demande envoyée !' })).toBeVisible({ timeout: 15_000 });

    const horizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(horizontalOverflow, 'mentor profile and request dialog should fit the viewport').toBe(false);
  });
});
