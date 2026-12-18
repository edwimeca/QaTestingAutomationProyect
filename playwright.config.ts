import 'dotenv/config';
import { defineConfig, devices } from '@playwright/test';

const port = process.env.PORT ?? '3000';
const baseURL = `http://127.0.0.1:${port}`;

const apiUser = process.env.API_BASIC_AUTH_USER;
const apiPassword = process.env.API_BASIC_AUTH_PASSWORD;

if (!apiUser || !apiPassword) {
  throw new Error(
    'Missing API_BASIC_AUTH_USER / API_BASIC_AUTH_PASSWORD. Copy .env.example to .env before running Playwright.',
  );
}

// Browser fetches hit the Basic Auth-protected API from the same origin.
const basicAuthHeader = `Basic ${Buffer.from(`${apiUser}:${apiPassword}`).toString('base64')}`;

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: './tests',
  /* Run tests in files in parallel */
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,
  /* Opt out of parallel tests on CI. */
  workers: process.env.CI ? 1 : undefined,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: process.env.CI
    ? [['list'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'on-failure' }]],
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('/')`. */
    baseURL,

    /* Browser context requests include Basic Auth for the protected API. */
    extraHTTPHeaders: {
      Authorization: basicAuthHeader,
    },
    httpCredentials: {
      username: apiUser,
      password: apiPassword,
    },

    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  /* Configure projects for major browsers */
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },

    /* Test against mobile viewports. */
    // {
    //   name: 'Mobile Chrome',
    //   use: { ...devices['Pixel 5'] },
    // },
    // {
    //   name: 'Mobile Safari',
    //   use: { ...devices['iPhone 12'] },
    // },

    /* Test against branded browsers. */
    // {
    //   name: 'Microsoft Edge',
    //   use: { ...devices['Desktop Edge'], channel: 'msedge' },
    // },
    // {
    //   name: 'Google Chrome',
    //   use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    // },
  ],

  /*
   * Run the local app server before starting the tests, resetting the SQLite
   * fixtures first so stateful checks are repeatable on every run.
   * Stop any manually started `npm start` server before running this suite.
   */
  webServer: {
    command: 'npm run start:test',
    url: `${baseURL}/`,
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: 'pipe',
  },
});
