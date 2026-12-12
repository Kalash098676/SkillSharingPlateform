import { API_URL, WEB_URL } from './playwright.config.js';

export { API_URL, WEB_URL };
export const ADMIN = { email: 'admin@skillbridge.app', password: process.env.ADMIN_PASSWORD || 'ChangeMe@123' };
export const DEMO_PASSWORD = 'Demo@1234';
export const demo = (name) => ({ email: `${name}@demo.skillbridge.app`, password: DEMO_PASSWORD });

// The auth limiter is per client IP and `trust proxy` is on, so each test identity gets its own forwarded IP.
let ipSeq = Math.floor(Math.random() * 200);
export const freshIp = () => `10.${Math.floor(Math.random() * 250)}.${(ipSeq = (ipSeq + 1) % 250)}.${Math.floor(Math.random() * 250) + 1}`;

// The global API limiter (1000/15 min per IP) is shared by every test: rotate the simulated client IP.
let calls = 0;
let clientIp = freshIp();
const defaultIp = () => { if (++calls % 300 === 0) clientIp = freshIp(); return clientIp; };

/** JSON API call. Returns { status, body, headers }. */
export async function api(method, path, { token, body, ip = defaultIp(), headers = {}, raw } = {}) {
  const res = await fetch(`${API_URL}/api${path}`, {
    method,
    headers: {
      ...(raw ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(ip ? { 'X-Forwarded-For': ip } : {}),
      ...headers,
    },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { text }; }
  return { status: res.status, body: json, headers: res.headers };
}

export async function login({ email, password }) {
  const r = await api('POST', '/auth/login', { body: { email, password }, ip: freshIp() });
  if (r.status !== 200) throw new Error(`login ${email} -> ${r.status} ${r.body.message}`);
  return { token: r.body.token, user: r.body.user };
}

export async function register(overrides = {}) {
  const id = `${Date.now()}${Math.floor(Math.random() * 1e4)}`;
  const body = { name: `QA User ${id.slice(-5)}`, email: `qa${id}@example.com`, password: 'Qa-pass123', confirmPassword: 'Qa-pass123', ...overrides };
  const r = await api('POST', '/auth/register', { body, ip: freshIp() });
  if (r.status !== 201 && r.status !== 200) throw new Error(`register -> ${r.status} ${r.body.message}`);
  return { token: r.body.token, user: r.body.user, password: body.password, email: body.email };
}

/** Put a session into the browser the way the app does after login (token in localStorage). */
export async function signInPage(page, token, path = '/dashboard') {
  await page.goto(`${WEB_URL}/about`);
  await page.evaluate((t) => localStorage.setItem('sb_token', t), token);
  await page.goto(`${WEB_URL}${path}`);
}

/** Collect console errors and failed requests for a page (ignores expected 4xx from negative tests). */
export function watchErrors(page) {
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => { if (!/socket\.io|hot-update|favicon/.test(r.url()) && r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`); });
  page.on('response', (r) => { if (r.status() >= 500) errors.push(`http ${r.status()}: ${r.url()}`); });
  return errors;
}

export const soon = (minutes) => new Date(Date.now() + minutes * 60000).toISOString();

/** Aarav <-> Priya accepted exchange (React for Python), created if missing. */
export async function acceptedExchange(A, P) {
  const mine = await api('GET', '/users/me/skills', { token: A.token });
  const pick = (list, name) => list.find((x) => x.skill?.name === name)?.skill?._id;
  const teach = pick(mine.body.teach, 'React');
  const learn = pick(mine.body.learn, 'Python');
  const list = await api('GET', '/exchanges?status=accepted', { token: A.token });
  let ex = (list.body.items || []).find((e) => [e.sender?._id, e.receiver?._id].includes(P.user._id) && e.status === 'accepted');
  if (!ex) {
    const created = await api('POST', '/exchanges', { token: A.token, body: { receiverId: P.user._id, teachingSkillId: teach, learningSkillId: learn } });
    if (created.status === 409) {
      // An open request already exists between the pair: accept it from whichever side received it.
      const all = await api('GET', '/exchanges', { token: P.token });
      ex = (all.body.items || []).find((e) => e.status === 'pending' && [e.sender?._id, e.receiver?._id].includes(A.user._id));
    } else ex = created.body.exchange;
    if (ex && ex.status !== 'accepted') {
      const receiverToken = ex.receiver?._id === A.user._id || ex.receiver === A.user._id ? A.token : P.token;
      const acc = await api('PATCH', `/exchanges/${ex._id}/accept`, { token: receiverToken });
      ex = acc.body.exchange || ex;
    }
  }
  return { ex, teach, learn };
}

/** A random future slot (2–170 days ahead) so repeated runs don't hit the overlap guard. */
export const randomSlot = () => new Date(Date.now() + (2 + Math.floor(Math.random() * 168)) * 86400000 + Math.floor(Math.random() * 48) * 1800000).toISOString();

/** Finish sessions a previous (failed) run left running or pending between the pair, so new ones don't overlap. */
export async function cleanupPairSessions(A, P) {
  const all = (await api('GET', '/sessions?scope=upcoming&limit=50', { token: A.token })).body.items || [];
  const pending = (await api('GET', '/sessions?scope=pending&limit=50', { token: A.token })).body.items || [];
  for (const s of [...all, ...pending]) {
    if (s.startedAt && s.status === 'scheduled') {
      await api('PATCH', `/sessions/${s._id}/complete`, { token: A.token });
      await api('PATCH', `/sessions/${s._id}/complete`, { token: P.token });
    } else if (['proposed', 'scheduled'].includes(s.status) && new Date(s.scheduledDate) - Date.now() < 3 * 3600000) {
      await api('PATCH', `/sessions/${s._id}/cancel`, { token: A.token });
    }
  }
}
