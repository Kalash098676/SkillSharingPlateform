// SkillBridge end-to-end tests. Run against a LOCAL stack only (never production):
//   backend:  cd backend  && PORT=5055 CLIENT_URL=http://localhost:5174 ADMIN_PASSWORD=ChangeMe@123 npm run dev:memory
//   frontend: cd frontend && VITE_API_URL=http://localhost:5055 npx vite --port 5174
//   tests:    cd tests/e2e && npm install && npx playwright install chromium && npm test
// Override the URLs with API_URL / WEB_URL. Restart the backend (fresh in-memory DB) before a full run.
import { defineConfig, devices } from '@playwright/test';

export const API_URL = process.env.API_URL || 'http://localhost:5055';
export const WEB_URL = process.env.WEB_URL || 'http://localhost:5174';

export default defineConfig({
  testDir: '.',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: WEB_URL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'api', testMatch: /api\/.*\.spec\.js/ },
    // Installed (signed) Chrome by default: some Windows setups block Playwright's downloaded browser
    // binaries ("spawn UNKNOWN"). Set PW_CHANNEL=chromium to use the bundled one, or msedge.
    { name: 'ui', testMatch: /ui\/.*\.spec\.js/, use: { ...devices['Desktop Chrome'], ...(process.env.PW_CHANNEL === 'chromium' ? {} : { channel: process.env.PW_CHANNEL || 'chrome' }) } },
  ],
});
