import { LoadSkillArgsSchema, type LoadSkillArgs } from '@vb/schema';
import { textOutput, type AgentTool } from './types.ts';

/** On-demand skills: the full text of a skill the system prompt only lists. */
export const loadSkillTool: AgentTool<LoadSkillArgs> = {
  name: 'load_skill',
  description: 'Read the full text of a design skill from the skills list before work it covers.',
  schema: LoadSkillArgsSchema,
  label: (args) => `Reading the ${args.name} skill`,
  run: async (args, s) => {
    const onDemand = s.rt.skills.list().filter((k) => !k.core);
    const hit = s.rt.skills.list().find((k) => k.name === args.name);
    if (!hit) return textOutput(`Unknown skill "${args.name}". Skills: ${onDemand.map((k) => k.name).join(', ') || 'none'}.`);
    return textOutput(hit.body);
  },
};
