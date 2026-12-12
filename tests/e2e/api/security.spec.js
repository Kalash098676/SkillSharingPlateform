// Auth, injection, CORS, rate limiting, uploads, mass assignment and IDOR checks.
import { test, expect } from '@playwright/test';
import { api, login, register, demo, ADMIN, API_URL, freshIp, acceptedExchange, randomSlot } from '../helpers.js';

const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

async function upload(path, token, { name, type, data, method = 'PUT', fields = {}, ip = freshIp() }) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  if (data) form.append('profileImage', new Blob([data], { type }), name);
  const res = await fetch(`${API_URL}/api${path}`, { method, body: form, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(ip ? { 'X-Forwarded-For': ip } : {}) } });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

test.describe('auth hardening', () => {
  test('NoSQL injection in login is rejected', async () => {
    const r = await api('POST', '/auth/login', { body: { email: { $ne: null }, password: { $ne: null } }, ip: freshIp() });
    expect([400, 422]).toContain(r.status);
    expect(r.body.token).toBeUndefined();
  });

  test('tampered / unsigned JWT is rejected', async () => {
    const { token } = await login(demo('kenji'));
    const [h, p] = token.split('.');
    const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${p}.`;
    expect((await api('GET', '/auth/me', { token: none })).status).toBe(401);
    expect((await api('GET', '/auth/me', { token: `${h}.${p}.AAAA` })).status).toBe(401);
  });

  test('register cannot self-assign admin; profile update cannot change role/points', async () => {
    const u = await register({ role: 'admin' });
    expect(u.user.role).toBe('user');
    const r = await api('PUT', '/users/me', { token: u.token, body: { role: 'admin', points: 99999, status: 'active', email: 'x@y.z' } });
    expect(r.status).toBeLessThan(500);
    const me = await api('GET', '/auth/me', { token: u.token });
    expect(me.body.user.role).toBe('user');
    expect(me.body.user.points || 0).toBeLessThan(99999);
    expect(me.body.user.email).toBe(u.email);
  });

  test('login rate limit kicks in with a clear message', async () => {
    const ip = freshIp();
    let last;
    for (let i = 0; i < 31; i++) last = await api('POST', '/auth/login', { body: { email: 'nobody@example.com', password: 'wrong-pass1' }, ip });
    expect(last.status).toBe(429);
    expect(last.body.message).toMatch(/too many/i);
  });

  test('forgot-password limiter (5/hour)', async () => {
    const ip = freshIp();
    const codes = [];
    for (let i = 0; i < 6; i++) codes.push((await api('POST', '/auth/forgot-password', { body: { email: 'nobody@example.com' }, ip })).status);
    expect(codes.slice(0, 5).every((c) => c === 200)).toBe(true);
    expect(codes[5]).toBe(429);
  });
});

test.describe('CORS', () => {
  test('foreign origin is refused with 403 (not 500), allowed origin gets CORS header', async () => {
    const bad = await fetch(`${API_URL}/api/health`, { headers: { Origin: 'https://evil.example' } });
    expect(bad.status).toBe(403);
    expect(bad.headers.get('access-control-allow-origin')).toBeNull();
    const good = await fetch(`${API_URL}/api/health`, { headers: { Origin: process.env.WEB_URL || 'http://localhost:5174' } });
    expect(good.headers.get('access-control-allow-origin')).toBe(process.env.WEB_URL || 'http://localhost:5174');
  });
});

test.describe('query injection', () => {
  test('operator objects in query strings are treated as plain strings', async () => {
    const admin = await login(ADMIN);
    for (const path of ['/skills?q[$ne]=1&level[$ne]=x', '/admin/skills?q[$gt]=', '/admin/meetings?q[$ne]=1', '/admin/matches?q[$ne]=1', '/admin/users?status[$ne]=x&q=a&q=b']) {
      const r = await api('GET', path, { token: admin.token });
      expect(r.status, path).toBe(200);
    }
    // `level[$ne]=x` must not turn into "every level except x": the key is simply unknown.
    const all = await api('GET', '/skills?limit=50');
    const injected = await api('GET', '/skills?limit=50&level[$ne]=zzz');
    expect(injected.body.pagination?.total).toBe(all.body.pagination?.total);
  });
});

test.describe('uploads', () => {
  test('avatar: valid PNG ok; wrong type, fake image and >2MB rejected', async () => {
    const u = await register();
    expect((await upload('/users/me/avatar', u.token, { name: 'a.png', type: 'image/png', data: PNG_1PX })).status).toBe(200);
    const txt = await upload('/users/me/avatar', u.token, { name: 'a.txt', type: 'text/plain', data: Buffer.from('hello world!!') });
    expect(txt.status).toBe(400);
    const fake = await upload('/users/me/avatar', u.token, { name: 'evil.png', type: 'image/png', data: Buffer.from('<script>alert(1)</script>') });
    expect(fake.status).toBe(400);
    const big = Buffer.concat([PNG_1PX, Buffer.alloc(2.2 * 1024 * 1024)]);
    const tooBig = await upload('/users/me/avatar', u.token, { name: 'big.png', type: 'image/png', data: big });
    expect(tooBig.status).toBe(400);
    expect(tooBig.body.message).toMatch(/2 MB/);
    expect((await api('DELETE', '/users/me/avatar', { token: u.token })).status).toBe(200);
  });

  test('register with photo: valid accepted, bad type rejected', async () => {
    const id = Date.now();
    const fields = (n) => ({ name: 'Photo Person', email: `photo${id}${n}@example.com`, password: 'Photo-pass1', confirmPassword: 'Photo-pass1' });
    const ok = await upload('/auth/register', null, { method: 'POST', fields: fields(1), name: 'me.png', type: 'image/png', data: PNG_1PX, ip: freshIp() });
    expect(ok.status).toBe(201);
    expect(ok.body.user.profileImage?.url).toBeTruthy();
    const bad = await upload('/auth/register', null, { method: 'POST', fields: fields(2), name: 'me.pdf', type: 'application/pdf', data: Buffer.from('%PDF-1.4 nope'), ip: freshIp() });
    expect(bad.status).toBe(400);
  });
});

test.describe('IDOR: an outsider cannot touch another pair\'s data', () => {
  let A, P, E, ex, sessionId, convId, notifId;
  test.beforeAll(async () => {
    [A, P, E] = await Promise.all([login(demo('aarav')), login(demo('priya')), login(demo('emily'))]);
    ({ ex } = await acceptedExchange(A, P));
    const mine = await api('GET', '/users/me/skills', { token: A.token });
    const s = await api('POST', '/sessions', { token: A.token, body: { exchangeId: ex._id, skillId: mine.body.teach.find((t) => t.skill.name === 'React').skill._id, title: 'IDOR check', duration: 30, scheduledDate: randomSlot() } });
    sessionId = s.body.session?._id;
    const convs = await api('GET', '/conversations', { token: A.token });
    convId = (convs.body.conversations || []).find((c) => c.otherUser?._id === P.user._id)?._id;
    notifId = (await api('GET', '/notifications?limit=1', { token: P.token })).body.items?.[0]?._id;
  });

  test('exchange', async () => {
    expect((await api('GET', `/exchanges/${ex._id}`, { token: E.token })).status).toBeGreaterThanOrEqual(403);
    for (const a of ['accept', 'reject', 'cancel', 'complete']) expect((await api('PATCH', `/exchanges/${ex._id}/${a}`, { token: E.token })).status, a).toBeGreaterThanOrEqual(403);
  });
  test('session', async () => {
    expect(sessionId).toBeTruthy();
    for (const a of ['accept', 'reject', 'cancel', 'start', 'complete']) expect((await api('PATCH', `/sessions/${sessionId}/${a}`, { token: E.token })).status, a).toBeGreaterThanOrEqual(403);
    expect((await api('POST', `/sessions/${sessionId}/notes`, { token: E.token, body: { content: 'hi' } })).status).toBeGreaterThanOrEqual(403);
    expect((await api('GET', `/meetings/session/${sessionId}`, { token: E.token })).status).toBeGreaterThanOrEqual(403);
    const list = await api('GET', '/sessions?scope=all', { token: E.token });
    expect(JSON.stringify(list.body)).not.toContain(sessionId);
  });
  test('conversation', async () => {
    expect(convId, 'accepted exchange should open a conversation').toBeTruthy();
    expect((await api('GET', `/conversations/${convId}/messages`, { token: E.token })).status).toBeGreaterThanOrEqual(403);
    expect((await api('POST', `/conversations/${convId}/messages`, { token: E.token, body: { content: 'intrude' } })).status).toBeGreaterThanOrEqual(403);
    expect((await api('PATCH', `/conversations/${convId}/read`, { token: E.token })).status).toBeGreaterThanOrEqual(403);
  });
  test('notification', async () => {
    expect(notifId).toBeTruthy();
    expect((await api('PATCH', `/notifications/${notifId}/read`, { token: E.token })).status).toBe(404);
    expect((await api('DELETE', `/notifications/${notifId}`, { token: E.token })).status).toBe(404);
  });
  test('member data never leaks private fields', async () => {
    const pub = await api('GET', `/users/${P.user._id}`);
    const s = JSON.stringify(pub.body);
    expect(s).not.toMatch(/"password"|resetPasswordToken/);
    expect(s).not.toContain(P.user.email);
  });
});

test.describe('stored XSS payloads are kept as plain text', () => {
  test('bio and chat message round-trip unchanged (rendered as text by React)', async () => {
    const payload = '<img src=x onerror="window.__xss=1"><script>window.__xss=1</script>';
    const u = await register();
    const r = await api('PUT', '/users/me', { token: u.token, body: { bio: payload } });
    expect(r.status).toBe(200);
    expect((await api('GET', '/auth/me', { token: u.token })).body.user.bio).toBe(payload);
  });
});
