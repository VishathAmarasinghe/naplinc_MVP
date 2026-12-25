import path from 'node:path';
import { tmpdir } from 'node:os';
import { defineConfig } from '@playwright/test';

/** Own servers on own ports, with copies of the real carousels in a throwaway folder and no paid model. */
const [api, web] = [5531, 3178];
const workspace = path.join(tmpdir(), 'carousel-e2e');
process.env.E2E_PROJECTS = path.join(workspace, 'made.json');

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // Each worker is a browser, and the server draws in another one: more than this and answers come too late.
  workers: 3,
  expect: { timeout: 15_000 },
  timeout: 240_000,
  reporter: 'line',
  use: { baseURL: `http://127.0.0.1:${web}`, viewport: { width: 1440, height: 900 },
    // Without gliding a slide is where it will stay as soon as it is open.
    contextOptions: { reducedMotion: 'reduce' } },
  // The brand is one for the whole server: the tests that change it run alone, after all others.
  projects: [
    { name: 'editor', testIgnore: /brand-kit/ },
    { name: 'brand-kit', testMatch: /brand-kit/, dependencies: ['editor'] },
  ],
  // With E2E_REUSE=1 servers that already run on these ports are used: for running the tests in parts.
  webServer: [
    {
      reuseExistingServer: !!process.env.E2E_REUSE,
      cwd: '../carousel_BE', url: `http://127.0.0.1:${api}/api/projects`, timeout: 90_000,
      command: `npx tsx scripts/test-workspace.ts "${workspace}" && npx tsx apps/server/src/index.ts`,
      env: { VB_WORKSPACE: workspace, VB_PORT: String(api), VB_FAKE_MODEL: 'apps/server/test/fixtures/fake-edit.json', VB_FAKE_ROUTES: 'apps/server/test/fixtures/fake-chat.ts' },
    },
    {
      reuseExistingServer: !!process.env.E2E_REUSE,
      url: `http://127.0.0.1:${web}`, timeout: 90_000,
      command: `npx next dev --webpack -H 127.0.0.1 -p ${web}`,
      env: { NEXT_DIST_DIR: '.next-test', CAROUSEL_BE_URL: `http://127.0.0.1:${api}` },
    },
  ],
});
