import { test as base, expect } from '@playwright/test';
import { freshIp, watchErrors, API_URL } from '../helpers.js';

/**
 * Every browser context looks like its own client to the API rate limiter, and collects console errors,
 * uncaught exceptions, failed requests and 5xx responses. Tests that expect a clean page assert `pageErrors`.
 */
/** A context whose API calls come from its own simulated client IP (only API requests: not fonts or Vite). */
export async function apiContext(browser, options = {}) {
  const context = await browser.newContext(options);
  const ip = freshIp();
  await context.route(`${API_URL}/api/**`, (route) => route.continue({ headers: { ...route.request().headers(), 'x-forwarded-for': ip } }));
  return context;
}

export const test = base.extend({
  context: async ({ browser }, use) => {
    const context = await apiContext(browser);
    await use(context);
    await context.close();
  },
  pageErrors: async ({ page }, use) => {
    await use(watchErrors(page));
  },
});

/** Errors that are expected in negative tests (the browser logs failed 4xx XHRs as console errors). */
export const unexpected = (errors) => errors.filter((e) => !/status of 4\d\d|Failed to load resource: the server responded with a status of 4/.test(e));

export async function newUser(browser, options) {
  const context = await apiContext(browser, options);
  const page = await context.newPage();
  const errors = watchErrors(page);
  return { context, page, errors };
}

export { expect };
