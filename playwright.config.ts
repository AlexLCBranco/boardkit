import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests. They run against a local production build
 * (`vite preview`), never the live site: every request to the live site
 * counts against the Vercel budget (see CLAUDE.md, "Testing policy").
 *
 * Files are named `*.e2e.ts` so `vitest run` (which picks up `*.test.ts` and
 * `*.spec.ts`) leaves them alone.
 */
const PORT = 4173

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: true,
  forbidOnly: true,
  reporter: 'list',
  // Ten minutes for the whole run, so a hung test can never sit there.
  globalTimeout: 10 * 60 * 1000,
  use: {
    baseURL: `http://localhost:${PORT}/boardkit/`,
    headless: true,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/boardkit/`,
    reuseExistingServer: false,
    timeout: 3 * 60 * 1000,
  },
})
