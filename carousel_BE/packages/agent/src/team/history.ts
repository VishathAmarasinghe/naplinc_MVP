import { TEAM_KEEP_BOARDS } from '@vb/schema';
import type { Storage } from '@vb/store';
import type { AgentMessage, ImagePart, Thought, ToolCall } from '../models/messages.ts';

/**
 * An agent's conversation as it is saved in the graph state: plain JSON. A picture is a file of the project, never its
 * bytes: the checkpoint file keeps the whole state after every step, so image data would grow it by megabytes per step.
 */
export type ImageRef = {
  /** Path inside the project. */ file: string; detail: ImagePart['detail']; caption: string;
  /** The skill this moodboard belongs to: boards stay in view by skill, apart from the screenshots. */
  board?: string;
  /** Always in view: the slides a new slide has to match. */
  pin?: true;
};
export type TalkMessage =
  | { role: 'user'; text: string; images?: ImageRef[] }
  | { role: 'assistant'; text: string; toolCalls: ToolCall[]; thought?: Thought }
  | { role: 'tool'; toolCallId: string; text: string };

/**
 * The conversation for the model call: the last `keep` screenshots are read from disk, older ones (and any that are gone)
 * become a note in their message. Moodboards are counted apart, so loading one never pushes the page out of view: the
 * boards of the last `keepBoards` skills loaded stay, an older copy of a board loaded again goes. Pinned pictures always stay.
 */
export async function loadTalk(store: Storage, projectId: string, talk: TalkMessage[], keep: number, keepBoards = TEAM_KEEP_BOARDS): Promise<AgentMessage[]> {
  let left = keep;
  /** Skills whose boards a later message already shows. */
  const boards: string[] = [];
  const out: AgentMessage[] = [];
  for (const m of [...talk].reverse()) {
    if (m.role !== 'user') { out.push(m); continue; }
    const refs = m.images ?? [];
    const shots = refs.filter((r) => !r.board && !r.pin);
    const first = Math.max(0, shots.length - left);
    left -= shots.length - first;
    const keptShots = new Set(shots.slice(first));
    const keptBoards = new Set<string>();
    const newer = new Set(boards);
    for (const b of new Set(refs.flatMap((r) => (r.board ? [r.board] : [])))) {
      if (newer.has(b) || boards.length >= keepBoards) continue; // a newer copy is in view, or other boards are
      keptBoards.add(b);
      boards.push(b);
    }
    const images: ImagePart[] = [];
    let text = m.text;
    for (const ref of refs) {
      const wanted = ref.pin ? true : ref.board ? keptBoards.has(ref.board) : keptShots.has(ref);
      const png = wanted ? await store.readProjectFile(projectId, ref.file) : null;
      if (png) images.push({ png, detail: ref.detail, caption: ref.caption });
      else if (ref.board) text += newer.has(ref.board) ? ` [${ref.caption}: shown again further on]` : ` [${ref.caption} is out of view: load_skill ${ref.board} again to see it]`;
      else text += ` [earlier picture of ${ref.caption} removed]`;
    }
    out.push({ role: 'user', text, images });
  }
  return out.reverse();
}

/** The skills whose moodboards a conversation shows, the last loaded last (as loadTalk keeps them). */
export function boardsInView(talk: TalkMessage[], keepBoards = TEAM_KEEP_BOARDS): string[] {
  return inView(talk.flatMap((m) => (m.role === 'user' ? (m.images ?? []).flatMap((r) => (r.board ? [r.board] : [])) : [])), keepBoards);
}

/** The last `keepBoards` distinct names of a load order (a name loaded again counts where it was loaded last). */
export function inView(order: string[], keepBoards = TEAM_KEEP_BOARDS): string[] {
  const last: string[] = [];
  for (const b of [...order].reverse()) if (!last.includes(b) && last.length < keepBoards) last.unshift(b);
  return last;
}

/** The last message the agent received: what its turn answers. */
export const lastReceived = (talk: TalkMessage[]): string => talk.filter((m) => m.role === 'user').at(-1)?.text ?? '';
