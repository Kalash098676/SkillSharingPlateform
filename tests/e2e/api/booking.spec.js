// Automatic booking: configurable first-session auto-scheduling, optional auto-confirm of member-scheduled
// sessions, "session booked" notices + emails for both members, proposal emails and the 12h reminder.
//
// Email and reminder checks need the test API's console log and a short reminder delay:
//   SERVER_LOG=<path of the API's console log>   PROPOSAL_REMINDER_HOURS=0.005 (same value as the API)
// Without them those checks are skipped.
import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { io } from 'socket.io-client';
import { api, login, demo, ADMIN, API_URL, cleanupPairSessions } from '../helpers.js';

test.describe.configure({ mode: 'serial' });

const SERVER_LOG = process.env.SERVER_LOG;
const REMINDER_HOURS = Number(process.env.PROPOSAL_REMINDER_HOURS);
const ALL = ['weekday-mornings', 'weekday-afternoons', 'weekday-evenings', 'weekend-mornings', 'weekend-afternoons', 'weekend-evenings'];
const WINDOWS = { mornings: [540, 720], afternoons: [780, 1020], evenings: [1080, 1260] };
const DEFAULTS = { autoScheduleFirstSession: true, autoScheduleLeadHours: 24, autoScheduleSearchDays: 14, autoScheduleDurationMinutes: 60, autoConfirmManualSessions: false };

let ADM, adminEvents, socket;
const users = {};
const until = async (fn, ms = 8000, step = 150) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await new Promise((r) => setTimeout(r, step)); } return false; };
const settings = (body) => api('PUT', '/admin/settings', { token: ADM.token, body });
const me = async (u) => (await api('GET', '/auth/me', { token: u.token })).body.user;
const setAvailability = async (u, availability, timezone = 'UTC') => {
  await api('PATCH', '/users/me/timezone', { token: u.token, body: { timezone } });
  expect((await api('PUT', '/users/me', { token: u.token, body: { availability } })).status).toBe(200);
};
const notes = async (u, since) => ((await api('GET', '/notifications?limit=50', { token: u.token })).body.items || []).filter((n) => new Date(n.createdAt) >= since);
const adminMeetings = async (q) => (await api('GET', `/admin/meetings?${q}`, { token: ADM.token })).body.items;
const log = () => (SERVER_LOG ? fs.readFileSync(SERVER_LOG, 'utf8') : '');

/** Is [start, start+min) inside one of these availability windows in `tz`? (mirror of the server rule) */
function inside(availability, tz, start, min) {
  const at = (d) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
    return { weekend: ['Sat', 'Sun'].includes(p.weekday), m: Number(p.hour) * 60 + Number(p.minute) };
  };
  const s = at(new Date(start));
  const e = at(new Date(new Date(start).getTime() + (min - 1) * 60000));
  const day = s.weekend ? 'weekend' : 'weekday';
  return (availability.length ? availability : ALL).some((a) => {
    const [d, w] = a.split('-');
    return d === day && s.weekend === e.weekend && s.m >= WINDOWS[w][0] && e.m < WINDOWS[w][1];
  });
}

/** Sender → receiver exchange accepted by the receiver (closing an open one between them first). */
async function acceptNewExchange(S, R) {
  const ss = (await api('GET', '/users/me/skills', { token: S.token })).body;
  const rs = (await api('GET', '/users/me/skills', { token: R.token })).body;
  const body = { receiverId: R.user._id, teachingSkillId: ss.teach[0].skill._id, learningSkillId: rs.teach[0].skill._id };
  let r = await api('POST', '/exchanges', { token: S.token, body });
  if (r.status === 409) {
    for (const u of [S, R]) {
      const open = ((await api('GET', '/exchanges', { token: u.token })).body.items || []).filter((e) => ['pending', 'accepted'].includes(e.status) && [e.sender?._id, e.receiver?._id].includes(u === S ? R.user._id : S.user._id));
      for (const e of open) await api('PATCH', `/exchanges/${e._id}/cancel`, { token: u.token });
    }
    r = await api('POST', '/exchanges', { token: S.token, body });
  }
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.exchange;
}
const autoSessionOf = async (u, exId) =>
  ((await api('GET', '/sessions?scope=upcoming&limit=50', { token: u.token })).body.items || []).find((x) => (x.exchangeRequest?._id || x.exchangeRequest) === exId);

/** Next weekday (Mon–Fri) at hh:00 UTC, at least `minDays` ahead, plus a random number of weeks (no overlaps). */
function weekdayAtUtc(hour, minDays = 2) {
  const d = new Date(Date.now() + minDays * 86400000 + Math.floor(Math.random() * 20) * 7 * 86400000);
  d.setUTCHours(hour, 0, 0, 0);
  while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString();
}

test.beforeAll(async () => {
  ADM = await login(ADMIN);
  for (const n of ['aarav', 'priya', 'lucas', 'sofia', 'kenji', 'emily']) users[n] = await login(demo(n));
  for (const n of Object.keys(users)) users[n].original = { availability: (await me(users[n])).availability || [] };
  socket = io(API_URL, { auth: { token: ADM.token }, transports: ['websocket'], forceNew: true });
  await new Promise((res, rej) => { socket.once('connect', res); socket.once('connect_error', rej); });
  adminEvents = [];
  socket.on('admin:meeting-updated', (e) => adminEvents.push(e));
  await settings(DEFAULTS);
});

test.afterAll(async () => {
  socket?.close();
  await settings(DEFAULTS);
  for (const n of Object.keys(users)) await api('PUT', '/users/me', { token: users[n].token, body: { availability: users[n].original.availability } });
});

test('admin settings: new options saved and validated', async () => {
  const ok = await settings({ autoScheduleLeadHours: 6, autoScheduleSearchDays: 7, autoScheduleDurationMinutes: 45, autoConfirmManualSessions: true });
  expect(ok.status).toBe(200);
  expect(ok.body.settings).toMatchObject({ autoScheduleLeadHours: 6, autoScheduleSearchDays: 7, autoScheduleDurationMinutes: 45, autoConfirmManualSessions: true });
  for (const bad of [{ autoScheduleLeadHours: 0 }, { autoScheduleLeadHours: 169 }, { autoScheduleSearchDays: 31 }, { autoScheduleDurationMinutes: 50 }, { autoConfirmManualSessions: 'maybe' }]) {
    expect([400, 422], JSON.stringify(bad)).toContain((await settings(bad)).status);
  }
  const member = await api('PUT', '/admin/settings', { token: users.aarav.token, body: { autoConfirmManualSessions: true } });
  expect(member.status).toBe(403);
  await settings(DEFAULTS);
});

test('default: accepted exchange → scheduled session ≥24h ahead in both availabilities, meeting, notices + emails', async () => {
  const A = users.aarav;
  const P = users.priya;
  await cleanupPairSessions(A, P);
  const since = new Date(Date.now() - 1000);
  const ex = await acceptNewExchange(A, P);
  expect((await api('PATCH', `/exchanges/${ex._id}/accept`, { token: P.token })).status).toBe(200);
  const s = await autoSessionOf(P, ex._id);
  expect(s, 'auto-booked session').toBeTruthy();
  expect(s.status).toBe('scheduled');
  expect(s.autoScheduled).toBe(true);
  expect(s.duration).toBe(60);
  expect(new Date(s.scheduledDate).getTime()).toBeGreaterThanOrEqual(since.getTime() + 24 * 3600000 - 60000);
  // Meeting exists and the admin was told live.
  expect(await adminMeetings(`status=scheduled&q=${s._id}`)).toHaveLength(1);
  expect(await until(() => adminEvents.some((e) => String(e.sessionId) === s._id))).toBe(true);
  // Both members: one "Session booked" notice with date, time, timezone and length.
  for (const [u, partner, role] of [[A, P, "You'll teach"], [P, A, "You'll learn"]]) {
    const booked = (await notes(u, since)).filter((n) => n.title === `Session booked with ${partner.user.name} 📅`);
    expect(booked, `${u.user.name} notices`).toHaveLength(1);
    expect(booked[0].type).toBe('session_auto_scheduled');
    expect(booked[0].link).toBe('/sessions');
    expect(booked[0].message).toMatch(/^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day, \d{1,2} [A-Z][a-z]{2}, \d{1,2}:\d{2} (am|pm) \(.+\) · 60 min · /);
    expect(booked[0].message).toContain(role);
    expect(booked[0].message).toContain('The meeting room opens 15 minutes before the start.');
    // Inside this member's availability, in the timezone the notice is written in (their own, else the
    // partner's, else the server's DEFAULT_TIMEZONE).
    const tz = booked[0].message.match(/\(([^)]+)\) · /)[1];
    const profile = await me(u);
    if (profile.timezone) expect(tz).toBe(profile.timezone);
    expect(inside(profile.availability || [], tz, s.scheduledDate, 60), `${u.user.name} availability in ${tz}`).toBe(true);
  }
  if (SERVER_LOG) {
    expect(await until(() => log().includes(`To: ${A.user.email} | Session booked with ${P.user.name}`) && log().includes(`To: ${P.user.email} | Session booked with ${A.user.name}`))).toBe(true);
    expect(log()).toMatch(new RegExp(`To: ${P.user.email} \\| Session booked with[\\s\\S]*?· 60 min ·[\\s\\S]*?http://localhost:5174/sessions`));
  }
});

test('admin: lead 1h + 30 min → the next booking is ~1h+ ahead for 30 min', async () => {
  const S = users.sofia;
  const K = users.kenji;
  for (const u of [S, K]) await setAvailability(u, ALL);
  expect((await settings({ autoScheduleLeadHours: 1, autoScheduleDurationMinutes: 30 })).status).toBe(200);
  const t0 = Date.now();
  const ex = await acceptNewExchange(S, K);
  expect((await api('PATCH', `/exchanges/${ex._id}/accept`, { token: K.token })).status).toBe(200);
  const s = await autoSessionOf(K, ex._id);
  expect(s, 'auto-booked session').toBeTruthy();
  expect(s.duration).toBe(30);
  const lead = new Date(s.scheduledDate).getTime() - t0;
  expect(lead).toBeGreaterThanOrEqual(3600000 - 60000);
  expect(lead).toBeLessThan(24 * 3600000); // the earliest shared window after 1h, not the old 24h minimum
  const n = (await notes(K, new Date(t0 - 1000))).find((x) => x.title.startsWith('Session booked with'));
  expect(n.message).toContain('· 30 min ·');
  await settings(DEFAULTS);
});

test('autoScheduleFirstSession OFF → accepting an exchange books nothing', async () => {
  const L = users.lucas;
  const E = users.emily;
  for (const u of [L, E]) await setAvailability(u, ALL);
  expect((await settings({ autoScheduleFirstSession: false })).status).toBe(200);
  const ex = await acceptNewExchange(L, E);
  expect((await api('PATCH', `/exchanges/${ex._id}/accept`, { token: E.token })).status).toBe(200);
  await new Promise((r) => setTimeout(r, 500));
  expect(await autoSessionOf(E, ex._id)).toBeFalsy();
  await settings(DEFAULTS);
});

test('auto-confirm OFF → manual session stays proposed; partner notified + emailed; reminder once', async () => {
  test.setTimeout(300_000); // waits for real reminder-scheduler ticks (every 60 s)
  const A = users.aarav;
  const P = users.priya;
  const ex = await acceptNewExchange(A, P);
  await api('PATCH', `/exchanges/${ex._id}/accept`, { token: P.token });
  const teach = ((await api('GET', '/users/me/skills', { token: A.token })).body.teach[0]).skill._id;
  const since = new Date(Date.now() - 1000);
  const r = await api('POST', '/sessions', { token: A.token, body: { exchangeId: ex._id, skillId: teach, title: 'Waiting for Priya', duration: 45, scheduledDate: weekdayAtUtc(19, 3) } });
  expect(r.status).toBe(201);
  expect(r.body.session.status).toBe('proposed');
  expect(r.body.autoConfirmed).toBe(false);
  expect(r.body.message).toMatch(/Waiting for Priya/);
  expect(await adminMeetings(`q=${r.body.session._id}`)).toHaveLength(0);
  const proposed = (await notes(P, since)).filter((n) => n.type === 'session_proposed');
  expect(proposed).toHaveLength(1);
  expect(proposed[0].link).toBe('/sessions?tab=pending');
  if (SERVER_LOG) {
    expect(await until(() => log().includes(`To: ${P.user.email} | ${A.user.name} proposed a session — please accept or suggest another time`))).toBe(true);
    expect(log()).toContain('http://localhost:5174/sessions?tab=pending');
  }

  test.skip(!(REMINDER_HOURS > 0 && REMINDER_HOURS < 0.02), 'Set PROPOSAL_REMINDER_HOURS (≤0.02, same as the API) to check the reminder');
  const reminders = async () => (await notes(P, since)).filter((n) => n.title === `Reminder: ${A.user.name} is waiting for your answer`);
  expect(await until(async () => (await reminders()).length > 0, (REMINDER_HOURS * 3600 + 75) * 1000, 2000)).toBe(true);
  await new Promise((res) => setTimeout(res, 65000)); // one more scheduler tick: still a single reminder
  expect(await reminders()).toHaveLength(1);
  if (SERVER_LOG) expect(log()).toContain(`To: ${P.user.email} | Reminder: ${A.user.name} proposed a session`);
  await api('PATCH', `/sessions/${r.body.session._id}/cancel`, { token: A.token });
});

test('auto-confirm ON → inside partner availability: confirmed + meeting + notices; outside / unset: proposed with a reason', async () => {
  const A = users.aarav;
  const P = users.priya;
  const ex = (await api('GET', '/exchanges?status=accepted', { token: A.token })).body.items.find((e) => [e.sender?._id, e.receiver?._id].includes(P.user._id));
  const teach = ((await api('GET', '/users/me/skills', { token: A.token })).body.teach[0]).skill._id;
  await setAvailability(P, ['weekday-evenings'], 'UTC');
  expect((await settings({ autoConfirmManualSessions: true })).status).toBe(200);

  const since = new Date(Date.now() - 1000);
  const inRes = await api('POST', '/sessions', { token: A.token, body: { exchangeId: ex._id, skillId: teach, title: 'Inside availability', duration: 60, scheduledDate: weekdayAtUtc(18, 2) } });
  expect(inRes.status).toBe(201);
  expect(inRes.body.autoConfirmed).toBe(true);
  expect(inRes.body.session.status).toBe('scheduled');
  expect(inRes.body.session.meeting?.status).toBe('scheduled');
  expect(inRes.body.message).toMatch(/confirmed/i);
  expect(await adminMeetings(`status=scheduled&q=${inRes.body.session._id}`)).toHaveLength(1);
  for (const [u, partner] of [[A, P], [P, A]]) {
    const booked = (await notes(u, since)).filter((n) => n.title === `Session booked with ${partner.user.name} 📅`);
    expect(booked, u.user.name).toHaveLength(1);
    expect(booked[0].type).toBe('session_updated');
    expect(booked[0].message).toContain('· 60 min ·');
  }
  expect((await notes(P, since)).filter((n) => n.type === 'session_proposed')).toHaveLength(0);

  const outRes = await api('POST', '/sessions', { token: A.token, body: { exchangeId: ex._id, skillId: teach, title: 'Outside availability', duration: 60, scheduledDate: weekdayAtUtc(10, 2) } });
  expect(outRes.status).toBe(201);
  expect(outRes.body.autoConfirmed).toBe(false);
  expect(outRes.body.session.status).toBe('proposed');
  expect(outRes.body.message).toMatch(/outside their saved availability \(weekday evenings\)/);

  await setAvailability(P, [], 'UTC');
  const unsetRes = await api('POST', '/sessions', { token: A.token, body: { exchangeId: ex._id, skillId: teach, title: 'No availability saved', duration: 60, scheduledDate: weekdayAtUtc(19, 2) } });
  expect(unsetRes.body.session.status).toBe('proposed');
  expect(unsetRes.body.message).toMatch(/haven't saved their availability/);

  for (const r of [inRes, outRes, unsetRes]) await api('PATCH', `/sessions/${r.body.session._id}/cancel`, { token: A.token });
  await settings(DEFAULTS);
});

test('races: no duplicate sessions, meetings or notices when both members act at once', async () => {
  const A = users.aarav;
  const P = users.priya;
  const ex = (await api('GET', '/exchanges?status=accepted', { token: A.token })).body.items.find((e) => [e.sender?._id, e.receiver?._id].includes(P.user._id));
  const mySkills = (await api('GET', '/users/me/skills', { token: A.token })).body;
  const teach = mySkills.teach[0].skill._id;

  // 1. The partner accepts the same proposal twice at once → one booking, one meeting, one notice each.
  const s = (await api('POST', '/sessions', { token: A.token, body: { exchangeId: ex._id, skillId: teach, title: 'Double accept', duration: 30, scheduledDate: weekdayAtUtc(20, 4) } })).body.session;
  const since = new Date(Date.now() - 1000);
  const [r1, r2] = await Promise.all([1, 2].map(() => api('PATCH', `/sessions/${s._id}/accept`, { token: P.token })));
  expect([r1.status, r2.status].sort()).toEqual([200, 409]);
  expect(await adminMeetings(`q=${s._id}`)).toHaveLength(1);
  for (const [u, partner] of [[A, P], [P, A]]) {
    const booked = (await notes(u, since)).filter((n) => n.title === `Session booked with ${partner.user.name} 📅` && n.message.includes('· 30 min ·'));
    expect(booked, u.user.name).toHaveLength(1);
  }
  await api('PATCH', `/sessions/${s._id}/cancel`, { token: A.token });

  // 2. Both members book the same slot at the same moment (auto-confirm on) → exactly one session.
  await setAvailability(A, ALL);
  await setAvailability(P, ALL);
  expect((await settings({ autoConfirmManualSessions: true })).status).toBe(200);
  const slot = weekdayAtUtc(14, 5);
  const theirs = (await api('GET', '/users/me/skills', { token: P.token })).body.teach.find((t) => [ex.teachingSkill?._id, ex.learningSkill?._id, ex.teachingSkill, ex.learningSkill].includes(t.skill._id));
  const both = await Promise.all([
    api('POST', '/sessions', { token: A.token, body: { exchangeId: ex._id, skillId: teach, title: 'Same slot A', duration: 60, scheduledDate: slot } }),
    api('POST', '/sessions', { token: P.token, body: { exchangeId: ex._id, skillId: theirs?.skill._id || teach, title: 'Same slot P', duration: 60, scheduledDate: slot } }),
  ]);
  expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
  const winner = both.find((r) => r.status === 201).body.session;
  expect(winner.status).toBe('scheduled');
  for (const r of both.filter((x) => x.status === 201)) await api('PATCH', `/sessions/${r.body.session._id}/cancel`, { token: A.token });
  await settings(DEFAULTS);

  // 3. An exchange accepted twice at once → one auto-booked session.
  const L = users.lucas;
  const E = users.emily;
  const ex2 = await acceptNewExchange(E, L);
  const acc = await Promise.all([1, 2].map(() => api('PATCH', `/exchanges/${ex2._id}/accept`, { token: L.token })));
  expect(acc.map((r) => r.status).filter((x) => x === 200)).toHaveLength(1);
  const sessions = ((await api('GET', '/sessions?scope=all&limit=50', { token: L.token })).body.items || []).filter((x) => (x.exchangeRequest?._id || x.exchangeRequest) === ex2._id);
  expect(sessions).toHaveLength(1);
  expect(await adminMeetings(`q=${sessions[0]._id}`)).toHaveLength(1);
});
