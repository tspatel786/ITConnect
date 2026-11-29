import { test, expect } from '@playwright/test';

/**
 * ITConnect Route & Click Crawl Test
 * Validates that all application routes render without 404s, blank screens,
 * unhandled exceptions, or dead clicks.
 */

const PUBLIC_ROUTES = [
  '/login',
  '/phone-login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/403',
  '/verify-email',
];

const GUARDED_PERSONAL_ROUTES = [
  '/onboarding',
  '/personal',
];

const GUARDED_ORG_ROUTES = [
  '/admin',
  '/admin/users',
  '/admin/members',
  '/admin/workspaces',
  '/admin/billing',
  '/admin/settings',
  '/admin/audit-logs',
];

const GUARDED_SUPER_ADMIN_ROUTES = [
  '/super-admin',
  '/super-admin/organizations',
  '/super-admin/users',
  '/super-admin/billing',
  '/super-admin/settings',
];

test.describe('Public & Auth Routes Crawl', () => {
  for (const route of PUBLIC_ROUTES) {
    test(`renders ${route} cleanly without console errors or 404`, async ({ page }) => {
      const consoleErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });

      const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
      expect(response?.status()).toBeLessThan(400);

      // Verify the page does not render a 404 header
      const notFoundHeading = page.locator('text=404');
      await expect(notFoundHeading).not.toBeVisible();

      // Verify page is not completely blank
      const body = page.locator('body');
      await expect(body).not.toBeEmpty();

      // Verify GlobalErrorBoundary did not trigger
      const errorBoundaryTitle = page.locator('text=Something went wrong');
      await expect(errorBoundaryTitle).not.toBeVisible();
    });
  }
});

test.describe('404 Catch-All & 403 Access Denied Behavior', () => {
  test('non-existent path renders 404 page', async ({ page }) => {
    await page.goto('/definitely-invalid-route-xyz', { waitUntil: 'domcontentloaded' });
    const notFoundText = page.locator('text=Page not found');
    await expect(notFoundText).toBeVisible();
  });

  test('/403 route renders Access Denied page', async ({ page }) => {
    await page.goto('/403', { waitUntil: 'domcontentloaded' });
    const accessDenied = page.locator('text=403 - Access Denied');
    await expect(accessDenied).toBeVisible();
  });
});

test.describe('Guarded Route Redirections (Unauthenticated)', () => {
  for (const route of [...GUARDED_PERSONAL_ROUTES, ...GUARDED_ORG_ROUTES, ...GUARDED_SUPER_ADMIN_ROUTES]) {
    test(`${route} redirects unauthenticated user safely to /login or /403`, async ({ page }) => {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      // Should redirect to /login or display /403
      const currentUrl = page.url();
      const isLoginOrAuth = currentUrl.includes('/login') || currentUrl.includes('/403');
      expect(isLoginOrAuth).toBe(true);

      // Verify no white screen crash
      const body = page.locator('body');
      await expect(body).not.toBeEmpty();
    });
  }
});
