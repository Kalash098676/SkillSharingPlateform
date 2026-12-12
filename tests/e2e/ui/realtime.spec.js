// Two members (Aarav = User A, Priya = User B) in separate browser contexts at the same time,
// plus an admin window: chat, session lifecycle, meeting room, live notifications.
import { test, expect, newUser, unexpected } from './fixtures.js';
import { api, login, demo, ADMIN, signInPage, acceptedExchange, soon, cleanupPairSessions } from '../helpers.js';

test.describe.configure({ mode: 'serial' });
const MEDIA = { permissions: ['camera', 'microphone'] };
test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } });

let A, P, ADM, convId, ex, teach;
test.beforeAll(async () => {
  [A, P, ADM] = await Promise.all([login(demo('aarav')), login(demo('priya')), login(ADMIN)]);
  ({ ex, teach } = await acceptedExchange(A, P));
  await cleanupPairSessions(A, P);
  convId = (await api('GET', '/conversations', { token: A.token })).body.conversations.find((c) => c.otherUser._id === P.user._id)._id;
});

test('chat: messages both ways in real time, no toast for the open conversation, unread badge elsewhere', async ({ browser }) => {
  const a = await newUser(browser);
  const p = await newUser(browser);
  await signInPage(a.page, A.token, `/chat/${convId}`);
  await signInPage(p.page, P.token, `/chat/${convId}`);
  const box = (pg) => pg.getByPlaceholder('Write a message…');
  await expect(box(a.page)).toBeVisible();
  await expect(box(p.page)).toBeVisible();

  const t1 = `ping ${Date.now()}`;
  await box(a.page).fill(t1);
  await a.page.getByRole('button', { name: 'Send message' }).click();
  await expect(p.page.locator('section').getByText(t1)).toBeVisible();
  await expect(p.page.locator('[role=status]').filter({ hasText: /New message/ })).toHaveCount(0); // no toast in the open chat

  const t2 = `<b>pong</b> ${Date.now()}`;
  await box(p.page).fill(t2);
  await p.page.keyboard.press('Enter');
  await expect(a.page.locator('section').getByText(t2)).toBeVisible(); // rendered as text, not HTML

  // Priya leaves the chat: a new message shows the bell badge and a toast.
  await p.page.goto('/dashboard');
  const bell = p.page.getByRole('button', { name: /^Notifications/ });
  await expect(bell).toBeVisible();
  const t3 = `are you there ${Date.now()}`;
  await box(a.page).fill(t3);
  await a.page.getByRole('button', { name: 'Send message' }).click();
  await expect(bell).toHaveAttribute('aria-label', /unread/);
  await expect(p.page.getByText(/New message from Aarav/).first()).toBeVisible();

  expect(unexpected(a.errors)).toEqual([]);
  expect(unexpected(p.errors)).toEqual([]);
  await a.context.close(); await p.context.close();
});

test('session: propose → partner sees it live → accept → start → both join the meeting → admin sees Live → complete', async ({ browser }) => {
  test.setTimeout(150_000);
  const a = await newUser(browser, MEDIA);
  const p = await newUser(browser, MEDIA);
  const adm = await newUser(browser);
  await signInPage(a.page, A.token, '/sessions?tab=upcoming');
  await signInPage(p.page, P.token, '/sessions?tab=pending');
  await signInPage(adm.page, ADM.token, '/admin/meetings');

  const title = `UI session ${Date.now() % 100000}`;
  const created = await api('POST', '/sessions', { token: A.token, body: { exchangeId: ex._id, skillId: teach, title, duration: 30, scheduledDate: soon(6) } });
  expect(created.status).toBe(201);

  const pCard = p.page.locator('div').filter({ hasText: title }).filter({ has: p.page.getByRole('button', { name: 'Accept' }) }).last();
  await expect(pCard).toBeVisible(); // arrived without reload
  await pCard.getByRole('button', { name: 'Accept' }).click();
  await expect(p.page.getByText('Session confirmed!')).toBeVisible();

  const aCard = a.page.locator('div').filter({ hasText: title }).filter({ has: a.page.getByRole('button', { name: 'Start session' }) }).last();
  await expect(aCard).toBeVisible();
  await aCard.getByRole('button', { name: 'Start session' }).click();
  await expect(a.page.getByText(/Session started!/)).toBeVisible();

  // Admin console: the new meeting appears without a reload.
  await expect(adm.page.getByText(title)).toBeVisible({ timeout: 15_000 });

  // Both join
  for (const u of [a, p]) {
    await u.page.goto('/sessions?tab=upcoming');
    await u.page.getByRole('button', { name: /Join Study Meeting/ }).first().click();
    await expect(u.page).toHaveURL(/\/meeting\//);
    await expect(u.page.getByText('Back to sessions')).toBeVisible(); // lobby rendered (sessions page fully gone)
    await expect(u.page.getByRole('button', { name: /Join Study Meeting/ })).toHaveCount(1);
    await u.page.getByRole('button', { name: /Join Study Meeting/ }).click();
    await expect(u.page.getByRole('button', { name: 'Leave meeting' })).toBeVisible({ timeout: 20_000 });
  }
  await adm.page.getByRole('tab', { name: /^Live/ }).click();
  await expect(adm.page.getByText(title)).toBeVisible({ timeout: 15_000 });

  // Leave and complete (both confirm) → admin Completed tab
  for (const u of [a, p]) await u.page.getByRole('button', { name: 'Leave meeting' }).click();
  const sid = created.body.session._id;
  await api('PATCH', `/sessions/${sid}/complete`, { token: A.token });
  await api('PATCH', `/sessions/${sid}/complete`, { token: P.token });
  await adm.page.getByRole('tab', { name: /^Completed/ }).click();
  await expect(adm.page.getByText(title)).toBeVisible({ timeout: 15_000 });

  expect(unexpected(adm.errors)).toEqual([]);
  for (const u of [a, p, adm]) await u.context.close();
});

test('notifications: badge, dropdown, mark all, click-through, view all, full page (member)', async ({ browser }) => {
  const p = await newUser(browser);
  await signInPage(p.page, P.token, '/dashboard');
  // Something new arrives live
  await api('POST', '/sessions', { token: A.token, body: { exchangeId: ex._id, skillId: teach, title: `Notify me ${Date.now() % 1e5}`, duration: 30, scheduledDate: soon(60 * 24 * 40) } });
  const bell = p.page.getByRole('button', { name: /^Notifications/ });
  await expect(bell).toHaveAttribute('aria-label', /unread/);
  await bell.click();
  const panel = p.page.locator('div.absolute').filter({ hasText: 'View all notifications' });
  await expect(panel.getByText(/proposed a session|new session|session/i).first()).toBeVisible();
  await panel.getByRole('button').filter({ hasText: /session/i }).first().click();
  await expect(p.page).toHaveURL(/\/sessions/);

  await bell.click();
  await p.page.getByRole('link', { name: 'View all notifications' }).click();
  await expect(p.page).toHaveURL(/\/notifications$/);
  await p.page.getByRole('tab', { name: /^Unread/ }).click();
  await p.page.getByRole('button', { name: /Mark all as read/ }).first().click();
  await expect(p.page.getByText('No unread notifications')).toBeVisible();
  await expect(bell).toHaveAttribute('aria-label', 'Notifications');
  await p.page.getByRole('tab', { name: /^All/ }).click();
  const before = await p.page.getByRole('button', { name: 'Delete notification' }).count();
  await p.page.getByRole('button', { name: 'Delete notification' }).first().click();
  await expect(p.page.getByRole('button', { name: 'Delete notification' })).toHaveCount(before === 15 ? 15 : before - 1);
  if (await p.page.getByRole('button', { name: /next/i }).isVisible().catch(() => false)) {
    await p.page.getByRole('button', { name: /next/i }).click();
    await expect(p.page.getByRole('button', { name: 'Delete notification' }).first()).toBeVisible();
  }
  expect(unexpected(p.errors)).toEqual([]);
  await p.context.close();
});

test('notifications: admin bell → View all opens /admin/notifications', async ({ browser }) => {
  const adm = await newUser(browser);
  await signInPage(adm.page, ADM.token, '/admin');
  await adm.page.getByRole('button', { name: /^Notifications/ }).click();
  await adm.page.getByRole('link', { name: 'View all notifications' }).click();
  await expect(adm.page).toHaveURL(/\/admin\/notifications$/);
  await expect(adm.page.getByRole('tab', { name: /^Unread/ })).toBeVisible();
  expect(unexpected(adm.errors)).toEqual([]);
  await adm.context.close();
});
