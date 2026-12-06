const { defineConfig, devices } = require('@playwright/test');
module.exports = defineConfig({
  testDir: '.', testMatch: '**/*.spec.js', testIgnore: '**/node_modules/**',
  timeout: 40000, expect: { timeout: 7000 },
  workers: 1, retries: 0, fullyParallel: false,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:4173', timezoneId: 'America/Bogota', locale: 'es-CR',
    serviceWorkers: 'block', acceptDownloads: true, trace: 'retain-on-failure', screenshot: 'only-on-failure'
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'webkit-iphone', use: { ...devices['iPhone 13'] } }
  ],
  webServer: { command: 'node servidor.js', url: 'http://127.0.0.1:4173/index.html', reuseExistingServer: true, timeout: 20000 }
});