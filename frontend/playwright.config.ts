import { defineConfig, devices } from '@playwright/test'

// Each run has its own ports and database, so the two sizes can run side by side.
const web = Number(process.env.E2E_WEB_PORT ?? 5183)
const api = web - 5183 + 8010

export default defineConfig({
  testDir: './e2e',
  // Tests in a run share one database, so they run one at a time.
  workers: 1,
  reporter: 'list',
  use: { baseURL: `http://localhost:${web}`, channel: 'chrome', trace: 'retain-on-failure', actionTimeout: 10_000 },
  projects: [
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: 'laptop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: [
    {
      command: 'uv run python -m tests.e2e_server',
      cwd: '../backend',
      url: `http://127.0.0.1:${api}/api/health`,
      env: { E2E_API_PORT: String(api) },
    },
    {
      command: `npm run dev -- --port ${web} --strictPort`,
      url: `http://localhost:${web}`,
      env: {
        API_URL: `http://127.0.0.1:${api}`,
        VITE_CACHE_DIR: `node_modules/.vite-e2e-${web}`,
      },
    },
  ],
})
