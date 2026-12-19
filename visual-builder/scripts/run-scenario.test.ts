import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { fakeMeasurer } from '../packages/agent/test/fakeMeasurer.ts';
import { runScenarioCli } from './run-scenario.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FAKE = join(ROOT, 'apps/web/e2e/fixtures/fake-edit.json');

async function workspace(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'vb-scen-'));
  for (const f of ['brand.json', 'models.json', 'cliches.json']) await cp(join(ROOT, 'workspace', f), join(dir, f));
  await cp(join(ROOT, 'workspace/scenarios'), join(dir, 'scenarios'), { recursive: true });
  return dir;
}

test('run-scenario S1 with fake model prints 2/2 criteria passed', async () => {
  const dir = await workspace();
  const lines: string[] = [];
  try {
    const code = await runScenarioCli(['S1'], { workspace: dir, print: (l) => lines.push(l), fakeFile: FAKE, measurer: fakeMeasurer() });
    expect(lines.join('\n')).toContain('PASS conceptCount: 3 of 3 concepts have a design');
    expect(lines.at(-1)).toMatch(/^2\/2 criteria passed · \$\d+\.\d{4} · \d+\.\d s$/);
    expect(code).toBe(0);
  } finally { await rm(dir, { recursive: true, force: true }); }
}, 60_000);

test('run-scenario S23 restarts the runtime at approve_brief and the run continues', async () => {
  const dir = await workspace();
  const lines: string[] = [];
  try {
    const code = await runScenarioCli(['S23'], { workspace: dir, print: (l) => lines.push(l), fakeFile: FAKE, measurer: fakeMeasurer() });
    expect(lines.join('\n')).toContain('restarting at approve_brief');
    expect(lines.join('\n')).toContain('PASS resumedAfterRestart');
    expect(code).toBe(0);
  } finally { await rm(dir, { recursive: true, force: true }); }
}, 60_000);

test('run-scenario refuses to call the real model without --live', async () => {
  const lines: string[] = [];
  const code = await runScenarioCli(['S1'], { workspace: await workspace(), print: (l) => lines.push(l) });
  expect(code).toBe(2);
  expect(lines.join('\n')).toMatch(/--live/);
});

test('run-scenario S20: a restyle the model fails is a failed criterion, not a crash', async () => {
  const dir = await workspace();
  const lines: string[] = [];
  try {
    // The fake script has no restyle route, so the restyle call gets an unparseable answer.
    const code = await runScenarioCli(['S20'], { workspace: dir, print: (l) => lines.push(l), fakeFile: FAKE, measurer: fakeMeasurer() });
    expect(lines.join('\n')).toContain('FAIL inventoryUnchanged: no restyled version was saved');
    expect(lines.join('\n')).toMatch(/restyle failed: .*not valid JSON/);
    expect(code).toBe(1);
  } finally { await rm(dir, { recursive: true, force: true }); }
}, 60_000);
