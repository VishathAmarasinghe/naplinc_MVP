import type { RunEvent } from '@vb/schema';
import type { Storage } from '@vb/store';
import type { EventSink } from '../tools/types.ts';

/** Forwards each event and appends it, in order, to runs/<runId>/events.jsonl for the Debug panel. */
export function recordingSink(store: Storage, projectId: string, runId: string, forward: (e: RunEvent) => void): EventSink & { flush(): Promise<void> } {
  let chain: Promise<void> = Promise.resolve();
  return {
    emit(e) {
      forward(e);
      chain = chain.then(() => store.appendProjectLine(projectId, `runs/${runId}/events.jsonl`, e)).catch((err) => console.error('[events]', err));
    },
    flush: () => chain,
  };
}
