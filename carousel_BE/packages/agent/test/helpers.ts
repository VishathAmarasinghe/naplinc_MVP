import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import brandJson from '../../../workspace/brand.json' with { type: 'json' };
import modelsJson from '../../../workspace/models.json' with { type: 'json' };
import clichesJson from '../../../workspace/cliches.json' with { type: 'json' };
import sampleJson from '../../schema/fixtures/sample-design.json' with { type: 'json' };
import { createMeasurer, type Measurer } from '@vb/measure/node';
import type { Design, Node, RunEvent } from '@vb/schema';
import { FakeChatModel, type FakeResponse, type FakeRoute } from '../src/models/fake.ts';
import type { ImageImpl } from '../src/models/image.ts';
import type { SearchImpl } from '../src/models/search.ts';
import { bagOfWordsEmbed } from '../src/models/fakeEmbed.ts';
import { createRuntime, type Runtime } from '../src/runtime.ts';

/** What one fake model call (100 input + 20 output tokens) costs at a tier's prices in models.json, so cost-cap tests follow price changes. */
export function fakeCallUsd(tier: 'strong' | 'cheap' | 'vision'): number {
  const t = modelsJson.tiers[tier];
  return (100 * t.inputPerMTok + 20 * t.outputPerMTok) / 1e6;
}

export const REAL_WORKSPACE = fileURLToPath(new URL('../../../workspace', import.meta.url));
export const PROMPTS_DIR = fileURLToPath(new URL('../../../prompts', import.meta.url));
export const SKILLS_DIR = fileURLToPath(new URL('../../../skills', import.meta.url));

let shared: Measurer | null = null;
/** One Chromium per test file; call closeSharedMeasurer in afterAll. */
export async function sharedMeasurer(): Promise<Measurer> {
  shared ??= await createMeasurer({ filesRoot: REAL_WORKSPACE, poolSize: 2 });
  return shared;
}
export async function closeSharedMeasurer(): Promise<void> {
  await shared?.close();
  shared = null;
}

export function sampleDesign(edit?: (d: Design) => void): Design {
  const d = structuredClone(sampleJson) as unknown as Design;
  edit?.(d);
  return d;
}

/** The sample design with nothing for the checks to flag as an error: the review gate fails on errors of any age. */
export function cleanDesign(edit?: (d: Design) => void): Design {
  return sampleDesign((d) => {
    delete (nodeById(d, 'n5') as { move?: unknown }).move;
    nodeById(d, 'n1').style!.gap = '24px';
    const closing = nodeById(d, 'n12') as unknown as { style: Record<string, string>; children: Node[] };
    closing.children = closing.children.filter((c) => c.id !== 'n14' && c.id !== 'n15');
    d.claims = d.claims.filter((c) => c.nodeId !== 'n17');
    closing.style.gap = '64px';
    edit?.(d);
  });
}

/** The node with this id on any page (mutable, for setting up fixtures). */
export function nodeById(d: Design, id: string): Node & { style?: Record<string, string>; locked?: string[] } {
  const stack: Node[] = d.pages.map((p) => p.root);
  while (stack.length) {
    const n = stack.pop()!;
    if (n.id === id) return n as Node & { style?: Record<string, string> };
    if ('children' in n && Array.isArray(n.children)) stack.push(...(n.children as Node[]));
  }
  throw new Error(`no node ${id}`);
}

export type TestEnv = { rt: Runtime; root: string; fake: FakeChatModel; projectId: string; events: RunEvent[]; cleanup: () => Promise<void> };

/** A temporary workspace with the brand kit and models.json, a project holding `design`, and a fake model. */
/** With live: true the real OpenAI model is used (OPENAI_API_KEY from carousel_BE/.env). */
/**
 * With ownFiles: true the env gets its own Chromium serving files from its own root (fonts and icons linked from the real
 * workspace), so the project's assets render; the shared measurer serves the real workspace only.
 */
export async function testEnv(opts: {
  design?: Design; responses?: FakeResponse[]; live?: boolean; ownFiles?: boolean; embed?: (t: string[]) => Promise<number[][]>;
  route?: FakeRoute; measurer?: Measurer; workspace?: string;
  /** Turns image generation on, with this in place of OpenAI. */
  image?: ImageImpl;
  /** Runs go on to the drafts after the storyline (RuntimeOptions.designStage), and web search with this in place of OpenAI. */
  designStage?: boolean; searchImpl?: SearchImpl;
} = {}): Promise<TestEnv> {
  const root = opts.workspace ?? await mkdtemp(join(tmpdir(), 'vb-agent-'));
  await writeFile(join(root, 'brand.json'), JSON.stringify(brandJson));
  await writeFile(join(root, 'models.json'), JSON.stringify(modelsJson));
  await writeFile(join(root, 'cliches.json'), JSON.stringify(clichesJson));
  let own: Measurer | null = null;
  if (opts.ownFiles) {
    for (const dir of ['fonts', 'icons']) await symlink(join(REAL_WORKSPACE, dir), join(root, dir));
    own = await createMeasurer({ filesRoot: root, poolSize: 2 });
  }
  const fake = new FakeChatModel(opts.responses ?? [], { route: opts.route });
  if (opts.live) process.loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));
  const rt = await createRuntime({
    workspace: root, measurer: opts.measurer ?? own ?? (await sharedMeasurer()), promptsDir: PROMPTS_DIR, skillsDir: SKILLS_DIR,
    ...(opts.live ? { apiKey: process.env.OPENAI_API_KEY } : { chatFactory: () => fake, embedImpl: opts.embed ?? bagOfWordsEmbed }),
    ...(opts.image ? { imageImpl: opts.image } : {}), ...(opts.designStage ? { designStage: true } : {}), ...(opts.searchImpl ? { searchImpl: opts.searchImpl } : {}),
  });
  const meta = await rt.store.createProject({ name: 'Test', design: opts.design ?? sampleDesign() });
  const cleanup = async () => { await own?.close(); await rm(root, { recursive: true, force: true }); };
  return { rt, root, fake, projectId: meta.id, events: [], cleanup };
}
