import { Draft } from '../src/edit/draft.ts';
import { RunBudget } from '../src/models/budget.ts';
import type { LoopState } from '../src/tools/types.ts';
import type { TestEnv } from './helpers.ts';

/** A LoopState over the project's saved design, collecting events into env.events. */
export async function loopState(env: TestEnv, over: Partial<LoopState> = {}): Promise<LoopState> {
  return {
    rt: env.rt, projectId: env.projectId, runId: 'r1', message: 'm', format: 'carousel',
    draft: new Draft(env.rt, env.projectId, await env.rt.store.loadDesign(env.projectId)),
    sink: { emit: (e) => env.events.push(e) }, budget: new RunBudget(1), screenshots: 0, skipped: [], polishing: false, ...over,
  };
}
