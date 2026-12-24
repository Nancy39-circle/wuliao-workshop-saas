import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.PLAYWRIGHT_BASE_PORT || 3000);
const baseURL = process.env.PLAYWRIGHT_BASE_URL || `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './tests',
  timeout: 300000,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  snapshotPathTemplate: process.env.PLAYWRIGHT_MACOS_CI === 'true'
    ? '{testDir}/visual/__screenshots__/github-macos-26-arm64/{arg}{ext}'
    : '{testDir}/visual/__screenshots__/{arg}{ext}',
  expect: {
    toHaveScreenshot: {
      animations: 'disabled',
      caret: 'hide',
      scale: 'device',
      maxDiffPixelRatio: 0,
    },
  },
  use: {
    baseURL,
    viewport: { width: 1600, height: 1400 },
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    colorScheme: 'light',
    deviceScaleFactor: 1,
    hasTouch: false,
    ignoreHTTPSErrors: true,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    launchOptions: {
      args: ['--font-render-hinting=none'],
    },
  },
  webServer: process.env.PLAYWRIGHT_SKIP_WEBSERVER
    ? undefined
    : {
        command: 'export PATH="/opt/homebrew/opt/node@24/bin:$PATH" && export SKIP_EMAIL_VERIFICATION_IN_DEV=true && wasp start',
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 240000,
      },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1600, height: 1400 },
        deviceScaleFactor: 1,
      },
    },
  ],
});
