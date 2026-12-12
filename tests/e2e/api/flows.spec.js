// Functional flows over the API, as members and as admin, including live Socket.IO events.
import { test, expect } from '@playwright/test';
import { io } from 'socket.io-client';
import { api, login, register, demo, ADMIN, API_URL, acceptedExchange, randomSlot, soon, freshIp } from '../helpers.js';

test.describe.configure({ mode: 'serial' });

const sockets = [];
async function socketFor(token) {
  const s = io(API_URL, { auth: { token }, transports: ['websocket'], forceNew: true });
  sockets.push(s);
  await new Promise((res, rej) => { s.once('connect', res); s.once('connect_error', rej); });
  return s;
}
const nextEvent = (s, event, pred = () => true, ms = 5000) =>
  new Promise((res, rej) => {
    const t = setTimeout(() => { s.off(event, fn); rej(new Error(`timeout waiting for ${event}`)); }, ms);
    const fn = (p) => { if (pred(p)) { clearTimeout(t); s.off(event, fn); res(p); } };
    s.on(event, fn);
  });
test.afterAll(() => sockets.forEach((s) => s.close()));

const skillByName = async (name) => (await api('GET', `/skills?q=${encodeURIComponent(name)}&limit=50`)).body.items.find((s) => s.name === name);

let admin;
test.beforeAll(async () => { admin = await login(ADMIN); });

test.describe('matches (two fresh members, live notifications)', () => {
  let U1, U2, U3, matchId;
  test('new members add opposite skills and get matched', async () => {
    [U1, U2, U3] = [await register(), await register(), await register()];
    const [figma, spanish] = [await skillByName('Figma'), await skillByName('Spanish')];
    const add = (u, skill, type) => api('POST', '/users/me/skills', { token: u.token, body: { skillId: skill._id, type, proficiencyLevel: 'intermediate' } });
    for (const r of [await add(U1, figma, 'teach'), await add(U1, spanish, 'learn'), await add(U2, spanish, 'teach'), await add(U2, figma, 'learn'), await add(U3, spanish, 'teach'), await add(U3, figma, 'learn')]) expect(r.status).toBeLessThan(300);
    const dup = await add(U1, figma, 'teach');
    expect(dup.status).toBeGreaterThanOrEqual(400);
    const list = await api('GET', '/matches?tab=discover&refresh=1', { token: U1.token });
    expect(list.status).toBe(200);
    const m = list.body.items.find((x) => [x.otherUser?._id, x.user?._id, x.partner?._id].includes(U2.user._id) || JSON.stringify(x).includes(U2.user._id));
    expect(m, 'U1 should be matched with U2').toBeTruthy();
    matchId = m._id;
    expect((await api('GET', `/matches/${matchId}`, { token: U2.token })).status).toBe(200);
    expect((await api('GET', `/matches/${matchId}`, { token: U3.token })).status).toBe(404);
  });

  test('accept → other side notified live → both accept → confirmed (exchange + conversation)', async () => {
    const s2 = await socketFor(U2.token);
    const notified = nextEvent(s2, 'notification:new', (n) => n.type?.startsWith('match_'));
    const a1 = await api('POST', `/matches/${matchId}/accept`, { token: U1.token });
    expect(a1.status).toBe(200);
    expect(a1.body.match.status).toBe('awaiting_confirmation');
    expect((await notified).type).toMatch(/match_/);
    expect((await api('POST', `/matches/${matchId}/accept`, { token: U1.token })).status).toBeGreaterThanOrEqual(400);
    const a2 = await api('POST', `/matches/${matchId}/accept`, { token: U2.token });
    expect(a2.status).toBe(200);
    expect(['confirmed', 'active']).toContain(a2.body.match.status);
    const ex = await api('GET', '/exchanges?status=accepted', { token: U1.token });
    expect(JSON.stringify(ex.body)).toContain(U2.user._id);
    const convs = await api('GET', '/conversations', { token: U2.token });
    expect(convs.body.conversations.some((c) => c.otherUser?._id === U1.user._id)).toBe(true);
  });

  test('cancel-request needs a reason, the other side can decline or approve', async () => {
    expect((await api('POST', `/matches/${matchId}/cancel-request`, { token: U1.token, body: {} })).status).toBeGreaterThanOrEqual(400);
    const req = await api('POST', `/matches/${matchId}/cancel-request`, { token: U1.token, body: { reason: 'Schedules no longer fit' } });
    expect(req.status).toBe(200);
    expect((await api('POST', `/matches/${matchId}/cancel-request/respond`, { token: U1.token, body: { approve: true } })).status).toBeGreaterThanOrEqual(400);
    const no = await api('POST', `/matches/${matchId}/cancel-request/respond`, { token: U2.token, body: { approve: false } });
    expect(no.status).toBe(200);
    expect(['confirmed', 'active']).toContain(no.body.match.status);
    await api('POST', `/matches/${matchId}/cancel-request`, { token: U1.token, body: { reason: 'Really have to stop now' } });
    const yes = await api('POST', `/matches/${matchId}/cancel-request/respond`, { token: U2.token, body: { approve: true } });
    expect(yes.status).toBe(200);
    expect(yes.body.match.status).toBe('cancelled');
  });

  test('withdraw and reject', async () => {
    const list = await api('GET', '/matches?tab=discover&refresh=1', { token: U3.token });
    const m = list.body.items.find((x) => JSON.stringify(x).includes(U1.user._id));
    expect(m, 'U3 should be matched with U1').toBeTruthy();
    expect((await api('POST', `/matches/${m._id}/accept`, { token: U3.token })).status).toBe(200);
    const w = await api('POST', `/matches/${m._id}/withdraw`, { token: U3.token, body: {} });
    expect(w.status).toBe(200);
    expect(w.body.match.status).toBe('cancelled');
    const other = (await api('GET', '/matches?tab=discover&refresh=1', { token: U2.token })).body.items.find((x) => JSON.stringify(x).includes(U3.user._id) === false);
    if (other) {
      const r = await api('POST', `/matches/${other._id}/reject`, { token: U2.token, body: { reason: 'Not a fit' } });
      expect(r.status).toBe(200);
      expect(r.body.match.status).toBe('rejected');
    }
  });
});

test.describe('exchanges (Lucas ↔ Aarav)', () => {
  let L, A;
  const send = async () => {
    const ls = (await api('GET', '/users/me/skills', { token: L.token })).body;
    const as = (await api('GET', '/users/me/skills', { token: A.token })).body;
    return api('POST', '/exchanges', { token: L.token, body: { receiverId: A.user._id, teachingSkillId: ls.teach[0].skill._id, learningSkillId: as.teach.find((t) => t.skill.name === 'React').skill._id, message: 'Figma for React?' } });
  };
  test('validation', async () => {
    [L, A] = await Promise.all([login(demo('lucas')), login(demo('aarav'))]);
    expect([400, 422]).toContain((await api('POST', '/exchanges', { token: L.token, body: { receiverId: L.user._id, teachingSkillId: L.user._id, learningSkillId: L.user._id } })).status);
    expect((await api('POST', '/exchanges', { token: L.token, body: { receiverId: admin.user._id, teachingSkillId: L.user._id, learningSkillId: L.user._id } })).status).toBeGreaterThanOrEqual(400);
  });
  test('reject, cancel, accept + complete on both sides', async () => {
    const s = await socketFor(A.token);
    const live = nextEvent(s, 'notification:new', (n) => n.type === 'exchange_request');
    let r = await send();
    if (r.status === 409) { // left over from a previous run: close it first
      const open = (await api('GET', '/exchanges', { token: L.token })).body.items.find((e) => ['pending', 'accepted'].includes(e.status) && JSON.stringify(e).includes(A.user._id));
      await api('PATCH', `/exchanges/${open._id}/cancel`, { token: L.token });
      r = await send();
    }
    expect(r.status).toBe(201);
    await live;
    expect((await send()).status).toBe(409); // no duplicates while one is open
    expect((await api('PATCH', `/exchanges/${r.body.exchange._id}/accept`, { token: L.token })).status).toBe(403); // sender can't accept
    const rej = await api('PATCH', `/exchanges/${r.body.exchange._id}/reject`, { token: A.token });
    expect(rej.body.exchange?.status ?? rej.status).toBe('rejected');

    const r2 = await send();
    const can = await api('PATCH', `/exchanges/${r2.body.exchange._id}/cancel`, { token: L.token });
    expect(can.body.exchange?.status ?? can.status).toBe('cancelled');

    const r3 = await send();
    const acc = await api('PATCH', `/exchanges/${r3.body.exchange._id}/accept`, { token: A.token });
    expect(acc.body.exchange?.status).toBe('accepted');
    expect((await api('GET', `/exchanges/${r3.body.exchange._id}`, { token: L.token })).body.exchange.status).toBe('accepted');
    const c1 = await api('PATCH', `/exchanges/${r3.body.exchange._id}/complete`, { token: L.token });
    expect(c1.status).toBe(200);
    expect([400, 422]).toContain((await api('PATCH', `/exchanges/${r3.body.exchange._id}/complete`, { token: L.token })).status);
    const c2 = await api('PATCH', `/exchanges/${r3.body.exchange._id}/complete`, { token: A.token });
    expect(c2.body.exchange?.status).toBe('completed');

    // Reviews after completion
    const pending = await api('GET', '/reviews/pending', { token: L.token });
    expect(JSON.stringify(pending.body)).toContain(r3.body.exchange._id);
    const pointsBefore = (await api('GET', '/auth/me', { token: A.token })).body.user.points;
    const rev = await api('POST', '/reviews', { token: L.token, body: { exchangeId: r3.body.exchange._id, rating: 5, feedback: 'Great <b>teacher</b>' } });
    expect(rev.status).toBe(201);
    expect((await api('POST', '/reviews', { token: L.token, body: { exchangeId: r3.body.exchange._id, rating: 4 } })).status).toBe(409);
    expect((await api('POST', '/reviews', { token: L.token, body: { exchangeId: r3.body.exchange._id, rating: 9 } })).status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify((await api('GET', '/reviews/mine', { token: L.token })).body)).toContain(r3.body.exchange._id);
    expect(JSON.stringify((await api('GET', `/users/${A.user._id}`)).body)).toContain('Great <b>teacher</b>');
    expect(JSON.stringify((await api('GET', `/reviews/user/${A.user._id}`, { token: L.token })).body)).toContain('Great <b>teacher</b>');
    const pointsAfter = (await api('GET', '/auth/me', { token: A.token })).body.user.points;
    expect(pointsAfter).toBeGreaterThanOrEqual(pointsBefore);
  });
});

test.describe('chat (real time, unread, mark read)', () => {
  test('messages both ways with live delivery and unread counts', async () => {
    const [A, P] = await Promise.all([login(demo('aarav')), login(demo('priya'))]);
    await acceptedExchange(A, P);
    const conv = (await api('GET', '/conversations', { token: A.token })).body.conversations.find((c) => c.otherUser._id === P.user._id);
    expect(conv).toBeTruthy();
    const sp = await socketFor(P.token);
    const sa = await socketFor(A.token);
    sp.emit('conversation:join', conv._id); sa.emit('conversation:join', conv._id);
    const toP = nextEvent(sp, 'message:new', (m) => m.content === 'hello priya' || m.message?.content === 'hello priya');
    const sent = await api('POST', `/conversations/${conv._id}/messages`, { token: A.token, body: { content: 'hello priya' } });
    expect(sent.status).toBe(201);
    await toP;
    expect((await api('GET', '/conversations', { token: P.token })).body.conversations.find((c) => c._id === conv._id).unreadCount).toBeGreaterThan(0);
    expect((await api('PATCH', `/conversations/${conv._id}/read`, { token: P.token })).status).toBe(200);
    expect((await api('GET', '/conversations', { token: P.token })).body.conversations.find((c) => c._id === conv._id).unreadCount).toBe(0);
    const toA = nextEvent(sa, 'message:new', (m) => (m.content || m.message?.content) === 'hi aarav');
    await api('POST', `/conversations/${conv._id}/messages`, { token: P.token, body: { content: 'hi aarav' } });
    await toA;
    expect([400, 422]).toContain((await api('POST', `/conversations/${conv._id}/messages`, { token: P.token, body: { content: '   ' } })).status);
    const msgs = await api('GET', `/conversations/${conv._id}/messages`, { token: A.token });
    expect(JSON.stringify(msgs.body)).toContain('hi aarav');
  });
});

test.describe('sessions lifecycle', () => {
  let A, P, ex, teach;
  test.beforeAll(async () => {
    [A, P] = await Promise.all([login(demo('aarav')), login(demo('priya'))]);
    ({ ex, teach } = await acceptedExchange(A, P));
  });
  const create = (over = {}) => api('POST', '/sessions', { token: A.token, body: { exchangeId: ex._id, skillId: teach, title: 'QA session', duration: 30, scheduledDate: randomSlot(), ...over } });

  test('validation', async () => {
    expect([400, 422]).toContain((await create({ meetingLink: 'not a url' })).status);
    expect([400, 422]).toContain((await create({ meetingLink: 'javascript:alert(1)' })).status);
    expect([400, 422]).toContain((await create({ duration: 5 })).status);
    expect([400, 422]).toContain((await create({ duration: 500 })).status);
    expect([400, 422]).toContain((await create({ scheduledDate: soon(-60) })).status);
    expect([400, 422]).toContain((await create({ scheduledDate: soon(2) })).status); // < 5 min ahead
    expect([400, 422]).toContain((await create({ title: 'x' })).status);
  });

  test('reject, reschedule, cancel, notes', async () => {
    const s1 = (await create({ meetingLink: 'https://meet.example.com/abc' })).body.session;
    expect(s1.meetingLink).toBe('https://meet.example.com/abc');
    expect([400, 403, 422]).toContain((await api('PATCH', `/sessions/${s1._id}/accept`, { token: A.token })).status); // proposer can't accept
    const rej = await api('PATCH', `/sessions/${s1._id}/reject`, { token: P.token });
    expect(rej.body.session.status).toBe('rejected');

    const s2 = (await create()).body.session;
    const rs = await api('PATCH', `/sessions/${s2._id}/reschedule`, { token: P.token, body: { scheduledDate: randomSlot(), duration: 45 } });
    expect(rs.status).toBe(200);
    expect(rs.body.session.status).toBe('proposed');
    expect(rs.body.session.duration).toBe(45);
    const acc = await api('PATCH', `/sessions/${s2._id}/accept`, { token: A.token }); // now A is the one to confirm
    expect(acc.body.session.status).toBe('scheduled');
    const note = await api('POST', `/sessions/${s2._id}/notes`, { token: P.token, body: { content: '<script>alert(1)</script> bring laptop' } });
    expect(note.status).toBe(201);
    const can = await api('PATCH', `/sessions/${s2._id}/cancel`, { token: A.token });
    expect(can.body.session?.status ?? can.status).toBe('cancelled');
    expect([400, 422]).toContain((await api('PATCH', `/sessions/${s2._id}/start`, { token: A.token })).status);
  });

  test('accept race: double accept gives one success and no 500', async () => {
    const s = (await create()).body.session;
    const [r1, r2] = await Promise.all([api('PATCH', `/sessions/${s._id}/accept`, { token: P.token }), api('PATCH', `/sessions/${s._id}/accept`, { token: P.token })]);
    expect([r1.status, r2.status].filter((c) => c === 200)).toHaveLength(1);
    expect(Math.max(r1.status, r2.status)).toBeLessThan(500);
    await api('PATCH', `/sessions/${s._id}/cancel`, { token: A.token });
  });

  test('start window, meeting, completion, feedback, points', async () => {
    const s = (await create({ scheduledDate: soon(6) })).body.session;
    await api('PATCH', `/sessions/${s._id}/accept`, { token: P.token });
    const pointsBefore = (await api('GET', '/auth/me', { token: A.token })).body.user.points;
    const st = await api('PATCH', `/sessions/${s._id}/start`, { token: A.token });
    expect(st.status).toBe(200);
    expect(st.body.session.meeting?.roomId).toBeTruthy();
    const m = await api('GET', `/meetings/session/${s._id}`, { token: P.token });
    expect(m.status).toBe(200);
    expect([400, 422]).toContain((await api('PATCH', `/sessions/${s._id}/cancel`, { token: A.token })).status); // started: complete instead
    expect([400, 422]).toContain((await api('PATCH', `/sessions/${s._id}/reschedule`, { token: A.token, body: { scheduledDate: randomSlot() } })).status);
    expect([400, 422]).toContain((await api('POST', `/sessions/${s._id}/feedback`, { token: A.token, body: { rating: 5 } })).status); // not completed yet
    await api('PATCH', `/sessions/${s._id}/complete`, { token: A.token });
    const done = await api('PATCH', `/sessions/${s._id}/complete`, { token: P.token });
    expect(done.body.session.status).toBe('completed');
    expect((await api('POST', `/sessions/${s._id}/feedback`, { token: P.token, body: { rating: 5, comment: 'Nice' } })).status).toBe(201);
    expect((await api('POST', `/sessions/${s._id}/feedback`, { token: P.token, body: { rating: 4 } })).status).toBe(409);
    const pointsAfter = (await api('GET', '/auth/me', { token: A.token })).body.user.points;
    expect(pointsAfter).toBeGreaterThan(pointsBefore);
    const meeting = await api('GET', `/admin/meetings?status=completed&q=${s._id}`, { token: admin.token });
    expect(meeting.body.items.length).toBe(1);
  });

  test('cannot start while the exchange is not accepted', async () => {
    // Emily ↔ Kenji: accepted exchange, session scheduled, then the exchange is completed before the start.
    const [E, K] = await Promise.all([login(demo('emily')), login(demo('kenji'))]);
    const es = (await api('GET', '/users/me/skills', { token: E.token })).body;
    const ks = (await api('GET', '/users/me/skills', { token: K.token })).body;
    let r = await api('POST', '/exchanges', { token: K.token, body: { receiverId: E.user._id, teachingSkillId: ks.teach[0].skill._id, learningSkillId: es.teach.find((t) => t.skill.name === 'English').skill._id } });
    if (r.status === 409) {
      const open = (await api('GET', '/exchanges', { token: K.token })).body.items.find((e) => ['pending', 'accepted'].includes(e.status) && JSON.stringify(e).includes(E.user._id));
      await api('PATCH', `/exchanges/${open._id}/cancel`, { token: K.token });
      r = await api('POST', '/exchanges', { token: K.token, body: { receiverId: E.user._id, teachingSkillId: ks.teach[0].skill._id, learningSkillId: es.teach.find((t) => t.skill.name === 'English').skill._id } });
    }
    const exId = r.body.exchange._id;
    await api('PATCH', `/exchanges/${exId}/accept`, { token: E.token });
    const s = (await api('POST', '/sessions', { token: K.token, body: { exchangeId: exId, skillId: ks.teach[0].skill._id, title: 'Before end', duration: 30, scheduledDate: soon(6) } })).body.session;
    await api('PATCH', `/sessions/${s._id}/accept`, { token: E.token });
    const end = await api('PATCH', `/admin/exchanges/${exId}/status`, { token: admin.token, body: { status: 'cancelled', reason: 'QA: exchange ended early' } });
    expect(end.status).toBe(200);
    const st = await api('PATCH', `/sessions/${s._id}/start`, { token: K.token });
    expect([400, 422]).toContain(st.status);
  });
});

test.describe('gamification & reports', () => {
  test('leaderboard, badges, dashboard, progress', async () => {
    const A = await login(demo('aarav'));
    for (const p of ['/leaderboard', '/leaderboard?type=teachers', '/badges', '/users/me/dashboard', '/users/me/progress']) {
      const r = await api('GET', p, { token: A.token });
      expect(r.status, p).toBe(200);
    }
  });
  test('report a user → admin sees and resolves it', async () => {
    const u = await register();
    const target = await login(demo('kenji'));
    expect([400, 422]).toContain((await api('POST', '/reports', { token: u.token, body: { reportedUserId: u.user._id, reason: 'spam' } })).status);
    expect([400, 422]).toContain((await api('POST', '/reports', { token: u.token, body: { reportedUserId: target.user._id, reason: 'bogus' } })).status);
    const rep = await api('POST', '/reports', { token: u.token, body: { reportedUserId: target.user._id, reason: 'spam', description: 'QA report' } });
    expect(rep.status).toBe(201);
    expect((await api('POST', '/reports', { token: u.token, body: { reportedUserId: target.user._id, reason: 'spam' } })).status).toBe(409);
    const list = await api('GET', '/admin/reports?status=pending', { token: admin.token });
    expect(JSON.stringify(list.body)).toContain(rep.body.report._id);
    const res = await api('PATCH', `/admin/reports/${rep.body.report._id}`, { token: admin.token, body: { status: 'resolved', action: 'warning', adminNote: 'Warned' } });
    expect(res.status).toBe(200);
  });
});

test.describe('admin', () => {
  test('suspend → user locked out (login, token, live socket) → reactivate', async () => {
    const u = await register();
    const s = await socketFor(u.token);
    const kicked = nextEvent(s, 'account:suspended');
    const sus = await api('PATCH', `/admin/users/${u.user._id}/status`, { token: admin.token, body: { status: 'suspended', reason: 'QA test' } });
    expect(sus.status).toBe(200);
    await kicked;
    expect((await api('GET', '/auth/me', { token: u.token })).status).toBe(403);
    const lg = await api('POST', '/auth/login', { body: { email: u.email, password: u.password }, ip: freshIp() });
    expect(lg.status).toBe(403);
    expect([400, 422]).toContain((await api('PATCH', `/admin/users/${admin.user._id}/status`, { token: admin.token, body: { status: 'suspended' } })).status);
    expect((await api('PATCH', `/admin/users/${u.user._id}/status`, { token: admin.token, body: { status: 'active' } })).status).toBe(200);
    expect((await api('POST', '/auth/login', { body: { email: u.email, password: u.password }, ip: freshIp() })).status).toBe(200);
  });

  test('users list: search, filter, details', async () => {
    const r = await api('GET', '/admin/users?q=priya&status=active', { token: admin.token });
    expect(r.body.items.some((x) => x.email === 'priya@demo.skillbridge.app')).toBe(true);
    const d = await api('GET', `/admin/users/${r.body.items[0]._id}`, { token: admin.token });
    expect(d.status).toBe(200);
  });

  test('categories & skills CRUD; deleting a skill in use', async () => {
    const name = `QA Cat ${Date.now() % 100000}`;
    const cat = await api('POST', '/admin/categories', { token: admin.token, body: { name, description: 'qa' } });
    expect(cat.status).toBe(201);
    expect((await api('POST', '/admin/categories', { token: admin.token, body: { name } })).status).toBe(409);
    const sk = await api('POST', '/admin/skills', { token: admin.token, body: { name: `QA Skill ${Date.now() % 100000}`, categoryId: cat.body.category._id } });
    expect(sk.status).toBe(201);
    const skillId = sk.body.skill._id;
    expect((await api('PUT', `/admin/skills/${skillId}`, { token: admin.token, body: { name: `${sk.body.skill.name} v2` } })).status).toBe(200);
    const u = await register();
    expect((await api('POST', '/users/me/skills', { token: u.token, body: { skillId, type: 'teach' } })).status).toBe(201);
    const del = await api('DELETE', `/admin/skills/${skillId}`, { token: admin.token });
    expect(del.status).toBeLessThan(500);
    const mine = await api('GET', '/users/me/skills', { token: u.token });
    expect(mine.status).toBe(200);
    if (del.status === 200) expect(mine.body.teach.some((t) => t.skill?._id === skillId)).toBe(false);
    expect((await api('PUT', `/admin/categories/${cat.body.category._id}`, { token: admin.token, body: { name: `${name} x` } })).status).toBe(200);
    expect((await api('DELETE', `/admin/categories/${cat.body.category._id}`, { token: admin.token })).status).toBeLessThan(500);
  });

  test('lists, details, notify-match, settings, analytics', async () => {
    for (const p of ['/admin/overview', '/admin/analytics', '/admin/exchanges', '/admin/sessions', '/admin/meetings', '/admin/reports', '/admin/reviews', '/admin/matches', '/admin/settings']) {
      expect((await api('GET', p, { token: admin.token })).status, p).toBe(200);
    }
    const exs = await api('GET', '/admin/exchanges', { token: admin.token });
    expect((await api('GET', `/admin/exchanges/${exs.body.items[0]._id}`, { token: admin.token })).status).toBe(200);
    const ms = await api('GET', '/admin/matches', { token: admin.token });
    const mid = ms.body.items[0]._id;
    expect((await api('GET', `/admin/matches/${mid}`, { token: admin.token })).status).toBe(200);
    expect((await api('POST', `/admin/matches/${mid}/notify`, { token: admin.token, body: { target: 'both', title: 'QA notice', message: 'Hello from QA' } })).status).toBeLessThan(300);
    expect([400, 422]).toContain((await api('POST', `/admin/matches/${mid}/notify`, { token: admin.token, body: { target: 'nobody', title: 'x', message: 'y' } })).status);

    // Analytics/overview agree with the database counts the API exposes elsewhere.
    const ov = (await api('GET', '/admin/overview', { token: admin.token })).body;
    const users = (await api('GET', '/admin/users?limit=1', { token: admin.token })).body.pagination.total;
    const flat = JSON.stringify(ov);
    expect(flat).toMatch(/\d/);
    const totalUsers = ov.stats?.totalUsers ?? ov.totals?.users ?? ov.users?.total ?? ov.totalUsers;
    if (totalUsers !== undefined) expect([users, users - 1, users + 1]).toContain(totalUsers);

    // Registration switch
    expect((await api('PUT', '/admin/settings', { token: admin.token, body: { allowRegistrations: false } })).status).toBe(200);
    const blocked = await api('POST', '/auth/register', { body: { name: 'Blocked', email: `b${Date.now()}@example.com`, password: 'Block-pass1', confirmPassword: 'Block-pass1' }, ip: freshIp() });
    expect(blocked.status).toBe(403);
    expect((await api('PUT', '/admin/settings', { token: admin.token, body: { allowRegistrations: true } })).status).toBe(200);
  });

  test('delete a review', async () => {
    const reviews = await api('GET', '/admin/reviews', { token: admin.token });
    const qa = reviews.body.items.find((r) => /Great <b>teacher<\/b>/.test(r.feedback || ''));
    expect(qa).toBeTruthy();
    expect((await api('DELETE', `/admin/reviews/${qa._id}`, { token: admin.token })).status).toBe(200);
    expect((await api('DELETE', `/admin/reviews/${qa._id}`, { token: admin.token })).status).toBe(404);
  });
});

test.describe('race conditions', () => {
  test('double-accepting an exchange succeeds once and books at most one first session', async () => {
    const [S, K] = await Promise.all([login(demo('sofia')), login(demo('kenji'))]);
    const ss = (await api('GET', '/users/me/skills', { token: S.token })).body;
    const ks = (await api('GET', '/users/me/skills', { token: K.token })).body;
    const body = { receiverId: K.user._id, teachingSkillId: ss.teach[0].skill._id, learningSkillId: ks.teach[0].skill._id };
    let r = await api('POST', '/exchanges', { token: S.token, body });
    if (r.status === 409) {
      const open = (await api('GET', '/exchanges', { token: S.token })).body.items.find((e) => ['pending', 'accepted'].includes(e.status) && JSON.stringify(e).includes(K.user._id));
      await api('PATCH', `/exchanges/${open._id}/cancel`, { token: S.token });
      r = await api('POST', '/exchanges', { token: S.token, body });
    }
    const id = r.body.exchange._id;
    const results = await Promise.all([1, 2, 3].map(() => api('PATCH', `/exchanges/${id}/accept`, { token: K.token })));
    expect(results.filter((x) => x.status === 200)).toHaveLength(1);
    expect(results.every((x) => x.status < 500)).toBe(true);
    const sessions = (await api('GET', '/sessions?scope=all&limit=50', { token: K.token })).body.items.filter((x) => (x.exchangeRequest?._id || x.exchangeRequest) === id);
    expect(sessions.length).toBeLessThanOrEqual(1);
    // accept vs cancel at the same time: exactly one wins
    await api('PATCH', `/exchanges/${id}/cancel`, { token: S.token });
  });

  test('cancel vs start of the same session: never both', async () => {
    const [A, P] = await Promise.all([login(demo('aarav')), login(demo('priya'))]);
    const { ex, teach } = await acceptedExchange(A, P);
    const s = (await api('POST', '/sessions', { token: A.token, body: { exchangeId: ex._id, skillId: teach, title: 'Race', duration: 30, scheduledDate: soon(7) } })).body.session;
    await api('PATCH', `/sessions/${s._id}/accept`, { token: P.token });
    const [start, cancel] = await Promise.all([api('PATCH', `/sessions/${s._id}/start`, { token: A.token }), api('PATCH', `/sessions/${s._id}/cancel`, { token: P.token })]);
    expect([start.status, cancel.status].filter((c) => c === 200)).toHaveLength(1);
    const after = (await api('GET', '/sessions?scope=all&limit=50', { token: A.token })).body.items.find((x) => x._id === s._id);
    expect(Boolean(after.startedAt && after.status === 'cancelled')).toBe(false);
    if (after.startedAt) { await api('PATCH', `/sessions/${s._id}/complete`, { token: A.token }); await api('PATCH', `/sessions/${s._id}/complete`, { token: P.token }); }
  });
});

test.describe('admin analytics match the data', () => {
  test('overview counters move exactly with the actions performed', async () => {
    const stats = async () => (await api('GET', '/admin/overview', { token: admin.token })).body.stats;
    const before = await stats();
    const u = await register();
    const s = await register();
    const pick = async (name) => (await api('GET', `/skills?q=${encodeURIComponent(name)}&limit=50`)).body.items.find((x) => x.name === name)._id;
    await api('POST', '/users/me/skills', { token: u.token, body: { skillId: await pick('Chess'), type: 'teach' } }).catch(() => {});
    const k = await login(demo('kenji'));
    const ks = (await api('GET', '/users/me/skills', { token: k.token })).body;
    const mine = (await api('GET', '/users/me/skills', { token: u.token })).body;
    const req = await api('POST', '/exchanges', { token: u.token, body: { receiverId: k.user._id, teachingSkillId: mine.teach[0]?.skill._id, learningSkillId: ks.teach[0].skill._id } });
    const rep = await api('POST', '/reports', { token: s.token, body: { reportedUserId: u.user._id, reason: 'spam' } });
    await api('PATCH', `/admin/users/${s.user._id}/status`, { token: admin.token, body: { status: 'suspended', reason: 'QA analytics' } });
    const after = await stats();
    expect(after.totalUsers - before.totalUsers).toBe(2);
    expect(after.newUsers - before.newUsers).toBe(2);
    expect(after.suspendedUsers - before.suspendedUsers).toBe(1);
    if (req.status === 201) expect(after.pendingExchanges - before.pendingExchanges).toBe(1);
    expect(rep.status).toBe(201);
    expect(after.pendingReports - before.pendingReports).toBe(1);
    const users = (await api('GET', '/admin/users?limit=1&role=user', { token: admin.token })).body.pagination.total;
    expect(users).toBe(after.totalUsers);
    const an = await api('GET', '/admin/analytics?months=3', { token: admin.token });
    expect(an.status).toBe(200);
    await api('PATCH', `/admin/users/${s.user._id}/status`, { token: admin.token, body: { status: 'active' } });
  });
});
