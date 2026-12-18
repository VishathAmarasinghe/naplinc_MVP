import { AIMessage, HumanMessage, SystemMessage, ToolMessage, type BaseMessage, type MessageContent } from '@langchain/core/messages';

export type ImagePart = { png: Buffer; detail: 'low' | 'high'; caption: string };
/** A tool call as the model sent it; args are parsed JSON, not yet validated. */
export type ToolCall = { id: string; name: string; args: unknown };
export type AgentMessage =
  | { role: 'user'; text: string; images: ImagePart[] }
  | { role: 'assistant'; text: string; toolCalls: ToolCall[] }
  | { role: 'tool'; toolCallId: string; text: string };

export function humanMessage(text: string, images: ImagePart[] = []): HumanMessage {
  if (!images.length) return new HumanMessage(text);
  return new HumanMessage({
    content: [
      { type: 'text', text },
      ...images.map((im) => ({ type: 'image_url' as const, image_url: { url: `data:image/png;base64,${im.png.toString('base64')}`, detail: im.detail } })),
    ],
  });
}

export function toLangChain(system: string, messages: AgentMessage[]): BaseMessage[] {
  const out: BaseMessage[] = [new SystemMessage(system)];
  for (const m of messages) {
    if (m.role === 'user') out.push(humanMessage(m.text, m.images));
    else if (m.role === 'assistant') {
      out.push(new AIMessage({
        content: m.text,
        tool_calls: m.toolCalls.map((c) => ({ id: c.id, name: c.name, args: (c.args ?? {}) as Record<string, unknown>, type: 'tool_call' as const })),
      }));
    } else out.push(new ToolMessage({ content: m.text, tool_call_id: m.toolCallId }));
  }
  return out;
}

/** Plain text of a message's content (string or text parts). */
export function textOf(content: MessageContent): string {
  if (typeof content === 'string') return content;
  return content.map((p) => (typeof p === 'string' ? p : p.type === 'text' && 'text' in p ? String(p.text) : '')).join('');
}

const imageNote = (im: ImagePart) => `[image: ${im.caption}, ${im.detail}]`;

/** Readable trace text for a conversation: images are shown by caption, never as bytes. */
export function traceText(messages: AgentMessage[]): string {
  return messages.map((m) => {
    if (m.role === 'user') return `[user] ${m.text}${m.images.map((im) => ' ' + imageNote(im)).join('')}`;
    if (m.role === 'assistant') return `[assistant] ${m.text}${m.toolCalls.length ? ' → ' + JSON.stringify(m.toolCalls) : ''}`;
    return `[tool ${m.toolCallId}] ${m.text}`;
  }).join('\n');
}

export function userTraceText(user: string, images: ImagePart[] = []): string {
  return user + images.map((im) => ' ' + imageNote(im)).join('');
}
