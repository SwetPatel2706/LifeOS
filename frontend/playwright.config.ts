import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  // Both sizes share one database, so tests run one at a time.
  workers: 1,
  reporter: 'list',
  use: { baseURL: 'http://localhost:5183', channel: 'chrome', trace: 'retain-on-failure' },
  projects: [
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: 'laptop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: [
    {
      command: 'uv run python -m tests.e2e_server',
      cwd: '../backend',
      url: 'http://127.0.0.1:8010/api/health',
    },
    {
      command: 'npm run dev -- --port 5183 --strictPort',
      url: 'http://localhost:5183',
      env: { API_URL: 'http://127.0.0.1:8010' },
    },
  ],
})
