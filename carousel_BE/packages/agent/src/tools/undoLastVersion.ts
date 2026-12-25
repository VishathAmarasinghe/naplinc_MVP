import { UndoLastVersionArgsSchema, type UndoLastVersionArgs } from '@vb/schema';
import { withProjectLock } from '@vb/store';
import { changeEvent } from '../chat/conversations.ts';
import { textOutput, type AgentTool } from './types.ts';

export const undoLastVersionTool: AgentTool<UndoLastVersionArgs> = {
  name: 'undo_last_version',
  description: 'Restore the previous saved version of the design. Only before making any edit in this message.',
  schema: UndoLastVersionArgsSchema,
  label: () => 'Restoring the previous version',
  async run(_args, s) {
    if (s.draft.changed) return textOutput('Refused: this message already changed the design; finish or ask the user to undo.');
    const restored = await withProjectLock(s.rt.store, s.projectId, () => s.rt.store.undo(s.projectId));
    if (!restored) return textOutput('Nothing to undo.');
    s.draft.rebase(restored.design);
    s.sink.emit(changeEvent({ version: restored.meta.head, applied: [], skipped: [], entryId: null }, `Back to version ${restored.meta.head}`));
    return textOutput(`Restored version ${restored.meta.head}.`);
  },
};
