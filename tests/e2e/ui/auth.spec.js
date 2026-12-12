// Register, login, logout, persistence, password reset and route guards in the browser.
import { test, expect, unexpected, apiContext } from './fixtures.js';
import { api, demo, ADMIN, register, signInPage, freshIp } from '../helpers.js';

const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

async function fillLogin(page, email, password) {
  await page.getByPlaceholder('you@example.com').fill(email);
  await page.getByPlaceholder('••••••••').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
}

test.describe('register', () => {
  test('client-side validation', async ({ page }) => {
    await page.goto('/register');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText('Please enter your full name')).toBeVisible();
    await expect(page.getByText('Please enter a valid email')).toBeVisible();
    await page.getByPlaceholder('Jane Doe').fill('QA Person');
    await page.getByPlaceholder('you@example.com').fill('not-an-email');
    await page.getByPlaceholder('At least 8 characters').fill('short');
    await page.getByPlaceholder('Repeat your password').fill('different');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText('Please enter a valid email')).toBeVisible();
    await expect(page.getByText(/at least 8 characters/i).last()).toBeVisible();
    await expect(page.getByText('Passwords do not match')).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test('photo: wrong type and >2MB rejected in the form', async ({ page }) => {
    await page.goto('/register');
    const input = page.locator('input[type=file]');
    await input.setInputFiles({ name: 'doc.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') });
    await expect(page.getByText(/JPG, PNG, WEBP or GIF/)).toBeVisible();
    await input.setInputFiles({ name: 'big.png', mimeType: 'image/png', buffer: Buffer.concat([PNG_1PX, Buffer.alloc(2.1 * 1024 * 1024)]) });
    await expect(page.getByText('Image must be smaller than 2 MB')).toBeVisible();
  });

  test('duplicate email shows the server error', async ({ page }) => {
    await page.goto('/register');
    await page.getByPlaceholder('Jane Doe').fill('Dup Person');
    await page.getByPlaceholder('you@example.com').fill('aarav@demo.skillbridge.app');
    await page.getByPlaceholder('At least 8 characters').fill('Dup-pass123');
    await page.getByPlaceholder('Repeat your password').fill('Dup-pass123');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText('An account with this email already exists').first()).toBeVisible();
  });

  test('brand-new user with photo lands on onboarding', async ({ page, pageErrors }) => {
    await page.goto('/register');
    await page.locator('input[type=file]').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: PNG_1PX });
    await page.getByPlaceholder('Jane Doe').fill('Nina Newcomer');
    await page.getByPlaceholder('you@example.com').fill(`nina${Date.now()}@example.com`);
    await page.getByPlaceholder('At least 8 characters').fill('Nina-pass123');
    await page.getByPlaceholder('Repeat your password').fill('Nina-pass123');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/profile\?onboarding=1/);
    expect(unexpected(pageErrors)).toEqual([]);
  });
});

test.describe('login / logout / persistence', () => {
  test('wrong password, unknown email, then success', async ({ page }) => {
    await page.goto('/login');
    await fillLogin(page, 'aarav@demo.skillbridge.app', 'Wrong-pass1');
    await expect(page.getByText('Invalid email or password')).toBeVisible();
    await fillLogin(page, 'ghost@example.com', 'Wrong-pass1');
    await expect(page.getByText('Invalid email or password')).toBeVisible();
    await fillLogin(page, demo('aarav').email, demo('aarav').password);
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test('after login, returns to the page that required it', async ({ page }) => {
    await page.goto('/sessions');
    await expect(page).toHaveURL(/\/login/);
    await fillLogin(page, demo('sofia').email, demo('sofia').password);
    await expect(page).toHaveURL(/\/sessions/);
  });

  test('"Use admin login" fills the demo admin and lands on /admin', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Use admin login' }).click();
    await expect(page.getByPlaceholder('you@example.com')).toHaveValue(ADMIN.email);
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page).toHaveURL(/\/admin$/);
  });

  test('refresh keeps the session; logout clears it', async ({ page }) => {
    await page.goto('/login');
    await fillLogin(page, demo('priya').email, demo('priya').password);
    await expect(page).toHaveURL(/\/dashboard/);
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard/);
    await page.goto('/sessions');
    await page.reload();
    await expect(page).toHaveURL(/\/sessions/);
    await page.getByRole('button', { name: /log ?out/i }).first().click().catch(async () => {
      await page.getByRole('button', { name: /account|menu|profile/i }).first().click();
      await page.getByRole('button', { name: /log ?out/i }).first().click();
    });
    await expect(page).toHaveURL(/\/(login)?$/);
    expect(await page.evaluate(() => localStorage.getItem('sb_token'))).toBeNull();
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);
  });

  test('invalid / expired token → /login', async ({ page }) => {
    await signInPage(page, 'eyJhbGciOiJIUzI1NiJ9.eyJpZCI6IjEyMyJ9.bad', '/dashboard');
    await expect(page).toHaveURL(/\/login/);
    expect(await page.evaluate(() => localStorage.getItem('sb_token'))).toBeNull();
  });

  test('rate limit message after many failed logins', async ({ browser }) => {
    const ctx = await apiContext(browser);
    const page = await ctx.newPage();
    await page.goto('/login');
    test.setTimeout(120_000);
    await page.getByPlaceholder('you@example.com').fill('ghost@example.com');
    for (let i = 0; i < 31; i++) {
      await page.getByPlaceholder('••••••••').fill(`Wrong-pass${i}`);
      await Promise.all([page.waitForResponse((r) => r.url().includes('/auth/login')), page.getByRole('button', { name: 'Log in' }).click()]);
    }
    await expect(page.getByText(/Too many attempts/)).toBeVisible();
    await ctx.close();
  });
});

test.describe('password reset', () => {
  test('forgot → dev reset link → new password → login', async ({ page }) => {
    const u = await register();
    await page.goto('/forgot-password');
    await page.getByPlaceholder('you@example.com').fill(u.email);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    const link = page.locator('a[href^="/reset-password/"]');
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(/\/reset-password\//);
    const pw = page.locator('input[type=password]');
    await pw.nth(0).fill('Brand-new123');
    await pw.nth(1).fill('Brand-new123');
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    expect((await api('POST', '/auth/login', { body: { email: u.email, password: 'Brand-new123' }, ip: freshIp() })).status).toBe(200);
    expect((await api('POST', '/auth/login', { body: { email: u.email, password: u.password }, ip: freshIp() })).status).toBe(401);
  });

  test('invalid token shows an error', async ({ page }) => {
    await page.goto('/reset-password/definitely-not-valid');
    const pw = page.locator('input[type=password]');
    await pw.nth(0).fill('Brand-new123');
    await pw.nth(1).fill('Brand-new123');
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(page.getByText('This reset link is invalid or has expired')).toBeVisible();
  });
});

test.describe('route guards', () => {
  test('guest → /login for member and admin pages', async ({ page }) => {
    for (const p of ['/dashboard', '/sessions', '/admin', '/admin/meetings', '/notifications']) {
      await page.goto(p);
      await expect(page, p).toHaveURL(/\/login/);
    }
  });
  test('member: /login → /dashboard, /admin/* → /dashboard', async ({ page }) => {
    const { token } = await (await import('../helpers.js')).login(demo('emily'));
    await signInPage(page, token, '/login');
    await expect(page).toHaveURL(/\/dashboard/);
    for (const p of ['/admin', '/admin/users', '/admin/meetings', '/admin/notifications']) {
      await page.goto(p);
      await expect(page, p).toHaveURL(/\/dashboard/);
    }
  });
  test('admin: member pages → /admin, admin notifications page works', async ({ page }) => {
    const { token } = await (await import('../helpers.js')).login(ADMIN);
    await signInPage(page, token, '/dashboard');
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto('/notifications');
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto('/admin/notifications');
    await expect(page).toHaveURL(/\/admin\/notifications$/);
    await expect(page.getByRole('heading', { name: 'Notifications' }).first()).toBeVisible();
  });
});

test('suspended while online → logged out live, reactivated → can log in', async ({ page }) => {
  const u = await register();
  const admin = await (await import('../helpers.js')).login(ADMIN);
  await signInPage(page, u.token, '/dashboard');
  await expect(page).toHaveURL(/\/dashboard/);
  await api('PATCH', `/admin/users/${u.user._id}/status`, { token: admin.token, body: { status: 'suspended', reason: 'QA live check' } });
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByText(/suspended/i).first()).toBeVisible();
  await fillLogin(page, u.email, u.password);
  await expect(page.getByText(/suspended/i).first()).toBeVisible();
  await api('PATCH', `/admin/users/${u.user._id}/status`, { token: admin.token, body: { status: 'active' } });
  await fillLogin(page, u.email, u.password);
  await expect(page).toHaveURL(/\/dashboard/);
});
