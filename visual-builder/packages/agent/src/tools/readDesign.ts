import { ReadDesignArgsSchema, type ReadDesignArgs } from '@vb/schema';
import { untrusted } from '../prompts/untrusted.ts';
import { outlineDesign } from './outline.ts';
import { textOutput, type AgentTool } from './types.ts';

export const readDesignTool: AgentTool<ReadDesignArgs> = {
  name: 'read_design',
  description: 'Read an outline of the working design: every page and each named or text part with its id, role, size, colour, text and locks.',
  schema: ReadDesignArgsSchema,
  label: () => 'Reading the design',
  run: async (_args, s) => textOutput(untrusted(outlineDesign(s.draft.design), 'design')),
};
