import { STORYLINE_LIMITS, WritePostTextArgsSchema, type WritePostTextArgs } from '@vb/schema';
import { changeEvent } from '../chat/conversations.ts';
import { commitDraft } from '../edit/commit.ts';
import { POST_LABEL, savePostText } from '../export/postText.ts';
import { textOutput, type AgentTool } from './types.ts';

export const writePostTextTool: AgentTool<WritePostTextArgs> = {
  name: 'write_post_text',
  description: 'Replace the text of the post that goes with the carousel (it stands in the feed above the slides, not on them). Send the whole text.',
  schema: WritePostTextArgsSchema,
  label: () => 'Writing the post text',
  async run({ text }, s) {
    const next = text.trim();
    if (!next || next.length > STORYLINE_LIMITS.postChars) return textOutput(`Not saved: the text has ${next.length} characters; it needs 1 to ${STORYLINE_LIMITS.postChars}.`);
    // What this message changed so far is saved first, so that each has a version of its own.
    const before = s.draft.base;
    const pending = await commitDraft(s.rt, s.draft, { label: 'Chat edit' });
    if (pending) s.sink.emit(changeEvent(pending, 'Chat edit', before));
    const saved = await savePostText(s.rt, s.projectId, next, 'agent');
    if (!saved) return textOutput('It is the same text as before; nothing was changed.');
    s.draft.rebase(await s.rt.store.loadDesign(s.projectId));
    s.sink.emit(changeEvent({ version: saved.head, applied: [], skipped: [], entryId: null }, POST_LABEL));
    return textOutput('Saved. Tell the user the new text is with the carousel when they export it.');
  },
};
