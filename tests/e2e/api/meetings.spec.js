// Meeting lifecycle: created at confirmation (status "scheduled"), joinable only after Start, and kept in step
// with reschedule / reject / cancel / complete. Admin Meeting Management sees every step live.
import { test, expect } from '@playwright/test';
import { io } from 'socket.io-client';
import { api, login, demo, ADMIN, API_URL, acceptedExchange, cleanupPairSessions, randomSlot, soon } from '../helpers.js';

test.describe.configure({ mode: 'serial' });

const sockets = [];
async function socketFor(token) {
  const s = io(API_URL, { auth: { token }, transports: ['websocket'], forceNew: true });
  sockets.push(s);
  await new Promise((res, rej) => { s.once('connect', res); s.once('connect_error', rej); });
  return s;
}
const collect = (s, event) => { const got = []; s.on(event, (p) => got.push(p)); return got; };
const until = async (fn, ms = 5000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
test.afterAll(() => sockets.forEach((s) => s.close()));

let A, P, ADM, ex, teach, admEvents;
const adminList = async (q) => (await api('GET', `/admin/meetings?${q}`, { token: ADM.token })).body;
const readyNotes = async (u, roomId) => ((await api('GET', '/notifications?limit=50', { token: u.token })).body.items || []).filter((n) => n.type === 'meeting_ready' && n.link === `/meeting/${roomId}`);

test.beforeAll(async () => {
  [A, P, ADM] = await Promise.all([login(demo('aarav')), login(demo('priya')), login(ADMIN)]);
  ({ ex, teach } = await acceptedExchange(A, P));
  await cleanupPairSessions(A, P);
  admEvents = collect(await socketFor(ADM.token), 'admin:meeting-updated');
});

test('manual accept creates a "scheduled" meeting; admin sees it in Scheduled and All, live', async () => {
  const s = (await api('POST', '/sessions', { token: A.token, body: { exchangeId: ex._id, skillId: teach, title: 'Confirm creates meeting', duration: 30, scheduledDate: randomSlot() } })).body.session;
  expect((await adminList(`q=${s._id}`)).items).toHaveLength(0); // proposed: no meeting yet
  const acc = await api('PATCH', `/sessions/${s._id}/accept`, { token: P.token });
  expect(acc.status).toBe(200);
  expect(acc.body.session.meeting?.roomId).toBeTruthy();
  expect(acc.body.session.meeting.status).toBe('scheduled');
  expect(await until(() => admEvents.some((e) => String(e.sessionId) === s._id && e.status === 'scheduled'))).toBe(true);
  expect((await adminList(`status=scheduled&q=${s._id}`)).items).toHaveLength(1);
  expect((await adminList(`status=&q=${s._id}`)).items).toHaveLength(1);
  expect((await adminList(`status=open&q=${s._id}`)).items).toHaveLength(1);
  // Confirmation alone does not announce a joinable room.
  expect(await readyNotes(P, acc.body.session.meeting.roomId)).toHaveLength(0);
  await api('PATCH', `/sessions/${s._id}/cancel`, { token: A.token });
});

test('auto-booked first session gets its meeting immediately', async () => {
  const [S, K] = await Promise.all([login(demo('sofia')), login(demo('kenji'))]);
  // Give the pair a shared free time so the scheduler has something to book (restored afterwards).
  const ALL = ['weekday-mornings', 'weekday-afternoons', 'weekday-evenings', 'weekend-mornings', 'weekend-afternoons', 'weekend-evenings'];
  const original = [S.user.availability || [], K.user.availability || []];
  for (const u of [S, K]) {
    await api('PATCH', '/users/me/timezone', { token: u.token, body: { timezone: 'UTC' } });
    expect((await api('PUT', '/users/me', { token: u.token, body: { availability: ALL } })).status).toBe(200);
  }
  const restore = () => Promise.all([S, K].map((u, i) => api('PUT', '/users/me', { token: u.token, body: { availability: original[i] } })));
  const ss = (await api('GET', '/users/me/skills', { token: S.token })).body;
  const ks = (await api('GET', '/users/me/skills', { token: K.token })).body;
  const body = { receiverId: K.user._id, teachingSkillId: ss.teach[0].skill._id, learningSkillId: ks.teach[0].skill._id };
  let r = await api('POST', '/exchanges', { token: S.token, body });
  if (r.status === 409) {
    const open = (await api('GET', '/exchanges', { token: S.token })).body.items.find((e) => ['pending', 'accepted'].includes(e.status) && JSON.stringify(e).includes(K.user._id));
    await api('PATCH', `/exchanges/${open._id}/cancel`, { token: S.token });
    r = await api('POST', '/exchanges', { token: S.token, body });
  }
  expect((await api('PATCH', `/exchanges/${r.body.exchange._id}/accept`, { token: K.token })).status).toBe(200);
  const sessions = (await api('GET', '/sessions?scope=upcoming&limit=50', { token: K.token })).body.items;
  const auto = sessions.find((x) => x.autoScheduled && (x.exchangeRequest?._id || x.exchangeRequest) === r.body.exchange._id);
  expect(auto, 'auto-booked first session').toBeTruthy();
  expect(auto.status).toBe('scheduled');
  const listed = await adminList(`status=scheduled&q=${auto._id}`);
  expect(listed.items).toHaveLength(1);
  expect(new Date(listed.items[0].scheduledFor).getTime()).toBe(new Date(auto.scheduledDate).getTime());
  await api('PATCH', `/exchanges/${r.body.exchange._id}/cancel`, { token: S.token }); // ends exchange → meeting cancelled
  expect((await adminList(`status=cancelled&q=${auto._id}`)).items).toHaveLength(1);
  await restore();
});

test('reschedule moves the meeting time; the room stays closed while the new time awaits confirmation; decline cancels it', async () => {
  const s = (await api('POST', '/sessions', { token: A.token, body: { exchangeId: ex._id, skillId: teach, title: 'Reschedule me', duration: 30, scheduledDate: randomSlot() } })).body.session;
  const roomId = (await api('PATCH', `/sessions/${s._id}/accept`, { token: P.token })).body.session.meeting.roomId;
  const newTime = randomSlot();
  const rs = await api('PATCH', `/sessions/${s._id}/reschedule`, { token: P.token, body: { scheduledDate: newTime } });
  expect(rs.body.session.status).toBe('proposed');
  const m = (await adminList(`q=${s._id}`)).items[0];
  expect(m.status).toBe('scheduled');
  expect(new Date(m.scheduledFor).toISOString()).toBe(new Date(newTime).toISOString());
  expect(admEvents.some((e) => String(e.sessionId) === s._id && e.status === 'scheduled')).toBe(true);
  const page = await api('GET', `/meetings/${roomId}`, { token: A.token });
  expect(page.status).toBe(409);
  expect(page.body.message).toMatch(/new time .* confirmed/i);
  expect((await api('GET', `/meetings/session/${s._id}`, { token: A.token })).body.availability).toBe('not_available');
  // The other side declines the new time → meeting cancelled.
  expect((await api('PATCH', `/sessions/${s._id}/reject`, { token: A.token })).status).toBe(200);
  expect((await adminList(`status=cancelled&q=${s._id}`)).items).toHaveLength(1);
});

test('cancel a confirmed session → meeting Cancelled', async () => {
  const s = (await api('POST', '/sessions', { token: A.token, body: { exchangeId: ex._id, skillId: teach, title: 'Cancel me', duration: 30, scheduledDate: randomSlot() } })).body.session;
  await api('PATCH', `/sessions/${s._id}/accept`, { token: P.token });
  expect((await api('PATCH', `/sessions/${s._id}/cancel`, { token: A.token })).status).toBe(200);
  expect((await adminList(`status=cancelled&q=${s._id}`)).items).toHaveLength(1);
  expect((await adminList(`status=open&q=${s._id}`)).items).toHaveLength(0);
});

test('admin cancels the meeting before start → the session cannot be started into a dead room', async () => {
  const s = (await api('POST', '/sessions', { token: A.token, body: { exchangeId: ex._id, skillId: teach, title: 'Admin cancels first', duration: 30, scheduledDate: soon(6) } })).body.session;
  await api('PATCH', `/sessions/${s._id}/accept`, { token: P.token });
  const m = (await adminList(`q=${s._id}`)).items[0];
  expect((await api('PATCH', `/admin/meetings/${m._id}/cancel`, { token: ADM.token, body: { reason: 'QA: room not needed' } })).status).toBe(200);
  const st = await api('PATCH', `/sessions/${s._id}/start`, { token: A.token });
  expect(st.status).toBe(400);
  expect(st.body.message).toMatch(/cancelled/);
  const after = (await api('GET', '/sessions?scope=upcoming&limit=50', { token: A.token })).body.items.find((x) => x._id === s._id);
  expect(after.startedAt).toBeFalsy();
  await api('PATCH', `/sessions/${s._id}/cancel`, { token: A.token });
});

test('full run: no entry before Start → Start (one ready notice each) → Waiting → Live → issue → search → Complete', async () => {
  const s = (await api('POST', '/sessions', { token: A.token, body: { exchangeId: ex._id, skillId: teach, title: 'Live meeting run', duration: 30, scheduledDate: soon(6) } })).body.session;
  const acc = await api('PATCH', `/sessions/${s._id}/accept`, { token: P.token });
  const roomId = acc.body.session.meeting.roomId;
  const mid = (await adminList(`q=${s._id}`)).items[0]._id;

  // Before Start: no entry, with the right message, via the page API and the socket.
  const early = await api('GET', `/meetings/${roomId}`, { token: P.token });
  expect(early.status).toBe(409);
  expect(early.body.message).toMatch(/not started yet/);
  expect((await api('GET', `/meetings/session/${s._id}`, { token: P.token })).body.availability).toBe('awaiting_activation');
  const [sa, sp] = [await socketFor(A.token), await socketFor(P.token)];
  const earlyJoin = await sp.timeout(5000).emitWithAck('meeting:join', { roomId });
  expect(earlyJoin.ok).toBe(false);
  expect(earlyJoin.message).toMatch(/not started yet/);
  expect((await api('GET', `/meetings/${roomId}`, { token: ADM.token })).status).toBe(404); // outsiders: not found

  // Start: same room, both told exactly once (socket + notification).
  const [updA, updP] = [collect(sa, 'meeting:updated'), collect(sp, 'meeting:updated')];
  const st = await api('PATCH', `/sessions/${s._id}/start`, { token: A.token });
  expect(st.status).toBe(200);
  expect(st.body.session.meeting.roomId).toBe(roomId);
  expect(await until(() => updA.some((e) => e.roomId === roomId) && updP.some((e) => e.roomId === roomId))).toBe(true);
  await api('PATCH', `/sessions/${s._id}/start`, { token: P.token }); // second click: idempotent, no new notices
  expect(await readyNotes(A, roomId)).toHaveLength(1);
  expect(await readyNotes(P, roomId)).toHaveLength(1);
  expect((await api('GET', `/meetings/${roomId}`, { token: P.token })).status).toBe(200);

  // Joins drive Waiting → Live in the admin console.
  expect((await sa.timeout(5000).emitWithAck('meeting:join', { roomId })).status).toBe('waiting');
  expect((await adminList(`status=waiting&q=${s._id}`)).items).toHaveLength(1);
  expect((await sp.timeout(5000).emitWithAck('meeting:join', { roomId })).status).toBe('live');
  expect((await adminList(`status=live&q=${s._id}`)).items).toHaveLength(1);
  expect((await adminList(`status=open&q=${s._id}`)).items).toHaveLength(1);

  // "With issues" tab and search by name, email and id.
  sp.emit('meeting:issue', { roomId, type: 'connection_failed', detail: 'QA: ICE failed' });
  expect(await until(async () => (await adminList(`status=open&issues=1&q=${s._id}`)).items.length === 1)).toBe(true);
  for (const q of ['priya', 'aarav@demo', mid, s._id]) expect((await adminList(`status=live&q=${encodeURIComponent(q)}`)).items.some((m) => m._id === mid), q).toBe(true);

  // Complete (both confirm) → Completed.
  await api('PATCH', `/sessions/${s._id}/complete`, { token: A.token });
  expect((await api('PATCH', `/sessions/${s._id}/complete`, { token: P.token })).body.session.status).toBe('completed');
  expect((await adminList(`status=completed&q=${s._id}`)).items).toHaveLength(1);
  expect((await adminList(`status=open&q=${s._id}`)).items).toHaveLength(0);
  expect(admEvents.filter((e) => e.id === mid).map((e) => e.status)).toEqual(expect.arrayContaining(['scheduled', 'waiting', 'live', 'completed']));
});
