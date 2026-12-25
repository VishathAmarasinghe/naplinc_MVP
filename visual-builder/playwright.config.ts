import { defineConfig, devices } from '@playwright/test';

// E2E_SLOT=1, 2, … gives a run its own ports, workspace and results, so parts of the suite can run at the same time.
const slot = Number(process.env.E2E_SLOT || 0);
const workspace = `.tmp-e2e-workspace${slot || ''}`;
// Own ports, so the e2e run never collides with a dev server on 8787/5173.
const ports = { server: String(8788 + slot * 10), web: String(5174 + slot * 10) };

export default defineConfig({
  testDir: 'apps/web/e2e',
  outputDir: `test-results${slot ? `/${slot}` : ''}`,
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${ports.web}`, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    // A fresh workspace each run: copies of the brand kit and model routing, plus icons and fonts (copied when this folder has them, so that a run needs no download).
    command: `rm -rf ${workspace} && mkdir -p ${workspace} && cp workspace/brand.json workspace/models.json workspace/cliches.json ${workspace}/ && (cp -R workspace/fonts workspace/icons ${workspace}/ || true) && VB_WORKSPACE=${workspace} npm run sync-assets && npm run dev:e2e`,
    // Through the web proxy: answers 502 until the API server (which starts Chromium first) is listening.
    url: `http://127.0.0.1:${ports.web}/api/projects`,
    // The model is scripted (no OpenAI calls): the queue answers chat.spec.ts, routes answer the generation graph (generate.spec.ts).
    env: { VB_WORKSPACE: workspace, VB_PORT: ports.server, VB_WEB_PORT: ports.web, VB_FAKE_MODEL: 'apps/web/e2e/fixtures/fake-edit.json', VB_FAKE_ROUTES: 'apps/web/e2e/fixtures/fake-team.ts' },
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
