// Every route in backend/routes/*.js: auth enforcement (401/403), invalid ids and empty/garbage bodies.
// A 5xx anywhere is a failure.
import { test, expect } from '@playwright/test';
import { api, login, demo, ADMIN } from '../helpers.js';

const OID = '0123456789abcdef01234567'; // valid ObjectId that matches nothing
const BAD = 'not-an-id';

// [method, path(with :id placeholders), auth] — auth: public | optional | user | admin
const ROUTES = [
  ['GET', '/health', 'public'],
  ['GET', '/auth/me', 'user'], ['POST', '/auth/logout', 'user'], ['PUT', '/auth/change-password', 'user'],
  ['GET', '/users', 'optional'], ['GET', '/users/:id', 'optional'],
  ['GET', '/users/me/dashboard', 'user'], ['GET', '/users/me/progress', 'user'], ['GET', '/users/me/skills', 'user'],
  ['PATCH', '/users/me/timezone', 'user'], ['PUT', '/users/me', 'user'], ['PUT', '/users/me/avatar', 'user'], ['DELETE', '/users/me/avatar', 'user'],
  ['POST', '/users/me/skills', 'user'], ['PUT', '/users/me/skills/:id', 'user'], ['DELETE', '/users/me/skills/:id', 'user'],
  ['GET', '/skills', 'public'], ['GET', '/skills/categories', 'public'], ['GET', '/skills/suggest', 'public'], ['GET', '/skills/:id', 'public'], ['GET', '/skills/:id/users', 'public'],
  ['GET', '/matches', 'user'], ['POST', '/matches/generate', 'user'], ['GET', '/matches/:id', 'user'],
  ['POST', '/matches/:id/accept', 'user'], ['POST', '/matches/:id/reject', 'user'], ['POST', '/matches/:id/withdraw', 'user'],
  ['POST', '/matches/:id/cancel-request', 'user'], ['POST', '/matches/:id/cancel-request/respond', 'user'],
  ['GET', '/exchanges', 'user'], ['POST', '/exchanges', 'user'], ['GET', '/exchanges/:id', 'user'],
  ['PATCH', '/exchanges/:id/accept', 'user'], ['PATCH', '/exchanges/:id/reject', 'user'], ['PATCH', '/exchanges/:id/cancel', 'user'], ['PATCH', '/exchanges/:id/complete', 'user'],
  ['GET', '/conversations', 'user'], ['GET', '/conversations/:id/messages', 'user'], ['POST', '/conversations/:id/messages', 'user'], ['PATCH', '/conversations/:id/read', 'user'],
  ['GET', '/sessions', 'user'], ['POST', '/sessions', 'user'],
  ['PATCH', '/sessions/:id/accept', 'user'], ['PATCH', '/sessions/:id/reject', 'user'], ['PATCH', '/sessions/:id/reschedule', 'user'], ['PATCH', '/sessions/:id/cancel', 'user'],
  ['PATCH', '/sessions/:id/start', 'user'], ['PATCH', '/sessions/:id/complete', 'user'], ['POST', '/sessions/:id/notes', 'user'], ['POST', '/sessions/:id/feedback', 'user'],
  ['GET', '/meetings/session/:id', 'user'], ['GET', '/meetings/:id', 'user'], ['POST', '/meetings/:id/files', 'user'], ['GET', '/meetings/:id/files/:id', 'user'],
  ['GET', '/notifications', 'user'], ['GET', '/notifications/unread-count', 'user'], ['PATCH', '/notifications/read-all', 'user'],
  ['PATCH', '/notifications/:id/read', 'user'], ['DELETE', '/notifications/:id', 'user'],
  ['GET', '/reviews/pending', 'user'], ['GET', '/reviews/mine', 'user'], ['GET', '/reviews/user/:id', 'user'], ['POST', '/reviews', 'user'],
  ['GET', '/leaderboard', 'user'], ['GET', '/badges', 'user'],
  ['POST', '/reports', 'user'],
  ['GET', '/public/stats', 'public'], ['GET', '/public/featured', 'public'], ['GET', '/public/testimonials', 'public'], ['GET', '/public/theme', 'public'],
  ['GET', '/admin/overview', 'admin'], ['GET', '/admin/analytics', 'admin'], ['GET', '/admin/users', 'admin'], ['GET', '/admin/users/:id', 'admin'],
  ['PATCH', '/admin/users/:id/status', 'admin'], ['POST', '/admin/categories', 'admin'], ['PUT', '/admin/categories/:id', 'admin'], ['DELETE', '/admin/categories/:id', 'admin'],
  ['GET', '/admin/skills', 'admin'], ['POST', '/admin/skills', 'admin'], ['PUT', '/admin/skills/:id', 'admin'], ['DELETE', '/admin/skills/:id', 'admin'],
  ['GET', '/admin/exchanges', 'admin'], ['GET', '/admin/exchanges/:id', 'admin'], ['PATCH', '/admin/exchanges/:id/status', 'admin'],
  ['GET', '/admin/sessions', 'admin'], ['GET', '/admin/meetings', 'admin'], ['GET', '/admin/meetings/:id', 'admin'], ['PATCH', '/admin/meetings/:id/cancel', 'admin'],
  ['GET', '/admin/reports', 'admin'], ['PATCH', '/admin/reports/:id', 'admin'], ['GET', '/admin/reviews', 'admin'], ['DELETE', '/admin/reviews/:id', 'admin'],
  ['GET', '/admin/matches', 'admin'], ['GET', '/admin/matches/:id', 'admin'], ['PATCH', '/admin/matches/:id/status', 'admin'], ['POST', '/admin/matches/:id/notify', 'admin'],
  ['GET', '/admin/settings', 'admin'], ['PUT', '/admin/settings', 'admin'],
];
// Routes that mutate shared state with an empty body in a way we don't want during the sweep.
const SKIP_EMPTY_BODY = new Set(['POST /auth/logout', 'POST /matches/generate', 'PATCH /notifications/read-all', 'DELETE /users/me/avatar', 'PUT /admin/settings', 'PATCH /users/me/timezone']);

// Child lists of an unknown parent may answer 200 with an empty list.
const EMPTY_LIST_OK = new Set(['GET /skills/:id/users', 'GET /reviews/user/:id']);

const withId = (path, id) => path.replace(/:id/g, id);
let user, admin;

test.beforeAll(async () => {
  user = await login(demo('sofia'));
  admin = await login(ADMIN);
});

for (const [method, path, auth] of ROUTES) {
  const name = `${method} ${path}`;
  test(`${name} [${auth}]`, async () => {
    const problems = [];
    const check = (label, r, ok) => { if (r.status >= 500 || !ok(r.status)) problems.push(`${label}: ${r.status} ${r.body.message || ''}`); };
    const url = withId(path, OID);

    if (auth === 'user' || auth === 'admin') check('no token', await api(method, url), (s) => s === 401);
    check('garbage token', await api(method, url, { token: 'abc.def.ghi' }), (s) => (auth === 'public' || auth === 'optional' ? s < 500 : s === 401));
    if (auth === 'admin') check('member token', await api(method, url, { token: user.token }), (s) => s === 403);

    const token = auth === 'admin' ? admin.token : user.token;
    if (path.includes(':id')) {
      check('invalid id', await api(method, withId(path, BAD), { token, body: method === 'GET' ? undefined : {} }), (s) => [400, 404, 422].includes(s));
      const unknown = await api(method, url, { token, body: method === 'GET' ? undefined : {} });
      check('unknown id', unknown, (s) => (EMPTY_LIST_OK.has(name) ? s === 200 && (unknown.body.items || unknown.body.reviews || unknown.body.users || []).length === 0 : s >= 400 && s < 500));
    } else if (method !== 'GET' && !SKIP_EMPTY_BODY.has(name)) {
      check('empty body', await api(method, url, { token, body: {} }), (s) => s < 500);
      check('garbage body', await api(method, url, { token, body: { a: { $gt: '' }, b: [1, 2], c: 'x'.repeat(5000) } }), (s) => s < 500);
    } else if (method === 'GET') {
      check('GET', await api(method, `${url}?page=-1&limit=99999&q[$ne]=1&status=zzz`, { token }), (s) => s < 500);
    }
    expect(problems, problems.join('\n')).toEqual([]);
  });
}

test('malformed JSON body is a 400, not 500', async () => {
  const r = await api('POST', '/auth/login', { raw: '{"email": ', headers: { 'Content-Type': 'application/json' } });
  expect(r.status).toBe(400);
});

test('oversized JSON body is rejected with 413, not 500', async () => {
  const r = await api('PUT', '/users/me', { token: user.token, body: { bio: 'x'.repeat(200_000) } });
  expect(r.status).toBe(413);
});

test('unknown route is a JSON 404', async () => {
  const r = await api('GET', '/does-not-exist');
  expect(r.status).toBe(404);
  expect(r.body.success).toBe(false);
});
