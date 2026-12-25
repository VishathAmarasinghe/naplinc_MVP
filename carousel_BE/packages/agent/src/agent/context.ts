import { findNode } from '@vb/ops';
import { CANVAS, DECORATIONS, FOOTER_ZONE, MAX_PAGES, MIN_SLIDES, STORYLINE_LIMITS, type CheckItem, type Design, type Fact, type Node, type StyleSheet } from '@vb/schema';
import { readPostText } from '../export/postText.ts';
import type { RunBudget } from '../models/budget.ts';
import type { ImagePart } from '../models/messages.ts';
import { untrusted } from '../prompts/untrusted.ts';
import { problemLine, styleSheetOf } from '../review/problems.ts';
import type { Runtime } from '../runtime.ts';
import { sheetText } from '../team/design/sheet.ts';
import { DRAWS_PER_MESSAGE } from '../tools/drawSlide.ts';
import { picturePrice } from '../tools/makePicture.ts';
import { outlineDesign } from '../tools/outline.ts';
import type { EventSink } from '../tools/types.ts';

export type AgentInput = {
  projectId: string; runId: string; message: string; platform?: string;
  /** Already checked to exist in the design (chat shortcuts handle a stale one). */
  selection: { nodeId: string; itemId?: string } | null;
  /** Several selected parts, and the slide that is open. */
  parts?: string[]; pageId?: string;
  /** Pictures sent with the message. */
  pictures?: { id: string; name: string; width: number; height: number; image: ImagePart }[];
  /** What was changed earlier in this conversation. */
  earlier?: string[];
  /** The last 6 chat messages. */
  recentChat: { role: string; text: string }[];
  lastCheckSummary: string | null;
  /** Measured problems the message names, or the one the user clicked "Fix in chat" on. */
  problems?: CheckItem[];
  design: Design; sink: EventSink; budget: RunBudget;
};

/** The numbers in chat_agent.md, from the code that holds to them. */
export const chatVars = (rt: Pick<Runtime, 'modelsConfig'>): Record<string, string> => ({
  width: String(CANVAS.w), height: String(CANVAS.h), footerTop: String(FOOTER_ZONE.top), minSlides: String(MIN_SLIDES), maxSlides: String(MAX_PAGES), draws: String(DRAWS_PER_MESSAGE), picturePrice: picturePrice(rt), decorations: DECORATIONS.map((d) => d.slug).join(', '), postChars: String(STORYLINE_LIMITS.postChars),
});

/** What the agent must know about the carousel besides its parts. */
export type Brief = { sheet: StyleSheet | null; facts: Fact[]; postText: string; name: string; /** The newest pictures of the carousel, on the slides or not. */ pictures?: { id: string; name: string; width: number; height: number }[] };
const PICTURES_SHOWN = 12;
export async function readBrief(rt: Runtime, input: Pick<AgentInput, 'projectId' | 'design'>): Promise<Brief> {
  const [sheet, facts, postText, assets] = await Promise.all([styleSheetOf(rt, input.projectId, input.design), rt.store.readProjectFile(input.projectId, 'source/facts.json'), readPostText(rt, input.projectId), rt.store.listAssets(input.projectId)]);
  const pictures = Object.values(assets).filter((a) => !a.from).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, PICTURES_SHOWN).map((a) => ({ id: a.id, name: a.alt ?? 'Picture', width: a.width, height: a.height }));
  return { sheet, facts: facts ? (JSON.parse(facts.toString('utf8')) as { facts: Fact[] }).facts.filter((f) => f.approved) : [], postText, name: [rt.brand.name, rt.brand.handle].filter(Boolean).join(', '), pictures };
}

/** So much of the selected parts comes with the request. */
const PART_CHARS = 8192;
const describeNode = (n: Node) => [n.id, n.role ? `[${n.role}]` : '', n.name ? `"${n.name}"` : ''].filter(Boolean).join(' ');

/**
 * The per-request user message: tokens, the design outline, the selection (with its part JSON), last check,
 * recent chat, then the message last. The outline and the selected part are included up front so a simple edit
 * needs no read calls (each model call costs seconds).
 */
export function buildRequestMessage(input: AgentInput, brief: Brief | null = null): string {
  const chosen = (input.parts?.length ? input.parts : input.selection ? [input.selection.nodeId] : []).flatMap((id) => findNode(input.design, id)?.node ?? []);
  const selection = chosen.length
    ? untrusted(chosen.map(describeNode).join('\n') + (input.selection?.itemId ? ` item ${input.selection.itemId}` : ''), 'selection')
      + `\nSelected part${chosen.length > 1 ? 's' : ''} JSON: ${untrusted(chosen.map((n) => JSON.stringify(n).slice(0, Math.floor(PART_CHARS / chosen.length))).join('\n'), 'part')}`
    : 'none';
  const open = input.design.pages.findIndex((p) => p.id === input.pageId);
  const chat = input.recentChat.length ? untrusted(input.recentChat.map((m) => `${m.role}: ${m.text}`).join('\n'), 'chat') : 'none';
  return [
    `Design tokens: ${Object.keys(input.design.tokens).join(', ')}`,
    ...(brief?.sheet ? [`Style sheet of the carousel:\n${untrusted(sheetText(brief.sheet), 'style')}`] : []),
    ...(brief?.facts.length ? [`Approved facts:\n${untrusted(brief.facts.map((f) => `${f.id}: ${f.claim}`).join('\n'), 'facts')}`] : []),
    ...(brief?.postText ? [`Text of the post:\n${untrusted(brief.postText, 'post')}`] : []),
    ...(brief?.name ? [`The carousel is by: ${untrusted(brief.name, 'author')}`] : []),
    ...(brief?.pictures?.length ? [`Pictures of this carousel, the newest first: ${untrusted(brief.pictures.map((p) => `${p.id} "${p.name}", ${p.width}x${p.height}`).join('; '), 'pictures')}`] : []),
    `Design outline:\n${untrusted(outlineDesign(input.design), 'design')}`,
    ...(open >= 0 ? [`Open slide: ${input.pageId} (slide ${open + 1} of ${input.design.pages.length})`] : []),
    `Selection: ${selection}`,
    `Last check: ${input.lastCheckSummary ? untrusted(input.lastCheckSummary, 'checks') : 'none'}`,
    ...(input.problems?.length
      ? [`Problems the request is about (id · name · problem · measured). Fix these parts first, then confirm with check_layout that each is gone:\n${untrusted(input.problems.map((c) => `${c.pageId}: ${problemLine(c)}`).join('\n'), 'problems')}`] : []),
    ...(input.earlier?.length ? [`Changed earlier in this conversation: ${untrusted(input.earlier.join('; '), 'changes')}`] : []),
    `Recent chat: ${chat}`,
    ...(input.pictures?.length ? [`Pictures the user sent with this message (attached, in this order): ${untrusted(input.pictures.map((p) => `${p.id} "${p.name}", ${p.width}x${p.height}`).join('; '), 'pictures')}`] : []),
    `Message:\n${input.message}`,
  ].join('\n\n');
}
