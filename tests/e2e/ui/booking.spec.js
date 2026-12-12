// Admin Settings: auto-scheduling options (disabled while auto-scheduling is off) and the auto-confirm toggle.
import { test, expect } from './fixtures.js';
import { api, login, ADMIN, signInPage } from '../helpers.js';

const DEFAULTS = { autoScheduleFirstSession: true, autoScheduleLeadHours: 24, autoScheduleSearchDays: 14, autoScheduleDurationMinutes: 60, autoConfirmManualSessions: false };

test('admin settings: auto-scheduling options and auto-confirm toggle save and reload', async ({ page, pageErrors }) => {
  const ADM = await login(ADMIN);
  await api('PUT', '/admin/settings', { token: ADM.token, body: DEFAULTS });
  try {
    await signInPage(page, ADM.token, '/admin/settings');
    const lead = page.getByLabel('Earliest booking (hours from now)');
    const days = page.getByLabel('Search window (days)');
    const length = page.getByLabel('Session length');
    await expect(lead).toHaveValue('24');
    await expect(days).toHaveValue('14');
    await expect(length).toHaveValue('60');
    await expect(page.getByText('Only enable if members always keep their availability up to date.', { exact: false })).toBeVisible();

    const autoSwitch = page.getByRole('switch', { name: /Auto-schedule the first session/ });
    const confirmSwitch = page.getByRole('switch', { name: /Auto-confirm member-scheduled sessions/ });
    await autoSwitch.click();
    for (const f of [lead, days, length]) await expect(f).toBeDisabled();
    await autoSwitch.click();
    for (const f of [lead, days, length]) await expect(f).toBeEnabled();

    await lead.fill('0');
    await page.getByRole('button', { name: 'Save settings' }).click();
    // The browser's own range check blocks the submit (the page and API validate too).
    expect(await lead.evaluate((el) => el.validity.valid)).toBe(false);
    expect((await api('GET', '/admin/settings', { token: ADM.token })).body.settings.autoScheduleLeadHours).toBe(24);

    await lead.fill('2');
    await days.fill('7');
    await length.selectOption('30');
    await confirmSwitch.click();
    await expect(confirmSwitch).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.getByText('Settings saved')).toBeVisible();

    await page.reload();
    await expect(lead).toHaveValue('2');
    await expect(days).toHaveValue('7');
    await expect(length).toHaveValue('30');
    await expect(confirmSwitch).toHaveAttribute('aria-checked', 'true');
    const saved = (await api('GET', '/admin/settings', { token: ADM.token })).body.settings;
    expect(saved).toMatchObject({ autoScheduleLeadHours: 2, autoScheduleSearchDays: 7, autoScheduleDurationMinutes: 30, autoConfirmManualSessions: true });
    expect(pageErrors.filter((e) => !/status of 4\d\d/.test(e))).toEqual([]);
  } finally {
    await api('PUT', '/admin/settings', { token: ADM.token, body: DEFAULTS });
  }
});
