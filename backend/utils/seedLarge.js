// Large, realistic dataset for demos and load testing.
//
// Usage: npm run seed:large                 -> base data + admin + 6 demo users + 220 generated members
//        npm run seed:large -- --users=300  -> choose how many members to generate
//        npm run seed:large -- --reset      -> remove previously generated members (and everything linked to them) first
//
// Generated members use emails ending in @seed.skillbridge.app and the password Demo@1234.
// All data is internally consistent: points equal the point ledger, ratings equal reviews, badges match
// stats, chat exists only for accepted/completed exchanges, and each pair has at most one open exchange.
import '../config/env.js';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from '../config/db.js';
import { migrateMatches } from './migrateMatches.js';
import { ensureBaseData, ensureAdmin, seedDemoUsers } from './seedData.js';
import {
  User, Skill, UserSkill, ExchangeRequest, ExchangeStatusHistory, Conversation, Message, Session, Review,
  Notification, Badge, UserBadge, Report, PointTransaction, Match, pairKeyOf,
  AVAILABILITY, LEARNING_PREFERENCES,
} from '../models/index.js';
import { dayKey } from './helpers.js';

const SEED_DOMAIN = 'seed.skillbridge.app';
const PASSWORD = 'Demo@1234';
const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}`));
const USER_COUNT = Math.min(2000, Math.max(1, Number(arg('users')?.split('=')[1]) || 220));

// ---------- deterministic randomness (same dataset on every run) ----------
let seed = 20261211;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const int = (min, max) => Math.floor(rand() * (max - min + 1)) + min;
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const chance = (p) => rand() < p;
const sample = (arr, n) => {
  const copy = [...arr];
  const out = [];
  while (out.length < n && copy.length) out.push(copy.splice(Math.floor(rand() * copy.length), 1)[0]);
  return out;
};
const weighted = (pairs) => {
  const total = pairs.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [v, w] of pairs) if ((r -= w) < 0) return v;
  return pairs.at(-1)[0];
};
const oid = () => new mongoose.Types.ObjectId();
const DAY = 86400000;
const NOW = Date.now();
const between = (a, b) => new Date(a + rand() * Math.max(0, b - a));

// ---------- vocabulary ----------
const FIRST = ['Aanya', 'Rohan', 'Ishita', 'Vikram', 'Meera', 'Arjun', 'Kavya', 'Neha', 'Siddharth', 'Tanvi', 'Aditya', 'Diya', 'Karan', 'Pooja', 'Rahul', 'Sneha', 'Yash', 'Zara', 'Omar', 'Layla', 'Mateo', 'Valentina', 'Liam', 'Olivia', 'Noah', 'Emma', 'Ethan', 'Ava', 'Lucas', 'Mia', 'Hiro', 'Yuki', 'Min-jun', 'Seo-yeon', 'Wei', 'Lin', 'Chloé', 'Hugo', 'Lena', 'Felix', 'Amara', 'Kwame', 'Chidi', 'Ngozi', 'Sipho', 'Thandiwe', 'Diego', 'Camila', 'João', 'Beatriz', 'Ahmed', 'Fatima', 'Elif', 'Mehmet', 'Sara', 'David', 'Anna', 'Jonas', 'Freya', 'Mateus'];
const LAST = ['Sharma', 'Patel', 'Iyer', 'Reddy', 'Gupta', 'Kapoor', 'Mehta', 'Singh', 'Khan', 'Das', 'Rao', 'Joshi', 'Silva', 'Santos', 'García', 'López', 'Smith', 'Johnson', 'Brown', 'Williams', 'Tanaka', 'Sato', 'Kim', 'Park', 'Wang', 'Zhang', 'Dubois', 'Martin', 'Müller', 'Schmidt', 'Okafor', 'Mensah', 'Adeyemi', 'Ndlovu', 'Hassan', 'Ali', 'Yılmaz', 'Kaya', 'Rossi', 'Bianchi', 'Novak', 'Nielsen', 'Andersson', 'Costa', 'Fernandes'];
const PLACES = ['Bengaluru, India', 'Mumbai, India', 'Delhi, India', 'Pune, India', 'Hyderabad, India', 'Chennai, India', 'Kolkata, India', 'Jaipur, India', 'London, UK', 'Manchester, UK', 'New York, USA', 'Austin, USA', 'San Francisco, USA', 'Toronto, Canada', 'Vancouver, Canada', 'Berlin, Germany', 'Munich, Germany', 'Paris, France', 'Lyon, France', 'Madrid, Spain', 'Barcelona, Spain', 'Lisbon, Portugal', 'São Paulo, Brazil', 'Mexico City, Mexico', 'Buenos Aires, Argentina', 'Lagos, Nigeria', 'Nairobi, Kenya', 'Cape Town, South Africa', 'Cairo, Egypt', 'Dubai, UAE', 'Istanbul, Turkey', 'Tokyo, Japan', 'Osaka, Japan', 'Seoul, South Korea', 'Singapore', 'Sydney, Australia', 'Melbourne, Australia', 'Stockholm, Sweden', 'Copenhagen, Denmark', 'Milan, Italy'];
const LANGS = ['English', 'Hindi', 'Spanish', 'French', 'German', 'Portuguese', 'Japanese', 'Korean', 'Mandarin', 'Arabic', 'Turkish', 'Italian', 'Swahili', 'Tamil', 'Bengali'];
const INTERESTS = ['ai', 'open source', 'music', 'travel', 'design', 'photography', 'writing', 'chess', 'startups', 'fitness', 'gaming', 'cooking', 'film', 'reading', 'data', 'sustainability', 'podcasts', 'hiking'];
const ROLES = ['Software engineer', 'Frontend developer', 'Backend developer', 'Data analyst', 'Product designer', 'Marketing specialist', 'Student', 'Freelance photographer', 'Product manager', 'Content creator', 'Teacher', 'Founder', 'UX researcher', 'Consultant', 'Language tutor'];
const REVIEW_TEXT = {
  5: ['Fantastic teacher, explained everything clearly and patiently.', 'One of the best exchanges I have had. Highly recommend!', 'Super well prepared sessions with great examples.', 'Learned more in three sessions than in a month on my own.', 'Friendly, punctual and genuinely invested in my progress.'],
  4: ['Really helpful sessions, a few ran a bit long but worth it.', 'Great exchange overall, would happily do another.', 'Clear explanations and useful resources shared after each call.', 'Good structure and lots of practice exercises.'],
  3: ['Decent sessions, though scheduling was sometimes tricky.', 'Helpful, but I wish we had gone a little deeper.', 'Okay experience, communication could be faster.'],
  2: ['Missed a session without notice, content was fine otherwise.'],
};
const MESSAGES = [
  'Hi! Thanks for accepting, excited to get started.', 'When works best for you this week?', 'I can do Tuesday or Thursday evening.', 'Perfect, let us go with Thursday.',
  'Sharing a few notes from today’s session.', 'Could you send the example we looked at?', 'That makes a lot more sense now, thank you!', 'I practised the exercise, can we review it next time?',
  'Running five minutes late, sorry!', 'Great session today 🙌', 'Do you have any beginner resources you recommend?', 'Let us focus on the basics first and build from there.',
  'I uploaded my progress, would love feedback.', 'Same time next week?', 'Thanks again, this exchange has been really valuable.',
];
const RESOURCES = [
  ['MDN Web Docs', 'https://developer.mozilla.org/'], ['Python tutorial', 'https://docs.python.org/3/tutorial/'], ['React docs', 'https://react.dev/learn'],
  ['Figma learn', 'https://help.figma.com/'], ['Khan Academy', 'https://www.khanacademy.org/'], ['freeCodeCamp', 'https://www.freecodecamp.org/learn'],
];
const REQUEST_MSG = ['Would love to swap skills!', 'Your profile looks like a perfect match for what I want to learn.', 'Happy to teach in exchange, flexible on timing.', 'Let us help each other level up.', ''];
const REASONS = {
  accepted: 'Accepted by receiver', rejected: 'Declined by receiver', cancelledPending: 'Request withdrawn by sender',
  cancelledActive: 'Exchange ended by a participant', completed: 'Both participants confirmed completion',
};
const LEVEL_RANK = { beginner: 0, intermediate: 1, advanced: 2 };

// ---------- reset ----------
async function resetGenerated() {
  const ids = await User.distinct('_id', { email: new RegExp(`@${SEED_DOMAIN.replace(/\./g, '\\.')}$`) });
  if (!ids.length) return console.log('Nothing to reset.');
  // Demo accounts take part in the generated network, so their activity is reset too (accounts and skills are kept).
  const demoIds = await User.distinct('_id', { email: /@demo\.skillbridge\.app$/ });
  const net = [...ids, ...demoIds];
  const exIds = await ExchangeRequest.distinct('_id', { $or: [{ sender: { $in: net } }, { receiver: { $in: net } }] });
  const convIds = await Conversation.distinct('_id', { participants: { $in: net } });
  // History is append-only through the model; removing a generated dataset is done at the collection level.
  await ExchangeStatusHistory.collection.deleteMany({ exchangeId: { $in: exIds } });
  await Promise.all([
    Message.deleteMany({ conversationId: { $in: convIds } }),
    Conversation.deleteMany({ _id: { $in: convIds } }),
    Session.deleteMany({ exchangeRequest: { $in: exIds } }),
    Review.deleteMany({ $or: [{ exchangeRequest: { $in: exIds } }, { reviewer: { $in: net } }, { reviewedUser: { $in: net } }] }),
    ExchangeRequest.deleteMany({ _id: { $in: exIds } }),
    Notification.deleteMany({ recipient: { $in: net } }),
    UserBadge.deleteMany({ userId: { $in: net } }),
    PointTransaction.deleteMany({ user: { $in: net } }),
    UserSkill.deleteMany({ user: { $in: ids } }),
    Report.deleteMany({ $or: [{ reporter: { $in: net } }, { reportedUser: { $in: net } }] }),
    Match.deleteMany({ $or: [{ user1: { $in: net } }, { user2: { $in: net } }] }),
  ]);
  await User.deleteMany({ _id: { $in: ids } });
  await User.updateMany({ _id: { $in: demoIds } }, { $set: { points: 0, averageRating: 0, ratingCount: 0, streak: { current: 0, longest: 0, lastActiveDate: null } } });
  console.log(`Removed ${ids.length} generated members and their data; reset activity of ${demoIds.length} demo users.`);
}

// ---------- generation ----------
async function generate() {
  const skills = await Skill.find({ isActive: true }).select('name').lean();
  const badges = await Badge.find().lean();
  const admin = await User.findOne({ role: 'admin' }).select('_id').lean();
  const demo = await User.find({ email: /@demo\.skillbridge\.app$/ }).select('_id name createdAt').lean();
  const demoSkills = await UserSkill.find({ user: { $in: demo.map((d) => d._id) } }).lean();
  const hash = await bcrypt.hash(PASSWORD, 12);

  const docs = { users: [], userSkills: [], exchanges: [], history: [], conversations: [], messages: [], sessions: [], reviews: [], notifications: [], userBadges: [], reports: [], points: [] };
  const people = new Map(); // id -> { id, name, createdAt, teach: Map(skillId->level), learn: Map }
  const usedEmails = new Set();

  for (const d of demo) {
    // Demo accounts are created at seed time; give them history so they take part in the network.
    const joined = Math.min(new Date(d.createdAt).getTime(), NOW - 240 * DAY);
    d.joined = new Date(joined);
    const p = { id: d._id, name: d.name, createdAt: joined, teach: new Map(), learn: new Map(), demo: true };
    demoSkills.filter((s) => String(s.user) === String(d._id)).forEach((s) => p[s.type].set(String(s.skill), s.proficiencyLevel));
    people.set(String(d._id), p);
  }

  // Members: sign-ups spread over the past 12 months, more recent months busier (growth curve).
  for (let i = 0; i < USER_COUNT; i++) {
    const first = pick(FIRST);
    const last = pick(LAST);
    const base = `${first}.${last}`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z.]/g, '');
    let email = `${base}@${SEED_DOMAIN}`;
    for (let n = 2; usedEmails.has(email); n++) email = `${base}${n}@${SEED_DOMAIN}`;
    usedEmails.add(email);

    const ageDays = Math.floor(365 * (1 - Math.sqrt(rand()))) + 3;
    const createdAt = new Date(NOW - ageDays * DAY - int(0, DAY));
    const level = weighted([['beginner', 3], ['intermediate', 4], ['advanced', 3]]);
    const teachSkills = sample(skills, int(2, 4));
    const learnSkills = sample(skills.filter((s) => !teachSkills.includes(s)), int(1, 3));
    const role = pick(ROLES);
    const id = oid();
    const complete = chance(0.85);

    docs.users.push({
      _id: id,
      name: `${first} ${last}`,
      email,
      password: hash,
      role: 'user',
      bio: complete ? `${role} who enjoys teaching ${teachSkills[0].name} and wants to get better at ${learnSkills[0].name}.` : '',
      location: complete || chance(0.5) ? pick(PLACES) : '',
      interests: sample(INTERESTS, int(1, 4)),
      availability: sample(AVAILABILITY, int(1, 3)),
      experienceLevel: level,
      languages: sample(LANGS, int(1, 3)),
      learningPreferences: sample(LEARNING_PREFERENCES, int(1, 3)),
      learningMode: weighted([['online', 6], ['both', 3], ['offline', 1]]),
      socialLinks: { github: chance(0.3) ? `https://github.com/${base.replace('.', '')}` : '', linkedin: chance(0.4) ? `https://www.linkedin.com/in/${base.replace('.', '-')}` : '', twitter: '', website: '' },
      status: 'active',
      lastSeen: between(Math.max(createdAt.getTime(), NOW - 20 * DAY), NOW),
      createdAt,
      updatedAt: createdAt,
    });
    const p = { id, name: `${first} ${last}`, createdAt: createdAt.getTime(), teach: new Map(), learn: new Map() };
    for (const s of teachSkills) {
      const lvl = weighted([['intermediate', 4], ['advanced', 5], ['beginner', 1]]);
      p.teach.set(String(s._id), lvl);
      docs.userSkills.push({ user: id, skill: s._id, type: 'teach', proficiencyLevel: lvl, createdAt, updatedAt: createdAt });
    }
    for (const s of learnSkills) {
      const lvl = weighted([['beginner', 6], ['intermediate', 3]]);
      p.learn.set(String(s._id), lvl);
      docs.userSkills.push({ user: id, skill: s._id, type: 'learn', proficiencyLevel: lvl, createdAt, updatedAt: createdAt });
    }
    people.set(String(id), p);
  }

  const all = [...people.values()];
  const teachersOf = new Map(); // skillId -> [person]
  for (const p of all) for (const sid of p.teach.keys()) (teachersOf.get(sid) || teachersOf.set(sid, []).get(sid)).push(p);

  const notify = (recipient, type, title, message, link, at, isRead = true) =>
    docs.notifications.push({ recipient, type, title, message, link, isRead, createdAt: at, updatedAt: at });
  const pointsOf = new Map();
  const statsOf = new Map();
  const stat = (id) => statsOf.get(String(id)) || statsOf.set(String(id), { sessionsTaught: 0, sessionsLearned: 0, exchangesCompleted: 0 }).get(String(id));
  const award = (user, points, reason, refKey, at) => {
    docs.points.push({ user, points, reason, refKey, createdAt: at, updatedAt: at });
    pointsOf.set(String(user), (pointsOf.get(String(user)) || 0) + points);
  };
  const activity = new Map(); // userId -> Set(dayKey)
  const active = (user, at) => (activity.get(String(user)) || activity.set(String(user), new Set()).get(String(user))).add(dayKey(at));

  // ---------- exchanges ----------
  const openPairs = new Set();
  const pairCount = new Map();
  const conversations = new Map(); // pairKey -> conversation doc
  const sessionSlots = new Map(); // userId -> [ [start,end] ]
  const free = (u, s, e) => !(sessionSlots.get(String(u)) || []).some(([a, b]) => s < b && e > a);
  const book = (u, s, e) => (sessionSlots.get(String(u)) || sessionSlots.set(String(u), []).get(String(u))).push([s, e]);

  const target = Math.round(USER_COUNT * 1.4);
  let attempts = 0;
  while (docs.exchanges.length < target && attempts++ < target * 40) {
    const sender = pick(all);
    const wanted = pick([...sender.learn.keys()]);
    if (!wanted) continue;
    const candidates = (teachersOf.get(wanted) || []).filter((r) => r !== sender);
    if (!candidates.length) continue;
    // Prefer reciprocal partners (they want something the sender teaches), like the matching engine.
    const reciprocal = candidates.filter((r) => [...r.learn.keys()].some((k) => sender.teach.has(k)));
    const receiver = reciprocal.length && chance(0.8) ? pick(reciprocal) : pick(candidates);
    const give = [...sender.teach.keys()].find((k) => receiver.learn.has(k)) || pick([...sender.teach.keys()]);
    if (!give) continue;
    const pk = pairKeyOf(sender.id, receiver.id);
    if ((pairCount.get(pk) || 0) >= 2) continue;

    const status = weighted([['completed', 36], ['accepted', 22], ['pending', 18], ['rejected', 12], ['cancelled', 12]]);
    if (['pending', 'accepted'].includes(status) && openPairs.has(pk)) continue;

    const earliest = Math.max(sender.createdAt, receiver.createdAt) + DAY;
    const latestStart = status === 'completed' ? NOW - 20 * DAY : status === 'pending' ? NOW - DAY / 4 : NOW - 3 * DAY;
    if (earliest > latestStart) continue;
    const createdAt = status === 'pending' ? between(Math.max(earliest, NOW - 14 * DAY), latestStart) : between(earliest, latestStart);

    const id = oid();
    const ex = {
      _id: id, sender: sender.id, receiver: receiver.id, teachingSkill: give, learningSkill: wanted,
      message: pick(REQUEST_MSG), status, completionConfirmedBy: [], createdAt, updatedAt: createdAt,
    };
    const t0 = createdAt.getTime();
    const respondedAt = new Date(t0 + int(2, 48) * 3600000);
    const hist = (prev, next, by, reason, at) => {
      docs.history.push({ exchangeId: id, previousStatus: prev, newStatus: next, changedBy: by, changedByRole: 'user', reason, changedAt: at });
      Object.assign(ex, { lastStatusUpdatedAt: at, lastStatusUpdatedBy: by, statusChangeReason: reason, updatedAt: at });
    };
    notify(receiver.id, 'exchange_request', `${sender.name} sent you an exchange request`, 'Review the request and respond.', '/exchanges?tab=received', createdAt, status !== 'pending');

    if (status === 'rejected') {
      ex.respondedAt = respondedAt;
      hist('pending', 'rejected', receiver.id, REASONS.rejected, respondedAt);
      notify(sender.id, 'exchange_rejected', `${receiver.name} declined your exchange request`, 'Keep exploring — there are plenty of other great matches.', '/matches', respondedAt);
    } else if (status === 'cancelled' && chance(0.5)) {
      ex.cancelledBy = sender.id;
      hist('pending', 'cancelled', sender.id, REASONS.cancelledPending, respondedAt);
    } else if (status !== 'pending') {
      ex.respondedAt = respondedAt;
      hist('pending', 'accepted', receiver.id, REASONS.accepted, respondedAt);
      notify(sender.id, 'exchange_accepted', `${receiver.name} accepted your exchange request`, 'You can now chat and schedule sessions.', '/chat', respondedAt);

      // Chat (one conversation per pair)
      // One conversation per pair; exchanges are generated out of date order, so keep the earliest
      // creation date and link the most recently accepted exchange.
      let conv = conversations.get(pk);
      if (!conv) {
        conv = { _id: oid(), participants: [sender.id, receiver.id], pairKey: pk, exchangeRequest: id, linkedAt: respondedAt, lastMessageAt: respondedAt, createdAt: respondedAt, updatedAt: respondedAt };
        conversations.set(pk, conv);
      } else {
        if (respondedAt < conv.createdAt) conv.createdAt = respondedAt;
        if (respondedAt > conv.linkedAt) Object.assign(conv, { exchangeRequest: id, linkedAt: respondedAt });
      }

      // Sessions: alternate who teaches, in the window the exchange was active.
      const endWindow = status === 'accepted' ? NOW : Math.min(NOW - 2 * DAY, t0 + int(14, 60) * DAY);
      const sessionsWanted = status === 'completed' ? int(2, 5) : status === 'accepted' ? int(0, 3) : int(0, 1);
      let lastSessionEnd = respondedAt.getTime();
      for (let k = 0; k < sessionsWanted; k++) {
        const teacherIsSender = k % 2 === 0;
        const teacher = teacherIsSender ? sender : receiver;
        const learner = teacherIsSender ? receiver : sender;
        const skill = teacherIsSender ? give : wanted;
        const duration = pick([30, 45, 60, 60, 90]);
        let start;
        let sStatus;
        if (status === 'accepted' && k === sessionsWanted - 1 && chance(0.7)) {
          // upcoming
          const d = new Date(NOW + int(1, 21) * DAY);
          d.setUTCHours(pick([9, 11, 13, 15, 17, 19]), pick([0, 30]), 0, 0);
          start = d.getTime();
          sStatus = chance(0.65) ? 'scheduled' : 'proposed';
        } else {
          const d = between(lastSessionEnd + DAY, Math.max(lastSessionEnd + 2 * DAY, endWindow - DAY));
          d.setUTCHours(pick([9, 11, 13, 15, 17, 19]), pick([0, 30]), 0, 0);
          start = d.getTime();
          if (start + duration * 60000 > NOW) continue;
          sStatus = weighted([['completed', 85], ['cancelled', 10], ['rejected', 5]]);
        }
        const end = start + duration * 60000;
        if (!free(teacher.id, start, end) || !free(learner.id, start, end)) continue;
        if (['scheduled', 'proposed', 'completed'].includes(sStatus)) {
          book(teacher.id, start, end);
          book(learner.id, start, end);
        }
        lastSessionEnd = Math.max(lastSessionEnd, end);
        const proposedBy = chance(0.5) ? teacher.id : learner.id;
        const sid = oid();
        const skillName = skills.find((s) => String(s._id) === String(skill))?.name || 'Skill';
        const sDoc = {
          _id: sid, exchangeRequest: id, title: `${skillName} — session ${k + 1}`, description: pick(['Fundamentals and Q&A', 'Hands-on practice', 'Project walkthrough', 'Review and next steps', '']),
          teacher: teacher.id, learner: learner.id, skill, scheduledDate: new Date(start), duration, endDate: new Date(end),
          meetingLink: chance(0.7) ? `https://meet.jit.si/skillbridge-${String(sid).slice(-8)}` : '', status: sStatus, proposedBy,
          reminderSent: start < NOW, createdAt: new Date(Math.min(start - DAY, Math.max(respondedAt.getTime(), start - 5 * DAY))),
        };
        sDoc.updatedAt = sDoc.createdAt;
        if (sStatus === 'cancelled') sDoc.cancelledBy = proposedBy;
        if (sStatus === 'completed') {
          const at = new Date(end + int(5, 120) * 60000);
          sDoc.completedAt = at;
          sDoc.updatedAt = at;
          award(teacher.id, 50, 'session_taught', `session:${sid}:teach`, at);
          award(learner.id, 50, 'session_learned', `session:${sid}:learn`, at);
          stat(teacher.id).sessionsTaught++;
          stat(learner.id).sessionsLearned++;
          active(teacher.id, at);
          active(learner.id, at);
          notify(learner.id, 'session_completed', 'Session completed', `+50 points for learning ${skillName}.`, '/sessions?tab=past', at);
          notify(teacher.id, 'session_completed', 'Session completed', `+50 points for teaching ${skillName}.`, '/sessions?tab=past', at);
        } else if (sStatus === 'proposed') {
          notify(proposedBy === teacher.id ? learner.id : teacher.id, 'session_proposed', 'New session proposed', `${skillName} on ${new Date(start).toDateString()}`, '/sessions?tab=pending', sDoc.createdAt, false);
        }
        docs.sessions.push(sDoc);
      }

      // Messages
      const msgCount = int(2, 10);
      let at = respondedAt.getTime() + int(5, 240) * 60000;
      const lastAt = status === 'accepted' ? NOW - 60000 : endWindow;
      for (let m = 0; m < msgCount && at < lastAt; m++) {
        const from = m % 2 === 0 ? sender : receiver;
        const to = from === sender ? receiver : sender;
        const isRes = chance(0.12);
        const res = pick(RESOURCES);
        const unread = status === 'accepted' && m === msgCount - 1 && chance(0.4);
        const msg = {
          _id: oid(), conversationId: conv._id, sender: from.id,
          content: isRes ? res[1] : pick(MESSAGES), messageType: isRes ? 'resource' : 'text', resourceTitle: isRes ? res[0] : '',
          readBy: unread ? [from.id] : [from.id, to.id], createdAt: new Date(at), updatedAt: new Date(at),
        };
        docs.messages.push(msg);
        if (msg.createdAt >= conv.lastMessageAt) Object.assign(conv, { lastMessage: msg._id, lastMessageAt: msg.createdAt, updatedAt: msg.createdAt });
        if (unread) notify(to.id, 'message', `New message from ${from.name}`, msg.content.slice(0, 120), `/chat/${conv._id}`, msg.createdAt, false);
        at += int(20, 60 * 36) * 60000;
      }

      if (status === 'cancelled') {
        const by = chance(0.5) ? sender : receiver;
        const cAt = new Date(Math.min(NOW - DAY, lastSessionEnd + int(1, 5) * DAY));
        ex.cancelledBy = by.id;
        hist('accepted', 'cancelled', by.id, REASONS.cancelledActive, cAt);
        notify(by === sender ? receiver.id : sender.id, 'exchange_cancelled', `${by.name} cancelled an exchange`, 'Any upcoming sessions for this exchange were cancelled.', '/exchanges?tab=history', cAt);
        docs.sessions.filter((s) => String(s.exchangeRequest) === String(id) && ['scheduled', 'proposed'].includes(s.status)).forEach((s) => Object.assign(s, { status: 'cancelled', cancelledBy: by.id }));
      }

      if (status === 'completed') {
        const cAt = new Date(Math.min(NOW - DAY, lastSessionEnd + int(1, 4) * DAY));
        ex.completedAt = cAt;
        ex.completionConfirmedBy = [sender.id, receiver.id];
        hist('accepted', 'completed', chance(0.5) ? sender.id : receiver.id, REASONS.completed, cAt);
        for (const u of [sender, receiver]) {
          award(u.id, 100, 'exchange_completed', `exchange:${id}`, cAt);
          stat(u.id).exchangesCompleted++;
          active(u.id, cAt);
          notify(u.id, 'exchange_completed', 'Exchange completed 🎉', 'You earned 100 points. Leave a review for your partner!', '/exchanges?tab=completed', cAt);
        }
        // Reviews (most people leave one)
        for (const [rev, target] of [[sender, receiver], [receiver, sender]]) {
          if (!chance(0.78)) continue;
          const rating = weighted([[5, 55], [4, 32], [3, 10], [2, 3]]);
          const rAt = new Date(Math.min(NOW - 3600000, cAt.getTime() + int(1, 72) * 3600000));
          docs.reviews.push({ reviewer: rev.id, reviewedUser: target.id, exchangeRequest: id, rating, feedback: chance(0.85) ? pick(REVIEW_TEXT[rating]) : '', createdAt: rAt, updatedAt: rAt });
          notify(target.id, 'review', `${rev.name} left you a ${rating}-star review`, '', `/users/${target.id}`, rAt);
        }
      }
    }

    if (['pending', 'accepted'].includes(status)) openPairs.add(pk);
    pairCount.set(pk, (pairCount.get(pk) || 0) + 1);
    docs.exchanges.push(ex);
  }
  docs.conversations = [...conversations.values()].map(({ linkedAt, ...c }) => c);

  // ---------- streaks (consecutive active days ending at the last active day) + bonuses ----------
  const streakOf = new Map();
  for (const [uid, days] of activity) {
    const sorted = [...days].sort();
    let current = 1;
    let longest = 1;
    for (let i = 1; i < sorted.length; i++) {
      const diff = (new Date(sorted[i]) - new Date(sorted[i - 1])) / DAY;
      current = diff === 1 ? current + 1 : 1;
      longest = Math.max(longest, current);
      if (current % 3 === 0) award(new mongoose.Types.ObjectId(uid), 25, 'streak_bonus', `streak:${sorted[i]}`, new Date(`${sorted[i]}T20:00:00Z`));
    }
    const last = sorted.at(-1);
    const live = (NOW - new Date(last)) / DAY <= 1.5;
    streakOf.set(uid, { current: live ? current : 0, longest, lastActiveDate: last });
  }

  // ---------- badges from final stats ----------
  for (const p of all) {
    const s = { ...{ sessionsTaught: 0, sessionsLearned: 0, exchangesCompleted: 0 }, ...statsOf.get(String(p.id)) };
    s.sessionsCompleted = s.sessionsTaught + s.sessionsLearned;
    s.points = pointsOf.get(String(p.id)) || 0;
    for (const b of badges) {
      if ((s[b.criteria.metric] || 0) < b.criteria.threshold) continue;
      const at = between(Math.max(p.createdAt, NOW - 120 * DAY), NOW - DAY);
      docs.userBadges.push({ userId: p.id, badgeId: b._id, earnedAt: at });
      notify(p.id, 'badge', `🏅 Badge earned: ${b.name}`, b.description, '/achievements', at);
    }
  }

  // ---------- reports for the moderation queue ----------
  const generated = all.filter((p) => !p.demo);
  for (let i = 0; i < Math.max(12, Math.round(USER_COUNT / 12)); i++) {
    const [reporter, reported] = sample(generated, 2);
    const status = weighted([['pending', 5], ['investigating', 2], ['resolved', 3], ['dismissed', 2]]);
    const createdAt = between(Math.max(reporter.createdAt, reported.createdAt), NOW - DAY);
    const r = {
      reporter: reporter.id, reportedUser: reported.id, reason: weighted([['no-show', 4], ['spam', 3], ['inappropriate-content', 2], ['harassment', 1], ['fake-profile', 1], ['other', 1]]),
      description: pick(['Did not show up to two scheduled sessions.', 'Sent repeated promotional links in chat.', 'Profile details seem fake.', 'Rude messages during a session.', 'Requested payment outside the platform.', '']),
      status, createdAt, updatedAt: createdAt,
    };
    if (['resolved', 'dismissed'].includes(status) && admin) {
      Object.assign(r, { resolvedBy: admin._id, resolvedAt: new Date(createdAt.getTime() + int(1, 72) * 3600000), adminNote: status === 'resolved' ? 'Contacted the member and issued a warning.' : 'No violation found.', actionTaken: status === 'resolved' ? 'warning' : 'none' });
    }
    docs.reports.push(r);
  }

  return { docs, pointsOf, streakOf, demo };
}

async function insertAll({ docs, pointsOf, streakOf, demo }) {
  const opts = { ordered: false, timestamps: false, lean: false };
  const step = async (label, Model, rows) => {
    for (let i = 0; i < rows.length; i += 1000) await Model.insertMany(rows.slice(i, i + 1000), opts);
    console.log(`  ${label.padEnd(24)} ${rows.length}`);
  };
  for (const u of docs.users) {
    u.points = pointsOf.get(String(u._id)) || 0;
    u.streak = streakOf.get(String(u._id)) || { current: 0, longest: 0, lastActiveDate: null };
  }
  console.log('Inserting:');
  await step('users', User, docs.users);
  await step('user skills', UserSkill, docs.userSkills);
  await step('exchange requests', ExchangeRequest, docs.exchanges);
  await step('exchange status history', ExchangeStatusHistory, docs.history);
  await step('conversations', Conversation, docs.conversations);
  await step('messages', Message, docs.messages);
  await step('sessions', Session, docs.sessions);
  await step('reviews', Review, docs.reviews);
  await step('point transactions', PointTransaction, docs.points);
  await step('user badges', UserBadge, docs.userBadges);
  await step('notifications', Notification, docs.notifications);
  await step('reports', Report, docs.reports);

  // Demo users take part in the network too: sync their points, streak and ratings.
  for (const d of demo) {
    const streak = streakOf.get(String(d._id));
    await User.collection.updateOne({ _id: d._id }, { $inc: { points: pointsOf.get(String(d._id)) || 0 }, $set: { createdAt: d.joined, ...(streak ? { streak } : {}) } });
  }
  // Ratings from reviews (one aggregation, bulk update)
  const ratings = await Review.aggregate([{ $group: { _id: '$reviewedUser', avg: { $avg: '$rating' }, n: { $sum: 1 } } }]);
  if (ratings.length) {
    await User.bulkWrite(ratings.map((r) => ({ updateOne: { filter: { _id: r._id }, update: { averageRating: Math.round(r.avg * 10) / 10, ratingCount: r.n } } })));
  }
}

try {
  await connectDB();
  await ensureBaseData();
  await ensureAdmin();
  await seedDemoUsers();
  if (process.argv.includes('--reset')) await resetGenerated();

  const existing = await User.countDocuments({ email: new RegExp(`@${SEED_DOMAIN.replace(/\./g, '\\.')}$`) });
  if (existing) {
    console.log(`${existing} generated members already exist. Run with --reset to regenerate.`);
  } else {
    console.log(`Generating ${USER_COUNT} members…`);
    const t = Date.now();
    await insertAll(await generate());
    console.log('Deriving two-sided matches:');
    await migrateMatches({ discover: 60 });
    console.log(`Done in ${((Date.now() - t) / 1000).toFixed(1)}s.`);
  }

  const db = mongoose.connection.db;
  const cols = await db.listCollections().toArray();
  const counts = await Promise.all(cols.map(async (c) => [c.name, await db.collection(c.name).countDocuments()]));
  console.log(`\nDatabase "${db.databaseName}":`);
  counts.sort((a, b) => b[1] - a[1]).forEach(([n, c]) => console.log(`  ${n.padEnd(26)} ${c}`));
  console.log(`  ${'TOTAL'.padEnd(26)} ${counts.reduce((s, [, c]) => s + c, 0)}`);
  console.log(`\nLog in as any generated member with password ${PASSWORD} (emails end in @${SEED_DOMAIN}).`);
} catch (err) {
  console.error('Large seed failed:', err);
  process.exitCode = 1;
} finally {
  await disconnectDB();
}
