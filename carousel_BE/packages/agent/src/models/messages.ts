import { AIMessage, HumanMessage, SystemMessage, ToolMessage, type BaseMessage, type MessageContent } from '@langchain/core/messages';

export type ImagePart = { png: Buffer; detail: 'low' | 'high'; caption: string };
/** A tool call as the model sent it; args are parsed JSON, not yet validated. */
export type ToolCall = { id: string; name: string; args: unknown };
/**
 * What a model thought before it answered. `summary` is the readable part, for the trace. `items` is its answer as OpenAI
 * gave it, with the thinking encrypted: sent back with the next step, the model goes on from there instead of starting over.
 */
export type Thought = { summary: string; items: unknown[] };
export type AgentMessage =
  | { role: 'user'; text: string; images: ImagePart[] }
  | { role: 'assistant'; text: string; toolCalls: ToolCall[]; thought?: Thought }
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
        ...(m.thought?.items.length ? { response_metadata: { model_provider: 'openai', output: m.thought.items } } : {}),
      }));
    } else out.push(new ToolMessage({ content: m.text, tool_call_id: m.toolCallId }));
  }
  return out;
}

type OutputItem = { type?: string; encrypted_content?: string | null; summary?: { text?: string }[] };
/** The thought in an answer of the Responses API; undefined when the model did not think, or its thinking cannot be sent back. */
export function thoughtOf(raw: AIMessage): Thought | undefined {
  const output = (raw.response_metadata as { output?: unknown }).output;
  const items = Array.isArray(output) ? (output as OutputItem[]) : [];
  const thinking = items.filter((x) => x.type === 'reasoning');
  if (!thinking.length || !thinking.every((x) => x.encrypted_content)) return undefined;
  return { summary: thinking.flatMap((x) => (x.summary ?? []).map((s) => s.text ?? '')).filter(Boolean).join('\n\n'), items: JSON.parse(JSON.stringify(items)) as unknown[] };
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

export const dataUri = (png: Buffer) => `data:image/png;base64,${png.toString('base64')}`;

/** The conversation as OpenAI chat messages, pictures included, for Langfuse (it stores the pictures as files). */
export function chatMessages(system: string, messages: AgentMessage[]): Record<string, unknown>[] {
  return [
    { role: 'system', content: system },
    ...messages.map((m) => {
      if (m.role === 'user') {
        return {
          role: 'user',
          content: m.images.length
            // Each picture after its label, so the trace says which one it is (the label is the trace's: the model gets the picture).
            ? [{ type: 'text', text: m.text }, ...m.images.flatMap((im) => [{ type: 'text', text: imageNote(im) }, { type: 'image_url', image_url: { url: dataUri(im.png), detail: im.detail } }])]
            : m.text,
        };
      }
      if (m.role === 'assistant') return assistantMessage(m);
      return { role: 'tool', tool_call_id: m.toolCallId, content: m.text };
    }),
  ];
}

export function assistantMessage(m: { text: string; toolCalls: ToolCall[]; thought?: Thought }): Record<string, unknown> {
  return {
    role: 'assistant', content: m.text,
    // Langfuse shows this field as the model's thinking.
    ...(m.thought?.summary ? { thinking: [{ type: 'thinking', content: m.thought.summary }] } : {}),
    ...(m.toolCalls.length ? { tool_calls: m.toolCalls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.args ?? {}) } })) } : {}),
  };
}
