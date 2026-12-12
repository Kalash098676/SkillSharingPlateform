# SkillBridge end-to-end tests

Playwright tests for the API (`api/`) and the UI (`ui/`, two-browser real-time tests included).
They run against a **local** stack with an in-memory database. Never point them at production.

## Run

```bash
# 1. API on port 5055, fresh in-memory DB (plain node: `node --watch` can restart mid-run and wipe the DB)
cd backend
PORT=5055 CLIENT_URL=http://localhost:5174 MEETING_BASE_URL=http://localhost:5174 ADMIN_PASSWORD=ChangeMe@123 node server.js --memory-db

# 2. Frontend on port 5174 pointing at that API
cd frontend
VITE_API_URL=http://localhost:5055 npx vite --port 5174

# 3. Tests
cd tests/e2e
npm install
npm test            # everything (~20 min)
npm run test:api    # API only (~1 min)
npm run test:ui     # browser only
npm run report      # HTML report
```

Restart the backend (fresh DB) before a full run. Override URLs with `API_URL` / `WEB_URL`.

### Booking emails and the proposal reminder (`api/booking.spec.js`)

Emails are printed to the API's console when SMTP isn't configured, and the "still waiting" reminder fires
after 12 hours. To check both, start the API with a short delay, save its console to a file, and give
the tests the same values:

```bash
# backend
PROPOSAL_REMINDER_HOURS=0.005 ... node server.js --memory-db > api.log 2>&1
# tests
SERVER_LOG=/path/to/api.log PROPOSAL_REMINDER_HOURS=0.005 npx playwright test api/booking.spec.js
```

Without them, the email assertions and the reminder test are skipped. The reminder test takes about 2 minutes.

- UI tests use the installed Google Chrome (`PW_CHANNEL=chrome`). Some Windows setups block Playwright's
  downloaded browser (`spawn UNKNOWN`). Use `PW_CHANNEL=msedge`, or `PW_CHANNEL=chromium` for the bundled
  browser after `npx playwright install chromium`.
- The API rate limiter is per IP. The tests send a simulated `X-Forwarded-For` per test identity (the app
  trusts one proxy hop, as on Render), so the suite doesn't exhaust the limits. One test trips them on purpose.
- `screens/` holds screenshots of every page × role × viewport × theme from `ui/pages.spec.js`.
