// Profile editing, skills, suggestions, and stored-XSS rendering in the browser.
import { test, expect, unexpected } from './fixtures.js';
import { api, register, signInPage } from '../helpers.js';

const XSS = '<img src=x onerror="window.__xss=1"><script>window.__xss=1</script>';

test('profile API: edit fields, add/update/remove skills, suggestions', async () => {
  const u = await register();
  const upd = await api('PUT', '/users/me', { token: u.token, body: { bio: 'Hello there', location: 'Pune, India', languages: ['English', 'Hindi'], availability: ['weekday-evenings'], learningPreferences: ['video-call'], experienceLevel: 'intermediate' } });
  expect(upd.status).toBe(200);
  expect((await api('PUT', '/users/me', { token: u.token, body: { availability: ['someday'] } })).status).toBeGreaterThanOrEqual(400);
  expect((await api('PUT', '/users/me', { token: u.token, body: { bio: 'x'.repeat(501) } })).status).toBeGreaterThanOrEqual(400);
  const me = (await api('GET', '/auth/me', { token: u.token })).body.user;
  expect(me.location).toBe('Pune, India');
  expect(me.languages).toEqual(['English', 'Hindi']);

  const sugg = await api('GET', '/skills/suggest?q=Rea');
  expect(sugg.status).toBe(200);
  expect(JSON.stringify(sugg.body)).toMatch(/React/);
  const react = (await api('GET', '/skills?q=React&limit=5')).body.items.find((s) => s.name === 'React');
  const added = await api('POST', '/users/me/skills', { token: u.token, body: { skillId: react._id, type: 'learn', proficiencyLevel: 'beginner' } });
  expect(added.status).toBe(201);
  const mine = (await api('GET', '/users/me/skills', { token: u.token })).body;
  const entry = mine.learn.find((s) => s.skill._id === react._id);
  expect((await api('PUT', `/users/me/skills/${entry._id}`, { token: u.token, body: { proficiencyLevel: 'advanced' } })).status).toBe(200);
  expect((await api('PUT', `/users/me/skills/${entry._id}`, { token: u.token, body: { proficiencyLevel: 'guru' } })).status).toBeGreaterThanOrEqual(400);
  expect((await api('DELETE', `/users/me/skills/${entry._id}`, { token: u.token })).status).toBe(200);
  expect((await api('GET', '/users/me/skills', { token: u.token })).body.learn.some((s) => s.skill._id === react._id)).toBe(false);
});

test('profile page: edit and save bio in the UI', async ({ page, pageErrors }) => {
  const u = await register();
  await signInPage(page, u.token, '/profile');
  const bio = page.locator('textarea').first();
  await expect(bio).toBeVisible();
  await bio.fill('I like teaching chess.');
  await page.getByRole('button', { name: /save/i }).first().click();
  await expect(page.getByText(/saved|updated/i).first()).toBeVisible();
  await page.reload();
  await expect(page.locator('textarea').first()).toHaveValue('I like teaching chess.');
  expect(unexpected(pageErrors)).toEqual([]);
});

test('XSS in bio renders as text on the public profile', async ({ page }) => {
  const u = await register();
  await api('PUT', '/users/me', { token: u.token, body: { bio: XSS } });
  await page.goto(`/users/${u.user._id}`);
  await expect(page.getByText('<script>window.__xss=1</script>', { exact: false })).toBeVisible();
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
});
