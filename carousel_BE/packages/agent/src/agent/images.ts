import type { AgentMessage } from '../models/messages.ts';

/** Keep only the last `keep` images in the conversation; older ones become a note in their message's text. */
export function trimImages(messages: AgentMessage[], keep: number): AgentMessage[] {
  let budget = keep;
  const out = [...messages];
  for (let i = out.length - 1; i >= 0; i--) {
    const m = out[i]!;
    if (m.role !== 'user' || !m.images.length) continue;
    const kept = m.images.slice(Math.max(0, m.images.length - budget));
    const dropped = m.images.slice(0, m.images.length - kept.length);
    budget -= kept.length;
    if (dropped.length) {
      out[i] = { role: 'user', text: m.text + dropped.map((im) => ` [earlier screenshot of ${im.caption} removed]`).join(''), images: kept };
    }
  }
  return out;
}
