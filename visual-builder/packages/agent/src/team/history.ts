import type { Storage } from '@vb/store';
import type { AgentMessage, ImagePart, Thought, ToolCall } from '../models/messages.ts';

/**
 * An agent's conversation as it is saved in the graph state: plain JSON. A picture is a file of the project, never its
 * bytes: the checkpoint file keeps the whole state after every step, so image data would grow it by megabytes per step.
 */
export type ImageRef = { /** Path inside the project. */ file: string; detail: ImagePart['detail']; caption: string };
export type TalkMessage =
  | { role: 'user'; text: string; images?: ImageRef[] }
  | { role: 'assistant'; text: string; toolCalls: ToolCall[]; thought?: Thought }
  | { role: 'tool'; toolCallId: string; text: string };

/**
 * The conversation for the model call: the last `keep` pictures are read from disk, older ones (and any that are gone)
 * become a note in their message.
 */
export async function loadTalk(store: Storage, projectId: string, talk: TalkMessage[], keep: number): Promise<AgentMessage[]> {
  let left = keep;
  const out: AgentMessage[] = [];
  for (const m of [...talk].reverse()) {
    if (m.role !== 'user') { out.push(m); continue; }
    const refs = m.images ?? [];
    const first = Math.max(0, refs.length - left);
    left -= refs.length - first;
    const images: ImagePart[] = [];
    let text = m.text;
    for (const [i, ref] of refs.entries()) {
      const png = i < first ? null : await store.readProjectFile(projectId, ref.file);
      if (png) images.push({ png, detail: ref.detail, caption: ref.caption });
      else text += ` [earlier picture of ${ref.caption} removed]`;
    }
    out.push({ role: 'user', text, images });
  }
  return out.reverse();
}

/** The last message the agent received: what its turn answers. */
export const lastReceived = (talk: TalkMessage[]): string => talk.filter((m) => m.role === 'user').at(-1)?.text ?? '';
