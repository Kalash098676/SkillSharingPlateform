# SkillBridge

**Share What You Know. Learn What You Love.**

SkillBridge is a full-stack MERN skill-exchange platform where knowledge is the only currency. A React developer who wants to learn Python is matched with a Python developer who wants to learn React. They connect, chat in real time, schedule sessions, teach each other, earn points and badges, and review one another. No payments involved.

---

## Features

| Area | What's included |
|---|---|
| **Authentication** | Register (optional avatar), login, JWT sessions, persistent login, logout, forgot/reset password (email or dev link), change password, tokens revoked after password change, role-based access (`user` / `admin`; admin can never be self-assigned) |
| **Profiles** | Bio, location, interests, languages, availability slots, learning preferences, social links, experience level, avatar upload (Cloudinary or local fallback), skills to teach/learn with proficiency levels, profile-completion % |
| **Smart matching** | Transparent rule-based compatibility score (0–100) with a per-factor breakdown and plain-English reasons; filters by category, experience, availability, minimum score; hide/restore matches |
| **Explore** | Search skills and people, filter by category and level, sort by popularity/name/newest, skill detail pages listing who offers and who wants each skill, pagination |
| **Exchange requests** | Send / accept / decline / cancel; sent, received, active, completed and history tabs; duplicate and invalid-exchange prevention; two-sided completion confirmation |
| **Real-time chat** | Socket.IO one-to-one chat (unlocked only after acceptance), history with "load older", timestamps, read receipts, typing indicators, online/offline presence, link detection, resource sharing |
| **Sessions** | Propose, accept, decline, reschedule, cancel, mark complete; overlap detection for both participants; upcoming/pending/past views; automatic reminders (in-app + email) |
| **Gamification** | +50 learn, +50 teach, +100 completed exchange, streak bonuses; idempotent point ledger (no double rewards); 6 badges with progress; leaderboards (contributors, learners, mentors, monthly) |
| **Reviews** | 1–5 stars plus feedback after completed exchanges only, one per exchange, auto-recalculated average ratings |
| **Notifications** | Persisted plus pushed live via Socket.IO, bell dropdown with unread count, mark one/all read, delete, full notifications page, toast popups |
| **Admin console** | Overview KPIs, users (search/filter/inspect/suspend/reactivate), skills & categories CRUD (remove inappropriate skills), exchange management (search, status override with required reason, confirmation and full audit timeline), session monitoring, reports moderation (warn/suspend), reviews moderation, analytics charts with table view, platform settings |
| **UX** | Responsive (mobile → desktop), skeleton loaders, empty/error states, confirmation dialogs, toasts, form validation, page transitions, code-split routes |

> **About "AI-powered" matching:** the current engine is a deliberate, explainable **rule-based** algorithm, not a machine-learning model. It is structured as a pluggable scorer (`backend/services/matchingService.js → getScorer()`), so an external AI API (for example, semantic skill similarity) can be added later without touching controllers or the UI.

---

## Tech stack

- **Frontend:** React 18, Vite, Tailwind CSS, React Router 6, Axios, Socket.IO client, Recharts, Lucide icons, react-hot-toast
- **Backend:** Node.js (ES modules), Express 4, Mongoose 8, Socket.IO 4, JWT, bcryptjs, express-validator, express-rate-limit, Helmet, Multer, Cloudinary, Nodemailer
- **Database:** MongoDB Atlas (or local MongoDB; an in-memory server is available for quick demos)

JavaScript/JSX throughout; no TypeScript.

> Passwords are hashed with **bcryptjs**, a pure-JS implementation of bcrypt (same algorithm and hash format, 12 salt rounds). It avoids native build issues on Windows and new Node versions.

---

## Folder structure

```
SkillBridge/
├── backend/
│   ├── config/          env loading & validation, MongoDB connection, Cloudinary
│   ├── controllers/     auth, user, skill, match, exchange, chat, session, notification,
│   │                    review, leaderboard, report, public, admin
│   ├── middleware/      auth (protect/adminOnly/optionalAuth), validation, errors, uploads, rate limits
│   ├── models/          17 Mongoose models + shared enums
│   ├── routes/          REST routes (one file per module) + index
│   ├── services/        matching engine, gamification, notifications, Socket.IO, reminders, uploads
│   ├── utils/           ApiError, asyncHandler, helpers, JWT, email, seed data & seed script
│   ├── uploads/         local avatar storage (used only without Cloudinary)
│   ├── app.js           Express app (security, CORS, routes, error handling)
│   ├── server.js        HTTP + Socket.IO bootstrap, reminder scheduler, graceful shutdown
│   └── .env.example
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/  common/ (Modal, ConfirmationModal, EmptyState, DataTable, …),
│   │   │                layout/ (Navbar, Sidebar, Topbar, Footer, NotificationDropdown),
│   │   │                cards/ (UserCard, SkillCard, MatchCard, StatisticsCard, SessionCard),
│   │   │                modals/, chat/ (ChatWindow, ConversationList), dashboard/ (SkillManager)
│   │   ├── context/     AuthContext, SocketContext, NotificationContext
│   │   ├── hooks/       useFetch, useDebounce, useSocketEvent
│   │   ├── layouts/     Public, Dashboard, Admin, Adaptive
│   │   ├── pages/       public/, auth/, app/, admin/
│   │   ├── routes/      AppRoutes, guards (ProtectedRoute, AdminRoute, UserRoute, GuestRoute)
│   │   ├── services/    api (Axios instance), socket
│   │   ├── utils/       formatting, constants, icons, chart theme
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
├── README.md
└── .gitignore
```

---

## Getting started

### Prerequisites
- Node.js 18+ (tested on Node 26)
- A MongoDB Atlas cluster, **or** use the built-in in-memory database for a quick demo

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env        # then fill in MONGO_URI and JWT_SECRET
npm run seed -- --demo      # categories, skills, badges, admin + 6 demo users
npm run dev                 # http://localhost:5000
```

**Large realistic dataset (optional):**
```bash
npm run seed:large                 # 220 members + exchanges, chats, sessions, reviews, points, badges, reports (~7,000 documents)
npm run seed:large -- --users=500  # choose the number of members
npm run seed:large -- --reset      # remove the generated members and everything linked to them, then regenerate
```
Generated members use emails ending in `@seed.skillbridge.app` with password `Demo@1234`. The data is deterministic and internally consistent (points match the ledger, ratings match reviews, badges match stats). Never run it against a production database.

**Zero-setup demo (no Atlas needed):**
```bash
npm run dev:memory
```
This starts an in-memory MongoDB (downloaded automatically on first run) and seeds the admin plus demo users. Data resets on every restart.

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env        # VITE_API_URL=http://localhost:5000
npm run dev                 # http://localhost:5173
```

### Demo accounts (created by `--demo` / `dev:memory`)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@skillbridge.app` (or `ADMIN_EMAIL`) | `ChangeMe@123` (or `ADMIN_PASSWORD`) |
| User | `aarav@demo.skillbridge.app` (teaches React, wants Python) | `Demo@1234` |
| User | `priya@demo.skillbridge.app` (teaches Python, wants React) | `Demo@1234` |
| User | `lucas@`, `sofia@`, `kenji@`, `emily@demo.skillbridge.app` | `Demo@1234` |

**Change the admin password immediately in any shared or deployed environment.**

---

## Environment variables

### `backend/.env`

| Variable | Required | Description |
|---|---|---|
| `NODE_ENV` | | `development` or `production` |
| `PORT` | | API port (default `5000`) |
| `SERVER_URL` | | Public API URL, used for locally stored avatar URLs |
| `CLIENT_URL` | ✅ | Allowed frontend origin(s), comma-separated (CORS and Socket.IO) |
| `MONGO_URI` | ✅ | MongoDB connection string (not needed with `dev:memory`) |
| `JWT_SECRET` | ✅ | Long random secret (≥ 32 chars enforced in production) |
| `JWT_EXPIRES_IN` | | Token lifetime (default `7d`) |
| `CLOUDINARY_CLOUD_NAME` / `_API_KEY` / `_API_SECRET` | | Enables Cloudinary avatars; otherwise files go to `backend/uploads` |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `EMAIL_FROM` | | Enables Nodemailer emails (password reset, reminders) |
| `ADMIN_NAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` | | Admin account created by the seed script |
| `MEETING_BASE_URL` | | Base URL for study meeting links (default: first `CLIENT_URL`) |
| `STUN_URLS` | | Comma-separated STUN servers (default: Google public STUN) |
| `TURN_URLS` | Production ✅ | Comma-separated TURN/TURNS URLs. Without TURN, calls between strict NATs/firewalls/mobile networks can fail |
| `TURN_SECRET` | | coturn `static-auth-secret`: the API issues short-lived per-user TURN credentials (recommended) |
| `TURN_USERNAME` / `TURN_CREDENTIAL` | | Alternative fixed TURN credentials (e.g. a managed TURN provider) |
| `TURN_TTL_SECONDS` | | Lifetime of generated TURN credentials (default `14400`) |
| `MEETING_MAX_FILE_MB` | | Max size of files shared in a meeting (default `10`) |
| `DEFAULT_TIMEZONE` | | IANA timezone (e.g. `Asia/Kolkata`) assumed for members whose browser timezone isn't known yet, used by auto-scheduling (default `UTC`) |

TURN credentials never appear in frontend code: they are returned only to authenticated participants by `GET /api/meetings/:roomId`.

Generate a secret: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

### `frontend/.env`

| Variable | Description |
|---|---|
| `VITE_API_URL` | Backend base URL without `/api`, e.g. `http://localhost:5000` |

---

## MongoDB Atlas setup

1. Create a free cluster at [cloud.mongodb.com](https://cloud.mongodb.com).
2. **Database Access** → add a database user with a strong password.
3. **Network Access** → add your IP (or `0.0.0.0/0` for a cloud host, together with strong credentials).
4. **Connect → Drivers** → copy the `mongodb+srv://…` URI, add the database name (`/skillbridge`), and paste it into `MONGO_URI`.
5. Run `npm run seed` (add `-- --demo` for sample users). Indexes are created automatically by Mongoose.

---

## Authentication flow

1. **Register / login** → the server validates input, hashes the password (bcrypt, 12 rounds), and returns a JWT containing **only the user id**.
2. The client stores the token in `localStorage` and sends `Authorization: Bearer <token>` on every request (Axios interceptor).
3. `protect` middleware verifies the token, **reloads the user from MongoDB** (role and status come from the DB, never from the client or token), rejects suspended accounts, and rejects tokens issued before the last password change.
4. `adminOnly` middleware guards every `/api/admin/*` route on the server. The React `AdminRoute` is only a UX convenience.
5. Socket.IO connections authenticate with the same JWT during the handshake.
6. **Forgot password** → a random token is emailed (only its SHA-256 hash is stored) and expires in 30 minutes. In development without SMTP, the reset link is shown on screen and logged.
7. A 401 response (or a suspension) triggers a global logout on the client.

---

## Matching algorithm

A transparent, **rule-based** score out of 100 (not machine learning). It is symmetric: both members of a pair see the same score.

| Factor | Points | Rule |
|---|---|---|
| Two-way exchange | 35 | Each can teach the other a wanted skill (one-way pairs earn part of it) |
| Coverage | 15 | Share of each member's wanted skills the other can teach |
| Proficiency | 15 | Teacher above learner level = full, same level = partial, below = little |
| Availability | 15 | Overlapping time slots |
| Learning mode & methods | 10 | Online / offline / both compatibility plus shared learning preferences |
| Interests | 10 | Shared interests and preferred categories |

Each match stores its `breakdown`, plain-language `reasons` and warnings. The engine lives in `services/matchingService.js` (swap the scorer via `getScorer()`).

### Two-sided match lifecycle

```
pending ─(first member accepts)→ awaiting_confirmation ─(second member accepts)→ confirmed ─(first session starts)→ active ─(both complete the exchange)→ completed
   └── either declines → rejected · withdraw or agreed cancellation → cancelled · no answer before expiry → expired
```

- Each member's answer is stored separately (`user1Response`, `user2Response`). **One acceptance never confirms a match.** The confirm step is a single atomic database update that only confirms when the other response is already `accepted`, so simultaneous accepts confirm exactly once.
- Clients never send a status. Members can only call accept / reject / withdraw / cancel-request; the server derives the status.
- A pair has at most one open match (unique `openPairKey`). Rejected and completed pairs are not recommended again; cancelled and expired pairs are not for 30 days.
- Sending an exchange request counts as accepting; accepting a request confirms. Confirmation opens the exchange and chat.
- Cancelling a confirmed or active match needs both members: one requests, the other agrees.
- Unanswered matches expire after `matchExpiryDays` (default 14; a job checks every 10 minutes). New suggestions need at least `matchMinScore` (default 45). Admins set both in Settings.
- Every change appends to `statusHistory` (previous and new status, who, role user / admin / system, reason, timestamp).

### Sessions

`proposed → scheduled` (the other participant accepts) → **started** (either participant, from 15 minutes before the start until 2 hours after the end) → **completed** once *both* participants confirm. Completion is impossible before the start. Points are awarded once, at the second confirmation. Participants can add shared notes, and each can rate a completed session once.

### Auto-scheduled first session

As soon as two members are matched (both confirm the match, or an exchange request is accepted), their first study session is **booked automatically as Confirmed**. Admins can switch this off in Settings.

- **When:** the earliest 30-minute slot at least 24 hours ahead (searching 14 days) that falls inside **both** members' weekly availability for the full 60 minutes and doesn't clash with their other sessions. Windows are evaluated in each member's own timezone: mornings 9–12, afternoons 13–17, evenings 18–21.
- **Timezones** are detected from the browser and saved on login (`PATCH /api/users/me/timezone`). A member without one is assumed to share the partner's timezone, then `DEFAULT_TIMEZONE`. Members without availability are treated as flexible.
- **Who teaches:** the exchange sender teaches the exchange's teaching skill. The session is titled "*skill*: first session" and flagged `autoScheduled` (shown as **Auto-booked**).
- Both members are notified with the time in their own timezone, and either can reschedule or cancel. If there is no shared slot, both are asked to schedule manually. Booking is idempotent (one per exchange) and never blocks matching.
- The meeting room opens when the session is started (see below).

### Matching algorithms

Admins choose the algorithm in **Settings → Matching algorithm**. New matches are scored with it, and each match stores the algorithm that scored it, so its breakdown stays correct.

| Algorithm | Weights (mutual / coverage / proficiency / learning style / availability / interests) | Behaviour |
|---|---|---|
| `rule-based-v2`: Balanced (default) | 35 / 15 / 15 / 10 / 15 / 10 | Original scoring |
| `skill-first` | 40 / 25 / 20 / 5 / 5 / 5 | Prioritises exact skill fit and teacher level |
| `schedule-first` | 30 / 10 / 10 / 15 / 30 / 5 | Prioritises shared availability. Pairs whose known schedules never overlap are not matched. Pairs well with auto-scheduling |
| `related-skills` | 35 / 15 / 15 / 10 / 15 / 10 | Also matches same-category skills (e.g. wants React, partner teaches JavaScript) at half credit |

### Live study meetings

Each study session gets one private WebRTC video room (Socket.IO signaling) once it becomes **Active**:

| Session status | Meeting |
|---|---|
| `proposed` (Pending) | Not available |
| `scheduled`, not started (Confirmed) | Scheduled, waiting for activation (no room yet) |
| `scheduled` + started (Active) | Room created (192-bit random `roomId`, URL `/meeting/:roomId`), both participants notified, **Join Study Meeting** button on session cards |
| `completed` | Room closed (`completed`), sockets ejected |
| `cancelled` / `rejected` | Room closed (`cancelled`) or never created |

- **One room per session**: unique index on `Meeting.session`, creation is idempotent, so a page refresh or concurrent start never duplicates a room. Sessions started before this feature get their room on first access.
- **Meeting status**: `scheduled` (nobody in) → `waiting` (one participant) → `live` (both) → `completed` / `cancelled`.
- **Access** is checked on the server for every REST call and every socket `meeting:join`: valid JWT, one of the two participants, session active, meeting open. Non-participants (including admins) get 404.
- **In the room**: video and audio, mute and camera toggles, screen sharing, full screen, connection indicator, session timer, live chat, file sharing (PDF, images, Office, text; stored in `backend/private_uploads` and served only to participants), shared notes, session goals checklist, and a collaborative whiteboard.
- **Privacy**: chat and whiteboard live only in server memory for the meeting. Notes, goals and files are saved but never returned by admin endpoints. Meetings are not recorded.
- **Reliability**: perfect-negotiation WebRTC, automatic socket rejoin, ICE restart on failure, a second tab replaces the first, and peer connections and rooms are cleaned up on leave, disconnect and close. Clients report connection and permission problems to `Meeting.issues` for admins.
- Admins (`/admin/meetings`) see status, participants, attendance (who joined, when), technical issues, and can cancel a meeting with a reason (both participants are ejected and notified).

> **Production:** WebRTC needs HTTPS (or `localhost`) for camera access, and a TURN server for users behind restrictive networks. Run coturn with `use-auth-secret` + `static-auth-secret=<TURN_SECRET>`, or use a managed TURN provider.

### Admin match management (`/admin/matches`)

- **Overview:** stats per status, a filterable table (status, compatibility range, dates, member search by name, email or match ID, offered and wanted skill) and a details view with profiles, score breakdown, responses, dates, reasons and the full audit log.
- **Actions:** approve, reject, cancel, reactivate, mark completed and notify members. The allowed moves are set by `ADMIN_MATCH_TRANSITIONS`, and completed matches are final.
- **Every action requires a reason (5–500 characters)** and is recorded with the admin's ID.
- **Admins never rewrite member responses.** To confirm a match without both acceptances, the admin must send `override: true`. This is stored as `adminOverride` and flagged in the history. Reactivating resets both responses to "no response" and keeps the old ones in the history entry.
- Cancelling, rejecting or completing a match also updates the linked exchange. Members are notified in real time.

### Data migration

`npm run migrate:matches` (in `backend/`) is idempotent; add `--dry-run` to report only. It does four things:
- removes the old per-viewer recommendation cache;
- backfills `learningMode` and `preferredCategories`;
- gives completed sessions their start and both completion confirmations;
- creates one match per member pair from its exchange history, then generates fresh recommendations.

`npm run seed:large` runs it automatically.

---

## API reference

Base URL: `/api`. 🔒 = requires JWT, 🛡️ = admin only. Responses are JSON `{ success, ... }`; errors are `{ success: false, message, errors? }` with the correct HTTP status (400/401/403/404/409/422/429/500). List endpoints accept `page` and `limit` and return `{ items, pagination: { page, limit, total, pages } }`.

### Auth
| Method | Endpoint | Description |
|---|---|---|
| POST | `/auth/register` | multipart: `name, email, password, confirmPassword, profileImage?` |
| POST | `/auth/login` | `email, password` |
| GET 🔒 | `/auth/me` | Current user and profile completion |
| POST 🔒 | `/auth/logout` | Updates last seen (client discards token) |
| POST | `/auth/forgot-password` | `email` |
| POST | `/auth/reset-password/:token` | `password, confirmPassword` |
| PUT 🔒 | `/auth/change-password` | `currentPassword, newPassword` |

### Users & skills
| Method | Endpoint | Description |
|---|---|---|
| GET | `/users?q=&skill=&level=&availability=` | Search people (public, optional auth) |
| GET | `/users/:id` | Public profile, skills, badges, reviews, stats, relationship with viewer |
| PUT 🔒 | `/users/me` | Update own profile (whitelisted fields) |
| PUT / DELETE 🔒 | `/users/me/avatar` | Upload (multipart `profileImage`) / remove avatar |
| GET 🔒 | `/users/me/skills` | `{ teach, learn }` |
| POST 🔒 | `/users/me/skills` | `{ skillId \| name+categoryId, type, proficiencyLevel }` |
| PUT / DELETE 🔒 | `/users/me/skills/:id` | Update level / remove |
| GET 🔒 | `/users/me/dashboard` | Stats, matches, exchanges, sessions, notifications, activity |
| GET 🔒 | `/users/me/progress` | Points history, per-skill learning time, 30-day activity |
| GET | `/skills?q=&category=&level=&sort=` | Skill discovery with teach/learn counts |
| GET | `/skills/categories` | Categories with skill counts |
| GET | `/skills/suggest?q=` | Autocomplete |
| GET | `/skills/:id`, `/skills/:id/users?type=teach\|learn` | Skill detail / people |

### Matching, exchanges, chat
| Method | Endpoint | Description |
|---|---|---|
| GET 🔒 | `/matches?tab=discover\|pending\|awaiting\|confirmed\|active\|completed\|closed&experienceLevel=&availability=&learningMode=&minScore=&page=` | My matches by tab, with per-tab `counts` (Discover generates new suggestions) |
| POST 🔒 | `/matches/generate` | Find more matches now |
| GET 🔒 | `/matches/:id` | Match, history, sessions (notes, feedback), conversation id |
| POST 🔒 | `/matches/:id/accept`, `/matches/:id/reject`, `/matches/:id/withdraw` | Member responses (`reason?`) |
| POST 🔒 | `/matches/:id/cancel-request` `{ reason }`, `/matches/:id/cancel-request/respond` `{ approve }` | Two-sided cancellation |
| GET 🔒 | `/exchanges?box=received\|sent\|active\|completed\|history` | List and counts |
| POST 🔒 | `/exchanges` | `receiverId, teachingSkillId, learningSkillId, message?` |
| GET 🔒 | `/exchanges/:id` | Detail, sessions, conversation id |
| PATCH 🔒 | `/exchanges/:id/accept\|reject\|cancel\|complete` | State transitions |
| GET 🔒 | `/conversations` | Conversation list with unread counts |
| GET 🔒 | `/conversations/:id/messages?before=&limit=` | History (cursor pagination) |
| POST 🔒 | `/conversations/:id/messages` | `content, messageType?, resourceTitle?` |
| PATCH 🔒 | `/conversations/:id/read` | Mark as read |

### Sessions, gamification, reviews, notifications, reports
| Method | Endpoint | Description |
|---|---|---|
| GET 🔒 | `/sessions?scope=upcoming\|pending\|past\|all` | List and counts |
| POST 🔒 | `/sessions` | `exchangeId, skillId, title, scheduledDate, duration, description?, meetingLink?` |
| PATCH 🔒 | `/sessions/:id/accept\|reject\|cancel` | Transitions |
| PATCH 🔒 | `/sessions/:id/start` | Start (from 15 min before) |
| PATCH 🔒 | `/sessions/:id/complete` | Confirm completion; completes when both have confirmed (`completed: true`) |
| POST 🔒 | `/sessions/:id/notes` `{ content }`, `/sessions/:id/feedback` `{ rating, comment? }` | Shared notes / one rating per participant |
| PATCH 🔒 | `/sessions/:id/reschedule` | `scheduledDate, duration?` |
| GET 🔒 | `/leaderboard?type=contributors\|learners\|mentors\|monthly` | Rankings |
| GET 🔒 | `/badges` | All badges with earned state and progress |
| POST 🔒 | `/reviews` | `exchangeId, rating, feedback?` |
| GET 🔒 | `/reviews/user/:id`, `/reviews/pending`, `/reviews/mine` | Reviews |
| GET 🔒 | `/notifications?unread=true`, `/notifications/unread-count` | List / count |
| PATCH 🔒 | `/notifications/:id/read`, `/notifications/read-all` | Mark read |
| DELETE 🔒 | `/notifications/:id` | Delete |
| POST 🔒 | `/reports` | `reportedUserId, reason, description?` |
| GET | `/public/stats`, `/public/featured`, `/public/testimonials` | Landing page data |
| GET | `/public/theme` | Global theme colours set by admins |

### Study meetings
| Method | Endpoint | Description |
|---|---|---|
| GET 🔒 | `/meetings/session/:sessionId` | `{ availability: not_available\|awaiting_activation\|available\|completed\|cancelled, meeting }`; creates the room if the session is active |
| GET 🔒 | `/meetings/:roomId` | Room details, other participant profile, shared notes, goals, files, ICE servers (participants only; 410 when closed) |
| POST 🔒 | `/meetings/:roomId/files` | Multipart `file` (PDF, image, text, Office; max `MEETING_MAX_FILE_MB`) |
| GET 🔒 | `/meetings/:roomId/files/:fileId` | Download (participants only) |

### Admin 🛡️
| Method | Endpoint | Description |
|---|---|---|
| GET | `/admin/overview`, `/admin/analytics?months=` | KPIs and monthly series |
| GET | `/admin/users?q=&status=&role=&sort=`, `/admin/users/:id` | Users |
| PATCH | `/admin/users/:id/status` | `status: active\|suspended, reason?` |
| POST / PUT / DELETE | `/admin/categories[/:id]` | Category CRUD (skills move to "Other" on delete) |
| GET / POST / PUT / DELETE | `/admin/skills[/:id]` | Skill CRUD (DELETE removes it from all profiles) |
| GET | `/admin/exchanges?status=&q=&page=` | Exchanges with per-status `counts`; `q` searches member name/email or skill |
| GET | `/admin/exchanges/:id` | Exchange, full status `history`, `allowedTransitions`, session count |
| PATCH | `/admin/exchanges/:id/status` | `{ status, reason }` admin override (see below) |
| GET | `/admin/matches?status=&minScore=&maxScore=&from=&to=&q=&offered=&wanted=&sort=newest\|oldest\|score` | Matches with per-status `stats` |
| GET | `/admin/matches/:id` | Profiles (with email), skills, breakdown, history, sessions, `allowedTransitions` |
| PATCH | `/admin/matches/:id/status` | `{ status, reason, override? }` (see Admin match management) |
| POST | `/admin/matches/:id/notify` | `{ target: user1\|user2\|both, title, message }` |
| GET | `/admin/sessions?status=` | Monitoring |
| GET | `/admin/meetings?status=open\|scheduled\|waiting\|live\|completed\|cancelled&issues=1&q=&page=` | Meetings (metadata only) with per-status `counts`, `bothJoined`, `issueCount`, `turnConfigured` |
| GET | `/admin/meetings/:id` | Attendance, timestamps and technical issues (no chat, notes or files) |
| PATCH | `/admin/meetings/:id/cancel` | `{ reason }`: closes the room, ejects and notifies both participants |
| GET / PATCH | `/admin/reports[/:id]` | `status, adminNote, action: none\|warning\|suspend` |
| GET / DELETE | `/admin/reviews[/:id]` | Moderate reviews |
| GET / PUT | `/admin/settings` | `allowRegistrations, announcement, reminderLeadMinutes, maxPendingRequests, matchExpiryDays, matchMinScore, theme{primary, secondary, accent, background, card, darkBackground, darkCard}` (hex) |

### Socket.IO events
| Direction | Event | Payload |
|---|---|---|
| client → server | `conversation:join` / `conversation:leave` | `conversationId` (membership verified) |
| client → server | `typing` | `{ conversationId, isTyping }` |
| client → server | `messages:read` | `{ conversationId }` |
| server → client | `message:new`, `messages:read`, `typing` | Chat updates |
| server → client | `notification:new` | Notification document |
| server → client | `presence:list`, `presence:update` | Online users |
| server → client | `match:updated`, `exchange:updated`, `session:updated` | Triggers UI refresh |
| server → client | `account:suspended` | Forces logout |
| client → server | `meeting:join` (ack) / `meeting:leave` | `{ roomId }`: verified against DB; ack returns peers, chat, whiteboard strokes, media state |
| both ways | `meeting:signal` | WebRTC SDP / ICE relayed to the other participant only |
| both ways | `meeting:media-state`, `meeting:chat`, `meeting:typing`, `meeting:notes`, `meeting:goal`/`meeting:goals`, `meeting:wb` | In-room collaboration |
| client → server | `meeting:issue` | `{ type, detail }` technical diagnostics for admins |
| server → client | `meeting:peer-joined`, `meeting:peer-left`, `meeting:file`, `meeting:closed`, `meeting:replaced`, `meeting:updated` | Presence, files, closure, live status for session cards |

---

## Database models

`User`, `Category`, `Skill`, `UserSkill` (user ↔ skill, `teach`/`learn`, proficiency), `Match` (two-sided pair record: score, breakdown, reasons, matched skills, per-member responses, status, admin override, cancellation request, embedded status history), `ExchangeRequest`, `Session`, `Conversation` (unique pair key), `Message` (`readBy`), `ExchangeStatusHistory` (append-only audit trail: previous/new status, who, role, reason, cleared completion data), `Review` (unique per reviewer and exchange), `Notification`, `Badge` (criteria metric and threshold), `UserBadge` (unique), `Report`, `PointTransaction` (unique `user + refKey` makes rewards idempotent), `Setting` (singleton), `Meeting` (one per session: unique `roomId`, `meetingUrl`, `participants`, `status`, `scheduledFor`, `liveAt`, `endedAt`, per-participant attendance, technical `issues`, and participant-only `sharedNotes`, `goals`, `files`). `Session.meeting` references the session's meeting.

All models use ObjectId references, schema validation, timestamps, and indexes on hot query paths.

---

## Theme & animations

- **Colours:** every Tailwind colour reads a CSS variable (`--c-*` for fills, `--t-*` for text). `src/theme/color.js` builds full tonal scales from the theme colours, for light and dark mode separately. In dark mode, text uses lighter shades so it stays readable.
- **Who sets what:** admins set the global colours in **Admin → Settings → Platform theme**. It previews live and runs WCAG contrast checks; saving is blocked if a check fails. Members choose Light, Dark or System, and an accent colour from presets that all pass 4.5:1, in **Settings → Appearance** or with the sun/moon button.
- **No flash on load:** a small inline script in `index.html` applies the cached theme before first paint. Defaults are generated into `src/theme/theme-default.css` (`npm run theme:css`).
- **Charts:** colours come from `useChartTheme()`. Dark mode uses its own categorical palette, validated against the dark card surface.
- **Animations (Framer Motion):** page transitions, staggered cards, count-up stats, compatibility bars that fill from 0, animated modals, dropdowns, tabs and status badges, a notification bell, and a celebration when a match is confirmed. `MotionConfig reducedMotion="user"` and a CSS media query switch animation off when the OS asks for reduced motion.

---

## Admin exchange status management

Admins can override the member workflow from **Admin → Exchanges → ⋮ → Change Status**. A reason (5–500 chars) and a confirmation step are required.

| From | Allowed admin transitions |
|---|---|
| Pending | Accepted, Rejected, Cancelled |
| Accepted (shown to members as "Active") | Completed, Cancelled, Rejected |
| Completed | Pending (reopen) |
| Rejected / Cancelled | Pending (restore) |

- The status update and its `ExchangeStatusHistory` record are written in one MongoDB transaction (Atlas and the bundled in-memory replica set support transactions; on a standalone local `mongod` a compensating rollback is used instead). The update is conditional on the previous status, so two concurrent changes can't both win (409).
- Unchanged statuses, invalid transitions (400), bad ids (422) and missing exchanges (404) never create history entries. History documents can't be updated or deleted through the model.
- **Completed** sets `completedAt` and awards completion points through the same idempotent ledger as the member flow, so an exchange never pays out twice, even if it is reopened and completed again. **Reopen** clears `completedAt` and confirmations, and keeps the old values in the history entry.
- **Accepted** opens chat for the pair. **Cancelled/Rejected** from Accepted cancels upcoming sessions. Restoring to Pending/Accepted is refused if the pair already has another open exchange.
- Both members get a persisted notification (with the reason) plus a real-time Socket.IO push, and their dashboards refresh live. Member accept/decline/cancel/complete actions are also recorded in the timeline.

## Security

- bcrypt password hashing; password, reset-token and hash fields are never serialized
- JWT with DB re-validation on every request and socket handshake; tokens invalidated after password change
- Server-side role checks; public registration always creates `role: user`
- express-validator on every write endpoint; field whitelisting (no mass assignment)
- Rate limits: global API, auth (30 per 15 min), password reset (5 per hour), write actions
- Helmet, strict CORS allow-list, 100 kb JSON body limit
- Uploads: MIME allow-list, 2 MB cap, magic-byte verification
- Chat access requires an accepted or completed exchange; conversation ids can't be probed (404 for non-members)
- Users can only modify their own profile and skills (queries scoped to `req.user._id`)

---

## Deployment

**Backend** (Render, Railway, Fly.io or a VPS):
1. Create a web service from `backend/`, with build command `npm install` and start command `npm start`.
2. Set the env vars (`NODE_ENV=production`, `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL=https://your-frontend.app`, `SERVER_URL`, plus Cloudinary and SMTP). Use Cloudinary in production, because most hosts have ephemeral disks.
3. Run `npm run seed` once (from a shell or locally against the production URI).
4. WebSockets must be supported by the host (all of the above are).

**Frontend** (Vercel or Netlify):
1. Root `frontend/`, build `npm run build`, output `dist/`.
2. Set `VITE_API_URL=https://your-api.example.com`.
3. Add an SPA fallback so deep links work: Netlify `_redirects` → `/* /index.html 200`; Vercel rewrites all routes to `/index.html`.

If you run more than one backend instance, add the Socket.IO Redis adapter so real-time events reach every instance.

---

## Testing performed

- API smoke suite (32 checks): auth and validation, duplicate email, role-escalation attempt, matching, exchange lifecycle, duplicate-request prevention, chat gating and access control, session overlap detection, completion rules, points, badges, reviews (duplicate blocked), leaderboard, admin authorization (403 for users), analytics, public endpoints, password reset invalidating old tokens, suspended-login block
- Admin status management suite (33 checks): all transitions above, invalid/unchanged transitions, 401/403 for non-admins, validation, persistence, history order and content, no duplicate points on re-completion, real-time and stored notifications for both members, search, filters and counts, concurrent-change guard
- Real-time suite (9 checks): socket auth, presence, room membership, typing, live messages, live notifications, read receipts
- Headless-browser pass over all 30 routes (desktop and mobile widths) with no console errors, exceptions or failed API calls
- Upload validation (real image accepted; spoofed and disallowed types rejected)
- Match lifecycle suite (80 checks):
  - **Matching and responses:** symmetric scoring and ranking, no duplicate pairs, one acceptance → awaiting confirmation only, second acceptance → confirmed, simultaneous accepts confirm exactly once with one exchange, withdraw, reject (reason stored literally, pair not suggested again), exchange-request sync, two-sided cancellation.
  - **Access:** outsiders get 404, members can't set a status, non-admins get 403.
  - **Sessions:** start window, no completion before start, two-sided completion awarding points once, notes, feedback once.
  - **Admin:** filters and search; confirm without both acceptances needs an explicit override and leaves responses untouched; audit fields; invalid transitions blocked; reactivation keeps old responses in history; completed matches are final; reason validation; notify members.
  - **Theme:** hex validation, admin-only global theme, public theme endpoint, member theme preference.
- Expiry job (7 checks): the unique open-pair index, expiry with system history, responses preserved, pair freed, notifications, idempotent
- Seed and migration on a temporary database (10 invariants): idempotent re-run, every open exchange linked, no confirmed match without both acceptances, one open match per pair, chronological history
- Browser pass in light and dark mode at desktop and mobile widths, including My Matches, the match workspace, Match Management and Settings → Appearance / Platform theme
