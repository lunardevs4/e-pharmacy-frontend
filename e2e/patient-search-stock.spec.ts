import { test, expect } from '@playwright/test';

test.describe('Patient search and pharmacy stock update journey', () => {
  test('patient sees updated stock after pharmacy updates inventory', async ({ page }) => {
    let currentStock = 12;
    let currentPrice = 1500;

    // Intercept backend API calls so the journey runs deterministically without a live DB
    await page.route('**/api/v1/auth/csrf-token', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { csrfToken: 'playwright-csrf' } }),
      });
    });

    await page.route('**/api/v1/auth/refresh', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { accessToken: 'playwright-token' } }),
      });
    });

    await page.route('**/api/v1/users/profile', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            id: 'patient-user-1',
            email: 'patient@example.com',
            firstName: 'Jean',
            lastName: 'Mutabazi',
            role: 'PATIENT',
          },
        }),
      });
    });

    await page.route('**/api/v1/notifications*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [] }),
      });
    });

    await page.route('**/api/v1/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            id: 'patient-user-1',
            email: 'patient@example.com',
            firstName: 'Jean',
            lastName: 'Mutabazi',
            role: 'PATIENT',
          },
        }),
      });
    });

    await page.route('**/api/v1/insurance/providers*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [] }),
      });
    });

    await page.route('**/api/v1/patients/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [] }),
      });
    });

    await page.route('**/api/v1/search/medicines*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: [
            {
              pharmacyId: 'pharm-1',
              pharmacyName: 'Kigali Central Pharmacy',
              pharmacyAddress: 'KG 11 Ave, Kigali',
              phone: '+250788111222',
              lat: -1.9441,
              lng: 30.0619,
              distance: 1.2,
              quantity: currentStock,
              stock: currentStock,
              price: currentPrice,
              isOpen: true,
              medicine: {
                id: 'med-1',
                tradeName: 'Amoxicillin 500mg',
                genericName: 'Amoxicillin',
                dosage: '500mg',
                form: 'Capsule',
                prescriptionRequired: false,
              },
            },
          ],
        }),
      });
    });

    // 1. Patient searches for Amoxicillin
    await page.addInitScript(() => {
      localStorage.setItem(
        'auth-storage',
        JSON.stringify({
          state: {
            user: {
              id: 'patient-user-1',
              email: 'patient@example.com',
              name: 'Jean Mutabazi',
              role: 'PATIENT',
            },
            isAuthenticated: true,
          },
          version: 0,
        }),
      );
    });

    await page.goto('/patient/search');
    const searchInput = page.getByRole('textbox', { name: /search medicine name/i });
    await searchInput.fill('Amoxicillin');
    await page.getByRole('button', { name: /^search$/i }).click();

    await expect(page.getByText('Amoxicillin 500mg')).toBeVisible();
    await expect(page.getByText('1500 RWF')).toBeVisible();

    // 2. Simulate pharmacy updating stock & price
    currentStock = 3;
    currentPrice = 1800;

    // 3. Patient re-runs search and sees the updated price/stock
    await searchInput.fill('Amoxicillin 500mg');
    await page.getByRole('button', { name: /^search$/i }).click();
    await expect(page.getByText('1800 RWF')).toBeVisible();
  });
});
