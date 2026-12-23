import { TeamLoadSkillArgsSchema, type TeamLoadSkillArgs } from '@vb/schema';
import { readFile } from 'node:fs/promises';
import { onDemandSkills, skillText } from '../../../skills/fill.ts';
import type { Skill } from '../../../skills/loader.ts';
import { inView, type ImageRef, type TalkMessage } from '../../history.ts';
import type { TeamTool } from '../../loop.ts';
import { DESIGN_AGENT, type DesignCtx, type DesignWork } from '../state.ts';

/**
 * The design agent's skills: moodboards it reads when it decides it needs them, with their pictures. They are references
 * for its own choices; nothing checks what it took from them. A board stays in view by skill (history.ts), so a second
 * load sends only what is no longer in view.
 */

export const designSkills = (ctx: Pick<DesignCtx, 'rt'>): Skill[] => onDemandSkills(ctx.rt, DESIGN_AGENT);

/** Where a skill's picture is kept in the project: the conversation holds paths, never image bytes. */
const boardFile = (skill: string, name: string) => `source/skills/${skill}/${name}`;

const captionOf = (skill: Skill, i: number) => (skill.images.length > 1 ? `${skill.name} moodboard ${i + 1}` : `${skill.name} moodboard`);

/** The skill's pictures as project files, copied in once. */
async function boards(ctx: DesignCtx, skill: Skill): Promise<ImageRef[]> {
  const { rt, s } = ctx;
  return Promise.all(skill.images.map(async (img, i) => {
    const file = boardFile(skill.name, img.name);
    if (!(await rt.store.readProjectFile(s.projectId, file))) await rt.store.writeProjectFile(s.projectId, file, await readFile(img.path));
    return { file, detail: 'high', caption: captionOf(skill, i), board: skill.name };
  }));
}

/** How the answer of a first, successful load begins: a call that did not run, or failed, read nothing. */
const readHeader = (skill: Pick<Skill, 'name' | 'version'>) => `Skill ${skill.name}, version ${skill.version}.`;

export function loadSkillTool(ctx: DesignCtx): TeamTool<TeamLoadSkillArgs, DesignWork> {
  return {
    name: 'load_skill',
    description: 'Read one of your skills (listed in your instructions under Moodboards): its text, and its moodboard pictures. They are references for your own decisions, never rules. Read one when you are about to decide what it covers; you need not read any.',
    schema: TeamLoadSkillArgsSchema,
    label: (a) => `Looking at the ${a.name.trim()} moodboard`,
    run: async ({ name }, w) => {
      const all = designSkills(ctx);
      const skill = all.find((k) => k.name === name.trim());
      if (!skill) return { text: `There is no skill "${name}". Your skills: ${all.map((k) => k.name).join(', ') || 'none'}.`, metadata: { skill: name.trim(), found: false } };
      const read = w.skills.includes(skill.name);
      const shown = inView(w.boards).includes(skill.name);
      const images = shown ? [] : await boards(ctx, skill);
      const attached = images.length ? `Attached: ${images.map((i) => i.caption).join(' and ')}.` : '';
      const text = !read
        ? [readHeader(skill), skillText(ctx.rt, skill.name).text, attached].filter(Boolean).join('\n\n')
        : shown
          ? `You read ${skill.name} at an earlier step: its text and its moodboard are still in view above.`
          : `You read ${skill.name} at an earlier step: its text is above. ${attached}`;
      const patch: Partial<DesignWork> = {
        ...(read ? {} : { skills: [...w.skills, skill.name] }),
        ...(images.length ? { boards: [...w.boards.filter((b) => b !== skill.name), skill.name] } : {}),
      };
      // In the trace: which skill, which version, a first read or a repeat, and what the agent sees from here on.
      const metadata = { skill: skill.name, version: skill.version, found: true, firstRead: !read, boardsSent: images.length, boardsInView: inView(patch.boards ?? w.boards) };
      return { text, images, patch, metadata };
    },
  };
}

/** The skills a conversation already read: a draft goes on from the planning conversation, with what it read there. */
export function skillsReadIn(talk: TalkMessage[], known: Skill[]): string[] {
  const answers = new Map(talk.flatMap((m) => (m.role === 'tool' ? [[m.toolCallId, m.text] as const] : [])));
  const out: string[] = [];
  for (const m of talk) {
    if (m.role !== 'assistant') continue;
    for (const c of m.toolCalls) {
      const skill = c.name === 'load_skill' ? known.find((k) => k.name === String((c.args as { name?: unknown }).name ?? '').trim()) : undefined;
      if (skill && !out.includes(skill.name) && answers.get(c.id)?.startsWith(readHeader(skill))) out.push(skill.name);
    }
  }
  return out;
}
