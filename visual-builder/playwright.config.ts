import { defineConfig, devices } from '@playwright/test';

const workspace = '.tmp-e2e-workspace';

export default defineConfig({
  testDir: 'apps/web/e2e',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:5173', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // A fresh workspace each run, holding copies of the brand kit and model routing.
    command: `rm -rf ${workspace} && mkdir -p ${workspace} && cp workspace/brand.json workspace/models.json ${workspace}/ && npm run dev`,
    url: 'http://127.0.0.1:5173',
    env: { VB_WORKSPACE: workspace },
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
