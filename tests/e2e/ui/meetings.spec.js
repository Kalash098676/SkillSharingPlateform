// What the admin and a participant see between confirmation and Start: the meeting appears under "Scheduled"
// live, the room says "not started yet", and it opens by itself once the partner starts the session.
import { test, expect, newUser, unexpected } from './fixtures.js';
import { api, login, demo, ADMIN, signInPage, acceptedExchange, soon, cleanupPairSessions } from '../helpers.js';

test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } });

test('confirmed session → admin Scheduled (live) → room locked before Start → opens on Start', async ({ browser }) => {
  const [A, P, ADM] = await Promise.all([login(demo('aarav')), login(demo('priya')), login(ADMIN)]);
  const { ex, teach } = await acceptedExchange(A, P);
  await cleanupPairSessions(A, P);

  const adm = await newUser(browser);
  await signInPage(adm.page, ADM.token, '/admin/meetings');
  await adm.page.getByRole('tab', { name: /^Scheduled/ }).click();

  const title = `Scheduled room ${Date.now()}`;
  const s = (await api('POST', '/sessions', { token: A.token, body: { exchangeId: ex._id, skillId: teach, title, duration: 30, scheduledDate: soon(6) } })).body.session;
  const roomId = (await api('PATCH', `/sessions/${s._id}/accept`, { token: P.token })).body.session.meeting.roomId;
  await expect(adm.page.getByText(title)).toBeVisible({ timeout: 15_000 }); // pushed by admin:meeting-updated, no reload
  await expect(adm.page.getByText('Meetings are created when a study session is confirmed.')).toHaveCount(0);
  await adm.page.getByRole('tab', { name: /^All/ }).click();
  await expect(adm.page.getByText(title)).toBeVisible();

  // Priya opens the room link before the session starts.
  const p = await newUser(browser, { permissions: ['camera', 'microphone'] });
  await signInPage(p.page, P.token, `/meeting/${roomId}`);
  await expect(p.page.getByText('Meeting unavailable')).toBeVisible();
  await expect(p.page.getByText(/not started yet/)).toBeVisible();

  // Aarav starts it: Priya's page loads the room without a refresh.
  expect((await api('PATCH', `/sessions/${s._id}/start`, { token: A.token })).status).toBe(200);
  await expect(p.page.getByText('Meeting unavailable')).toHaveCount(0, { timeout: 15_000 });
  await expect(p.page.getByRole('button', { name: /Join/ }).first()).toBeVisible({ timeout: 15_000 });

  await api('PATCH', `/sessions/${s._id}/complete`, { token: A.token });
  await api('PATCH', `/sessions/${s._id}/complete`, { token: P.token });
  expect(unexpected(adm.errors)).toEqual([]);
  expect(unexpected(p.errors)).toEqual([]);
  await adm.context.close();
  await p.context.close();
});
