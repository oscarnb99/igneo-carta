// Pruebas de extremo a extremo, en modo demostración y con un Postgres local: npm test
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.js',
  timeout: 60_000,
  fullyParallel: false,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5174',
    viewport: { width: 390, height: 844 },
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
  },
  webServer: {
    command: 'node tests/servidor-demo.js . 5174',
    url: 'http://localhost:5174',
    reuseExistingServer: true,
  },
});
