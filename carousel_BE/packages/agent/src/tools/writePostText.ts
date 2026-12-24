import { STORYLINE_LIMITS, WritePostTextArgsSchema, type WritePostTextArgs } from '@vb/schema';
import { POST_TEXT_FILE } from '../export/postText.ts';
import { textOutput, type AgentTool } from './types.ts';

export const writePostTextTool: AgentTool<WritePostTextArgs> = {
  name: 'write_post_text',
  description: 'Replace the text of the post that goes with the carousel (it stands in the feed above the slides, not on them). Send the whole text.',
  schema: WritePostTextArgsSchema,
  label: () => 'Writing the post text',
  async run({ text }, s) {
    const next = text.trim();
    if (!next || next.length > STORYLINE_LIMITS.postChars) return textOutput(`Not saved: the text has ${next.length} characters; it needs 1 to ${STORYLINE_LIMITS.postChars}.`);
    await s.rt.store.writeProjectFile(s.projectId, POST_TEXT_FILE, `${next}\n`);
    return textOutput('Saved. Tell the user the new text is with the carousel when they export it.');
  },
};
