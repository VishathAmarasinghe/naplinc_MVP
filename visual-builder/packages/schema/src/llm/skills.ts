import { z } from 'zod';

/** Argument of the chat agent's load_skill tool (strict: no optional fields). */
export const LoadSkillArgsSchema = z.object({ name: z.string().describe('Skill name from the skills list, e.g. "carousel-design".') }).strict();
export type LoadSkillArgs = z.infer<typeof LoadSkillArgsSchema>;
