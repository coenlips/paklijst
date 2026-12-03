// Automatische tests van de paklijst. De app draait lokaal (zonder server), in een nagebootste iPhone.
// Lokaal draaien: cd tests && npm install && npm test
const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: '.',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { baseURL: 'http://localhost:8124', trace: 'off' },
  webServer: {
    command: 'python3 -m http.server 8124 --bind 127.0.0.1 --directory ..',
    url: 'http://localhost:8124/index.html',
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 14'], browserName: 'chromium' } },
  ],
});
