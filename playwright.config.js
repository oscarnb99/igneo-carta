// Pruebas de extremo a extremo en modo demostración (sin base de datos): npm test
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'tests',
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
