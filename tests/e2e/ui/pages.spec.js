// Every page × role × viewport × colour scheme: renders, no horizontal overflow, no console/network errors,
// readable text (contrast heuristic). Screenshots land in tests/e2e/screens for a manual look.
import { test, expect, apiContext, unexpected } from './fixtures.js';
import { api, login, demo, ADMIN, WEB_URL, watchErrors, acceptedExchange } from '../helpers.js';

const VIEWPORTS = { mobile: { width: 375, height: 800 }, tablet: { width: 768, height: 1000 }, desktop: { width: 1440, height: 900 } };

let ids = {};
test.beforeAll(async () => {
  const [A, P] = await Promise.all([login(demo('aarav')), login(demo('priya'))]);
  await acceptedExchange(A, P);
  ids.token = { member: A.token, admin: (await login(ADMIN)).token };
  ids.skill = (await api('GET', '/skills?limit=1')).body.items[0]._id;
  ids.user = P.user._id;
  ids.conv = (await api('GET', '/conversations', { token: A.token })).body.conversations[0]?._id;
  ids.match = (await api('GET', '/matches?tab=confirmed', { token: A.token })).body.items?.[0]?._id
    || (await api('GET', '/matches?tab=discover', { token: A.token })).body.items?.[0]?._id;
});

const PAGES = {
  guest: () => ['/', '/about', '/explore', `/skills/${ids.skill}`, `/users/${ids.user}`, '/login', '/register', '/forgot-password', '/this-page-does-not-exist'],
  member: () => ['/dashboard', '/profile', '/matches', ...(ids.match ? [`/matches/${ids.match}`] : []), '/explore', `/skills/${ids.skill}`, `/users/${ids.user}`,
    '/exchanges', '/chat', ...(ids.conv ? [`/chat/${ids.conv}`] : []), '/sessions', '/leaderboard', '/achievements', '/notifications', '/settings'],
  admin: () => ['/admin', '/admin/users', '/admin/skills', '/admin/matches', '/admin/exchanges', '/admin/sessions', '/admin/meetings', '/admin/reports',
    '/admin/reviews', '/admin/analytics', '/admin/settings', '/admin/notifications'],
};

/** Visible text whose contrast with its effective background is very low (< 2.5:1). */
const lowContrast = () => {
  const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
  const bgOf = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage !== 'none') return null; // gradients/images: can't judge
      const c = rgb(cs.backgroundColor);
      if (c.length >= 3 && (c[3] === undefined || c[3] > 0.9)) return c;
    }
    return rgb(getComputedStyle(document.body).backgroundColor);
  };
  const bad = [];
  for (const el of document.querySelectorAll('h1,h2,h3,p,a,button,label,td,th,li,span,dt,dd')) {
    if (!el.childNodes.length || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.95 || el.closest('[aria-hidden=true],[disabled],.opacity-0')) continue;
    const bg = bgOf(el);
    if (!bg) continue;
    const fg = rgb(cs.color);
    if (fg[3] !== undefined && fg[3] < 0.95) continue;
    const [l1, l2] = [lum(fg), lum(bg)].sort((a, b) => b - a);
    const ratio = (l1 + 0.05) / (l2 + 0.05);
    if (ratio < 2.5) bad.push(`${ratio.toFixed(2)} "${el.textContent.trim().slice(0, 40)}"`);
  }
  return bad.slice(0, 8);
};

for (const role of ['guest', 'member', 'admin']) {
  for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
    for (const scheme of ['light', 'dark']) {
      if (scheme === 'dark' && vpName === 'tablet') continue; // dark mode at mobile + desktop
      test(`${role} · ${vpName} · ${scheme}`, async ({ browser }) => {
        test.setTimeout(180_000);
        const context = await apiContext(browser, { viewport, colorScheme: scheme });
        const page = await context.newPage();
        const errors = watchErrors(page);
        if (role !== 'guest') {
          await page.goto(`${WEB_URL}/about`);
          await page.evaluate((t) => localStorage.setItem('sb_token', t), ids.token[role]);
        }
        const problems = [];
        for (const path of PAGES[role]()) {
          const before = errors.length;
          await page.goto(`${WEB_URL}${path}`);
          await page.waitForLoadState('networkidle').catch(() => {});
          await page.waitForTimeout(400);
          if (role === 'member' && !path.startsWith('/users') && !path.startsWith('/skills') && path !== '/explore') await expect(page, path).toHaveURL(new RegExp(path.split('?')[0].replace(/\//g, '\\/')));
          const text = await page.locator('body').innerText();
          if (/Something went wrong|Unexpected Application Error|Cannot read properties/i.test(text)) problems.push(`${path}: error screen`);
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          if (overflow > 1) problems.push(`${path}: horizontal overflow ${overflow}px`);
          const contrast = await page.evaluate(lowContrast);
          if (contrast.length) problems.push(`${path}: low contrast ${contrast.join(' | ')}`);
          for (const e of unexpected(errors.slice(before))) problems.push(`${path}: ${e}`);
          await page.screenshot({ path: `screens/${role}-${vpName}-${scheme}${path.replace(/[/?=]/g, '_') || '_home'}.png`, fullPage: false });
        }
        await context.close();
        expect(problems, problems.join('\n')).toEqual([]);
      });
    }
  }
}

test('mobile menu opens and navigates (member)', async ({ browser }) => {
  const context = await apiContext(browser, { viewport: VIEWPORTS.mobile });
  const page = await context.newPage();
  await page.goto(`${WEB_URL}/about`);
  await page.evaluate((t) => localStorage.setItem('sb_token', t), ids.token.member);
  await page.goto(`${WEB_URL}/dashboard`);
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('link', { name: 'Sessions' }).click();
  await expect(page).toHaveURL(/\/sessions/);
  await context.close();
});

test('deep URLs survive a hard refresh', async ({ browser }) => {
  const context = await apiContext(browser);
  const page = await context.newPage();
  await page.goto(`${WEB_URL}/about`);
  await page.evaluate((t) => localStorage.setItem('sb_token', t), ids.token.admin);
  await page.goto(`${WEB_URL}/admin/meetings`);
  await page.reload();
  await expect(page).toHaveURL(/\/admin\/meetings$/);
  await expect(page.getByText('Meeting Management')).toBeVisible();
  await context.close();
});
