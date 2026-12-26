import { test, expect } from '@playwright/test';

const shouldRunLive = process.env.PLAYWRIGHT_LIVE_DB === 'true';

test.describe('Live DB Patient Search + Stock Update Journey', () => {
  test.skip(!shouldRunLive, 'Set PLAYWRIGHT_LIVE_DB=true with running backend + PostgreSQL + Redis');

  test('patient sees real PostgreSQL stock update after pharmacy owner updates inventory', async ({ page, browser }) => {
    // 1. Patient logs in via real backend API (using page.request so browser context receives auth cookies)
    const loginRes = await page.request.post('/api/v1/auth/login', {
      data: { email: 'patient@test.rw', password: 'TestPass123!' },
    });
    expect(loginRes.ok()).toBeTruthy();
    const loginBody = await loginRes.json();
    const patientUser = loginBody.data.user || loginBody.data;

    await page.addInitScript((user) => {
      localStorage.setItem(
        'auth-storage',
        JSON.stringify({
          state: {
            user: {
              id: user.id,
              email: user.email,
              name: `${user.firstName || 'Aline'} ${user.lastName || 'Uwimana'}`.trim(),
              role: 'PATIENT',
            },
            isAuthenticated: true,
          },
          version: 0,
        }),
      );
    }, patientUser);

    await page.goto('/patient/search');
    const searchInput = page.getByRole('textbox', { name: /search medicine name/i });
    await searchInput.fill('Amoxicillin');
    await page.getByRole('button', { name: /^search$/i }).click();

    await expect(page.getByText('Amoxicillin 500mg')).toBeVisible();
    await expect(page.getByText('1500 RWF')).toBeVisible();

    // 2. Pharmacy owner logs in in an isolated context and updates inventory price in real PostgreSQL
    const ownerCtx = await browser.newContext();
    const ownerLogin = await ownerCtx.request.post('/api/v1/auth/login', {
      data: { email: 'owner1@test.rw', password: 'TestPass123!' },
    });
    expect(ownerLogin.ok()).toBeTruthy();

    const csrfRes = await ownerCtx.request.get('/api/v1/auth/csrf-token');
    const csrfData = await csrfRes.json();
    const csrfToken = csrfData.data.csrfToken;

    const pharmaciesRes = await ownerCtx.request.get('/api/v1/pharmacies');
    const pharmaciesData = await pharmaciesRes.json();
    const pharmaciesList = Array.isArray(pharmaciesData.data) ? pharmaciesData.data : pharmaciesData.data?.data || [];
    const p1 = pharmaciesList.find((p: any) => p.name === 'Kigali Central Test Pharmacy');
    expect(p1).toBeTruthy();

    const invRes = await ownerCtx.request.get(`/api/v1/pharmacies/${p1.id}/inventory`);
    const invData = await invRes.json();
    const invList = Array.isArray(invData.data) ? invData.data : invData.data?.data || [];
    const amoxInv = invList.find((i: any) => i.medicine?.tradeName === 'Amoxicillin 500mg');
    expect(amoxInv).toBeTruthy();

    const patchRes = await ownerCtx.request.patch(`/api/v1/pharmacies/${p1.id}/inventory/${amoxInv.id}`, {
      headers: { 'x-csrf-token': csrfToken },
      data: { price: 1750, quantity: 18 },
    });
    expect(patchRes.ok()).toBeTruthy();
    await ownerCtx.close();

    // 3. Patient searches again and sees the updated price from real PostgreSQL
    await searchInput.fill('Amoxicillin 500mg');
    await page.getByRole('button', { name: /^search$/i }).click();
    await expect(page.getByText('1750 RWF')).toBeVisible();
  });
});
